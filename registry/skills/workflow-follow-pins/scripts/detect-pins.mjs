/**
 * Detect: read the upstream record of the tested pins that are due, in code and without an agent.
 *
 *   node detect-pins.mjs --out <folder> [--root <checkout>] [--today YYYY-MM-DD] [--ids a,b] [--all] [--ahead <days>] [--gh] [--answers <folder>]
 *
 *   node detect-pins.mjs --due [--root <checkout>] [--today YYYY-MM-DD]    how many rows are due; reads the list only
 *
 * Only public read requests. Nothing is installed, unpacked or run, and no token is read here.
 * GitHub allows 60 anonymous reads an hour; --gh sends its read-only calls through the GitHub CLI instead.
 * Writes <folder>/detect.json. A read that fails is a problem on its row; it is never taken as "nothing newer".
 * Writes <folder>/unread-pages.json too: the pages of api.github.com that were not read. take-answer.mjs stores an answer
 * for such a page, and --answers uses it when the direct read fails again.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { FIX_ID, FIX_WORDS, fetchFor, readStoredAnswer } from './take-answer.mjs';

const DAY_MS = 86_400_000;
const API = 'https://api.github.com/';
const PIN_FIELD = { npm: 'version', pypi: 'version', 'github-release': 'tag', 'git-commit': 'commit', 'hf-file': 'revision' };
const AGE_FLOOR = { npm: 14, pypi: 14 };
const INSTALL_SCRIPTS = ['preinstall', 'install', 'postinstall'];
const SHA = /^[0-9a-f]{40}$/;
const RISKY_PATH = /(^|\/)(scripts?|hooks?|bin|\.github)\/|\.(?:m?js|cjs|ts|py|sh|ps1|bat|cmd|html)$|(^|\/)(package(-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|requirements[^/]*\.txt|pyproject\.toml|setup\.py|uv\.lock|LICEN[CS]E[^/]*)$/i;

const day = value => (typeof value === 'string' ? value.slice(0, 10) : null);
const addDays = (date, count) => new Date(Date.parse(date) + count * DAY_MS).toISOString().slice(0, 10);
const clean = (text, max = 300) => String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Numeric release parts plus a prerelease text. PEP 440 `.postN` counts as a release after its base. */
export function parseVersion(text) {
  const found = /^v?(\d{1,9}(?:\.\d{1,9}){0,3})(?:[.-]?post(\d+)|[.-]?((?:a|b|rc|alpha|beta|dev|canary|next|[A-Za-z])[0-9A-Za-z.-]*)|-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/i.exec(String(text));
  if (!found) return null;
  return { release: found[1].split('.').map(Number), post: found[2] ? Number(found[2]) : 0, pre: found[3] ?? found[4] ?? '' };
}

/** 1, 0 or -1; null when the pair cannot be ordered. */
export function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) return null;
  for (let index = 0; index < 4; index += 1) {
    const delta = (a.release[index] ?? 0) - (b.release[index] ?? 0);
    if (delta !== 0) return Math.sign(delta);
  }
  if (a.pre !== b.pre) {
    if (a.pre === '') return 1;
    if (b.pre === '') return -1;
    const x = a.pre.split(/[.-]|(?<=[A-Za-z])(?=\d)/);
    const y = b.pre.split(/[.-]|(?<=[A-Za-z])(?=\d)/);
    for (let index = 0; index < Math.max(x.length, y.length); index += 1) {
      if (x[index] === y[index]) continue;
      if (x[index] === undefined) return -1;
      if (y[index] === undefined) return 1;
      const numbers = /^\d+$/.test(x[index]) && /^\d+$/.test(y[index]);
      return numbers ? Math.sign(Number(x[index]) - Number(y[index])) : x[index] > y[index] ? 1 : -1;
    }
  }
  return Math.sign(a.post - b.post);
}

/**
 * Whether a GitHub advisory range such as ">= 1.0.0, < 1.2.3" holds the version; null when the range is not understood.
 * Many projects leave the upper end open and name only the patched version, so that one ends the range too.
 */
export function inRange(version, range, patched) {
  const fixed = String(patched ?? '').split(/[\s,]+/).map(text => text.replace(/^[>=]+/, '')).filter(text => parseVersion(text));
  if (fixed.length > 0 && fixed.every(text => (compareVersions(version, text) ?? -1) >= 0)) return false;
  const parts = String(range ?? '').split(/,|\s+(?=[<>=])/).map(part => part.trim()).filter(Boolean);
  // In "0.2.0 <= 0.38.0" the first number carries no sign; read as "equals" it would clear every version after it.
  if (parts.length === 0 || (parts.length > 1 && parts.some(part => !/^[<>=]/.test(part)))) return null;
  for (const part of parts) {
    const found = /^(<=|>=|<|>|=)?\s*(\S+)$/.exec(part);
    const order = found ? compareVersions(version, found[2]) : null;
    if (order === null) return null;
    const operator = found[1] ?? '=';
    const holds = { '<': order < 0, '<=': order <= 0, '>': order > 0, '>=': order >= 0, '=': order === 0 }[operator];
    if (!holds) return false;
  }
  return true;
}

/**
 * The version a review may move to. `track: "latest"` takes the newest release. Otherwise it is the newest stable
 * release that is old enough, so that a package with a release every few days does not wait for ever.
 */
export function pickTarget({ pinned, latest, releases, minAgeDays, track, today }) {
  if (track === 'latest' || compareVersions(latest, pinned) !== 1) return latest;
  const cutoff = addDays(today, -minAgeDays);
  const old = releases.filter(item => item.publishedAt && day(item.publishedAt) <= cutoff && !item.withdrawn
    && parseVersion(item.version) && (parseVersion(item.version).pre === '' || parseVersion(pinned)?.pre)
    && compareVersions(item.version, pinned) === 1 && compareVersions(item.version, latest) !== 1);
  if (old.length === 0) return latest;
  return old.reduce((best, item) => (compareVersions(item.version, best.version) === 1 ? item : best)).version;
}

/** Names that were added, removed or changed between two dependency maps. */
export function diffMaps(before = {}, after = {}) {
  const changes = [];
  for (const name of [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()) {
    if (before[name] === after[name]) continue;
    if (before[name] === undefined) changes.push(`added ${name} ${after[name]}`);
    else if (after[name] === undefined) changes.push(`removed ${name} ${before[name]}`);
    else changes.push(`${name} ${before[name]} to ${after[name]}`);
  }
  return changes;
}

const publisherOf = manifest => (manifest?._npmUser?.trustedPublisher ? `trusted publisher ${manifest._npmUser.trustedPublisher.id ?? ''}`.trim() : manifest?._npmUser?.name ? 'account' : 'unknown');

/** Facts that need no judgement, and the ones among them that are a finding. */
export function npmFacts(document, pinned, target) {
  const before = document.versions?.[pinned];
  const after = document.versions?.[target];
  const facts = [];
  const findings = [];
  if (!before || !after) return { facts, findings: [`the registry has no manifest for ${!before ? pinned : target}`] };
  if (before.license !== after.license) findings.push(`licence field changed from ${clean(before.license, 60)} to ${clean(after.license, 60)}`);
  else facts.push(`licence field ${clean(after.license, 60)} in both`);
  const attested = [before, after].map(item => Boolean(item.dist?.attestations?.provenance));
  if (attested[0] && !attested[1]) findings.push('provenance attestation lost');
  else facts.push(`provenance attestation: ${attested[1] ? (attested[0] ? 'present in both' : 'new') : 'none in both'}`);
  const people = [before, after].map(item => publisherOf(item));
  const samePerson = before._npmUser?.name === after._npmUser?.name;
  if (samePerson) facts.push(`same publisher (${people[1]})`);
  else if (after._npmUser?.trustedPublisher || (before.maintainers ?? []).some(item => item.name === after._npmUser?.name)) facts.push(`publisher changed to ${after._npmUser?.trustedPublisher ? people[1] : 'an account that was a maintainer at the pin'}`);
  else findings.push('published by an account that was no maintainer at the pin');
  const newPeople = (after.maintainers ?? []).filter(item => !(before.maintainers ?? []).some(old => old.name === item.name)).length;
  const gone = (before.maintainers ?? []).filter(item => !(after.maintainers ?? []).some(now => now.name === item.name)).length;
  facts.push(newPeople + gone === 0 ? 'maintainer list unchanged' : `maintainer list: ${newPeople} added, ${gone} removed`);
  const added = INSTALL_SCRIPTS.filter(name => after.scripts?.[name] && after.scripts[name] !== before.scripts?.[name]);
  if (added.length > 0 || (after.hasInstallScript && !before.hasInstallScript)) findings.push(`new or changed install script: ${added.map(name => `${name}: ${clean(after.scripts[name], 80)}`).join('; ') || 'flag set'}`);
  else facts.push(INSTALL_SCRIPTS.some(name => after.scripts?.[name]) ? 'install script present, unchanged' : 'no install script');
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    const changes = diffMaps(before[field], after[field]);
    if (changes.length > 0) facts.push(`${field}: ${changes.slice(0, 15).join(', ')}${changes.length > 15 ? ` and ${changes.length - 15} more` : ''}`);
  }
  const sizes = [before.dist?.unpackedSize, after.dist?.unpackedSize];
  if (sizes.every(Number.isFinite)) {
    const growth = Math.round((sizes[1] / sizes[0] - 1) * 100);
    (growth > 25 ? findings : facts).push(`unpacked size ${sizes[0]} to ${sizes[1]} bytes (${growth >= 0 ? '+' : ''}${growth} percent)`);
  }
  return { facts, findings };
}

export function pypiFacts(before, after) {
  const facts = [];
  const findings = [];
  const licence = item => clean(item.info?.license_expression || (item.info?.classifiers ?? []).filter(text => text.startsWith('License')).join('; ') || item.info?.license, 80);
  if (licence(before) !== licence(after)) findings.push(`licence field changed from ${licence(before)} to ${licence(after)}`);
  else facts.push(`licence field ${licence(after)} in both`);
  const needs = item => Object.fromEntries((item.info?.requires_dist ?? []).map(text => [text.split(/[\s;<>=!~([]/)[0] + (/extra\s*==/.test(text) ? ` (${text.split(';')[1]?.trim()})` : ''), text]));
  const changes = diffMaps(needs(before), needs(after));
  facts.push(changes.length > 0 ? `requires_dist: ${changes.slice(0, 15).join(', ')}` : 'requires_dist unchanged');
  const size = item => Math.max(0, ...(item.urls ?? []).filter(file => file.packagetype === 'bdist_wheel').map(file => file.size));
  if (size(before) > 0 && size(after) > 0) {
    const growth = Math.round((size(after) / size(before) - 1) * 100);
    (growth > 25 ? findings : facts).push(`largest wheel ${size(before)} to ${size(after)} bytes (${growth >= 0 ? '+' : ''}${growth} percent)`);
  }
  return { facts, findings };
}

/** An answer that is no object, or that carries an error, is a failed read and never an empty result. */
function checked(answer, what) {
  if (answer === null || typeof answer !== 'object' || answer.error !== undefined || (!Array.isArray(answer) && answer.message !== undefined)) throw new Error(`${what} gave no usable answer`);
  return answer;
}

/** The maintainers all changed, or the package names another repository than the pinned version did. */
function ownerAlerts(record, before, now) {
  if (before.people?.length && now.people?.length && !before.people.some(name => now.people.includes(name))) record.alerts.push('owner: none of the maintainers of the pinned version is left');
  const [old, current] = [before.repository, now.repository].map(name => name?.toLowerCase());
  if (old && current && old !== current) record.alerts.push(`owner: the repository changed from ${before.repository} to ${now.repository}`);
}

/** A renamed or transferred repository answers from another address. */
async function repositoryMoved(entry, record, web) {
  const github = repositoryOf(entry.source);
  if (!github || !web.address) return;
  const now = repositoryOf(await web.address(`https://github.com/${github}`));
  if (now?.toLowerCase() !== github.toLowerCase()) record.alerts.push(`owner: the repository answers as ${now ?? 'an unknown address'}`);
}

function repositoryOf(text) {
  const found = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/#?].*)?$/i.exec(String(text ?? ''));
  return found ? `${found[1]}/${found[2]}` : null;
}

/** The default way to read the web: plain GET or POST, a time limit, one retry, no credentials. */
export function createReader({ fetchImpl = fetch, timeoutMs = 30_000, gh = false } = {}) {
  const cache = new Map();
  async function read(url, { body, as }) {
    if (gh && as === 'page' && url.startsWith('https://api.github.com/')) return ghPage(url.slice('https://api.github.com/'.length));
    if (gh && as === 'json' && !body && url.startsWith('https://api.github.com/')) return ghRead(url.slice('https://api.github.com/'.length));
    let last;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetchImpl(url, {
          method: body ? 'POST' : 'GET',
          headers: { accept: as === 'manifest' ? 'application/vnd.npm.install-v1+json' : as === 'json' || as === 'page' ? 'application/json' : '*/*', 'user-agent': 'tested-pins-detect', ...(body ? { 'content-type': 'application/json' } : {}) },
          ...(body ? { body: JSON.stringify(body) } : {}),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) {
          last = new Error(`${response.status} from ${new URL(url).host}`);
          if (response.status < 500) break;
          continue;
        }
        if (as === 'page') return { list: await response.json(), next: nextPage(response.headers.get('link')) };
        if (as === 'address') return response.url;
        if (as === 'sha256') return createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
        return as === 'json' || as === 'manifest' ? await response.json() : await response.text();
      } catch (error) {
        last = new Error(`${clean(error.message, 80)} from ${new URL(url).host}`);
      }
    }
    throw last;
  }
  const cached = as => (url, body) => {
    const key = `${as} ${url} ${body ? JSON.stringify(body) : ''}`;
    if (!cache.has(key)) cache.set(key, read(url, { body, as }));
    return cache.get(key);
  };
  return { json: cached('json'), manifest: cached('manifest'), text: cached('text'), sha256: cached('sha256'), address: cached('address'), page: cached('page') };
}

/** The next page that GitHub names in its answer, or null at the end. */
function nextPage(link) {
  const next = /<([^>]+)>;\s*rel="next"/.exec(link ?? '')?.[1];
  if (next && !next.startsWith('https://api.github.com/')) throw new Error('the next page is at another address');
  return next ?? null;
}

const PAGE_LIMIT = 20;

/** Reads a GitHub list page by page until it ends or `enough` says so. `complete` is false when the limit came first. */
async function readPages(url, web, enough = () => false) {
  const list = [];
  let next = url;
  let partial = false;
  for (let count = 0; next && count < PAGE_LIMIT; count += 1) {
    const page = await web.page(next);
    if (!Array.isArray(page.list)) throw new Error('the answer is no list');
    list.push(...page.list);
    if (enough(page.list)) return { list, complete: true };
    next = page.next;
    partial = page.partial === true;
  }
  return { list, complete: !next && !partial };
}

/** A read-only GET through the GitHub CLI, which signs in by itself; this script never sees the token. */
function ghRead(endpoint) {
  return ghCall([endpoint], text => JSON.parse(text));
}

/** The same with the headers of the answer, which name the next page. */
function ghPage(endpoint) {
  return ghCall(['--include', endpoint], text => {
    const end = /\r?\n\r?\n/.exec(text);
    return { list: JSON.parse(text.slice(end.index)), next: nextPage(/^link: (.*)$/im.exec(text.slice(0, end.index))?.[1]) };
  });
}

function ghCall(args, parse) {
  return new Promise((resolve, reject) => {
    execFile('gh', ['api', '--method', 'GET', ...args], { timeout: 60_000, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => {
      if (error) return reject(new Error(`${/HTTP (\d{3})/.exec(stderr)?.[1] ?? 'no answer'} from api.github.com`));
      try {
        return resolve(parse(stdout));
      } catch {
        return reject(new Error('api.github.com gave no usable answer'));
      }
    });
  });
}

/** `git ls-remote` reads the refs of a public repository and downloads no file. */
export function lsRemote(url) {
  return new Promise((resolve, reject) => {
    execFile('git', ['-c', 'credential.helper=', 'ls-remote', '--symref', '--', url, 'HEAD', 'refs/tags/*'], {
      timeout: 60_000, maxBuffer: 32 * 1024 * 1024, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    }, (error, stdout) => {
      if (error) return reject(new Error('git ls-remote failed'));
      const refs = Object.fromEntries(stdout.split('\n').filter(line => /^[0-9a-f]{40}\t/.test(line)).map(line => line.split('\t').reverse()));
      return resolve(refs);
    });
  });
}

const advisoryUrl = id => `https://osv.dev/vulnerability/${id}`;

async function readAdvisories(record, ecosystem, versions, repository, web, facts) {
  const out = {};
  // osv.dev can lag behind the project by days, so without the page of the project a row is never clean.
  const unproved = why => {
    facts.unread.push(why);
    record.alerts.push(`advisories: osv.dev lists ${out[versions[0]].length || 'none'}, but ${why}`);
    return out;
  };
  for (const version of versions) {
    const answer = checked(await web.json('https://api.osv.dev/v1/query', { package: { name: record.name, ecosystem }, version }), 'osv.dev');
    if (answer.next_page_token) throw new Error('osv.dev answered in part');
    out[version] = (answer.vulns ?? []).map(item => ({ id: item.id, summary: clean(item.summary || item.details, 160), severity: clean(item.database_specific?.severity, 20), url: advisoryUrl(item.id) }));
  }
  for (const known of record.falseMatches ?? []) {
    if (Object.values(out).some(list => list.some(item => item.id === known.id))) facts.read.push(`${known.id} not counted, a false match since ${known.on}: ${clean(known.why, 300)}`);
    for (const version of versions) out[version] = out[version].filter(item => item.id !== known.id);
  }
  if (!repository) {
    return unproved('no GitHub repository named by the package, so the advisory page of the project was not read');
  }
  // npm audit and OSV can miss an advisory that only the project itself published, so its own page is read too.
  // When the page cannot be read for another reason than 404, the list of the API decides; without both it is not read.
  const page = await web.text(`https://github.com/${repository}/security/advisories`).catch(error => error);
  const unread = page instanceof Error ? `advisory page of ${repository} not read (${page.message})` : null;
  if (unread && /^404 /.test(page.message)) return unproved(unread);
  if (!unread && !/GHSA-[0-9a-z]{4}-[0-9a-z]{4}-[0-9a-z]{4}/.test(page)) {
    if (!/security\/advisories|Security Advisories|security advisories/i.test(page)) return unproved(`advisory page of ${repository} not understood`);
    facts.read.push(`https://github.com/${repository}/security/advisories lists none`);
    return out;
  }
  try {
    const { list, complete } = await readPages(`https://api.github.com/repos/${repository}/security-advisories?state=published&per_page=100`, web);
    if (!complete) throw new Error('the list did not end');
    facts.read.push(`${list.length} published advisories on https://github.com/${repository}/security/advisories compared`);
    if (unread) facts.read.push(`${unread}, so the list of the API decided`);
    for (const item of list) {
      const rows = (item.vulnerabilities ?? []).filter(row => String(row.package?.name).toLowerCase() === record.name.toLowerCase());
      for (const version of versions) {
        for (const row of rows) {
          const hit = inRange(version, row.vulnerable_version_range, row.patched_versions);
          if (hit === null && version === versions[0]) unproved(`${item.ghsa_id}: range ${clean(row.vulnerable_version_range, 60) || 'missing'} not understood`);
          if (hit && !out[version].some(known => known.id === item.ghsa_id)) {
            out[version].push({ id: item.ghsa_id, summary: clean(item.summary, 160), severity: clean(item.severity, 20), url: clean(item.html_url, 200) });
          }
        }
      }
    }
  } catch (error) {
    // The page lists advisories, so a row whose ranges were not compared is not reviewed: ask again later.
    throw new Error(unread ? `${unread}, and its API list neither (${error.message})` : `published advisories of ${repository} not compared (${error.message})`);
  }
  return out;
}

/** Whether npm would accept `version` for `range`; null when the range is no version range (a tag, an address). */
export function satisfies(version, range) {
  const text = String(range).trim().replace(/(\S+)\s+-\s+(\S+)/g, '>=$1 <=$2').replace(/([<>=~^])\s+/g, '$1');
  let known = true;
  const fits = text.split('||').some(part => part.trim().split(/\s+/).every(token => {
    if (/^(?:[x*])?$/i.test(token)) return true;
    const found = /^(\^|~>?|>=|<=|>|<|=)?v?(\d+)(?:\.(\d+|[x*]))?(?:\.(\d+|[x*]))?(-[\w.-]+)?(?:\+\S+)?$/i.exec(token);
    if (!found) {
      known = false;
      return false;
    }
    const [, sign = '', ...rest] = found;
    const parts = rest.slice(0, 3).map(item => (/^\d+$/.test(item ?? '') ? Number(item) : null));
    const [major, minor, patch] = parts;
    const floor = `${major}.${minor ?? 0}.${patch ?? 0}${rest[3] ?? ''}`;
    // The end of the span that the written parts leave open, with "-0" so that its own prereleases stay out.
    const span = minor === null ? `${major + 1}.0.0-0` : patch === null ? `${major}.${minor + 1}.0-0` : null;
    const from = compareVersions(version, floor);
    const below = end => compareVersions(version, end) === -1;
    if (sign === '>=') return from >= 0;
    if (sign === '<') return from === -1;
    if (sign === '>') return span ? !below(span) : from === 1;
    if (sign === '<=') return span ? below(span) : from <= 0;
    if (sign.startsWith('~')) return from >= 0 && below(minor === null ? span : `${major}.${minor + 1}.0-0`);
    if (sign === '^') {
      if (major > 0 || minor === null) return from >= 0 && below(`${major + 1}.0.0-0`);
      return from >= 0 && below(minor > 0 || patch === null ? `0.${minor + 1}.0-0` : `0.0.${patch + 1}-0`);
    }
    return span ? from >= 0 && below(span) : from === 0;
  }));
  return known ? fits : null;
}

const TREE_LIMIT = 1500;

/**
 * The packages that a project gets today with these names at `version`, found by reading the registry only.
 * It takes the newest version that fits each range. Peer dependencies are the choice of the project and are left out.
 */
async function broughtBy(names, version, web, unread) {
  const tree = new Map();
  let level = names.map(name => ({ name, range: version }));
  while (level.length > 0) {
    const found = await Promise.all(level.map(async ({ name, range }) => {
      const alias = /^npm:(@?[^@]+)@(.+)$/.exec(range);
      const [real, wanted] = alias ? [alias[1], alias[2]] : [name, range];
      const tag = /^[a-z][\w-]*$/i.test(wanted) && wanted !== 'x';
      if (!tag && satisfies('0.0.0', wanted) === null && !parseVersion(wanted)) {
        unread.add(`${real} ${clean(wanted, 60)}`);
        return null;
      }
      const document = checked(await (web.manifest ?? web.json)(`https://registry.npmjs.org/${real.replace('/', '%2F')}`), `the npm registry for ${real}`);
      const all = Object.keys(document.versions ?? {});
      const newestOf = list => list.reduce((best, item) => (best === null || compareVersions(item, best) === 1 ? item : best), null);
      const fitting = all.filter(item => satisfies(item, wanted));
      const chosen = tag ? document['dist-tags']?.[wanted] : all.includes(wanted) ? wanted : newestOf(fitting.filter(item => !parseVersion(item)?.pre)) ?? newestOf(fitting);
      if (!chosen || !document.versions?.[chosen]) throw new Error(`no version of ${real} fits ${clean(wanted, 60)}`);
      return { name: real, version: chosen, needs: { ...document.versions[chosen].dependencies, ...document.versions[chosen].optionalDependencies } };
    }));
    level = [];
    for (const item of found) {
      if (!item || tree.has(`${item.name}@${item.version}`)) continue;
      tree.set(`${item.name}@${item.version}`, item);
      level.push(...Object.entries(item.needs).map(([name, range]) => ({ name, range })));
    }
    if (tree.size > TREE_LIMIT) throw new Error(`more than ${TREE_LIMIT} packages come with it`);
  }
  return [...tree.values()];
}

/** The advisories of a tree, as { id, name, version }. */
async function treeAdvisories(tree, web) {
  if (tree.length === 0) return [];
  const answer = checked(await web.json('https://api.osv.dev/v1/querybatch', { queries: tree.map(item => ({ package: { name: item.name, ecosystem: 'npm' }, version: item.version })) }), 'osv.dev');
  if (answer.results?.length !== tree.length) throw new Error('osv.dev did not answer for every package');
  if (answer.results.some(item => item?.next_page_token)) throw new Error('osv.dev answered in part');
  return answer.results.flatMap((item, index) => (item?.vulns ?? []).map(({ id }) => ({ id, name: tree[index].name, version: tree[index].version })));
}

/** A pin can be clean itself and still bring a package with a known fault: Remotion 4.0.539 brings zod 4.5.4. */
async function readBrought(entry, record, web) {
  const names = [entry.name, ...(entry.packages ?? [])];
  const unread = new Set();
  const look = async version => {
    const tree = (await broughtBy(names, version, web, unread)).filter(item => !(item.version === version && names.includes(item.name)));
    return { size: tree.length, hits: await treeAdvisories(tree, web) };
  };
  const now = await look(record.pinned);
  record.facts.read.push(`${now.size} packages that a fresh install of ${record.pinned} brings were looked up at osv.dev`);
  for (const text of unread) record.facts.unread.push(`a package it brings: ${text}`);
  if (now.hits.length === 0) return;
  const after = record.newer ? new Set((await look(record.latest)).hits.map(item => item.id)) : null;
  const packages = new Map();
  for (const hit of now.hits) {
    const detail = checked(await web.json(`https://api.osv.dev/v1/vulns/${hit.id}`), 'osv.dev');
    const key = `${hit.name} ${hit.version}`;
    packages.set(key, [...(packages.get(key) ?? []), { id: hit.id, severity: clean(detail.database_specific?.severity, 20).toLowerCase(), summary: clean(detail.summary || detail.details, 160) }]);
  }
  for (const [name, list] of packages) {
    const left = after ? list.filter(item => after.has(item.id)).length : 0;
    const grave = list.filter(item => item.severity === 'high' || item.severity === 'critical');
    const what = list.length === 1
      ? `${list[0].id}${list[0].severity ? ` (${list[0].severity})` : ''} ${list[0].summary}`
      : `${list.length} advisories (${grave.length} high): ${[...new Set([...grave, ...list])].slice(0, 3).map(item => item.id).join(', ')}${list.length > 3 ? ' and more' : ''}`;
    const end = !after ? '' : left === 0 ? `; gone in ${record.latest}` : list.length === 1 ? `; still in ${record.latest}` : `; ${left} of them still in ${record.latest}`;
    record.alerts.push(`security: it brings ${name} with ${what}${end}`);
  }
}

/**
 * Some fixes are named in the release notes only: PyYAML 6.0.5 fixed CVE-2026-142207 while OSV and the project's advisory
 * page listed nothing. So the notes of every release after the pin are searched; a hit is for a reader to judge.
 */
async function readNotes(record, name, web) {
  if (!record.repository || compareVersions(record.newest, record.pinned) !== 1) return;
  const { facts, repository } = record;
  // A big shared repository can publish 100 releases in a week, so pages are read until a whole one is older than the pin.
  const dayOf = item => day(item.published_at ?? item.created_at) ?? '';
  const older = page => Boolean(record.pinnedPublishedAt) && page.length > 0 && page.every(item => dayOf(item) !== '' && dayOf(item) < day(record.pinnedPublishedAt));
  const { list, complete } = await readPages(`https://api.github.com/repos/${repository}/releases?per_page=100`, web, older).catch(error => {
    if (/^404 /.test(error.message)) return { list: [], complete: true };
    throw new Error(`release notes of ${repository} not read (${error.message})`);
  });
  if (!complete) {
    const why = `release notes of ${repository} read back to ${list.map(dayOf).filter(Boolean).sort()[0]} only, and the pin is of ${day(record.pinnedPublishedAt) ?? 'an unknown date'}`;
    facts.unread.push(why);
    record.alerts.push(`unread: ${why}`);
  }
  const later = list.filter(item => {
    const [, owner, version] = /^(?:(.+)@)?v?(\d[^@]*)$/.exec(item.tag_name ?? '') ?? [];
    return version && (!owner || owner.split('/').at(-1) === name.split('/').at(-1)) && compareVersions(version, record.pinned) === 1;
  });
  if (later.length === 0) {
    facts.unread.push(`no release notes on GitHub for the versions after ${record.pinned}`);
    return;
  }
  facts.read.push(`release notes on GitHub searched for security fixes: ${later.length}`);
  if (record.newer && !later.some(item => new RegExp(`(?:^|[@v])${record.latest.replace(/[.+]/g, '\\$&')}$`).test(item.tag_name))) facts.unread.push(`no release notes on GitHub for ${record.latest}`);
  for (const item of later) {
    const body = String(item.body ?? '');
    const ids = [...new Set(body.match(FIX_ID) ?? [])];
    const line = body.split('\n').find(text => FIX_WORDS.test(text));
    if (ids.length > 0) record.alerts.push(`security: the notes of ${clean(item.tag_name, 60)} name ${ids.slice(0, 5).join(', ')}`);
    else if (line) record.alerts.push(`security: the notes of ${clean(item.tag_name, 60)} say "${clean(line, 160)}"`);
  }
}

const READERS = {
  async npm(entry, record, { web, today }) {
    record.address = `https://registry.npmjs.org/${entry.name.replace('/', '%2F')}`;
    const document = checked(await web.json(record.address), 'the npm registry');
    const newest = document['dist-tags']?.latest;
    if (!newest) throw new Error('the registry names no latest version');
    const releases = Object.keys(document.versions ?? {}).map(version => ({ version, publishedAt: document.time?.[version], withdrawn: Boolean(document.versions[version].deprecated) }));
    const target = pickTarget({ pinned: record.pinned, latest: newest, releases, minAgeDays: Math.max(AGE_FLOOR.npm, entry.policy.minAgeDays ?? 0), track: entry.policy.track, today });
    Object.assign(record, { newest, newestPublishedAt: document.time?.[newest], latest: target, latestPublishedAt: document.time?.[target], pinnedPublishedAt: document.time?.[record.pinned] ?? null });
    const own = document.versions?.[record.pinned];
    if (!own) record.alerts.push('the pinned version is no longer in the registry');
    else if (own.deprecated) record.alerts.push(`the pinned version is deprecated: ${clean(own.deprecated, 160)}`);
    record.repository = repositoryOf(document.repository?.url ?? document.repository);
    ownerAlerts(record, { people: own?.maintainers?.map(item => item.name), repository: repositoryOf(own?.repository?.url ?? own?.repository) }, { people: document.maintainers?.map(item => item.name), repository: record.repository });
    record.newer = compareVersions(target, record.pinned) === 1;
    if (record.newer) {
      Object.assign(record.facts, npmFacts(document, record.pinned, target));
      record.files = [record.pinned, target].map(version => document.versions[version]?.dist).map(dist => ({ url: dist?.tarball, integrity: dist?.integrity }));
    }
    record.advisories = await readAdvisories(record, 'npm', record.newer ? [record.pinned, target] : [record.pinned], record.repository, web, record.facts);
    await readBrought(entry, record, web);
    await readNotes(record, entry.name, web);
    return `npm registry read: latest ${newest}, published ${day(document.time?.[newest])}`;
  },
  async pypi(entry, record, { web, today }) {
    const base = `https://pypi.org/pypi/${entry.name}`;
    record.address = `${base}/json`;
    const document = checked(await web.json(record.address), 'PyPI');
    const newest = document.info?.version;
    if (!newest) throw new Error('PyPI names no latest version');
    const published = version => (document.releases?.[version] ?? []).map(file => file.upload_time_iso_8601).sort()[0];
    const releases = Object.keys(document.releases ?? {}).map(version => ({ version, publishedAt: published(version), withdrawn: (document.releases[version] ?? []).every(file => file.yanked) }));
    const target = pickTarget({ pinned: record.pinned, latest: newest, releases, minAgeDays: Math.max(AGE_FLOOR.pypi, entry.policy.minAgeDays ?? 0), track: entry.policy.track, today });
    Object.assign(record, { newest, newestPublishedAt: published(newest), latest: target, latestPublishedAt: published(target), pinnedPublishedAt: published(record.pinned) ?? null });
    const own = document.releases?.[record.pinned];
    if (!own?.length) record.alerts.push('the pinned version has no file on PyPI any more');
    else if (own.every(file => file.yanked)) record.alerts.push(`the pinned version was yanked: ${clean(own[0].yanked_reason, 160)}`);
    record.repository = Object.values(document.info?.project_urls ?? {}).map(repositoryOf).find(Boolean) ?? repositoryOf(document.info?.home_page);
    record.newer = compareVersions(target, record.pinned) === 1;
    if (record.newer) {
      const [before, after] = await Promise.all([record.pinned, target].map(version => web.json(`${base}/${version}/json`)));
      Object.assign(record.facts, pypiFacts(before, after));
      const home = item => Object.values(item.info?.project_urls ?? {}).map(repositoryOf).find(Boolean);
      ownerAlerts(record, { repository: home(before) }, { repository: home(after) });
      record.files = [before, after].map(item => (item.urls ?? []).map(file => ({ url: file.url, sha256: file.digests?.sha256, bytes: file.size, type: file.packagetype })));
    }
    record.advisories = await readAdvisories(record, 'PyPI', record.newer ? [record.pinned, target] : [record.pinned], record.repository, web, record.facts);
    record.facts.unread.push('the advisories of the packages that it brings');
    await readNotes(record, entry.name, web);
    return `PyPI read: latest ${newest}, published ${day(published(newest))}`;
  },
  async 'git-commit'(entry, record, { web, refsOf }) {
    if (/^https:\/\/huggingface\.co\//.test(entry.source)) {
      record.address = `https://huggingface.co/api/models/${entry.name}`;
      const model = checked(await web.json(record.address), 'Hugging Face');
      if (!SHA.test(model.sha ?? '')) throw new Error('Hugging Face names no head revision');
      if (model.id && model.id !== entry.name) record.alerts.push(`owner: the repository answers as ${clean(model.id, 80)}`);
      Object.assign(record, { latest: model.sha, latestPublishedAt: model.lastModified, latestCommit: model.sha, newer: model.sha !== record.pinned });
      return `Hugging Face read: head ${model.sha}`;
    }
    const url = repositoryUrl(entry);
    record.address = url;
    const refs = checked(await refsOf(url).catch(error => headFromApi(url, web, error)), 'git ls-remote');
    const head = refs.HEAD;
    await repositoryMoved(entry, record, web);
    if (!SHA.test(head ?? '')) throw new Error('the repository names no HEAD');
    Object.assign(record, { latest: head, latestCommit: head, newer: head !== record.pinned });
    if (record.newer) await compareCommits(entry, record, web);
    return `git ls-remote read: default branch at ${head}`;
  },
  async 'github-release'(entry, record, { web, refsOf }) {
    const url = repositoryUrl(entry);
    const github = repositoryOf(url);
    // The tags and their commits come from git only. Without them no answer could complete the row, so nothing is asked for.
    const refs = await refsOf(url);
    record.address = github ? `${API}repos/${github}/releases/latest` : `${new URL(url).origin}/api/v1/repos/${entry.name}/releases/latest`;
    const release = await web.json(record.address);
    checked(release, 'the release page');
    checked(refs, 'git ls-remote');
    const tag = release.tag_name;
    if (typeof tag !== 'string' || !tag) throw new Error('the release page names no tag');
    await repositoryMoved(entry, record, web);
    const commitOf = name => refs[`refs/tags/${name}^{}`] ?? refs[`refs/tags/${name}`] ?? null;
    Object.assign(record, { latest: tag, latestPublishedAt: release.published_at, latestCommit: commitOf(tag), pinnedPublishedAt: entry.pin.publishedAt, newer: tag !== record.pinned, repository: github });
    const now = commitOf(record.pinned);
    if (now === null) record.alerts.push('the pinned tag is gone');
    else if (now !== entry.pin.commit) record.alerts.push(`the pinned tag now names another commit: ${now}`);
    return `releases read: latest ${tag}, published ${day(release.published_at)}`;
  },
  async 'hf-file'(entry, record, { web }) {
    record.address = `https://huggingface.co/api/models/${entry.name}`;
    const model = checked(await web.json(record.address), 'Hugging Face');
    if (!SHA.test(model.sha ?? '')) throw new Error('Hugging Face names no head revision');
    if (model.id && model.id !== entry.name) record.alerts.push(`owner: the repository answers as ${clean(model.id, 80)}`);
    const info = checked(await web.json(`https://huggingface.co/api/models/${entry.name}/paths-info/${model.sha}`, { paths: [entry.pin.path] }), 'the file listing');
    if (!Array.isArray(info)) throw new Error('the file listing gave no list');
    const file = info.find(item => item.path === entry.pin.path);
    Object.assign(record, { latestPublishedAt: model.lastModified, headRevision: model.sha });
    // An empty listing alone does not prove that the file is gone; the repository's own file list must agree.
    if (!file && !(model.siblings?.length > 0 && !model.siblings.some(item => item.rfilename === entry.pin.path))) throw new Error('the file listing does not name the pinned file');
    if (!file) {
      record.alerts.push('the pinned file is gone from the head revision');
      Object.assign(record, { latest: model.sha, newer: true });
      return `Hugging Face read: head ${model.sha}, file missing there`;
    }
    let hash = file.lfs?.oid;
    if (!hash && file.size <= 1_000_000 && file.size === entry.pin.bytes) hash = await web.sha256(`https://huggingface.co/${entry.name}/resolve/${model.sha}/${entry.pin.path}`).catch(() => undefined);
    const same = file.size === entry.pin.bytes && (!hash || hash.toLowerCase() === entry.pin.sha256.toLowerCase());
    Object.assign(record, { latest: same ? record.pinned : model.sha, newer: !same });
    if (!same) record.facts.facts.push(`file at head: ${file.size} bytes, sha256 ${hash ?? 'not published'}; pinned: ${entry.pin.bytes} bytes, ${entry.pin.sha256}`);
    if (same && !hash) record.facts.unread.push('the file has no published SHA-256, only its size was compared');
    return `Hugging Face read: head ${model.sha}, the file there is ${same ? 'the same as the pinned one' : 'different'}`;
  },
  async 'remote-service'(entry, record, { today }) {
    Object.assign(record, { latest: null, newer: false, readOn: entry.pin.readOn });
    record.facts.unread.push('a remote service: a person or an agent reads its changelog and price page');
    return `not read in code on ${today}`;
  },
};

function repositoryUrl(entry) {
  const found = /^(https:\/\/[^/]+\/[\w.-]+\/[\w.-]+?)(?:\.git)?(?:\/.*)?$/.exec(entry.source);
  if (!found) throw new Error('source is no repository address');
  return found[1];
}

async function headFromApi(url, web, failure) {
  const github = /^https:\/\/github\.com\//.test(url) ? repositoryOf(url) : null;
  if (!github) throw failure;
  const answer = checked(await web.json(`${API}repos/${github}/commits/HEAD`).catch(error => {
    throw new Error(`${failure.message}, and the API too (${error.message})`);
  }), 'the API');
  if (!SHA.test(answer.sha ?? '')) throw new Error(`${failure.message}, and the API names no HEAD`);
  return { HEAD: answer.sha };
}

async function compareCommits(entry, record, web) {
  const github = repositoryOf(entry.source);
  if (!github) return;
  try {
    const answer = await web.json(`https://api.github.com/repos/${github}/compare/${record.pinned}...${record.latest}`);
    const files = (answer.files ?? []).map(file => file.filename);
    record.latestPublishedAt = answer.commits?.at(-1)?.commit?.committer?.date ?? null;
    if (files.length >= 300) record.facts.unread.push('GitHub lists 300 changed files at most, so more may have changed');
    record.changedPaths = files.filter(file => RISKY_PATH.test(file)).map(file => clean(file, 160));
    record.facts.facts.push(`${answer.ahead_by} commits ahead, ${answer.behind_by} behind, ${files.length}${files.length >= 300 ? ' or more' : ''} files changed, ${record.changedPaths.length} of them scripts, pages, hooks, lockfiles or licences`);
    if (answer.behind_by > 0) record.facts.findings.push('the pinned commit is not an ancestor of the default branch (history was rewritten)');
    if (files.some(file => /(^|\/)LICEN[CS]E/i.test(file))) record.facts.findings.push('a licence file changed');
  } catch (error) {
    record.facts.unread.push(`changed files not listed (${error.message})`);
  }
}

/** The entries a run looks at: the named ids, all in use, or the ones that are due (up to `ahead` days early). */
export function selectEntries(list, { ids, all, today, ahead = 0 }) {
  const inUse = list.entries.filter(entry => (entry.status === 'current' || entry.status === 'candidate') && entry.kind !== 'unpinned-exception');
  if (ids?.length) {
    const unknown = ids.filter(id => !inUse.some(entry => entry.id === id));
    if (unknown.length > 0) throw new Error(`no entry in use has the id ${unknown.join(', ')}`);
    return inUse.filter(entry => ids.includes(entry.id));
  }
  return all ? inUse : inUse.filter(entry => entry.nextReview <= addDays(today, ahead));
}

/** The ids of the known advisories that a pinned version has itself, brings along, or that a later release says it fixed. */
export function knownAdvisories(alerts) {
  const own = (alerts ?? []).filter(text => /^(?:advisory for the pinned version|security): /.test(text));
  return [...new Set(own.flatMap(text => text.match(/\b(?:CVE|GHSA|PYSEC|MAL|SNYK)-[\w-]+/g) ?? []))];
}

/** Why a row needs more than a new review date; null when it does not. */
export function needOf({ kind, newer, alerts, advisories, pinned, policy }) {
  if (advisories?.[pinned]?.length || alerts.some(text => text.startsWith('security: '))) return 'security';
  if (alerts.some(text => text.startsWith('owner: '))) return 'owner';
  if (alerts.some(text => !/^(?:advisories|unread): /.test(text))) return 'withdrawn';
  if (alerts.length > 0) return 'not fully read';
  if (!newer) return null;
  if (policy.track === 'latest') return 'follows latest';
  return kind === 'npm' || kind === 'pypi' ? 'routine' : 'case for a person';
}

/** GitHub answers 60 anonymous API requests an hour, so the reads that find faults go first and file lists last. */
const ORDER = ['github-release', 'npm', 'pypi', 'git-commit', 'hf-file', 'remote-service'];

/**
 * The reader for one row. A failed GET of a page that a connector can answer is remembered with the way to fetch it,
 * except after a 404: nothing is there. With a folder of answers, a stored one is used after the failure.
 */
function rowReader(web, { id, read, unread, used, answers, now }) {
  const through = as => async (url, body) => {
    try {
      return await web[as](url, body);
    } catch (error) {
      const fetch = body === undefined && !/^404 /.test(error.message) ? fetchFor(url) : null;
      if (!fetch) throw error;
      let why = error.message;
      try {
        const answer = answers ? readStoredAnswer(answers, url, as, now()) : null;
        if (answer) {
          const line = `answer for ${url} fetched by Claude through a connector at ${answer.fetchedAt}`;
          if (!read.includes(line)) read.push(line);
          used.add(url);
          return as === 'page' ? { list: answer.data, next: null, partial: !answer.complete } : answer.data;
        }
      } catch (refusal) {
        why = `${why}; stored answer not used: ${refusal.message}`;
      }
      if (!unread.has(url)) unread.set(url, { url, as, why: clean(why, 200), entries: new Set(), fetch });
      unread.get(url).entries.add(id);
      throw why === error.message ? error : new Error(why);
    }
  };
  return { ...web, json: through('json'), page: through('page') };
}

export async function detect(entries, { today, web = createReader(), remote = lsRemote, clock = () => new Date().toISOString().slice(0, 19) + 'Z', workers = 8, answers, now = () => Date.now() }) {
  const unread = new Map();
  const used = new Set();
  const refs = new Map();
  const refsOf = url => {
    if (!refs.has(url)) refs.set(url, remote(url));
    return refs.get(url);
  };
  const records = new Array(entries.length);
  const queue = entries.map((entry, index) => index).sort((a, b) => ORDER.indexOf(entries[a].kind) - ORDER.indexOf(entries[b].kind));
  let next = 0;
  async function work() {
    while (next < entries.length) {
      const index = queue[next];
      next += 1;
      const entry = entries[index];
      const record = {
        id: entry.id, kind: entry.kind, name: entry.name, status: entry.status, source: entry.source,
        pinned: entry.pin[PIN_FIELD[entry.kind]] ?? null, pinField: PIN_FIELD[entry.kind],
        latest: null, latestPublishedAt: null, pinnedPublishedAt: entry.pin.publishedAt ?? null, newer: false, securityFix: false,
        policy: entry.policy, usedBy: entry.usedBy, ...(entry.putOff ? { putOff: entry.putOff } : {}), ...(entry.falseMatches ? { falseMatches: entry.falseMatches } : {}), alerts: [], advisories: {}, facts: { facts: [], findings: [], read: [], unread: [] }, ok: false, evidence: [],
      };
      const lists = record.facts;
      try {
        const reader = rowReader(web, { id: entry.id, read: lists.read, unread, used, answers, now });
        const line = await READERS[entry.kind](entry, record, { web: reader, refsOf, today });
        record.facts = { ...lists, ...record.facts, read: lists.read, unread: lists.unread };
        const own = record.advisories[record.pinned];
        const next_ = record.advisories[record.latest];
        record.securityFix = Boolean(own?.length && record.newer && own.some(item => !next_?.some(other => other.id === item.id)));
        for (const item of own ?? []) record.alerts.push(`advisory for the pinned version: ${item.id}${item.severity ? ` (${item.severity})` : ''} ${item.summary}`);
        record.read = { url: record.address ?? entry.source, version: record.newest ?? record.headRevision ?? record.latest, at: clock() };
        record.evidence.push(`${today}: ${line} (${record.read.url}, ${record.read.at})`);
        if (own) {
          const [osv, page] = [true, false].map(want => own.filter(item => item.url.startsWith('https://osv.dev/') === want).map(item => item.id).join(', '));
          record.evidence.push(`${today}: osv.dev lists ${osv || 'no advisory'} for ${record.pinned}`);
          if (page) record.evidence.push(`${today}: the project's own page lists ${page} for ${record.pinned}, which osv.dev does not`);
        }
        record.evidence.push(...lists.read.map(text => `${today}: ${text}`));
        record.ok = entry.kind !== 'remote-service';
      } catch (error) {
        Object.assign(record, { problem: clean(error.message, 160) || 'the read failed', newer: false });
      }
      record.need = record.ok ? needOf(record) : null;
      records[index] = record;
    }
  }
  await Promise.all(Array.from({ length: Math.min(workers, entries.length) }, work));
  const unreadPages = [...unread.values()].map(page => ({ ...page, entries: [...page.entries].sort() })).sort((a, b) => (a.url < b.url ? -1 : 1));
  return { schema: 'pins-detect/1', today, records, unreadPages, answersUsed: used.size };
}

export function summarize(result) {
  const { records } = result;
  const newer = records.filter(record => record.ok && record.newer);
  const lines = [`Checked ${records.length} rows on ${result.today}: ${records.filter(record => record.ok && !record.newer).length} with nothing newer, ${newer.length} with something newer, ${records.filter(record => !record.ok).length} not read.`];
  for (const record of records.filter(item => item.ok)) {
    const ids = knownAdvisories(record.alerts);
    if (ids.length > 0) lines.push(`KNOWN ADVISORY  ${record.id} is on ${record.pinned}: ${ids.join(', ')}`);
  }
  for (const record of newer) {
    const short = value => (SHA.test(value ?? '') ? value.slice(0, 10) : value);
    lines.push(`newer  ${record.id} [${record.need}]: ${short(record.pinned)} -> ${short(record.latest)} (${day(record.latestPublishedAt) ?? 'no date'})${record.newest && record.newest !== record.latest ? `, newest ${record.newest} (${day(record.newestPublishedAt)})` : ''}${record.facts.findings.length ? ` FINDINGS: ${record.facts.findings.join('; ')}` : ''}`);
  }
  for (const record of records) for (const alert of record.alerts) lines.push(`alert  ${record.id}: ${alert}`);
  for (const record of records) for (const text of record.facts.unread) lines.push(`unread ${record.id}: ${text}`);
  for (const record of records.filter(item => !item.ok)) lines.push(`FAILED ${record.id}: ${record.problem ?? 'needs a reader'}`);
  const count = result.unreadPages?.length ?? 0;
  if (result.answersUsed) lines.push(`${result.answersUsed} ${result.answersUsed === 1 ? 'answer' : 'answers'} fetched by Claude used.`);
  if (count) lines.push(`${count} ${count === 1 ? 'page was' : 'pages were'} not read (unread-pages.json). Claude can fetch them with a connector; after take-answer.mjs, run again with --answers <the --out folder>.`);
  return lines.join('\n');
}

/** The reminder: what is due by the list alone. The test on the list allows 30 days after the review date. */
export function dueLine(list, today) {
  const entries = selectEntries(list, { all: true });
  const fixes = entries.filter(entry => entry.putOff?.securityFix).map(({ name, putOff: { securityFix: { version, from } } }) =>
    `${name} ${version} ${from ? `can be installed ${from > today ? 'from' : 'since'} ${from}` : 'waits for a decision by a person'}`);
  const waiting = fixes.length > 0 ? ` Security fixes are waiting: ${fixes.join('; ')}.` : '';
  const dates = entries.map(entry => entry.nextReview).sort();
  const due = dates.filter(date => date <= today);
  if (due.length === 0) return `No tested pin is due for review.${dates.length > 0 ? ` The next date is ${dates[0]}.` : ''}${waiting}`;
  const red = addDays(due[0], 31);
  return `${due.length} tested ${due.length === 1 ? 'pin is' : 'pins are'} due for review, the oldest since ${due[0]}. The tests fail ${red > today ? 'from' : 'since'} ${red}.${waiting}`;
}

export function parseArgs(argv) {
  const options = { root: process.cwd(), today: new Date().toISOString().slice(0, 10), ids: undefined, due: false, all: false, gh: false, ahead: 0, out: undefined, answers: undefined };
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index];
    if (name === '--all' || name === '--gh' || name === '--due') { options[name.slice(2)] = true; continue; }
    const value = argv[index + 1];
    if (!['--root', '--today', '--ids', '--ahead', '--out', '--answers'].includes(name) || value === undefined) throw new Error(`unknown or incomplete option ${name}`);
    index += 1;
    if (name === '--ids') options.ids = value.split(',').map(id => id.trim()).filter(Boolean);
    else if (name === '--ahead') options.ahead = Number(value);
    else options[name.slice(2)] = value;
  }
  if (!options.out && !options.due) throw new Error('--out <folder> is required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(options.today) || Number.isNaN(Date.parse(options.today))) throw new Error('--today must be YYYY-MM-DD');
  if (!Number.isInteger(options.ahead) || options.ahead < 0 || options.ahead > 60) throw new Error('--ahead must be 0 to 60 days');
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const list = JSON.parse(fs.readFileSync(path.join(options.root, 'registry/tested-pins.json'), 'utf8'));
  if (options.due) {
    console.log(dueLine(list, options.today));
    return;
  }
  const result = await detect(selectEntries(list, options), { today: options.today, web: createReader({ gh: options.gh }), answers: options.answers });
  fs.mkdirSync(options.out, { recursive: true });
  const save = (name, data) => fs.writeFileSync(path.join(options.out, name), JSON.stringify(data, null, 2) + '\n');
  save('detect.json', result);
  save('unread-pages.json', { version: 1, today: result.today, pages: result.unreadPages });
  console.log(summarize(result));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
