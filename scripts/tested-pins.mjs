/**
 * ADR 0085 - validate the shared tested pins and generate the human-readable page.
 *
 *   node scripts/tested-pins.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const LIST = 'registry/tested-pins.json';
const PAGE = 'registry/tested-pins.md';
const DAY_MS = 86_400_000;
const PIN_VALUES = {
  'github-release': 'tag',
  npm: 'version',
  pypi: 'version',
  'hf-file': 'revision',
  'git-commit': 'commit',
  'remote-service': null,
  'unpinned-exception': null,
};
const KINDS = Object.keys(PIN_VALUES);
const STATUSES = ['current', 'candidate', 'held', 'retired'];
const ENTRY_KEYS = new Set([
  'id', 'kind', 'name', 'source', 'pin', 'licence', 'usedBy', 'checked', 'policy', 'nextReview', 'status', 'packages', 'notes', 'putOff', 'falseMatches',
]);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim().length > 0;
const isCount = value => Number.isInteger(value) && value >= 0;
const isSha256 = value => typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value);
const isInUse = entry => entry.status === 'current' || entry.status === 'candidate';
const readText = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

function pinnedValue(entry) {
  const key = Object.hasOwn(PIN_VALUES, entry.kind) ? PIN_VALUES[entry.kind] : null;
  return key ? entry.pin?.[key] : undefined;
}

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function isHttps(value) {
  return typeof value === 'string' && /^https:\/\//i.test(value) && URL.canParse(value);
}

function isRepoPath(value) {
  return isText(value) && !/[\\:\0]/.test(value)
    && value.split('/').every(part => part && part !== '.' && part !== '..');
}

function isInside(root, file) {
  const relative = path.relative(root, file);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function validateLatestPolicy(policy, root, check) {
  check(policy.minAgeDays === undefined, 'policy.minAgeDays cannot be combined with policy.track');
  if (!check(isObject(policy.decided), 'policy.decided is required for policy.track latest')) return;
  validateDecision(policy.decided, 'policy.decided', root, check);
}

/** A person's decision: who, when, and the ADR that records it. */
function validateDecision(decision, label, root, check) {
  check(isText(decision.by), label + '.by must be a non-empty string');
  check(isDate(decision.on), label + '.on must be a valid YYYY-MM-DD date');
  if (!check(isRepoPath(decision.adr), label + '.adr must be a repository-relative path')) return;
  try {
    const realRoot = fs.realpathSync(root);
    const adr = fs.realpathSync(path.join(realRoot, decision.adr));
    check(isInside(realRoot, adr) && fs.statSync(adr).isFile(), label + '.adr must be a file inside the repository');
  } catch {
    check(false, label + '.adr cannot be resolved: ' + decision.adr);
  }
}

/** The minimum age lifted for one version only: it ends by itself when the pin moves. */
function validateAgeLifted({ policy, pin, checked }, isRegistryPackage, root, check) {
  const lifted = policy.ageLifted;
  if (!check(isObject(lifted) && isRegistryPackage && policy.track === undefined,
    'policy.ageLifted must be an object and is only allowed for npm and pypi without policy.track')) return;
  check(isText(lifted.version) && lifted.version === pin?.version, 'policy.ageLifted.version must be the pinned version; remove policy.ageLifted when the pin moves');
  validateDecision(lifted, 'policy.ageLifted', root, check);
  if (isDate(lifted.on) && isDate(checked?.on)) check(lifted.on <= checked.on, 'checked.on is before policy.ageLifted.on');
}

/** Require token boundaries at the alphanumeric ends of a literal match. */
function containsToken(haystack, needle) {
  const checkStart = /^[0-9A-Za-z]/.test(needle);
  const checkEnd = /[0-9A-Za-z]$/.test(needle);
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + 1)) {
    const end = at + needle.length;
    if (checkStart && /(?:[0-9A-Za-z_]|\d\.)$/.test(haystack.slice(Math.max(0, at - 2), at))) continue;
    if (checkEnd && /^(?:[0-9A-Za-z_+-]|\.[0-9A-Za-z])/.test(haystack.slice(end, end + 2))) continue;
    return true;
  }
  return false;
}

/** Whether `stackEntry.packages[].files[]` or `stackEntry.files[]` holds a file row matching `entry`. */
function hasFileRow(stackEntry, entry) {
  if (!isObject(stackEntry)) return false;
  const { pin } = entry;
  const rows = [
    ...(Array.isArray(stackEntry.files) ? stackEntry.files : []),
    ...(Array.isArray(stackEntry.packages) ? stackEntry.packages.flatMap(pkg => Array.isArray(pkg?.files) ? pkg.files : []) : []),
  ];
  return rows.some(row => isObject(row) && row.repo === entry.name && row.revision === pin.revision && row.path === pin.path
    && row.bytes === pin.bytes && typeof row.sha256 === 'string' && typeof pin.sha256 === 'string'
    && row.sha256.toLowerCase() === pin.sha256.toLowerCase());
}

function validatePin(kind, pin, minAgeDays, check) {
  if (!check(isObject(pin), 'pin must be an object')) return;
  const valueKey = PIN_VALUES[kind];
  if (valueKey) {
    check(isText(pin[valueKey]), 'pin.' + valueKey + ' must be a non-empty string');
  }
  if (['npm', 'pypi', 'github-release'].includes(kind) || minAgeDays !== undefined || pin.publishedAt !== undefined) {
    check(isDate(pin.publishedAt), 'pin.publishedAt must be a valid YYYY-MM-DD date');
  }
  if (kind === 'github-release' || kind === 'git-commit') {
    check(typeof pin.commit === 'string' && /^[0-9a-f]{40}$/.test(pin.commit), 'pin.commit must be 40 lowercase hex characters');
  }
  if (kind === 'github-release') {
    if (pin.assets !== undefined) {
      check(Array.isArray(pin.assets) && pin.assets.every(asset =>
        isObject(asset) && isText(asset.file) && isCount(asset.bytes) && isSha256(asset.sha256)),
      'pin.assets must contain files with byte counts and SHA-256 hashes');
    }
  }
  if (kind === 'hf-file') {
    check(typeof pin.revision === 'string' && /^[0-9a-f]{40}$/.test(pin.revision), 'pin.revision must be 40 lowercase hex characters');
    check(isText(pin.path), 'pin.path must be a non-empty string');
    check(isCount(pin.bytes), 'pin.bytes must be a non-negative integer');
    check(isSha256(pin.sha256), 'pin.sha256 must be a SHA-256 hash');
  }
  if (kind === 'remote-service') {
    check(isDate(pin.readOn), 'pin.readOn must be a valid YYYY-MM-DD date');
    for (const key of ['changelog', 'pricePage']) {
      if (pin[key] !== undefined) check(isText(pin[key]), 'pin.' + key + ' must be a non-empty string');
    }
  }
  if (kind === 'unpinned-exception') {
    for (const key of Object.keys(pin)) {
      check(['date', 'reason', 'risk'].includes(key), 'unknown pin key ' + key);
    }
    check(isDate(pin.date), 'pin.date must be a valid YYYY-MM-DD date');
    check(isText(pin.reason), 'pin.reason must be a non-empty string');
    check(isText(pin.risk), 'pin.risk must be a non-empty string');
  }
}

function validatePutOff({ putOff, nextReview, status }, check) {
  if (!check(isInUse({ status }), 'putOff is only allowed on entries in use')) return;
  if (!check(isObject(putOff), 'putOff must be an object')) return;
  for (const key of Object.keys(putOff)) check(['since', 'times', 'reason', 'securityFix'].includes(key), 'unknown putOff key ' + key);
  if (check(isDate(putOff.since), 'putOff.since must be a valid YYYY-MM-DD date') && isDate(nextReview)) {
    check(putOff.since < nextReview, 'putOff.since must be before nextReview');
  }
  check(isCount(putOff.times) && putOff.times >= 1, 'putOff.times must be an integer of at least 1');
  check(isText(putOff.reason), 'putOff.reason must be a non-empty string');
  if (putOff.securityFix === undefined) return;
  const { version, from, ...rest } = isObject(putOff.securityFix) ? putOff.securityFix : {};
  check(isText(version) && (from === undefined || isDate(from)) && Object.keys(rest).length === 0, 'putOff.securityFix must be { version, from? } with a YYYY-MM-DD date');
}

/** Advisories that a person judged to be about another package; the review script does not count them. */
function validateFalseMatches(items, check) {
  if (!check(Array.isArray(items) && items.length > 0, 'falseMatches must be a non-empty array')) return;
  for (const item of items) {
    if (!check(isObject(item), 'falseMatches must contain objects')) continue;
    for (const key of Object.keys(item)) check(['id', 'on', 'why'].includes(key), 'unknown falseMatches key ' + key);
    check(/^(?:CVE|GHSA|PYSEC|MAL|SNYK)-[\w-]+$/.test(item.id), 'falseMatches.id must be the id of an advisory');
    check(isDate(item.on), 'falseMatches.on must be a valid YYYY-MM-DD date');
    check(isText(item.why), 'falseMatches.why must be a non-empty string');
  }
}

/**
 * Validate the list and its Skill references. Review staleness is checked separately.
 * @param {unknown} list
 * @param {{ root: string }} options
 * @returns {string[]}
 */
export function validateList(list, { root }) {
  if (!isObject(list)) return ['The list must be an object'];
  const errors = [];
  const seen = new Set();

  function checkAt(label) {
    return (valid, message) => {
      if (!valid) errors.push(label + ': ' + message);
      return valid;
    };
  }

  function checkReference(file, match, check) {
    if (!check(isRepoPath(file), 'path must be repository-relative with forward slashes')) return;
    if (!check(isText(match), 'match text must be a non-empty string')) return;
    let text;
    try {
      const realRoot = fs.realpathSync(root);
      const realFile = fs.realpathSync(path.join(realRoot, file));
      if (!check(isInside(realRoot, realFile), file + ' must be inside the repository')) return;
      if (!check(fs.statSync(realFile).isFile(), file + ' must be a file')) return;
      text = readText(realFile);
    } catch {
      check(false, 'cannot read ' + file);
      return;
    }
    check(containsToken(text, match), file + ' is missing match ' + JSON.stringify(match));
  }

  /** An hf-file pin may point at the stack file row it was copied from: the same repo, revision, path, bytes and SHA-256. */
  function checkStackRef(entry, check) {
    const ref = entry.pin.stackRef;
    if (!check(isObject(ref) && Object.keys(ref).every(key => key === 'path' || key === 'entry') && isText(ref.path) && isText(ref.entry),
      'pin.stackRef must be an object with a path and an entry')) return;
    if (!check(isRepoPath(ref.path), 'pin.stackRef.path must be repository-relative with forward slashes')) return;
    let stack;
    try {
      const realRoot = fs.realpathSync(root);
      const realFile = fs.realpathSync(path.join(realRoot, ref.path));
      if (!check(isInside(realRoot, realFile), 'pin.stackRef.path ' + ref.path + ' must be inside the repository')) return;
      if (!check(fs.statSync(realFile).isFile(), 'pin.stackRef.path ' + ref.path + ' must be a file')) return;
      stack = JSON.parse(readText(realFile));
    } catch {
      check(false, 'pin.stackRef: cannot read ' + ref.path + ' as JSON');
      return;
    }
    if (!check(isObject(stack) && Array.isArray(stack.entries), 'pin.stackRef: ' + ref.path + ' needs an entries array')) return;
    const matches = stack.entries.filter(item => isObject(item) && item.id === ref.entry);
    if (!check(matches.length === 1, 'pin.stackRef: ' + ref.path + ' must have exactly one entry with id ' + ref.entry)) return;
    check(hasFileRow(matches[0], entry),
      'pin.stackRef: entry ' + ref.entry + ' in ' + ref.path + ' has no file row matching this pin (repo, revision, path, bytes, sha256)');
  }

  const checkList = checkAt(LIST);
  checkList(list.schema === 'tested-pins/1', 'schema must be tested-pins/1');
  for (const key of Object.keys(list)) {
    checkList(['schema', 'entries', 'exemptions'].includes(key), 'unknown key ' + key);
  }
  if (checkList(Array.isArray(list.entries), 'entries must be an array')) {
    list.entries.forEach((entry, index) => {
      const check = checkAt(isText(entry?.id) ? entry.id : 'entries[' + index + ']');
      if (!check(isObject(entry), 'entry must be an object')) return;
      for (const key of Object.keys(entry)) check(ENTRY_KEYS.has(key), 'unknown entry key ' + key);
      if (check(typeof entry.id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id), 'id must be lowercase kebab-case')) {
        check(!seen.has(entry.id), 'duplicate id');
        seen.add(entry.id);
      }
      const { checked, policy } = entry;
      const minAgeDays = policy?.minAgeDays;
      if (check(KINDS.includes(entry.kind), 'unknown kind')) validatePin(entry.kind, entry.pin, minAgeDays, check);
      check(STATUSES.includes(entry.status), 'unknown status');
      if (isObject(entry.pin) && Object.hasOwn(entry.pin, 'stackRef')) {
        const refOk = check(entry.kind === 'hf-file', 'pin.stackRef is only allowed on hf-file entries')
          && check(isInUse(entry), 'pin.stackRef is not allowed on held or retired entries');
        if (refOk) checkStackRef(entry, check);
      }
      check(isText(entry.name), 'name must be a non-empty string');
      check(isHttps(entry.source), 'source must be an HTTPS URL');
      check(isObject(entry.licence) && isText(entry.licence.spdx), 'licence.spdx must be a non-empty string');
      if (entry.licence?.note !== undefined) check(isText(entry.licence.note), 'licence.note must be a non-empty string');
      if (entry.licence?.spdx === 'NOASSERTION') check(isText(entry.licence.note), 'licence NOASSERTION requires a note');
      if (entry.packages !== undefined) {
        check(Array.isArray(entry.packages) && entry.packages.every(isText), 'packages must be an array of package names');
      }
      if (entry.status === 'held') {
        check(isText(entry.notes), 'held entries must record the refusal reason in notes');
      } else if (entry.notes !== undefined) {
        check(isText(entry.notes), 'notes must be a non-empty string');
      }
      check(isDate(entry.nextReview), 'nextReview must be a valid YYYY-MM-DD date');

      check(isObject(checked) && isDate(checked.on), 'checked.on must be a valid YYYY-MM-DD date');
      check(isText(checked?.by), 'checked.by must be a non-empty string');
      check(isText(checked?.method), 'checked.method must be a non-empty string');
      if (check(Array.isArray(checked?.evidence) && checked.evidence.every(isText),
        'checked.evidence must be an array of non-empty evidence strings') && entry.status === 'current') {
        check(checked.evidence.length > 0, 'checked.evidence must include evidence for a current pin');
      }
      if (entry.kind === 'unpinned-exception') {
        check(entry.id === 'comfyui-core' && entry.name === 'Comfy-Org/ComfyUI', 'unpinned-exception is allowed only for comfyui-core (Comfy-Org/ComfyUI), by the decision of 2026-12-02');
      }
      const isRegistryPackage = entry.kind === 'npm' || entry.kind === 'pypi';
      const cadence = isRegistryPackage ? 'weekly' : 'monthly';
      check(isObject(policy) && policy.cadence === cadence, 'policy.cadence must be ' + cadence + ' for ' + entry.kind);
      if (policy?.track !== undefined) {
        if (check(isRegistryPackage && policy.track === 'latest', 'policy.track must be latest and is only allowed for npm and pypi')) {
          validateLatestPolicy(policy, root, check);
        }
      } else if (isRegistryPackage) {
        check(isCount(minAgeDays) && minAgeDays >= 14, 'policy.minAgeDays must be an integer of at least 14 for npm and pypi');
      } else if (entry.kind === 'github-release' && entry.name === 'leejet/stable-diffusion.cpp') {
        check(isCount(minAgeDays) && minAgeDays >= 7, 'policy.minAgeDays must be an integer of at least 7 for leejet/stable-diffusion.cpp');
      } else if (minAgeDays !== undefined) {
        check(isCount(minAgeDays), 'policy.minAgeDays must be a non-negative integer');
      }
      if (policy?.ageLifted !== undefined) validateAgeLifted(entry, isRegistryPackage, root, check);
      else if (policy?.track !== 'latest' && entry.status === 'current' && isCount(minAgeDays) && isDate(entry.pin?.publishedAt) && isDate(checked?.on)) {
        check(Date.parse(entry.pin.publishedAt) + minAgeDays * DAY_MS <= Date.parse(checked.on),
          'pin did not meet policy.minAgeDays when checked');
      }
      if (policy?.humanReview !== undefined) check(typeof policy.humanReview === 'boolean', 'policy.humanReview must be a boolean');

      if (entry.putOff !== undefined) validatePutOff(entry, check);
      if (entry.falseMatches !== undefined) validateFalseMatches(entry.falseMatches, check);

      if (!check(Array.isArray(entry.usedBy), 'usedBy must be an array')) return;
      if (entry.status === 'current') {
        check(entry.usedBy.length > 0, 'current entries must have at least one usedBy');
      } else if (entry.status === 'held' || entry.status === 'retired') {
        check(entry.usedBy.length === 0, entry.status + ' entries must have empty usedBy');
      }
      if (isInUse(entry)) {
        const value = pinnedValue(entry);
        for (const use of entry.usedBy) {
          if (!check(isObject(use), 'usedBy must contain objects with path and match')) continue;
          checkReference(use.path, use.match, check);
          if (isText(value) && isText(use.match)) {
            check(containsToken(use.match, value), use.path + ': usedBy.match must contain the pin ' + value);
          }
        }
      }
    });
  }
  if (checkList(Array.isArray(list.exemptions), 'exemptions must be an array')) {
    list.exemptions.forEach((exemption, index) => {
      const check = checkAt('exemptions[' + index + ']');
      if (!check(isObject(exemption), 'exemption must be an object')) return;
      check(isText(exemption.reason), 'reason must be a non-empty string');
      checkReference(exemption.path, exemption.text, check);
    });
  }
  return errors;
}

/** IDs of current or candidate pins past the review cutoff in UTC calendar days. */
export function staleEntries(list, today, days = 30) {
  const cutoff = Math.floor(new Date(today).getTime() / DAY_MS) * DAY_MS - days * DAY_MS;
  return list.entries.filter(entry => isInUse(entry) && Date.parse(entry.nextReview) < cutoff)
    .map(entry => entry.id);
}

export const VERSION = String.raw`\d+(?:\.\d+){1,3}(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*|(?:a|b|rc|\.post|\.dev)\d+)?(?:\+[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?`;
const JS_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.ts']);
const TEXT_EXTENSIONS = new Set([
  ...JS_EXTENSIONS, '.md', '.json', '.py', '.yaml', '.yml', '.toml', '.txt', '.sh', '.ps1', '.bat', '.cmd', '.jsx', '.tsx',
]);
const AT_PIN = String.raw`(?<![#\w@.-])((?:@[A-Za-z0-9][\w.-]*/)?[A-Za-z0-9][\w.-]*)@(${VERSION})(?!\w|\.[0-9A-Za-z])`;
const EQUALS_PIN = String.raw`([A-Za-z0-9][\w.-]*)==v?(${VERSION})(?!\w|\.[0-9A-Za-z])`;
const DEPENDENCY_PIN = String.raw`["']?(@?[A-Za-z0-9][\w./-]*)["']?\s*:\s*["'](${VERSION})["']`;
const CONSTANT_PIN = String.raw`\b((?:[A-Z][A-Z0-9_]*_)?(?:VERSION|PIN))\s*=\s*["'](${VERSION})["']`;
const QUOTED_STRING = String.raw`"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'`;
const VERSION_ARRAY = new RegExp(String.raw`\b([A-Z][A-Z0-9_]*_VERSIONS)\s*=\s*(?:Object\.freeze\(\s*)?\[((?:[^"'\]]|${QUOTED_STRING})*)\]`, 'dgs');
const EXACT_VERSION = new RegExp('^' + VERSION + '$');

/** Find literal download pins, dependency map values, and version constants and arrays in one file. */
export function findPinStrings(text, file) {
  const extension = path.extname(file).toLowerCase();
  const hasConstants = extension === '.py' || JS_EXTENSIONS.has(extension);
  const patterns = [AT_PIN, EQUALS_PIN];
  if (extension === '.json' || JS_EXTENSIONS.has(extension)) patterns.push(DEPENDENCY_PIN);
  if (hasConstants) patterns.push(CONSTANT_PIN);

  const hits = [];
  for (const pattern of patterns) {
    for (const match of text.matchAll(new RegExp(pattern, 'g'))) {
      const [text, name, version] = match;
      if (pattern === DEPENDENCY_PIN && name === 'version') continue;
      hits.push({ name, version, text, index: match.index });
    }
  }
  if (hasConstants) {
    for (const array of text.matchAll(VERSION_ARRAY)) {
      const [, name, elements] = array;
      const [start] = array.indices[2];
      for (const literal of elements.matchAll(new RegExp(QUOTED_STRING, 'gs'))) {
        const [text] = literal;
        const version = text.slice(1, -1);
        if (EXACT_VERSION.test(version)) hits.push({ name, version, text, index: start + literal.index });
      }
    }
  }
  return hits.sort((left, right) => left.index - right.index);
}

function directoryEntries(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

/** Scan the canonical Skills and host layers using forward-slash repository paths. */
export function scanSkillText(root) {
  const hits = [];
  function scan(dir) {
    for (const item of directoryEntries(path.join(root, dir))) {
      const relative = dir + '/' + item.name;
      if (item.isDirectory() && item.name !== 'node_modules') scan(relative);
      if (!item.isFile() || /^\.env(?:\.|$)/i.test(item.name) || !TEXT_EXTENSIONS.has(path.extname(item.name).toLowerCase())) continue;
      for (const { name, version, text } of findPinStrings(readText(path.join(root, relative)), relative)) {
        hits.push({ path: relative, name, version, text });
      }
    }
  }
  scan('registry/skills');
  for (const host of directoryEntries(path.join(root, 'registry/hosts'))) {
    if (host.isDirectory() && host.name !== 'node_modules') scan('registry/hosts/' + host.name + '/skills');
  }
  return hits;
}

/** Require the exact version and a name, package alias or literal match in the same file. */
export function uncoveredHits(list, hits) {
  const active = list.entries.filter(isInUse);
  return hits.filter(hit =>
    !list.exemptions.some(exemption => exemption.path === hit.path && containsToken(exemption.text, hit.text))
    && !active.some(entry => pinnedValue(entry) === hit.version && entry.usedBy.some(use =>
      use.path === hit.path && (containsToken(use.match, hit.text)
        || entry.name === hit.name || entry.packages?.includes(hit.name)))));
}

const cell = (value = '') => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/\|/g, '&#124;').replace(/\x60/g, '&#96;').replace(/\r\n?|\n/g, '<br>');
const row = columns => '| ' + columns.join(' | ') + ' |';

function appendTable(lines, heading, columns, rows) {
  lines.push('## ' + heading, '', row(columns), row(columns.map(() => '---')), ...rows.map(row), '');
}

/** Render the deterministic Markdown view of a validated list. */
export function renderPage(list) {
  const lines = [
    '# Tested pins', '',
    'Generated from `registry/tested-pins.json` by `node scripts/tested-pins.mjs`. Do not edit by hand.', '',
  ];
  const entries = [...list.entries].sort((left, right) => left.id < right.id ? -1 : Number(left.id > right.id));
  const putOff = entries.filter(entry => entry.putOff).sort((left, right) => right.putOff.times - left.putOff.times);
  if (putOff.length) {
    appendTable(lines, 'Put off', ['Id', 'Since', 'Times', 'Reason'],
      putOff.map(entry => [entry.id, entry.putOff.since, String(entry.putOff.times), entry.putOff.reason].map(cell)));
  }
  for (const kind of KINDS) {
    if (kind === 'unpinned-exception') {
      const rows = entries.filter(entry => entry.kind === kind).map(entry => [
        cell(entry.id),
        cell(entry.name),
        cell(entry.pin.date),
        cell(entry.status),
        cell(entry.licence.note ? entry.licence.spdx + ' (' + entry.licence.note + ')' : entry.licence.spdx),
        cell(entry.pin.reason),
        cell(entry.pin.risk),
        cell(entry.checked.on),
        cell(entry.nextReview),
        [...new Set(entry.usedBy.map(use => use.path))].map(cell).join('<br>'),
      ]);
      if (rows.length) appendTable(lines, kind, ['Id', 'Name', 'Decision date', 'Status', 'Licence', 'Reason', 'Accepted risk', 'Checked on', 'Next review', 'Used by'], rows);
      continue;
    }
    const rows = entries.filter(entry => entry.kind === kind).map(entry => [
      cell(entry.id),
      cell([entry.name, ...(entry.packages ?? [])].join(', ')),
      cell(pinnedValue(entry)),
      cell(entry.status),
      cell(entry.licence.note ? entry.licence.spdx + ' (' + entry.licence.note + ')' : entry.licence.spdx),
      cell(entry.kind === 'remote-service' ? entry.pin.readOn : entry.pin.publishedAt),
      cell(entry.checked.on),
      cell(entry.nextReview),
      [...new Set(entry.usedBy.map(use => use.path))].map(cell).join('<br>'),
    ]);
    if (rows.length) appendTable(lines, kind, ['Id', 'Name', 'Pinned value', 'Status', 'Licence', 'Published', 'Checked on', 'Next review', 'Used by'], rows);
  }
  appendTable(lines, 'Exemptions', ['Path', 'Text', 'Reason'],
    list.exemptions.map(exemption => [exemption.path, exemption.text, exemption.reason].map(cell)));
  return lines.join('\n');
}

function main(argv) {
  if (argv.length && !(argv.length === 1 && argv[0] === '--check')) {
    process.stderr.write('Usage: node scripts/tested-pins.mjs [--check]\n');
    return 1;
  }
  const root = fileURLToPath(new URL('../', import.meta.url));
  const page = path.join(root, PAGE);
  try {
    const list = JSON.parse(readText(path.join(root, LIST)));
    const errors = validateList(list, { root });
    if (argv[0] === '--check' && errors.length === 0) {
      for (const hit of uncoveredHits(list, scanSkillText(root))) {
        errors.push(hit.path + ': uncovered pin ' + hit.text);
      }
    }
    if (errors.length) {
      process.stderr.write(errors.join('\n') + '\n');
      return 1;
    }
    const rendered = renderPage(list);
    if (argv[0] === '--check') {
      if (!fs.existsSync(page) || readText(page) !== rendered) {
        process.stderr.write(PAGE + ' is out of date. Run node scripts/tested-pins.mjs\n');
        return 1;
      }
      process.stdout.write('tested-pins: ok (' + list.entries.length + ' entries)\n');
    } else {
      fs.writeFileSync(page, rendered);
    }
    return 0;
  } catch (error) {
    process.stderr.write('tested-pins: ' + error.message + '\n');
    return 1;
  }
}

function isCli() {
  if (!process.argv[1]) return false;
  try {
    const invokedPath = fs.realpathSync(process.argv[1]);
    const modulePath = fs.realpathSync(fileURLToPath(import.meta.url));
    if (process.platform === 'win32') return invokedPath.toLowerCase() === modulePath.toLowerCase();
    return invokedPath === modulePath;
  } catch {
    return false;
  }
}

if (isCli()) process.exitCode = main(process.argv.slice(2));
