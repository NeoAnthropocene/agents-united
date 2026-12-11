/**
 * The fit rule of each modality. triage.mjs and fetch-stack.mjs choose the package and runtime build of an entry through
 * `fitFor(stack.modality)`; a modality without its own rule uses `pickEntry` (the sound and image rule).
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

export const FITS = {
  sound: pickEntry,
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
