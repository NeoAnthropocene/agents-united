/** Image fit entry points. Staged image and sound packages share the ComfyUI fit. */
import { pickEntry } from './lib.mjs';
import { pickComfyStage, validateComfyStage } from './fit-comfy-stage.mjs';

export { comfyStages as comfyImageStages, validateBestAt } from './fit-comfy-stage.mjs';
export const validateComfyImage = (entry, bad) => validateComfyStage(entry, bad, 'image');
export const pickComfyImage = (machine, entry, options) => pickComfyStage(machine, entry, 'image', options);

export function pickImage(machine, runtime, entry, options = {}) {
  if (entry.runtime !== 'comfyui') return pickEntry(machine, runtime, entry, options);
  return pickComfyImage(machine, entry, options);
}
