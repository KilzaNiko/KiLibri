import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const windows = process.platform === 'win32';
const bash = windows ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const installer = fileURLToPath(new URL('../kilibri/scripts/install.sh', import.meta.url));

function bashPath(path) {
  return windows ? path.replaceAll('\\', '/').replace(/^([A-Z]):/i, (_, drive) => `/${drive.toLowerCase()}`) : path;
}

function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'ki libri probes-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cwd = join(root, 'workspace');
  const temp = join(root, 'probe output');
  const target = join(root, 'blocked target');
  mkdirSync(cwd);
  mkdirSync(temp);
  // A file at the target prevents these tests from activating an installation.
  writeFileSync(target, '');

  function run(program, ...args) {
    const result = spawnSync(bash, ['--noprofile', '--norc', '-c', program, 'probe-test', ...args], {
      cwd,
      env: { ...process.env, BASH_ENV: '', MSYS: 'winsymlinks:sys', TMPDIR: bashPath(temp) },
      encoding: 'utf8',
      timeout: 15000,
      windowsHide: true,
    });
    assert.ifError(result.error);
    return result;
  }

  function invoke(program, path, ...args) {
    return run(program, path, bashPath(installer), '--target', bashPath(target), '--profile', 'custom', '--tools', 'bun', ...args);
  }

  function tool(directory, script, mode = 0o755) {
    mkdirSync(directory, { recursive: true });
    const path = join(directory, 'bun');
    writeFileSync(path, script);
    chmodSync(path, mode);
    return path;
  }

  return { root, cwd, temp, run, invoke, tool };
}

const runInstaller = 'export PATH="$1:$PATH"; shift; exec "$BASH" "$@"';

test('Bash preview skips unsuitable PATH candidates and preserves the external alias', (t) => {
  const { root, cwd, temp, run, invoke, tool } = fixture(t);
  const localScript = '#!/bin/bash\nprintf ran > "$TMPDIR/local-ran"\n';
  const localDir = join(cwd, 'local');
  const localTool = tool(localDir, localScript);
  tool(cwd, localScript);
  tool(join(cwd, 'relative'), localScript);
  const blocked = join(root, 'non executable');
  const blockedTool = tool(blocked, 'non-executable\n', 0o644);
  const linkedFileDir = join(root, 'linked file');
  const linkedDir = join(root, 'linked directory');
  const externalAlias = join(root, 'external alias');
  const trusted = join(root, 'trusted tool');
  mkdirSync(linkedFileDir);
  mkdirSync(externalAlias);
  const trustedTool = tool(trusted, '#!/bin/bash\nprintf ran > "$TMPDIR/trusted-ran"\n');
  const aliasTool = join(externalAlias, 'bun');

  const links = run(
    'ln -s "$1" "$2" && ln -s "$3" "$4" && ln -s "$6" "$7" && [[ -L "$2" && -L "$4" && -L "$7" && ! -x "$5" ]]',
    bashPath(localTool), bashPath(join(linkedFileDir, 'bun')), bashPath(localDir), bashPath(linkedDir), bashPath(blockedTool),
    bashPath(trustedTool), bashPath(aliasTool),
  );
  assert.equal(links.status, 0, links.stderr);

  const path = ['', 'relative', '.', ...[cwd, localDir, linkedFileDir, linkedDir, blocked, externalAlias, trusted].map(bashPath)].join(':');
  const result = invoke(runInstaller, path, '--dry-run');
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.split('\n').some((line) => line.trimEnd() === `Would check bun at ${bashPath(aliasTool)}`), result.stdout);
  assert.deepEqual(readdirSync(temp), []);
});

test('Bash version probe keeps the first nonblank line and cleans up after success', (t) => {
  const { root, temp, invoke, tool } = fixture(t);
  const bin = join(root, 'bin');
  tool(bin, '#!/bin/bash\nprintf "\\n \\t\\r\\nbun fixture %s\\nsecond line\\n" "$1" >&2\n');
  const result = invoke(runInstaller, bashPath(bin));
  assert.match(result.stdout, /^bun bun fixture --version$/m);
  assert.doesNotMatch(result.stdout, /second line/);
  assert.match(result.stderr, /mkdir:/);
  assert.deepEqual(readdirSync(temp), []);
});

for (const cancel of [false, true]) {
  test(`Bash version probe kills its child and cleans up on ${cancel ? 'cancellation' : 'timeout'}`, (t) => {
    const { root, temp, invoke, tool } = fixture(t);
    const bin = join(root, 'bin');
    tool(bin, '#!/bin/bash\nprintf "%s\\n" "$$" > "$TMPDIR/probe.pid"\nexec sleep 60\n');
    const program = `
      export PATH="$1:$PATH"
      shift
      "$BASH" "$@" &
      installer_pid=$!
      ${cancel ? `
        for (( attempt = 0; attempt < 100; attempt++ )); do
          [[ ! -s "$TMPDIR/probe.pid" ]] || break
          sleep 0.05
        done
        kill -TERM "$installer_pid"
      ` : ''}
      wait "$installer_pid"
      status=$?
      read -r probe_pid < "$TMPDIR/probe.pid" || exit 98
      if kill -0 "$probe_pid" 2>/dev/null; then
        kill -KILL "$probe_pid"
        exit 99
      fi
      exit "$status"`;
    const result = invoke(program, bashPath(bin));
    assert.equal(result.status, cancel ? 130 : 1, result.stdout + result.stderr);
    if (!cancel) assert.match(result.stderr, /Version check timed out for bun/);
    assert.deepEqual(readdirSync(temp), ['probe.pid']);
  });
}
