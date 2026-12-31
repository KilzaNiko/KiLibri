import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const windows = process.platform === 'win32';

test('Windows PowerShell 5.1 bounds and cancels native version probes', { skip: !windows }, (t) => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'kilibri probes-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const system = process.env.SystemRoot;
  const powershell = join(system, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const compiler = join(system, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe');
  const tools = join(root, 'tools');
  const script = join(root, 'source', 'scripts', 'install.ps1');
  const target = join(root, 'target');
  const marker = join(root, 'probe.pid');
  mkdirSync(tools);
  mkdirSync(dirname(script), { recursive: true });
  copyFileSync(new URL('../kilibri/scripts/install.ps1', import.meta.url), script);
  writeFileSync(join(root, 'source', 'SKILL.md'), '# Test payload\n');
  writeFileSync(join(dirname(script), 'tools.tsv'), 'probe\textra\tkilibri-probe\t--version probe-mode\t-\t-\t-\n');

  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !['path', 'psmodulepath', 'temp', 'tmp'].includes(key.toLowerCase())));
  Object.assign(env, {
    PATH: tools, TEMP: root, TMP: root,
    KILIBRI_TEST_SCRIPT: script, KILIBRI_TEST_TARGET: target, KILIBRI_TEST_MARKER: marker,
  });
  function run(executable, args) {
    const result = spawnSync(executable, args, {
      env, encoding: 'utf8', timeout: 15000, windowsHide: true,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return result;
  }

  const program = join(root, 'probe.cs');
  writeFileSync(program, String.raw`
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

internal static class Probe {
    [DllImport("kernel32.dll")]
    private static extern IntPtr GetConsoleWindow();

    private static int Main(string[] args) {
        if (args.Length != 2 || args[0] != "--version" || args[1] != "probe-mode" ||
            GetConsoleWindow() != IntPtr.Zero) {
            return 2;
        }
        string mode = Environment.GetEnvironmentVariable("KILIBRI_TEST_MODE");
        switch (mode) {
            case "stdout":
                Console.Error.WriteLine("diagnostic");
                Console.WriteLine("\n  probe 1.2  \nother line");
                return 0;
            case "stderr":
                Console.Write("  \r\n");
                Console.Error.WriteLine("probe 2.3");
                return 0;
            case "failure":
                Console.WriteLine("version from a failed process");
                return 7;
        }
        string marker = Environment.GetEnvironmentVariable("KILIBRI_TEST_MARKER");
        File.WriteAllText(marker + ".tmp", Process.GetCurrentProcess().Id.ToString());
        File.Move(marker + ".tmp", marker);
        if (mode == "overflow") {
            Console.Write(new string('x', 3000));
            Console.Error.Write(new string('y', 3000));
        }
        // Exit eventually even when run against a broken probe implementation.
        Thread.Sleep(12000);
        return 0;
    }
}
`);
  const compiled = run(compiler, ['/nologo', `/out:${join(tools, 'kilibri-probe.exe')}`, program]);
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);

  function selectMode(mode) {
    rmSync(marker, { force: true });
    env.KILIBRI_TEST_MODE = mode;
  }

  const install = `
    $ErrorActionPreference = 'Stop'
    & $env:KILIBRI_TEST_SCRIPT -Target $env:KILIBRI_TEST_TARGET -Profile custom -Tools probe
  `;
  function runPowerShell(command) {
    return run(powershell, ['-NoProfile', '-NonInteractive', '-Command', command]);
  }

  function invoke(mode, status, expected, stderr = false) {
    selectMode(mode);
    const result = runPowerShell(install);
    const output = result.stdout + result.stderr;
    assert.equal(result.status, status, output);
    assert.match(stderr ? result.stderr : result.stdout, expected);
    assert.ok(output.length < 4096, 'diagnostics should not include the probe output');
  }

  function assertCleanedUp() {
    const pid = Number(readFileSync(marker, 'utf8'));
    assert.ok(Number.isInteger(pid) && pid > 0);
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
    assert.deepEqual(readdirSync(target), ['kilibri']);
  }

  invoke('stdout', 0, /^probe: probe 1\.2\r?$/m);
  invoke('stderr', 0, /^probe: probe 2\.3\r?$/m);
  invoke('failure', 1, /exit\s+code\s+7/, true);
  invoke('timeout', 1, /Version check timed out/, true);
  assertCleanedUp();
  invoke('overflow', 1, /character output limit/, true);
  assertCleanedUp();

  selectMode('cancel');
  const stopped = runPowerShell(`
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSVersion.ToString() -notlike '5.1.*') { throw 'Expected Windows PowerShell 5.1.' }
$marker = $env:KILIBRI_TEST_MARKER
$worker = [PowerShell]::Create()
try {
    [void]$worker.AddScript(@'
${install}
'@)
    $pending = $worker.BeginInvoke()
    $clock = [Diagnostics.Stopwatch]::StartNew()
    while (![IO.File]::Exists($marker) -and !$pending.IsCompleted -and $clock.ElapsedMilliseconds -lt 8000) {
        Start-Sleep -Milliseconds 20
    }
    if (![IO.File]::Exists($marker) -or $pending.IsCompleted) { throw "Probe did not start: $($worker.Streams.Error)" }
    $worker.Stop()
    if ($worker.InvocationStateInfo.State -ne 'Stopped') { throw 'Probe invocation did not stop.' }
} finally {
    $worker.Dispose()
}
`);
  assert.equal(stopped.status, 0, stopped.stdout + stopped.stderr);
  assertCleanedUp();
});
