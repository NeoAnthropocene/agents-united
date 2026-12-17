#!/usr/bin/env node
// Offers the user three styles out of those that suit a piece, and records what the user chose (ADR 0095). It never chooses.
// The project's memory is media/direction/ledger.json. No network, no dependency, no other file is written.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HAND = 3;
const SUITED = { min: 5, max: 12 };
const MAX_TEXT = 400;
const MAX_LEDGER = 1024 * 1024;
const LOCK_WAIT_MS = 3000;
const LOCK_STALE_MS = 60_000;
const SCHEMA = 'creative-direction-ledger/1';
const KEEP = 'The approved words, colours, fonts, picture idea and rights stay as they are.';
const USAGE = `Usage (absolute project folder):
  list  [--shelf builds | looks | spaces | movements]
  show  --card <id>
  offer --project <folder> --piece <name> --suits <id,id,...> [--again "<why none of the three fits>"] [--seed <number>]
  pick  --project <folder> --piece <name> --card <id> | --look "<the style in the user's words>" --meaning "<one sentence: what it means for this subject>"
        [--material <id of a look or of a 3D look (spaces)>] [--movement <id of a movement, only for a film>]
  none  --project <folder> --piece <name>
"pick" records a choice that the user made, "none" that the user wanted no style. When nobody was asked, run neither.`;

class Refusal extends Error {}
const refuse = (message) => { throw new Refusal(message); };

const OPTIONS = {
  list: ['shelf'],
  show: ['card'],
  offer: ['project', 'piece', 'suits', 'again', 'seed'],
  pick: ['project', 'piece', 'card', 'look', 'meaning', 'material', 'movement'],
  none: ['project', 'piece'],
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

const REFERENCES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'references');
const GALLERY = path.join(REFERENCES, 'gallery.md');
const loadCards = () => JSON.parse(fs.readFileSync(path.join(REFERENCES, 'directions.json'), 'utf8')).cards;

function findCard(cards, id) {
  return cards.find((card) => card.id === id) ?? refuse(`No style is called "${id}". "list" names them.`);
}

const loadShelves = () => JSON.parse(fs.readFileSync(path.join(REFERENCES, 'shelves.json'), 'utf8'));
const SHELVES = { builds: loadCards, looks: () => loadShelves().looks, spaces: () => loadShelves().spaces, movements: () => loadShelves().movements };

function findOn(shelf, id) {
  return SHELVES[shelf]().find((card) => card.id === id) ?? refuse(`Nothing in ${shelf} is called "${id}". "list --shelf ${shelf}" names them.`);
}

/** A piece is made of one thing: a flat look or a 3D look. Says on which shelf it stands. */
const materialShelf = (id) => (SHELVES.spaces().some((card) => card.id === id) ? 'spaces' : 'looks');

const ROUTES = { code: 'code', model: 'a picture model, with the words set separately', '3d': 'a 3D scene, or a picture model for one still', photo: 'a real photo' };

const describeExtra = (shelf, card) => [
  `${card.name}  (${card.id}, ${shelf})`,
  `  Idea: ${card.idea}`,
  `  Made like this: ${card.make}`,
  `  Suits: ${card.suits}. Less fit for: ${card.not}.`,
  `  It goes wrong as: ${card.trap}`,
  card.route ? `  Best made with: ${ROUTES[card.route]}` : `  Sound: ${card.sound}`,
  `  Picture: ${path.join(REFERENCES, 'gallery', shelf, `${card.id}.webp`)}`,
].join('\n');

function show({ card: id }) {
  for (const shelf of ['looks', 'spaces', 'movements']) {
    const card = SHELVES[shelf]().find((item) => item.id === id);
    if (card) return describeExtra(shelf, card);
  }
  return describeCard(findCard(loadCards(), id));
}

function list({ shelf = 'builds' }) {
  if (!Object.hasOwn(SHELVES, shelf)) refuse('--shelf is builds, looks, spaces or movements.');
  return SHELVES[shelf]().map((card) => `${card.id}  [${card.family}]  ${card.idea} Suits: ${card.suits}. Less fit for: ${card.not}.`).join('\n');
}

const describeCard = (card) => [
  `${card.name}  (${card.id}, family: ${card.family})`,
  `  Idea: ${card.idea}`,
  `  Built like this: ${card.compose}`,
  `  Suits: ${card.suits}. Less fit for: ${card.not}.`,
  `  It goes wrong as: ${card.trap}`,
  `  Picture: ${path.join(REFERENCES, 'gallery', `${card.id}.webp`)}`,
].join('\n');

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
  if (!isText(entry?.piece) || !Array.isArray(entry.offers) || entry.offers.length > 2) return false;
  const known = (id) => cards.some((card) => card.id === id);
  if (!entry.offers.every((item) => Array.isArray(item?.cards) && item.cards.length === HAND && item.cards.every(known))) return false;
  if (entry.pick === undefined) return true;
  const { card, look, meaning, none, material, movement } = entry.pick ?? {};
  const onShelf = (shelf, id) => id === undefined || SHELVES[shelf]().some((item) => item.id === id);
  if (!(onShelf('looks', material) || onShelf('spaces', material)) || !onShelf('movements', movement)) return false;
  if (none !== undefined) return none === true && card === undefined && look === undefined;
  return isText(meaning) && (look === undefined ? known(card) : isText(look) && card === undefined);
}

function readLedger(file, cards) {
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat) return { schema: SCHEMA, pieces: [] };
  if (stat.size > MAX_LEDGER) refuse('The ledger is larger than 1 MB. Nothing was changed.');
  let ledger;
  try { ledger = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { refuse('The ledger is not readable JSON. Nothing was changed; repair it or move it away.'); }
  if (ledger?.schema !== SCHEMA || !Array.isArray(ledger.pieces) || !ledger.pieces.every((entry) => isEntry(entry, cards))) refuse('The ledger has another format or names an unknown style. Nothing was changed.');
  return ledger;
}

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Runs one read-change-write at a time: two pieces may be prepared at the same moment. */
function withLock(project, work) {
  const file = ledgerPath(project);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lock = path.join(path.dirname(file), 'ledger.lock');
  const end = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    try { fs.closeSync(fs.openSync(lock, 'wx')); break; } catch (error) {
      if (!['EEXIST', 'EPERM'].includes(error.code)) throw error;
      const age = Date.now() - (fs.lstatSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
      // Never removed here: two commands that both clean up could each delete the other's new lock.
      if (age > LOCK_STALE_MS) refuse(`A command that was stopped left ${lock}. When no other command runs, delete that file and run this one again.`);
      if (Date.now() > end) refuse('Another command is writing the ledger. Run this one again in a moment.');
      pause(50);
    }
  }
  try { return work(file); } finally { fs.rmSync(lock, { force: true }); }
}

function writeLedger(file, ledger) {
  const content = `${JSON.stringify(ledger, null, 2)}\n`;
  if (Buffer.byteLength(content) > MAX_LEDGER) refuse('The ledger would grow over 1 MB. Nothing was changed.');
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, content, { flag: 'wx' });
  try { fs.renameSync(temporary, file); } catch (error) { fs.rmSync(temporary, { force: true }); throw error; }
}

/** Checks the names, then hands the ledger and this piece's entry to `change` under the lock. */
function onPiece(options, cards, change) {
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(options.piece ?? '')) refuse('--piece is a short name in lower-case letters, digits and hyphens, such as autumn-poster.');
  return withLock(options.project, (file) => {
    const ledger = readLedger(file, cards);
    let entry = ledger.pieces.find((item) => item.piece === options.piece);
    if (!entry) { entry = { piece: options.piece, offers: [] }; ledger.pieces.push(entry); }
    return change({ entry, ledger, save: () => writeLedger(file, ledger) });
  });
}

/** A whole number below `limit`: from the system, or from a seed when a test needs the same offer again. */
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

const describePick = (cards, pick) => pick.none
  ? 'The user wanted no style for this piece. Do not ask again and leave the Direction line out.'
  : `For the brief:\n\nDirection: "${pick.look ?? findCard(cards, pick.card).name}"${pick.material ? `, made of "${findOn(materialShelf(pick.material), pick.material).name}"` : ''}${pick.movement ? `, moving as "${findOn('movements', pick.movement).name}"` : ''}, chosen by the user. For this piece: ${pick.meaning} It is decided: build the piece on it and do not soften it. ${KEEP}`;

function offer(options) {
  const cards = loadCards();
  const ids = [...new Set((options.suits ?? '').split(',').map((id) => id.trim()).filter(Boolean))];
  const suited = ids.map((id) => findCard(cards, id));
  if (suited.length < SUITED.min || suited.length > SUITED.max) refuse(`--suits names ${SUITED.min} to ${SUITED.max} styles that suit the brief. "list" names them all.`);
  const roll = dice(options.seed);
  const reason = options.again === undefined ? undefined : text(options, 'again');
  const print = (hand, heading) => `${heading}\n\n${hand.map((id) => describeCard(findCard(cards, id))).join('\n\n')}\n\nAll styles with pictures: ${GALLERY}`;
  return onPiece(options, cards, ({ entry, ledger, save }) => {
    if (entry.pick) return `The user has answered already. ${describePick(cards, entry.pick)}`;
    if (entry.offers.length > 0 && !reason) return print(entry.offers.at(-1).cards, 'These three were offered before:');
    if (entry.offers.length > 1) refuse('This piece had two offers. Show the user the whole gallery instead.');
    const seen = new Set(entry.offers.flatMap((item) => item.cards));
    const usedElsewhere = new Set(ledger.pieces.map((item) => item.pick?.card));
    const open = suited.filter((card) => !seen.has(card.id));
    const hand = draw(open, draw(open.filter((card) => !usedElsewhere.has(card.id)), [], roll), roll).map((card) => card.id);
    if (hand.length < HAND) refuse('The suited styles must come from at least three families that were not offered yet. Name more.');
    entry.offers.push({ cards: hand, ...(reason && { reason }) });
    save();
    return print(hand, 'Put these three to the user, with their pictures. The user chooses, or wants none:');
  });
}

function pick(options) {
  const cards = loadCards();
  if ((options.card === undefined) === (options.look === undefined)) refuse('Give --card or --look, one of the two.');
  const chosen = options.card === undefined ? { look: text(options, 'look') } : { card: findCard(cards, options.card).id };
  if (options.material !== undefined) chosen.material = findOn(materialShelf(options.material), options.material).id;
  if (options.movement !== undefined) chosen.movement = findOn('movements', options.movement).id;
  chosen.meaning = text(options, 'meaning').replace(/([^.!?])$/, '$1.');
  return onPiece(options, cards, ({ entry, save }) => {
    entry.pick = chosen;
    save();
    const extras = [[materialShelf(chosen.material), chosen.material], ['movements', chosen.movement]].filter(([, id]) => id).map(([shelf, id]) => describeExtra(shelf, findOn(shelf, id)));
    return [`Recorded. ${describePick(cards, chosen)}`, ...(extras.length > 0 ? ['For you, not for the brief:', ...extras] : [])].join('\n\n');
  });
}

function none(options) {
  return onPiece(options, loadCards(), ({ entry, save }) => {
    entry.pick = { none: true };
    save();
    return `Recorded. ${describePick([], entry.pick)}`;
  });
}

const COMMANDS = {
  offer,
  pick,
  none,
  show,
  list,
};

try {
  const { command, options } = parse(process.argv.slice(2));
  process.stdout.write(`${COMMANDS[command](options)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Refusal ? error.message : `Could not finish: ${error.message}`}\n`);
  process.exitCode = 2;
}
