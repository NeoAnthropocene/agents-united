import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
// @ts-expect-error plain ESM Skill script without type declarations
import { compareSound, main, parseProbe } from '../registry/skills/audiovisual-review/scripts/film-sync.mjs';
// @ts-expect-error plain ESM Skill script without type declarations
import { timelineFingerprint } from '../registry/skills/audiovisual-review/scripts/review.mjs';

const RATE = 48000;
const FRAME = RATE / 30;
const timeline = {
  schemaVersion: 1, revision: 'r1', fps: 30, totalFrames: 180, width: 640, height: 360,
  scenes: [{ id: 's1', startFrame: 0, endFrame: 180 }],
  cues: [
    { id: 'w1', kind: 'vo', startFrame: 15, endFrame: 75, text: 'One.' },
    { id: 'w2', kind: 'vo', startFrame: 90, endFrame: 150, text: 'Two.' },
    { id: 'bed', kind: 'music', startFrame: 0, endFrame: 180 },
  ],
};

/** Seeded noise bursts at the given seconds: different seeds are different sounds. */
function bursts(seed: number, spans: number[][], seconds = 6): Int16Array {
  const out = new Int16Array(seconds * RATE);
  let state = seed, low = 0;
  for (const [from, to] of spans) {
    for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) {
      state = (state * 48271) % 2147483647;
      low += 0.3 * ((state / 2147483647) * 2 - 1 - low);
      out[i] = Math.round(low * 20000);
    }
  }
  return out;
}
const delayed = (pcm: Int16Array, samples: number): Int16Array => {
  const out = new Int16Array(pcm.length);
  out.set(pcm.subarray(0, pcm.length - samples), samples);
  return out;
};
const add = (a: Int16Array, b: Int16Array): Int16Array => a.map((value, i) => value + b[i]);

const voice = bursts(7, [[0.5, 2.2], [3, 4.6]]);
const bed = bursts(99, [[0, 5.9]]).map(value => value >> 2);
const master = add(voice, bed);

let root: string;
let sounds: Record<string, Int16Array>;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'film sync '));
  mkdirSync(path.join(root, 'media', 'audio'), { recursive: true });
  const manifest = {
    schemaVersion: 1, timelineRevision: 'r1', timelineFingerprint: timelineFingerprint(timeline), fps: 30, totalFrames: 180,
    sampleRate: 48000, channels: 2, master: 'media/audio/mix.wav',
    stems: [{ kind: 'vo', path: 'media/audio/voice.wav' }, { kind: 'music', path: 'media/audio/music.wav' }],
    cues: timeline.cues.map(({ id, kind, startFrame, endFrame }) => ({ id, startFrame, endFrame, path: `media/audio/${kind === 'vo' ? 'voice' : 'music'}.wav` })),
    measurements: { scope: 'master', integratedLufs: -16, truePeakDbtp: -1.5 },
    provenance: timeline.cues.map(({ id }) => ({ cueId: id, source: 'media/audio/voice.wav', evidence: 'test fixture' })),
  };
  writeFileSync(path.join(root, 'media', 'timeline.json'), JSON.stringify(timeline));
  writeFileSync(path.join(root, 'media', 'audio-manifest.json'), JSON.stringify(manifest));
  for (const name of ['film.mp4', 'audio/mix.wav', 'audio/voice.wav', 'audio/music.wav']) writeFileSync(path.join(root, 'media', name), name);
  sounds = { 'film.mp4': master, 'mix.wav': master, 'voice.wav': voice };
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

async function check(extra: string[] = []) {
  const lines: string[] = [];
  const code: number = await main(['--project', root, '--film', 'media/film.mp4', '--json', ...extra], {
    log: (line: string) => lines.push(line),
    decode: (_ffmpeg: string, file: string) => sounds[path.basename(file)],
    probe: () => ({ pixelFormat: 'yuv420p', colorRange: 'tv', width: 640, height: 360, fps: 30, hasAudio: true }),
  });
  return { code, report: JSON.parse(lines[0]) };
}
const outFile = () => path.join(root, 'media', 'specs', 'mux-sync.json');
const written = () => JSON.parse(readFileSync(outFile(), 'utf8'));

it('passes a good film and claims no listening', async () => {
  const { code, report } = await check();
  expect(report.problems).toEqual([]);
  expect(code).toBe(0);
  const sync = written();
  expect(sync.muxLagMs).toBe(0);
  expect(sync.cueOffsets.map((row: { cueId: string }) => row.cueId)).toEqual(['w1', 'w2']);
  expect([sync.listeningReview, sync.perceivedSyncReview]).toEqual(['unverified', 'unverified']);
});

it('measures a constant lag of 3 frames', async () => {
  sounds['film.mp4'] = delayed(master, 3 * FRAME);
  const { code } = await check();
  expect(code).toBe(1);
  expect(written().muxLagMs).toBe(100);
  expect(written().cueOffsets[0].signedOffsetFrames).toBeCloseTo(3, 1);
});

it('says so when the film holds an older mix', async () => {
  // Same music, one other spoken line.
  sounds['film.mp4'] = add(bursts(7, [[0.5, 2.2]]), add(bursts(1234, [[3, 4.6]]), bed));
  const { code, report } = await check();
  expect(code).toBe(1);
  expect(report.problems[0]).toBe('the film does not hold this mix: join picture and sound again');
  expect(written().muxLagMs).toBeUndefined();
});

it('fails when the film sound stops early', async () => {
  sounds['film.mp4'] = master.subarray(0, 5 * RATE);
  const { code, report } = await check();
  expect(code).toBe(1);
  expect(report.problems[0]).toMatch(/ends 0\.9 s too early/);
});

it('finds a cue 4 frames late in its stem', async () => {
  sounds['voice.wav'] = add(bursts(7, [[0.5, 2.2]]), delayed(bursts(7, [[3, 4.6]]), 4 * FRAME));
  const { code, report } = await check();
  expect(code).toBe(1);
  expect(report.problems).toEqual(['voice line w2: 4 frames late']);
});

it('names a silent cue', async () => {
  sounds['voice.wav'] = bursts(7, [[0.5, 2.2]]);
  const { code, report } = await check();
  expect(code).toBe(1);
  expect(report.problems).toEqual(['voice line w2: no sound in its stem']);
});

it('stops with exit 2 for a missing manifest or a path outside the project', async () => {
  expect((await check(['--manifest', 'media/none.json'])).code).toBe(2);
  expect((await check(['--out', '../out.json'])).code).toBe(2);
  expect((await check(['--timeline', '../timeline.json'])).code).toBe(2);
  expect((await check(['--out', 'media/timeline.json'])).code).toBe(2);
});

it('keeps a human review only for the same film', async () => {
  await check();
  writeFileSync(outFile(), JSON.stringify({ ...written(), listeningReview: 'accepted', perceivedSyncReview: 'rejected' }));
  expect((await check()).code).toBe(1);
  expect([written().listeningReview, written().perceivedSyncReview]).toEqual(['accepted', 'rejected']);
  writeFileSync(path.join(root, 'media', 'film.mp4'), 'a new film');
  expect((await check()).code).toBe(0);
  expect([written().listeningReview, written().perceivedSyncReview]).toEqual(['unverified', 'unverified']);
});

it('reads the picture facts ffmpeg prints', () => {
  const text = 'Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(tv, bt709, progressive), 1080x1080, 629 kb/s, 30 fps, 30 tbr\n  Stream #0:1: Audio: aac';
  expect(parseProbe(text)).toEqual({ pixelFormat: 'yuv420p', colorRange: 'tv', width: 1080, height: 1080, fps: 30, hasAudio: true });
  expect(parseProbe('Stream #0:0: Video: mjpeg, yuvj420p(pc), 64x64, 25 fps').colorRange).toBe('pc');
  expect(compareSound(master, master).lag).toBe(0);
});
