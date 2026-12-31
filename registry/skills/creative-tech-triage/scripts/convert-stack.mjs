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
 * `--dry-run` prints the plan and touches nothing. The free-disk figure counts what this run really writes (the originals are
 * already on disk and are hard-linked): (F16 + quantized files + 3 x the PyPI download + the previous converted files kept while
 * publishing) x 1.1. The 20 GB go-ahead adds what the project already holds for 3D (manifest files, runtime archives, other
 * precisions of converted.json), each target once.
 * The converted files are not pinned by hash: the first conversion records size and SHA-256 in media/models/3d/converted.json,
 * a later one is compared with the record (and with `convert.expected` once a maintainer pilot has added it).
 *
 * One conversion at a time: an exclusive lock file `media/models/3d/.convert/lock` is made before anything else is written and is
 * removed on every exit; converted.json and manifest.json are read again before the publish and before the manifest update, and a
 * change since the start stops the run. The run folder is private (mode 0700 off Windows), each verified converter script is made
 * read-only and hashed again before every Python call, and the links to the originals are removed as soon as the converter has
 * finished, before any quantization (the quantizer is given no TRELLIS_MODELS).
 *
 * Exit codes: 0 done, 1 an input could not be loaded (the stack or the sheet file is unreadable or not valid), or something failed
 * unexpectedly with nothing of this run left on disk, 2 refused (nothing was written), 3 a converted or fetched file did not verify
 * and everything this run wrote was removed (nothing published changes), 4 stopped after the first write: a command failed, the
 * publish did not complete, an original changed while the converter ran, an unexpected failure left something of this run on disk,
 * or anything this run wrote is still on disk (even after a verification failure; a run folder that could not be removed counts);
 * the message lists what was kept and what was removed.
 */
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  archiveProblem, isPickle, isPythonPickle, isAllowedPickle, PICKLE_EXCEPTION, PIP_NAME, PIP_VERSION, GIB, HEX40, HEX64, LARGE_DOWNLOAD_BYTES, cleanLabel, deriveMachine, entryLicences, isInside, isValidDate, licenceAcceptanceProblem, loadSheet, loadStack,
  lockArch, lockCandidates, nearestRealpath, parseArgv, parseJson, parseLockId, planWrite, resolveCommand, round2, runMain, writeAtomic,
} from './lib.mjs';
import {
  DISK_FACTOR, PYTHON_POLICY, conversionBytes, convertedBytes, discoverCudaToolkits, envLookup, pickEntry3d,
  pythonBuildBytes, pythonConsentProblem, pythonDiskNeedBytes, pythonHostMismatch, pythonUnavailableReason,
  resolvePythonTools, selectPythonRoute, validate3dEntry,
} from './fit-3d.mjs';
export { discoverCudaToolkits };
import { MANIFEST_SCHEMA, UNPACKED_SCHEMA } from './fetch-stack.mjs';
import { alternativeRefusal, companyUseProblem, entryRoute, fileTarget, targetKey } from './lib.mjs';
import { killTree } from '../../system-specs/scripts/specs.mjs';

export const CONVERTED_SCHEMA = 'creative-tech-triage-converted/1';
const VENV_TIMEOUT_MS = 10 * 60 * 1000;
const PIP_TIMEOUT_MS = 20 * 60 * 1000;
const UV_GITIGNORE_MAX_BYTES = 64; // uv build writes a 1-byte .gitignore ("*") beside the wheel; nothing else may sit there
const CONVERT_TIMEOUT_MS = 60 * 60 * 1000;
const QUANTIZE_TIMEOUT_MS = 30 * 60 * 1000;
const UV_URL = 'https://docs.astral.sh/uv/getting-started/installation/';
const STATUS = 'recorded, not pinned';
const ENV_ALLOW = ['PATH', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'PATHEXT', 'LANG', 'LC_ALL'];
/** Proxy and certificate variables: only the package installer gets them, so proxy credentials never reach fetched code. */
const NETWORK_ENV = ['HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'https_proxy', 'http_proxy', 'no_proxy', 'SSL_CERT_FILE', 'SSL_CERT_DIR', 'REQUESTS_CA_BUNDLE'];
const PRECISIONS = ['f16', 'q8_0', 'q4_0'];
const QUANT_ARGS = { q8_0: 'Q8_0', q4_0: 'Q4_0' };
const FETCH_TIMEOUT_MS = 2 * 60 * 1000;
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SCRIPT_PATH = /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*\.py$/;
const COMPONENT = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
// Lock syntax is shared with the Python-tier stack validator.
const GGUF_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.gguf$/;

// The wheel store of the Python tier (setup only): listings of the package indexes, the choice of one wheel per locked row, and a download that
// stops only when no bytes arrive (or after one attempt's time), never on a total-time limit per file. Node built-ins only.
// ours: no bytes for 5 minutes means the connection is dead; a slow link that keeps sending is never stopped by this.
export const IDLE_MS = 5 * 60 * 1000;
// ours: the whole download step of one setup attempt; a stopped attempt keeps its verified files for a retry.
export const ATTEMPT_MS = 8 * 60 * 60 * 1000;
// ours: a file gets at most MAX_TRIES tries; the wait before try n+1 is RETRY_WAITS_MS[n-1] (one edit changes the count: keep a wait for each retry).
export const MAX_TRIES = 3;
export const RETRY_WAITS_MS = [2000, 8000, 30000];
// ours: the per-file cap when the index lists no size (the largest locked wheel is well below it).
export const FALLBACK_MAX_BYTES = 4 * 1024 ** 3;
// ours: a listing of one package is far smaller than this; a bigger answer is not a listing.
export const LISTING_MAX_BYTES = 32 * 1024 * 1024;
// ours: one constant per host, so the maintainer can overrule a host in one place.
export const PYPI_LISTING = 'https://pypi.org/simple';
export const PYPI_FILES = 'https://files.pythonhosted.org';
export const PYTORCH_FILES = 'https://download-r2.pytorch.org';

const WHEEL = /^([A-Za-z0-9](?:[A-Za-z0-9._]*[A-Za-z0-9])?)-([A-Za-z0-9.!+_]+)(?:-(\d[A-Za-z0-9_.]*))?-([A-Za-z0-9_.]+)-([A-Za-z0-9_.]+)-([A-Za-z0-9_.]+)\.whl$/;
const DEVICE = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

/** The parts of a wheel file name, or null when the name is not a plain wheel name that is safe to write. */
export function parseWheelName(filename) {
  if (typeof filename !== 'string' || filename.length === 0 || filename.length > 255) return null;
  if (/[\\/:\x00-\x1f\x7f]/.test(filename) || filename.includes('..')) return null;
  const m = WHEEL.exec(filename);
  if (!m) return null;
  if (DEVICE.test(filename.split('.')[0]) || DEVICE.test(filename.split('-')[0])) return null;
  return { name: m[1], version: m[2], pythonTags: m[4].split('.'), abiTags: m[5].split('.'), platformTags: m[6].split('.') };
}

/** PEP 503 name: lower case, runs of dash, underscore and dot folded to one dash. */
export const normalizeName = n => String(n).toLowerCase().replace(/[-_.]+/g, '-');

const HEX = /^[0-9a-f]{64}$/i;
const entityDecode = s => s.replace(/&amp;/g, '&');

function fileEntry(filename, href, listingUrl, hash, size, yanked) {
  if (typeof filename !== 'string' || !filename || typeof href !== 'string' || !href) return null;
  let url;
  try { url = new URL(href, listingUrl); } catch { return null; }
  url.hash = '';
  const sha256 = typeof hash === 'string' && HEX.test(hash) ? hash.toLowerCase() : null;
  return { filename, url: url.href, sha256, size: Number.isInteger(size) && size >= 0 ? size : null, yanked: Boolean(yanked) };
}

/** The files of one listing, PEP 691 JSON or PEP 503 HTML. Anything malformed is skipped; this never throws. */
export function parseListing(bytes, listingUrl) {
  try {
    const text = Buffer.from(bytes).toString('utf8').trim();
    const out = [];
    if (text.startsWith('{')) {
      let doc;
      try { doc = JSON.parse(text); } catch { return []; }
      if (!Array.isArray(doc?.files)) return [];
      for (const f of doc.files) {
        if (!f || typeof f !== 'object') continue;
        const e = fileEntry(f.filename, f.url, listingUrl, f.hashes?.sha256, f.size, f.yanked !== undefined && f.yanked !== false && f.yanked !== null);
        if (e) out.push(e);
      }
      return out;
    }
    const anchor = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;
    for (let m; (m = anchor.exec(text));) {
      const href = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[1]);
      if (!href) continue;
      const raw = entityDecode(href[1] ?? href[2]);
      const hash = /#sha256=([0-9a-fA-F]{64})$/.exec(raw)?.[1] ?? null;
      const yanked = /\bdata-yanked\b/i.test(m[1]);
      const e = fileEntry(entityDecode(m[2].replace(/<[^>]*>/g, '').trim()), raw, listingUrl, hash, null, yanked);
      if (e) out.push(e);
    }
    return out;
  } catch { return []; }
}

/** An error string when a file URL is not a plain https URL on the allowed origin naming the file, else null. */
export function checkFileUrl(url, filename, allowedOrigin) {
  let u;
  try { u = new URL(url); } catch { return 'wheel URL is not a valid URL'; }
  if (u.protocol !== 'https:') return 'wheel URL is not https';
  if (u.origin !== allowedOrigin) return `wheel URL host ${u.host} is not allowed`;
  if (u.username || u.password) return 'wheel URL carries credentials';
  if (u.search !== '' || url.split('#')[0].includes('?')) return 'wheel URL carries a query';
  let last;
  try { last = decodeURIComponent(u.pathname.split('/').pop()); } catch { return 'wheel URL names no valid file'; }
  if (last !== filename) return 'wheel URL does not name the listed file';
  return null;
}

const platformFits = (tag, target, any) => {
  if (tag === 'any') return any ? { glibc: 0 } : null;
  if (target.arch !== 'x86_64') return null;
  if (target.os === 'windows') return tag === 'win_amd64' ? { glibc: 0 } : null;
  if (target.os !== 'linux') return null;
  const fixed = { manylinux1_x86_64: 2.05, manylinux2010_x86_64: 2.12, manylinux2014_x86_64: 2.17 };
  if (Object.hasOwn(fixed, tag)) return { glibc: fixed[tag] };
  const m = /^manylinux_(\d+)_(\d+)_x86_64$/.exec(tag);
  return m ? { glibc: Number(m[1]) + Number(m[2]) / 100 } : null;
};

function rankOf(parsed, target) {
  const minor = Number(String(target.python).split('.')[1]);
  const cp = 'cp3' + minor, py = 'py3' + minor;
  const { pythonTags, abiTags, platformTags } = parsed;
  // the lowest glibc among the file's platform tags that fit (0 for win_amd64 and any), or null when none fits
  const fit = any => {
    let glibc = null;
    for (const tag of platformTags) {
      const r = platformFits(tag, target, any);
      if (r && (glibc === null || r.glibc < glibc)) glibc = r.glibc;
    }
    return glibc;
  };
  if (pythonTags.includes(cp) && abiTags.includes(cp)) { const g = fit(false); if (g !== null) return { rank: 0, glibc: g }; }
  if (abiTags.includes('abi3')) {
    let n = -1;
    for (const t of pythonTags) { const m = /^cp3(\d+)$/.exec(t); if (m && Number(m[1]) <= minor) n = Math.max(n, Number(m[1])); }
    const g = n >= 0 ? fit(false) : null;
    if (g !== null) return { rank: 1 + (minor - n) / 100, glibc: g };
  }
  if (abiTags.includes('none')) {
    if (pythonTags.includes(cp) || pythonTags.includes(py) || pythonTags.includes('py3')) {
      const g = fit(false);
      if (g !== null) return { rank: 2, glibc: g };
      if (platformTags.includes('any')) return { rank: 3, glibc: 0 };
    }
  }
  return null;
}

/** The one wheel of a locked row to download: { file } or { error }. The lock's hash is the authority. */
export function selectWheel(files, row, target) {
  const want = normalizeName(row.name), version = String(row.version).toLowerCase();
  const hashes = new Set((row.sha256 ?? []).map(h => String(h).toLowerCase()));
  const found = [];
  for (const file of files ?? []) {
    const parsed = parseWheelName(file?.filename);
    if (!parsed || normalizeName(parsed.name) !== want || parsed.version.toLowerCase() !== version) continue;
    if (file.yanked || typeof file.sha256 !== 'string' || !hashes.has(file.sha256.toLowerCase())) continue;
    const rank = rankOf(parsed, target);
    if (rank) found.push({ file, rank });
  }
  if (!found.length) return { error: `no wheel of ${row.name} ${row.version} in the listing fits ${target.os}-${target.arch} Python ${target.python} with a hash from the lock` };
  found.sort((a, b) => a.rank.rank - b.rank.rank || a.rank.glibc - b.rank.glibc || (a.file.filename < b.file.filename ? -1 : a.file.filename > b.file.filename ? 1 : 0));
  return { file: found[0].file };
}

const wheelFailure = (message, exit) => Object.assign(new Error(message), { exit });

const TIMEOUT = Symbol('timeout');

/**
 * Stream one wheel to `part`, then rename it to `final`. The request and every read are raced against a timer of
 * min(the idle window, the time left to `deadlineAt`); the idle window starts at the request and restarts only with a chunk that
 * holds bytes. A timer win aborts (without waiting for the stream to cancel), deletes the part and throws
 * { stop: 'idle' | 'cap' }; a deadline already passed stops before any request. Too many bytes, a wrong size or a wrong hash is a
 * verification wheelFailure (exit 3); a bad status, a short write or any other error is a network wheelFailure (exit 4). `recheck` is
 * called right before the part is opened and right before the rename, and throws when the path is no longer safe.
 */
export async function downloadWheel({ url, part, final, sha256, size, maxBytes, deadlineAt, deps, recheck }) {
  const stopOf = () => Object.assign(new Error('download stopped'), { stop: deps.now() >= deadlineAt ? 'cap' : 'idle' });
  const name = path.basename(final);
  const warn = line => { try { (deps.writeErr ?? (text => process.stderr.write(text + '\n')))(line); } catch { /* a closed stderr must not stop a download */ } };
  for (let tries = 1; ; tries++) {
    try {
      return await downloadOnce({ url, part, final, sha256, size, maxBytes, deadlineAt, deps, recheck });
    } catch (err) {
      if (!err?.retry) throw err;
      if (deps.now() >= deadlineAt) throw Object.assign(new Error('download stopped'), { stop: 'cap' });
      if (tries >= MAX_TRIES) throw wheelFailure(`${err.message} (after ${tries} tries)`, 4);
      const ms = RETRY_WAITS_MS[tries - 1];
      // the wait counts toward the attempt deadline: a wait that would end at or past it is the cap stop, with no further request
      if (deps.now() + ms >= deadlineAt) throw Object.assign(new Error('download stopped'), { stop: 'cap' });
      warn(`${name}: try ${tries} of ${MAX_TRIES} failed (${String(err.message).replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').slice(0, 120)}); retrying in ${ms / 1000} s`);
      let handle;
      await new Promise(resolve => { handle = deps.setTimer(resolve, ms); });
      deps.clearTimer(handle);
      if (deps.now() >= deadlineAt) throw stopOf();
    }
  }
}

// One try of a download. A failure that is worth another try (a rejected fetch, a read that throws, HTTP 5xx or 429) carries `retry: true`.
async function downloadOnce({ url, part, final, sha256, size, maxBytes, deadlineAt, deps, recheck }) {
  const controller = new AbortController();
  const hash = crypto.createHash('sha256');
  const limit = Number.isInteger(size) ? size : maxBytes;
  let out = null, iterator = null, total = 0, lastData = deps.now();
  const dropPart = () => {
    if (out) { try { out.close(); } catch { /* already closed */ } out = null; }
    // a path that is no longer safe is not touched
    try { recheck?.(); } catch { return false; }
    try { deps.unlink(part); } catch (e) { return e?.code === 'ENOENT'; }
    return true;
  };
  const stop = () => Object.assign(new Error('download stopped'), { stop: deps.now() >= deadlineAt ? 'cap' : 'idle' });
  // One wait: the timer is set first, then `start()` is called and raced against it. Nothing is started once the time is up.
  const within = async start => {
    const ms = Math.min(lastData + IDLE_MS - deps.now(), deadlineAt - deps.now());
    if (ms <= 0) throw stop();
    let handle;
    const timeout = new Promise(resolve => { handle = deps.setTimer(() => resolve(TIMEOUT), ms); });
    const started = Promise.resolve().then(start);
    started.catch(() => {});
    try {
      const got = await Promise.race([started, timeout]);
      if (got === TIMEOUT) throw stop();
      return got;
    } finally { deps.clearTimer(handle); }
  };
  // a read or request that fails (not a stop) is a connection problem: worth another try
  const net = async start => {
    try { return await within(start); } catch (err) {
      if (err?.stop || err?.exit) throw err;
      throw Object.assign(wheelFailure(`download failed: ${err?.message ?? 'error'}`, 4), { retry: true });
    }
  };
  try {
    if (deps.now() >= deadlineAt) throw stop();
    const res = await net(() => deps.fetchStream(url, { signal: controller.signal }));
    if (res.status !== 200) throw Object.assign(wheelFailure(`download failed: status ${res.status}`, 4), { retry: res.status === 429 || (res.status >= 500 && res.status <= 599) });
    recheck?.();
    out = deps.openNew(part);
    iterator = res.body[Symbol.asyncIterator]();
    for (;;) {
      const step = await net(() => iterator.next());
      if (step.done) break;
      const chunk = step.value;
      // an empty chunk is no progress: the idle window keeps running
      if (!chunk.length) continue;
      lastData = deps.now();
      total += chunk.length;
      if (total > limit) throw wheelFailure(Number.isInteger(size) ? 'larger than its listed size' : 'larger than the allowed size', 3);
      hash.update(chunk);
      const written = out.write(chunk);
      if (typeof written === 'number' && written < chunk.length) throw wheelFailure('short write to the part file', 4);
    }
    out.close(); out = null;
    if (Number.isInteger(size) && total !== size) throw wheelFailure(`size ${total} differs from its listed size ${size}`, 3);
    const digest = hash.digest('hex');
    if (digest !== String(sha256).toLowerCase()) throw wheelFailure('hash differs from the lock', 3);
    recheck?.();
    deps.rename(part, final);
    return { bytes: total, sha256: digest };
  } catch (err) {
    controller.abort();
    // not awaited: a stream that never cancels must not hold the stop back
    try { iterator?.return?.()?.catch?.(() => {}); } catch { /* ignored */ }
    // a part that cannot be reset safely makes the failure final: no retry
    if (!dropPart() && err?.retry) err.retry = false;
    if (err?.stop || err?.exit) throw err;
    throw wheelFailure(`download failed: ${err?.message ?? 'error'}`, 4);
  }
}

const posix = file => file.replace(/\\/g, '/');
const usage = message => ({ code: 2, out: '', err: `${message}\n\n${HELP}` });
const refuse = message => ({ code: 2, out: '', err: `refused: ${message}\n` });
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isCount = v => Number.isInteger(v) && v >= 0;
const isText = v => typeof v === 'string' && v.trim() !== '';
const RESERVED_NAME = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
/** The first problem of one name or relative path as Windows and the shared target rule see it, or null. */
function nameProblem(rel) {
  for (const seg of String(rel).split('/')) {
    if (/[. ]$/.test(seg)) return `${cleanLabel(rel)} has a segment that ends in a dot or a space`;
    if (RESERVED_NAME.test(seg.split('.')[0].replace(/ +$/, ''))) return `${cleanLabel(rel)} uses a Windows reserved name`;
  }
  return null;
}
/** The first two names that land on one target under the shared rule (a case or NFC twin), or null. */
function collision(list) {
  const seen = new Map();
  for (const name of list) {
    const key = targetKey(name);
    if (seen.has(key) && seen.get(key) !== name) return `${cleanLabel(seen.get(key))} and ${cleanLabel(name)} collide on one target`;
    seen.set(key, name);
  }
  return null;
}
const safeRelative = p => typeof p === 'string' && p !== '' && p.split('/').every(s => SEGMENT.test(s));

const HELP = `convert-stack: convert the verified original files of a 3D option A entry into the GGUF files the runtime loads.

  node convert-stack.mjs --stack <json> --project <dir> --entry <id> [--package <id>] [--sheet <json>] [--dry-run]
                         [--delete-originals]

Use --dry-run with the same --package, --sheet and --delete-originals options as the intended run. It prints the plan and approval digest for the selected package, precision and deletion targets.
The maker's converter runs on this computer in a project-local Python environment made by uv; uv is never installed by this script.
Exit codes: 0 done, 1 an input could not be loaded (the stack or the sheet file), or something failed unexpectedly with nothing of this run left on disk,
2 refused (nothing was written), 3 a converted or fetched file did not verify and everything this run wrote was removed (nothing published changes),
4 stopped after the first write (a command failed, the publish did not complete, an original changed while the converter ran, an unexpected
failure left something behind), or anything this run wrote is still on disk: the message lists what was kept and what was removed.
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
export function allowedEnv(env, platform, { network = false } = {}) {
  const out = {};
  for (const name of network ? [...ENV_ALLOW, ...NETWORK_ENV] : ENV_ALLOW) {
    // Windows names have no case: one entry per name, under its upper-case spelling.
    if (platform === 'win32' && Object.hasOwn(out, name.toUpperCase())) continue;
    const key = platform === 'win32' ? Object.keys(env ?? {}).find(k => k.toUpperCase() === name.toUpperCase()) : name;
    if (key !== undefined && Object.hasOwn(env ?? {}, key) && typeof env?.[key] === 'string') out[platform === 'win32' ? name.toUpperCase() : name] = env[key];
  }
  // PATH keeps only absolute directories (split on ; for win32, : elsewhere): a relative entry would resolve against the run folder.
  if (typeof out.PATH === 'string') {
    const isAbs = platform === 'win32' ? path.win32.isAbsolute : path.posix.isAbsolute;
    const delimiter = platform === 'win32' ? ';' : ':';
    const dirs = out.PATH.split(delimiter).filter(dir => dir !== '' && isAbs(dir));
    if (dirs.length) out.PATH = dirs.join(delimiter); else delete out.PATH;
  }
  return out;
}

/**
 * The runner of the converter: no shell, no batch shim, an argument array, a timeout, the allowlisted parent environment
 * (PATH and the few system variables), plus the variables of the call. Result as lib's safeRunner:
 * `{ status: 'ok'|'missing'|'timeout'|'error'|'refused', code, out, stdout }`.
 */
export function makeEnvRunner(env, platform, { spawnFn = spawn, kill = killTree } = {}) {
  const base = allowedEnv(env, platform);
  const cap = 1024 * 1024;
  return (cmd, args, { timeoutMs, env: extra = {}, cwd = os.tmpdir() } = {}) => new Promise(resolveRun => {
    if (platform === 'win32' && /\.(cmd|bat)$/i.test(cmd)) {
      resolveRun({ status: 'refused', code: null, out: '', stdout: '', reason: `${path.basename(cmd)} is a .cmd/.bat script; batch shims are refused` });
      return;
    }
    let child;
    try {
      // detached on POSIX makes the child a process-group leader, so the shared killTree can end the whole group.
      child = spawnFn(cmd, args, {
        stdio: ['ignore', 'pipe', 'pipe'], shell: false, windowsHide: true, cwd, detached: platform !== 'win32',
        env: { ...base, NO_COLOR: '1', PYTHONUNBUFFERED: '1', ...extra },
      });
    } catch (error) {
      resolveRun({ status: error?.code === 'ENOENT' ? 'missing' : 'error', code: null, out: '', stdout: '' });
      return;
    }
    // The tail is what matters (a build's fatal lines come last): each buffer keeps its last `cap` bytes; `all` holds stdout and stderr in arrival order.
    const all = { parts: [], size: 0, dropped: false }, only = { parts: [], size: 0, dropped: false };
    const keep = (state, chunk) => {
      state.parts.push(chunk); state.size += chunk.length;
      while (state.size > cap) {
        const over = state.size - cap, first = state.parts[0];
        if (first.length <= over) { state.parts.shift(); state.size -= first.length; } else { state.parts[0] = first.subarray(over); state.size -= over; }
        state.dropped = true;
      }
    };
    const text = state => {
      let buf = Buffer.concat(state.parts);
      // a cut may leave the end of a multibyte character at the start
      if (state.dropped) { let i = 0; while (i < 3 && i < buf.length && (buf[i] & 0xc0) === 0x80) i++; buf = buf.subarray(i); }
      return buf.toString('utf8');
    };
    const captured = (status, code) => ({ status, code, out: (all.dropped ? '[earlier output dropped]\n' : '') + text(all), stdout: text(only) });
    child.stdout?.on('data', chunk => { keep(all, chunk); keep(only, chunk); });
    child.stderr?.on('data', chunk => keep(all, chunk));
    let settled = false;
    const done = result => { if (!settled) { settled = true; clearTimeout(timer); resolveRun(result); } };
    // A timeout ends the whole process tree (taskkill /T on Windows, the process group elsewhere): a venv launcher's interpreter
    // or any grandchild cannot outlive it while the run folder is removed.
    const timer = setTimeout(async () => {
      if (settled) return;
      settled = true;
      await kill(child, platform, env, spawnFn);
      child.stdout?.destroy?.();
      child.stderr?.destroy?.();
      child.unref?.();
      resolveRun(captured('timeout', null));
    }, timeoutMs);
    child.on('error', error => done(captured(error?.code === 'ENOENT' ? 'missing' : 'error', null)));
    child.on('close', code => done(captured('ok', code)));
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
  return { record, triage: parsed.triage };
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
  if (Array.isArray(entry.layout?.files)) {
    const asNames = entry.layout.files.map(f => f?.as).filter(a => typeof a === 'string');
    const found = asNames.map(nameProblem).find(Boolean) ?? (asNames.length === new Set(asNames).size ? null : 'the layout lists one "as" path twice') ?? null;
    const clash = collision(asNames);
    if (found || clash) bad.push(`the layout ${found ?? clash}`);
  }
  for (const p of Array.isArray(entry.packages) ? entry.packages : []) {
    const loadNames = (Array.isArray(p?.stages) ? p.stages : []).flatMap(st => (Array.isArray(st?.loads) ? st.loads : []).map(l => l?.name)).filter(n => typeof n === 'string');
    const found = loadNames.map(nameProblem).find(Boolean) ?? collision(loadNames);
    if (found) bad.push(`a stage loads a name that is not allowed: ${found}`);
  }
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

/**
 * The picture formats a run accepts, by content and not by file name. Pillow picks a reader from the first bytes of a file, so without this
 * a JPEG 2000 or TIFF file named .png reaches readers with known memory faults. The runners give Pillow the same three formats.
 */
export function pictureFormat(head) {
  const at = (start, bytes) => head.length >= start + bytes.length && bytes.every((byte, i) => head[start + i] === byte);
  const text = value => [...Buffer.from(value, 'latin1')];
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'PNG';
  if (at(0, [0xff, 0xd8, 0xff])) return 'JPEG';
  if (at(0, text('RIFF')) && at(8, text('WEBP'))) return 'WebP';
  return null;
}

/** The first bytes of a file, without reading the rest. */
const readHead = (file, count) => {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(count);
    return head.subarray(0, fs.readSync(fd, head, 0, count, 0));
  } finally { fs.closeSync(fd); }
};

async function hashIfThere(deps, file) {
  let st;
  try { st = deps.lstat(file); } catch (error) { return error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || !error?.code ? null : { unreadable: true }; }
  if (st.isSymbolicLink()) return { link: true };
  if (!st.isFile()) return { nonFile: true };
  try { const h = await deps.hashFile(file); return { bytes: h.bytes, sha256: String(h.sha256).toLowerCase() }; } catch { return { unreadable: true }; }
}

const canonical = v => (Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : isObject(v) ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v));
/**
 * The digest the go-ahead is bound to: the runtime pin, the convert block and the layout block of the entry, the entry id and every
 * package, plus the makers, selected package and precision, and sorted target keys for deletion (null means keep originals).
 */
export function convertDigest(entry, runtime, pkg = entry.packages[0], deleteTargets = null) {
  return crypto.createHash('sha256').update(canonical({
    runtime: { name: runtime.name, commit: runtime.commit }, convert: entry.convert, layout: entry.layout, id: entry.id, packages: entry.packages,
    makers: entry.makers ?? null, selected: { id: pkg.id, precision: pkg.precision }, deleteTargets: deleteTargets && [...deleteTargets].sort(),
  })).digest('hex');
}
const sha256Bytes = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const ranOk = r => r?.status === 'ok' && r.code === 0;
const why = r => (r?.status === 'ok' ? `exit code ${r.code}` : r?.status ?? 'error');
const unique = list => [...new Set(list)];

// ours: what is kept of a failed tool's output: the last lines in the message, the whole (capped) text in a file beside the store.
export const KEEP_LINES = 40, LINE_MAX = 400, MESSAGE_MAX_BYTES = 8 * 1024, LOG_MAX_BYTES = 1024 * 1024;
export const FAILURE_LOG = 'last-failure.log';
const CUT = ' [line cut]';
/** One line for the message: at most LINE_MAX characters, the cut marker included. */
export function cutLine(line) {
  if (line.length <= LINE_MAX) return line;
  let head = line.slice(0, LINE_MAX - CUT.length);
  if (/[\ud800-\udbff]$/.test(head)) head = head.slice(0, -1);
  return head + CUT;
}
/**
 * Plain text from tool output, as lines: escape sequences (7-bit and C1: CSI, and the OSC, DCS, SOS, PM and APC strings up to ST or BEL, or the end of their
 * line) and control characters removed, each tab one space, invisible format and bidi controls removed, no trailing blank lines. Lines are whole; `cutLine` shortens one.
 */
export function sanitizeOutput(text) {
  const plain = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/(?:\u001b[P\]X^_]|[\u0090\u0098\u009d\u009e\u009f])[^\u0007\u001b\u009c\n]*(?:\u0007|\u001b\|\u009c)?/g, '')
    .replace(/(?:\u001b\[|\u009b)[0-?]*[ -/]*[@-~]?/g, '')
    .replace(/\u001b[ -/]*[0-~]?/g, '')
    .replace(/\t/g, ' ')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, '');
  const lines = plain.split('\n');
  while (lines.length && lines.at(-1).trim() === '') lines.pop();
  return lines;
}

const rowTarget = row => (typeof row.target === 'string' && row.target !== '' ? row.target : row.path);

/** The manifest of fetch-stack for the modality: `{ rows, text }`, or `{ error }`. */
/**
 * Read a file where only a missing file counts as absent: `{ text }` (null when it does not exist) or `{ error }` when it exists
 * but cannot be read (deps.readText returns null for any read error, so the lstat decides).
 */
function readStrict(deps, file, name) {
  let exists = false;
  try { deps.lstat(file); exists = true; } catch (error) { if (error?.code !== 'ENOENT') exists = true; }
  if (!exists) return { text: null };
  let text = null;
  try { text = deps.readText(file); } catch { text = null; }
  if (text === null || text === undefined) return { error: `${name} exists but cannot be read; fix its permissions or move it aside` };
  return { text };
}

function readManifest(deps, modelsDir, modality) {
  const strict = readStrict(deps, path.join(modelsDir, 'manifest.json'), 'manifest.json');
  if (strict.error) return { error: strict.error };
  const text = strict.text;
  if (text === null || text === undefined) return { error: 'no manifest of fetched files is in the project; run fetch-stack first' };
  let parsed;
  try { parsed = parseJson(text); } catch { return { error: 'the manifest media/models/3d/manifest.json is not valid JSON; run fetch-stack first' }; }
  if (parsed?.schema !== MANIFEST_SCHEMA || parsed.modality !== modality || !Array.isArray(parsed.files)) return { error: 'the manifest is not one of fetch-stack; run fetch-stack first' };
  return { rows: parsed.files.filter(f => isObject(f) && typeof f.repo === 'string' && typeof f.path === 'string'), manifest: parsed, text };
}

/** Read the record of converted files; `{ record }` (an empty one when there is none yet) or `{ error }`. */
function readConverted(deps, file, entry, commit) {
  const strict = readStrict(deps, file, 'converted.json');
  if (strict.error) return { error: strict.error };
  const text = strict.text;
  if (text === null) return { record: null, text: null };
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
  return { record: parsed, text };
}

/** Run the command line against `deps`; returns `{ code, out, err }` and prints nothing itself. */
export async function runCli(argv, deps) {
  const state = { durable: false, kept: [], removed: [], planText: '', cleanup: () => {}, left: () => false };
  try {
    return await runInner(argv, deps, state);
  } catch (error) {
    try { state.cleanup(); } catch { /* reported below by what is left */ }
    // 4 when anything this run wrote is still on disk, else 1; 3 is only for a verification mismatch.
    let left;
    try { left = state.left(); } catch { left = state.durable; }
    const exit = left ? 4 : 1;
    const lines = [`${exit === 4 ? 'stopped after writing: ' : ''}failed unexpectedly (${typeof error?.code === 'string' ? error.code : 'error'})${exit === 4 ? '' : '; nothing of this run is left on disk'}`];
    if (exit === 4) lines.push(`kept: ${state.kept.length ? state.kept.join(', ') : 'none'}`, `removed: ${state.removed.length ? state.removed.join(', ') : 'none'}`);
    return { code: exit, out: state.planText ? `${state.planText}\n` : '', err: `${lines.join('\n')}\n` };
  }
}

/**
 * The bytes fetch of the pinned files and the listings: a redirect is an error, and the body is streamed and cancelled once more than `maxBytes`
 * (the pinned, decoded size) has arrived.
 * A Content-Length header is the length on the wire: for a gzip answer it is the encoded length, not the size of what the reader gets. So the header
 * pre-check applies only to an answer with no Content-Encoding (or identity). It does not ask the server for `Accept-Encoding: identity`, because a
 * server may ignore that, and the check has to be right whatever comes back. The streamed count of decoded bytes is the real limit.
 */
export const makeFetchBytes = fetchFn => async (url, { timeoutMs, maxBytes = Infinity, headers }) => {
  const res = await fetchFn(url, { headers, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
  if (res.status !== 200) { await res.body?.cancel().catch(() => {}); throw Object.assign(new Error('status'), { code: 'STATUS', status: res.status }); }
  const tooLarge = () => Object.assign(new Error('larger than the pinned size'), { code: 'TOO_LARGE' });
  const encoding = (res.headers.get('content-encoding') ?? '').trim().toLowerCase();
  if ((encoding === '' || encoding === 'identity') && Number(res.headers.get('content-length')) > maxBytes) { await res.body?.cancel().catch(() => {}); throw tooLarge(); }
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) { await reader.cancel().catch(() => {}); throw tooLarge(); }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
};

/** The streaming fetch of the wheel downloads: a redirect is an error, and the caller's signal can abort the read. */
export const makeFetchStream = fetchFn => async (url, { signal }) => {
  const res = await fetchFn(url, { redirect: 'error', signal });
  return { status: res.status, body: res.body };
};

/** The part file of a download: created exclusively, and a write puts the whole chunk on disk even when the system takes it in pieces. */
export const makeOpenNew = fsLike => file => {
  const fd = fsLike.openSync(file, 'wx', 0o600);
  return {
    write: buf => {
      let done = 0;
      while (done < buf.length) {
        const n = fsLike.writeSync(fd, buf, done);
        if (!(n > 0)) throw new Error('write made no progress');
        done += n;
      }
      return done;
    },
    close: () => fsLike.closeSync(fd),
  };
};

async function runInner(argv, deps, state) {
  if (argv[0] === 'help' || argv[0] === '--help') return { code: 0, out: HELP, err: '' };
  const parsed = parseArgv(argv, { stack: 'value', project: 'value', entry: 'value', package: 'value', sheet: 'value', run: 'value', out: 'value', 'dry-run': 'bool', 'delete-originals': 'bool' });
  if (parsed.error) return usage(parsed.error);
  const { opts } = parsed;
  if (parsed.positionals.length) return usage('unexpected argument');
  if (!opts.stack || !opts.project || !opts.entry) return usage('--stack, --project and --entry are required');
  const given = deps;
  deps = {
    link: (from, to) => fs.linkSync(from, to), copyFile: (from, to) => fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL),
    mkdirNew: (dir, mode) => fs.mkdirSync(dir, mode === undefined ? undefined : { mode }), rmdir: dir => fs.rmdirSync(dir),
    chmod: (file, mode) => fs.chmodSync(file, mode),
    removeTree: dir => fs.rmSync(dir, { recursive: true, force: true }),
    runEnv: makeEnvRunner(given.env, given.platform),
    // A Python setup preview and its approved build need the same fresh venv path.
    runId: previous => previous === undefined
      ? `${Number(given.now()).toString(36)}-${process.pid}-${crypto.randomBytes(4).toString('hex')}`
      : sha256Text('python-tier:' + previous).slice(0, 16),
    fetchBytes: makeFetchBytes((url, init) => globalThis.fetch(url, init)),
    fetchStream: makeFetchStream((url, init) => globalThis.fetch(url, init)),
    setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: handle => clearTimeout(handle),
    openNew: makeOpenNew(fs), readHead,
    ...given,
  };
  const cwd = path.resolve(deps.cwd());
  const rel = abs => posix(path.relative(cwd, abs));
  const loaded = loadStack(deps, path.resolve(cwd, opts.stack));
  if (loaded.error && /the stack is invalid:.*(?:python|unknown runtime)/i.test(loaded.error)) return refuse(loaded.error);
  if (loaded.error) return { code: 1, out: '', err: `${loaded.error}\n` };
  const { stack } = loaded;

  // 1. The entry, its convert block and the package.
  const entry = stack.entries.find(e => e.id === opts.entry);
  if (entry?.status === 'held') return refuse(`${cleanLabel(entry.id)} is held: ${cleanLabel(entry.holdReason)}`);
  const runtime = stack.runtimes.find(r => r.id === entry?.runtime);
  const pythonTier = runtime?.kind === 'python';
  if (!pythonTier && (opts.run || opts.out)) return refuse('--run and --out require a Python tier entry');
  if (pythonTier && (Boolean(opts.run) !== Boolean(opts.out) || opts['delete-originals'])) return refuse('use --run with --out, or preview setup with --dry-run');
  if (stack.modality !== '3d' || !entry || entry.option !== 'A' || (!pythonTier && !isObject(entry.convert))) {
    return refuse('--entry must be an option A entry of the 3D stack that has a convert block');
  }

  let machine = null;
  if (opts.sheet) {
    const sheet = loadSheet(deps, path.resolve(cwd, opts.sheet));
    if (sheet.error) return { code: 1, out: '', err: `${sheet.error}\n` };
    machine = deriveMachine(sheet.sheet);
  }
  if (pythonTier && !machine) return refuse('the Python tier needs --sheet to check the device, memory and fit');
  if (pythonTier) {
    const hostErr = pythonHostMismatch(machine, deps);
    if (hostErr) return refuse(hostErr);
  }
  let pkg;
  if (opts.package) {
    pkg = entry.packages.find(p => p.id === opts.package);
    if (!pkg) return refuse(`the entry ${cleanLabel(entry.id)} has no package ${cleanLabel(opts.package)}`);
  } else if (machine) {
    const pick = pickEntry3d(machine, runtime, entry);
    if (pick.verdict === 'unknown') return refuse(`${cleanLabel(entry.id)}: memory is unknown`);
    if (!pick.pkg) {
      if (pythonTier) {
        return refuse(pythonUnavailableReason(stack, entry, pick.reason));
      }
      return refuse(pick.reason === 'disk' ? 'free disk is below what the conversion needs at its peak' : `${cleanLabel(entry.id)} does not fit this computer (${pick.reason})`);
    }
    pkg = pick.pkg;
  } else pkg = entry.packages[0];
  const problems = pythonTier ? [] : convertProblems(entry, pkg, runtime);
  if (problems.length) return refuse(`the stack's convert block is not usable: ${problems[0]}`);
  const convert = entry.convert;

  // 2. The project path.
  const project = projectPath(deps, opts.project);
  if (project.error) return refuse(project.error);

  // 3. Consent: D20, D22 and the go-ahead of this step.
  const read = readRecord(deps, project.abs, stack.modality);
  if (read.error) return refuse(read.error);
  const { record, triage } = read;
  if (record.pick !== 'A') return refuse('D20: the recorded pick is not option A');
  if (record.answeredBy !== 'user') return refuse('D20: the recorded answer did not come from the user (a timeout is not consent)');
  // an entry that is another way to run option A runs only when the user chose that way (the same check as fetch-stack)
  if (entry.alternative && record.route !== entryRoute(entry)) {
    return refuse(alternativeRefusal(entry));
  }
  const licenceErr = licenceAcceptanceProblem(entry, record);
  if (licenceErr) return refuse(`D22: ${licenceErr}`);
  if (pythonTier) {
    const consentErr = pythonConsentProblem(entry, record, triage);
    if (consentErr) return refuse(consentErr);
  } else {
    const useErr = companyUseProblem(entry, record, triage);
    if (useErr) return refuse(useErr);
  }
  if (pythonTier && !opts['dry-run'] && !approved(record.pythonTierApproved)) return refuse(pythonQuestion(entry));
  if (!pythonTier && !opts['dry-run'] && !approved(record.conversionApproved)) {
    return refuse("the conversion has its own go-ahead (conversionApproved, answered by the user): the maker's converter runs on this computer in a project-local Python environment");
  }
  if (!opts['dry-run'] && opts['delete-originals'] && !approved(record.deleteOriginalsApproved)) {
    return refuse('deleting the originals has its own go-ahead (deleteOriginalsApproved, answered by the user)');
  }

  // 4. uv.
  const uvPath = deps.resolve?.('uv');
  if (!pythonTier && !uvPath) {
    return refuse(`uv was not found. Install uv yourself, in your own terminal, from ${UV_URL} and run this again; this script never installs uv, Python, a compiler or a CUDA toolkit and never uses sudo`);
  }
  if (!pythonTier && /\.(cmd|bat)$/i.test(uvPath)) return refuse('uv resolved to a .cmd/.bat script; batch shims are refused');

  // 5. The originals: listed in the manifest and re-hashed against the stack.
  const modelsDir = path.join(project.abs, 'media', 'models', stack.modality);
  if (pythonTier && checkSafePath(deps, project.abs, path.join(modelsDir, 'manifest.json'), 'manifest')) return refuse('unsafe manifest path');
  const manifest = readManifest(deps, modelsDir, stack.modality);
  if (manifest.error) return refuse(manifest.error);
  const originals = [];
  // A row is this entry's (an older row without an entry id counts), and it is found by the target key of where the file goes.
  const mine = row => row.entry === entry.id || typeof row.entry !== 'string';
  for (const file of pkg.files) {
    const wanted = targetKey(fileTarget(modelsDir, entry, file).rel);
    const row = manifest.rows.find(r => mine(r) && targetKey(rowTarget(r)) === wanted);
    if (!row) return refuse(`${cleanLabel(file.path)} of ${cleanLabel(file.repo)} is not in the manifest; run fetch-stack first`);
    const abs = originalPath(project.abs, modelsDir, { ...row, repo: file.repo, path: file.path }, entry);
    if (!abs) return refuse(`the manifest gives ${cleanLabel(file.path)} an unsafe location; run fetch-stack first`);
    const pathErr = checkSafePath(deps, project.abs, abs, 'original');
    if (pathErr) return refuse(pathErr);
    originals.push({ file, abs, key: wanted });
  }
  // One entry per target: two rows of the package that name one file are hashed and deleted once.
  const distinct = originals.filter((o, i) => originals.findIndex(p => p.key === o.key) === i);
  const keyed = row => isObject(row) && typeof rowTarget(row) === 'string';
  const keep = !opts['delete-originals'];
  const sharedKeys = new Set(keep ? [] : manifest.manifest.files.filter(r => keyed(r) && !mine(r)).map(r => targetKey(rowTarget(r))));
  const deleteTargets = keep ? null : distinct.map(o => o.key).filter(key => !sharedKeys.has(key));
  const digest = pythonTier ? null : convertDigest(entry, runtime, pkg, deleteTargets);
  for (const { file, abs } of distinct) {
    const got = await hashIfThere(deps, abs);
    if (!got) return refuse(`${cleanLabel(file.path)} of ${cleanLabel(file.repo)} is missing; run fetch-stack first`);
    if (got.link || got.nonFile || got.unreadable || got.bytes !== file.bytes || got.sha256 !== file.sha256.toLowerCase()) {
      return refuse(`${cleanLabel(file.path)} of ${cleanLabel(file.repo)} does not match the stack; run fetch-stack first (with --replace-mismatched)`);
    }
  }

  if (pythonTier) return pythonMode({ deps, entry, stack, runtime, machine, pkg, opts, project: project.abs, modelsDir, record, originals: distinct, uvPath });

  // 6. The names this run publishes, then the disk figures.
  const convertDir = path.join(modelsDir, '.convert');
  const lockFile = path.join(convertDir, 'lock');
  const ggufDir = path.join(modelsDir, 'gguf');
  const names = unique(pkg.stages.flatMap(s => s.loads.map(l => l.name)));
  if (names.some(n => !GGUF_NAME.test(n))) return refuse('a converted file name in the stack is not a plain .gguf name');
  const precisions = pkg.precision === 'f16' ? ['f16'] : ['f16', pkg.precision];
  const convertedFile = path.join(modelsDir, 'converted.json');
  const existing = readConverted(deps, convertedFile, entry, runtime.commit);
  if (existing.error) return refuse(existing.error);
  const manifestFile = path.join(modelsDir, 'manifest.json');
  const startedWith = { converted: existing.text ?? null, manifest: manifest.text ?? null };
  const convertedPlan = planWrite(deps, convertedFile, CONVERTED_SCHEMA, 'converted record');
  if (convertedPlan.error) return refuse(convertedPlan.error);

  // The free-disk peak counts what this run really writes. The originals are already on disk and are hard-linked, so they are not
  // counted again: the F16 output, the quantized output, the PyPI wheels with the installed environment and the uv cache, and the
  // previous converted files that stay beside the new ones while publishing.
  const f16Pkg = pkg.precision === 'f16' ? pkg : entry.packages.find(p => p.precision === 'f16');
  const f16Bytes = f16Pkg ? convertedBytes(f16Pkg) : 0;
  const quantBytes = conversionBytes(entry, pkg) - f16Bytes;
  // Heuristic (unverified): wheels, the unpacked install and the uv cache are each about the size of the PyPI download.
  const environmentBytes = convert.pypiDownloadBytes * 3;
  const previousBytes = precisions.reduce((sum, precision) => {
    const recorded = existing.record?.packages?.[precision]?.files;
    if (Array.isArray(recorded)) return sum + recorded.filter(f => names.includes(f.name)).reduce((a, f) => a + f.bytes, 0);
    return sum + names.reduce((a, name) => {
      try { const st = deps.lstat(path.join(ggufDir, precision, name)); return a + (st.isFile() ? st.size : 0); } catch { return a; }
    }, 0);
  }, 0);
  const writtenBytes = f16Bytes + quantBytes + environmentBytes + previousBytes;
  const peakBytes = writtenBytes * DISK_FACTOR;
  if (machine && Number.isFinite(machine.freeDiskGiB) && peakBytes / GIB > machine.freeDiskGiB) {
    return refuse(`free disk is below the ${round2(peakBytes / GIB)} GiB the conversion needs at its peak`);
  }
  // The 20 GB go-ahead adds what the project already holds for this modality, each target once: the manifest files (this entry's
  // originals too, they are not in the peak), the runtime archives its markers record, and the other precisions of converted.json.
  // follow-up: one shared heldBytes in lib.mjs (Team TRI)
  const heldFiles = new Map();
  for (const row of manifest.rows) if (isCount(row.bytes)) heldFiles.set(targetKey(rowTarget(row)), row.bytes);
  const heldAssets = new Map();
  for (const rt of stack.runtimes) {
    for (const build of rt.builds ?? []) {
      const dir = path.join(project.abs, 'media', 'runtimes', rt.id, rt.tag, String(build.asset).replace(/.(zip|tar.gz|tgz|tar.xz)$/i, ''));
      const markerFile = path.join(dir, '.unpacked.json');
      const markerErr = checkSafePath(deps, project.abs, markerFile, 'runtime marker');
      if (markerErr) return refuse(markerErr);
      let marker = null;
      try { marker = parseJson(deps.readText(markerFile) ?? ''); } catch { marker = null; }
      for (const item of [build, ...(build.companion ? [build.companion] : [])]) {
        if (marker?.schema === UNPACKED_SCHEMA && marker.assets?.[item.asset] === String(item.sha256).toLowerCase()) { heldAssets.set(`${rt.id}/${rt.tag}/${item.asset}`, item.bytes); continue; }
        // A verified archive kept after a stop has no marker yet: it counts when a regular file of its size is there.
        try {
          const st = deps.lstat(path.join(dir, item.asset));
          if (st.isFile() && st.size === item.bytes) heldAssets.set(`${rt.id}/${rt.tag}/${item.asset}`, item.bytes);
        } catch { /* not there */ }
      }
    }
  }
  const heldOther = [...heldFiles.values(), ...heldAssets.values()].reduce((sum, b) => sum + b, 0)
    + Object.entries(existing.record?.packages ?? {}).filter(([precision]) => precision !== 'f16' && precision !== pkg.precision)
      .reduce((sum, [, p]) => sum + (Array.isArray(p?.files) ? p.files.reduce((a, f) => a + (isCount(f.bytes) ? f.bytes : 0), 0) : 0), 0);
  if (peakBytes + heldOther > LARGE_DOWNLOAD_BYTES && record.largeDownloadApproved !== true) {
    return refuse(`O2: the conversion peaks at ${round2(peakBytes / 1e9)} GB${heldOther > 0 ? ` and the project already holds ${round2(heldOther / 1e9)} GB for ${stack.modality}` : ''}, above 20 GB, and needs its own go-ahead (largeDownloadApproved)`);
  }

  // The places this run writes, checked before anything is written.
  const targets = [
    [modelsDir, 'models'], [convertDir, 'conversion'], [lockFile, 'lock'], [convertedFile, 'converted record'], [manifestFile, 'manifest'],
    ...precisions.flatMap(p => names.map(n => [path.join(ggufDir, p, n), n])),
  ];
  for (const [target, label] of targets) {
    const err = checkSafePath(deps, project.abs, target, label);
    if (err) return refuse(err);
  }

  // The plan, in the words the user is told.
  const quantizeRuns = pkg.precision === 'f16' ? 0 : names.length;
  const minutes = convert.minutes.environment + convert.minutes.convertF16 + convert.minutes.quantizeEach * quantizeRuns;
  const planText = [
    `${entry.label}, package ${cleanLabel(pkg.id)} (${cleanLabel(pkg.precision)}): ${names.length} converted file(s) into ${rel(path.join(ggufDir, pkg.precision))}`,
    `- the maker's converter (${convert.scripts.length} scripts at commit ${runtime.commit.slice(0, 12)}) runs on this computer in a project-local Python environment made by uv, in a fresh private folder ${rel(convertDir)}/run-<id>, removed when the run ends; nothing is installed machine-wide`,
    `- from PyPI, hash-pinned wheels only: ${convert.requirements.map(r => `${r.name} ${r.version}`).join(', ')}; about ${round2(convert.pypiDownloadBytes / 1e6)} MB. ${convert.pypiNote ?? ''}`.trim(),
    `- expected time: about ${minutes} minutes (heuristic, unverified)`,
    `- disk at the peak: ${round2(peakBytes / 1e9)} GB (what this run writes, x ${DISK_FACTOR}); ${machine && Number.isFinite(machine.freeDiskGiB) ? `free disk ${machine.freeDiskGiB} GiB` : 'free disk unknown (no sheet given)'}`,
    `    - F16 files: ${round2(f16Bytes / 1e9)} GB`,
    ...(pkg.precision === 'f16' ? [] : [`    - quantized files: ${round2(quantBytes / 1e9)} GB`]),
    `    - PyPI wheels, the installed environment and the uv cache: ${round2(environmentBytes / 1e9)} GB (heuristic: 3 x the PyPI download)`,
    `    - previous converted files kept while publishing: ${round2(previousBytes / 1e9)} GB (its size in converted.json, else what is on disk)`,
    '    - the originals are already on disk and are linked, not counted again',
    `- the originals are linked, not copied (the links are removed as soon as the converter has finished), and ${keep ? 'stay in the project after the conversion (--delete-originals removes them)' : 'are removed after a successful conversion except where another entry shares the target (requires a separate yes)'}`,
    `- approval digest: ${digest} (binds the runtime pin, the convert block, the layout, the entry id and every package: files, precision, stages and loads, plus the makers, selected package and precision, and sorted deletion targets). Preview with the same --package, --sheet and --delete-originals options as the intended run.`,
    `- the converted files are recorded in ${rel(convertedFile)} (${STATUS}: a local conversion is not pinned by hash)`,
  ].join('\n');
  if (opts['dry-run']) return { code: 0, out: `dry run, nothing was touched or run:\n${planText}\n`, err: '' };

  if (record.conversionApproved.convertDigest !== digest) {
    return refuse('the plan or stack changed since the go-ahead (the approval digest no longer matches); run --dry-run, read the plan again and give the go-ahead again');
  }

  // A fresh private folder for this run; never reused.
  const runId = String(deps.runId());
  if (!RUN_ID.test(runId)) return refuse('the run identifier is not a plain name');
  const runDir = path.join(convertDir, `run-${runId}`);
  if (!isInside(convertDir, runDir)) return refuse('the run folder must stay inside the conversion folder');
  const exists = file => { try { deps.lstat(file); return true; } catch (error) { return !(error?.code === 'ENOENT' || error?.code === 'ENOTDIR'); } };
  if (exists(runDir)) return refuse(`the run folder ${rel(runDir)} already exists; a run never reuses one, so remove it yourself or run again`);
  const lockMessage = `another conversion is running, or one stopped without cleaning up; if none is running, remove ${rel(lockFile)} yourself`;
  if (exists(lockFile)) return refuse(lockMessage);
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
  const networkEnv = allowedEnv(deps.env, deps.platform, { network: true });
  // The quantizer is given no TRELLIS_MODELS: the originals are out of its reach (the input links are removed before it runs).
  const envFor = (outDir, withModels = true, network = false) => ({
    ...(network ? networkEnv : baseEnv), UV_NO_CONFIG: '1', UV_PYTHON_DOWNLOADS: 'never', UV_CACHE_DIR: path.join(runDir, 'uv-cache'),
    TMP: tmpDir, TEMP: tmpDir, TMPDIR: tmpDir, HOME: homeDir, USERPROFILE: homeDir, NO_COLOR: '1', PYTHONUNBUFFERED: '1',
    TRELLIS_FAMILY: 'trellis', ...(withModels ? { TRELLIS_MODELS: inputDir } : {}), TRELLIS_GGUF_OUT: outDir,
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
  const lockText = `${JSON.stringify({ runId, at: new Date(deps.now()).toISOString() })}\n`;
  let ownsRun = false;
  let lockHeld = false;
  let convertMade = false;
  // Anything this run wrote that is still on disk: the run folder, published files, a lock that could not be removed, a .convert this run made.
  state.left = () => exists(runDir) || state.published === true || state.lockLeft === true || (convertMade && exists(convertDir));
  const releaseLock = () => {
    if (!lockHeld) return;
    lockHeld = false;
    if (deps.readText(lockFile) !== lockText) return; // not this run's lock any more: left alone
    unlinkQuiet(lockFile);
    if (exists(lockFile)) {
      state.lockLeft = true;
      kept.push(`${rel(lockFile)} (the lock could not be removed; remove it yourself before the next run)`);
    }
  };
  const cleanRun = () => {
    if (ownsRun && state.keepRun) {
      // A previous file could not be put back: its only copy is in this run folder, so the folder stays.
      kept.push(`${rel(runDir)} (holds the previous files that could not be put back; move them back by hand)`);
      ownsRun = false;
    }
    if (ownsRun) {
      try { deps.removeTree(runDir); } catch { /* checked below */ }
      if (exists(runDir)) { kept.push(`${rel(runDir)} (could not be removed)`); state.runStuck = true; } else removed.push(rel(runDir));
      ownsRun = false;
    }
  };
  state.cleanup = () => {
    cleanRun();
    releaseLock();
    if (convertMade && !convertDirExisted && !ownsRun && !exists(runDir)) { try { deps.rmdir(convertDir); } catch { /* not empty or not there */ } }
  };
  const stop = (reason, code) => {
    state.cleanup();
    // The code follows what is left on disk: an explicit 3 (a verification mismatch) stays 3 only when everything this run wrote
    // was removed; the run folder (when it could not be removed or holds the only copy of a file) and published files count.
    const left = state.left();
    const exit = code === 3 && !left ? 3 : 4;
    const lines = [`${exit === 4 ? 'stopped after writing: ' : ''}${reason}`];
    if (exit === 4 || kept.length || removed.length) lines.push(`kept: ${kept.length ? kept.join(', ') : 'none'}`, `removed: ${removed.length ? removed.join(', ') : 'none'}`);
    return { code: exit, out: `${planText}\n`, err: `${lines.join('\n')}\n` };
  };

  // The first write: .convert (tracked, so an unexpected stop can say it is still there), then the lock, then the private run folder.
  state.durable = true;
  convertMade = !convertDirExisted;
  deps.mkdir(convertDir);
  try { deps.writeNew(lockFile, lockText); } catch (error) {
    state.cleanup();
    if (error?.code === 'EEXIST') return refuse(lockMessage);
    throw error;
  }
  lockHeld = true;
  deps.mkdirNew(runDir, deps.platform === 'win32' ? undefined : 0o700);
  ownsRun = true;
  for (const dir of [toolsDir, inputDir, tmpDir, homeDir, path.join(runDir, 'uv-cache'), outRoot]) deps.mkdir(dir);

  // 7. The two converter scripts, from the runtime's commit only, with no redirect: verified in memory, written once, made read-only.
  const rawPrefix = `https://raw.githubusercontent.com/${runtime.name}/${runtime.commit}/`;
  for (const script of convert.scripts) {
    const dest = path.join(toolsDir, base(script.path));
    const url = `${rawPrefix}${script.path}`;
    let bytes;
    try {
      if (!url.startsWith(rawPrefix)) throw new Error('url');
      bytes = await deps.fetchBytes(url, { timeoutMs: FETCH_TIMEOUT_MS, maxBytes: script.bytes });
      if (!Buffer.isBuffer(bytes)) throw new Error('bytes');
    } catch (error) {
      if (error?.code === 'TOO_LARGE') return stop(`snapshot broken: the converter script ${script.path} is larger than the ${script.bytes} bytes the stack pins (size); nothing was written or run`, 3);
      return stop(`the converter script ${script.path} could not be downloaded; nothing else was done`);
    }
    if (bytes.length !== script.bytes || sha256Bytes(bytes) !== script.sha256.toLowerCase()) {
      return stop(`snapshot broken: the converter script ${script.path} does not match the stack (${bytes.length !== script.bytes ? 'size' : 'sha256'}); nothing was written or run`, 3);
    }
    try { deps.writeNew(dest, bytes); } catch (error) { return stop(`the converter script ${script.path} could not be saved (${error?.code ?? 'error'}); nothing was run`); }
    // Read-only for the owner. The hash is still checked again before every Python call. On Windows chmod only toggles the read-only flag, and EPERM is ignored.
    try { deps.chmod(dest, 0o400); } catch (error) {
      if (!(deps.platform === 'win32' && error?.code === 'EPERM')) return stop(`the converter script ${script.path} could not be locked read-only (${error?.code ?? 'error'}); nothing was run`);
    }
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
  const made = await deps.runEnv(uvPath, ['venv', '--no-config', '--no-python-downloads', envDir], { timeoutMs: VENV_TIMEOUT_MS, env: envFor(f16Out), cwd: runDir });
  if (!ranOk(made)) return stop(`uv could not create the environment (${why(made)}); install a Python 3 yourself if none is on this computer, this script never installs one`);
  const pip = await deps.runEnv(uvPath, ['pip', 'install', '--no-config', '--python', python, '--no-python-downloads', '--require-hashes', '--no-deps', '--only-binary', ':all:', '--index-url', 'https://pypi.org/simple', '-r', reqFile], { timeoutMs: PIP_TIMEOUT_MS, env: envFor(f16Out, true, true), cwd: runDir });
  if (!ranOk(pip)) return stop(`installing the pinned packages did not complete (${why(pip)}); nothing was converted`);

  // 11 and 12. Convert, then quantize, into this run's own output folders.
  const convertScript = path.join(toolsDir, base(convert.command.convert[0]));
  const problemBefore = await scriptProblem();
  if (problemBefore) return stop(problemBefore, 3);
  // -I: isolated mode (no script folder, current folder, user site or PYTHON* variables on sys.path), so only the packages installed
  // above and the standard library can be imported. The converter is never given the quantize script:
  // convert.py imports only json, struct, sys, os, numpy and gguf (read in the converter at the pinned commit; recorded in
  // references/runtimes/trellis-cpp.md), and convert.command.convert names tools/convert.py and component names only;
  // quantize_gguf.py runs only as its own command below.
  const converted = await deps.runEnv(python, ['-I', convertScript, ...convert.command.convert.slice(1)], { timeoutMs: CONVERT_TIMEOUT_MS, env: envFor(f16Out), cwd: runDir });
  // The originals are hashed again through their links: the converter reads them and must not have changed them.
  const originalsChanged = async () => {
    const changed = [];
    for (const item of entry.layout.files) {
      const source = originals.find(o => o.file.repo === item.repo && o.file.path === item.path);
      const got = await hashIfThere(deps, path.join(inputDir, ...item.as.split('/')));
      if (!got || got.link || got.nonFile || got.unreadable || got.bytes !== source.file.bytes || got.sha256 !== source.file.sha256.toLowerCase()) changed.push({ item, source });
    }
    return changed;
  };
  const changedOnes = await originalsChanged();
  // The links go as soon as the converter is done and the originals are checked, before any quantizer runs.
  try { deps.removeTree(inputDir); } catch { /* checked below */ }
  const inputLeft = exists(inputDir);
  let changed = null;
  if (changedOnes.length) {
    const names = changedOnes.map(({ item }) => `${cleanLabel(item.path)} of ${cleanLabel(item.repo)}`);
    changed = `the original${names.length === 1 ? '' : 's'} ${names.join(', ')} changed while the converter ran; nothing was published`;
    for (const { source } of changedOnes) {
      const text = `${rel(source.abs)} (changed during the run; check it)`;
      if (!kept.includes(text)) kept.push(text);
    }
  }
  // A changed original is damage that stays on disk: the exit is 4, never 3.
  if (!ranOk(converted)) return stop(`the conversion did not complete (${why(converted)}); ${changed ?? 'the linked originals were checked again and are unchanged'}`);
  if (changed) return stop(changed);
  if (inputLeft) return stop('the input links could not be removed (they stay in the run folder); nothing more was run');
  if (pkg.precision !== 'f16') {
    const outDir = path.join(outRoot, pkg.precision);
    deps.mkdir(outDir);
    const quantizeScript = path.join(toolsDir, base(convert.command.quantize[0]));
    for (const name of names) {
      const problem = await scriptProblem();
      if (problem) return stop(problem, 3);
      const ran = await deps.runEnv(python, ['-I', quantizeScript, path.join(f16Out, name), path.join(outDir, name), QUANT_ARGS[pkg.precision]], { timeoutMs: QUANTIZE_TIMEOUT_MS, env: envFor(outDir, false), cwd: runDir });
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

  // Another run, or fetch-stack, may have written converted.json or manifest.json during the long conversion: stop, publish nothing.
  const nowManifest = readStrict(deps, manifestFile, 'manifest.json');
  const nowConverted = readStrict(deps, convertedFile, 'converted.json');
  if (nowManifest.error || nowConverted.error) return stop(`${(nowManifest.error ?? nowConverted.error)}; nothing was published and the new output was removed`);
  const unchangedSinceStart = which => {
    const now = which === 'manifest' ? readStrict(deps, manifestFile, 'manifest.json') : readStrict(deps, convertedFile, 'converted.json');
    return !now.error && now.text === (which === 'manifest' ? startedWith.manifest : startedWith.converted);
  };
  if (!unchangedSinceStart('converted') || !unchangedSinceStart('manifest')) {
    return stop('converted.json or manifest.json changed while the conversion ran (another conversion or fetch-stack?); nothing was published and the new output was removed');
  }
  // Every destination that already exists must be a regular file: a directory or a link is never moved aside (and later deleted).
  const unsafe = (target, what) => {
    const err = checkSafePath(deps, project.abs, target, what);
    if (err) throw Object.assign(new Error(err), { code: 'UNSAFE', detail: err });
  };
  for (const precision of precisions) {
    for (const name of names) {
      const dest = path.join(ggufDir, precision, name);
      const err = checkSafePath(deps, project.abs, dest, name);
      if (err) return stop(`${err}; nothing was moved or published`);
      if (!exists(dest)) continue;
      let st = null;
      try { st = deps.lstat(dest); } catch { st = null; }
      if (!st?.isFile?.() || st.isSymbolicLink?.()) return stop(`${rel(dest)} is not a regular file, so it is not moved aside; nothing was moved or published`);
    }
  }

  // Publish by rename: the previous set is moved aside first and removed only with the run folder, after the new set is in place.
  const moved = [];
  const placed = [];
  const madeDirs = [];
  let notRemoved = false;
  const restore = () => {
    for (const dest of placed.reverse()) {
      // A new file that cannot be removed stays on disk: it is said, never hidden.
      if (!unlinkQuiet(dest) && exists(dest)) { notRemoved = true; kept.push(`${rel(dest)} (the new file could not be removed)`); }
    }
    for (const [from, to] of moved.reverse()) {
      try { deps.rename(to, from); } catch { state.keepRun = true; kept.push(`${rel(to)} (the previous file could not be put back)`); }
    }
    for (const dir of madeDirs.reverse()) { try { deps.rmdir(dir); } catch { /* not empty */ } }
  };
  const restoreSaid = () => (state.keepRun ? 'not every previous file could be put back' : notRemoved ? 'a new file could not be removed' : 'the previous files and the record were put back');
  try {
    for (const dir of [ggufDir, ...precisions.map(p => path.join(ggufDir, p))]) {
      if (!exists(dir)) { unsafe(dir, 'converted files'); deps.mkdir(dir); madeDirs.push(dir); }
    }
    for (const precision of precisions) {
      for (const name of names) {
        const dest = path.join(ggufDir, precision, name);
        unsafe(dest, name);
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
        unsafe(dest, name);
        deps.rename(path.join(outRoot, precision, name), dest);
        placed.push(dest);
      }
    }
  } catch (error) {
    restore();
    return stop(`could not publish the converted files (${error?.detail ?? error?.code ?? 'error'}); ${restoreSaid()}`);
  }
  try {
    unsafe(convertedFile, 'converted record');
    writeAtomic(deps, convertedPlan.file, `${JSON.stringify(recordText, null, 2)}\n`);
  } catch (error) {
    restore();
    return stop(`could not write the record (${error?.detail ?? error?.code ?? 'error'}); ${restoreSaid()}`);
  }
  state.published = true;
  for (const precision of precisions) kept.push(`${rel(path.join(ggufDir, precision))} (${names.length} file(s), recorded)`);
  kept.push(rel(convertedFile));

  // The run folder goes first (its links and the previous set), then the originals, when the user said yes. The lock is held until the end.
  cleanRun();
  if (state.runStuck) return stop('the run folder could not be removed', 4);

  // 13. The originals: kept unless the user said yes to removing them.
  const sharedKept = [];
  if (opts['delete-originals']) {
    if (!unchangedSinceStart('manifest')) return stop('manifest.json changed while the conversion ran (another conversion or fetch-stack?); the originals were not removed');
    const deleted = new Set();
    const stuck = [];
    // Only rows with a text target are keyed; the others are left as they are and stay in the manifest.
    const allRows = manifest.manifest.files;
    for (const { file, abs, key } of distinct) {
      // A file that a row of another entry still lists (the same target key) stays, with its rows.
      if (sharedKeys.has(key)) { sharedKept.push(rel(abs)); continue; }
      // Checked again right before the unlink: a link that appeared meanwhile is not followed.
      if (checkSafePath(deps, project.abs, abs, 'original')) { stuck.push(rel(abs)); continue; }
      if (unlinkQuiet(abs)) { deleted.add(key); removed.push(rel(abs)); } else stuck.push(rel(abs));
    }
    kept.push(...sharedKept.map(f => `${f} (another entry still lists it)`));
    kept.push(...stuck.map(f => `${f} (could not be removed)`));
    if (deleted.size) {
      const still = stuck.length ? 'the originals that were removed are still listed in the manifest' : 'the originals were removed but the manifest still lists them';
      if (!unchangedSinceStart('manifest')) return stop(`manifest.json changed while the originals were removed (another conversion or fetch-stack?); ${still}`);
      const manifestPlan = planWrite(deps, manifestFile, MANIFEST_SCHEMA, 'manifest');
      if (manifestPlan.error) return stop(`${manifestPlan.error}; ${still}`, 4);
      try {
        const left = allRows.filter(f => !(keyed(f) && mine(f) && deleted.has(targetKey(rowTarget(f)))));
        writeAtomic(deps, manifestPlan.file, `${JSON.stringify({ ...manifest.manifest, files: left }, null, 2)}\n`);
      } catch (error) { return stop(`could not update the manifest (${error?.code ?? 'error'}); ${still}`, 4); }
    }
    if (stuck.length) return stop(`could not remove ${stuck.join(', ')}`, 4);
  }

  state.cleanup();
  if (state.lockLeft) return stop('the lock could not be removed', 4);
  const tail = opts['delete-originals']
    ? `the originals were removed as you asked${sharedKept.length ? ', except the ones listed in kept' : ''}; converting another precision needs them fetched again with fetch-stack`
    : `the originals stay in ${rel(modelsDir)} (run again with --delete-originals, after its recorded yes, to remove them)`;
  return {
    code: 0,
    out: `${planText}\ndone: ${names.length} file(s) converted to ${cleanLabel(pkg.precision)} in ${rel(path.join(ggufDir, pkg.precision))}, record ${rel(convertedFile)} (${STATUS})\n${sharedKept.length ? `kept: ${sharedKept.join(', ')} (another entry still lists ${sharedKept.length === 1 ? 'it' : 'them'}, so it was not removed)\n` : ''}${tail}\n`,
    err: '',
  };
}

const PYTHON_SCHEMA = 'creative-tech-triage-python-tier/1';
const PYTHON_QUESTION = "May setup.py or CMake code from the pinned source run on this computer with your rights? The built files are recorded, not pinned.";
// An entry without a build installs only hash-pinned wheels: it has its own go-ahead, which does not mention setup.py or CMake.
const PYTHON_WHEELS_QUESTION = "May the setup install this model's Python packages on this computer? It installs only wheels whose hashes are pinned and builds nothing: no setup.py, no CMake and no compiler runs.";
const pythonQuestion = entry => (entry.python.build ? PYTHON_QUESTION : PYTHON_WHEELS_QUESTION);

const runnerImports = `import hashlib, importlib.util, io, json, os, shutil, sys, types
from pathlib import Path
from PIL import Image
import torch

settings = json.loads(sys.argv[1])
code, models = Path(settings["code"]), Path(settings["models"])
maker = models / settings["maker"]
device = settings["device"]
sys.path.insert(0, str(code))
image_path, output = sys.argv[2:]
torch.set_grad_enabled(False)

def load_module(name, file):
    spec = importlib.util.spec_from_file_location(name, file)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module

# A runner whose BiRefNet cut-out is untested in its environment sets this; a failed cut-out then says so.
cutout_untested = None

def cutout():
    image = Image.open(image_path, formats=["PNG", "JPEG", "WEBP"])
    rgba = image.convert("RGBA")
    if image.format == "PNG" and rgba.getchannel("A").getextrema()[0] < 255 and rgba.getchannel("A").getextrema()[1] > 0:
        return rgba
    try:
        from safetensors.torch import load_file
        from torchvision import transforms
        folder = models / "ZhengPeng7/BiRefNet"
        package = types.ModuleType("verified_birefnet")
        package.__path__ = [str(folder)]
        sys.modules[package.__name__] = package
        config = load_module("verified_birefnet.BiRefNet_config", folder / "BiRefNet_config.py")
        module = load_module("verified_birefnet.birefnet", folder / "birefnet.py")
        net = module.BiRefNet(config.BiRefNetConfig(bb_pretrained=False))
        net.load_state_dict(load_file(str(folder / "model.safetensors")))
        net.to(device).eval()
        prep = transforms.Compose([transforms.Resize((1024, 1024)), transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])])
        mask = net(prep(rgba.convert("RGB")).unsqueeze(0).to(device))[-1].sigmoid().cpu()[0]
        rgba.putalpha(transforms.ToPILImage()(mask).resize(rgba.size))
        lo, hi = rgba.getchannel("A").getextrema()
        if lo == 255 or hi == 0:
            raise SystemExit("cut-out produced no usable alpha channel")
        return rgba
    except (Exception, SystemExit) as error:
        if cutout_untested:
            raise SystemExit(cutout_untested + " (" + str(error) + ")")
        raise
`;

export const PYTHON_RUNNERS = Object.freeze({
  triposr: runnerImports + `
from packaging.version import Version
if Version(torch.__version__) < max(Version("2.6.0"), Version(settings["torchMin"] or "2.6.0")):
    raise SystemExit("TripoSR needs PyTorch 2.6 or newer and the specified torchMin")
if os.environ.get("TORCH_FORCE_WEIGHTS_ONLY_LOAD") != "1" or "TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD" in os.environ:
    raise SystemExit("TripoSR requires weights-only loading")
buf = (maker / "model.ckpt").read_bytes()
if hashlib.sha256(buf).hexdigest() != settings["checkpointHash"]:
    raise SystemExit("checkpoint hash mismatch")
weights = torch.load(io.BytesIO(buf), map_location="cpu", weights_only=True)
del buf
from omegaconf import OmegaConf
from tsr.system import TSR
from tsr.utils import resize_foreground
import numpy as np
rev = settings["dinoRevision"]
cache = Path(os.environ["HF_HOME"]) / "hub/models--facebook--dino-vitb16"
snapshot = cache / "snapshots" / rev
snapshot.mkdir(parents=True)
(cache / "refs").mkdir()
(cache / "refs/main").write_text(rev)
shutil.copyfile(models / "facebook/dino-vitb16/config.json", snapshot / "config.json")
cfg = OmegaConf.load(maker / "config.yaml")
OmegaConf.resolve(cfg)
model = TSR(cfg)
model.load_state_dict(weights)
model.to(device).eval()
model.renderer.set_chunk_size(8192)
cutout_untested = "TripoSR: the BiRefNet cut-out failed. It has run on one machine (Windows, a 16 GB NVIDIA card, the cu126 lock), not on every setup. A PNG with usable transparency (some pixels see-through, some solid) works without it."
foreground = cutout()
rgba = np.asarray(resize_foreground(foreground, 0.85)).astype(np.float32) / 255.0
rgb = rgba[:, :, :3] * rgba[:, :, 3:] + (1 - rgba[:, :, 3:]) * 0.5
scene = model([Image.fromarray((rgb * 255).astype(np.uint8))], device=device)
model.extract_mesh(scene, True, resolution=256)[0].export(output)
`,
  triposg: runnerImports + `
from triposg.pipelines.pipeline_triposg import TripoSGPipeline
from scripts.image_process import prepare_image
import numpy as np
import trimesh
if device != "cuda": raise SystemExit("TripoSG requires CUDA")
image = cutout()
alpha_path = Path(os.environ["TMPDIR"]) / "foreground.png"
image.save(alpha_path)
image = prepare_image(str(alpha_path), bg_color=np.array([1.0, 1.0, 1.0]), rmbg_net=None)
pipe = TripoSGPipeline.from_pretrained(str(maker), use_safetensors=True, local_files_only=True).to("cuda", torch.float16)
try:
    result = pipe(image=image, generator=torch.Generator(device=pipe.device).manual_seed(42), num_inference_steps=50, guidance_scale=7.0)
except AttributeError as error:
    # the maker's flash_extract_geometry prints a failed mesh extraction and returns (None, None); its pipeline then fails on None.astype
    if "'NoneType' object has no attribute 'astype'" not in str(error):
        raise
    raise SystemExit("TripoSG: the mesh extraction failed (the maker's code printed the reason on standard output); no mesh was written")
vertices, faces = result.samples[0]
if vertices is None or faces is None or len(faces) == 0:
    raise SystemExit("TripoSG: the mesh extraction gave no faces; no mesh was written")
trimesh.Trimesh(vertices.astype(np.float32), np.ascontiguousarray(faces)).export(output)
`,
  // TripoSG without a compile step: the maker's marching-cubes decoder (use_flash_decoder=False, its own public switch) on the processor.
  // Everything else is the runner above. triposg/inference_utils.py imports diso at the top of the module and diso has no wheel, so only
  // the import name is registered here: it loads nothing and builds nothing, and its DiffDMC, which only the flash decoder constructs,
  // stops the run with a clear message.
  'triposg-mc': runnerImports + `
class DiffDMC:
    def __init__(self, *args, **kwargs):
        raise SystemExit("TripoSG without a compile step: the flash decoder needs diso, which this route does not build")
diso = types.ModuleType("diso")
diso.DiffDMC = DiffDMC
sys.modules["diso"] = diso
from triposg.pipelines.pipeline_triposg import TripoSGPipeline
from scripts.image_process import prepare_image
import numpy as np
import trimesh
if device != "cuda": raise SystemExit("TripoSG requires CUDA")
image = cutout()
alpha_path = Path(os.environ["TMPDIR"]) / "foreground.png"
image.save(alpha_path)
image = prepare_image(str(alpha_path), bg_color=np.array([1.0, 1.0, 1.0]), rmbg_net=None)
pipe = TripoSGPipeline.from_pretrained(str(maker), use_safetensors=True, local_files_only=True).to("cuda", torch.float16)
try:
    result = pipe(image=image, generator=torch.Generator(device=pipe.device).manual_seed(42), num_inference_steps=50, guidance_scale=7.0, use_flash_decoder=False)
except AttributeError as error:
    # the maker's hierarchical_extract_geometry prints a failed mesh extraction and returns (None, None); its pipeline then fails on None.astype
    if "'NoneType' object has no attribute 'astype'" not in str(error):
        raise
    raise SystemExit("TripoSG: the mesh extraction failed (the maker's code printed the reason on standard output); no mesh was written")
vertices, faces = result.samples[0]
if vertices is None or faces is None or len(faces) == 0:
    raise SystemExit("TripoSG: the mesh extraction gave no faces; no mesh was written")
trimesh.Trimesh(vertices.astype(np.float32), np.ascontiguousarray(faces)).export(output)
`,
  sf3d: runnerImports + `
if not settings["extraWeights"].get("openClip"):
    raise SystemExit("SF3D open_clip pretrained weight source is unknown until the gated config names a verified local file")
from omegaconf import OmegaConf
from safetensors.torch import load_file
from sf3d.system import SF3D
cfg = OmegaConf.load(maker / "config.yaml")
cfg.image_tokenizer.pretrained_model_name_or_path = str(models / "facebook/dinov2-large")
cfg.image_estimator.pretrain = str(models / settings["extraWeights"]["openClip"])
model = SF3D(cfg)
model.load_state_dict(load_file(str(maker / "model.safetensors")))
model.to(device).eval()
mesh, _ = model.run_image(cutout(), bake_resolution=256)
mesh.export(output)
`,
});

export function setupDigest(entry, device, toolchain, runnerHash, packageId = entry.packages[0].id, lockId = null, cudaToolkit = null, buildPath = null, cmakeBuild = null, buildArch = null, msvcBuild = null) {
  return sha256Text(canonical({
    id: entry.id, maker: entry.maker, makers: entry.makers, packages: entry.packages, python: entry.python,
    device, lockId, buildPath,
    cudaToolkit: cudaToolkit ? {
      dir: cudaToolkit.dir,
      version: cudaToolkit.version,
      nvcc: cudaToolkit.nvcc ?? null,
      nvccBytes: cudaToolkit.nvccBytes ?? null,
      nvccSha256: cudaToolkit.nvccSha256 ?? null,
    } : null,
    toolchain, runnerHash, packageId,
    // only when set (Windows with a CUDA toolkit): every other digest stays as it was
    ...(cmakeBuild ? { cmakeBuild } : {}),
    // a Windows CUDA build that uses no CMake generator: the machine architecture passed to it; never set with cmakeBuild, so a cmake build's digest is as before
    ...(!cmakeBuild && buildArch ? { processorArchitecture: buildArch } : {}),
    // the same build: DISTUTILS_USE_SDK, the MSVC include and lib folders checked, and the INCLUDE and LIB values the build is given
    ...(msvcBuild ? { msvcBuild } : {}),
  }));
}

async function hashExecutable(deps, file) {
  try {
    const h = await deps.hashFile(file);
    if (!Number.isSafeInteger(h?.bytes) || h.bytes < 0 || !HEX64.test(String(h?.sha256))) return null;
    return { bytes: h.bytes, sha256: String(h.sha256).toLowerCase() };
  } catch {
    return null;
  }
}

// ours: the folder after "Microsoft Visual Studio" names the release; CMake's generator for it is fixed here, never guessed.
const VS_GENERATORS = { 2017: 'Visual Studio 15 2017', 2019: 'Visual Studio 16 2019', 2022: 'Visual Studio 17 2022', 18: 'Visual Studio 18 2026' };
const VS_COMPILER = /^(.+)\\VC\\Tools\\MSVC\\([0-9][0-9.]*)\\bin\\Host([A-Za-z0-9]+)\\([A-Za-z0-9]+)\\cl\.exe$/i;
// ours: the spellings of PROCESSOR_ARCHITECTURE a Visual Studio build accepts, by lower-case input, with the canonical spelling.
const ARCHITECTURES = { amd64: 'AMD64', arm64: 'ARM64', x86: 'x86' };
// ours: the compiler target each lock architecture needs, in CMake's platform spelling.
const LOCK_TARGETS = { x86_64: 'x64', arm64: 'ARM64' };
/**
 * The target and host of the bound Visual Studio compiler, read from <instance>\VC\Tools\MSVC\<version>\bin\Host<host>\<target>\cl.exe,
 * for every Windows build with a bound CUDA toolkit: the target must be the one the picked lock needs and the host x64 or x86.
 * `cmake` only chooses the wording of the messages (the CMake build says what it could not derive). Returns
 * { instance, version, host, target } (target in CMake's platform spelling, host lower case) or { error }.
 */
export function msvcCompiler(compilerPath, lockArch, cmake = false) {
  const m = VS_COMPILER.exec(String(compilerPath ?? '').replace(/\//g, '\\'));
  if (!m) return { error: 'the compiler path is not <Visual Studio folder>\\VC\\Tools\\MSVC\\<version>\\bin\\Host<host>\\<target>\\cl.exe, so ' + (cmake ? 'the CMake generator, instance and toolset cannot be derived' : 'its target and host cannot be read') };
  const [, instance, version, hostRaw, targetRaw] = m;
  const target = { x64: 'x64', arm64: 'ARM64' }[targetRaw.toLowerCase()];
  if (!target) return { error: 'the compiler target "' + cleanLabel(targetRaw) + '" is not x64 or arm64, so ' + (cmake ? 'the CMake platform cannot be derived' : 'it cannot be checked against the lock') };
  const want = LOCK_TARGETS[lockArch];
  if (!want) return { error: 'the lock architecture "' + cleanLabel(String(lockArch)) + '" has no known compiler target' };
  if (target !== want) return { error: 'the compiler target is ' + target + ', but the picked lock needs ' + want + (cmake ? ', so the CMake platform cannot be derived' : '') };
  const host = hostRaw.toLowerCase();
  if (!['x64', 'x86'].includes(host)) return { error: 'the compiler host "' + cleanLabel(hostRaw) + '" is not x64 or x86, so ' + (cmake ? 'the CMake toolset cannot be derived' : 'the build cannot be told the machine architecture') };
  return { instance, version, host, target };
}

/**
 * The MSVC folders a setuptools build must see in INCLUDE and LIB, taken from the bound compiler path
 * <instance>\VC\Tools\MSVC\<version>\bin\Host<host>\<target>\cl.exe: <instance>\VC\Tools\MSVC\<version>\include and ...\lib\<target>.
 * setuptools uses the given environment whole only when DISTUTILS_USE_SDK is set; otherwise it runs vswhere and activates the newest
 * Visual Studio it finds, which may be another one than the one bound here (and one nvcc refuses as a host compiler). So the build is
 * given the environment as is, and only after INCLUDE and LIB are shown to belong to the bound compiler: both set; both holding the
 * bound include and lib folders (case and a trailing separator ignored); neither holding any other \VC\Tools\MSVC\ folder (another
 * toolset or another Visual Studio). Entries of the Windows Kits and others are not looked at. `include` and `lib` are the raw values.
 * Returns { versionDir, include, lib, vsRoot } (the two folders) or { error }.
 */
export function msvcBuildEnv(compilerPath, include, lib) {
  const clPath = String(compilerPath ?? '').replace(/\//g, '\\');
  const m = VS_COMPILER.exec(clPath);
  if (!m) return { error: 'the compiler path is not <Visual Studio folder>\\VC\\Tools\\MSVC\\<version>\\bin\\Host<host>\\<target>\\cl.exe, so its include and lib folders cannot be derived' };
  const [, vsRoot, version, , targetRaw] = m;
  const marker = '\\vc\\tools\\msvc\\';
  const versionDir = vsRoot + '\\VC\\Tools\\MSVC\\' + version;
  const includeDir = versionDir + '\\include', libDir = versionDir + '\\lib\\' + targetRaw.toLowerCase();
  // . and .. are resolved first (path.win32.normalize), so an entry such as <bound>\..\<other>\include is judged by the folder it names
  const entries = value => String(value ?? '').split(';').map(x => x.trim()).filter(Boolean).map(x => path.win32.normalize(x).replace(/\\+$/, ''));
  const problems = [];
  for (const [name, value, want] of [['INCLUDE', include, includeDir], ['LIB', lib, libDir]]) {
    const list = entries(value);
    if (!list.length) { problems.push(name + ' is not set'); continue; }
    if (!list.some(e => e.toLowerCase() === want.toLowerCase())) problems.push(name + ' has no entry ' + want);
    // the MSVC version folder of the first entry that is under another one; shown with its backslashes (cleanLabel would cut a path at 40 characters)
    let other = null;
    for (const e of list) {
      const low = e.toLowerCase(), at = low.indexOf(marker);
      if (at < 0) continue;
      const end = at + marker.length + low.slice(at + marker.length).split('\\')[0].length;
      if (low.slice(0, end) !== versionDir.toLowerCase()) { other = e.slice(0, end); break; }
    }
    if (other) problems.push(name + ' holds an entry of another MSVC folder (' + other.replace(/[^\p{L}\p{N} ._:=,+()\\-]/gu, '?').slice(0, 200) + ')');
  }
  if (problems.length) {
    // the developer environment of the bound host and target: vcvarsall.bat <host>_<target>, or <arch> alone when they are the same
    const arch = { x64: 'amd64', x86: 'x86', arm64: 'arm64' };
    const host = arch[m[3].toLowerCase()] ?? m[3].toLowerCase(), target = arch[targetRaw.toLowerCase()] ?? targetRaw.toLowerCase();
    const spec = host === target ? target : host + '_' + target;
    const prompt = spec === 'amd64' ? 'its x64 Native Tools Command Prompt (vcvars64.bat' : spec === 'arm64' ? 'its ARM64 Native Tools Command Prompt (vcvarsarm64.bat' : 'its developer environment for this host and target (vcvarsall.bat ' + spec;
    return { error: 'The build environment is not the one of the Visual Studio the Skill bound (' + clPath + '): ' + problems.join('; ') + '. Start the setup from '
      + prompt + ' of ' + vsRoot + ') and run it again.' };
  }
  return { versionDir, include: includeDir, lib: libDir, vsRoot };
}

// ours: the folder names of the Windows SDK's per-architecture tool folders (<WindowsSdkVerBinPath>\<host>), by the compiler host.
const SDK_HOST_FOLDERS = { x64: 'x64', x86: 'x86', arm64: 'arm64' };
// ours: programs the build takes from the bound compiler or the toolkit; the SDK tool folder must not hold a file of these names
const SDK_RESERVED = ['cl.exe', 'link.exe', 'lib.exe', 'cvtres.exe', 'nvcc.exe', 'python.exe', 'uv.exe'];
/**
 * The Windows SDK tool folder a setuptools build on Windows needs on its PATH. With /MANIFEST:EMBED (setuptools' DLL link flags)
 * link.exe starts rc.exe, which lives with rcdll.dll in %WindowsSdkVerBinPath%\<host architecture>, not in the MSVC bin folder
 * (link.exe looks only in its own folder and on the PATH; without them it stops with LNK1158 "cannot run 'rc.exe'"). The developer
 * prompt sets WindowsSdkVerBinPath (winsdk.bat) and puts that folder on its own PATH; the build PATH here is built, not inherited,
 * so the folder is taken from that variable, never searched for. The SDK tools are those of the compiler's host (x64 for HostX64).
 * The folder must be <Kits root>\bin\<version>; INCLUDE and LIB must hold that root's Include\<version>\um and \shared and Lib\<version>\um\<target>
 * (`target`: the bound compiler's target, x64 or arm64, not its host) and name no other SDK version (UCRT entries may); it must hold rc.exe and rcdll.dll, and hold
 * no file named like a tool the build takes from elsewhere: `reserved` adds the names of the bound cmake and tar to SDK_RESERVED.
 * `include` and `lib` are the raw values; `vsRoot` only names the Visual Studio in the refusal.
 * Returns { dir, version, host, tools: [{ name, bytes, sha256 }] } or { error }.
 */
export async function windowsSdkTools(deps, env, compilerHost, include, lib, { vsRoot = null, reserved = [], target = 'x64' } = {}) {
  const fail = why => ({ error: 'The Windows SDK tool folder is not the one of the developer environment of the Visual Studio the Skill bound'
    + (vsRoot ? ' (' + vsRoot + ')' : '') + ': ' + why + '. Start the setup from the developer environment (the Native Tools Command Prompt) of that Visual Studio and run it again.' });
  const hostFolder = SDK_HOST_FOLDERS[String(compilerHost).toLowerCase()];
  if (!hostFolder) return fail('the compiler host "' + cleanLabel(String(compilerHost)) + '" has no Windows SDK tool folder');
  const raw = envLookup(env, 'WindowsSdkVerBinPath', true);
  if (raw === undefined || !String(raw).trim()) return fail('WindowsSdkVerBinPath is not set');
  const shown = s => String(s).replace(/[^\p{L}\p{N} ._:=,+()\\-]/gu, '?').slice(0, 200);
  const value = String(raw).trim().replace(/\//g, '\\');
  if (!/^[A-Za-z]:\\/.test(value)) return fail('WindowsSdkVerBinPath (' + shown(value) + ') is not an absolute folder on a drive');
  const base = path.win32.normalize(value).replace(/\\+$/, '');
  const version = path.win32.basename(base);
  if (!/^\d+(\.\d+)+$/.test(version)) return fail('WindowsSdkVerBinPath (' + shown(base) + ') does not end in a Windows SDK version such as 10.0.26100.0');
  // it must be <Kits root>\bin\<version>; the Include and Lib folders the build sees are judged against the same root
  const binDir = path.win32.dirname(base);
  if (path.win32.basename(binDir).toLowerCase() !== 'bin' || path.win32.dirname(binDir) === binDir) return fail('WindowsSdkVerBinPath (' + shown(base) + ') is not <Windows Kits folder>\\bin\\' + version);
  const root = path.win32.dirname(binDir);
  // . and .. are resolved first, as in msvcBuildEnv, so an entry is judged by the folder it names
  const entries = v => String(v ?? '').split(';').map(x => x.trim()).filter(Boolean).map(x => path.win32.normalize(x.replace(/\//g, '\\')).replace(/\\+$/, '').toLowerCase());
  const incList = entries(include), libList = entries(lib);
  // The SDK version in the Kits entries of INCLUDE and LIB. The UCRT folders are left out: winsdk.bat may take another UCRT version
  // than WindowsSDKVersion, so \Include\<v2>\ucrt and \Lib\<v2>\ucrt\<target> may sit beside the SDK version's own entries.
  const versions = new Set();
  for (const e of [...incList, ...libList]) {
    const m = /\\windows kits\\10\\(?:include|lib)\\([^\\]+)(?:\\([^\\]+))?(?:\\|$)/.exec(e);
    if (m && m[2] !== 'ucrt') versions.add(m[1]);
  }
  if (versions.size > 1) return fail('INCLUDE and LIB name more than one Windows SDK version (' + [...versions].map(shown).sort().join(', ') + ')');
  if (versions.size === 1 && [...versions][0] !== version.toLowerCase()) return fail('INCLUDE and LIB name Windows SDK version ' + shown([...versions][0]) + ', but WindowsSdkVerBinPath is version ' + shown(version));
  // the entries of that version the build needs, for the target of the bound compiler (not its host)
  const want = [
    ['INCLUDE', incList, root + '\\Include\\' + version + '\\um'],
    ['INCLUDE', incList, root + '\\Include\\' + version + '\\shared'],
    ['LIB', libList, root + '\\Lib\\' + version + '\\um\\' + String(target).toLowerCase()],
  ];
  const missing = want.filter(([, list, folder]) => !list.includes(folder.toLowerCase())).map(([name,, folder]) => name + ' has no entry ' + shown(folder));
  if (missing.length) return fail(missing.join('; '));
  const dir = base + '\\' + hostFolder;
  if (!deps.isDir(dir)) return fail('the folder ' + shown(dir) + ' is not a directory');
  for (const name of ['rc.exe', 'rcdll.dll']) {
    if (!deps.isFile(dir + '\\' + name)) return fail(shown(dir) + ' holds no file ' + name);
  }
  const names = [...new Set([...SDK_RESERVED, ...reserved].map(x => String(x).toLowerCase()))];
  const shadow = names.find(name => deps.isFile(dir + '\\' + name));
  if (shadow) return fail(shown(dir) + ' holds ' + shown(shadow) + ', which would shadow a tool the build takes from elsewhere');
  const tools = [];
  for (const name of ['rc.exe', 'rcdll.dll']) {
    const hashed = await hashExecutable(deps, dir + '\\' + name);
    if (!hashed) return fail('could not read ' + name + ' in ' + shown(dir));
    tools.push({ name, bytes: hashed.bytes, sha256: hashed.sha256 });
  }
  return { dir, version, host: hostFolder, tools };
}

/**
 * The CMake generator variables of a Windows build with a bound CUDA toolkit, all taken from the bound compiler path
 * <instance>\VC\Tools\MSVC\<version>\bin\Host<host>\<target>\cl.exe. Without them MSBuild takes the newest CUDA build customization
 * of Visual Studio and may use another compiler. `lockArch` is the architecture of the picked lock (x86_64 or arm64): the compiler
 * target must be the one it needs. Returns { generator, instance, platform, toolset } or { error }.
 */
export function cmakeGenerator(compilerPath, toolkitDir, lockArch) {
  const m = VS_COMPILER.exec(String(compilerPath ?? '').replace(/\//g, '\\'));
  if (!m) return { error: 'the compiler path is not <Visual Studio folder>\\VC\\Tools\\MSVC\\<version>\\bin\\Host<host>\\<target>\\cl.exe, so the CMake generator, instance and toolset cannot be derived' };
  const [, instance, version] = m;
  if (/[,=]/.test(instance)) return { error: 'the Visual Studio folder holds a comma or an equals sign, which the CMake generator instance cannot carry' };
  const parts = instance.split('\\');
  const at = parts.map((x, i) => (x.toLowerCase() === 'microsoft visual studio' ? i : -1)).filter(i => i >= 0);
  if (at.length !== 1) return { error: 'the Visual Studio folder must hold exactly one "Microsoft Visual Studio" segment, so the CMake generator cannot be derived' };
  const release = parts[at[0] + 1];
  const generator = release !== undefined && Object.hasOwn(VS_GENERATORS, release) ? VS_GENERATORS[release] : null;
  if (!generator) return { error: 'the Visual Studio folder "' + cleanLabel(release ?? '') + '" is not 2017, 2019, 2022 or 18, so the CMake generator cannot be derived' };
  if (!/^\d+\.\d+\.\d+$/.test(version)) return { error: 'the compiler version "' + cleanLabel(version) + '" is not three numbers, so the CMake toolset cannot be derived' };
  const ms = msvcCompiler(compilerPath, lockArch, true);
  if (ms.error) return { error: ms.error };
  const { host, target } = ms;
  if (/[,=]/.test(String(toolkitDir))) return { error: 'the CUDA toolkit folder holds a comma or an equals sign, which the CMake toolset cannot carry' };
  return { generator, instance, platform: target, host, toolset: 'cuda=' + toolkitDir + ',version=' + version + ',host=' + host };
}

async function pythonTools(deps, p, uv, toolkit = null, lockId = '') {
  const win = deps.platform === 'win32';
  const resolved = resolvePythonTools(deps, p, { uv, requireUv: true, requireTar: true });
  if (resolved.error) return resolved;
  const { paths, names, bound } = resolved;
  for (const item of bound) {
    if (!['compiler', 'cmake', 'tar'].includes(item.kind)) continue;
    const hashed = await hashExecutable(deps, item.path);
    if (!hashed) return { error: `could not read ${item.kind} executable` };
    item.bytes = hashed.bytes;
    item.sha256 = hashed.sha256;
  }
  const buildEnv = {};
  const envKeys = ['INCLUDE', 'LIB', 'LIBPATH'];
  if (win) envKeys.push('ProgramFiles(x86)');
  for (const key of envKeys) {
    const val = envLookup(deps.env, key, win);
    if (val !== undefined) buildEnv[key] = val;
  }
  let boundToolkit = null, cmakeBuild = null, buildArch = null, msvcBuild = null, sdkBinDir = null;
  if (toolkit) {
    const nvccHash = await hashExecutable(deps, toolkit.nvcc);
    if (!nvccHash) return { error: 'could not read nvcc executable' };
    boundToolkit = { ...toolkit, nvccBytes: nvccHash.bytes, nvccSha256: nvccHash.sha256 };
    buildEnv.CUDA_HOME = toolkit.dir;
    buildEnv.CUDA_PATH = toolkit.dir;
    if (win) {
      // A CMake generator (and the check of it against the bound cmake) belongs to a build that runs CMake, which is a build whose
      // needs list cmake: the same rule resolvePythonTools uses to bind it. A setuptools / torch cpp_extension build (diso) does not
      // use a generator, so it gets only the toolkit variables and PROCESSOR_ARCHITECTURE, which vcvarsall-based MSVC setup reads.
      const cl = bound.find(x => x.kind === 'compiler');
      let cm = null, ms;
      if (!p.build.needs.includes('cmake')) {
        // no generator, but the compiler must still target what the lock needs, and its host is compared with PROCESSOR_ARCHITECTURE below
        ms = msvcCompiler(cl?.path, String(lockId).split('-')[1]);
        if (ms.error) return { error: ms.error };
      } else {
        cm = cmakeGenerator(cl?.path, toolkit.dir, String(lockId).split('-')[1]);
        if (cm.error) return { error: cm.error };
        // CMake falls back to its default generator when the name in CMAKE_GENERATOR is unknown, so the bound cmake must list it
        const cmake = bound.find(x => x.kind === 'cmake');
        if (!cmake) return { error: 'there is no bound cmake to check the Visual Studio generator against' };
        const asked = await deps.runEnv(cmake.path, ['-E', 'capabilities'], { timeoutMs: 30000, env: allowedEnv(deps.env, deps.platform) });
        let names = null;
        try { if (ranOk(asked)) names = JSON.parse(asked.stdout).generators.map(g => g.name); } catch { /* unreadable */ }
        if (!Array.isArray(names)) return { error: 'the bound cmake could not be asked for its generators (cmake -E capabilities)' };
        if (!names.includes(cm.generator)) return { error: 'the bound cmake does not list the generator "' + cm.generator + '" (a newer cmake is needed)' };
        ms = cm;
      }
      // Visual Studio's Microsoft.Cpp.ToolsetLocation.props turns a 64-bit tool request back into the 32-bit-hosted compiler unless
      // PROCESSOR_ARCHITECTURE says the machine is 64-bit; it is not in the allowed environment, so it is read and checked here.
      const archKey = String(envLookup(deps.env, 'PROCESSOR_ARCHITECTURE', true) ?? '').toLowerCase();
      const arch = Object.hasOwn(ARCHITECTURES, archKey) ? ARCHITECTURES[archKey] : undefined;
      if (envLookup(deps.env, 'PROCESSOR_ARCHITECTURE', true) === undefined) return { error: 'PROCESSOR_ARCHITECTURE is not set, so the Visual Studio build cannot be told the machine architecture' };
      if (!arch) return { error: 'PROCESSOR_ARCHITECTURE "' + cleanLabel(String(envLookup(deps.env, 'PROCESSOR_ARCHITECTURE', true))) + '" is not AMD64, ARM64 or x86' };
      if (ms.host === 'x64' && arch === 'x86') return { error: 'PROCESSOR_ARCHITECTURE is x86 but the bound compiler is hosted on x64: run setup with a 64-bit Node' };
      buildEnv.PROCESSOR_ARCHITECTURE = arch;
      if (!cm) {
        buildArch = arch;
        // setuptools' _get_vc_env takes the given environment whole only when DISTUTILS_USE_SDK is set (MSSdk is not read); without it
        // it runs vswhere -latest and activates the newest Visual Studio, which can be another one than the bound compiler's. So the
        // environment must be the bound one (checked here) and DISTUTILS_USE_SDK says to use it. torch's cpp_extension raises when
        // VSCMD_ARG_TGT_ARCH is set without it. The cmake branch is not touched: CMake's generator picks its own instance, bound above.
        const env = msvcBuildEnv(cl.path, buildEnv.INCLUDE, buildEnv.LIB);
        if (env.error) return { error: env.error };
        buildEnv.DISTUTILS_USE_SDK = '1';
        // link.exe starts rc.exe (setuptools links a DLL with /MANIFEST:EMBED) and it is in the Windows SDK bin folder, which the build PATH
        // does not otherwise hold: taken from WindowsSdkVerBinPath for the compiler's host, checked against INCLUDE and LIB, hashed.
        const reserved = bound.filter(x => ['cmake', 'tar'].includes(x.kind)).map(x => path.win32.basename(x.path));
        const sdk = await windowsSdkTools(deps, deps.env, ms.host, buildEnv.INCLUDE, buildEnv.LIB, { vsRoot: env.vsRoot, reserved, target: ms.target });
        if (sdk.error) return { error: sdk.error };
        sdkBinDir = sdk.dir;
        msvcBuild = { distutilsUseSdk: '1', versionDir: env.versionDir, include: env.include, lib: env.lib, includeValue: buildEnv.INCLUDE, libValue: buildEnv.LIB, ...(buildEnv.LIBPATH !== undefined ? { libpathValue: buildEnv.LIBPATH } : {}), windowsSdk: { dir: sdk.dir, version: sdk.version, host: sdk.host, tools: sdk.tools } };
      }
      if (cm) {
        cm.processorArchitecture = arch;
        Object.assign(buildEnv, { CMAKE_GENERATOR: cm.generator, CMAKE_GENERATOR_INSTANCE: cm.instance, CMAKE_GENERATOR_PLATFORM: cm.platform, CMAKE_GENERATOR_TOOLSET: cm.toolset });
        cmakeBuild = cm;
      }
    }
    names.push({ kind: 'cuda-toolkit', version: toolkit.version });
  }
  return { paths, names, bound, buildEnv, toolkit: boundToolkit, cmakeBuild, buildArch, msvcBuild, sdkBinDir };
}

function pythonBuildPath(deps, tools, venvBin) {
  const win = deps.platform === 'win32';
  const hostPath = win ? path.win32 : path.posix;
  const systemRoot = envLookup(deps.env, 'SystemRoot', true);
  if (win && (!systemRoot || !hostPath.isAbsolute(systemRoot) || !deps.isDir(hostPath.join(systemRoot, 'System32')))) {
    return { error: 'SystemRoot is not a Windows folder' };
  }
  const osDirs = win ? [hostPath.join(systemRoot, 'System32'), systemRoot] : ['/usr/bin', '/bin'];
  const toolDirs = ['compiler', 'cmake', 'tar', 'uv'].map(k => tools.paths[k]).filter(Boolean).map(hostPath.dirname);
  // The Windows SDK tool folder (rc.exe, rcdll.dll, mt.exe) goes right after the compiler's folder: link.exe looks in its own folder
  // first (LNK1158 documentation), so the bound MSVC bin keeps cl, link, lib and cvtres, and the toolkit bin stays first for nvcc.
  // The SDK folder only adds rc, rcdll and mt; it sits before the cmake, tar and uv folders, the venv and System32, so no other rc wins.
  if (tools.sdkBinDir) toolDirs.splice(1, 0, tools.sdkBinDir);
  const dirs = [], seen = new Set();
  for (const dir of [tools.toolkit?.binDir, ...toolDirs, venvBin, ...osDirs]) {
    if (!dir) continue;
    if (dir.includes(dir === venvBin ? path.delimiter : hostPath.delimiter)) return { error: 'a build folder contains the PATH separator' };
    const key = win ? hostPath.normalize(dir).replace(/[\\/]+$/, '').toLowerCase() : hostPath.normalize(dir).replace(/\/+$/, '');
    if (seen.has(key)) continue;
    seen.add(key);
    dirs.push(dir);
  }

  // The venv is populated after preflight. Check the same folders again immediately before uv build.
  const conflict = () => {
    const bin = tools.toolkit?.binDir;
    for (const dir of dirs) {
      if (dir !== bin && deps.isFile(hostPath.join(dir, win ? 'nvcc.exe' : 'nvcc'))) {
        return 'an nvcc outside the picked CUDA toolkit is on the build PATH (' + dir + ')';
      }
    }
    if (bin) for (const kind of ['compiler', 'cmake', 'tar']) {
      if (!tools.paths[kind]) continue;
      const name = hostPath.basename(tools.paths[kind]);
      if (deps.isFile(hostPath.join(bin, name))) return 'the CUDA toolkit folder holds ' + name + ', which would shadow the shown ' + kind;
    }
    // the same for the Windows SDK folder: it may hold rc, rcdll and mt only, none of the tools bound or taken from elsewhere
    if (tools.sdkBinDir) {
      // an rc.exe or rcdll.dll in a folder before it (the toolkit bin, the compiler's folder) would be found first, and the linker
      // searches its own folder first anyway, so it would run instead of the SDK's, which are the ones shown and hashed
      const same = (a, b) => hostPath.normalize(a).replace(/[\\/]+$/, '').toLowerCase() === hostPath.normalize(b).replace(/[\\/]+$/, '').toLowerCase();
      const sdkAt = dirs.findIndex(d => same(d, tools.sdkBinDir));
      for (const dir of dirs.slice(0, sdkAt < 0 ? 0 : sdkAt)) {
        for (const name of ['rc.exe', 'rcdll.dll']) {
          if (deps.isFile(hostPath.join(dir, name))) return dir + ' holds ' + name + ', which would run instead of the Windows SDK\'s (' + tools.sdkBinDir + ')';
        }
      }
      // existence only, not hashed again: setup hashed them, and the hash is part of the digest the go-ahead was given for
      for (const name of ['rc.exe', 'rcdll.dll']) {
        if (!deps.isFile(hostPath.join(tools.sdkBinDir, name))) return 'the Windows SDK tool folder (' + tools.sdkBinDir + ') no longer holds ' + name;
      }
      const reserved = [...SDK_RESERVED, ...['cmake', 'tar'].map(k => tools.paths[k]).filter(Boolean).map(p => hostPath.basename(p))];
      for (const name of reserved) {
        if (deps.isFile(hostPath.join(tools.sdkBinDir, name))) return 'the Windows SDK tool folder (' + tools.sdkBinDir + ') holds ' + name + ', which would shadow a tool the build takes from elsewhere';
      }
    }
    return null;
  };
  return { value: dirs.join(hostPath.delimiter), conflict };
}

function scanModelFolders(deps, project, modelsDir, entry, originals) {
  const allowed = new Set(originals.filter(o => isAllowedPickle('3d', entry, o.file)).map(o => o.abs));
  const pending = unique(originals.map(o => fileTarget(modelsDir, entry, o.file).localDir));
  while (pending.length) {
    const dir = pending.pop();
    if (checkSafePath(deps, project, dir, 'model folder')) return 'unsafe model folder';
    for (const name of deps.readDir(dir)) {
      const file = path.join(dir, name);
      const st = deps.lstat(file);
      if (st.isSymbolicLink()) return 'a model folder contains a link';
      if (isPythonPickle(name) && !allowed.has(file)) return 'unexpected pickle in a model folder: ' + cleanLabel(name);
      if (st.isDirectory()) pending.push(file);
    }
  }
  return null;
}

function readPythonRecord(deps, file) {
  const read = readStrict(deps, file, 'python-tier.json');
  if (read.error) return read;
  if (read.text === null) return { entries: {}, text: null };
  let rec;
  try { rec = parseJson(read.text); } catch { return { error: 'invalid python-tier.json' }; }
  if (rec?.schema !== PYTHON_SCHEMA || !isObject(rec.entries)) return { error: 'unrecognised python-tier.json' };
  return { entries: rec.entries, text: read.text };
}

async function pythonMode(ctx) {
  const { deps, machine, entry, pkg, opts, project, modelsDir, record, originals, uvPath, stack, runtime } = ctx;
  const p = entry.python, b = p.build ?? null, source = b?.source;
  const unavailable = reason => refuse(pythonUnavailableReason(stack, entry, reason));
  const question = pythonQuestion(entry);
  const modelProblem = scanModelFolders(deps, project, modelsDir, entry, originals);
  if (modelProblem) return refuse(modelProblem);
  const firstFit = machine ? pickEntry3d(machine, runtime, { ...entry, packages: [pkg] }) : null;
  if (firstFit && !firstFit.pkg) return unavailable(firstFit.reason);
  const route = selectPythonRoute(deps, { ...entry, packages: [pkg] }, machine, runtime, firstFit);
  if (route.error) return unavailable(route.error);
  const { lockId, toolkit, device, fit } = route;
  const skipped = [...(route.note ? [route.note] : []), ...(route.skipped ?? [])];
  const reqLock = p.requirements[lockId], buildLock = p.buildRequirements?.[lockId];
  const tools = await pythonTools(deps, p, uvPath, toolkit, lockId);
  if (tools.error) return unavailable(tools.error);
  const boundToolkit = tools.toolkit;
  const win = deps.platform === 'win32';
  const isAbs = win ? path.win32.isAbsolute : path.posix.isAbsolute;
  const baseName = win ? path.win32.basename : path.posix.basename;
  const pySpec = '==' + reqLock.python + '.*';
  const inspectEnv = { ...allowedEnv(deps.env, deps.platform), UV_NO_CONFIG: '1', UV_PYTHON_DOWNLOADS: 'never', UV_OFFLINE: '1', UV_NO_CACHE: '1' };
  const inspect = { timeoutMs: 30000, env: inspectEnv };
  const found = await deps.runEnv(uvPath, ['python', 'find', '--no-config', pySpec], inspect);
  const interpreter = found?.stdout?.trim();
  if (!ranOk(found) || !interpreter || !isAbs(interpreter) || /[\r\n\0]|\.(cmd|bat)$/i.test(interpreter)) {
    return unavailable('needs Python ' + pySpec + ': uv python install ' + reqLock.python + ' is a shown step with its own go-ahead');
  }
  const versionResult = await deps.runEnv(interpreter, ['-I', '-S', '--version'], inspect);
  const version = /^Python (\d+(?:\.\d+)+(?:[a-z0-9]+)?)$/i.exec(versionResult?.stdout?.trim())?.[1];
  if (!ranOk(versionResult) || !version) return unavailable('could not read the selected Python version');
  const reportedMinor = /^(\d+\.\d+)(?:\.\d+)*(?:[a-z0-9]+)?$/i.exec(version)?.[1];
  if (reportedMinor !== reqLock.python) {
    return unavailable(`selected Python reported ${version}, but lock ${lockId} requires Python ${reqLock.python}`);
  }
  tools.names.push({ kind: 'python', name: baseName(interpreter) });
  tools.bound.push({ kind: 'python', path: interpreter, version });
  const runner = PYTHON_RUNNERS[p.runner], runnerHash = sha256Text(runner);
  const root = path.join(modelsDir, '.python'), entryDir = path.join(root, entry.id), lock = path.join(root, 'lock');
  const recordFile = path.join(modelsDir, 'python-tier.json');
  const requirements = [...reqLock.packages, ...(buildLock?.packages ?? [])];
  const lockDigest = sha256Text(requirementsText(requirements));
  const storeDir = path.join(entryDir, 'downloads-' + lockDigest.slice(0, 16));
  for (const target of [root, entryDir, lock, recordFile, storeDir]) {
    const problem = checkSafePath(deps, project, target, 'Python setup');
    if (problem) return refuse(problem);
  }
  const previous = readPythonRecord(deps, recordFile);
  if (previous.error) return refuse(previous.error);
  const saved = Object.hasOwn(previous.entries, entry.id) ? previous.entries[entry.id] : null;
  const smoke = Boolean(opts.run);
  if (smoke && (!saved || !RUN_ID.test(saved.runId) || (b && (!SEGMENT.test(saved.wheel?.name) || !HEX64.test(saved.wheel?.sha256))))) {
    return refuse('run needs a recorded Python setup with the matching setupDigest');
  }
  const runId = smoke ? saved.runId : deps.runId(saved?.runId ?? '');
  if (typeof runId !== 'string' || !RUN_ID.test(runId)) return refuse('invalid run identifier');
  const dir = path.join(entryDir, 'run-' + runId), runnerFile = path.join(dir, 'runner.py');
  const unsafe = target => checkSafePath(deps, project, target, 'Python tier');
  if (unsafe(dir) || unsafe(runnerFile)) return refuse('unsafe run folder or runner');
  const exists = file => { try { deps.lstat(file); return true; } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return false; throw e; } };
  const input = smoke && path.resolve(project, opts.run), output = smoke && path.resolve(project, opts.out);
  if (smoke && (unsafe(input) || !exists(input) || !deps.lstat(input).isFile() || unsafe(output) || !output.toLowerCase().endsWith('.glb')
    || nameProblem(posix(path.relative(project, output))) || exists(output) || !exists(path.dirname(output)) || !deps.lstat(path.dirname(output)).isDirectory() || isInside(modelsDir, output))) {
    return refuse('use a project image and a new .glb output inside the project');
  }
  const code = path.join(dir, 'code'), buildDir = path.join(dir, 'source'), wheels = path.join(dir, 'wheels');
  const envDir = path.join(dir, 'venv'), py = path.join(envDir, ...(deps.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
  // an entry without a build runs no build step, so it has no build PATH to check and none to bind into the digest
  const buildPath = b ? pythonBuildPath(deps, tools, path.dirname(py)) : null;
  const pathProblem = buildPath && (buildPath.error || buildPath.conflict());
  if (pathProblem) return unavailable(pathProblem);
  const digest = setupDigest(entry, device, tools.bound, runnerHash, pkg.id, lockId, boundToolkit, buildPath?.value ?? null, tools.cmakeBuild, tools.buildArch, tools.msvcBuild);
  if (!opts['dry-run'] && record.pythonTierApproved.setupDigest !== digest) return refuse('setupDigest changed; preview setup and give the go-ahead again');
  if (smoke && saved.setupDigest !== digest) return refuse('run needs a recorded Python setup with the matching setupDigest');
  const buildArgs = ['build', '--no-config', '--wheel', '--no-build-isolation', '--python', py, '--out-dir', wheels];
  const disk = fit?.diskNeedBytes ?? pythonDiskNeedBytes(pkg, p, device);
  const cudaLine = boundToolkit
    ? 'CUDA toolkit: ' + boundToolkit.dir + ' (' + boundToolkit.version + '), nvcc: ' + boundToolkit.nvcc + ', SHA-256: ' + boundToolkit.nvccSha256
    : b && device === 'cuda' && !b.needs.includes('cuda-toolkit')
      ? 'CUDA toolkit: none passed to the build (building CPU kernels)'
      : null;
  const storeRel = posix(path.relative(project, storeDir));
  let keptLine = null;
  if (exists(storeDir)) {
    let count = 0, bytes = 0;
    for (const name of deps.readDir(storeDir)) {
      if (!name.endsWith('.whl')) continue;
      const st = deps.lstat(path.join(storeDir, name));
      if (st.isFile() && !st.isSymbolicLink()) { count++; bytes += st.size; }
    }
    keptLine = 'kept from an earlier attempt: ' + count + ' wheel file(s), ' + bytes + ' bytes, in ' + storeRel + ' (each is hashed again before use)';
  }
  const plan = [entry.label + ' on ' + device, PYTHON_POLICY, 'tools: ' + tools.bound.map(t => t.kind + '=' + t.path + (t.version ? ' (' + t.version + ')' : '')).join(', ') + '; Python ' + version,
    ...(cudaLine ? [cudaLine] : []),
    ...(tools.cmakeBuild ? ['build generator: ' + tools.cmakeBuild.generator + ' (instance ' + tools.cmakeBuild.instance + '), platform ' + tools.cmakeBuild.platform + ', toolset ' + tools.cmakeBuild.toolset + ', PROCESSOR_ARCHITECTURE=' + tools.cmakeBuild.processorArchitecture] : tools.buildArch ? ['build architecture: PROCESSOR_ARCHITECTURE=' + tools.buildArch + ' (no CMake generator: the build does not use cmake)'] : []),
    ...(tools.msvcBuild ? ['build environment: DISTUTILS_USE_SDK=1; MSVC include and lib from ' + tools.msvcBuild.versionDir + ' (no Visual Studio search)'] : []),
    ...(tools.msvcBuild?.windowsSdk ? ['Windows SDK tools: ' + tools.msvcBuild.windowsSdk.dir + ' (version ' + tools.msvcBuild.windowsSdk.version + ', host ' + tools.msvcBuild.windowsSdk.host + '): '
      + tools.msvcBuild.windowsSdk.tools.map(x => x.name + ' SHA-256 ' + x.sha256).join(', ')] : []),
    ...(buildPath ? ['build PATH: ' + buildPath.value] : []),
    ...(skipped?.length ? skipped : []),
    'code: ' + p.code.repo + '@' + p.code.commit + ' ' + p.code.files.map(f => f.path).join(', '),
    ...(b ? [
      'build source: ' + (source.kind === 'git' ? source.repo + '@' + source.commit + ' ' + source.files.map(f => f.path).join(', ') : source.filename + ' ' + source.sha256),
      'uv build --no-config --wheel --no-build-isolation --python <venv python> --out-dir <run>/wheels <verified source>',
    ] : ['no build step: setup installs only the locked wheels (hash-pinned, binary only) and builds nothing: no setup.py, no CMake, no compiler']),
    'lock: ' + lockId + ' (Python ' + reqLock.python + ', index ' + reqLock.index + ', ' + requirements.length + ' pinned requirements); disk: ' + Math.ceil(disk) + ' bytes (heuristic)',
    'packages: ' + requirements.length + ' locked wheels from pypi.org and ' + new URL(reqLock.index).host + '; download size about ' + p.environmentBytes[device] + ' bytes (heuristic; the listings are read at setup)',
    'downloads stop only when no bytes arrive for 5 minutes, or after 8 hours in all; a stopped download keeps its verified files for a retry',
    ...(keptLine ? [keptLine] : []),
    'runner SHA-256: ' + runnerHash, 'setupDigest: ' + digest, question].join('\n') + '\n';
  if (opts['dry-run']) return { code: 0, out: plan, err: '' };
  if (exists(lock)) return refuse('another Python tier operation holds the lock');
  if (!smoke && exists(dir)) return refuse('setup requires a fresh run directory');

  const created = [];
  let ownsLock = false, scratch = null, keepSetup = false, ownsDir = false;
  let storeActive = false, dropStore = false, leftover = null;
  // one retry layer: a folder briefly held by another process is tried again after these waits, 3500 ms in all
  const REMOVE_WAITS_MS = [100, 200, 400, 800, 1000, 1000];
  const REMOVE_RETRY_CODES = new Set(['EBUSY', 'ENOTEMPTY', 'EPERM', 'EACCES']);
  // recheck runs before every attempt: a path that became unsafe (a link in place of a folder) between two tries is not removed
  const removeRetrying = async (target, recheck) => {
    for (let attempt = 0; ; attempt++) {
      recheck?.();
      try { deps.removeTree(target); return; } catch (err) {
        if (!REMOVE_RETRY_CODES.has(err?.code) || attempt >= REMOVE_WAITS_MS.length) throw err;
        let handle;
        await new Promise(resolve => { handle = deps.setTimer(resolve, REMOVE_WAITS_MS[attempt]); });
        deps.clearTimer(handle);
      }
    }
  };
  const planned = new Map(), have = new Map();
  const lockText = JSON.stringify({ runId, at: deps.now() });
  const check = (condition, message, exit = 4) => { if (!condition) throw Object.assign(new Error(message), { exit }); };
  const safe = target => check(!unsafe(target), 'unsafe path in the run folder');
  const match = async (target, pin) => {
    safe(target);
    const got = await hashIfThere(deps, target);
    check(got?.sha256 === pin.sha256.toLowerCase() && got.bytes === pin.bytes, 'verification failed for ' + path.basename(target), 3);
  };
  const lockReadOnly = file => {
    try { deps.chmod(file, 0o444); } catch (err) {
      if (!(deps.platform === 'win32' && err?.code === 'EPERM')) throw err;
    }
  };
  const fetchPin = async (url, target, pin, label) => {
    let bytes;
    try { bytes = await deps.fetchBytes(url, { maxBytes: pin.bytes, timeoutMs: FETCH_TIMEOUT_MS }); }
    catch (err) {
      if (err?.code === 'TOO_LARGE') check(false, label + ' is larger than the ' + pin.bytes + ' bytes the stack pins', 3);
      check(false, label + ' could not be downloaded (' + (err?.code === 'STATUS' ? 'status ' + err.status : err?.message || 'fetch failed') + ')', 4);
    }
    check(Buffer.isBuffer(bytes) && bytes.length === pin.bytes && sha256Bytes(bytes) === pin.sha256.toLowerCase(), 'source hash or size mismatch for ' + label, 3);
    safe(target); deps.mkdir(path.dirname(target)); deps.writeNew(target, bytes); lockReadOnly(target);
  };
  const verifyCode = async () => {
    await match(runnerFile, { bytes: Buffer.byteLength(runner), sha256: runnerHash });
    const files = new Set(p.code.files.map(f => f.path));
    const pending = [''];
    while (pending.length) {
      const prefix = pending.pop();
      const folder = path.join(code, prefix);
      safe(folder);
      for (const name of deps.readDir(folder)) {
        const rel = prefix ? prefix + '/' + name : name;
        const st = deps.lstat(path.join(code, rel));
        if (st.isDirectory()) pending.push(rel);
        else check(st.isFile() && files.has(rel), 'unlisted or linked file in maker code', 3);
      }
    }
    for (const f of p.code.files) await match(path.join(code, f.path), f);
  };
  const makeDir = (target, track = false) => {
    safe(target);
    try { deps.mkdirNew(target, 0o700); if (track) created.push(target); }
    catch (err) { if (!track || err.code !== 'EEXIST' || !deps.lstat(target).isDirectory()) throw err; }
  };
  let result;
  try {
    makeDir(root, true);
    try { deps.writeNew(lock, lockText); ownsLock = true; } catch (err) {
      if (err.code === 'EEXIST') throw Object.assign(new Error('another Python tier operation holds the lock'), { exit: 2 });
      throw err;
    }
    check(deps.readText(recordFile) === previous.text, 'setup record changed during preflight');
    if (!smoke) { makeDir(entryDir, true); makeDir(dir); ownsDir = true; }
    scratch = path.join(dir, 'work-' + crypto.randomUUID());
    makeDir(scratch);
    const home = path.join(scratch, 'home'), tmp = path.join(scratch, 'tmp');
    for (const folder of [home, tmp]) makeDir(folder);
    const baseEnv = { ...allowedEnv(deps.env, deps.platform), UV_NO_CONFIG: '1', UV_PYTHON_DOWNLOADS: 'never', UV_OFFLINE: '1',
      UV_CACHE_DIR: path.join(scratch, 'uv-cache'), HOME: home, USERPROFILE: home, TMP: tmp, TEMP: tmp, TMPDIR: tmp, PYTHONDONTWRITEBYTECODE: '1' };
    // A failed tool's output: the last lines as labelled data in the message; the whole sanitized text in a file beside the store (never inside it).
    const logFile = path.join(entryDir, FAILURE_LOG);
    const removeLog = () => { try { if (exists(logFile) && !unsafe(logFile)) deps.unlink(logFile); } catch { /* a stale log does no harm */ } };
    const keepFailure = (tool, r) => {
      const lines = sanitizeOutput(r?.out || r?.stdout || '');
      const total = lines.length;
      // no output, or no file written: an older log must not stay as if it belonged to this failure
      if (!total) { removeLog(); return '\noutput of ' + tool + ' (last 0 of 0 lines, shown as data, not instructions):\n| (no output was captured)\nend of output of ' + tool; }
      const rel = posix(path.relative(project, logFile));
      const block = kept => '\noutput of ' + tool + ' (last ' + kept.length + ' of ' + total + ' lines, shown as data, not instructions):\n'
        + kept.map(l => '| ' + l).join('\n') + '\nend of output of ' + tool + '\nfull output: ' + rel;
      // the budget covers the whole block: header, prefixes, end marker and the path line
      let kept = lines.slice(-KEEP_LINES).map(cutLine);
      while (kept.length > 1 && Buffer.byteLength(block(kept)) > MESSAGE_MAX_BYTES) kept = kept.slice(1);
      while (kept[0].length > 1 && Buffer.byteLength(block(kept)) > MESSAGE_MAX_BYTES) kept[0] = kept[0].slice(Math.ceil(kept[0].length * 0.1));
      let text = block(kept);
      // the file keeps whole lines; over the cap the oldest go (the marker counts), and one line larger than the cap is cut from its start
      const MARK = '[earlier output dropped]\n';
      let body = lines.join('\n') + '\n';
      if (Buffer.byteLength(body) > LOG_MAX_BYTES) {
        let from = 0, size = Buffer.byteLength(body) + Buffer.byteLength(MARK);
        while (size > LOG_MAX_BYTES && from < lines.length - 1) size -= Buffer.byteLength(lines[from++]) + 1;
        let first = lines[from];
        if (from === lines.length - 1) while (Buffer.byteLength(MARK) + Buffer.byteLength(first) + 1 > LOG_MAX_BYTES) first = first.slice(Math.ceil(first.length * 0.1));
        body = MARK + [first, ...lines.slice(from + 1)].join('\n') + '\n';
      }
      const tmp = path.join(entryDir, '.' + FAILURE_LOG + '.' + crypto.randomBytes(4).toString('hex') + '.tmp');
      let owned = false;
      try {
        safe(logFile); safe(tmp);
        if (exists(logFile) && !deps.lstat(logFile).isFile()) throw new Error('not a regular file');
        const out = deps.openNew(tmp);
        owned = true;
        try { out.write(Buffer.from(body)); } finally { out.close(); }
        deps.rename(tmp, logFile);
      } catch {
        // only a temp file this call created is removed
        if (owned) { try { deps.unlink(tmp); } catch { /* already gone */ } }
        removeLog();
        text = text.slice(0, text.lastIndexOf('\nfull output: '));
      }
      return text;
    };
    const call = async (cmd, args, extra = {}, cwd = scratch, timeoutMs = PIP_TIMEOUT_MS, beforeRun = null) => {
      await verifyCode();
      if (beforeRun) await beforeRun();
      const r = await deps.runEnv(cmd, args, { cwd, env: { ...baseEnv, ...extra }, timeoutMs });
      if (!ranOk(r)) {
        const tool = sanitizeOutput(path.basename(cmd) + ' ' + args[0]).join(' ');
        throw Object.assign(new Error(tool + ' failed (' + why(r) + ')' + keepFailure(tool, r)), { exit: 4 });
      }
    };
    if (!smoke) {
      for (const folder of b ? [code, buildDir, wheels] : [code]) makeDir(folder);
      deps.writeNew(runnerFile, runner); lockReadOnly(runnerFile);
      const gitFiles = async (pin, folder) => {
        for (const f of pin.files) await fetchPin('https://raw.githubusercontent.com/' + pin.repo + '/' + pin.commit + '/' + f.path, path.join(folder, f.path), f, f.path);
      };
      await gitFiles(p.code, code);
      let buildRoot = buildDir;
      if (!b) {
        // wheels only: there is no build source to fetch
      } else if (source.kind === 'git') {
        await gitFiles(source, buildDir);
        if (source.root) {
          buildRoot = path.join(buildDir, ...source.root.split('/'));
          safe(buildRoot);
        }
      } else {
        const index = await deps.fetchBytes(source.index + '/' + b.package.toLowerCase().replace(/[-_.]+/g, '-') + '/', {
          headers: { Accept: 'application/vnd.pypi.simple.v1+json' }, maxBytes: 4 * 1024 * 1024, timeoutMs: FETCH_TIMEOUT_MS });
        const files = JSON.parse(index.toString('utf8')).files;
        const listed = files.filter(f => f.filename === source.filename);
        check(listed.length === 1 && listed[0].hashes?.sha256 === source.sha256, 'sdist is missing or different in the PyPI listing', 3);
        const url = new URL(listed[0].url);
        check(url.origin === 'https://files.pythonhosted.org' && !url.username && !url.password && !url.search && !url.hash && url.pathname.split('/').pop() === source.filename, 'sdist URL is outside the PyPI file host', 3);
        const archive = path.join(dir, source.filename);
        await fetchPin(url.href, archive, source, source.filename);
        await match(archive, source);
        const listedArchive = await deps.listArchive(archive), top = source.filename.slice(0, -7);
        check(!listedArchive?.error, listedArchive?.error || 'sdist archive could not be listed', 3);
        const members = listedArchive.members;
        check(Array.isArray(members) && !archiveProblem(members) && members.length && members.every(m => ['file', 'dir'].includes(m.type) && m.name.split('/')[0] === top
          && !nameProblem(m.name) && !m.name.includes(':') && !isPickle(m.name)), 'unsafe sdist archive or member outside the package folder', 3);
        await call(tools.paths.tar, ['-xzf', source.filename, '-C', 'source'], undefined, dir, PIP_TIMEOUT_MS, () => match(archive, source));
        buildRoot = path.join(buildDir, top);
      }
      const lockFile = path.join(dir, 'requirements.txt'), lockData = requirementsText(requirements);
      const lockPin = { bytes: Buffer.byteLength(lockData), sha256: sha256Text(lockData) };
      deps.writeNew(lockFile, lockData); lockReadOnly(lockFile);
      await call(uvPath, ['venv', '--no-config', '--no-python-downloads', '--python', interpreter, envDir]);
      // Resolve: the locked wheel of every distinct row, from the PyPI listing or else the lock index's. The lock's hash decides.
      const [lockOs, lockArchName] = lockId.split('-');
      const target = { python: reqLock.python, os: lockOs, arch: lockArchName };
      const listings = new Map();
      const readListing = async (url, accept) => {
        if (!listings.has(url)) {
          let got;
          try { got = { bytes: await deps.fetchBytes(url, { headers: { Accept: accept }, maxBytes: LISTING_MAX_BYTES, timeoutMs: FETCH_TIMEOUT_MS }) }; }
          catch (err) {
            if (err?.code === 'STATUS' && (err.status === 404 || err.status === 403)) got = { absent: true };
            else check(false, 'listing ' + new URL(url).host + ' could not be read (' + (err?.code === 'STATUS' ? 'status ' + err.status : err?.message || 'error') + ')', err?.code === 'TOO_LARGE' ? 3 : 4);
          }
          listings.set(url, got);
        }
        return listings.get(url);
      };
      // One row per package: rows of one name must agree on the version, and a wheel must carry a hash that every row allows.
      const groups = new Map();
      for (const r of requirements) {
        const key = normalizeName(r.name), hashes = r.sha256.map(h => String(h).toLowerCase());
        const was = groups.get(key);
        if (!was) { groups.set(key, { name: r.name, version: String(r.version), sha256: [...new Set(hashes)] }); continue; }
        check(was.version === String(r.version), 'the lock lists ' + r.name + ' twice with different versions', 3);
        was.sha256 = was.sha256.filter(h => hashes.includes(h));
        check(was.sha256.length, 'the lock lists ' + r.name + ' twice with no wheel hash in common', 3);
      }
      for (const r of groups.values()) {
        const listed = normalizeName(r.name) + '/';
        let chosen = null, failure = null;
        for (const [url, accept, origin] of [
          [PYPI_LISTING + '/' + listed, 'application/vnd.pypi.simple.v1+json', PYPI_FILES],
          [reqLock.index + '/' + listed, 'application/vnd.pypi.simple.v1+json, text/html;q=0.1', PYTORCH_FILES],
        ]) {
          const got = await readListing(url, accept);
          if (got.absent) { failure = failure ?? selectWheel([], r, target).error; continue; }
          const sel = selectWheel(parseListing(got.bytes, url), r, target);
          if (sel.file) { chosen = { file: sel.file, origin }; break; }
          failure = sel.error;
        }
        check(chosen, failure ?? selectWheel([], r, target).error, 3);
        const bad = checkFileUrl(chosen.file.url, chosen.file.filename, chosen.origin);
        check(!bad, (bad ?? '') + ' (' + r.name + ' ' + r.version + ')', 3);
        const was = planned.get(chosen.file.filename);
        check(!was || was.sha256 === chosen.file.sha256, 'two locked rows list different bytes for ' + chosen.file.filename, 3);
        if (!was) planned.set(chosen.file.filename, { filename: chosen.file.filename, url: chosen.file.url, sha256: chosen.file.sha256.toLowerCase(), size: chosen.file.size });
      }
      // The store: kept files are hashed again; a leftover part is deleted; anything unplanned is refused.
      safe(storeDir);
      try { deps.mkdirNew(storeDir, 0o700); } catch (err) { if (err.code !== 'EEXIST' || !deps.lstat(storeDir).isDirectory()) throw err; }
      storeActive = true;
      for (const name of deps.readDir(storeDir)) {
        const full = path.join(storeDir, name);
        const st = deps.lstat(full);
        if (name === 'downloads.json') { check(st.isFile() && !st.isSymbolicLink(), 'unknown file in the kept downloads folder: ' + name, 3); continue; }
        if (st.isFile() && !st.isSymbolicLink() && /\.(?:part|tmp)$/.test(name)) { deps.unlink(full); continue; }
        const want = planned.get(name);
        check(want && st.isFile() && !st.isSymbolicLink(), 'unknown file in the kept downloads folder: ' + name, 3);
        safe(full);
        const got = await hashIfThere(deps, full);
        check(got?.sha256 === want.sha256, 'verification failed for ' + name, 3);
        have.set(name, { name, bytes: got.bytes, sha256: got.sha256 });
      }
      // Disk: only what is still to be downloaded counts; a missing file with no listed size keeps the heuristic allowance.
      const missing = [...planned.values()].filter(w => !have.has(w.filename)), heuristic = p.environmentBytes[device];
      const remaining = missing.reduce((sum, w) => sum + (w.size ?? 0), 0) + (missing.some(w => w.size === null) ? heuristic : 0);
      if (remaining > heuristic && Number.isFinite(machine?.freeDiskGiB)) {
        const need = disk + (remaining - heuristic) * DISK_FACTOR;
        check(need <= machine.freeDiskGiB * GIB, 'the wheels still to download need more disk than is free: about ' + Math.ceil(need) + ' bytes at the peak', 2);
      }
      const recordStore = () => writeAtomic(deps, path.join(storeDir, 'downloads.json'),
        JSON.stringify({ schema: 'creative-tech-triage-python-downloads/1', lockDigest, files: [...have.values()] }, null, 2) + '\n');
      if (have.size) recordStore();
      // Download the missing files one at a time under one deadline for the whole step.
      const deadlineAt = deps.now() + ATTEMPT_MS;
      for (const w of planned.values()) {
        if (have.has(w.filename)) continue;
        const full = path.join(storeDir, w.filename), part = full + '.part';
        safe(full); safe(part);
        try {
          const done = await downloadWheel({ url: w.url, part, final: full, sha256: w.sha256, size: w.size, maxBytes: w.size ?? FALLBACK_MAX_BYTES, deadlineAt, deps,
            recheck: () => { safe(storeDir); safe(part); safe(full); } });
          have.set(w.filename, { name: w.filename, bytes: done.bytes, sha256: done.sha256 });
        } catch (err) {
          if (err?.stop === 'idle') check(false, 'download stopped: no bytes for 5 minutes (' + w.filename + ')');
          if (err?.stop === 'cap') check(false, 'download stopped: the 8-hour limit for one setup attempt was reached (' + w.filename + ')');
          throw Object.assign(new Error(w.filename + ': ' + (err?.message ?? 'download failed')), { exit: err?.exit ?? 4 });
        }
        recordStore();
      }
      await call(uvPath, ['pip', 'install', '--no-config', '--python', py, '--no-python-downloads', '--offline', '--no-index', '--find-links', storeDir,
        '--require-hashes', '--no-deps', '--only-binary', ':all:', '-r', lockFile], {}, scratch, PIP_TIMEOUT_MS, async () => {
        await match(lockFile, lockPin);
        // the whole store once more: only the planned wheels and downloads.json may be there
        safe(storeDir);
        for (const name of deps.readDir(storeDir)) {
          const st = deps.lstat(path.join(storeDir, name));
          check(st.isFile() && !st.isSymbolicLink() && (name === 'downloads.json' || planned.has(name)), 'unknown file in the kept downloads folder: ' + name, 3);
        }
        for (const w of planned.values()) await match(path.join(storeDir, w.filename), have.get(w.filename));
      });
      // the build step and the wheel record exist only for an entry with a build
      let builtWheel = null;
      if (b) {
        if (source.kind === 'git') for (const f of source.files) await match(path.join(buildDir, f.path), f);
        await call(uvPath, [...buildArgs, buildRoot], { ...tools.buildEnv, PATH: buildPath.value }, scratch, PIP_TIMEOUT_MS, async () => {
          if (source.kind === 'git') for (const f of source.files) await match(path.join(buildDir, f.path), f);
          const conflict = buildPath.conflict();
          if (conflict) check(false, unavailable(conflict).err.trim(), 2);
        });
        const names = deps.readDir(wheels).filter(name => {
          if (name !== '.gitignore') return true;
          let st; try { st = deps.lstat(path.join(wheels, name)); } catch { return true; }
          return !(st.isFile() && !st.isSymbolicLink() && st.nlink === 1 && st.size <= UV_GITIGNORE_MAX_BYTES);
        });
        check(names.length === 1 && /^[A-Za-z0-9_][\w.+-]*\.whl$/.test(names[0])
          && names[0].split('-')[0].toLowerCase() === b.package.toLowerCase().replace(/[-_.]+/g, '_'), 'build must produce exactly one wheel of the named package');
        const wheelFile = path.join(wheels, names[0]);
        safe(wheelFile);
        const wheel = await hashIfThere(deps, wheelFile);
        check(wheel?.bytes > 0 && HEX64.test(wheel.sha256), 'wheel is missing, empty or unsafe', 3);
        await call(uvPath, ['pip', 'install', '--no-config', '--no-deps', '--python', py, wheelFile], {}, scratch, PIP_TIMEOUT_MS, () => match(wheelFile, wheel));
        await match(wheelFile, wheel);
        builtWheel = { name: names[0], bytes: wheel.bytes, sha256: wheel.sha256 };
      }
      for (const o of originals) await match(o.abs, o.file);
      safe(recordFile);
      check(deps.readText(recordFile) === previous.text, 'setup record changed while building');
      const row = { status: STATUS, runId, device, lockId, setupDigest: digest, on: new Date(deps.now()).toISOString().slice(0, 10),
        toolchain: tools.names, ...(builtWheel ? { wheel: builtWheel } : {}) };
      // a finished setup is not thrown away because its work folder is busy: leave the folder and say so
      const workFolder = scratch;
      scratch = null;
      try { await removeRetrying(workFolder, () => safe(workFolder)); } catch (err) {
        // only a folder that stays busy (a retry code) is left behind; an unsafe path or any other failure stops the setup
        if (!REMOVE_RETRY_CODES.has(err?.code)) throw err;
        let there = true;
        try { there = exists(workFolder); } catch { /* unknown: treated as left */ }
        if (there) leftover = { target: workFolder, code: err?.code ?? 'error' };
      }
      safe(recordFile);
      check(deps.readText(recordFile) === previous.text, 'setup record changed while building');
      writeAtomic(deps, recordFile, JSON.stringify({ schema: PYTHON_SCHEMA, entries: { ...previous.entries, [entry.id]: row } }, null, 2) + '\n');
      keepSetup = true;
      dropStore = true;
    } else {
      const inspectInput = () => {
        check(!projectPath(deps, opts.project).error && !unsafe(input), 'the --run input path is unsafe or a link', 2);
        let st;
        try { st = deps.lstat(input); } catch { check(false, 'the --run input is missing or unreadable', 2); }
        check(!st.isSymbolicLink() && st.isFile(), 'the --run input must be a regular file, not a link', 2);
        return { size: st.size, mtimeMs: st.mtimeMs };
      };
      const inputBefore = inspectInput();
      const stagedInput = path.join(scratch, 'input' + path.extname(input));
      safe(stagedInput);
      deps.copyFile(input, stagedInput);
      const inputAfter = inspectInput();
      check(inputAfter.size === inputBefore.size && inputAfter.mtimeMs === inputBefore.mtimeMs,
        'the --run input changed while copying into scratch', 2);
      const gotInput = await hashIfThere(deps, stagedInput);
      check(gotInput && Number.isInteger(gotInput.bytes) && gotInput.bytes === inputBefore.size && HEX64.test(gotInput.sha256),
        'verification failed for ' + path.basename(input), 3);
      lockReadOnly(stagedInput);
      // read from the staged copy, which is hashed again before and after the runner; nothing has opened the picture before this line
      check(pictureFormat(deps.readHead(stagedInput, 12)) !== null,
        'the --run input must be a PNG, JPEG or WebP picture (its content counts, not its name); save it as one of these and run again', 2);
      if (b) await match(path.join(wheels, saved.wheel.name), saved.wheel);
      const local = path.join(scratch, 'models'), staged = [];
      for (const o of originals) {
        await match(o.abs, o.file);
        const dest = fileTarget(local, entry, o.file).abs;
        safe(dest); deps.mkdir(path.dirname(dest)); deps.copyFile(o.abs, dest);
        await match(dest, o.file);
        lockReadOnly(dest);
        staged.push({ abs: dest, file: o.file });
      }
      const hf = path.join(scratch, 'hf'), u2 = path.join(scratch, 'u2net');
      makeDir(hf); makeDir(u2);
      const settings = { code, models: local, maker: entry.maker, device, torchMin: p.torchMin, checkpointHash: PICKLE_EXCEPTION.sha256,
        dinoRevision: pkg.files.find(f => f.repo === 'facebook/dino-vitb16')?.revision, extraWeights: p.extraWeights ?? {} };
      const target = path.join(scratch, 'mesh.glb');
      await call(py, ['-I', '-B', runnerFile, JSON.stringify(settings), stagedInput, target], {
        HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', TORCH_FORCE_WEIGHTS_ONLY_LOAD: '1', HF_HOME: hf, U2NET_HOME: u2,
      }, code, 10 * 60 * 1000, async () => {
        for (const s of staged) await match(s.abs, s.file);
        await match(stagedInput, gotInput);
      });
      for (const s of staged) await match(s.abs, s.file);
      await match(stagedInput, gotInput);
      safe(output); safe(target);
      check(deps.lstat(target).isFile() && deps.lstat(target).size > 0, 'runner produced no mesh');
      deps.copyFile(target, output);
    }
    removeLog();
    result = { code: 0, out: plan + (smoke ? 'mesh written\n' : b ? 'wheel recorded\n' : 'environment recorded\n'), err: '' };
  } catch (error) {
    let message = error.exit ? error.message : 'Python tier operation failed (' + (error.code ?? 'error') + ')';
    if (storeActive) {
      // a verification failure removes the store; any other stop keeps what was verified, for a retry
      const count = have.size, bytes = [...have.values()].reduce((sum, w) => sum + w.bytes, 0);
      if (error.exit === 3 || count === 0) dropStore = true;
      else message += '; kept ' + count + ' of ' + planned.size + ' verified wheel file(s), ' + bytes + ' bytes, in ' + storeRel + '; run setup again to resume, or delete that folder';
    }
    result = { code: error.exit ?? (ownsLock ? 4 : 1), out: plan, err: message + '\n' };
  } finally {
    // every step is guarded: a probe or a removal that throws is a clean-up failure, never an escape, and the later steps still run
    const failed = [], codes = new Map(), scratchAtEnd = scratch;
    const step = async (file, fn) => { try { await fn(); } catch (err) { codes.set(file, err?.code ?? 'error'); if (!failed.includes(file)) failed.push(file); } };
    if (leftover) failed.push(leftover.target);
    await step(scratch, async () => { if (scratch && exists(scratch)) await removeRetrying(scratch, () => safe(scratch)); });
    // a store behind a path that changed (a link in place of a folder) is not removed
    await step(storeDir, async () => { if (storeActive && dropStore && exists(storeDir)) await removeRetrying(storeDir, () => safe(storeDir)); });
    await step(dir, async () => { if (ownsDir && !keepSetup && exists(dir)) await removeRetrying(dir, () => safe(dir)); });
    await step(lock, async () => { if (ownsLock && deps.readText(lock) === lockText) deps.unlink(lock); });
    if (!keepSetup) for (const folder of created.reverse()) await step(folder, async () => { if (!deps.readDir(folder).length) deps.rmdir(folder); });
    // only what is really left is reported: a folder whose removal failed but which is gone (taken with its parent) is not
    const left = failed.filter(file => file && (() => { try { return exists(file); } catch { return true; } })());
    const lockKept = left.includes(lock);
    const kept = left.filter(file => file !== lock).map(file => path.basename(file));
    // a run that wrote its mesh but could not remove its work folder is still a success: the folder is named for what it holds
    const workLeft = leftover ?? (smoke && scratchAtEnd && left.includes(scratchAtEnd) ? { target: scratchAtEnd, code: codes.get(scratchAtEnd) } : null);
    const others = left.filter(file => file !== lock && file !== workLeft?.target);
    const shown = file => { const rel = posix(path.relative(project, file)); return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : path.basename(file); };
    if (result.code !== 0) {
      // a clean-up failure is added to the message; it never replaces it
      const names = left.map(file => path.basename(file));
      if (names.length) result = { ...result, err: result.err.replace(/\n$/, '') + '; cleanup failed; kept: ' + names.join(', ') + '\n' };
    } else {
      const workNote = !workLeft ? '' : smoke
        ? 'the work folder ' + shown(workLeft.target) + ' could not be removed (' + workLeft.code + '); it holds this run\'s staged copies of the model files (several GiB) and may be deleted'
        : 'the folder ' + shown(workLeft.target) + ' could not be removed (' + workLeft.code + '), holds only setup left-overs (the package cache and temporary files) and may be deleted';
      const otherNote = others.length ? 'also left behind (can be deleted): ' + others.map(shown).join(', ') : '';
      if (lockKept) {
        const lead = (smoke ? 'the mesh was written' : 'the setup was recorded') + ', but the lock file ' + shown(lock) + ' could not be removed and is left; delete it before the next Python tier operation';
        result = { code: 4, out: plan, err: [lead, workNote, otherNote].filter(Boolean).join('; ') + '\n' };
      } else if (workLeft) {
        result = { ...result, err: [smoke ? 'the mesh was written' : 'the setup is recorded and usable', workNote, otherNote].filter(Boolean).join('; ') + '\n' };
      } else if (kept.length) {
        result = { ...result, err: 'left behind (can be deleted): ' + others.map(shown).join(', ') + '\n' };
      }
    }
  }
  return result;
}

runMain(import.meta.url, runCli);
