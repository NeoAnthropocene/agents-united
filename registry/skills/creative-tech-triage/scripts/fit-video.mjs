/**
 * creative-tech-triage, the video fit: the rule for entries with `fit: "largest-component"` (references/stacks/video.json).
 * Node 20+, built-ins only, ESM. Nothing here reads a file, runs a process or touches the network.
 *
 * Video does not fit the image rule (all files loaded together): the text encoder, the sampler and the VAE decode run one after
 * another and stable-diffusion.cpp keeps idle parts in system memory (`--offload-to-cpu`, always on; `--vae-tiling` below 16 GB of
 * card memory). So the card holds the largest single file (for the two-expert Wan 2.2 A14B, one expert) times 1.25 plus an
 * activation allowance that depends on the clip. The allowance table is a HEURISTIC taken from the research estimate, to be tuned by
 * smoke tests; its one measured point is a single claimed run (Wan 2.1 1.3B Q4, 832x480, 65 frames, 7.1 GiB peak).
 *
 *   card (cuda, rocm, vulkan): largest x 1.25 + allowance <= card memory, and sum x 1.1 + 4 GiB <= system memory.
 *   Apple silicon:             largest x 1.25 + allowance <= 65% of unified memory, and sum <= memory - 4 GiB; slow with this runtime.
 *   a processor alone:         never tried; the class "too slow for generated video" (the reason `too-slow`).
 */
import {
  GIB, buildBytes, deviceOptions, isCount, isObject, isText, orderedPackages, packageBytes,
} from './lib.mjs';

/** The reason a machine without a graphics card or Apple silicon gets (kept free of spaces so it reads in any list). */
export const TOO_SLOW_REASON = 'too-slow';
/** O1: option A for such a machine is this one line. */
export const TOO_SLOW_LINE = 'Not suitable on this computer: generated video is too slow without a graphics card or Apple silicon.';

const largestBytes = pkg => Math.max(...pkg.files.map(f => f.bytes));

/**
 * Pick the package and the clip for one video entry on a machine, with `pickEntry`'s signature and result shape (plus `clip` and
 * `frames`). Devices best first, clips largest first, rungs highest first, free disk checked on the way. `packageId` (optional)
 * limits the choice to one named package, for a fetch that names its package.
 */
export function pickVideo(machine, runtime, entry, { usedDiskBytes = 0, buildsCounted = new Set(), packageId = null } = {}) {
  if (!Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  const options = deviceOptions(machine, runtime);
  if (options.length === 0) return { verdict: 'no-fit', reason: 'no runtime build', notes: [] };
  const fast = options.filter(o => o.device !== 'cpu');
  if (fast.length === 0) return { verdict: 'no-fit', reason: TOO_SLOW_REASON, notes: [] };
  let diskBlocked = false;
  for (const o of fast) {
    const apple = o.device === 'metal';
    for (const job of Array.isArray(entry.jobs) ? entry.jobs : []) {
      for (const pkg of orderedPackages(entry, o.device).filter(p => packageId === null || p.id === packageId)) {
        const needGiB = largestBytes(pkg) / GIB * 1.25 + job.activationGiB;
        const sumGiB = packageBytes(pkg) / GIB;
        const systemOk = apple ? sumGiB <= machine.memoryGiB - 4 : sumGiB * 1.1 + 4 <= machine.memoryGiB;
        if (needGiB > o.availableGiB || !systemOk) continue;
        const addedBuildBytes = buildsCounted.has(o.build.asset) ? 0 : buildBytes(o.build);
        const diskNeedBytes = packageBytes(pkg) * 1.2 + addedBuildBytes;
        if (Number.isFinite(machine.freeDiskGiB) && (usedDiskBytes + diskNeedBytes) / GIB > machine.freeDiskGiB) { diskBlocked = true; continue; }
        const notes = [];
        if (Number.isFinite(machine.freeMemoryGiB) && machine.freeMemoryGiB < needGiB) notes.push('close other programs first');
        if (!Number.isFinite(machine.freeDiskGiB)) notes.push('free disk unknown');
        return {
          verdict: apple ? 'fits-slow' : 'fits-offload', reason: null, pkg, device: o.device, build: o.build, needGiB, availableGiB: o.availableGiB,
          downloadBytes: packageBytes(pkg), buildBytes: addedBuildBytes, diskNeedBytes, notes, clip: job.clip, frames: job.frames,
        };
      }
    }
  }
  return { verdict: 'no-fit', reason: diskBlocked ? 'disk' : 'memory', notes: [] };
}

/** Where a video pick runs, in the words of option A ("... with <model> <where>"). */
export const videoWhere = p => (p.device === 'metal'
  ? `on the Apple graphics chip, slowly with this runtime (${p.clip} per clip)`
  : `on the graphics card, idle parts kept in system memory (${p.clip} per clip)`);

/** Validate the video fields of an option A entry (`fit`, `jobs`); pushes error texts through `bad`. */
export function validateVideoEntry(entry, bad) {
  if (entry.fit === undefined) return;
  if (entry.fit !== 'largest-component') { bad(`entry ${entry.id}: fit must be largest-component`); return; }
  if (!Array.isArray(entry.jobs) || entry.jobs.length === 0) { bad(`entry ${entry.id}: jobs must be a non-empty list`); return; }
  for (const job of entry.jobs) {
    if (!isObject(job) || !isText(job.clip)) { bad(`entry ${entry.id}: a job needs a clip`); continue; }
    if (!isCount(job.frames) || job.frames < 1 || (job.frames - 1) % 4 !== 0) bad(`entry ${entry.id}: ${job.clip}: frames must be 4n+1`);
    if (typeof job.activationGiB !== 'number' || !Number.isFinite(job.activationGiB) || job.activationGiB <= 0) {
      bad(`entry ${entry.id}: ${job.clip}: activationGiB must be a positive number`);
    }
  }
}
