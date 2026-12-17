#!/usr/bin/env node
// Checks three picture ideas for a piece and records who chose what (ADR 0095, ADR 0097).
// It never invents an idea and never chooses. The project's memory is media/direction/ledger.json. No network, no dependency, no other file is written.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OFFERED = 3;
const MAX_TEXT = 400;
const MAX_LEDGER = 1024 * 1024;
const LOCK_WAIT_MS = 3000;
const LOCK_STALE_MS = 60_000;
const SCHEMA = 'creative-direction-ledger/3';
const FILM_LIBRARIES = 'MUST READ for a coded film: for a shot where things fall or collide, where the picture looks drawn by hand, or where one shape becomes another, load the Skill `external-skill-catalog` and read its `references/film-libraries.md` before you write the scene.';
const WORDS = 'Words: finish the picture first. Before that, make two quick layouts that really differ, one of them not centred, with the real words and plain shapes, and look at both 270 px wide. Set all lines as one block on one axis; the picture decides where the block stands, not the habit of top left. Keep the second line near the headline, with the same generous margin on every side. No line smaller than about 1/20 of the short side, none in a pale tint. Only the approved colours, in small details too. Render, clear every warning about the words, and hand over a 270 px copy with the final.';
const KEEP = 'The approved words, colours, fonts, picture idea and rights stay as they are.';
const USAGE = `Usage (absolute project folder):
  list [--shelf styles|looks|spaces|movements]
  show  --card <id>
  offer --project <folder> --piece <name> --idea "<what people see>" (three times, your recommendation first) [--again "<why none of the three fits>"]
  pick  --project <folder> --piece <name> --choice <1, 2 or 3> | --picture "<what people see>"
        [--card <style id the user named, or none>] [--wish "<a style, look or reference in the user's own words>"] --by <user|lead>
"pick" records the choice; --picture next to --choice replaces that idea's sentence. Add --by lead when the choice is yours: the user left it to you, or nobody could be asked.`;

class Refusal extends Error {}
const refuse = (message) => { throw new Refusal(message); };

const OPTIONS = {
  list: ['shelf'],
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

const SCRIPT = fileURLToPath(import.meta.url).replaceAll('\\', '/');
const REFERENCES = path.join(path.dirname(SCRIPT), '..', 'references');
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

function list({ shelf = 'styles' }) {
  if (shelf !== 'styles' && !Object.hasOwn(OTHER_PAGES, shelf)) refuse('--shelf takes styles, looks, spaces or movements.');
  const cards = shelf === 'styles' ? loadCards() : loadShelves()[shelf];
  return cards.map((card) => {
    const family = shelf === 'styles' ? `[${card.family}]  ` : '';
    return `${card.id}  ${family}${card.idea} Suits: ${card.suits}. Less fit for: ${card.not}.`;
  }).join('\n');
}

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
  const isIdea = (idea) => isText(idea?.picture) && !idea.picture.includes('|') && Object.keys(idea).length === 1;
  if (!entry.offers.every((item) => Array.isArray(item?.ideas) && item.ideas.length === OFFERED && item.ideas.every(isIdea))) return false;
  const pick = entry.pick;
  if (pick === undefined) return true;
  return isText(pick?.picture) && known(pick.card) && (pick.wish === undefined || isText(pick.wish))
    && ['user', 'lead'].includes(pick.by) && Object.keys(pick).every((key) => ['picture', 'card', 'wish', 'by'].includes(key));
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

/** Checks the names, then hands this piece's entry to `change` under the lock. */
function onPiece(options, cards, change) {
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(options.piece ?? '')) refuse('--piece is a short name in lower-case letters, digits and hyphens, such as autumn-poster.');
  return withLock(options.project, (file) => {
    const ledger = readLedger(file, cards);
    let entry = ledger.pieces.find((item) => item.piece === options.piece);
    if (!entry) { entry = { piece: options.piece, offers: [] }; ledger.pieces.push(entry); }
    return change({ entry, save: () => writeLedger(file, ledger) });
  });
}

function making(shelf) {
  const motion = shelf === 'movements';
  return `Making: before you build${motion ? ' the timeline' : ''}, run: node "${SCRIPT}" list --shelf ${shelf}. Take the one entry that serves the Picture, run the same script with: show --card <id>, and open its picture. Follow "Made like this", avoid "It goes wrong as", and name the entry${motion ? ' and its Sound line' : ''} in your report. If none fits, say so and go on.${motion ? ` ${FILM_LIBRARIES}` : ''}`;
}

function describePick(cards, { picture, card, wish, by }) {
  const style = card && findCard(cards, card);
  const how = [
    style && `build it as "${style.name}": ${style.compose} It goes wrong as: ${style.trap}`,
    wish && `in the user's words: "${wish}".`,
  ].filter(Boolean).join(' ');
  return [
    'For every brief of the piece:',
    `Picture: ${picture} The ${by} chose this idea: keep what it shows. Draw its one subject with care (form, light, material), with the means of this job; simple, never clip art.`,
    ...(how ? [`Direction: ${how} The picture comes first: where the two disagree, keep the picture and say so. ${KEEP}`] : []),
    '\nOnly for the one who sets the words, when the piece has words:',
    WORDS,
    '\nOnly for a motion designer:',
    making('movements'),
    '\nOnly for a 3D designer:',
    making('spaces'),
  ].join('\n');
}

function readIdeas(given) {
  if (given?.length !== OFFERED) refuse('Give --idea "<what people see>" three times.');
  const ideas = given.map((value) => {
    if (value.includes('|')) refuse('A style is no longer part of an idea. Give only what people see, without "|".');
    return { picture: sentence(value, 'idea') };
  });
  if (new Set(ideas.map((idea) => idea.picture.toLowerCase())).size < OFFERED) refuse('Two of the ideas are the same. The user needs three different pictures.');
  return ideas;
}

function printOffer(ideas) {
  return [
    'Put these three to the user with a recommendation. The user chooses one, changes one or leaves it to the lead:',
    ...ideas.map(({ picture }, index) => `${index + 1}. ${picture}`),
  ].join('\n');
}

function offer(options) {
  const cards = loadCards();
  const ideas = readIdeas(options.idea);
  const reason = options.again === undefined ? undefined : clean(options.again, 'again');
  return onPiece(options, cards, ({ entry, save }) => {
    if (entry.pick) return `This piece has its picture already.\n${describePick(cards, entry.pick)}`;
    if (entry.offers.length > 0 && !reason) return `These three were offered before. ${printOffer(entry.offers.at(-1).ideas)}`;
    if (entry.offers.length > 1) refuse('This piece had two offers. Ask the user to say in their own words what they want to see.');
    entry.offers.push({ ideas, ...(reason && { reason }) });
    save();
    return printOffer(ideas);
  });
}

function pick(options) {
  const cards = loadCards();
  if (options.choice === undefined && options.picture === undefined) refuse('Give --choice with the number of the idea, or --picture with what people see.');
  if (!['user', 'lead'].includes(options.by)) refuse('Say who chose: --by user when the user picked or changed this idea, --by lead when the user left it to you or nobody could be asked.');
  const given = {
    ...(options.picture !== undefined && { picture: sentence(options.picture, 'picture') }),
    ...(options.card !== undefined && { card: options.card === 'none' ? undefined : findCard(cards, options.card).id }),
    ...(options.wish !== undefined && { wish: clean(options.wish, 'wish') }),
  };
  return onPiece(options, cards, ({ entry, save }) => {
    const offered = options.choice === undefined ? {} : /^[123]$/.test(options.choice) && entry.offers.at(-1)?.ideas[options.choice - 1];
    if (!offered) refuse('--choice is 1, 2 or 3, out of the last offer for this piece.');
    const { picture, card, wish } = { ...offered, ...given };
    entry.pick = { picture, ...(card && { card }), ...(wish && { wish }), by: options.by };
    save();
    return describePick(cards, entry.pick);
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
