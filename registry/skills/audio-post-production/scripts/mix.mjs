import { writeFile, mkdir, realpath, lstat, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { DEFAULT_PRESET, contained, projectRoot, readInput, safeRelativePath, timelineFingerprint,
  validateAudioManifest, validateMediaFiles, validatePreferences, validatePreset, validateTimeline } from '../../audiovisual-review/scripts/review.mjs';

const RATE = 48000;
// loudnorm keeps one even gain only when its range limit is at or above the measured range (FFmpeg allows 1..50).
const MIN_RANGE_LIMIT = 11, MAX_RANGE_LIMIT = 50;
// Peaks up to this much over the ceiling are limited without asking. A starting value, not a finding (2026-12-19).
const AUTO_PEAK_LIMITING_DB = 5, MAX_PEAK_LIMITING_DB = 9, LIMITER_MARGIN_DB = 0.3;
function finite(n, label) { if (!Number.isFinite(n)) throw new Error(`${label} must be finite`); return n; }
function requireValid(errors) {
  if (!errors.length) return;
  const error = new Error(errors.map(issue => `${issue.code} at ${issue.path}: ${issue.message}`).join('\n'));
  error.code = 'MEDIA_CONTRACT_INVALID';
  error.errors = errors;
  throw error;
}
function localFile(file) {
  if (!safeRelativePath(file)) throw new Error('audio paths must be nonprivate project-relative paths');
  return file.replaceAll('\\', '/');
}
export function validateMix(timeline, mix) {
  requireValid(validateTimeline(timeline));
  if (!mix || typeof mix !== 'object' || Array.isArray(mix)) throw new Error('supply a mix object');
  if (Object.keys(mix).some(key => !['timelineRevision', 'timelineFingerprint', 'tracks', 'targetLufs', 'truePeakDbtp', 'approvedPeakLimitingDb'].includes(key))) throw new Error('unexpected mix fields');
  if (mix.timelineRevision !== timeline.revision) throw new Error('timeline revision mismatch');
  if (mix.timelineFingerprint !== timelineFingerprint(timeline)) throw new Error('timeline fingerprint missing or mismatch; review the approved timeline and bind the mix to its current canonical fingerprint');
  const limiting = mix.approvedPeakLimitingDb;
  if (limiting !== undefined && !(Number.isFinite(limiting) && limiting >= AUTO_PEAK_LIMITING_DB && limiting <= MAX_PEAK_LIMITING_DB)) throw new Error(`approvedPeakLimitingDb must be a number from ${AUTO_PEAK_LIMITING_DB} to ${MAX_PEAK_LIMITING_DB}; set it only after the lead approved it for this mix`);
  if (!Array.isArray(mix.tracks) || mix.tracks.length < 1 || mix.tracks.length > 64) throw new Error('supply 1 to 64 audio tracks');
  const ids = new Set();
  for (const track of mix.tracks) {
    if (!track || typeof track !== 'object' || Array.isArray(track)) throw new Error('supply track objects');
    if (Object.keys(track).some(key => !['id', 'kind', 'path', 'startFrame', 'endFrame', 'gainDb', 'trimStartSeconds', 'provenance'].includes(key))) throw new Error('unexpected track fields');
    if (ids.has(track.id)) throw new Error('duplicate cue id');
    ids.add(track.id);
    if (!['vo','music','sfx'].includes(track.kind)) throw new Error('unknown track kind');
    localFile(track.path);
    if (!Number.isInteger(track.startFrame) || !Number.isInteger(track.endFrame) || track.startFrame < 0 || track.endFrame <= track.startFrame || track.endFrame > timeline.totalFrames) throw new Error('invalid cue range');
    const cue = timeline.cues.find(c => c.id === track.id);
    if (!cue || cue.kind !== track.kind || cue.startFrame !== track.startFrame || cue.endFrame !== track.endFrame) throw new Error('track must match approved timeline cue');
    const gain = track.gainDb === undefined ? 0 : track.gainDb, trim = track.trimStartSeconds === undefined ? 0 : track.trimStartSeconds;
    if (finite(gain, 'gain') > 12 || gain < -96 || finite(trim,'trim') < 0) throw new Error('invalid trim or gain');
    if (typeof track.provenance !== 'string' || !track.provenance.trim() || track.provenance.length > 10000) throw new Error('every source requires nonempty provenance text');
  }
  if (timeline.cues.some(cue => !ids.has(cue.id))) throw new Error('mix is missing an approved cue; supply every approved cue exactly once');
}
export function buildStemFilter(track, fps, totalSamples) {
  const start = Math.round((track.trimStartSeconds ?? 0) * RATE);
  const delay = Math.round(track.startFrame * RATE / fps);
  const duration = Math.round(track.endFrame * RATE / fps) - delay;
  return `aresample=${RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=start_sample=${start}:end_sample=${start + duration},asetpts=PTS-STARTPTS,volume=${track.gainDb ?? 0}dB,adelay=${delay}S:all=1,apad=whole_len=${totalSamples},atrim=end_sample=${totalSamples}`;
}
export function parseLoudness(stderr) {
  const candidates = stderr.match(/\{[^{}]*"input_i"[^{}]*\}/g);
  if (!candidates?.length) throw new Error('finite loudness measurement unavailable');
  const value = JSON.parse(candidates.at(-1));
  return { integratedLufs: finite(Number(value.input_i),'integrated loudness'), truePeakDbtp: finite(Number(value.input_tp),'true peak'), loudnessRange: finite(Number(value.input_lra),'loudness range'), threshold: finite(Number(value.input_thresh),'threshold'), offset: finite(Number(value.target_offset),'offset') };
}
function loudnorm(target, peak, rangeLimit) { return `loudnorm=I=${target}:TP=${peak}:LRA=${rangeLimit}`; }
// Measuring has no limit to respect: the measured input values are the same with every LRA.
function measuringFilter(target, peak) { return `${loudnorm(target, peak, MAX_RANGE_LIMIT)}:print_format=json`; }
export function masteringFilter(measured, target = -16, peak = -1) {
  for (const value of [target,peak,...Object.values(measured)]) finite(value,'mastering parameter');
  requireSupportedPreset({ integratedLufs: target, toleranceLu: DEFAULT_PRESET.toleranceLu, truePeakDbtp: peak });
  const range = measured.loudnessRange;
  // FFmpeg reads a measured range of 0 as "not measured" and then changes the volume of a perfectly steady sound.
  return `${loudnorm(target, peak, Math.min(MAX_RANGE_LIMIT, Math.max(MIN_RANGE_LIMIT, range)))}:measured_I=${measured.integratedLufs}:measured_TP=${measured.truePeakDbtp}:measured_LRA=${range || 0.01}:measured_thresh=${measured.threshold}:offset=${measured.offset}:linear=true:print_format=json`;
}
const tenth = value => Math.round(value * 10) / 10, hundredth = value => Math.round(value * 100) / 100;
const signed = value => `${tenth(value) >= 0 ? '+' : ''}${tenth(value)} dB`;
// The limiter works on samples at 192 kHz, a little below the ceiling, so that the true peak stays under it.
function limitingFilter(gain, peak) {
  return `volume=${hundredth(gain)}dB,aresample=${RATE * 4},alimiter=limit=${hundredth(peak - LIMITER_MARGIN_DB)}dB:level=disabled:latency=1,aresample=${RATE}`;
}
// One even gain for the whole piece: alone when the peaks leave room for it, with the peaks limited when they are
// only a little too high, and otherwise not at all. FFmpeg's own answer would be to change the volume over time.
function masteringPlan(measured, target, peak, approvedLimiting) {
  const gain = target - measured.integratedLufs, over = measured.truePeakDbtp + gain - peak;
  const allowed = approvedLimiting ?? AUTO_PEAK_LIMITING_DB;
  if (over <= 0) return { filter: masteringFilter(measured, target, peak), limited: false, policy: `${signed(gain)}, with no limiting` };
  if (over <= allowed + 1e-9) return { filter: limitingFilter(gain, peak), limited: true, over: hundredth(over),
    policy: `${signed(gain)}, then peaks limited: the highest peak was ${hundredth(over)} dB over the ${peak} dBTP ceiling${approvedLimiting === undefined ? '' : ` (approved up to ${approvedLimiting} dB)`}` };
  const needed = Math.ceil(over * 10 - 1e-6) / 10;
  const choices = [`a lower loudness target (at most ${Math.floor((target - over) * 10 + 1e-6) / 10} LUFS fits without limiting)`,
    `limiting the highest peaks of a source, so that the pre-master stays at or under ${Math.floor((peak - gain) * 10 + 1e-6) / 10} dBTP (aim a little lower: limiting also lowers the loudness)`];
  if (needed <= MAX_PEAK_LIMITING_DB) choices.push(`"approvedPeakLimitingDb": ${needed} in this mix file, which limits the peaks of the finished mix by that much`);
  return stopMastering(`the mix needs ${signed(gain)} to reach ${target} LUFS, and its true peak would then be ${tenth(peak + over)} dBTP, ${hundredth(over)} dB over the limit of ${peak} dBTP; the helper limits up to ${allowed} dB`, choices);
}
function stopMastering(reason, choices) {
  refuse('an even gain is not possible, and FFmpeg would change the volume over time', reason, choices);
}
function refuse(problem, reason, choices) {
  throw new Error(`Mastering stopped: ${problem}. Reason: ${reason}. Choices: ${choices.join(', or ')}. Each changes the approved sound or a saved preference, so the lead has to approve it. Then mix into a new output folder. No master was kept; the stems and premaster.wav are kept.`);
}
// A limiter also takes loudness away. Pushing the gain up again would only limit more.
function requireLoudEnough(plan, master, preset) {
  if (!plan.limited || Math.abs(master.integratedLufs - preset.integratedLufs) <= preset.toleranceLu) return;
  refuse('limiting the peaks made the master too quiet', `it measures ${master.integratedLufs} LUFS and the target is ${preset.integratedLufs} LUFS, within ${preset.toleranceLu} LU; the highest peak was ${plan.over} dB over the ceiling`,
    ['a lower loudness target', 'limiting the highest peaks in a new edited copy of the source, so that the gain is measured again']);
}
// loudnorm says only in its log whether it kept the gain even.
function requireEvenGain(stderr, measured) {
  if (/"normalization_type"\s*:\s*"linear"/.test(stderr)) return;
  if (measured.loudnessRange > MAX_RANGE_LIMIT) stopMastering(`the loudness range of ${measured.loudnessRange} LU is above the ${MAX_RANGE_LIMIT} LU that FFmpeg can keep`, ['raising the quietest parts or lowering the loudest parts of a source']);
  stopMastering('FFmpeg did not report an even gain and gave no reason', ['another suitable local FFmpeg']);
}
function requireSupportedPreset(preset) {
  requireValid(validatePreset(preset));
  if (preset.truePeakDbtp < -9) throw new Error('Local FFmpeg loudnorm supports true peak -9..0 dBTP; this valid shared preset needs another approved processor or an explicitly revised project preset.');
}
function ffmpeg(args, binary, run) {
  const result = run(binary, ['-hide_banner','-nostdin',...args], { encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024 });
  if (result.error || result.status !== 0) throw new Error(`FFmpeg failed (${result.error?.code ?? result.status}); select a suitable local FFmpeg with amix normalize and loudnorm support, and check the approved inputs.`);
  return `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
}
function preflightFFmpeg(binary, run) {
  const amix = ffmpeg(['-h', 'filter=amix'], binary, run);
  if (!/\bnormalize\s+<boolean>/.test(amix)) throw new Error('FFmpeg amix normalize support is required to preserve relative gains; select a suitable modern local FFmpeg executable.');
  const loudnorm = ffmpeg(['-h', 'filter=loudnorm'], binary, run);
  if (!/\bI\s+<double>[^\n]*from -70 to -5/.test(loudnorm) || !/\bTP\s+<double>[^\n]*from -9 to 0/.test(loudnorm)) throw new Error('FFmpeg loudnorm I -70..-5 / TP -9..0 support is required; select a suitable modern local FFmpeg executable.');
}
function requireLimiter(binary, run) {
  if (!/\blatency\s+<boolean>/.test(ffmpeg(['-h', 'filter=alimiter'], binary, run))) throw new Error('FFmpeg alimiter latency support is required to limit peaks without moving the sound; select a suitable modern local FFmpeg executable.');
}
async function sourceFile(root, relative) {
  const resolved = await realpath(path.resolve(root, localFile(relative)));
  if (!contained(root, resolved)) throw new Error('audio path resolves outside project');
  if (!(await stat(resolved)).isFile()) throw new Error('audio input must be a regular file');
  return resolved;
}
async function selectedPreset(root, timeline, mix) {
  let preferences;
  try { await lstat(path.join(root, 'media/project.json')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; else return standalonePreset(mix); }
  const errors = [];
  preferences = await readInput('media/project.json', 'json', errors, 'preferences', root);
  if (!errors.length) errors.push(...validatePreferences(preferences));
  requireValid(errors);
  for (const key of ['fps', 'width', 'height']) {
    if (preferences.output[key] !== timeline[key]) throw new Error(`preferences output ${key} differs from the approved timeline; reconcile the recorded choices before mixing`);
  }
  const approved = preferences.output.loudness;
  const preset = { ...approved, truePeakDbtp: mix.truePeakDbtp === undefined ? approved.truePeakDbtp : mix.truePeakDbtp };
  if ((mix.targetLufs !== undefined && mix.targetLufs !== approved.integratedLufs) || preset.truePeakDbtp > approved.truePeakDbtp) throw new Error('mix loudness override conflicts with saved project preferences; obtain an explicit preference change');
  requireSupportedPreset(preset);
  return preset;
}
function standalonePreset(mix) {
  const preset = { ...DEFAULT_PRESET,
    integratedLufs: mix.targetLufs === undefined ? DEFAULT_PRESET.integratedLufs : mix.targetLufs,
    truePeakDbtp: mix.truePeakDbtp === undefined ? DEFAULT_PRESET.truePeakDbtp : mix.truePeakDbtp };
  requireSupportedPreset(preset);
  return preset;
}
async function newDestination(root, outputFolder) {
  const destination = path.resolve(root, localFile(outputFolder));
  try { await lstat(destination); throw new Error('output folder already exists; select a new revision folder'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  // Check the nearest existing ancestor before mkdir, including nested output
  // paths beneath junctions. Invalid paths must not create directories outside root.
  let parent = path.dirname(destination);
  for (;;) {
    try {
      await lstat(parent);
      const resolved = await realpath(parent);
      if (!contained(root, resolved)) throw new Error('output parent resolves outside project');
      if (!(await stat(resolved)).isDirectory()) throw new Error('output parent must be a directory');
      return destination;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    parent = path.dirname(parent);
  }
}
export async function renderMix(project, timeline, mix, outputFolder = 'media/audio-final', binary = 'ffmpeg', { run = spawnSync } = {}) {
  validateMix(timeline,mix);
  const errors = [], root = await projectRoot(project, errors);
  requireValid(errors);
  const preset = await selectedPreset(root, timeline, mix);
  const destination = await newDestination(root, outputFolder);
  const inputs = await Promise.all(mix.tracks.map(t => sourceFile(root,t.path)));
  preflightFFmpeg(binary, run);
  await mkdir(path.dirname(destination),{recursive:true});
  const parent = await realpath(path.dirname(destination));
  if (!contained(root, parent)) throw new Error('output parent resolves outside project');
  await mkdir(destination);
  const samples = Math.round(timeline.totalFrames * RATE / timeline.fps);
  const stems = [];
  for (let i=0;i<mix.tracks.length;i++) {
    const track=mix.tracks[i], file=path.join(destination,`cue-${i + 1}-${track.id}.wav`);
    ffmpeg(['-i',inputs[i],'-af',buildStemFilter(track,timeline.fps,samples),'-ar',String(RATE),'-ac','2','-c:a','pcm_s24le','-n',file],binary,run);
    stems.push({id:track.id,kind:track.kind,path:path.relative(root,file).replaceAll('\\','/')});
  }
  const premaster=path.join(destination,'premaster.wav');
  const args=stems.flatMap(stem=>['-i',path.resolve(root,stem.path)]);
  const labels=stems.map((_,i)=>`[${i}:a]`).join('');
  ffmpeg([...args,'-filter_complex',`${labels}amix=inputs=${stems.length}:normalize=0:dropout_transition=0[mix]`,'-map','[mix]','-ar',String(RATE),'-ac','2','-c:a','pcm_f32le','-n',premaster],binary,run);
  const target=preset.integratedLufs, peak=preset.truePeakDbtp;
  const measured=parseLoudness(ffmpeg(['-i',premaster,'-af',measuringFilter(target,peak),'-f','null','-'],binary,run));
  const master=path.join(destination,'master.wav');
  const plan=masteringPlan(measured,target,peak,mix.approvedPeakLimitingDb);
  if (plan.limited) requireLimiter(binary,run);
  const masteringLog=ffmpeg(['-i',premaster,'-af',plan.filter,'-ar',String(RATE),'-ac','2','-c:a','pcm_s24le','-n',master],binary,run);
  let measurements;
  try {
    if (!plan.limited) requireEvenGain(masteringLog,measured);
    measurements={scope:'master',...parseLoudness(ffmpeg(['-i',master,'-af',measuringFilter(target,peak),'-f','null','-'],binary,run))};
    requireLoudEnough(plan,measurements,preset);
  } catch (error) { await rm(master,{force:true}); throw error; }
  const manifest={schemaVersion:1,timelineRevision:timeline.revision,timelineFingerprint:timelineFingerprint(timeline),fps:timeline.fps,totalFrames:timeline.totalFrames,sampleRate:RATE,channels:2,master:path.relative(root,master).replaceAll('\\','/'),stems,cues:mix.tracks.map(t=>({id:t.id,path:stems.find(s=>s.id===t.id).path,startFrame:t.startFrame,endFrame:t.endFrame})),measurements,provenance:mix.tracks.map(t=>({cueId:t.id,source:t.path,evidence:t.provenance})),review:{numerical:true,listening:'unverified',muxedAudio:'unverified'},stemPolicy:`Full-duration aligned pre-master cue stems retain relative mix gains; the master is their sum with one even gain of ${plan.policy}. No independent stem loudness normalization.`};
  requireValid(validateAudioManifest(timeline, manifest, preset));
  requireValid(await validateMediaFiles(root, manifest));
  await writeFile(path.join(destination,'audio-manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  return manifest;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [project,timelineFile,mixFile,output,binary] = process.argv.slice(2);
  if (!project || project==='--help' || !timelineFile || !mixFile) console.log('Usage: node mix.mjs <absolute-project-root> <relative-timeline.json> <relative-mix.json> [new-relative-output-folder] [ffmpeg-executable]\nOffline alignment, pre-master cue stems, stereo48k WAV master and validated manifest. Honors media/project.json and never rewrites preferences, source or output revisions. Select a modern local FFmpeg with amix normalize and loudnorm support.');
  else try {
    const errors=[], root=await projectRoot(project,errors); requireValid(errors);
    localFile(timelineFile); localFile(mixFile);
    const timeline=await readInput(timelineFile.replaceAll('\\','/'),'json',errors,'timeline',root);
    const mix=await readInput(mixFile.replaceAll('\\','/'),'json',errors,'mix',root); requireValid(errors);
    const manifest=await renderMix(root,timeline,mix,output,binary);
    console.log(JSON.stringify({master:manifest.master,stemPolicy:manifest.stemPolicy,review:manifest.review}));
  }
  catch(error){console.error(error.message);process.exitCode=1;}
}
