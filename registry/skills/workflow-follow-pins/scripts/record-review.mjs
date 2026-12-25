/**
 * Record a review: write new review dates and the prepared moves into the pins list and the texts that name a pin.
 *
 *   node record-review.mjs --out <folder with detect.json> [--decisions <file>] [--root <checkout>] [--dry-run]
 *
 * <file> is the result of workflow-follow-pins, or a list written by a person: { decisions: [{ id, decision, reason, waitUntil?, securityFix? }], prepared?: [...] }.
 * A row that was not read keeps its date. A row whose pinned version has a fault keeps it too, until a decision is given.
 * It edits files in the checkout only; it installs nothing and commits nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { knownAdvisories } from './detect-pins.mjs';

const LIST = 'registry/tested-pins.json';
const DAYS = { weekly: 7, monthly: 30 };
const VALUE = { npm: 'version', pypi: 'version', 'github-release': 'tag', 'git-commit': 'commit', 'hf-file': 'revision' };
const addDays = (date, count) => new Date(Date.parse(date) + count * 86_400_000).toISOString().slice(0, 10);
const clean = (text, max = 500) => String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const count = (text, part) => text.split(part).length - 1;

/** One sentence per row of what was read and why the pin stays. The next review replaces it. */
function reviewLine(today, record, why) {
  const read = (record.evidence ?? []).map(text => clean(text).replace(/^\d{4}-\d{2}-\d{2}: /, ''));
  const gaps = (record.facts?.unread ?? []).map(text => `not read: ${clean(text)}`);
  return `Review ${today}: ${[...read, ...gaps].join('; ')}. ${why}`;
}

function applyMove(entry, record, prepared, files) {
  const key = VALUE[entry.kind];
  if (entry.pin[key] !== record.pinned) throw new Error(`${entry.id}: the pin changed since it was read; detect again`);
  if (prepared.pin?.[key] !== record.latest) throw new Error(`${entry.id}: the prepared move is not the version that was read`);
  for (const edit of prepared.edits) {
    const use = entry.usedBy.find(item => item.path === edit.path && item.match === edit.from);
    if (!use) throw new Error(`${entry.id}: ${edit.path} is no usedBy text of this row`);
    if (files[edit.path] === undefined || count(files[edit.path], edit.from) !== 1) throw new Error(`${entry.id}: "${edit.from}" must occur exactly once in ${edit.path}`);
    files[edit.path] = files[edit.path].replace(edit.from, () => edit.to);
    use.match = edit.to;
  }
  Object.assign(entry.pin, prepared.pin);
  entry.checked = prepared.checked;
  entry.nextReview = prepared.nextReview;
  delete entry.policy.ageLifted;
  delete entry.putOff;
}

/** Pure: returns new data and throws before anything is written when one move does not fit. */
export function applyReview({ list, detected, decisions = {}, files = {} }) {
  const next = structuredClone(list);
  const texts = { ...files };
  const { today } = detected;
  const report = { known: [], putOff: [], reviewed: [], moved: [], open: [], notRead: [] };
  for (const record of detected.records) {
    const entry = next.entries.find(item => item.id === record.id);
    if (!entry) throw new Error(`${record.id}: no such row`);
    const decision = (decisions.decisions ?? []).find(item => item.id === record.id);
    if (!record.ok) {
      report.notRead.push(`${record.id}: ${record.problem ?? 'needs a reader'}`);
      continue;
    }
    if (decision?.decision === 'bump') {
      const prepared = (decisions.prepared ?? []).find(item => item.id === record.id);
      if (!prepared) throw new Error(`${record.id}: a bump without a prepared move`);
      report.moved.push(`${record.id}: ${record.pinned} to ${record.latest}`);
      applyMove(entry, record, prepared, texts);
      continue;
    }
    // A result without evidence is no decision, so the date does not move.
    if (decision && /^evidence incomplete|^no upstream record/.test(decision.reason ?? '')) {
      report.notRead.push(`${record.id}: ${decision.reason}`);
      continue;
    }
    if (!decision && record.need && record.need !== 'routine') {
      report.open.push(`${record.id}: ${record.need}`);
      continue;
    }
    let why = 'Nothing newer.';
    if (decision) why = `${clean(decision.decision, 40)}: ${clean(decision.reason).replace(/\.$/, '')}.`;
    else if (record.newer) why = `${record.latest}${record.latestPublishedAt ? ` of ${record.latestPublishedAt.slice(0, 10)}` : ''} is out; routine, the pin stays.`;
    // A held row gets a new date, so it has to show since when, why and how often it was put off.
    if (/^hold/.test(decision?.decision ?? '')) {
      const sameDay = entry.checked.evidence.some(text => text.startsWith(`Review ${today}: `));
      entry.putOff = { since: entry.putOff?.since ?? today, times: Math.max(1, (entry.putOff?.times ?? 0) + (sameDay ? 0 : 1)), reason: clean(decision.reason) };
      const fix = record.newer && (decision.securityFix ?? (record.securityFix || (record.alerts ?? []).some(text => text.startsWith('security: '))));
      if (fix) entry.putOff.securityFix = { version: record.latest, ...(decision.waitUntil > today ? { from: decision.waitUntil } : {}) };
      if (entry.putOff.times > 1) report.putOff.push(`${record.id}: held since ${entry.putOff.since}, put off ${entry.putOff.times} times: ${entry.putOff.reason}`);
    } else delete entry.putOff;
    entry.checked.evidence = [...entry.checked.evidence.filter(text => !/^Review \d{4}-\d{2}-\d{2}: /.test(text)), reviewLine(today, record, why)];
    const usual = addDays(today, DAYS[entry.policy.cadence]);
    entry.nextReview = decision?.waitUntil > today && decision.waitUntil < usual ? decision.waitUntil : usual;
    report.reviewed.push(record.id);
  }
  for (const record of detected.records) {
    const ids = knownAdvisories(record.alerts);
    if (!record.ok || ids.length === 0 || report.moved.some(text => text.startsWith(`${record.id}: `))) continue;
    const until = report.reviewed.includes(record.id) ? `until the next look on ${next.entries.find(item => item.id === record.id).nextReview}` : 'with no date, because a decision is missing';
    report.known.push(`${record.id} stays on ${record.pinned} ${until}: ${ids.join(', ')}`);
  }
  return { list: next, files: texts, report };
}

function main() {
  const argv = process.argv.slice(2);
  const option = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);
  const root = path.resolve(option('--root', process.cwd()));
  const out = option('--out');
  if (!out) throw new Error('--out <folder with detect.json> is required');
  const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const detected = json(path.join(out, 'detect.json'));
  const decisions = option('--decisions') ? json(option('--decisions')) : {};
  const raw = {};
  for (const { path: file } of (decisions.prepared ?? []).flatMap(item => item.edits)) {
    const real = path.resolve(root, file);
    if (!file.startsWith('registry/') || !real.startsWith(path.join(root, 'registry') + path.sep)) throw new Error(`${file} is outside registry/`);
    raw[file] = fs.readFileSync(real, 'utf8');
  }
  const text = fs.readFileSync(path.join(root, LIST), 'utf8');
  const result = applyReview({ list: JSON.parse(text), detected, decisions, files: raw });
  if (!argv.includes('--dry-run')) {
    for (const [file, content] of Object.entries(result.files)) if (content !== raw[file]) fs.writeFileSync(path.join(root, file), content);
    const body = JSON.stringify(result.list, null, 2) + '\n';
    fs.writeFileSync(path.join(root, LIST), text.includes('\r\n') ? body.replace(/\n/g, '\r\n') : body);
  }
  const { report } = result;
  for (const item of report.known) console.log(`KNOWN ADVISORY  ${item}`);
  for (const item of report.putOff) console.log(`A PERSON DECIDES  ${item}`);
  console.log(`${report.reviewed.length} reviewed and kept, ${report.moved.length} moved, ${report.open.length} waiting for a decision, ${report.notRead.length} not read.`);
  for (const [label, items] of [['moved', report.moved], ['open', report.open], ['not read', report.notRead]]) for (const item of items) console.log(`${label}  ${item}`);
  for (const item of report.moved) {
    const note = result.list.entries.find(entry => entry.id === item.split(':')[0]).notes;
    if (note) console.log(`note   ${item.split(':')[0]}: ${clean(note)}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
