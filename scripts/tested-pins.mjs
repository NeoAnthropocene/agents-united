/**
 * ADR 0085 - validate the shared tested pins and generate the human-readable page.
 *
 *   node scripts/tested-pins.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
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
};
const KINDS = Object.keys(PIN_VALUES);
const STATUSES = ['current', 'candidate', 'held', 'retired'];
const ENTRY_KEYS = new Set([
  'id', 'kind', 'name', 'source', 'pin', 'licence', 'usedBy', 'checked', 'policy', 'nextReview', 'status', 'packages', 'notes',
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

function validatePin(kind, pin, minAgeDays, check) {
  if (!check(isObject(pin), 'pin must be an object')) return;
  const valueKey = PIN_VALUES[kind];
  if (valueKey && !(kind === 'hf-file' && pin.stackRef !== undefined)) {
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
    if (pin.stackRef !== undefined) {
      check(isText(pin.stackRef) && ['revision', 'path', 'bytes', 'sha256'].every(key => !Object.hasOwn(pin, key)),
        'pin.stackRef must be a non-empty string and replaces the file fields');
    } else {
      check(isText(pin.path), 'pin.path must be a non-empty string');
      check(isCount(pin.bytes), 'pin.bytes must be a non-negative integer');
      check(isSha256(pin.sha256), 'pin.sha256 must be a SHA-256 hash');
    }
  }
  if (kind === 'remote-service') {
    check(isDate(pin.readOn), 'pin.readOn must be a valid YYYY-MM-DD date');
    for (const key of ['changelog', 'pricePage']) {
      if (pin[key] !== undefined) check(isText(pin[key]), 'pin.' + key + ' must be a non-empty string');
    }
  }
}

/**
 * Validate the list and its Skill references. Review staleness is checked separately.
 * @param {unknown} list
 * @param {{ root: string, today: Date }} options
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
    check(containsWhole(text, match), file + ' is missing match ' + JSON.stringify(match));
  }

  // A match that ends in a version character must not run on into a longer version (`0.1.0-beta.2` inside `0.1.0-beta.20`).
  function containsWhole(text, match) {
    const tail = /[0-9A-Za-z]$/.test(match) ? /^(?:[0-9A-Za-z-]|\.[0-9A-Za-z])/ : null;
    for (let at = text.indexOf(match); at !== -1; at = text.indexOf(match, at + 1)) {
      if (!tail || !tail.test(text.slice(at + match.length, at + match.length + 2))) return true;
    }
    return false;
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
      check(isText(entry.name), 'name must be a non-empty string');
      check(isHttps(entry.source), 'source must be an HTTPS URL');
      check(isObject(entry.licence) && isText(entry.licence.spdx), 'licence.spdx must be a non-empty string');
      if (entry.licence?.note !== undefined) check(typeof entry.licence.note === 'string', 'licence.note must be a string');
      if (entry.licence?.spdx === 'NOASSERTION') check(isText(entry.licence.note), 'licence NOASSERTION requires a note');
      if (entry.packages !== undefined) {
        check(Array.isArray(entry.packages) && entry.packages.every(isText), 'packages must be an array of package names');
      }
      if (entry.status === 'held') {
        check(isText(entry.notes), 'held entries must record the refusal reason in notes');
      } else if (entry.notes !== undefined) {
        check(typeof entry.notes === 'string', 'notes must be a string');
      }
      check(isDate(entry.nextReview), 'nextReview must be a valid YYYY-MM-DD date');

      check(isObject(checked) && isDate(checked.on), 'checked.on must be a valid YYYY-MM-DD date');
      check(isText(checked?.by), 'checked.by must be a non-empty string');
      check(isText(checked?.method), 'checked.method must be a non-empty string');
      if (check(Array.isArray(checked?.evidence) && checked.evidence.every(isText),
        'checked.evidence must be an array of non-empty evidence strings') && entry.status === 'current') {
        check(checked.evidence.length > 0, 'checked.evidence must include evidence for a current pin');
      }
      check(isObject(policy) && ['weekly', 'monthly'].includes(policy.cadence), 'policy.cadence must be weekly or monthly');
      if (entry.kind === 'npm' || entry.kind === 'pypi') {
        check(isCount(minAgeDays) && minAgeDays >= 14, 'policy.minAgeDays must be an integer of at least 14 for npm and pypi');
      } else if (entry.kind === 'github-release' && entry.name === 'leejet/stable-diffusion.cpp') {
        check(isCount(minAgeDays) && minAgeDays >= 7, 'policy.minAgeDays must be an integer of at least 7 for leejet/stable-diffusion.cpp');
      } else if (minAgeDays !== undefined) {
        check(isCount(minAgeDays), 'policy.minAgeDays must be a non-negative integer');
      }
      if (entry.status === 'current' && isCount(minAgeDays) && isDate(entry.pin?.publishedAt) && isDate(checked?.on)) {
        check(Date.parse(entry.pin.publishedAt) + minAgeDays * DAY_MS <= Date.parse(checked.on),
          'pin did not meet policy.minAgeDays when checked');
      }
      if (policy?.humanReview !== undefined) check(typeof policy.humanReview === 'boolean', 'policy.humanReview must be a boolean');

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
          // A remote service or stackRef-only entry has no local pinned value.
          if (isText(value) && isText(use.match)) {
            check(use.match.includes(value), use.path + ': usedBy.match must contain the pin ' + value);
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

export const VERSION = String.raw`\d+(?:\.\d+){1,3}(?:-[0-9A-Za-z][0-9A-Za-z.-]*|(?:a|b|rc|\.post|\.dev)\d+)?`;
const TEXT_EXTENSIONS = new Set(['.md', '.json', '.js', '.mjs', '.cjs', '.ts', '.py', '.yaml', '.yml', '.toml', '.txt']);
const JS_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.ts']);
const AT_PIN = String.raw`(?<![#\w@/.-])(@?[a-z0-9][\w.-]*(?:/[\w.-]+)?)@(${VERSION})(?![\w.])`;
const EQUALS_PIN = String.raw`([A-Za-z0-9][\w.-]*)==v?(${VERSION})(?![\w.])`;
const DEPENDENCY_PIN = String.raw`["']?(@?[A-Za-z0-9][\w./-]*)["']?\s*:\s*["'](${VERSION})["']`;
const CONSTANT_PIN = String.raw`\b((?:[A-Z][A-Z0-9_]*_)?(?:VERSION|PIN))\s*=\s*["'](${VERSION})["']`;

/** Find literal download pins, dependency map values, and version constants in one file. */
export function findPinStrings(text, file) {
  const extension = path.extname(file).toLowerCase();
  const patterns = [AT_PIN, EQUALS_PIN];
  if (extension === '.json' || JS_EXTENSIONS.has(extension)) patterns.push(DEPENDENCY_PIN);
  if (extension === '.py' || JS_EXTENSIONS.has(extension)) patterns.push(CONSTANT_PIN);

  const hits = [];
  for (const pattern of patterns) {
    for (const match of text.matchAll(new RegExp(pattern, 'g'))) {
      const [text, name, version] = match;
      if (pattern === DEPENDENCY_PIN && name === 'version') continue;
      hits.push({ name, version, text, index: match.index });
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

/** A reference covers a hit in the same file only at the exact pinned version. */
export function uncoveredHits(list, hits) {
  const active = list.entries.filter(isInUse);
  return hits.filter(hit =>
    !list.exemptions.some(exemption => exemption.path === hit.path && exemption.text.includes(hit.text))
    && !active.some(entry => pinnedValue(entry) === hit.version && entry.usedBy.some(use => use.path === hit.path)));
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
  for (const kind of KINDS) {
    const rows = entries.filter(entry => entry.kind === kind).map(entry => [
      cell(entry.id),
      cell([entry.name, ...(entry.packages ?? [])].join(', ')),
      cell(pinnedValue(entry)),
      cell(entry.status),
      cell(entry.licence.note ? entry.licence.spdx + ' (' + entry.licence.note + ')' : entry.licence.spdx),
      cell(entry.pin.publishedAt),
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
    const errors = validateList(list, { root, today: new Date() });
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
