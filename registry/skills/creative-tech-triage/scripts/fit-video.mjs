/**
 * Video fit for stable-diffusion.cpp (largest component) and ComfyUI (the LTX-2.5 entry's VRAM and offload thresholds).
 * Node 20+, built-ins only, ESM. Nothing here reads a file, runs a process or touches the network.
 *
 * Video does not fit the image rule (all files loaded together): the text encoder, the sampler and the VAE decode run one after
 * another and stable-diffusion.cpp keeps idle parts in system memory (`--offload-to-cpu`, always on; `--vae-tiling` below 16 GB of
 * card memory). The card holds the largest staged part (including the estimated or recorded converted encoder) x 1.25 plus an
 * activation allowance that depends on the clip. The allowance table is a HEURISTIC taken from the research estimate, to be tuned by
 * smoke tests; its one measured point is a single claimed run (Wan 2.1 1.3B Q4, 832x480, 65 frames, 7.1 GiB peak).
 *
 *   card (cuda, rocm, vulkan): largest x 1.25 + allowance <= card memory, and sum x 1.1 + 4 GiB <= system memory.
 *   Apple silicon:             largest x 1.25 + allowance <= 65% of unified memory, and sum <= memory - 4 GiB; slow with this runtime.
 *   a processor alone:         never tried; the class "too slow for generated video" (the reason `too-slow`).
 */
import {
  ALLOWED_OWNERS, GIB, GPU_BACKENDS, HEX40, buildBytes, deviceOptions, isCount, isObject, isText, isValidDate, newFileBytes, orderedPackages, packageBytes, safeRelative,
} from './lib.mjs';

/** The reason a machine without a graphics card or Apple silicon gets (kept free of spaces so it reads in any list). */
export const TOO_SLOW_REASON = 'too-slow';
/** O1: option A for such a machine is this one line. */
export const TOO_SLOW_LINE = 'Not suitable on this computer: it is too slow for generated video without a graphics card or Apple silicon.';

/** The reason a machine with a dedicated card but no usable backend for the runtime gets. */
export const NO_BACKEND_REASON = 'no-backend';
/** O1: option A for such a machine is this one line (the backends checked fill the brackets). */
export const noBackendLine = machine => 'Not suitable on this computer: the graphics card has no usable driver or backend for stable-diffusion.cpp ('
  + `${(machine.apple ? ['metal'] : [...new Set(machine.gpus.flatMap(g => GPU_BACKENDS[g.vendor] ?? []))]).join(', ')}); generated video is too slow on the processor alone.`;

export const isLtxSdcpp = entry => entry.id === 'video.a.ltx25.sdcpp';

/**
 * Staged size of a locally converted text encoder before (upper estimate) or after (recorded bytes) first conversion.
 * Returns null when the entry does not convert its encoder locally.
 */
export function encoderStagedBytes(entry, pkg, recordedEncoderBytes = null) {
  const conv = entry?.encoderConversion;
  if (!isObject(conv)) return null;
  if (Number.isSafeInteger(recordedEncoderBytes) && recordedEncoderBytes > 0) return recordedEncoderBytes;
  const llm = pkg?.files?.find(f => f.slot === conv.slot);
  return llm ? Math.ceil(llm.bytes * conv.upperEstimateFactor) : null;
}

function stagedFileBytes(entry, pkg, recordedEncoderBytes = null) {
  const convBytes = encoderStagedBytes(entry, pkg, recordedEncoderBytes);
  if (convBytes === null) return pkg.files.map(f => f.bytes);
  return pkg.files.map(f => (f.slot === entry.encoderConversion.slot ? convBytes : f.bytes));
}

/**
 * Pick the package and the clip for one video entry on a machine, with `pickEntry`'s signature and result shape (plus `clip` and
 * `frames`). Devices best first, clips largest first, rungs highest first, free disk checked on the way. `packageId` (optional)
 * limits the choice to one named package, for a fetch that names its package.
 *
 * `jobs` says which clips of the entry are tried: 'all' (default), 'first' (the largest clip of an entry that has more than one) or
 * 'rest' (the smaller clips; an entry with one clip size has only that one, and it counts as a smaller clip). The stack loop asks for
 * 'first' for every entry, then 'rest' (fit-registry.mjs), so the largest clip wins across entries before any smaller clip.
 */
export function pickVideo(machine, runtime, entry, { usedDiskBytes = 0, buildsCounted = new Set(), filesCounted = new Set(), packageId = null, jobs = 'all', recordedEncoderBytes = null } = {}) {
  if (entry.status === 'held') return { verdict: 'no-fit', reason: 'held', notes: [] };
  if (entry.runtime === 'comfyui') return pickComfyVideo(machine, entry, { usedDiskBytes, filesCounted, packageId });
  if (!Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  // The machine is classified first (review 3): no graphics device option, with or without a runtime build, is one machine-level
  // reason, never a per-model skip note. A dedicated card or Apple silicon without a usable backend or build: no-backend; the rest: too slow.
  // The LTX guide includes macOS examples. It does not document an AMD LTX configuration.
  const ltx = isLtxSdcpp(entry);
  const supported = ltx && !machine.apple ? machine.gpus.filter(g => g.vendor === 'nvidia' && machine.family !== 'macos') : machine.gpus;
  if (ltx && machine.gpus.length && !supported.length) return { verdict: 'no-fit', reason: 'requires NVIDIA or Apple silicon', notes: [] };
  const options = deviceOptions({ ...machine, gpus: supported }, runtime);
  const fast = options.filter(o => o.device !== 'cpu');
  if (fast.length === 0) return { verdict: 'no-fit', reason: machine.gpus.length > 0 || machine.apple ? NO_BACKEND_REASON : TOO_SLOW_REASON, notes: [] };
  const all = Array.isArray(entry.jobs) ? entry.jobs : [];
  const tried = jobs === 'first' ? (all.length > 1 ? all.slice(0, 1) : [])
    : jobs === 'rest' ? (all.length > 1 ? all.slice(1) : all) : all;
  let diskBlocked = false;
  for (const o of fast) {
    const apple = o.device === 'metal';
    for (const job of tried) {
      for (const pkg of orderedPackages(entry, o.device).filter(p => packageId === null || p.id === packageId)) {
        const staged = stagedFileBytes(entry, pkg, recordedEncoderBytes);
        const needGiB = (Math.max(...staged) / GIB) * 1.25 + job.activationGiB;
        const sumGiB = staged.reduce((a, b) => a + b, 0) / GIB;
        const systemOk = apple ? sumGiB <= machine.memoryGiB - 4 : sumGiB * 1.1 + 4 <= machine.memoryGiB;
        if (needGiB > o.availableGiB || !systemOk) continue;
        const addedBuildBytes = buildsCounted.has(o.build.asset) ? 0 : buildBytes(o.build);
        const addedFileBytes = newFileBytes(pkg, filesCounted);
        const convBytes = encoderStagedBytes(entry, pkg, recordedEncoderBytes) ?? 0;
        const diskNeedBytes = addedFileBytes * 1.2 + convBytes + addedBuildBytes;
        if (Number.isFinite(machine.freeDiskGiB) && (usedDiskBytes + diskNeedBytes) / GIB > machine.freeDiskGiB) { diskBlocked = true; continue; }
        const notes = [];
        if (Number.isFinite(machine.freeMemoryGiB) && machine.freeMemoryGiB < needGiB) notes.push('close other programs first');
        if (!Number.isFinite(machine.freeDiskGiB)) notes.push('free disk unknown');
        return {
          addedFileBytes, verdict: apple ? 'fits-slow' : 'fits-offload', reason: null, pkg, device: o.device, build: o.build, needGiB, availableGiB: o.availableGiB,
          downloadBytes: packageBytes(pkg), buildBytes: addedBuildBytes, diskNeedBytes, notes, clip: job.clip, frames: job.frames, fps: job.fps, ...(job.makerSize === false ? { makerSize: false } : {}),
        };
      }
    }
  }
  return { verdict: 'no-fit', reason: diskBlocked ? 'disk' : 'memory', notes: [] };
}

/** Where a video pick runs, in the words of option A ("... with <model> <where>"). */
export const videoWhere = p => (p.device === 'metal'
  ? `on the Apple graphics chip, slowly with this runtime (${p.clip} per clip: ${p.frames} frames at ${p.fps} fps)`
  : `on the graphics card, idle parts kept in system memory (${p.clip} per clip: ${p.frames} frames at ${p.fps} fps)`);

/** The sentence option A adds when the picked clip size is below the sizes the model's maker supports (`makerSize: false` on the job). */
export const belowMakerSentence = (p, name) => `the clip size ${String(p.clip).split(',')[0]} is smaller than the sizes the maker of ${name} supports, so quality may be lower (unverified)`;

const VIDEO_TASKS = ['text-to-video', 'image-to-video'];

/**
 * Validate the video fields of an option A entry (`fit`, `jobs`, the files of each package); pushes error texts through `bad`.
 * An entry is a video entry when it names `fit` or `jobs` or serves a video need.
 */
export function validateVideoEntry(entry, bad) {
  const ltx = isLtxSdcpp(entry);
  if (ltx || entry.runtime === 'comfyui') validateLtxAccess(entry, bad);
  if (entry.runtime === 'comfyui' || entry.fit === 'comfy-int8') return validateComfyVideo(entry, bad);
  if (ltx && entry.encoderConversion === undefined) bad(`entry ${entry.id}: LTX stable-diffusion.cpp requires an encoderConversion block`);
  const video = entry.fit !== undefined || entry.jobs !== undefined || (Array.isArray(entry.tasks) && entry.tasks.some(t => VIDEO_TASKS.includes(t)));
  if (!video) return;
  if (entry.fit !== 'largest-component') bad(`entry ${entry.id}: fit must be largest-component`);
  if (!Array.isArray(entry.jobs) || entry.jobs.length === 0) bad(`entry ${entry.id}: jobs must be a non-empty list`);
  else {
    for (const job of entry.jobs) {
      if (!isObject(job) || !isText(job.clip)) { bad(`entry ${entry.id}: a job needs a clip`); continue; }
      if (!isCount(job.frames) || job.frames < 1 || (job.frames - 1) % 4 !== 0) bad(`entry ${entry.id}: ${job.clip}: frames must be 4n+1`);
      if (!isCount(job.fps) || job.fps < 1) bad(`entry ${entry.id}: ${job.clip}: fps must be a positive whole number (the maker's sample_fps, passed as --fps)`);
      if (job.makerSize !== undefined && job.makerSize !== false) bad(`entry ${entry.id}: ${job.clip}: makerSize must be false when present`);
      if (typeof job.activationGiB !== 'number' || !Number.isFinite(job.activationGiB) || job.activationGiB <= 0) {
        bad(`entry ${entry.id}: ${job.clip}: activationGiB must be a positive number`);
      }
    }
  }
  if (!Array.isArray(entry.packages)) return;
  const packages = entry.packages.filter(p => isObject(p) && Array.isArray(p.files));
  const count = (pkg, slot) => pkg.files.filter(f => isObject(f) && f.slot === slot).length;
  const twoExperts = packages.some(p => count(p, 'high_noise_diffusion_model') > 0);
  for (const pkg of packages) {
    for (const slot of new Set(pkg.files.filter(f => isObject(f) && f.slot !== undefined).map(f => f.slot))) {
      if (count(pkg, slot) > 1) bad(`entry ${entry.id}: package ${pkg.id} has more than one ${slot} file`);
    }
    if (count(pkg, 'diffusion_model') !== 1) bad(`entry ${entry.id}: package ${pkg.id} needs exactly one diffusion_model file`);
    if (twoExperts) {
      if (count(pkg, 'high_noise_diffusion_model') !== 1) bad(`entry ${entry.id}: package ${pkg.id} needs exactly one high_noise_diffusion_model file`);
    }
    for (const slot of ltx ? ['llm', 'vae', 'audio_vae'] : ['t5xxl', 'vae']) {
      if (count(pkg, slot) === 0) bad(`entry ${entry.id}: package ${pkg.id} needs exactly one ${slot} file`);
    }
    for (const f of pkg.files) {
      if (!isObject(f)) continue;
      const repo = String(f.repo);
      if (ltx && (repo !== 'unsloth/LTX-2.5-GGUF' || f.gated !== false)) {
        bad(`entry ${entry.id}: every file must come from the ungated unsloth/LTX-2.5-GGUF listing`);
      }
      const allowed = repo === entry.maker || (Array.isArray(entry.makers) && entry.makers.includes(repo)) || ALLOWED_OWNERS.includes(repo.split('/')[0]);
      if (!allowed) bad(`D23: the repository ${repo} of entry ${entry.id} is not from the maker or an allowed source`);
      if (!HEX40.test(String(f.revision))) bad(`D23: ${repo} of entry ${entry.id} is not pinned to a 40-character lowercase commit (a branch is never fetched)`);
      if (!/\.(gguf|safetensors)$/.test(String(f.path))) bad(`entry ${entry.id}: ${f.path} must end in .gguf or .safetensors`);
    }
  }
  if (entry.encoderConversion !== undefined) {
    const c = entry.encoderConversion;
    if (!isObject(c) || c.slot !== 'llm' || c.mode !== '-M convert' || c.type !== 'q8_0'
      || !Array.isArray(c.documentedTypes) || !c.documentedTypes.includes(c.type)
      || !safeRelative(c.outputPath) || !String(c.outputPath).endsWith('.gguf')
      || typeof c.upperEstimateFactor !== 'number' || !Number.isFinite(c.upperEstimateFactor) || c.upperEstimateFactor <= 0.53125 || c.upperEstimateFactor >= 1
      || !Number.isSafeInteger(c.estimatedBytes) || c.estimatedBytes <= 0
      || c.consentKey !== 'encoderConversionApproved'
      || !isText(c.source) || !c.source.startsWith('https://')) {
      bad(`entry ${entry.id}: encoderConversion must name slot llm, -M convert, documented type q8_0, a safe .gguf outputPath, an upperEstimateFactor in (0.53125, 1), consentKey encoderConversionApproved and an HTTPS source`);
    }
    const bf16Bytes = isObject(c) ? packages[0]?.files.find(f => isObject(f) && f.slot === c.slot)?.bytes : undefined;
    if (Number.isSafeInteger(bf16Bytes) && Number.isFinite(c?.upperEstimateFactor)
      && Number.isSafeInteger(c.estimatedBytes) && c.estimatedBytes !== Math.ceil(bf16Bytes * c.upperEstimateFactor)) {
      bad(`entry ${entry.id}: encoderConversion estimatedBytes must equal ceil(BF16 bytes x upperEstimateFactor)`);
    }
  }
}

export const comfyInstallName = machine => machine.family === 'windows' ? 'ComfyUI Desktop' : 'ComfyUI';

/** Comfy Desktop is user-managed. No archive or installation time is part of the fit. */
function pickComfyVideo(machine, entry, { packageId = null, usedDiskBytes = 0, filesCounted = new Set() } = {}) {
  const no = reason => ({ verdict: 'no-fit', reason, notes: [] });
  if (entry.status === 'held') return no('held');
  const nvidiaGpus = machine.gpus.filter(g => g.vendor === 'nvidia');
  const gpu = nvidiaGpus.reduce((largest, candidate) => candidate.vramGiB > (largest?.vramGiB ?? -Infinity) ? candidate : largest, null);
  if (!nvidiaGpus.length && machine.nvidiaVramUnknown && machine.family !== 'macos' && machine.backends.cuda === 'present') {
    return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  }
  if (!nvidiaGpus.length && !machine.apple && !machine.gpus.length) return no(TOO_SLOW_REASON);
  if (machine.family === 'macos' || !nvidiaGpus.length || machine.backends.cuda !== 'present') return no('requires NVIDIA CUDA');
  if (!machine.comfyui && machine.family !== 'linux' && !(machine.family === 'windows' && machine.arch === 'x64')) return no('ComfyUI Desktop unavailable for this system');
  if (nvidiaGpus.some(g => !Number.isFinite(g.vramGiB))) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  const h = entry.fitHeuristic;
  const availableGiB = gpu.vramGiB;
  if (availableGiB < h.minimumVramGiB) return no('memory');
  const offload = availableGiB < h.recommendedVramGiB;
  const pkg = entry.packages.find(p => packageId === null || p.id === packageId);
  if (!pkg) return no('missing package');
  const downloadBytes = packageBytes(pkg);
  if (offload && !Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  if (offload && downloadBytes / GIB * h.offloadFileMultiplier + h.offloadReserveGiB > machine.memoryGiB) return no('memory');
  const addedFileBytes = newFileBytes(pkg, filesCounted);
  const diskNeedBytes = addedFileBytes * 1.2;
  if (Number.isFinite(machine.freeDiskGiB) && usedDiskBytes + diskNeedBytes > machine.freeDiskGiB * GIB) return no('disk');
  return {
    verdict: offload ? 'fits-offload' : 'fits', device: 'cuda', pkg, build: null,
    needGiB: offload ? h.minimumVramGiB : h.recommendedVramGiB, availableGiB, addedFileBytes, downloadBytes, diskNeedBytes,
    notes: [`NVIDIA fit and download budget are heuristics, unverified. Fit source (read ${h.readOn}): ${h.source}`],
  };
}

function validateLtxAccess(entry, bad) {
  if (entry.needsSignIn !== true || entry.makerGated !== 'auto') bad(`entry ${entry.id}: the gated LTX model requires sign-in`);
  const licence = entry.licence;
  const modelCardUrl = licence?.modelCard?.url;
  if (!isText(licence?.modelCard?.gateNotice)
    || !isText(modelCardUrl)
    || !/^https:\/\/huggingface\.co\/(?:[^/?#]+\/)+[0-9a-f]{40}(?:\/[^?#]*)?(?:[?#].*)?$/.test(modelCardUrl)) {
    bad(`entry ${entry.id}: the gated LTX model card needs a contact-sharing notice and a pinned Hugging Face URL`);
  }
  if (licence?.commercial !== 'conditional' || !isText(licence.url) || !licence.url.startsWith('https://')
    || !/\/[0-9a-f]{40}(?:\/|$)/.test(licence.url) || !isText(licence.quote) || !Number.isFinite(licence.revenueLimitUsd)) {
    bad(`entry ${entry.id}: the conditional commercial licence needs a pinned source, quote, and finite revenue limit`);
  }
}

function validateComfyVideo(entry, bad) {
  const problem = msg => bad(`entry ${entry.id}: ${msg}`);
  const h = entry.fitHeuristic;
  if (!isObject(h) || ![h.minimumVramGiB, h.recommendedVramGiB, h.offloadFileMultiplier, h.offloadReserveGiB]
    .every(v => Number.isFinite(v) && v > 0) || h.minimumVramGiB > h.recommendedVramGiB || !isText(h.source) || !h.source.startsWith('https://') || !isValidDate(h.readOn)) {
    problem('the ComfyUI fit needs sourced thresholds and offload allowances');
  }
  if (entry.fit !== 'comfy-int8' || entry.runtime !== 'comfyui') problem('comfy-int8 requires the ComfyUI runtime');
  if (!isText(entry.evidence?.status) || !entry.evidence?.source?.startsWith?.('https://') || !isValidDate(entry.evidence?.readOn)) {
    problem('the download budget needs a dated listing and its evidence');
  }
  if (entry.status !== 'held' && (!HEX40.test(entry.workflow?.revision ?? '') || !Array.isArray(entry.workflow?.customNodes)
    || entry.workflow.customNodes.some(n => !isText(n?.name) || !isText(n?.owner) || !HEX40.test(n?.revision ?? '') || !isText(n?.licence)))) {
    problem('hold this workflow until it and all required custom node packs are pinned and licensed');
  }
  for (const pkg of Array.isArray(entry.packages) ? entry.packages : []) {
    if (!Array.isArray(pkg?.files)) continue;
    const requiredSlots = ['diffusion_model', 'llm', 'vae', 'audio_vae', 'upscaler'];
    if (pkg.files.length !== requiredSlots.length) problem('pin only the five files needed for the two-stage workflow');
    for (const slot of requiredSlots) {
      if (pkg.files.filter(f => f?.slot === slot).length !== 1) problem(`needs exactly one ${slot} file`);
    }
    if (pkg.precision !== 'int8-convrot' || pkg.files.some(f => f?.repo !== entry.maker || f.gated !== entry.makerGated || !HEX40.test(f?.revision ?? '')
      || !f?.path?.endsWith?.('.safetensors'))) problem('requires maker safetensors pinned at a full commit');
  }
}
