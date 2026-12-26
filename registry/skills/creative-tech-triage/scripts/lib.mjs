/**
 * creative-tech-triage shared helpers: argument parsing, the sheet and stack readers, the fit rules of references/fit-rules.md,
 * safe output paths, and the real (non-test) dependencies. Node 20+, built-ins only, ESM.
 *
 * Every os, file, network and process access goes through one `deps` object so tests run with fakes. Nothing here installs,
 * downloads or runs a model, a runtime, uv or hf by itself: the scripts that need them call `deps.run` or `deps.download`.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { validateVideoEntry, workflowPinOk } from './fit-video.mjs';
import { validateBestAt, validateComfyStage } from './fit-comfy-stage.mjs';
import { ADDENDUM_FIELDS, CPU_FLAGS, PROBES, cleanText, killTree, readSheet, resolveOnPath, systemToolPath } from '../../system-specs/scripts/specs.mjs';

export const STACK_SCHEMA = 'creative-tech-triage-stack/1';
export const LISTING_SCHEMA = 'creative-tech-triage-listing/1';
export const OPTIONS_SCHEMA = 'creative-tech-triage-options/1';
export const GENERATED_MARK = 'creative-tech-triage generated';
/** The needs each modality's stack may name (`speech` is text to speech; `transcription` is speech to text; `word-times` says when each known word is spoken). */
export const NEEDS_BY_MODALITY = {
  sound: ['music', 'music-vocals', 'sfx', 'speech', 'transcription', 'word-times', 'isolation', 'music-cover'],
  image: ['image', 'image-edit', 'image-control'],
  '3d': ['3d-scene', '3d-from-image', '3d-realistic', '3d-from-views', '3d-refine', '3d-texture', '3d-buildable'],
  video: ['text-to-video', 'image-to-video', 'video-with-audio'],
};
/** Every known need, across the modalities. */
export const NEEDS = Object.values(NEEDS_BY_MODALITY).flat();
/** Read-only API balance profiles; each names the one environment variable it reads; stack data cannot redefine the request, its fields or the variable. */
export const BALANCE_PROFILES = Object.freeze({
  elevenlabs: Object.freeze({
    method: 'GET',
    url: 'https://api.elevenlabs.io/v1/user/subscription',
    keyHeader: 'xi-api-key',
    keyEnv: 'ELEVENLABS_API_KEY',
    fields: Object.freeze({ used: 'character_count', limit: 'character_limit', reset: 'next_character_count_reset_unix' }),
    source: 'https://elevenlabs.io/docs/api-reference/user/subscription/get',
    unit: 'characters',
  }),
});
/** D26: pickle formats are never pinned or fetched (the one exception, TripoSR, belongs to the 3D stack and is not allowed here). */
export const PICKLE_RE = /(\.(ckpt|pt|pth|pkl|pickle)|(^|\/)pytorch_model[^/]*\.bin)$/i;
/** Runtime archives the fetch unpacks; anything else is refused before a download. */
export const ARCHIVE_RE = /\.(zip|tar\.gz|tgz)$/i;
/** A path segment Windows would rename (a trailing dot or space), which could hide a pickle suffix. */
const ALIAS_SEGMENT = /[. ]$/;
const isDigest = v => typeof v === 'string' && HEX64.test(v);
/** Whether a stack path is pickle once Windows has normalised each segment. */
export const isPickle = p => PICKLE_RE.test(String(p).split('/').map(seg => seg.replace(/[. ]+$/, '')).join('/'));
/** Python-tier pickle and binary-archive suffixes refused in both stack validation and model-folder scans. */
export const PYTHON_PICKLE_RE = /\.(bin|pt|pth|ckpt|pkl|pickle|joblib|npy|npz|tar)$/i;
/** Whether a path is refused by the Python-tier pickle rule once Windows trailing dots/spaces are stripped. */
export const isPythonPickle = p => isPickle(p) || PYTHON_PICKLE_RE.test(String(p).split('/').map(seg => seg.replace(/[. ]+$/, '')).join('/'));
export const PICKLE_EXCEPTION = Object.freeze({
  modality: '3d', entry: '3d.a.triposr', repo: 'stabilityai/TripoSR', revision: '5b521936b01fbe1890f6f9baed0254ab6351c04a',
  path: 'model.ckpt', bytes: 1677246742, sha256: '429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee',
});
export function isAllowedPickle(modality, entry, file) {
  const pin = PICKLE_EXCEPTION;
  return modality === pin.modality
    && entry?.id === pin.entry
    && entry?.runtime === 'python-tier'
    && entry?.python?.runner === 'triposr'
    && meetsVersionFloor(entry?.python?.torchMin, '>=2.6.0')
    && ['repo', 'revision', 'path', 'bytes', 'sha256'].every(key => file?.[key] === pin[key]);
}
/** The file slots a runtime loads together; with `offload` the diffusion model stays on the card and the rest in system memory. */
/** Characters no stack path may hold (they would mean something to a shell or a Windows path). */
export const SHELL_METACHARS = /[&|%$^"<>`$;\\:\x00-\x1f\x7f-\x9f]/;
/** A plain relative path: forward slashes only, no empty, `.` or `..` segment, no segment that starts with a dash. */
export const safeRelative = file => typeof file === 'string' && file !== '' && !SHELL_METACHARS.test(file)
  && file.split('/').every(p => p && p !== '.' && p !== '..' && !p.startsWith('-'));

export const SLOTS = ['diffusion_model', 'llm', 'text_encoder', 'vae', 'high_noise_diffusion_model', 't5xxl', 'audio_vae', 'upscaler', 'tokenizer', 'lora', 'depth_model'];
export const LARGE_DOWNLOAD_BYTES = 20e9;
export const ALLOWED_OWNERS = ['leejet', 'city96', 'unsloth', 'QuantStack', 'Comfy-Org', 'timm'];
export const SOUND_MIRROR = 'audio-cpp/audio.cpp-gguf';
/**
 * The one-repository exception to D23 (the maintainer, 2026-12-03: "Add that one repository as an exception: fast mode is offered."):
 * the RIFE frame-interpolation weights at this revision, for the FastMetal fast mode only. It does not make the owner an allowed owner.
 */
export const FAST_MODE_EXCEPTION = Object.freeze({ repo: 'mlx-community/RIFE-4.25', revision: '6b650eaa5664aab280119511fe944861491aa15e', paths: Object.freeze(['model.safetensors', 'config.json']) });
/**
 * The one-file exception to D23 for 3d-texture (the maintainer, 2026-12-14, "KV file, as an exception"): the FLUX.2 Klein 9B KV
 * int8 file UltraTex was tested with, at this revision and path, for a 3d-texture entry only. It does not make the owner an allowed
 * owner. The file sits at the repository root, so it lands in ComfyUI's `folder`.
 */
export const TEXTURE_MODEL_EXCEPTION = Object.freeze({ repo: 'wraps/FLUX.2-klein-9B-KV-INT8-ConvRot-ComfyUI', revision: '686016cf4a324e5c5a1a8855b11446533f0eef5f',
  paths: Object.freeze(['flux-2-klein-9b-kv-int8-convrot.safetensors']), folder: 'diffusion_models', need: '3d-texture' });
/** Whether a file of an entry is the 3d-texture exception file: a 3d-texture entry, the exact repository, revision and path. */
export const isTextureModelException = (entry, file) => Array.isArray(entry?.tasks) && entry.tasks.length === 1 && entry.tasks[0] === TEXTURE_MODEL_EXCEPTION.need
  && file?.repo === TEXTURE_MODEL_EXCEPTION.repo && file?.revision === TEXTURE_MODEL_EXCEPTION.revision && TEXTURE_MODEL_EXCEPTION.paths.includes(file?.path);
export const REPO_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/;

const GIB = 1024 ** 3;
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/i;
const HEX64_LOWER = /^[0-9a-f]{64}$/;
const OUTPUT_CAP = 65536;
const ADDENDUM_MAX_BYTES = 64 * 1024;
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const sameKeys = (v, keys) => isObject(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const isValidListing = v => sameKeys(v, ['schema', 'sha256', 'members', 'links'])
  && v.schema === LISTING_SCHEMA
  && typeof v.sha256 === 'string' && HEX64_LOWER.test(v.sha256)
  && Number.isSafeInteger(v.members) && v.members >= 1
  && Number.isSafeInteger(v.links) && v.links >= 0 && v.links <= v.members;
const isText = v => typeof v === 'string' && v.trim() !== '';
const isCount = v => Number.isInteger(v) && v >= 0;
const round2 = n => Math.round(n * 100) / 100;
const isSafeSegment = v => isText(v) && v === v.trim() && v !== '.' && !v.includes('..') && !/[/\\:\x00-\x1f\x7f]/.test(v);
const buildBytes = build => build.bytes + (build.companion?.bytes ?? 0);

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/** One pilot record for a machine class: an entry's or a helper's (`{ machineClass, on, evidence }`). */
function validPilot(p, machineClass) {
  if (!isObject(p) || p.machineClass !== machineClass || !isValidDate(p.on)) return false;
  return isText(p.evidence) || (Array.isArray(p.evidence) && p.evidence.length > 0 && p.evidence.every(isText));
}

export { HEX40, HEX64, GIB, isObject, isText, isCount, round2, isSafeSegment, isValidDate, buildBytes, validPilot };

// ------------------------------------------------------------------------------------------------ arguments

/** Parse value flags, booleans, repeatable values (`list`) and repeatable pairs of values. */
export function parseArgv(argv, spec) {
  const opts = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { positionals.push(a); continue; }
    const name = a.slice(2);
    if (!Object.hasOwn(spec, name)) return { error: `unknown option "${cleanLabel(a)}"` };
    const kind = spec[name];
    if (kind === 'bool') { opts[a.slice(2)] = true; continue; }
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) return { error: `${a} needs a value` };
    if (kind === 'pair') {
      const unit = argv[++i];
      if (!unit || unit.startsWith('--')) return { error: `${a} needs a value and a unit` };
      (opts[name] ??= []).push([value, unit]);
    } else if (kind === 'list') (opts[name] ??= []).push(value);
    else opts[name] = value;
  }
  return { opts, positionals };
}

/**
 * Catalogue text printed without truncation (a licence name, url, file path or forbids sentence): control, direction-override
 * and backtick characters become spaces, runs of whitespace collapse to one space, and leading/trailing whitespace is trimmed.
 * Ordinary text passes through unchanged; ComfyUI image validation enforces `printable(x) === x` for licence names and file keys.
 */
export function printable(text) {
  return String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069`]/g, ' ').replace(/\s+/g, ' ').trim();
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

export function nearestRealpath(deps, dir) {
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

/** A path below the project root: it must stay inside, and neither it nor a folder on the way may be a link. Returns refusal text or null. */
export function checkSafePath(deps, rootAbs, targetAbs, what) {
  if (!isInside(rootAbs, targetAbs)) return `the ${what} path must stay inside the project`;
  const rel = path.relative(rootAbs, targetAbs);
  const parts = rel ? rel.split(path.sep) : [];
  let cursor = rootAbs;
  for (const part of parts) {
    cursor = path.join(cursor, part);
    let st = null;
    try { st = deps.lstat(cursor); } catch { /* not created yet */ }
    if (st?.isSymbolicLink()) return `the ${what} path is, or sits below, a link; links are not followed`;
  }
  try {
    if (!isInside(nearestRealpath(deps, rootAbs), nearestRealpath(deps, targetAbs))) {
      return `the ${what} path resolves outside the project`;
    }
  } catch { /* lexical check stands */ }
  return null;
}

/** Shared internal reader for `media/project.json`: safe-path check, read, and JSON parse. */
function readProjectRecord(deps, projectAbs) {
  const recFile = path.join(projectAbs, 'media', 'project.json');
  const linkErr = checkSafePath(deps, projectAbs, recFile, 'project record');
  if (linkErr) return { error: linkErr };
  const text = deps.readText(recFile);
  if (text === null || text === undefined) return { error: 'there is no project record yet (media/project.json); ask the A-D question first' };
  try { return { parsed: parseJson(text) }; } catch { return { error: 'the project record media/project.json is not valid JSON' }; }
}

/** Read the project record's `triage.<modality>` block; returns `{ record }` or `{ error }` (a refusal text). */
export function readRecord(deps, projectAbs, modality) {
  const res = readProjectRecord(deps, projectAbs);
  if (res.error) return { error: res.error };
  const record = res.parsed?.triage?.[modality];
  if (!record || typeof record !== 'object') return { error: `the project record has no triage.${modality} answer; ask the A-D question first` };
  return { record, triage: res.parsed.triage };
}

/** Read `triage` and `triage.<modality>` without failing when the project record or modality block is missing. */
export function readTriageRecord(deps, projectAbs, modality) {
  const res = readProjectRecord(deps, projectAbs);
  if (res.error) return { record: null, triage: null };
  const triage = isObject(res.parsed?.triage) ? res.parsed.triage : null;
  const record = isObject(triage?.[modality]) ? triage[modality] : null;
  return { record, triage };
}

/** The project folder: inside the current folder and not a link. Returns `{ abs }` or `{ error }`. */
export function projectPath(deps, input) {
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
  } catch { /* the folder is created by the first write; the lexical check above stands */ }
  return { abs };
}

/** Every licence of a helper as `{ scope, licence }`: the primary `licence` first, then each scoped entry in `licences`. */
export function helperLicences(helper) {
  const list = [];
  if (isObject(helper?.licence)) list.push({ scope: null, licence: helper.licence });
  if (isObject(helper?.licences)) {
    for (const [scope, licence] of Object.entries(helper.licences)) {
      if (isObject(licence)) list.push({ scope, licence });
    }
  }
  return list;
}

const findAccepted = (list, id, name) => list.find(a => a?.entry === id && a?.licence === name && isValidDate(a?.on));

/**
 * Recorded acceptance for the `needsAcceptance: true` licences of one helper or entry (`id`).
 * `licences` is a list of `{ licence }` items (as `helperLicences` and `entryLicences` return) or plain licence objects.
 * Deduplicates by licence name so identical copies under one validated name ask for acceptance once.
 */
export function licenceAcceptance(id, licences, record) {
  const required = [];
  const seen = new Set();
  for (const item of Array.isArray(licences) ? licences : []) {
    const licence = isObject(item?.licence) ? item.licence : item;
    if (!isObject(licence) || licence.needsAcceptance !== true || !isText(licence.name)) continue;
    if (seen.has(licence.name)) continue;
    seen.add(licence.name);
    required.push(licence);
  }
  if (required.length === 0) return { needed: false, on: null, accepted: [], missing: [] };
  const list = Array.isArray(record?.licenceAccepted) ? record.licenceAccepted : [];
  const accepted = [];
  const missing = [];
  for (const licence of required) {
    const found = findAccepted(list, id, licence.name);
    if (found) accepted.push({ licence, on: found.on });
    else missing.push(licence);
  }
  return { needed: true, on: missing.length === 0 ? accepted[accepted.length - 1].on : null, accepted, missing };
}

/**
 * The recorded acceptance of a helper's licences. A helper whose licences need none is never held back (`needed` false). A helper
 * with one or more `needsAcceptance` licences is ready (`on` non-null) only when every required licence has
 * `{ entry: <helper id>, licence: <licence name>, on: <valid date> }` in the record's `licenceAccepted` list.
 */
export function helperAcceptance(helper, record) {
  return licenceAcceptance(helper?.id, helperLicences(helper), record);
}

/** The recorded acceptance of an entry's `needsAcceptance` licences, through the same function as helpers. */
export function entryAcceptance(entry, record) {
  return licenceAcceptance(entry?.id, entryLicences(entry), record);
}

/**
 * D22 acceptance check shared by fetch-stack and convert-stack: every licence returned by `entryLicences(entry)` must have
 * `{ entry: entry.id, licence: <name>, on: <valid date> }` in `record.licenceAccepted`. Returns refusal text or null.
 */
export function licenceAcceptanceProblem(entry, record) {
  const accepted = Array.isArray(record?.licenceAccepted) ? record.licenceAccepted : [];
  const seen = new Set();
  const missing = [];
  for (const { file, licence } of entryLicences(entry)) {
    const name = licence.name;
    if (seen.has(name)) continue;
    seen.add(name);
    if (findAccepted(accepted, entry.id, name)) continue;
    missing.push({ file, licence });
  }
  if (!missing.length) return null;
  // The first missing licence keeps the full wording; every other one is named with its file and link, so one dry run lists
  // all the acceptances still to record (the route card asks only for the `needsAcceptance` ones).
  const [{ file, licence }, ...rest] = missing;
  const name = licence.name;
  const link = l => (isHttpsUrl(l.url) ? ` (${printable(l.url)})` : '');
  const base = file
    ? `the licence ${printable(name)} of \`${printable(file)}\` in ${entry.label}${licence.needsAcceptance === true ? '' : link(licence)} has not been accepted in the project record`
    : `the licence ${entry.licences ? `${printable(name)} ` : ''}of ${entry.label} has not been accepted in the project record`;
  const detail = licence.needsAcceptance === true
    ? `; it forbids ${printable(licence.forbids)}: show the user the licence first (${printable(licence.url)}); record the acceptance only on the user's own yes, and a timeout or no answer records nothing`
    : '';
  const others = rest.map(({ file: f, licence: l }) => `${printable(l.name)}${f ? ` of \`${printable(f)}\`` : ''}${link(l)}${l.needsAcceptance === true ? `, which forbids ${printable(l.forbids)}` : ''}`);
  return `${base}${detail}${others.length ? `; also not yet accepted: ${others.join('; ')}` : ''}`;
}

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

function validateStatus(record, bad) {
  if (record.status !== undefined && !['candidate', 'held'].includes(record.status)) bad('status must be candidate or held');
  if (record.status === 'held' && !isText(record.holdReason)) bad('a held record needs a reason');
}

function validateMinComfyui(record, isComfy, prefix, bad) {
  if (record.minComfyui !== undefined) {
    if (!isComfy || typeof record.minComfyui !== 'string' || !/^>=\d+\.\d+\.\d+$/.test(record.minComfyui)) {
      bad(`${prefix}: minComfyui needs >=X.Y.Z in the ComfyUI lane`);
    }
    if (!isText(record.minComfyuiReason)) {
      bad(`${prefix}: minComfyuiReason must explain the minComfyui floor`);
    }
  } else if (record.minComfyuiReason !== undefined) {
    bad(`${prefix}: minComfyuiReason requires minComfyui`);
  }
}

const HELPER_LANES = {
  upscaling: ['comfyui', 'stable-diffusion-cpp'],
  'background-removal': ['comfyui'],
  'depth-estimation': ['comfyui'],
};
const WORKFLOW_TASKS = ['background-removal', 'depth-estimation'];
// ComfyUI tasks that allow personal-only alternatives with licence acceptance, in the order their lines are printed.
export const ALTERNATIVE_TASKS = ['background-removal', 'depth-estimation'];

export function alternativeTask(helper) {
  return helper.lane === 'comfyui' && ALTERNATIVE_TASKS.includes(helper.task);
}

/** Shared validation of `needsAcceptance` and `forbids` on a helper or ComfyUI image entry licence. */
export function validateAcceptanceFields(l, where, bad) {
  if (l.forbids !== undefined && !isText(l.forbids)) bad(`${where}: licence forbids must be a non-empty text`);
  if (l.needsAcceptance !== undefined) {
    if (l.needsAcceptance !== true) bad(`${where}: licence needsAcceptance must be true when present`);
    if (!isText(l.forbids)) bad(`${where}: a licence that needs acceptance needs a forbids text`);
  }
}

/** Validate one licence object on a helper. */
function validateOneHelperLicence(helper, l, where, bad) {
  if (!isObject(l)) { bad(`${where}: licence must be an object`); return; }
  if (!isText(l.name)) bad(`${where}: licence needs a name`);
  if (!['yes', 'no', 'conditional', 'unclear'].includes(l.commercial)) bad(`${where}: licence commercial must be yes, no, conditional or unclear`);
  if (!isHttpsUrl(l.url)) bad(`${where}: licence needs an https url`);
  if (!isText(l.condition)) bad(`${where}: licence needs a condition`);
  validateAcceptanceFields(l, where, bad);
  if (l.needsAcceptance !== undefined) {
    // Only the background-removal line and the personal-only alternative lines read the acceptance record.
    if (!alternativeTask(helper) || (helper.task !== 'background-removal' && helper.alternative === undefined)) {
      bad(`${where}: needsAcceptance is enforced only for ComfyUI background-removal helpers and ComfyUI personal-only alternatives`);
    }
    if (!isSafeSegment(helper.id)) bad(`${where}: needsAcceptance needs a safe id on the helper`);
  }
}

/** The optional licences of a helper: primary `licence` plus optional scoped `licences` (for example per-file weights and VAE). */
function validateHelperLicence(helper, bad) {
  const where = `helper ${helper.label}`;
  if (helper.licence !== undefined) validateOneHelperLicence(helper, helper.licence, where, bad);
  if (helper.licences !== undefined) {
    if (!isObject(helper.licences) || Object.keys(helper.licences).length === 0) {
      bad(`${where}: licences must be a non-empty object`);
      return;
    }
    if (helper.alternative === undefined) bad(`${where}: licences is only allowed on a helper with alternative`);
    if (!isObject(helper.licence)) bad(`${where}: licences requires a primary licence object`);
    const filePaths = new Set(helper.files.filter(isObject).map(f => f.path).filter(isText));
    for (const [scope, l] of Object.entries(helper.licences)) {
      if (!isText(scope)) bad(`${where}: licence scope must be a non-empty text`);
      else if (!filePaths.has(scope)) bad(`${where}: licence scope ${scope} must match a pinned file path on the helper`);
      validateOneHelperLicence(helper, l, `${where} (${scope})`, bad);
    }
    const seen = new Set();
    for (const { licence: l } of helperLicences(helper)) {
      if (!isText(l.name)) continue;
      if (seen.has(l.name)) bad(`${where}: duplicate licence name ${l.name}`);
      seen.add(l.name);
    }
  }
}

/** The optional workflow pin of a ComfyUI helper: the template is named and pinned for reference, never copied. */
function validateHelperWorkflow(helper, bad) {
  const w = helper.workflow;
  const where = `helper ${helper.label}: workflow`;
  if (!WORKFLOW_TASKS.includes(helper.task) || helper.lane !== 'comfyui') {
    bad(`${where} is only for ComfyUI background-removal and depth-estimation helpers`);
    return;
  }
  if (!workflowPinOk(w) || w.templates.length !== 1 || !isDigest(w.sha256) || !isText(w.licence) || !isHttpsUrl(w.source) || !isValidDate(w.readOn)) {
    bad(`${where} needs a repo, a 40-character revision, JSON template paths, a sha256, a licence, an empty customNodes list, an https source and a read date, with exactly one template path`);
  }
}

function validateHelpers(helpers, bad, entryIds = new Set()) {
  if (!Array.isArray(helpers)) { bad('helpers must be a list'); return; }
  const ids = new Set();
  for (const helper of helpers) {
    if (!isObject(helper) || typeof helper.task !== 'string' || !Object.hasOwn(HELPER_LANES, helper.task) || !isText(helper.label)
      || !REPO_RE.test(helper.source ?? '') || !isSafeSegment(helper.revision) || !isValidDate(helper.readOn)
      || !['candidate', 'held'].includes(helper.status) || !Array.isArray(helper.files)) {
      bad('a helper needs a task, label, source, revision, read date, status and file list');
      continue;
    }
    validateStatus(helper, bad);
    if ((helper.lane !== undefined || helper.task === 'depth-estimation') && !HELPER_LANES[helper.task].includes(helper.lane)) {
      bad(`helper ${helper.label}: invalid lane for ${helper.task}`);
    }
    if (helper.id !== undefined) {
      if (!isSafeSegment(helper.id)) bad(`helper ${helper.label}: id must be a safe id`);
      else if (ids.has(helper.id)) bad(`helper ${helper.label}: id ${helper.id} is used twice`);
      else if (entryIds.has(helper.id)) bad(`helper ${helper.label}: id ${helper.id} is also an entry id; one acceptance must not serve both`);
      else ids.add(helper.id);
    }
    if (helper.licence !== undefined || helper.licences !== undefined) validateHelperLicence(helper, bad);
    if (helper.workflow !== undefined) validateHelperWorkflow(helper, bad);
    for (const key of ['pickNote', 'alsoNote', 'promptNote', 'alternative']) {
      if (helper[key] !== undefined && !isText(helper[key])) bad(`helper ${helper.label}: ${key} must be a non-empty text`);
    }
    if (helper.pilots !== undefined && (!Array.isArray(helper.pilots) || !helper.pilots.every(p => isText(p?.machineClass) && validPilot(p, p.machineClass)))) {
      bad(`helper ${helper.label}: pilots must be a list of { machineClass, on, evidence }`);
    }
    // A prompt-driven helper cuts out what the user names; it is offered beside the main pick, never in it, and needs no acceptance step.
    if (helper.promptNote !== undefined) {
      if (helper.task !== 'background-removal' || helper.lane !== 'comfyui') bad(`helper ${helper.label}: promptNote is only for ComfyUI background-removal helpers`);
      else if (!isObject(helper.licence)) bad(`helper ${helper.label}: promptNote needs a licence object`);
      else if (helperLicences(helper).some(({ licence }) => licence.needsAcceptance === true)) bad(`helper ${helper.label}: promptNote needs a licence that asks for no acceptance`);
      if (helper.minComfyui === undefined) bad(`helper ${helper.label}: promptNote needs an explicit minComfyui`);
    }
    // An alternative ComfyUI helper stands on its own line.
    const hasNonCommercial = helperLicences(helper).some(({ licence }) => licence.commercial === 'no');
    if (helper.alternative !== undefined) {
      if (!alternativeTask(helper)) bad(`helper ${helper.label}: alternative is only for ComfyUI ${ALTERNATIVE_TASKS.join(' and ')} helpers`);
      if (helper.promptNote !== undefined) bad(`helper ${helper.label}: cannot have both promptNote and alternative`);
      if (!isObject(helper.licence)) bad(`helper ${helper.label}: alternative needs a licence object`);
      else if (!hasNonCommercial) bad(`helper ${helper.label}: alternative needs at least one licence with commercial "no"`);
      // the maintainer's rule (shown and accepted before use) does not hang on a data field
      else if (helperLicences(helper).some(({ licence }) => licence.commercial === 'no' && licence.needsAcceptance !== true)) bad(`helper ${helper.label}: every non-commercial licence of an alternative needs needsAcceptance`);
      if (helper.minComfyui === undefined) bad(`helper ${helper.label}: alternative needs an explicit minComfyui`);
    }
    // Upscaling is outside this rule. Other ComfyUI tasks require the mark even before they allow personal-only alternatives.
    if (helper.lane === 'comfyui' && helper.task !== 'upscaling' && hasNonCommercial && helper.alternative === undefined) {
      bad(`helper ${helper.label}: a ComfyUI helper with a non-commercial licence must carry alternative`);
    }
    if (helper.minCudaGiB !== undefined && (helper.lane !== 'comfyui' || !Number.isInteger(helper.minCudaGiB) || helper.minCudaGiB <= 0)) {
      bad(`helper ${helper.label}: minCudaGiB needs a positive integer in the ComfyUI lane`);
    }
    validateMinComfyui(helper, helper.lane === 'comfyui', `helper ${helper.label}`, bad);
    if (helper.caution !== undefined && !isText(helper.caution)) bad(`helper ${helper.label}: caution must be a non-empty text`);
    if (helper.status !== 'held' && !HEX40.test(helper.revision)) bad(`helper ${helper.label}: revision must be a 40-character hexadecimal commit`);
    if ((helper.status !== 'held' && helper.files.length === 0) || helper.files.some(f =>
      !isObject(f) || !safeRelative(f.path) || isPickle(f.path) || !isCount(f.bytes)
      || ((f.source !== undefined || f.revision !== undefined) && (!REPO_RE.test(f.source ?? '') || !HEX40.test(f.revision ?? '')))
      || ((helper.status !== 'held' || f.sha256 !== undefined) && !isDigest(f.sha256)))) {
      bad(`helper ${helper.label}: files need a safe path, bytes and a sha256 before offering`);
    }
  }
}

/** Validate the stack file shape (schema `creative-tech-triage-stack/1`); returns a list of error texts. */
export function validateStack(stack) {
  const errors = [];
  const bad = message => errors.push(message);
  if (!isObject(stack)) return ['the stack must be an object'];
  if (stack.schema !== STACK_SCHEMA) bad(`schema must be ${STACK_SCHEMA}`);
  if (!isSafeSegment(stack.modality)) bad('modality must be a safe path segment');
  if (!Array.isArray(stack.runtimes)) bad('runtimes must be an array');
  if (!Array.isArray(stack.entries)) bad('entries must be an array');
  if (stack.codingFirst !== undefined) bad('codingFirst is gone: the coding-first order applies to every stack');
  if (errors.length) return errors;
  if (stack.helpers !== undefined) validateHelpers(stack.helpers, bad, new Set(stack.entries.map(e => e?.id)));
  const runtimes = new Map();
  for (const runtime of stack.runtimes) {
    if (!isObject(runtime) || !isSafeSegment(runtime.id)) { bad('a runtime needs a safe id'); continue; }
    runtimes.set(runtime.id, runtime);
    if (!isText(runtime.name) || !REPO_RE.test(runtime.name)) bad(`runtime ${runtime.id}: name must be owner/repo`);
    if (runtime.id === 'comfyui') {
      if (runtime.delivery !== 'user-managed' || runtime.pin !== 'comfyui-core'
        || runtime.commit !== undefined || runtime.tag !== undefined || runtime.builds?.length !== 0) {
        bad('ComfyUI must be a user-managed runtime tied to the comfyui-core unpinned exception, with no commit, tag or downloadable builds');
      }
    } else {
      if (!isSafeSegment(runtime.tag)) bad(`runtime ${runtime.id}: tag must be a safe path segment`);
      if (!isCount(runtime.setupMinutes)) bad(`runtime ${runtime.id}: setupMinutes must be a whole number`);
    }
    if (!Array.isArray(runtime.builds)) { bad(`runtime ${runtime.id}: builds must be an array`); continue; }
    for (const b of runtime.builds) {
      if (!isObject(b) || !isText(b.os) || !isText(b.arch) || !isText(b.backend) || !isSafeSegment(b.asset) || !isCount(b.bytes)
        || !isDigest(b.sha256)) bad(`runtime ${runtime.id}: a build needs os, arch, backend, safe asset, bytes and sha256`);
      else if (b.kind === 'pypi-wheel') {
        if (!b.asset.endsWith('.whl') || b.companion) bad(`runtime ${runtime.id}: a PyPI build needs a wheel and no companion`);
        if (b.listing !== undefined) bad(`runtime ${runtime.id}: a PyPI build has no archive listing`);
      } else {
        if (!ARCHIVE_RE.test(b.asset) || (b.companion && !ARCHIVE_RE.test(String(b.companion.asset)))) bad(`runtime ${runtime.id}: ${b.asset}: a runtime asset must be a .zip, .tar.gz or .tgz archive (the script lists it before unpacking)`);
        if (b.listing !== undefined && !isValidListing(b.listing)) {
          bad(`runtime ${runtime.id}: ${b.asset}: listing needs schema ${LISTING_SCHEMA}, a lowercase sha256, members of at least 1 and links between 0 and members`);
        }
      }
      if (b.minDriver !== undefined && (typeof b.minDriver !== 'string' || !/^\d+(?:\.\d+)*$/.test(b.minDriver))) {
        bad(`runtime ${runtime.id}: minDriver must be a numeric version`);
      }
      if (b.companion !== undefined) {
        const c = b.companion;
        if (!isObject(c) || !isSafeSegment(c.asset) || !isCount(c.bytes) || !isDigest(c.sha256)) {
          bad(`runtime ${runtime.id}: companion needs safe asset, bytes and sha256`);
        } else if (c.listing !== undefined && !isValidListing(c.listing)) {
          bad(`runtime ${runtime.id}: ${c.asset}: listing needs schema ${LISTING_SCHEMA}, a lowercase sha256, members of at least 1 and links between 0 and members`);
        }
      }
    }
  }
  if (stack.routeOrder !== undefined) {
    if (!Array.isArray(stack.routeOrder) || stack.routeOrder.length === 0) {
      bad('routeOrder must be a non-empty array');
    } else {
      const seenRuntimes = new Set();
      const knownNeeds = NEEDS_BY_MODALITY[stack.modality] ?? NEEDS;
      for (const item of stack.routeOrder) {
        if (!isObject(item) || !isText(item.runtime) || !runtimes.has(item.runtime)) {
          bad('routeOrder item must have a known runtime id');
          continue;
        }
        if (seenRuntimes.has(item.runtime)) bad(`routeOrder lists runtime ${item.runtime} twice`);
        seenRuntimes.add(item.runtime);
        if (item.when !== undefined && !['apple-silicon', 'comfyui-found', 'comfyui-preferred'].includes(item.when)) {
          bad(`routeOrder ${item.runtime}: when must be apple-silicon, comfyui-found or comfyui-preferred`);
        }
        for (const key of ['alternativeLabels', 'alternativeLabelsWhenInstall']) {
          if (item[key] !== undefined) {
            if (!isObject(item[key])) {
              bad(`routeOrder ${item.runtime}: ${key} must be an object`);
            } else {
              for (const [need, label] of Object.entries(item[key])) {
                if (!knownNeeds.includes(need) || !isText(label)) {
                  bad(`routeOrder ${item.runtime}: ${key} must map known needs to non-empty text`);
                }
              }
            }
          }
        }
      }
    }
  }
  const ids = new Set();
  for (const entry of stack.entries) {
    if (!isObject(entry) || !isText(entry.id)) { bad('an entry needs an id'); continue; }
    if (ids.has(entry.id)) bad(`entry ${entry.id}: duplicate id`);
    ids.add(entry.id);
    if (!['A', 'B', 'C', 'D'].includes(entry.option)) bad(`entry ${entry.id}: option must be A, B, C or D`);
    if (!isText(entry.label)) bad(`entry ${entry.id}: label is missing`);
    validateStatus(entry, message => bad(`entry ${entry.id}: ${message}`));
    // ADR 0115: an entry that depends on the Host and its account says on which, and carries its two texts.
    if (entry.gate !== undefined && (entry.option !== 'D' || !isObject(entry.gate) || !isText(entry.gate.host) || !isText(entry.gate.pageType)
      || !isText(entry.cardText) || !isText(entry.unavailableText))) {
      bad(`entry ${entry.id}: a gate { host, pageType } belongs to an option D entry with cardText and unavailableText`);
    }
    if (entry.alternative !== undefined && (entry.option !== 'A' || !isText(entry.alternative))) {
      bad(`entry ${entry.id}: alternative must be a non-empty label on an option A entry`);
    }
    if (entry.alternativeOn !== undefined) {
      if (stack.routeOrder !== undefined) {
        bad(`entry ${entry.id}: alternativeOn cannot be used in a stack with routeOrder`);
      }
      if (entry.option !== 'A' || entry.alternative !== undefined) {
        bad(`entry ${entry.id}: alternativeOn is only allowed on an option A entry without a static alternative label`);
      }
      if (runtimes.get(entry.runtime)?.kind !== 'python') {
        bad(`entry ${entry.id}: alternativeOn is only allowed on an option A entry of a python runtime`);
      }
      if (!isObject(entry.alternativeOn) || Object.keys(entry.alternativeOn).length === 0 || Object.entries(entry.alternativeOn).some(([f, label]) => !OS_FAMILIES.includes(f) || !isText(label))) {
        bad(`entry ${entry.id}: alternativeOn must map OS families (${OS_FAMILIES.join(', ')}) to non-empty labels`);
      }
    }
    if (!Array.isArray(entry.tasks) || !entry.tasks.every(isText)) bad(`entry ${entry.id}: tasks must be a list of names`);
    else if (NEEDS_BY_MODALITY[stack.modality] && entry.tasks.some(t => !NEEDS_BY_MODALITY[stack.modality].includes(t))) {
      bad(`entry ${entry.id}: a task is not ${/^[aeiou]/i.test(stack.modality) ? 'an' : 'a'} ${stack.modality} need (${NEEDS_BY_MODALITY[stack.modality].join(', ')})`);
    }
    if (stack.modality === 'sound' && Array.isArray(entry.tasks) && entry.tasks.includes('music-cover')
      && (entry.option !== 'A' || entry.runtime !== 'comfyui')) bad(`entry ${entry.id}: music-cover requires an option A ComfyUI sound entry`);
    if (entry.option === 'A') validateEntryA(entry, runtimes, stack.modality, bad);
    else refuseStagedFields(entry, stack.modality, bad);
    if (entry.balance !== undefined) validateBalance(entry, bad);
    if (entry.option === 'C') {
      const c = entry.catalog;
      const has = key => isObject(c) && Object.hasOwn(c, key);
      const one = has('entry') && isText(c.entry);
      const many = has('entries') && Array.isArray(c.entries) && c.entries.length > 0 && c.entries.every(isText);
      if (!isObject(c) || !isText(c.domain) || has('entry') === has('entries') || !(one || many)) bad(`entry ${entry.id}: option C needs a catalog pointer { domain, entry } or { domain, entries }`);
    }
  }
  for (const entry of stack.entries) {
    if (!isObject(entry)) continue;
    if (entry.sameModelAs !== undefined) {
      if (entry.option !== 'A' || !isText(entry.sameModelAs) || !ids.has(entry.sameModelAs) || entry.sameModelAs === entry.id) {
        bad(`entry ${entry.id}: sameModelAs must name another entry in the stack`);
      }
    }
    if (entry.installWhen !== undefined && !['below-maker-size', 'never'].includes(entry.installWhen)) {
      bad(`entry ${entry.id}: installWhen must be below-maker-size (the card offers to install ComfyUI only when the same-model pick is below the maker's own sizes) or never (the card never asks to install ComfyUI for that entry; it is offered only where ComfyUI is found)`);
    }
    if (
      entry.installWhen !== undefined
      && entry.sameModelAs === undefined
      && !(entry.installWhen === 'never' && entry.runtime === 'comfyui' && isText(entry.alternative))
    ) {
      bad(`entry ${entry.id}: installWhen requires sameModelAs`);
    }
    // an entry without a build points to another way when it does not fit (an entry with a build names its own, build.fallback)
    const fallbackId = entry.python?.fallback;
    if (fallbackId !== undefined && (!isText(fallbackId) || fallbackId === entry.id || stack.entries.find(e => e?.id === fallbackId)?.option !== 'A')) {
      bad(`entry ${entry.id}: python fallback must name another option A entry in the stack`);
    }
  }
  validateAlternativeRoutes(stack.entries, bad);
  validateOfferAlonePerTask(stack.entries, bad);
  const families = new Set();
  for (const entry of stack.entries) {
    if (!isObject(entry) || !isObject(entry.alternativeOn)) continue;
    for (const f of Object.keys(entry.alternativeOn)) if (OS_FAMILIES.includes(f)) families.add(f);
  }
  for (const family of families) {
    const familyIds = stack.entries
      .filter(e => isObject(e) && isText(e.id) && isObject(e.alternativeOn) && Object.hasOwn(e.alternativeOn, family))
      .map(e => e.id);
    const view = withAlternativeOn(stack, family, familyIds);
    // a message the base pass already gave is not repeated for each system
    const badForFamily = message => { if (!errors.includes(message)) bad(`${family}: ${message}`); };
    for (const entry of view.entries) {
      if (!isObject(entry) || !isText(entry.id)) continue;
      if (entry.alternative !== undefined && (entry.option !== 'A' || !isText(entry.alternative))) {
        badForFamily(`entry ${entry.id}: alternative must be a non-empty label on an option A entry`);
      }
      if (entry.option === 'A') {
        if (entry.offerAlone !== undefined && (entry.offerAlone !== true || !isText(entry.alternative))) {
          badForFamily(`entry ${entry.id}: offerAlone must be true and needs an alternative label`);
        }
        validateOfferForCompany(entry, runtimes.get(entry.runtime)?.kind === 'python', badForFamily);
      }
    }
    validateAlternativeRoutes(view.entries, badForFamily);
    validateOfferAlonePerTask(view.entries, badForFamily);
  }
  validateTargets(stack, bad);
  return errors;
}

// An entry that becomes another way on one system (alternativeOn) carries its own route, used by no other option A entry.
// Static alternatives and default ways may share a route id (the two mflux entries of image.json, the ComfyUI image entries).
function validateAlternativeRoutes(entries, bad) {
  const optionA = entries.filter(entry => isObject(entry) && entry.option === 'A');
  for (const entry of optionA) {
    if (entry.alternativeOn === undefined) continue;
    if (!isSafeSegment(entry.route)) {
      bad(`entry ${entry.id}: an entry that becomes another way on a system must carry its own route`);
      continue;
    }
    const route = entryRoute(entry);
    const shared = optionA.find(other => other !== entry && entryRoute(other) === route);
    if (shared) bad(`entry ${entry.id}: route ${route} is shared with ${shared.id}; an alternative way needs a route of its own`);
  }
}

function validateOfferAlonePerTask(entries, bad) {
  // the record holds one route, so at most one entry marked offerAlone may serve a given task
  const aloneByTask = new Map();
  for (const entry of entries) {
    if (entry?.offerAlone !== true || !Array.isArray(entry.tasks)) continue;
    for (const task of entry.tasks) aloneByTask.set(task, [...(aloneByTask.get(task) ?? []), entry.id]);
  }
  for (const [task, taskIds] of aloneByTask) if (taskIds.length > 1) bad(`offerAlone: more than one entry serves the task ${task} (${taskIds.join(', ')})`);
}

function httpsOnHost(value, host) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.host === host && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** A stack can describe the request, but cannot choose where a provider credential may be sent. */
function validateBalance(entry, bad) {
  const b = entry.balance;
  const profile = Object.hasOwn(BALANCE_PROFILES, entry.server) ? BALANCE_PROFILES[entry.server] : null;
  const keyEnvMatch = typeof b?.keyEnv === 'string' ? /^[A-Z][A-Z0-9_]*_API_KEY$/.exec(b.keyEnv) : null;
  if (entry.option !== 'B' || !profile || !isObject(b)
    || Object.keys(b).sort().join(',') !== 'fields,keyEnv,keyHeader,method,readOn,source,url'
    || b.method !== profile.method || b.url !== profile.url || b.keyHeader !== profile.keyHeader
    || !keyEnvMatch || keyEnvMatch[0] !== b.keyEnv || b.keyEnv !== profile.keyEnv
    || b.source !== profile.source || !isValidDate(b.readOn)) {
    bad(`entry ${entry.id}: invalid balance provider, request, credential or dated source`);
    return;
  }
  if (!isObject(b.fields) || Object.keys(b.fields).sort().join(',') !== 'limit,reset,used'
    || ['used', 'limit', 'reset'].some(field => b.fields[field] !== profile.fields[field])) {
    bad(`entry ${entry.id}: balance fields do not match a known provider profile`);
  }
}

/** Validate one scoped entry licence value (shared by `entry.licences` and `entry.fileLicences`). */
export function validateEntryLicenceValue(entry, place, licence, bad) {
  if (!isObject(licence) || !isText(licence.name)) bad(`entry ${entry.id}: the licence of ${place} needs a name`);
}

/** One acceptance covers one licence name, so two licences of an entry with one name must have identical terms. */
function validateSameLicenceNames(entry, bad) {
  const terms = licence => {
    const copy = { ...licence };
    delete copy.note;
    return copy;
  };
  const all = entryLicences(entry)
    .map(({ repo, file, licence }) => [file ?? repo, licence])
    .filter(([, l]) => isObject(l) && isText(l.name));
  const firstByName = new Map();
  for (const [place, licence] of all) {
    const first = firstByName.get(licence.name);
    if (!first) { firstByName.set(licence.name, [place, licence]); continue; }
    if (canonical(terms(first[1])) !== canonical(terms(licence))) {
      bad(`entry ${entry.id}: ${first[0]} and ${place} share the licence name ${licence.name} but their terms differ; give each its own name`);
    }
  }
}

/**
 * Several makers in one entry: `makers` lists every maker repository (the entry's `maker` included), and `licences` holds the
 * licence of each repository other than `maker` (whose licence is `licence`). Both are optional; without them nothing changes.
 */
function validateMakers(entry, bad) {
  const has = key => Object.hasOwn(entry, key);
  if (!has('makers') && !has('licences') && !entry.python) return;
  const makers = Array.isArray(entry.makers) ? entry.makers : null;
  if (!makers || makers.length === 0) bad(`entry ${entry.id}: makers must be a non-empty list of owner/repo`);
  else {
    const seen = new Set();
    for (const repo of makers) {
      if (typeof repo !== 'string' || !REPO_RE.test(repo)) { bad(`entry ${entry.id}: a makers item is not owner/repo`); continue; }
      if (seen.has(repo)) bad(`entry ${entry.id}: makers lists ${repo} twice`);
      seen.add(repo);
    }
    caseDuplicates(makers.filter(r => typeof r === 'string'), 'makers', entry, bad);
    if (!makers.includes(entry.maker)) bad(`entry ${entry.id}: maker must be one of makers`);
  }
  const licences = has('licences') ? entry.licences : {};
  if (!isObject(licences)) { bad(`entry ${entry.id}: licences must be an object keyed by owner/repo`); return; }
  caseDuplicates(Object.keys(licences), 'licences', entry, bad);
  const listed = new Set(makers ?? []);
  for (const [repo, licence] of Object.entries(licences)) {
    if (!listed.has(repo) || repo === entry.maker) bad(`entry ${entry.id}: licences has ${repo}, which is not a maker other than maker`);
    validateEntryLicenceValue(entry, repo, licence, bad);
  }
  for (const repo of listed) {
    if (repo !== entry.maker && !Object.hasOwn(licences, repo)) bad(`entry ${entry.id}: ${repo} is in makers and has no licence in licences`);
  }
}

/** Repositories that differ only by case are one folder on Windows and macOS: refuse them, naming both. */
function caseDuplicates(repos, what, entry, bad) {
  const seen = new Map();
  for (const repo of repos) {
    const key = repo.toLowerCase();
    if (seen.has(key) && seen.get(key) !== repo) bad(`entry ${entry.id}: ${what} lists ${seen.get(key)} and ${repo}, which are one repository ignoring case`);
    else seen.set(key, repo);
  }
}

/** JSON with the keys of every object sorted, to compare two values by content. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isObject(value)) return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

/** Every licence of an entry as `{ repo, licence }` (plus `file` for file-scoped licences): primary, other makers, Python code/build, then `fileLicences`. */
export function entryLicences(entry) {
  const others = isObject(entry.licences) ? Object.entries(entry.licences).map(([repo, licence]) => ({ repo, licence })) : [];
  const { code, build } = entry.python ?? {};
  if (code?.licence) others.push({ repo: code.repo, licence: code.licence });
  if (build?.licence) others.push({ repo: build.source?.kind === 'sdist' ? `pypi:${build.package}` : build.source?.repo, licence: build.licence });
  if (isObject(entry.fileLicences)) {
    const repoByPath = new Map();
    for (const pkg of Array.isArray(entry.packages) ? entry.packages : []) {
      for (const f of Array.isArray(pkg?.files) ? pkg.files : []) {
        if (isObject(f) && isText(f.path) && isText(f.repo) && !repoByPath.has(f.path)) repoByPath.set(f.path, f.repo);
      }
    }
    for (const [file, licence] of Object.entries(entry.fileLicences)) {
      others.push({ repo: repoByPath.get(file) ?? null, file, licence });
    }
  }
  return [{ repo: entry.maker, licence: entry.licence }, ...others].map(item => {
    const l = item.licence;
    // Keep distinct D22 acceptances when a source supplies different evidence under the same SPDX name.
    return isText(l?.acceptanceScope) ? { ...item, licence: { ...l, name: `${l.name} (${l.acceptanceScope})` } } : item;
  });
}

const joinAnd = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** Shared company/personal use check across one or more non-commercial licences; returns `{ kind, message }` or null. */
function nonCommercialUseCheck(nonCommercialLicences, label, record, triage) {
  if (nonCommercialLicences.length === 0) return null;
  // Both answers count: an explicit company answer always refuses, even if the other level is missing or malformed.
  const answers = [record?.use, triage?.use].filter(u => u !== undefined);
  const names = nonCommercialLicences.map(l => cleanLabel(l.name));
  const subject = names.length === 1 ? `the licence ${names[0]} of ${label}` : `the licences ${joinAnd(names)} of ${label}`;
  const verb = names.length === 1 ? 'does' : 'do';
  if (answers.includes('company')) {
    return { kind: 'company', message: `${subject} ${verb} not allow company use` };
  }
  if (answers.length === 0 || answers.some(u => u !== 'personal' && u !== 'company')) {
    return { kind: 'missing', message: `${subject} ${verb} not allow commercial use and the use answer is missing; record use and region answers through the triage first` };
  }
  return null;
}

/**
 * Use gate for entries that are not on the Python tier (that tier has `pythonConsentProblem`): a licence that says commercial "no"
 * is not run for company use, unless it is offered for company work with a static alternative label (as the triage does).
 * Returns refusal text or null.
 */
export function companyUseProblem(entry, record, triage) {
  const nc = entryLicences(entry).find(l => l.licence.commercial === 'no' && !(l.licence.offerForCompany === true && isText(entry.alternative)));
  if (!nc) return null;
  return nonCommercialUseCheck([nc.licence], entry.label, record, triage)?.message ?? null;
}

/**
 * Use gate for helpers: any helper whose licence (any of its licences) says `commercial: "no"` is not offered and not ready for company
 * projects, and stays withheld until the project's `use` answer (`personal` or `company`) is recorded. Returns `{ kind, message }` or null.
 */
export function helperCompanyUseProblem(helper, record, triage) {
  const nc = helperLicences(helper).filter(({ licence }) => licence.commercial === 'no').map(({ licence }) => licence);
  return nonCommercialUseCheck(nc, helper.label, record, triage);
}

/** Present the maker's contact-sharing terms before asking the user to agree or sign in. */
export function gateNotice(entry) {
  const card = entry.licence?.modelCard;
  return card?.gateNotice ? `${card.gateNotice} Source: ${card.url}. ` : '';
}

export const PIP_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
export const PIP_VERSION = /^[0-9][0-9A-Za-z.!+_-]*$/;
export const LOCK_ID = /^(linux|windows|macos)-(x86_64|arm64)-(cpu|mps|cu\d{3})$/;
const TORCH_INDEX = /^https:\/\/download\.pytorch\.org\/whl\/(?:cu\d+|cpu)$/;
export const lockArch = arch => (arch === 'x64' ? 'x86_64' : arch);

/** Parse a platform/device lock key into `{ id, os, arch, device, deviceKind, cudaMajor }`, or null when invalid. */
export function parseLockId(id) {
  if (typeof id !== 'string') return null;
  const match = LOCK_ID.exec(id);
  if (!match) return null;
  const [, os, arch, device] = match;
  if (os === 'macos' && (arch !== 'arm64' || (device !== 'cpu' && device !== 'mps'))) return null;
  if (device === 'mps' && os !== 'macos') return null;
  const cudaMajor = device.startsWith('cu') ? Number(device.slice(2, -1)) : null;
  return { id, os, arch, device, deviceKind: cudaMajor === null ? device : 'cuda', cudaMajor };
}

/** Candidate lock ids for `machine` and `device` (`cuda`, `mps`, or `cpu`) in key order. */
export function lockCandidates(locks, machine, device) {
  if (!isObject(locks) || !machine) return [];
  const arch = lockArch(machine.arch);
  return Object.keys(locks).filter(id => {
    const parsed = parseLockId(id);
    return parsed && parsed.os === machine.family && parsed.arch === arch && parsed.deviceKind === device;
  });
}

/** Whether an interpreter version string satisfies a PEP 440 comma-separated specifier list. */
export function interpreterFits(reading, requires) {
  const version = String(reading ?? '').match(/\d+(?:\.\d+)+/)?.[0];
  if (!version) return false;
  const have = version.split('.').map(Number);
  return requires.split(',').every(part => {
    const [, op, release, wildcard] = part.trim().match(/^(~=|!=|==|>=|<=|>|<)\s*(\d+(?:\.\d+)*)(\.\*)?$/) ?? [];
    if (!release) return false;
    const want = release.split('.').map(Number);
    const cmp = Array.from({ length: Math.max(have.length, want.length) }, (_, i) => (have[i] ?? 0) - (want[i] ?? 0)).find(Boolean) ?? 0;
    const equal = wildcard ? want.every((v, i) => have[i] === v) : cmp === 0;
    return { '==': equal, '!=': !equal, '>=': cmp >= 0, '<=': cmp <= 0, '<': cmp < 0, '>': cmp > 0,
      '~=': cmp >= 0 && want.slice(0, -1).every((v, i) => have[i] === v) }[op];
  });
}

const PY_SPEC = /^(?:(?:==|!=)\s*\d+(?:\.\d+)*(?:\.\*)?|~=\s*\d+(?:\.\d+)+|(?:<=|>=|<|>|==|!=)\s*\d+(?:\.\d+)*(?:(?:a|b|rc)\d+)?)$/;
const sourcePath = value => safeRelative(value) && value.split('/').every(part =>
  /^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(part) && !part.endsWith('.') && !/^(?:con|nul|prn|aux|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));

/**
 * How an entry's environment differs from its makers' (`deviations`): a changed pin (`pin`), a maker requirement left out
 * (`left-out`) or a package added (`added`). Every runtime lock carries a changed pin exactly once at our version and no
 * build lock carries another version; no lock carries a left-out package; every runtime lock carries an added one. Each
 * change is ours and untested until a pilot, so the label and the fit note (the option text) say so, and the fit note names
 * each package (and each changed version) and how many ways the environment differs.
 */
const COUNT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
function validateDeviations(entry, held, bad) {
  const p = entry.python;
  if (p.pinChanges !== undefined || p.leftOut !== undefined) bad('pinChanges and leftOut are replaced by deviations');
  if (p.deviations === undefined) return;
  if (!Array.isArray(p.deviations) || !p.deviations.length) { bad('deviations must be a non-empty list'); return; }
  const norm = name => String(name).toLowerCase().replace(/[-_.]+/g, '-');
  const makers = new Set([...(Array.isArray(entry.makers) ? entry.makers : []), p.code?.repo].filter(Boolean));
  const lockList = key => isObject(p[key]) ? Object.entries(p[key]).filter(([, l]) => isObject(l) && Array.isArray(l.packages)) : [];
  const runtimeLocks = lockList('requirements'), buildLocks = lockList('buildRequirements');
  const note = isText(entry.fitNote) ? entry.fitNote : null;
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // The package as a whole name (any of - _ . between its parts, any case), not inside a longer name such as
  // opencv-python-headless; a pin's version as a whole token (not 0.17.30, 0.17.3.1, 0.17.3+local or 0.17.3-post1)
  // in the same clause as the name, that is before the next semicolon.
  const namesVersion = (pkg, version) => {
    if (note === null) return false;
    const name = new RegExp('(?<![0-9A-Za-z._-])' + pkg.split(/[-_.]+/).map(escape).join('[-_.]+') + '(?![0-9A-Za-z]|[-_.][0-9A-Za-z])', 'gi');
    const token = version === undefined ? null
      : new RegExp('(?<![0-9A-Za-z.+-])' + escape(version) + '(?![0-9A-Za-z+]|[-_.][0-9A-Za-z])');
    for (const m of note.matchAll(name)) {
      if (token === null) return true;
      const rest = note.slice(m.index + m[0].length);
      if (token.test(rest.slice(0, rest.includes(';') ? rest.indexOf(';') : rest.length))) return true;
    }
    return false;
  };
  p.deviations.forEach((d, i) => {
    const pin = d?.kind === 'pin';
    if (!isObject(d) || !['pin', 'left-out', 'added'].includes(d.kind) || typeof d.package !== 'string' || !PIP_NAME.test(d.package)
      || !makers.has(d.of) || d.tested !== false || !isText(d.why)
      || (pin && (!isText(d.maker) || typeof d.ours !== 'string' || !PIP_VERSION.test(d.ours)))) {
      bad(`deviations[${i}] needs kind (pin, left-out or added), package, of (a maker repository), tested: false and why, and a pin needs maker and ours`);
      return;
    }
    const same = r => norm(r?.name) === norm(d.package);
    if (pin && !held) {
      for (const [id, lock] of runtimeLocks) {
        const hits = lock.packages.filter(same);
        if (hits.length !== 1 || hits[0].version !== d.ours) bad(`deviations[${i}]: requirements[${id}] must carry ${d.package} ${d.ours} exactly once`);
      }
    }
    if (pin) {
      for (const [id, lock] of buildLocks) {
        for (const r of lock.packages.filter(same)) if (r.version !== d.ours) bad(`deviations[${i}]: buildRequirements[${id}] carries ${d.package} ${r.version}`);
      }
    }
    if (d.kind === 'left-out') {
      for (const [key, locks] of [['requirements', runtimeLocks], ['buildRequirements', buildLocks]]) {
        for (const [id, lock] of locks) if (lock.packages.some(same)) bad(`deviations[${i}]: ${d.package} is in ${key}[${id}]`);
      }
    }
    if (d.kind === 'added' && !held) {
      for (const [id, lock] of runtimeLocks) if (!lock.packages.some(same)) bad(`deviations[${i}]: requirements[${id}] does not carry ${d.package}`);
    }
    if (note !== null && !namesVersion(d.package, pin ? d.ours : undefined)) bad(`deviations[${i}]: fitNote must name ${d.package}${pin ? ' and ' + d.ours : ''}`);
  });
  const says = text => isText(text) && /changed by us/i.test(text) && /untested/i.test(text);
  if (entry.untested !== true || !says(entry.label) || !says(entry.fitNote)) bad('deviations need untested: true, and a label and fitNote saying "changed by us" and "untested"');
  const count = (COUNT_WORDS[p.deviations.length] ?? String(p.deviations.length)) + ' stated ways';
  if (note !== null && !note.includes(count)) bad(`deviations: fitNote must say "${count}"`);
}

function validatePython(entry, modality, report) {
  const bad = why => report('entry ' + entry.id + ': python ' + why);
  const p = entry.python, held = entry.status === 'held';
  const subset = (list, choices) => Array.isArray(list) && list.every(v => choices.includes(v)) && new Set(list).size === list.length;
  const digest = f => typeof f.sha256 === 'string' && HEX64.test(f.sha256) || held && !Object.hasOwn(f, 'sha256');
  const positive = n => Number.isFinite(n) && n > 0;
  const git = source => isObject(source) && typeof source.repo === 'string' && REPO_RE.test(source.repo) && HEX40.test(source.commit)
    && Array.isArray(source.files) && source.files.length > 0 && source.files.every(f => isObject(f) && sourcePath(f.path)
      && !isPickle(f.path) && Number.isSafeInteger(f.bytes) && f.bytes >= 0 && digest(f))
    && !archiveProblem(source.files.map(f => ({ name: f.path, type: 'file' })));
  const COPYLEFT_VALUES = ['file-level-copyleft', 'share-alike'];
  const licence = l => isObject(l) && isText(l.name) && ['yes', 'no', 'conditional', 'unclear'].includes(l.commercial)
    && (l.copyleft === undefined || COPYLEFT_VALUES.includes(l.copyleft))
    && typeof l.url === 'string' && /^https:\/\/\S+$/.test(l.url);
  if (!isObject(p)) return bad('block is required');
  if (modality !== '3d' || !sourcePath(entry.id) || entry.id.includes('/') || !Array.isArray(entry.makers)) bad('needs a safe 3D entry and its maker repositories');
  const requiresOk = typeof p.requires === 'string' && p.requires.split(',').every(part => PY_SPEC.test(part.trim()));
  if (!requiresOk) bad('requires must be an interpreter version specifier');
  if (p.torchMin !== null && !(typeof p.torchMin === 'string' && /^\d+(?:\.\d+)*$/.test(p.torchMin))) bad('torchMin must be a version or null');
  if (!subset(p.devices, ['cuda', 'mps', 'cpu']) || !p.devices.length) bad('devices must list supported devices');
  if (!positive(p.memory?.cudaGiB) || (p.memory?.macMinGiB !== undefined && !positive(p.memory.macMinGiB))
    || !URL.canParse(p.memory?.source) || new URL(p.memory.source).protocol !== 'https:') bad('memory needs a positive size and an https source');
  if (!['cuda', 'mps', 'cpu'].every(d => Number.isSafeInteger(p.environmentBytes?.[d]) && p.environmentBytes[d] > 0)) bad('environmentBytes needs a positive byte estimate per device');
  if (!git(p.code) || !licence(p.code?.licence)) bad('code needs a pinned repo, safe files and licence');
  // A build and its build lock are both present or both absent: an entry whose environment is only wheels has neither.
  const hasBuild = p.build !== undefined, hasBuildLocks = p.buildRequirements !== undefined;
  if (hasBuild !== hasBuildLocks) bad('build and buildRequirements must be both present or both absent');
  const b = p.build, source = b?.source;
  if (hasBuild) {
    if (!isText(b?.package) || !PIP_NAME.test(b.package) || !subset(b?.needs, ['c-compiler', 'cmake', 'cuda-toolkit']) || typeof b?.cudaOptional !== 'boolean'
      || !licence(b?.licence)) bad('build needs a package, tool list, cudaOptional and licence');
    // A CMake build finds PyTorch through find_package(Torch), which on a CUDA build of PyTorch needs the CUDA toolkit; it must
    // say so (cudaOptional or cuda-toolkit), so that the CUDA route asks for a matching toolkit.
    if (Array.isArray(b?.needs) && b.needs.includes('cmake') && !b.needs.includes('cuda-toolkit') && b.cudaOptional !== true) {
      bad('build that needs cmake must set cudaOptional: true or need cuda-toolkit (find_package(Torch) needs the CUDA toolkit on a CUDA build of PyTorch)');
    }
    if (source?.kind === 'sdist') {
      if (!PIP_NAME.test(b.package) || !PIP_VERSION.test(source.version) || source.filename !== b.package + '-' + source.version + '.tar.gz'
        || source.index !== 'https://pypi.org/simple' || !Number.isSafeInteger(source.bytes) || source.bytes <= 0 || !digest(source)) bad('sdist needs a pinned PyPI archive');
    } else if (source?.kind !== 'git' || !git(source)) {
      bad('build source needs a pinned git file list or PyPI sdist');
    } else {
      if (source.root !== undefined && (typeof source.root !== 'string' || !sourcePath(source.root))) bad('build source root must be a safe relative folder');
      const prefix = typeof source.root === 'string' && source.root ? source.root + '/' : '';
      if (!source.files.some(f => f.path === prefix + 'pyproject.toml' || f.path === prefix + 'setup.py')) bad('git build source needs a root pyproject.toml or setup.py');
    }
  } else if (p.fallback !== undefined && (!isText(p.fallback) || !sourcePath(p.fallback) || p.fallback.includes('/'))) {
    bad('fallback must be the id of another entry');
  }
  if (hasBuild && p.fallback !== undefined) bad('fallback is for an entry without a build; a build names its own (build.fallback)');
  for (const { licence: l } of entryLicences(entry)) {
    if (isObject(l) && l.copyleft !== undefined && !COPYLEFT_VALUES.includes(l.copyleft)) bad('copyleft must be file-level-copyleft or share-alike');
  }
  if (p.extraIndex !== undefined) bad('extraIndex is removed; set index on each lock');
  const validPkg = r => isObject(r) && typeof r.name === 'string' && PIP_NAME.test(r.name)
    && typeof r.version === 'string' && PIP_VERSION.test(r.version)
    && Array.isArray(r.sha256) && r.sha256.length > 0 && r.sha256.every(h => typeof h === 'string' && HEX64.test(h));
  for (const key of hasBuild || hasBuildLocks ? ['requirements', 'buildRequirements'] : ['requirements']) {
    const locks = p[key];
    if (Array.isArray(locks)) { bad(key + ' must be an object keyed by lock id, not a flat array'); continue; }
    if (!isObject(locks)) { bad(key + ' must be an object keyed by lock id'); continue; }
    if (!held && !Object.keys(locks).length) { bad(key + ' needs at least one lock before offering'); continue; }
    for (const [id, lock] of Object.entries(locks)) {
      const parsed = parseLockId(id);
      if (!parsed) { bad(`${key}[${id}] has an invalid lock id`); continue; }
      if (!isObject(lock)) { bad(`${key}[${id}] must be an object`); continue; }
      if (typeof lock.python !== 'string' || !/^\d+\.\d+$/.test(lock.python)) {
        bad(`${key}[${id}].python must be major.minor`);
      } else if (requiresOk && !interpreterFits(lock.python, p.requires)) {
        bad(`${key}[${id}].python (${lock.python}) does not satisfy requires (${p.requires})`);
      }
      const expectedSuffix = parsed.device.startsWith('cu') ? '/' + parsed.device : '/cpu';
      if (typeof lock.index !== 'string' || !TORCH_INDEX.test(lock.index) || !lock.index.endsWith(expectedSuffix)) {
        bad(`${key}[${id}].index must be a torch wheel index ending with ${expectedSuffix}`);
      }
      if (!Array.isArray(lock.packages) || (!held && !lock.packages.length) || !lock.packages.every(validPkg)) {
        bad(`${key}[${id}].packages needs hash-pinned packages`);
      }
    }
  }
  if (isObject(p.requirements) && isObject(p.buildRequirements)) {
    for (const id of Object.keys(p.requirements)) {
      const req = p.requirements[id], buildReq = p.buildRequirements[id];
      if (!Object.hasOwn(p.buildRequirements, id)) bad(`buildRequirements is missing lock ${id}`);
      else if (isObject(req) && isObject(buildReq) && (req.python !== buildReq.python || req.index !== buildReq.index)) {
        bad(`buildRequirements[${id}] python/index must match requirements[${id}]`);
      }
    }
    for (const id of Object.keys(p.buildRequirements)) {
      if (!Object.hasOwn(p.requirements, id)) bad(`buildRequirements has extra lock ${id} not in requirements`);
    }
  }
  validateDeviations(entry, held, bad);
  if (!['triposr', 'triposg', 'triposg-mc', 'sf3d'].includes(p.runner) || p.cutout !== 'birefnet') bad('runner or cutout is unknown');
  if (p.extraWeights !== undefined && (!isObject(p.extraWeights) || Object.entries(p.extraWeights).some(([k,v]) =>
    k !== 'openClip' || !sourcePath(v) || !Array.isArray(entry.packages) || !entry.packages.some(pkg => Array.isArray(pkg?.files) && pkg.files.some(f => f?.repo + '/' + f?.path === v))))) bad('extraWeights must name a listed local weight');
  if (!held && p.runner === 'sf3d' && !isText(p.extraWeights?.openClip)) bad('sf3d requires extraWeights.openClip before offering');
  if (Array.isArray(entry.packages)) {
    for (const pkg of entry.packages) {
      for (const f of Array.isArray(pkg?.files) ? pkg.files : []) {
        if (isObject(f) && isText(f.path) && isPythonPickle(f.path) && !isAllowedPickle(modality, entry, f)) {
          bad(`D26: ${f.path} is a pickle or binary file; pin safetensors instead`);
        }
      }
    }
  }
}

export function isHttpsUrl(value) {
  if (typeof value !== 'string' || !/^https:\/\/\S+$/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.host) && !url.username && !url.password;
  } catch { return false; }
}

function validateOfferForCompany(entry, python, bad) {
  for (const { repo, file, licence } of entryLicences(entry)) {
    if (!isObject(licence) || licence.offerForCompany === undefined) continue;
    const place = file ?? repo;
    if (licence.offerForCompany !== true) {
      bad(`entry ${entry.id}: offerForCompany on the licence of ${place} must be true when present`);
      continue;
    }
    if (licence.commercial !== 'no') {
      bad(`entry ${entry.id}: offerForCompany on the licence of ${place} is allowed only when commercial is "no"`);
    }
    if (!isText(entry.alternative)) {
      bad(`entry ${entry.id}: offerForCompany requires a static alternative label`);
    }
    if (python) {
      bad(`entry ${entry.id}: offerForCompany is not allowed on a Python runtime`);
    }
    if (!isHttpsUrl(licence.url)) {
      bad(`entry ${entry.id}: offerForCompany on the licence of ${place} requires an https url`);
    }
    if (!isText(licence.condition)) {
      bad(`entry ${entry.id}: offerForCompany on the licence of ${place} requires a non-empty condition`);
    }
  }
}

/** Refuse staged image slots and licence fields on other entries, whatever their option. */
function refuseStagedFields(entry, modality, bad) {
  if (entry.fit === 'comfy-stage') bad(`entry ${entry.id}: fit comfy-stage is only for ComfyUI image entries, ComfyUI sound entries or ComfyUI 3D entries`);
  if (entry.minComfyuiUnreleased !== undefined) bad(`entry ${entry.id}: minComfyuiUnreleased is only for ComfyUI comfy-stage entries`);
  if (entry.minComfyuiPatch !== undefined) bad(`entry ${entry.id}: minComfyuiPatch is only for ComfyUI comfy-stage entries`);
  const allowed = modality === 'image' ? 'ComfyUI image entries' : 'ComfyUI image entries or ComfyUI sound entries';
  if (Array.isArray(entry.packages) && entry.packages.some(p => Array.isArray(p?.files) && p.files.some(f => f?.slot === 'depth_model'))) {
    bad(`entry ${entry.id}: a depth_model file is for ComfyUI image comfy-stage entries only`);
  }
  if (entry.fileLicences !== undefined) bad(`entry ${entry.id}: fileLicences is only for ${allowed}`);
  for (const { repo, file, licence } of entryLicences(entry)) {
    if (!isObject(licence)) continue;
    const place = file ?? repo ?? entry.id;
    if (licence.needsAcceptance !== undefined) bad(`entry ${entry.id}: needsAcceptance on the licence of ${place} is only for ${allowed}`);
    if (licence.forbids !== undefined) bad(`entry ${entry.id}: forbids on the licence of ${place} is only for ${allowed}`);
  }
}

function validateEntryA(entry, runtimes, modality, bad) {
  const python = runtimes.get(entry.runtime)?.kind === 'python';
  if (python) validatePython(entry, modality, bad);
  else if (entry.python !== undefined) bad(`entry ${entry.id}: python needs a Python runtime`);
  if (!runtimes.has(entry.runtime)) bad(`entry ${entry.id}: unknown runtime`);
  if (!isText(entry.maker)) bad(`entry ${entry.id}: maker is missing`);
  if (!isObject(entry.licence) || !isText(entry.licence.name)) bad(`entry ${entry.id}: licence needs a name`);
  validateMakers(entry, bad);
  validateSameLicenceNames(entry, bad);
  for (const { repo, file, licence } of entryLicences(entry)) {
    if (isObject(licence) && licence.note !== undefined && !isText(licence.note)) bad(`entry ${entry.id}: the licence note of ${file ?? repo} must be non-empty text`);
  }
  validateOfferForCompany(entry, python, bad);
  const isRife = repo => typeof repo === 'string' && repo.toLowerCase() === FAST_MODE_EXCEPTION.repo.toLowerCase();
  const usesException = (Array.isArray(entry.makers) && entry.makers.some(isRife))
    || (Array.isArray(entry.packages) && entry.packages.some(p => Array.isArray(p?.files) && p.files.some(f => isRife(f?.repo))));
  if (usesException && (entry.fit !== 'mlx-peak' || entry.runtime !== 'fastmetal')) bad(`entry ${entry.id}: ${FAST_MODE_EXCEPTION.repo} is allowed only for the FastMetal fast mode`);
  if (entry.route !== undefined && !isSafeSegment(entry.route)) bad(`entry ${entry.id}: route must be a safe path segment`);
  if (entry.offerAlone !== undefined && (entry.offerAlone !== true || !isText(entry.alternative))) bad(`entry ${entry.id}: offerAlone must be true and needs an alternative label`);
  if (entry.untested !== undefined && entry.untested !== true) bad(`entry ${entry.id}: untested must be true when present`);
  if (entry.actedNote !== undefined && (!isText(entry.actedNote) || !entry.tasks?.includes('speech'))) bad(`entry ${entry.id}: actedNote must be non-empty text on a speech entry`);
  if (entry.actedFirst !== undefined && (entry.actedFirst !== true || !isText(entry.actedNote))) bad(`entry ${entry.id}: actedFirst must be true and needs an actedNote`);
  if (entry.needsSample !== undefined && (entry.needsSample !== true || !entry.tasks?.includes('speech'))) bad(`entry ${entry.id}: needsSample must be true on a speech entry`);
  if (entry.actedFirst !== undefined && entry.needsSample !== undefined) bad(`entry ${entry.id}: it cannot have both actedFirst and needsSample`);
  if (entry.markedWhileUntested !== undefined && entry.markedWhileUntested !== true) bad(`entry ${entry.id}: markedWhileUntested must be true when present`);
  else if (entry.markedWhileUntested === true && (entry.untested !== true || !isText(entry.fitNote))) bad(`entry ${entry.id}: markedWhileUntested requires untested: true and a fitNote`);
  if (entry.cpuPrefer !== undefined && !Object.hasOwn(RANK, entry.cpuPrefer)) bad(`entry ${entry.id}: cpuPrefer must be a known precision`);
  if (entry.offload !== undefined && typeof entry.offload !== 'boolean') bad(`entry ${entry.id}: offload must be true or false`);
  if (entry.goodFitOnly !== undefined && typeof entry.goodFitOnly !== 'boolean') bad(`entry ${entry.id}: goodFitOnly must be true or false`);
  const staged = ['image', 'sound', '3d'].includes(modality) && entry.runtime === 'comfyui';
  if (staged) validateComfyStage(entry, bad, modality);
  else {
    refuseStagedFields(entry, modality, bad);
    validateBestAt(entry, bad);
    validateVideoEntry(entry, bad);
  }
  validateMinComfyui(entry, entry.runtime === 'comfyui', `entry ${entry.id}`, bad);
  if (entry.status === 'held' && Array.isArray(entry.packages) && entry.packages.length === 0) return;
  if (!Array.isArray(entry.packages) || entry.packages.length === 0) { bad(`entry ${entry.id}: packages must be a non-empty list`); return; }
  for (const pkg of entry.packages) {
    if (!isObject(pkg) || !isText(pkg.id) || !isText(pkg.precision) || !Array.isArray(pkg.files) || pkg.files.length === 0) {
      bad(`entry ${entry.id}: a package needs id, precision and files`);
      continue;
    }
    if (pkg.heardNote !== undefined && !isText(pkg.heardNote)) bad(`entry ${entry.id}: the heardNote of package ${pkg.id} must be non-empty text`);
    for (const f of pkg.files) {
      if (!isObject(f) || !isText(f.repo) || !isText(f.revision) || !isText(f.path) || !isCount(f.bytes) || !(python && entry.status === 'held' && f.sha256 === undefined || isDigest(f.sha256))) {
        bad(`entry ${entry.id}: a file needs repo, revision, path, bytes and a sha256`);
      }
      if (isObject(f) && isText(f.path) && !safeRelative(f.path)) bad(`entry ${entry.id}: ${cleanLabel(f.path)} is not a plain relative path (forward slashes, no empty, . or .. segment, no leading dash)`);
      if (isObject(f) && String(f.path).split('/').some(seg => ALIAS_SEGMENT.test(seg))) bad(`entry ${entry.id}: ${f.path} has a segment ending in a dot or a space`);
      if (isObject(f) && isPickle(f.path) && !isAllowedPickle(modality, entry, f)) bad(`D26: ${f.path} of entry ${entry.id} is a pickle file; pin a GGUF or safetensors file instead`);
      if (!staged && isObject(f) && f.slot !== undefined && !SLOTS.includes(f.slot)) bad(`entry ${entry.id}: slot must be one of ${SLOTS.join(', ')}`);
      if (isObject(f) && f.slot === 'lora' && !['comfy-offload', 'comfy-stage'].includes(entry.fit)) bad(`entry ${entry.id}: ${f.path ?? 'file'}: a lora file is for comfy-offload and comfy-stage entries only`);
    }
    if (entry.offload === true && pkg.files.filter(f => f?.slot === 'diffusion_model').length !== 1) {
      bad(`entry ${entry.id}: offload needs exactly one diffusion_model file in package ${pkg.id}`);
    }
  }
}

/**
 * Where a file of an option A entry sits on disk, the one place that computes it. An entry with `makers` keeps each file under
 * its own repository folder (`<owner>/<name>/<path>`), so files of several repositories never collide; any other entry keeps
 * the plain `<path>`. `rel` is relative to media/models/<modality> with forward slashes (the manifest `target`), `abs` is the
 * file under `modelsDir`, and `localDir` is the folder `hf download --local-dir` gets. The 3d-texture exception file sits at its
 * repository root and goes to its ComfyUI folder (`diffusion_models/<path>`).
 */
export function fileTarget(modelsDir, entry, file) {
  const perRepo = Array.isArray(entry?.makers) && entry.makers.length > 0;
  const rel = perRepo ? `${file.repo}/${file.path}` : isTextureModelException(entry, file) ? `${TEXTURE_MODEL_EXCEPTION.folder}/${file.path}` : String(file.path);
  const localDir = perRepo ? path.join(modelsDir, ...String(file.repo).split('/'))
    : isTextureModelException(entry, file) ? path.join(modelsDir, TEXTURE_MODEL_EXCEPTION.folder) : modelsDir;
  return { rel, abs: path.join(modelsDir, ...rel.split('/')), localDir };
}

/**
 * The collision key of a target: each segment is normalised to NFC (macOS stores names decomposed), Windows drops a trailing dot or
 * space per segment, and Windows and macOS ignore case.
 */
export const targetKey = rel => rel.split('/').map(seg => seg.normalize('NFC').replace(/[. ]+$/, '')).join('/').toLowerCase();

/** Top folders no model file may use: the downloader's metadata and convert-stack's output and work folders. */
const RESERVED_ROOTS = new Set(['.cache', 'gguf', '.convert', '.python']);
/** Top names that are the manifest and convert-stack's record: no model file or folder may take them. */
const RESERVED_FILES = new Set(['manifest.json', 'converted.json', 'python-tier.json']);

/** The same file: repository, revision, path, size and SHA-256 (the digest in any case). */
const sameFile = (a, b) => a.repo === b.repo && a.revision === b.revision && a.path === b.path && a.bytes === b.bytes
  && String(a.sha256).toLowerCase() === String(b.sha256).toLowerCase();

/**
 * Two different files may not land on one target, in any entry and across every entry of the stack (a run fetches from one
 * stack). The same file referenced by several entries or packages (a shared text encoder) is not a collision.
 */
function validateTargets(stack, bad) {
  const seen = new Map();
  for (const entry of stack.entries) {
    if (!isObject(entry) || entry.option !== 'A' || !Array.isArray(entry.packages)) continue;
    for (const pkg of entry.packages) {
      if (!isObject(pkg) || !Array.isArray(pkg.files)) continue;
      for (const f of pkg.files) {
        if (!isObject(f) || !isText(f.repo) || !isText(f.path)) continue;
        const { rel } = fileTarget('', entry, f);
        const key = targetKey(rel);
        // The manifest sits at the modality root, `hf download` keeps its metadata in <local-dir>/.cache, and convert-stack writes
        // converted.json, gguf/ and .convert/ (at the modality root or inside a repository folder): no model file may land there.
        const own = targetKey(f.path);
        // The first segment decides, not the whole path: manifest.json/x or converted.json/x would make a folder where the file goes.
        const firsts = [key.split('/')[0], own.split('/')[0]];
        if (firsts.some(first => RESERVED_ROOTS.has(first) || RESERVED_FILES.has(first))) {
          bad(`entry ${entry.id}: ${f.path} lands on a reserved path (the manifest, converted.json, or the .cache, gguf or .convert folders)`);
          continue;
        }
        const first = seen.get(key);
        if (!first) { seen.set(key, { entry, pkg, file: f, rel }); continue; }
        if (sameFile(first.file, f)) continue;
        bad(`target collision: ${first.entry.id}/${first.pkg.id} ${first.file.repo}@${String(first.file.revision).slice(0, 12)} ${first.file.path} and ${entry.id}/${pkg.id} ${f.repo}@${String(f.revision).slice(0, 12)} ${f.path} are different files that land on the same target media/models/${stack.modality}/${rel}`);
      }
    }
  }
}

// ------------------------------------------------------------------------------------------------ fit rules

const LADDER = ['f16', 'q8_0', 'q6_k', 'q5_k_m', 'q4_k_m'];
const RANK = { f32: 0, f16: 0, bf16: 0, q8_0: 1, q6_k: 2, q5_k_m: 3, q5_0: 3, 'ud-q4_k_xl': 4, q4_k_m: 4, q4_k: 4, q4_0: 4 };
const VENDORS = [['nvidia', /nvidia|geforce|rtx|quadro|tesla/i], ['amd', /amd|radeon/i], ['intel', /intel|arc/i]];
export const GPU_BACKENDS = { nvidia: ['cuda', 'vulkan'], amd: ['rocm', 'vulkan'], intel: ['vulkan'] };

const normArch = a => ({ x64: 'x64', amd64: 'x64', x86_64: 'x64', arm64: 'arm64', aarch64: 'arm64' })[String(a).toLowerCase()] ?? String(a).toLowerCase();

const majorVersion = v => {
  const m = /^(\d+)/.exec(String(v ?? ''));
  return m ? Number(m[1]) : null;
};

function buildAllowedForDriver(build, driver) {
  if (build.minDriver === undefined) return true;
  const req = majorVersion(build.minDriver);
  const have = majorVersion(driver);
  return req !== null && have !== null && have >= req;
}

/** Shared install step wording for ComfyUI core (unpinned exception `comfyui-core`). */
export const COMFY_INSTALL_STEP = 'Install the current ComfyUI release from Comfy-Org/ComfyUI (GPL-3.0).';

/** Platform-aware ComfyUI install step text. */
export function comfyInstallText(machine) {
  return machine?.family === 'windows'
    ? `${COMFY_INSTALL_STEP} On Windows the Desktop build is that release.`
    : COMFY_INSTALL_STEP;
}

/** One shared rule for whether ComfyUI is installed on a system-specs sheet. */
export function hasComfyui(sheet) {
  return sheet?.comfyui?.status === 'found'
    || (Array.isArray(sheet?.tools) && sheet.tools.some(t => typeof t?.name === 'string' && t.name.toLowerCase() === 'comfyui' && t.status === 'present'));
}

/** Installed ComfyUI version string from a sheet (`sheet.comfyui.version`, else a present `comfyui` tool's version), or null. */
export function comfyuiVersion(sheet) {
  if (!hasComfyui(sheet)) return null;
  if (sheet?.comfyui?.status === 'found' && isText(sheet.comfyui.version)) return sheet.comfyui.version.trim();
  const tool = Array.isArray(sheet?.tools)
    ? sheet.tools.find(t => typeof t?.name === 'string' && t.name.toLowerCase() === 'comfyui' && t.status === 'present')
    : null;
  return isText(tool?.version) ? tool.version.trim() : null;
}

/** Whether a numeric dotted version string satisfies a `>=X.Y.Z` floor (empty floor always passes). */
export function meetsVersionFloor(version, floor) {
  if (!isText(floor)) return true;
  if (!isText(version)) return false;
  const trimmed = version.trim();
  if (!/^\d+(?:\.\d+)*$/.test(trimmed)) return false;
  const req = floor.replace(/^>=/, '').split('.').map(Number);
  const have = trimmed.split('.').map(Number);
  if (req.some(Number.isNaN) || have.some(Number.isNaN)) return false;
  for (let i = 0; i < Math.max(req.length, have.length); i += 1) {
    const delta = (have[i] ?? 0) - (req[i] ?? 0);
    if (delta !== 0) return delta > 0;
  }
  return true;
}

/**
 * Whether the ComfyUI found meets an entry's floor: by its version, or, for an entry whose support is in no release yet,
 * by the word (--comfyui-patch) that this ComfyUI is a development build that includes the pull request the entry names.
 */
export function comfyuiFloorMet(machine, entry) {
  if (!machine?.comfyui) return false;
  if (meetsVersionFloor(machine.comfyuiVersion, entry.minComfyui)) return true;
  const pr = entry.minComfyuiUnreleased === true ? entry.minComfyuiPatch?.pr : undefined;
  return Boolean(pr && Array.isArray(machine.comfyuiPatches) && machine.comfyuiPatches.includes(pr));
}

/** The --comfyui-patch value: ComfyUI pull request numbers, comma separated, an optional # before each. */
export function parseComfyuiPatches(value) {
  if (value === undefined) return { patches: [] };
  const patches = String(value).split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean);
  if (!patches.length || patches.some(p => !/^[1-9]\d{0,6}$/.test(p))) return { error: '--comfyui-patch takes ComfyUI pull request numbers, such as 18397' };
  return { patches: [...new Set(patches)] };
}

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
  const gpuList = apple ? [] : candidates;
  const gpu = gpuList.find(g => GPU_BACKENDS[g.vendor].some(b => sheet.gpuBackends[b] === 'present'))
    ?? gpuList[0] ?? null;
  const machineClass = apple ? 'apple-silicon'
    : gpu?.vendor === 'nvidia' ? `nvidia-${gpu.vramGiB}gb`
      : gpu?.vendor === 'amd' ? 'amd'
        : gpu?.vendor === 'intel' ? 'intel-gpu' : 'cpu-only';
  const tool = name => sheet.tools.find(t => t.name === name)?.status ?? 'not determined';
  return {
    family, arch, apple, gpu, gpus: gpuList, machineClass,
    comfyui: hasComfyui(sheet), comfyuiVersion: comfyuiVersion(sheet),
    memoryGiB: sheet.memoryGiB, freeMemoryGiB: sheet.freeMemoryGiB, freeDiskGiB: sheet.freeDiskGiB,
    backends: sheet.gpuBackends, uv: tool('uv'),
    python: sheet.tools.find(t => t.name === 'python' && t.status === 'present')?.version ?? null,
    compiler: tool('c compiler'), cmake: tool('cmake'),
    // A dedicated NVIDIA card whose memory the sheet could not read is dropped from `gpus`; the ComfyUI fit says "unknown" for it.
    nvidiaVramUnknown: !apple && gpus.some(g => g.kind === 'dedicated' && !Number.isFinite(g.vramGiB) && VENDORS[0][1].test(g.name)),
  };
}

const COMFYUI_GPU_BACKENDS = { nvidia: 'cuda', amd: 'rocm' };

/**
 * The first fitting ComfyUI variant from each source, for one task. Catalog order is the preference order. Helpers with a `promptNote`
 * (cut out what the user names) or `alternative` (personal-only alternative) never join the picks of the plain task: they are returned
 * only when explicitly requested via `{ prompt: true }` or `{ alternative: true }`.
 */
export function fitComfyHelpers(helpers, sheet, task, { prompt = false, alternative = false } = {}) {
  const machine = deriveMachine(sheet);
  if (!Number.isFinite(machine.memoryGiB)) return [];
  const gpu = machine.gpus.find(g => machine.backends[COMFYUI_GPU_BACKENDS[g.vendor]] === 'present');
  const cuda = machine.backends.cuda === 'present' ? machine.gpus.find(g => g.vendor === 'nvidia') : null;
  const availableGiB = machine.apple ? 0.65 * machine.memoryGiB : (gpu?.vramGiB ?? 0);
  const fitting = [];
  for (const helper of helpers) {
    // A pick names one helper per source. Alternatives are fitted per helper: each has its own line, acceptance and floor.
    if (helper.status !== 'candidate' || helper.lane !== 'comfyui' || helper.task !== task
      || Boolean(helper.promptNote) !== prompt || Boolean(helper.alternative) !== alternative
      || (!alternative && fitting.some(h => h.source === helper.source))) continue;
    const available = helper.minCudaGiB === undefined ? availableGiB : (cuda?.vramGiB ?? 0);
    if (available < Math.max(memoryNeedGiB(helper), helper.minCudaGiB ?? 0)) continue;
    if (packageBytes(helper) * 1.2 / GIB > (machine.freeDiskGiB ?? Infinity)) continue;
    fitting.push(helper);
  }
  return fitting;
}

/** SeedVR2 on stable-diffusion.cpp uses the matching pinned build and the image memory and disk heuristics. */
export function fitStableDiffusionHelpers(helpers, sheet, runtime) {
  const machine = deriveMachine(sheet);
  if (!Number.isFinite(machine.memoryGiB) || machine.family === 'macos') return [];
  const options = deviceOptions(machine, runtime).filter(option => option.backend !== 'metal' && option.backend !== 'cpu');
  for (const gpu of machine.gpus) {
    for (const backend of GPU_BACKENDS[gpu.vendor]) {
      if (backend === 'cpu' || backend === 'metal' || machine.backends[backend] !== 'present') continue;
      const build = buildFor(runtime, machine, backend, gpu.driver);
      if (build && !options.some(option => option.build === build && option.availableGiB === gpu.vramGiB)) {
        options.push({ device: backend, backend, build, availableGiB: gpu.vramGiB });
      }
    }
  }
  const fitting = [];
  for (const helper of helpers) {
    if (helper.status !== 'candidate' || helper.lane !== 'stable-diffusion-cpp') continue;
    const option = options.find(option => memoryNeedGiB(helper) <= option.availableGiB &&
      (!Number.isFinite(machine.freeDiskGiB) ||
        (packageBytes(helper) * 1.2 + buildBytes(option.build)) / GIB <= machine.freeDiskGiB));
    if (option) fitting.push({ ...helper, buildBackend: option.backend });
  }
  return fitting;
}

const buildFor = (runtime, machine, backend, driver = null) =>
  runtime.builds.find(b => b.os === machine.family && b.arch === machine.arch && b.backend === backend && buildAllowedForDriver(b, driver)) ?? null;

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
    return list;
  }
  if (machine.family === 'macos' && machine.arch === 'x64') {
    const metalBuild = buildFor(runtime, machine, 'metal');
    if (metalBuild) {
      if (machine.backends.metal === 'present') {
        for (const g of machine.gpus) {
          if (buildAllowedForDriver(metalBuild, g.driver)) {
            list.push({ device: 'metal', backend: 'metal', build: metalBuild, availableGiB: g.vramGiB });
            break;
          }
        }
      }
      list.push({ device: 'cpu', backend: 'metal', build: metalBuild, availableGiB: Math.max(0, machine.memoryGiB - 4) });
      return list;
    }
    cpu();
    return list;
  }
  for (const g of machine.gpus) {
    let picked = false;
    for (const backend of GPU_BACKENDS[g.vendor]) {
      const build = buildFor(runtime, machine, backend, g.driver);
      if (machine.backends[backend] === 'present' && build) {
        list.push({ device: backend, backend, build, availableGiB: g.vramGiB });
        picked = true;
        break;
      }
    }
    if (picked) break;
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
  if (device === 'cpu' && entry.cpuPrefer !== undefined && Object.hasOwn(RANK, entry.cpuPrefer)) {
    // Image models: on a processor the preferred rung (Q4) comes first; the higher rungs stay as a last resort.
    const from = RANK[entry.cpuPrefer];
    return [...list.filter(p => RANK[p.precision] >= from), ...list.filter(p => RANK[p.precision] < from)];
  }
  if (device === 'cpu') {
    const top = list.filter(p => RANK[p.precision] === 0);
    return [...list.filter(p => RANK[p.precision] !== 0), ...top];
  }
  return list;
}

/** Whether a package rung may be fetched at all (D26: never below Q4; f32 only where the entry has nothing else). */
export const isAllowedPrecision = (entry, pkg) => (entry.fit === 'comfy-stage' && ['int8', 'int8_convrot', 'fp16', 'bf16'].includes(pkg.precision))
  // A sound checkpoint published only in fp32 (Stable Audio 3 Medium): taken only when the entry has no smaller package.
  || (entry.fit === 'comfy-stage' && pkg.precision === 'fp32' && Array.isArray(pkg.files) && pkg.files.some(f => f?.slot === 'checkpoint' && f.precision === 'fp32')
    && !entry.packages.some(p => p.precision !== 'fp32'))
  || (entry.fit === 'comfy-int8' && pkg.precision === 'int8-convrot')
  // comfy-offload takes int8-convrot only when the package says so AND its diffusion_model file is an int8_convrot file (Wan's f16 package cannot claim it).
  || (entry.fit === 'comfy-offload' && pkg.precision === 'int8-convrot' && Array.isArray(pkg.files)
    && pkg.files.some(f => f?.slot === 'diffusion_model' && typeof f.path === 'string' && f.path.toLowerCase().includes('int8_convrot')))
  || (entry.fit === 'mlx-peak' && pkg.precision === 'mlx-qad')
  || (entry.fit !== 'comfy-stage' && Object.hasOwn(RANK, pkg.precision))
  && (pkg.precision !== 'f32' || !entry.packages.some(p => p.precision !== 'f32' && Object.hasOwn(RANK, p.precision)));

export const OS_FAMILIES = Object.freeze(['windows', 'linux', 'macos']);
export const alternativeRefusal = entry => `${entry.label} is another way to run option A, and the user has not chosen it; ask the follow-up question after the pick and record the answer; the route to record is the one triage.mjs options prints: askRoute after the user's choice, or routeAlone when the way is offered alone as part of the user's pick of option A`;

/**
 * Return a copy of `stack` where each entry whose id is in `ids` gets `alternative` from `alternativeOn[family]`.
 * Returns `stack` itself when `ids` is empty or no entry changes, and never mutates the input.
 */
export function withAlternativeOn(stack, family, ids) {
  if (!isObject(stack) || !Array.isArray(stack.entries) || !OS_FAMILIES.includes(family)) return stack;
  const idSet = ids instanceof Set ? ids : new Set(ids ?? []);
  if (idSet.size === 0) return stack;
  let changed = false;
  const entries = stack.entries.map(entry => {
    if (!isObject(entry) || !idSet.has(entry.id) || !isObject(entry.alternativeOn) || !Object.hasOwn(entry.alternativeOn, family)) return entry;
    changed = true;
    return { ...entry, alternative: entry.alternativeOn[family] };
  });
  return changed ? { ...stack, entries } : stack;
}

/** The route id of an option A entry: `entry.route`, else its runtime id (old records stay valid). */
export const entryRoute = entry => entry.route ?? entry.runtime;

/**
 * The runtimes option A tries on this machine, best first, from the stack's `routeOrder` (null when the stack has none).
 * An item with `when: "apple-silicon"` applies only when `machine.apple`, one with `when: "comfyui-found"` only when
 * `machine.comfyui`, one with `when: "comfyui-preferred"` when `machine.comfyuiPreferred` (or `machine.comfyui`); an item
 * without `when` always applies.
 */
export function routeOrder(stack, machine) {
  if (!Array.isArray(stack?.routeOrder)) return null;
  return stack.routeOrder.filter(item => (
    item.when === 'apple-silicon' ? Boolean(machine?.apple)
      : item.when === 'comfyui-found' ? Boolean(machine?.comfyui)
        : item.when === 'comfyui-preferred' ? Boolean(machine?.comfyuiPreferred ?? machine?.comfyui)
          : item.when === undefined
  ));
}

/**
 * The option A entries that are a recorded second way on this machine, as a Map of entry id -> label.
 */
export function routeAlternatives(stack, machine, needs, fits) {
  const out = new Map();
  const active = stack.entries.filter(e => e.option === 'A' && e.status !== 'held');
  for (const e of active) {
    // An entry that never asks to install ComfyUI is a route only where the ComfyUI found already meets its floor: the route record carries no update step.
    if (e.installWhen === 'never' && (!machine?.comfyui || !meetsVersionFloor(machine.comfyuiVersion, e.minComfyui))) continue;
    if (isText(e.alternative)) out.set(e.id, e.alternative);
  }
  const order = routeOrder(stack, machine);
  if (!order) return out;
  const rank = new Map(order.map((item, i) => [item.runtime, i]));
  const primary = active.filter(e => !e.alternative);
  const fitCache = new Map();
  const doesFit = e => {
    if (!fitCache.has(e.id)) fitCache.set(e.id, Boolean(fits(e)));
    return fitCache.get(e.id);
  };
  const runtimeFitsNeed = (rtId, need) => primary.some(p => p.runtime === rtId && p.tasks.includes(need) && doesFit(p));
  for (const e of primary) {
    const eIdx = rank.get(e.runtime);
    if (eIdx === undefined || eIdx === 0) continue;
    const labels = (machine?.comfyuiInstallAlternative && isObject(order[eIdx].alternativeLabelsWhenInstall))
      ? { ...(order[eIdx].alternativeLabels ?? {}), ...order[eIdx].alternativeLabelsWhenInstall }
      : order[eIdx].alternativeLabels;
    if (!isObject(labels)) continue;
    const earlier = order.slice(0, eIdx);
    if (needs !== null) {
      const served = needs.filter(n => e.tasks.includes(n));
      if (served.length === 0) continue;
      const covered = earlier.some(r => served.every(n => runtimeFitsNeed(r.runtime, n)));
      if (!covered) continue;
      const hit = served.find(n => isText(labels[n]));
      if (hit) out.set(e.id, labels[hit]);
    } else {
      const matched = e.tasks.filter(n => earlier.some(r => runtimeFitsNeed(r.runtime, n)));
      const hit = matched.find(n => isText(labels[n]));
      if (hit) out.set(e.id, labels[hit]);
    }
  }
  return out;
}

const GPU_DEVICES = ['cuda', 'rocm', 'vulkan'];

/**
 * The split fit of D-image: with `offload` on a graphics card, the card holds the diffusion model x 1.25 + 1 GiB and system memory
 * (total minus 4 GiB) holds the other files x 1.25. Returns the card need in GiB, or null when the split does not fit or does not apply.
 */
export function offloadNeedGiB(machine, entry, pkg, device, availableGiB) {
  if (entry.offload !== true || !GPU_DEVICES.includes(device)) return null;
  const diffusion = pkg.files.filter(f => f.slot === 'diffusion_model');
  if (diffusion.length !== 1) return null;
  const cardNeed = (diffusion[0].bytes / GIB) * 1.25 + 1;
  const restNeed = ((packageBytes(pkg) - diffusion[0].bytes) / GIB) * 1.25;
  if (cardNeed > availableGiB || restNeed > Math.max(0, machine.memoryGiB - 4)) return null;
  return cardNeed;
}

/** Total bytes of a package. */
export const packageBytes = pkg => pkg.files.reduce((sum, f) => sum + f.bytes, 0);
/** The identity of a model file: two packages that name the same repo, revision and path hold one file. */
export const fileKey = f => `${f.repo}@${f.revision}/${f.path}`;
/** Bytes of a package's files that `filesCounted` (a set of `fileKey`s of earlier picks) does not hold yet; a shared file counts once. */
export const newFileBytes = (pkg, filesCounted) => {
  const seen = new Set();
  return pkg.files.reduce((sum, f) => {
    const k = fileKey(f);
    if (filesCounted.has(k) || seen.has(k)) return sum;
    seen.add(k);
    return sum + f.bytes;
  }, 0);
};
/** Memory needed in GiB for a package: size x 1.25 + 1. */
export const memoryNeedGiB = pkg => (packageBytes(pkg) / GIB) * 1.25 + 1;

/** Setup minutes: ceil of the download time at 100 Mbit/s plus the runtime's own setup minutes. */
export function setupMinutes(downloadBytes, runtimeMinutes) {
  return Math.ceil(((downloadBytes / 1e9) * 8 * 1000) / 100 / 60) + runtimeMinutes;
}

/** Fit of one package: the first device that holds it in memory and on disk, respecting the D26 precision floor. */
export function fitPackage(machine, runtime, entry, pkg) {
  const needGiB = memoryNeedGiB(pkg);
  if (!Number.isFinite(machine.memoryGiB)) return { device: null, availableGiB: null, needGiB, verdict: 'unknown', reason: 'memory unknown', build: null };
  const f32Only = !entry.packages.some(p => p.precision !== 'f32' && Object.hasOwn(RANK, p.precision));
  if (!Object.hasOwn(RANK, pkg.precision) || (pkg.precision === 'f32' && !f32Only)) {
    return { device: null, availableGiB: null, needGiB, verdict: 'no-fit', reason: 'precision', build: null };
  }
  const options = deviceOptions(machine, runtime);
  if (options.length === 0) return { device: null, availableGiB: null, needGiB, verdict: 'no-fit', reason: 'no runtime build', build: null };
  let diskBlocked = false;
  for (const o of options) {
    const split = needGiB > o.availableGiB ? offloadNeedGiB(machine, entry, pkg, o.device, o.availableGiB) : null;
    if (needGiB > o.availableGiB && split === null) continue;
    const diskNeedBytes = packageBytes(pkg) * 1.2 + buildBytes(o.build);
    if (Number.isFinite(machine.freeDiskGiB) && diskNeedBytes / GIB > machine.freeDiskGiB) {
      diskBlocked = true;
      continue;
    }
    if (split !== null) return { device: o.device, availableGiB: o.availableGiB, needGiB: split, verdict: 'fits-offload', reason: null, build: o.build };
    return { device: o.device, availableGiB: o.availableGiB, needGiB, verdict: o.device === 'cpu' ? 'fits-slow' : 'fits', reason: null, build: o.build };
  }
  return {
    device: diskBlocked ? null : options[0].device,
    availableGiB: diskBlocked ? null : options[0].availableGiB,
    needGiB,
    verdict: 'no-fit',
    reason: diskBlocked ? 'disk' : 'memory',
    build: null,
  };
}

/**
 * Pick the package for one entry on a machine: devices best first, rungs highest first, free disk checked on the way.
 * `usedDiskBytes` is what earlier picks already take, `buildsCounted` the runtime builds already counted and `filesCounted` the
 * `fileKey`s of the model files already counted (a file two picks share counts once).
 */
export function pickEntry(machine, runtime, entry, { usedDiskBytes = 0, buildsCounted = new Set(), filesCounted = new Set() } = {}) {
  if (!Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  const options = deviceOptions(machine, runtime);
  if (options.length === 0) return { verdict: 'no-fit', reason: 'no runtime build', notes: [] };
  let diskBlocked = false;
  for (const o of options) {
    const tries = orderedPackages(entry, o.device).map(pkg => ({ pkg, split: false }));
    if (entry.offload === true && GPU_DEVICES.includes(o.device)) tries.push(...orderedPackages(entry, o.device).map(pkg => ({ pkg, split: true })));
    for (const { pkg, split } of tries) {
      const needGiB = split ? offloadNeedGiB(machine, entry, pkg, o.device, o.availableGiB) : memoryNeedGiB(pkg);
      if (needGiB === null || needGiB > o.availableGiB) continue;
      const bytes = packageBytes(pkg);
      const addedBuildBytes = buildsCounted.has(o.build.asset) ? 0 : buildBytes(o.build);
      const addedFileBytes = newFileBytes(pkg, filesCounted);
      const diskNeedBytes = addedFileBytes * 1.2 + addedBuildBytes;
      if (Number.isFinite(machine.freeDiskGiB) && (usedDiskBytes + diskNeedBytes) / GIB > machine.freeDiskGiB) { diskBlocked = true; continue; }
      const notes = [];
      if (Number.isFinite(machine.freeMemoryGiB) && machine.freeMemoryGiB < needGiB) notes.push('close other programs first');
      if (!Number.isFinite(machine.freeDiskGiB)) notes.push('free disk unknown');
      return {
        addedFileBytes, verdict: split ? 'fits-offload' : o.device === 'cpu' ? 'fits-slow' : 'fits', reason: null, pkg, device: o.device, build: o.build,
        needGiB, availableGiB: o.availableGiB, downloadBytes: bytes, buildBytes: addedBuildBytes, diskNeedBytes, notes,
      };
    }
  }
  return { verdict: 'no-fit', reason: diskBlocked ? 'disk' : 'memory', notes: [] };
}

// ------------------------------------------------------------------------------------------------ addendum overlay

const validVersion = v => v === null || (typeof v === 'string' && v.length <= 32 && /^\d+(\.\d+){0,3}$/.test(v));
const validTimestamp = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v) && Number.isFinite(Date.parse(v));
const isClean = v => typeof v === 'string' && v !== '' && v === cleanText(v);

function validAddendumField(name, value) {
  if (name === 'freeMemoryGiB') return Number.isInteger(value) && value >= 1 && value <= (1 << 20);
  if (name === 'unifiedMemory') return typeof value === 'boolean';
  if (name === 'cpu.flags') {
    if (!Array.isArray(value) || value.length > CPU_FLAGS.length) return false;
    const canonical = CPU_FLAGS.filter(flag => value.includes(flag));
    return value.length === canonical.length && canonical.every((flag, i) => value[i] === flag);
  }
  if (name.startsWith('gpuBackends.')) return ['present', 'absent', 'not applicable'].includes(value);
  if (name.startsWith('tools.')) {
    return sameKeys(value, ['status', 'version']) && ['present', 'absent'].includes(value.status)
      && (value.status === 'present' ? validVersion(value.version) : value.version === null);
  }
  if (name === 'comfyui') {
    if (!sameKeys(value, ['status', 'via', 'version'])) return false;
    if (value.status === 'not found') return value.via === null && value.version === null;
    return value.status === 'found' && ['folder', 'desktop app', 'comfy-cli'].includes(value.via)
      && (value.version === null || (value.via === 'folder' && validVersion(value.version)));
  }
  if (name === 'gpus') {
    return Array.isArray(value) && value.length >= 1 && value.length <= 4
      && value.every(g => sameKeys(g, ['name', 'vramGiB', 'kind', 'driver']) && isClean(g.name)
        && (g.vramGiB === null || (Number.isInteger(g.vramGiB) && g.vramGiB >= 1 && g.vramGiB <= 4096))
        && ['dedicated', 'integrated', 'not determined'].includes(g.kind) && validVersion(g.driver))
      && !(value.length === 1 && value[0].name === 'not determined' && value[0].vramGiB === null && value[0].kind === 'not determined' && value[0].driver === null);
  }
  return false;
}

/** Read a `system-specs-addendum/1` file safely and overlay only fields the sheet holds as unknown. */
export function loadAndOverlayAddendum(deps, sheet, input) {
  const cwd = path.resolve(deps.cwd());
  const file = path.resolve(cwd, input);
  if (file === cwd || !isInside(cwd, file) || !isInside(nearestRealpath(deps, cwd), nearestRealpath(deps, path.dirname(file)))) {
    return { error: 'the --addendum file must stay inside the current folder' };
  }
  let st = null;
  try { st = deps.lstat(file); } catch { return { error: 'the --addendum file is missing' }; }
  if (st.isSymbolicLink()) return { error: 'the --addendum file is a link; links are not followed' };
  if (!st.isFile()) return { error: 'the --addendum input must be a regular file' };
  if (st.size > ADDENDUM_MAX_BYTES) return { error: 'the --addendum file exceeds 64 KB' };
  const text = deps.readText(file);
  if (text === null || text === undefined) return { error: 'could not read the --addendum file' };
  if (Buffer.byteLength(text, 'utf8') > ADDENDUM_MAX_BYTES) return { error: 'the --addendum file exceeds 64 KB' };
  let value;
  try { value = parseJson(text); } catch { return { error: 'the --addendum file is not valid JSON' }; }
  if (!sameKeys(value, ['format', 'by', 'measuredAt', 'fields']) || value.format !== 'system-specs-addendum/1') {
    return { error: 'the --addendum format must be system-specs-addendum/1 with by, measuredAt and fields' };
  }
  if (!isClean(value.by) || value.by.length > 60) return { error: 'invalid --addendum by' };
  if (!validTimestamp(value.measuredAt)) return { error: 'invalid --addendum measuredAt' };
  const entries = isObject(value.fields) ? Object.entries(value.fields) : [];
  if (entries.length < 1 || entries.length > 20) return { error: 'the --addendum fields must hold 1 to 20 entries' };
  const toolNames = new Set(PROBES.map(p => p.name));
  for (const [name, field] of entries) {
    if (!ADDENDUM_FIELDS.includes(name) || (name.startsWith('tools.') && !toolNames.has(name.slice('tools.'.length)))) {
      return { error: `unknown --addendum field "${cleanLabel(name)}"` };
    }
    if (!validAddendumField(name, field)) return { error: `invalid --addendum value for ${cleanLabel(name)}` };
  }
  const merged = structuredClone(sheet);
  const overlaid = [];
  for (const field of ADDENDUM_FIELDS) {
    if (!Object.hasOwn(value.fields, field)) continue;
    const [group, name] = field.split('.');
    if (group === 'tools') {
      const idx = merged.tools.findIndex(t => t.name === name);
      if (idx !== -1 && merged.tools[idx].status === 'not determined') {
        merged.tools[idx] = { name, ...value.fields[field] };
        overlaid.push(field);
      }
    } else if (name) {
      const cur = merged[group][name];
      if (cur === null || cur === 'not determined') {
        merged[group][name] = value.fields[field];
        overlaid.push(field);
      }
    } else if (group === 'gpus') {
      if (merged.gpus.length === 1 && merged.gpus[0].name === 'not determined') {
        merged.gpus = value.fields[field];
        overlaid.push(field);
      }
    } else if (group === 'comfyui') {
      if (merged.comfyui?.status === 'not determined') {
        merged.comfyui = value.fields[field];
        overlaid.push(field);
      }
    } else if (merged[group] === null || merged[group] === 'not determined') {
      merged[group] = value.fields[field];
      overlaid.push(field);
    }
  }
  return { sheet: merged, overlaid };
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
    readLink: file => safely(() => fs.readlinkSync(file)),
    listArchive: file => listArchive(file),
    isFile: file => safely(() => fs.statSync(file).isFile()) === true,
    isDir: dir => safely(() => fs.statSync(dir).isDirectory()) === true,
    isExecutable: file => safely(() => { fs.accessSync(file, fs.constants.X_OK); return true; }) === true,
  };
}

// ------------------------------------------------------------------------------------------------ archive listing

/**
 * Why one archive member could write outside the build folder, or null when its path is plain and relative. Backslashes are
 * refused; `.` segments are harmless; a trailing dot or space is a Windows alias and is refused.
 */
export function memberProblem(member) {
  const name = String(member?.name ?? '');
  if (!['file', 'dir', 'symbolic link', 'hard link'].includes(member?.type)) return `${cleanLabel(name)} is a ${member?.type ?? 'member of unknown type'}`;
  if (name === '' || /[\x00-\x1f]/.test(name)) return 'a member has an empty or unreadable name';
  if (name.includes('\\')) return `${cleanLabel(name)} contains a backslash, which some Windows zip tools write; tell the lead so the stack can pin a build without it, and pick another option meanwhile`;
  const p = name;
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) return `${cleanLabel(name)} is an absolute path`;
  const segs = p.split('/').filter((s, i, all) => !(s === '' && i === all.length - 1));
  if (segs.some(s => s === '..')) return `${cleanLabel(name)} climbs out of the folder`;
  if (segs.some(s => s === '')) return `${cleanLabel(name)} has an empty segment`;
  if (segs.some(s => s !== '.' && /[. ]$/.test(s))) return `${cleanLabel(name)} has a segment Windows would rename`;
  if (member.type !== 'dir' && memberSegments(name).length === 0) return `${cleanLabel(name)} names the folder itself`;
  return null;
}

/** A member path as plain segments ("./a//b/" -> ["a", "b"]). */
const memberSegments = name => String(name).replace(/\\/g, '/').split('/').filter(s => s !== '' && s !== '.');
/** Folded paths detect name collisions only; actual link resolution uses exact spellings. */
const foldKey = segs => segs.join('/').normalize('NFC').toLowerCase();

/**
 * The first unsafe member of a listing, as a sentence, or null. Plain files and folders pass the path rules of memberProblem.
 * A link passes only when it cannot make anything land outside the build folder:
 * - a symbolic link has a relative target with no backslash, no control character and no Windows alias, that stays inside the
 *   folder once every link on its way is followed (a chain of links is fine, a cycle is not);
 * - no member is written through a symbolic link;
 * - a hard link names a regular file listed before it, spelled exactly (case included);
 * - no two members land on one destination (compared without case, after NFC normalisation); a folder listed twice, spelled alike, is harmless.
 * Library links such as libggml.so -> libggml.so.0 therefore pass, and a link out of the folder refuses the whole archive.
 * `existingLinks` contains paths already on disk (`{ name, target? }`, with targets relative to each link's parent); these detect
 * target spelling aliases and known links join the graph, so an existing escape route refuses the archive.
 */
export function archiveProblem(members, existingLinks = []) {
  if (!Array.isArray(members)) return 'the archive could not be listed';
  const files = new Set();
  const placed = new Map();
  const symlinks = [];
  const knownNamesByFold = new Map();
  const collisionNamesByFold = new Map();
  const registerName = (segs, display) => {
    for (let i = 1; i <= segs.length; i += 1) {
      const exact = segs.slice(0, i).join('/');
      const folded = foldKey(segs.slice(0, i));
      const earlier = collisionNamesByFold.get(folded);
      if (earlier && earlier !== exact) return `${cleanLabel(display)} collides with ${cleanLabel(earlier)} by spelling`;
      collisionNamesByFold.set(folded, exact);
      if (!knownNamesByFold.has(folded)) knownNamesByFold.set(folded, new Set());
      knownNamesByFold.get(folded).add(exact);
    }
    return null;
  };
  const rememberName = segs => {
    for (let i = 1; i <= segs.length; i += 1) {
      const exact = segs.slice(0, i).join('/');
      const folded = foldKey(segs.slice(0, i));
      if (!knownNamesByFold.has(folded)) knownNamesByFold.set(folded, new Set());
      knownNamesByFold.get(folded).add(exact);
    }
  };
  for (const m of members) {
    const problem = memberProblem(m);
    if (problem) return problem;
    const segs = memberSegments(m.name);
    const exact = segs.join('/');
    const slot = foldKey(segs);
    const alias = registerName(segs, m.name);
    if (alias) return alias;
    const before = placed.get(slot);
    if (before && !(before.type === 'dir' && m.type === 'dir' && before.exact === exact)) return `${cleanLabel(m.name)} lands on the same place as an earlier member`;
    placed.set(slot, { type: m.type, exact });
    if (m.type === 'file') files.add(exact);
    if (m.type !== 'symbolic link' && m.type !== 'hard link') continue;
    const target = String(m.linkname ?? '');
    if (!target || target.startsWith('/') || /^[A-Za-z]:/.test(target) || /[\\\x00-\x1f]/.test(target)) {
      return `${cleanLabel(m.name)} is a link to an absolute, empty or unreadable target`;
    }
    const parts = target.split('/').filter(s => s !== '' && s !== '.');
    if (parts.some(s => s !== '..' && /[. ]$/.test(s))) return `${cleanLabel(m.name)} is a link to a name Windows would rename`;
    if (m.type === 'hard link') {
      if (!files.has(parts.join('/'))) return `${cleanLabel(m.name)} is a hard link to a file not listed before it`;
      continue;
    }
    // By name, before any link is followed: Windows resolves `..` in a target lexically, POSIX after following links. A target
    // that climbs above the build folder by name is refused on every platform, whatever the links on the way resolve to.
    let depth = segs.length - 1;
    for (const s of parts) {
      depth += s === '..' ? -1 : 1;
      if (depth < 0) return `${cleanLabel(m.name)} is a link whose target climbs above the folder by name`;
    }
    symlinks.push({ name: m.name, key: exact, parent: segs.slice(0, -1), parts });
  }
  for (const l of existingLinks) {
    if (typeof l?.name !== 'string') continue;
    const problem = memberProblem({ name: l.name, type: 'file' });
    if (problem) return `an existing path ${problem}`;
    const segs = memberSegments(l.name);
    if (typeof l.target === 'string') {
      const alias = registerName(segs, l.name);
      if (alias) return alias;
    } else {
      rememberName(segs);
    }
  }

  // The combined link graph uses exact names; folded keys only detect ambiguous spellings.
  const graph = new Map();
  for (const l of existingLinks) {
    if (typeof l?.name !== 'string' || typeof l.target !== 'string') continue;
    if (l.target === '' || /[\\\x00-\x1f]/.test(l.target)) return `${cleanLabel(l.name)} is an existing link with an unreadable target`;
    const parts = l.target.split('/').filter(s => s !== '' && s !== '.');
    if (parts.some(s => s !== '..' && /[. ]$/.test(s))) return `${cleanLabel(l.name)} is an existing link to a name Windows would rename`;
    const segs = memberSegments(l.name);
    if (segs.length) graph.set(segs.join('/'), { name: l.name, key: segs.join('/'), parent: segs.slice(0, -1), parts });
  }
  for (const l of symlinks) graph.set(l.key, l);
  const resolved = new Map();
  let work = 0;
  const resolve = root => {
    const active = new Set([root.key]);
    const stack = [{ link: root, parts: root.parts, index: 0, hops: 1 }];
    let cur = [...root.parent];
    while (stack.length) {
      if (++work > 10000) return { error: 'work limit' };
      const frame = stack[stack.length - 1];
      if (frame.index >= frame.parts.length) {
        resolved.set(frame.link.key, { path: [...cur], hops: frame.hops });
        active.delete(frame.link.key);
        stack.pop();
        if (stack.length) {
          stack[stack.length - 1].hops += frame.hops;
          if (stack[stack.length - 1].hops > 40) return { error: 'hop limit' };
        }
        continue;
      }
      const part = frame.parts[frame.index++];
      if (part === '..') {
        if (!cur.length) return { error: 'outside' };
        cur.pop();
        continue;
      }
      cur.push(part);
      const exact = cur.join('/');
      const aliases = knownNamesByFold.get(foldKey(cur));
      if (aliases && (aliases.size > 1 || !aliases.has(exact))) return { error: 'spelling' };
      const hit = graph.get(exact);
      if (!hit) continue;
      if (active.has(hit.key)) return { error: 'cycle' };
      const cached = resolved.get(hit.key);
      if (cached) {
        frame.hops += cached.hops;
        if (frame.hops > 40) return { error: 'hop limit' };
        cur = [...cached.path];
        continue;
      }
      if (frame.hops >= 40) return { error: 'hop limit' };
      active.add(hit.key);
      cur = [...hit.parent];
      stack.push({ link: hit, parts: hit.parts, index: 0, hops: 1 });
    }
    return { path: cur };
  };
  for (const link of graph.values()) {
    if (resolved.has(link.key)) continue;
    const result = resolve(link);
    if (result.error === 'outside') return `${cleanLabel(link.name)} is a link that points outside the folder`;
    if (result.error === 'cycle') return `${cleanLabel(link.name)} is a link in a cycle of links`;
    if (result.error === 'spelling') return `${cleanLabel(link.name)} is a link to a path that exists only under a different spelling`;
    if (result.error === 'hop limit') return `${cleanLabel(link.name)} exceeds the link hop limit`;
    if (result.error === 'work limit') return 'the archive exceeds the link graph work limit';
  }
  for (const m of members) {
    const key = memberSegments(m.name).join('/');
    const through = symlinks.find(l => key !== l.key && key.startsWith(`${l.key}/`));
    if (through) return `${cleanLabel(m.name)} would be written through the link ${cleanLabel(through.name)}`;
  }
  return null;
}

function readAt(fd, position, length) {
  const buf = Buffer.alloc(length);
  const got = fs.readSync(fd, buf, 0, length, position);
  return buf.subarray(0, got);
}

/** A zip name is read as UTF-8 only when the UTF-8 flag (bit 11) is set and the bytes are valid; without the flag only ASCII is accepted (no cp437 guessing). */
function zipNameReadable(bytes, flags) {
  if (flags & 0x800) {
    try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); return true; } catch { return false; }
  }
  return !bytes.some(b => b >= 0x80);
}

const ZIP_TYPES = { 0o040000: 'dir', 0o100000: 'file', 0o120000: 'symbolic link' };

/**
 * The extra fields of a zip entry as a list of `{ id, data }`, or null when they do not fill the bytes exactly (a field longer than
 * the rest, or bytes left over), so that no reader can see a field this listing did not.
 */
function zipExtraList(extra) {
  const list = [];
  let e = 0;
  while (e < extra.length) {
    if (e + 4 > extra.length) return null;
    const len = extra.readUInt16LE(e + 2);
    if (e + 4 + len > extra.length) return null;
    list.push({ id: extra.readUInt16LE(e), data: extra.subarray(e + 4, e + 4 + len) });
    e += 4 + len;
  }
  return list;
}

/** The fields by id, or null when the list is damaged or repeats the Unicode path (0x7075) or the Zip64 field (0x0001): readers pick different ones. */
function zipExtras(extra) {
  const list = zipExtraList(extra);
  if (!list) return null;
  const out = new Map();
  for (const { id, data } of list) {
    if (out.has(id) && (id === 0x7075 || id === 0x0001)) return null;
    if (!out.has(id)) out.set(id, data);
  }
  return out;
}

/**
 * One header's sizes with its Zip64 field applied: `fields` holds the 32-bit values (size, comp and, in the directory, offset); each
 * 0xffffffff is replaced from the 0x0001 data in order (size, compressed size, offset). A local header carries both sizes whenever
 * either is a sentinel. null when the field is missing, too short or holds a number that is not a safe integer.
 */
function zipEffective(fields, data, central) {
  const out = { ...fields };
  const order = central ? ['size', 'comp', 'offset'] : ['size', 'comp'];
  const wanted = central ? order.filter(k => fields[k] === 0xffffffff) : (fields.size === 0xffffffff || fields.comp === 0xffffffff ? order : []);
  if (!wanted.length) return out;
  if (!data || data.length < wanted.length * 8) return null;
  for (const [i, key] of wanted.entries()) {
    const v = data.readBigUInt64LE(i * 8);
    if (v > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    out[key] = Number(v);
  }
  return out;
}

/** True when a data descriptor (signed or unsigned, 4- or 8-byte sizes when the local header holds a Zip64 field) at `at` repeats the directory's CRC and sizes. */
function zipDescriptorMatches(fd, at, crc, central, wide) {
  const bytes = readAt(fd, at, 4 + 4 + (wide ? 16 : 8));
  for (const start of [0, 4]) {
    if (start === 4 && (bytes.length < 4 || bytes.readUInt32LE(0) !== 0x08074b50)) continue;
    const need = start + 4 + (wide ? 16 : 8);
    if (bytes.length < need) continue;
    const comp = wide ? bytes.readBigUInt64LE(start + 4) : BigInt(bytes.readUInt32LE(start + 4));
    const size = wide ? bytes.readBigUInt64LE(start + 12) : BigInt(bytes.readUInt32LE(start + 8));
    if (bytes.readUInt32LE(start) === crc && comp === BigInt(central.comp) && size === BigInt(central.size)) return true;
  }
  return false;
}

/** The Zip64 end record and its locator, read at the 20 bytes before the end record. null: none there. A string: why it is refused. */
function zipZip64(fd, eocdAbs, legacy) {
  if (eocdAbs < 20) return null;
  const loc = readAt(fd, eocdAbs - 20, 20);
  if (loc.length < 20 || loc.readUInt32LE(0) !== 0x07064b50) return null;
  const where = Number(loc.readBigUInt64LE(8));
  if (loc.readUInt32LE(4) !== 0 || loc.readUInt32LE(16) !== 1) return 'a zip64 locator for more than one disk';
  // The record sits directly before its locator; its declared length (the fixed 44 bytes plus any extensible data) must fill the gap exactly.
  if (!Number.isSafeInteger(where) || where < 0 || where + 56 > eocdAbs - 20) return 'a zip64 record that is not where its locator says';
  const z = readAt(fd, where, 56);
  if (z.length < 56 || z.readUInt32LE(0) !== 0x06064b50) return 'a zip64 record that is not where its locator says';
  const declared = z.readBigUInt64LE(4);
  if (declared < 44n || declared > BigInt(Number.MAX_SAFE_INTEGER) || where + 12 + Number(declared) !== eocdAbs - 20) return 'a zip64 record with an invalid length';
  const count = Number(z.readBigUInt64LE(32));
  const cdSize = Number(z.readBigUInt64LE(40));
  const cdOffset = Number(z.readBigUInt64LE(48));
  if (z.readUInt32LE(16) !== 0 || z.readUInt32LE(20) !== 0 || z.readBigUInt64LE(24) !== z.readBigUInt64LE(32)) return 'a zip64 record with a disk number or a count per disk';
  // A 32-bit field that is not a sentinel must say the same as the Zip64 record.
  if ((legacy.count !== 0xffff && legacy.count !== count) || (legacy.cdSize !== 0xffffffff && legacy.cdSize !== cdSize)
    || (legacy.cdOffset !== 0xffffffff && legacy.cdOffset !== cdOffset)) return 'a 32-bit end record that disagrees with the zip64 record';
  return { start: where, count, cdSize, cdOffset };
}

/**
 * List a zip from its central directory. The end record must close the file (its comment reaches the end), a Zip64 end record
 * right before it is always honoured and must agree with it, the directory must end where the end record begins and be read to its
 * last byte, each local header must carry the same name, method, sizes and CRC (unless a data descriptor follows), no entry is
 * encrypted, and an Info-ZIP Unicode path (0x7075) must be the name's own bytes. The type comes from the Unix mode whenever one is
 * set, whatever the "made by" system says.
 */
function listZip(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const tailLen = Math.min(size, 65557);
    const tail = readAt(fd, size - tailLen, tailLen);
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i -= 1) {
      if (tail.readUInt32LE(i) === 0x06054b50 && i + 22 + tail.readUInt16LE(i + 20) === tail.length) { eocd = i; break; }
    }
    if (eocd < 0) return { error: 'it is not a readable zip (no end record that closes the file)' };
    const eocdAbs = size - tailLen + eocd;
    if (tail.readUInt16LE(eocd + 4) !== 0 || tail.readUInt16LE(eocd + 6) !== 0) return { error: 'it is not a readable zip (it spans more than one disk)' };
    const legacy = { count: tail.readUInt16LE(eocd + 10), cdSize: tail.readUInt32LE(eocd + 12), cdOffset: tail.readUInt32LE(eocd + 16) };
    if (tail.readUInt16LE(eocd + 8) !== legacy.count) return { error: 'it is not a readable zip (the entries on this disk differ from the total)' };
    let { count, cdSize, cdOffset } = legacy;
    let endStart = eocdAbs;
    const z64 = zipZip64(fd, eocdAbs, legacy);
    if (typeof z64 === 'string') return { error: `it is not a readable zip (${z64})` };
    if (z64) {
      ({ count, cdSize, cdOffset } = z64);
      endStart = z64.start;
    } else if (cdSize === 0xffffffff || cdOffset === 0xffffffff) return { error: 'it is not a readable zip (no zip64 locator)' };
    // Without a locator a count of 65535 is a literal count: the loop below must find exactly that many entries.
    if (!Number.isSafeInteger(cdOffset + cdSize) || cdOffset + cdSize !== endStart) return { error: 'it is not a readable zip (the directory does not end where the end record begins)' };
    const cd = readAt(fd, cdOffset, cdSize);
    const members = [];
    const refuse = (name, type) => ({ members: [...members, { name, type }] });
    let at = 0;
    for (let n = 0; n < count; n += 1) {
      if (at + 46 > cd.length || cd.readUInt32LE(at) !== 0x02014b50) return { error: 'it is not a readable zip (a broken directory entry)' };
      const method = cd.readUInt16LE(at + 10);
      const nameLen = cd.readUInt16LE(at + 28);
      const extraLen = cd.readUInt16LE(at + 30);
      const commentLen = cd.readUInt16LE(at + 32);
      if (at + 46 + nameLen + extraLen + commentLen > cd.length) return { error: 'it is not a readable zip (a directory entry runs past the directory)' };
      const external = cd.readUInt32LE(at + 38);
      let localOffset = cd.readUInt32LE(at + 42);
      const nameBytes = cd.subarray(at + 46, at + 46 + nameLen);
      const flags = cd.readUInt16LE(at + 8);
      const name = nameBytes.toString('utf8');
      const extras = zipExtras(cd.subarray(at + 46 + nameLen, at + 46 + nameLen + extraLen));
      if (!extras) return refuse(name, 'member with damaged or repeated extra fields');
      if (flags & 0x41) return refuse(name, 'encrypted member');
      const central = zipEffective({ size: cd.readUInt32LE(at + 24), comp: cd.readUInt32LE(at + 20), offset: localOffset }, extras.get(0x0001), true);
      if (!central) return refuse(name, 'member with unreadable zip64 sizes');
      localOffset = central.offset;
      // The Unicode path is compared as bytes with the name; one that is too short to hold a path is refused.
      const unicodePath = extras.get(0x7075);
      if (unicodePath && (unicodePath.length < 5 || !unicodePath.subarray(5).equals(nameBytes))) return refuse(unicodePath.subarray(5).toString('utf8'), 'member whose two names differ');
      const mode = (external >>> 16) & 0o170000;
      const type = mode !== 0 ? (ZIP_TYPES[mode] ?? 'special file') : name.endsWith('/') ? 'dir' : 'file';
      const lh = readAt(fd, localOffset, 30);
      if (lh.length < 30 || lh.readUInt32LE(0) !== 0x04034b50) return { error: `it is not a readable zip (no local header for ${cleanLabel(name)})` };
      const localNameLen = lh.readUInt16LE(26);
      const localExtraLen = lh.readUInt16LE(28);
      const localNameBytes = readAt(fd, localOffset + 30, localNameLen);
      // Names are compared as raw bytes: two different invalid byte strings would decode to the same text.
      if (!localNameBytes.equals(nameBytes) || (lh.readUInt16LE(6) & 0x800) !== (flags & 0x800)) return refuse(localNameBytes.toString('utf8'), 'member whose two names differ');
      if (!zipNameReadable(nameBytes, flags)) return refuse(name, 'member whose name is not valid text');
      if (lh.readUInt16LE(8) !== method) return refuse(name, 'member whose two methods differ');
      if (lh.readUInt16LE(6) & 0x41) return refuse(name, 'encrypted member');
      const localExtras = zipExtras(readAt(fd, localOffset + 30 + localNameLen, localExtraLen));
      if (!localExtras) return refuse(name, 'member with damaged or repeated extra fields');
      const localUnicode = localExtras.get(0x7075);
      if (localUnicode && (localUnicode.length < 5 || !localUnicode.subarray(5).equals(nameBytes))) return refuse(localUnicode.subarray(5).toString('utf8'), 'member whose two names differ');
      const streamed = Boolean(flags & 0x8);
      if (Boolean(lh.readUInt16LE(6) & 0x8) !== streamed) return refuse(name, 'member whose local header and directory entry disagree on the data descriptor flag');
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      if (type === 'symbolic link' && streamed) return refuse(name, 'link with a data descriptor');
      if (streamed) {
        if (!zipDescriptorMatches(fd, dataStart + central.comp, cd.readUInt32LE(at + 16), central, localExtras.has(0x0001))) return refuse(name, 'member whose data descriptor is missing or differs from the directory entry');
      } else {
        // Each header's sizes are resolved from its own Zip64 field before they are compared.
        const local = zipEffective({ size: lh.readUInt32LE(22), comp: lh.readUInt32LE(18) }, localExtras.get(0x0001), false);
        if (!local) return refuse(name, 'member with unreadable zip64 sizes');
        if (lh.readUInt32LE(14) !== cd.readUInt32LE(at + 16) || local.size !== central.size || local.comp !== central.comp) {
          return refuse(name, 'member whose local header and directory entry differ in size or CRC');
        }
      }
      if (type === 'symbolic link') {
        const compressed = central.comp;
        if (compressed > 4096) return refuse(name, 'link with an oversized target');
        const raw = readAt(fd, dataStart, compressed);
        let data = null;
        try { data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: 4096 }) : null; } catch { data = null; }
        if (!data) return refuse(name, 'link stored in an unknown way');
        const target = decodeUtf8Strict(data);
        if (!target.ok) return refuse(name, 'link whose target is not valid text');
        members.push({ name, type, size: central.size, linkname: target.text });
      } else members.push({ name, type, size: central.size });
      at += 46 + nameLen + extraLen + commentLen;
    }
    if (at !== cd.length) return { error: 'it is not a readable zip (the directory holds more than its count says)' };
    return { members };
  } finally {
    fs.closeSync(fd);
  }
}

const TAR_TYPES = { '0': 'file', '\0': 'file', '': 'file', '7': 'file', '5': 'dir', '1': 'hard link', '2': 'symbolic link', '3': 'character device', '4': 'block device', '6': 'fifo' };

const UTF8_FATAL = new TextDecoder('utf-8', { fatal: true });

function decodeUtf8Strict(buf) {
  try { return { ok: true, text: UTF8_FATAL.decode(buf) }; } catch { return { ok: false, text: buf.toString('utf8') }; }
}

function tarBytes(buf, start, len) {
  const s = buf.subarray(start, start + len);
  const end = s.indexOf(0);
  return s.subarray(0, end < 0 ? s.length : end);
}

function trimTrailingNul(buf) {
  let end = buf.length;
  while (end > 0 && buf[end - 1] === 0) end -= 1;
  return buf.subarray(0, end);
}

function tarString(buf, start, len) {
  return tarBytes(buf, start, len).toString('utf8');
}

/** The size field: octal, or base-256 when the high bit is set; NaN when it cannot be read. */
function tarSize(buf) {
  const field = buf.subarray(124, 136);
  if (field[0] & 0x80) {
    // Base-256: the first byte is exactly 0x80 (any other bit is a sign or a length no reader agrees on) and the number must be a safe integer.
    if (field[0] !== 0x80) return NaN;
    let n = 0n;
    for (let i = 1; i < field.length; i += 1) n = (n << 8n) | BigInt(field[i]);
    return n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : NaN;
  }
  const s = tarString(buf, 124, 12).trim();
  if (s === '') return 0;
  return /^[0-7]+$/.test(s) ? parseInt(s, 8) : NaN;
}

/** A pax key that names a file or changes how names are read, other than the `path` and `linkpath` this listing applies (GNU sparse, hdrcharset, ...). */
const paxNameKey = key => key !== 'path' && key !== 'linkpath'
  && (/^GNU\.sparse\./.test(key) || key === 'hdrcharset' || (!/xattr/i.test(key) && /(^|\.)(path|linkpath|name|filename|realname)$/i.test(key)));
const PAX_NAME_MESSAGE = 'it uses GNU sparse storage or a pax key that would name a file this listing does not apply';

/** Pax records by byte offsets (lengths count UTF-8 bytes); null when a record is malformed. */
function paxRecords(buf) {
  const values = {};
  const raw = {};
  let at = 0;
  while (at < buf.length) {
    const space = buf.indexOf(0x20, at);
    if (space < 0) return null;
    const lenText = buf.subarray(at, space).toString('latin1');
    if (!/^\d+$/.test(lenText)) return null;
    const len = Number(lenText);
    if (len <= space - at + 1 || at + len > buf.length || buf[at + len - 1] !== 0x0a) return null;
    const recBuf = buf.subarray(space + 1, at + len - 1);
    const eq = recBuf.indexOf(0x3d);
    if (eq <= 0) return null;
    const key = recBuf.subarray(0, eq).toString('utf8');
    const valBuf = recBuf.subarray(eq + 1);
    values[key] = valBuf.toString('utf8');
    raw[key] = valBuf;
    at += len;
  }
  return { values, raw };
}

/**
 * List a gzip'd tar by streaming its headers. Honoured as tar and bsdtar do: the POSIX ustar prefix (only with the exact magic
 * "ustar\0"), pax `path`, `linkpath` and `size`, GNU long names and long link names. A pax global header that sets a path, a
 * link path or a size is refused, and so is a size that cannot be read.
 */
async function listTarGz(file) {
  const members = [];
  let pending = Buffer.alloc(0);
  let skip = 0;
  let collect = null;
  let next = {};
  const seen = new Set();
  let zeros = 0;
  let broken = null;
  const handle = header => {
    if (header.every(b => b === 0)) { zeros += 1; return; }
    let sum = 0;
    for (let i = 0; i < 512; i += 1) sum += i >= 148 && i < 156 ? 32 : header[i];
    const stored = parseInt(tarString(header, 148, 8).trim(), 8);
    if (stored !== sum) { broken = 'it is not a readable tar (a header checksum is wrong)'; return; }
    const type = String.fromCharCode(header[156]).replace('\0', '0');
    if (type === 'S') { broken = PAX_NAME_MESSAGE; return; }
    const meta = type === 'x' || type === 'g' || type === 'L' || type === 'K';
    const headerSize = tarSize(header);
    const size = meta ? headerSize : (next.size ?? headerSize);
    if (!Number.isSafeInteger(size) || size < 0) { broken = 'it is not a readable tar (a size cannot be read)'; return; }
    const blocks = Math.ceil(size / 512) * 512;
    // Only a regular file has a payload that follows its header; for any other type readers ignore the size, so the bytes would be read as headers.
    if (!meta && type !== '0' && type !== '7' && (headerSize !== 0 || (next.size ?? 0) !== 0)) { broken = 'it is not a readable tar (a member that is not a regular file has a size)'; return; }
    if (meta) {
      if (size > 1024 * 1024) { broken = 'it is not a readable tar (an oversized metadata header)'; return; }
      if (type !== 'g') {
        // One pax header, one GNU long name and one GNU long link at most per member, and a pax header never together with a GNU one: readers disagree on which wins.
        const mixed = type === 'x' ? seen.has('L') || seen.has('K') : seen.has('x');
        if (seen.has(type) || mixed) { broken = 'it is not a readable tar (a member has more than one name header, or mixes pax with GNU long names)'; return; }
        seen.add(type);
      }
      collect = { type, size, blocks };
      return;
    }
    const posix = header.subarray(257, 263).equals(Buffer.from('ustar\0', 'latin1'));
    let nameOk;
    let name;
    if (next.path !== undefined) {
      nameOk = next.path.ok;
      name = next.path.text;
    } else {
      const prefixRes = posix ? decodeUtf8Strict(tarBytes(header, 345, 155)) : { ok: true, text: '' };
      const baseRes = decodeUtf8Strict(tarBytes(header, 0, 100));
      nameOk = prefixRes.ok && baseRes.ok;
      name = prefixRes.text ? `${prefixRes.text}/${baseRes.text}` : baseRes.text;
    }
    if (!nameOk) {
      members.push({ name, type: 'member whose name is not valid text', size });
    } else if (type === '1' || type === '2') {
      const linkRes = next.linkname ?? decodeUtf8Strict(tarBytes(header, 157, 100));
      if (!linkRes.ok) members.push({ name, type: 'link whose target is not valid text', size });
      else members.push({ name, type: TAR_TYPES[type], size, linkname: linkRes.text });
    } else {
      members.push({ name, type: TAR_TYPES[type] ?? `member of type ${type}`, size });
    }
    next = {};
    seen.clear();
    skip = blocks;
  };
  const feed = chunk => {
    pending = pending.length ? Buffer.concat([pending, chunk]) : chunk;
    for (;;) {
      if (broken) return;
      if (skip > 0) {
        const n = Math.min(skip, pending.length);
        pending = pending.subarray(n);
        skip -= n;
        if (skip > 0) return;
      }
      if (collect) {
        if (pending.length < collect.blocks) return;
        const data = pending.subarray(0, collect.size);
        pending = pending.subarray(collect.blocks);
        if (collect.type === 'x' || collect.type === 'g') {
          const rec = paxRecords(data);
          if (!rec) { broken = 'it is not a readable tar (a malformed pax header)'; return; }
          if (collect.type === 'g') {
            if (Object.keys(rec.values).some(paxNameKey)) { broken = PAX_NAME_MESSAGE; return; }
            if (['path', 'linkpath', 'size'].some(k => Object.hasOwn(rec.values, k))) { broken = 'it sets a path, a link path or a size for every member (a pax global header)'; return; }
          } else {
            if (Object.keys(rec.values).some(paxNameKey)) { broken = PAX_NAME_MESSAGE; return; }
            if (rec.raw.path !== undefined) next.path = decodeUtf8Strict(rec.raw.path);
            if (rec.raw.linkpath !== undefined) next.linkname = decodeUtf8Strict(rec.raw.linkpath);
            if (rec.values.size !== undefined) {
              if (!/^\d+$/.test(rec.values.size)) { broken = 'it is not a readable tar (a pax size cannot be read)'; return; }
              next.size = Number(rec.values.size);
            }
          }
        }
        if (collect.type === 'L') next.path = decodeUtf8Strict(trimTrailingNul(data));
        if (collect.type === 'K') next.linkname = decodeUtf8Strict(trimTrailingNul(data));
        collect = null;
        continue;
      }
      if (pending.length < 512) return;
      const header = pending.subarray(0, 512);
      pending = pending.subarray(512);
      handle(header);
    }
  };
  try {
    const gunzip = zlib.createGunzip();
    const stream = fs.createReadStream(file).pipe(gunzip);
    for await (const chunk of stream) {
      feed(chunk);
      if (broken) { stream.destroy(); break; }
    }
  } catch {
    return { error: 'it is not a readable tar.gz' };
  }
  if (broken) return { error: broken };
  if (pending.some(b => b !== 0)) return { error: 'it is not a readable tar (it ends in a partial header)' };
  if (skip > 0 || collect || seen.size > 0 || Object.keys(next).length > 0) return { error: 'it is not a readable tar (it ends inside a member)' };
  if (zeros === 0 && members.length === 0) return { error: 'it is not a readable tar (no members)' };
  return { members };
}

/** List every member of a runtime archive with its type; `{ members }` or `{ error }`. Read-only. */
export async function listArchive(file) {
  try {
    if (/\.zip$/i.test(file)) return listZip(file);
    if (/\.(tar\.gz|tgz)$/i.test(file)) return await listTarGz(file);
    return { error: 'this kind of archive cannot be listed by the script, so it is never unpacked' };
  } catch (error) {
    return { error: `the archive could not be read (${error?.code ?? 'error'})` };
  }
}

/** Canonical text representation of an archive listing, one JSON array per member line. */
export function listingText(members) {
  let out = `${LISTING_SCHEMA}\n`;
  for (const m of members) {
    out += `${JSON.stringify([m.type, m.name, Number.isSafeInteger(m.size) ? m.size : null, typeof m.linkname === 'string' ? m.linkname : null])}\n`;
  }
  return out;
}

/** Digest and counts for a listed archive's members. */
export function listingDigest(members) {
  const sha256 = crypto.createHash('sha256').update(listingText(members), 'utf8').digest('hex');
  let links = 0;
  for (const m of members) {
    if (m.type === 'symbolic link' || m.type === 'hard link') links += 1;
  }
  return { schema: LISTING_SCHEMA, sha256, members: members.length, links };
}

/** Null when `listingDigest(members)` matches `pin` in all four fields, else a short path-free sentence naming what differs. */
export function listingMismatch(pin, members) {
  const got = listingDigest(members);
  if (!isObject(pin) || pin.schema !== got.schema) return "the listing schema differs from the stack's pinned listing";
  if (got.members !== pin.members) return `the archive lists ${got.members} members where the stack's pinned listing has ${pin.members}`;
  if (got.links !== pin.links) return `the archive lists ${got.links} links where the stack's pinned listing has ${pin.links}`;
  if (got.sha256 !== pin.sha256) return "the listing digest differs from the stack's pinned listing";
  return null;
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

const decodeOutput = buffer => (buffer.includes(0) ? buffer.toString('utf16le').replace(/^\ufeff/, '') : buffer.toString('utf8'));

/**
 * Run a command with no shell string and never through a Windows batch shim (`.cmd`/`.bat` are refused).
 * Result: `{ status: 'ok'|'missing'|'refused'|'timeout'|'error', code, out, stdout, reason? }`.
 */
/** Environment keys never handed to a child process: Hugging Face and other access tokens (D24). Kept for readers; the runner uses an allow-list. */
export const TOKEN_ENV = /(^|_)TOKEN$/i;

/**
 * The only variables uvx inherits (matched without case on Windows). Nothing that can change which program, index, config,
 * endpoint or library it loads is passed: no HF_ENDPOINT, HF_HUB_*, HF_TOKEN, UV_*, PIP_*, PYTHON*, LD_PRELOAD, DYLD_* or
 * NODE_OPTIONS. HF_HOME and HF_TOKEN_PATH stay so a login stored in a custom folder is still found.
 */
export const CHILD_ENV_ALLOW = [
  'PATH', 'PATHEXT', 'SystemRoot', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'TMPDIR',
  'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'USERNAME', 'XDG_CACHE_HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME',
  'HF_HOME', 'HF_TOKEN_PATH', 'LANG', 'LC_ALL', 'HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'https_proxy', 'http_proxy', 'no_proxy',
];

/** What tar and unzip inherit: enough to be found and to write a temporary file, and no profile, Hugging Face, XDG or proxy variable. */
export const UNPACK_ENV_ALLOW = ['PATH', 'PATHEXT', 'SystemRoot', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'LC_ALL'];

/**
 * The child environment: the allow-listed variables of `env` (one per name, whatever the letter case on Windows), then the fixed
 * quiet and offline settings. `uvx` also gets UV_NO_CONFIG=1, so no uv.toml or pyproject.toml steers it; `unpack` is the smaller set.
 */
export function buildChildEnv(env, platform, kind = 'uvx') {
  const win = platform === 'win32';
  const list = kind === 'unpack' ? UNPACK_ENV_ALLOW : CHILD_ENV_ALLOW;
  const out = {};
  const taken = new Set();
  for (const key of list) {
    const name = win ? key.toLowerCase() : key;
    if (taken.has(name)) continue;
    // On Windows two spellings of one name could both be present in a plain object; the allow-list's own spelling wins, else the first.
    const found = typeof env[key] === 'string' ? key : win ? Object.keys(env).find(k => k.toLowerCase() === name && typeof env[k] === 'string') : undefined;
    if (found === undefined) continue;
    taken.add(name);
    out[key] = env[found];
  }
  Object.assign(out, { NO_COLOR: '1', COREPACK_ENABLE_NETWORK: '0', DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' });
  if (kind === 'uvx') out.UV_NO_CONFIG = '1';
  return out;
}

/** Resolve a command: on Windows `tar` is always System32's bsdtar, which reads zip archives; everything else from PATH. */
export function resolveCommand(cmd, env, platform) {
  if (platform === 'win32' && cmd === 'tar') return systemToolPath(env, 'tar.exe');
  return resolveOnPath(cmd, env, platform);
}

export function safeRunner(env, platform, { resolve = cmd => resolveCommand(cmd, env, platform), spawnFn = spawn } = {}) {
  const envs = { uvx: buildChildEnv(env, platform, 'uvx'), unpack: buildChildEnv(env, platform, 'unpack') };
  return (cmd, args, { timeoutMs }) => new Promise(resolveRun => {
    const file = resolve(cmd);
    if (!file) { resolveRun({ status: 'missing', code: null, out: '', stdout: '' }); return; }
    if (platform === 'win32' && /\.(cmd|bat)$/i.test(file)) {
      resolveRun({ status: 'refused', code: null, out: '', stdout: '', reason: `${cmd} resolved to a .cmd/.bat script; batch shims are refused` });
      return;
    }
    // uvx is told to ignore every uv.toml (the option and UV_NO_CONFIG), and every program runs in a fresh empty folder of its own, so
    // a stray uv.toml or pyproject.toml in the shared temp folder (or the project) is never its current folder's. uv also looks in the
    // folders above, which only --no-config covers.
    const isUvx = cmd === 'uvx';
    const argv = isUvx && !args.includes('--no-config') ? ['--no-config', ...args] : args;
    let cwd;
    try { cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ctt-run-')); } catch { resolveRun({ status: 'error', code: null, out: '', stdout: '' }); return; }
    const cleanup = () => { try { fs.rmSync(cwd, { recursive: true, force: true }); } catch { /* a busy folder is left for the temp cleaner */ } };
    const chunks = { out: [], err: [] };
    const sizes = { out: 0, err: 0 };
    let settled = false;
    let timer;
    const text = () => {
      const stdout = decodeOutput(Buffer.concat(chunks.out));
      return { stdout, out: `${stdout}\n${decodeOutput(Buffer.concat(chunks.err))}`.slice(0, OUTPUT_CAP) };
    };
    const done = result => { if (!settled) { settled = true; clearTimeout(timer); cleanup(); resolveRun(result); } };
    let child;
    try {
      child = spawnFn(file, argv, { stdio: ['ignore', 'pipe', 'pipe'], shell: false, windowsHide: true, env: isUvx ? envs.uvx : envs.unpack, cwd, detached: platform !== 'win32' });
    } catch (error) {
      cleanup();
      resolveRun({ status: error?.code === 'ENOENT' ? 'missing' : 'error', code: null, out: '', stdout: '' });
      return;
    }
    const take = which => chunk => {
      if (sizes[which] < OUTPUT_CAP) { chunks[which].push(chunk.subarray(0, OUTPUT_CAP - sizes[which])); sizes[which] += chunk.length; }
    };
    child.stdout.on('data', take('out'));
    child.stderr.on('data', take('err'));
    timer = setTimeout(async () => {
      settled = true;
      await killTree(child, platform, env, spawnFn);
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
      cleanup();
      resolveRun({ status: 'timeout', code: null, out: '', stdout: '' });
    }, timeoutMs);
    child.on('error', error => done({ status: error?.code === 'ENOENT' ? 'missing' : 'error', code: null, out: '', stdout: '' }));
    child.on('close', code => done({ status: 'ok', code, ...text() }));
  });
}

/** Hosts a download may start on or be redirected to: GitHub release assets (github.com, then one of its two asset hosts). */
export const DOWNLOAD_HOSTS = new Set(['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);
/** Redirect hops a download may follow. */
export const MAX_REDIRECTS = 5;

/** The URL when it is plain https on an allowed host (default port, no credentials); otherwise throws. */
function allowedDownloadUrl(raw, base) {
  let url;
  try { url = new URL(raw, base); } catch { throw new Error('download refused (the redirect is not a valid address)'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !DOWNLOAD_HOSTS.has(url.hostname)) {
    throw new Error(`download refused (${url.protocol}//${url.hostname} is not an allowed download host)`);
  }
  return url;
}

/**
 * Stream a download with a timeout signal, removing any partial destination file on failure. Redirects are followed by hand: the first
 * address and every hop must be https on DOWNLOAD_HOSTS, at most MAX_REDIRECTS hops, and a refused hop is never requested.
 */
export function makeDownloader(fetchFn = globalThis.fetch, defaultTimeoutMs = 30 * 60 * 1000) {
  return async (url, dest, { timeoutMs = defaultTimeoutMs, maxBytes } = {}) => {
    try {
      const signal = AbortSignal.timeout(timeoutMs);
      let current = allowedDownloadUrl(url);
      let res;
      for (let hops = 0; ; hops += 1) {
        res = await fetchFn(current.href, { redirect: 'manual', signal });
        if (![301, 302, 303, 307, 308].includes(res.status)) break;
        try { await res.body?.cancel(); } catch { /* nothing to drain */ }
        if (hops >= MAX_REDIRECTS) throw new Error('download refused (too many redirects)');
        const location = res.headers?.get?.('location');
        if (!location) throw new Error('download refused (a redirect without a location)');
        current = allowedDownloadUrl(location, current);
      }
      if (!res.ok || !res.body) throw new Error(`download failed (${res.status})`);
      if (typeof maxBytes === 'number') {
        if (!Number.isFinite(maxBytes) || maxBytes < 0) {
          throw new Error('download refused (more bytes than the pin)');
        }
        let seen = 0;
        const limiter = new Transform({
          transform(chunk, _enc, cb) {
            seen += chunk.length;
            if (seen > maxBytes) { cb(new Error('download refused (more bytes than the pin)')); return; }
            cb(null, chunk);
          },
        });
        await pipeline(Readable.fromWeb(res.body), limiter, fs.createWriteStream(dest, { flags: 'wx' }));
      } else {
        await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(dest, { flags: 'wx' }));
      }
    } catch (error) {
      try { fs.unlinkSync(dest); } catch { /* not created or already gone */ }
      throw error;
    }
  };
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
    resolve: cmd => resolveCommand(cmd, env, process.platform),
    run: safeRunner(env, process.platform),
    fetch: (...args) => globalThis.fetch(...args),
    download: makeDownloader(),
  };
}

/** True when `importMetaUrl` was invoked as the CLI entry point (case-insensitive on win32). */
export function isMainModule(importMetaUrl, { argv1 = process.argv[1], platform = process.platform, realpath = fs.realpathSync } = {}) {
  if (!argv1) return false;
  try {
    const invoked = realpath(argv1);
    const self = realpath(fileURLToPath(importMetaUrl));
    return platform === 'win32' ? invoked.toLowerCase() === self.toLowerCase() : invoked === self;
  } catch {
    return false;
  }
}

/** Run a command line function as a script: print its `{ code, out, err }` and exit. */
export function runMain(importMetaUrl, cli) {
  if (!isMainModule(importMetaUrl)) return;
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
