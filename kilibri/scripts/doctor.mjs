#!/usr/bin/env node
import os from 'node:os';
import path from 'node:path';
import { readFile, realpath } from 'node:fs/promises';
import { accessSync, constants, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const TSV_PATH = path.join(SCRIPT_DIR, 'tools.tsv');
const TASK_TOOLS = {
  search: ['rg', 'fd'], edit: ['sd', 'ast-grep'], code: ['node', 'git', 'rg'],
  data: ['jq', 'duckdb', 'sqlite3', 'python'], media: ['ffmpeg', 'magick', 'tesseract'],
  shell: ['pwsh', 'nu'], runtime: ['node', 'bun', 'python'],
};
const PROFILES = ['minimal', 'recommended', 'developer', 'data', 'multimedia', 'full', 'custom'];
const MODES = ['eco', 'balanced', 'performance', 'adaptive'];
const MAX_PROCESSES = 3;
const MAX_VERSION_OUTPUT = 4096;
const CWD_ROOT = path.resolve(process.cwd());

export function parseTsv(text) {
  const rows = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line) continue;
    const columns = line.split('\t');
    if (columns.length !== 7 || columns.some((value) => !value.trim())) {
      throw new Error(`tools.tsv:${index + 1}: expected seven non-empty tab-separated fields`);
    }
    const [id, group, aliases, version, winget, brew, apt] = columns;
    rows.push({ id, group, aliases: aliases === '-' ? [] : aliases.split(',').filter(Boolean), version, install: { winget, brew, apt } });
  }
  if (!rows.length) throw new Error('tools.tsv is empty');
  if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error('tools.tsv contains duplicate IDs');
  return rows;
}

export function parseArgs(args) {
  const options = { json: false, profile: 'recommended', tools: null, performance: 'balanced', select: null };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--json') { options.json = true; continue; }
    if (arg === '--help' || arg === '-h') { options.help = true; continue; }
    if (!['--profile', '--tools', '--performance', '--select'].includes(arg)) throw new Error(`unknown option: ${arg}`);
    const value = args[++i];
    if (!value || value.startsWith('--')) throw new Error(`missing value for ${arg}`);
    options[arg.slice(2)] = value;
  }
  if (!PROFILES.includes(options.profile)) throw new Error(`invalid profile: ${options.profile}`);
  if (!MODES.includes(options.performance)) throw new Error(`invalid performance mode: ${options.performance}`);
  if (options.select && !Object.hasOwn(TASK_TOOLS, options.select)) throw new Error(`invalid task: ${options.select}`);
  return options;
}

function isFile(file) {
  try { return statSync(file).isFile(); } catch { return false; }
}

export async function findExecutable(names, env = process.env) {
  const pathEntries = (env.PATH ?? '').split(path.delimiter).filter((entry) => entry && path.isAbsolute(entry));
  const extensions = process.platform === 'win32' ? (env.PATHEXT ?? '.COM;.EXE').split(';').filter((ext) => ['.COM', '.EXE'].includes(ext.toUpperCase())) : [''];
  for (const directory of pathEntries) {
    for (const name of names) {
      for (const extension of extensions) {
        const candidate = path.join(directory, `${name}${extension}`);
        if (!isFile(candidate)) continue;
        if (process.platform !== 'win32') {
          try { accessSync(candidate, constants.X_OK); } catch { continue; }
        }
        const resolved = await realpath(candidate);
        const lowerPath = resolved.toLowerCase();
        if (process.platform === 'win32' && lowerPath.includes('\\microsoft\\windowsapps\\')) continue;
        if ([candidate, resolved].some(file => {
          const relative = path.relative(CWD_ROOT, file);
          return !relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative);
        })) continue;
        return candidate;
      }
    }
  }
  return null;
}

export function runVersion(binary, args, { timeoutMs = 1800, signal } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    let output = '';
    let child;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    if (signal?.aborted) return finish({ error: 'cancelled' });
    try {
      child = spawn(binary, args, { cwd: os.tmpdir(), shell: false, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) { return finish({ error: error.message }); }
    const killTree = () => {
      try {
        if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill();
      } catch { child.kill(); }
    };
    const timer = setTimeout(() => { killTree(); finish({ error: 'timeout' }); }, timeoutMs);
    const cancel = () => { killTree(); finish({ error: 'cancelled' }); };
    signal?.addEventListener('abort', cancel, { once: true });
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', cancel); };
    const collect = (chunk) => {
      const remaining = MAX_VERSION_OUTPUT - Buffer.byteLength(output);
      if (remaining > 0) output += chunk.toString('utf8').slice(0, remaining);
      if (Buffer.byteLength(output) >= MAX_VERSION_OUTPUT) { killTree(); finish({ error: 'output limit exceeded' }); cleanup(); }
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('error', (error) => { cleanup(); finish({ error: error.message }); });
    child.on('close', (code, sig) => {
      cleanup();
      finish(sig ? { error: signal?.aborted ? 'cancelled' : 'terminated' } : code === 0 && output.trim()
        ? { version: output.trim().split(/\r?\n/)[0].slice(0, 160) }
        : code === 0 ? { error: 'empty version output' }
        : { error: `exit ${code}` });
    });
  });
}

function selectRows(rows, options) {
  if (options.tools !== null) {
    const ids = options.tools.split(',');
    if (ids.some((id) => !id)) throw new Error('empty tool ID');
    const unknown = ids.filter((id) => !rows.some((row) => row.id === id));
    if (unknown.length) throw new Error(`unknown tool ID(s): ${unknown.join(', ')}`);
    return rows.filter((row) => ids.includes(row.id));
  }
  if (options.profile === 'minimal') return [];
  if (options.profile === 'custom') throw new Error('--profile custom requires --tools');
  if (options.profile === 'full') return rows;
  return rows.filter((row) => row.group === 'recommended' || row.group === options.profile);
}

export function concurrency(mode, { cpus = os.availableParallelism?.() || os.cpus().length || 1, freeMemory = os.freemem(), load = os.loadavg()[0] || 0 } = {}) {
  const usableCpus = Math.max(1, cpus - 1);
  const capacity = Math.max(1, Math.min(usableCpus, Math.floor(freeMemory / 1_500_000_000) || 1));
  const workers = mode === 'eco' ? 1 : mode === 'performance' ? capacity
    : mode === 'balanced' ? Math.max(1, Math.min(Math.floor(cpus / 2), capacity))
      : Math.max(1, Math.min(capacity, Math.floor(cpus / 2), load > usableCpus * 0.8 ? 1 : capacity));
  return { mode, workers, cpus, reservedCpus: cpus - usableCpus, freeMemoryBytes: freeMemory, load };
}

async function diagnose(rows, options, signal) {
  const selected = selectRows(rows, options);
  const results = [];
  for (let i = 0; i < selected.length; i += MAX_PROCESSES) {
    const batch = selected.slice(i, i + MAX_PROCESSES);
    results.push(...await Promise.all(batch.map(async (row) => {
      const binary = await findExecutable(row.aliases.length ? row.aliases : [row.id]);
      const args = row.version.trim().split(/\s+/).filter(Boolean);
      const checked = binary ? await runVersion(binary, args, { signal }) : { error: 'not found' };
      return { id: row.id, available: Boolean(binary && checked.version), path: binary, ...checked, install: row.install };
    })));
  }
  const taskIds = options.select ? TASK_TOOLS[options.select] : [];
  const diagnostics = new Map(results.map((result) => [result.id, result]));
  const recommendations = taskIds.map((id) => diagnostics.get(id)).filter((result) => result?.available).map((result) => result.id);
  return {
    ok: results.every((result) => result.available), profile: options.profile, task: options.select ?? null,
    hardware: { os: os.platform(), release: os.release(), arch: os.arch(), cpus: os.cpus().length, memoryBytes: os.totalmem(), freeMemoryBytes: os.freemem(), load: process.platform === 'win32' ? null : os.loadavg() },
    concurrency: concurrency(options.performance), tools: results, recommendations,
  };
}

async function main() {
  const controller = new AbortController();
  const onSignal = () => controller.abort();
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) { console.log('Usage: doctor [--json] [--profile PROFILE] [--tools id,...] [--performance eco|balanced|performance|adaptive] [--select TASK]'); return; }
    const rows = parseTsv(await readFile(TSV_PATH, 'utf8'));
    const result = await diagnose(rows, options, controller.signal);
    if (options.json) console.log(JSON.stringify(result));
    else {
      console.log(`KiLibri doctor | ${options.profile}${options.select ? ` | ${options.select}` : ''}`);
      console.log(`System: ${result.hardware.os} ${result.hardware.release} ${result.hardware.arch}; ${result.hardware.cpus} CPUs; ${(result.hardware.memoryBytes / 1024 ** 3).toFixed(1)} GiB RAM`);
      console.log(`Concurrency: ${result.concurrency.workers} (${result.concurrency.mode})`);
      for (const tool of result.tools) console.log(`${tool.available ? 'OK' : 'MISSING'} ${tool.id}${tool.version ? ` ${tool.version}` : ''}${tool.path ? ` — ${tool.path}` : ''}`);
      if (options.select) console.log(`Available suggestions: ${result.recommendations.join(', ') || '(none)'}`);
    }
    process.exitCode = result.ok ? 0 : 1;
  } catch (error) { console.error(`doctor: ${error.message}`); process.exitCode = 2; }
  finally { process.removeListener('SIGINT', onSignal); process.removeListener('SIGTERM', onSignal); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
