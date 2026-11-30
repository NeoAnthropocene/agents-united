/**
 * The 3D fit rule: peak memory per stage. Node 20+, built-ins only.
 *
 * A 3D runtime such as trellis.cpp runs its stages one after another (image conditioning, sparse structure, shape, texture), so
 * the memory a run needs is the largest stage, not the sum of every file. Each package of a 3D entry lists its stages; a stage
 * names the converted files it loads (`loads`, with their sizes), the working memory it needs on top (`workGiB`) and where that
 * figure comes from (`source`: a URL, or the word "heuristic").
 *
 *   stage need = (bytes of the files the stage loads / GiB) x 1.25 + workGiB
 *   peak need  = the largest stage need + 1 GiB for the runtime itself
 *
 * Disk counts the maker's originals and the converted files together, because the conversion holds both: (originals +
 * converted) x 1.1 plus the runtime build. Devices, precision order and the D26 floor are the shared rules of lib.mjs.
 */
import { GIB, buildBytes, deviceOptions, isAllowedPrecision, orderedPackages, packageBytes } from './lib.mjs';

export const WEIGHT_FACTOR = 1.25;
export const RUNTIME_OVERHEAD_GIB = 1;
export const DISK_FACTOR = 1.1;
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.gguf$/;
const isText = v => typeof v === 'string' && v.trim() !== '';
const isCount = v => Number.isInteger(v) && v >= 0;
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const round2 = n => Math.round(n * 100) / 100;

/** Problems with the stage data of a 3D option A entry (empty when it is sound). */
export function validate3dEntry(entry) {
  const errors = [];
  const bad = m => errors.push(`entry ${entry?.id}: ${m}`);
  for (const pkg of entry?.packages ?? []) {
    if (!Array.isArray(pkg.stages) || pkg.stages.length === 0) { bad(`package ${pkg.id} needs its stages (the 3D fit rule reads peak memory per stage)`); continue; }
    const ids = new Set();
    for (const s of pkg.stages) {
      if (!isObject(s) || !isText(s.id) || ids.has(s.id)) { bad(`package ${pkg.id}: a stage needs a unique id`); continue; }
      ids.add(s.id);
      if (!Array.isArray(s.loads) || s.loads.length === 0 || !s.loads.every(l => isObject(l) && SAFE_NAME.test(String(l.name)) && isCount(l.bytes) && l.bytes > 0)) {
        bad(`package ${pkg.id}, stage ${s.id}: loads must list converted .gguf files with their bytes`);
      }
      if (!(typeof s.workGiB === 'number' && Number.isFinite(s.workGiB) && s.workGiB >= 0)) bad(`package ${pkg.id}, stage ${s.id}: workGiB must be a number of GiB`);
      if (!(s.source === 'heuristic' || /^https:\/\/\S+$/.test(String(s.source)))) bad(`package ${pkg.id}, stage ${s.id}: source must be a URL or "heuristic"`);
    }
  }
  return errors;
}

/** Memory one stage needs, in GiB. */
export const stageNeedGiB = stage => (stage.loads.reduce((sum, l) => sum + l.bytes, 0) / GIB) * WEIGHT_FACTOR + stage.workGiB;

/** The peak of a package: `{ peakGiB, stage }`, the largest stage plus the runtime itself. */
export function peakNeedGiB(pkg) {
  let top = null;
  for (const s of pkg.stages) {
    const need = stageNeedGiB(s);
    if (!top || need > top.need) top = { need, stage: s.id };
  }
  return { peakGiB: top.need + RUNTIME_OVERHEAD_GIB, stage: top.stage };
}

/** Bytes of the converted files of a package, each file counted once. */
export function convertedBytes(pkg) {
  const seen = new Map();
  for (const s of pkg.stages) for (const l of s.loads) seen.set(l.name, l.bytes);
  return [...seen.values()].reduce((a, b) => a + b, 0);
}

/**
 * Pick the package for one 3D entry: devices best first, precisions highest first (the D26 floor holds), the peak stage against
 * the device's memory, then the disk. Same result shape as lib.mjs pickEntry, so the triage reads it unchanged.
 */
export function pickEntry3d(machine, runtime, entry, { usedDiskBytes = 0, buildsCounted = new Set() } = {}) {
  if (!Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  if (validate3dEntry(entry).length) return { verdict: 'no-fit', reason: 'the stack has no valid stage figures', notes: [] };
  const options = deviceOptions(machine, runtime);
  if (options.length === 0) return { verdict: 'no-fit', reason: 'no runtime build', notes: [] };
  let diskBlocked = false;
  for (const o of options) {
    for (const pkg of orderedPackages(entry, o.device).filter(p => isAllowedPrecision(entry, p))) {
      const { peakGiB, stage } = peakNeedGiB(pkg);
      if (peakGiB > o.availableGiB) continue;
      const bytes = packageBytes(pkg);
      const addedBuildBytes = buildsCounted.has(o.build.asset) ? 0 : buildBytes(o.build);
      const diskNeedBytes = (bytes + convertedBytes(pkg)) * DISK_FACTOR + addedBuildBytes;
      if (Number.isFinite(machine.freeDiskGiB) && (usedDiskBytes + diskNeedBytes) / GIB > machine.freeDiskGiB) { diskBlocked = true; continue; }
      const notes = [];
      if (Number.isFinite(machine.freeMemoryGiB) && machine.freeMemoryGiB < peakGiB) notes.push('close other programs first');
      if (!Number.isFinite(machine.freeDiskGiB)) notes.push('free disk unknown');
      return {
        verdict: o.device === 'cpu' ? 'fits-slow' : 'fits', reason: null, pkg, device: o.device, build: o.build,
        needGiB: round2(peakGiB), peakStage: stage, availableGiB: o.availableGiB, downloadBytes: bytes, buildBytes: addedBuildBytes, diskNeedBytes, notes,
      };
    }
  }
  return { verdict: 'no-fit', reason: diskBlocked ? 'disk' : 'memory', notes: [] };
}
