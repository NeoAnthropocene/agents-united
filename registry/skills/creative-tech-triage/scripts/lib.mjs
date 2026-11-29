/**
 * creative-tech-triage shared helpers: argument parsing, the sheet and stack readers, the fit rules of references/fit-rules.md,
 * safe output paths, and the real (non-test) dependencies. Node 20+, built-ins only, ESM.
 *
 * Every os, file, network and process access goes through one `deps` object so tests run with fakes. Nothing here installs,
 * downloads or runs a model, a runtime, uv or hf by itself: the scripts that need them call `deps.run` or `deps.download`.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { readSheet, realRunner, resolveOnPath } from '../../system-specs/scripts/specs.mjs';

export const STACK_SCHEMA = 'creative-tech-triage-stack/1';
export const OPTIONS_SCHEMA = 'creative-tech-triage-options/1';
export const GENERATED_MARK = 'creative-tech-triage generated';
export const NEEDS = ['music', 'music-vocals', 'sfx', 'speech', 'isolation'];
export const LARGE_DOWNLOAD_BYTES = 20e9;
export const ALLOWED_OWNERS = ['leejet', 'city96', 'unsloth', 'QuantStack', 'Comfy-Org', 'timm'];
export const SOUND_MIRROR = 'audio-cpp/audio.cpp-gguf';

const GIB = 1024 ** 3;
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/i;
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = v => typeof v === 'string' && v.trim() !== '';
const isCount = v => Number.isInteger(v) && v >= 0;
const round2 = n => Math.round(n * 100) / 100;

export { HEX40, HEX64, GIB, isObject, isText, isCount, round2 };

// ------------------------------------------------------------------------------------------------ arguments

/** Parse `argv` against `spec` ({ name: 'value' | 'bool' }); returns `{ opts, positionals }` or `{ error }`. */
export function parseArgv(argv, spec) {
  const opts = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { positionals.push(a); continue; }
    const kind = spec[a.slice(2)];
    if (!kind) return { error: `unknown option "${cleanLabel(a)}"` };
    if (kind === 'bool') { opts[a.slice(2)] = true; continue; }
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) return { error: `${a} needs a value` };
    opts[a.slice(2)] = value;
  }
  return { opts, positionals };
}

/** A short, path-free label for an echoed argument. */
export function cleanLabel(text) {
  return String(text ?? '').replace(/[^\p{L}\p{N} ._:=,+-]/gu, '?').slice(0, 40);
}

/** A comma list without empty items. */
export const splitList = text => String(text ?? '').split(',').map(s => s.trim()).filter(Boolean);

// ------------------------------------------------------------------------------------------------ files

/** Parse JSON text that may use CRLF line ends and a byte-order mark. */
export function parseJson(text) {
  return JSON.parse(String(text).replace(/^﻿/, '').replace(/\r\n/g, '\n'));
}

/** Read and parse a JSON file through `deps`; returns `{ value }` or `{ error }`. */
export function readJsonFile(deps, file, what) {
  const text = deps.readText(file);
  if (text === null || text === undefined) return { error: `cannot read the ${what} file` };
  try { return { value: parseJson(text) }; } catch { return { error: `the ${what} file is not valid JSON` }; }
}

/** Read a system-specs sheet through specs.mjs `readSheet`; returns `{ sheet, schema }` or `{ error }`. */
export function loadSheet(deps, file) {
  const read = readJsonFile(deps, file, 'sheet');
  if (read.error) return read;
  const result = readSheet(read.value);
  return result ? { sheet: result.sheet, schema: result.schema } : { error: 'the sheet is not a valid system-specs sheet' };
}

/** Read and validate a stack file; returns `{ stack }` or `{ error }`. */
export function loadStack(deps, file) {
  const read = readJsonFile(deps, file, 'stack');
  if (read.error) return read;
  const errors = validateStack(read.value);
  return errors.length ? { error: `the stack is invalid: ${errors.slice(0, 5).join('; ')}` } : { stack: read.value };
}

/** The part of `file` below `cwd` with forward slashes, never absolute. */
export function shown(cwd, file) {
  const rel = path.relative(cwd, path.resolve(cwd, file)).replace(/\\/g, '/');
  return rel === '' ? '.' : rel.startsWith('..') ? path.basename(file) : rel;
}

function nearestRealpath(deps, dir) {
  let d = dir;
  for (;;) {
    try { return deps.realpath(d); } catch { const up = path.dirname(d); if (up === d) return d; d = up; }
  }
}

/** True when `target` is `base` or inside it (a name that merely starts with two dots is inside). */
export function isInside(base, target) {
  const rel = path.relative(base, target);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

const isLink = (deps, file) => { try { return deps.lstat(file).isSymbolicLink(); } catch { return false; } };

/**
 * Where an output file may go: inside the current folder (also by real path), never a link, never over a file that does not carry
 * `marker`. Returns `{ file, rel }` or `{ error }`.
 */
export function planWrite(deps, out, marker, what = '--out') {
  const cwd = deps.cwd();
  const file = path.resolve(cwd, out);
  if (file === path.resolve(cwd) || !isInside(path.resolve(cwd), file)
    || !isInside(nearestRealpath(deps, cwd), nearestRealpath(deps, path.dirname(file)))) {
    return { error: `the ${what} file must stay inside the current folder` };
  }
  if (isLink(deps, file)) return { error: `the ${what} file is a link; links are not followed` };
  const existing = deps.readText(file);
  if (existing !== null && existing !== undefined && existing.trim() !== '' && !existing.slice(0, 600).includes(marker)) {
    return { error: `refusing to overwrite ${path.basename(file)}: it was not written by this script` };
  }
  return { file, rel: shown(cwd, file) };
}

/** Write through a temporary file in the same folder, then rename. */
export function writeAtomic(deps, file, text) {
  deps.mkdir(path.dirname(file));
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${crypto.randomBytes(4).toString('hex')}.tmp`);
  try {
    deps.writeNew(tmp, text);
    deps.rename(tmp, file);
  } catch (error) {
    try { deps.unlink(tmp); } catch { /* not created */ }
    throw error;
  }
}

// ------------------------------------------------------------------------------------------------ the stack

/** Validate the stack file shape (schema `creative-tech-triage-stack/1`); returns a list of error texts. */
export function validateStack(stack) {
  const errors = [];
  const bad = message => errors.push(message);
  if (!isObject(stack)) return ['the stack must be an object'];
  if (stack.schema !== STACK_SCHEMA) bad(`schema must be ${STACK_SCHEMA}`);
  if (!isText(stack.modality)) bad('modality must be a non-empty string');
  if (!Array.isArray(stack.runtimes)) bad('runtimes must be an array');
  if (!Array.isArray(stack.entries)) bad('entries must be an array');
  if (errors.length) return errors;
  const runtimes = new Set();
  for (const runtime of stack.runtimes) {
    if (!isObject(runtime) || !isText(runtime.id)) { bad('a runtime needs an id'); continue; }
    runtimes.add(runtime.id);
    if (!isText(runtime.name)) bad(`runtime ${runtime.id}: name is missing`);
    if (!isCount(runtime.setupMinutes)) bad(`runtime ${runtime.id}: setupMinutes must be a whole number`);
    if (!Array.isArray(runtime.builds)) { bad(`runtime ${runtime.id}: builds must be an array`); continue; }
    for (const b of runtime.builds) {
      if (!isObject(b) || !isText(b.os) || !isText(b.arch) || !isText(b.backend) || !isText(b.asset) || !isCount(b.bytes)
        || !HEX64.test(String(b.sha256))) bad(`runtime ${runtime.id}: a build needs os, arch, backend, asset, bytes and sha256`);
    }
  }
  const ids = new Set();
  for (const entry of stack.entries) {
    if (!isObject(entry) || !isText(entry.id)) { bad('an entry needs an id'); continue; }
    if (ids.has(entry.id)) bad(`entry ${entry.id}: duplicate id`);
    ids.add(entry.id);
    if (!['A', 'B', 'C', 'D'].includes(entry.option)) bad(`entry ${entry.id}: option must be A, B, C or D`);
    if (!isText(entry.label)) bad(`entry ${entry.id}: label is missing`);
    if (!Array.isArray(entry.tasks) || !entry.tasks.every(isText)) bad(`entry ${entry.id}: tasks must be a list of names`);
    if (entry.option === 'A') validateEntryA(entry, runtimes, bad);
  }
  return errors;
}

function validateEntryA(entry, runtimes, bad) {
  if (!runtimes.has(entry.runtime)) bad(`entry ${entry.id}: unknown runtime`);
  if (!isText(entry.maker)) bad(`entry ${entry.id}: maker is missing`);
  if (!isObject(entry.licence) || !isText(entry.licence.name)) bad(`entry ${entry.id}: licence needs a name`);
  if (!Array.isArray(entry.packages) || entry.packages.length === 0) { bad(`entry ${entry.id}: packages must be a non-empty list`); return; }
  for (const pkg of entry.packages) {
    if (!isObject(pkg) || !isText(pkg.id) || !isText(pkg.precision) || !Array.isArray(pkg.files) || pkg.files.length === 0) {
      bad(`entry ${entry.id}: a package needs id, precision and files`);
      continue;
    }
    for (const f of pkg.files) {
      if (!isObject(f) || !isText(f.repo) || !isText(f.revision) || !isText(f.path) || !isCount(f.bytes) || !HEX64.test(String(f.sha256))) {
        bad(`entry ${entry.id}: a file needs repo, revision, path, bytes and a sha256`);
      }
    }
  }
}

// ------------------------------------------------------------------------------------------------ fit rules

const LADDER = ['f16', 'q8_0', 'q6_k', 'q5_k_m', 'q4_k_m'];
const RANK = { f32: 0, f16: 0, bf16: 0, q8_0: 1, q6_k: 2, q5_k_m: 3, q4_k_m: 4 };
const VENDORS = [['nvidia', /nvidia|geforce|rtx|quadro|tesla/i], ['amd', /amd|radeon/i], ['intel', /intel|arc/i]];
const GPU_BACKENDS = { nvidia: ['cuda', 'vulkan'], amd: ['rocm', 'vulkan'], intel: ['vulkan'] };

const normArch = a => ({ x64: 'x64', amd64: 'x64', x86_64: 'x64', arm64: 'arm64', aarch64: 'arm64' })[String(a).toLowerCase()] ?? String(a).toLowerCase();

/** The facts of a sheet that the fit rules read, with the machine class label. */
export function deriveMachine(sheet) {
  const family = sheet.os.family;
  const arch = normArch(sheet.os.architecture);
  const gpus = sheet.gpus.filter(g => g.name !== 'not determined');
  const candidates = gpus.filter(g => g.kind === 'dedicated' && Number.isFinite(g.vramGiB) && g.vramGiB > 0)
    .map(g => ({ ...g, vendor: VENDORS.find(([, re]) => re.test(g.name))?.[0] ?? null }))
    .filter(g => g.vendor)
    .sort((a, b) => b.vramGiB - a.vramGiB);
  const apple = family === 'macos' && arch === 'arm64' && sheet.unifiedMemory === true && ['present', 'not determined'].includes(sheet.gpuBackends.metal);
  const gpu = apple ? null : candidates[0] ?? null;
  const machineClass = apple ? 'apple-silicon'
    : gpu?.vendor === 'nvidia' ? `nvidia-${gpu.vramGiB}gb`
      : gpu?.vendor === 'amd' ? 'amd'
        : gpu?.vendor === 'intel' ? 'intel-gpu' : 'cpu-only';
  const tool = name => sheet.tools.find(t => t.name === name)?.status ?? 'not determined';
  return {
    family, arch, apple, gpu, machineClass,
    memoryGiB: sheet.memoryGiB, freeMemoryGiB: sheet.freeMemoryGiB, freeDiskGiB: sheet.freeDiskGiB,
    backends: sheet.gpuBackends, uv: tool('uv'),
  };
}

const buildFor = (runtime, machine, backend) =>
  runtime.builds.find(b => b.os === machine.family && b.arch === machine.arch && b.backend === backend) ?? null;

/** The devices to try for a runtime on a machine, best first: `{ device, backend, build, availableGiB }` (empty when memory is unknown). */
export function deviceOptions(machine, runtime) {
  if (!Number.isFinite(machine.memoryGiB)) return [];
  const list = [];
  const cpu = () => {
    const build = buildFor(runtime, machine, 'cpu');
    if (build) list.push({ device: 'cpu', backend: 'cpu', build, availableGiB: Math.max(0, machine.memoryGiB - 4) });
  };
  if (machine.apple) {
    const build = buildFor(runtime, machine, 'metal');
    if (build) list.push({ device: 'metal', backend: 'metal', build, availableGiB: 0.65 * machine.memoryGiB });
    else cpu();
    return list;
  }
  if (machine.gpu) {
    for (const backend of GPU_BACKENDS[machine.gpu.vendor]) {
      const build = buildFor(runtime, machine, backend);
      if (machine.backends[backend] === 'present' && build) {
        list.push({ device: backend, backend, build, availableGiB: machine.gpu.vramGiB });
        break;
      }
    }
  }
  cpu();
  return list;
}

/** The packages of an entry in the order a device tries them (GPU and Metal: highest first; CPU: Q8_0 first). */
export function orderedPackages(entry, device) {
  const precisions = new Set(entry.packages.map(p => p.precision));
  let list = entry.packages.filter(p => Object.hasOwn(RANK, p.precision));
  if (list.some(p => p.precision !== 'f32')) list = list.filter(p => p.precision !== 'f32');
  if (precisions.has('f16')) list = list.filter(p => p.precision !== 'bf16');
  list = list.map((p, i) => ({ p, i })).sort((a, b) => RANK[a.p.precision] - RANK[b.p.precision] || a.i - b.i).map(x => x.p);
  if (device === 'cpu') {
    const top = list.filter(p => RANK[p.precision] === 0);
    return [...list.filter(p => RANK[p.precision] !== 0), ...top];
  }
  return list;
}

/** Total bytes of a package. */
export const packageBytes = pkg => pkg.files.reduce((sum, f) => sum + f.bytes, 0);
/** Memory needed in GiB for a package: size x 1.25 + 1. */
export const memoryNeedGiB = pkg => (packageBytes(pkg) / GIB) * 1.25 + 1;

/** Setup minutes: ceil of the download time at 100 Mbit/s plus the runtime's own setup minutes. */
export function setupMinutes(downloadBytes, runtimeMinutes) {
  return Math.ceil(((downloadBytes / 1e9) * 8 * 1000) / 100 / 60) + runtimeMinutes;
}

/** Memory fit of one package: the first device that holds it. Returns `{ device, availableGiB, needGiB, verdict }`. */
export function fitPackage(machine, runtime, entry, pkg) {
  const needGiB = memoryNeedGiB(pkg);
  if (!Number.isFinite(machine.memoryGiB)) return { device: null, availableGiB: null, needGiB, verdict: 'unknown', reason: 'memory unknown' };
  const options = deviceOptions(machine, runtime);
  if (options.length === 0) return { device: null, availableGiB: null, needGiB, verdict: 'no-fit', reason: 'no runtime build' };
  for (const o of options) {
    if (needGiB <= o.availableGiB) return { device: o.device, availableGiB: o.availableGiB, needGiB, verdict: o.device === 'cpu' ? 'fits-slow' : 'fits', reason: null };
  }
  return { device: options[0].device, availableGiB: options[0].availableGiB, needGiB, verdict: 'no-fit', reason: 'memory' };
}

/**
 * Pick the package for one entry on a machine: devices best first, rungs highest first, free disk checked on the way.
 * `usedBytes` is what earlier picks already take (`bytes` of files) and `runtimesCounted` the runtime builds already counted.
 */
export function pickEntry(machine, runtime, entry, { usedDiskBytes = 0, buildsCounted = new Set() } = {}) {
  if (!Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  const options = deviceOptions(machine, runtime);
  if (options.length === 0) return { verdict: 'no-fit', reason: 'no runtime build', notes: [] };
  let diskBlocked = false;
  for (const o of options) {
    for (const pkg of orderedPackages(entry, o.device)) {
      const needGiB = memoryNeedGiB(pkg);
      if (needGiB > o.availableGiB) continue;
      const bytes = packageBytes(pkg);
      const buildBytes = buildsCounted.has(o.build.asset) ? 0 : o.build.bytes;
      const diskNeedBytes = bytes * 1.2 + buildBytes;
      if (Number.isFinite(machine.freeDiskGiB) && (usedDiskBytes + diskNeedBytes) / GIB > machine.freeDiskGiB) { diskBlocked = true; continue; }
      const notes = [];
      if (Number.isFinite(machine.freeMemoryGiB) && machine.freeMemoryGiB < needGiB) notes.push('close other programs first');
      if (!Number.isFinite(machine.freeDiskGiB)) notes.push('free disk unknown');
      return {
        verdict: o.device === 'cpu' ? 'fits-slow' : 'fits', reason: null, pkg, device: o.device, build: o.build,
        needGiB, availableGiB: o.availableGiB, downloadBytes: bytes, buildBytes, diskNeedBytes, notes,
      };
    }
  }
  return { verdict: 'no-fit', reason: diskBlocked ? 'disk' : 'memory', notes: [] };
}

// ------------------------------------------------------------------------------------------------ real dependencies

/** File dependencies on the real file system only (no process, no network): what the tests build on. */
export function fsDeps() {
  const safely = fn => { try { return fn(); } catch { return null; } };
  return {
    cwd: () => process.cwd(),
    readText: file => safely(() => fs.readFileSync(file, 'utf8')),
    realpath: file => fs.realpathSync(file),
    lstat: file => fs.lstatSync(file),
    mkdir: dir => fs.mkdirSync(dir, { recursive: true }),
    writeNew: (file, text) => fs.writeFileSync(file, text, { flag: 'wx' }),
    rename: (from, to) => fs.renameSync(from, to),
    unlink: file => fs.unlinkSync(file),
    hashFile: file => sha256File(file),
    readDir: dir => fs.readdirSync(dir),
    isFile: file => safely(() => fs.statSync(file).isFile()) === true,
    isDir: dir => safely(() => fs.statSync(dir).isDirectory()) === true,
  };
}

/** Stream a file through SHA-256; resolves `{ bytes, sha256 }`. */
export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    let bytes = 0;
    const stream = fs.createReadStream(file);
    stream.on('data', chunk => { hash.update(chunk); bytes += chunk.length; });
    stream.on('error', reject);
    stream.on('end', () => resolve({ bytes, sha256: hash.digest('hex') }));
  });
}

/** The real dependencies of the command lines: file system, process runner, fetch and the HTTPS downloader. */
export function defaultDeps() {
  const env = process.env;
  return {
    ...fsDeps(),
    platform: process.platform,
    arch: os.arch(),
    env,
    now: () => Date.now(),
    monotonic: () => performance.now(),
    freemem: () => os.freemem(),
    homedir: () => os.homedir(),
    hostname: () => os.hostname(),
    username: () => os.userInfo().username,
    resolve: cmd => resolveOnPath(cmd, env, process.platform),
    run: realRunner(env, process.platform),
    fetch: (...args) => globalThis.fetch(...args),
    download: async (url, dest) => {
      const res = await globalThis.fetch(url, { redirect: 'follow' });
      if (!res.ok || !res.body) throw new Error(`download failed (${res.status})`);
      await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(dest, { flags: 'wx' }));
    },
  };
}

/** Run a command line function as a script: print its `{ code, out, err }` and exit. */
export function runMain(importMetaUrl, cli) {
  let isMain = false;
  try { isMain = !!process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(importMetaUrl)); } catch { isMain = false; }
  if (!isMain) return;
  Promise.resolve()
    .then(() => cli(process.argv.slice(2), defaultDeps()))
    .then(r => {
      const finish = () => process.exit(r.code);
      const writeErr = () => (r.err ? process.stderr.write(r.err, finish) : finish());
      if (r.out) process.stdout.write(r.out, writeErr); else writeErr();
    })
    .catch(error => {
      process.stderr.write(`failed (${typeof error?.code === 'string' ? error.code : 'error'}); nothing more was done\n`, () => process.exit(1));
    });
}

export { LADDER };
