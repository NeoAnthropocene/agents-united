/**
 * Ask osv.dev about every package of the locked sets in registry/lock-sets.json, in code and without an agent.
 *
 *   node check-lock-sets.mjs [--root <checkout>] [--out <folder>] [--set <id>] [--today YYYY-MM-DD]
 *
 * Only read requests to api.osv.dev. Nothing is installed, unpacked or run. A note in the list says why a known flaw
 * does not hit us, so only new and changed ones are shown. With --out it writes <folder>/lock-sets.json.
 * Exit 0: read and nothing new. 1: a new or changed flaw, or a stale note. 2: not everything was read, or bad use.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { compareVersions, createReader, parseVersion } from './detect-pins.mjs';

const OSV = 'https://api.osv.dev/v1';
const CHUNK = 500;
const PAGE_ROUNDS = 20;
const WORKERS = 8;
const LINES = 20;
const TITLE_MAX = 100;
const HONESTY = 'osv.dev alone missed four flaws in the reading of 2026-12-25, so "none known in osv.dev" is not "clean".';
const ADVISORY_ID = /^[A-Za-z][A-Za-z0-9._-]{2,80}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const READERS = { 'npm-lock': 'npm', 'cargo-lock': 'crates.io', 'requirements-txt': 'PyPI', 'stack-entry': 'PyPI' };
const VERDICTS = ['not-reached', 'accepted', 'fix-later'];
const SET_FIELDS = ['id', 'title', 'ecosystem', 'reader', 'path', 'use', 'checked'];
const NOTE_FIELDS = ['set', 'package', 'version', 'advisory', 'verdict', 'reason', 'checked', 'by'];
const SEVERITY = { CRITICAL: 'critical', HIGH: 'high', MODERATE: 'medium', MEDIUM: 'medium', LOW: 'low' };
// "unknown" sorts above "medium": a flaw without a rating must not drop below the line cap.
const RANK = { critical: 0, high: 1, unknown: 2, medium: 3, low: 4, notice: 5 };
const ID_ORDER = ['GHSA-', 'RUSTSEC-', 'PYSEC-', 'CVE-'];

const line = (text, max) => String(text ?? '').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isDate = value => typeof value === 'string' && DATE.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
const pythonName = name => String(name).toLowerCase().replace(/[-_.]+/g, '-');
const count = (number, noun) => `${number} ${noun}${number === 1 ? '' : 's'}`;

/** Refuses anything but the exact shape, so that a typing error cannot switch a check or a note off. */
export function parseLockSets(data) {
  const fail = text => { throw new Error(`lock-sets: ${text}`); };
  const exact = (item, fields, what) => {
    if (!isObject(item)) fail(`${what} is no object`);
    const unknown = Object.keys(item).filter(key => !fields.includes(key));
    if (unknown.length > 0) fail(`${what} has the unknown field ${line(unknown[0], 40)}`);
    for (const key of fields) if (!(key in item)) fail(`${what} has no ${key}`);
  };
  const text = (item, key, what) => { if (typeof item[key] !== 'string' || item[key].trim() === '') fail(`${what}: ${key} must be text`); };
  exact(data, ['version', 'sets', 'notes'], 'the list');
  if (data.version !== 1) fail('version must be 1');
  if (!Array.isArray(data.sets) || data.sets.length === 0 || !Array.isArray(data.notes)) fail('sets and notes must be lists');
  const ids = new Set();
  for (const [index, set] of data.sets.entries()) {
    const what = `set ${index + 1}`;
    exact(set, SET_FIELDS, what);
    for (const key of SET_FIELDS) text(set, key, what);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(set.id) || ids.has(set.id)) fail(`${what}: id must be a new name in lower case`);
    ids.add(set.id);
    const reader = /^stack-entry:[A-Za-z0-9._-]+$/.test(set.reader) ? 'stack-entry' : set.reader === 'stack-entry' ? '' : set.reader;
    if (!Object.hasOwn(READERS, reader)) fail(`${what}: unknown reader`);
    if (READERS[reader] !== set.ecosystem) fail(`${what}: the reader ${reader} is for ${READERS[reader]}`);
    if (/^\/|[\\:]|(^|\/)\.\.(\/|$)/.test(set.path)) fail(`${what}: path must be inside the repository`);
    if (!isDate(set.checked)) fail(`${what}: checked must be a date`);
  }
  for (const [index, note] of data.notes.entries()) {
    const what = `note ${index + 1}`;
    exact(note, NOTE_FIELDS, what);
    for (const key of NOTE_FIELDS) text(note, key, what);
    if (!VERDICTS.includes(note.verdict)) fail(`${what}: verdict must be one of ${VERDICTS.join(', ')}`);
    if (!ADVISORY_ID.test(note.advisory)) fail(`${what}: advisory is no advisory name`);
    if (!isDate(note.checked)) fail(`${what}: checked must be a date`);
  }
  return data;
}

/** One row per name and version; a package that is delivered anywhere counts as delivered. */
function unique(packages, skipped) {
  const rows = new Map();
  for (const item of packages) {
    const key = `${item.name}\n${item.version}`;
    const known = rows.get(key);
    if (known) known.dev &&= item.dev;
    else rows.set(key, { ...item });
  }
  return { packages: [...rows.values()], skipped };
}

export function readNpmLock(text) {
  const lock = JSON.parse(text);
  if (lock?.lockfileVersion !== 3 || !isObject(lock.packages)) throw new Error('only lockfileVersion 3 is read');
  const packages = [];
  const skipped = [];
  for (const [key, item] of Object.entries(lock.packages)) {
    // The root and the workspace folders are our own code.
    if (!key.includes('node_modules/') || item.link) continue;
    const name = item.name ?? key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
    if (!item.version || (item.resolved && !/^https?:/.test(item.resolved))) skipped.push(`${line(name, 80)} is not from a registry`);
    else packages.push({ name, version: item.version, dev: item.dev === true });
  }
  return unique(packages, skipped);
}

export function readCargoLock(text) {
  const packages = [];
  const skipped = [];
  const blocks = text.replace(/\r\n/g, '\n').split(/^\[\[package\]\]$/m).slice(1);
  if (blocks.length === 0) throw new Error('no package in the file');
  for (const block of blocks) {
    const field = key => new RegExp(`^${key} = "([^"]*)"$`, 'm').exec(block)?.[1];
    const [name, version, source] = [field('name'), field('version'), field('source')];
    if (!name || !version) throw new Error('a package has no name or version');
    if (source === undefined) continue; // a crate of this project
    if (source.startsWith('registry+') || source.startsWith('sparse+')) packages.push({ name, version, dev: false });
    else skipped.push(`${line(name, 80)} is not from a registry`);
  }
  return unique(packages, skipped);
}

export function readRequirementsTxt(text) {
  const packages = [];
  const skipped = [];
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const row = raw.replace(/(^|\s)#.*$/, '').replace(/\s*\\$/, '').trim();
    if (row === '' || row.startsWith('--hash=')) continue;
    const found = /^([A-Za-z0-9][A-Za-z0-9._-]*)==([A-Za-z0-9.!+]+)(\s+--hash=\S+)*$/.exec(row);
    if (found) packages.push({ name: pythonName(found[1]), version: found[2].split('+')[0], dev: false });
    else skipped.push(`line ${index + 1} is not an exact pin`);
  }
  return unique(packages, skipped);
}

/** All locks of one converter entry in a 3D stack file, as one set. osv.dev does not know local tags such as +cu126. */
export function readStackEntry(text, id) {
  const entry = JSON.parse(text).entries?.find(item => item.id === id);
  if (!entry) throw new Error(`the stack file has no entry ${id}`);
  const locks = [...Object.values(entry.python?.requirements ?? {}), ...Object.values(entry.python?.buildRequirements ?? {})];
  const rows = [...locks.flatMap(lock => lock.packages), ...(entry.convert?.requirements ?? [])];
  if (rows.some(row => !row?.name || !row.version)) throw new Error(`a locked package of ${id} has no name or version`);
  return unique(rows.map(row => ({ name: pythonName(row.name), version: String(row.version).split('+')[0], dev: false })), []);
}

export function readSet(root, set) {
  let text;
  try {
    text = fs.readFileSync(path.join(root, set.path), 'utf8');
  } catch (error) {
    throw new Error(`${set.path} cannot be read (${error.code ?? 'error'})`);
  }
  const [reader, id] = set.reader.split(':');
  const read = { 'npm-lock': readNpmLock, 'cargo-lock': readCargoLock, 'requirements-txt': readRequirementsTxt, 'stack-entry': readStackEntry }[reader](text, id);
  if (read.packages.length === 0) throw new Error(`${set.path} holds no package`);
  return read;
}

const keyOf = (ecosystem, item) => `${ecosystem}\n${item.name}\n${item.version}`;

/** The advisory names per package. A package whose answer is missing or cut off goes to `unread`. */
async function askOsv(queries, web) {
  const hits = new Map(queries.map(query => [query.key, []]));
  const unread = new Map();
  let open = queries.map(query => ({ ...query, token: undefined }));
  for (let round = 0; open.length > 0 && round < PAGE_ROUNDS; round += 1) {
    const more = [];
    for (let start = 0; start < open.length; start += CHUNK) {
      const chunk = open.slice(start, start + CHUNK);
      try {
        const answer = await web.json(`${OSV}/querybatch`, { queries: chunk.map(({ name, ecosystem, version, token }) => ({ package: { name, ecosystem }, version, ...(token ? { page_token: token } : {}) })) });
        if (!Array.isArray(answer?.results) || answer.results.length !== chunk.length || !answer.results.every(isObject)) throw new Error('osv.dev gave no usable answer');
        answer.results.forEach((result, index) => {
          const query = chunk[index];
          for (const item of result.vulns ?? []) {
            if (ADVISORY_ID.test(item?.id)) hits.get(query.key).push({ id: item.id, modified: String(item.modified ?? '').slice(0, 10) });
            else unread.set(query.key, 'osv.dev named an advisory in a form that is not understood');
          }
          if (result.next_page_token) more.push({ ...query, token: result.next_page_token });
        });
      } catch (error) {
        for (const query of chunk) unread.set(query.key, line(error.message, 120));
      }
    }
    open = more;
  }
  for (const query of open) unread.set(query.key, 'osv.dev answered in part');
  return { hits, unread };
}

async function loadAdvisories(ids, web) {
  const records = new Map();
  const failed = new Set();
  const queue = [...ids];
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      try {
        const record = await web.json(`${OSV}/vulns/${encodeURIComponent(id)}`);
        if (record?.id !== id) throw new Error('not the advisory asked for');
        records.set(id, record);
      } catch {
        failed.add(id);
      }
    }
  }));
  return { records, failed };
}

/** One flaw has a GHSA, a PYSEC, a RUSTSEC and a CVE name: hits that share a name are one flaw. */
function groupByName(hits, records) {
  let groups = [];
  for (const hit of hits) {
    const names = new Set([hit.id, ...(records.get(hit.id)?.aliases ?? []).filter(name => ADVISORY_ID.test(name))]);
    const same = groups.filter(group => [...names].some(name => group.names.has(name)));
    groups = groups.filter(group => !same.includes(group));
    groups.push({ names: new Set([...names, ...same.flatMap(group => [...group.names])]), hits: [hit, ...same.flatMap(group => group.hits)] });
  }
  return groups;
}

function describeFlaw(group, records, item, ecosystem) {
  const order = name => { const found = ID_ORDER.findIndex(prefix => name.startsWith(prefix)); return found < 0 ? ID_ORDER.length : found; };
  const names = [...group.names].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  const found = group.hits.map(hit => records.get(hit.id)).filter(Boolean).sort((a, b) => order(a.id) - order(b.id));
  const affected = found.flatMap(record => record.affected ?? []).filter(entry => entry.package?.ecosystem === ecosystem
    && (ecosystem === 'PyPI' ? pythonName(entry.package.name) : entry.package.name) === item.name);
  const ratings = found.map(record => SEVERITY[String(record.database_specific?.severity).toUpperCase()]).filter(Boolean);
  if (ratings.length === 0 && affected.some(entry => entry.database_specific?.informational)) ratings.push('notice');
  const fixed = affected.flatMap(entry => entry.ranges ?? []).filter(range => range.type !== 'GIT').flatMap(range => range.events ?? [])
    .map(event => event.fixed).filter(version => typeof version === 'string' && version.length <= 40 && parseVersion(version) && compareVersions(version, item.version) === 1)
    .sort((a, b) => compareVersions(a, b) ?? 0)[0] ?? '';
  const first = found.find(record => record.summary || record.details);
  return {
    package: item.name, version: item.version, dev: item.dev, id: names[0], aliases: names.slice(1),
    severity: ratings.sort((a, b) => RANK[a] - RANK[b])[0] ?? 'unknown', fixed,
    title: line(first?.summary || first?.details, TITLE_MAX),
    modified: [...group.hits.map(hit => hit.modified), ...found.map(record => String(record.modified ?? '').slice(0, 10))].sort().at(-1) ?? '',
  };
}

export async function checkLockSets(list, { root, web = createReader(), today, only }) {
  const data = parseLockSets(list);
  if (only !== undefined && !data.sets.some(set => set.id === only)) throw new Error(`there is no set ${line(only, 60)}`);
  const sets = data.sets.filter(set => only === undefined || set.id === only).map(set => {
    try {
      const read = readSet(root, set);
      return { set, packages: read.packages, problems: [...read.skipped] };
    } catch (error) {
      return { set, packages: [], problems: [line(error.message, 160)] };
    }
  });
  const queries = new Map();
  for (const { set, packages } of sets) {
    for (const item of packages) queries.set(keyOf(set.ecosystem, item), { key: keyOf(set.ecosystem, item), name: item.name, version: item.version, ecosystem: set.ecosystem });
  }
  const { hits, unread } = await askOsv([...queries.values()], web);
  const { records, failed } = await loadAdvisories(new Set([...hits.values()].flat().map(hit => hit.id)), web);
  const stale = [];
  const results = sets.map(({ set, packages, problems }) => {
    const notes = data.notes.filter(note => note.set === set.id);
    const used = new Set();
    const flaws = [];
    const missing = new Map();
    let notLoaded = 0;
    for (const item of packages) {
      const key = keyOf(set.ecosystem, item);
      if (unread.has(key)) missing.set(unread.get(key), (missing.get(unread.get(key)) ?? 0) + 1);
      notLoaded += new Set(hits.get(key).map(hit => hit.id).filter(id => failed.has(id))).size;
      for (const group of groupByName(hits.get(key), records)) {
        const flaw = describeFlaw(group, records, item, set.ecosystem);
        const matching = notes.filter(note => note.package === item.name && note.version === item.version && group.names.has(note.advisory));
        for (const note of matching) used.add(note);
        const note = matching.sort((a, b) => b.checked.localeCompare(a.checked))[0];
        flaws.push({ ...flaw, status: !note ? 'new' : flaw.modified > note.checked ? 'changed' : 'noted', ...(note ? { note: { verdict: note.verdict, reason: note.reason, checked: note.checked, by: note.by } } : {}) });
      }
    }
    for (const [reason, number] of missing) problems.push(`${count(number, 'package')} not asked: ${reason}`);
    if (notLoaded > 0) problems.push(`${count(notLoaded, 'advisory record')} not loaded`);
    for (const note of notes.filter(item => !used.has(item))) {
      const there = packages.some(item => item.name === note.package && item.version === note.version);
      // With a part unread, a missing flaw proves nothing; a missing version does, when the file itself was read.
      if (packages.length === 0 || (there && problems.length > 0)) continue;
      stale.push({ ...note, why: there ? 'osv.dev lists no such flaw for this version' : 'the set does not hold this version' });
    }
    return { id: set.id, title: set.title, ecosystem: set.ecosystem, path: set.path, use: set.use, packages: packages.filter(item => !item.dev).length, devPackages: packages.filter(item => item.dev).length, flaws, problems };
  });
  if (only === undefined) {
    for (const note of data.notes.filter(item => !data.sets.some(set => set.id === item.set))) stale.push({ ...note, why: 'there is no such set' });
  }
  return { schema: 1, today, notice: HONESTY, sets: results, stale };
}

const open = flaw => flaw.status !== 'noted';

export function summarize(result) {
  const lines = [];
  for (const set of result.sets) {
    const flaws = set.flaws.filter(flaw => !flaw.dev);
    const of = status => flaws.filter(flaw => flaw.status === status).length;
    lines.push(`${set.id}: ${count(set.packages, 'package')}, ${count(flaws.length, 'known flaw')}, ${of('noted')} noted, ${of('new')} new${of('changed') ? `, ${of('changed')} changed` : ''}${set.problems.length ? ', NOT FULLY READ' : ''}`);
    if (set.devPackages > 0) lines.push(`  development packages: ${count(set.flaws.length - flaws.length, 'known flaw')} (${count(set.devPackages, 'package')}, listed in lock-sets.json only)`);
  }
  const shown = result.sets.flatMap(set => set.flaws.filter(flaw => !flaw.dev && open(flaw)).map(flaw => ({ set: set.id, ...flaw })))
    .sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.set.localeCompare(b.set) || a.package.localeCompare(b.package) || a.id.localeCompare(b.id));
  for (const flaw of shown.slice(0, LINES)) {
    lines.push(`${flaw.status.padEnd(7)} ${flaw.set}: ${line(flaw.package, 80)} ${line(flaw.version, 40)} ${flaw.id} ${flaw.severity}, ${flaw.fixed ? `fixed ${flaw.fixed}` : 'no fix listed'}${flaw.title ? ` | ${flaw.title}` : ''}`);
  }
  if (shown.length > LINES) lines.push(`... ${shown.length - LINES} more new or changed, in lock-sets.json`);
  for (const note of result.stale.slice(0, LINES)) lines.push(`stale note ${line(note.set, 60)}: ${line(note.package, 80)} ${line(note.version, 40)} ${note.advisory}, ${note.why}`);
  if (result.stale.length > LINES) lines.push(`... ${result.stale.length - LINES} more stale notes, in lock-sets.json`);
  for (const set of result.sets) for (const problem of set.problems.slice(0, 5)) lines.push(`unread  ${set.id}: ${problem}`);
  lines.push(result.notice);
  return lines.join('\n');
}

export function exitCode(result) {
  if (result.sets.some(set => set.problems.length > 0)) return 2;
  return result.stale.length > 0 || result.sets.some(set => set.flaws.some(flaw => !flaw.dev && open(flaw))) ? 1 : 0;
}

export function parseArgs(argv) {
  const options = { root: process.cwd(), out: undefined, set: undefined, today: new Date().toISOString().slice(0, 10) };
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index];
    if (!['--root', '--out', '--set', '--today'].includes(name) || argv[index + 1] === undefined) throw new Error(`unknown or incomplete option ${name}`);
    options[name.slice(2)] = argv[index + 1];
  }
  if (!isDate(options.today)) throw new Error('--today must be YYYY-MM-DD');
  return options;
}

export async function run(argv, { log = console.log, error: report = console.error, web } = {}) {
  try {
    const options = parseArgs(argv);
    const list = JSON.parse(fs.readFileSync(path.join(options.root, 'registry/lock-sets.json'), 'utf8'));
    const result = await checkLockSets(list, { root: options.root, today: options.today, only: options.set, ...(web ? { web } : {}) });
    if (options.out) {
      fs.mkdirSync(options.out, { recursive: true });
      fs.writeFileSync(path.join(options.out, 'lock-sets.json'), JSON.stringify(result, null, 2) + '\n');
    }
    log(summarize(result));
    return exitCode(result);
  } catch (error) {
    report(line(error.message, 300));
    return 2;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await run(process.argv.slice(2));
}
