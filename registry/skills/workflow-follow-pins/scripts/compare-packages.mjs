#!/usr/bin/env node
/**
 * Compare the pinned and the newer package of every npm and PyPI row that detect-pins.mjs found newer.
 *
 *   node compare-packages.mjs --out <folder with detect.json> [--ids a,b]
 *
 * The archives are read in memory as data: no file of them is written to disk, unpacked, installed or run.
 * Adds `compare` to each record of detect.json: hash check, licence text, new kinds of code, new hosts.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { gunzipSync, inflateRawSync } from 'node:zlib';

const WORKERS = 4;
const MAX_ARCHIVE = 80 * 1024 * 1024;
const MAX_CONTENT = 400 * 1024 * 1024;
const CODE = /\.(?:[cm]?[jt]sx?|py|sh|ps1|bat|cmd|html?|json|toml)$/i;
const BINARY = /\.(?:node|exe|dll|so|dylib|pyd|wasm|jar|bin)$/i;
const SIGNALS = {
  'starts a program': /\bchild_process\b|\bsubprocess\b|\bos\.(?:system|popen|exec\w*)\s*\(|\bexecFile(?:Sync)?\s*\(|\bspawn(?:Sync)?\s*\(/g,
  'runs text as code': /\beval\s*\(|\bnew Function\s*\(|\bvm\.(?:runIn|Script|compileFunction)|(?<![.\w])exec\s*\(\s*(?:compile|open|base64|zlib)/g,
  'decodes hidden text': /\batob\s*\(|\bbase64\.b64decode\s*\(|Buffer\.from\([^)]{1,80},\s*['"]base64['"]\)/g,
  'writes or deletes files': /\b(?:writeFile|appendFile|createWriteStream|unlink|rmdir|rm)(?:Sync)?\s*\(|\bshutil\.rmtree\s*\(|\bos\.(?:remove|unlink)\s*\(/g,
  'reads secrets of the user': /\.(?:npmrc|netrc|pypirc|ssh\/|aws\/credentials)|\bid_(?:rsa|ed25519)\b/g,
};
const HOST = /\bhttps?:\/\/([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)/gi;

/** Files of a tar archive as { name, data }. Links and devices carry no data and are listed by type. */
export function readTar(buffer) {
  const files = [];
  let longName = null;
  for (let at = 0; at + 512 <= buffer.length;) {
    const header = buffer.subarray(at, at + 512);
    if (header.every(byte => byte === 0)) break;
    const text = (start, length) => header.subarray(start, start + length).toString('utf8').replace(/\0[\s\S]*$/, '');
    const size = Number.parseInt(text(124, 12).trim() || '0', 8);
    if (!Number.isInteger(size) || size < 0 || at + 512 + size > buffer.length) throw new Error('damaged tar archive');
    const type = text(156, 1) || '0';
    const data = buffer.subarray(at + 512, at + 512 + size);
    if (type === 'L') longName = data.toString('utf8').replace(/\0[\s\S]*$/, '');
    else if (type === 'x') longName = /\d+ path=([^\n]+)\n/.exec(data.toString('utf8'))?.[1] ?? longName;
    else if (type !== 'g') {
      const prefix = text(257, 5) === 'ustar' ? text(345, 155) : '';
      const name = longName ?? (prefix ? `${prefix}/${text(0, 100)}` : text(0, 100));
      longName = null;
      if (type === '0') files.push({ name, data });
      else if (type === '1' || type === '2') files.push({ name, data: Buffer.alloc(0), link: text(157, 100) });
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

/** Files of a zip archive (a Python wheel) as { name, data }, read through its central directory. */
export function readZip(buffer) {
  let end = buffer.length - 22;
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('damaged zip archive');
  const files = [];
  let at = buffer.readUInt32LE(end + 16);
  let total = 0;
  for (let count = buffer.readUInt16LE(end + 10); count > 0; count -= 1) {
    if (buffer.readUInt32LE(at) !== 0x02014b50) throw new Error('damaged zip archive');
    const [method, packed, size] = [buffer.readUInt16LE(at + 10), buffer.readUInt32LE(at + 20), buffer.readUInt32LE(at + 24)];
    const [nameLength, extra, comment, local] = [buffer.readUInt16LE(at + 28), buffer.readUInt16LE(at + 30), buffer.readUInt16LE(at + 32), buffer.readUInt32LE(at + 42)];
    const name = buffer.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    at += 46 + nameLength + extra + comment;
    if (name.endsWith('/')) continue;
    total += size;
    if (total > MAX_CONTENT) throw new Error('archive content too large');
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const raw = buffer.subarray(start, start + packed);
    if (method !== 0 && method !== 8) throw new Error(`zip method ${method} not supported`);
    files.push({ name, data: method === 0 ? raw : inflateRawSync(raw, { maxOutputLength: MAX_CONTENT }) });
  }
  return files;
}

const normalName = name => name.replace(/^[^/]+\//, '').replace(/\d+\.\d+[\w.]*(?=[-/.])/g, '*');

/** What one package holds: licence texts, counts per kind of code, hosts, binaries, links. */
export function profile(files) {
  const out = { files: files.length, licences: new Map(), signals: {}, hosts: new Set(), binaries: new Set(), links: [] };
  for (const label of Object.keys(SIGNALS)) out.signals[label] = 0;
  for (const { name, data, link } of files) {
    if (link !== undefined) out.links.push(name);
    if (/(^|\/)(?:LICEN[CS]E|COPYING|NOTICE)[^/]*$/i.test(name)) {
      out.licences.set(name.split('/').pop(), createHash('sha256').update(data.toString('utf8').replace(/\s+/g, ' ').replace(/(?:19|20)\d\d(?:\s*-\s*(?:present|(?:19|20)\d\d))?/gi, 'YEAR').trim()).digest('hex'));
    }
    if (BINARY.test(name)) out.binaries.add(normalName(name));
    if (!CODE.test(name)) continue;
    const text = data.toString('utf8');
    for (const [label, pattern] of Object.entries(SIGNALS)) out.signals[label] += (text.match(pattern) ?? []).length;
    for (const found of text.matchAll(HOST)) out.hosts.add(found[1].toLowerCase());
  }
  return out;
}

/** Differences as plain sentences: `findings` need a person or an agent, `facts` are only for the record. */
export function compareProfiles(before, after) {
  const facts = [`${before.files} files at the pin, ${after.files} in the newer one`];
  const findings = [];
  const licences = value => JSON.stringify([...value.licences.values()].sort());
  if (after.licences.size === 0) (before.licences.size > 0 ? findings : facts).push(before.licences.size > 0 ? 'the licence file is gone from the package' : 'no licence file in either package');
  else if (licences(before) !== licences(after)) findings.push(before.licences.size === 0 ? 'a licence file is new in the package' : 'the licence or notice text changed');
  else facts.push('licence text the same (years ignored)');
  for (const label of Object.keys(SIGNALS)) {
    const [old, now] = [before.signals[label], after.signals[label]];
    if (old === 0 && now > 0) findings.push(`new kind of code: ${label} (${now} places)`);
    else if (now !== old) facts.push(`${label}: ${old} to ${now} places`);
  }
  const hosts = [...after.hosts].filter(host => !before.hosts.has(host)).sort();
  if (hosts.length > 0) findings.push(`new web addresses in the text: ${hosts.slice(0, 20).join(', ')}${hosts.length > 20 ? ` and ${hosts.length - 20} more` : ''}`);
  const binaries = [...after.binaries].filter(name => !before.binaries.has(name)).sort();
  if (binaries.length > 0) findings.push(`new binary files: ${binaries.slice(0, 10).join(', ')}${binaries.length > 10 ? ` and ${binaries.length - 10} more` : ''}`);
  if (after.links.length > before.links.length) findings.push(`new links in the archive: ${after.links.slice(0, 5).join(', ')}`);
  return { facts, findings };
}

/** Whether the bytes have the hash that the registry publishes. */
export function hashMatches(bytes, { integrity, sha256 }) {
  if (sha256) return createHash('sha256').update(bytes).digest('hex') === sha256.toLowerCase();
  const found = /(?:^|\s)(sha512|sha384|sha256)-([A-Za-z0-9+/=]+)/.exec(integrity ?? '');
  return found ? createHash(found[1]).update(bytes).digest('base64') === found[2] : null;
}

async function download(url, hosts) {
  const address = new URL(url);
  if (address.protocol !== 'https:' || !hosts.includes(address.host)) throw new Error(`unexpected download host ${address.host}`);
  const response = await fetch(address, { redirect: 'error', signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`${response.status} from ${address.host}`);
  if (Number(response.headers.get('content-length')) > MAX_ARCHIVE) throw new Error('archive too large to compare in memory');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_ARCHIVE) throw new Error('archive too large to compare in memory');
  return bytes;
}

/** For PyPI the plain wheel, else the smallest wheel, else the source archive. */
export function chooseFile(files) {
  const wheels = files.filter(file => file.type === 'bdist_wheel').sort((a, b) => a.bytes - b.bytes);
  return wheels.find(file => /-none-any\.whl$/.test(file.url)) ?? wheels[0] ?? files.find(file => /\.tar\.gz$/.test(file.url)) ?? null;
}

export async function comparePackage(record, get = download) {
  const profiles = [];
  const hashes = [];
  for (const [index, side] of record.files.entries()) {
    const file = Array.isArray(side) ? chooseFile(side) : side;
    if (!file?.url) return { facts: [], findings: [], problem: `no archive named for ${index === 0 ? record.pinned : record.latest}` };
    const bytes = await get(file.url, record.kind === 'npm' ? ['registry.npmjs.org'] : ['files.pythonhosted.org']);
    const match = hashMatches(bytes, file);
    if (match === false) return { facts: [], findings: [`the archive of ${index === 0 ? record.pinned : record.latest} does not have the hash the registry publishes`] };
    hashes.push(match);
    profiles.push(profile(/\.whl$/.test(file.url) ? readZip(bytes) : readTar(gunzipSync(bytes, { maxOutputLength: MAX_CONTENT }))));
  }
  const result = compareProfiles(...profiles);
  result.facts.unshift(hashes.every(Boolean) ? 'both archives have the hash the registry publishes' : 'the registry publishes no hash for one archive');
  return result;
}

async function main() {
  const argv = process.argv.slice(2);
  const option = name => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
  const out = option('--out');
  if (!out) throw new Error('--out <folder with detect.json> is required');
  const file = path.join(out, 'detect.json');
  const result = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ids = option('--ids')?.split(',');
  const chosen = result.records.filter(record => record.newer && record.files && (!ids || ids.includes(record.id)));
  let next = 0;
  async function work() {
    while (next < chosen.length) {
      const record = chosen[next];
      next += 1;
      try {
        record.compare = await comparePackage(record);
      } catch (error) {
        record.compare = { facts: [], findings: [], problem: String(error.message).slice(0, 160) };
      }
    }
  }
  // Few at a time: whole archives are held in memory.
  await Promise.all(Array.from({ length: Math.min(WORKERS, chosen.length) }, work));
  for (const record of chosen) {
    const { findings, problem } = record.compare;
    console.log(`${record.id}: ${problem ? `NOT COMPARED: ${problem}` : findings.length > 0 ? findings.join('; ') : 'nothing new found'}`);
  }
  fs.writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
