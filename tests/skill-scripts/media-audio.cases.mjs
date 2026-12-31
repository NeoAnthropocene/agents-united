import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, mkdir, writeFile, lstat, symlink } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { synthesizeWav } from '../../registry/skills/audio-generation/scripts/synthesize.mjs';
import { buildStemFilter, parseLoudness, masteringFilter, validateMix, renderMix } from '../../registry/skills/audio-post-production/scripts/mix.mjs';
import { defaultPreferences, timelineFingerprint, validateAudioManifest, validateMediaFiles } from '../../registry/skills/audiovisual-review/scripts/review.mjs';

const timeline = () => ({ schemaVersion: 1, revision: 'r2', fps: 60, totalFrames: 120, width: 1920, height: 1080,
  scenes: [{ id: 'scene', startFrame: 0, endFrame: 120 }],
  cues: [{ id: 'logo', startFrame: 30, endFrame: 90, kind: 'sfx' }] });
const mix = () => ({ timelineRevision: 'r2', timelineFingerprint: timelineFingerprint(timeline()), tracks: [{ id: 'logo', kind: 'sfx', path: 'audio/tone.wav', startFrame: 30, endFrame: 90, gainDb: -6, provenance: 'Original technical signal; no speech or music quality claim.' }] });

async function fixture(t, preferences) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'media-audio-contract-'));
  assert.equal(path.dirname(path.relative(os.tmpdir(), root)), '.');
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }));
  await mkdir(path.join(root, 'audio'));
  await mkdir(path.join(root, 'media'));
  await writeFile(path.join(root, 'audio/tone.wav'), 'Supplied source preservation fixture; no decoded media.');
  await writeFile(path.join(root, 'media/timeline.json'), JSON.stringify(timeline()));
  await writeFile(path.join(root, 'media/mix.json'), JSON.stringify(mix()));
  if (preferences !== undefined) await writeFile(path.join(root, 'media/project.json'), typeof preferences === 'string' ? preferences : JSON.stringify(preferences));
  return root;
}

// A process/IO boundary fake exercises the production contract pipeline. It does
// not decode or finish audio; actual FFmpeg measurements belong to the media proof.
// Its mastering pass follows the documented rule of loudnorm: an even gain needs a range limit
// at or above the measured range and a peak that stays under the ceiling. Range 0 counts as "not measured".
const isMaster = args => args.some(arg => /[\\/]master\.wav$/.test(arg));
function loudnormMode(filter) {
  const option = name => Number(new RegExp(`(?:=|:)${name}=([^:]+)`).exec(filter)[1]);
  const peak = option('measured_TP') + option('I') - option('measured_I');
  return option('measured_LRA') > 0 && option('LRA') >= option('measured_LRA') && peak <= option('TP') ? 'linear' : 'dynamic';
}
function fakeFFmpeg({ finalLufs = -16, finalPeak = -1.2, range = 2, legacy = false, limiter = 'alimiter limit level latency <boolean>', master = {}, masterLog = filter => JSON.stringify({ input_i: finalLufs, normalization_type: loudnormMode(filter) }) } = {}) {
  const calls = [];
  const run = (_binary, args) => {
    calls.push(args);
    if (args.at(-1) === 'filter=alimiter') return { status: 0, stdout: limiter, stderr: '' };
    if (args.includes('-h')) return { status: 0, stdout: args.at(-1) === 'filter=amix'
      ? (legacy ? 'amix inputs dropout_transition' : 'amix inputs normalize <boolean> dropout_transition')
      : 'loudnorm I <double> (from -70 to -5) TP <double> (from -9 to 0)', stderr: '' };
    if (args.includes('null')) return { status: 0, stdout: '', stderr: JSON.stringify({ input_i: isMaster(args) ? master.lufs ?? finalLufs : finalLufs,
      input_tp: isMaster(args) ? master.peak ?? finalPeak : finalPeak, input_lra: range, input_thresh: -30, target_offset: 0 }) };
    assert.ok(args.includes('-n'), 'All audio outputs must be exclusive.');
    writeFileSync(args.at(-1), 'Process boundary output fixture; no actual WAV.', { flag: 'wx' });
    const filter = args[args.indexOf('-af') + 1];
    return { status: 0, stdout: '', stderr: args.includes('-af') && filter.startsWith('loudnorm=') ? masterLog(filter) : '' };
  };
  return { calls, run };
}

async function absent(file) { await assert.rejects(lstat(file), { code: 'ENOENT' }); }

test('local synthesis is deterministic stereo48k PCM with exact frame-derived duration', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'media audio '));
  try {
    const spec = { fps: 60, totalFrames: 120, waveform: 'sine', frequency: 440, gainDb: -18, seed: 9 };
    await synthesizeWav(spec, path.join(root, 'tone.wav'));
    await synthesizeWav(spec, path.join(root, 'repeat.wav'));
    const wav = await readFile(path.join(root, 'tone.wav'));
    assert.deepEqual(wav, await readFile(path.join(root, 'repeat.wav')));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.readUInt16LE(22), 2);
    assert.equal(wav.readUInt32LE(24), 48000);
    assert.equal(wav.length, 44 + 96000 * 4);
    assert.equal(wav.readInt16LE(44), 0);
    assert.equal(wav.readInt16LE(wav.length - 2), 0);
    assert.ok(wav.subarray(44).some(byte => byte !== 0));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('synthesis refuses invalid/unbounded parameters before allocating', async () => {
  for (const spec of [{fps:0,totalFrames:30},{fps:60,totalFrames:0},{fps:60,totalFrames:60,gainDb:2},{fps:60,totalFrames:60,waveform:'voice'},{fps:60,totalFrames:1e9}]) {
    await assert.rejects(synthesizeWav(spec, 'must-not-exist.wav'));
  }
});

test('stem placement uses sample-accurate half-open frame ranges and no independent normalization', () => {
  const filter = buildStemFilter({startFrame:30,endFrame:90,gainDb:-6,trimStartSeconds:0.25}, 60, 96000);
  assert.match(filter, /atrim=start_sample=12000:end_sample=60000/);
  assert.match(filter, /adelay=24000S:all=1/);
  assert.match(filter, /apad=whole_len=96000,atrim=end_sample=96000/);
  assert.doesNotMatch(filter, /loudnorm|normalize/);
});

test('59fps adjacent cues meet rounded endpoints without one-sample overlap, including source trim', () => {
  // Approved boundaries at frames 0,1,2,3 are 0,814,1627,2441 sample frames.
  for (const [startFrame, endFrame, expectedLength, expectedDelay] of [[0,1,814,0],[1,2,813,814],[2,3,814,1627]]) {
    const filter = buildStemFilter({ startFrame, endFrame, trimStartSeconds: 0.25 }, 59, 48000);
    const trim = /atrim=start_sample=(\d+):end_sample=(\d+)/.exec(filter);
    assert.equal(Number(trim[1]), 12000);
    assert.equal(Number(trim[2]) - Number(trim[1]), expectedLength, `cue [${startFrame},${endFrame})`);
    assert.match(filter, new RegExp(`adelay=${expectedDelay}S:all=1`));
    assert.match(filter, /apad=whole_len=48000,atrim=end_sample=48000/);
  }
});

test('loudness parser accepts finite measurements and refuses silent/invalid mixes', () => {
  const measured = parseLoudness('log\n'+JSON.stringify({input_i:'-20',input_tp:'-3',input_lra:'2',input_thresh:'-30',target_offset:'0.1'}));
  assert.equal(measured.integratedLufs,-20);
  assert.match(masteringFilter(measured), /measured_I=-20/);
  assert.match(masteringFilter(measured), /TP=-1/);
  assert.throws(() => parseLoudness('{"input_i":"-inf"}'), /finite/);
});

test('mix validation rejects stale timelines, escaped files, duplicate cue ids and overrun', () => {
  const approved = timeline(), valid = mix();
  assert.doesNotThrow(() => validateMix(approved, valid));
  assert.throws(() => validateMix(approved, {...valid,timelineRevision:'r1'}), /revision/);
  assert.throws(() => validateMix(approved, {...valid,tracks:[{...valid.tracks[0],path:'../secret.wav'}]}), /relative/);
  assert.throws(() => validateMix(approved, {...valid,tracks:[valid.tracks[0],valid.tracks[0]]}), /duplicate/);
  assert.throws(() => validateMix(approved, {...valid,tracks:[{...valid.tracks[0],endFrame:121}]}), /range|cue/);
});

test('mix requires the complete shared timeline and exact cue coverage/provenance', () => {
  const approved = timeline(), valid = mix();
  const { width: _width, scenes: _scenes, ...incomplete } = approved;
  assert.throws(() => validateMix(incomplete, valid), /timeline/);
  const twoCues = { ...approved, cues: [...approved.cues, { id: 'bed', kind: 'music', startFrame: 0, endFrame: 120 }] };
  assert.throws(() => validateMix(twoCues, { ...valid, timelineFingerprint: timelineFingerprint(twoCues) }), /missing|every approved cue/);
  for (const provenance of ['', '  ', {}, 9]) assert.throws(() => validateMix(approved, { ...valid, tracks: [{ ...valid.tracks[0], provenance }] }), /provenance/);
  assert.throws(() => validateMix(approved, { ...valid, timelineFingerprint: 'sha256:stale' }), /fingerprint/);
  assert.doesNotThrow(() => validateMix(approved, { ...valid, timelineFingerprint: timelineFingerprint(approved) }));
  for (const unsafe of ['audio/.env.wav', 'audio/tone.wav:private', 'audio/NUL.wav', 'https://example.test/a.wav']) {
    assert.throws(() => validateMix(approved, { ...valid, tracks: [{ ...valid.tracks[0], path: unsafe }] }), /relative/);
  }
});

test('mix must bind the complete approved timeline even when revision and cues are unchanged', () => {
  const approved = timeline(), valid = mix();
  const { timelineFingerprint: _fingerprint, ...unbound } = valid;
  assert.throws(() => validateMix(approved, unbound), /fingerprint/);
  const changed = { ...approved, width: 1280 };
  assert.throws(() => validateMix(changed, valid), /fingerprint/);
  assert.doesNotThrow(() => validateMix(changed, { ...valid, timelineFingerprint: timelineFingerprint(changed) }));
});

test('mastering supports modern local loudnorm limits and clearly rejects unsupported J1 peaks', () => {
  const measured = { integratedLufs: -20, truePeakDbtp: -3, loudnessRange: 2, threshold: -30, offset: 0 };
  for (const target of [-70, -30, -5]) assert.match(masteringFilter(measured, target, -9), new RegExp(`I=${target}:TP=-9`));
  assert.match(masteringFilter(measured, -16, 0), /TP=0/);
  assert.throws(() => masteringFilter(measured, -16, -10), /FFmpeg.*-9.*0/);
});

test('mix emits a shared-valid handoff and preserves supplied audio and aligned relative gains', async t => {
  const root = await fixture(t), process = fakeFFmpeg();
  const before = await readFile(path.join(root, 'audio/tone.wav'));
  const approved = timeline(), settings = mix();
  // Stable J1 identifiers may include dots and need not be safe output basenames.
  approved.cues[0].id = 'master'; settings.tracks[0].id = 'master';
  settings.timelineFingerprint = timelineFingerprint(approved);
  const result = await renderMix(root, approved, settings, 'media/audio-r2', 'fixture-ffmpeg', { run: process.run });
  assert.deepEqual(validateAudioManifest(approved, result), []);
  assert.deepEqual(await validateMediaFiles(root, result), []);
  assert.equal(result.timelineFingerprint, timelineFingerprint(approved));
  assert.equal(result.channels, 2);
  assert.equal(result.measurements.scope, 'master');
  assert.equal(result.review.numerical, true);
  assert.equal(result.review.listening, 'unverified');
  assert.equal(result.review.muxedAudio, 'unverified');
  assert.notEqual(result.master, result.stems[0].path);
  assert.equal(result.cues[0].path, result.stems[0].path);
  assert.deepEqual(await readFile(path.join(root, 'audio/tone.wav')), before);
  const stemCall = process.calls.find(args => args.includes('-af') && args.some(arg => arg.includes('adelay=')));
  assert.match(stemCall[stemCall.indexOf('-af') + 1], /volume=-6dB/);
  assert.doesNotMatch(stemCall[stemCall.indexOf('-af') + 1], /loudnorm/);
  const sumCall = process.calls.find(args => args.includes('-filter_complex'));
  assert.match(sumCall[sumCall.indexOf('-filter_complex') + 1], /amix=inputs=1:normalize=0/);
  assert.deepEqual(JSON.parse(await readFile(path.join(root, 'media/audio-r2/audio-manifest.json'), 'utf8')), result);
  await absent(path.join(root, 'media/project.json'));
  const callCount = process.calls.length;
  await assert.rejects(renderMix(root, approved, settings, 'media/audio-r2', 'fixture-ffmpeg', { run: process.run }), /already exists/);
  assert.equal(process.calls.length, callCount);
});

test('saved project loudness controls both measurement passes, mastering and acceptance without rewrite', async t => {
  const preferences = defaultPreferences('remotion', 'local', false, 0);
  preferences.output.loudness = { integratedLufs: -30, toleranceLu: .25, truePeakDbtp: -8 };
  const root = await fixture(t, preferences), process = fakeFFmpeg({ finalLufs: -30.1, finalPeak: -8.2 });
  const before = await readFile(path.join(root, 'media/project.json'));
  const result = await renderMix(root, timeline(), mix(), 'media/final', 'fixture-ffmpeg', { run: process.run });
  assert.deepEqual(validateAudioManifest(timeline(), result, preferences.output.loudness), []);
  const filters = process.calls.filter(args => args.includes('-af')).map(args => args[args.indexOf('-af') + 1]).filter(filter => filter.startsWith('loudnorm='));
  assert.equal(filters.length, 3);
  for (const filter of filters) assert.match(filter, /loudnorm=I=-30:TP=-8:/);
  assert.deepEqual(await readFile(path.join(root, 'media/project.json')), before);
});

test('a stricter codec-headroom peak honors the saved ceiling without rewriting approved inputs', async t => {
  for (const renderer of ['native', 'remotion', 'hyperframes']) {
    const preferences = defaultPreferences(renderer, 'local', false, 0);
    const root = await fixture(t, preferences), process = fakeFFmpeg({ finalPeak: -1.6 });
    const settings = { ...mix(), truePeakDbtp: -1.5 };
    const protectedPaths = ['media/project.json', 'media/timeline.json', 'media/mix.json', 'audio/tone.wav'];
    const before = await Promise.all(protectedPaths.map(file => readFile(path.join(root, file))));
    const settingsBefore = JSON.stringify(settings);
    const result = await renderMix(root, timeline(), settings, 'media/headroom', 'fixture-ffmpeg', { run: process.run });
    assert.deepEqual(validateAudioManifest(timeline(), result, preferences.output.loudness), []);
    const filters = process.calls.filter(args => args.includes('-af')).map(args => args[args.indexOf('-af') + 1]).filter(filter => filter.startsWith('loudnorm='));
    assert.equal(filters.length, 3);
    for (const filter of filters) assert.match(filter, /loudnorm=I=-16:TP=-1\.5:/);
    assert.equal(result.measurements.truePeakDbtp, -1.6);
    assert.equal(JSON.stringify(settings), settingsBefore);
    assert.deepEqual(await Promise.all(protectedPaths.map(file => readFile(path.join(root, file)))), before);
  }
});

test('invalid/conflicting/malformed preferences and unsupported local presets fail before processing or output changes', async t => {
  const cases = [];
  const invalid = defaultPreferences('native', 'local', false, 0); invalid.spend.ceilingUsd = -1; cases.push([invalid, {}, /preferences/]);
  const mismatched = defaultPreferences('native', 'local', false, 0); mismatched.output.width = 1280; cases.push([mismatched, {}, /timeline/]);
  cases.push(['{malformed', {}, /JSON/]);
  const unsupported = defaultPreferences('native', 'local', false, 0); unsupported.output.loudness.truePeakDbtp = -12; cases.push([unsupported, {}, /FFmpeg.*-9.*0/]);
  cases.push([defaultPreferences('native', 'local', false, 0), { targetLufs: -18 }, /conflict/]);
  cases.push([defaultPreferences('native', 'local', false, 0), { truePeakDbtp: -0.5 }, /conflict/]);
  cases.push([defaultPreferences('native', 'local', false, 0), { truePeakDbtp: -10 }, /FFmpeg.*-9.*0/]);
  cases.push([undefined, { truePeakDbtp: -10 }, /FFmpeg.*-9.*0/]);
  for (const [preferences, overrides, reason] of cases) {
    const root = await fixture(t, preferences), process = fakeFFmpeg();
    await assert.rejects(renderMix(root, timeline(), { ...mix(), ...overrides }, 'new/nested/revision', 'fixture-ffmpeg', { run: process.run }), reason);
    assert.deepEqual(process.calls, []);
    await absent(path.join(root, 'new'));
  }
});

test('missing and nonregular source files fail before any processing/output mutation', async t => {
  for (const source of ['audio/missing.wav', 'audio']) {
    const root = await fixture(t), process = fakeFFmpeg(), settings = mix(); settings.tracks[0].path = source;
    await assert.rejects(renderMix(root, timeline(), settings, 'new/revision', 'fixture-ffmpeg', { run: process.run }), /missing|regular|ENOENT/);
    assert.deepEqual(process.calls, []);
    await absent(path.join(root, 'new'));
  }
});

test('resolved input/output links and preference links cannot escape the selected project', async t => {
  const root = await fixture(t), outside = await fixture(t), process = fakeFFmpeg();
  await symlink(outside, path.join(root, 'escape'), 'junction');
  const settings = mix(); settings.tracks[0].path = 'escape/audio/tone.wav';
  await assert.rejects(renderMix(root, timeline(), settings, 'media/final', 'fixture-ffmpeg', { run: process.run }), /outside|escape/);
  await assert.rejects(renderMix(root, timeline(), mix(), 'escape/new/revision', 'fixture-ffmpeg', { run: process.run }), /outside|escape/);
  await absent(path.join(outside, 'new'));
  await writeFile(path.join(outside, 'media/project.json'), JSON.stringify(defaultPreferences('native', 'local', false, 0)));
  await rm(path.join(root, 'media'), { recursive: true });
  await symlink(path.join(outside, 'media'), path.join(root, 'media'), 'junction');
  await assert.rejects(renderMix(root, timeline(), mix(), 'new/revision', 'fixture-ffmpeg', { run: process.run }), /outside|escape/);
  assert.deepEqual(process.calls, []);
});

test('unsupported FFmpeg capabilities fail actionably before creating output revision', async t => {
  const root = await fixture(t), process = fakeFFmpeg({ legacy: true });
  await assert.rejects(renderMix(root, timeline(), mix(), 'new/revision', 'fixture-ffmpeg', { run: process.run }), /FFmpeg.*normalize/);
  await absent(path.join(root, 'new'));
  assert.ok(process.calls.every(args => args.includes('-h')));
});


test('compose-bed emits a deterministic musical bed, not a constant tone', async () => {
  const { composeBed } = await import('../../registry/skills/audio-generation/scripts/compose-bed.mjs');
  const root = await mkdtemp(path.join(os.tmpdir(), 'media-bed-'));
  try {
    const spec = { fps: 30, totalFrames: 300, bpm: 96, rootHz: 220, style: 'uplift', seed: 7 };
    await composeBed(spec, path.join(root, 'bed.wav'));
    await composeBed(spec, path.join(root, 'repeat.wav'));
    const wav = await readFile(path.join(root, 'bed.wav'));
    assert.deepEqual(wav, await readFile(path.join(root, 'repeat.wav')));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.readUInt16LE(22), 2);
    assert.equal(wav.readUInt32LE(24), 48000);
    assert.equal(wav.length, 44 + 480000 * 4);
    let peak = 0, crossings = [];
    for (let w = 0; w < 8; w++) {
      let zc = 0, prev = 0;
      for (let i = w * 60000; i < (w + 1) * 60000; i += 2) {
        const v = wav.readInt16LE(44 + i * 4);
        peak = Math.max(peak, Math.abs(v));
        if ((v >= 0) !== (prev >= 0)) zc++;
        prev = v;
      }
      crossings.push(zc);
    }
    assert.ok(peak > 1000 && peak < 32767, `musical bed must be audible and unclipped (peak=${peak})`);
    assert.ok(new Set(crossings).size > 2, `bed must vary over time, not a constant tone (${crossings})`);
    await assert.rejects(composeBed(spec, path.join(root, 'bed.wav')), /exist/);
    await assert.rejects(composeBed({ fps: 0, totalFrames: 10 }, path.join(root, 'bad.wav')));
  } finally { await rm(root, { recursive: true, force: true }); }
});

const loudnormFilters = calls => calls.filter(args => args.includes('-af')).map(args => args[args.indexOf('-af') + 1]).filter(filter => filter.startsWith('loudnorm='));

// 2026-12-19: a fixed LRA=11 made FFmpeg ride the volume of an orchestral piece (one scene +4.6 dB, its main hit -1.5 dB).
test('the range limit follows the measured range and never goes below 11', () => {
  const measured = range => ({ integratedLufs: -20, truePeakDbtp: -6, loudnessRange: range, threshold: -30, offset: 0 });
  for (const [range, limit] of [[2, '11'], [11, '11'], [12.2, '12.2'], [50, '50']]) assert.match(masteringFilter(measured(range)), new RegExp(`:LRA=${limit}:`), `${range} LU`);
  assert.match(masteringFilter(measured(60)), /:LRA=50:/, 'FFmpeg allows at most 50');
  // FFmpeg reads a measured range of 0 as "not measured" and then rides the volume of a perfectly steady sound.
  assert.match(masteringFilter(measured(0)), /measured_LRA=0\.01:/);
});

test('a wide piece keeps its dynamics, and the stem policy names the one even gain', async t => {
  const root = await fixture(t), process = fakeFFmpeg({ finalLufs: -16.4, finalPeak: -2.5, range: 12.2 });
  const result = await renderMix(root, timeline(), mix(), 'media/wide', 'fixture-ffmpeg', { run: process.run });
  const filters = loudnormFilters(process.calls);
  assert.equal(filters.length, 3);
  for (const filter of filters) assert.ok(Number(/:LRA=([\d.]+)/.exec(filter)[1]) >= 12.2, filter);
  assert.match(result.stemPolicy, /one even gain of \+0\.4 dB/);
  assert.doesNotMatch(result.stemPolicy, /nonlinear/);
});

test('mastering stops when the peak leaves no room for an even gain, with the reason and the choices', async t => {
  const root = await fixture(t), process = fakeFFmpeg({ finalLufs: -25, finalPeak: -4 });
  await assert.rejects(renderMix(root, timeline(), mix(), 'media/peak', 'fixture-ffmpeg', { run: process.run }), error => {
    for (const part of [/even gain/, /\+9 dB/, /5 dBTP/, /-1 dBTP/, /lower loudness target \(at most -22 LUFS/, /-10 dBTP/, /lead/, /new output folder/]) assert.match(error.message, part);
    return true;
  });
  await absent(path.join(root, 'media/peak/master.wav'));
  await absent(path.join(root, 'media/peak/audio-manifest.json'));
  await lstat(path.join(root, 'media/peak/premaster.wav'));
});

// Peaks that are a little too high are limited after the same even gain. The maintainer heard no difference at about 4.5 dB; nobody has judged more.
const limitedMix = extra => ({ ...mix(), ...extra });
const limiterCalls = calls => calls.filter(args => args.includes('-af') && args[args.indexOf('-af') + 1].includes('alimiter')).map(args => args[args.indexOf('-af') + 1]);

test('peaks up to 5 dB over are limited after one even gain, and the result says so', async t => {
  for (const [peak, over] of [[-3.5, '1.5'], [-2, '3'], [0, '5']]) {
    const root = await fixture(t), process = fakeFFmpeg({ finalLufs: -20, finalPeak: peak, range: 12.2, master: { lufs: -16.3, peak: -1.1 } });
    const result = await renderMix(root, timeline(), mix(), 'media/limited', 'fixture-ffmpeg', { run: process.run });
    assert.deepEqual(limiterCalls(process.calls), ['volume=4dB,aresample=192000,alimiter=limit=-1.3dB:level=disabled:latency=1,aresample=48000']);
    assert.equal(loudnormFilters(process.calls).length, 2, 'the volume-riding filter only measures');
    assert.match(result.stemPolicy, /one even gain of \+4 dB/);
    assert.match(result.stemPolicy, new RegExp(`peaks limited: the highest peak was ${over} dB over`));
    assert.doesNotMatch(result.stemPolicy, /no limiting/);
    assert.equal(result.measurements.integratedLufs, -16.3);
    assert.deepEqual(validateAudioManifest(timeline(), result), []);
  }
});

// 4 of 72 generated narrations ended 1.0 to 1.3 LU too quiet on 2026-12-19: limiting takes loudness away as well.
test('a master that limiting made too quiet stops with the reason and the choices', async t => {
  const root = await fixture(t), process = fakeFFmpeg({ finalLufs: -20, finalPeak: -0.5, master: { lufs: -17.2, peak: -1.2 } });
  await assert.rejects(renderMix(root, timeline(), mix(), 'media/quiet', 'fixture-ffmpeg', { run: process.run }), error => {
    for (const part of [/-17\.2 LUFS/, /-16 LUFS/, /4\.5 dB over/, /lower loudness target/, /edited copy/, /lead/, /new output folder/]) assert.match(error.message, part);
    assert.doesNotMatch(error.message, /approvedPeakLimitingDb|change the volume over time/);
    return true;
  });
  assert.equal(limiterCalls(process.calls).length, 1, 'the gain is not pushed up again');
  await absent(path.join(root, 'media/quiet/master.wav'));
  await absent(path.join(root, 'media/quiet/audio-manifest.json'));
});

test('the limiter follows a lower ceiling', async t => {
  const root = await fixture(t), process = fakeFFmpeg({ finalLufs: -20, finalPeak: -4, master: { lufs: -16.2, peak: -1.7 } });
  await renderMix(root, timeline(), limitedMix({ truePeakDbtp: -1.5 }), 'media/limited', 'fixture-ffmpeg', { run: process.run });
  assert.match(limiterCalls(process.calls)[0], /alimiter=limit=-1\.8dB:/);
});

test('peaks above 5 dB over stop, and name the approved field with the value it needs', async t => {
  const root = await fixture(t), process = fakeFFmpeg({ finalLufs: -20, finalPeak: 0.1 });
  await assert.rejects(renderMix(root, timeline(), mix(), 'media/stop', 'fixture-ffmpeg', { run: process.run }), /5\.1 dB over[^]*"approvedPeakLimitingDb": 5\.1[^]*lead/);
  assert.deepEqual(limiterCalls(process.calls), []);
  await absent(path.join(root, 'media/stop/master.wav'));
});

test('the approved field raises the limit for this mix only as far as it says', async t => {
  const peaks = { finalLufs: -20, finalPeak: 1, master: { lufs: -16.6, peak: -1.1 } }; // 6 dB over
  const root = await fixture(t), allowed = fakeFFmpeg(peaks);
  const result = await renderMix(root, timeline(), limitedMix({ approvedPeakLimitingDb: 6 }), 'media/approved', 'fixture-ffmpeg', { run: allowed.run });
  assert.match(result.stemPolicy, /6 dB over[^]*approved up to 6 dB/);
  await assert.rejects(renderMix(root, timeline(), limitedMix({ approvedPeakLimitingDb: 5.9 }), 'media/short', 'fixture-ffmpeg', { run: fakeFFmpeg(peaks).run }), /even gain/);
  // Beyond the upper bound the field is not offered.
  await assert.rejects(renderMix(root, timeline(), limitedMix({ approvedPeakLimitingDb: 9 }), 'media/far', 'fixture-ffmpeg', { run: fakeFFmpeg({ finalLufs: -24, finalPeak: 0.5 }).run }), error => {
    assert.match(error.message, /9\.5 dB over/); assert.doesNotMatch(error.message, /approvedPeakLimitingDb/); return true;
  });
});

test('the approved field accepts 5 to 9 dB and nothing else', () => {
  for (const value of [5, 6.5, 9]) assert.doesNotThrow(() => validateMix(timeline(), limitedMix({ approvedPeakLimitingDb: value })), String(value));
  for (const value of [0, 4.9, 9.1, '6', null, Number.NaN, Infinity, true]) assert.throws(() => validateMix(timeline(), limitedMix({ approvedPeakLimitingDb: value })), /approvedPeakLimitingDb/, String(value));
});

test('an FFmpeg without a suitable limiter is named, not guessed around', async t => {
  const root = await fixture(t), process = fakeFFmpeg({ finalLufs: -20, finalPeak: -3.5, limiter: 'alimiter limit level' });
  await assert.rejects(renderMix(root, timeline(), mix(), 'media/old', 'fixture-ffmpeg', { run: process.run }), /FFmpeg alimiter latency/);
  await absent(path.join(root, 'media/old/master.wav'));
});

test('a mastering pass that does not report an even gain is never accepted', async t => {
  for (const masterLog of [() => '', () => '{"input_i":"-16"}', () => '{"input_i":"-16","normalization_type":"dynamic"}']) {
    const root = await fixture(t), process = fakeFFmpeg({ masterLog });
    await assert.rejects(renderMix(root, timeline(), mix(), 'media/unproven', 'fixture-ffmpeg', { run: process.run }), /even gain/);
    await absent(path.join(root, 'media/unproven/master.wav'));
  }
});

// Real FFmpeg: FFMPEG_PATH or the one on PATH; without one the cases are skipped, by name.
const realFFmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const hasFFmpeg = spawnSync(realFFmpeg, ['-version'], { windowsHide: true }).status === 0;
const tone = "0.1*sin(2*PI*330*t)";
const signals = {
  wide: `4*${tone}*if(lt(mod(t\\,10)\\,5)\\,0.12\\,1)`,
  narrow: `${tone}*(1+0.3*sin(2*PI*0.2*t))`,
  steady: tone,
  peaky: `0.3*${tone}*(1+0.3*sin(2*PI*0.2*t))+0.7*sin(2*PI*900*t)*exp(-200*mod(t\\,2))`,
};
const burst = height => `${tone}+${height}*sin(2*PI*900*t)*exp(-200*mod(t\\,2))`; // a short hit at every even second
async function realMix(t, signal, extra = {}) {
  const root = await fixture(t), approved = { ...timeline(), totalFrames: 1200, scenes: [{ id: 'scene', startFrame: 0, endFrame: 1200 }], cues: [{ id: 'bed', kind: 'music', startFrame: 0, endFrame: 1200 }] };
  const made = spawnSync(realFFmpeg, ['-v', 'error', '-f', 'lavfi', '-i', `aevalsrc='${signal}':s=48000:d=20`, '-ac', '2', '-c:a', 'pcm_f32le', path.join(root, 'audio/bed.wav')], { encoding: 'utf8', windowsHide: true });
  assert.equal(made.status, 0, made.stderr);
  const settings = { timelineRevision: 'r2', timelineFingerprint: timelineFingerprint(approved), tracks: [{ id: 'bed', kind: 'music', path: 'audio/bed.wav', startFrame: 0, endFrame: 1200, provenance: 'Generated test signal.' }], ...extra };
  return { root, approved, settings, render: () => renderMix(root, approved, settings, 'media/final', realFFmpeg) };
}
function levels(file) {
  const pcm = spawnSync(realFFmpeg, ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', '48000', '-'], { windowsHide: true, maxBuffer: 64 * 1024 * 1024 }).stdout;
  return Array.from({ length: Math.floor(pcm.length / 4 / 48000) }, (_, second) => {
    let sum = 0;
    for (let i = second * 48000; i < (second + 1) * 48000; i++) sum += pcm.readFloatLE(i * 4) ** 2;
    return 10 * Math.log10(sum / 48000);
  });
}
for (const name of ['wide', 'narrow', 'steady']) {
  test(`real FFmpeg: a ${name} piece gets the same gain in every second`, { skip: !hasFFmpeg && 'no FFmpeg on PATH or in FFMPEG_PATH' }, async t => {
    const { root, render } = await realMix(t, signals[name]);
    const result = await render();
    if (name === 'wide') assert.ok(result.measurements.loudnessRange > 11, `the test signal must be wide: ${result.measurements.loudnessRange}`);
    const before = levels(path.join(root, 'media/final/premaster.wav')), after = levels(path.join(root, 'media/final/master.wav'));
    const gains = after.map((level, i) => level - before[i]);
    assert.equal(gains.length, 20);
    assert.ok(Math.max(...gains) - Math.min(...gains) < 0.05, `gain per second: ${gains.map(gain => gain.toFixed(2)).join(' ')}`);
  });
}
const skipWithout = { skip: !hasFFmpeg && 'no FFmpeg on PATH or in FFMPEG_PATH' };
function assertEvenOutsidePeaks(root) {
  const before = levels(path.join(root, 'media/final/premaster.wav')), after = levels(path.join(root, 'media/final/master.wav'));
  assert.equal(after.length, 20);
  const quiet = after.map((level, i) => level - before[i]).filter((_, i) => i % 2 === 1);
  assert.ok(Math.max(...quiet) - Math.min(...quiet) < 0.05, `gain in the seconds without a hit: ${quiet.map(gain => gain.toFixed(2)).join(' ')}`);
}
test('real FFmpeg: hits 1 to 2 dB over are limited, the gain elsewhere stays even, and the command line says it', skipWithout, async t => {
  const { root, approved, settings } = await realMix(t, burst(0.6));
  await writeFile(path.join(root, 'media/timeline.json'), JSON.stringify(approved));
  await writeFile(path.join(root, 'media/mix.json'), JSON.stringify(settings));
  const run = spawnSync(process.execPath, [path.resolve('registry/skills/audio-post-production/scripts/mix.mjs'), root, 'media/timeline.json', 'media/mix.json', 'media/final', realFFmpeg], { encoding: 'utf8', windowsHide: true });
  assert.equal(run.status, 0, run.stderr);
  const over = Number(/peaks limited: the highest peak was ([\d.]+) dB over/.exec(JSON.parse(run.stdout).stemPolicy)?.[1]);
  assert.ok(over >= 1 && over <= 2, run.stdout);
  const manifest = JSON.parse(await readFile(path.join(root, 'media/final/audio-manifest.json'), 'utf8'));
  assert.ok(manifest.measurements.truePeakDbtp <= -1);
  assertEvenOutsidePeaks(root);
});
test('real FFmpeg: hits more than 5 dB over stop, and pass with the approved field', skipWithout, async t => {
  const high = `0.5*(${burst(1.2)})`; // quieter as a whole, so that nothing clips
  const stopped = await realMix(t, high);
  await assert.rejects(stopped.render(), /"approvedPeakLimitingDb"/);
  const { root, render } = await realMix(t, high, { approvedPeakLimitingDb: 9 });
  const result = await render();
  assert.ok(result.measurements.truePeakDbtp <= -1);
  assertEvenOutsidePeaks(root);
});
test('real FFmpeg: a quiet piece with high peaks is refused, not squeezed', { skip: !hasFFmpeg && 'no FFmpeg on PATH or in FFMPEG_PATH' }, async t => {
  const { root, render } = await realMix(t, signals.peaky);
  await assert.rejects(render(), /even gain[^]*true peak[^]*lower loudness target/);
  await absent(path.join(root, 'media/final/master.wav'));
});

test('measured results outside the selected preset are refused by shared manifest validation', async t => {
  const prefs = defaultPreferences('native', 'local', false, 0); prefs.output.loudness.toleranceLu = .1;
  const root = await fixture(t, prefs), process = fakeFFmpeg({ finalLufs: -16.5, finalPeak: -3 });
  await assert.rejects(renderMix(root, timeline(), mix(), 'media/rejected', 'fixture-ffmpeg', { run: process.run }), /audio.loudness/);
  await absent(path.join(root, 'media/rejected/audio-manifest.json'));
});

test('CLI reads only confined explicit JSON contracts and reports malformed input safely', async t => {
  const root = await fixture(t);
  const cli = path.resolve('registry/skills/audio-post-production/scripts/mix.mjs');
  for (const file of ['../outside.json', 'media/missing.json', 'media/.env.json']) {
    const result = spawnSync(process.execPath, [cli, root, file, 'media/mix.json'], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /relative|outside|missing|nonprivate/);
  }
  await writeFile(path.join(root, 'media/mix.json'), '{"private-marker-never-echo":');
  const result = spawnSync(process.execPath, [cli, root, 'media/timeline.json', 'media/mix.json'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /JSON/);
  assert.doesNotMatch(result.stderr, /private-marker-never-echo/);
});
