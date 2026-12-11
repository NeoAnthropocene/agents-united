import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Tests for `registry/skills/generative-media-prompting/scripts/check-params.mjs`
 * covering the Option A image stack entries and block/warn rules beyond
 * `tests/generative-media-prompting-skill.test.ts`.
 *
 * The block rules are also tested against the pinned runtime's own recipes: unchanged copies of
 * `examples/server/recipes/*.json` at stable-diffusion.cpp master-1117-0d71f96 in
 * `tests/fixtures/sdcpp-recipes/master-1117-0d71f96/` (see its README). A recipe's defaults never raise a block,
 * and breaking its `size_multiple` or `video_constraints` does (except `ltx25-dev`, where `size_multiple` warns).
 */

const SCRIPT = path.resolve('registry/skills/generative-media-prompting/scripts/check-params.mjs');
const IMAGE_STACK = path.resolve('registry/skills/creative-tech-triage/references/stacks/image.json');

interface CheckFinding {
  rule: string;
  message: string;
}

interface CheckOutput {
  model: string;
  mode: string;
  block: CheckFinding[];
  warn: CheckFinding[];
}

interface StackEntry {
  runtime?: string;
  id: string;
  option: string;
  flags?: Record<string, string>;
  steps?: number;
  promptGuide?: string;
  packages?: Array<{
    files: Array<{
      path: string;
      slot: string;
    }>;
  }>;
}

function runCheck(args: string[]) {
  const res = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  const parsed = res.stdout ? (JSON.parse(res.stdout) as CheckOutput) : null;
  return {
    status: res.status,
    stdout: res.stdout,
    stderr: res.stderr,
    parsed,
    block: parsed?.block.map(item => item.rule) ?? [],
    warn: parsed?.warn.map(item => item.rule) ?? [],
  };
}

function checkModel(model: string, sdArgs: string[], mode?: string) {
  return runCheck(['--model', model, ...(mode ? ['--mode', mode] : []), '--', ...sdArgs]);
}

describe('check-params.mjs against Option A image stack entries', () => {
  const stack = JSON.parse(fs.readFileSync(IMAGE_STACK, 'utf8')) as { entries: StackEntry[] };
  // mflux and ComfyUI entries name the same prompt cards but take no stable-diffusion.cpp command line, which check-params.mjs checks.
  const optionA = stack.entries.filter(entry => entry.option === 'A' && entry.runtime !== 'mflux' && entry.runtime !== 'comfyui');

  it('finds the four Option A image entries on stable-diffusion.cpp', () => {
    expect(optionA.map(entry => entry.id)).toEqual(['image.a.z-image-turbo', 'image.a.flux2-klein-4b', 'image.a.moss-image', 'image.a.qwen-image-21']);
  });

  it.each(optionA)('passes a command line built from $id flags, steps and card size', entry => {
    const cardId = path.basename(entry.promptGuide!, '.md');
    const flags = entry.flags ?? {};
    const files = entry.packages?.[0]?.files ?? [];
    const args: string[] = [];

    for (const file of files) {
      const cliFlag = flags[file.slot];
      if (cliFlag) args.push(cliFlag, path.basename(file.path));
    }
    if (entry.steps !== undefined) {
      args.push('--steps', String(entry.steps));
    }
    args.push('-p', 'a ceramic bowl on a wooden table', '-W', '1024', '-H', '1024');

    const res = checkModel(cardId, args);
    expect(res.status).toBe(0);
    expect(res.parsed?.model).toBe(cardId);
    expect(res.parsed?.mode).toBe('t2i');
    expect(res.block).toEqual([]);
    expect(res.warn).toEqual([]);

    if (flags.reference) {
      const editRes = checkModel(cardId, [...args, flags.reference, 'input.png']);
      expect(editRes.status).toBe(0);
      expect(editRes.parsed?.mode).toBe('edit-single');
      expect(editRes.block).toEqual([]);
      expect(editRes.warn).toEqual([]);
    }
  });
});

describe('check-params.mjs warn rules', () => {
  it('warns size-unusual when a valid multiple is outside a bucketed model list', () => {
    // FLUX.2 klein has no sourced bucket list, only a minimum side and a four-megapixel limit: a valid size inside them is not unusual.
    const flux = checkModel('flux2-klein-4b', ['-p', 'a lantern', '-W', '512', '-H', '512']);
    expect(flux.status).toBe(0);
    expect(flux.warn).not.toContain('size-unusual');
    expect(checkModel('flux2-klein-4b', ['-p', 'a lantern', '-W', '2560', '-H', '2048']).warn).toContain('size-unusual');

    const qwen = checkModel('qwen-image', ['-p', 'a lantern', '-W', '1024', '-H', '1024']);
    expect(qwen.status).toBe(0);
    expect(qwen.block).toEqual([]);
    expect(qwen.warn).toContain('size-unusual');

    const wan = checkModel('wan21-1-3b', [
      '-M', 'vid_gen', '-p', 'waves roll in', '-W', '1280', '-H', '720', '--video-frames', '81', '--fps', '16',
    ]);
    expect(wan.status).toBe(0);
    expect(wan.block).toEqual([]);
    expect(wan.warn).toContain('size-unusual');
  });

  it('gives z-image-turbo no size rule, because the maker states none for Turbo (its pixel range is for the base model)', () => {
    for (const [w, h] of [['256', '256'], ['720', '1280'], ['3072', '3072']]) {
      const result = checkModel('z-image-turbo', ['-p', 'a fox', '-W', w, '-H', h]);
      expect(result.status, `${w}x${h}`).toBe(0);
      expect(result.warn, `${w}x${h}`).not.toContain('size-unusual');
    }
  });

  it('does not warn size-unusual when size-multiple already blocks or when size rules are unsourced', () => {
    const badMultiple = checkModel('flux2-klein-4b', ['-p', 'a shoe', '-W', '1920', '-H', '1080']);
    expect(badMultiple.status).toBe(1);
    expect(badMultiple.block).toContain('size-multiple');
    expect(badMultiple.warn).not.toContain('size-unusual');

    const sdxl = checkModel('sdxl', ['-p', 'a lighthouse', '-W', '1024', '-H', '1024']);
    expect(sdxl.status).toBe(0);
    expect(sdxl.block).toEqual([]);
    expect(sdxl.warn).toEqual([]);
  });

  it('warns fps-missing on video models when --fps is omitted', () => {
    const wan = checkModel('wan21-1-3b', [
      '-M', 'vid_gen', '-p', 'rain on cobblestones', '-W', '832', '-H', '480', '--video-frames', '81',
    ]);
    expect(wan.status).toBe(0);
    expect(wan.block).toEqual([]);
    expect(wan.warn).toContain('fps-missing');

    const ltx = checkModel('ltx25', [
      '-M', 'vid_gen', '-p', 'a cyclist rides through rain', '-W', '1280', '-H', '704', '--video-frames', '121',
    ]);
    expect(ltx.status).toBe(0);
    expect(ltx.block).toEqual([]);
    expect(ltx.warn).toContain('fps-missing');
  });

  it('warns negative-ignored for --cfg-scale 1 on base models, explains distilled cause, and omits it when cfg is above 1 or negative is empty', () => {
    const qwenCfg1 = checkModel('qwen-image', [
      '-p', 'a quiet courtyard', '-n', 'people', '-W', '1328', '-H', '1328', '--cfg-scale', '1',
    ]);
    expect(qwenCfg1.status).toBe(0);
    expect(qwenCfg1.warn).toContain('negative-ignored');
    expect(qwenCfg1.parsed?.warn.find(w => w.rule === 'negative-ignored')?.message).toMatch(/cfg 1/i);

    const zImageCfg5 = checkModel('z-image-turbo', [
      '-p', 'a quiet courtyard', '-n', 'foo', '-W', '1024', '-H', '1024', '--cfg-scale', '5',
    ]);
    expect(zImageCfg5.status).toBe(0);
    expect(zImageCfg5.warn).toContain('negative-ignored');
    const zNegMsg = zImageCfg5.parsed?.warn.find(w => w.rule === 'negative-ignored')?.message ?? '';
    expect(zNegMsg).not.toMatch(/at cfg 1/i);
    expect(zNegMsg).toMatch(/distilled/i);

    const sdxlCfg7 = checkModel('sdxl', [
      '-p', 'a quiet courtyard', '--negative-prompt', 'blurry', '-W', '1024', '-H', '1024', '--cfg-scale', '7',
    ]);
    expect(sdxlCfg7.status).toBe(0);
    expect(sdxlCfg7.warn).toEqual([]);

    const fluxNoCfg = checkModel('flux2-klein-4b', [
      '-p', 'a quiet courtyard', '-n', 'people', '-W', '1024', '-H', '1024',
    ]);
    expect(fluxNoCfg.status).toBe(0);
    expect(fluxNoCfg.warn).toContain('negative-ignored');

    const emptyNeg = checkModel('z-image-turbo', [
      '-p', 'a quiet courtyard', '-n', '', '-W', '1024', '-H', '1024', '--cfg-scale', '1',
    ]);
    expect(emptyNeg.status).toBe(0);
    expect(emptyNeg.warn).toEqual([]);
  });

  it('warns frames-missing (not block) when --video-frames is omitted on a video model', () => {
    const wan = checkModel('wan21-1-3b', [
      '-M', 'vid_gen', '-p', 'waves roll onto a beach', '-W', '832', '-H', '480', '--fps', '16',
    ]);
    expect(wan.status).toBe(0);
    expect(wan.block).toEqual([]);
    expect(wan.warn).toContain('frames-missing');
    const msg = wan.parsed?.warn.find(w => w.rule === 'frames-missing')?.message ?? '';
    expect(msg).toContain('--video-frames');
    expect(msg).toMatch(/default/i);
  });

  it('warns size-multiple (and exits 0) on ltx25 for 1280x720 from the runtime docs example', () => {
    const ltx = checkModel('ltx25', [
      '-W', '1280', '-H', '720', '--video-frames', '121', '--fps', '24', '-M', 'vid_gen',
    ]);
    expect(ltx.status).toBe(0);
    expect(ltx.block).toEqual([]);
    expect(ltx.warn).toContain('size-multiple');
  });
});

describe('check-params.mjs block rules and mode inference', () => {
  it('blocks first-last-frame when either --init-img or --end-img is missing, and passes when both are present', () => {
    const base = [
      '-M', 'vid_gen', '-p', 'door opens and reveals a garden',
      '-W', '832', '-H', '480', '--video-frames', '81', '--fps', '16',
      '--diffusion-model', 'wan2.2_i2v_low_noise_14B.gguf',
      '--high-noise-diffusion-model', 'wan2.2_i2v_high_noise_14B.gguf',
    ];

    const missingEnd = checkModel('wan22-a14b', [...base, '--init-img', 'start.png'], 'first-last-frame');
    expect(missingEnd.status).toBe(1);
    expect(missingEnd.block).toContain('input-image-missing');

    const missingStart = checkModel('wan22-a14b', [...base, '--end-img', 'end.png'], 'first-last-frame');
    expect(missingStart.status).toBe(1);
    expect(missingStart.block).toContain('input-image-missing');

    const both = checkModel('wan22-a14b', [...base, '--init-img', 'start.png', '--end-img', 'end.png'], 'first-last-frame');
    expect(both.status).toBe(0);
    expect(both.block).toEqual([]);
    expect(both.warn).toEqual([]);
  });

  it('infers all seven image and video modes when --mode is omitted', () => {
    const firstLast = checkModel('wan21-1-3b', [
      '-M', 'vid_gen', '-p', 'door opens', '-W', '832', '-H', '480', '--video-frames', '49', '--fps', '16',
      '-i', 'start.png', '--end-img', 'end.png',
    ]);
    expect(firstLast.status).toBe(0);
    expect(firstLast.parsed?.mode).toBe('first-last-frame');

    const i2v = checkModel('wan21-1-3b', [
      '-M', 'vid_gen', '-p', 'she smiles', '-W', '832', '-H', '480', '--video-frames', '49', '--fps', '16',
      '--init-img', 'start.png',
    ]);
    expect(i2v.status).toBe(0);
    expect(i2v.parsed?.mode).toBe('i2v');

    const t2v = checkModel('wan21-1-3b', [
      '-M', 'vid_gen', '-p', 'clouds drift', '-W', '832', '-H', '480', '--video-frames', '49', '--fps', '16',
    ]);
    expect(t2v.status).toBe(0);
    expect(t2v.parsed?.mode).toBe('t2v');

    const editMultiRef = checkModel('flux2-klein-4b', [
      '-p', 'combine the subject and backdrop', '-W', '1024', '-H', '1024', '-r', 'a.png', '--ref-image', 'b.png',
    ]);
    expect(editMultiRef.status).toBe(0);
    expect(editMultiRef.parsed?.mode).toBe('edit-multi-ref');

    const editSingle = checkModel('qwen-image-edit', [
      '-p', 'Change the mug to green', '-r', 'in.png', '-W', '1328', '-H', '1328',
      '--model-args', 'qwen_image_zero_cond_t=true',
    ]);
    expect(editSingle.status).toBe(0);
    expect(editSingle.parsed?.mode).toBe('edit-single');

    const i2i = checkModel('flux2-klein-4b', [
      '-p', 'a harbour in warm light', '-W', '1024', '-H', '1024', '-i', 'in.png',
    ]);
    expect(i2i.status).toBe(0);
    expect(i2i.parsed?.mode).toBe('i2i');

    const t2i = checkModel('qwen-image', ['-p', 'a harbour', '-W', '1328', '-H', '1328']);
    expect(t2i.status).toBe(0);
    expect(t2i.parsed?.mode).toBe('t2i');
  });

  it('blocks explicit edit modes without -r and explicit i2i/inpaint-outpaint modes without -i', () => {
    const missingRefSingle = checkModel('flux2-klein-4b', ['-p', 'edit this', '-W', '1024', '-H', '1024'], 'edit-single');
    expect(missingRefSingle.status).toBe(1);
    expect(missingRefSingle.block).toContain('reference-missing');

    const missingRefMulti = checkModel('flux2-klein-4b', ['-p', 'combine these', '-W', '1024', '-H', '1024'], 'edit-multi-ref');
    expect(missingRefMulti.status).toBe(1);
    expect(missingRefMulti.block).toContain('reference-missing');

    const missingI2i = checkModel('flux2-klein-4b', ['-p', 'restyle', '-W', '1024', '-H', '1024'], 'i2i');
    expect(missingI2i.status).toBe(1);
    expect(missingI2i.block).toContain('input-image-missing');

    const missingInpaint = checkModel('qwen-image-edit', [
      '-p', 'outpaint', '-W', '1328', '-H', '1328', '--model-args', 'qwen_image_zero_cond_t=true',
    ], 'inpaint-outpaint');
    expect(missingInpaint.status).toBe(1);
    expect(missingInpaint.block).toContain('input-image-missing');
  });

  it('detects Wan 2.2 HighNoise/LowNoise CamelCase filenames on basename only', () => {
    const base = [
      '-M', 'vid_gen', '-p', 'a kite over a field', '-W', '832', '-H', '480', '--video-frames', '81', '--fps', '16',
    ];
    const swapped = checkModel('wan22-a14b', [
      ...base,
      '--diffusion-model', 'Wan2.2-T2V-A14B-HighNoise-Q4_K_M.gguf',
      '--high-noise-diffusion-model', 'Wan2.2-T2V-A14B-LowNoise-Q4_K_M.gguf',
    ]);
    expect(swapped.status).toBe(1);
    expect(swapped.block).toContain('wan-files-swapped');

    const right = checkModel('wan22-a14b', [
      ...base,
      '--diffusion-model', 'Wan2.2-T2V-A14B-LowNoise-Q4_K_M.gguf',
      '--high-noise-diffusion-model', 'Wan2.2-T2V-A14B-HighNoise-Q4_K_M.gguf',
    ]);
    expect(right.status).toBe(0);
    expect(right.block).toEqual([]);

    const rightWithDirs = checkModel('wan22-a14b', [
      ...base,
      '--diffusion-model', 'high_noise_dir/Wan2.2-T2V-A14B-LowNoise-Q4_K_M.gguf',
      '--high-noise-diffusion-model', 'low_noise_dir/Wan2.2-T2V-A14B-HighNoise-Q4_K_M.gguf',
    ]);
    expect(rightWithDirs.status).toBe(0);
    expect(rightWithDirs.block).toEqual([]);
  });

  it('accepts case-insensitive qwen_image_zero_cond_t=True and names 2511 when missing', () => {
    const ok = checkModel('qwen-image-edit', [
      '-p', 'Change the mug to green', '-r', 'in.png', '-W', '1328', '-H', '1328',
      '--model-args', 'qwen_image_zero_cond_t=True',
    ], 'edit-single');
    expect(ok.status).toBe(0);
    expect(ok.block).toEqual([]);

    const missing = checkModel('qwen-image-edit', [
      '-p', 'Change the mug to green', '-r', 'in.png', '-W', '1328', '-H', '1328',
    ], 'edit-single');
    expect(missing.status).toBe(1);
    expect(missing.block).toContain('required-flag');
    const msg = missing.parsed?.block.find(b => b.rule === 'required-flag')?.message ?? '';
    expect(msg).toContain('2511');
    expect(msg).toContain('--model-args qwen_image_zero_cond_t=true');
    expect(msg).toContain('degrades significantly');
  });

  it('blocks non-positive or non-integer numeric flags with invalid-number and missing values with missing-value', () => {
    const badWidth = checkModel('z-image-turbo', ['-p', 'a fox', '-W', 'abc']);
    expect(badWidth.status).toBe(1);
    expect(badWidth.block).toContain('invalid-number');

    const zeroSteps = checkModel('z-image-turbo', ['-p', 'a fox', '-W', '1024', '-H', '1024', '--steps', '0']);
    expect(zeroSteps.status).toBe(1);
    expect(zeroSteps.block).toContain('invalid-number');

    const badFps = checkModel('wan21-1-3b', [
      '-M', 'vid_gen', '-p', 'waves', '-W', '832', '-H', '480', '--video-frames', '81', '--fps', 'abc',
    ]);
    expect(badFps.status).toBe(1);
    expect(badFps.block).toContain('invalid-number');

    const trailingW = checkModel('z-image-turbo', ['-p', 'a fox', '-W']);
    expect(trailingW.status).toBe(1);
    expect(trailingW.block).toContain('missing-value');

    const swallowedFlag = checkModel('z-image-turbo', ['-p', 'a fox', '-W', '-H', '480']);
    expect(swallowedFlag.status).toBe(1);
    expect(swallowedFlag.block).toContain('missing-value');

    const dashNeg = checkModel('sdxl', [
      '-p', 'a fox', '-n', '-blurry', '-W', '1024', '-H', '1024', '--cfg-scale', '7',
    ]);
    expect(dashNeg.status).toBe(0);
    expect(dashNeg.block).toEqual([]);
  });

  it('blocks --flag=value tokens (the pinned CLI matches whole option tokens) and handles hyphenated Wan filenames', () => {
    const eqBad = checkModel('wan21-1-3b', [
      '-M', 'vid_gen', '--width=832', '--height=480', '--video-frames=80', '--fps=16',
    ]);
    expect(eqBad.status).toBe(1);
    expect(eqBad.block).toContain('option-equals-form');
    expect(eqBad.parsed!.block.filter(item => item.rule === 'option-equals-form')[0]!.message).toMatch(/next argument/);

    const qwenEq = checkModel('qwen-image-edit', [
      '-p', 'Replace the sign', '-r', 'in.png', '-W', '1328', '-H', '1328', '--model-args=qwen_image_zero_cond_t=true',
    ], 'edit-single');
    expect(qwenEq.block).toContain('option-equals-form');

    // A value that contains "=" after a flag is not an option token and passes.
    const qwenOk = checkModel('qwen-image-edit', [
      '-p', 'Replace the sign', '-r', 'in.png', '-W', '1328', '-H', '1328',
      '--model-args', 'foo=1,qwen_image_zero_cond_t=true',
    ]);
    expect(qwenOk.status).toBe(0);
    expect(qwenOk.block).toEqual([]);

    const wanSwappedHyphen = checkModel('wan22-a14b', [
      '-M', 'vid_gen', '-p', 'a kite', '-W', '832', '-H', '480', '--video-frames', '81', '--fps', '16',
      '--diffusion-model', 'models/wan22-high-noise.gguf',
      '--high-noise-diffusion-model', 'models/wan22-low-noise.gguf',
    ]);
    expect(wanSwappedHyphen.status).toBe(1);
    expect(wanSwappedHyphen.block).toContain('wan-files-swapped');

    const wanMissingLow = checkModel('wan22-a14b', [
      '-M', 'vid_gen', '-p', 'a kite', '-W', '832', '-H', '480', '--video-frames', '81', '--fps', '16',
      '--high-noise-diffusion-model', 'models/wan22-high-noise.gguf',
    ]);
    expect(wanMissingLow.status).toBe(1);
    expect(wanMissingLow.block).toContain('wan-pair-missing');
  });

  it('exits 2 with stderr and empty stdout on usage errors', () => {
    for (const args of [
      ['--model', 'z-image-turbo', '--mode', 'no-such-mode', '--', '-p', 'x'],
      ['--model', 'z-image-turbo', '-p', 'x'],
      ['--', '-p', 'x'],
    ]) {
      const res = runCheck(args);
      expect(res.status).toBe(2);
      expect(res.stdout).toBe('');
      expect(res.stderr.trim().length).toBeGreaterThan(0);
    }
  });
});

interface Recipe {
  id: string;
  size_multiple?: number;
  video_constraints?: { frame_step: number; frame_offset: number };
  defaults: { width?: number; height?: number; steps?: number; cfg_scale?: number; video_frames?: number; fps?: number };
}

const RECIPES = path.resolve('tests/fixtures/sdcpp-recipes/master-1117-0d71f96');
/** Recipe id -> card id, mode and the extra arguments the recipe's required slots imply. Recipes of models without a card are left out. */
const RECIPE_TO_CARD: Record<string, { card: string; mode?: string; extra: string[] }> = {
  'z-image-turbo': { card: 'z-image-turbo', extra: [] },
  'flux2-klein-4b': { card: 'flux2-klein-4b', extra: [] },
  'qwen-image': { card: 'qwen-image', extra: [] },
  'qwen-image-edit-2511': { card: 'qwen-image-edit', mode: 'edit-single', extra: ['-r', 'in.png', '--model-args', 'qwen_image_zero_cond_t=true'] },
  'sdxl-checkpoint': { card: 'sdxl', extra: [] },
  'wan22-t2v': { card: 'wan22-a14b', mode: 't2v', extra: ['--diffusion-model', 'wan22_low_noise.gguf', '--high-noise-diffusion-model', 'wan22_high_noise.gguf'] },
  'wan22-i2v': { card: 'wan22-a14b', mode: 'i2v', extra: ['-i', 'first.png', '--diffusion-model', 'wan22_low_noise.gguf', '--high-noise-diffusion-model', 'wan22_high_noise.gguf'] },
  'wan21-t2v': { card: 'wan21-1-3b', mode: 't2v', extra: [] },
  'ltx25-dev': { card: 'ltx25', mode: 't2v', extra: [] },
  chroma: { card: 'chroma', extra: [] },
  'ernie-image': { card: 'ernie-image', extra: [] },
  'longcat-image': { card: 'longcat-image', extra: [] },
  'qwen-image-21': {
    card: 'qwen-image-21', mode: 't2i',
    extra: ['--diffusion-model', 'qwen-base.gguf', '--llm', 'qwen-vl.gguf', '--vae', 'qwen-vae.safetensors'],
  },
  'qwen-image-21-turbo': {
    card: 'qwen-image-21-turbo', mode: 't2i',
    extra: ['--diffusion-model', 'qwen-turbo.gguf', '--llm', 'qwen-vl.gguf', '--vae', 'qwen-vae.safetensors', '--sigmas', 'qwen-image-2.1-turbo'],
  },
  'qwen-image-layered': {
    card: 'qwen-image-layered', mode: 'edit-single',
    extra: ['--diffusion-model', 'qwen-layered.gguf', '--llm', 'qwen-vl.gguf', '--vae', 'layered-vae.safetensors', '-r', 'in.png'],
  },
  // Checker id for the TI2V-5B section of the wan22-a14b card (the VID-1 stack's promptGuide target).
  'wan22-ti2v-5b': { card: 'wan22-ti2v-5b', mode: 't2v', extra: ['--diffusion-model', 'wan2.2_ti2v_5B.gguf', '--t5xxl', 'umt5.gguf', '--vae', 'wan2.2_vae.safetensors'] },
  'sd-turbo': { card: 'sd-turbo', extra: [] },
  'sdxl-turbo': { card: 'sdxl-turbo', extra: [] },
  sdxs: { card: 'sdxs', extra: [] },
  'z-image': {
    card: 'z-image', mode: 't2i',
    extra: ['--diffusion-model', 'z-image.gguf', '--llm', 'qwen3.gguf', '--vae', 'ae.safetensors'],
  },
  'ovis-image': {
    card: 'ovis-image', mode: 't2i',
    extra: ['--diffusion-model', 'ovis-image.gguf', '--llm', 'ovis25.safetensors', '--vae', 'ae.safetensors'],
  },
  'llada-image': {
    card: 'llada-image', mode: 't2i',
    extra: ['--diffusion-model', 'llada-base.gguf', '--llm', 'llada-base-llm.gguf', '--tokenizer', 'tokenizer.json', '--embeddings-connectors', 'llada-base-connectors.safetensors', '--vae', 'llada_vae.safetensors'],
  },
  'llada-image-turbo': {
    card: 'llada-image-turbo', mode: 't2i',
    extra: ['--diffusion-model', 'llada-turbo.gguf', '--llm', 'llada-turbo-llm.gguf', '--tokenizer', 'tokenizer.json', '--embeddings-connectors', 'llada-turbo-connectors.safetensors', '--vae', 'llada_vae.safetensors'],
  },
  'moss-image-base': {
    card: 'moss-image', mode: 't2i',
    extra: ['--diffusion-model', 'moss-base.safetensors', '--llm', 'qwen35.gguf', '--tokenizer', 'tokenizer.json', '--vae', 'flux2_ae.safetensors'],
  },
  'moss-image-sft': {
    card: 'moss-image', mode: 't2i',
    extra: ['--diffusion-model', 'moss-sft.safetensors', '--llm', 'qwen35.gguf', '--tokenizer', 'tokenizer.json', '--vae', 'flux2_ae.safetensors'],
  },
};

function recipeArgs(recipe: Recipe, override: { width?: number; frames?: number } = {}): string[] {
  const d = recipe.defaults;
  const args = ['-p', 'a test prompt'];
  if (recipe.video_constraints) args.unshift('-M', 'vid_gen');
  const width = override.width ?? d.width;
  if (width !== undefined) args.push('-W', String(width));
  if (d.height !== undefined) args.push('-H', String(d.height));
  if (d.steps !== undefined) args.push('--steps', String(d.steps));
  if (d.cfg_scale !== undefined) args.push('--cfg-scale', String(d.cfg_scale));
  const frames = override.frames ?? d.video_frames;
  if (frames !== undefined) args.push('--video-frames', String(frames));
  if (d.fps !== undefined) args.push('--fps', String(d.fps));
  return args;
}

describe('check-params.mjs against the pinned runtime recipes (master-1117-0d71f96)', () => {
  const recipes = (): Recipe[] => Object.keys(RECIPE_TO_CARD).map(id => JSON.parse(fs.readFileSync(path.join(RECIPES, `${id}.json`), 'utf8')) as Recipe);

  it('holds a fixture for every mapped recipe, unchanged in shape', () => {
    const readme = fs.readFileSync(path.join(RECIPES, 'README.md'), 'utf8');
    expect(readme).toContain('master-1117-0d71f96');
    const files = new Set(fs.readdirSync(RECIPES).filter(name => name.endsWith('.json')));
    for (const id of Object.keys(RECIPE_TO_CARD)) {
      const filename = `${id}.json`;
      expect(files.has(filename), filename).toBe(true);
      const recipe = JSON.parse(fs.readFileSync(path.join(RECIPES, filename), 'utf8')) as Recipe;
      expect(recipe.id, filename).toBe(id);
      if (recipe.size_multiple !== undefined) {
        expect(Number.isInteger(recipe.size_multiple) && recipe.size_multiple > 0, `${id} size_multiple`).toBe(true);
        if (recipe.defaults.width !== undefined) {
          expect(recipe.defaults.width % recipe.size_multiple, `${id} default width`).toBe(0);
        }
        if (recipe.defaults.height !== undefined) {
          expect(recipe.defaults.height % recipe.size_multiple, `${id} default height`).toBe(0);
        }
      }
      if (recipe.video_constraints !== undefined) {
        const { frame_step: step, frame_offset: offset } = recipe.video_constraints;
        expect(Number.isInteger(step) && step > 0, `${id} frame_step`).toBe(true);
        expect(Number.isInteger(offset) && offset >= 0, `${id} frame_offset`).toBe(true);
        if (recipe.defaults.video_frames !== undefined) {
          expect((recipe.defaults.video_frames - offset) % step, `${id} default video_frames`).toBe(0);
        }
      }
    }
  });

  it.each(Object.keys(RECIPE_TO_CARD))('raises no block on the defaults of recipe %s', id => {
    const recipe = recipes().find(item => item.id === id)!;
    const { card, mode, extra } = RECIPE_TO_CARD[id]!;
    const result = checkModel(card, [...recipeArgs(recipe), ...extra], mode);
    // An unknown id exits 2 with an empty block list: assert the exit status and the id the checker parsed.
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.parsed?.model, result.stderr).toBe(card);
    expect(result.block, result.stdout).toEqual([]);
  });

  // PRM-2 review: the new entries are pinned by behaviour, not only by the absence of a block on the recipe defaults.
  it.each(['chroma', 'ernie-image', 'longcat-image'])('raises no warning on the defaults of recipe %s, and does not warn on a negative prompt at the recipe guidance', id => {
    const recipe = recipes().find(item => item.id === id)!;
    const { card } = RECIPE_TO_CARD[id]!;
    expect(checkModel(card, recipeArgs(recipe)).warn).toEqual([]);
    expect(checkModel(card, [...recipeArgs(recipe), '-n', 'blurry, low quality']).warn).not.toContain('negative-ignored');
  });

  it.each(['qwen-image-21', 'qwen-image-21-turbo', 'qwen-image-layered'])('accepts %s recipe defaults without warnings and applies guidance-dependent negative warnings', id => {
    const recipe = recipes().find(item => item.id === id)!;
    const { card, mode, extra } = RECIPE_TO_CARD[id]!;
    const args = [...recipeArgs(recipe), ...extra];
    const defaults = checkModel(card, args, mode);
    expect(defaults.status, defaults.stderr).toBe(0);
    expect(defaults.block).toEqual([]);
    expect(defaults.warn).toEqual([]);

    const negative = checkModel(card, [...args, '-n', 'blurry'], mode);
    expect(negative.warn).toEqual(recipe.defaults.cfg_scale === 1 ? ['negative-ignored'] : []);

    const guidedArgs = [...recipeArgs({ ...recipe, defaults: { ...recipe.defaults, cfg_scale: 6 } }), ...extra];
    expect(checkModel(card, [...guidedArgs, '-n', 'blurry'], mode).warn).toEqual([]);
  });

  it.each(['qwen-image-21', 'qwen-image-21-turbo'])('warns only on aligned sizes outside the %s maker list and recipe default', id => {
    const recipe = recipes().find(item => item.id === id)!;
    const { card, mode, extra } = RECIPE_TO_CARD[id]!;
    const offList = checkModel(card, [...recipeArgs(recipe, { width: 1056 }), ...extra], mode);
    expect(offList.status, offList.stderr).toBe(0);
    expect(offList.block).toEqual([]);
    expect(offList.warn).toEqual(['size-unusual']);

    const listed = checkModel(card, ['-p', 'a lighthouse', '-W', '2400', '-H', '1792', ...extra], mode);
    expect(listed.status, listed.stderr).toBe(0);
    expect(listed.block).toEqual([]);
    expect(listed.warn).toEqual([]);
  });

  it('accepts custom Layered dimensions without a multiple or bucket warning', () => {
    const { card, mode, extra } = RECIPE_TO_CARD['qwen-image-layered']!;
    const odd = checkModel(card, ['-p', 'a lighthouse', '-W', '641', '-H', '799', ...extra], mode);
    expect(odd.status, odd.stderr).toBe(0);
    expect(odd.block).toEqual([]);
    expect(odd.warn).toEqual([]);
  });

  // Codex review: every maker-listed ERNIE-Image size passes with no block and no warning.
  it.each(['1024x1024', '848x1264', '1264x848', '768x1376', '896x1200', '1376x768', '1200x896'])('passes the maker-listed ERNIE-Image size %s with no block and no warning', size => {
    const [width, height] = size.split('x');
    const result = checkModel('ernie-image', ['-p', 'a lighthouse', '-W', width!, '-H', height!]);
    expect(result.block, result.stdout).toEqual([]);
    expect(result.warn, result.stdout).toEqual([]);
  });

  it('warns size-unusual for an ERNIE-Image size that keeps the multiple but is off the maker list, and blocks one off the multiple', () => {
    const offList = checkModel('ernie-image', ['-p', 'a lighthouse', '-W', '1024', '-H', '1040']);
    expect(offList.block, offList.stdout).toEqual([]);
    expect(offList.warn, offList.stdout).toEqual(['size-unusual']);
    // 1000 is a multiple of eight but not of sixteen: a wrong multiple of eight would let it through.
    expect(checkModel('ernie-image', ['-p', 'a lighthouse', '-W', '1000', '-H', '1000']).block).toContain('size-multiple');
    expect(checkModel('ernie-image', ['-p', 'a lighthouse', '-W', '1024', '-H', '1030']).block).toContain('size-multiple');
  });

  it('enforces no size multiple and no size list on Chroma and LongCat-Image, whose recipes and makers state none', () => {
    for (const card of ['chroma', 'longcat-image']) {
      const odd = checkModel(card, ['-p', 'a lighthouse', '-W', '1001', '-H', '999']);
      expect(odd.block, `${card} ${odd.stdout}`).toEqual([]);
      expect(odd.warn, `${card} ${odd.stdout}`).toEqual([]);
    }
  });

  it('does not cover ERNIE-Image-Turbo: the checker rejects its id, and its recipe copy stays readable for the card', () => {
    const turbo = JSON.parse(fs.readFileSync(path.join(RECIPES, 'ernie-image-turbo.json'), 'utf8')) as Recipe;
    expect(turbo.id).toBe('ernie-image-turbo');
    expect(RECIPE_TO_CARD['ernie-image-turbo']).toBeUndefined();
    const result = checkModel('ernie-image-turbo', ['-p', 'a lighthouse']);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/Unknown model "ernie-image-turbo"/);
  });

  it.each(Object.keys(RECIPE_TO_CARD))('checks recipe %s when its size multiple or frame rule is broken (the checker takes the recipe constraints)', id => {
    const recipe = recipes().find(item => item.id === id)!;
    const { card, mode, extra } = RECIPE_TO_CARD[id]!;
    if (recipe.size_multiple && recipe.defaults.width) {
      const validNext = checkModel(card, [...recipeArgs(recipe, { width: recipe.defaults.width + recipe.size_multiple }), ...extra], mode);
      expect(validNext.block, `${id} valid width`).not.toContain('size-multiple');
      expect(validNext.warn, `${id} valid width`).not.toContain('size-multiple');

      const broken = checkModel(card, [...recipeArgs(recipe, { width: recipe.defaults.width + recipe.size_multiple / 2 }), ...extra], mode);
      if (id === 'ltx25-dev') {
        expect(broken.status, `${id} width`).toBe(0);
        expect(broken.block, `${id} width`).toEqual([]);
        expect(broken.warn, `${id} width`).toContain('size-multiple');
      } else {
        expect(broken.status, `${id} width`).toBe(1);
        expect(broken.block, `${id} width`).toContain('size-multiple');
      }
    }
    if (recipe.video_constraints) {
      const baseFrames = recipe.defaults.video_frames ?? 33;
      const validNextFrames = checkModel(card, [...recipeArgs(recipe, { frames: baseFrames + recipe.video_constraints.frame_step }), ...extra], mode);
      expect(validNextFrames.block, `${id} valid frames`).not.toContain('frames-rule');

      const frames = baseFrames + 1;
      const broken = checkModel(card, [...recipeArgs(recipe, { frames }), ...extra], mode);
      expect(broken.status, `${id} frames`).toBe(1);
      expect(broken.block, `${id} frames`).toContain('frames-rule');
    }
  });

});

// VID-1 offers Wan 2.2 TI2V-5B as its main video entry. The checker covers it under its own id, from the Numbers
// table of models/wan22-a14b.md: grid 32 (pinned recipe wan22-ti2v-5b.json, maker vae_stride times patch_size),
// the maker's two supported sizes, 4n+1 frames, 24 fps, and one dense model (no high-noise file).
describe('check-params.mjs: Wan 2.2 TI2V-5B', () => {
  const run = (size: string, frames: string, fps = '24', more: string[] = [], mode = 't2v') => {
    const [width, height] = size.split('x');
    const result = checkModel('wan22-ti2v-5b', ['-M', 'vid_gen', '-p', 'a lighthouse at dusk', '--diffusion-model', 'wan2.2_ti2v_5B.gguf',
      '--t5xxl', 'umt5.gguf', '--vae', 'wan2.2_vae.safetensors', '-W', width!, '-H', height!, '--video-frames', frames, '--fps', fps, ...more], mode);
    // An unknown id exits 2 with empty lists; no assertion below may pass on that.
    expect(result.parsed, result.stderr).not.toBeNull();
    return result;
  };

  it.each(['1280x704', '704x1280'])('passes the maker size %s at the maker clip length and frame rate with no block and no warning', size => {
    const result = run(size, '121');
    expect(result.status, result.stdout).toBe(0);
    expect(result.block, result.stdout).toEqual([]);
    expect(result.warn, result.stdout).toEqual([]);
  });

  it('warns size-unusual, without blocking, on 832x480 at 49 frames: on the grid of 32 but off the maker list', () => {
    const result = run('832x480', '49');
    expect(result.block, result.stdout).toEqual([]);
    expect(result.warn, result.stdout).toEqual(['size-unusual']);
  });

  it('blocks a size off the grid of 32 that the A14B grid of 16 would accept, and a frame count off 4n+1', () => {
    expect(run('1280x720', '121').block).toContain('size-multiple');
    expect(run('1280x704', '120').block).toContain('frames-rule');
  });

  it('warns fps-unusual at the A14B rate of 16 fps, and not at 24', () => {
    expect(run('1280x704', '121', '16').warn).toContain('fps-unusual');
    expect(run('1280x704', '121', '16').block).toEqual([]);
    expect(run('1280x704', '121', '24').warn).not.toContain('fps-unusual');
  });

  it('does not ask for a high-noise file (one dense model), and takes a start image in image-to-video', () => {
    expect(run('1280x704', '121').block).toEqual([]);
    const i2v = run('1280x704', '121', '24', ['-i', 'first.png'], 'i2v');
    expect(i2v.block, i2v.stdout).toEqual([]);
  });

  describe('model files (pinned common.cpp validate and the recipe slots)', () => {
    const base = ['-M', 'vid_gen', '-p', 'x', '-W', '1280', '-H', '704', '--video-frames', '121', '--fps', '24'];
    const files = { model: ['--diffusion-model', 'd.gguf'], t5: ['--t5xxl', 'umt5.gguf'], vae: ['--vae', 'v.safetensors'] };
    it('passes with the diffusion model, --t5xxl and --vae', () => {
      const r = checkModel('wan22-ti2v-5b', [...base, ...files.model, ...files.t5, ...files.vae]);
      expect(r.status, r.stdout).toBe(0);
      expect(r.block).toEqual([]);
    });
    it('passes with the full model via -m or --model in place of --diffusion-model, and --tae or --taesd in place of --vae', () => {
      for (const model of [['-m', 'full.gguf'], ['--model', 'full.gguf']]) {
        expect(checkModel('wan22-ti2v-5b', [...base, ...model, ...files.t5, ...files.vae]).block).toEqual([]);
      }
      for (const tae of [['--tae', 't.safetensors'], ['--taesd', 't.safetensors']]) {
        expect(checkModel('wan22-ti2v-5b', [...base, ...files.model, ...files.t5, ...tae]).block).toEqual([]);
      }
    });
    it('blocks a missing diffusion model (neither --diffusion-model nor -m/--model)', () => {
      const r = checkModel('wan22-ti2v-5b', [...base, ...files.t5, ...files.vae]);
      expect(r.status).toBe(1);
      expect(r.block).toEqual(['diffusion-model-missing']);
    });
    it('blocks a missing --t5xxl', () => {
      const r = checkModel('wan22-ti2v-5b', [...base, ...files.model, ...files.vae]);
      expect(r.status).toBe(1);
      expect(r.block).toEqual(['t5xxl-missing']);
    });
    it('blocks a missing --vae with no --tae', () => {
      const r = checkModel('wan22-ti2v-5b', [...base, ...files.model, ...files.t5]);
      expect(r.status).toBe(1);
      expect(r.block).toEqual(['vae-missing']);
    });
    it('leaves other model ids unchanged: Wan 2.1 asks for none of these files', () => {
      const r = checkModel('wan21-1-3b', ['-M', 'vid_gen', '-p', 'x', '-W', '832', '-H', '480', '--video-frames', '81', '--fps', '16']);
      expect(r.block).toEqual([]);
    });
  });

  it('gives no fps-unusual for an fps that is not a positive integer (invalid-number already blocks)', () => {
    const r = run('1280x704', '121', 'banana');
    expect(r.block).toContain('invalid-number');
    expect(r.warn).not.toContain('fps-unusual');
  });

  it('still requires -M vid_gen', () => {
    const result = checkModel('wan22-ti2v-5b', ['-p', 'x', '-W', '1280', '-H', '704', '--video-frames', '121', '--fps', '24']);
    expect(result.status).toBe(1);
    expect(result.block).toContain('video-mode-missing');
  });
});

describe('check-params.mjs on the Qwen-Image 2.1 and Layered required inputs (PRM-2 batch 2 review)', () => {
  const dm = ['--diffusion-model', 'qwen.gguf'];
  const llm = ['--llm', 'qwen-vl.gguf'];
  const vae = ['--vae', 'qwen-vae.safetensors'];
  const sigmas = ['--sigmas', 'qwen-image-2.1-turbo'];
  const base = ['-p', 'a lighthouse', '-W', '1024', '-H', '1024'];

  it.each(['qwen-image-21', 'qwen-image-21-turbo'])('%s passes with --tae in place of --vae, and -m in place of --diffusion-model', id => {
    const extra = id === 'qwen-image-21-turbo' ? sigmas : [];
    expect(checkModel(id, [...base, ...dm, ...llm, '--tae', 'taesd.safetensors', ...extra], 't2i').block).toEqual([]);
    expect(checkModel(id, [...base, '-m', 'qwen.gguf', ...llm, ...vae, ...extra], 't2i').block).toEqual([]);
  });

  it.each(['qwen-image-21', 'qwen-image-21-turbo'])('%s blocks a missing diffusion model, a missing --llm and a missing --vae each on its own', id => {
    const extra = id === 'qwen-image-21-turbo' ? sigmas : [];
    expect(checkModel(id, [...base, ...llm, ...vae, ...extra], 't2i').block).toEqual(['diffusion-model-missing']);
    expect(checkModel(id, [...base, ...dm, ...vae, ...extra], 't2i').block).toEqual(['llm-missing']);
    expect(checkModel(id, [...base, ...dm, ...llm, ...extra], 't2i').block).toEqual(['vae-missing']);
  });

  it('qwen-image-layered blocks a missing diffusion model, a missing --llm and a missing --vae each on its own', () => {
    const ref = ['-r', 'in.png'];
    expect(checkModel('qwen-image-layered', [...base, ...llm, ...vae, ...ref], 'edit-single').block).toEqual(['diffusion-model-missing']);
    expect(checkModel('qwen-image-layered', [...base, ...dm, ...vae, ...ref], 'edit-single').block).toEqual(['llm-missing']);
    expect(checkModel('qwen-image-layered', [...base, ...dm, ...llm, ...ref], 'edit-single').block).toEqual(['vae-missing']);
    // Layered lists the dedicated VAE slot only: --tae does not stand in for it.
    expect(checkModel('qwen-image-layered', [...base, ...dm, ...llm, '--tae', 't.safetensors', ...ref], 'edit-single').block).toEqual(['vae-missing']);
  });

  describe('qwen-image-layered source image', () => {
    const files = [...dm, ...llm, ...vae];
    it('blocks --mode transparent-rgba with -i only', () => {
      expect(checkModel('qwen-image-layered', [...base, ...files, '-i', 'in.png'], 'transparent-rgba').block).toEqual(['reference-missing']);
    });
    it('blocks with no --mode and no -r (the mode would be inferred as i2i)', () => {
      expect(checkModel('qwen-image-layered', [...base, ...files, '-i', 'in.png']).block).toEqual(['reference-missing']);
      expect(checkModel('qwen-image-layered', [...base, ...files]).block).toEqual(['reference-missing']);
    });
    it('blocks -r whose value is the next flag', () => {
      expect(checkModel('qwen-image-layered', [...base, ...files, '-r', '--steps', '8'], 'edit-single').block).toContain('reference-missing');
    });
    it('passes with -r or --ref-image and a real path, in any mode', () => {
      expect(checkModel('qwen-image-layered', [...base, ...files, '-r', 'in.png']).block).toEqual([]);
      expect(checkModel('qwen-image-layered', [...base, ...files, '--ref-image', 'in.png'], 'transparent-rgba').block).toEqual([]);
    });
  });

  describe('schedules and counts', () => {
    const t2 = [...base, ...dm, ...llm, ...vae];
    it('blocks qwen-image-21-turbo without --sigmas, naming the preset', () => {
      const r = checkModel('qwen-image-21-turbo', [...t2, '--steps', '8'], 't2i');
      expect(r.block).toEqual(['turbo-sigmas-missing']);
      expect(r.parsed?.block[0]?.message).toContain('--sigmas qwen-image-2.1-turbo');
    });
    it('accepts the preset or an explicit comma list on qwen-image-21-turbo', () => {
      expect(checkModel('qwen-image-21-turbo', [...t2, ...sigmas], 't2i').block).toEqual([]);
      expect(checkModel('qwen-image-21-turbo', [...t2, '--sigmas', '1.0,0.9,0.5,0.0'], 't2i').block).toEqual([]);
    });
    it('does not ask qwen-image-21 for --sigmas', () => {
      expect(checkModel('qwen-image-21', t2, 't2i').block).toEqual([]);
    });
    it('blocks a --qwen-image-layers that is not a positive integer, and accepts one that is', () => {
      const lay = [...base, ...dm, ...llm, ...vae, '-r', 'in.png'];
      expect(checkModel('qwen-image-layered', [...lay, '--qwen-image-layers', 'abc'], 'edit-single').block).toEqual(['invalid-number']);
      expect(checkModel('qwen-image-layered', [...lay, '--qwen-image-layers', '0'], 'edit-single').block).toEqual(['invalid-number']);
      expect(checkModel('qwen-image-layered', [...lay, '--qwen-image-layers', '4'], 'edit-single').block).toEqual([]);
      expect(checkModel('qwen-image-layered', [...lay, '--qwen-image-layers', '4'], 'edit-single').warn).toEqual([]);
    });
  });

  describe('qwen-image-21 maker sizes', () => {
    const files = [...dm, ...llm, ...vae];
    it.each(['2048x2048', '2400x1792', '1792x2400', '2528x1696', '1696x2528', '2752x1536', '1536x2752'])('gives no size-unusual for the maker size %s', size => {
      const [w, h] = size.split('x');
      const r = checkModel('qwen-image-21', ['-p', 'a lighthouse', '-W', w!, '-H', h!, ...files], 't2i');
      expect(r.block, r.stdout).toEqual([]);
      expect(r.warn, r.stdout).toEqual([]);
    });
    it('warns size-unusual for a size on the multiple but off the list', () => {
      const r = checkModel('qwen-image-21', ['-p', 'a lighthouse', '-W', '2400', '-H', '1824', ...files], 't2i');
      expect(r.block).toEqual([]);
      expect(r.warn).toEqual(['size-unusual']);
    });
  });
});

describe('check-params.mjs on SD-Turbo, SDXL-Turbo and SDXS (PRM-2 batch 3)', () => {
  const loadRecipe = (id: string): Recipe => JSON.parse(fs.readFileSync(path.join(RECIPES, `${id}.json`), 'utf8')) as Recipe;

  it.each(['sd-turbo', 'sdxl-turbo', 'sdxs'])('accepts %s recipe defaults with no block and no warning', id => {
    const result = checkModel(id, recipeArgs(loadRecipe(id)));
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.block, result.stdout).toEqual([]);
    expect(result.warn, result.stdout).toEqual([]);
  });

  it.each(['sd-turbo', 'sdxl-turbo', 'sdxs'])('warns negative-ignored on %s without blocking', id => {
    const result = checkModel(id, [...recipeArgs(loadRecipe(id)), '-n', 'blurry']);
    expect(result.status, result.stdout).toBe(0);
    expect(result.block, result.stdout).toEqual([]);
    expect(result.warn, result.stdout).toContain('negative-ignored');
    // Codex review: the sources tie the unused negative to guidance off (unit CFG in the runtime), not to the model at any cfg.
    expect(result.parsed?.warn.find(item => item.rule === 'negative-ignored')?.message).toMatch(/cfg 1/i);
    const guided = checkModel(id, ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '1', '--cfg-scale', '7', '-n', 'blurry']);
    expect(guided.warn, guided.stdout).not.toContain('negative-ignored');
  });

  // Codex review: the pinned runtime parses every occurrence of --steps and --cfg-scale and fails on an invalid one,
  // so a later valid occurrence does not rescue it; and a non-decimal cfg such as 0b1 is not read as 1.
  it.each(['sd-turbo', 'sdxl-turbo', 'sdxs'])('blocks an invalid --steps or --cfg-scale on %s, also when a later occurrence is valid', id => {
    const base = ['-p', 'a lighthouse', '-W', '512', '-H', '512'];
    const stepsJunk = checkModel(id, [...base, '--steps', 'junk', '--steps', '1', '--cfg-scale', '1']);
    expect(stepsJunk.status, stepsJunk.stdout).toBe(1);
    expect(stepsJunk.block, stepsJunk.stdout).toContain('invalid-number');
    const cfgJunk = checkModel(id, [...base, '--steps', '1', '--cfg-scale', 'junk', '--cfg-scale', '1']);
    expect(cfgJunk.status, cfgJunk.stdout).toBe(1);
    expect(cfgJunk.block, cfgJunk.stdout).toContain('invalid-number');
    const cfgBinary = checkModel(id, [...base, '--steps', '1', '--cfg-scale', '0b1']);
    expect(cfgBinary.status, cfgBinary.stdout).toBe(1);
    expect(cfgBinary.block, cfgBinary.stdout).toContain('invalid-number');
    const decimal = checkModel(id, [...base, '--steps', '1', '--cfg-scale', '1.0']);
    expect(decimal.status, decimal.stdout).toBe(0);
    expect(decimal.block, decimal.stdout).toEqual([]);
    expect(decimal.warn, decimal.stdout).toEqual([]);
  });

  it('accepts the plain decimal cfg forms the existing cards use, including a negative and a fraction', () => {
    for (const cfg of ['4.5', '-1', '.5', '7']) {
      const result = checkModel('sdxl', ['-p', 'a lighthouse', '-W', '1024', '-H', '1024', '--cfg-scale', cfg]);
      expect(result.block, `${cfg} ${result.stdout}`).toEqual([]);
    }
  });

  it('names the maker\'s preferred size, not a bucket list, when a Turbo size warns', () => {
    const result = checkModel('sd-turbo', ['-p', 'a lighthouse', '-W', '768', '-H', '768', '--steps', '1', '--cfg-scale', '1']);
    const message = result.parsed?.warn.find(item => item.rule === 'size-unusual')?.message ?? '';
    expect(message).toMatch(/preferred size/);
    expect(message).not.toMatch(/bucket/);
  });

  it.each(['sd-turbo', 'sdxl-turbo', 'sdxs'])('blocks size-multiple for -W 512 -H 520 on %s', id => {
    const result = checkModel(id, ['-p', 'a lighthouse', '-W', '512', '-H', '520', '--steps', '1', '--cfg-scale', '1']);
    expect(result.status, result.stdout).toBe(1);
    expect(result.block, result.stdout).toContain('size-multiple');
  });

  it('warns size-unusual for 768x768 on the two Turbo ids and gives no warning on sdxs', () => {
    for (const id of ['sd-turbo', 'sdxl-turbo']) {
      const result = checkModel(id, ['-p', 'a lighthouse', '-W', '768', '-H', '768', '--steps', '1', '--cfg-scale', '1']);
      expect(result.status, `${id} ${result.stdout}`).toBe(0);
      expect(result.block, `${id} ${result.stdout}`).toEqual([]);
      expect(result.warn, `${id} ${result.stdout}`).toEqual(['size-unusual']);
    }
    const sdxs = checkModel('sdxs', ['-p', 'a lighthouse', '-W', '768', '-H', '768', '--steps', '1', '--cfg-scale', '1']);
    expect(sdxs.status, sdxs.stdout).toBe(0);
    expect(sdxs.block, sdxs.stdout).toEqual([]);
    expect(sdxs.warn, sdxs.stdout).toEqual([]);
  });

  it('blocks mandatory steps and cfg on sdxs when omitted or not 1', () => {
    const noSteps = checkModel('sdxs', ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--cfg-scale', '1']);
    expect(noSteps.status).toBe(1);
    expect(noSteps.block).toContain('steps-fixed');
    expect(noSteps.parsed?.block.find(item => item.rule === 'steps-fixed')?.message).toMatch(/20 steps/);

    const fourSteps = checkModel('sdxs', ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '4', '--cfg-scale', '1']);
    expect(fourSteps.status).toBe(1);
    expect(fourSteps.block).toContain('steps-fixed');

    const cfgSeven = checkModel('sdxs', ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '1', '--cfg-scale', '7']);
    expect(cfgSeven.status).toBe(1);
    expect(cfgSeven.block).toContain('cfg-fixed');

    const noCfg = checkModel('sdxs', ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '1']);
    expect(noCfg.status).toBe(1);
    expect(noCfg.block).toContain('cfg-fixed');
    // The runtime default is named only when the flag is left out.
    expect(noCfg.parsed?.block.find(item => item.rule === 'cfg-fixed')?.message).toMatch(/7\.0/);
  });

  it.each(['sd-turbo', 'sdxl-turbo'])('warns on %s for steps above 4 or omitted, and for cfg not 1 or omitted, while accepting 4 steps at cfg 1', id => {
    const ok = checkModel(id, ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '4', '--cfg-scale', '1']);
    expect(ok.status, ok.stdout).toBe(0);
    expect(ok.block, ok.stdout).toEqual([]);
    expect(ok.warn, ok.stdout).toEqual([]);

    const eightSteps = checkModel(id, ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '8', '--cfg-scale', '1']);
    expect(eightSteps.status, eightSteps.stdout).toBe(0);
    expect(eightSteps.block, eightSteps.stdout).toEqual([]);
    expect(eightSteps.warn, eightSteps.stdout).toEqual(['steps-unusual']);

    const missingSteps = checkModel(id, ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--cfg-scale', '1']);
    expect(missingSteps.status, missingSteps.stdout).toBe(0);
    expect(missingSteps.warn, missingSteps.stdout).toEqual(['steps-unusual']);
    expect(missingSteps.parsed?.warn.find(item => item.rule === 'steps-unusual')?.message).toMatch(/20 steps/);

    const missingCfg = checkModel(id, ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '1']);
    expect(missingCfg.status, missingCfg.stdout).toBe(0);
    expect(missingCfg.block, missingCfg.stdout).toEqual([]);
    expect(missingCfg.warn, missingCfg.stdout).toEqual(['cfg-unusual']);
    expect(missingCfg.parsed?.warn.find(item => item.rule === 'cfg-unusual')?.message).toMatch(/7\.0/);

    const cfgSeven = checkModel(id, ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '1', '--cfg-scale', '7']);
    expect(cfgSeven.status, cfgSeven.stdout).toBe(0);
    expect(cfgSeven.warn, cfgSeven.stdout).toEqual(['cfg-unusual']);
  });

  // Copilot review of batch 3: a flag after --cfg-scale is a missing value, not the cfg value.
  it('reports --cfg-scale followed by another flag as a missing value, and still reads a negative cfg as a value', () => {
    const missing = checkModel('sdxs', ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--cfg-scale', '--steps', '1']);
    expect(missing.status).toBe(1);
    expect(missing.block).toEqual(['missing-value']);
    const negative = checkModel('sdxs', ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '1', '--cfg-scale', '-1']);
    expect(negative.block).toEqual(['cfg-fixed']);
  });

  // Declined review finding: the maker's steps-times-strength floor is the Diffusers pipeline's. The pinned runtime keeps
  // min(floor(steps * strength) + 1, steps) steps (src/api/templates/image_helpers.dgl), so it never runs zero steps and the checker states no rule.
  it.each(['sd-turbo', 'sdxl-turbo'])('raises nothing on %s image-to-image at a low steps-times-strength (the runtime still runs a step)', id => {
    const low = checkModel(id, ['-p', 'a lighthouse', '-i', 'in.png', '-W', '512', '-H', '512', '--steps', '1', '--strength', '0.5', '--cfg-scale', '1'], 'i2i');
    expect(low.status, low.stdout).toBe(0);
    expect(low.parsed?.mode).toBe('i2i');
    expect(low.block).toEqual([]);
    expect(low.warn).toEqual([]);
  });

  it('leaves existing models without sampling rules unchanged when --steps and --cfg-scale are omitted', () => {
    const sdxl = checkModel('sdxl', ['-p', 'a lighthouse', '-W', '1024', '-H', '1024']);
    expect(sdxl.status).toBe(0);
    expect(sdxl.block).toEqual([]);
    expect(sdxl.warn).toEqual([]);
  });
});

describe('check-params.mjs on Z-Image, Ovis-Image, LLaDA-Image and MOSS Image (PRM-2 batch 4)', () => {
  const loadRecipe = (id: string): Recipe => JSON.parse(fs.readFileSync(path.join(RECIPES, `${id}.json`), 'utf8')) as Recipe;

  it.each(['z-image', 'ovis-image', 'llada-image', 'llada-image-turbo', 'moss-image-base', 'moss-image-sft'])(
    'raises no block and no warning on the defaults of recipe %s',
    id => {
      const { card, mode, extra } = RECIPE_TO_CARD[id]!;
      const res = checkModel(card, [...recipeArgs(loadRecipe(id)), ...extra], mode);
      expect(res.status, res.stdout + res.stderr).toBe(0);
      expect(res.block, res.stdout).toEqual([]);
      expect(res.warn, res.stdout).toEqual([]);
    },
  );

  it.each(['z-image', 'ovis-image'])('enforces no size multiple or bucket warning on %s and uses negative prompts at recipe CFG', id => {
    const { extra } = RECIPE_TO_CARD[id]!;
    const odd = checkModel(id, ['-p', 'a lighthouse', '-W', '1001', '-H', '999', ...extra], 't2i');
    expect(odd.status, odd.stdout).toBe(0);
    expect(odd.block, odd.stdout).toEqual([]);
    expect(odd.warn, odd.stdout).toEqual([]);

    const neg = checkModel(id, [...recipeArgs(loadRecipe(id)), '-n', 'blurry', ...extra], 't2i');
    expect(neg.warn, neg.stdout).toEqual([]);
  });

  it('blocks each required file when missing and names the model-specific --llm encoder', () => {
    const base = ['-p', 'a lighthouse', '-W', '1024', '-H', '1024'];
    const dm = ['--diffusion-model', 'm.gguf'];
    const llm = ['--llm', 'l.gguf'];
    const vae = ['--vae', 'v.safetensors'];
    const tok = ['--tokenizer', 'tokenizer.json'];
    const conn = ['--embeddings-connectors', 'connectors.safetensors'];

    for (const [card, extra, expectedLlm] of [
      ['qwen-image-21', [], /Qwen2\.5-VL/],
      ['z-image', [], /Qwen3 text encoder/],
      ['ovis-image', [], /Ovis 2\.5/],
      ['llada-image', [...tok, ...conn], /LLaDA2.*same checkpoint/],
      ['llada-image-turbo', [...tok, ...conn], /LLaDA2.*same checkpoint/],
      ['moss-image', [...tok], /Qwen3\.5 9B/],
    ] as const) {
      expect(checkModel(card, [...base, ...llm, ...vae, ...extra], 't2i').block).toEqual(['diffusion-model-missing']);
      const missingLlm = checkModel(card, [...base, ...dm, ...vae, ...extra], 't2i');
      expect(missingLlm.block).toEqual(['llm-missing']);
      expect(missingLlm.parsed?.block[0]?.message).toMatch(expectedLlm);
      expect(checkModel(card, [...base, ...dm, ...llm, ...extra], 't2i').block).toEqual(['vae-missing']);
      expect(checkModel(card, [...base, ...dm, ...llm, '--tae', 'tae.safetensors', ...extra], 't2i').block).toEqual([]);
      if (card === 'qwen-image-21') {
        expect(checkModel(card, [...base, '-m', 'full.gguf', ...llm, '--tae', 'tae.safetensors', ...extra], 't2i').block).toEqual([]);
      } else {
        expect(checkModel(card, [...base, '-m', 'full.gguf', ...llm, ...vae, ...extra], 't2i').block).toEqual(['diffusion-model-missing']);
        expect(checkModel(card, [...base, '--model', 'full.gguf', ...llm, ...vae, ...extra], 't2i').block).toEqual(['diffusion-model-missing']);
      }
    }

    expect(checkModel('moss-image', [...base, ...dm, ...llm, ...vae], 't2i').block).toEqual(['tokenizer-missing']);
    expect(checkModel('llada-image', [...base, ...dm, ...llm, ...conn, ...vae], 't2i').block).toEqual(['tokenizer-missing']);
    expect(checkModel('llada-image', [...base, ...dm, ...llm, ...tok, ...vae], 't2i').block).toEqual(['connectors-missing']);
    expect(checkModel('llada-image-turbo', [...base, ...dm, ...llm, ...conn, ...vae], 't2i').block).toEqual(['tokenizer-missing']);
    expect(checkModel('llada-image-turbo', [...base, ...dm, ...llm, ...tok, ...vae], 't2i').block).toEqual(['connectors-missing']);
  });

  it('checks LLaDA editing rules: missing -r, multiple of 32 in edit vs 16 in t2i, and base 1024x1024 warning', () => {
    const files = [
      '--diffusion-model', 'llada.gguf',
      '--llm', 'llada-llm.gguf',
      '--tokenizer', 'tokenizer.json',
      '--embeddings-connectors', 'llada-connectors-edit.safetensors',
      '--vae', 'llada_vae.safetensors',
    ];

    expect(checkModel('llada-image', ['-p', 'change sign', '-W', '1024', '-H', '1024', ...files], 'edit-single').block).toContain('reference-missing');
    expect(checkModel('llada-image-turbo', ['-p', 'change sign', '-W', '1024', '-H', '1024', ...files], 'edit-single').block).toContain('reference-missing');

    // 1040 is divisible by 16 (valid in t2i) but not by 32 (blocked in edit-single on either axis); 1056 is divisible by 32 but not 64.
    expect(checkModel('llada-image', ['-p', 'a lighthouse', '-W', '1040', '-H', '1024', ...files], 't2i').block).toEqual([]);
    expect(checkModel('llada-image', ['-p', 'a lighthouse', '-W', '1024', '-H', '1040', ...files], 't2i').block).toEqual([]);

    const baseWidthOff32 = checkModel('llada-image', ['-p', 'change sign', '-r', 'in.png', '-W', '1040', '-H', '1024', ...files], 'edit-single');
    expect(baseWidthOff32.status).toBe(1);
    expect(baseWidthOff32.block).toContain('size-multiple');

    const baseHeightOff32 = checkModel('llada-image', ['-p', 'change sign', '-r', 'in.png', '-W', '1024', '-H', '1040', ...files], 'edit-single');
    expect(baseHeightOff32.status).toBe(1);
    expect(baseHeightOff32.block).toContain('size-multiple');

    const turboWidthOff32 = checkModel('llada-image-turbo', ['-p', 'change sign', '-r', 'in.png', '-W', '1040', '-H', '1024', '--steps', '4', '--cfg-scale', '1', ...files], 'edit-single');
    expect(turboWidthOff32.status).toBe(1);
    expect(turboWidthOff32.block).toContain('size-multiple');

    const turboHeightOff32 = checkModel('llada-image-turbo', ['-p', 'change sign', '-r', 'in.png', '-W', '1024', '-H', '1040', '--steps', '4', '--cfg-scale', '1', ...files], 'edit-single');
    expect(turboHeightOff32.status).toBe(1);
    expect(turboHeightOff32.block).toContain('size-multiple');

    // Divisible by 32 but not 64 passes the edit multiple rule on both axes.
    const turbo32Not64W = checkModel('llada-image-turbo', ['-p', 'change sign', '-r', 'in.png', '-W', '1056', '-H', '1024', '--steps', '4', '--cfg-scale', '1', ...files], 'edit-single');
    expect(turbo32Not64W.status).toBe(0);
    expect(turbo32Not64W.block).toEqual([]);
    expect(turbo32Not64W.warn).toEqual([]);

    const turbo32Not64H = checkModel('llada-image-turbo', ['-p', 'change sign', '-r', 'in.png', '-W', '1024', '-H', '1056', '--steps', '4', '--cfg-scale', '1', ...files], 'edit-single');
    expect(turbo32Not64H.status).toBe(0);
    expect(turbo32Not64H.block).toEqual([]);
    expect(turbo32Not64H.warn).toEqual([]);

    const base32Not64 = checkModel('llada-image', ['-p', 'change sign', '-r', 'in.png', '-W', '1056', '-H', '1024', ...files], 'edit-single');
    expect(base32Not64.status).toBe(0);
    expect(base32Not64.block).toEqual([]);
    expect(base32Not64.warn).toEqual(['size-unusual']);

    // Base edit warns at 512x512 and passes cleanly at 1024x1024; Turbo edits cleanly at 512x512 without size-unusual.
    const baseEdit512 = checkModel('llada-image', ['-p', 'change sign', '-r', 'in.png', '-W', '512', '-H', '512', ...files], 'edit-single');
    expect(baseEdit512.status).toBe(0);
    expect(baseEdit512.block).toEqual([]);
    expect(baseEdit512.warn).toEqual(['size-unusual']);

    const baseEdit1024 = checkModel('llada-image', ['-p', 'change sign', '-r', 'in.png', '-W', '1024', '-H', '1024', ...files], 'edit-single');
    expect(baseEdit1024.status).toBe(0);
    expect(baseEdit1024.block).toEqual([]);
    expect(baseEdit1024.warn).toEqual([]);

    const turboEdit512 = checkModel('llada-image-turbo', ['-p', 'change sign', '-r', 'in.png', '-W', '512', '-H', '512', '--steps', '4', '--cfg-scale', '1', ...files], 'edit-single');
    expect(turboEdit512.status).toBe(0);
    expect(turboEdit512.block).toEqual([]);
    expect(turboEdit512.warn).toEqual([]);
  });

  it('warns on LLaDA-Image-Turbo for steps outside 2 to 4 or omitted, cfg not 1 or omitted, and -n at unit CFG', () => {
    const { extra } = RECIPE_TO_CARD['llada-image-turbo']!;
    const base = ['-p', 'a lighthouse', '-W', '1024', '-H', '1024', ...extra];

    for (const badStep of ['1', '5']) {
      const res = checkModel('llada-image-turbo', [...base, '--steps', badStep, '--cfg-scale', '1'], 't2i');
      expect(res.status, `steps=${badStep}`).toBe(0);
      expect(res.block, `steps=${badStep}`).toEqual([]);
      expect(res.warn, `steps=${badStep}`).toEqual(['steps-unusual']);
      expect(res.parsed?.warn[0]?.message, `steps=${badStep}`).toMatch(/2 to 4/);
    }
    for (const goodStep of ['2', '4']) {
      const res = checkModel('llada-image-turbo', [...base, '--steps', goodStep, '--cfg-scale', '1'], 't2i');
      expect(res.status, `steps=${goodStep}`).toBe(0);
      expect(res.block, `steps=${goodStep}`).toEqual([]);
      expect(res.warn, `steps=${goodStep}`).toEqual([]);
    }
    const omittedSteps = checkModel('llada-image-turbo', [...base, '--cfg-scale', '1'], 't2i');
    expect(omittedSteps.warn).toEqual(['steps-unusual']);
    expect(omittedSteps.parsed?.warn[0]?.message).toMatch(/2 to 4/);

    // Other models keep their 1 to 4 steps message unchanged.
    const sdTurboOne = checkModel('sd-turbo', ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '1', '--cfg-scale', '1']);
    expect(sdTurboOne.warn).toEqual([]);
    const sdTurboEight = checkModel('sd-turbo', ['-p', 'a lighthouse', '-W', '512', '-H', '512', '--steps', '8', '--cfg-scale', '1']);
    expect(sdTurboEight.warn).toEqual(['steps-unusual']);
    expect(sdTurboEight.parsed?.warn[0]?.message).toMatch(/1 to 4/);

    expect(checkModel('llada-image-turbo', [...base, '--steps', '4', '--cfg-scale', '5'], 't2i').warn).toEqual(['cfg-unusual']);
    expect(checkModel('llada-image-turbo', [...base, '--steps', '4'], 't2i').warn).toEqual(['cfg-unusual']);
    expect(checkModel('llada-image-turbo', [...base, '--steps', '4', '--cfg-scale', '1', '-n', 'blurry'], 't2i').warn).toEqual(['negative-ignored']);
  });

  it('blocks missing-value when required file flags are followed by another option and leaves that option to the parser', () => {
    const mossMissingTok = checkModel('moss-image', [
      '-p', 'a lighthouse', '-W', '1024', '-H', '1024',
      '--diffusion-model', 'moss-base.safetensors', '--llm', 'qwen35.gguf', '--vae', 'flux2_ae.safetensors',
      '--tokenizer', '--offload-to-cpu',
    ], 't2i');
    expect(mossMissingTok.status).toBe(1);
    expect(mossMissingTok.block).toEqual(['missing-value']);

    // Leaves --vae to the parser, so vae-missing is not raised.
    const mossTokBeforeVae = checkModel('moss-image', [
      '-p', 'a lighthouse', '-W', '1024', '-H', '1024',
      '--diffusion-model', 'moss-base.safetensors', '--llm', 'qwen35.gguf',
      '--tokenizer', '--vae', 'flux2_ae.safetensors',
    ], 't2i');
    expect(mossTokBeforeVae.status).toBe(1);
    expect(mossTokBeforeVae.block).toEqual(['missing-value']);

    const lladaMissingConn = checkModel('llada-image', [
      '-p', 'a lighthouse', '-W', '1024', '-H', '1024',
      '--diffusion-model', 'llada-base.gguf', '--llm', 'llada-base-llm.gguf', '--tokenizer', 'tokenizer.json', '--vae', 'llada_vae.safetensors',
      '--embeddings-connectors', '--offload-to-cpu',
    ], 't2i');
    expect(lladaMissingConn.status).toBe(1);
    expect(lladaMissingConn.block).toEqual(['missing-value']);

    const lladaTurboConnBeforeVae = checkModel('llada-image-turbo', [
      '-p', 'a lighthouse', '-W', '1024', '-H', '1024', '--steps', '4', '--cfg-scale', '1',
      '--diffusion-model', 'llada-turbo.gguf', '--llm', 'llada-turbo-llm.gguf', '--tokenizer', 'tokenizer.json',
      '--embeddings-connectors', '--vae', 'llada_vae.safetensors',
    ], 't2i');
    expect(lladaTurboConnBeforeVae.status).toBe(1);
    expect(lladaTurboConnBeforeVae.block).toEqual(['missing-value']);

    const zImageMissingDm = checkModel('z-image', [
      '-p', 'a lighthouse', '-W', '1024', '-H', '1024',
      '--diffusion-model', '--llm', 'qwen3.gguf', '--vae', 'ae.safetensors',
    ], 't2i');
    expect(zImageMissingDm.status).toBe(1);
    expect(zImageMissingDm.block).toEqual(['missing-value']);
  });

  it('blocks published text-to-image-only connectors in LLaDA edit modes while accepting -edit and self-built filenames', () => {
    const baseFiles = (conn: string) => [
      '--diffusion-model', 'llada-base.gguf', '--llm', 'llada-base-llm.gguf',
      '--tokenizer', 'tokenizer.json', '--embeddings-connectors', conn, '--vae', 'llada_vae.safetensors',
    ];
    const turboFiles = (conn: string) => [
      '--diffusion-model', 'llada-turbo.gguf', '--llm', 'llada-turbo-llm.gguf',
      '--tokenizer', 'tokenizer.json', '--embeddings-connectors', conn, '--vae', 'llada_vae.safetensors',
      '--steps', '4', '--cfg-scale', '1',
    ];

    for (const conn of ['llada-image-connectors.safetensors', 'models/llada-image-connectors.safetensors']) {
      const editSingle = checkModel('llada-image', ['-p', 'change sign', '-r', 'in.png', '-W', '1024', '-H', '1024', ...baseFiles(conn)]);
      expect(editSingle.status).toBe(1);
      expect(editSingle.parsed?.mode).toBe('edit-single');
      expect(editSingle.block).toEqual(['connectors-no-sigvq']);
      const msg = editSingle.parsed?.block[0]?.message ?? '';
      expect(msg).toMatch(/SigVQ/);
      expect(msg).toMatch(/-edit/);
      expect(msg).toMatch(/sigvq/);

      const editMulti = checkModel('llada-image', ['-p', 'combine', '-r', 'a.png', '-r', 'b.png', '-W', '1024', '-H', '1024', ...baseFiles(conn)]);
      expect(editMulti.status).toBe(1);
      expect(editMulti.parsed?.mode).toBe('edit-multi-ref');
      expect(editMulti.block).toEqual(['connectors-no-sigvq']);

      const t2i = checkModel('llada-image', ['-p', 'a lighthouse', '-W', '1024', '-H', '1024', ...baseFiles(conn)], 't2i');
      expect(t2i.status).toBe(0);
      expect(t2i.block).toEqual([]);
      expect(t2i.warn).toEqual([]);
    }

    for (const conn of ['llada-image-connectors-edit.safetensors', 'llada_connectors.safetensors']) {
      const ok = checkModel('llada-image', ['-p', 'change sign', '-r', 'in.png', '-W', '1024', '-H', '1024', ...baseFiles(conn)], 'edit-single');
      expect(ok.status).toBe(0);
      expect(ok.block).toEqual([]);
      expect(ok.warn).toEqual([]);
    }

    for (const conn of ['llada-image-turbo-connectors.safetensors', 'models/llada-image-turbo-connectors.safetensors']) {
      const editSingle = checkModel('llada-image-turbo', ['-p', 'change sign', '-r', 'in.png', '-W', '1024', '-H', '1024', ...turboFiles(conn)]);
      expect(editSingle.status).toBe(1);
      expect(editSingle.parsed?.mode).toBe('edit-single');
      expect(editSingle.block).toEqual(['connectors-no-sigvq']);

      const editMulti = checkModel('llada-image-turbo', ['-p', 'combine', '-r', 'a.png', '-r', 'b.png', '-W', '1024', '-H', '1024', ...turboFiles(conn)]);
      expect(editMulti.status).toBe(1);
      expect(editMulti.parsed?.mode).toBe('edit-multi-ref');
      expect(editMulti.block).toEqual(['connectors-no-sigvq']);

      const t2i = checkModel('llada-image-turbo', ['-p', 'a lighthouse', '-W', '1024', '-H', '1024', ...turboFiles(conn)], 't2i');
      expect(t2i.status).toBe(0);
      expect(t2i.block).toEqual([]);
      expect(t2i.warn).toEqual([]);
    }

    for (const conn of ['llada-image-turbo-connectors-edit.safetensors', 'my-turbo-sigvq.safetensors']) {
      const ok = checkModel('llada-image-turbo', ['-p', 'change sign', '-r', 'in.png', '-W', '1024', '-H', '1024', ...turboFiles(conn)], 'edit-single');
      expect(ok.status).toBe(0);
      expect(ok.block).toEqual([]);
      expect(ok.warn).toEqual([]);
    }
  });

  it('warns size-unusual outside the pixel-area bounds on Z-Image and MOSS Image and cfg-unusual on explicit out-of-range Z-Image CFG', () => {
    const zExtra = RECIPE_TO_CARD['z-image']!.extra;
    for (const [w, h] of [['512', '512'], ['256', '1024'], ['1024', '4096']]) {
      const ok = checkModel('z-image', ['-p', 'a lighthouse', '-W', w, '-H', h, ...zExtra], 't2i');
      expect(ok.status, `${w}x${h}`).toBe(0);
      expect(ok.block, `${w}x${h}`).toEqual([]);
      expect(ok.warn, `${w}x${h}`).toEqual([]);
    }
    for (const [w, h] of [['256', '1020'], ['64', '64'], ['2048', '2112'], ['2048', '2560']]) {
      const bad = checkModel('z-image', ['-p', 'a lighthouse', '-W', w, '-H', h, ...zExtra], 't2i');
      expect(bad.status, `${w}x${h}`).toBe(0);
      expect(bad.block, `${w}x${h}`).toEqual([]);
      expect(bad.warn, `${w}x${h}`).toEqual(['size-unusual']);
    }

    for (const cfg of ['3.0', '4', '5.0']) {
      const ok = checkModel('z-image', ['-p', 'a lighthouse', '-W', '720', '-H', '1280', '--cfg-scale', cfg, ...zExtra], 't2i');
      expect(ok.status, `cfg=${cfg}`).toBe(0);
      expect(ok.warn, `cfg=${cfg}`).toEqual([]);
    }
    for (const cfg of ['2.9', '5.1', '12']) {
      const bad = checkModel('z-image', ['-p', 'a lighthouse', '-W', '720', '-H', '1280', '--cfg-scale', cfg, ...zExtra], 't2i');
      expect(bad.status, `cfg=${cfg}`).toBe(0);
      expect(bad.block, `cfg=${cfg}`).toEqual([]);
      expect(bad.warn, `cfg=${cfg}`).toEqual(['cfg-unusual']);
    }
    expect(checkModel('z-image', ['-p', 'a lighthouse', '-W', '720', '-H', '1280', ...zExtra], 't2i').warn).toEqual([]);
    for (const steps of ['2', '20']) {
      expect(checkModel('z-image', ['-p', 'a lighthouse', '-W', '720', '-H', '1280', '--steps', steps, ...zExtra], 't2i').warn).toEqual([]);
    }

    const mossExtra = RECIPE_TO_CARD['moss-image-base']!.extra;
    for (const [w, h] of [['512', '512'], ['256', '1024'], ['1024', '4096']]) {
      const ok = checkModel('moss-image', ['-p', 'a lighthouse', '-W', w, '-H', h, ...mossExtra], 't2i');
      expect(ok.status, `moss ${w}x${h}`).toBe(0);
      expect(ok.block, `moss ${w}x${h}`).toEqual([]);
      expect(ok.warn, `moss ${w}x${h}`).toEqual([]);
    }
    for (const [w, h] of [['256', '1008'], ['2048', '2112'], ['2048', '2560']]) {
      const bad = checkModel('moss-image', ['-p', 'a lighthouse', '-W', w, '-H', h, ...mossExtra], 't2i');
      expect(bad.status, `moss ${w}x${h}`).toBe(0);
      expect(bad.block, `moss ${w}x${h}`).toEqual([]);
      expect(bad.warn, `moss ${w}x${h}`).toEqual(['size-unusual']);
    }
  });

  it('scopes --tokenizer and --embeddings-connectors parsing so existing ids keep 030dc85b behaviour', () => {
    const zTurbo = checkModel('z-image-turbo', ['-p', 'a fox', '-W', '1024', '-H', '1024', '--tokenizer']);
    expect(zTurbo.status).toBe(0);
    expect(zTurbo.block).toEqual([]);
    expect(zTurbo.warn).toEqual([]);

    const sdxl = checkModel('sdxl', ['-p', 'a fox', '-W', '1024', '-H', '1024', '--embeddings-connectors']);
    expect(sdxl.status).toBe(0);
    expect(sdxl.block).toEqual([]);
    expect(sdxl.warn).toEqual([]);
  });

  it('blocks off-16 sizes on MOSS Image and warns on -n only at explicit unit CFG', () => {
    const { extra } = RECIPE_TO_CARD['moss-image-base']!;
    const off16 = checkModel('moss-image', ['-p', 'a lighthouse', '-W', '1000', '-H', '1024', ...extra], 't2i');
    expect(off16.status).toBe(1);
    expect(off16.block).toContain('size-multiple');

    const guidedNeg = checkModel('moss-image', [...recipeArgs(loadRecipe('moss-image-base')), '-n', 'worst quality', ...extra], 't2i');
    expect(guidedNeg.block).toEqual([]);
    expect(guidedNeg.warn).toEqual([]);

    const unitCfgNeg = checkModel('moss-image', ['-p', 'a lighthouse', '-W', '1024', '-H', '1024', '--cfg-scale', '1', '-n', 'worst quality', ...extra], 't2i');
    expect(unitCfgNeg.warn).toEqual(['negative-ignored']);
  });
});
