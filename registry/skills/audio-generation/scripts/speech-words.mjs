// What a recording says, whether a take has the approved words, and when each word is spoken.
// A local recogniser and a local aligner in audio.cpp propose; a person listens and approves. Nothing leaves this machine.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HELP = `speech-words.mjs hear  <take.wav...> [--language tr]
speech-words.mjs check <take.wav...> --words <file> [--language en] [--only w1,w2]
speech-words.mjs times <take.wav>    --words <file> --language en [--only w1,w2] [--fps 30] [--out <new.json>] [--captions <new.srt>] [--heard]
All: --engine <folder with audiocpp_server> [--models media/models/sound] [--backend cuda|vulkan|metal|cpu]
<file>: media/crew.json, a JSON list of { "id", "text" }, or a text file with one line for each spoken line.
Exit 0: the same words. 1: other words were heard. 2: wrong call or the engine failed.`;
const LISTEN = 'Nobody listened: a person hears the take and decides.';
// File names in the order of preference, each with its audio.cpp family. Only Qwen3-ASR 1.7B and the aligner have run here.
const LISTENER = { kinds: [[/^qwen3-asr-1\.7b/i, 'qwen3_asr'], [/^qwen3-asr/i, 'qwen3_asr'], [/^parakeet-tdt/i, 'parakeet_tdt'], [/^phonon-2/i, 'phonon2_asr']], need: 'A recogniser (the need transcription)' };
const ALIGNER = { kinds: [[/^qwen3-forced-aligner/i, 'qwen3_forced_aligner']], need: 'Qwen3 Forced Aligner (the need word-times)' };
const VALUES = ['--words', '--language', '--only', '--fps', '--out', '--captions', '--engine', '--models', '--backend'];
const CAPTION = 84;                       // letters in one caption: two rows of 42
const LEAD = 0.5, TAIL = 0.3;             // seconds searched before and after the time of the model
const STRAY = 1;                          // seconds of silence before a word that sticks to the next line
const START_LEVEL = 0.05, END_LEVEL = 0.02; // START_LEVEL is the rule of film-sync.mjs: first sample above 5 % of the peak

const OWN_MACHINE = '127.0.0.1';

class Refusal extends Error {}
const round = value => Math.round(value * 100) / 100;

// ------------------------------------------------------------------------------------------------------------------ words

const HAN = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}';
const TOKEN = new RegExp(`[${HAN}]|(?:(?![${HAN}])[\\p{L}\\p{N}\\p{M}'\u2019])+`, 'gu');
/** The letters and digits alone, in small letters of the language ("I" is "ı" in Turkish). */
const plain = (value, language) => {
  const text = value.normalize('NFC');
  let small;
  try { small = text.toLocaleLowerCase(language); } catch { small = text.toLowerCase(); }
  return small.replace(/[^\p{L}\p{N}\p{M}]/gu, '');
};
const locale = language => (/^turkish$/i.test(language ?? '') ? 'tr' : /^[a-z]{2,3}$/i.test(language ?? '') ? language : undefined);
const tokens = (value, language) => (value.match(TOKEN) ?? []).map(raw => ({ raw, key: plain(raw, language) })).filter(item => item.key);

/** Every place where the heard words differ from the approved lines. Empty: the same words. */
export function compareWords(lines, heard, language) {
  const a = lines.flatMap(line => tokens(line.text, locale(language)).map(item => ({ ...item, line: line.id }))), b = tokens(heard, locale(language));
  // Counted from the end, so that a word that comes twice is matched at its first place.
  const cost = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => a.length - i + b.length - j));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    cost[i][j] = Math.min(cost[i + 1][j] + 1, cost[i][j + 1] + 1, cost[i + 1][j + 1] + (a[i].key === b[j].key ? 0 : 1));
  }
  const steps = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    const same = a[i]?.key === b[j]?.key;
    if (i < a.length && j < b.length && cost[i][j] === cost[i + 1][j + 1] + (same ? 0 : 1)) { steps.push(same ? { line: a[i].line } : { line: a[i].line, approved: a[i].raw, heard: b[j].key }); i++; j++; }
    else if (i < a.length && cost[i][j] === cost[i + 1][j] + 1) { steps.push({ line: a[i].line, approved: a[i].raw }); i++; }
    else { steps.push({ line: (a[i] ?? a.at(-1)).line, heard: b[j].key }); j++; }
  }
  const found = [];
  let open = null;
  for (const step of steps) {
    if (step.approved === undefined && step.heard === undefined) { open = null; continue; }
    if (!open || open.line !== step.line) found.push(open = { line: step.line, approved: [], heard: [] });
    if (step.approved !== undefined) open.approved.push(step.approved);
    if (step.heard !== undefined) open.heard.push(step.heard);
  }
  return found.map(item => {
    const approved = item.approved.join(' '), said = item.heard.join(' ');
    return { line: item.line, kind: !said ? 'missing' : !approved ? 'added' : /\d/.test(approved + said) ? 'number' : 'changed', approved, heard: said };
  });
}

/** The approved spoken lines, in the order in which they are spoken. */
export function readLines(file, only) {
  let body;
  try { body = readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch { throw new Refusal(`The approved words cannot be read: ${path.basename(file)}`); }
  let lines;
  if (/\.json$/i.test(file)) {
    let value;
    try { value = JSON.parse(body); } catch { throw new Refusal(`${path.basename(file)} is no JSON.`); }
    lines = Array.isArray(value) ? value : value?.theme?.words?.filter?.(word => word.use === 'spoken');
  } else lines = body.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map((text, i) => ({ id: `w${i + 1}`, text }));
  if (!Array.isArray(lines) || !lines.length || !lines.every(line => typeof line?.id === 'string' && typeof line.text === 'string' && line.text.trim())) throw new Refusal('--words: no spoken words found. Give a crew sheet, a list of { "id", "text" } or a text file.');
  lines = lines.map(({ id, text }) => ({ id, text: text.replace(/\s+/g, ' ').trim() }));
  const twice = lines.find((line, i) => lines.findIndex(other => other.id === line.id) !== i);
  if (twice) throw new Refusal(`${twice.id} is there twice.`);
  if (!only) return lines;
  return only.split(',').map(id => lines.find(line => line.id === id) ?? (() => { throw new Refusal(`--only: ${id} is no spoken line.`); })());
}

// ------------------------------------------------------------------------------------------------------------------ times

/** Mono samples of a PCM (16 or 24 bit) or 32-bit float wav; null for anything else. */
export function readWav(buffer) {
  if (buffer.length < 44 || buffer.toString('latin1', 0, 4) !== 'RIFF' || buffer.toString('latin1', 8, 12) !== 'WAVE') return null;
  let format, data;
  for (let at = 12; at + 8 <= buffer.length && !data;) {
    const id = buffer.toString('latin1', at, at + 4), size = buffer.readUInt32LE(at + 4), body = buffer.subarray(at + 8, at + 8 + size);
    if (id === 'fmt ' && body.length >= 16) format = body;
    if (id === 'data') data = body;
    at += 8 + size + size % 2;
  }
  if (!format || !data) return null;
  const code = format.readUInt16LE(0) === 0xfffe && format.length >= 26 ? format.readUInt16LE(24) : format.readUInt16LE(0);
  const channels = format.readUInt16LE(2), rate = format.readUInt32LE(4), bytes = format.readUInt16LE(14) / 8;
  if (!channels || !rate || !(code === 1 && (bytes === 2 || bytes === 3) || code === 3 && bytes === 4)) return null;
  const sound = new Float32Array(Math.floor(data.length / (channels * bytes)));
  for (let i = 0; i < sound.length; i++) for (let c = 0; c < channels; c++) {
    const at = (i * channels + c) * bytes;
    sound[i] += (code === 3 ? data.readFloatLE(at) : data.readIntLE(at, bytes) / 2 ** (bytes * 8 - 1)) / channels;
  }
  return { sound, rate };
}

/** First (or last) moment above a part of the peak in [from, to]; null when the sound does not stop at that side. */
function edge(wav, from, to, level, last) {
  if (!wav) return null;
  const { sound, rate } = wav, a = Math.max(0, Math.round(from * rate)), b = Math.min(sound.length, Math.round(to * rate)), near = rate / 100;
  let peak = 0;
  for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(sound[i]));
  if (peak < 0.003) return null;
  if (last) { for (let i = b - 1; i >= a; i--) if (Math.abs(sound[i]) > peak * level) return b - i < near && b < sound.length ? null : i / rate; }
  else for (let i = a; i < b; i++) if (Math.abs(sound[i]) > peak * level) return i - a < near && a > 0 ? null : i / rate;
  return null;
}

/** Gives every word of the aligner to its approved line; the start and end of a line come from the sound where it pauses. */
export function lineTimes(lines, aligned, wav, language) {
  const keys = lines.map(line => plain(line.text, locale(language))), whole = keys.join('');
  const said = aligned.map(item => plain(item.word, locale(language)));
  if (said.join('') !== whole) throw new Refusal('The answer of the aligner does not fit the approved words.');
  const words = [];
  let at = 0, index = 0, end = keys[0].length;
  aligned.forEach((item, i) => {
    if (!said[i]) return;
    while (at >= end) end += keys[++index].length;
    words.push({ line: lines[index].id, word: item.word, from: item.start, to: item.end });
    at += said[i].length;
  });
  const doubts = [];
  lines.forEach((line, i) => {
    // A word that nobody said lands on the neighbouring line, with a silence between it and its own line.
    const own = words.filter(item => item.line === line.id), before = words.filter(item => item.line === lines[i - 1]?.id).at(-1), after = words.find(item => item.line === lines[i + 1]?.id);
    const gap = own.findIndex((item, k) => k > 0 && item.from - own[k - 1].to > STRAY);
    if (gap < 0) return;
    const head = own.slice(0, gap), tail = own.slice(gap);
    if (after && after.from - tail.at(-1).to < 0.1) { doubts.push({ line: line.id, words: tail.map(item => item.word) }); for (const item of tail) item.from = item.to = head.at(-1).to; }
    else if (before && head[0].from - before.to < 0.1) { doubts.push({ line: line.id, words: head.map(item => item.word) }); for (const item of head) item.from = item.to = tail[0].from; }
  });
  let free = 0;
  const timed = lines.map((line, i) => {
    const own = words.filter(item => item.line === line.id), next = words.find(item => item.line === lines[i + 1]?.id);
    if (!own.length) throw new Refusal(`The answer of the aligner does not fit the approved words: ${line.id} has none.`);
    const first = own[0], last = own.at(-1), limit = Math.min(next?.from ?? Infinity, last.to + TAIL);
    const start = edge(wav, Math.max(free, first.from - LEAD), Math.max(last.to, first.from + 0.1), START_LEVEL, false);
    const from = round(start ?? Math.max(free, first.from));
    const to = Math.max(round(edge(wav, from, limit, END_LEVEL, true) ?? last.to), round(from + 0.05));
    first.from = from; last.to = to; free = to;
    for (const item of own) { item.from = Math.min(Math.max(item.from, from), to); item.to = Math.min(Math.max(item.to, item.from), to); }
    return { id: line.id, text: line.text, from, to, edges: start === null ? 'model' : 'sound' };
  });
  return { lines: timed, words: words.map(item => ({ ...item, from: round(item.from), to: round(item.to) })), doubts };
}

const stamp = seconds => {
  const ms = Math.round(seconds * 1000), two = value => String(value).padStart(2, '0');
  return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)},${String(ms % 1000).padStart(3, '0')}`;
};

/** SRT with the approved text. A long line becomes several captions, cut at the times of its words. */
export function captionsFor(lines, words, language) {
  const blocks = [];
  for (const line of lines) {
    const own = words.filter(item => item.line === line.id), starts = [];
    let letters = 0;
    for (const item of own) { starts.push({ letters, from: item.from }); letters += plain(item.word, locale(language)).length; }
    const size = line.text.length / Math.ceil(line.text.length / CAPTION);
    const parts = [{ text: '', from: line.from }];
    letters = 0;
    for (const piece of line.text.split(' ')) {
      const part = parts.at(-1), at = starts.findLast(item => item.letters <= letters);
      const later = part.text.length + piece.length / 2 > size && at.from > part.from && plain(piece, locale(language));
      if (later) parts.push({ text: piece, from: at.from }); else part.text += (part.text ? ' ' : '') + piece;
      letters += plain(piece, locale(language)).length;
    }
    parts.forEach((part, i) => blocks.push({ ...part, to: parts[i + 1]?.from ?? line.to }));
  }
  return blocks.map((block, i) => `${i + 1}\n${stamp(block.from)} --> ${stamp(block.to)}\n${block.text}\n`).join('\n');
}

// ------------------------------------------------------------------------------------------------------------------ the engine

/** Sends one file and its fields to the engine on this machine. Without a time limit: a processor needs as long as the recording. */
export const talkTo = port => async (route, file, fields) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append('model', 'm');
  form.append('file', new Blob([readFileSync(file)], { type: 'audio/wav' }), path.basename(file));
  const packed = new Response(form), body = Buffer.from(await packed.arrayBuffer());
  const answer = await new Promise((done, fail) => {
    const request = http.request({ host: OWN_MACHINE, port, path: route, method: 'POST', headers: { 'content-type': packed.headers.get('content-type'), 'content-length': body.length } }, response => {
      const parts = [];
      response.on('data', part => parts.push(part)); response.on('error', fail);
      response.on('end', () => done({ status: response.statusCode, text: Buffer.concat(parts).toString('utf8') }));
    });
    request.on('error', fail);
    request.end(body);
  });
  let value;
  try { value = JSON.parse(answer.text); } catch { throw new Error('The engine gave no readable answer.'); }
  if (answer.status !== 200) throw new Error(value?.error?.message ?? `The engine answered ${answer.status}.`);
  return value;
};

const freePort = () => new Promise((done, fail) => {
  const probe = createServer();
  probe.on('error', fail);
  probe.listen(0, OWN_MACHINE, () => { const { port } = probe.address(); probe.close(() => done(port)); });
});

async function startEngine(family, model, { engine, backend, task }) {
  const program = path.join(engine, process.platform === 'win32' ? 'audiocpp_server.exe' : 'audiocpp_server');
  if (!existsSync(program)) throw new Refusal('--engine: this folder has no audiocpp_server. The Skill creative-tech-triage installs audio.cpp.');
  const port = await freePort(), folder = mkdtempSync(path.join(tmpdir(), 'speech-words-')), logFile = path.join(folder, 'engine.log');
  writeFileSync(path.join(folder, 'server.json'), JSON.stringify({ host: OWN_MACHINE, port, backend, lazy_load: true, max_loaded_models: 1, models: [{ id: 'm', family, path: model, task, mode: 'offline' }] }));
  const log = openSync(logFile, 'w');
  const child = spawn(program, ['--config', path.join(folder, 'server.json'), '--no-ui'], { cwd: engine, windowsHide: true, stdio: ['ignore', log, log] });
  closeSync(log);
  const kill = () => { child.kill(); };
  process.once('exit', kill);
  let ended = false;
  const gone = new Promise(done => { child.once('exit', () => { ended = true; done(); }); child.once('error', () => { ended = true; done(); }); });
  const stop = async () => {
    kill(); await gone; process.removeListener('exit', kill);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };
  const healthy = () => new Promise(done => { http.get({ host: OWN_MACHINE, port, path: '/health' }, response => { response.resume(); done(response.statusCode === 200); }).on('error', () => done(false)); });
  for (const until = Date.now() + 60000; !(await healthy());) {
    if (ended || Date.now() > until) {
      const last = readFileSync(logFile, 'utf8').trim().split('\n').at(-1).slice(0, 200);
      await stop();
      throw new Error(`audio.cpp did not start with --backend ${backend}: ${last || 'no message'}`);
    }
    await new Promise(done => { setTimeout(done, 100); });
  }
  return { ask: talkTo(port), stop };
}

function findModel(root, { kinds, need }) {
  let files;
  try { files = readdirSync(root, { recursive: true }).map(String).filter(file => /\.gguf$/i.test(file) && !/backup/i.test(file)).sort(); } catch { files = []; }
  for (const [name, family] of kinds) {
    const file = files.find(item => name.test(path.basename(item)));
    if (file) return { family, file: path.resolve(root, file) };
  }
  throw new Refusal(`${need} is not in ${root}. The Skill creative-tech-triage asks the user and downloads it.`);
}

// ------------------------------------------------------------------------------------------------------------------ the call

function readCall(argv) {
  const [command, ...rest] = argv, options = { '--models': 'media/models/sound', '--backend': process.platform === 'darwin' ? 'metal' : 'cuda' }, takes = [];
  if (!['hear', 'check', 'times'].includes(command)) throw new Refusal('Say hear, check or times first. See --help.');
  for (let i = 0; i < rest.length; i++) {
    if (!rest[i].startsWith('--')) takes.push(rest[i]);
    else if (rest[i] === '--heard') options['--heard'] = true;
    else if (VALUES.includes(rest[i]) && rest[i + 1] && !rest[i + 1].startsWith('--')) options[rest[i]] = rest[++i];
    else throw new Refusal(`${rest[i]} is unknown or has no value. See --help.`);
  }
  if (!takes.length || (command === 'times' && takes.length > 1)) throw new Refusal(command === 'times' ? 'times takes one .wav file.' : 'Give one or more .wav files.');
  for (const take of takes) if (!/\.wav$/i.test(take) || !existsSync(take)) throw new Refusal(`${path.basename(take)} is missing or no .wav file.`);
  if (command !== 'hear' && !options['--words']) throw new Refusal('--words is missing: the approved words.');
  if (command === 'times' && !options['--language']) throw new Refusal('--language is missing: the aligner needs it, such as en or tr.');
  if (!options['--engine']) throw new Refusal('--engine is missing: the folder with audiocpp_server.');
  const fps = Number(options['--fps'] ?? 30);
  if (!Number.isInteger(fps) || fps < 1 || fps > 240) throw new Refusal('--fps is a whole number from 1 to 240.');
  for (const name of ['--out', '--captions']) if (options[name] && existsSync(options[name])) throw new Refusal(`${name}: ${path.basename(options[name])} is there already. Give a new name.`);
  return { command, takes, options, fps };
}

export async function main(argv, { print = line => console.log(line), start = startEngine } = {}) {
  if (!argv.length || argv.includes('--help')) { print(HELP); return argv.length ? 0 : 2; }
  try {
    const { command, takes, options, fps } = readCall(argv), language = options['--language'];
    const lines = command === 'hear' ? [] : readLines(options['--words'], options['--only']);
    const listener = findModel(options['--models'], LISTENER), aligner = command === 'times' ? findModel(options['--models'], ALIGNER) : null;
    const use = async (model, task, job) => {
      const engine = await start(model.family, model.file, { engine: path.resolve(options['--engine']), backend: options['--backend'], task });
      try { return await job(engine.ask); } finally { await engine.stop(); }
    };
    let different = 0;
    await use(listener, 'asr', async ask => {
      for (const take of takes) {
        const { text = '' } = await ask('/v1/audio/transcriptions', take, language ? { language } : {}), name = path.basename(take);
        if (command === 'hear') { print(`${name}: ${text.trim() || '(no words heard)'}`); continue; }
        const found = compareWords(lines, text, language);
        if (!found.length) print(`${name}: the same words.`);
        else { different++; print(`${name}: other words.`); }
        for (const item of found) print(`  ${item.line}: approved "${item.approved}", heard "${item.heard}"${item.kind === 'number' ? ' (a number: the same one in other signs?)' : ''}`);
      }
    });
    if (command !== 'times') { print(LISTEN); return different ? 1 : 0; }
    if (different && !options['--heard']) {
      print('No times: the aligner gives times to any text, also to words that nobody said. Listen first. If the take is right, run it again with --heard.');
      return 1;
    }
    const { words: aligned = [] } = await use(aligner, 'align', ask => ask('/v1/audio/alignments', takes[0], { language, text: lines.map(line => line.text).join(' ') }));
    const bytes = readFileSync(takes[0]), timed = lineTimes(lines, aligned, readWav(bytes), language), frame = seconds => Math.round(seconds * fps);
    for (const { line, words: lost } of timed.doubts) print(`${line}: "${lost.join(' ')}" is probably not spoken: it has no sound of its own.`);
    if (timed.doubts.length && !options['--heard']) { print('No times: listen at that line first. If the take is right, run it again with --heard.'); return 1; }
    for (const line of timed.lines) print(`${line.id}: ${line.from} to ${line.to} s${line.edges === 'model' ? ' (no pause before it: only to about 0.1 s)' : ''}`);
    print(`For the crew sheet, when the take starts at 0 in the film: --times ${timed.lines.map(line => `${line.id}=${line.from}-${line.to}`).join(',')}`);
    if (options['--captions']) writeFileSync(options['--captions'], captionsFor(timed.lines, timed.words, language), { flag: 'wx' });
    if (options['--out']) {
      writeFileSync(options['--out'], `${JSON.stringify({
        schemaVersion: 1, file: path.basename(takes[0]), sha256: `sha256:${createHash('sha256').update(bytes).digest('hex')}`, language, fps,
        method: 'words from a forced aligner in steps of 0.08 s; line edges from the sound where edges is "sound"', listeningReview: 'unverified',
        lines: timed.lines, words: timed.words.map(item => ({ ...item, frame: frame(item.from) })),
        cues: timed.lines.map(line => ({ id: line.id, kind: 'vo', startFrame: frame(line.from), endFrame: Math.max(frame(line.from) + 1, frame(line.to)), text: line.text })),
      }, null, 2)}\n`, { flag: 'wx' });
    }
    print(LISTEN);
    return 0;
  } catch (error) {
    print(error instanceof Refusal ? error.message : /max_source_positions/.test(error.message) ? 'The recording is too long for the aligner: give it a part under two minutes, cut in a pause.' : `The engine failed: ${error.message}`);
    return 2;
  }
}

let isEntry = false;
try { isEntry = Boolean(process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href); }
catch { /* An import with no file entry point must not run the call. */ }
if (isEntry) process.exitCode = await main(process.argv.slice(2));
