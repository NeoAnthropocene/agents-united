/**
 * Check a generated clip for three faults: a hard cut inside a shot that should be one take, a black
 * bar at an edge, and a straight dark grid line.
 *
 * The method is rebuilt from Mickmumpitz Studio (MIT, Copyright (c) 2026 Mickmumpitz): see ../NOTICE.md.
 * It needs Node >= 24 and an ffmpeg that is already on this computer. It installs nothing and writes
 * nothing, except the report named by --json (never over an existing file).
 *
 * It does not judge faces, words, hands or whether the picture is good.
 *
 * usage: node clip-check.mjs <clip> [<clip> ...] [--cuts <seconds list>] [--ffmpeg <path>] [--json <file>]
 * exit: 0 no fault, 1 at least one fault, 2 wrong call or a clip that cannot be read
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolveFfmpeg } from './ffmpeg.mjs';

const SMALL_W = 96, SMALL_H = 54, SMALL_BYTES = SMALL_W * SMALL_H * 3;
const PICTURES = 11;
const MAX_PIPE = 1024 * 1024 * 1024;

// Black bar: edge lines with mean grey < 6 and spread < 3, at least 2 % of the picture, ending at a straight edge.
const BAR_MEAN = 6, BAR_STD = 3, BAR_PERCENT = 2, BAR_STRAIGHT = 0.5, BAR_BRIGHT = 8, BAR_EDGE_PX = 3;
// Grid line: a row or column, more than half of it at least 20 grey levels darker than the pixels 4 px either side.
const LINE_REACH = 4, LINE_DARKER = 20, LINE_SHARE = 0.5;
// Edge to edge: a dark line can only show where the picture around it is at least this light. A line drawn
// across the picture darkens nearly all of those places and is seen near both ends. A mast or a door frame stops.
const LINE_LIGHT = 40, FULL_SHARE = 0.9, FULL_SEEN = 0.25, END_PART = 0.1, END_SEEN = 0.05;
// Cuts.
const HARD_PIXELS = 18, HARD_OVER_MOTION = 6, HARD_COLOUR = 0.25;
const WINDOW_SECONDS = 0.25, CROSS = 0.35, GAP = 0.45, SHARE = 0.7, RATIO = 4, RECOLOUR = 0.3, UNRELATED = 0.05, STEADY = 0.75;
// A step this many times larger than the two steps before and after it is a jump, whatever the colours.
const SPIKE = 2, SPIKE_REACH = 2;
const MIN_CUT_GAP_SECONDS = 0.5, CUT_TOLERANCE_SECONDS = 0.3;

export const LIMITS = 'This check looks only for cuts, black bars and straight dark lines. It does not judge faces, words, hands or whether the picture is good.';

/** Up to 11 frame numbers spread from the first to the last frame. */
export function sampleIndices(frames, count = PICTURES) {
  if (frames <= count) return Array.from({ length: frames }, (_, i) => i);
  return Array.from({ length: count }, (_, i) => Math.round(i * (frames - 1) / (count - 1)));
}

/** Width in pixels of a flat black band at one edge, or 0. `at(edge, along)` reads from the edge inwards. */
function barWidth(at, depth, length) {
  let band = 0;
  for (; band < depth; band++) {
    let sum = 0, squares = 0;
    for (let i = 0; i < length; i++) { const v = at(band, i); sum += v; squares += v * v; }
    const mean = sum / length;
    if (!(mean < BAR_MEAN && Math.sqrt(Math.max(0, squares / length - mean * mean)) < BAR_STD)) break;
  }
  // A band over half of the picture is a dark or black picture, not a bar.
  if (band * 100 < depth * BAR_PERCENT || band * 2 >= depth) return 0;
  let straight = 0;
  for (let i = 0; i < length; i++) {
    let first = 0;
    while (first < depth && at(first, i) <= BAR_BRIGHT) first++;
    if (first < depth && Math.abs(first - band) <= BAR_EDGE_PX) straight++;
  }
  return straight >= length * BAR_STRAIGHT ? band : 0;
}

/** Grey pictures in, black bars out: [{ side, percent, found, pictures }]. */
export function findBars(pictures) {
  const sides = {
    left: ({ data, width }) => [(e, i) => data[i * width + e], width, null],
    right: ({ data, width }) => [(e, i) => data[i * width + width - 1 - e], width, null],
    top: ({ data, width }) => [(e, i) => data[e * width + i], null, width],
    bottom: ({ data, width, height }) => [(e, i) => data[(height - 1 - e) * width + i], null, width],
  };
  const bars = [];
  for (const [side, read] of Object.entries(sides)) {
    let percent = 0, found = 0;
    for (const picture of pictures) {
      const [at, across, along] = read(picture);
      const depth = across ?? picture.height, length = along ?? picture.height;
      const band = barWidth(at, depth, length);
      if (band) { found++; percent = Math.max(percent, band * 100 / depth); }
    }
    if (found) bars.push({ side, percent, found, pictures: pictures.length });
  }
  return bars;
}

function darkLines({ data, width, height }, axis) {
  const [count, length, step, across] = axis === 'row' ? [height, width, 1, width] : [width, height, width, 1];
  const found = [];
  const end = Math.ceil(length * END_PART);
  for (let line = LINE_REACH; line < count - LINE_REACH; line++) {
    let dark = 0, light = 0, lightDark = 0, first = 0, last = 0;
    for (let i = 0; i < length; i++) {
      const p = line * across + i * step;
      const around = Math.min(data[p - LINE_REACH * across], data[p + LINE_REACH * across]);
      const darker = data[p] < around - LINE_DARKER;
      if (darker) dark++;
      if (around < LINE_LIGHT) continue;
      light++;
      if (!darker) continue;
      lightDark++;
      if (i < end) first++;
      if (i >= length - end) last++;
    }
    const full = light >= length * FULL_SEEN && lightDark >= light * FULL_SHARE && first >= end * END_SEEN && last >= end * END_SEEN;
    if (full || dark > length * LINE_SHARE) found.push({ percent: Math.round(line * 100 / count), full });
  }
  return found;
}

/**
 * Grey pictures in, straight dark lines out: [{ axis, percent, found, full, pictures, fault }].
 * Positions within 1 % of each other count as one line. `found` counts the pictures that show it, `full` those
 * where it runs from edge to edge. It is a fault when it runs from edge to edge in two or more pictures.
 */
export function findLines(pictures) {
  const lines = [];
  for (const axis of ['row', 'column']) {
    const seen = new Map();
    pictures.forEach((picture, index) => {
      for (const { percent, full } of darkLines(picture, axis)) {
        if (!seen.has(percent)) seen.set(percent, []);
        seen.get(percent).push({ index, full });
      }
    });
    const groups = [];
    for (const percent of [...seen.keys()].sort((a, b) => a - b)) {
      if (!groups.length || percent - groups.at(-1).at(-1) > 1) groups.push([percent]);
      else groups.at(-1).push(percent);
    }
    for (const group of groups) {
      const hits = group.flatMap(percent => seen.get(percent));
      const full = new Set(hits.filter(hit => hit.full).map(hit => hit.index)).size;
      lines.push({
        axis, percent: group.reduce((a, b) => a + b, 0) / group.length,
        found: new Set(hits.map(hit => hit.index)).size, full, pictures: pictures.length, fault: full > 1,
      });
    }
  }
  return lines;
}

/** How alike the structure of two grey areas is (-1..1); brightness and contrast do not count. */
function likeness(a, b) {
  let ma = 0, mb = 0;
  for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; }
  ma /= a.length; mb /= a.length;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    ab += x * y; aa += x * x; bb += y * y;
  }
  return ab / (Math.sqrt(aa * bb) + 1e-6);
}

function stats(a) {
  let sum = 0, squares = 0;
  for (const v of a) { sum += v; squares += v * v; }
  const mean = sum / a.length;
  return { mean, std: Math.sqrt(Math.max(0, squares / a.length - mean * mean)) };
}

/** Share of the 3 x 4 regions of a small picture that changed. A cut changes nearly all of them. */
function changedShare(a, b) {
  const h = SMALL_H / 3, w = SMALL_W / 4;
  let changed = 0, total = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const pa = new Float32Array(h * w), pb = new Float32Array(h * w);
      for (let y = 0; y < h; y++) {
        const start = (r * h + y) * SMALL_W + c * w;
        pa.set(a.subarray(start, start + w), y * w);
        pb.set(b.subarray(start, start + w), y * w);
      }
      const sa = stats(pa), sb = stats(pb);
      if (sa.std < 3 && sb.std < 3) {
        if (Math.abs(sa.mean - sb.mean) > 25) { changed++; total++; }
        continue;
      }
      total++;
      if (likeness(pa, pb) < 0.5 || Math.abs(sa.mean - sb.mean) > 40) changed++;
    }
  }
  return total ? changed / total : 0;
}

function histogram(rgb) {
  const bins = new Float64Array(64);
  for (let i = 0; i < rgb.length; i += 3) bins[(rgb[i] >> 6) * 16 + (rgb[i + 1] >> 6) * 4 + (rgb[i + 2] >> 6)]++;
  return bins.map(v => v * 3 / rgb.length);
}

const distance = (a, b) => 0.5 * a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0);

/** Small RGB frames (96 x 54) in, cuts out: [{ frame, seconds, kind }]. kind is cut, change or dip. */
export function findCuts(frames, fps) {
  const n = frames.length;
  if (n < 6) return [];
  const grey = frames.map(rgb => Float32Array.from({ length: SMALL_W * SMALL_H }, (_, i) => (rgb[3 * i] + rgb[3 * i + 1] + rgb[3 * i + 2]) / 3));
  const luma = grey.map(g => stats(g).mean);
  const colour = frames.map(histogram);
  const moved = [0], recoloured = [0];
  for (let i = 1; i < n; i++) {
    let sum = 0;
    for (let p = 0; p < grey[i].length; p++) sum += Math.abs(grey[i][p] - grey[i - 1][p]);
    moved.push(sum / grey[i].length);
    recoloured.push(distance(colour[i], colour[i - 1]));
  }
  const sorted = moved.slice(1).sort((a, b) => a - b);
  const base = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2 + 1e-3;
  const cuts = [];
  const add = (frame, kind) => cuts.push({ frame, seconds: Math.round(frame * 100 / fps) / 100, kind });

  // 1. A jump from one frame to the next: far above the clip's own motion with other colours, or far above
  // the steps right around it. A camera move changes every step by about as much, so it is neither.
  for (let i = 1; i < n; i++) {
    if (moved[i] < HARD_PIXELS) continue;
    let near = 0;
    for (let j = Math.max(1, i - SPIKE_REACH); j <= Math.min(n - 1, i + SPIKE_REACH); j++) if (j !== i) near = Math.max(near, moved[j]);
    if (moved[i] >= SPIKE * near || (moved[i] > HARD_OVER_MOTION * base && recoloured[i] > HARD_COLOUR)) add(i, 'cut');
  }

  // 2. The pictures on the two sides of a point are unlike each other, those on one side are alike.
  const w = Math.max(3, Math.round(fps * WINDOW_SECONDS));
  const biggest = i => {
    let best = i - w;
    for (let j = i - w + 1; j < i + w; j++) if (moved[j + 1] > moved[best + 1]) best = j;
    return best + 1;
  };
  for (let i = 3 * w; i < n - 3 * w; i++) {
    const cross = likeness(grey[i - w], grey[i + w]);
    if (cross >= CROSS) continue;
    const before = likeness(grey[i - 3 * w], grey[i - w]), after = likeness(grey[i + w], grey[i + 3 * w]);
    const side = Math.min(before, after), best = Math.max(before, after);
    const share = changedShare(grey[i - w], grey[i + w]);
    if (best >= STEADY && cross < UNRELATED && share >= 0.9) { add(biggest(i), 'change'); continue; }
    if (side <= cross + GAP || share < SHARE) continue;
    const steady = 1 - cross >= RATIO * (1 - side);
    if (steady || distance(colour[i - w], colour[i + w]) >= RECOLOUR || cross < UNRELATED) add(biggest(i), 'change');
  }

  // 3. A short dip to dark with another picture after it (a fade through black).
  const k = Math.max(2, Math.round(fps * 0.25));
  const average = (from, to) => stats(luma.slice(from, to)).mean;
  for (let i = k; i < n - k; i++) {
    const before = average(Math.max(0, i - 3 * k), i - k + 1), after = average(i + k, Math.min(n, i + 3 * k));
    if (luma[i] < 0.45 * Math.min(before, after) && Math.min(before, after) > 25
      && distance(colour[Math.max(0, i - 2 * k)], colour[Math.min(n - 1, i + 2 * k)]) > RECOLOUR) add(i, 'dip');
  }

  // Jumps and dips first. A 'change' near one of them is the same event: the windows of rule 2 also see it.
  const merged = [];
  const gap = MIN_CUT_GAP_SECONDS * fps;
  for (const kind of ['cut', 'dip', 'change']) {
    for (const cut of cuts.filter(entry => entry.kind === kind).sort((a, b) => a.frame - b.frame)) {
      const near = other => Math.abs(other.frame - cut.frame) < (kind === 'change' && other.kind !== 'change' ? 3 * Math.max(k, w) : gap);
      if (!merged.some(near)) merged.push(cut);
    }
  }
  return merged.sort((a, b) => a.frame - b.frame);
}

/** "2.5,6" or "2" is a list of seconds. Returns null for anything else. */
export function parseCuts(text) {
  const parts = String(text ?? '').split(',');
  return parts.every(part => /^\s*\d+(\.\d+)?\s*$/.test(part)) ? parts.map(Number) : null;
}

/** Compare the cuts found with the planned seconds. No plan means one take. */
export function matchCuts(found, planned = []) {
  const unplanned = [...found], missing = [];
  for (const second of planned) {
    let best = -1;
    unplanned.forEach((cut, i) => {
      const off = Math.abs(cut.seconds - second);
      if (off <= CUT_TOLERANCE_SECONDS + 1e-9 && (best < 0 || off < Math.abs(unplanned[best].seconds - second))) best = i;
    });
    if (best < 0) missing.push(second);
    else unplanned.splice(best, 1);
  }
  return { unplanned, missing };
}

const CUT_WORDS = { cut: 'cut', dip: 'dip to black and another picture' };

/** Pure: grey pictures and small RGB frames of one clip in, findings out. */
export function analyzeClip({ pictures, small, fps, cuts: plan = null }) {
  const bars = findBars(pictures), lines = findLines(pictures), cuts = findCuts(small, fps);
  const faults = [], look = [];
  const match = matchCuts(cuts, plan ?? []);
  for (const cut of match.unplanned) {
    if (cut.kind === 'change') look.push(`the picture changes a lot around ${cut.seconds} s without a one-frame jump: a blended cut or a camera move`);
    else faults.push(`${CUT_WORDS[cut.kind]} at ${cut.seconds} s${plan ? ', not planned' : ''}`);
  }
  for (const second of match.missing) faults.push(`planned cut at ${second} s is missing`);
  for (const bar of bars) {
    const size = bar.side === 'left' || bar.side === 'right' ? 'width' : 'height';
    faults.push(`black bar ${bar.side === 'left' || bar.side === 'right' ? 'on the' : 'at the'} ${bar.side}, ${Math.round(bar.percent)} % of the ${size}, in ${bar.found} of ${bar.pictures} pictures`);
  }
  for (const line of lines) {
    const place = `straight dark line at ${Math.round(line.percent)} % of the ${line.axis === 'row' ? 'height' : 'width'}`;
    const reach = line.full ? ', edge to edge,' : ' over only part of the picture,';
    (line.fault ? faults : look).push(`${place}${reach} in ${line.full || line.found} of ${line.pictures} pictures`);
  }
  if (small.length < 6) look.push('clip too short to look for cuts');
  return { faults, look, cuts, bars, lines };
}

/** Every picture exactly once: a joined film has small gaps in its times, and ffmpeg would fill them with repeats. */
const AS_THEY_ARE = [['-fps_mode', 'passthrough'], ['-vsync', 'passthrough']]; // before ffmpeg 5.1 only the second name

function ffmpegRun(binary, input, output) {
  let result;
  for (const mode of AS_THEY_ARE) {
    result = spawnSync(binary, ['-hide_banner', '-nostdin', ...input, ...mode, ...output], { maxBuffer: MAX_PIPE, windowsHide: true, shell: false });
    if (!/Unrecognized option 'fps_mode'/.test(String(result.stderr))) break;
  }
  if (result.error?.code === 'ENOBUFS') throw new Error('the clip is too long for this check; cut it into shorter parts');
  if (result.error) throw new Error(`ffmpeg did not run: ${result.error.message}`);
  return result;
}

/** Read the PGM/PPM pictures that ffmpeg writes one after another. Returns grey pictures. */
function readPpm(buffer) {
  const pictures = [];
  let at = 0;
  while (at < buffer.length) {
    const head = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(buffer.toString('latin1', at, at + 64));
    if (!head) break;
    const width = Number(head[1]), height = Number(head[2]), start = at + head[0].length;
    if (start + width * height * 3 > buffer.length) break;
    const data = new Uint8Array(width * height);
    for (let i = 0, p = start; i < data.length; i++, p += 3) {
      data[i] = Math.round(0.299 * buffer[p] + 0.587 * buffer[p + 1] + 0.114 * buffer[p + 2]);
    }
    pictures.push({ width, height, data });
    at = start + width * height * 3;
  }
  return pictures;
}

function decodeClip(binary, file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error('no such file');
  const input = ['-i', `file:${path.resolve(file)}`, '-map', '0:v:0', '-an', '-sn'];
  const all = ffmpegRun(binary, input, ['-vf', `scale=${SMALL_W}:${SMALL_H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  const count = Math.floor(all.stdout.length / SMALL_BYTES);
  if (all.status !== 0 || !count) throw new Error('ffmpeg could not read a video stream from it');
  const rate = /Video:.*?(\d+(?:\.\d+)?) (?:fps|tbr)/.exec(all.stderr.toString('utf8'));
  if (!rate) throw new Error('ffmpeg reported no frame rate for it');
  const small = Array.from({ length: count }, (_, i) => all.stdout.subarray(i * SMALL_BYTES, (i + 1) * SMALL_BYTES));
  const wanted = sampleIndices(count);
  const select = wanted.map(i => `eq(n\\,${i})`).join('+');
  const full = ffmpegRun(binary, input, ['-vf', `select=${select}`, '-f', 'image2pipe', '-c:v', 'ppm', '-pix_fmt', 'rgb24', '-']);
  const pictures = readPpm(full.stdout);
  if (full.status !== 0 || pictures.length !== wanted.length) throw new Error('ffmpeg could not read its single pictures');
  return { small, pictures, fps: Number(rate[1]) };
}

function findBinary(explicit) {
  if (explicit && !fs.existsSync(explicit)) return null;
  const found = resolveFfmpeg({ project: process.cwd(), explicit });
  if (!found.path) return null;
  const probe = spawnSync(found.path, ['-hide_banner', '-version'], { windowsHide: true, shell: false });
  return probe.status === 0 ? found.path : null;
}

const USAGE = 'usage: clip-check.mjs <clip> [<clip> ...] [--cuts <seconds list>] [--ffmpeg <path>] [--json <file>]';

function main(args) {
  const clips = [], options = {};
  for (let i = 0; i < args.length; i++) {
    if (['--cuts', '--ffmpeg', '--json'].includes(args[i])) {
      if (args[i + 1] === undefined) { console.error(USAGE); return 2; }
      options[args[i].slice(2)] = args[++i];
    } else if (args[i].startsWith('--')) { console.error(USAGE); return 2; }
    else clips.push(args[i]);
  }
  const plan = options.cuts === undefined ? null : parseCuts(options.cuts);
  if (!clips.length || (options.cuts !== undefined && !plan)) { console.error(USAGE); return 2; }
  if (options.json !== undefined && fs.existsSync(options.json)) {
    console.error(`clip-check: ${options.json} exists and is not overwritten; give a new file name.`);
    return 2;
  }
  const binary = findBinary(options.ffmpeg);
  if (!binary) {
    console.error('clip-check: no working ffmpeg found, so give --ffmpeg <path> or set FFMPEG_PATH to one that is already installed, or ask the user for a project-local ffmpeg-static (references/ffmpeg.md).');
    return 2;
  }
  let exit = 0;
  const report = [];
  for (const clip of clips) {
    try {
      const { faults, look, cuts, bars, lines } = analyzeClip({ ...decodeClip(binary, clip), cuts: plan });
      console.log(faults.length ? `${clip}: FAULT` : look.length ? `${clip}: no fault, look yourself` : `${clip}: OK`);
      for (const fault of faults) console.log(`  ${fault}`);
      for (const note of look) console.log(`  look yourself: ${note}`);
      report.push({ clip, faults, look, cuts, bars, lines });
      if (faults.length) exit = Math.max(exit, 1);
    } catch (error) {
      console.log(`${clip}: NOT CHECKED, ${error.message}`);
      report.push({ clip, error: error.message });
      exit = 2;
    }
  }
  console.log(LIMITS);
  if (options.json !== undefined) {
    try { fs.writeFileSync(options.json, `${JSON.stringify({ schemaVersion: 1, limits: LIMITS, clips: report }, null, 2)}\n`, { flag: 'wx' }); }
    catch (error) { console.error(`clip-check: report not written: ${error.message}`); return 2; }
  }
  return exit;
}

let isEntry = false;
try { isEntry = Boolean(process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href); }
catch { /* An import with no file entry point must not run the CLI. */ }
if (isEntry) process.exitCode = main(process.argv.slice(2));
