#!/usr/bin/env node
// Checks three picture ideas for a piece, each with the style that serves it, and records which one was chosen, and by whom (ADR 0095, ADR 0097).
// It never invents an idea and never chooses. The project's memory is media/direction/ledger.json. No network, no dependency, no other file is written.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OFFERED = 3;
const MAX_TEXT = 400;
const MAX_LEDGER = 1024 * 1024;
const LOCK_WAIT_MS = 3000;
const LOCK_STALE_MS = 60_000;
const SCHEMA = 'creative-direction-ledger/2';
const LAYOUT = 'Layout: for a piece with words. The one main subject and the headline are read first, together; the smaller lines come next, each with clear space around it. Keep the same generous margin on all four sides, and squeeze nothing in at the bottom. First make two quick layouts that really differ, one of them not centred, with the real words and plain shapes; look at both 270 px wide and build the calmer one; details come after that. When it is done, take away what is not needed. Use only the approved colours, in small details too. Hand over a 270 px copy with the final.';
const KEEP = 'The approved words, colours, fonts, picture idea and rights stay as they are.';
const USAGE = `Usage (absolute project folder):
  list
  show  --card <id>
  offer --project <folder> --piece <name> --idea "<style id or none> | <what people see>" (three times, your recommendation first) [--again "<why none of the three fits>"]
  pick  --project <folder> --piece <name> --choice <1, 2 or 3> | --picture "<what people see>"
        [--card <another style id, or none>] [--wish "<a style, look or reference in the user's own words>"] [--by lead]
"pick" records the choice; --picture next to --choice replaces that idea's sentence. Add --by lead when the choice is yours: the user left it to you, or nobody could be asked.`;

class Refusal extends Error {}
const refuse = (message) => { throw new Refusal(message); };

const OPTIONS = {
  list: [],
  show: ['card'],
  offer: ['project', 'piece', 'idea', 'again'],
  pick: ['project', 'piece', 'choice', 'picture', 'card', 'wish', 'by'],
};
/** The only option that may stand more than once; it is read as a list. */
const REPEATED = 'idea';

function parse(argv) {
  const [command, ...rest] = argv;
  if (!Object.hasOwn(OPTIONS, command ?? '')) refuse(`Name a command.\n${USAGE}`);
  const options = {};
  for (let i = 0; i < rest.length; i += 2) {
    const name = rest[i].replace(/^--/, '');
    if (!rest[i].startsWith('--') || !OPTIONS[command].includes(name)) refuse(`Unknown option for ${command}: ${rest[i]}\n${USAGE}`);
    if (Object.hasOwn(options, name) && name !== REPEATED) refuse(`--${name} is given twice.`);
    if (rest[i + 1] === undefined || rest[i + 1].startsWith('--')) refuse(`--${name} needs a value.`);
    if (name === REPEATED) (options[name] ??= []).push(rest[i + 1]);
    else options[name] = rest[i + 1];
  }
  return { command, options };
}

function clean(value, name) {
  const short = (value ?? '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').trim();
  if (!short) refuse(`--${name} needs a short text.`);
  if (short.length > MAX_TEXT) refuse(`--${name} is longer than ${MAX_TEXT} characters.`);
  return short;
}
const sentence = (value, name) => clean(value, name).replace(/([^.!?])$/, '$1.');

const REFERENCES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'references');
const GALLERY = path.join(REFERENCES, 'gallery.md');
const loadCards = () => JSON.parse(fs.readFileSync(path.join(REFERENCES, 'directions.json'), 'utf8')).cards;

const loadShelves = () => JSON.parse(fs.readFileSync(path.join(REFERENCES, 'shelves.json'), 'utf8'));
const OTHER_PAGES = { looks: 'look', spaces: 'look', movements: 'movement' };

/** A look or a movement with this id, for a user who named one from the other pages. */
function findExtra(id) {
  const shelves = loadShelves();
  for (const [shelf, kind] of Object.entries(OTHER_PAGES)) {
    const card = shelves[shelf].find((item) => item.id === id);
    if (card) return { shelf, kind, card };
  }
  return undefined;
}

function findCard(cards, id) {
  const card = cards.find((item) => item.id === id);
  if (card) return card;
  const extra = findExtra(id);
  if (extra) refuse(`"${id}" is a ${extra.kind}, not a style. Take a style from "list" or write none. A ${extra.kind} that the user named goes into --wish.`);
  return refuse(`No style is called "${id}". "list" names them.`);
}

const ROUTES = { code: 'code', model: 'a picture model, with the words set separately', '3d': 'a 3D scene, or a picture model for one still', photo: 'a real photo' };

function show({ card: id }) {
  const extra = findExtra(id);
  if (!extra) return describeCard(findCard(loadCards(), id));
  const { shelf, kind, card } = extra;
  return [
    `${card.name}  (${card.id}, a ${kind})`,
    `  Idea: ${card.idea}`,
    `  Made like this: ${card.make}`,
    `  Suits: ${card.suits}. Less fit for: ${card.not}.`,
    `  It goes wrong as: ${card.trap}`,
    card.route ? `  Best made with: ${ROUTES[card.route]}` : `  Sound: ${card.sound}`,
    `  Picture: ${path.join(REFERENCES, 'gallery', shelf, `${card.id}.webp`)}`,
  ].join('\n');
}

const list = () => loadCards().map((card) => `${card.id}  [${card.family}]  ${card.idea} Suits: ${card.suits}. Less fit for: ${card.not}.`).join('\n');

const picturePath = (card) => path.join(REFERENCES, 'gallery', `${card.id}.webp`);

const describeCard = (card) => [
  `${card.name}  (${card.id}, family: ${card.family})`,
  `  Idea: ${card.idea}`,
  `  Built like this: ${card.compose}`,
  `  Suits: ${card.suits}. Less fit for: ${card.not}.`,
  `  It goes wrong as: ${card.trap}`,
  `  Picture: ${picturePath(card)}`,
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
  const known = (id) => id === undefined || cards.some((card) => card.id === id);
  const isIdea = (idea) => isText(idea?.picture) && known(idea.card);
  if (!entry.offers.every((item) => Array.isArray(item?.ideas) && item.ideas.length === OFFERED && item.ideas.every(isIdea))) return false;
  if (entry.pick === undefined) return true;
  return isIdea(entry.pick) && (entry.pick.wish === undefined || isText(entry.pick.wish)) && [undefined, 'lead'].includes(entry.pick.by);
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

/** The lines for the brief, and nothing else: in a live job, notes that were printed beside them ended up in the designer's brief. */
function describePick(cards, { picture, card, wish, by }) {
  const how = [card && `build it as "${findCard(cards, card).name}"`, wish && `in the user's words: "${wish}"`].filter(Boolean).join('; ');
  return [
    'Put this into every brief of the piece, word for word:\n',
    `Picture: ${picture} The ${by ?? 'user'} chose this idea: keep what it shows, and put the care into its one subject (its form, light and material), so that it is simple but never clip art.`,
    LAYOUT,
    ...(how ? [`Direction: ${how}. The picture comes first: where the two disagree, keep the picture and say so. ${KEEP}`] : []),
  ].join('\n');
}

function readIdeas(given, cards) {
  if (given?.length !== OFFERED) refuse('Give --idea three times: "<style id or none> | <what people see>".');
  const ideas = given.map((value) => {
    const bar = value.indexOf('|');
    if (bar < 0) refuse(`This idea has no "|" between the style and what people see: ${value.slice(0, 80)}`);
    const id = value.slice(0, bar).trim();
    return { picture: sentence(value.slice(bar + 1), 'idea'), ...(id !== 'none' && { card: findCard(cards, id).id }) };
  });
  if (new Set(ideas.map((idea) => idea.picture.toLowerCase())).size < OFFERED) refuse('Two of the ideas are the same. The user needs three different pictures.');
  const families = ideas.filter((idea) => idea.card).map((idea) => findCard(cards, idea.card).family);
  if (new Set(families).size < families.length) refuse('Two of the styles are from one family, so the pictures would look alike. Take styles of different families.');
  return ideas;
}

function offer(options) {
  const cards = loadCards();
  const ideas = readIdeas(options.idea, cards);
  const reason = options.again === undefined ? undefined : clean(options.again, 'again');
  return onPiece(options, cards, ({ entry, ledger, save }) => {
    const print = (offered, heading) => [
      heading,
      ...offered.map(({ picture, card: id }, index) => {
        if (!id) return `${index + 1}. ${picture}\n   No style from the gallery.`;
        const card = findCard(cards, id);
        const twin = ledger.pieces.find((item) => item !== entry && item.pick?.card === id);
        return [
          `${index + 1}. ${picture}`,
          `   Style: ${card.name}. ${card.idea} Less fit for: ${card.not}.`,
          ...(twin ? [`   The piece "${twin.piece}" has this style. Keep it only when the two belong together.`] : []),
          `   Example: ${picturePath(card)}`,
        ].join('\n');
      }),
      `All styles with pictures: ${GALLERY}`,
    ].join('\n\n');
    if (entry.pick) return `This piece has its picture already. ${describePick(cards, entry.pick)}`;
    if (entry.offers.length > 0 && !reason) return print(entry.offers.at(-1).ideas, 'These three were offered before:');
    if (entry.offers.length > 1) refuse('This piece had two offers. Ask the user to say in their own words what they want to see.');
    entry.offers.push({ ideas, ...(reason && { reason }) });
    save();
    return print(ideas, 'Put these three to the user, with the example pictures. The user chooses one, changes one, or leaves it to you:');
  });
}

function pick(options) {
  const cards = loadCards();
  if (options.choice === undefined && options.picture === undefined) refuse('Give --choice with the number of the idea, or --picture with what people see.');
  if (options.by !== undefined && options.by !== 'lead') refuse('--by takes only the word lead. Leave it out when the user chose.');
  const given = {
    ...(options.picture !== undefined && { picture: sentence(options.picture, 'picture') }),
    ...(options.card !== undefined && { card: options.card === 'none' ? undefined : findCard(cards, options.card).id }),
    ...(options.wish !== undefined && { wish: clean(options.wish, 'wish') }),
  };
  return onPiece(options, cards, ({ entry, save }) => {
    const offered = options.choice === undefined ? {} : /^[123]$/.test(options.choice) && entry.offers.at(-1)?.ideas[options.choice - 1];
    if (!offered) refuse('--choice is 1, 2 or 3, out of the last offer for this piece.');
    const { picture, card, wish } = { ...offered, ...given };
    entry.pick = { picture, ...(card && { card }), ...(wish && { wish }), ...(options.by && { by: options.by }) };
    save();
    return `Recorded. ${describePick(cards, entry.pick)}`;
  });
}

const COMMANDS = {
  offer,
  pick,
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
