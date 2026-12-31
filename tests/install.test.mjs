import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, existsSync, writeFileSync, readFileSync, rmSync, cpSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const windows = process.platform === 'win32';
const repo = fileURLToPath(new URL('../', import.meta.url));
for (const ps of windows ? [true, false] : [false]) {
  test(ps ? 'Windows PowerShell lifecycle' : 'Bash lifecycle', (t) => {
    const root = mkdtempSync(join(realpathSync(tmpdir()), 'ki libri-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const source = join(root, 'source');
    cpSync(join(repo, 'kilibri'), source, { recursive: true });
    const script = join(source, 'scripts', ps ? 'install.ps1' : 'install.sh');
    const target = join(root, 'skills');
    const skill = join(target, 'kilibri', 'SKILL.md');
    function invoke(ok, ...args) {
      const cmd = ps ? 'powershell.exe' : windows ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
      const argv = ps ? ['-NoProfile', '-NonInteractive', '-File', script, '-Target', target,
        ...args.map(s => s.replace(/^--/, '-').replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^([A-Z])/, '-$1'))]
        : [script.replaceAll('\\', '/'), '--target', target.replaceAll('\\', '/'), ...args];
      // Let Windows PowerShell 5.1 discover its own inbox modules even when
      // Node was launched by PowerShell 7 on a hosted Windows runner.
      const env = { ...process.env };
      if (ps) {
        for (const key of Object.keys(env)) {
          if (key.toLowerCase() === 'psmodulepath') delete env[key];
        }
      }
      const result = spawnSync(cmd, argv, { env, encoding: 'utf8', timeout: 45000, windowsHide: true });
      assert.ifError(result.error);
      assert.equal(result.status === 0, ok, [args, result.stdout, result.stderr].join('\n'));
    }
    invoke(true, '--dry-run', '--profile', 'custom', '--tools', 'git');
    invoke(false, '--profile', 'invalid');
    invoke(false, '--profile', 'custom', '--tools', 'unknown');
    assert.equal(existsSync(target), false);
    invoke(true);
    invoke(true);
    const license = join(target, 'kilibri', 'LICENSE');
    const notice = readFileSync(join(repo, 'LICENSE'), 'utf8');
    assert.equal(readFileSync(license, 'utf8'), notice);
    appendFileSync(license, 'local edit');
    invoke(false, '--uninstall');
    writeFileSync(license, notice);
    appendFileSync(join(source, 'SKILL.md'), '\nRevision two\n');
    invoke(true, '--update');
    const original = readFileSync(skill, 'utf8');
    assert.match(original, /Revision two/);
    const extra = join(target, 'kilibri', 'local.txt');
    writeFileSync(extra, 'keep');
    invoke(false, '--uninstall');
    assert.equal(readFileSync(extra, 'utf8'), 'keep');
    rmSync(extra);
    appendFileSync(skill, 'local edit');
    invoke(false, '--update');
    invoke(false, '--uninstall');
    writeFileSync(skill, original);
    invoke(true, '--uninstall');
    assert.equal(existsSync(skill), false);
  });
}
