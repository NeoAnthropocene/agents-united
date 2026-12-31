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
 * Disk counts what the conversion holds at its peak: the maker's originals, the F16 conversion (the quantizer reads it) and, for
 * a lower precision, the quantized files: (originals + F16 + quantized) x 1.1 plus the runtime build. Devices, precision order and
 * the D26 floor are the shared rules of lib.mjs, with one exception for NVIDIA cards. The pinned CUDA build is compiled for compute
 * capability 7.5 and newer (CMAKE_CUDA_ARCHITECTURES "75;80;86;89;90;120" in .github/workflows/release.yml at the pinned commit).
 * The System Specs sheet has no compute-capability field, only `gpus[].name`. So a card is sent to the CUDA build only when its
 * name shows a generation that build covers (`CUDA_OK`). Any other NVIDIA card, older or not recognised, is sent to the Vulkan
 * build with a note saying why, and gets no option A without Vulkan. The rule never guesses a generation.
 */
import path from 'node:path';
import { GIB, buildBytes, cleanLabel, deviceOptions, entryLicences, interpreterFits, isAllowedPrecision, isValidDate, lockArch, lockCandidates, orderedPackages, packageBytes, parseJson, parseLockId } from './lib.mjs';
import { pickComfyStage } from './fit-comfy-stage.mjs';

export const WEIGHT_FACTOR = 1.25;
export const RUNTIME_OVERHEAD_GIB = 1;
export const DISK_FACTOR = 1.1;
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.gguf$/;
const isText = v => typeof v === 'string' && v.trim() !== '';
const isCount = v => Number.isInteger(v) && v >= 0;
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const round2 = n => Math.round(n * 100) / 100;
/**
 * NVIDIA names whose generation the pinned CUDA build covers (compute 7.5, 8.0, 8.6, 8.9, 9.0, 12.0):
 * - the RTX families (Turing to Blackwell);
 * - GTX 16 (Turing);
 * - Tesla T4;
 * - A100, A40, A30, A10, A16, A2;
 * - H100, H200, H20, H800;
 * - L4, L40, L40S, L20.
 * Data-centre Blackwell (B100, B200, compute 10.0) is not in the build and falls to Vulkan.
 */
export const CUDA_OK = /\bRTX\b|\bGTX\s?16\d\d\b|\bT4\b|\b(?:A(?:100|40|30|10|16|2)|H(?:100|200|20|800)|L(?:4|40S?|20))\b/i;
const NOT_CUDA_NOTE = 'the card generation is not one the CUDA build covers, or cannot be read from its name, so the Vulkan build is used';

/** Problems with the stage data of a 3D option A entry (empty when it is sound). */
export function validate3dEntry(entry) {
  const errors = [];
  const bad = m => errors.push(`entry ${entry?.id}: ${m}`);
  if (!isObject(entry) || !Array.isArray(entry.packages) || entry.packages.length === 0) { bad('packages must be a non-empty list'); return errors; }
  for (const pkg of entry.packages) {
    if (!isObject(pkg) || !Array.isArray(pkg.files)) { bad('a package needs its files'); continue; }
    if (!Array.isArray(pkg.stages) || pkg.stages.length === 0) { bad(`package ${pkg.id} needs its stages (the 3D fit rule reads peak memory per stage)`); continue; }
    const ids = new Set();
    const sizes = new Map();
    for (const s of pkg.stages) {
      if (!isObject(s) || !isText(s.id) || ids.has(s.id)) { bad(`package ${pkg.id}: a stage needs a unique id`); continue; }
      ids.add(s.id);
      if (!Array.isArray(s.loads) || s.loads.length === 0 || !s.loads.every(l => isObject(l) && SAFE_NAME.test(String(l.name)) && isCount(l.bytes) && l.bytes > 0)) {
        bad(`package ${pkg.id}, stage ${s.id}: loads must list converted .gguf files with their bytes`);
      } else {
        const names = s.loads.map(l => l.name);
        if (new Set(names).size !== names.length) bad(`package ${pkg.id}, stage ${s.id}: a file is listed twice`);
        for (const l of s.loads) {
          if (sizes.has(l.name) && sizes.get(l.name) !== l.bytes) bad(`package ${pkg.id}: ${l.name} has two different sizes`);
          sizes.set(l.name, l.bytes);
        }
      }
      if (!(typeof s.workGiB === 'number' && Number.isFinite(s.workGiB) && s.workGiB >= 0)) bad(`package ${pkg.id}, stage ${s.id}: workGiB must be a number of GiB`);
      if (!(s.source === 'heuristic' || /^https:\/\/\S+$/.test(String(s.source)))) bad(`package ${pkg.id}, stage ${s.id}: source must be a URL or "heuristic"`);
    }
  }
  return errors;
}

/** The source tree, build intermediates and one wheel. One GB of working space is a heuristic. An entry without a build has only its code files. */
export function pythonBuildBytes(p) {
  if (!p.build) return p.code.files.reduce((sum, f) => sum + f.bytes, 0);
  const sources = p.build.source.files ?? [p.build.source];
  return 1e9 + [...p.code.files, ...sources].reduce((sum, f) => sum + f.bytes, 0);
}

/**
 * Disk peak for the Python tier: originals, smoke run's scratch copies, the environment, the downloaded wheel store (about the size
 * of the environment again, heuristic; setup compares the listed sizes), and build bytes, times 1.1.
 */
export function pythonDiskNeedBytes(pkg, p, device) {
  return (2 * packageBytes(pkg) + 2 * p.environmentBytes[device] + pythonBuildBytes(p)) * DISK_FACTOR;
}

export const PYTHON_POLICY = 'The tier never installs uv, Python, a compiler or a CUDA toolkit and never uses sudo.';

export function pythonUnavailableReason(stack, entry, reason) {
  const fallbackId = entry.python?.build ? entry.python.build.fallback : entry.python?.fallback;
  const fallback = fallbackId ? (stack.entries.find(e => e.id === fallbackId)?.label ?? 'trellis.cpp') : null;
  // An entry with a build that is refused for a missing compiler, CMake or CUDA toolkit also points to the same model's
  // build-free entry (same python.code.repo) marked offerAlone that serves one of its tasks. The text is only shown; no digest reads it.
  const entryRepo = entry.python?.code?.repo;
  const alone = entry.python?.build && isText(entryRepo) && /compiler|cmake|CUDA[^;]* toolkit/i.test(reason)
    ? stack.entries.find(e => e.id !== entry.id && e.offerAlone === true && e.status !== 'held' && !e.python?.build
      && e.python?.code?.repo === entryRepo && e.tasks?.some(t => entry.tasks?.includes(t))) : null;
  const aloneText = alone ? 'or choose ' + String(alone.label).split(' (')[0] + ', which needs no compiler' : null;
  return 'not offered here: ' + reason + (fallback ? '; use ' + fallback + ' instead' + (aloneText ? '; ' + aloneText : '') + '. '
    : aloneText ? '; ' + aloneText.replace(/^or c/, 'c') + '. ' : '. ') + PYTHON_POLICY;
}

/** Case-sensitive or Windows case-insensitive lookup in an environment object; never reads env["undefined"]. */
export function envLookup(env, name, caseInsensitive = false) {
  if (!env) return undefined;
  const key = caseInsensitive ? Object.keys(env).find(k => k.toUpperCase() === name.toUpperCase()) : name;
  return key !== undefined && Object.hasOwn(env, key) && typeof env[key] === 'string' ? env[key] : undefined;
}

function parseCudaVersionText(text) {
  const match = /^(\d+)\.(\d+)(?:\.(\d+))?(?:\.\d+)*$/.exec(String(text ?? '').trim());
  if (!match) return null;
  return { version: match[0], major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3] ?? 0) };
}

/**
 * Discover CUDA toolkits from CUDA_HOME, CUDA_PATH, and on Windows CUDA_PATH_V<major>_<minor>.
 * Resolves candidate folders and bin/nvcc to real paths, deduplicates by real folder, checks POSIX execute permission on nvcc,
 * and skips any toolkit whose version.json major disagrees with a CUDA_PATH_V<major>_<minor> variable naming the same real folder.
 */
export function discoverCudaToolkits(deps, skipped = null) {
  const win = deps.platform === 'win32';
  const toolkitPath = win ? path.win32 : path.posix;
  const isAbs = toolkitPath.isAbsolute;
  const joinToolkit = (dir, ...parts) => (win || /^[A-Za-z]:/.test(dir) || dir.includes('\\')
    ? path.win32.join(dir, ...parts)
    : path.posix.join(dir, ...parts));
  const env = deps.env ?? {};
  const keys = Object.keys(env).filter(k => (win
    ? /^(?:CUDA_HOME|CUDA_PATH|CUDA_PATH_V\d+_\d+)$/i.test(k)
    : k === 'CUDA_HOME' || k === 'CUDA_PATH'));
  const groups = new Map();
  for (const key of keys) {
    const dir = env[key];
    if (typeof dir !== 'string' || !dir || !isAbs(dir)) continue;
    if (!deps.isDir?.(dir)) continue;
    let realDir;
    try { realDir = deps.realpath(dir); } catch { continue; }
    if (typeof realDir !== 'string' || !realDir || !isAbs(realDir) || !deps.isDir?.(realDir)) continue;
    const binDir = joinToolkit(realDir, 'bin');
    const nvccCandidate = joinToolkit(binDir, win ? 'nvcc.exe' : 'nvcc');
    let realNvcc;
    try { realNvcc = deps.realpath(nvccCandidate); } catch { continue; }
    if (typeof realNvcc !== 'string' || !realNvcc || !isAbs(realNvcc) || !deps.isFile?.(realNvcc)) continue;
    if (!win && deps.isExecutable?.(realNvcc) !== true) continue;
    const norm = win ? path.win32.normalize(realDir).replace(/[\\/]+$/, '').toLowerCase() : path.posix.normalize(realDir).replace(/\/+$/, '');
    let group = groups.get(norm);
    if (!group) {
      group = { dir: realDir, binDir, nvcc: realNvcc, keys: [] };
      groups.set(norm, group);
    }
    group.keys.push(key);
  }
  const toolkits = [];
  for (const group of groups.values()) {
    const relative = toolkitPath.relative(group.dir, group.nvcc);
    if (!relative || relative === '..' || relative.startsWith('..' + toolkitPath.sep) || isAbs(relative)) {
      if (Array.isArray(skipped)) skipped.push('skipped CUDA toolkit ' + group.dir + ': nvcc resolves outside the toolkit (' + group.nvcc + ')');
      continue;
    }
    let fileVer = null;
    const raw = deps.readText(joinToolkit(group.dir, 'version.json'));
    if (typeof raw === 'string' && raw.trim() !== '') {
      try { fileVer = parseCudaVersionText(parseJson(raw)?.cuda?.version); } catch { fileVer = null; }
    }
    const varVers = [];
    for (const key of group.keys) {
      const m = /^CUDA_PATH_V(\d+)_(\d+)$/i.exec(key);
      if (m) {
        const major = Number(m[1]), minor = Number(m[2]);
        varVers.push({ key, version: `${major}.${minor}`, major, minor, patch: 0 });
      }
    }
    if (fileVer && varVers.some(v => v.major !== fileVer.major)) {
      const bad = varVers.find(v => v.major !== fileVer.major);
      if (Array.isArray(skipped)) skipped.push(`skipped CUDA toolkit ${group.dir}: version.json reports ${fileVer.version} but ${bad.key} claims CUDA ${bad.major}`);
      continue;
    }
    if (!fileVer && varVers.length > 1 && new Set(varVers.map(v => v.major)).size > 1) {
      if (Array.isArray(skipped)) skipped.push(`skipped CUDA toolkit ${group.dir}: conflicting CUDA_PATH_V variables (${varVers.map(v => v.key).join(', ')})`);
      continue;
    }
    const ver = fileVer ?? [...varVers].sort((a, b) => b.minor - a.minor)[0] ?? null;
    if (!ver) continue;
    toolkits.push({ dir: group.dir, binDir: group.binDir, nvcc: group.nvcc, ...ver });
  }
  return toolkits;
}

/** Pick the matching package lock (and CUDA toolkit when needed) for a Python-tier entry. */
export function selectPythonLock(deps, p, machine, device) {
  const candidates = lockCandidates(p.requirements, machine, device);
  if (!candidates.length) {
    return { error: 'no package lock for ' + machine.family + '-' + lockArch(machine.arch) + '-' + device, skipped: [] };
  }
  // A build against a CUDA build of PyTorch needs a CUDA toolkit of the same major even when its own CUDA kernels are
  // optional: CMake's find_package(Torch) looks for the toolkit that PyTorch was built with. The validator makes every
  // CMake build declare cudaOptional or cuda-toolkit; a build marked neither compiles no code against PyTorch's CMake config.
  if (device !== 'cuda' || !p.build || !(p.build.needs.includes('cuda-toolkit') || p.build.cudaOptional === true)) {
    return { lockId: candidates[0], toolkit: null, skipped: [] };
  }
  const skipped = [];
  const toolkits = discoverCudaToolkits(deps, skipped);
  const compareTk = (a, b) => (b.minor - a.minor) || (b.patch - a.patch) || (b.version < a.version ? -1 : b.version > a.version ? 1 : 0);
  for (const lockId of candidates) {
    const { cudaMajor } = parseLockId(lockId);
    const matching = toolkits.filter(tk => tk.major === cudaMajor).sort(compareTk);
    if (matching.length) return { lockId, toolkit: matching[0], skipped };
  }
  const majors = [...new Set(candidates.map(id => parseLockId(id).cudaMajor))];
  const majorsText = majors.length < 2 ? String(majors[0]) : `${majors.slice(0, -1).join(', ')} or ${majors.at(-1)}`;
  const found = [...new Set(toolkits.map(tk => tk.version))];
  const skipNote = skipped.length ? ` (${skipped.join('; ')})` : '';
  return { error: `needs a CUDA ${majorsText} toolkit; found ${found.length ? found.join(', ') : 'none'}${skipNote}`, skipped };
}

/**
 * The device, lock and toolkit for a Python-tier entry, from its fit. A build whose CUDA kernels are optional still needs a
 * CUDA toolkit on the NVIDIA card; without a matching one it uses the processor-only lock when the processor route fits,
 * with a note saying which toolkit would enable the card. A build that needs the toolkit never falls back. `opts.usedDiskBytes`
 * is the disk other entries already take; the processor route is fitted against it.
 */
export function selectPythonRoute(deps, entry, machine, runtime, fit, opts = {}) {
  const p = entry.python;
  const device = fit?.device ?? (p.devices.includes('cpu') ? 'cpu' : p.devices[0]);
  const picked = selectPythonLock(deps, p, machine, device);
  if (!picked.error || device !== 'cuda' || !p.build || p.build.needs.includes('cuda-toolkit') || p.build.cudaOptional !== true || !machine) {
    return { ...picked, device, fit, note: null };
  }
  const cpuMachine = { ...machine, backends: { ...(machine.backends ?? {}), cuda: 'absent' } };
  const cpuFit = pickEntry3d(cpuMachine, runtime, fit?.pkg ? { ...entry, packages: [fit.pkg] } : entry, { usedDiskBytes: opts.usedDiskBytes ?? 0 });
  if (cpuFit?.device !== 'cpu' || !cpuFit.pkg) return { ...picked, device, fit, note: null };
  const cpu = selectPythonLock(deps, p, machine, 'cpu');
  if (cpu.error) return { ...picked, device, fit, note: null };
  const why = picked.error.replace(/^needs (a CUDA [^;]+ toolkit);/, '$1 would enable the NVIDIA card;');
  return { ...cpu, device: 'cpu', fit: cpuFit, note: 'processor-only lock ' + cpu.lockId + ': ' + why };
}

/** Resolve the compiler (and CMake/tar/uv as requested) on PATH without running anything. An entry without a build needs none of the build tools, only uv. */
export function resolvePythonTools(deps, p, { uv = null, requireUv = false, requireTar = false } = {}) {
  const win = deps.platform === 'win32';
  const isAbs = win ? path.win32.isAbsolute : path.posix.isAbsolute;
  const baseName = win ? path.win32.basename : path.posix.basename;
  const paths = {}, names = [], bound = [];
  const needed = [
    ...(requireUv ? [['uv', ['uv']]] : []),
    ...(p.build ? [['compiler', win ? ['cl'] : ['cc', 'gcc', 'clang']]] : []),
    ...(p.build?.needs.includes('cmake') ? [['cmake', ['cmake']]] : []),
    ...(requireTar && p.build?.source.kind === 'sdist' ? [['tar', ['tar']]] : []),
  ];
  for (const [kind, choices] of needed) {
    const found = choices.map(name => (kind === 'uv' ? uv : deps.resolve?.(name))).find(Boolean);
    if (!found) return { error: kind + ' was not found on PATH' };
    if (/\.(cmd|bat)$/i.test(found)) return { error: kind + ' resolved to a batch shim' };
    const name = baseName(found);
    if (!isAbs(found) || !/^[\w.+-]+$/.test(name)) return { error: kind + ' did not resolve to a plain executable' };
    paths[kind] = found;
    names.push({ kind, name });
    bound.push({ kind, path: found });
  }
  return { paths, names, bound };
}

const HOST_FAMILY = { win32: 'windows', darwin: 'macos', linux: 'linux' };
const normHostArch = a => ({ x64: 'x64', amd64: 'x64', x86_64: 'x64', arm64: 'arm64', aarch64: 'arm64' })[String(a ?? '').toLowerCase()] ?? String(a ?? '').toLowerCase();

/** Check whether the sheet's OS and architecture match the host's (`deps.platform`, `deps.arch`); returns error text or null. */
export function pythonHostMismatch(machine, deps) {
  const hostFamily = HOST_FAMILY[deps?.platform] ?? 'other';
  const hostArch = normHostArch(deps?.arch);
  if (!deps?.platform || !deps?.arch) return 'host OS or architecture is unknown; cannot check --sheet against this machine';
  if (machine.family !== hostFamily || normHostArch(machine.arch) !== hostArch) {
    return `the sheet (${machine.family}/${machine.arch}) does not match this host (${hostFamily}/${hostArch}); re-collect the sheet on this machine`;
  }
  return null;
}

const approvedConsent = value => isObject(value) && isValidDate(value.on) && value.answeredBy === 'user';

/** Shared use, region and copyleft gate for Python-tier entries; returns refusal text or null. */
export function pythonConsentProblem(entry, record, triage) {
  const licences = entryLicences(entry);
  // Both answer levels count: the most cautious present answer wins; any invalid answer reads as missing.
  const answer = (key, allowed, cautious) => {
    const present = [record[key], triage?.[key]].filter(v => v !== undefined);
    if (!present.length || present.some(v => !allowed.includes(v))) return undefined;
    return present.includes(cautious) ? cautious : allowed.find(v => v !== cautious);
  };
  const use = answer('use', ['personal', 'company'], 'company');
  const regionEuUkKr = answer('regionEuUkKr', ['yes', 'no'], 'yes');
  const regionUs = answer('regionUs', ['yes', 'no'], 'yes');
  const missingAnswer = 'record use and region answers through the triage first';
  if (licences.some(l => l.licence.commercial === 'no')) {
    if (use !== 'personal' && use !== 'company') return `a licence for ${entry.label} does not allow commercial use and the use answer is missing; ${missingAnswer}`;
    if (use !== 'personal') return `a licence for ${entry.label} does not allow company or non-personal use`;
  }
  const excluded = licences.flatMap(l => l.licence.excludesRegions ?? []);
  if (excluded.some(r => ['eu', 'uk', 'kr'].includes(r))) {
    if (regionEuUkKr !== 'yes' && regionEuUkKr !== 'no') return `${entry.label} excludes regions (EU/UK/South Korea) and the region answer is missing; ${missingAnswer}`;
    if (regionEuUkKr !== 'no') return `${entry.label} is not offered in the EU, the UK or South Korea`;
  }
  if (excluded.includes('us')) {
    if (regionUs !== 'yes' && regionUs !== 'no') return `${entry.label} excludes the USA and the US region answer is missing; ${missingAnswer}`;
    if (regionUs !== 'no') return `${entry.label} is not offered in the USA`;
  }
  if (excluded.some(r => !['eu', 'uk', 'kr', 'us'].includes(r))) {
    return `${entry.label} excludes a region not covered by recorded triage answers`;
  }
  for (const name of new Set(licences.filter(l => ['file-level-copyleft', 'share-alike'].includes(l.licence.copyleft)).map(l => l.licence.name))) {
    if (!record.copyleftAccepted?.some?.(a => a?.entry === entry.id && a.licence === name && approvedConsent(a))) {
      const targetText = name === entry.python?.build?.licence?.name ? `building ${entry.python.build.package}` : entry.label;
      return `Do you accept the ${cleanLabel(name)} copyleft terms for ${targetText} on this computer? Answer yes or no.`;
    }
  }
  return null;
}

export function pickPython(machine, runtime, entry, { usedDiskBytes = 0 } = {}) {
  const p = entry.python, notes = [];
  if (!Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes };
  const noFit = reason => ({ verdict: 'no-fit', reason, notes });
  // An entry without a build installs only wheels: no compiler, CMake or CUDA toolkit is looked for.
  if (p.build) {
    if (machine.family === 'windows') notes.push('setup checks PATH for the MSVC compiler cl.exe in an x64 Native Tools prompt');
    else if (machine.compiler === 'absent') return noFit('no C compiler found; the Python tier never installs one');
    if (p.build.needs.includes('cmake') && machine.cmake === 'absent') return noFit('cmake is absent; the Python tier never installs it');
    if (p.build.needs.includes('cuda-toolkit')) notes.push('setup checks for nvcc and CUDA_HOME first; if missing use trellis.cpp instead');
  }
  const gpu = machine.gpu;
  const choices = [
    ['cuda', machine.backends?.cuda === 'present' && gpu?.vendor === 'nvidia' && CUDA_OK.test(gpu.name) && gpu.vramGiB],
    ['mps', machine.apple && Number.isFinite(p.memory.macMinGiB) && p.memory.macMinGiB > 0 && machine.memoryGiB >= p.memory.macMinGiB && machine.memoryGiB * 0.65],
    ['cpu', machine.memoryGiB],
  ].filter(([device, available]) => available > 0 && p.devices.includes(device));
  let reason = choices.length ? 'memory' : 'no supported device';
  let noLock = null;
  for (const [device, availableGiB] of choices) {
    const candidates = lockCandidates(p.requirements, machine, device);
    if (!candidates.length) {
      noLock ??= 'no package lock for ' + machine.family + '-' + lockArch(machine.arch) + '-' + device;
      continue;
    }
    for (const pkg of entry.packages) {
      const bytes = packageBytes(pkg);
      const checkpoint = p.runner === 'triposr' ? pkg.files.find(f => f.path === 'model.ckpt')?.bytes ?? 0 : 0;
      const ram = bytes / GIB * WEIGHT_FACTOR + RUNTIME_OVERHEAD_GIB + checkpoint / GIB;
      const need = device === 'cuda' ? p.memory.cudaGiB + RUNTIME_OVERHEAD_GIB : ram;
      if (need > availableGiB || (checkpoint && ram > machine.memoryGiB)) continue;
      const build = pythonBuildBytes(p), diskNeedBytes = pythonDiskNeedBytes(pkg, p, device);
      if (Number.isFinite(machine.freeDiskGiB) && diskNeedBytes + usedDiskBytes > machine.freeDiskGiB * GIB) { reason = 'disk'; continue; }
      const pySpec = '==' + p.requirements[candidates[0]].python + '.*';
      if (!interpreterFits(machine.python, pySpec)) notes.push('needs Python ' + pySpec + ': getting it is a shown step with its own go-ahead');
      if (checkpoint) notes.push('RAM includes another ' + round2(checkpoint / GIB) + ' GiB to hash model.ckpt in memory before loading it');
      if (!Number.isFinite(machine.freeDiskGiB)) notes.push('free disk unknown');
      return { verdict: device === 'cpu' ? 'fits-slow' : 'fits', reason: null, pkg, device, build: null, needGiB: round2(need), availableGiB,
        downloadBytes: bytes, buildBytes: build, diskNeedBytes, lockCandidates: candidates, notes };
    }
  }
  return noFit(reason === 'disk' ? 'disk' : noLock ?? reason);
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

/** Bytes on disk at the conversion's peak for a package, beyond the originals: F16 always, plus the package itself below F16. */
export function conversionBytes(entry, pkg) {
  const f16 = entry.packages.find(p => p.precision === 'f16');
  const base = f16 ? convertedBytes(f16) : 0;
  return pkg.precision === 'f16' || !f16 ? convertedBytes(pkg) : base + convertedBytes(pkg);
}

/** The devices of lib.mjs, with an NVIDIA card older than the CUDA build moved to the Vulkan build (or dropped without one). */
export function devices3d(machine, runtime) {
  const covered = machine.gpu?.vendor === 'nvidia' && CUDA_OK.test(String(machine.gpu.name));
  return deviceOptions(machine, runtime).flatMap(o => {
    if (o.device !== 'cuda' || covered) return [o];
    const build = machine.backends?.vulkan === 'present'
      ? runtime.builds.find(b => b.os === o.build.os && b.arch === o.build.arch && b.backend === 'vulkan') : null;
    return build ? [{ ...o, device: 'vulkan', backend: 'vulkan', build, note: NOT_CUDA_NOTE }] : [];
  });
}

/**
 * Pick the package for one 3D entry: devices best first, precisions highest first (the D26 floor holds), the peak stage against
 * the device's memory, then the disk. Same result shape as lib.mjs pickEntry, so the triage reads it unchanged.
 */
export function pickEntry3d(machine, runtime, entry, opts = {}) {
  // A ComfyUI 3D entry (the Direct3D-V3 refine route) uses the shared staged fit with its measured working memory.
  if (entry.runtime === 'comfyui') return pickComfyStage(machine, entry, '3d', opts);
  if (runtime?.kind === 'python') return pickPython(machine, runtime, entry, opts);
  const { usedDiskBytes = 0, buildsCounted = new Set() } = opts;
  if (!Number.isFinite(machine.memoryGiB)) return { verdict: 'unknown', reason: 'memory unknown', notes: [] };
  if (validate3dEntry(entry).length) return { verdict: 'no-fit', reason: 'the stack has no valid stage figures', notes: [] };
  const options = devices3d(machine, runtime);
  if (options.length === 0) return { verdict: 'no-fit', reason: 'no runtime build', notes: [] };
  let diskBlocked = false;
  for (const o of options) {
    for (const pkg of orderedPackages(entry, o.device).filter(p => isAllowedPrecision(entry, p))) {
      const { peakGiB, stage } = peakNeedGiB(pkg);
      if (peakGiB > o.availableGiB) continue;
      const bytes = packageBytes(pkg);
      const addedBuildBytes = buildsCounted.has(o.build.asset) ? 0 : buildBytes(o.build);
      const diskNeedBytes = (bytes + conversionBytes(entry, pkg)) * DISK_FACTOR + addedBuildBytes;
      if (Number.isFinite(machine.freeDiskGiB) && (usedDiskBytes + diskNeedBytes) / GIB > machine.freeDiskGiB) { diskBlocked = true; continue; }
      const notes = o.note ? [o.note] : [];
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
