/**
 * ComfyUI image, sound and 3D entries: strict staged-package validation and the NVIDIA staged fit.
 * Node 20+, built-ins only, ESM. Nothing here reads a file, runs a process or touches the network.
 */
import {
  ALLOWED_OWNERS, GIB, HEX40, HEX64, REPO_RE, entryLicences, isHttpsUrl, isObject, isText, isValidDate, newFileBytes, packageBytes,
  comfyuiFloorMet, isTextureModelException, printable, validateAcceptanceFields, validateEntryLicenceValue,
} from './lib.mjs';
import { workflowPinOk } from './fit-video.mjs';

// fp32 ranks last and is valid only on a sound checkpoint (Stable Audio 3 Medium publishes no smaller file).
const PACKAGE_RANK = { int8: 0, int8_convrot: 0, fp16: 1, bf16: 2, fp32: 3 };
const MODEL_PRECISIONS = ['int8', 'int8_convrot', 'fp16', 'bf16'];
const FILE_PRECISIONS = [...MODEL_PRECISIONS, 'fp32'];
const SUPERLATIVE = /\b(?:best|fastest|highest|most|top|leading|state-of-the-art|unmatched|world-class)\b/i;
const PINNED_MODEL_CARD = /^https:\/\/huggingface\.co\/(?:[^/?#\s]+\/)+[0-9a-f]{40}(?:\/[^?#\s]*)?(?:[?#]\S*)?$/;

/** The one bestAt rule for every option A entry; staged ComfyUI entries require it. */
export function validateBestAt(entry, bad, required = false) {
  const problem = msg => bad(`entry ${entry.id}: ${msg}`);
  if (!isText(entry.bestAt)) {
    if (required || entry.bestAt !== undefined) problem(required && entry.bestAt === undefined ? 'bestAt is required' : 'bestAt must be non-empty text');
    return;
  }
  if (entry.bestAt.length > 90 || /[\r\n]/.test(entry.bestAt) || /\. [A-Za-z]/.test(entry.bestAt)) {
    problem('bestAt must be one line of at most 90 characters with no sentence break');
  }
  if (SUPERLATIVE.test(entry.bestAt)) problem("a superlative needs the owner's page and is not allowed in bestAt");
}

const SOUND_SLOTS = ['checkpoint', 'diffusion_model', 'text_encoder', 'vae', 'audio_encoder'];
const IMAGE_SLOTS = ['diffusion_model', 'text_encoder', 'vae', 'lora', 'depth_model'];
/** 3D (the Direct3D-V3 refine cascade): one diffusion model per stage, the DINOv3 image encoder and the cut-out model. */
const THREED_SLOTS = ['diffusion_model', 'clip_vision', 'background_removal'];
/** 3D from views (Pixal3D on the TRELLIS.2 pipeline): one diffusion model, the DINOv3 + NAF encoder, the shape VAE and the cut-out model. */
const VIEWS_SLOTS = ['diffusion_model', 'clip_vision', 'vae', 'background_removal'];
/** 3D texture (UltraTex on FLUX.2 Klein 9B): one diffusion model, the albedo and the metallic-roughness LoRA, the empty-prompt
 * embedding, the UltraTex VAE and the cut-out model. */
const TEXTURE_SLOTS = ['diffusion_model', 'lora', 'embedding', 'vae', 'background_removal'];
/** The 3D needs a ComfyUI entry may cover, one each, and the package rule each one uses. */
const THREED_COMFY_TASKS = ['3d-refine', '3d-from-views', '3d-texture'];
/** The stage resolutions of the cascade, in the order the workflow runs them; a package runs the first two or all three. */
const THREED_STAGES = [512, 1024, 1536];
/** The 3D fit reads measured working memory, not file sizes: the voxel activations, not the weights, fill the card. */
const THREED_WORKING_MAX_GIB = 128;

/** Validate one staged ComfyUI entry, including every repository, file and template pin. */
export function validateComfyStage(entry, bad, modality) {
  const problem = msg => bad(`entry ${entry.id}: ${msg}`);
  if (entry.fit !== 'comfy-stage' || entry.runtime !== 'comfyui') problem(`ComfyUI ${modality} fit requires fit comfy-stage with the ComfyUI runtime`);
  if (!isText(entry.minComfyui) || !isText(entry.minComfyuiReason)) problem('comfy-stage requires minComfyui with minComfyuiReason');
  if (!REPO_RE.test(entry.maker ?? '')) problem('maker must be owner/repo');
  if (!isText(entry.evidence?.status) || !isHttpsUrl(entry.evidence?.source) || !isValidDate(entry.evidence?.readOn)) {
    problem('the download budget needs a dated listing and its evidence');
  }
  validateBestAt(entry, bad, true);

  const w = entry.workflow;
  if (!workflowPinOk(w)) problem('requires a pinned workflow revision and an empty customNodes array');
  const templatePaths = Array.isArray(w?.templates) ? w.templates : [];
  const shaKeys = isObject(w?.sha256) ? Object.keys(w.sha256) : [];
  if (!isObject(w?.sha256) || shaKeys.length !== templatePaths.length
    || shaKeys.some(key => !templatePaths.includes(key) || !HEX64.test(w.sha256[key]))) {
    problem('workflow.sha256 needs one 64-hex sha256 per workflow template and nothing else');
  }
  if (!isText(w?.licence)) problem('workflow licence must be text');
  if (!isHttpsUrl(w?.source)) problem('workflow source must be an https URL');
  if (!isText(w?.configuration)) problem('workflow configuration must be text');
  if (!isValidDate(w?.readOn)) problem('workflow readOn must be a valid date');

  const sound = modality === 'sound';
  const threeD = modality === '3d';
  if (entry.minComfyuiUnreleased !== undefined && (entry.minComfyuiUnreleased !== true || !isText(entry.minComfyui))) {
    problem('minComfyuiUnreleased must be true and needs minComfyui (the floor no release meets yet)');
  }
  if (entry.minComfyuiPatch !== undefined) {
    const p = entry.minComfyuiPatch;
    if (entry.minComfyuiUnreleased !== true) problem('minComfyuiPatch is only for an entry with minComfyuiUnreleased');
    if (!isObject(p) || Object.keys(p).sort().join(',') !== 'commit,pr,source' || !/^[1-9]\d{0,6}$/.test(String(p.pr ?? ''))
      || typeof p.pr !== 'string' || !HEX40.test(p.commit ?? '') || !isHttpsUrl(p.source)) {
      problem('minComfyuiPatch must be { pr, commit, source }: the ComfyUI pull request number as text, its 40-hex merge commit and an https source');
    }
  }
  if (threeD) {
    if (!Array.isArray(entry.tasks) || entry.tasks.length !== 1 || !THREED_COMFY_TASKS.includes(entry.tasks[0])) {
      problem('a ComfyUI 3D entry covers one need: 3d-refine, 3d-from-views or 3d-texture');
    }
    if (entry.loraRequired !== undefined || w?.loraTemplates !== undefined) problem('LoRA templates are only supported on staged image entries');
  } else if (sound) {
    if (Array.isArray(entry.tasks) && entry.tasks.some(t => !['music', 'music-vocals', 'sfx', 'music-cover'].includes(t))) {
      problem('ComfyUI sound tasks must be music, music-vocals, sfx or music-cover');
    }
    if (entry.loraRequired !== undefined || w?.loraTemplates !== undefined) problem('LoRA templates are only supported on staged image entries');
  } else validateLoraTemplates(entry, templatePaths, problem);

  let previousRank = -1;
  let gated = false;
  for (const pkg of Array.isArray(entry.packages) ? entry.packages : []) {
    if (!Array.isArray(pkg?.files)) continue;
    const files = pkg.files.filter(isObject);
    const count = slot => files.filter(f => f.slot === slot).length;
    const checkpoint = sound && count('checkpoint') > 0;
    const texture = threeD && entry.tasks?.[0] === '3d-texture';
    if (threeD && entry.tasks?.[0] === '3d-from-views') {
      validateViewsPackage(pkg, files, count, problem);
    } else if (texture) {
      validateTexturePackage(pkg, files, count, problem);
    } else if (threeD) {
      validateThreeDPackage(pkg, files, count, problem);
    } else if (pkg.workingGiB !== undefined || files.some(f => f.stage !== undefined)) {
      problem(`package ${pkg.id}: workingGiB and stage are only for ComfyUI 3D packages`);
    }
    if (threeD) {
      // validateThreeDPackage checks the 3D slots and counts.
    } else if (checkpoint) {
      if (count('checkpoint') !== 1 || count('diffusion_model') || count('vae')) problem(`package ${pkg.id}: one checkpoint replaces the diffusion_model and vae`);
      if (count('text_encoder') > 2) problem(`package ${pkg.id}: a checkpoint allows at most two text_encoder files`);
    } else {
      if (count('diffusion_model') !== 1) problem(`package ${pkg.id}: needs exactly one diffusion_model file`);
      if (count('text_encoder') < 1 || count('text_encoder') > 2) problem(`package ${pkg.id}: needs one or two text_encoder files`);
      if (count('vae') !== 1) problem(`package ${pkg.id}: needs exactly one vae file`);
    }
    if (threeD) {
      // validateThreeDPackage checked the 3D slots above.
    } else if (sound) {
      if (files.some(f => !SOUND_SLOTS.includes(f.slot))) problem(`package ${pkg.id}: sound slots must be one of ${SOUND_SLOTS.join(', ')}`);
      if (count('audio_encoder') > 1) problem(`package ${pkg.id}: needs at most one audio_encoder file`);
      if (count('audio_encoder') && !(entry.tasks?.length === 1 && entry.tasks[0] === 'music-cover')) {
        problem(`package ${pkg.id}: audio_encoder is only loaded by a music-cover entry`);
      }
    } else {
      if (count('lora') > 1) problem(`package ${pkg.id}: needs at most one lora file`);
      if (count('depth_model') > 1) problem(`package ${pkg.id}: needs at most one depth_model file`);
      if (entry.loraRequired && count('lora') !== 1) problem(`package ${pkg.id}: loraRequired needs exactly one lora file`);
      if (files.some(f => !IMAGE_SLOTS.includes(f.slot))) problem(`package ${pkg.id}: only diffusion_model, text_encoder, vae, lora and depth_model slots are allowed`);
    }
    const modelSlot = checkpoint ? 'checkpoint' : 'diffusion_model';
    const model = files.find(f => f.slot === modelSlot);
    if (!Object.hasOwn(PACKAGE_RANK, pkg.precision) || model?.precision !== pkg.precision) {
      problem(`package ${pkg.id}: package precision must name its ${modelSlot} file's precision`);
    } else if (pkg.precision === 'fp32' && !checkpoint) {
      problem(`package ${pkg.id}: fp32 is allowed only on a sound checkpoint`);
    } else {
      const rank = PACKAGE_RANK[pkg.precision];
      if (rank < previousRank) problem("packages must be ordered int8 / int8_convrot, then fp16, then bf16, then fp32 (the maintainer's precision order; fp32 only for a sound checkpoint)");
      previousRank = rank;
    }
    for (const f of files) {
      const path = String(f.path ?? '');
      const repo = String(f.repo ?? '');
      if (/nvfp4/i.test(path) || String(f.precision).toLowerCase() === 'nvfp4') {
        problem(`${path || 'file'}: the sheet records no compute capability yet, so an nvfp4 file cannot be checked; the int8 file is the pick anyway`);
      }
      if (/w4a8|mixed|fp8/i.test(path)) {
        problem(`${path}: use the maintainer's precision order: int8 / int8_convrot, then fp16, then bf16`);
      }
      if (!path.endsWith('.safetensors')) problem(`${path || 'file'} must end in .safetensors`);
      const allowed = REPO_RE.test(repo) && (repo === entry.maker || (Array.isArray(entry.makers) && entry.makers.includes(repo))
        || ALLOWED_OWNERS.includes(repo.split('/')[0]) || isTextureModelException(entry, f));
      if (!allowed) bad(`D23: the repository ${repo} of entry ${entry.id} is not from the maker or an allowed source (owner/name)`);
      if (!HEX40.test(String(f.revision ?? ''))) bad(`D23: ${repo} of entry ${entry.id} is not pinned to a 40-character lowercase commit`);
      if (typeof f.gated !== 'boolean') problem(`${path || 'file'}: gated must be true or false`);
      if (f.gated === true) {
        gated = true;
        if (repo !== entry.maker && !(Array.isArray(entry.makers) && entry.makers.includes(repo))) {
          problem(`${path || 'file'}: a gated file must come from entry.maker or entry.makers, never an allowed mirror`);
        }
      }
      const precisions = sound && !['vae', 'checkpoint'].includes(f.slot) ? MODEL_PRECISIONS : FILE_PRECISIONS;
      if (!precisions.includes(f.precision)) problem(`${path || 'file'}: precision must be one of ${precisions.join(', ')}`);
      if (f.slot === 'depth_model' && !['fp16', 'bf16'].includes(f.precision)) problem(`${path}: depth_model requires fp16 or bf16`);
      const fp32Slots = texture ? ['lora', 'embedding', 'vae'] : threeD ? ['text_encoder', 'vae', 'clip_vision'] : ['text_encoder', 'vae'];
      if (!sound && f.precision === 'fp32' && !fp32Slots.includes(f.slot)) {
        problem(`${path}: fp32 is allowed only on a ${texture ? 'lora, embedding or vae' : threeD ? 'text_encoder, vae or clip_vision' : 'text_encoder or vae'} file`);
      }
      if (texture) {
        // A 3d-texture package loads every file; validateTexturePackage refused optional.
        continue;
      }
      if (f.optional !== undefined && f.optional !== true) problem(`${path || 'file'}: optional must be true when present`);
      if (f.optional !== undefined && f.slot !== 'lora') problem(`${path || 'file'}: optional is allowed only on a lora file`);
      if (entry.loraRequired && f.slot === 'lora' && f.optional !== undefined) problem(`${path || 'file'}: a required lora file must not set optional`);
      if (f.slot === 'lora' && f.optional !== true && !entry.loraRequired) problem(`${path || 'file'}: a lora file must set optional: true`);
    }
  }
  const modelCard = entry.licence?.modelCard;
  if (modelCard !== undefined && (!isObject(modelCard) || !isHttpsUrl(modelCard.url) || !isValidDate(modelCard.readOn))) {
    problem('model card needs an https URL and a valid readOn');
  }
  if (gated) {
    const card = entry.licence?.modelCard;
    if (entry.needsSignIn !== true) problem('gated files require needsSignIn: true');
    if (!isText(card?.gateNotice) || !isText(card?.url) || !PINNED_MODEL_CARD.test(card.url)) {
      problem('the gated model card needs a gate notice and a pinned Hugging Face URL');
    }
  }
  if (entry.extras !== undefined) {
    if (!Array.isArray(entry.extras)) problem('extras must be a list of label, repo, revision and note');
    else for (const extra of entry.extras) {
      if (!isObject(extra)) { problem('extras must be a list of label, repo, revision and note'); continue; }
      if (!isText(extra.label) || !isText(extra.note)) problem('extras label and note must be text');
      const repo = String(extra.repo ?? '');
      const allowed = REPO_RE.test(repo) && (repo === entry.maker || (Array.isArray(entry.makers) && entry.makers.includes(repo)) || ALLOWED_OWNERS.includes(repo.split('/')[0]));
      if (!allowed) bad(`D23: the repository ${repo} of entry ${entry.id} is not from the maker or an allowed source (owner/name)`);
      if (!HEX40.test(String(extra.revision ?? ''))) problem('extras revision must be a 40-character lowercase commit');
    }
  }
  if (entry.fileLicences !== undefined) {
    if (!isObject(entry.fileLicences) || Object.keys(entry.fileLicences).length === 0) {
      problem('fileLicences must be a non-empty object keyed by pinned file path');
    } else {
      const reposByPath = new Map();
      for (const pkg of Array.isArray(entry.packages) ? entry.packages : []) {
        for (const f of Array.isArray(pkg?.files) ? pkg.files : []) {
          if (!isObject(f) || !isText(f.path)) continue;
          if (!reposByPath.has(f.path)) reposByPath.set(f.path, new Set());
          if (isText(f.repo)) reposByPath.get(f.path).add(f.repo);
        }
      }
      for (const [filePath, licence] of Object.entries(entry.fileLicences)) {
        if (printable(filePath) !== filePath) {
          problem(`fileLicences key ${printable(filePath)} must equal its printable form (no control, direction-override, backtick, leading/trailing or repeated whitespace characters)`);
        }
        if (!isText(filePath) || !reposByPath.has(filePath)) {
          problem(`fileLicences key ${filePath} does not match any pinned file path of this entry`);
        } else if (reposByPath.get(filePath).size > 1) {
          problem(`fileLicences key ${filePath} is ambiguous: that path is pinned in more than one repository of this entry`);
        }
        validateEntryLicenceValue(entry, filePath, licence, bad);
      }
    }
  }
  for (const { repo, file, licence } of entryLicences(entry)) {
    if (!isObject(licence)) continue;
    const place = file ?? repo;
    const where = `entry ${entry.id} (${place})`;
    if (isText(licence.name) && printable(licence.name) !== licence.name) {
      bad(`${where}: licence name must equal its printable form (no control, direction-override, backtick, leading/trailing or repeated whitespace characters)`);
    }
    // Every licence of the entry (primary, makers, files) states its commercial terms and links them: `companyUseProblem` stops only commercial "no".
    if (!['yes', 'no', 'conditional', 'unclear'].includes(licence.commercial)) bad(`${where}: licence commercial must be yes, no, conditional or unclear`);
    if (licence.needsAcceptance !== true && !isHttpsUrl(licence.url)) bad(`${where}: licence needs an https url`);
    validateAcceptanceFields(licence, where, bad);
    if (licence.needsAcceptance === true && !isHttpsUrl(licence.url)) {
      bad(`${where}: a licence that needs acceptance needs an https url`);
    }
    const companyException = licence.offerForCompany === true && isText(entry.alternative);
    if (licence.commercial === 'no' && !companyException && licence.needsAcceptance !== true) {
      bad(`${where}: non-commercial licence must set needsAcceptance: true`);
    }
  }
}

/** A 3D package: two or three diffusion models for the stages 512, 1024 (and 1536) in that order, one clip_vision, one
 * background_removal, all diffusion files at the package precision, and the working memory the pilot measured. */
function validateThreeDPackage(pkg, files, count, problem) {
  if (files.some(f => !THREED_SLOTS.includes(f.slot))) problem(`package ${pkg.id}: 3D slots must be one of ${THREED_SLOTS.join(', ')}`);
  const stages = files.filter(f => f.slot === 'diffusion_model');
  if (stages.length < 2 || stages.length > 3 || stages.some((f, i) => f.stage !== THREED_STAGES[i])) {
    problem(`package ${pkg.id}: needs the diffusion models of stages 512 and 1024, or 512, 1024 and 1536, in that order, each with its stage`);
  }
  if (stages.some(f => f.precision !== stages[0]?.precision)) problem(`package ${pkg.id}: every stage model must have the same precision`);
  if (files.some(f => f.slot !== 'diffusion_model' && f.stage !== undefined)) problem(`package ${pkg.id}: stage is only for a diffusion_model file`);
  if (count('clip_vision') !== 1) problem(`package ${pkg.id}: needs exactly one clip_vision file`);
  if (count('background_removal') !== 1) problem(`package ${pkg.id}: needs exactly one background_removal file`);
  validateWorkingGiB(pkg, problem);
}

/** A 3d-from-views package: one diffusion model with no stage, one clip_vision, one vae (the shape decoder), one
 * background_removal, and the working memory the pilot measured. */
function validateViewsPackage(pkg, files, count, problem) {
  if (files.some(f => !VIEWS_SLOTS.includes(f.slot))) problem(`package ${pkg.id}: 3D slots must be one of ${VIEWS_SLOTS.join(', ')}`);
  if (files.some(f => f.stage !== undefined)) problem(`package ${pkg.id}: a 3d-from-views package has no stages`);
  for (const slot of VIEWS_SLOTS) if (count(slot) !== 1) problem(`package ${pkg.id}: needs exactly one ${slot} file`);
  validateWorkingGiB(pkg, problem);
}

/** A 3d-texture package: one diffusion model with no stage, the albedo LoRA then the metallic-roughness LoRA (both loaded, never
 * optional), one embedding (the empty prompt), one vae, one background_removal, and the working memory the pilot measured. */
function validateTexturePackage(pkg, files, count, problem) {
  if (files.some(f => !TEXTURE_SLOTS.includes(f.slot))) problem(`package ${pkg.id}: 3D texture slots must be one of ${TEXTURE_SLOTS.join(', ')}`);
  if (files.some(f => f.stage !== undefined)) problem(`package ${pkg.id}: a 3d-texture package has no stages`);
  if (files.some(f => f.optional !== undefined)) problem(`package ${pkg.id}: a 3d-texture package loads every file; optional is not allowed`);
  const loras = files.filter(f => f.slot === 'lora').map(f => String(f.path ?? ''));
  if (loras.length !== 2 || !/albedo/i.test(loras[0]) || !/metallic_roughness/i.test(loras[1])) {
    problem(`package ${pkg.id}: needs exactly two lora files: albedo, then metallic and roughness`);
  }
  for (const slot of TEXTURE_SLOTS) if (slot !== 'lora' && count(slot) !== 1) problem(`package ${pkg.id}: needs exactly one ${slot} file`);
  validateWorkingGiB(pkg, problem);
}

function validateWorkingGiB(pkg, problem) {
  if (typeof pkg.workingGiB !== 'number' || !Number.isFinite(pkg.workingGiB) || pkg.workingGiB <= 0 || pkg.workingGiB > THREED_WORKING_MAX_GIB) {
    problem(`package ${pkg.id}: workingGiB must be the measured card memory of the run, more than 0 and at most ${THREED_WORKING_MAX_GIB}`);
  }
}

function validateLoraTemplates(entry, templatePaths, problem) {
  const requiredLora = entry.loraRequired === true;
  if (entry.loraRequired !== undefined && entry.loraRequired !== true) {
    problem('loraRequired must be true when present');
  }
  const loraTemplates = entry.workflow?.loraTemplates;
  if (loraTemplates !== undefined
    && (!Array.isArray(loraTemplates)
      || new Set(loraTemplates).size !== loraTemplates.length
      || loraTemplates.some(template => typeof template !== 'string' || !templatePaths.includes(template)))) {
    problem('workflow.loraTemplates must be a subset of workflow.templates without duplicates');
  }
  const imageEditOnly = Array.isArray(entry.tasks) && entry.tasks.length === 1 && entry.tasks[0] === 'image-edit';
  if (requiredLora && !imageEditOnly
    && (!Array.isArray(loraTemplates)
      || loraTemplates.length !== templatePaths.length
      || new Set(loraTemplates).size !== loraTemplates.length
      || templatePaths.some(template => !loraTemplates.includes(template)))) {
    problem('loraRequired outside image-edit-only entries needs workflow.loraTemplates naming every workflow template');
  }
}

/** Bytes loaded in each ComfyUI stage. A non-optional LoRA loads with the diffusion model. */
export function comfyStages(pkg) {
  const files = Array.isArray(pkg?.files) ? pkg.files : [];
  const sum = predicate => files.filter(predicate).reduce((total, f) => total + f.bytes, 0);
  const textEncoderBytes = sum(f => f.slot === 'text_encoder');
  const diffusionBytes = sum(f => f.slot === 'diffusion_model' || (f.slot === 'lora' && f.optional !== true));
  const vaeBytes = sum(f => f.slot === 'vae');
  const depthModelBytes = sum(f => f.slot === 'depth_model');
  const checkpointBytes = sum(f => f.slot === 'checkpoint');
  const audioEncoderBytes = sum(f => f.slot === 'audio_encoder');
  const largestBytes = Math.max(textEncoderBytes, diffusionBytes, vaeBytes, depthModelBytes, checkpointBytes, audioEncoderBytes);
  return { textEncoderBytes, diffusionBytes, vaeBytes, ...(depthModelBytes ? { depthModelBytes } : {}),
    ...(checkpointBytes ? { checkpointBytes } : {}), ...(audioEncoderBytes ? { audioEncoderBytes } : {}), largestBytes };
}

/** Fit one staged ComfyUI entry on the largest NVIDIA CUDA card, trying packages in their validated order. */
export function pickComfyStage(machine, entry, modality, { usedDiskBytes = 0, filesCounted = new Set(), packageId = null } = {}) {
  const no = reason => ({ verdict: 'no-fit', reason, notes: [] });
  if (entry.status === 'held') return no('held');
  // An entry whose ComfyUI support is in no release yet is passed over, so the next entry for the same need is picked,
  // unless the ComfyUI found already meets its floor, or the user's word (--comfyui-patch) says it is a development build
  // that includes the entry's pull request. The memory and system checks come first, so a card too small for it hears
  // that, not the release wait.
  if (entry.minComfyuiUnreleased === true && !comfyuiFloorMet(machine, entry)) {
    const plain = pickComfyStage(machine, { ...entry, minComfyuiUnreleased: undefined }, modality, { usedDiskBytes, filesCounted, packageId });
    if (plain.verdict === 'no-fit' || plain.verdict === 'unknown') return plain;
    const patch = entry.minComfyuiPatch ? `; a ComfyUI development build that includes pull request #${entry.minComfyuiPatch.pr} runs it now (--comfyui-patch ${entry.minComfyuiPatch.pr})` : '';
    return no(`waits for a ComfyUI release (${entry.minComfyui.replace('>=', '')} or newer): ${entry.minComfyuiReason}${patch}`);
  }
  if (modality === 'sound' && !machine.comfyui && packageId === null) return no('ComfyUI not found');
  if (machine.apple || machine.family === 'macos') return no(`no ComfyUI ${modality} route on a Mac yet`);
  if (machine.nvidiaVramUnknown) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  if (!Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  const nvidiaGpus = machine.gpus.filter(g => g.vendor === 'nvidia');
  const gpu = nvidiaGpus.reduce((largest, candidate) => candidate.vramGiB > (largest?.vramGiB ?? -Infinity) ? candidate : largest, null);
  if (!nvidiaGpus.length || machine.backends.cuda !== 'present') return no('not offered without an NVIDIA card with CUDA');
  if (!machine.comfyui && machine.family !== 'linux' && !(machine.family === 'windows' && machine.arch === 'x64')) {
    return no('ComfyUI Desktop unavailable for this system');
  }
  if (nvidiaGpus.some(g => !Number.isFinite(g.vramGiB))) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  const packages = entry.packages.filter(p => packageId === null || p.id === packageId);
  if (!packages.length) return no('missing package');
  let diskBlocked = false;
  let systemMemoryBlocked = false;
  for (const pkg of packages) {
    const stages = comfyStages(pkg);
    const needGiB = modality === '3d' ? pkg.workingGiB + 1 : (stages.largestBytes / GIB) * 1.25 + 1;
    const availableGiB = gpu.vramGiB;
    if (needGiB > availableGiB) continue;
    if ((packageBytes(pkg) / GIB) * 1.1 + 4 > machine.memoryGiB) { systemMemoryBlocked = true; continue; }
    const addedFileBytes = newFileBytes(pkg, filesCounted);
    const diskNeedBytes = addedFileBytes * 1.2;
    if (Number.isFinite(machine.freeDiskGiB) && usedDiskBytes + diskNeedBytes > machine.freeDiskGiB * GIB) {
      diskBlocked = true;
      continue;
    }
    return {
      verdict: 'fits', reason: null, pkg, device: 'cuda', build: null, needGiB, availableGiB,
      downloadBytes: packageBytes(pkg), addedFileBytes, diskNeedBytes,
      notes: [modality === '3d'
        ? `Fit is a heuristic (the card memory the pilot measured for this package + 1 GiB, the package x 1.1 + 4 GiB in system memory), measured on one card only. Download size from the pinned listing (read ${entry.evidence.readOn}).`
        : `Fit is a heuristic (the largest loading stage x 1.25 + 1 GiB on the card, the package x 1.1 + 4 GiB in system memory), unverified. Download size from the pinned listing (read ${entry.evidence.readOn}).`,
        ...(!Number.isFinite(machine.freeDiskGiB) ? ['free disk unknown'] : [])],
    };
  }
  return no(diskBlocked ? 'disk' : systemMemoryBlocked ? 'system memory' : 'memory');
}
