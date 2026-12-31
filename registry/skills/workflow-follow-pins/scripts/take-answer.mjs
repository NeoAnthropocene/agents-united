/**
 * Take one answer for a page that detect-pins.mjs could not read, fetched by Claude through a connector.
 *
 *   node take-answer.mjs --out <folder> --url <url> --result <file> [--sha256 <hash>] [--today YYYY-MM-DD] [--replace]
 *
 * <out>/unread-pages.json says for each page how to fetch it (`fetch`). Release and advisory lists come from the typed
 * GitHub records of the Firecrawl connector: <file> is the JSON that its `extract` command printed, and --sha256 the hash
 * it printed beside it. commits/HEAD comes from a scraped page: <file> is that result. The answer is outside data: only a
 * listed address can be answered, the shape is checked, and no address inside it is ever read.
 * Writes <folder>/answers/<SHA-256 of the url>.json. Exit 0 accepted, 1 refused, 2 bad use. No network.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_AGE_MS = 24 * 3_600_000;
const SHA = /^[0-9a-f]{40}$/;
const ENTITIES = { lt: '<', gt: '>', quot: '"', amp: '&', '#39': "'" };

const clean = (text, max = 200) => String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const hash = text => createHash('sha256').update(text).digest('hex');
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const answerFile = (out, url) => path.join(out, 'answers', `${hash(url)}.json`);

/** What is at the path, without following a link; null when nothing is there. */
function look(file) {
  try {
    return fs.lstatSync(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error('the file cannot be looked at');
  }
}

function readText(file, what, max = MAX_BYTES) {
  const found = look(file);
  if (!found) throw new Error(`${what} is not there`);
  if (!found.isFile()) throw new Error(`${what} is not a regular file`);
  if (found.size > max) throw new Error(`${what} is larger than ${max / 1024 / 1024} MB`);
  return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
}

function parse(text, what) {
  try {
    return JSON.parse(text);
  } catch {
    // The message of the parser quotes the text, so it is not passed on.
    throw new Error(`${what} is not complete JSON`);
  }
}

/** What the release search looks for. detect-pins.mjs searches with these; the extract command keeps the lines they hit. */
export const FIX_ID = /CVE-\d{4}-\d{3,}|GHSA(?:-[0-9a-z]{4}){3}/g;
export const FIX_WORDS = /security|vulnerab|prototype pollution|path traversal|redos|\bxss\b|\brce\b|code execution|sandbox escape|\bssrf\b/i;

const NOTE_LINES = `[(.body // "") | split("\\n")[] | select(test(${JSON.stringify(`${FIX_ID.source}|${FIX_WORDS.source}`)}; "i"))] | join("\\n")`;

const text = value => typeof value === 'string' && value !== '';
const textOrNull = value => value === null || typeof value === 'string';

function need(holds, reason) {
  if (!holds) throw new Error(reason);
}

/** The repository of a record is the asked one. */
function needRepository(data, repository) {
  need(isObject(data), 'the answer is no object');
  need(typeof data.repo === 'string' && data.repo.toLowerCase() === repository, 'the answer names another repository');
}

/**
 * The pages that can be answered. `capability`, `options` and `program` say how to fetch one; `read` checks an answer and
 * maps it, here only, to the fields that detect-pins.mjs reads from GitHub.
 */
const KINDS = {
  'security-advisories?state=published&per_page=100': {
    as: 'page',
    capability: 'repositories/repo_advisories',
    options: { per_page: 100 },
    program: '{repo, count, next_cursor, advisories: [.advisories[] | {ghsa_id, severity, state, summary, html_url, withdrawn_at, packages: [.packages[] | {name, vulnerable_version_range, first_patched_version}]}]}',
    read(data, repository) {
      needRepository(data, repository);
      need(Array.isArray(data.advisories) && data.count === data.advisories.length, 'the count does not fit the advisories');
      need(textOrNull(data.next_cursor), 'the answer lacks next_cursor');
      for (const item of data.advisories) {
        need(isObject(item) && /^GHSA(-[0-9a-z]{4}){3}$/i.test(item.ghsa_id), 'an advisory lacks a ghsa_id');
        need(textOrNull(item.severity), 'an advisory lacks its severity');
        need(item.state === 'published' || item.state === 'withdrawn', 'an advisory has no known state');
        need(Array.isArray(item.packages) && item.packages.every(row => isObject(row) && text(row.name) && textOrNull(row.vulnerable_version_range) && textOrNull(row.first_patched_version)), 'an advisory lacks its packages');
        need(String(item.html_url).toLowerCase() === `https://github.com/${repository}/security/advisories/${item.ghsa_id}`.toLowerCase(), 'an html_url is not of this advisory in this repository');
      }
      // The API is asked for published advisories only, so a withdrawn one is left out here too.
      const list = data.advisories.filter(item => item.state === 'published' && !item.withdrawn_at).map(item => ({
        ghsa_id: item.ghsa_id, severity: item.severity, summary: item.summary, html_url: item.html_url,
        vulnerabilities: item.packages.map(row => ({ package: { name: row.name }, vulnerable_version_range: row.vulnerable_version_range, patched_versions: row.first_patched_version })),
      }));
      return { data: list, complete: data.next_cursor === null };
    },
  },
  'releases?per_page=100': {
    as: 'page',
    capability: 'repositories/releases',
    options: { per_page: 100 },
    program: `{repo, page, has_next, count, releases: [.releases[] | {tag_name, published_at, created_at, source_url, body: (${NOTE_LINES})}]}`,
    read(data, repository) {
      needRepository(data, repository);
      need(data.page === 1, 'this is not the first page');
      need(typeof data.has_next === 'boolean', 'the answer lacks has_next');
      need(Array.isArray(data.releases) && data.count === data.releases.length, 'the count does not fit the releases');
      return { data: data.releases.map(item => release(item, repository)), complete: data.has_next === false };
    },
  },
  'releases/latest': {
    as: 'json',
    capability: 'repositories/latest_release',
    options: {},
    program: '{found, repo, release: (if .release == null then null else (.release | {tag_name, published_at, source_url}) end)}',
    read(data, repository) {
      needRepository(data, repository);
      need(data.found === true && isObject(data.release), 'the answer names no release');
      return { data: release(data.release, repository), complete: true };
    },
  },
  // No record of the connector names the head, so this one page is scraped. The hash comes first in it.
  'commits/HEAD': {
    as: 'json',
    tool: 'firecrawl_scrape',
    read(data, repository) {
      need(isObject(data), 'the answer is no object');
      need(data.message === undefined && data.error === undefined, 'the answer carries an error of GitHub');
      need(SHA.test(data.sha ?? ''), 'the answer lacks a sha of 40 hex characters');
      need(String(data.html_url).toLowerCase() === `https://github.com/${repository}/commit/${data.sha}`, 'the html_url is not of this commit in this repository');
      return { data: { sha: data.sha, html_url: data.html_url }, complete: true };
    },
  },
};

function release(item, repository) {
  need(isObject(item) && text(item.tag_name), 'a release lacks its tag_name');
  need(String(item.source_url).toLowerCase().startsWith(`https://github.com/${repository}/releases/tag/`), 'a source_url is not of this repository');
  return { tag_name: item.tag_name, published_at: item.published_at, created_at: item.created_at, body: item.body, html_url: item.source_url };
}

/** The kind of an address and its repository; the name is checked strictly, because it goes into a call and a command. */
function kindOf(url) {
  const found = /^https:\/\/api\.github\.com\/repos\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.\.?\/)[A-Za-z0-9._-]{1,100})\/(.+)$/.exec(url);
  const kind = found && Object.hasOwn(KINDS, found[2]) ? KINDS[found[2]] : null;
  return kind && { ...kind, name: found[1], repository: found[1].toLowerCase() };
}

/** How Claude fetches a listed page; null for a page that cannot be answered. Built from the address only. */
export function fetchFor(url) {
  const kind = kindOf(url);
  if (!kind) return null;
  if (kind.tool) return { tool: kind.tool, options: { url, formats: ['rawHtml'], maxAge: 0 } };
  return {
    provider: 'github-com',
    capability: kind.capability,
    options: { repo: kind.name, ...kind.options },
    extract: `jq -c '.data.alexandria[0].data | ${kind.program}' response.json > answer.json && sha256sum answer.json && cat answer.json`,
  };
}

/** Checks an answer and returns what detect-pins.mjs reads, and whether nothing follows it. Throws the reason. */
function readShape(url, as, data) {
  const kind = kindOf(url);
  need(kind && kind.as === as, 'this kind of address cannot be answered');
  return kind.read(data, kind.repository);
}

/** Two addresses are the same when only an ending slash differs. */
function sameAddress(left, right) {
  const plain = text => {
    try {
      const address = new URL(text);
      address.pathname = address.pathname.replace(/\/+$/, '');
      return address.href;
    } catch {
      return null;
    }
  };
  return plain(left) !== null && plain(left) === plain(right);
}

/** A connector may hand the answer over in one json code fence or one pre element; nothing else may stand around it. */
function unwrap(text) {
  const trimmed = text.trim();
  const fenced = /^```json[ \t]*\r?\n([\s\S]*?)\r?\n```$/.exec(trimmed);
  if (fenced) return fenced[1];
  const element = /^<pre(?:\s[^<>]*)?>([\s\S]*)<\/pre>$/i.exec(trimmed);
  if (element && !/<\/?pre/i.test(element[1])) return element[1].replace(/&(lt|gt|quot|amp|#39);/g, (all, name) => ENTITIES[name]);
  return trimmed;
}

/** The records that the extract command printed. Their hash shows that the file holds what the command printed. */
function readRecords(file, printed) {
  need(text(printed), '--sha256 is needed for this page');
  readText(file, 'the result file');
  // The command ends its one line with a line break; a saved copy may have it, lack it or write it as CRLF.
  const saved = fs.readFileSync(file, 'utf8').replace(/\r?\n$/, '');
  need(hash(`${saved}\n`) === printed.toLowerCase(), 'the sha256 of the file does not match --sha256');
  return { data: parse(saved, 'the result file'), via: 'connector records' };
}

/** The answer in a scraped page, or the bare one, and the way it came. */
function readScrape(file, url) {
  const whole = parse(readText(file, 'the result file'), 'the result file');
  if (!isObject(whole) || !isObject(whole.metadata) || ![whole.rawHtml, whole.markdown].some(item => typeof item === 'string')) {
    return { data: whole, via: 'text' };
  }
  const named = [whole.metadata.sourceURL, whole.metadata.url].filter(item => item !== undefined);
  need(named.length > 0 && named.every(item => sameAddress(item, url)), 'the result is for another address');
  need(whole.metadata.statusCode === 200, `the status of the fetch was ${clean(whole.metadata.statusCode, 10) || 'not named'}, not 200`);
  return { data: parse(unwrap(typeof whole.rawHtml === 'string' ? whole.rawHtml : whole.markdown), 'the answer'), via: 'connector result' };
}

function answersFolder(out) {
  const folder = path.join(out, 'answers');
  const found = look(folder);
  if (found && !found.isDirectory()) throw new Error('answers is not a folder');
  return { folder, found: Boolean(found) };
}

/** The stored answer for an address, checked again; null when there is none, and a reason when it cannot be used. */
export function readStoredAnswer(out, url, as, now) {
  if (!answersFolder(out).found || !look(answerFile(out, url))) return null;
  // Written out again with its wrapper, an answer can be somewhat larger than the file it came from.
  const stored = parse(readText(answerFile(out, url), 'the stored answer', 2 * MAX_BYTES), 'the stored answer');
  if (stored?.version !== 1 || stored.url !== url || stored.as !== as) throw new Error('the stored answer is for another page');
  if (stored.sha256 !== hash(JSON.stringify(stored.data) ?? '')) throw new Error('the sha256 of the stored answer does not match');
  const { data, complete } = readShape(url, as, stored.data);
  const age = now - Date.parse(stored.fetchedAt);
  if (Number.isNaN(age)) throw new Error('the stored answer names no time');
  if (age < 0) throw new Error('the stored answer is from the future');
  if (age > MAX_AGE_MS) throw new Error('the stored answer is older than 24 hours');
  return { data, complete: complete && stored.complete === true, fetchedAt: new Date(Date.parse(stored.fetchedAt)).toISOString() };
}

export function takeAnswer({ out, url, result, sha256: printed, today, replace = false, now = () => Date.now() }) {
  try {
    const list = parse(readText(path.join(out, 'unread-pages.json'), 'unread-pages.json'), 'unread-pages.json');
    if (today && list?.today !== today) throw new Error('unread-pages.json is of another day');
    const page = list?.pages?.find(item => item?.url === url);
    if (!page) throw new Error('the address is not in unread-pages.json');
    const fetched = fetchFor(url);
    if (!fetched || kindOf(url).as !== page.as) throw new Error('this kind of address cannot be answered');
    const { data, via } = fetched.tool ? readScrape(result, url) : readRecords(result, printed);
    const { complete } = readShape(url, page.as, data);
    const sha256 = hash(JSON.stringify(data));
    const { folder } = answersFolder(out);
    const file = answerFile(out, url);
    const old = look(file);
    if (old && !old.isFile()) throw new Error('the stored answer is not a regular file');
    if (old && !replace && parse(readText(file, 'the stored answer', 2 * MAX_BYTES), 'the stored answer')?.sha256 !== sha256) {
      throw new Error('another answer is stored for this page; --replace overwrites it');
    }
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ version: 1, url, as: page.as, complete, via, fetchedAt: new Date(now()).toISOString(), sha256, data }) + '\n');
    return { accepted: true, complete };
  } catch (error) {
    return { accepted: false, reason: clean(error.message) };
  }
}

export function parseArgs(argv) {
  const options = { replace: false };
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index];
    if (name === '--replace') { options.replace = true; continue; }
    const value = argv[index + 1];
    if (!['--out', '--url', '--result', '--sha256', '--today'].includes(name) || value === undefined) throw new Error(`unknown or incomplete option ${clean(name, 40)}`);
    index += 1;
    options[name.slice(2)] = value;
  }
  if (!options.out || !options.url || !options.result) throw new Error('--out <folder>, --url <url> and --result <file> are required');
  if (options.today && !/^\d{4}-\d{2}-\d{2}$/.test(options.today)) throw new Error('--today must be YYYY-MM-DD');
  return options;
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
    return;
  }
  const answer = takeAnswer(options);
  if (answer.accepted) {
    console.log(answer.complete ? 'accepted' : 'accepted, but the list may go on, so it does not count as complete');
    return;
  }
  console.error(`refused: ${answer.reason}`);
  process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
