#!/usr/bin/env node
// Deals three directions from the index, so that the look of a piece is not the first one that comes to mind (ADR 0095).
// It remembers what a project used in media/direction/ledger.json. No network, no dependency, no other file is written.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MEDIUMS = ['picture', 'film', 'sound', '3d'];
const WHO = ['lead', 'user', 'creative'];
const HAND = 3;
const MAX_TEXT = 400;
const MAX_LEDGER = 1024 * 1024;
const LOCK_WAIT_MS = 3000;
const LOCK_STALE_MS = 60_000;
const SCHEMA = 'creative-direction-ledger/1';
const KEEP = 'The approved words, colours, fonts, picture idea and rights stay as they are: the picture idea remains the main picture and is made in full, and the words stay readable at the size at which the piece is seen.';
const LABELS = { idea: 'Idea', compose: 'Compose', shape: 'Shape', colour: 'Colour', type: 'Type', move: 'Move', make: 'Make', trap: 'It goes wrong as' };
const USAGE = `Usage (absolute project folder; <medium> is ${MEDIUMS.join(', ')}):
  deal  --project <folder> --piece <name> --medium <medium> [--avoid <id,id>] [--seed <number>] [--redeal "<why none fits>"]
  pick  --project <folder> --piece <name> --medium <medium> --card <id> --expected "<the design anyone would expect>" --reason "<why this one>" [--by lead|user|creative]
  fixed --project <folder> --piece <name> --medium <medium> --look "<the look the user named>"
  show  --card <id>
  list  --medium <medium>`;

class Refusal extends Error {}
const refuse = (message) => { throw new Refusal(message); };

const OPTIONS = {
  deal: ['project', 'piece', 'medium', 'avoid', 'seed', 'redeal'],
  pick: ['project', 'piece', 'medium', 'card', 'expected', 'reason', 'by'],
  fixed: ['project', 'piece', 'medium', 'look'],
  show: ['card'],
  list: ['medium'],
};

function parse(argv) {
  const [command, ...rest] = argv;
  if (!Object.hasOwn(OPTIONS, command ?? '')) refuse(`Name a command.\n${USAGE}`);
  const options = {};
  for (let i = 0; i < rest.length; i += 2) {
    const name = rest[i].replace(/^--/, '');
    if (!rest[i].startsWith('--') || !OPTIONS[command].includes(name)) refuse(`Unknown option for ${command}: ${rest[i]}\n${USAGE}`);
    if (Object.hasOwn(options, name)) refuse(`--${name} is given twice.`);
    if (rest[i + 1] === undefined || rest[i + 1].startsWith('--')) refuse(`--${name} needs a value.`);
    options[name] = rest[i + 1];
  }
  return { command, options };
}

function text(options, name) {
  const value = (options[name] ?? '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').trim();
  if (!value) refuse(`--${name} needs a short text.`);
  if (value.length > MAX_TEXT) refuse(`--${name} is longer than ${MAX_TEXT} characters.`);
  return value;
}

function medium(options) {
  if (!MEDIUMS.includes(options.medium)) refuse(`--medium is one of ${MEDIUMS.join(', ')}.`);
  return options.medium;
}

const INDEX = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'references', 'directions.json');
const loadCards = () => JSON.parse(fs.readFileSync(INDEX, 'utf8')).cards;

function findCard(cards, id) {
  return cards.find((card) => card.id === id) ?? refuse(`No card is called "${id}". "list" names them.`);
}

const describeCard = (card) =>
  [`${card.id} (${card.name}; family: ${card.family})`, ...Object.keys(LABELS).filter((key) => card[key]).map((key) => `  ${LABELS[key]}: ${card[key]}`)].join('\n');

/** The ledger path, after a check that no part of it below the project is a link. */
function ledgerPath(project) {
  if (!path.isAbsolute(project ?? '')) refuse('--project needs the absolute path of the project folder.');
  if (!fs.statSync(project, { throwIfNoEntry: false })?.isDirectory()) refuse('The project folder does not exist.');
  let current = project;
  for (const part of ['media', 'direction', 'ledger.json']) {
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) continue;
    if (stat.isSymbolicLink()) refuse(`${part} is a link. The ledger must lie inside the project.`);
    if (part === 'ledger.json' ? !stat.isFile() : !stat.isDirectory()) refuse(`${part} is not what it should be (a ${part === 'ledger.json' ? 'file' : 'folder'}).`);
  }
  return current;
}

const isText = (value) => typeof value === 'string' && value.trim() !== '';

function isEntry(entry, cards) {
  if (!isText(entry?.piece) || !MEDIUMS.includes(entry.medium) || !Array.isArray(entry.deals) || entry.deals.length > 2) return false;
  const known = (id) => cards.some((card) => card.id === id && card.mediums.includes(entry.medium));
  if (!entry.deals.every((item) => Array.isArray(item?.cards) && item.cards.length === HAND && item.cards.every(known))) return false;
  if (entry.pick === undefined) return true;
  const { card, look, by, expected, reason } = entry.pick ?? {};
  if (look !== undefined) return isText(look) && by === 'user' && card === undefined;
  return known(card) && WHO.includes(by) && isText(expected) && isText(reason);
}

function readLedger(file, cards) {
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat) return { schema: SCHEMA, pieces: [] };
  if (stat.size > MAX_LEDGER) refuse('The ledger is larger than 1 MB. Nothing was changed.');
  let ledger;
  try { ledger = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { refuse('The ledger is not readable JSON. Nothing was changed; repair it or move it away.'); }
  if (ledger?.schema !== SCHEMA || !Array.isArray(ledger.pieces) || !ledger.pieces.every((entry) => isEntry(entry, cards))) refuse('The ledger has another format or names an unknown card. Nothing was changed.');
  return ledger;
}

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Runs one read-change-write at a time: two creatives may deal for their pieces at the same moment. */
function withLock(project, work) {
  const file = ledgerPath(project);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lock = path.join(path.dirname(file), 'ledger.lock');
  const end = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try { fs.closeSync(fs.openSync(lock, 'wx')); break; } catch (error) {
      if (!['EEXIST', 'EPERM'].includes(error.code)) throw error;
      const age = Date.now() - (fs.lstatSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
      if (age > LOCK_STALE_MS) { fs.rmSync(lock, { force: true }); continue; }
      if (Date.now() > end) refuse('Another command is writing the ledger. Run this one again in a moment.');
      pause(50);
    }
  }
  try { return work(file); } finally { fs.rmSync(lock, { force: true }); }
}

function writeLedger(file, ledger) {
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(ledger, null, 2)}\n`, { flag: 'wx' });
  try { fs.renameSync(temporary, file); } catch (error) { fs.rmSync(temporary, { force: true }); throw error; }
}

/** Checks the names, then hands the ledger and this piece's entry to `change` under the lock. */
function onPiece(options, cards, change) {
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(options.piece ?? '')) refuse('--piece is a short name in lower-case letters, digits and hyphens, such as autumn-poster.');
  const entryMedium = medium(options);
  return withLock(options.project, (file) => {
    const ledger = readLedger(file, cards);
    let entry = ledger.pieces.find((item) => item.piece === options.piece && item.medium === entryMedium);
    if (!entry) { entry = { piece: options.piece, medium: entryMedium, deals: [] }; ledger.pieces.push(entry); }
    return change({ entry, ledger, save: () => writeLedger(file, ledger) });
  });
}

/** A whole number below `limit`: from the system, or from a seed when a test needs the same deal again. */
function dice(seed) {
  if (seed === undefined) return (limit) => crypto.randomInt(limit);
  if (!/^\d{1,9}$/.test(seed)) refuse('--seed is a whole number.');
  let turn = 0;
  return (limit) => crypto.createHash('sha256').update(`${seed}:${turn++}`).digest().readUInt32BE(0) % limit;
}

/** Up to three cards from `cards`, each from a family that is not in `hand` yet. */
function draw(cards, hand, roll) {
  const taken = new Set(hand.map((card) => card.family));
  const families = [...new Set(cards.map((card) => card.family))].filter((family) => !taken.has(family));
  const drawn = [...hand];
  while (drawn.length < HAND && families.length > 0) {
    const [family] = families.splice(roll(families.length), 1);
    const members = cards.filter((card) => card.family === family);
    drawn.push(members[roll(members.length)]);
  }
  return drawn;
}

const print = (cards, ids, heading) => `${heading}\n\n${ids.map((id) => describeCard(findCard(cards, id))).join('\n\n')}`;
const describePick = (cards, pick) =>
  pick.look ? `Direction: fixed by the user: ${pick.look}` : `Direction: ${describeCard(findCard(cards, pick.card))}\n  Ruled out, because anyone would expect it: ${pick.expected}\n  ${KEEP}`;

function deal(options) {
  const cards = loadCards();
  const avoid = (options.avoid ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  for (const id of avoid) findCard(cards, id);
  const roll = dice(options.seed);
  const reason = options.redeal === undefined ? undefined : text(options, 'redeal');
  return onPiece(options, cards, ({ entry, ledger, save }) => {
    if (entry.pick) return `This piece has its direction already. Use it; do not deal again.\n\n${describePick(cards, entry.pick)}`;
    if (entry.deals.length > 0 && !reason) return print(cards, entry.deals.at(-1).cards, 'This piece was dealt before. The same three again:');
    if (entry.deals.length > 1) refuse('This piece was dealt twice. Choose from the second deal, or ask the user.');
    const out = new Set([...avoid, ...entry.deals.flatMap((item) => item.cards)]);
    const usedElsewhere = new Set(ledger.pieces.map((item) => item.pick?.card));
    const open = cards.filter((card) => card.mediums.includes(entry.medium) && !out.has(card.id));
    const hand = draw(open, draw(open.filter((card) => !usedElsewhere.has(card.id)), [], roll), roll);
    if (hand.length < HAND) refuse('Too few cards are left. Name fewer with --avoid.');
    const ids = hand.map((card) => card.id);
    entry.deals.push({ cards: ids, ...(reason && { reason }) });
    save();
    return print(cards, ids, 'Three directions. First write down the design that anyone would expect; it is ruled out. Then pick one of these:');
  });
}

function pick(options) {
  const cards = loadCards();
  const by = options.by ?? 'lead';
  if (!WHO.includes(by)) refuse(`--by is one of ${WHO.join(', ')}.`);
  const card = findCard(cards, options.card);
  const chosen = { card: card.id, by, expected: text(options, 'expected'), reason: text(options, 'reason') };
  return onPiece(options, cards, ({ entry, save }) => {
    if (!card.mediums.includes(entry.medium)) refuse(`${card.id} is not a card for ${entry.medium}.`);
    if (entry.pick && by !== 'user') refuse(`This piece has its direction already, and only the user changes it (--by user).\n\n${describePick(cards, entry.pick)}`);
    if (by !== 'user' && !entry.deals.at(-1)?.cards.includes(card.id)) refuse(`${card.id} was not dealt for this piece. Run "deal" first and pick from it. When the user chose this card, add --by user; then no deal is needed.`);
    entry.pick = chosen;
    save();
    return `Recorded. For the brief:\n\n${describePick(cards, chosen)}`;
  });
}

function fixed(options) {
  const cards = loadCards();
  const look = text(options, 'look');
  return onPiece(options, cards, ({ entry, save }) => {
    entry.pick = { look, by: 'user' };
    save();
    return `Recorded. For the brief:\n\n${describePick(cards, entry.pick)}`;
  });
}

const COMMANDS = {
  deal,
  pick,
  fixed,
  show: (options) => describeCard(findCard(loadCards(), options.card)),
  list: (options) => {
    const wanted = medium(options);
    return loadCards().filter((card) => card.mediums.includes(wanted)).map((card) => `${card.id}  [${card.family}]  ${card.idea}`).join('\n');
  },
};

try {
  const { command, options } = parse(process.argv.slice(2));
  process.stdout.write(`${COMMANDS[command](options)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Refusal ? error.message : `Could not finish: ${error.message}`}\n`);
  process.exitCode = 2;
}
