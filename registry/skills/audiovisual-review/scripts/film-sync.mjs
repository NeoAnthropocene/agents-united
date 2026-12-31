import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, realpathSync } from 'node:fs';
import { mkdir, realpath, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveFfmpeg } from './ffmpeg.mjs';
import { DEFAULT_PRESET, contained, parseFlags, projectRoot, readInput, safeRelativePath, timelineFingerprint, validateAudioManifest, validateMuxSyncReview, validateTimeline } from './review.mjs';

// Measures a finished film against its sound handoff. It never listens and never claims a listening review.
const RATE = 48000;
const STEP = 16;            // coarse search works on averages of 16 samples
const SEARCH = RATE;        // +-1 s
const WINDOW = RATE;        // 1 s pieces for the "same sound" test
export const MATCH_LIMIT = 0.8;      // every 1 s piece must correlate at least this well
const SILENT = 0.003 * 32768;        // about -50 dBFS
const QUIET = 0.03;                  // pieces 30 dB under the loudest one are not judged
const ONSET_FRACTION = 0.05;
const LEAD_SECONDS = 0.5;
const OTHER_SOUND = 'the film does not hold this mix: join picture and sound again';
const HELP = 'film-sync.mjs --project <folder> --film <film.mp4> [--timeline media/timeline.json] [--manifest media/audio-manifest.json] [--out media/specs/mux-sync.json] [--ffmpeg <path>] [--target-lufs -16] [--max-true-peak -1] [--json]. Paths are inside the project. Exit 0 ok, 1 check failed, 2 wrong call or missing input. It does not listen.';

class InputError extends Error {}
const round = value => Math.round(value * 1000) / 1000 + 0;

const decodeArgs = file => ['-v', 'error', '-nostdin', '-i', file, '-map', '0:a:0', '-vn', '-af', 'aresample=async=1:first_pts=0', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'];

function decodePcm(ffmpeg, file) {
  const run = spawnSync(ffmpeg, decodeArgs(file), { windowsHide: true, shell: false, maxBuffer: 512 * 1024 * 1024, timeout: 600000 });
  if (run.error || run.status !== 0 || !run.stdout.length) throw new InputError('ffmpeg could not read the sound of a media file.');
  const bytes = new Uint8Array(run.stdout.subarray(0, run.stdout.length - (run.stdout.length % 2)));
  return new Int16Array(bytes.buffer);
}

/** Reads the picture facts from the text `ffmpeg -i` prints. */
export function parseProbe(text) {
  const video = /Stream #[^\n]*?Video:([^\n]*)/.exec(text)?.[1] ?? '';
  const format = /, ((?:yuv|yuvj|rgb|bgr|gbr|gray|nv)[a-z0-9]*)(\([^)]*\))?/.exec(video);
  const size = /, (\d{2,5})x(\d{2,5})[ ,]/.exec(`${video} `);
  return {
    pixelFormat: format?.[1],
    colorRange: /[(\s](tv|pc)[,)]/.exec(format?.[2] ?? '')?.[1],
    width: size ? Number(size[1]) : undefined,
    height: size ? Number(size[2]) : undefined,
    fps: Number(/, ([\d.]+) fps/.exec(video)?.[1]) || undefined,
    hasAudio: /Stream #[^\n]*?Audio:/.test(text),
  };
}

function probeFilm(ffmpeg, file) {
  const run = spawnSync(ffmpeg, ['-hide_banner', '-nostdin', '-i', file], { encoding: 'utf8', windowsHide: true, shell: false, timeout: 60000 });
  const facts = parseProbe(run.stderr ?? '');
  if (run.error || !facts.pixelFormat) throw new InputError('ffmpeg could not read the picture of the film.');
  return facts;
}

function decimate(pcm) {
  const out = new Float64Array(Math.floor(pcm.length / STEP));
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let j = 0; j < STEP; j++) sum += pcm[i * STEP + j];
    out[i] = sum / STEP;
  }
  return out;
}

function loudestStart(signal, size) {
  if (signal.length <= size) return 0;
  const block = Math.max(1, Math.floor(size / 20));
  const energy = [];
  for (let start = 0; start + block <= signal.length; start += block) {
    let sum = 0;
    for (let i = start; i < start + block; i++) sum += signal[i] * signal[i];
    energy.push(sum);
  }
  const count = Math.floor(size / block);
  let best = 0, bestSum = -1, sum = 0;
  for (let i = 0; i < energy.length; i++) {
    sum += energy[i];
    if (i >= count) sum -= energy[i - count];
    if (i >= count - 1 && sum > bestSum) { bestSum = sum; best = (i - count + 1) * block; }
  }
  return best;
}

/** Best lag of `film` behind `master` in [from, to], judged on one window of the master. */
function searchLag(master, film, start, size, from, to) {
  const end = Math.min(master.length, start + size);
  let best = 0, bestScore = -Infinity;
  for (let lag = from; lag <= to; lag++) {
    let dot = 0, power = 0;
    for (let i = Math.max(start, -lag), stop = Math.min(end, film.length - lag); i < stop; i++) {
      const value = film[i + lag];
      dot += master[i] * value;
      power += value * value;
    }
    const score = power ? dot / Math.sqrt(power) : 0;
    // Repeating sound gives equal peaks: keep the one nearest to zero.
    if (score > bestScore * (1 + 1e-6) || (score >= bestScore && Math.abs(lag) < Math.abs(best))) { bestScore = score; best = lag; }
  }
  return best;
}

function soundingSeconds(pcm, from) {
  const block = RATE / 100;
  let count = 0;
  for (let start = Math.max(0, from); start < pcm.length; start += block) {
    const end = Math.min(pcm.length, start + block);
    let sum = 0;
    for (let i = start; i < end; i++) sum += pcm[i] * pcm[i];
    if (Math.sqrt(sum / (end - start)) > SILENT) count += end - start;
  }
  return count / RATE;
}

/** Lag (positive: the film is late) and how well the film holds the master sound. */
export function compareSound(master, film) {
  const small = decimate(master), smallFilm = decimate(film);
  const size = 20 * RATE / STEP;
  const coarse = searchLag(small, smallFilm, loudestStart(small, size), size, -SEARCH / STEP, SEARCH / STEP) * STEP;
  const near = 4 * RATE;
  const lag = searchLag(master, film, loudestStart(master, near), near, coarse - 3 * STEP, coarse + 3 * STEP);

  const end = Math.min(master.length, film.length - lag);
  const pieces = [];
  for (let start = Math.max(0, -lag); start < end; start += WINDOW / 2) {
    const stop = Math.min(end, start + WINDOW);
    if (stop - start < RATE / 10) break;
    let mm = 0, ff = 0, mf = 0;
    for (let i = start; i < stop; i++) {
      const a = master[i], b = film[i + lag];
      mm += a * a; ff += b * b; mf += a * b;
    }
    pieces.push({ start, master: Math.sqrt(mm / (stop - start)), film: Math.sqrt(ff / (stop - start)), r: mm && ff ? mf / Math.sqrt(mm * ff) : 0 });
  }
  const floor = Math.max(SILENT, QUIET * pieces.reduce((top, piece) => Math.max(top, piece.master), 0));
  const judged = pieces.filter(piece => piece.master > floor || piece.film > floor);
  const worst = judged.reduce((low, piece) => (!low || piece.r < low.r ? piece : low), null);
  return {
    lag,
    correlation: worst ? worst.r : 0,
    worstSecond: worst ? worst.start / RATE : 0,
    missingSeconds: soundingSeconds(master, film.length - lag),
    extraSeconds: soundingSeconds(film, master.length + lag),
  };
}

/** First sample above a fraction of the window peak; null when the window is silent. */
function onsetSample(pcm, from, to) {
  const end = Math.min(pcm.length, to);
  let peak = 0;
  for (let i = from; i < end; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  if (peak <= SILENT) return null;
  for (let i = from; i < end; i++) if (Math.abs(pcm[i]) > peak * ONSET_FRACTION) return i;
  return null;
}

async function insideProject(root, file, label) {
  if (!safeRelativePath(file)) throw new InputError(`${label} must be a path inside the project.`);
  const absolute = path.resolve(root, file.replaceAll('\\', '/'));
  let real;
  try { real = await realpath(absolute); if (!(await stat(real)).isFile()) throw new Error(); }
  catch { throw new InputError(`${label} is missing: ${file}`); }
  if (!contained(root, real)) throw new InputError(`${label} must be a path inside the project.`);
  return real;
}

async function outputPath(root, file, taken) {
  if (!safeRelativePath(file) || !/\.json$/i.test(file)) throw new InputError('--out must be a .json path inside the project.');
  const absolute = path.resolve(root, file.replaceAll('\\', '/'));
  let existing = absolute;
  while (!existsSync(existing)) existing = path.dirname(existing);
  if (!contained(root, await realpath(existing))) throw new InputError('--out must be a path inside the project.');
  if (existsSync(absolute) && taken.includes(await realpath(absolute))) throw new InputError('--out must not replace the timeline or the manifest.');
  return absolute;
}

async function sha256(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return `sha256:${hash.digest('hex')}`;
}

async function readJson(root, file, label) {
  const errors = [];
  const value = await readInput(file, 'json', errors, label, root);
  if (errors.length) throw new InputError(`The ${label} (${file}): ${errors[0].message}`);
  return value;
}

function findFfmpeg(root, explicit) {
  const found = resolveFfmpeg({ project: root, explicit });
  // A bare "ffmpeg" is only a PATH guess, so it has to answer first. A wrong --ffmpeg is not replaced.
  const wrongExplicit = explicit && found.source !== 'explicit';
  const usable = found.path && !wrongExplicit
    && (found.exists || spawnSync(found.path, ['-version'], { windowsHide: true, shell: false }).status === 0);
  if (!usable) throw new InputError('ffmpeg was not found. Pass --ffmpeg <path> or set FFMPEG_PATH.');
  return found.path;
}

async function run(options, deps) {
  const errors = [];
  const root = await projectRoot(path.resolve(options['--project'] ?? process.cwd()), errors);
  if (!root) throw new InputError('The project folder does not exist.');
  const names = {
    film: options['--film'].replaceAll('\\', '/'),
    timeline: options['--timeline'] ?? 'media/timeline.json',
    manifest: options['--manifest'] ?? 'media/audio-manifest.json',
    out: options['--out'] ?? 'media/specs/mux-sync.json',
  };
  if (!/\.mp4$/i.test(names.film)) throw new InputError('--film must be an .mp4 file.');
  const filmFile = await insideProject(root, names.film, 'The film');
  const timelineFile = await insideProject(root, names.timeline, 'The timeline');
  const manifestFile = await insideProject(root, names.manifest, 'The manifest');
  const timeline = await readJson(root, names.timeline, 'timeline');
  const timelineErrors = validateTimeline(timeline);
  if (timelineErrors.length) throw new InputError(`The timeline is not valid: ${timelineErrors[0].path}: ${timelineErrors[0].message}`);
  const manifest = await readJson(root, names.manifest, 'manifest');
  const preset = { ...DEFAULT_PRESET };
  for (const [flag, key] of [['--target-lufs', 'integratedLufs'], ['--max-true-peak', 'truePeakDbtp']]) if (options[flag] !== undefined) preset[key] = Number(options[flag]);
  if (!Object.values(preset).every(Number.isFinite)) throw new InputError('--target-lufs and --max-true-peak are numbers.');
  // Loudness problems are reported by the check at the end; a broken manifest stops here.
  const broken = validateAudioManifest(timeline, manifest).find(error => !['audio.loudness', 'audio.truePeak'].includes(error.code));
  if (broken) throw new InputError(`The manifest is not valid: ${broken.path}: ${broken.message}`);
  const outFile = await outputPath(root, names.out, [filmFile, timelineFile, manifestFile]);
  const masterFile = await insideProject(root, manifest.master, 'The master WAV');
  const stemFiles = new Map();
  for (const cue of manifest.cues) if (!stemFiles.has(cue.path)) stemFiles.set(cue.path, await insideProject(root, cue.path, 'A stem'));

  const ffmpeg = deps.decode && deps.probe ? options['--ffmpeg'] ?? 'ffmpeg' : findFfmpeg(root, options['--ffmpeg']);
  const decode = deps.decode ?? decodePcm;
  const picture = await (deps.probe ?? probeFilm)(ffmpeg, filmFile);
  const problems = [], notes = [];
  const fps = timeline.fps;
  if (picture.width !== timeline.width || picture.height !== timeline.height) problems.push(`the film is ${picture.width}x${picture.height}, the timeline says ${timeline.width}x${timeline.height}`);
  if (!(Math.abs(picture.fps - fps) < 0.01)) problems.push(`the film runs at ${picture.fps} frames per second, the timeline says ${fps}`);

  let lag = null, correlation = 0;
  if (picture.hasAudio) {
    const master = await decode(ffmpeg, masterFile);
    const film = await decode(ffmpeg, filmFile);
    const match = compareSound(master, film);
    correlation = match.correlation;
    if (match.missingSeconds > 0.1 && match.correlation >= MATCH_LIMIT) {
      problems.push(`the film's sound ends ${round(match.missingSeconds)} s too early: join picture and sound again`);
    } else if (match.correlation < MATCH_LIMIT || match.extraSeconds > 0.1 || match.missingSeconds > 0.1) {
      problems.push(OTHER_SOUND);
      notes.push(match.correlation < MATCH_LIMIT
        ? `weakest match ${round(match.correlation)} at second ${match.worstSecond} (needed: ${MATCH_LIMIT})`
        : `the film and the mix have different lengths of sound`);
    } else {
      lag = match.lag;
      notes.push(`sound matches the mix (weakest second ${round(correlation)}); the film is ${round(lag * fps / RATE)} frames late`);
    }
  } else problems.push(`${OTHER_SOUND} (the film has no sound)`);

  const cueOffsets = [];
  const gated = timeline.cues.filter(cue => cue.kind !== 'music').sort((a, b) => a.startFrame - b.startFrame);
  if (lag !== null) {
    const stems = new Map();
    const pathOf = id => manifest.cues.find(cue => cue.id === id).path;
    for (const cue of gated) {
      const name = pathOf(cue.id);
      if (!stems.has(name)) stems.set(name, await decode(ffmpeg, stemFiles.get(name)));
      const start = Math.round(cue.startFrame * RATE / fps), end = Math.round(cue.endFrame * RATE / fps);
      const previousEnd = timeline.cues.filter(other => other !== cue && other.startFrame < cue.startFrame && pathOf(other.id) === name)
        .reduce((last, other) => Math.max(last, Math.round(other.endFrame * RATE / fps)), 0);
      const from = Math.max(0, start - LEAD_SECONDS * RATE, Math.min(previousEnd, start));
      const onset = onsetSample(stems.get(name), from, end);
      const label = `${cue.kind === 'vo' ? 'voice line' : 'sound effect'} ${cue.id}`;
      if (onset === null) { problems.push(`${label}: no sound in its stem`); continue; }
      const frame = Math.max(0, round((onset + lag) * fps / RATE));
      const offset = round(frame - cue.startFrame);
      cueOffsets.push({ cueId: cue.id, kind: cue.kind, targetFrame: cue.startFrame, measuredOnsetFrame: frame,
        measuredOnsetMs: round(frame * 1000 / fps), signedOffsetFrames: offset, signedOffsetMs: round(offset * 1000 / fps) });
      const words = `${label}: ${Math.abs(round(offset))} frames ${offset < 0 ? 'early' : 'late'}`;
      notes.push(words);
      if (Math.abs(offset) > 1) problems.push(words);
    }
  }

  const videoSha256 = await sha256(filmFile);
  let review = { listeningReview: 'unverified', perceivedSyncReview: 'unverified' };
  if (existsSync(outFile)) {
    const old = await readInput(names.out, 'json', [], 'sync', root);
    if (old?.videoSha256 === videoSha256) {
      for (const key of Object.keys(review)) if (['accepted', 'rejected'].includes(old[key])) review[key] = old[key];
    }
  }
  const sync = {
    schemaVersion: 1, timelineRevision: timeline.revision, timelineFingerprint: timelineFingerprint(timeline),
    videoPath: names.film, videoSha256, masterPath: manifest.master.replaceAll('\\', '/'), masterSha256: await sha256(masterFile),
    method: lag === null
      ? `decoded film audio did not match the master WAV (normalised cross-correlation per 1 s piece, limit ${MATCH_LIMIT}); no lag or onset was measured`
      : `decoded film audio correlated with the master WAV (48000 Hz mono, normalised cross-correlation, weakest 1 s piece ${round(correlation)}). Cue onsets measured in the aligned stems, not in the mix: first sample above ${ONSET_FRACTION} of the window peak, plus the film lag. No listening.`,
    command: `film-sync.mjs --film "${names.film}" --timeline "${names.timeline}" --manifest "${names.manifest}"; decode: ffmpeg ${decodeArgs('<file>').join(' ')}`,
    pixelFormat: picture.pixelFormat, ...(picture.colorRange ? { colorRange: picture.colorRange } : {}),
    ...(lag === null ? {} : { muxLagMs: round(lag * 1000 / RATE) }),
    toleranceFrames: 1, cueOffsets, ...review,
  };
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, `${JSON.stringify(sync, null, 2)}\n`);

  const errorsFound = validateMuxSyncReview(timeline, manifest, sync, preset);
  // The plain lines above already say what is wrong with sound and cues.
  const explained = problems.length ? ['sync.muxLag', 'sync.cueDrift', 'sync.cueCoverage'] : [];
  for (const error of errorsFound) if (!explained.includes(error.code)) problems.push(error.message);
  return { ok: !problems.length && !errorsFound.length, problems, notes, out: names.out, sync, errors: errorsFound };
}

export async function main(args, deps = {}) {
  const log = deps.log ?? (line => console.log(line));
  const json = args.includes('--json');
  try {
    if (args.includes('--help')) { log(HELP); return 0; }
    const errors = [];
    const options = parseFlags(args.filter(arg => arg !== '--json'), ['--project', '--film', '--timeline', '--manifest', '--out', '--ffmpeg', '--target-lufs', '--max-true-peak'], errors);
    if (errors.length || !options['--film']) throw new InputError('Wrong call. Give --film and see --help.');
    const report = await run(options, deps);
    if (json) log(JSON.stringify({ schemaVersion: 1, ...report }));
    else {
      log(`Checked ${report.sync.videoPath} against ${report.sync.masterPath}. Nobody listened.`);
      for (const note of report.notes) log(note);
      log(`Written: ${report.out}`);
      log(report.ok ? 'OK' : 'PROBLEMS:');
      for (const problem of report.problems) log(`- ${problem}`);
    }
    return report.ok ? 0 : 1;
  } catch (error) {
    const message = error instanceof InputError ? error.message : 'The check could not run. See --help.';
    log(json ? JSON.stringify({ schemaVersion: 1, ok: false, problems: [message] }) : message);
    return 2;
  }
}

let isEntry = false;
try { isEntry = Boolean(process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href); }
catch { /* An import with no file entry point must not run the CLI. */ }
if (isEntry) process.exitCode = await main(process.argv.slice(2));
