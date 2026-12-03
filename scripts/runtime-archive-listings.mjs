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
  archiveProblem, cleanLabel, fsDeps, isObject, listArchive, listingDigest, makeDownloader, memberProblem, parseArgv, parseJson,
  runMain, sha256File, validateStack, writeAtomic,
} from '../registry/skills/creative-tech-triage/scripts/lib.mjs';

export const STATE_SCHEMA = 'creative-tech-triage-listing-state/1';
export const REPORT_SCHEMA = 'creative-tech-triage-listing-report/1';
export const DEFAULT_STACKS_DIR = fileURLToPath(new URL('../registry/skills/creative-tech-triage/references/stacks', import.meta.url));
const SCAN_LIMIT = 10000;
const NEAR_LIMIT = 9000;
const LEFTOVER_RE = /\.(zip|tar\.gz|tgz|part)$/i;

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

function cleanWorkFolder(workDir) {
  let entries;
  try { entries = fs.readdirSync(workDir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    const full = path.join(workDir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isFile() && LEFTOVER_RE.test(entry.name)) {
      try { fs.unlinkSync(full); } catch { /* ignore */ }
      continue;
    }
    if (entry.isDirectory()) {
      let inner;
      try { inner = fs.readdirSync(full, { withFileTypes: true }); } catch { continue; }
      let touched = entry.name.startsWith('dl-');
      for (const child of inner) {
        if (child.isSymbolicLink()) continue;
        if (child.isFile() && LEFTOVER_RE.test(child.name)) {
          try { fs.unlinkSync(path.join(full, child.name)); touched = true; } catch { /* ignore */ }
        }
      }
      if (touched) {
        try {
          if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
        } catch { /* not empty */ }
      }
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
              return { error: `conflicting pin for ${key}: size or sha256 differs between stacks` };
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
    return { code: 2, out: '', err: `could not read stacks (${sanitizeReason(error?.message, '')})\n` };
  }

  // Every stack must pass the Skill's own validator first: it is what makes each asset a safe file name inside the work folder.
  for (const stack of stacks) {
    const errors = validateStack(stack);
    if (errors.length) return { code: 2, out: '', err: `a stack is not valid, so nothing was downloaded: ${errors.slice(0, 3).join('; ')}
` };
  }
  const collected = collectUnits(stacks);
  if (collected.error) return { code: 2, out: '', err: `${collected.error}\n` };

  const { knownIds } = collected;
  if (options.only !== undefined && !knownIds.includes(options.only)) {
    return { code: 2, out: '', err: `unknown runtime "${cleanLabel(options.only)}"; known ids: ${knownIds.join(', ')}\n` };
  }

  const selectedArchives = options.only ? collected.archives.filter(a => a.runtime === options.only) : collected.archives;
  const selectedBuilds = options.only ? collected.builds.filter(b => b.runtime === options.only) : collected.builds;

  const workDir = path.resolve(options.work ?? path.join(os.tmpdir(), 'agents-united-archive-listings'));
  fs.mkdirSync(workDir, { recursive: true });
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
  const saveState = () => writeAtomic(ioDeps, stateFile, `${JSON.stringify(state, null, 2)}\n`);

  const progress = typeof deps.progress === 'function' ? deps.progress : () => {};
  const reportArchives = [];
  for (const a of selectedArchives) {
    const existing = state.results[a.key];
    // A listed or unlistable result is final for these bytes and this code; an error or a mismatch (a bad transfer, perhaps) is tried again.
    if (existing && existing.status !== 'error' && existing.status !== 'mismatch') {
      reportArchives.push({
        runtime: a.runtime,
        name: a.name,
        tag: a.tag,
        asset: a.asset,
        bytes: a.bytes,
        sha256: a.sha256,
        ...existing,
      });
      continue;
    }

    const subDir = path.join(workDir, `dl-${crypto.randomBytes(4).toString('hex')}`);
    fs.mkdirSync(subDir, { recursive: true });
    const partPath = path.join(subDir, `${a.asset}.part`);
    const archivePath = path.join(subDir, a.asset);
    const url = `https://github.com/${a.name}/releases/download/${a.tag}/${a.asset}`;
    let result;
    let stopRun = false;

    try {
      try {
        await download(url, partPath);
      } catch (error) {
        result = { status: 'error', reason: sanitizeReason(error?.message ?? error, workDir) };
        if (!options.keepGoing) stopRun = true;
      }

      let got = null;
      if (!result) {
        try { got = await hashFile(partPath); } catch (error) {
          result = { status: 'error', reason: sanitizeReason(`the downloaded file could not be read (${error?.code ?? 'error'})`, workDir) };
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
          result = { status: 'unlistable', reason: sanitizeReason(listed?.error ?? 'the archive could not be listed', workDir) };
        } else {
          const listing = listingDigest(listed.members);
          const backslashNames = listed.members.filter(m => String(m?.name ?? '').includes('\\')).length;
          const refusals = [];
          const addRefusal = msg => { if (msg && !refusals.includes(msg)) refusals.push(msg); };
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
      try { fs.rmSync(subDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }

    state.results[a.key] = result;
    saveState();
    progress(`[${reportArchives.length + 1}/${selectedArchives.length}] ${a.asset}: ${result.status}${result.refusals?.length ? ', refused' : ''}\n`);
    reportArchives.push({
      runtime: a.runtime,
      name: a.name,
      tag: a.tag,
      asset: a.asset,
      bytes: a.bytes,
      sha256: a.sha256,
      ...result,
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
    const prefixSet = new Set(state.prefixes[mainKey] ?? []);
    if (compKey) {
      for (const p of state.prefixes[compKey] ?? []) prefixSet.add(p);
    }
    reportBuilds.push({
      runtime: b.runtime,
      tag: b.tag,
      asset: b.asset,
      companion: b.companion,
      folderEntries: prefixSet.size + 2,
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
