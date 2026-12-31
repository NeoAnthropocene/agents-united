/**
 * The crew sheet: one file, media/crew.json, that the creatives of one piece share. It holds the theme, the people, the
 * screens, the orders from one craft to another and the tools they agreed on.
 *
 *   node crew.mjs new --job "<what>" (--seconds <n> | --pictures <n>) --crafts <craft,craft>   an empty sheet, never over an old one
 *   node crew.mjs lanes [--write] [--server <url>]     what is ready on this computer for each craft, in one table
 *   node crew.mjs check                                before production: is everything said, and do the tools fit together?
 *   node crew.mjs deliver --order <id> --file <a,b>    hand over a file; a voice adds --times w1=0.5-3.9,w2=... and --chosen "<the user's answer>"
 *   node crew.mjs deliver --mix <wav> --stems vo=<wav>,music=<wav> --lufs <n> --peak <n>     and at the end: deliver --final <mp4>
 *   node crew.mjs check --done                         at the end: one finished film, with sound, from the files that were ordered
 *   node crew.mjs orders --for <craft, owner or all>   the orders, ready to paste into a brief
 *
 * Every command takes --project <folder>; without it the current folder counts. It writes the sheet and,
 * from it, media/timeline.json, media/captions.srt and media/audio-manifest.json. It installs, downloads and renders nothing. Exit codes: 0 ok, 1 the check found a problem, 2 wrong call or no readable sheet.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SOUND, WORDS_A_SECOND, buildManifest, buildTimeline, captionsOf, crowded, goodFormat, hashFile, isNew, list, made, oldParts, recordFor, round, rows, sameWords, spokenLines, text, timesCommand, voiceWaits, voices, whyOld, wrongLength } from './record.mjs';

class Refusal extends Error {}

const SCHEMA = 'crew-sheet/2';
const SHEET = 'media/crew.json';
const TIMELINE = 'media/timeline.json', CAPTIONS = 'media/captions.srt', MANIFEST = 'media/audio-manifest.json', SYNC = 'media/specs/mux-sync.json';

/** What each craft must be told, who makes it, and where a ready workflow would be listed. `choose`: the owner decides between code and a model. */
const CRAFTS = {
  picture: { owner: 'creative designer', say: ['subject', 'frame', 'style', 'keep'], jobs: ['new-picture', 'change-picture'], code: 'SVG, HTML or a shader' },
  video: { owner: 'motion designer', say: ['action', 'keep'], jobs: ['references-to-video', 'image-to-video', 'text-to-video'], code: 'HTML, SVG, canvas or HyperFrames' },
  music: { owner: 'sound designer', say: ['style', 'mood'], jobs: ['music'], code: 'a coded score', choose: 'exact cue points, notes that can change or separate stems speak for code; singing or the sound of a real recording for a model' },
  effects: { owner: 'sound designer', say: [], jobs: ['sound-effect'], code: 'coded effects', choose: 'the same as for music' },
  voice: { owner: 'sound designer', say: ['how'], jobs: ['speech'], code: null },
  '3d': { owner: '3D designer', say: ['object', 'angle', 'light', 'use'], jobs: ['image-to-3d'], code: 'Three.js' },
};
const names = Object.keys(CRAFTS);
const MODEL_RUNTIMES = /^(comfy|stable-?diffusion|sd\.?cpp|sd-cli|audio\.?cpp|trellis|mflux|diffusers|ace-?step|stable audio|kokoro|llama|whisper|ollama)/i;

const clearYes = answer => /^["'“‘]?yes\b/i.test(answer) && !/[?？]|\/\s*no\b|\bor\s+no\b|\b(?:but|if|unless)\b|^\W*yes\W+once\b/i.test(answer);
/** "comfyui 0.49.0" and "ComfyUI" are one runtime, and so are "sd.cpp" and "stable-diffusion.cpp". */
const ALIASES = [[/^comfy/i, 'ComfyUI'], [/^(stable-?diffusion\.?cpp|sd\.?cpp|sd-cli)/i, 'stable-diffusion.cpp'], [/^audio\.?cpp/i, 'audio.cpp']];
const runtime = tool => ALIASES.find(([name]) => name.test(text(tool)))?.[1] ?? text(tool).replace(/\s+v?\d[\d.]*$/i, '').toLowerCase();
const known = craft => typeof craft === 'string' && Object.hasOwn(CRAFTS, craft);
const filled = value => (Array.isArray(value) ? value.length > 0 : text(value) !== '');
const near = (a, b) => Math.abs(a - b) < 0.01;
/** Fields that are lists, and every field that this script or a brief reads. An agent that invents a name hears about it. */
const LISTS = { screen: ['words', 'stage', 'things'], order: ['screens', 'words', 'from', 'cues', 'quiet'], tool: [], cast: [], stage: [], place: ['views'], view: [], thing: [] };
const FIELDS = {
  screen: ['id', 'from', 'to', 'see', 'moves', 'hear', 'words', 'place', 'view', 'camera', 'things', 'stage', 'crosses'],
  cast: ['id', 'who', 'wears', 'from'],
  place: ['id', 'what', 'from', 'views'],
  view: ['id', 'what', 'from'],
  thing: ['id', 'what', 'from'],
  stage: ['who', 'side', 'spot', 'turned', 'looks', 'does', 'holds'],
  order: ['id', 'craft', 'owner', 'screens', 'words', 'from', 'cues', 'quiet', 'strongest', 'tempo', 'speaker', 'chosen', 'file', 'left', 'told', 'made', ...new Set(Object.values(CRAFTS).flatMap(craft => craft.say))],
  tool: ['craft', 'kind', 'tool', 'with', 'reason', 'open', 'yes', 'agreed', 'objection', 'decision'],
};
/** How the two fields are written that crews got wrong in live runs. */
const WORD_SHAPE = '{ "id": "w1", "text": "Take your time.", "use": "spoken" or "shown" }';
const CAST_SHAPE = '{ "id": "p1", "who": "", "wears": "", "from": "" }';
const KEPT_SHAPE = { place: '{ "id": "shop", "what": "", "from": "" }', thing: '{ "id": "radio", "what": "", "from": "" }' };
const VIEW_SHAPE = '"views": [ { "id": "close", "what": "", "from": "" } ]';
const STAGE_SHAPE = '{ "who": "p1", "side": "left", "spot": "", "turned": "", "looks": "", "does": "", "holds": "" }';
const WAYS = 'Before anybody produces, the lead tells the user and lets them choose: a silent film or one without this part; their own sound (then clear "left" and give the tool the kind "supplied"); or another Bundle that has a sound role, marketing-media-production or digital-agency. Write the answer into "told"';
const OTHER_WAYS = 'Before anybody produces, the lead tells the user, who chooses: without this part, their own file, or another Bundle. Write the answer into "told"';
const sayOf = order => (known(order.craft) ? CRAFTS[order.craft].say : []);
const SIDES = ['left', 'centre', 'right'];
/** Words that put a person into a picture. Whole words only: "snowman", "manual", "man-made" and "in person" name nobody. */
const PERSON = /(?<![\p{L}\p{N}-])(she|he|woman|women|man|men|girl|boy|child|children|(?<!\bin )person|people|couple)(?![\p{L}\p{N}-])/iu;
const named = screen => PERSON.exec(`${text(screen.see)} ${text(screen.moves)}`)?.[1];
/** "assets/teapot.png" is a file, "clips" is the id of an order. */
/** "The red cup." and "a red cup" are one thing. */
const bareName = value => text(value).toLowerCase().replace(/[.,;]+$/, '').replace(/^(the|a|an|his|her|their|my)\s+/, '').trim();
/** "the old radio under his left arm" is "old radio" in somebody's hands. */
const heldName = value => bareName(bareName(value).replace(/\s+(under|in|on|with|at|by|beside|against|behind|over|from|between|close to)\s.*$/, ''));
/** The side that a spot names: "behind the left end of the bench". "Right behind the bench" names none. */
const spotSide = spot => {
  const sides = SIDES.filter(side => new RegExp(`\\b${side}\\b${side === 'right' ? '(?!\\s+(behind|beside|next|by|under|above|in front|at)\\b)' : ''}`, 'i').test(text(spot)));
  return sides.length === 1 ? sides[0] : '';
};
/** The screens that show a row of "places" or of "things". A thing is also there when somebody holds it. */
const screensWith = (kind, id, screens) => screens.filter(screen => (kind === 'place' ? [screen.place] : [...list(screen.things), ...rows(screen.stage).map(row => heldName(row.holds))]).some(value => bareName(value) && bareName(value) === bareName(id)));
const KEPT = [['place', 'places'], ['thing', 'things']];
/** What one order makes for the film: the persons, places and things whose picture is this order. */
const shownBy = (sheet, id) => [
  ...[['person', 'cast'], ...KEPT].flatMap(([kind, key]) => rows(sheet[key]).filter(row => text(row.from) === id).map(row => ({ kind, row }))),
  ...rows(sheet.places).flatMap(place => rows(place.views).filter(view => text(view.from) === id).map(row => ({ kind: 'view', row, place }))),
];
/** The picture of a place stays where its camera stood, so a close shot or another angle takes a view of its own. */
const viewOf = (place, screen) => rows(place.views).find(view => bareName(view.id) === bareName(screen.view));
const isClose = screen => /\bclose[- ]?(up|shot|crop)\b/i.test(`${text(screen.see)} ${text(screen.camera)}`);
/** The pictures of the places, the things and the people on these screens, one entry for each time a screen shows one; '' where a row has none. */
const picturesOn = (sheet, screens) => screens.flatMap(screen => {
  const on = (kind, key) => rows(sheet[key]).filter(row => screensWith(kind, row.id, [screen]).length);
  return [...on('place', 'places').map(place => viewOf(place, screen) ?? place), ...on('thing', 'things'), ...rows(sheet.cast).filter(person => rows(screen.stage).some(row => text(row.who) === text(person.id)))].map(row => text(row.from));
});
const isFile = id => /\.[a-z0-9]{2,5}$/i.test(id);
/** Sounds that code can only make from filtered noise. Heard blind, a hiss was named as a fault in five of the six films that had them. */
/** An order for one tone in place of music. Heard blind, such a tone made a calm tea clip sound like a thriller. */
const TONE = /^(a |an |one |the )?(single |one |low |warm |soft |long |quiet |deep |sustained |held )*(tone|drone|hum|note)\b/i;
const NOISE = /\b(water|pour(s|ed|ing)?|steam(s|ing)?|hiss(es|ing)?|bubbl(e|es|ing)|boil(s|ing)?|wind|rain|breeze|sea|waves|fire|crackl(e|es|ing)|applause)\b/i;

// ----------------------------------------------------------------------------------------------------------- the sheet file

const sheetPath = project => path.join(project, ...SHEET.split('/'));

function load(project) {
  let raw;
  try { raw = fs.readFileSync(sheetPath(project), 'utf8'); } catch { throw new Refusal(`there is no ${SHEET} in this project: start with "new"`); }
  let sheet;
  try { sheet = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch (error) { throw new Refusal(`${SHEET} is not valid JSON: ${error.message}`); }
  if (!sheet || typeof sheet !== 'object' || Array.isArray(sheet)) throw new Refusal(`${SHEET} is not a crew sheet`);
  return sheet;
}

const store = (project, sheet, flag = 'w') => fs.writeFileSync(sheetPath(project), `${JSON.stringify(sheet, null, 2)}\n`, { flag });

function blankOrder(craft, screens, film) {
  const order = { id: craft, craft, owner: CRAFTS[craft].owner, screens };
  for (const key of CRAFTS[craft].say) order[key] = '';
  if (craft === 'music') Object.assign(order, { cues: [{ at: 0, what: '' }], strongest: '', quiet: [] });
  if (craft === 'effects') order.cues = [{ at: 0, what: '' }];
  if (craft === 'voice' || (craft === 'video' && film)) order.words = [];
  if (craft === 'voice') Object.assign(order, { speaker: '', chosen: '' });
  return { ...order, from: [], file: '', left: '', told: '' };
}

function fresh(opts) {
  const job = text(opts.job);
  if (!job) throw new Refusal('say the job: --job "<what the user asked for>"');
  const film = opts.seconds !== undefined;
  if (film && opts.pictures !== undefined) throw new Refusal('take --seconds for a film or --pictures for pictures, not both');
  const size = Number(film ? opts.seconds : opts.pictures);
  if (!(size > 0) || size > 3600 || (!film && !Number.isInteger(size))) throw new Refusal('say the length of a film with --seconds <n>, or the number of pictures with --pictures <n>');
  const crafts = [...new Set(text(opts.crafts).toLowerCase().split(',').map(item => item.trim()).filter(Boolean))];
  if (!crafts.length || crafts.some(craft => !known(craft))) throw new Refusal(`--crafts takes one or more of: ${names.join(', ')}`);
  const [, width, height] = /^(\d+)x(\d+)$/i.exec(text(opts.size)) ?? [null, 0, 0];
  if (opts.size !== undefined && !Number(width)) throw new Refusal('--size is width x height in pixels, such as 1080x1080');
  const count = film ? Math.max(1, Math.round(size / 5)) : size;
  const screens = Array.from({ length: count }, (_, i) => ({
    id: `s${i + 1}`, ...(film ? { from: Math.min(size, i * 5), to: i === count - 1 ? size : (i + 1) * 5 } : {}), see: '', ...(film ? { moves: '', hear: '' } : {}), words: [], place: '', camera: '', things: [], stage: [],
  }));
  const ids = screens.map(item => item.id);
  return {
    schema: SCHEMA, job, seconds: film ? size : null, language: text(opts.language), where: text(opts.where),
    ...(film ? { format: { fps: 30, width: Number(width), height: Number(height) }, loudness: { lufs: -16, peak: -1 } } : {}),
    theme: { says: '', feeling: '', words: [] }, cast: [], places: [], things: [],
    screens, orders: crafts.map(craft => blankOrder(craft, ids, film)),
    tools: crafts.map(craft => ({ craft, kind: '', tool: '', with: '', reason: '', open: 'none', yes: '', agreed: '', objection: '', decision: '' })),
    final: '', heard: '',
  };
}

// --------------------------------------------------------------------------------------------------------------- the check

/** The orders in the sequence of their inputs, and else of the crafts; null when some wait for each other. */
function sequence(orders) {
  const rank = order => ['picture', '3d', 'voice', 'video', 'music', 'effects'].indexOf(order.craft);
  const done = [], left = [...orders].sort((a, b) => rank(a) - rank(b));
  while (left.length) {
    const next = left.findIndex(order => list(order.from).every(id => done.some(item => item.id === id) || !orders.some(item => item.id === id)));
    if (next < 0) return null;
    done.push(...left.splice(next, 1));
  }
  return done;
}

/** What a sheet must say once for everybody: where the piece is shown, its language, its size and its loudness. */
function lacking(sheet) {
  const film = typeof sheet.seconds === 'number', lacks = [];
  if (!text(sheet.language) && rows(sheet.theme?.words).length) lacks.push(['language', 'the language of the words, such as "German"']);
  if (!text(sheet.where)) lacks.push(['where', 'where it will be shown, and to whom: that decides the size and the loudness']);
  if (film && !goodFormat(sheet.format)) lacks.push(['format', 'pictures a second and the size in even numbers: { "fps": 30, "width": 1080, "height": 1080 }']);
  if (film && ![sheet.loudness?.lufs, sheet.loudness?.peak].every(Number.isFinite)) lacks.push(['loudness', '{ "lufs": -16, "peak": -1 }, or what the place of showing asks for']);
  return lacks;
}

/** `has` says whether a supplied file is there; without it every name of a file is taken. */
export function checkSheet(sheet, has = () => true) {
  const found = [];
  const problem = (where, say) => found.push({ level: 'problem', where, say });
  const note = (where, say) => found.push({ level: 'note', where, say });
  const film = typeof sheet.seconds === 'number';
  const screens = rows(sheet.screens), orders = rows(sheet.orders), tools = rows(sheet.tools), words = rows(sheet.theme?.words);
  const here = orders.filter(order => !text(order.left));
  const shape = (kind, where, row) => {
    for (const [key, value] of Object.entries(row)) {
      if (!FIELDS[kind].includes(key)) note(where, `"${key}" is a field that nobody reads`);
      else if (LISTS[kind].includes(key)) { if (!Array.isArray(value)) problem(where, `"${key}" is a list: [ ... ]`); }
      else if (Array.isArray(value) && !['file', 'open'].includes(key)) problem(where, `"${key}" is one text, not a list`);
      else if (key === 'id' && typeof value !== 'string') problem(where, '"id" is a text in quotes');
    }
  };
  const need = (where, row, keys) => { const empty = keys.filter(key => !filled(row[key])); if (empty.length) problem(where, `empty: ${empty.join(', ')}`); };
  const unique = (what, items) => { const ids = items.map(item => text(item.id)); if (ids.some(id => !id) || new Set(ids).size !== ids.length) problem(what, 'each one needs its own id'); };

  if (!film && sheet.seconds !== null) problem('seconds', 'the length of a film is a number without quotes, and null for pictures');
  else if (film && !(sheet.seconds > 0)) problem('seconds', 'the length of a film is a number above 0');
  else if (!film && screens.some(screen => 'from' in screen || 'to' in screen)) problem('seconds', 'the screens have times, so this is a film: give its length as a number');

  // where it is shown, in which language, how large
  if (isNew(sheet)) for (const [where, say] of lacking(sheet)) problem(where, `it is empty: ${say}`);

  // 1 the theme
  if (!text(sheet.theme?.says)) problem('theme', '"says" is empty: one sentence with the meaning of the piece, from the copy owner. Words that are spoken or shown go into "words"');
  if (!text(sheet.theme?.feeling)) problem('theme', '"feeling" is empty');
  const plain = list(sheet.theme?.words).length !== words.length;
  if (plain) problem('theme.words', `each one is ${WORD_SHAPE}; screens and orders name it by its id`);
  unique('theme.words', words);
  const wordIds = (where, ids) => {
    if (plain) return;
    for (const id of list(ids).filter(item => !words.some(word => word.id === item))) {
      const meant = words.find(word => text(word.text) === text(id));
      problem(where, meant ? `name the words by their id: ${meant.id}` : `the words ${id} are not in the theme`);
    }
  };
  for (const word of words) {
    if (!text(word.text)) problem(`word ${word.id}`, 'the exact words are missing');
    if (!['spoken', 'shown'].includes(word.use)) problem(`word ${word.id}`, '"use" is spoken or shown');
  }

  // 2 the people. An input is an order, or a supplied file.
  const input = (where, id) => {
    if (orders.some(other => other.id === id)) return;
    const maker = orders.find(other => [].concat(other.file ?? []).includes(id));
    if (maker) problem(where, `it waits for the file of ${maker.id}: name the order, "${maker.id}"`);
    else if (!isFile(text(id))) problem(where, `it waits for ${id}, and there is no such order`);
    else if (!has(id)) problem(where, `it uses ${id}, and there is no such file: name a supplied file, or the order that makes it`);
  };
  const cast = rows(sheet.cast);
  if ('cast' in sheet && (!Array.isArray(sheet.cast) || cast.length !== sheet.cast.length)) problem('cast', `the cast is a list: [ ... ] of ${CAST_SHAPE}`);
  unique('cast', cast);
  for (const person of cast) {
    const where = `cast ${person.id}`;
    shape('cast', where, person);
    need(where, person, ['who', 'wears']);
    if (text(person.from)) input(where, text(person.from));
    if (!screens.some(screen => rows(screen.stage).some(row => text(row.who) === text(person.id)))) note(where, 'no screen has this person in its "stage"');
  }
  if (film && !('cast' in sheet) && screens.some(named)) note('cast', `a person is in the words and the sheet has no "cast", so nobody checks that they stay the same: add "cast": [ ${CAST_SHAPE} ] and give each screen "place" and "stage": [ ${STAGE_SHAPE} ]`);

  // the places and the things that return: one description and one picture for the whole film
  const byModel = film && tools.some(row => row.craft === 'video' && row.kind === 'model');
  const byAnyModel = tools.some(row => ['picture', 'video'].includes(row.craft) && row.kind === 'model'); // code draws the same thing twice by itself
  // screens of an order that opens with "One take" are one shot: nothing in it can come back changed after a cut
  const takes = orders.filter(order => order.craft === 'video' && !text(order.left) && /^one (long |single |continuous )?(take|shot)\b/i.test(text(order.action)));
  const shotOf = screen => takes.find(order => list(order.screens).includes(screen.id)) ?? screen;
  const returns = used => new Set(used.map(shotOf)).size > 1;
  const ids = found => found.map(screen => screen.id).join(', ');
  /** Every place and every returning thing on these screens has a picture, ordered or supplied. */
  const pictured = on => {
    const places = on.filter(screen => bareName(screen.place)).map(screen => { const row = rows(sheet.places).find(place => bareName(place.id) === bareName(screen.place)); return row && (viewOf(row, screen) ?? row); });
    const names = [...new Set(on.flatMap(screen => [...list(screen.things).map(bareName), ...rows(screen.stage).map(row => heldName(row.holds))]).filter(Boolean))];
    const things = names.filter(name => returns(screensWith('thing', name, screens))).map(name => rows(sheet.things).find(row => bareName(row.id) === name));
    return places.length + things.length > 0 && [...places, ...things].every(row => text(row?.from));
  };
  for (const [kind, key] of KEPT) {
    const all = rows(sheet[key]);
    if (key in sheet && (!Array.isArray(sheet[key]) || all.length !== sheet[key].length)) problem(key, `it is a list: [ ... ] of ${KEPT_SHAPE[kind]}`);
    unique(key, all);
    for (const row of all) {
      const where = `${kind} ${row.id}`, used = screensWith(kind, row.id, screens);
      shape(kind, where, row);
      need(where, row, ['what']);
      if (text(row.from)) input(where, text(row.from));
      else if (byModel && returns(used)) problem(where, `it returns in ${ids(used)} and has no picture: name in "from" the picture order that shows it (${kind === 'place' ? 'the empty place, made first' : 'the thing alone'}; a start picture with all of it counts), or a supplied file. Described in words only, places and things changed from clip to clip`);
      if (!used.length) note(where, `no screen has it in its "${key === 'places' ? 'place' : 'things'}"`);
      const maker = orders.find(order => order.id === text(row.from));
      if (byModel && maker) for (const order of orders.filter(item => item.craft === 'video' && item !== maker && !text(item.left))) {
        if (used.some(screen => list(order.screens).includes(screen.id) && !(kind === 'place' && viewOf(row, screen))) && !list(order.from).includes(maker.id)) problem(`order ${order.id}`, `the picture of the ${kind} ${row.id} comes from the order ${maker.id}: name it in "from"`);
      }
    }
    // what returns and has no row: a place by its name, a thing in somebody's hands by its words
    const names = [...new Set(screens.flatMap(screen => (kind === 'place' ? [bareName(screen.place)] : rows(screen.stage).map(row => heldName(row.holds))).filter(Boolean)))];
    for (const name of byAnyModel ? names : []) {
      const used = screensWith(kind, name, screens);
      if (!returns(used) || all.some(row => bareName(row.id) === name)) continue;
      (key in sheet ? problem : note)(key, `"${name.length > 60 ? `${name.slice(0, 57)}...` : name}" ${kind === 'place' ? 'is the place of' : 'is held in'} ${ids(used)} and no row describes it, so every shot can show another one: add ${KEPT_SHAPE[kind]}`);
    }
  }
  for (const place of rows(sheet.places)) {
    const used = screensWith('place', place.id, screens), first = orders.find(order => order.id === text(place.from));
    if ('views' in place) unique(`the views of the place ${place.id}`, rows(place.views));
    for (const view of rows(place.views)) {
      const where = `place ${place.id}, view ${view.id}`, maker = orders.find(order => order.id === text(view.from));
      shape('view', where, view);
      need(where, view, ['what', 'from']);
      if (text(view.from)) input(where, text(view.from));
      if (!maker) continue;
      if (first && maker !== first && !list(maker.from).includes(first.id)) problem(`order ${maker.id}`, `it shows the place ${place.id} in another view and is not made from its first picture: name ${first.id} in "from", or it is another place`);
      const shots = used.filter(screen => viewOf(place, screen) === view);
      if (byModel) for (const order of orders.filter(item => item.craft === 'video' && !text(item.left))) {
        if (shots.some(screen => list(order.screens).includes(screen.id)) && !list(order.from).includes(maker.id)) problem(`order ${order.id}`, `the picture of the ${where} comes from the order ${maker.id}: name it in "from"`);
      }
    }
    for (const screen of used) if (text(screen.view) && !viewOf(place, screen)) problem(`screen ${screen.id}`, `"${screen.view}" in "view" is no row of "views" of the place ${place.id}`);
    const close = used.filter(screen => isClose(screen) && !text(screen.view));
    if (byModel && returns(used) && text(place.from) && close.length && !used.every(isClose)) note(`place ${place.id}`, `${ids(close)} ${close.length > 1 ? 'are close shots and take' : 'is a close shot and takes'} the wide picture: the camera stays where that picture was taken, and the shot becomes wide. Give the place ${VIEW_SHAPE}, made from the first picture, and name it in "view" of the screen. Another angle needs the same`);
  }
  for (const screen of screens) for (const id of list(screen.things)) if (!rows(sheet.things).some(row => bareName(row.id) === bareName(id))) problem(`screen ${screen.id}`, `"${id}" in "things" is no row of "things"`);
  if (byModel && Array.isArray(sheet.things) && !sheet.things.length && returns(screens)) note('things', 'the list is empty: name what is seen in more than one shot, also when nobody holds it, or it can look different in each. Nothing returns? Then this is right');
  if (byModel && 'places' in sheet && returns(screens)) {
    for (const screen of screens) {
      const blind = rows(screen.stage).filter(row => text(row.who) && !text(row.looks)).map(row => text(row.who));
      if (blind.length) problem(`screen ${screen.id}`, `nothing says where ${blind.join(' and ')} ${blind.length > 1 ? 'look' : 'looks'}: write "looks", at whom or at what ("down at the dial", "at the man who walks away"). Without it people looked into the camera`);
    }
    const loose = screens.filter(screen => rows(screen.stage).length && returns(screensWith('place', screen.place, screens)) && (!text(screen.camera) || rows(screen.stage).some(row => !text(row.spot))));
    if (loose.length) note('screens', `no spot for a person or no camera in ${ids(loose)}: write "spot" by a fixed thing of the place ("behind the bench, at its left end") and "camera", where it stands, so that left and right stay the same`);
  }

  // where they stand in one screen, and whether the camera kept its side since the screen before
  const staging = (where, screen, before) => {
    const stage = rows(screen.stage), ids = stage.map(row => text(row.who));
    if (Array.isArray(screen.stage) && stage.length !== screen.stage.length) problem(where, `"stage" is a list of rows: ${STAGE_SHAPE}`);
    for (const row of stage) {
      shape('stage', where, row);
      if (!cast.some(person => text(person.id) && text(person.id) === text(row.who))) problem(where, `"${text(row.who)}" in "stage" is nobody from the "cast"`);
      if (text(row.side) && !SIDES.includes(text(row.side))) problem(where, `"side" of ${text(row.who)} is left, centre or right`);
    }
    const twice = ids.find((id, i) => id && ids.indexOf(id) !== i);
    if (twice) problem(where, `${twice} is in "stage" twice`);
    else if (stage.length > 1 && stage.some(row => !text(row.side))) problem(where, 'two or more people: give each one a "side", left, centre or right');
    else if (stage.length <= SIDES.length) for (const side of SIDES) { // more people than sides have to share
      const on = stage.filter(row => text(row.side) === side).map(row => text(row.who));
      if (on.length > 1) problem(where, `${on.join(' and ')} are ${on.length > 2 ? 'all' : 'both'} on the ${side}: each one needs its own side`);
    }
    const place = text(screen.place).toLowerCase();
    if (before && place && place === text(before.place).toLowerCase() && !text(screen.crosses)) {
      const at = (one, id) => SIDES.indexOf(text(rows(one.stage).find(row => text(row.who) === id)?.side));
      const swapped = ids.flatMap((a, i) => ids.slice(i + 1).map(b => [a, b])).find(([a, b]) => {
        const sides = [at(before, a), at(before, b), at(screen, a), at(screen, b)];
        return !sides.includes(-1) && (sides[0] - sides[1]) * (sides[2] - sides[3]) < 0;
      });
      for (const row of stage) {
        const was = rows(before.stage).find(one => text(one.who) === text(row.who)), sides = [spotSide(was?.spot), spotSide(row.spot)];
        if (shotOf(before) !== shotOf(screen) && sides.includes('left') && sides.includes('right')) problem(where, `${text(row.who)} stands "${text(was.spot)}" in screen ${before.id} and "${text(row.spot)}" here, in the same place: keep the spot, or say in "crosses" how it changed`);
      }
      if (swapped) problem(where, `${swapped.join(' and ')} swapped sides since screen ${before.id}: the camera jumped to the other side of them. Keep the sides, or say in "crosses" why they changed`);
    }
    if ('cast' in sheet && !stage.length && named(screen)) problem(where, `"see" or "moves" names a person ("${named(screen)}"), and "stage" is empty: write who is there, from the "cast", as ${STAGE_SHAPE}. Passers-by are one row of the cast for all of them`);
  };

  // 3 the screens
  if (!screens.length) problem('screens', 'there is none');
  unique('screens', screens);
  let end = 0, before = null;
  for (const screen of screens) {
    shape('screen', `screen ${screen.id}`, screen);
    need(`screen ${screen.id}`, screen, film ? ['see', 'moves', 'hear'] : ['see']);
    if (film) {
      if (!(typeof screen.from === 'number' && typeof screen.to === 'number' && screen.to > screen.from)) problem(`screen ${screen.id}`, '"from" and "to" are seconds, and it ends after it starts');
      else if (!near(screen.from, end)) problem(`screen ${screen.id}`, `starts at ${screen.from}, but the one before it ends at ${end}`);
      end = screen.to;
    }
    wordIds(`screen ${screen.id}`, screen.words);
    staging(`screen ${screen.id}`, screen, before);
    before = screen;
  }
  if (film && screens.length && !near(end, sheet.seconds)) problem('screens', `the last one ends at ${end}, the film at ${sheet.seconds}`);

  // 4 the orders
  if (!orders.length) problem('orders', 'there is none');
  unique('orders', orders);
  for (const order of orders) {
    const where = `order ${order.id}`, craft = known(order.craft) ? CRAFTS[order.craft] : null;
    shape('order', where, order);
    if (text(order.left)) {
      if (text(order.told)) note(where, `not made here: ${order.left}. The user's choice: ${order.told}`);
      else (isNew(sheet) ? problem : note)(where, `not made here: ${order.left}. ${film && SOUND.includes(order.craft) ? WAYS : OTHER_WAYS}`);
      if (craft) continue;
    }
    if (!craft) { problem(where, `"craft" is one of: ${names.join(', ')}`); continue; }
    need(where, order, ['owner', ...craft.say]);
    if (!list(order.screens).length) problem(where, 'it serves no screen');
    for (const id of list(order.screens)) if (!screens.some(screen => screen.id === id)) problem(where, `there is no screen ${id}`);
    wordIds(where, order.words);
    for (const id of list(order.from)) input(where, id);
    if (order.craft === '3d' && text(order.use) && !['seen', 'guide'].includes(order.use)) problem(where, '"use" is seen (it is in the picture) or guide (it only guides the video)');
    if (film && order.craft === 'video' && list(order.screens).length > 1 && tools.some(row => row.craft === 'video' && row.kind === 'model')
      && !list(order.from).some(id => orders.some(item => item.id === id && item.craft === 'picture'))
      && !pictured(screens.filter(screen => list(order.screens).includes(screen.id)))) note(where, 'several shots from a video model and no picture order in "from": make one start picture with the people, the product and the place. What happens without a break is one take from it, and a shot after a cut starts from it again. A shot that only goes on from the last one turned the product around');
    if (order.craft === 'music' || order.craft === 'effects') {
      const cues = rows(order.cues);
      if (!cues.length) problem(where, 'cues: there is none, for example { "at": 2.5, "what": "the door opens, the music stops" }');
      for (const cue of cues) {
        if (typeof cue.at !== 'number' || !text(cue.what)) problem(where, 'cues: each one has "at" in seconds and "what" happens');
        else if (film && (cue.at < 0 || cue.at > sheet.seconds)) problem(where, `cues: ${cue.at} is outside the ${sheet.seconds} seconds`);
      }
      if (order.craft === 'effects' && tools.some(row => row.craft === 'effects' && row.kind === 'code')) {
        const noisy = cues.filter(cue => NOISE.test(text(cue.what)));
        if (noisy.length) note(where, `the sound at ${noisy.map(cue => `${cue.at} s`).join(', ')}: code makes it from noise, and in most of our films that was heard as a hiss. Take it from the video clip or a recording, or leave it out; code is for ticks, clinks and chimes`);
      }
      if (order.craft === 'music') {
        if (TONE.test(text(order.style)) && !/\b(tune|melody|chords?|motif)\b/i.test(text(order.style).replace(/\b(no|without)( an?)? (tune|melody|chords?|motif)/gi, ''))) problem(where, 'one held tone is not music and sounds like a threat: order a few notes or chords on an instrument, or write in "left" that the piece has no music');
        if (typeof order.strongest !== 'string' || !screens.some(screen => screen.id === order.strongest)) problem(where, '"strongest" names exactly one screen, where the music is at its height');
        if (!list(order.quiet).length) { if (screens.length > 2) problem(where, '"quiet" names the screens where the music steps back'); }
        else for (const id of list(order.quiet)) if (!screens.some(screen => screen.id === id)) problem(where, `quiet: there is no screen ${id}`); else if (id === order.strongest) problem(where, `${id} is the strongest screen and a quiet one`);
        const cuts = !film ? [] : screens.slice(1).map(screen => screen.from);
        if (cuts.length && cues.length && !cues.some(cue => cuts.some(cut => Math.abs(cut - cue.at) <= 0.5))) note(where, 'no cue falls on a change of screen: the music would change at other moments than the picture');
      }
    }
  }
  if (orders.length && !sequence(orders)) problem('orders', 'some of them wait for each other ("from")');
  for (const screen of screens) {
    if (orders.length && !orders.some(order => ['picture', 'video'].includes(order.craft) && list(order.screens).includes(screen.id))) problem(`screen ${screen.id}`, 'nobody makes its picture: no picture or video order serves it');
  }
  for (const word of words.filter(item => item.use === 'spoken')) {
    const on = screens.filter(screen => list(screen.words).includes(word.id));
    if (!film) continue;
    const makers = orders.filter(order => list(order.words).includes(word.id));
    if (!on.length) problem(`word ${word.id}`, 'it is on no screen');
    if (!makers.length && !orders.some(order => order.craft === 'voice' && text(order.left))) problem(`word ${word.id}`, 'nobody speaks it: put it into the "words" of one voice or video order');
    if (makers.length > 1) problem(`word ${word.id}`, `it would be spoken twice: ${makers.map(item => item.id).join(' and ')}`);
    const takes = round(text(word.text).split(/\s+/).length / WORDS_A_SECOND), has = round(on.reduce((sum, screen) => sum + (screen.to - screen.from), 0));
    if (film && on.length && takes > has) problem(`word ${word.id}`, `speaking it takes about ${takes} seconds, its screens have ${has}`);
  }
  if (film) for (const say of crowded(sheet)) (isNew(sheet) ? problem : note)('words', say);

  // 5 the tools: one shared model runtime. Work in code is no runtime and is never refused.
  // The shared one is the runtime of the rows without a reason; of two such runtimes the one that more crafts use, then ComfyUI.
  const users = new Map();
  for (const row of tools.filter(item => item.kind === 'model' && text(item.tool) && here.some(order => order.craft === item.craft))) {
    const name = runtime(row.tool), one = users.get(name) ?? { open: 0, crafts: new Set() };
    if (text(row.reason).length < 12) one.open++;
    users.set(name, { open: one.open, crafts: one.crafts.add(row.craft) });
  }
  const shared = [...users].sort((a, b) => (b[1].open > 0) - (a[1].open > 0) || b[1].crafts.size - a[1].crafts.size || (b[0] === 'ComfyUI') - (a[0] === 'ComfyUI'))[0]?.[0];
  for (const craft of new Set(here.map(order => order.craft))) if (known(craft) && !tools.some(row => row.craft === craft)) problem(`craft ${craft}`, 'no tool is agreed for it');
  for (const row of tools) {
    const where = `tool for ${row.craft}`;
    shape('tool', where, row);
    if (!here.some(order => order.craft === row.craft)) { if (orders.some(order => order.craft === row.craft)) continue; note(where, 'no order needs it'); }
    if (!text(row.tool) || !['model', 'code', 'service', 'supplied'].includes(row.kind)) { problem(where, 'its owner has not answered: "kind" is model, code, service or supplied, and "tool" names it'); continue; }
    if (!text(row.agreed)) problem(where, `${row.tool} is only proposed: its owner answers, and "agreed" says who did`);
    if (row.kind === 'code' && MODEL_RUNTIMES.test(text(row.tool))) problem(where, `${row.tool} loads a model: its kind is model`);
    if (row.kind === 'model' && runtime(row.tool) !== shared && text(row.reason).length < 12) problem(where, `${row.tool} is a second model runtime beside ${shared}: take one that both can use, or write the reason (it cannot do the job, its licence does not fit, or its result was clearly worse)`);
    const open = [].concat(row.open ?? []).map(text).filter(item => item && item !== 'none');
    if (open.length || row.kind === 'service') {
      const answer = text(row.yes);
      if (!answer) problem(where, `ask the user once and write the answer into "yes": ${open.length ? open.join(', ') : 'a service gets the files and can cost money'}`);
      else if (!clearYes(answer)) problem(where, `"yes" holds "${answer}": write the user's yes with what it covers and the date, such as "yes, 4.8 GB, 2026-12-19", or choose another tool`);
    }
    if (text(row.objection) && !text(row.decision)) problem(where, `there is an objection (${row.objection}), and the lead has not written a decision`);
  }
  for (const old of oldParts(sheet, sayOf)) found.push({ level: 'again', ...old });
  return found;
}

// --------------------------------------------------------------------------------------------------------- the finished film

/** What an mp4 or mov holds, read from its own header: picture, sound, length. Null when it is no such file. */
export function mp4Facts(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size, head = Buffer.alloc(16);
    let moov = null;
    for (let at = 0; at + 8 <= size && !moov;) {
      const got = fs.readSync(fd, head, 0, 16, at);
      const type = head.toString('latin1', 4, 8);
      let length = head.readUInt32BE(0);
      const start = length === 1 ? 16 : 8;
      if (length === 1) { if (got < 16) return null; length = Number(head.readBigUInt64BE(8)); }
      if (length === 0) length = size - at;
      if (length < start || at + length > size || !/^[\x20-\x7e]{4}$/.test(type)) return null;
      if (type === 'moov') { if (length > 256e6) return null; moov = Buffer.alloc(length - start); fs.readSync(fd, moov, 0, moov.length, at + start); }
      at += length;
    }
    if (!moov) return null;
    const facts = { video: false, sound: false, seconds: null };
    const walk = (from, to) => {
      for (let at = from; at + 8 <= to;) {
        const length = moov.readUInt32BE(at), type = moov.toString('latin1', at + 4, at + 8), body = at + 8;
        if (length < 8 || at + length > to) return;
        if (type === 'trak' || type === 'mdia') walk(body, at + length);
        if (type === 'hdlr' && length >= 20) { const kind = moov.toString('latin1', body + 8, body + 12); if (kind === 'vide') facts.video = true; if (kind === 'soun') facts.sound = true; }
        if (type === 'mvhd' && length >= 40) {
          const long = moov[body] === 1, scale = moov.readUInt32BE(body + (long ? 20 : 12));
          const units = long ? Number(moov.readBigUInt64BE(body + 24)) : moov.readUInt32BE(body + 16);
          // A film written in fragments has 0 or "all ones" here: its length is not known from this header.
          if (scale && units > 0 && units < (long ? 2 ** 63 : 0xffffffff)) facts.seconds = round(units / scale);
        }
        at += length;
      }
    };
    walk(0, moov.length);
    return facts;
  } finally { fs.closeSync(fd); }
}

/** Why a name is no file of this project; empty when it is one. */
function badFile(project, file) {
  const full = path.resolve(project, file);
  const leaves = (from, to) => { const way = path.relative(from, to); return way === '..' || way.startsWith(`..${path.sep}`) || path.isAbsolute(way); };
  if (path.isAbsolute(file) || leaves(project, full) || (fs.existsSync(full) && leaves(fs.realpathSync(project), fs.realpathSync(full)))) return `${file}: name a file inside the project`;
  return !fs.existsSync(full) || !fs.statSync(full).isFile() || !fs.statSync(full).size ? `${file} is not there` : '';
}
const filesOf = value => [].concat(value ?? []).map(text).filter(Boolean);
const layers = (project, files) => files.map(name => ({ name, full: path.resolve(project, name) }));
const leftOut = sheet => rows(sheet.orders).filter(order => text(order.left));
/** The user chose a film without sound: every order for sound is left, and the answer is in the sheet. */
const silent = sheet => { const sound = rows(sheet.orders).filter(order => SOUND.includes(order.craft)); return sound.length > 0 && sound.every(order => text(order.left) && text(order.told)); };

/** A Skill beside this one, or null when it is not installed. */
async function beside(file) {
  const script = fileURLToPath(new URL(`../../${file}`, import.meta.url));
  return fs.existsSync(script) ? import(pathToFileURL(script).href) : null;
}

async function checkDone(sheet, project) {
  const found = [], problem = (where, say) => found.push({ level: 'problem', where, say }), note = (where, say) => found.push({ level: 'note', where, say });
  const real = (where, file) => { const bad = badFile(project, file); if (bad) problem(where, bad); return bad ? null : path.resolve(project, file); };
  /** Is this still the file that was handed over, and does the sheet know what it was made for? */
  const known = (where, record, files, command) => {
    if (files.some(file => badFile(project, file))) return;
    if (!record?.for) { if (isNew(sheet)) problem(where, `nothing says what ${files.join(', ')} was made for: hand it over with "crew.mjs ${command}"`); return; }
    for (const file of files) {
      if (!record.files?.[file]) problem(where, `${file} was not handed over: run "crew.mjs ${command}"`);
      else if (record.files[file] !== hashFile(path.resolve(project, file))) problem(where, `${file} changed after it was handed over: hand it over again with "crew.mjs ${command}"`);
    }
  };
  for (const order of rows(sheet.orders).filter(item => !text(item.left))) {
    const where = `order ${order.id}`, files = filesOf(order.file);
    if (!files.length) problem(where, 'no file was handed over: run "crew.mjs deliver", with a list when there are several, or say in "left" why it was not made');
    if (!files.map(file => real(where, file)).every(Boolean) || !files.length) continue;
    known(where, order.made, files, `deliver --order ${order.id} --file ${files.join(',')}`);
    if (order.craft === 'music') { const wrong = wrongLength(sheet, order, layers(project, files)); if (wrong) problem(where, `${wrong}: make it again`); }
    if (order.craft === 'voice' && typeof sheet.seconds === 'number') {
      if (!text(order.chosen)) (isNew(sheet) ? problem : note)(where, 'write into "chosen" what the user said to the first takes, or that they declined to listen');
      else if (/^(nobody|no one|none)|without (listening|hearing)|(not|n't) (yet )?(listen|hear)|declin|skip/i.test(text(order.chosen))) note(where, `nobody heard the voice before the film was made: ${order.chosen}`);
    }
  }
  if (typeof sheet.seconds !== 'number') return found;
  const sound = made(sheet).filter(order => SOUND.includes(order.craft)), mix = text(sheet.mix?.file);
  if (sound.length && isNew(sheet)) {
    const planned = spokenLines(sheet).filter(line => !line.measured && !line.away).map(line => line.word.id);
    if (planned.length) problem('words', `${planned.join(', ')}: nobody measured when it is spoken. Run "${timesCommand(sheet, planned)}"`);
    const how = 'deliver --mix <wav> --stems vo=<wav>,music=<wav> --lufs <n> --peak <n>';
    if (!mix) problem('mix', `the sound was not handed over as one mix: run "crew.mjs ${how}"`);
    else if (real('mix', mix)) {
      known('mix', sheet.mix.made, [mix, ...Object.values(sheet.mix.stems ?? {})], how);
      const wrong = wrongLength(sheet, 'mix', layers(project, [mix]));
      if (wrong) problem('mix', `${wrong}: make it again`);
    }
  }
  if (!text(sheet.final)) { problem('final', 'name the one finished film, with picture and sound'); return found; }
  const file = real('final', sheet.final);
  const facts = file && mp4Facts(file);
  if (file) known('final', sheet.made, [sheet.final], `deliver --final ${sheet.final}`);
  if (file && !facts) note('final', 'its header could not be read here (only mp4 and mov can): look at its sound and its length yourself');
  if (facts) {
    if (!facts.video) problem('final', 'it has no picture');
    if (!facts.sound && !silent(sheet)) problem('final', 'it has no sound');
    if (facts.seconds === null) note('final', 'its length is not in its header: look at it yourself');
    if (facts.seconds !== null && Math.abs(facts.seconds - sheet.seconds) > 1) problem('final', `it is ${facts.seconds} seconds long, the sheet says ${sheet.seconds}`);
  }
  if (file && mix && isNew(sheet)) await checkSync(sheet, project, file, problem, note);
  if (!text(sheet.heard)) problem('heard', 'say who listened to the finished film, or "nobody": a model can speak where nobody should, and no picture shows it');
  else if (/^(nobody|no one|none)/i.test(text(sheet.heard))) note('heard', 'nobody listened: ask the user to, and name the places');
  return found;
}

const presetOf = sheet => ({ integratedLufs: sheet.loudness?.lufs ?? -16, toleranceLu: 1, truePeakDbtp: sheet.loudness?.peak ?? -1 });

/** Does the finished film hold this mix, at the right moment? Measured by film-sync.mjs, judged by the shared check. */
async function checkSync(sheet, project, film, problem, note) {
  const review = await beside('audiovisual-review/scripts/review.mjs');
  if (!review) { note('sync', 'the Skill audiovisual-review is not installed, so nobody measured whether picture and sound fit: look and listen'); return; }
  const preset = presetOf(sheet), command = `node .../audiovisual-review/scripts/film-sync.mjs --project . --film ${sheet.final}${preset.integratedLufs === -16 ? '' : ` --target-lufs ${preset.integratedLufs}`}${preset.truePeakDbtp === -1 ? '' : ` --max-true-peak ${preset.truePeakDbtp}`}`;
  const own = name => { try { return JSON.parse(fs.readFileSync(path.join(project, name), 'utf8')); } catch { return null; } };
  const timeline = own(TIMELINE), manifest = own(MANIFEST), sync = own(SYNC);
  if (!timeline || !manifest) return problem('sync', `${timeline ? MANIFEST : TIMELINE} is missing: hand the mix over with "crew.mjs deliver --mix", which writes it`);
  if (!sync) return problem('sync', `nobody measured whether picture and sound fit in the finished film: run "${command}"`);
  if (sync.videoSha256 !== hashFile(film)) return problem('sync', `it was measured on another version of the film: run "${command}" again`);
  const wrong = review.validateMuxSyncReview(timeline, manifest, sync, preset);
  if (wrong.length) problem('sync', `${wrong.slice(0, 3).map(item => item.message).join(' ')} Repair it, then run "${command}" again`);
}

// ------------------------------------------------------------------------------------------ the files that follow from the sheet

const writeText = (project, name, body) => { const full = path.join(project, name); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, body); };
const asJson = value => `${JSON.stringify(value, null, 2)}\n`;

function manifestOurs(file, foreign) {
  if (!fs.existsSync(file)) return true;
  try { if (String(JSON.parse(fs.readFileSync(file, 'utf8')).timelineRevision).startsWith('sheet-')) return true; } catch { /* not a manifest of ours */ }
  foreign(MANIFEST);
  return false;
}

/** Writes the timeline, the captions and the sound manifest again, so that they never differ from the sheet. Files of somebody else stay. */
async function follow(project, sheet, print, found) {
  const foreign = name => found.push({ level: 'problem', where: name, say: 'it was not written from this sheet, so it can say something else. Give it another name and run "check" again; this script then writes it' });
  if (typeof sheet.seconds !== 'number' || !isNew(sheet)) return null;
  if (voiceWaits(sheet)) { print('Voice first: the user hears one or two short takes, or declines to listen, before anybody times the picture. Their answer goes into "chosen"; then the timeline and the captions are written from this sheet.'); return null; }
  const at = name => path.join(project, name), there = name => fs.existsSync(at(name));
  let ours = true, last = '', old = null;
  if (there(TIMELINE)) try { old = JSON.parse(fs.readFileSync(at(TIMELINE), 'utf8')); last = String(old.revision); ours = last.startsWith('sheet-'); } catch { ours = false; }
  if (!ours) { foreign(TIMELINE); return null; }
  const plain = name => fs.readFileSync(at(name), 'utf8').replaceAll('\r\n', '\n');
  const captionsOurs = !there(CAPTIONS) || (old && plain(CAPTIONS) === captionsOf(old));
  const built = buildTimeline(sheet);
  writeText(project, TIMELINE, asJson(built.timeline));
  if (!captionsOurs) { if (built.captions) foreign(CAPTIONS); }
  else if (built.captions) writeText(project, CAPTIONS, built.captions); else if (there(CAPTIONS)) fs.rmSync(at(CAPTIONS));
  if (last !== built.timeline.revision || built.planned.length) print(`${TIMELINE}${built.captions ? ` and ${CAPTIONS} are` : ' is'} written from the sheet, revision ${built.timeline.revision}.${built.planned.length ? ` ${built.planned.join(', ')}: the time is only planned until the voice hands over the measured one.` : ''} Do not change ${built.captions ? 'them' : 'it'} by hand.`);
  const review = await beside('audiovisual-review/scripts/review.mjs');
  if (review && text(sheet.mix?.file) && !built.planned.length && !whyOld(sheet, 'mix', [], sheet.mix.made).length && manifestOurs(at(MANIFEST), foreign)) writeText(project, MANIFEST, asJson(buildManifest(sheet, built, review.timelineFingerprint(built.timeline))));
  return built;
}

function readTimes(sheet, order, given, another) {
  const words = rows(sheet.theme?.words), mine = words.filter(word => word.use === 'spoken' && list(order.words).includes(word.id)), times = new Map();
  for (const part of text(given).split(',').map(item => item.trim()).filter(Boolean)) {
    const [, id, from, to] = /^(.+?)=(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(part) ?? [];
    if (!id || !(Number(to) > Number(from))) throw new Refusal(`"${part}": write the start and the end in seconds of the film, such as --times w1=0.5-3.9,w2=5.3-9`);
    if (!mine.some(word => word.id === id)) throw new Refusal(`${id} is no spoken line of the order ${order.id}`);
    times.set(id, { from: Number(from), to: Number(to) });
  }
  const lines = spokenLines(sheet).filter(line => line.maker === order), open = lines.filter(line => ((another && !times.size) || !line.measured) && !times.has(line.word.id)).map(line => line.word.id);
  if (order.craft === 'voice' && open.length) throw new Refusal(`${another && !times.size ? 'this is a new file: ' : ''}say when ${open.join(', ')} ${open.length > 1 ? 'are' : 'is'} spoken, measured in the film: --times ${open[0]}=<start>-<end>`);
  const all = spokenLines(sheet).map(line => ({ id: line.word.id, line, ...(times.get(line.word.id) ?? (line.measured ? { from: line.start, to: line.end } : {})) })).filter(item => item.from !== undefined).sort((a, b) => a.from - b.from);
  for (const [i, item] of all.entries()) {
    if (item.to > sheet.seconds) throw new Refusal(`${item.id} ends at ${item.to} s, and the film at ${sheet.seconds} s`);
    if (all[i + 1] && all[i + 1].from < item.to) throw new Refusal(`${item.id} and ${all[i + 1].id} overlap`);
  }
  for (const { id, line, from, to } of all) if (times.has(id) && (from < line.from - 0.5 || from >= line.to || to > line.to + 0.5)) throw new Refusal(`${id} at ${from} to ${to} s is not on its screen, ${line.from} to ${line.to} s: place it there, or move the screen in the sheet first`);
  return times;
}

/** Hands over a file: the sheet writes down what it was made for, and a voice when each line is spoken. */
async function deliver(project, opts, print) {
  const kinds = ['order', 'mix', 'final'].filter(key => opts[key] !== undefined);
  if (kinds.length !== 1) throw new Refusal('say what you hand over: --order <id> --file <path>, --mix <wav> or --final <mp4>');
  const kind = kinds[0], stems = {};
  let sheet = load(project);
  const find = from => rows(from.orders).find(item => item.id === opts.order);
  if (kind === 'order' && !find(sheet)) throw new Refusal(`there is no order "${opts.order}". The orders: ${rows(sheet.orders).map(item => item.id).join(', ')}`);
  if (kind === 'order' && text(find(sheet).left)) throw new Refusal(`the order ${opts.order} is left open: clear "left" first`);
  if (kind !== 'order' && typeof sheet.seconds !== 'number') throw new Refusal('these are pictures: hand over the orders, there is no mix and no film');
  if (kind === 'mix') for (const part of text(opts.stems).split(',').map(item => item.trim()).filter(Boolean)) {
    const [, stem, file] = /^(vo|music|sfx)=(.+)$/.exec(part) ?? [];
    if (!stem) throw new Refusal(`"${part}": write --stems vo=<wav>,music=<wav>,sfx=<wav>, each as long as the film`);
    stems[stem] = file.replaceAll('\\', '/');
  }
  const files = (kind === 'order' ? text(opts.file).split(',') : [opts[kind], ...Object.values(stems)]).map(item => item.trim().replaceAll('\\', '/')).filter(Boolean);
  if (!files.length) throw new Refusal('name the file: --file media/voice.wav, several with a comma between them');
  for (const file of files) { const bad = badFile(project, file); if (bad) throw new Refusal(bad); }
  const hashes = Object.fromEntries(files.map(file => [file, hashFile(path.resolve(project, file))]));
  sheet = load(project); // somebody else may have handed over a file in the meantime
  const order = kind === 'order' ? find(sheet) : kind, say = kind === 'order' ? sayOf(order) : [], before = kind === 'order' ? order.made : kind === 'mix' ? sheet.mix?.made : sheet.made;
  if (kind === 'mix' || order.craft === 'music') { const wrong = wrongLength(sheet, order, layers(project, kind === 'mix' ? files.slice(0, 1) : files)); if (wrong) throw new Refusal(wrong); }
  const why = whyOld(sheet, order, say, before), kept = Object.values(before?.files ?? {});
  if (why.length && !text(opts.same) && Object.values(hashes).every(hash => kept.includes(hash))) throw new Refusal(`this is the same file as before, and it no longer fits. ${why.join('; ')}. Make it again; only when it still fits, add --same "<why>"`);
  if (kind === 'mix' && isNew(sheet)) {
    if (checkSheet(sheet, file => fs.existsSync(path.resolve(project, file))).some(item => item.level === 'problem')) throw new Refusal('the sheet has open points: run "crew.mjs check" and settle them first');
    const empty = made(sheet).find(item => SOUND.includes(item.craft) && !filesOf(item.file).length);
    if (empty) throw new Refusal(`the order ${empty.id} has no file yet: hand it over first`);
  }
  const another = Boolean(before?.files) && Object.values(hashes).some(hash => !kept.includes(hash));
  const times = kind === 'order' ? readTimes(sheet, order, opts.times, another) : new Map();
  if (kind === 'order') {
    order.file = files.length > 1 ? files : files[0];
    if (order.craft === 'voice') { if (text(opts.chosen)) order.chosen = text(opts.chosen); if (!text(order.speaker)) order.speaker = files[0]; }
    if (another && order.craft === 'video') for (const line of spokenLines(sheet).filter(item => item.maker === order)) { delete line.word.from; delete line.word.to; }
    for (const word of rows(sheet.theme?.words)) if (times.has(word.id)) Object.assign(word, times.get(word.id));
    order.made = recordFor(sheet, order, say, hashes, text(opts.same));
  } else if (kind === 'mix') {
    const [lufs, peak] = [Number(opts.lufs), Number(opts.peak)];
    if (opts.lufs === undefined || opts.peak === undefined || ![lufs, peak].every(Number.isFinite)) throw new Refusal('add the measured loudness and true peak of the mix: --lufs -16.1 --peak -1.4');
    sheet.mix = { file: files[0], stems, lufs, peak };
    sheet.mix.made = recordFor(sheet, 'mix', [], hashes, text(opts.same));
    if (isNew(sheet) && goodFormat(sheet.format)) {
      const built = buildTimeline(sheet), review = await beside('audiovisual-review/scripts/review.mjs');
      if (built.planned.length) throw new Refusal(`nobody measured when ${built.planned.join(', ')} is spoken: run "${timesCommand(sheet, built.planned)}" first`);
      const lacks = [...new Set(built.timeline.cues.map(cue => cue.kind))].filter(stem => !stems[stem]);
      if (lacks.length) throw new Refusal(`name the layer of each kind of sound, as long as the film: --stems ${lacks.map(stem => `${stem}=<wav>`).join(',')}`);
      const wrong = review ? review.validateAudioManifest(built.timeline, buildManifest(sheet, built, review.timelineFingerprint(built.timeline)), presetOf(sheet)) : [];
      if (wrong.length) throw new Refusal(`the mix does not fit yet. ${[...new Set(wrong.map(item => `${item.message} (${item.path})`))].slice(0, 4).join(' ')}`);
    }
  } else { sheet.final = files[0]; sheet.made = recordFor(sheet, 'final', [], hashes, text(opts.same)); }
  store(project, sheet);
  print(`${kind === 'order' ? `Order ${order.id}` : kind === 'mix' ? 'The mix' : 'The finished film'} is handed over: ${files.join(', ')}. The sheet knows what it was made for.`);
  const stay = another && times.size ? spokenLines(sheet).filter(line => line.maker === order && line.measured && !times.has(line.word.id)).map(line => line.word.id) : [];
  if (stay.length) print(`${stay.join(', ')}: the time stays as it was measured before. If the new file has another, hand it over again with --times.`);
  if (kind === 'order' && order.craft === 'voice' && !text(order.chosen)) print('The user has not heard it yet: the lead asks, then writes the answer into "chosen".');
  const found = checkSheet(sheet, file => fs.existsSync(path.resolve(project, file)));
  if (found.some(item => item.level === 'problem')) print('The sheet has open points, so the timeline was not written: "check" names them.');
  else { const foreign = []; await follow(project, sheet, print, foreign); for (const item of foreign) print(`PROBLEM  ${item.where}: ${item.say}`); }
  for (const item of found.filter(one => one.level === 'again')) print(`AGAIN    ${item.where}: ${item.say}`);
  return 0;
}

// -------------------------------------------------------------------------------------------------- what is ready, the orders

async function triage(deps) {
  if (deps.catalog !== undefined) return deps.catalog;
  const script = fileURLToPath(new URL('../../creative-tech-triage/scripts/workflow-catalog.mjs', import.meta.url));
  return fs.existsSync(script) ? import(pathToFileURL(script).href) : null;
}

async function lanes(project, opts, print, deps) {
  const sheet = load(project), catalog = await triage(deps);
  if (!catalog) { print('creative-tech-triage is not installed, so the tools cannot be compared here. Each owner takes the route of its own Skills and writes it into "tools".'); return 0; }
  const crafts = [...new Set(rows(sheet.orders).filter(order => !text(order.left) && known(order.craft)).map(order => order.craft))];
  let answers = null;
  for (const craft of crafts) {
    const facts = CRAFTS[craft];
    let first = null;
    const shown = new Set();
    print(`\n${craft} (${facts.owner})`);
    for (const job of facts.jobs) {
      const lines = [];
      try { await catalog.main(['find', job, '--json', '--limit', '2', ...(opts.server ? ['--server', opts.server] : [])], line => lines.push(line)); } catch (error) { print(`  ${job}: the index could not answer (${error.message})`); continue; }
      let data;
      try { data = JSON.parse(lines.join('\n')); } catch { print(`  ${job}: ${lines.join(' ')}`); continue; }
      answers = data.comfyui;
      for (const item of data.result) {
        const all = [...item.ours.map(row => ({ name: row.run ?? row.name ?? row.file.replace(/\.json$/, ''), shelf: 'tried here', state: row.check?.state ?? (row.run ? 'a script with its own conditions, see its page' : undefined), what: row.what })),
          ...item.templates.map(row => ({ name: row.name, shelf: row.pinned ? 'pinned' : 'standard, not tried here', state: row.check?.state, what: row.title }))];
        const ready = all.filter(row => row.state === 'ready');
        first ??= ready.find(row => row.shelf !== 'standard, not tried here') ?? null;
        for (const row of [...ready, ...all.filter(one => !ready.includes(one))].slice(0, 3)) if (!shown.has(row.name) && shown.add(row.name)) print(`  ComfyUI  ${row.name}: ${row.state ?? 'not known, ComfyUI does not answer'}; ${row.shelf}; ${String(row.what).split(/[.:;] /)[0]}`);
      }
    }
    if (facts.code) print(`  code     ${facts.code}: always possible, and no second runtime`);
    if (facts.choose) print(`  The ${facts.owner} chooses: ${facts.choose}.`);
    const row = rows(sheet.tools).find(item => item.craft === craft && !text(item.tool));
    if (opts.write && row && first && !facts.choose) { Object.assign(row, { kind: 'model', tool: 'ComfyUI', with: first.name }); print(`  -> written as the proposal: ComfyUI, ${first.name}. Its owner writes "agreed", or an "objection" with another tool`); }
  }
  print(answers ? `\nComfyUI ${answers} answers. A model runtime that is ready wins over one that must be set up.` : '\nComfyUI does not answer. The user starts it; nothing was written as ready.');
  print('Another model runtime (stable-diffusion.cpp, audio.cpp, trellis.cpp) needs a reason in "reason". Work in code needs none.');
  if (opts.write) store(project, sheet);
  return 0;
}

/** For the makers of pictures and clips: the place, the things and the people of this screen, in the full words that every shot repeats. */
function printKept(sheet, order, screen, print) {
  const cast = rows(sheet.cast), bare = value => text(value).replace(/\.+$/, '');
  const pictureOf = row => {
    const maker = rows(sheet.orders).find(item => item.id === row.from);
    return maker === order ? '' : maker ? [].concat(maker.file ?? []).filter(Boolean).join(', ') || `the file of ${maker.id}` : row.from;
  };
  const shown = KEPT.flatMap(([kind, key]) => rows(sheet[key]).filter(row => screensWith(kind, row.id, [screen]).length).map(row => [kind, row]));
  for (const [kind, row] of shown) {
    const view = kind === 'place' ? viewOf(row, screen) : undefined, picture = pictureOf(view ?? row);
    print(`  The ${kind} ${row.id}, say this in every shot, word for word: ${bare(row.what)}.${view ? ` In this shot: ${bare(view.what)}.` : ''}${bare(picture) ? ` Picture: ${picture}.` : ''}`);
  }
  if (cast.length && text(screen.place) && !shown.some(([kind]) => kind === 'place')) print(`  Place: ${text(screen.place)}`);
  if (text(screen.camera)) print(`  Camera: ${bare(screen.camera)}.`);
  const seen = new Set(rows(screen.stage).map(row => text(row.who)).filter(who => cast.some(one => text(one.id) === who))).size;
  if (seen) print(`  Write: "${seen === 1 ? 'One person is' : `${['Two', 'Three', 'Four', 'Five', 'Six'][seen - 2] ?? seen} people are`} in the frame: ..." and name them.`);
  for (const row of rows(screen.stage)) {
    const person = cast.find(one => text(one.id) === text(row.who));
    if (!person) continue;
    const more = [['Wears', person.wears], ['Picture', pictureOf(person)], ['Side', row.side], ['Spot', row.spot], ['Turned', row.turned], ['Looks', row.looks], ['Does', row.does], ['Holds', row.holds]].filter(([, value]) => bare(value)).map(([key, value]) => `${key}: ${bare(value)}.`);
    print(`  ${text(row.who)}, say this in every shot, word for word: ${bare(person.who)}. ${more.join(' ')}`);
  }
}

/** The pictures that this order works from: picture orders, and the supplied files that a row on its screens names. A film drawn in code needs no reference. */
const pictureIds = (sheet, order) => {
  const ordered = list(order.from).filter(id => rows(sheet.orders).some(item => item.id === id && item.craft === 'picture'));
  if (!rows(sheet.tools).some(row => row.craft === 'video' && row.kind !== 'code')) return ordered;
  const files = picturesOn(sheet, rows(sheet.screens).filter(screen => list(order.screens).includes(screen.id))).filter(id => isFile(id) && !rows(sheet.orders).some(item => item.id === id));
  return [...new Set([...ordered, ...files])];
};

function printOrder(sheet, order, print) {
  const film = typeof sheet.seconds === 'number', craft = known(order.craft) ? CRAFTS[order.craft] : { say: [] };
  const screens = rows(sheet.screens).filter(screen => list(order.screens).includes(screen.id));
  const words = rows(sheet.theme?.words).filter(word => list(order.words).includes(word.id)), cast = rows(sheet.cast);
  print(`\nORDER ${order.id}: ${order.craft}, for the ${order.owner}`);
  print(`Piece: ${sheet.job}${film ? `, ${sheet.seconds} seconds` : ''}. Feeling: ${sheet.theme?.feeling}.`);
  if (text(sheet.where) || text(sheet.language)) print([['Shown', sheet.where], ['Language', sheet.language]].filter(([, value]) => text(value)).map(([key, value]) => `${key}: ${text(value).replace(/\.+$/, '')}.`).join(' '));
  if (order.craft === 'video' && goodFormat(sheet.format)) print(`Size: ${sheet.format.fps} frames a second, ${sheet.format.width} x ${sheet.format.height}.`);
  if (SOUND.includes(order.craft) && film && Number.isFinite(sheet.loudness?.lufs)) print(`Loudness of the finished mix: ${sheet.loudness.lufs} LUFS, true peak at most ${sheet.loudness.peak} dBTP.`);
  const old = oldParts(sheet, sayOf).filter(item => item.where === `order ${order.id}` || list(order.words).some(id => item.where === `word ${id}`));
  if (old.length) print(`MAKE AGAIN: ${old.map(item => `${item.where.startsWith('word') ? `${item.where}: ` : ''}${item.say}`).join(' ').replace(/\.*("?)$/, '$1.')}${sameWords(sheet, order).length && order.craft === 'voice' ? ` ${sameWords(sheet, order).join(', ')} did not change: keep ${sameWords(sheet, order).length > 1 ? 'those lines' : 'that line'}.` : ''}`);
  if (order.craft === 'video' && voiceWaits(sheet)) print('WAIT WITH THE TIMING: the user has not heard the voice yet. Draw, build and look at stills; the times come from the voice, and media/timeline.json is written then.');
  if (order.craft === 'voice') {
    const described = text(order.speaker), sample = /\.(wav|flac|mp3|ogg|m4a)$/i.test(described) ? described : filesOf(order.file)[0] ? `${filesOf(order.file)[0]}${described ? ` (${described})` : ''}` : described;
    print(sample ? `The same speaker as in ${sample}: use it as the reference, also for later lines, films and languages.` : 'A new speaker. The file of the chosen take is kept as the reference for later lines, films and languages.');
    if (film && !text(order.chosen)) print('First make one or two short takes and hand their paths to the lead. The user hears them before the picture is timed, or declines to listen. Say that you have not listened when you have not.');
    else if (text(order.chosen)) print(`The user about the takes: ${order.chosen}`);
  }
  print(`What the viewer should take from it (the meaning, not words to speak or to write): ${sheet.theme?.says}`);
  for (const screen of screens) {
    print(`Screen ${screen.id}${film ? `, ${screen.from} to ${screen.to} s` : ''}: ${screen.see}${film ? ` Moves: ${screen.moves} We hear: ${screen.hear}.` : ''}`);
    if (['picture', 'video'].includes(order.craft)) printKept(sheet, order, screen, print);
  }
  if (['picture', 'video'].includes(order.craft) && rows(sheet.screens).length > 1 && [sheet.cast, sheet.places, sheet.things].some(all => rows(all).length)) print('Before you write a prompt, read references/film-consistency.md of the Skill workflow-creative-production: one page on how people, places and things stay the same from shot to shot.');
  if (['picture', 'video'].includes(order.craft) && screens.some(screen => rows(screen.stage).some(row => cast.some(person => text(person.id) === text(row.who))))) print('In a close shot name only the clothes that the frame shows: with jeans and boots in the words, a knee or a boot lay on the table.');
  const close = screens.filter(screen => isClose(screen) && rows(screen.stage).some(row => cast.some(person => text(person.id) === text(row.who))));
  if (order.craft === 'video' && close.length && pictureIds(sheet, order).some(id => shownBy(sheet, id).length === 1)) print(`Plan more than one take of each close shot with a person (${close.map(screen => screen.id).join(', ')}): the same person stood there twice in 2 of 6 of our close shots. Look at each take for a double, a stranger, a loose arm or leg, a second lamp.`);
  for (const key of craft.say) print(`${key}: ${order[key]}`);
  if (order.tempo) print(`tempo: ${order.tempo}`);
  for (const cue of rows(order.cues)) print(`cue at ${cue.at} s: ${cue.what}`);
  if (order.craft === 'effects') print('Few and quiet, under the music, in a file of their own. Water, steam and wind come from the sound of the clip or from a recording, not from noise made in code.');
  if (order.craft === 'music') print(`strongest: ${order.strongest}; quiet: ${list(order.quiet).join(', ') || 'none'}`);
  if (film && order.craft === 'music') print(`It ends, it is not cut: the last note has died away at ${sheet.seconds} s.`);
  if (film && words.some(word => word.use === 'spoken')) print(`The last spoken word is over by ${sheet.seconds - 1} s.`);
  for (const word of words) print(`the exact words: "${word.text}" (${word.use}, on ${screens.filter(screen => list(screen.words).includes(word.id)).map(screen => screen.id).join(', ')})`);
  if (film && order.craft === 'video' && !voiceWaits(sheet)) for (const line of spokenLines(sheet).filter(item => item.on.some(screen => screens.includes(screen)))) print(`caption ${line.start} to ${line.end} s (${line.measured ? 'measured' : 'only planned'}): "${text(line.word.text)}"`);
  for (const row of rows(sheet.tools).filter(item => item.craft === order.craft)) print(`tool: ${row.tool}${text(row.with) ? `, ${row.with}` : ''} (${row.kind})`);
  if (order.craft === 'video' && rows(sheet.tools).some(item => item.craft === 'video' && item.kind === 'model')) print('A video model can talk where nobody should: give every second a part and write who is silent, mouth closed.');
  // A picture of one person, place or thing is a reference. Any other picture of a film is a start picture.
  const alone = shownBy(sheet, order.id).length === 1 ? shownBy(sheet, order.id)[0] : null;
  const pictures = pictureIds(sheet, order);
  if (order.craft === 'video' && pictures.some(id => shownBy(sheet, id).length === 1)) print('A picture of one person, place or thing is a reference, not a start picture: take the reference route of the model, give each picture its number in the prompt and say whom or what it shows.');
  if (order.craft === 'video' && pictures.some(id => shownBy(sheet, id).length !== 1)) print('What happens without a break is one take from the start picture alone, up to about 15 seconds, camera still. A screen is a part of the story, not a clip. Write second by second what happens, how each movement flows into the next, and that nobody freezes. Cut only where the story cuts, and start that shot from the start picture or a close crop of it, or, when it does not show the new view, from the pictures of the people, the place and the things as references. A last picture only where a thing must end in an exact position: a film made of clips between pictures stopped at every picture. Make small takes first, and after two takes show the lead the better one; enlarge only the chosen ones.');
  if (order.craft === 'picture' && alone?.kind === 'view') print(`This picture shows the place ${alone.place.id} again, empty, in another view: ${text(alone.row.what).replace(/\.+$/, '')}. Make it from its first picture: for a closer view enlarge a crop of it, for another angle give it to the model as the reference and make a few, because some only repeat the old view. Then compare the two: the same fixed things, at the same places?`);
  if (order.craft === 'picture' && alone && alone.kind !== 'view') print(`This picture shows the ${alone.kind} ${alone.row.id} alone${{ place: ', empty, without people, its furniture whole in the frame', thing: ', whole in the frame, on a plain ground', person: ', on a plain ground' }[alone.kind]}: ${text(alone.kind === 'person' ? `${alone.row.who}. Wears: ${alone.row.wears}` : alone.row.what)}. Every shot is made from it, so look at it before any clip: does it show each word?`);
  const feedsVideo = order.craft === 'picture' && !alone && rows(sheet.orders).some(item => item.craft === 'video' && list(item.from).includes(order.id));
  const fromPicture = list(order.from).some(id => rows(sheet.orders).some(item => item.id === id && item.craft === 'picture'));
  if (feedsVideo && fromPicture) print('These are further pictures of the same film: the start of a shot after a cut, or the exact end of a movement. One action without a break needs none of them. Make each in one edit of the clean start picture. Ask the model to keep who the person is: face shape, age, hair, glasses, clothes. Never write "keep the face" or "the pose exactly the same": then the film stands still. Name what is different: eyes, head, shoulders, body and the free hand. The hand closes round the thing the way it carries the weight, and holds it at the same place in every picture.');
  if (feedsVideo && !fromPicture) print('This is the start picture of the film. Build it in this order: first the place, empty, with its furniture whole in the frame; then the person in it; then the product. Never add a person to a close-up of the product. The hand that will do the work is in plain sight, and the things stand on the side where that hand uses them. Then look at it at full size, as a stranger would: where the body meets the table and the chair, what stands in front of what, hands, sizes. Every shot copies a fault of this picture.');
  for (const id of list(order.from)) {
    const maker = rows(sheet.orders).find(item => item.id === id);
    print(`input: ${id} (${maker ? [].concat(maker.file ?? []).filter(Boolean).join(', ') || 'not handed over yet' : 'supplied'})`);
  }
  if (['picture', 'video'].includes(order.craft)) print('Compare each thing in "keep" with its own picture, once a second, and count its parts: one spout, one handle, one cup. Do it before the next shot starts from this one, because that shot copies the fault.');
  print('Hand back: the path of the file, how it was made, what you checked by looking and listening, and what is unverified.');
  if (isNew(sheet)) print(`When it is ready, run: crew.mjs deliver --order ${order.id} --file <path>${film && list(order.words).length ? ` --times ${list(order.words).map(id => `${id}=<start>-<end>`).join(',')} (seconds in the film, measured)` : ''}`);
  if (isNew(sheet) && film && SOUND.includes(order.craft)) print('When all sound is ready, one mix with its layers: crew.mjs deliver --mix <wav> --stems vo=<wav>,music=<wav>,sfx=<wav> --lufs <measured> --peak <measured>. It writes the sound manifest.');
  if (isNew(sheet) && film && order.craft === 'video') print('Take times and captions from media/timeline.json and media/captions.srt, which the script writes; never change them by hand. The finished film with its sound: crew.mjs deliver --final <mp4>, then film-sync.mjs of the Skill audiovisual-review measures picture against sound.');
}

// --------------------------------------------------------------------------------------------------------------- the commands

const FLAGS = { project: false, job: false, seconds: false, pictures: false, crafts: false, for: false, server: false, write: true, done: true,
  order: false, file: false, times: false, chosen: false, same: false, mix: false, stems: false, lufs: false, peak: false, final: false, size: false, where: false, language: false };

function parse(argv) {
  const opts = {}, words = [];
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { words.push(argv[i]); continue; }
    const key = argv[i].slice(2);
    if (!Object.hasOwn(FLAGS, key)) throw new Refusal(`unknown option ${argv[i]}`);
    if (!FLAGS[key] && (argv[i + 1] === undefined || argv[i + 1].startsWith('--'))) throw new Refusal(`${argv[i]} needs a value`);
    opts[key] = FLAGS[key] ? true : argv[++i];
  }
  return { command: words[0], opts };
}

export async function main(argv, print = console.log, deps = {}) {
  try {
    const { command, opts } = parse(argv), project = path.resolve(opts.project ?? '.');
    if (command === 'new') {
      if (fs.existsSync(sheetPath(project))) throw new Refusal(`${SHEET} exists: change it, it is not written over`);
      const sheet = fresh(opts);
      try { fs.mkdirSync(path.dirname(sheetPath(project)), { recursive: true }); } catch (error) { throw new Refusal(`the folder media cannot be made: ${error.code}`); }
      store(project, sheet, 'wx');
      print(`${SHEET} is written: ${sheet.screens.length} ${sheet.seconds === null ? 'pictures' : `screens for ${sheet.seconds} seconds (move the cuts to where the story needs them)`}, orders for ${sheet.orders.map(order => order.craft).join(', ')}.`);
      print('Now: the theme (copy owner), the screens and orders (motion creative, or the picture creative for pictures), then "lanes --write" and each owner\'s answer in "agreed", then "check".');
      print(`Each of the theme\'s words is ${WORD_SHAPE}; screens and orders name it by its id. "from" takes the ids of orders and the paths of supplied files.`);
      return 0;
    }
    if (command === 'lanes') return await lanes(project, opts, print, deps);
    if (command === 'orders') {
      const sheet = load(project), orders = rows(sheet.orders), wanted = text(opts.for).toLowerCase();
      if (!wanted) throw new Refusal('say whose orders: --for <craft, owner or all>');
      const mine = orders.filter(order => wanted === 'all' || [order.craft, order.id, order.owner].some(item => text(item).toLowerCase() === wanted));
      if (!mine.length) throw new Refusal(`no order for "${opts.for}". There are orders for: ${[...new Set(orders.map(order => text(order.owner)))].join(', ') || 'nobody'}`);
      const open = checkSheet(sheet, file => fs.existsSync(path.resolve(project, file))).filter(item => item.level === 'problem').length;
      print(open ? `NOT AGREED YET: ${open} point${open === 1 ? '' : 's'} to settle, "check" names them. Plan and answer; make nothing from this.` : 'AGREED: make what the order asks for.');
      for (const order of mine) printOrder(sheet, order, print);
      return 0;
    }
    if (command === 'deliver') return await deliver(project, opts, print);
    if (command === 'check') {
      const sheet = load(project), found = checkSheet(sheet, file => fs.existsSync(path.resolve(project, file)));
      if (!isNew(sheet)) found.push({ level: 'note', where: 'sheet', say: `it was made with an older version of this script and lacks: ${[...lacking(sheet).map(([where]) => where), 'what each file was made for'].join(', ')}. It still works. To get the timeline, the captions and the check for old sound, fill these in and write "schema": "${SCHEMA}"` });
      if (!found.some(item => item.level === 'problem')) await follow(project, sheet, print, found);
      if (opts.done) { for (const item of found) if (item.level === 'again') item.level = 'problem'; found.push(...await checkDone(sheet, project)); }
      for (const item of found) print(`${{ problem: 'PROBLEM', again: 'AGAIN  ' }[item.level] ?? 'note   '}  ${item.where}: ${item.say}`);
      const problems = found.filter(item => item.level === 'problem').length;
      if (problems) { print(`\n${problems} to settle before ${opts.done ? 'this is finished' : 'anybody produces'}.`); return 1; }
      const without = [...new Set(leftOut(sheet).map(order => order.craft))];
      if (opts.done && without.length) print(`Finished without ${without.length > 1 ? `${without.slice(0, -1).join(', ')} and ${without.at(-1)}` : without[0]}: ${leftOut(sheet).map(order => text(order.told)).find(Boolean) || 'nobody wrote down what the user chose'}. The other files are there. What they look and sound like is for eyes and ears.`);
      else if (opts.done) print('Finished: the files are there. What they look and sound like is for eyes and ears.');
      else print(`Agreed. The order of work, one job on the graphics card at a time: ${sequence(rows(sheet.orders).filter(order => !text(order.left))).map(order => `${order.id} (${order.owner})`).join(', then ')}. What does not wait for another may run beside it when it needs no graphics card.`);
      return 0;
    }
    throw new Refusal('usage: crew.mjs new | lanes [--write] | check [--done] | deliver --order <id> --file <path> | orders --for <craft, owner or all>');
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    print(`Refused: ${error.message}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) process.exitCode = await main(process.argv.slice(2));
