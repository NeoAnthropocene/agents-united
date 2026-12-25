/**
 * What the crew sheet remembers: for which length, words and cues each file was made, and when each line is spoken.
 * From that it finds what a change made old, and it builds the timeline, the captions and the sound manifest, so that nobody
 * keeps a second list of times by hand. It reads and writes no sheet; crew.mjs does.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';

export const text = value => (typeof value === 'string' ? value.trim() : '');
export const list = value => (Array.isArray(value) ? value : []);
export const rows = value => list(value).filter(item => item && typeof item === 'object');
export const round = number => Math.round(number * 100) / 100;
export const WORDS_A_SECOND = 2.5;
export const SOUND = ['voice', 'music', 'effects'];
/** Sheets from before had no record of what a file was made for. They still open; what they lack is a note there. */
export const isNew = sheet => sheet.schema === 'crew-sheet/2';
const isFilm = sheet => typeof sheet.seconds === 'number';
const short = value => createHash('sha256').update(value).digest('hex').slice(0, 12);
export const hashFile = file => `sha256:${createHash('sha256').update(fs.readFileSync(file)).digest('hex')}`;
const and = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

const screensOf = (sheet, order) => rows(sheet.screens).filter(screen => list(order.screens).includes(screen.id));
export const made = sheet => rows(sheet.orders).filter(order => !text(order.left));
export const voices = sheet => made(sheet).filter(order => order.craft === 'voice');
/** Until the user answered about the first takes, or declined to listen, nobody times the picture. */
export const voiceWaits = sheet => isFilm(sheet) && voices(sheet).some(order => !text(order.chosen));

// ----------------------------------------------------------------------------------------------------------- the spoken lines

/** Every spoken line that somebody makes, in the order of the film, with its measured or its planned time. */
export function spokenLines(sheet) {
  const lines = rows(sheet.theme?.words).filter(word => word.use === 'spoken').map(word => {
    const maker = made(sheet).find(order => ['voice', 'video'].includes(order.craft) && list(order.words).includes(word.id));
    const on = rows(sheet.screens).filter(screen => list(screen.words).includes(word.id));
    const from = Math.min(...on.map(screen => screen.from)), to = Math.max(...on.map(screen => screen.to));
    const said = typeof word.from === 'number' && typeof word.to === 'number' && word.to > word.from;
    const current = said && (!maker?.made?.for || maker.made.for[`the words ${word.id}`] === text(word.text));
    const inside = word.from >= from - 0.5 && word.from < to && word.to <= to + 0.5;
    return { word, maker, on, from, to, measured: current && inside, away: current && !inside };
  }).filter(line => line.maker && line.on.length).sort((a, b) => (a.measured ? a.word.from : a.from) - (b.measured ? b.word.from : b.from));
  let free = 0;
  return lines.map(line => {
    const length = line.away ? line.word.to - line.word.from : text(line.word.text).split(/\s+/).length / WORDS_A_SECOND;
    const start = line.measured ? line.word.from : Math.max(free, line.from + 0.5), end = line.measured ? line.word.to : Math.min(sheet.seconds, start + length);
    free = end + 0.2;
    return { ...line, start: round(start), end: round(end) };
  });
}

/** The command that hands over the times of these lines, for whoever makes them. */
export function timesCommand(sheet, ids) {
  const maker = spokenLines(sheet).find(line => ids.includes(line.word.id))?.maker;
  return `crew.mjs deliver --order ${maker?.id ?? 'voice'} --file <path> --times ${ids.map(id => `${id}=<start>-<end>`).join(',')}`;
}

/** Lines that fit alone and not together: on one screen, on neighbours, or in the whole film. The smallest group is named. */
export function crowded(sheet) {
  const screens = rows(sheet.screens), found = [];
  const lines = rows(sheet.theme?.words).filter(word => word.use === 'spoken').map(word => ({ id: word.id, on: screens.flatMap((screen, i) => (list(screen.words).includes(word.id) ? [i] : [])), takes: text(word.text).split(/\s+/).length / WORDS_A_SECOND })).filter(line => line.on.length);
  const known = new Map(spokenLines(sheet).filter(line => line.measured).map(line => [line.word.id, line.word.to - line.word.from]));
  for (let size = 1; size <= screens.length; size++) for (let i = 0; i + size <= screens.length; i++) {
    const inside = lines.filter(line => line.on.every(at => at >= i && at < i + size)), whole = size === screens.length;
    if (inside.length < 2 || found.some(old => old.from >= i && old.to < i + size)) continue;
    const takes = round(inside.reduce((sum, line) => sum + (known.get(line.id) ?? line.takes), 0)), has = round(screens[i + size - 1].to - screens[i].from - (whole ? 1 : 0));
    if (takes > has) found.push({ from: i, to: i + size - 1, say: `${and(inside.map(line => line.id))} take about ${takes} seconds together, ${whole ? `the film has ${has} for them (the last word is over a second before the end)` : `${and(screens.slice(i, i + size).map(screen => screen.id))} ${size > 1 ? 'have' : 'has'} ${has}`}: shorten the words or give them more time` });
  }
  return found.map(item => item.say);
}

// -------------------------------------------------------------------------------------------- what a file was made for

const sizeOf = sheet => (sheet.format ? `${sheet.format.fps} frames a second, ${sheet.format.width} x ${sheet.format.height}` : '');

/** What the maker of a picture is told about people, places, things and shown words. */
function pictured(sheet, order, put) {
  const find = (from, id) => rows(from).find(row => row.id === id), screens = screensOf(sheet, order);
  for (const screen of screens) {
    put(`the place of ${screen.id}`, [text(screen.place), text(screen.view)].filter(Boolean).join(', view '));
    put(`the camera of ${screen.id}`, text(screen.camera));
    put(`the things of ${screen.id}`, list(screen.things).join(', '));
    for (const person of rows(screen.stage)) put(`${person.who} in ${screen.id}`, ['side', 'spot', 'turned', 'looks', 'does', 'holds'].map(key => text(person[key])).filter(Boolean).join(', '));
    for (const word of rows(sheet.theme?.words).filter(item => item.use === 'shown' && list(screen.words).includes(item.id))) put(`the words ${word.id}`, text(word.text));
  }
  for (const id of new Set(screens.flatMap(screen => rows(screen.stage).map(person => person.who)))) { const person = find(sheet.cast, id); if (person) put(`the person ${id}`, [text(person.who), text(person.wears)].filter(Boolean).join('; ')); }
  for (const id of new Set(screens.map(screen => screen.place))) { const place = find(sheet.places, id); if (place) put(`the look of ${id}`, text(place.what)); }
  for (const id of new Set(screens.flatMap(screen => list(screen.things)))) { const thing = find(sheet.things, id); if (thing) put(`the look of ${id}`, text(thing.what)); }
}

/** Everything in the sheet that this file depends on, as plain lines. Another line later means: the file is old. */
export function factsFor(sheet, order, say) {
  const facts = {}, put = (key, value) => { if (value !== undefined && value !== '') facts[key] = String(value).trim(); };
  const timed = isFilm(sheet) && ['video', 'music', 'effects'].includes(order.craft), words = rows(sheet.theme?.words);
  if (timed) put('the length', `${sheet.seconds} s`);
  if (order.craft === 'video') put('the size', sizeOf(sheet));
  if (order.craft !== 'voice') for (const screen of screensOf(sheet, order)) {
    put(`screen ${screen.id}`, [timed ? `${screen.from} to ${screen.to} s` : '', ...(SOUND.includes(order.craft) ? [] : [text(screen.see), text(screen.moves)])].filter(Boolean).join('. '));
  }
  if (!SOUND.includes(order.craft)) pictured(sheet, order, put);
  for (const key of say) put(key, text(order[key]));
  if (order.craft === 'music') put('the tempo', String(order.tempo ?? ''));
  for (const cue of rows(order.cues)) put(`the cue at ${cue.at} s`, text(cue.what));
  if (order.craft === 'music') { put('the strongest screen', text(order.strongest)); put('the quiet screens', list(order.quiet).join(', ')); }
  if (list(order.words).length) put('the language', text(sheet.language));
  for (const word of words.filter(item => list(order.words).includes(item.id))) put(`the words ${word.id}`, text(word.text));
  if (order.craft === 'video') for (const line of spokenLines(sheet).filter(item => item.on.some(screen => list(order.screens).includes(screen.id)))) {
    put(`the words ${line.word.id}`, text(line.word.text));
    if (line.measured && line.maker !== order) put(`the time of ${line.word.id}`, `${line.start} to ${line.end} s`);
  }
  return facts;
}
/** Not the times of the lines: a line that moved is in another voice file, and a corrected measurement changes no sound. */
const mixFacts = sheet => Object.fromEntries([['the length', `${sheet.seconds} s`], ...spokenLines(sheet).map(line => [`the words ${line.word.id}`, text(line.word.text)])]);
const finalFacts = sheet => ({ 'the length': `${sheet.seconds} s`, ...(sizeOf(sheet) ? { 'the size': sizeOf(sheet) } : {}) });
const digest = record => (record?.files ? short(Object.values(record.files).sort().join()) : '');

/** The files that this one is made from. A film drawn in code needs the times of the voice and not its file. */
function inputsOf(sheet, where) {
  const orders = made(sheet), sound = orders.filter(order => SOUND.includes(order.craft));
  if (where === 'mix') return sound.map(order => [order.id, order.made]);
  if (where === 'final') return [...orders.filter(order => order.craft === 'video').map(order => [order.id, order.made]), ...(text(sheet.mix?.file) ? [['mix', sheet.mix.made]] : sound.map(order => [order.id, order.made]))];
  const drawn = where.craft === 'video' && rows(sheet.tools).some(row => row.craft === 'video' && row.kind === 'code');
  return orders.filter(order => list(where.from).includes(order.id) && !(drawn && order.craft === 'voice')).map(order => [order.id, order.made]);
}

export function recordFor(sheet, where, say, files, same) {
  const facts = where === 'mix' ? mixFacts(sheet) : where === 'final' ? finalFacts(sheet) : factsFor(sheet, where, say);
  const inputs = Object.fromEntries(inputsOf(sheet, where).filter(([, record]) => record).map(([id, record]) => [id, digest(record)]));
  return { for: facts, files, ...(Object.keys(inputs).length ? { inputs } : {}), ...(same ? { same } : {}) };
}

/** Why a file is old, one short sentence for each reason; empty when it still fits. */
export function whyOld(sheet, where, say, record) {
  if (!record?.for) return [];
  const now = recordFor(sheet, where, say, {}), why = [];
  // A start or an end that was measured a little better is no new picture.
  const near = (key, a, b) => { const times = value => value.split(' to ').map(parseFloat); return key.startsWith('the time of') && times(a).every((time, i) => Math.abs(time - times(b)[i]) <= 0.1); };
  for (const [key, value] of Object.entries(now.for)) {
    if (!(key in record.for)) { if (key !== 'the tempo') why.push(`${key} ${/^(the words|the quiet)/.test(key) ? 'are' : 'is'} new: ${value}`); }
    else if (record.for[key] !== value && !near(key, record.for[key], value)) why.push(`${key}: it was made for "${record.for[key]}", now it is "${value}"`);
  }
  for (const key of Object.keys(record.for)) if (!(key in now.for)) why.push(`${key} no longer in the sheet`);
  for (const [id, value] of Object.entries(now.inputs ?? {})) if (record.inputs?.[id] !== value) why.push(`${id} was made again since`);
  const known = inputsOf(sheet, where).map(([id]) => id);
  for (const id of Object.keys(record.inputs ?? {})) if (!known.includes(id)) why.push(`${id} is no longer part of it`);
  return why;
}
export const sameWords = (sheet, order) => rows(sheet.theme?.words).filter(word => list(order.words).includes(word.id) && order.made?.for?.[`the words ${word.id}`] === text(word.text)).map(word => word.id);

/** Everything that is old now: orders, single lines, the mix and the finished film. A part made from an old part is old too. */
export function oldParts(sheet, sayOf) {
  const found = [], old = new Set();
  const look = (id, where, say, record, name) => {
    const why = [...whyOld(sheet, where, say, record), ...(record?.for ? inputsOf(sheet, where).filter(([input]) => old.has(input)).map(([input]) => `${input} must be made again first`) : [])];
    if (why.length) { old.add(id); found.push({ where: name, say: `must be made again. ${why.join('; ')}` }); }
  };
  const waiting = [...made(sheet)], seen = new Set();
  while (waiting.length) { // makers before those who use their files
    const at = Math.max(0, waiting.findIndex(order => list(order.from).every(id => seen.has(id) || !waiting.some(other => other.id === id))));
    const [order] = waiting.splice(at, 1);
    seen.add(order.id);
    look(order.id, order, sayOf(order), order.made, `order ${order.id}`);
  }
  if (!isFilm(sheet)) return found;
  for (const line of spokenLines(sheet).filter(item => item.away)) {
    found.push({ where: `word ${line.word.id}`, say: `it is spoken at ${line.word.from} to ${line.word.to} s, and its screen is now at ${line.from} to ${line.to} s: place it again and hand over its new time` });
    old.add(line.maker.id);
  }
  look('mix', 'mix', [], sheet.mix?.made, 'mix');
  look('final', 'final', [], sheet.made, 'final');
  return found;
}

// --------------------------------------------------------------------------------------- the timeline, the captions, the manifest

const stamp = seconds => { const ms = Math.round(seconds * 1000), pad = (n, size = 2) => String(n).padStart(size, '0'); return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`; };
export const goodFormat = format => Number.isInteger(format?.fps) && format.fps > 0 && format.fps <= 240 && ['width', 'height'].every(key => Number.isInteger(format[key]) && format[key] > 0 && format[key] % 2 === 0);

/** The captions of a timeline that this script wrote. */
export const captionsOf = timeline => list(timeline?.cues).filter(cue => cue.kind === 'vo').map((cue, i) => `${i + 1}\n${stamp(cue.startFrame / timeline.fps)} --> ${stamp(cue.endFrame / timeline.fps)}\n${cue.text}\n`).join('\n');

/** The shared timeline (media contract v1) and the captions, from the sheet alone. Its revision says whether a time is only planned. */
export function buildTimeline(sheet) {
  const { fps, width, height } = sheet.format, frame = seconds => Math.round(seconds * fps), totalFrames = frame(sheet.seconds);
  const range = (from, to) => { const startFrame = Math.min(frame(from), totalFrames - 1); return { startFrame, endFrame: Math.min(totalFrames, Math.max(startFrame + 1, frame(to))) }; };
  const used = new Set(), name = id => { let clean = String(id).replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[^A-Za-z0-9]+/, '') || 'x'; while (used.has(clean)) clean = `cue-${clean}`; used.add(clean); return clean; };
  const scenes = rows(sheet.screens).map(screen => ({ id: name(screen.id), startFrame: frame(screen.from), endFrame: frame(screen.to) }));
  const lines = spokenLines(sheet), planned = lines.filter(line => !line.measured).map(line => line.word.id), cues = [], source = {};
  const add = (order, id, from, to, kind, words) => { const cue = { id: name(id), ...range(from, to), kind, ...(words ? { text: words } : {}) }; cues.push(cue); source[cue.id] = order.id; };
  for (const line of lines) add(line.maker, line.word.id, line.start, line.end, 'vo', text(line.word.text));
  for (const order of made(sheet)) {
    const on = screensOf(sheet, order);
    if (order.craft === 'music' && on.length) add(order, order.id, on[0].from, on.at(-1).to, 'music');
    if (order.craft === 'effects') rows(order.cues).forEach((cue, i) => add(order, `${order.id}-${i + 1}`, cue.at, typeof cue.to === 'number' ? cue.to : cue.at + 0.5, 'sfx'));
  }
  const body = { fps, totalFrames, width, height, scenes, cues };
  return { timeline: { schemaVersion: 1, revision: `sheet-${planned.length ? 'planned-' : ''}${short(JSON.stringify(body))}`, ...body }, captions: captionsOf(body), planned, source };
}

/** The sound manifest of the media contract, from the mix that was handed over. */
export function buildManifest(sheet, built, fingerprint) {
  const { timeline, source } = built, mix = sheet.mix;
  const order = id => rows(sheet.orders).find(item => item.id === source[id]);
  const how = one => rows(sheet.tools).filter(row => row.craft === one.craft).map(row => [text(row.tool), text(row.with)].filter(Boolean).join(', ') + ` (${row.kind})${text(row.yes) ? `; ${text(row.yes)}` : ''}`).join('; ') || 'not said in the sheet';
  return {
    schemaVersion: 1, timelineRevision: timeline.revision, timelineFingerprint: fingerprint, fps: timeline.fps, totalFrames: timeline.totalFrames, sampleRate: 48000, channels: 2,
    master: mix.file, stems: Object.entries(mix.stems ?? {}).map(([kind, file]) => ({ id: kind, kind, path: file })),
    cues: timeline.cues.map(cue => ({ id: cue.id, path: mix.stems?.[cue.kind] ?? '', startFrame: cue.startFrame, endFrame: cue.endFrame })),
    measurements: { scope: 'master', integratedLufs: mix.lufs, truePeakDbtp: mix.peak },
    provenance: timeline.cues.map(cue => ({ cueId: cue.id, source: [].concat(order(cue.id)?.file ?? []).filter(Boolean)[0] ?? '', evidence: `Made for order ${source[cue.id]} with ${how(order(cue.id))}. Rights are not checked by this script.` })),
  };
}

// ------------------------------------------------------------------------------------------------------------ the sound file

/** The length of a wav file from its own header; null when it is another kind of file. */
export function wavSeconds(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size, head = Buffer.alloc(24);
    if (fs.readSync(fd, head, 0, 12, 0) < 12 || head.toString('latin1', 0, 4) !== 'RIFF' || head.toString('latin1', 8, 12) !== 'WAVE') return null;
    for (let at = 12, rate = 0; at + 8 <= size;) {
      fs.readSync(fd, head, 0, 24, at);
      const type = head.toString('latin1', 0, 4), length = head.readUInt32LE(4);
      if (type === 'fmt ') rate = head.readUInt32LE(16);
      if (type === 'data') return rate ? round(Math.min(length, size - at - 8) / rate) : null;
      at += 8 + length + (length % 2);
    }
    return null;
  } finally { fs.closeSync(fd); }
}
/** Music and a mix last as long as what they are for. Several files can be layers or parts, so either may fill it. */
export function wrongLength(sheet, order, files) {
  const lengths = files.map(({ name, full }) => [name, wavSeconds(full)]);
  if (!isFilm(sheet) || !lengths.length || lengths.some(([, seconds]) => seconds === null)) return '';
  const on = order === 'mix' ? rows(sheet.screens) : screensOf(sheet, order), needs = order === 'mix' ? sheet.seconds : round(Math.max(...on.map(screen => screen.to)) - Math.min(...on.map(screen => screen.from)));
  const longest = Math.max(...lengths.map(([, seconds]) => seconds)), all = lengths.reduce((sum, [, seconds]) => sum + seconds, 0), slack = order === 'mix' ? 0.1 : 1;
  const [name] = lengths.find(([, seconds]) => seconds === longest);
  if (all < needs - slack) return `${name} is ${round(longest)} s long, and it is needed for ${needs} s`;
  return longest > sheet.seconds + slack ? `${name} is ${longest} s long, and the film has ${sheet.seconds} s: its end would be cut` : '';
}
