import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  analyzeClip, findBars, findCuts, findLines, matchCuts, parseCuts, sampleIndices,
} from '../../registry/skills/audiovisual-review/scripts/clip-check.mjs';

const SCRIPT = path.resolve('registry/skills/audiovisual-review/scripts/clip-check.mjs');
const W = 320, H = 180;

/** A textured grey picture; `edit(x, y, value)` changes single pixels. */
function picture(edit = (_x, _y, v) => v, width = W, height = H) {
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = 120 + 50 * Math.sin(x / 9) * Math.cos(y / 7) + ((x * 7 + y * 13) % 11);
      data[y * width + x] = Math.max(0, Math.min(255, Math.round(edit(x, y, v))));
    }
  }
  return { width, height, data };
}
const pictures = (edit, n = 11) => Array.from({ length: n }, () => picture(edit));

/** A small RGB frame (96x54) of a scene; `shift` moves the scene sideways in pixels. */
function scene(kind, shift = 0, gain = 1) {
  const rgb = new Uint8Array(96 * 54 * 3);
  for (let y = 0; y < 54; y++) {
    for (let x = 0; x < 96; x++) {
      const u = x + shift;
      const [r, g, b] = kind === 'a'
        ? [40 + 60 * (1 + Math.sin(u / 7)), 60 + 40 * (1 + Math.cos(y / 5)), 150 + 30 * Math.sin((u + y) / 9)]
        : [200 + 40 * Math.sin((u - 2 * y) / 6), 130 + 60 * Math.cos(u / 17), 20 + 25 * (1 + Math.sin(y / 3))];
      rgb.set([r * gain, g * gain, b * gain].map(v => Math.max(0, Math.min(255, Math.round(v)))), (y * 96 + x) * 3);
    }
  }
  return rgb;
}
const run = (n, make) => Array.from({ length: n }, (_, i) => make(i));

test('a textured picture has no bar and no line', () => {
  assert.deepEqual(findBars(pictures()), []);
  assert.deepEqual(findLines(pictures()), []);
});

test('black bars are named by side and share', () => {
  const left = findBars(pictures((x, _y, v) => (x < 13 ? 0 : v)));
  assert.deepEqual(left.map(b => b.side), ['left']);
  assert.equal(Math.round(left[0].percent), 4);
  assert.equal(left[0].found, 11);
  const letter = findBars(pictures((_x, y, v) => (y < 9 || y >= H - 9 ? 1 : v)));
  assert.deepEqual(letter.map(b => b.side).sort(), ['bottom', 'top']);
});

test('a dark scene without a straight edge and a fully black picture are not bars', () => {
  const soft = pictures((x, y, v) => (x < 10 + (y % 30) ? 0 : v));
  assert.deepEqual(findBars(soft), []);
  assert.deepEqual(findBars(pictures(() => 0)), []);
});

test('a bar thinner than 2 percent is not reported', () => {
  assert.deepEqual(findBars(pictures((x, _y, v) => (x < 4 ? 0 : v))), []);
});

test('thin dark grid lines at one third and two thirds are found', () => {
  const rows = [59, 60, 119, 120];
  const lines = findLines(pictures((x, y, v) => (rows.includes(y) || x === 107 ? 10 : v)));
  assert.deepEqual(lines.map(l => `${l.axis} ${Math.round(l.percent)}`).sort(), ['column 33', 'row 33', 'row 67']);
  assert.ok(lines.every(l => l.found === 11 && l.full === 11 && l.fault));
});

test('one line from edge to edge is a fault', () => {
  const report = analyzeClip({ pictures: pictures((x, _y, v) => (x === 107 ? 10 : v)), small: run(48, () => scene('a')), fps: 24 });
  assert.match(report.faults[0], /^straight dark line at 33 % of the width, edge to edge, in 11 of 11 pictures/);
});

test('a line that stops before the edge, like a mast, is something to look at', () => {
  const set = pictures((x, y, v) => (x === 107 && y < H * 0.6 ? 10 : v));
  assert.equal(findLines(set)[0].fault, false);
  const report = analyzeClip({ pictures: set, small: run(48, () => scene('a')), fps: 24 });
  assert.deepEqual(report.faults, []);
  assert.match(report.look[0], /straight dark line at 33 % of the width over only part of the picture, in 11 of 11 pictures/);
});

test('in a dark picture a line counts over the places light enough to show it', () => {
  // Left and right are too dark to show a dark line; the middle and both ends are not.
  const dim = (x, y) => (x > 40 && x < 90) || (x > 140 && x < 220) ? 14 : 60 + ((x + y) % 5);
  const lines = findLines(pictures((x, y) => (y === 59 || y === 60 ? 12 : dim(x, y))));
  assert.deepEqual(lines.map(l => [l.axis, Math.round(l.percent), l.fault]), [['row', 33, true]]);
});

test('a line in one picture only is not repeated', () => {
  const set = pictures();
  set[3] = picture((_x, y, v) => (y === 90 ? 10 : v));
  const lines = findLines(set);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].fault, false);
});

test('one steady scene and a fast pan have no cut', () => {
  assert.deepEqual(findCuts(run(72, () => scene('a')), 24), []);
  assert.deepEqual(findCuts(run(72, i => scene('a', i * 4)), 24), []);
});

test('a hard cut between two scenes is found at its second', () => {
  const cuts = findCuts(run(96, i => scene(i < 48 ? 'a' : 'b', i % 3)), 24);
  assert.equal(cuts.length, 1);
  assert.equal(cuts[0].seconds, 2);
  assert.equal(cuts[0].kind, 'cut');
});

test('a jump to the same colours is a cut: one large step between steady pictures', () => {
  const cuts = findCuts(run(96, i => scene('a', i < 48 ? 0 : 22)), 24);
  assert.deepEqual(cuts.map(c => [c.kind, c.seconds]), [['cut', 2]]);
});

/** The picture turns into another one over half a second: no single step is a jump. */
const blended = () => run(96, i => {
  const share = Math.min(1, Math.max(0, (i - 42) / 12));
  const from = scene('a', 0), to = scene('a', 22);
  return Uint8Array.from(from, (v, p) => Math.round(v * (1 - share) + to[p] * share));
});

test('a change without a one-frame jump is something to look at, not a fault', () => {
  const small = blended();
  assert.deepEqual(findCuts(small, 24).map(c => c.kind), ['change']);
  const report = analyzeClip({ pictures: pictures(), small, fps: 24 });
  assert.deepEqual(report.faults, []);
  assert.match(report.look[0], /without a one-frame jump/);
  assert.deepEqual(analyzeClip({ pictures: pictures(), small, fps: 24, cuts: [2] }).faults, []);
});

test('a fade through black to another picture is reported as a dip', () => {
  const gain = i => Math.min(1, Math.abs(i - 48) / 12);
  const cuts = findCuts(run(96, i => scene(i < 48 ? 'a' : 'b', 0, gain(i))), 24);
  assert.equal(cuts.length, 1);
  assert.equal(cuts[0].kind, 'dip');
});

test('planned cuts: unplanned and missing ones are both reported', () => {
  const found = [{ seconds: 2.6, kind: 'cut' }, { seconds: 4, kind: 'cut' }];
  assert.deepEqual(matchCuts(found, [2.5, 6]), { unplanned: [found[1]], missing: [6] });
  assert.deepEqual(matchCuts(found, [2.6, 4]), { unplanned: [], missing: [] });
  assert.deepEqual(matchCuts(found), { unplanned: found, missing: [] });
});

test('--cuts is always a list of seconds', () => {
  assert.deepEqual(parseCuts('2'), [2]);
  assert.deepEqual(parseCuts('2.5,6'), [2.5, 6]);
  assert.equal(parseCuts('two'), null);
  assert.equal(parseCuts(''), null);
});

test('eleven pictures are spread over the clip', () => {
  assert.deepEqual(sampleIndices(124), [0, 12, 25, 37, 49, 62, 74, 86, 98, 111, 123]);
  assert.deepEqual(sampleIndices(3), [0, 1, 2]);
});

test('analyzeClip sorts findings into faults and look yourself', () => {
  const still = run(48, () => scene('a'));
  const clean = analyzeClip({ pictures: pictures(), small: still, fps: 24 });
  assert.deepEqual([clean.faults, clean.look], [[], []]);
  const barred = analyzeClip({ pictures: pictures((x, _y, v) => (x < 13 ? 0 : v)), small: still, fps: 24 });
  assert.match(barred.faults[0], /^black bar on the left, 4 % of the width, in 11 of 11 pictures/);
  const set = pictures();
  set[0] = picture((_x, y, v) => (y === 59 ? 10 : v));
  const once = analyzeClip({ pictures: set, small: still, fps: 24 });
  assert.deepEqual(once.faults, []);
  assert.match(once.look[0], /straight dark line at 33 % of the height, edge to edge, in 1 of 11 pictures/);
  const missing = analyzeClip({ pictures: pictures(), small: still, fps: 24, cuts: [1] });
  assert.match(missing.faults[0], /planned cut at 1 s is missing/);
});

test('wrong calls exit 2', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'clip check '));
  try {
    const existing = path.join(folder, 'out.json');
    fs.writeFileSync(existing, 'keep');
    for (const args of [[], ['--cuts', 'x', 'a.mp4'], ['a.mp4', '--nope'], ['a.mp4', '--json', existing],
      ['a.mp4', '--ffmpeg', path.join(folder, 'no-ffmpeg')]]) {
      const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', windowsHide: true });
      assert.equal(result.status, 2, `${args.join(' ')}: ${result.stdout}${result.stderr}`);
    }
    assert.equal(fs.readFileSync(existing, 'utf8'), 'keep');
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const hasFfmpeg = spawnSync(FFMPEG, ['-hide_banner', '-version'], { windowsHide: true }).status === 0;

test('with ffmpeg: a plain clip is OK, a clip with a bar is a fault', { skip: !hasFfmpeg && 'no ffmpeg' }, () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'clip check '));
  try {
    const make = (name, filter) => {
      const file = path.join(folder, name);
      const made = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i',
        'testsrc2=size=320x180:rate=24:duration=2', '-vf', filter, '-c:v', 'mpeg4', '-q:v', '2', file],
      { encoding: 'utf8', windowsHide: true });
      assert.equal(made.status, 0, made.stderr);
      return file;
    };
    const plain = make('plain.mp4', 'format=yuv420p');
    const bar = make('bar.mp4', 'drawbox=x=0:y=0:w=16:h=ih:color=black:t=fill,format=yuv420p');
    const json = path.join(folder, 'report.json');
    const result = spawnSync(process.execPath, [SCRIPT, bar, '--ffmpeg', FFMPEG, '--json', json], { encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout, /black bar on the left, 5 % of the width/);
    assert.match(result.stdout, /does not judge faces, words, hands/);
    assert.equal(JSON.parse(fs.readFileSync(json, 'utf8')).clips.length, 1);
    const clean = spawnSync(process.execPath, [SCRIPT, plain, '--ffmpeg', FFMPEG], { encoding: 'utf8', windowsHide: true });
    assert.doesNotMatch(clean.stdout, /black bar (on|at)|cut at/);
    // A film joined from several clips has small gaps in its times. No picture may be made up to fill them.
    const gaps = make('gaps.mp4', "setpts='PTS+gte(N,20)*1.5/24/TB+gte(N,35)*3/24/TB',format=yuv420p");
    const joined = spawnSync(process.execPath, [SCRIPT, gaps, '--ffmpeg', FFMPEG], { encoding: 'utf8', windowsHide: true });
    assert.doesNotMatch(joined.stdout, /NOT CHECKED/);
    assert.equal(joined.status, clean.status, joined.stdout + joined.stderr);
    const broken = path.join(folder, 'broken.mp4');
    fs.writeFileSync(broken, 'not a clip');
    const unread = spawnSync(process.execPath, [SCRIPT, broken, '--ffmpeg', FFMPEG], { encoding: 'utf8', windowsHide: true });
    assert.equal(unread.status, 2, unread.stdout + unread.stderr);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});
