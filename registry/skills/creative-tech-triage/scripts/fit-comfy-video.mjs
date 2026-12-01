import { GIB, HEX40, isObject, isText, newFileBytes, packageBytes } from './lib.mjs';

export const COMFY_INSTALL = 'install ComfyUI Desktop';

/** Comfy Desktop is user-managed. No archive or installation time is part of the fit. */
export function pickComfyVideo(machine, entry, { packageId = null, usedDiskBytes = 0, filesCounted = new Set() } = {}) {
  const no = reason => ({ verdict: 'no-fit', reason, notes: [] });
  if (entry.status === 'held') return no('held');
  if (machine.family === 'macos' || machine.gpu?.vendor !== 'nvidia' || machine.backends.cuda !== 'present') return no('requires NVIDIA CUDA');
  if (!machine.comfyui && !(machine.family === 'windows' && machine.arch === 'x64')) return no('ComfyUI Desktop unavailable for this system');
  const h = entry.fitHeuristic;
  const availableGiB = machine.gpu.vramGiB;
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

export function validateComfyVideo(entry, bad) {
  const problem = msg => bad(`entry ${entry.id}: ${msg}`);
  const h = entry.fitHeuristic;
  if (!isObject(h) || ![h.minimumVramGiB, h.recommendedVramGiB, h.offloadFileMultiplier, h.offloadReserveGiB]
    .every(v => Number.isFinite(v) && v > 0) || h.minimumVramGiB > h.recommendedVramGiB || !isText(h.source) || !isText(h.readOn)) {
    problem('the ComfyUI fit needs sourced thresholds and offload allowances');
  }
  if (entry.fit !== 'comfy-int8' || entry.runtime !== 'comfyui') problem('comfy-int8 requires the ComfyUI runtime');
  if (entry.needsSignIn !== true || entry.makerGated !== 'auto') problem('the gated LTX model requires sign-in');
  if (entry.status !== 'held' && (!HEX40.test(entry.workflow?.revision ?? '') || !Array.isArray(entry.workflow?.customNodes)
    || entry.workflow.customNodes.some(n => !isText(n?.owner) || !HEX40.test(n?.revision ?? '') || !isText(n?.licence)))) {
    problem('hold this workflow until it and all required custom node packs are pinned and licensed');
  }
  for (const pkg of entry.packages ?? []) {
    if (!Array.isArray(pkg?.files)) continue;
    for (const slot of ['diffusion_model', 'llm', 'vae', 'audio_vae']) {
      if (pkg.files.filter(f => f?.slot === slot).length !== 1) problem(`needs exactly one ${slot} file`);
    }
    if (pkg.precision !== 'int8-convrot' || pkg.files.some(f => f?.repo !== entry.maker || !HEX40.test(f?.revision ?? '')
      || !f?.path?.endsWith?.('.safetensors'))) problem('requires maker safetensors pinned at a full commit');
  }
}
