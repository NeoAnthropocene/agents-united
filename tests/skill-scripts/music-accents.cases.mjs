import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { measureAccents } from '../../registry/skills/audio-generation/scripts/measure-accents.mjs';

const SCRIPT = fileURLToPath(new URL('../../registry/skills/audio-generation/scripts/measure-accents.mjs', import.meta.url));
const RATE = 48000;

// Struck notes at known seconds over a quiet held chord, so that the sound never stops between them.
function music(notes, { seconds = 4, bits = 24, channels = 2, extensible = false, bed = 0.02 } = {}) {
  const samples = Math.round(seconds * RATE), sound = new Float64Array(samples);
  for (let i = 0; i < samples; i++) sound[i] = bed * (Math.sin(2 * Math.PI * 147 * i / RATE) + Math.sin(2 * Math.PI * 220 * i / RATE));
  for (const [at, gain = 0.3] of notes) {
    const start = Math.round(at * RATE);
    for (let i = start; i < samples; i++) {
      const t = (i - start) / RATE;
      sound[i] += gain * Math.min(t / 0.003, 1) * Math.exp(-t * 8) * (Math.sin(2 * Math.PI * 294 * t) + Math.sin(2 * Math.PI * 588 * t) / 2 + Math.sin(2 * Math.PI * 882 * t) / 3);
    }
  }
  const bytes = bits / 8, format = extensible ? 40 : 16, head = 28 + format, data = Buffer.alloc(head + samples * channels * bytes);
  data.write('RIFF'); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(format, 16);
  data.writeUInt16LE(extensible ? 0xfffe : 1, 20); data.writeUInt16LE(channels, 22); data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * channels * bytes, 28); data.writeUInt16LE(channels * bytes, 32); data.writeUInt16LE(bits, 34);
  if (extensible) data.writeUInt16LE(1, 44);
  data.write('data', head - 8); data.writeUInt32LE(samples * channels * bytes, head - 4);
  for (let i = 0; i < samples; i++) for (let c = 0; c < channels; c++) data.writeIntLE(Math.round(Math.max(-1, Math.min(1, sound[i])) * (2 ** (bits - 1) - 1)), head + (i * channels + c) * bytes, bytes);
  return data;
}
const list = (...cues) => ({ fps: 30, cues: cues.map(([id, frame, mark]) => ({ id, frame, mark })) });

for (const options of [{ bits: 24 }, { bits: 16, channels: 1 }, { bits: 24, extensible: true }]) test(`finds sounds at known times within 8 ms: ${JSON.stringify(options)}`, () => {
  const result = measureAccents(music([[1], [2], [3]], options), list(['a', 30, 'hard'], ['b', 60, 'change'], ['c', 90, 'optional']));
  for (const cue of result.cues) assert.ok(Math.abs(cue.offsetMs) <= 8, `${cue.id}: ${cue.offsetMs}`);
  assert.equal(result.hardWithinOneFrame, true);
});

test('gives early sounds a minus and late ones a plus, and holds only hard accents to one frame', () => {
  const result = measureAccents(music([[0.9], [2.08]]), list(['early', 30, 'hard'], ['late', 60, 'change']));
  assert.ok(Math.abs(result.cues[0].offsetMs + 100) <= 8);
  assert.ok(Math.abs(result.cues[1].offsetMs - 80) <= 8);
  assert.equal(result.cues[0].withinOneFrame, false);
  assert.equal(result.cues[1].withinOneFrame, null);
  assert.equal(result.hardWithinOneFrame, false);
});

test('a soft note on the cue does not hide a stronger one beside it', () => {
  const [cue] = measureAccents(music([[1, 0.05], [1.12, 0.5], [3]]), list(['door', 30, 'hard'])).cues;
  assert.ok(Math.abs(cue.offsetMs - 120) <= 8, String(cue.offsetMs));
  assert.ok(Math.abs(cue.nearestMs) <= 8, String(cue.nearestMs));
  assert.equal(cue.withinOneFrame, false);
});

test('cues close together do not take each other\'s accent', () => {
  const result = measureAccents(music([[1, 0.5], [1.2, 0.2], [1.4, 0.2]]), list(['one', 30, 'hard'], ['two', 36, 'hard'], ['three', 42, 'hard']));
  for (const cue of result.cues) assert.ok(Math.abs(cue.offsetMs) <= 8, `${cue.id}: ${cue.offsetMs}`);
});

test('says that there is no accent where nothing starts, and in silence', () => {
  assert.equal(measureAccents(music([[1]]), list(['quiet', 90, 'hard'])).cues[0].offsetMs, null);
  const silent = measureAccents(music([], { bed: 0 }), list(['none', 30, 'hard']));
  assert.equal(silent.cues[0].offsetMs, null);
  assert.equal(silent.hardWithinOneFrame, false);
});

test('finds a sound on the very first frame', () => {
  const [cue] = measureAccents(music([[0], [2]], { bed: 0 }), list(['start', 0, 'hard'])).cues;
  assert.ok(cue.offsetMs !== null && Math.abs(cue.offsetMs) <= 8, String(cue.offsetMs));
});

test('never calls a measurement a listening result', () => {
  assert.equal(measureAccents(music([[1]]), list(['a', 30, 'hard'])).listening, 'unverified');
});

test('refuses a wrong cue list and a wrong sound file', () => {
  const sound = music([[1]]);
  for (const wrong of [null, {}, { fps: 0, cues: [] }, { fps: 30, cues: [] }, list(['a', 30, 'loud']), list(['a', -1, 'hard']), list(['a', 1.5, 'hard']), list(['a', 400, 'hard']), list(['a', 30, 'hard'], ['a', 60, 'hard']), list(['', 30, 'hard'])]) assert.throws(() => measureAccents(sound, wrong), /cue list/i, JSON.stringify(wrong));
  for (const wrong of [Buffer.alloc(0), Buffer.from('not a sound'), sound.subarray(0, 40)]) assert.throws(() => measureAccents(wrong, list(['a', 30, 'hard'])), /WAV/);
});

test('the command prints JSON: exit 0, 2 for a hard accent that misses, 1 for a wrong call', () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'music accents '));
  try {
    const wav = path.join(folder, 'music.wav'), hit = path.join(folder, 'hit.json'), miss = path.join(folder, 'miss.json');
    writeFileSync(wav, music([[1], [2.1]])); writeFileSync(hit, JSON.stringify(list(['a', 30, 'hard']))); writeFileSync(miss, JSON.stringify(list(['b', 60, 'hard'])));
    const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: tmpdir(), encoding: 'utf8', windowsHide: true });
    const good = run(wav, hit);
    assert.equal(good.status, 0, good.stderr);
    assert.equal(JSON.parse(good.stdout).cues[0].id, 'a');
    assert.equal(run(wav, miss).status, 2);
    const wrong = run(path.join(folder, 'absent.wav'), hit);
    assert.equal(wrong.status, 1);
    assert.ok(!wrong.stderr.includes(folder));
    assert.equal(run().status, 1);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
