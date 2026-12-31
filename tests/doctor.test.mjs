import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, chmod, symlink, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { concurrency, findExecutable, parseArgs, parseTsv, runVersion } from '../kilibri/scripts/doctor.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'kilibri', 'scripts', 'doctor.mjs');
function invoke(args) {
  return spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8', timeout: 5000, windowsHide: true });
}

test('minimal profile emits valid JSON; balanced is the default', () => {
  const result = invoke(['--json', '--profile', 'minimal']);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout);
  assert.deepEqual(data.tools, []);
  assert.equal(data.concurrency.mode, 'balanced');
  assert.ok(data.hardware.cpus > 0);
});

test('task recommendations contain only available tools among the selected diagnostics', () => {
  const result = invoke(['--json', '--profile', 'recommended', '--select', 'search']);
  assert.ok([0, 1].includes(result.status), result.stderr);
  const data = JSON.parse(result.stdout);
  assert.ok(data.recommendations.every((id) => data.tools.some((tool) => tool.id === id && tool.available)));
});

test('invalid options and unknown IDs return usage error', () => {
  assert.equal(invoke(['--select', 'unknown']).status, 2);
  assert.equal(invoke(['--wat']).status, 2);
  assert.equal(invoke(['--tools', 'missing-id']).status, 2);
});

test('TSV requires seven columns and unique IDs', () => {
  assert.throws(() => parseTsv('rg\trecommended'), /seven/);
  assert.throws(() => parseTsv('rg\trecommended\t-\t--version\t-\t-\t-\nrg\trecommended\t-\t--version\t-\t-\t-'), /duplicate/);
  assert.deepEqual(parseTsv('rg\trecommended\tfd,fdfind\t--version\t-\t-\t-')[0].aliases, ['fd', 'fdfind']);
});

test('relative PATH entries are ignored', async () => {
  assert.equal(await findExecutable(['node'], { PATH: '.' }), null);
});

test('findExecutable preserves a PATH symlink alias', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'kilibri-doctor-'));
  try {
    const target = path.join(dir, 'rustc-real');
    const alias = path.join(dir, process.platform === 'win32' ? 'rustc.EXE' : 'rustc');
    await writeFile(target, 'compiler');
    await chmod(target, 0o755);
    try { await symlink(target, alias); } catch (error) {
      if (['EPERM', 'EACCES'].includes(error.code)) return t.skip('symlink creation is not permitted');
      throw error;
    }
    assert.equal(await findExecutable(['rustc'], { PATH: dir }), alias);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('findExecutable skips non-executable POSIX files and continues PATH search', async (t) => {
  if (process.platform === 'win32') return t.skip('POSIX executable permissions');
  const first = await mkdtemp(path.join(os.tmpdir(), 'kilibri-doctor-noexec-'));
  const second = await mkdtemp(path.join(os.tmpdir(), 'kilibri-doctor-exec-'));
  try {
    const blocked = path.join(first, 'tool');
    const usable = path.join(second, 'tool');
    await writeFile(blocked, 'no');
    await chmod(blocked, 0o644);
    await writeFile(usable, 'yes');
    await chmod(usable, 0o755);
    assert.equal(await findExecutable(['tool'], { PATH: [first, second].join(path.delimiter) }), usable);
  } finally {
    await rm(first, { recursive: true, force: true });
    await rm(second, { recursive: true, force: true });
  }
});

test('version process timeout kills a hung command', async () => {
  const result = await runVersion(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], { timeoutMs: 40 });
  assert.deepEqual(result, { error: 'timeout' });
});

test('explicit cancellation kills a running version command', async () => {
  const controller = new AbortController();
  const pending = runVersion(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], { signal: controller.signal });
  setTimeout(() => controller.abort(), 40);
  assert.deepEqual(await pending, { error: 'cancelled' });
});

test('version command failure is reported', async () => {
  assert.deepEqual(await runVersion(process.execPath, ['-e', 'process.exit(7)']), { error: 'exit 7' });
});

test('version command with empty output is unavailable', async () => {
  assert.deepEqual(await runVersion(process.execPath, ['-e', '']), { error: 'empty version output' });
});

test('version output is bounded to 4 KiB', async () => {
  const result = await runVersion(process.execPath, ['-e', 'process.stdout.write("x".repeat(1000000))']);
  assert.deepEqual(result, { error: 'output limit exceeded' });
});

test('balanced concurrency reserves CPU and stays at or below half of CPUs', () => {
  const result = concurrency('balanced', { cpus: 8, freeMemory: 32 * 1024 ** 3, load: 0 });
  assert.equal(result.reservedCpus, 1);
  assert.ok(result.workers <= 4);
  assert.equal(result.workers, 4);
});

test('concurrency is capped by free memory and reduces adaptive workers under load', () => {
  assert.equal(concurrency('performance', { cpus: 16, freeMemory: 1, load: 0 }).workers, 1);
  assert.equal(concurrency('adaptive', { cpus: 8, freeMemory: 32 * 1024 ** 3, load: 7 }).workers, 1);
});

test('CLI JSON is a single compact line', () => {
  const result = invoke(['--json', '--profile', 'minimal']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim().split(/\r?\n/).length, 1);
});

test('argument parsing accepts each concurrency mode', () => {
  for (const performance of ['eco', 'balanced', 'performance', 'adaptive']) {
    assert.equal(parseArgs(['--performance', performance]).performance, performance);
  }
});
