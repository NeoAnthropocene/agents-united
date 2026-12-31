// The word check and the word times of spoken takes. The recogniser and the aligner are faked with answers of the real shape
// (audio.cpp, read on 2026-12-26): times in steps of 80 ms, no punctuation in the words, confidence always 0.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { validateCaptions, validateTimeline } from '../../registry/skills/audiovisual-review/scripts/review.mjs';
import { captionsFor, compareWords, lineTimes, main, readLines, readWav, talkTo } from '../../registry/skills/audio-generation/scripts/speech-words.mjs';

const RATE = 16000;
/** A wav with a tone in each [from, to] of `parts`; the rest is silence. */
function wav(parts, { seconds = 6, bits = 16, float = false } = {}) {
  const bytes = float ? 4 : bits / 8, count = seconds * RATE, file = Buffer.alloc(44 + count * bytes);
  file.write('RIFF'); file.writeUInt32LE(file.length - 8, 4); file.write('WAVEfmt ', 8); file.writeUInt32LE(16, 16);
  file.writeUInt16LE(float ? 3 : 1, 20); file.writeUInt16LE(1, 22); file.writeUInt32LE(RATE, 24); file.writeUInt32LE(RATE * bytes, 28);
  file.writeUInt16LE(bytes, 32); file.writeUInt16LE(bytes * 8, 34); file.write('data', 36); file.writeUInt32LE(count * bytes, 40);
  for (const [from, to] of parts) for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) {
    const value = 0.5 * Math.sin(2 * Math.PI * 200 * i / RATE);
    if (float) file.writeFloatLE(value, 44 + i * 4); else file.writeIntLE(Math.round(value * (2 ** (bits - 1) - 1)), 44 + i * bytes, bytes);
  }
  return file;
}
const LINES = [{ id: 'w1', text: 'No alarm this morning.' }, { id: 'w2', text: 'Lumo. Good morning.' }];
const word = (name, start, end) => ({ word: name, start, end, start_sample: start * RATE, end_sample: end * RATE, confidence: 0 });
const ALIGNED = [word('No', 0.48, 0.72), word('alarm', 0.72, 1.12), word('this', 1.12, 1.28), word('morning', 1.28, 1.76), word('Lumo', 2.56, 2.96), word('Good', 3.52, 3.76), word('morning', 3.76, 4.24)];
const SOUND = [[0.52, 1.7], [2.6, 2.95], [3.5, 4.3]];

function folder(t) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'speech-words-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const file of ['models/qwen3-asr-1.7b-q8_0.gguf', 'models/qwen3-forced-aligner-0.6b-q8_0.gguf']) { fs.mkdirSync(path.join(dir, 'models'), { recursive: true }); fs.writeFileSync(path.join(dir, file), 'x'); }
  fs.writeFileSync(path.join(dir, 'take.wav'), wav(SOUND));
  fs.writeFileSync(path.join(dir, 'words.json'), JSON.stringify(LINES));
  return dir;
}
/** Runs the script with a fake engine that hears `heard` and aligns `words`. */
async function run(t, argv, { heard = 'No alarm this morning. Lumo, good morning.', words = ALIGNED, dir = folder(t), fail } = {}) {
  const out = [], calls = [];
  const start = async (family, model) => {
    calls.push(['start', family, path.basename(model)]);
    return {
      ask: async (route, file, fields) => { calls.push([route, path.basename(file), fields]); if (fail) throw new Error(fail); return route.endsWith('alignments') ? { words } : { text: heard }; },
      stop: async () => { calls.push(['stop', family]); },
    };
  };
  const place = arg => /\.(wav|json|srt|txt)$/.test(arg) ? path.join(dir, arg) : arg;
  const code = await main([...argv.map(place), '--engine', dir, '--models', path.join(dir, 'models')], { start, print: line => out.push(line) });
  return { code, out: out.join('\n'), calls, dir };
}

test('the same words count as the same, whatever their capitals, commas, hyphens and apostrophes', () => {
  assert.deepEqual(compareWords([{ id: 'w1', text: 'Tickets cost twenty-five euros — don’t wait!' }], "tickets cost twenty five euros. Don't wait"), []);
  assert.deepEqual(compareWords([{ id: 'w1', text: 'IŞIKLARINI yakar, İki kapı 9.30’da' }], 'ışıklarını yakar iki kapı 9:30\'da', 'tr'), []);
  assert.deepEqual(compareWords([{ id: 'w1', text: '今天没有闹钟。' }], '今天没有闹钟'), []);
});

test('a missing, an added and a changed word each name their line', () => {
  assert.deepEqual(compareWords(LINES, 'No alarm this morning.').map(d => [d.line, d.kind, d.approved, d.heard]), [['w2', 'missing', 'Lumo Good morning', '']]);
  assert.deepEqual(compareWords(LINES, 'No alarm this morning. Ah, Lumo. Good morning.').map(d => [d.kind, d.approved, d.heard]), [['added', '', 'ah']]);
  assert.deepEqual(compareWords(LINES, 'New alarm this morning. Luma, good morning.').map(d => [d.line, d.kind, d.approved, d.heard]), [['w1', 'changed', 'No', 'new'], ['w2', 'changed', 'Lumo', 'luma']]);
  assert.deepEqual(compareWords([{ id: 'w1', text: 'We open on 14 March' }], 'we open on fourteenth March').map(d => d.kind), ['number']);
  assert.deepEqual(compareWords([{ id: 'w1', text: 'It is not safe' }], 'It is now safe').map(d => d.kind), ['changed']);
});

test('nothing heard is a difference, not a pass', () => {
  assert.equal(compareWords(LINES, '').length, 2);
});

test('lines come from a list, from the spoken words of a crew sheet, or from a text file', t => {
  const dir = folder(t), put = (name, body) => { fs.writeFileSync(path.join(dir, name), body); return path.join(dir, name); };
  assert.deepEqual(readLines(path.join(dir, 'words.json')), LINES);
  const sheet = put('crew.json', JSON.stringify({ theme: { words: [{ ...LINES[0], use: 'spoken' }, { id: 't1', text: 'LUMO', use: 'shown' }, { ...LINES[1], use: 'spoken' }] } }));
  assert.deepEqual(readLines(sheet), LINES);
  assert.deepEqual(readLines(sheet, 'w2,w1').map(line => line.id), ['w2', 'w1']);
  assert.deepEqual(readLines(put('words.txt', '\uFEFFNo alarm this morning.\r\n\r\nLumo. Good morning.\r\n')), LINES);
  assert.throws(() => readLines(sheet, 't1'), /t1/);
  assert.throws(() => readLines(put('bad.json', '{"a":1}')), /words/);
  assert.throws(() => readLines(put('twice.json', JSON.stringify([LINES[0], LINES[0]]))), /twice/);
});

for (const shape of [{ bits: 16 }, { bits: 24 }, { float: true }]) test(`line edges come from the sound, by the rule of film-sync.mjs: ${JSON.stringify(shape)}`, () => {
  const { lines, words } = lineTimes(LINES, ALIGNED, readWav(wav(SOUND, shape)));
  assert.deepEqual(lines.map(line => line.id), ['w1', 'w2']);
  for (const [i, [from, to]] of [[0.52, 1.7], [2.6, 4.3]].entries()) {
    assert.ok(Math.abs(lines[i].from - from) <= 0.011, `${lines[i].from}`);
    assert.ok(Math.abs(lines[i].to - to) <= 0.011, `${lines[i].to}`);
    assert.equal(lines[i].edges, 'sound');
  }
  assert.deepEqual(words.map(item => item.line), ['w1', 'w1', 'w1', 'w1', 'w2', 'w2', 'w2']);
  assert.equal(words[0].from, lines[0].from);
});

test('a line that starts without a pause keeps the time of the model and says so', () => {
  const { lines } = lineTimes(LINES, ALIGNED.map((item, i) => i === 4 ? word('Lumo', 1.76, 2.96) : item), readWav(wav([[0.52, 4.3]])));
  assert.equal(lines[1].from, 1.76);
  assert.equal(lines[1].edges, 'model');
  assert.ok(lines[0].to <= lines[1].from);
});

// Seen in a real film on 2026-12-26: the voice stops after "wake", the recogniser still wrote "wake you", and the aligner put "you"
// two seconds later, on the first sound of the next line.
const SWALLOWED = [{ id: 'w1', text: 'Light to wake you.' }, { id: 'w2', text: 'Good morning.' }];
const SWALLOWED_TIMES = [word('Light', 0.48, 0.88), word('to', 0.88, 1.04), word('wake', 1.04, 1.44), word('you', 3.52, 3.6), word('Good', 3.6, 3.84), word('morning', 3.84, 4.24)];
test('a word that lands on the next line after a silence is named as probably not spoken', () => {
  const sound = readWav(wav([[0.5, 1.4], [3.52, 4.2]]));
  const { lines, words, doubts } = lineTimes(SWALLOWED, SWALLOWED_TIMES, sound);
  assert.deepEqual(doubts, [{ line: 'w1', words: ['you'] }]);
  assert.ok(Math.abs(lines[0].to - 1.4) <= 0.011, `${lines[0].to}`);
  assert.ok(Math.abs(lines[1].from - 3.52) <= 0.011, `${lines[1].from}`);
  assert.ok(words[3].to <= lines[0].to);
  const first = lineTimes([{ id: 'w1', text: 'Good morning' }, { id: 'w2', text: 'And light' }], [word('Good', 0.48, 0.8), word('morning', 0.8, 1.2), word('And', 1.2, 1.28), word('light', 3.2, 3.6)], readWav(wav([[0.5, 1.2], [3.2, 3.6]])));
  assert.deepEqual(first.doubts, [{ line: 'w2', words: ['And'] }]);
  assert.ok(Math.abs(first.lines[1].from - 3.2) <= 0.011);
  assert.deepEqual(lineTimes(LINES, ALIGNED, readWav(wav(SOUND))).doubts, []);
  assert.deepEqual(lineTimes([LINES[1], LINES[0]].map((l, i) => ({ ...l, id: `x${i}` })), [word('Lumo', 0.4, 0.8), word('Good', 2.4, 2.8), word('morning', 2.8, 3.2), word('No', 4, 4.2), word('alarm', 4.2, 4.6), word('this', 4.6, 4.8), word('morning', 4.8, 5.2)], null).doubts, [], 'a long pause inside a line is allowed');
});

test('times gives no times when a word was probably not spoken', async t => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, 'take.wav'), wav([[0.5, 1.4], [3.52, 4.2]]));
  fs.writeFileSync(path.join(dir, 'words.json'), JSON.stringify(SWALLOWED));
  const call = ['times', 'take.wav', '--words', 'words.json', '--language', 'en', '--out', 'marks.json'];
  const { code, out } = await run(t, call, { dir, heard: 'Light to wake you. Good morning.', words: SWALLOWED_TIMES });
  assert.equal(code, 1);
  assert.match(out, /w1: "you" is probably not spoken/);
  assert.doesNotMatch(out, /--times w1=/);
  assert.ok(!fs.existsSync(path.join(dir, 'marks.json')));
  assert.equal((await run(t, [...call, '--heard'], { dir, heard: 'Light to wake you. Good morning.', words: SWALLOWED_TIMES })).code, 0);
});

test('without readable sound the times of the model stay', () => {
  assert.equal(readWav(Buffer.from('no wav')), null);
  const { lines } = lineTimes(LINES, ALIGNED, null);
  assert.deepEqual([lines[0].from, lines[0].to, lines[0].edges], [0.48, 1.76, 'model']);
});

test('the aligner may join or split words in its own way; other letters are refused', () => {
  const lines = [{ id: 'w1', text: "At 9.30'da, twenty-five" }];
  assert.equal(lineTimes(lines, [word('At', 0, 0.2), word("930'da", 0.2, 0.8), word('twenty', 0.8, 1), word('five', 1, 1.2)], null).words.length, 4);
  assert.throws(() => lineTimes(LINES, ALIGNED.slice(1), null), /does not fit/);
  assert.throws(() => lineTimes(LINES, ALIGNED.slice(0, 6), null), /does not fit/);
});

test('captions keep the approved text and pass the caption check of audiovisual-review', () => {
  const long = { id: 'w3', text: 'Lumo wakes you with slowly rising light instead of an alarm, every single morning of the week, and it never forgets a day.' };
  const names = long.text.replace(/[.,]/g, '').split(' ');
  const { lines, words } = lineTimes([long], names.map((name, i) => word(name, 1 + i * 0.25, 1.25 + i * 0.25)), null);
  const srt = captionsFor(lines, words);
  assert.equal(srt.match(/-->/g).length, 2);
  const [{ from, to, text }] = lines;
  const timeline = { schemaVersion: 1, revision: 'r1', fps: 30, totalFrames: 300, width: 1080, height: 1080, scenes: [{ id: 's1', startFrame: 0, endFrame: 300 }], cues: [{ id: 'w3', kind: 'vo', startFrame: Math.round(from * 30), endFrame: Math.round(to * 30), text }] };
  assert.deepEqual(validateTimeline(timeline), []);
  assert.deepEqual(validateCaptions(timeline, srt), []);
});

test('hear writes down what is said, with and without a language', async t => {
  const { code, out, calls } = await run(t, ['hear', 'take.wav']);
  assert.equal(code, 0);
  assert.match(out, /No alarm this morning\. Lumo, good morning\./);
  assert.deepEqual(calls.map(call => call[0]), ['start', '/v1/audio/transcriptions', 'stop']);
  assert.deepEqual(calls[1][2], {});
  assert.deepEqual((await run(t, ['hear', 'take.wav', '--language', 'tr'])).calls[1][2], { language: 'tr' });
});

test('check says for each take what differs, and that a person listens', async t => {
  const good = await run(t, ['check', 'take.wav', '--words', 'words.json']);
  assert.equal(good.code, 0);
  assert.match(good.out, /take\.wav: the same words/);
  assert.match(good.out, /Nobody listened/);
  const bad = await run(t, ['check', 'take.wav', '--words', 'words.json'], { heard: 'No alarm this morning. Luma.' });
  assert.equal(bad.code, 1);
  assert.match(bad.out, /w2: approved "Lumo Good morning", heard "luma"/);
});

test('times gives the --times of the crew sheet, the frames of each word and the vo cues of the timeline', async t => {
  const { code, out, calls, dir } = await run(t, ['times', 'take.wav', '--words', 'words.json', '--language', 'en', '--fps', '30', '--out', 'marks.json', '--captions', 'take.srt']);
  assert.equal(code, 0, out);
  assert.match(out, /--times w1=0\.5\d-1\.\d+,w2=2\.\d+-4\.\d+/);
  assert.deepEqual(calls.filter(call => call[0] === 'start').map(call => call[1]), ['qwen3_asr', 'qwen3_forced_aligner']);
  assert.deepEqual(calls.map(call => call[0]).filter(name => name === 'stop').length, 2);
  assert.deepEqual(calls.find(call => call[0].endsWith('alignments'))[2], { language: 'en', text: 'No alarm this morning. Lumo. Good morning.' });
  const marks = JSON.parse(fs.readFileSync(path.join(dir, 'marks.json'), 'utf8'));
  assert.equal(marks.listeningReview, 'unverified');
  assert.match(marks.sha256, /^sha256:[a-f0-9]{64}$/);
  assert.deepEqual(marks.words.at(-2), { line: 'w2', word: 'Good', from: 3.52, to: 3.76, frame: 106 });
  const timeline = { schemaVersion: 1, revision: 'r1', fps: 30, totalFrames: 180, width: 1080, height: 1080, scenes: [{ id: 's1', startFrame: 0, endFrame: 180 }], cues: marks.cues };
  assert.deepEqual(validateTimeline(timeline), []);
  assert.deepEqual(validateCaptions(timeline, fs.readFileSync(path.join(dir, 'take.srt'), 'utf8')), []);
});

test('times stops when other words were heard, because the aligner times any text without a warning', async t => {
  const wrong = { heard: 'No alarm this morning.' };
  const stopped = await run(t, ['times', 'take.wav', '--words', 'words.json', '--language', 'en'], wrong);
  assert.equal(stopped.code, 1);
  assert.ok(!stopped.calls.some(call => call[1] === 'qwen3_forced_aligner'));
  assert.match(stopped.out, /--heard/);
  const heard = await run(t, ['times', 'take.wav', '--words', 'words.json', '--language', 'en', '--heard'], wrong);
  assert.equal(heard.code, 0);
  assert.match(heard.out, /--times w1=/);
});

test('a file that is there is never replaced, and a wrong call says what is missing', async t => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, 'take.srt'), 'mine');
  const kept = await run(t, ['times', 'take.wav', '--words', 'words.json', '--language', 'en', '--captions', 'take.srt'], { dir });
  assert.equal(kept.code, 2);
  assert.deepEqual(kept.calls, []);
  assert.equal(fs.readFileSync(path.join(dir, 'take.srt'), 'utf8'), 'mine');
  for (const [argv, say] of [[['times', 'take.wav', '--words', 'words.json'], /--language/], [['check', 'take.wav'], /--words/], [['check', 'none.wav', '--words', 'words.json'], /none\.wav/], [['hear'], /wav/], [['sing', 'take.wav'], /hear, check or times/], [['hear', 'take.wav', '--loud', 'x'], /--loud/], [['times', 'take.wav', '--words', 'words.json', '--language', 'en', '--fps', '0'], /--fps/]]) {
    const { code, out } = await run(t, argv);
    assert.equal(code, 2, argv.join(' '));
    assert.match(out, say);
  }
});

test('a model that is not there is named, and a failing engine is stopped', async t => {
  const dir = folder(t);
  fs.rmSync(path.join(dir, 'models', 'qwen3-forced-aligner-0.6b-q8_0.gguf'));
  const { code, out } = await run(t, ['times', 'take.wav', '--words', 'words.json', '--language', 'en'], { dir });
  assert.equal(code, 2);
  assert.match(out, /word-times/);
  const broken = await run(t, ['hear', 'take.wav'], { fail: 'Qwen3 audio encoder token count exceeds max_source_positions' });
  assert.equal(broken.code, 2);
  assert.match(broken.out, /under two minutes/);
  assert.equal(broken.calls.at(-1)[0], 'stop');
});

test('another recogniser of the triage serves when Qwen3-ASR is not there', async t => {
  const dir = folder(t);
  fs.renameSync(path.join(dir, 'models', 'qwen3-asr-1.7b-q8_0.gguf'), path.join(dir, 'models', 'phonon-2-mixed-q8.gguf'));
  assert.deepEqual((await run(t, ['hear', 'take.wav'], { dir })).calls[0], ['start', 'phonon2_asr', 'phonon-2-mixed-q8.gguf']);
});

test('the engine gets the file and the fields as a form on the own machine', async t => {
  let seen;
  const server = http.createServer((request, response) => {
    const parts = []; request.on('data', part => parts.push(part)); request.on('end', () => {
      seen = { url: request.url, type: request.headers['content-type'], body: Buffer.concat(parts).toString('latin1') };
      response.statusCode = request.url.endsWith('alignments') ? 500 : 200;
      response.end(request.url.endsWith('alignments') ? '{"error":{"message":"no language"}}' : '{"text":"hello"}');
    });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const dir = folder(t), ask = talkTo(server.address().port);
  assert.deepEqual(await ask('/v1/audio/transcriptions', path.join(dir, 'take.wav'), { language: 'tr' }), { text: 'hello' });
  assert.match(seen.type, /^multipart\/form-data; boundary=/);
  assert.match(seen.body, /name="language"\r\n\r\ntr\r\n/);
  assert.match(seen.body, /name="file"; filename="take\.wav"/);
  await assert.rejects(ask('/v1/audio/alignments', path.join(dir, 'take.wav'), {}), /no language/);
});
