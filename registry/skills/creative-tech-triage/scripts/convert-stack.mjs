#!/usr/bin/env node
/**
 * convert-stack: turn the maker's verified original safetensors files of a 3D option A entry into the GGUF files the runtime
 * loads, with the runtime's own converter scripts at its pinned commit, in a project-local Python environment made by `uv`.
 * Node 20+, built-ins only.
 *
 *   node convert-stack.mjs --stack <json> --project <dir> --entry <id> [--package <id>] [--sheet <json>] [--dry-run]
 *                          [--delete-originals]
 *
 * The consent journey is the one of fetch-stack (D20, D22) plus this step's own go-ahead: `conversionApproved` in the project
 * record, because the maker's converter runs on this computer. `--delete-originals` needs its own recorded yes
 * (`deleteOriginalsApproved`). The script never installs uv, Python, a compiler or a CUDA toolkit, never uses sudo, never passes
 * a token, fetches the two converter scripts only from the 40-character runtime commit, and installs only hash-pinned wheels
 * (`--require-hashes --no-deps --only-binary :all:`). The originals are hard-linked into the layout the converter reads, never
 * copied: a copy would double the disk peak.
 * `--dry-run` prints the plan and touches nothing. The disk figure and the 20 GB go-ahead count the peak:
 * (originals + F16 + quantized files) x 1.1, plus what the project already holds for 3D.
 * The converted files are not pinned by hash: the first conversion records size and SHA-256 in media/models/3d/converted.json,
 * a later one is compared with the record (and with `convert.expected` once a maintainer pilot has added it).
 *
 * Exit codes: 0 done, 2 refused (nothing was written), 3 a converted or fetched file did not verify (its run folder is removed and
 * nothing published changes), 4 stopped after the run folder was made: a command failed or the publish did not complete; the
 * message lists what was kept and what was removed.
 */
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  GIB, HEX40, HEX64, LARGE_DOWNLOAD_BYTES, cleanLabel, deriveMachine, entryLicences, isInside, isValidDate, loadSheet, loadStack,
  nearestRealpath, packageBytes, parseArgv, parseJson, planWrite, resolveCommand, round2, runMain, writeAtomic,
} from './lib.mjs';
import { DISK_FACTOR, conversionBytes, convertedBytes, pickEntry3d, validate3dEntry } from './fit-3d.mjs';
import { MANIFEST_SCHEMA } from './fetch-stack.mjs';
import { fileTarget } from './lib.mjs';

export const CONVERTED_SCHEMA = 'creative-tech-triage-converted/1';
const VENV_TIMEOUT_MS = 10 * 60 * 1000;
const PIP_TIMEOUT_MS = 20 * 60 * 1000;
const CONVERT_TIMEOUT_MS = 60 * 60 * 1000;
const QUANTIZE_TIMEOUT_MS = 30 * 60 * 1000;
const UV_URL = 'https://docs.astral.sh/uv/getting-started/installation/';
const STATUS = 'recorded, not pinned';
const ENV_ALLOW = ['PATH', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'PATHEXT', 'LANG', 'LC_ALL'];
const PRECISIONS = ['f16', 'q8_0', 'q4_0'];
const QUANT_ARGS = { q8_0: 'Q8_0', q4_0: 'Q4_0' };
const FETCH_TIMEOUT_MS = 2 * 60 * 1000;
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SCRIPT_PATH = /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*\.py$/;
const COMPONENT = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const PIP_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const PIP_VERSION = /^[0-9][0-9A-Za-z.!+_-]*$/;
const GGUF_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.gguf$/;

const posix = file => file.replace(/\\/g, '/');
const usage = message => ({ code: 2, out: '', err: `${message}\n\n${HELP}` });
const refuse = message => ({ code: 2, out: '', err: `refused: ${message}\n` });
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isCount = v => Number.isInteger(v) && v >= 0;
const isText = v => typeof v === 'string' && v.trim() !== '';
const safeRelative = p => typeof p === 'string' && p !== '' && p.split('/').every(s => SEGMENT.test(s));

const HELP = `convert-stack: convert the verified original files of a 3D option A entry into the GGUF files the runtime loads.

  node convert-stack.mjs --stack <json> --project <dir> --entry <id> [--package <id>] [--sheet <json>] [--dry-run]
                         [--delete-originals]

The maker's converter runs on this computer in a project-local Python environment made by uv; uv is never installed by this script.
Exit codes: 0 done, 2 refused (nothing was written), 3 a converted or fetched file did not verify (nothing published changes),
4 stopped after the run folder was made: the message lists what was kept and what was removed.
`;

/**
 * Where a verified original lives in the project: the manifest row's `target` (relative to the models folder; an older row without
 * one reads as target = path), which must equal where lib.mjs `fileTarget` puts that file for the entry (per-repository folders
 * for an entry with `makers`). A row that points anywhere else, or at a path that is not plain and relative, gives null.
 */
export function originalPath(projectAbs, modelsDir, row, entry) {
  if (!safeRelative(row?.path)) return null;
  const target = row.target ?? row.path;
  if (!safeRelative(target)) return null;
  if (entry && target !== fileTarget(modelsDir, entry, row).rel) return null;
  return path.join(modelsDir, ...target.split('/'));
}

/** The few parent variables a call may inherit (an allowlist; on Windows the names are matched without regard to case). */
export function allowedEnv(env, platform) {
  const out = {};
  for (const name of ENV_ALLOW) {
    const key = platform === 'win32' ? Object.keys(env ?? {}).find(k => k.toUpperCase() === name) : name;
    if (key !== undefined && typeof env?.[key] === 'string') out[name] = env[key];
  }
  return out;
}

/**
 * The runner of the converter: no shell, no batch shim, an argument array, a timeout, the allowlisted parent environment
 * (PATH and the few system variables), plus the variables of the call. Result as lib's safeRunner:
 * `{ status: 'ok'|'missing'|'timeout'|'error'|'refused', code, out, stdout }`.
 */
export function makeEnvRunner(env, platform, execFn = execFile) {
  const base = allowedEnv(env, platform);
  return (cmd, args, { timeoutMs, env: extra = {}, cwd = os.tmpdir() } = {}) => new Promise(resolveRun => {
    if (platform === 'win32' && /\.(cmd|bat)$/i.test(cmd)) {
      resolveRun({ status: 'refused', code: null, out: '', stdout: '', reason: `${path.basename(cmd)} is a .cmd/.bat script; batch shims are refused` });
      return;
    }
    try {
      execFn(cmd, args, {
        env: { ...base, NO_COLOR: '1', PYTHONUNBUFFERED: '1', ...extra }, timeout: timeoutMs, windowsHide: true, shell: false,
        cwd, maxBuffer: 8 * 1024 * 1024, killSignal: 'SIGKILL',
      }, (error, stdout, stderr) => {
        const text = { stdout: String(stdout ?? ''), out: `${stdout ?? ''}\n${stderr ?? ''}`.slice(0, 65536) };
        if (!error) { resolveRun({ status: 'ok', code: 0, ...text }); return; }
        if (error.code === 'ENOENT') { resolveRun({ status: 'missing', code: null, out: '', stdout: '' }); return; }
        if (error.killed) { resolveRun({ status: 'timeout', code: null, out: '', stdout: '' }); return; }
        if (Number.isInteger(error.code)) { resolveRun({ status: 'ok', code: error.code, ...text }); return; }
        resolveRun({ status: 'error', code: null, out: '', stdout: '' });
      });
    } catch (error) {
      resolveRun({ status: error?.code === 'ENOENT' ? 'missing' : 'error', code: null, out: '', stdout: '' });
    }
  });
}

function checkSafePath(deps, rootAbs, targetAbs, what) {
  if (!isInside(rootAbs, targetAbs)) return `the ${what} path must stay inside the project`;
  const rel = path.relative(rootAbs, targetAbs);
  let cursor = rootAbs;
  for (const part of rel ? rel.split(path.sep) : []) {
    cursor = path.join(cursor, part);
    let st = null;
    try { st = deps.lstat(cursor); } catch { /* not created yet */ }
    if (st?.isSymbolicLink()) return `the ${what} path is, or sits below, a link; links are not followed`;
  }
  try {
    if (!isInside(nearestRealpath(deps, rootAbs), nearestRealpath(deps, targetAbs))) return `the ${what} path resolves outside the project`;
  } catch { /* lexical check stands */ }
  return null;
}

function projectPath(deps, input) {
  const cwd = path.resolve(deps.cwd());
  const abs = path.resolve(cwd, input);
  if (!isInside(cwd, abs)) return { error: 'the project folder must be inside the current folder' };
  let cursor = abs;
  for (;;) {
    let st = null;
    try { st = deps.lstat(cursor); } catch { /* not there yet */ }
    if (st?.isSymbolicLink()) return { error: 'the project folder is, or sits below, a link; links are not followed' };
    if (cursor === cwd) break;
    const up = path.dirname(cursor);
    if (up === cursor) break;
    cursor = up;
  }
  try {
    if (!isInside(deps.realpath(cwd), deps.realpath(abs))) return { error: 'the project folder must be inside the current folder' };
  } catch { /* the lexical check stands */ }
  return { abs };
}

function readRecord(deps, projectAbs, modality) {
  const recFile = path.join(projectAbs, 'media', 'project.json');
  const linkErr = checkSafePath(deps, projectAbs, recFile, 'project record');
  if (linkErr) return { error: linkErr };
  const text = deps.readText(recFile);
  if (text === null || text === undefined) return { error: 'D20: there is no project record yet (media/project.json); ask the A-D question first' };
  let parsed;
  try { parsed = parseJson(text); } catch { return { error: 'the project record media/project.json is not valid JSON' }; }
  const record = parsed?.triage?.[modality];
  if (!isObject(record)) return { error: `D20: the project record has no triage.${modality} answer; ask the A-D question first` };
  return { record };
}

/** A recorded yes of this step: `{ on: <valid date>, answeredBy: 'user' }`. */
const approved = value => isObject(value) && isValidDate(value.on) && value.answeredBy === 'user';

/** The problems of the convert block and the package for this entry (empty when the run can go on). */
function convertProblems(entry, pkg, runtime) {
  const c = entry.convert;
  if (!isObject(c)) return ['the entry has no convert block'];
  const bad = [];
  if (!Array.isArray(entry.packages) || !entry.packages.every(p => isObject(p) && PRECISIONS.includes(p.precision))) bad.push('every package precision must be one of f16, q8_0, q4_0');
  if (!isObject(c.quantTypes) || Object.entries(c.quantTypes).some(([k, v]) => QUANT_ARGS[k] !== v)) bad.push('convert.quantTypes must be exactly the fixed quantizer types (q8_0: Q8_0, q4_0: Q4_0)');
  if (Array.isArray(entry.packages) && entry.packages.some(p => !Array.isArray(p?.stages) || p.stages.some(st => !Array.isArray(st?.loads)
    || st.loads.some(l => !isObject(l) || typeof l.name !== 'string' || !GGUF_NAME.test(l.name) || l.name.includes('..'))))) {
    bad.push('a stage loads a name that is not a plain .gguf file name');
  }
  if (!isObject(runtime) || !HEX40.test(String(runtime.commit))) bad.push('the runtime is not pinned to a 40-character commit');
  if (!Array.isArray(c.scripts) || c.scripts.length < 1 || !c.scripts.every(s => isObject(s) && SCRIPT_PATH.test(String(s.path)) && isCount(s.bytes) && HEX64.test(String(s.sha256)))) {
    bad.push('convert.scripts must list each script with path, bytes and sha256');
  }
  if (!Array.isArray(c.requirements) || c.requirements.length < 1 || !c.requirements.every(r => isObject(r) && PIP_NAME.test(String(r.name)) && PIP_VERSION.test(String(r.version))
    && Array.isArray(r.sha256) && r.sha256.length >= 1 && r.sha256.every(h => HEX64.test(String(h))))) {
    bad.push('convert.requirements must pin each package with a version and at least one sha256');
  }
  const cmd = c.command?.convert;
  if (!Array.isArray(cmd) || cmd.length < 2 || !SCRIPT_PATH.test(String(cmd[0])) || !cmd.slice(1).every(a => COMPONENT.test(String(a)))) bad.push('convert.command.convert must be a script and its component names');
  else if (!c.scripts?.some?.(s => s.path === cmd[0])) bad.push('convert.command.convert names a script that convert.scripts does not list');
  if (pkg.precision !== 'f16') {
    const q = c.command?.quantize?.[0];
    if (c.quantizeFrom !== 'f16') bad.push('convert.quantizeFrom must be f16');
    if (!SCRIPT_PATH.test(String(q)) || !c.scripts?.some?.(s => s.path === q)) bad.push('convert.command.quantize must name a listed script');
    if (c.quantTypes?.[pkg.precision] !== QUANT_ARGS[pkg.precision]) bad.push(`convert.quantTypes has no type for ${cleanLabel(pkg.precision)}`);
  }
  if (!isCount(c.pypiDownloadBytes) || !isObject(c.minutes) || !isCount(c.minutes.environment) || !isCount(c.minutes.convertF16) || !isCount(c.minutes.quantizeEach)) {
    bad.push('convert.pypiDownloadBytes and convert.minutes must be whole numbers');
  }
  if (!Array.isArray(entry.layout?.files) || entry.layout.files.length === 0 || !entry.layout.files.every(f => isObject(f) && isText(f.repo) && isText(f.path) && safeRelative(f.as))) {
    bad.push('the layout must list each original with its repo, path and a plain relative "as"');
  } else if (entry.layout.files.some(f => !pkg.files.some(p => p.repo === f.repo && p.path === f.path))) bad.push('the layout names a file the package does not hold');
  const stageErrors = validate3dEntry(entry);
  if (stageErrors.length) bad.push('the stage figures of the entry are not valid');
  return bad;
}

/** The requirements file: one pinned name and version per package, one --hash line per wheel hash (LF line ends). */
export function requirementsText(requirements) {
  return `${requirements.map(r => [
    `${r.name}==${r.version} \\`,
    ...r.sha256.map((h, i) => `    --hash=sha256:${String(h).toLowerCase()}${i < r.sha256.length - 1 ? ' \\' : ''}`),
  ].join('\n')).join('\n')}\n`;
}

const sha256Text = text => crypto.createHash('sha256').update(text).digest('hex');
const base = p => p.split('/').pop();

async function hashIfThere(deps, file) {
  let st;
  try { st = deps.lstat(file); } catch (error) { return error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || !error?.code ? null : { unreadable: true }; }
  if (st.isSymbolicLink()) return { link: true };
  if (!st.isFile()) return { nonFile: true };
  try { const h = await deps.hashFile(file); return { bytes: h.bytes, sha256: String(h.sha256).toLowerCase() }; } catch { return { unreadable: true }; }
}

const canonical = v => (Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : isObject(v) ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v));
/** The digest the go-ahead is bound to: the runtime pin, the convert block and the layout block of the entry. */
export function convertDigest(entry, runtime) {
  return crypto.createHash('sha256').update(canonical({ runtime: { name: runtime.name, commit: runtime.commit }, convert: entry.convert, layout: entry.layout })).digest('hex');
}
const sha256Bytes = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const ranOk = r => r?.status === 'ok' && r.code === 0;
const why = r => (r?.status === 'ok' ? `exit code ${r.code}` : r?.status ?? 'error');
const unique = list => [...new Set(list)];

/** The manifest of fetch-stack for the modality: `{ rows, text }`, or `{ error }`. */
function readManifest(deps, modelsDir, modality) {
  const text = deps.readText(path.join(modelsDir, 'manifest.json'));
  if (text === null || text === undefined) return { error: 'no manifest of fetched files is in the project; run fetch-stack first' };
  let parsed;
  try { parsed = parseJson(text); } catch { return { error: 'the manifest media/models/3d/manifest.json is not valid JSON; run fetch-stack first' }; }
  if (parsed?.schema !== MANIFEST_SCHEMA || parsed.modality !== modality || !Array.isArray(parsed.files)) return { error: 'the manifest is not one of fetch-stack; run fetch-stack first' };
  return { rows: parsed.files.filter(f => isObject(f) && typeof f.repo === 'string' && typeof f.path === 'string'), manifest: parsed };
}

/** Read the record of converted files; `{ record }` (an empty one when there is none yet) or `{ error }`. */
function readConverted(deps, file, entry, commit) {
  const text = deps.readText(file);
  if (text === null || text === undefined) return { record: null };
  if (text.trim() === '') return { error: 'converted.json is empty; move it aside and run again' };
  let parsed;
  try { parsed = parseJson(text); } catch { return { error: 'converted.json is not valid JSON; move it aside and run again' }; }
  if (parsed?.schema !== CONVERTED_SCHEMA || !isObject(parsed.packages)) return { error: 'converted.json was not written by this script; move it aside and run again' };
  if (parsed.entry !== entry.id || parsed.runtimeCommit !== commit) return { error: 'converted.json belongs to another entry or runtime commit, so its files cannot be compared; move it aside and run again' };
  for (const [precision, p] of Object.entries(parsed.packages)) {
    const names = new Set();
    const sound = PRECISIONS.includes(precision) && isObject(p) && Array.isArray(p.files) && p.files.every(f => isObject(f) && typeof f.name === 'string'
      && GGUF_NAME.test(f.name) && !f.name.includes('..') && !names.has(f.name) && names.add(f.name) && isCount(f.bytes) && HEX64.test(String(f.sha256)));
    if (!sound) return { error: 'converted.json lists a precision or file that is not valid; move it aside and run again' };
  }
  return { record: parsed };
}

/** Run the command line against `deps`; returns `{ code, out, err }` and prints nothing itself. */
export async function runCli(argv, deps) {
  const state = { durable: false, kept: [], removed: [], planText: '', cleanup: () => {} };
  try {
    return await runInner(argv, deps, state);
  } catch (error) {
    try { state.cleanup(); } catch { /* reported below by what is left */ }
    const exit = state.durable ? 4 : 3;
    const lines = [`${exit === 4 ? 'stopped after writing: ' : ''}failed unexpectedly (${typeof error?.code === 'string' ? error.code : 'error'})${exit === 4 ? '' : '; nothing was written'}`];
    if (exit === 4) lines.push(`kept: ${state.kept.length ? state.kept.join(', ') : 'none'}`, `removed: ${state.removed.length ? state.removed.join(', ') : 'none'}`);
    return { code: exit, out: state.planText ? `${state.planText}\n` : '', err: `${lines.join('\n')}\n` };
  }
}

async function runInner(argv, deps, state) {
  if (argv[0] === 'help' || argv[0] === '--help') return { code: 0, out: HELP, err: '' };
  const parsed = parseArgv(argv, { stack: 'value', project: 'value', entry: 'value', package: 'value', sheet: 'value', 'dry-run': 'bool', 'delete-originals': 'bool' });
  if (parsed.error) return usage(parsed.error);
  const { opts } = parsed;
  if (parsed.positionals.length) return usage('unexpected argument');
  if (!opts.stack || !opts.project || !opts.entry) return usage('--stack, --project and --entry are required');
  const given = deps;
  deps = {
    link: (from, to) => fs.linkSync(from, to), mkdirNew: dir => fs.mkdirSync(dir), rmdir: dir => fs.rmdirSync(dir),
    removeTree: dir => fs.rmSync(dir, { recursive: true, force: true }),
    runEnv: makeEnvRunner(given.env, given.platform),
    runId: () => `${Number(given.now()).toString(36)}-${process.pid}-${crypto.randomBytes(4).toString('hex')}`,
    fetchBytes: async (url, { timeoutMs }) => {
      const res = await globalThis.fetch(url, { redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
      if (res.status !== 200) throw new Error('status');
      return Buffer.from(await res.arrayBuffer());
    },
    ...given,
  };
  const cwd = path.resolve(deps.cwd());
  const rel = abs => posix(path.relative(cwd, abs));
  const loaded = loadStack(deps, path.resolve(cwd, opts.stack));
  if (loaded.error) return { code: 1, out: '', err: `${loaded.error}\n` };
  const { stack } = loaded;

  // 1. The entry, its convert block and the package.
  const entry = stack.entries.find(e => e.id === opts.entry);
  if (stack.modality !== '3d' || !entry || entry.option !== 'A' || !isObject(entry.convert)) {
    return refuse('--entry must be an option A entry of the 3D stack that has a convert block');
  }
  const runtime = stack.runtimes.find(r => r.id === entry.runtime);
  let machine = null;
  if (opts.sheet) {
    const sheet = loadSheet(deps, path.resolve(cwd, opts.sheet));
    if (sheet.error) return { code: 1, out: '', err: `${sheet.error}\n` };
    machine = deriveMachine(sheet.sheet);
  }
  let pkg;
  if (opts.package) {
    pkg = entry.packages.find(p => p.id === opts.package);
    if (!pkg) return refuse(`the entry ${cleanLabel(entry.id)} has no package ${cleanLabel(opts.package)}`);
  } else if (machine) {
    const pick = pickEntry3d(machine, runtime, entry);
    if (pick.verdict === 'unknown') return refuse(`${cleanLabel(entry.id)}: memory is unknown`);
    if (!pick.pkg) return refuse(pick.reason === 'disk' ? 'free disk is below what the conversion needs at its peak' : `${cleanLabel(entry.id)} does not fit this computer (${pick.reason})`);
    pkg = pick.pkg;
  } else pkg = entry.packages[0];
  const problems = convertProblems(entry, pkg, runtime);
  if (problems.length) return refuse(`the stack's convert block is not usable: ${problems[0]}`);
  const convert = entry.convert;

  // 2. The project path.
  const project = projectPath(deps, opts.project);
  if (project.error) return refuse(project.error);

  // 3. Consent: D20, D22 and the go-ahead of this step.
  const read = readRecord(deps, project.abs, stack.modality);
  if (read.error) return refuse(read.error);
  const { record } = read;
  if (record.pick !== 'A') return refuse('D20: the recorded pick is not option A');
  if (record.answeredBy !== 'user') return refuse('D20: the recorded answer did not come from the user (a timeout is not consent)');
  const accepted = Array.isArray(record.licenceAccepted) ? record.licenceAccepted : [];
  for (const name of new Set(entryLicences(entry).map(l => l.licence.name))) {
    if (!accepted.some(a => a?.entry === entry.id && a?.licence === name && isValidDate(a?.on))) {
      return refuse(`D22: the licence ${entry.licences ? `${cleanLabel(name)} ` : ''}of ${entry.label} has not been accepted in the project record`);
    }
  }
  if (!approved(record.conversionApproved)) {
    return refuse("the conversion has its own go-ahead (conversionApproved, answered by the user): the maker's converter runs on this computer in a project-local Python environment");
  }
  if (opts['delete-originals'] && !approved(record.deleteOriginalsApproved)) {
    return refuse('deleting the originals has its own go-ahead (deleteOriginalsApproved, answered by the user)');
  }

  const digest = convertDigest(entry, runtime);

  // 4. uv.
  const uvPath = deps.resolve?.('uv');
  if (!uvPath) {
    return refuse(`uv was not found. Install uv yourself, in your own terminal, from ${UV_URL} and run this again; this script never installs uv, Python, a compiler or a CUDA toolkit and never uses sudo`);
  }
  if (/\.(cmd|bat)$/i.test(uvPath)) return refuse('uv resolved to a .cmd/.bat script; batch shims are refused');

  // 5. The originals: listed in the manifest and re-hashed against the stack.
  const modelsDir = path.join(project.abs, 'media', 'models', stack.modality);
  const manifest = readManifest(deps, modelsDir, stack.modality);
  if (manifest.error) return refuse(manifest.error);
  const originals = [];
  for (const file of pkg.files) {
    const row = manifest.rows.find(r => r.repo === file.repo && r.path === file.path);
    if (!row) return refuse(`${cleanLabel(file.path)} of ${cleanLabel(file.repo)} is not in the manifest; run fetch-stack first`);
    const abs = originalPath(project.abs, modelsDir, { ...row, repo: file.repo, path: file.path }, entry);
    if (!abs) return refuse(`the manifest gives ${cleanLabel(file.path)} an unsafe location; run fetch-stack first`);
    const pathErr = checkSafePath(deps, project.abs, abs, 'original');
    if (pathErr) return refuse(pathErr);
    originals.push({ file, abs });
  }
  for (const { file, abs } of originals) {
    const got = await hashIfThere(deps, abs);
    if (!got) return refuse(`${cleanLabel(file.path)} of ${cleanLabel(file.repo)} is missing; run fetch-stack first`);
    if (got.link || got.nonFile || got.unreadable || got.bytes !== file.bytes || got.sha256 !== file.sha256.toLowerCase()) {
      return refuse(`${cleanLabel(file.path)} of ${cleanLabel(file.repo)} does not match the stack; run fetch-stack first (with --replace-mismatched)`);
    }
  }

  // 6. The peak: originals + F16 + quantized files, x 1.1.
  const originalsBytes = packageBytes(pkg);
  const peakBytes = (originalsBytes + conversionBytes(entry, pkg)) * DISK_FACTOR;
  if (machine && Number.isFinite(machine.freeDiskGiB) && peakBytes / GIB > machine.freeDiskGiB) {
    return refuse(`free disk is below the ${round2(peakBytes / GIB)} GiB the conversion needs at its peak`);
  }
  const convertedFile = path.join(modelsDir, 'converted.json');
  const existing = readConverted(deps, convertedFile, entry, runtime.commit);
  if (existing.error) return refuse(existing.error);
  const convertedPlan = planWrite(deps, convertedFile, CONVERTED_SCHEMA, 'converted record');
  if (convertedPlan.error) return refuse(convertedPlan.error);
  const ownRows = new Set(pkg.files.map(f => `${f.repo}/${f.path}`));
  const heldOther = manifest.rows.filter(r => !ownRows.has(`${r.repo}/${r.path}`) && isCount(r.bytes)).reduce((sum, r) => sum + r.bytes, 0)
    + Object.entries(existing.record?.packages ?? {}).filter(([precision]) => precision !== 'f16' && precision !== pkg.precision)
      .reduce((sum, [, p]) => sum + (Array.isArray(p?.files) ? p.files.reduce((a, f) => a + (isCount(f.bytes) ? f.bytes : 0), 0) : 0), 0);
  if (peakBytes + heldOther > LARGE_DOWNLOAD_BYTES && record.largeDownloadApproved !== true) {
    return refuse(`O2: the conversion peaks at ${round2(peakBytes / 1e9)} GB${heldOther > 0 ? ` and the project already holds ${round2(heldOther / 1e9)} GB for ${stack.modality}` : ''}, above 20 GB, and needs its own go-ahead (largeDownloadApproved)`);
  }

  // The places this run writes, checked before anything is written.
  const convertDir = path.join(modelsDir, '.convert');
  const ggufDir = path.join(modelsDir, 'gguf');
  const names = unique(pkg.stages.flatMap(s => s.loads.map(l => l.name)));
  if (names.some(n => !GGUF_NAME.test(n))) return refuse('a converted file name in the stack is not a plain .gguf name');
  const precisions = pkg.precision === 'f16' ? ['f16'] : ['f16', pkg.precision];
  const targets = [
    [modelsDir, 'models'], [convertDir, 'conversion'], [convertedFile, 'converted record'], [path.join(modelsDir, 'manifest.json'), 'manifest'],
    ...precisions.flatMap(p => names.map(n => [path.join(ggufDir, p, n), n])),
  ];
  for (const [target, label] of targets) {
    const err = checkSafePath(deps, project.abs, target, label);
    if (err) return refuse(err);
  }

  // The plan, in the words the user is told.
  const quantizeRuns = pkg.precision === 'f16' ? 0 : names.length;
  const minutes = convert.minutes.environment + convert.minutes.convertF16 + convert.minutes.quantizeEach * quantizeRuns;
  const keep = !opts['delete-originals'];
  const planText = [
    `${entry.label}, package ${cleanLabel(pkg.id)} (${cleanLabel(pkg.precision)}): ${names.length} converted file(s) into ${rel(path.join(ggufDir, pkg.precision))}`,
    `- the maker's converter (${convert.scripts.length} scripts at commit ${runtime.commit.slice(0, 12)}) runs on this computer in a project-local Python environment made by uv, in a fresh private folder ${rel(convertDir)}/run-<id>, removed when the run ends; nothing is installed machine-wide`,
    `- from PyPI, hash-pinned wheels only: ${convert.requirements.map(r => `${r.name} ${r.version}`).join(', ')}; about ${round2(convert.pypiDownloadBytes / 1e6)} MB. ${convert.pypiNote ?? ''}`.trim(),
    `- expected time: about ${minutes} minutes (heuristic, unverified)`,
    `- disk at the peak: ${round2(peakBytes / 1e9)} GB (the originals, the F16 files${pkg.precision === 'f16' ? '' : ' and the quantized files'}, x ${DISK_FACTOR}); ${machine && Number.isFinite(machine.freeDiskGiB) ? `free disk ${machine.freeDiskGiB} GiB` : 'free disk unknown (no sheet given)'}`,
    `- the originals are linked, not copied, and ${keep ? 'stay in the project after the conversion (--delete-originals removes them)' : 'are removed after a successful conversion (your recorded yes)'}`,
    `- approval digest: ${digest}`,
    `- the converted files are recorded in ${rel(convertedFile)} (${STATUS}: a local conversion is not pinned by hash)`,
  ].join('\n');
  if (opts['dry-run']) return { code: 0, out: `dry run, nothing was touched or run:\n${planText}\n`, err: '' };

  // The go-ahead is bound to the code that will run (the digest of the runtime pin, the convert block and the layout block).
  if (record.conversionApproved.convertDigest !== digest) {
    return refuse('the stack changed since the go-ahead (the approval digest no longer matches); run --dry-run, read the plan again and give the go-ahead again');
  }

  // A fresh private folder for this run; never reused.
  const runId = String(deps.runId());
  if (!RUN_ID.test(runId)) return refuse('the run identifier is not a plain name');
  const runDir = path.join(convertDir, `run-${runId}`);
  if (!isInside(convertDir, runDir)) return refuse('the run folder must stay inside the conversion folder');
  const exists = file => { try { deps.lstat(file); return true; } catch (error) { return !(error?.code === 'ENOENT' || error?.code === 'ENOTDIR'); } };
  if (exists(runDir)) return refuse(`the run folder ${rel(runDir)} already exists; a run never reuses one, so remove it yourself or run again`);
  const toolsDir = path.join(runDir, 'tools');
  const inputDir = path.join(runDir, 'input');
  const envDir = path.join(runDir, 'venv');
  const reqFile = path.join(runDir, 'requirements.txt');
  const outRoot = path.join(runDir, 'out');
  const prevRoot = path.join(runDir, 'previous');
  const python = path.join(envDir, ...(deps.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
  const tmpDir = path.join(runDir, 'tmp');
  const homeDir = path.join(runDir, 'home');
  const baseEnv = allowedEnv(deps.env, deps.platform);
  const envFor = outDir => ({
    ...baseEnv, UV_NO_CONFIG: '1', UV_PYTHON_DOWNLOADS: 'never', UV_CACHE_DIR: path.join(runDir, 'uv-cache'),
    TMP: tmpDir, TEMP: tmpDir, TMPDIR: tmpDir, HOME: homeDir, USERPROFILE: homeDir, NO_COLOR: '1', PYTHONUNBUFFERED: '1',
    TRELLIS_FAMILY: 'trellis', TRELLIS_MODELS: inputDir, TRELLIS_GGUF_OUT: outDir,
  });
  for (const [target, label] of [[runDir, 'run folder'], [toolsDir, 'tools'], [inputDir, 'input'], [envDir, 'environment'], [reqFile, 'requirements'], [outRoot, 'output'],
    ...convert.scripts.map(s => [path.join(toolsDir, base(s.path)), s.path]), ...entry.layout.files.map(f => [path.join(inputDir, ...f.as.split('/')), f.as])]) {
    const err = checkSafePath(deps, project.abs, target, label);
    if (err) return refuse(err);
  }

  // From here on every stop says what was kept and what was removed.
  const { kept, removed } = state;
  state.planText = planText;
  const unlinkQuiet = file => { try { deps.unlink(file); return true; } catch { return false; } };
  const convertDirExisted = exists(convertDir);
  let ownsRun = false;
  state.cleanup = () => {
    if (ownsRun && state.keepRun) {
      // A previous file could not be put back: its only copy is in this run folder, so the folder stays.
      kept.push(`${rel(runDir)} (holds the previous files that could not be put back; move them back by hand)`);
      ownsRun = false;
    }
    if (ownsRun) {
      try { deps.removeTree(runDir); } catch { /* checked below */ }
      if (exists(runDir)) kept.push(`${rel(runDir)} (could not be removed)`); else removed.push(rel(runDir));
      ownsRun = false;
    }
    if (!convertDirExisted && !ownsRun && !exists(runDir)) { try { deps.rmdir(convertDir); } catch { /* not empty or not there */ } }
  };
  const stop = (reason, code) => {
    state.cleanup();
    const exit = code ?? (state.durable ? 4 : 3);
    const lines = [`${exit === 4 ? 'stopped after writing: ' : ''}${reason}`];
    if (exit === 4 || kept.length || removed.length) lines.push(`kept: ${kept.length ? kept.join(', ') : 'none'}`, `removed: ${removed.length ? removed.join(', ') : 'none'}`);
    return { code: exit, out: `${planText}\n`, err: `${lines.join('\n')}\n` };
  };

  deps.mkdir(convertDir);
  deps.mkdirNew(runDir);
  ownsRun = true;
  state.durable = true;
  for (const dir of [toolsDir, inputDir, tmpDir, homeDir, path.join(runDir, 'uv-cache'), outRoot]) deps.mkdir(dir);

  // 7. The two converter scripts, from the runtime's commit only, with no redirect: verified in memory, then written once.
  const rawPrefix = `https://raw.githubusercontent.com/${runtime.name}/${runtime.commit}/`;
  for (const script of convert.scripts) {
    const dest = path.join(toolsDir, base(script.path));
    const url = `${rawPrefix}${script.path}`;
    let bytes;
    try {
      if (!url.startsWith(rawPrefix)) throw new Error('url');
      bytes = await deps.fetchBytes(url, { timeoutMs: FETCH_TIMEOUT_MS });
      if (!Buffer.isBuffer(bytes)) throw new Error('bytes');
    } catch { return stop(`the converter script ${script.path} could not be downloaded; nothing else was done`); }
    if (bytes.length !== script.bytes || sha256Bytes(bytes) !== script.sha256.toLowerCase()) {
      return stop(`snapshot broken: the converter script ${script.path} does not match the stack (${bytes.length !== script.bytes ? 'size' : 'sha256'}); nothing was written or run`, 3);
    }
    try { deps.writeNew(dest, bytes); } catch (error) { return stop(`the converter script ${script.path} could not be saved (${error?.code ?? 'error'}); nothing was run`); }
  }
  /** The script files are checked again right before each Python call; null when they are still the verified bytes. */
  const scriptProblem = async () => {
    for (const script of convert.scripts) {
      const got = await hashIfThere(deps, path.join(toolsDir, base(script.path)));
      if (!got || got.link || got.nonFile || got.unreadable || got.bytes !== script.bytes || got.sha256 !== script.sha256.toLowerCase()) {
        return `snapshot broken: the converter script ${script.path} does not match the stack (${got && got.bytes !== script.bytes ? 'size' : 'sha256'}); nothing more was run`;
      }
    }
    return null;
  };

  // 8. The requirements, hash-pinned.
  const reqText = requirementsText(convert.requirements);
  try { deps.writeNew(reqFile, reqText); } catch (error) { return stop(`could not write the requirements file (${error?.code ?? 'error'})`); }

  // 9. The layout: hard links to the verified originals, never a copy; each link is hashed again.
  for (const item of entry.layout.files) {
    const source = originals.find(o => o.file.repo === item.repo && o.file.path === item.path);
    const dest = path.join(inputDir, ...item.as.split('/'));
    try {
      deps.mkdir(path.dirname(dest));
      deps.link(source.abs, dest);
    } catch (error) {
      return stop(`could not hard-link ${cleanLabel(item.as)} (${error?.code ?? 'error'}); a copy would double the disk need, so nothing was copied or converted`);
    }
    const got = await hashIfThere(deps, dest);
    if (!got || got.link || got.nonFile || got.unreadable || got.bytes !== source.file.bytes || got.sha256 !== source.file.sha256.toLowerCase()) {
      return stop(`the linked original ${cleanLabel(item.path)} of ${cleanLabel(item.repo)} does not match the stack; nothing was converted`, 3);
    }
  }

  // 10. The environment: a venv of this run from the Python already on this computer, wheels only, one allowlisted environment.
  const f16Out = path.join(outRoot, 'f16');
  deps.mkdir(f16Out);
  const made = await deps.runEnv(uvPath, ['venv', '--no-python-downloads', envDir], { timeoutMs: VENV_TIMEOUT_MS, env: envFor(f16Out), cwd: runDir });
  if (!ranOk(made)) return stop(`uv could not create the environment (${why(made)}); install a Python 3 yourself if none is on this computer, this script never installs one`);
  const pip = await deps.runEnv(uvPath, ['pip', 'install', '--no-config', '--python', python, '--no-python-downloads', '--require-hashes', '--no-deps', '--only-binary', ':all:', '--index-url', 'https://pypi.org/simple', '-r', reqFile], { timeoutMs: PIP_TIMEOUT_MS, env: envFor(f16Out), cwd: runDir });
  if (!ranOk(pip)) return stop(`installing the pinned packages did not complete (${why(pip)}); nothing was converted`);

  // 11 and 12. Convert, then quantize, into this run's own output folders.
  const convertScript = path.join(toolsDir, base(convert.command.convert[0]));
  const problemBefore = await scriptProblem();
  if (problemBefore) return stop(problemBefore, 3);
  const converted = await deps.runEnv(python, ['-I', convertScript, ...convert.command.convert.slice(1)], { timeoutMs: CONVERT_TIMEOUT_MS, env: envFor(f16Out), cwd: runDir });
  if (!ranOk(converted)) return stop(`the conversion did not complete (${why(converted)}); the originals are untouched`);
  if (pkg.precision !== 'f16') {
    const outDir = path.join(outRoot, pkg.precision);
    deps.mkdir(outDir);
    const quantizeScript = path.join(toolsDir, base(convert.command.quantize[0]));
    for (const name of names) {
      const problem = await scriptProblem();
      if (problem) return stop(problem, 3);
      const ran = await deps.runEnv(python, ['-I', quantizeScript, path.join(f16Out, name), path.join(outDir, name), QUANT_ARGS[pkg.precision]], { timeoutMs: QUANTIZE_TIMEOUT_MS, env: envFor(outDir), cwd: runDir });
      if (!ranOk(ran)) return stop(`quantizing ${name} to ${cleanLabel(pkg.precision)} did not complete (${why(ran)}); the published files and the record were kept`);
    }
  }

  // Verify the whole set in the run folder: every name present, compared with the expected value and the record.
  const expected = isObject(convert.expected) ? convert.expected : null;
  const results = {};
  for (const precision of precisions) {
    const dir = path.join(outRoot, precision);
    const files = [];
    for (const name of names) {
      const got = await hashIfThere(deps, path.join(dir, name));
      if (!got || got.link || got.nonFile || got.unreadable) return stop(`the conversion did not produce ${name} in ${precision}; the published files and the record were kept`, 3);
      files.push({ name, bytes: got.bytes, sha256: got.sha256 });
    }
    const differences = [];
    for (const [source, list] of [['the expected value', expected?.[precision]], ['the record', existing.record?.packages?.[precision]?.files]]) {
      if (!Array.isArray(list)) continue;
      for (const f of files) {
        const want = list.find(w => w?.name === f.name);
        if (!want) differences.push(`${f.name} is not in ${source}`);
        else if (want.bytes !== f.bytes) differences.push(`${f.name} differs from ${source} (size)`);
        else if (String(want.sha256).toLowerCase() !== f.sha256) differences.push(`${f.name} differs from ${source} (sha256)`);
      }
    }
    if (differences.length) return stop(`the converted files differ: ${differences.join('; ')}. The published files and the record ${rel(convertedFile)} were kept as they are and the new output was removed`, 3);
    results[precision] = files;
  }
  let recordText = existing.record ?? { schema: CONVERTED_SCHEMA, entry: entry.id, runtimeCommit: runtime.commit, scripts: [], requirementsSha256: '', packages: {} };
  recordText = {
    ...recordText,
    scripts: convert.scripts.map(s => ({ path: s.path, sha256: s.sha256.toLowerCase() })),
    requirementsSha256: sha256Text(reqText),
    packages: { ...recordText.packages },
  };
  for (const precision of precisions) {
    recordText.packages[precision] = recordText.packages[precision] ?? { files: results[precision], recordedOn: new Date(deps.now()).toISOString().slice(0, 10), status: STATUS };
  }

  // Publish by rename: the previous set is moved aside first and removed only with the run folder, after the new set is in place.
  const moved = [];
  const placed = [];
  const madeDirs = [];
  const restore = () => {
    for (const dest of placed.reverse()) unlinkQuiet(dest);
    for (const [from, to] of moved.reverse()) {
      try { deps.rename(to, from); } catch { state.keepRun = true; kept.push(`${rel(to)} (the previous file could not be put back)`); }
    }
    for (const dir of madeDirs.reverse()) { try { deps.rmdir(dir); } catch { /* not empty */ } }
  };
  try {
    for (const dir of [ggufDir, ...precisions.map(p => path.join(ggufDir, p))]) {
      if (!exists(dir)) { deps.mkdir(dir); madeDirs.push(dir); }
    }
    for (const precision of precisions) {
      for (const name of names) {
        const dest = path.join(ggufDir, precision, name);
        if (!exists(dest)) continue;
        const aside = path.join(prevRoot, precision, name);
        deps.mkdir(path.dirname(aside));
        deps.rename(dest, aside);
        moved.push([dest, aside]);
      }
    }
    for (const precision of precisions) {
      for (const name of names) {
        const dest = path.join(ggufDir, precision, name);
        deps.rename(path.join(outRoot, precision, name), dest);
        placed.push(dest);
      }
    }
  } catch (error) {
    restore();
    return stop(`could not publish the converted files (${error?.code ?? 'error'}); ${state.keepRun ? 'not every previous file could be put back' : 'the previous files and the record were put back'}`);
  }
  try { writeAtomic(deps, convertedPlan.file, `${JSON.stringify(recordText, null, 2)}\n`); } catch (error) {
    restore();
    return stop(`could not write the record (${error?.code ?? 'error'}); ${state.keepRun ? 'not every previous file could be put back' : 'the previous files and the record were put back'}`);
  }
  for (const precision of precisions) kept.push(`${rel(path.join(ggufDir, precision))} (${names.length} file(s), recorded)`);
  kept.push(rel(convertedFile));

  // The run folder goes first (its links and the previous set), then the originals, when the user said yes.
  state.cleanup();
  if (kept.some(k => k.includes('could not be removed'))) return stop('the run folder could not be removed', 4);

  // 13. The originals: kept unless the user said yes to removing them.
  if (opts['delete-originals']) {
    const deleted = new Set();
    const stuck = [];
    for (const { file, abs } of originals) {
      if (unlinkQuiet(abs)) { deleted.add(`${file.repo}/${file.path}`); removed.push(`${file.repo}/${file.path}`); } else stuck.push(rel(abs));
    }
    if (deleted.size) {
      const manifestPlan = planWrite(deps, path.join(modelsDir, 'manifest.json'), MANIFEST_SCHEMA, 'manifest');
      if (manifestPlan.error) return stop(`${manifestPlan.error}; the originals were removed but the manifest still lists them`, 4);
      try {
        writeAtomic(deps, manifestPlan.file, `${JSON.stringify({ ...manifest.manifest, files: manifest.manifest.files.filter(f => !deleted.has(`${f?.repo}/${f?.path}`)) }, null, 2)}\n`);
      } catch (error) { return stop(`could not update the manifest (${error?.code ?? 'error'}); the originals were removed`, 4); }
    }
    if (stuck.length) { kept.push(...stuck); return stop(`could not remove ${stuck.join(', ')}`, 4); }
  }

  const tail = opts['delete-originals']
    ? 'the originals were removed as you asked; converting another precision needs them fetched again with fetch-stack'
    : `the originals stay in ${rel(modelsDir)} (run again with --delete-originals, after its recorded yes, to remove them)`;
  return {
    code: 0,
    out: `${planText}\ndone: ${names.length} file(s) converted to ${cleanLabel(pkg.precision)} in ${rel(path.join(ggufDir, pkg.precision))}, record ${rel(convertedFile)} (${STATUS})\n${tail}\n`,
    err: '',
  };
}

runMain(import.meta.url, runCli);
