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
  ALLOWED_OWNERS, FAST_MODE_EXCEPTION, GIB, GPU_BACKENDS, HEX40, buildBytes, deviceOptions, isAllowedPrecision, isCount, isObject, isText, isValidDate, newFileBytes, orderedPackages, packageBytes, safeRelative,
} from './lib.mjs';

/** A Hugging Face or GitHub repository name: owner/name, one slash. */
const OWNER_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/;

/**
 * A pinned ComfyUI workflow reference: the repository, a 40-character commit, one or more JSON template paths and no custom nodes.
 * The video entries and the image helpers share this check.
 */
export function workflowPinOk(w) {
  return isObject(w) && HEX40.test(w.revision ?? '') && Array.isArray(w.customNodes) && w.customNodes.length === 0 && OWNER_NAME.test(String(w.repo ?? ''))
    && Array.isArray(w.templates) && w.templates.length > 0 && w.templates.every(p => isText(p) && safeRelative(p) && p.endsWith('.json'));
}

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
  if (entry.fit === 'mlx-peak') return pickMlxVideo(machine, runtime, entry, { usedDiskBytes, buildsCounted, filesCounted, packageId, jobs });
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
export const videoWhere = p => (p.runtime === 'fastmetal'
  ? `on the Apple graphics chip with FastMetal (${p.clip} per clip: ${p.frames} frames at ${p.fps} fps)`
  : p.device === 'metal'
    ? `on the Apple graphics chip, slowly with this runtime (${p.clip} per clip: ${p.frames} frames at ${p.fps} fps)`
    : `on the graphics card, idle parts kept in system memory (${p.clip} per clip: ${p.frames} frames at ${p.fps} fps)`);

/** The sentence option A adds when the picked clip size is below the sizes the model's maker supports (`makerSize: false` on the job). */
export const belowMakerSentence = (p, name) => `the clip size ${String(p.clip).split(',')[0]} is smaller than the sizes the maker of ${name} supports, so quality may be lower (unverified)`;

const VIDEO_TASKS = ['text-to-video', 'image-to-video'];

/**
 * Validate the video fields of an option A entry (`fit`, `jobs`, the files of each package); pushes error texts through `bad`.
 * An entry is a video entry when it names `fit` or `jobs` or serves a video need.
 */
function validateVideoJobs(entry, bad, { frameRules = false } = {}) {
  if (!Array.isArray(entry.jobs) || entry.jobs.length === 0) {
    bad(`entry ${entry.id}: jobs must be a non-empty list`);
    return;
  }
  for (const job of entry.jobs) {
    if (!isObject(job) || !isText(job.clip)) { bad(`entry ${entry.id}: a job needs a clip`); continue; }
    if (job.frameRule !== undefined && !frameRules) bad(`entry ${entry.id}: ${job.clip}: frameRule is only for comfy-offload entries`);
    else if (job.frameRule !== undefined && job.frameRule !== '17n+5') bad(`entry ${entry.id}: ${job.clip}: frameRule must be 17n+5 when present`);
    else if (job.frameRule === '17n+5') {
      // The one named rule replaces 4n+1 for this job (MiniMax H3: 124 = 17 x 7 + 5).
      if (!isCount(job.frames) || job.frames < 5 || (job.frames - 5) % 17 !== 0) bad(`entry ${entry.id}: ${job.clip}: frames must be 17n+5`);
    } else if (!isCount(job.frames) || job.frames < 1 || (job.frames - 1) % 4 !== 0) bad(`entry ${entry.id}: ${job.clip}: frames must be 4n+1`);
    if (!isCount(job.fps) || job.fps < 1) bad(`entry ${entry.id}: ${job.clip}: fps must be a positive whole number (the maker's sample_fps, passed as --fps)`);
    if (job.makerSize !== undefined && job.makerSize !== false) bad(`entry ${entry.id}: ${job.clip}: makerSize must be false when present`);
    if (typeof job.activationGiB !== 'number' || !Number.isFinite(job.activationGiB) || job.activationGiB <= 0) {
      bad(`entry ${entry.id}: ${job.clip}: activationGiB must be a positive number`);
    }
  }
}

export function validateVideoEntry(entry, bad) {
  const ltx = isLtxSdcpp(entry);
  if (ltx || entry.fit === 'comfy-int8') validateLtxAccess(entry, bad);
  if (entry.fit === 'mlx-peak') return validateMlxVideo(entry, bad);
  if (entry.runtime === 'comfyui' || entry.fit === 'comfy-int8' || entry.fit === 'comfy-offload') return validateComfyVideo(entry, bad);
  if (ltx && entry.encoderConversion === undefined) bad(`entry ${entry.id}: LTX stable-diffusion.cpp requires an encoderConversion block`);
  const video = entry.fit !== undefined || entry.jobs !== undefined || (Array.isArray(entry.tasks) && entry.tasks.some(t => VIDEO_TASKS.includes(t)));
  if (!video) return;
  if (entry.fit !== 'largest-component') bad(`entry ${entry.id}: fit must be largest-component`);
  validateVideoJobs(entry, bad);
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
    if (count(pkg, 'text_encoder') > 0) bad(`entry ${entry.id}: package ${pkg.id}: the text_encoder slot is for ComfyUI entries only (stable-diffusion.cpp loads the encoder as t5xxl or llm)`);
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
  // comfy-offload: the recommendation is ours and the files do not fit a card of that size, so system memory is checked on every card.
  const ramRule = offload || entry.fit === 'comfy-offload';
  if (ramRule && !Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  if (ramRule && downloadBytes / GIB * h.offloadFileMultiplier + h.offloadReserveGiB > machine.memoryGiB) return no('memory');
  const addedFileBytes = newFileBytes(pkg, filesCounted);
  const diskNeedBytes = addedFileBytes * 1.2;
  if (Number.isFinite(machine.freeDiskGiB) && usedDiskBytes + diskNeedBytes > machine.freeDiskGiB * GIB) return no('disk');
  const job = entry.fit === 'comfy-offload' && Array.isArray(entry.jobs) ? entry.jobs[0] : null;
  return {
    verdict: offload ? 'fits-offload' : 'fits', device: 'cuda', pkg, build: null,
    needGiB: offload ? h.minimumVramGiB : h.recommendedVramGiB, availableGiB, addedFileBytes, downloadBytes, diskNeedBytes,
    notes: [`NVIDIA fit and download budget are heuristics, unverified. Fit source (read ${h.readOn}): ${h.source}`],
    ...(job ? { clip: job.clip, frames: job.frames, fps: job.fps } : {}),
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
  const offload = entry.fit === 'comfy-offload';
  if (!isObject(h) || ![h.minimumVramGiB, h.recommendedVramGiB, h.offloadFileMultiplier, h.offloadReserveGiB]
    .every(v => Number.isFinite(v) && v > 0) || h.minimumVramGiB > h.recommendedVramGiB || !isText(h.source) || !h.source.startsWith('https://') || !isValidDate(h.readOn)
    || (offload && (!isText(h.minimumSource) || !h.minimumSource.startsWith('https://')))) {
    problem('the ComfyUI fit needs sourced thresholds and offload allowances');
  }
  if ((entry.fit !== 'comfy-int8' && !offload) || entry.runtime !== 'comfyui') problem('ComfyUI video fit requires fit comfy-int8 or comfy-offload with the ComfyUI runtime');
  if (!isText(entry.evidence?.status) || !entry.evidence?.source?.startsWith?.('https://') || !isValidDate(entry.evidence?.readOn)) {
    problem('the download budget needs a dated listing and its evidence');
  }
  if (offload) {
    validateVideoJobs(entry, bad, { frameRules: true });
    if (!workflowPinOk(entry.workflow)) problem('requires a pinned workflow revision and an empty customNodes array');
  } else if (entry.status !== 'held' && (!HEX40.test(entry.workflow?.revision ?? '') || !Array.isArray(entry.workflow?.customNodes)
    || entry.workflow.customNodes.some(n => !isText(n?.name) || !isText(n?.owner) || !HEX40.test(n?.revision ?? '') || !isText(n?.licence)))) {
    problem('hold this workflow until it and all required custom node packs are pinned and licensed');
  }
  const requiredSlots = offload ? ['diffusion_model', 'text_encoder', 'vae'] : ['diffusion_model', 'llm', 'vae', 'audio_vae', 'upscaler'];
  // comfy-offload may also carry one audio_vae file and one optional lora file, nothing else.
  const extraSlots = offload ? ['audio_vae', 'lora'] : [];
  for (const pkg of Array.isArray(entry.packages) ? entry.packages : []) {
    if (!Array.isArray(pkg?.files)) continue;
    const extras = pkg.files.filter(f => extraSlots.includes(f?.slot)).length;
    if (pkg.files.length !== requiredSlots.length + extras) {
      problem(offload ? 'pin only the diffusion_model, text_encoder and vae files (plus one optional audio_vae and one optional lora file)' : 'pin only the five files needed for the two-stage workflow');
    }
    for (const slot of requiredSlots) {
      if (pkg.files.filter(f => f?.slot === slot).length !== 1) problem(`needs exactly one ${slot} file`);
    }
    for (const slot of extraSlots) {
      if (pkg.files.filter(f => f?.slot === slot).length > 1) problem(`needs at most one ${slot} file`);
    }
    for (const f of pkg.files) {
      if (!isObject(f)) continue;
      if (f.optional === undefined) {
        if (offload && f.slot === 'lora') problem(`${f.path ?? 'file'}: a lora file must set optional: true`);
      } else if (f.slot !== 'lora' || !offload) problem(`${f.path ?? 'file'}: optional is allowed only on a lora file`);
      else if (f.optional !== true) problem(`${f.path ?? 'file'}: optional must be true`);
    }
    if (offload) {
      if (!isAllowedPrecision(entry, pkg)) problem(`package ${pkg.id}: comfy-offload package precision must be f16, bf16 or a GGUF rank (int8-convrot only when the diffusion_model file is an int8_convrot file)`);
      for (const f of pkg.files) {
        const repo = String(f?.repo ?? '');
        const allowed = OWNER_NAME.test(repo) && (repo === entry.maker || (Array.isArray(entry.makers) && entry.makers.includes(repo)) || ALLOWED_OWNERS.includes(repo.split('/')[0]));
        if (!allowed) bad(`D23: the repository ${repo} of entry ${entry.id} is not from the maker or an allowed source (owner/name)`);
        if (!HEX40.test(String(f?.revision ?? ''))) bad(`D23: ${repo} of entry ${entry.id} is not pinned to a 40-character lowercase commit`);
        if (!f?.path?.endsWith?.('.safetensors')) problem(`${f?.path ?? 'file'} must end in .safetensors`);
        if (f?.gated !== false) problem(`${f?.path ?? 'file'} must set gated: false`);
      }
    } else if (pkg.precision !== 'int8-convrot' || pkg.files.some(f => f?.repo !== entry.maker || f.gated !== entry.makerGated || !HEX40.test(f?.revision ?? '')
      || !f?.path?.endsWith?.('.safetensors'))) {
      problem('requires maker safetensors pinned at a full commit');
    }
  }
}

function pickMlxVideo(machine, runtime, entry, { usedDiskBytes = 0, buildsCounted = new Set(), filesCounted = new Set(), packageId = null, jobs = 'all' } = {}) {
  if (!Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  const build = machine.apple
    ? runtime?.builds?.find(b => b.os === machine.family && b.arch === machine.arch && b.backend === 'metal') ?? null
    : null;
  if (!build) return { verdict: 'no-fit', reason: 'no runtime build', notes: [] };
  const all = Array.isArray(entry.jobs) ? entry.jobs : [];
  const tried = jobs === 'first' ? (all.length > 1 ? all.slice(0, 1) : [])
    : jobs === 'rest' ? (all.length > 1 ? all.slice(1) : all) : all;
  if (!tried.length) return { verdict: 'no-fit', reason: 'memory', notes: [] };
  const pkg = (entry.packages ?? []).find(p => packageId === null || p.id === packageId);
  if (!pkg) return { verdict: 'no-fit', reason: 'missing package', notes: [] };
  const availableGiB = 0.65 * machine.memoryGiB;
  const needGiB = entry.peakGiB;
  if (!Number.isFinite(needGiB) || needGiB > availableGiB) return { verdict: 'no-fit', reason: 'memory', notes: [] };
  const addedBuildBytes = buildsCounted.has(build.asset) ? 0 : buildBytes(build);
  const addedFileBytes = newFileBytes(pkg, filesCounted);
  const diskNeedBytes = addedFileBytes * 1.2 + addedBuildBytes;
  if (Number.isFinite(machine.freeDiskGiB) && (usedDiskBytes + diskNeedBytes) / GIB > machine.freeDiskGiB) {
    return { verdict: 'no-fit', reason: 'disk', notes: [] };
  }
  const job = tried[0];
  const notes = [];
  if (Number.isFinite(machine.freeMemoryGiB) && machine.freeMemoryGiB < needGiB) notes.push('close other programs first');
  if (!Number.isFinite(machine.freeDiskGiB)) notes.push('free disk unknown');
  return {
    addedFileBytes, verdict: 'fits', reason: null, pkg, device: 'metal', build,
    needGiB, availableGiB, downloadBytes: packageBytes(pkg), buildBytes: addedBuildBytes, diskNeedBytes, notes,
    clip: job.clip, frames: job.frames, fps: job.fps, ...(job.makerSize === false ? { makerSize: false } : {}),
  };
}

const MODEL_PATH = v => v.startsWith('media/models/video/') && safeRelative(v);
const WHOLE = v => /^[1-9][0-9]{0,4}$/.test(v);
// The only run flags a FastMetal entry may pass, each with the values it allows (functions, so lib exports are read at call time).
const MLX_RUN_FLAGS = {
  '--mlx-checkpoint': MODEL_PATH, '--model-root': MODEL_PATH, '--text-encoder-root': MODEL_PATH, '--vae-root': MODEL_PATH,
  '--decode-backend': v => v === 'wan-vae', '--height': WHOLE, '--width': WHOLE, '--num-frames': WHOLE,
};
const cleanArg = arg => String(arg).replace(/[^A-Za-z0-9._/=-]/g, '').slice(0, 60);

const cleanRepo = repo => String(repo).replace(/[^A-Za-z0-9._/-]/g, '');

function validateMlxVideo(entry, bad) {
  const problem = msg => bad(`entry ${entry.id}: ${msg}`);
  if (entry.runtime !== 'fastmetal') problem('fit mlx-peak needs the fastmetal runtime');
  const isRife = repo => typeof repo === 'string' && repo.toLowerCase() === FAST_MODE_EXCEPTION.repo.toLowerCase();
  const RIFE_DIR = `media/models/video/${FAST_MODE_EXCEPTION.repo}`;
  const rifeFiles = (Array.isArray(entry.packages) ? entry.packages : []).map(p => (Array.isArray(p?.files) ? p.files : []).filter(f => isRife(f?.repo)));
  if (entry.fastMode === undefined) {
    if (rifeFiles.some(list => list.length)) problem(`fastMode is missing, so no file of ${FAST_MODE_EXCEPTION.repo} may be pinned`);
  } else if (!isObject(entry.fastMode)) problem('fastMode must be an object');
  else {
    const fm = entry.fastMode;
    if (!Array.isArray(fm.args) || fm.args.length !== 1 || fm.args[0] !== '--fast') problem('fastMode.args must be exactly --fast');
    if (!isObject(fm.env) || Object.keys(fm.env).length !== 1 || fm.env.RIFE_MLX_WEIGHTS_DIR !== RIFE_DIR) {
      problem(`fastMode.env must set only RIFE_MLX_WEIGHTS_DIR to ${RIFE_DIR}`);
    }
    if (!isText(fm.claim)) problem("fastMode.claim must state the makers' speed claim");
    if (!rifeFiles.length || rifeFiles.some(list => FAST_MODE_EXCEPTION.paths.some(p => !list.some(f => f.path === p)))) {
      problem(`fastMode needs ${FAST_MODE_EXCEPTION.paths.join(' and ')} of ${FAST_MODE_EXCEPTION.repo} in every package`);
    }
  }
  if (typeof entry.peakGiB !== 'number' || !Number.isFinite(entry.peakGiB) || entry.peakGiB <= 0) {
    problem('peakGiB must be a positive finite number');
  }
  if (!isObject(entry.peakSource) || !isText(entry.peakSource.url) || !entry.peakSource.url.startsWith('https://') || !isValidDate(entry.peakSource.readOn)) {
    problem('peakSource needs an https url and a readOn date');
  }
  if (entry.decodeBackend !== 'wan-vae') {
    problem('decodeBackend must be wan-vae');
  }
  if (!Array.isArray(entry.jobs) || entry.jobs.length !== 1) {
    problem('jobs must hold exactly one job');
  } else {
    const job = entry.jobs[0];
    if (!isObject(job) || !isText(job.clip) || !isCount(job.frames) || job.frames < 1 || (job.frames - 1) % 4 !== 0
      || !isCount(job.fps) || job.fps < 1) {
      problem('job needs text clip, frames 4n+1 and positive whole fps');
    }
  }
  if (!isObject(entry.run)) {
    problem('run block is missing');
  } else {
    if (!safeRelative(entry.run.script)) problem('run.script must be a plain relative path');
    const env = entry.run.env;
    if (env?.HF_HUB_OFFLINE !== '1' || env?.TRANSFORMERS_OFFLINE !== '1') {
      problem('run.env must set HF_HUB_OFFLINE and TRANSFORMERS_OFFLINE to "1"');
    }
    if (isObject(env) && Object.keys(env).some(k => k !== 'HF_HUB_OFFLINE' && k !== 'TRANSFORMERS_OFFLINE')) {
      problem('run.env must hold only HF_HUB_OFFLINE and TRANSFORMERS_OFFLINE');
    }
    if (!Array.isArray(entry.run.args) || !entry.run.args.every(isText)) {
      problem('run.args must be an array of text');
    } else {
      // Strict pairs: every item is an allowed `--flag` followed by its value. Argparse accepts prefixes, `--flag=value` and a
      // repeated flag (the last wins), so anything else could bring back the pickle decoder, fast mode or a path outside the pins.
      const values = new Map();
      const args = entry.run.args;
      for (let i = 0; i < args.length; i += 2) {
        const flag = args[i];
        const value = args[i + 1];
        if (!Object.hasOwn(MLX_RUN_FLAGS, flag)) { problem(`run.args holds ${cleanArg(flag)}, which is not an allowed flag (no prefix, no --flag=value form)`); continue; }
        if (values.has(flag)) problem(`run.args passes ${flag} more than once`);
        if (value === undefined || value.startsWith('-') || !MLX_RUN_FLAGS[flag](value)) problem(`run.args gives ${flag} a value it does not allow`);
        values.set(flag, value);
      }
      if (values.get('--decode-backend') !== 'wan-vae') problem('run.args must pass --decode-backend wan-vae');
      if (!values.has('--mlx-checkpoint')) problem('run.args must pass --mlx-checkpoint');
      if (!values.has('--model-root') && !(values.has('--text-encoder-root') && values.has('--vae-root'))) {
        problem('run.args must pass --model-root or both --text-encoder-root and --vae-root');
      }
    }
  }
  for (const pkg of Array.isArray(entry.packages) ? entry.packages : []) {
    if (!Array.isArray(pkg?.files)) continue;
    for (const f of pkg.files) {
      if (!isObject(f)) continue;
      const rife = isRife(f.repo);
      if (rife && (f.repo !== FAST_MODE_EXCEPTION.repo || f.revision !== FAST_MODE_EXCEPTION.revision || !FAST_MODE_EXCEPTION.paths.includes(f.path))) {
        problem(`file ${f.path ?? ''} of ${FAST_MODE_EXCEPTION.repo} must be one of ${FAST_MODE_EXCEPTION.paths.join(', ')} at ${FAST_MODE_EXCEPTION.revision}`);
      }
      if (!rife && f.repo !== entry.maker) problem(`file ${f.path ?? ''} repo ${cleanRepo(f.repo)} must match maker ${entry.maker}`);
      if (!HEX40.test(String(f.revision))) problem(`file ${f.path ?? ''} must be pinned to a 40-character lowercase commit`);
    }
  }
}
