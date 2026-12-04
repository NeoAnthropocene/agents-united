/**
 * Check stable-diffusion.cpp command-line arguments against model and mode rules (D49).
 * Runs nothing and reads nothing from disk or the network.
 *
 *   node check-params.mjs --model <card id> [--mode <mode id>] -- <sd.cpp args...>
 */
import process from 'node:process';

const MODES = Object.freeze(new Set([
  't2i',
  'i2i',
  'inpaint-outpaint',
  'edit-single',
  'edit-multi-ref',
  'control',
  'upscale',
  'transparent-rgba',
  't2v',
  'i2v',
  'first-last-frame',
  'reference-to-video',
  'video-edit-vace',
  'speech-to-video',
  'video-with-audio',
  'multi-shot',
]));

// Published text-to-image-only connectors in docs/models/llada_image.md; editing requires connectors containing SigVQ.
const LLADA_T2I_ONLY_CONNECTORS = Object.freeze([
  'llada-image-connectors.safetensors',
  'llada-image-turbo-connectors.safetensors',
]);

const MODELS = Object.freeze({
  // Card: references/models/z-image-turbo.md (sources there, read 2026-11-30). Guidance 0 for Turbo (maker README), so a negative prompt is ignored.
  // No size multiple and no size range: the maker states neither for Turbo (the pixel range in its README is for the base model), and the
  // pinned recipe z-image-turbo.json has no size_multiple.
  'z-image-turbo': Object.freeze({
    video: false,
    ignoresNegative: true,
    sizeMultiple: null,
    sizeMultipleSeverity: 'block',
    buckets: null,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
  }),

  // Card: references/models/flux2-klein-4b.md (sources there, read 2026-11-30). Multiple 16 from the pinned recipe flux2-klein-4b.json; minimum side
  // and the four-megapixel output limit from the BFL docs; guidance 1 (maker card), so a negative prompt is ignored. No bucket list: none is sourced.
  'flux2-klein-4b': Object.freeze({
    video: false,
    ignoresNegative: true,
    sizeMultiple: 16,
    sizeMultipleSeverity: 'block',
    buckets: null,
    sizeRange: Object.freeze({ minSide: 64, minArea: null, maxArea: 4_000_000 }),
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
  }),

  // Card: references/models/qwen-image.md (sources there, read 2026-11-30). Buckets from the maker's model card and README, which disagree on the
  // four-to-three pair, so both pairs are listed. No size multiple: neither the maker nor the pinned recipe qwen-image.json states one.
  'qwen-image': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: null,
    sizeMultipleSeverity: 'block',
    buckets: Object.freeze(['1328x1328', '1664x928', '928x1664', '1472x1140', '1140x1472', '1472x1104', '1104x1472', '1584x1056', '1056x1584']),
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
  }),

  // Card: references/models/qwen-image-edit.md (sources there, read 2026-11-30). No size multiple or buckets: the maker states neither for edits
  // (the output follows the first reference).
  // [S4] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/qwen_image_edit.md, MIT, read 2026-11-30 (the 2511 flag "must be enabled; otherwise, image editing quality will degrade significantly").
  'qwen-image-edit': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: null,
    sizeMultipleSeverity: 'block',
    buckets: null,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([
      Object.freeze({
        key: 'qwen_image_zero_cond_t',
        value: 'true',
        message: 'qwen-image-edit is the 2511 release, which needs --model-args qwen_image_zero_cond_t=true; the runtime docs say editing quality degrades significantly without it.',
      }),
    ]),
    requiresWanPair: false,
  }),

  // Card: references/models/sdxl.md (sources there, read 2026-11-30). Multiple 64 from the pinned recipe sdxl-checkpoint.json and the SDXL paper
  // (buckets vary height and width in multiples of 64); buckets from the paper's multi-aspect table, as on the card.
  sdxl: Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: 64,
    sizeMultipleSeverity: 'block',
    buckets: Object.freeze(['1024x1024', '1152x896', '896x1152', '1216x832', '832x1216', '1344x768', '768x1344', '1536x640', '640x1536']),
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
  }),

  // Card: references/models/wan22-a14b.md | [S5] https://github.com/Wan-Video/Wan2.2, Apache-2.0;
  // [S7] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30; recipes wan22-t2v.json, wan22-i2v.json, wan21-t2v.json (size_multiple 16, frame_step 4, frame_offset 1) in tests/fixtures/sdcpp-recipes/master-1117-0d71f96.
  // Multiple 16, four buckets, 4n+1 frames rule, and MoE pair (--diffusion-model low-noise, --high-noise-diffusion-model high-noise) are verified.
  'wan22-a14b': Object.freeze({
    video: true,
    ignoresNegative: false,
    sizeMultiple: 16,
    sizeMultipleSeverity: 'block',
    buckets: Object.freeze(['832x480', '480x832', '1280x720', '720x1280']),
    sizeRange: null,
    framesRule: Object.freeze({ mod: 4, rem: 1, label: '4n+1' }),
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: true,
  }),

  // Card: references/models/wan22-a14b.md, section "TI2V-5B" (the VID-1 stack's promptGuide target).
  // [S9] https://raw.githubusercontent.com/Wan-Video/Wan2.2/1ea34ff48f87168174e12956e200b1d908b1c5ff/wan/configs/wan_ti2v_5B.py (sample_fps, vae_stride times patch_size);
  // [S12] .../wan/configs/__init__.py SUPPORTED_SIZES for ti2v-5B; recipe wan22-ti2v-5b.json (size_multiple 32, frame_step 4, frame_offset 1).
  // One dense model: no high-noise file. A size off the grid is blocked (the recipe's size_multiple); a size off the maker's two sizes or a rate other than the maker's inference default warns.
  'wan22-ti2v-5b': Object.freeze({
    video: true,
    ignoresNegative: false,
    sizeMultiple: 32,
    sizeMultipleSeverity: 'block',
    buckets: Object.freeze(['1280x704', '704x1280']),
    sizeRange: null,
    framesRule: Object.freeze({ mod: 4, rem: 1, label: '4n+1' }),
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    // Pinned common.cpp validate() wants a model or a diffusion model; recipe wan22-ti2v-5b.json requires t5xxl and one of vae or tae.
    requiredFiles: Object.freeze(['model', 't5xxl', 'vae-or-tae']),
    fps: 24,
  }),

  // Card: references/models/wan21-1-3b.md | [S4] https://github.com/Wan-Video/Wan2.1, Apache-2.0;
  // [S7] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/wan.md, MIT, read 2026-11-30; recipes wan22-t2v.json, wan22-i2v.json, wan21-t2v.json (size_multiple 16, frame_step 4, frame_offset 1) in tests/fixtures/sdcpp-recipes/master-1117-0d71f96.
  // Multiple 16, 480p buckets (1.3B is stable only at 480p), and 4n+1 frames rule are verified.
  'wan21-1-3b': Object.freeze({
    video: true,
    ignoresNegative: false,
    sizeMultiple: 16,
    sizeMultipleSeverity: 'block',
    buckets: Object.freeze(['832x480', '480x832']),
    sizeRange: null,
    framesRule: Object.freeze({ mod: 4, rem: 1, label: '4n+1' }),
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
  }),

  // Card: references/models/ltx25.md | [S6] https://github.com/Lightricks/LTX-2, Apache-2.0;
  // [S7] https://raw.githubusercontent.com/leejet/stable-diffusion.cpp/0d71f963af9c94941f4a67e8ea145935651dd756/docs/models/ltx2.md, MIT, read 2026-11-30; recipe ltx25-dev.json (size_multiple 32, frame_step 8, frame_offset 1) in tests/fixtures/sdcpp-recipes/master-1117-0d71f96.
  // The pinned runtime docs (docs/models/ltx2.md) give -W 1280 -H 720 as their own example, while the recipe ltx25-dev.json states size_multiple 32, so sizeMultipleSeverity is 'warn' for ltx25.
  // Multiple 32 and the 8n+1 frame rule from the pinned recipe ltx25-dev.json. No bucket list and no two-stage multiple: neither is sourced.
  ltx25: Object.freeze({
    video: true,
    ignoresNegative: false,
    sizeMultiple: 32,
    sizeMultipleSeverity: 'warn',
    buckets: null,
    sizeRange: null,
    framesRule: Object.freeze({ mod: 8, rem: 1, label: '8n+1' }),
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
  }),

  // PRM-2 batch 1. Card: references/models/chroma.md (sources there, read 2026-11-30). No size multiple (the pinned recipe chroma.json has none)
  // and no buckets (the maker lists none); the negative prompt is used.
  chroma: Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: null,
    sizeMultipleSeverity: 'block',
    buckets: null,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
  }),

  // Card: references/models/ernie-image.md (sources there, read 2026-11-30). The base model only: multiple 16 from the pinned recipe
  // ernie-image.json; the seven sizes the maker's card lists. ERNIE-Image-Turbo (guidance 1, negative prompt ignored) is not covered.
  'ernie-image': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: 16,
    sizeMultipleSeverity: 'block',
    buckets: Object.freeze(['1024x1024', '848x1264', '1264x848', '768x1376', '1376x768', '896x1200', '1200x896']),
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
  }),

  // Card: references/models/longcat-image.md (sources there, read 2026-11-30). No size multiple (the pinned recipe longcat-image.json has
  // none) and no bucket list (the maker gives one example size only); the negative prompt is used.
  'longcat-image': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: null,
    sizeMultipleSeverity: 'block',
    buckets: null,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
  }),

  // PRM-2 batch 2. Card: references/models/qwen-image-21.md. Both pinned recipes use the same multiple and default size.
  // Both maker pages list the same buckets. The generic unit-CFG warning applies when guidance is explicitly set to one.
  'qwen-image-21': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: 32,
    sizeMultipleSeverity: 'block',
    buckets: Object.freeze(['2048x2048', '2400x1792', '1792x2400', '2528x1696', '1696x2528', '2752x1536', '1536x2752']),
    recipeDefaultSize: '1024x1024',
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    requiredFiles: Object.freeze(['model', 'llm', 'vae-or-tae']),
  }),
  'qwen-image-21-turbo': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: 32,
    sizeMultipleSeverity: 'block',
    buckets: Object.freeze(['2048x2048', '2400x1792', '1792x2400', '2528x1696', '1696x2528', '2752x1536', '1536x2752']),
    recipeDefaultSize: '1024x1024',
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    requiredFiles: Object.freeze(['model', 'llm', 'vae-or-tae']),
    requiresTurboSigmas: true,
  }),

  // Card: references/models/qwen-image-layered.md. The pinned recipe gives no size multiple; the maker gives scalar resolutions.
  'qwen-image-layered': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: null,
    sizeMultipleSeverity: 'block',
    buckets: null,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    requiredFiles: Object.freeze(['model', 'llm', 'vae']),
    requiresSourceRef: true,
    layerCountFlag: true,
  }),

  // PRM-2 batch 3. Card: references/models/sd-turbo.md (sources there, read 2026-12-03).
  // Maker card (stabilityai/sd-turbo README): guidance disabled (so the negative prompt is unused; the generic unit-CFG warning covers it), 1 to 4 steps, preferably 512x512.
  // Pinned recipe sd-turbo.json: size_multiple 64, cfg_scale 1, steps 1, 512x512.
  'sd-turbo': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: 64,
    sizeMultipleSeverity: 'block',
    buckets: Object.freeze(['512x512']),
    preferredSize: true,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    sampling: Object.freeze({ stepsMax: 4, cfg: 1, severity: 'warn' }),
  }),

  // Card: references/models/sdxl-turbo.md (sources there, read 2026-12-03).
  // Maker card (stabilityai/sdxl-turbo README): guidance disabled (so the negative prompt is unused; the generic unit-CFG warning covers it), 1 to 4 steps, preferably 512x512.
  // Pinned recipe sdxl-turbo.json: size_multiple 64, cfg_scale 1, steps 1, 512x512.
  'sdxl-turbo': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: 64,
    sizeMultipleSeverity: 'block',
    buckets: Object.freeze(['512x512']),
    preferredSize: true,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    sampling: Object.freeze({ stepsMax: 4, cfg: 1, severity: 'warn' }),
  }),

  // Card: references/models/sdxs.md (sources there, read 2026-12-03).
  // Maker card (IDKiro/sdxs-512-dreamshaper README): 1 inference step, guidance_scale 0 (unit CFG in the runtime; the generic unit-CFG warning covers a negative prompt), no size statement.
  // Runtime doc (docs/models/distilled_sd.md): --steps 1 and --cfg-scale 1 are mandatory. Pinned recipe sdxs.json: size_multiple 64.
  sdxs: Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: 64,
    sizeMultipleSeverity: 'block',
    buckets: null,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    sampling: Object.freeze({ steps: 1, cfg: 1, severity: 'block' }),
  }),

  // PRM-2 batch 4.
  // Card: references/models/z-image.md (sources there, read 2026-12-04). Undistilled base: negative prompt active; z-image.json has no size_multiple and maker states none.
  // Maker README: Resolution 512x512 to 2048x2048 (total pixel area, any aspect ratio) and Guidance scale 3.0 - 5.0; no step warning because z-image.json defaults to 20 steps.
  'z-image': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: null,
    sizeMultipleSeverity: 'block',
    buckets: null,
    sizeRange: Object.freeze({ minSide: null, minArea: 512 * 512, maxArea: 2048 * 2048 }),
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    requiredFiles: Object.freeze(['diffusion-model', 'llm', 'vae-or-tae']),
    llmLabel: 'Qwen3 text encoder',
    sampling: Object.freeze({ cfgMin: 3, cfgMax: 5, severity: 'warn' }),
  }),

  // Card: references/models/ovis-image.md (sources there, read 2026-12-04). ovis-image.json has no size_multiple and maker states none.
  'ovis-image': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: null,
    sizeMultipleSeverity: 'block',
    buckets: null,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    requiredFiles: Object.freeze(['diffusion-model', 'llm', 'vae-or-tae']),
    llmLabel: 'Ovis 2.5 text encoder',
  }),

  // Card: references/models/llada-image.md (sources there, read 2026-12-04). Multiple 16 in llada-image.json and docs/models/llada_image.md;
  // editing requires dimensions divisible by 32 and Base edits at 1024x1024 (at 512x512 Base returns the reference nearly unchanged).
  'llada-image': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: 16,
    sizeMultipleSeverity: 'block',
    editSizeMultiple: 32,
    editRecommendedSize: '1024x1024',
    buckets: null,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    requiredFiles: Object.freeze(['diffusion-model', 'llm', 'tokenizer', 'connectors', 'vae-or-tae']),
    editDisallowedConnectors: LLADA_T2I_ONLY_CONNECTORS,
    llmLabel: 'matching LLaDA2 text encoder of the same checkpoint',
  }),

  // Card: references/models/llada-image.md, section "Turbo" (sources there, read 2026-12-04).
  // docs/models/llada_image.md: use 4 steps and --cfg-scale 1.0 for LLaDA-Image-Turbo (guidance distilled away; higher CFG degrades output);
  // llada-image-turbo.json: size_multiple 16, steps 4, cfg_scale 1; editing requires dimensions divisible by 32.
  'llada-image-turbo': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: 16,
    sizeMultipleSeverity: 'block',
    editSizeMultiple: 32,
    buckets: null,
    sizeRange: null,
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    requiredFiles: Object.freeze(['diffusion-model', 'llm', 'tokenizer', 'connectors', 'vae-or-tae']),
    editDisallowedConnectors: LLADA_T2I_ONLY_CONNECTORS,
    llmLabel: 'matching LLaDA2 text encoder of the same checkpoint',
    sampling: Object.freeze({ stepsMin: 2, stepsMax: 4, cfg: 1, severity: 'warn' }),
  }),

  // Card: references/models/moss-image.md (sources there, read 2026-12-04). Multiple 16 in moss-image-base.json, moss-image-sft.json, docs/models/moss_image.md and maker guide.
  // Maker User Guide extrapolates from 0.25M (512x512) to 4M (2K); use 512*512 and 2048*2048 as the total pixel area bounds.
  'moss-image': Object.freeze({
    video: false,
    ignoresNegative: false,
    sizeMultiple: 16,
    sizeMultipleSeverity: 'block',
    buckets: null,
    sizeRange: Object.freeze({ minSide: null, minArea: 512 * 512, maxArea: 2048 * 2048 }),
    framesRule: null,
    requiredModelArgs: Object.freeze([]),
    requiresWanPair: false,
    requiredFiles: Object.freeze(['diffusion-model', 'llm', 'tokenizer', 'vae-or-tae']),
    llmLabel: 'Qwen3.5 9B text encoder',
  }),
});

function usageError(message) {
  process.stderr.write(`Usage: node check-params.mjs --model <card id> [--mode <mode id>] -- <sd.cpp args...>\n${message}\n`);
  return 2;
}

function parsePositiveInt(raw) {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function parseCliOptions(optArgs) {
  let model;
  let mode;
  for (let i = 0; i < optArgs.length; i += 1) {
    const arg = optArgs[i];
    if (arg === '--model' || arg === '--mode') {
      if (i + 1 >= optArgs.length) return { error: `Missing value for ${arg}.` };
      const val = optArgs[i + 1];
      if (arg === '--model') model = val;
      else mode = val;
      i += 1;
    } else if (arg.startsWith('--model=')) {
      model = arg.slice('--model='.length);
    } else if (arg.startsWith('--mode=')) {
      mode = arg.slice('--mode='.length);
    } else {
      return { error: `Unknown option or unexpected argument before --: ${arg}` };
    }
  }
  if (!model) return { error: 'Missing required --model option.' };
  if (!Object.hasOwn(MODELS, model)) {
    return { error: `Unknown model "${model}". Expected one of: ${Object.keys(MODELS).join(', ')}.` };
  }
  if (mode !== undefined && !MODES.has(mode)) {
    return { error: `Unknown mode "${mode}". Expected one of: ${[...MODES].join(', ')}.` };
  }
  return { model, mode };
}

const SINGLE_VALUE_FLAGS = new Map([
  ['-W', 'width'],
  ['--width', 'width'],
  ['-H', 'height'],
  ['--height', 'height'],
  ['-M', 'sdMode'],
  ['--mode', 'sdMode'],
  ['-n', 'negativePrompt'],
  ['--negative-prompt', 'negativePrompt'],
  ['-i', 'initImg'],
  ['--init-img', 'initImg'],
  ['--end-img', 'endImg'],
  ['--video-frames', 'videoFrames'],
  ['--fps', 'fps'],
  ['--steps', 'steps'],
  ['--cfg-scale', 'cfgScale'],
  ['--diffusion-model', 'diffusionModel'],
  ['-m', 'modelPath'],
  ['--model', 'modelPath'],
  ['--t5xxl', 't5xxl'],
  ['--vae', 'vae'],
  ['--llm', 'llm'],
  ['--sigmas', 'sigmas'],
  ['--qwen-image-layers', 'qwenImageLayers'],
  ['--tae', 'tae'],
  ['--taesd', 'tae'],
  ['--high-noise-diffusion-model', 'highNoiseDiffusionModel'],
]);

// Scoped to models whose requiredFiles use these slots so existing ids keep their exact 030dc85b CLI parsing.
const SCOPED_FILE_FLAGS = new Map([
  ['--tokenizer', Object.freeze({ key: 'tokenizer', slot: 'tokenizer' })],
  ['--embeddings-connectors', Object.freeze({ key: 'connectors', slot: 'connectors' })],
]);

// Required file slots whose flags treat a following CLI option (e.g. --tokenizer --offload-to-cpu) as a missing value.
const SLOT_TO_FILE_KEYS = Object.freeze({
  'diffusion-model': Object.freeze(['diffusionModel']),
  llm: Object.freeze(['llm']),
  'vae-or-tae': Object.freeze(['vae', 'tae']),
  vae: Object.freeze(['vae']),
  tokenizer: Object.freeze(['tokenizer']),
  connectors: Object.freeze(['connectors']),
});

// cfgScale is here so a following flag is reported as a missing value, not read as the value (Copilot review of PRM-2 batch 3); it is not a whole-number field.
const NUMERIC_VALUE_KEYS = new Set(['width', 'height', 'videoFrames', 'fps', 'steps', 'cfgScale']);

const NUMERIC_FIELDS = Object.freeze([
  Object.freeze({ key: 'width', label: '-W/--width' }),
  Object.freeze({ key: 'height', label: '-H/--height' }),
  Object.freeze({ key: 'videoFrames', label: '--video-frames' }),
  Object.freeze({ key: 'fps', label: '--fps' }),
  Object.freeze({ key: 'steps', label: '--steps' }),
]);

const ARRAY_VALUE_FLAGS = new Map([
  ['-r', 'refImages'],
  ['--ref-image', 'refImages'],
  ['--model-args', 'modelArgs'],
]);

function parseSdArgs(sdArgs, spec) {
  const requiredSlots = new Set(spec.requiredFiles ?? []);
  const requiredFileKeys = new Set();
  for (const slot of requiredSlots) {
    for (const key of SLOT_TO_FILE_KEYS[slot] ?? []) requiredFileKeys.add(key);
  }
  const parsed = {
    width: undefined,
    height: undefined,
    sdMode: undefined,
    negativePrompt: undefined,
    initImg: undefined,
    endImg: undefined,
    refImages: [],
    videoFrames: undefined,
    fps: undefined,
    steps: undefined,
    cfgScale: undefined,
    modelArgs: [],
    diffusionModel: undefined,
    highNoiseDiffusionModel: undefined,
    modelPath: undefined,
    t5xxl: undefined,
    vae: undefined,
    tae: undefined,
    llm: undefined,
    tokenizer: undefined,
    connectors: undefined,
    sigmas: undefined,
    qwenImageLayers: undefined,
    equalsForms: [],
    missingValues: [],
    missingKeys: new Set(),
    // Every value given to a numeric flag, in order: the pinned runtime parses each one and fails on an invalid one.
    numericValues: Object.create(null),
  };

  for (let i = 0; i < sdArgs.length; i += 1) {
    const arg = sdArgs[i];
    // The pinned CLI matches whole option tokens, so --name=value is an unknown argument there.
    if (arg.startsWith('--') && arg.includes('=')) {
      parsed.equalsForms.push(arg);
      continue;
    }
    const flag = arg;

    if (flag === '-p' || flag === '--prompt') {
      if (i + 1 >= sdArgs.length) parsed.missingValues.push(flag);
      else i += 1;
      continue;
    }

    const scopedFile = SCOPED_FILE_FLAGS.get(flag);
    const singleKey = scopedFile
      ? (requiredSlots.has(scopedFile.slot) ? scopedFile.key : undefined)
      : SINGLE_VALUE_FLAGS.get(flag);
    if (singleKey) {
      const rejectOptionValue = NUMERIC_VALUE_KEYS.has(singleKey) || requiredFileKeys.has(singleKey);
      if (i + 1 >= sdArgs.length) {
        parsed.missingValues.push(flag);
        parsed.missingKeys.add(singleKey);
      } else if (rejectOptionValue && /^--?[A-Za-z]/.test(sdArgs[i + 1])) {
        parsed.missingValues.push(flag);
        parsed.missingKeys.add(singleKey);
      } else {
        parsed[singleKey] = sdArgs[i + 1];
        if (NUMERIC_VALUE_KEYS.has(singleKey)) (parsed.numericValues[singleKey] ??= []).push(sdArgs[i + 1]);
        i += 1;
      }
      continue;
    }

    const arrayKey = ARRAY_VALUE_FLAGS.get(flag);
    if (arrayKey) {
      if (i + 1 >= sdArgs.length) {
        parsed.missingValues.push(flag);
        parsed.missingKeys.add(arrayKey);
      } else {
        parsed[arrayKey].push(sdArgs[i + 1]);
        i += 1;
      }
    }
  }

  return parsed;
}

function nearestMultiplePair(n, multiple) {
  const down = Math.floor(n / multiple) * multiple;
  const up = Math.ceil(n / multiple) * multiple;
  if (down <= 0) return String(up);
  return `${down} or ${up}`;
}

function nearestFrameCounts(n, mod, rem) {
  const offset = (((n - rem) % mod) + mod) % mod;
  const down = n - offset;
  const up = down + mod;
  return down >= 1 ? `${down} or ${up}` : String(up);
}

function basename(filePath) {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] ?? filePath;
}

function hasValue(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function inferMode(spec, parsed) {
  if (spec.video) {
    if (hasValue(parsed.endImg)) return 'first-last-frame';
    if (hasValue(parsed.initImg)) return 'i2v';
    return 't2v';
  }
  const refCount = parsed.refImages.filter(hasValue).length;
  if (refCount >= 2) return 'edit-multi-ref';
  if (refCount === 1) return 'edit-single';
  if (hasValue(parsed.initImg)) return 'i2i';
  return 't2i';
}

function checkMissingValues(parsed, block) {
  for (const flag of parsed.missingValues) {
    block.push({
      rule: 'missing-value',
      message: `Flag ${flag} requires a value.`,
    });
  }
}

function checkEqualsForms(parsed, block) {
  for (const token of parsed.equalsForms) {
    const name = token.slice(0, token.indexOf('='));
    block.push({
      rule: 'option-equals-form',
      message: `${token} is not read by the pinned CLI, which matches whole option tokens; pass the value as the next argument (${name} <value>).`,
    });
  }
}

function checkRequiredFiles(spec, mode, parsed, block) {
  const want = spec.requiredFiles ?? [];
  if (want.includes('model') && !hasValue(parsed.diffusionModel) && !hasValue(parsed.modelPath) && !parsed.missingKeys.has('diffusionModel') && !parsed.missingKeys.has('modelPath')) {
    block.push({
      rule: 'diffusion-model-missing',
      message: 'Pass the model file with --diffusion-model (or the full model with -m/--model); the CLI stops without one.',
    });
  }
  if (want.includes('diffusion-model') && !hasValue(parsed.diffusionModel) && !parsed.missingKeys.has('diffusionModel')) {
    block.push({
      rule: 'diffusion-model-missing',
      message: 'Pass the diffusion model file with --diffusion-model; the pinned recipe requires the diffusion_model slot (-m/--model does not fill it).',
    });
  }
  if (want.includes('t5xxl') && !hasValue(parsed.t5xxl) && !parsed.missingKeys.has('t5xxl')) {
    block.push({
      rule: 't5xxl-missing',
      message: 'Pass the UMT5-XXL text encoder with --t5xxl; the pinned recipe lists it as required.',
    });
  }
  if (want.includes('vae-or-tae') && !hasValue(parsed.vae) && !hasValue(parsed.tae) && !parsed.missingKeys.has('vae') && !parsed.missingKeys.has('tae')) {
    block.push({
      rule: 'vae-missing',
      message: 'Pass the VAE file with --vae (or --tae); the pinned recipe requires one of them.',
    });
  }
  if (want.includes('vae') && !hasValue(parsed.vae) && !parsed.missingKeys.has('vae')) {
    block.push({
      rule: 'vae-missing',
      message: 'Pass the VAE file with --vae; the pinned recipe lists the dedicated VAE slot as required and --tae does not fill it.',
    });
  }
  if (want.includes('llm') && !hasValue(parsed.llm) && !parsed.missingKeys.has('llm')) {
    block.push({
      rule: 'llm-missing',
      message: `Pass the ${spec.llmLabel ?? 'Qwen2.5-VL text encoder'} with --llm; the pinned recipe lists it as required.`,
    });
  }
  if (want.includes('tokenizer') && !hasValue(parsed.tokenizer) && !parsed.missingKeys.has('tokenizer')) {
    block.push({
      rule: 'tokenizer-missing',
      message: 'Pass the external tokenizer.json with --tokenizer; the pinned recipe lists it as required.',
    });
  }
  if (want.includes('connectors') && !hasValue(parsed.connectors) && !parsed.missingKeys.has('connectors')) {
    block.push({
      rule: 'connectors-missing',
      message: 'Pass the matching connectors file with --embeddings-connectors; the pinned recipe lists it as required.',
    });
  }
  if (
    (mode === 'edit-single' || mode === 'edit-multi-ref') &&
    spec.editDisallowedConnectors &&
    hasValue(parsed.connectors)
  ) {
    const file = basename(parsed.connectors.trim());
    if (spec.editDisallowedConnectors.includes(file)) {
      block.push({
        rule: 'connectors-no-sigvq',
        message: `Editing requires connectors that include the SigVQ encoder (${file} is text-to-image only): pass the matching -edit file (llada-image-connectors-edit.safetensors or llada-image-turbo-connectors-edit.safetensors) or a self-built file with sigvq.`,
      });
    }
  }
}

function checkQwenInputs(spec, parsed, block) {
  if (spec.requiresTurboSigmas && !hasValue(parsed.sigmas) && !parsed.missingKeys.has('sigmas')) {
    block.push({
      rule: 'turbo-sigmas-missing',
      message: 'The runtime doc says to select the Turbo\'s fixed sigma schedule with --sigmas qwen-image-2.1-turbo (an explicit comma list also works).',
    });
  }
  if (spec.requiresSourceRef && !parsed.refImages.some(ref => hasValue(ref) && !ref.trim().startsWith('-'))) {
    block.push({
      rule: 'reference-missing',
      message: 'This model decomposes a given image and needs a source image in every mode: pass -r or --ref-image with a file path.',
    });
  }
  if (spec.layerCountFlag && parsed.qwenImageLayers !== undefined && parsePositiveInt(parsed.qwenImageLayers) === null) {
    block.push({
      rule: 'invalid-number',
      message: `--qwen-image-layers must be a positive integer (got "${parsed.qwenImageLayers}").`,
    });
  }
}

// A plain decimal, as written on the cards: the checker does not try to mirror every form std::stof accepts (0x1, 1e0, 1junk), so it refuses them.
const PLAIN_DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;

function checkNumericFlags(parsed, block) {
  for (const { key, label } of NUMERIC_FIELDS) {
    for (const raw of parsed.numericValues[key] ?? []) {
      if (parsePositiveInt(raw) === null) {
        block.push({
          rule: 'invalid-number',
          message: `${label} must be a positive integer (got "${raw}").`,
        });
      }
    }
  }
  for (const raw of parsed.numericValues.cfgScale ?? []) {
    if (!PLAIN_DECIMAL.test(raw.trim())) {
      block.push({
        rule: 'invalid-number',
        message: `--cfg-scale must be a plain decimal number (got "${raw}"); the runtime fails on a value it cannot parse and reads forms such as 0b1 differently.`,
      });
    }
  }
}

function checkSizeMultiple(spec, mode, parsed, block, warn) {
  const isEditMode = mode === 'edit-single' || mode === 'edit-multi-ref';
  const multiple = isEditMode && spec.editSizeMultiple != null ? spec.editSizeMultiple : spec.sizeMultiple;
  if (multiple === null) return false;
  const bad = [];
  if (parsed.width !== undefined) {
    const w = parsePositiveInt(parsed.width);
    if (w !== null && w % multiple !== 0) {
      bad.push(`-W ${parsed.width} (nearest: ${nearestMultiplePair(w, multiple)})`);
    }
  }
  if (parsed.height !== undefined) {
    const h = parsePositiveInt(parsed.height);
    if (h !== null && h % multiple !== 0) {
      bad.push(`-H ${parsed.height} (nearest: ${nearestMultiplePair(h, multiple)})`);
    }
  }
  if (bad.length > 0) {
    const target = (spec.sizeMultipleSeverity ?? 'block') === 'warn' ? warn : block;
    target.push({
      rule: 'size-multiple',
      message: `Width and height must be multiples of ${multiple}: ${bad.join(', ')}.`,
    });
    return true;
  }
  return false;
}

function checkFrames(spec, parsed, block, warn) {
  if (spec.video && parsed.videoFrames === undefined) {
    if (!parsed.missingKeys.has('videoFrames')) {
      warn.push({
        rule: 'frames-missing',
        message: "Set --video-frames explicitly (the runtime's default is used otherwise).",
      });
    }
    return;
  }
  if (spec.framesRule && parsed.videoFrames !== undefined) {
    const n = parsePositiveInt(parsed.videoFrames);
    if (n !== null && (n - spec.framesRule.rem) % spec.framesRule.mod !== 0) {
      const hint = `nearest valid counts: ${nearestFrameCounts(n, spec.framesRule.mod, spec.framesRule.rem)}`;
      block.push({
        rule: 'frames-rule',
        message: `--video-frames ${parsed.videoFrames} does not follow ${spec.framesRule.label} (${hint}).`,
      });
    }
  }
}

function checkSampling(spec, parsed, block, warn) {
  const sampling = spec.sampling;
  if (!sampling) return;
  const isBlock = sampling.severity === 'block';
  const target = isBlock ? block : warn;

  if (!parsed.missingKeys.has('steps')) {
    if (sampling.steps !== undefined) {
      if (parsed.steps === undefined) {
        target.push({
          rule: 'steps-fixed',
          message: `The runtime doc states --steps ${sampling.steps} is mandatory for this model; omitting --steps runs the runtime default of 20 steps.`,
        });
      } else {
        const stepsNum = parsePositiveInt(parsed.steps);
        if (stepsNum !== null && stepsNum !== sampling.steps) {
          target.push({
            rule: 'steps-fixed',
            message: `The runtime doc states --steps ${sampling.steps} is mandatory for this model (got --steps ${parsed.steps}).`,
          });
        }
      }
    } else if (sampling.stepsMax !== undefined) {
      const stepsMin = sampling.stepsMin ?? 1;
      if (parsed.steps === undefined) {
        target.push({
          rule: 'steps-unusual',
          message: `The maker states sampling in ${stepsMin} to ${sampling.stepsMax} steps; omitting --steps runs the runtime default of 20 steps.`,
        });
      } else {
        const stepsNum = parsePositiveInt(parsed.steps);
        if (stepsNum !== null && (stepsNum < stepsMin || stepsNum > sampling.stepsMax)) {
          target.push({
            rule: 'steps-unusual',
            message: `The maker states sampling in ${stepsMin} to ${sampling.stepsMax} steps (got --steps ${parsed.steps}).`,
          });
        }
      }
    }
  }

  if (sampling.cfg !== undefined && !parsed.missingKeys.has('cfgScale')) {
    const cfgNum = parsed.cfgScale !== undefined && parsed.cfgScale.trim() !== ''
      ? Number(parsed.cfgScale)
      : null;
    const cfgOk = cfgNum !== null && Number.isFinite(cfgNum) && cfgNum === sampling.cfg;
    if (!cfgOk) {
      const rule = isBlock ? 'cfg-fixed' : 'cfg-unusual';
      const reason = isBlock
        ? `The runtime doc states --cfg-scale ${sampling.cfg} is mandatory for this model`
        : `The maker disables guidance and the pinned recipe sets --cfg-scale ${sampling.cfg}`;
      const detail = parsed.cfgScale === undefined
        ? 'omitting --cfg-scale runs the runtime default of cfg 7.0'
        : `got --cfg-scale ${parsed.cfgScale}`;
      target.push({
        rule,
        message: `${reason} (${detail}).`,
      });
    }
  }

  if (
    sampling.cfgMin !== undefined &&
    sampling.cfgMax !== undefined &&
    parsed.cfgScale !== undefined &&
    !parsed.missingKeys.has('cfgScale')
  ) {
    const trimmed = parsed.cfgScale.trim();
    if (PLAIN_DECIMAL.test(trimmed)) {
      const cfgNum = Number(trimmed);
      if (Number.isFinite(cfgNum) && (cfgNum < sampling.cfgMin || cfgNum > sampling.cfgMax)) {
        target.push({
          rule: 'cfg-unusual',
          message: `The maker recommends --cfg-scale in ${sampling.cfgMin.toFixed(1)} to ${sampling.cfgMax.toFixed(1)} (got --cfg-scale ${parsed.cfgScale}).`,
        });
      }
    }
  }
}

function checkRequiredModelArgs(spec, parsed, block) {
  if (spec.requiredModelArgs.length === 0) return;
  const entries = new Map();
  for (const entry of parsed.modelArgs) {
    for (const token of entry.split(/[\s,]+/)) {
      if (!token) continue;
      const eq = token.indexOf('=');
      if (eq > 0) {
        entries.set(token.slice(0, eq), token.slice(eq + 1));
      }
    }
  }
  for (const req of spec.requiredModelArgs) {
    const actual = entries.get(req.key);
    if (actual === undefined || actual.toLowerCase() !== req.value.toLowerCase()) {
      block.push({
        rule: 'required-flag',
        message: req.message,
      });
    }
  }
}

function checkWanPair(spec, parsed, block) {
  if (!spec.requiresWanPair) return;
  const low = parsed.diffusionModel?.trim() || '';
  const high = parsed.highNoiseDiffusionModel?.trim() || '';
  if (!low || !high) {
    block.push({
      rule: 'wan-pair-missing',
      message: 'Wan 2.2 A14B requires both --diffusion-model (low-noise) and --high-noise-diffusion-model (high-noise).',
    });
  }
  const lowBase = low ? basename(low) : '';
  const highBase = high ? basename(high) : '';
  const swappedLow = Boolean(lowBase && /high[-_ ]?noise/i.test(lowBase));
  const swappedHigh = Boolean(highBase && /low[-_ ]?noise/i.test(highBase));
  if (swappedLow || swappedHigh) {
    block.push({
      rule: 'wan-files-swapped',
      message: 'Wan 2.2 A14B files are swapped: pass the low-noise file to --diffusion-model and the high-noise file to --high-noise-diffusion-model.',
    });
  }
}

function checkVideoAndInputs(spec, mode, parsed, block) {
  const hasInit = hasValue(parsed.initImg);
  const hasEnd = hasValue(parsed.endImg);
  const refCount = parsed.refImages.filter(hasValue).length;

  if (spec.video && parsed.sdMode !== 'vid_gen') {
    block.push({
      rule: 'video-mode-missing',
      message: 'Video models require -M vid_gen.',
    });
  }
  if (mode === 'i2v' && !hasInit) {
    block.push({
      rule: 'input-image-missing',
      message: 'Mode i2v requires a starting image via -i or --init-img.',
    });
  } else if (mode === 'first-last-frame' && (!hasInit || !hasEnd)) {
    const missing = [];
    if (!hasInit) missing.push('--init-img');
    if (!hasEnd) missing.push('--end-img');
    block.push({
      rule: 'input-image-missing',
      message: `Mode first-last-frame requires both --init-img and --end-img (missing: ${missing.join(', ')}).`,
    });
  } else if ((mode === 'i2i' || mode === 'inpaint-outpaint') && !hasInit) {
    block.push({
      rule: 'input-image-missing',
      message: `Mode ${mode} requires an input image via -i or --init-img.`,
    });
  } else if ((mode === 'edit-single' || mode === 'edit-multi-ref') && refCount === 0) {
    block.push({
      rule: 'reference-missing',
      message: `Mode ${mode} requires at least one reference image via -r or --ref-image.`,
    });
  }
}

function checkWarnings(spec, mode, parsed, hasSizeMultipleError, warn) {
  if (parsed.negativePrompt !== undefined && parsed.negativePrompt.trim().length > 0) {
    const cfgNum = parsed.cfgScale !== undefined && parsed.cfgScale.trim() !== ''
      ? Number(parsed.cfgScale)
      : null;
    if (spec.ignoresNegative) {
      warn.push({
        rule: 'negative-ignored',
        message: 'This distilled model ignores negative prompts according to its model card; describe the wanted state in positive words instead.',
      });
    } else if (cfgNum !== null && Number.isFinite(cfgNum) && cfgNum === 1) {
      warn.push({
        rule: 'negative-ignored',
        message: 'Negative prompt is ignored at cfg 1 (--cfg-scale 1); describe the wanted state in positive words instead.',
      });
    }
  }

  if (!hasSizeMultipleError) {
    const w = parsed.width !== undefined ? parsePositiveInt(parsed.width) : null;
    const h = parsed.height !== undefined ? parsePositiveInt(parsed.height) : null;
    if (spec.sizeRange?.minSide != null && ((w !== null && w < spec.sizeRange.minSide) || (h !== null && h < spec.sizeRange.minSide))) {
      warn.push({
        rule: 'size-unusual',
        message: `Size ${parsed.width ?? '?'}x${parsed.height ?? '?'} has a side below the model minimum (${spec.sizeRange.minSide} px).`,
      });
    } else if (w !== null && h !== null) {
      const area = w * h;
      const key = `${w}x${h}`;
      if (spec.sizeRange?.minArea != null && area < spec.sizeRange.minArea) {
        warn.push({
          rule: 'size-unusual',
          message: `Size ${key} (${area} px) is below the model area range (min ${spec.sizeRange.minArea} px).`,
        });
      } else if (spec.sizeRange?.maxArea != null && area > spec.sizeRange.maxArea) {
        warn.push({
          rule: 'size-unusual',
          message: `Size ${key} (${area} px) exceeds the model area range (max ${spec.sizeRange.maxArea} px).`,
        });
      } else if ((mode === 'edit-single' || mode === 'edit-multi-ref') && spec.editRecommendedSize && key !== spec.editRecommendedSize) {
        warn.push({
          rule: 'size-unusual',
          message: `Edit size ${key} differs from ${spec.editRecommendedSize}; the runtime doc states to edit the 50-step base model at ${spec.editRecommendedSize} (at 512x512 it returns the reference nearly unchanged).`,
        });
      } else if (spec.buckets !== null && key !== spec.recipeDefaultSize && !spec.buckets.includes(key)) {
        warn.push({
          rule: 'size-unusual',
          message: spec.preferredSize
            ? `Size ${key} differs from the maker's preferred size (${spec.buckets.join(', ')}); the maker says larger sizes also work.`
            : `Size ${key} is outside the model's listed buckets (${spec.buckets.join(', ')}).`,
        });
      }
    }
  }

  if (spec.fps !== undefined && parsePositiveInt(parsed.fps) !== null && Number(parsed.fps) !== spec.fps) {
    warn.push({
      rule: 'fps-unusual',
      message: `--fps ${parsed.fps} differs from the maker's inference default of ${spec.fps} fps (sample_fps); the clip plays at a different speed and length than the maker's default.`,
    });
  }

  if (spec.video && parsed.fps === undefined && !parsed.missingKeys.has('fps')) {
    warn.push({
      rule: 'fps-missing',
      message: 'Video command line omits --fps; set --fps explicitly so playback and control-video decoding stay consistent.',
    });
  }
}

function main(argv) {
  const sepIndex = argv.indexOf('--');
  if (sepIndex < 0) {
    return usageError('Missing "--" separator before stable-diffusion.cpp arguments.');
  }
  const options = parseCliOptions(argv.slice(0, sepIndex));
  if (options.error) {
    return usageError(options.error);
  }

  const { model } = options;
  const spec = MODELS[model];
  const parsed = parseSdArgs(argv.slice(sepIndex + 1), spec);
  const mode = options.mode ?? inferMode(spec, parsed);

  const block = [];
  const warn = [];

  checkMissingValues(parsed, block);
  checkEqualsForms(parsed, block);
  checkNumericFlags(parsed, block);
  checkRequiredFiles(spec, mode, parsed, block);
  checkQwenInputs(spec, parsed, block);
  const hasSizeMultipleError = checkSizeMultiple(spec, mode, parsed, block, warn);
  checkFrames(spec, parsed, block, warn);
  checkSampling(spec, parsed, block, warn);
  checkRequiredModelArgs(spec, parsed, block);
  checkWanPair(spec, parsed, block);
  checkVideoAndInputs(spec, mode, parsed, block);
  checkWarnings(spec, mode, parsed, hasSizeMultipleError, warn);

  process.stdout.write(`${JSON.stringify({ model, mode, block, warn })}\n`);
  return block.length > 0 ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
