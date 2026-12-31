/**
 * A model licence that leaves out regions (imported, never run alone). Which model files, which licence and which regions are
 * data: references/workflows/licence-regions.json. Before such a model is used, one Yes/No question about where the work is
 * made, used or shown has an answer in media/project.json, in the two fields that the triage writes (regionEuUkKr, regionUs).
 * It reads and writes that one file only, without network.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODEL_FILE, Refusal, baseName } from './workflow-job.mjs';

const RULES = fileURLToPath(new URL('../references/workflows/licence-regions.json', import.meta.url));
const MODALITIES = ['image', 'video', 'sound', '3d'];
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const list = (words, last) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}` : words[0]);

export const loadRules = (file = RULES) => JSON.parse(fs.readFileSync(file, 'utf8'));

export const graphStrings = graph => Object.values(graph).flatMap(node => Object.values(node.inputs).filter(value => typeof value === 'string'));

const plain = text => text.toLowerCase().replace(/[\s._-]+/g, '');

/** The licences of the rules that one of these model files falls under. Case and separators in a name do not count. */
export function licencesFor(rules, strings) {
  const names = strings.filter(text => MODEL_FILE.test(text)).map(text => plain(baseName(text)));
  return rules.licences.filter(licence => names.some(name => licence.files.some(part => name.includes(plain(part)))));
}

/** Both answer levels count and "yes" wins. Otherwise an invalid value anywhere reads as no answer. */
export function answerOf(triage, field) {
  if (!field || !isObject(triage)) return undefined;
  const present = [triage, ...MODALITIES.map(name => triage[name])].filter(level => isObject(level) && level[field] !== undefined).map(level => level[field]);
  if (present.includes('yes')) return 'yes';
  return present.length && present.every(value => value === 'no') ? 'no' : undefined;
}

const isDate = text => /^\d{4}-\d{2}-\d{2}$/.test(text ?? '') && !Number.isNaN(Date.parse(text));

export const holdsOwnLicence = (triage, name) => Array.isArray(triage?.ownLicences) && triage.ownLicences.some(row => row?.licence === name && row.answeredBy === 'user' && isDate(row.on));

const fieldOf = (rules, code) => rules.regions[code]?.field;
export const placeNames = (rules, codes, last = 'and') => list(codes.map(code => rules.regions[code]?.name ?? code.toUpperCase()), last);

/** "run", "ask" (codes: the places without an answer) or "refused" (codes: the places with "yes", or that nothing can cover). */
export function stateOf(rules, licence, triage) {
  if (holdsOwnLicence(triage, licence.name)) return { state: 'run', codes: [] };
  const where = licence.excludesRegions;
  const no = where.filter(code => !fieldOf(rules, code) || answerOf(triage, fieldOf(rules, code)) === 'yes');
  if (no.length) return { state: 'refused', codes: no };
  const open = where.filter(code => answerOf(triage, fieldOf(rules, code)) === undefined);
  return { state: open.length ? 'ask' : 'run', codes: open };
}

/** The question for ask-user, with its reason. */
export function askFor(rules, licence, codes) {
  const { model, url, counts } = licence;
  return {
    question: `This would be made with ${model}. Its licence does not cover ${placeNames(rules, codes)}, neither for making the work nor for using or showing it (licence: ${url}). Will this work be ${counts} in ${placeNames(rules, codes, 'or')}?`,
    options: [
      { label: 'No', description: `We use ${model} and I write down your answer, once for this project. Work that is online for everyone can also be seen in these places.` },
      { label: 'Yes', description: `We do not use ${model}. We take ${licence.instead ?? 'another model.'} If you already hold a licence of your own from the maker that covers this, say so: then we can use it. A request is not a licence.` },
    ],
  };
}

/** Why the runner stops: the question, or what the user's answer rules out. `command` starts the command that records an answer. */
export function refusalText(rules, licence, { state, codes }, command, sets = '') {
  if (state === 'refused') {
    const uncovered = codes.filter(code => !fieldOf(rules, code));
    return [
      uncovered.length
        ? `The licence of ${licence.model} leaves out ${placeNames(rules, uncovered)}, and no recorded answer covers that: ${licence.model} is not used`
        : `The user said the work is ${licence.counts} in ${placeNames(rules, codes, 'or')}: ${licence.model} is not used (licence: ${licence.url}).`,
      ...(licence.instead ? [`Take ${licence.instead}`] : []),
      ...(licence.insteadWorkflows ? [`Workflows: ${licence.insteadWorkflows.join(', ')}.`] : []),
      `A licence of the user's own from the maker${licence.ownLicence ? ` (${licence.ownLicence})` : ''} is recorded only when the user says that they hold one; a request is not a licence: ${command} --region own-licence${sets}`,
    ].join('\n');
  }
  return [
    `the licence of ${licence.model} leaves out some places, so one question comes first.`,
    'Put it to the user word for word, in a team through the lead:',
    '```ask-user', JSON.stringify(askFor(rules, licence, codes), null, 2), '```',
    'Do not answer it yourself, also not from the user\'s language or address. No answer or a timeout is not a No: the model stays off.',
    'Give no legal advice. If the user is not sure, take Yes.',
    'Record the answer, only after the user\'s own words:',
    `  No:  ${command} --region no${sets}`,
    `  Yes: ${command} --region yes${sets}    (add --places ${codes.join(',')} only for the places that the user named)`,
    `  The user holds a licence of their own from the maker: ${command} --region own-licence${sets}`,
  ].join('\n');
}

/** The record with one answer in it. A new answer takes the place of the old one, also under a modality. */
export function withAnswer(record, { rules, licence, region, places, on }) {
  const next = structuredClone(record);
  next.triage ??= {};
  if (!isObject(next.triage)) throw new Refusal('"triage" in media/project.json is not an object; nothing was written');
  const { triage } = next;
  const others = Array.isArray(triage.ownLicences) ? triage.ownLicences.filter(row => row?.licence !== licence.name) : [];
  if (region === 'own-licence') triage.ownLicences = [...others, { licence: licence.name, answeredBy: 'user', on }];
  else {
    if (others.length) triage.ownLicences = others; else delete triage.ownLicences;
    const open = licence.excludesRegions.filter(code => answerOf(record.triage, fieldOf(rules, code)) !== 'no');
    const asked = open.length ? open : licence.excludesRegions;
    const values = new Map();
    for (const code of asked) if (fieldOf(rules, code)) values.set(fieldOf(rules, code), region === 'yes' && !places ? 'yes' : 'no');
    for (const code of places ?? []) values.set(fieldOf(rules, code), 'yes');
    for (const [field, value] of values) {
      triage[field] = value;
      for (const name of MODALITIES) if (isObject(triage[name]) && Object.hasOwn(triage[name], field)) triage[name][field] = value;
    }
  }
  triage.regionAnswer = { answeredBy: 'user', on, licence: licence.name };
  return next;
}

const fileOf = project => path.join(project, 'media', 'project.json');
const parse = text => {
  const value = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (!isObject(value)) throw new SyntaxError('not an object');
  return value;
};

/** For reading: a record that is missing or broken holds no answer. */
export function readTriage(project) {
  try { return parse(fs.readFileSync(fileOf(project), 'utf8')).triage; } catch { return undefined; }
}

/** Writes the answer into media/project.json and returns the record. A broken file or a link is left as it is. */
export function recordAnswer(project, answer) {
  const file = fileOf(project);
  for (const item of [path.dirname(file), file]) if (fs.lstatSync(item, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Refusal(`${path.basename(item)} of the project record is a link; links are not followed`);
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  let record = {};
  try { if (text !== null) record = parse(text); } catch { throw new Refusal('media/project.json is not valid JSON; nothing was written. Show the user the file'); }
  const next = withAnswer(record, answer);
  const body = `${JSON.stringify(next, null, 2)}\n`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = `${file}.${process.pid}.part`;
  fs.writeFileSync(part, text?.includes('\r\n') ? body.replace(/\n/g, '\r\n') : body, { flag: 'wx' });
  fs.renameSync(part, file);
  return next;
}
