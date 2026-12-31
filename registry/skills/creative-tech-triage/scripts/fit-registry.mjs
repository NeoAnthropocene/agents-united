/**
 * The fit rule of each modality. triage.mjs and fetch-stack.mjs choose the package and runtime build of an entry through
 * `fitFor(stack.modality)`; a modality without its own rule uses `pickEntry`.
 *
 * Every fit function has the signature and result of `pickEntry` in lib.mjs:
 *   (machine, runtime, entry, { usedDiskBytes, buildsCounted }) -> { verdict, reason?, pkg, build, device, diskNeedBytes, notes, ... }
 *
 * To add a modality: import its function below and add one key to FITS. lib.mjs never imports this file.
 */
import { pickEntry } from './lib.mjs';
import { pickEntry3d } from './fit-3d.mjs';
import { pickVideo } from './fit-video.mjs';
import { pickImage } from './fit-image.mjs';
import { pickComfyStage } from './fit-comfy-stage.mjs';

/** Sound: a ComfyUI entry uses the shared staged fit, every other sound entry `pickEntry`. */
export function pickSound(machine, runtime, entry, options) {
  return entry.runtime === 'comfyui' ? pickComfyStage(machine, entry, 'sound', options) : pickEntry(machine, runtime, entry, options);
}

export const FITS = {
  sound: pickSound,
  image: pickImage,
  '3d': pickEntry3d,
  video: pickVideo,
};

/**
 * The passes the stack loop makes over a modality's entries (each pass tries every entry in stack order and stops at the first fit).
 * Video: every entry's largest clip first, then the smaller clips (fit-video.mjs `jobs`). Every other modality: one pass.
 */
const PASSES = { video: [{ jobs: 'first' }, { jobs: 'rest' }] };
export const passesFor = modality => (Object.hasOwn(PASSES, modality) ? PASSES[modality] : [{}]);

/** The fit function of a modality: its registered rule, else `pickEntry`. */
export function fitFor(modality) {
  return Object.hasOwn(FITS, modality) ? FITS[modality] : pickEntry;
}
