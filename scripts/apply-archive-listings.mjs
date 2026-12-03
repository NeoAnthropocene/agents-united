#!/usr/bin/env node
/**
 * apply-archive-listings: apply verified archive listings from a runtime-archive-listings report to the stack JSON files.
 * Node 24+, built-ins only.
 *
 *   node scripts/apply-archive-listings.mjs --report <file> [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LISTING_SCHEMA, cleanLabel, fsDeps, isObject, parseArgv, parseJson, runMain, validateStack, writeAtomic,
} from '../registry/skills/creative-tech-triage/scripts/lib.mjs';

export const REPORT_SCHEMA = 'creative-tech-triage-listing-report/1';
export const DEFAULT_STACKS_DIR = fileURLToPath(new URL('../registry/skills/creative-tech-triage/references/stacks', import.meta.url));
const HEX64_LOWER = /^[0-9a-f]{64}$/;

const HELP = `apply-archive-listings: write verified runtime archive listings into the stack files.

  node scripts/apply-archive-listings.mjs --report <file> [--check]
`;

const unitKey = (name, tag, asset) => `${name}@${tag}/${asset}`;

function isValidReportListing(v) {
  if (!isObject(v)) return false;
  const keys = Object.keys(v);
  return keys.length === 4
    && ['schema', 'sha256', 'members', 'links'].every(k => Object.hasOwn(v, k))
    && v.schema === LISTING_SCHEMA
    && typeof v.sha256 === 'string' && HEX64_LOWER.test(v.sha256)
    && Number.isSafeInteger(v.members) && v.members >= 1
    && Number.isSafeInteger(v.links) && v.links >= 0 && v.links <= v.members;
}

function parseFirstJson(text) {
  const clean = String(text ?? '').replace(/^\ufeff/, '').replace(/\r\n/g, '\n').trimStart();
  if (!clean.startsWith('{')) throw new Error('expected JSON object');
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return JSON.parse(clean.slice(0, i + 1));
    }
  }
  throw new Error('unterminated JSON object');
}

function setListingLast(target, listing) {
  const clean = {
    schema: listing.schema,
    sha256: listing.sha256,
    members: listing.members,
    links: listing.links,
  };
  const entries = Object.entries(target).filter(([k]) => k !== 'listing');
  for (const k of Object.keys(target)) delete target[k];
  for (const [k, v] of entries) target[k] = v;
  target.listing = clean;
}

function rowProblem(a) {
  if (typeof a.status !== 'string') return 'malformed row in report';
  if (!Number.isSafeInteger(a.bytes) || a.bytes < 0) return 'malformed row in report';
  if (typeof a.sha256 !== 'string') return 'malformed row in report';
  if (a.runtime !== undefined && typeof a.runtime !== 'string') return 'malformed row in report';
  if (a.backslashNames !== undefined && (!Number.isSafeInteger(a.backslashNames) || a.backslashNames < 0)) return 'malformed row in report';
  if (a.reason !== undefined && typeof a.reason !== 'string') return 'malformed row in report';
  return null;
}

function archiveSkipReason(a) {
  if (a.status !== 'listed') return `status is ${a.status}${a.reason ? ` (${a.reason})` : ''}`;
  if (!Array.isArray(a.refusals) || !a.refusals.every(r => typeof r === 'string')) return 'invalid refusals in report';
  if (a.refusals.length > 0) return `refused (${a.refusals.join('; ')})`;
  if (!isValidReportListing(a.listing)) return 'invalid listing in report';
  return null;
}

/** Purely apply a report's verified listings to cloned copies of `stacks`. */
export function apply(reportText, stacks) {
  let report;
  try {
    report = parseFirstJson(reportText);
  } catch {
    return { error: 'the report is not valid JSON', stacks: null, set: [], skipped: [], changedIndices: [] };
  }
  if (!isObject(report) || report.schema !== REPORT_SCHEMA || !Array.isArray(report.archives)) {
    return { error: `report schema must be ${REPORT_SCHEMA}`, stacks: null, set: [], skipped: [], changedIndices: [] };
  }

  const cloned = structuredClone(stacks);
  const byKey = new Map();
  const set = [];
  const skipped = [];
  const skippedSeen = new Set();
  const matchedKeys = new Set();
  const touchedStacks = new Set();
  const addSkipped = (item, reason) => {
    const sig = `${item.name ?? ''}@${item.tag ?? ''}/${item.asset ?? ''}:${reason}`;
    if (!skippedSeen.has(sig)) {
      skippedSeen.add(sig);
      skipped.push({ ...item, reason });
    }
  };

  for (const a of report.archives) {
    if (!isObject(a) || typeof a.name !== 'string' || typeof a.tag !== 'string' || typeof a.asset !== 'string') {
      const asset = isObject(a) && typeof a.asset === 'string' && a.asset ? a.asset : 'unknown';
      skipped.push({ modality: null, runtime: null, name: null, tag: null, asset, reason: 'malformed row in report' });
      continue;
    }
    const key = unitKey(a.name, a.tag, a.asset);
    if (byKey.has(key)) {
      return { error: `duplicate row in report for ${cleanLabel(a.asset)}`, stacks: null, set: [], skipped: [], changedIndices: [] };
    }
    byKey.set(key, a);
  }

  for (let i = 0; i < cloned.length; i += 1) {
    const stack = cloned[i];
    for (const runtime of stack?.runtimes ?? []) {
      for (const build of runtime?.builds ?? []) {
        if (!build || build.kind === 'pypi-wheel') continue;
        const items = [build, ...(build.companion ? [build.companion] : [])];
        for (const item of items) {
          const key = unitKey(runtime.name, runtime.tag, item.asset);
          const rec = byKey.get(key);
          if (!rec) continue;
          matchedKeys.add(key);
          const badRow = rowProblem(rec);
          if (badRow) {
            addSkipped({ modality: stack.modality, runtime: runtime.id, name: runtime.name, tag: runtime.tag, asset: item.asset }, badRow);
            continue;
          }
          const itemSha = String(item.sha256 ?? '').toLowerCase();
          const recSha = rec.sha256.toLowerCase();
          if (rec.bytes !== item.bytes || recSha !== itemSha) {
            addSkipped({ modality: stack.modality, runtime: runtime.id, name: runtime.name, tag: runtime.tag, asset: item.asset }, 'bytes or sha256 differs from stack');
            continue;
          }
          const skipReason = archiveSkipReason(rec);
          if (skipReason) {
            addSkipped({ modality: stack.modality, runtime: runtime.id, name: runtime.name, tag: runtime.tag, asset: item.asset }, skipReason);
            continue;
          }
          setListingLast(item, rec.listing);
          touchedStacks.add(i);
          set.push({ modality: stack.modality, runtime: runtime.id, name: runtime.name, tag: runtime.tag, asset: item.asset });
        }
      }
    }
  }

  for (const [key, rec] of byKey.entries()) {
    if (matchedKeys.has(key)) continue;
    const skipReason = rowProblem(rec) ?? archiveSkipReason(rec) ?? 'no stack build has this archive';
    addSkipped({ modality: null, runtime: typeof rec.runtime === 'string' ? rec.runtime : null, name: rec.name, tag: rec.tag, asset: rec.asset }, skipReason);
  }

  return { stacks: cloned, set, skipped, changedIndices: [...touchedStacks] };
}

/** CLI entry point; returns `{ code, out, err }` and prints nothing itself. */
export async function runCli(argv, deps = {}) {
  if (argv[0] === 'help' || argv[0] === '--help') return { code: 0, out: HELP, err: '' };
  const parsed = parseArgv(argv, { report: 'value', check: 'bool' });
  if (parsed.error) return { code: 2, out: '', err: `${parsed.error}\n\n${HELP}` };
  if (parsed.positionals.length) return { code: 2, out: '', err: `unexpected argument\n\n${HELP}` };
  const { opts } = parsed;
  if (!opts.report) return { code: 2, out: '', err: `--report is required\n\n${HELP}` };

  const ioDeps = { ...fsDeps(), ...deps };
  const cwd = ioDeps.cwd();
  const reportText = ioDeps.readText(path.resolve(cwd, opts.report));
  if (reportText === null || reportText === undefined) return { code: 2, out: '', err: 'cannot read the report file\n' };

  const stacksDir = deps.stacksDir ?? DEFAULT_STACKS_DIR;
  let files;
  try {
    files = fs.readdirSync(stacksDir).filter(f => f.endsWith('.json')).sort();
  } catch {
    return { code: 2, out: '', err: 'cannot read the stacks folder\n' };
  }
  const loaded = files.map(name => {
    const file = path.join(stacksDir, name);
    const raw = fs.readFileSync(file, 'utf8');
    return { name, file, raw, stack: parseJson(raw) };
  });

  const res = apply(reportText, loaded.map(x => x.stack));
  if (res.error) return { code: 2, out: '', err: `${res.error}\n` };

  const touched = new Set(res.changedIndices ?? []);
  const changed = [];
  for (let i = 0; i < loaded.length; i += 1) {
    if (!touched.has(i)) continue;
    const nextStack = res.stacks[i];
    // Compared and written in the file's own line endings (a Windows checkout with core.autocrlf holds CRLF).
    const eol = loaded[i].raw.includes('\r\n') ? '\r\n' : '\n';
    const nextText = `${JSON.stringify(nextStack, null, 2)}\n`.replace(/\n/g, eol);
    if (nextText !== loaded[i].raw) {
      const errors = validateStack(nextStack);
      if (errors.length) {
        return { code: 2, out: '', err: `updated stack ${cleanLabel(loaded[i].name)} is invalid: ${errors.slice(0, 5).map(e => cleanLabel(e)).join('; ')}\n` };
      }
      changed.push({ file: loaded[i].file, name: loaded[i].name, text: nextText });
    }
  }

  if (!opts.check) {
    for (const item of changed) writeAtomic(ioDeps, item.file, item.text);
  }

  const lines = [
    `${opts.check ? 'Check' : 'Applied'}: ${res.set.length} listing(s) set across ${changed.length} stack file(s), ${res.skipped.length} skipped`,
    ...res.skipped.map(s => `Skipped (${cleanLabel(s.asset ?? 'unknown')}): ${cleanLabel(s.reason)}`),
  ];
  return { code: res.skipped.length ? 1 : 0, out: `${lines.join('\n')}\n`, err: '' };
}

runMain(import.meta.url, runCli);
