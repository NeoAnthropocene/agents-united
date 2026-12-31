#!/usr/bin/env node
/**
 * runtime-archive-listings: download each pinned runtime archive into an isolated temporary folder, verify size and SHA-256,
 * list members without unpacking or running anything, and print a JSON report + summary on stdout. Node 24+, built-ins only.
 *
 *   node scripts/runtime-archive-listings.mjs [--only <runtime-id>] [--work <dir>] [--keep-going]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LISTING_SCHEMA, archiveProblem, cleanLabel, fsDeps, isObject, listArchive, listingDigest, makeDownloader, memberProblem, parseArgv, parseJson,
  runMain, sha256File, validateStack, writeAtomic,
} from '../registry/skills/creative-tech-triage/scripts/lib.mjs';

export const STATE_SCHEMA = 'creative-tech-triage-listing-state/1';
export const REPORT_SCHEMA = 'creative-tech-triage-listing-report/1';
export const DEFAULT_STACKS_DIR = fileURLToPath(new URL('../registry/skills/creative-tech-triage/references/stacks', import.meta.url));
const SCAN_LIMIT = 10000;
const NEAR_LIMIT = 9000;
const MARKER_FILE = '.agents-universe-archive-listings';
const LOCK_FILE = 'run.lock';
const DL_DIR_RE = /^dl-[0-9a-f]{8}$/;
const STATE_TMP_RE = /^\.state\.json\.[0-9a-f]{8}\.tmp$/;
const HEX64_LOWER = /^[0-9a-f]{64}$/;

const HELP = `runtime-archive-listings: collect pinned runtime archive listings from the stack files.

  node scripts/runtime-archive-listings.mjs [--only <runtime-id>] [--work <dir>] [--keep-going]
`;

const unitKey = (name, tag, asset) => `${name}@${tag}/${asset}`;

function memberPrefixes(name) {
  const segs = String(name ?? '').split('/').filter(s => s !== '' && s !== '.');
  const out = [];
  for (let i = 1; i <= segs.length; i += 1) out.push(segs.slice(0, i).join('/'));
  return out;
}

function sanitizeReason(input, workDir) {
  let text = String(input ?? 'unknown error');
  const literals = [
    workDir,
    workDir?.replace(/\\/g, '/'),
    os.tmpdir(),
    os.tmpdir().replace(/\\/g, '/'),
    process.cwd(),
    process.cwd().replace(/\\/g, '/'),
    os.hostname(),
  ];
  try {
    const user = os.userInfo().username;
    if (user) literals.push(user);
  } catch { /* ignore */ }
  for (const lit of literals) {
    if (lit) text = text.split(lit).join('<redacted>');
  }
  text = text.replace(/[A-Za-z]:[\\/][^\s'"`),;]*/g, '<path>');
  text = text.replace(/(?:^|(?<=[\s'"(,:=]))\/[^\s'"`),;]*/g, '<path>');
  return text.replace(/[\r\n]+/g, ' ').trim() || 'unknown error';
}

const cleanText = (input, workDir = '') => cleanLabel(sanitizeReason(input, workDir));

const samePath = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);

function isValidSavedListing(v) {
  if (!isObject(v)) return false;
  const keys = Object.keys(v);
  return keys.length === 4
    && ['schema', 'sha256', 'members', 'links'].every(k => Object.hasOwn(v, k))
    && v.schema === LISTING_SCHEMA
    && typeof v.sha256 === 'string' && HEX64_LOWER.test(v.sha256)
    && Number.isSafeInteger(v.members) && v.members >= 1
    && Number.isSafeInteger(v.links) && v.links >= 0 && v.links <= v.members;
}

function isValidSavedResult(rec, pin) {
  if (!isObject(rec)) return false;
  if (rec.bytes !== pin.bytes || typeof rec.sha256 !== 'string' || rec.sha256.toLowerCase() !== pin.sha256) return false;
  if (rec.status === 'listed') {
    return isValidSavedListing(rec.listing)
      && Number.isSafeInteger(rec.backslashNames) && rec.backslashNames >= 0
      && Array.isArray(rec.refusals) && rec.refusals.every(r => typeof r === 'string');
  }
  if (rec.status === 'unlistable') {
    return typeof rec.reason === 'string';
  }
  return false;
}

function prepareWorkDir(workDir) {
  let st = null;
  try {
    st = fs.lstatSync(workDir);
  } catch (error) {
    if (error?.code !== 'ENOENT') return { error: 'the work folder could not be inspected' };
  }
  if (st) {
    if (st.isSymbolicLink()) return { error: 'the work folder is a link; links are not followed' };
    if (!st.isDirectory()) return { error: 'the work folder must be a folder' };
    let real;
    try { real = fs.realpathSync(workDir); } catch { return { error: 'the work folder could not be resolved' }; }
    if (!samePath(real, path.resolve(workDir))) return { error: 'the work folder resolves through a link; links are not followed' };
    const markerPath = path.join(workDir, MARKER_FILE);
    let markerOk = false;
    try {
      const mst = fs.lstatSync(markerPath);
      if (!mst.isSymbolicLink() && mst.isFile()) {
        const raw = fs.readFileSync(markerPath, 'utf8').replace(/\r?\n$/, '');
        markerOk = raw === STATE_SCHEMA;
      }
    } catch { /* missing */ }
    if (!markerOk) {
      let empty = false;
      try { empty = fs.readdirSync(workDir).length === 0; } catch { /* ignore */ }
      if (!empty) return { error: 'the work folder was not made by this script; give an empty or new folder with --work' };
      try {
        fs.writeFileSync(markerPath, `${STATE_SCHEMA}\n`, { flag: 'wx' });
      } catch {
        return { error: 'could not write the work folder marker' };
      }
    }
    return { ok: true };
  }

  let cursor = path.dirname(workDir);
  for (;;) {
    let anc = null;
    try { anc = fs.lstatSync(cursor); } catch (error) {
      if (error?.code !== 'ENOENT') return { error: 'the work folder parent could not be inspected' };
    }
    if (anc) {
      if (anc.isSymbolicLink()) return { error: 'the work folder sits below a link; links are not followed' };
      let real;
      try { real = fs.realpathSync(cursor); } catch { return { error: 'the work folder parent could not be resolved' }; }
      if (!samePath(real, path.resolve(cursor))) return { error: 'the work folder sits below a link; links are not followed' };
      break;
    }
    const up = path.dirname(cursor);
    if (up === cursor) break;
    cursor = up;
  }
  fs.mkdirSync(workDir, { recursive: true });
  try {
    const created = fs.lstatSync(workDir);
    if (created.isSymbolicLink() || !created.isDirectory() || !samePath(fs.realpathSync(workDir), path.resolve(workDir))) {
      return { error: 'the work folder resolves through a link; links are not followed' };
    }
    fs.writeFileSync(path.join(workDir, MARKER_FILE), `${STATE_SCHEMA}\n`, { flag: 'wx' });
  } catch {
    return { error: 'could not initialize the work folder' };
  }
  return { ok: true };
}

function isPidAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0 || pid > 0x7fffffff) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code !== 'ESRCH';
  }
}

function acquireLock(workDir) {
  const lockPath = path.join(workDir, LOCK_FILE);
  try {
    fs.writeFileSync(lockPath, `${process.pid}\n`, { flag: 'wx' });
    return { lockPath };
  } catch (error) {
    if (error?.code !== 'EEXIST') return { error: 'could not lock the work folder' };
  }
  let lst;
  try { lst = fs.lstatSync(lockPath); } catch { return { error: 'another run is using the work folder' }; }
  if (lst.isSymbolicLink()) return { error: 'the work folder lock is a link' };
  let raw = '';
  try { raw = fs.readFileSync(lockPath, 'utf8').trim(); } catch { return { error: 'another run is using the work folder' }; }
  const pid = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (isPidAlive(pid)) return { error: 'another run is using the work folder' };
  try {
    fs.unlinkSync(lockPath);
    fs.writeFileSync(lockPath, `${process.pid}\n`, { flag: 'wx' });
    return { lockPath };
  } catch {
    return { error: 'another run is using the work folder' };
  }
}

function cleanWorkFolder(workDir) {
  let entries;
  try { entries = fs.readdirSync(workDir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(workDir, entry.name);
    if (entry.isDirectory() && DL_DIR_RE.test(entry.name)) {
      try { fs.rmSync(full, { recursive: true, force: true }); } catch { /* ignore */ }
      continue;
    }
    if (entry.isFile() && STATE_TMP_RE.test(entry.name)) {
      try { fs.unlinkSync(full); } catch { /* ignore */ }
    }
  }
}

function loadStacks(stacksDir, providedStacks) {
  if (Array.isArray(providedStacks)) return providedStacks;
  const files = fs.readdirSync(stacksDir).filter(f => f.endsWith('.json')).sort();
  return files.map(file => parseJson(fs.readFileSync(path.join(stacksDir, file), 'utf8')));
}

function collectUnits(stacks) {
  const archiveMap = new Map();
  const buildMap = new Map();
  const knownIds = [];
  const knownSet = new Set();

  for (const stack of stacks) {
    for (const runtime of stack?.runtimes ?? []) {
      const archiveBuilds = (runtime?.builds ?? []).filter(b => b && b.kind !== 'pypi-wheel');
      if (archiveBuilds.length > 0 && !knownSet.has(runtime.id)) {
        knownSet.add(runtime.id);
        knownIds.push(runtime.id);
      }
      for (const build of archiveBuilds) {
        const items = [build, ...(build.companion ? [build.companion] : [])];
        for (const item of items) {
          const key = unitKey(runtime.name, runtime.tag, item.asset);
          const sha = String(item.sha256).toLowerCase();
          const prev = archiveMap.get(key);
          if (prev) {
            if (prev.bytes !== item.bytes || prev.sha256 !== sha) {
              return { error: `conflicting pin for ${cleanText(key, '')}: size or sha256 differs between stacks` };
            }
          } else {
            archiveMap.set(key, {
              key,
              runtime: runtime.id,
              name: runtime.name,
              tag: runtime.tag,
              asset: item.asset,
              bytes: item.bytes,
              sha256: sha,
            });
          }
        }
        const bKey = `${unitKey(runtime.name, runtime.tag, build.asset)}|${build.companion?.asset ?? ''}`;
        if (!buildMap.has(bKey)) {
          buildMap.set(bKey, {
            runtime: runtime.id,
            name: runtime.name,
            tag: runtime.tag,
            asset: build.asset,
            companion: build.companion?.asset ?? null,
          });
        }
      }
    }
  }
  return { archives: [...archiveMap.values()], builds: [...buildMap.values()], knownIds };
}

function formatSummary(report) {
  let listed = 0;
  let mismatched = 0;
  let unlistable = 0;
  let refused = 0;
  let inError = 0;
  const backslashes = [];
  const refusalLines = [];

  for (const a of report.archives) {
    if (a.status === 'listed') {
      listed += 1;
      if (a.backslashNames > 0) backslashes.push(`${a.asset} (${a.backslashNames})`);
      if (Array.isArray(a.refusals) && a.refusals.length > 0) {
        refused += 1;
        for (const r of a.refusals) refusalLines.push(`Refusal (${a.asset}): ${r}`);
      }
    } else if (a.status === 'mismatch') mismatched += 1;
    else if (a.status === 'unlistable') unlistable += 1;
    else if (a.status === 'error') inError += 1;
  }

  const lines = [
    `Archives: ${listed} listed, ${mismatched} mismatched, ${unlistable} unlistable, ${refused} refused, ${inError} in error`,
    backslashes.length ? `Backslash in a member name: ${backslashes.join(', ')}` : 'Backslash in a member name: none',
  ];

  if (report.builds.length > 0) {
    let largest = report.builds[0];
    for (const b of report.builds) {
      if (b.folderEntries > largest.folderEntries) largest = b;
    }
    lines.push(`Largest build: ${largest.asset}, ${largest.folderEntries} entries (scan limit 10,000)`);
    for (const b of report.builds) {
      if (b.folderEntries >= NEAR_LIMIT) {
        lines.push(`Near scan limit: ${b.asset}, ${b.folderEntries} entries (scan limit 10,000)`);
      }
    }
  } else {
    lines.push('Largest build: none');
  }
  lines.push(...refusalLines);
  return lines.join('\n');
}

/** Collect runtime archive listings from the stack files using injected I/O dependencies. */
export async function collect(options = {}, deps = {}) {
  const stacksDir = options.stacksDir ?? deps.stacksDir ?? DEFAULT_STACKS_DIR;
  let stacks;
  try {
    stacks = loadStacks(stacksDir, options.stacks);
  } catch (error) {
    return { code: 2, out: '', err: `could not read stacks (${cleanText(error?.message, '')})\n` };
  }

  // Every stack must pass the Skill's own validator first: it is what makes each asset a safe file name inside the work folder.
  for (const stack of stacks) {
    const errors = validateStack(stack);
    if (errors.length) return { code: 2, out: '', err: `a stack is not valid, so nothing was downloaded: ${errors.slice(0, 3).map(e => cleanText(e, '')).join('; ')}\n` };
  }
  const collected = collectUnits(stacks);
  if (collected.error) return { code: 2, out: '', err: `${collected.error}\n` };

  const { knownIds } = collected;
  if (options.only !== undefined && !knownIds.includes(options.only)) {
    return { code: 2, out: '', err: `unknown runtime "${cleanText(options.only)}"; known ids: ${knownIds.map(id => cleanText(id)).join(', ')}\n` };
  }

  const selectedArchives = options.only ? collected.archives.filter(a => a.runtime === options.only) : collected.archives;
  const selectedBuilds = options.only ? collected.builds.filter(b => b.runtime === options.only) : collected.builds;

  let defaultTmpDir = os.tmpdir();
  try { defaultTmpDir = fs.realpathSync(defaultTmpDir); } catch { /* keep raw tmpdir */ }
  const workDir = path.resolve(options.work ?? path.join(defaultTmpDir, 'agents-universe-archive-listings'));
  const workReady = prepareWorkDir(workDir);
  if (workReady.error) return { code: 2, out: '', err: `${workReady.error}\n` };
  const lock = acquireLock(workDir);
  if (lock.error) return { code: 2, out: '', err: `${lock.error}\n` };

  try {
    cleanWorkFolder(workDir);

    const stateFile = path.join(workDir, 'state.json');
    const ioDeps = { ...fsDeps(), ...deps };
    let state = { schema: STATE_SCHEMA, results: {}, prefixes: {} };
    if (fs.existsSync(stateFile)) {
      try {
        const parsed = parseJson(fs.readFileSync(stateFile, 'utf8'));
        if (!isObject(parsed) || parsed.schema !== STATE_SCHEMA || !isObject(parsed.results)) {
          return { code: 2, out: '', err: `state file has invalid schema (expected ${STATE_SCHEMA})\n` };
        }
        state = {
          schema: STATE_SCHEMA,
          results: { ...parsed.results },
          prefixes: isObject(parsed.prefixes) ? { ...parsed.prefixes } : {},
        };
      } catch {
        return { code: 2, out: '', err: 'state file is not valid JSON\n' };
      }
    }

    const download = deps.download ?? makeDownloader();
    const hashFile = deps.hashFile ?? sha256File;
    const listFn = deps.listArchive ?? listArchive;
    const rmDir = deps.rmDir ?? (dir => fs.rmSync(dir, { recursive: true, force: true }));
    const saveState = () => writeAtomic(ioDeps, stateFile, `${JSON.stringify(state, null, 2)}\n`);

    const progress = typeof deps.progress === 'function' ? deps.progress : () => {};
    const reportArchives = [];
    for (const a of selectedArchives) {
      const existing = state.results[a.key];
      // Reuse only when pin matches and the saved record shape is valid; identity fields are written last so saved fields cannot override them.
      if (isValidSavedResult(existing, a)) {
        const reused = existing.status === 'listed'
          ? {
            status: 'listed',
            listing: {
              schema: existing.listing.schema,
              sha256: existing.listing.sha256,
              members: existing.listing.members,
              links: existing.listing.links,
            },
            backslashNames: existing.backslashNames,
            refusals: existing.refusals.map(r => cleanText(r, workDir)),
          }
          : {
            status: 'unlistable',
            reason: cleanText(existing.reason, workDir),
          };
        reportArchives.push({
          ...reused,
          runtime: a.runtime,
          name: a.name,
          tag: a.tag,
          asset: a.asset,
          bytes: a.bytes,
          sha256: a.sha256,
        });
        continue;
      }

      const subDir = path.join(workDir, `dl-${crypto.randomBytes(4).toString('hex')}`);
      fs.mkdirSync(subDir, { recursive: true });
      const partPath = path.join(subDir, `${a.asset}.part`);
      const archivePath = path.join(subDir, a.asset);
      const [owner, repo] = a.name.split('/');
      const url = `https://github.com/${owner}/${repo}/releases/download/${encodeURIComponent(a.tag)}/${encodeURIComponent(a.asset)}`;
      let result;
      let stopRun = false;

      try {
        try {
          await download(url, partPath, { maxBytes: a.bytes });
        } catch (error) {
          result = { status: 'error', reason: cleanText(error?.message ?? error, workDir) };
          if (!options.keepGoing) stopRun = true;
        }

        let got = null;
        if (!result) {
          try { got = await hashFile(partPath); } catch (error) {
            result = { status: 'error', reason: `the downloaded file could not be read (${cleanText(error?.code ?? 'error', workDir)})` };
            if (!options.keepGoing) stopRun = true;
          }
        }
        if (!result) {
          const gotSha = String(got?.sha256 ?? '').toLowerCase();
          if (got?.bytes !== a.bytes || gotSha !== a.sha256) {
            result = { status: 'mismatch', got: { bytes: got?.bytes ?? null, sha256: gotSha } };
          }
        }

        if (!result) {
          fs.renameSync(partPath, archivePath);
          const listed = await listFn(archivePath);
          if (listed?.error || !Array.isArray(listed?.members)) {
            result = { status: 'unlistable', reason: listed?.error ? cleanText(listed.error, workDir) : 'the archive could not be listed' };
          } else {
            const listing = listingDigest(listed.members);
            const backslashNames = listed.members.filter(m => String(m?.name ?? '').includes('\\')).length;
            const refusals = [];
            const addRefusal = msg => {
              if (!msg) return;
              const cleaned = cleanText(msg, workDir);
              if (cleaned && !refusals.includes(cleaned)) refusals.push(cleaned);
            };
            if (listed.members.length === 0) addRefusal('the archive has no members');
            for (const m of listed.members) addRefusal(memberProblem(m));
            addRefusal(archiveProblem(listed.members));
            if (refusals.length > 0) {
              addRefusal(archiveProblem(listed.members.filter(m => !memberProblem(m))));
            }
            const prefixSet = new Set();
            for (const m of listed.members) {
              for (const p of memberPrefixes(m.name)) prefixSet.add(p);
            }
            state.prefixes[a.key] = [...prefixSet];
            result = { status: 'listed', listing, backslashNames, refusals };
          }
        }
      } finally {
        let deleted = false;
        try {
          rmDir(subDir);
          deleted = !fs.existsSync(subDir);
        } catch {
          deleted = false;
        }
        if (!deleted) {
          result = { status: 'error', reason: 'the downloaded archive could not be deleted' };
          delete state.prefixes[a.key];
          if (!options.keepGoing) stopRun = true;
        }
      }

      if (result.status !== 'listed') delete state.prefixes[a.key];
      state.results[a.key] = { ...result, bytes: a.bytes, sha256: a.sha256 };
      saveState();
      progress(`[${reportArchives.length + 1}/${selectedArchives.length}] ${cleanText(a.asset)}: ${result.status}${result.refusals?.length ? ', refused' : ''}\n`);
      reportArchives.push({
        ...result,
        runtime: a.runtime,
        name: a.name,
        tag: a.tag,
        asset: a.asset,
        bytes: a.bytes,
        sha256: a.sha256,
      });
      if (stopRun) break;
    }

    const reportBuilds = [];
    for (const b of selectedBuilds) {
      const mainKey = unitKey(b.name, b.tag, b.asset);
      const mainRes = state.results[mainKey];
      if (!mainRes || mainRes.status !== 'listed') continue;
      const compKey = b.companion ? unitKey(b.name, b.tag, b.companion) : null;
      if (compKey) {
        const compRes = state.results[compKey];
        if (!compRes || compRes.status !== 'listed') continue;
      }
      const prefixSet = new Set(Array.isArray(state.prefixes[mainKey]) ? state.prefixes[mainKey].filter(p => typeof p === 'string') : []);
      if (compKey) {
        for (const p of (Array.isArray(state.prefixes[compKey]) ? state.prefixes[compKey] : [])) {
          if (typeof p === 'string') prefixSet.add(p);
        }
      }
      reportBuilds.push({
        runtime: b.runtime,
        tag: b.tag,
        asset: b.asset,
        companion: b.companion,
        folderEntries: prefixSet.size + 2 + (compKey ? 1 : 0),
      });
    }

    const report = {
      schema: REPORT_SCHEMA,
      node: process.version,
      platform: process.platform,
      archives: reportArchives,
      builds: reportBuilds,
    };
    const summary = formatSummary(report);
    const out = `${JSON.stringify(report, null, 2)}\n\n${summary}\n`;
    const allOk = reportArchives.length === selectedArchives.length
      && reportArchives.every(a => a.status === 'listed' && a.refusals.length === 0);
    return { code: allOk ? 0 : 1, out, err: '' };
  } finally {
    try { fs.unlinkSync(lock.lockPath); } catch { /* ignore */ }
  }
}

/** CLI entry point; returns `{ code, out, err }` and prints nothing itself. */
export async function runCli(argv, deps = {}) {
  if (argv[0] === 'help' || argv[0] === '--help') return { code: 0, out: HELP, err: '' };
  const parsed = parseArgv(argv, { only: 'value', work: 'value', 'keep-going': 'bool' });
  if (parsed.error) return { code: 2, out: '', err: `${parsed.error}\n\n${HELP}` };
  if (parsed.positionals.length) return { code: 2, out: '', err: `unexpected argument\n\n${HELP}` };
  const { opts } = parsed;
  return collect({ only: opts.only, work: opts.work, keepGoing: opts['keep-going'] === true }, deps);
}

// Progress goes to stderr while the run lasts (asset names and counts only); the report and summary come at the end on stdout.
runMain(import.meta.url, (argv, deps) => runCli(argv, { ...deps, progress: line => process.stderr.write(line) }));
