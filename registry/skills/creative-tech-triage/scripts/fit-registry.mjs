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

export const FITS = {
  sound: pickEntry,
  image: pickEntry,
  '3d': pickEntry3d,
};

/** The fit function of a modality: its registered rule, else `pickEntry`. */
export function fitFor(modality) {
  return Object.hasOwn(FITS, modality) ? FITS[modality] : pickEntry;
}
