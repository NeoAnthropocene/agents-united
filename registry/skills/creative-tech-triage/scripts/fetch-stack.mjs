#!/usr/bin/env node
/**
 * fetch-stack: download the files of the picked option A entries into the project, after every consent of the journey is on
 * record, and verify each file's size and SHA-256 against the stack. Node 20+, built-ins only.
 *
 *   node fetch-stack.mjs --stack <json> --project <dir> --entry <id>[,<id>] [--package <id>] [--runtime] [--dry-run]
 *                        [--sheet <json>] [--hub-version <version>] [--replace-mismatched]
 *
 * Files come from Hugging Face through `uvx --from huggingface_hub==<version> hf download` (the injected runner, an argument
 * array, a timeout). The script never passes or reads a token, never runs `hf auth login`, never installs uv, and refuses a
 * project path that is a link or outside the current folder. `--runtime` downloads the runtime build for this machine from the
 * GitHub release (the injected downloader), lists every member of the archive and refuses it whole when one could write outside
 * the build folder (a link, a special file, an absolute path, a `..` segment), then unpacks it with `tar` or `unzip`. When a build
 * or companion carries a pinned `listing`, the archive's listing digest, member count and link count must also match it before unpacking.
 * `--dry-run` prints the plan and touches nothing. A file already in the project that does not match the stack stops the run;
 * `--replace-mismatched` deletes it and downloads it again. The 20 GB go-ahead counts what the project already holds for the
 * modality (the manifest and the runtime markers) plus this run.
 * An entry with `makers` keeps each file under its own repository folder (`<owner>/<name>/<path>`, see fileTarget in lib.mjs);
 * the manifest row records that `target`.
 * The package of an entry is `--package`, else the fit rules' pick when `--sheet` is given, else the entry's first package.
 *
 * Exit codes: 0 done, 1 nothing to do, 2 refused (nothing was written), 3 a download failed or a file did not verify,
 * 4 stopped part-way: some files were written; the message lists what was kept and what was removed.
 */
import path from 'node:path';
import {
  ALLOWED_OWNERS, HEX40, HEX64, isPickle, isPythonPickle, isAllowedPickle, isAllowedPrecision, LARGE_DOWNLOAD_BYTES, REPO_RE, SOUND_MIRROR, GIB, buildBytes, comfyInstallText, deriveMachine, entryRoute, fitPackage,
  isInside, isText, isValidDate, listArchive, listingMismatch, archiveProblem, loadSheet, loadStack, meetsVersionFloor, nearestRealpath, packageBytes, parseArgv, parseJson, planWrite, round2,
  NEEDS_BY_MODALITY, routeAlternatives, runMain, safeRelative, setupMinutes, splitList, writeAtomic, cleanLabel, entryLicences, fileTarget, targetKey, gateNotice,
} from './lib.mjs';
import { comfyInstallName, encoderStagedBytes, isLtxSdcpp, pickVideo } from './fit-video.mjs';
import { pythonConsentProblem, pythonHostMismatch, pythonUnavailableReason, resolvePythonTools, selectPythonRoute } from './fit-3d.mjs';
import { fitFor } from './fit-registry.mjs';
import { resolveComfySameModel } from './triage.mjs';

export const MANIFEST_SCHEMA = 'creative-tech-triage-manifest/1';
export const UNPACKED_SCHEMA = 'creative-tech-triage-unpacked/1';
const DOWNLOAD_TIMEOUT_MS = 4 * 60 * 60 * 1000;
const INFO_TIMEOUT_MS = 60 * 1000;
const UNPACK_TIMEOUT_MS = 10 * 60 * 1000;
const VERSION = /^\d+(\.\d+){1,3}$/;
const SIGN_IN = 'Sign in yourself in your own terminal with "hf auth login", accept the model terms on its Hugging Face page, then tell the lead so that hfLogin is recorded; this script never takes or passes a token.';

const usage = message => ({ code: 2, out: '', err: `${message}\n\n${HELP}` });
const refuse = message => ({ code: 2, out: '', err: `refused: ${message}\n` });
const failed = (code, message) => ({ code, out: '', err: `${message}\n` });
const ownerOf = repo => repo.split('/')[0];
const posix = file => file.replace(/\\/g, '/');
const unique = items => [...new Set(items)];
const appleOnlyRuntime = runtime => Array.isArray(runtime?.builds) && runtime.builds.length > 0 && runtime.builds.every(b => b.os === 'macos' && b.arch === 'arm64');

const HELP = `fetch-stack: download and verify the files of the picked option A entries.

  node fetch-stack.mjs --stack <json> --project <dir> --entry <id>[,<id>] [--package <id>] [--runtime] [--dry-run]
                       [--sheet <json>] [--hub-version <version>] [--replace-mismatched]

A file already in the project that does not match the stack stops the run; --replace-mismatched deletes it and downloads it again.
Exit codes: 0 done, 1 nothing to do, 2 refused (nothing was written), 3 a download failed or a file did not verify,
4 stopped part-way: some files were written; the message lists what was kept and what was removed.
`;

/** A repository is a maker of the entry only when it is `entry.maker` or an item of `entry.makers`, exactly: no case-folding, no owner-only match. */
const isMakerRepo = (repo, entry) => repo === entry.maker || (Array.isArray(entry.makers) && entry.makers.includes(repo));

/** Whether a repository may be fetched for an entry: a maker repository of the entry, the audio.cpp mirror (sound), or an allowed owner. */
export function repoAllowed(repo, entry, modality) {
  const owner = ownerOf(repo);
  if (isMakerRepo(repo, entry)) return true;
  if (modality === 'sound' && repo === SOUND_MIRROR) return true;
  return ALLOWED_OWNERS.includes(owner);
}

/** Pick the package and runtime build for one entry. */
function chooseForEntry(stack, entry, packageId, machine, state) {
  const runtime = stack.runtimes.find(r => r.id === entry.runtime);
  if (packageId) {
    const pkg = entry.packages.find(p => p.id === packageId);
    if (!pkg) return { error: `the entry ${entry.label} has no package ${cleanLabel(packageId)}` };
    if (!machine) return { pkg, runtime, build: null, diskNeedBytes: 0 };
    const fit = stack.modality === 'video' ? pickVideo(machine, runtime, entry, { ...state, packageId }) 
      : runtime?.kind === 'python' ? fitFor(stack.modality)(machine, runtime, { ...entry, packages: [pkg] }, state) : fitPackage(machine, runtime, entry, pkg);
    if (fit.verdict === 'no-fit') {
      if (runtime?.kind === 'python') return { error: pythonUnavailableReason(stack, entry, fit.reason) };
      if (fit.reason === 'disk') return { error: `free disk is below the ${round2((packageBytes(pkg) * 1.2) / GIB)} GiB these files need` };
      return { error: `${entry.label} does not fit this computer (${fit.reason})` };
    }
    if (fit.verdict === 'unknown') return { error: `${entry.label}: memory is unknown` };
    return { pkg, runtime, build: fit.build, device: fit.device ?? null, diskNeedBytes: 0 };
  }
  if (machine) {
    const fit = fitFor(stack.modality)(machine, runtime, entry, state);
    if (fit.verdict === 'no-fit') {
      if (runtime?.kind === 'python') return { error: pythonUnavailableReason(stack, entry, fit.reason) };
      return { error: `${entry.label} does not fit this computer (${fit.reason})` };
    }
    if (fit.verdict === 'unknown') return { error: `${entry.label}: memory is unknown` };
    if (fit.pkg) {
      state.usedDiskBytes += fit.diskNeedBytes;
      if (fit.build) state.buildsCounted.add(fit.build.asset);
      return { pkg: fit.pkg, runtime, build: fit.build, device: fit.device ?? null, diskNeedBytes: fit.diskNeedBytes };
    }
  }
  return { pkg: entry.packages[0], runtime, build: null, device: null };
}

function checkSafePath(deps, rootAbs, targetAbs, what) {
  if (!isInside(rootAbs, targetAbs)) return `the ${what} path must stay inside the project`;
  const rel = path.relative(rootAbs, targetAbs);
  const parts = rel ? rel.split(path.sep) : [];
  let cursor = rootAbs;
  for (const part of parts) {
    cursor = path.join(cursor, part);
    let st = null;
    try { st = deps.lstat(cursor); } catch { /* not created yet */ }
    if (st?.isSymbolicLink()) return `the ${what} path is, or sits below, a link; links are not followed`;
  }
  try {
    if (!isInside(nearestRealpath(deps, rootAbs), nearestRealpath(deps, targetAbs))) {
      return `the ${what} path resolves outside the project`;
    }
  } catch { /* lexical check stands */ }
  return null;
}

function checkExecutable(deps, cmd) {
  const resolved = deps.resolve?.(cmd);
  if (resolved && /\.(cmd|bat)$/i.test(resolved)) {
    return `${cmd} resolved to a .cmd/.bat script; batch shims are refused`;
  }
  return null;
}

async function matchingConversion(deps, projectAbs, modelsDir, entry, pkg, convertedFiles) {
  const conv = entry.encoderConversion;
  if (!conv) return { record: null };
  const input = pkg.files.find(file => file.slot === conv.slot);
  if (!input) return { error: `the ${entry.label} conversion input is missing from its package` };
  const output = fileTarget(modelsDir, entry, { ...input, path: conv.outputPath });
  const rel = posix(path.relative(modelsDir, output.abs));
  const record = convertedFiles.find(item => item.path === rel
    && Number.isSafeInteger(item.bytes) && item.bytes > 0
    && HEX64.test(item.sha256)
    && typeof item.convertedAt === 'string' && Number.isFinite(Date.parse(item.convertedAt)));
  if (!record) return { record: null, output, rel };
  const pathError = checkSafePath(deps, projectAbs, output.abs, 'converted encoder');
  if (pathError) return { record: null, output, rel };
  const actual = await hashIfThere(deps, output.abs);
  if (!actual || actual.unreadable || actual.nonFile) return { record: null, output, rel };
  if (actual.bytes !== record.bytes || actual.sha256 !== record.sha256.toLowerCase()) return { record: null, output, rel };
  return { record, output, rel };
}

function runtimeBinary(projectAbs, runtime, build) {
  const dir = path.join(projectAbs, 'media', 'runtimes', runtime.id, runtime.tag, buildFolder(build));
  return { dir, binary: path.join(dir, build.os === 'windows' ? 'sd-cli.exe' : 'sd-cli') };
}

function runtimeBuildPresent(deps, projectAbs, runtime, build) {
  const { dir, binary } = runtimeBinary(projectAbs, runtime, build);
  try {
    const marker = parseJson(deps.readText(path.join(dir, '.unpacked.json')) ?? '');
    const stat = deps.lstat(binary);
    return marker?.schema === UNPACKED_SCHEMA
      && marker.assets?.[build.asset] === build.sha256.toLowerCase()
      && stat.isFile() && !stat.isSymbolicLink();
  } catch { return false; }
}

/**
 * Use gate for entries that are not on the Python tier (that tier has `pythonConsentProblem`): a licence that says commercial "no"
 * is not run for company use, unless it is offered for company work with a static alternative label (as the triage does).
 * Returns refusal text or null.
 */
function useProblem(entry, record, triage) {
  const nc = entryLicences(entry).find(l => l.licence.commercial === 'no' && !(l.licence.offerForCompany === true && isText(entry.alternative)));
  if (!nc) return null;
  // Both answers count: a stale per-modality answer must not hide a company answer at the top level.
  const answers = [record.use, triage?.use].filter(u => u !== undefined && u !== null);
  const name = `the licence ${cleanLabel(nc.licence.name)} of ${entry.label}`;
  if (answers.length === 0 || answers.some(u => u !== 'personal' && u !== 'company')) {
    return `${name} does not allow commercial use and the use answer is missing; record use and region answers through the triage first`;
  }
  return answers.includes('company') ? `${name} does not allow company use` : null;
}

/**
 * Region gate for entries that are not on the Python tier (that tier has `pythonConsentProblem`), read the same way: both answer
 * levels count (the record and `triage`), the most cautious present answer wins, and an invalid value reads as missing.
 * Returns refusal text or null.
 */
function regionProblem(entry, record, triage) {
  const excluded = entryLicences(entry).flatMap(l => l.licence.excludesRegions ?? []);
  if (excluded.length === 0) return null;
  const answer = key => {
    const present = [record[key], triage?.[key]].filter(v => v !== undefined && v !== null);
    if (!present.length || present.some(v => v !== 'yes' && v !== 'no')) return undefined;
    return present.includes('yes') ? 'yes' : 'no';
  };
  const missing = 'record use and region answers through the triage first';
  if (excluded.some(r => ['eu', 'uk', 'kr'].includes(r))) {
    const eu = answer('regionEuUkKr');
    if (eu === undefined) return `${entry.label} excludes regions (EU/UK/South Korea) and the region answer is missing; ${missing}`;
    if (eu !== 'no') return `${entry.label} is not offered in the EU, the UK or South Korea`;
  }
  if (excluded.includes('us')) {
    const us = answer('regionUs');
    if (us === undefined) return `${entry.label} excludes the USA and the US region answer is missing; ${missing}`;
    if (us !== 'no') return `${entry.label} is not offered in the USA`;
  }
  if (excluded.some(r => !['eu', 'uk', 'kr', 'us'].includes(r))) return `${entry.label} excludes a region not covered by recorded triage answers`;
  return null;
}

/** Read the project record's `triage.<modality>` block; returns `{ record }` or `{ error }` (a refusal text). */
function readRecord(deps, projectAbs, modality) {
  const recFile = path.join(projectAbs, 'media', 'project.json');
  const linkErr = checkSafePath(deps, projectAbs, recFile, 'project record');
  if (linkErr) return { error: linkErr };
  const text = deps.readText(recFile);
  if (text === null || text === undefined) return { error: 'there is no project record yet (media/project.json); ask the A-D question first' };
  let parsedRecord;
  try { parsedRecord = parseJson(text); } catch { return { error: 'the project record media/project.json is not valid JSON' }; }
  const record = parsedRecord?.triage?.[modality];
  if (!record || typeof record !== 'object') return { error: `the project record has no triage.${modality} answer; ask the A-D question first` };
  return { record, triage: parsedRecord.triage };
}

function projectPath(deps, input) {
  const cwd = path.resolve(deps.cwd());
  const abs = path.resolve(cwd, input);
  if (!isInside(cwd, abs)) return { error: 'the project folder must be inside the current folder' };
  let cursor = abs;
  for (;;) {
    let st = null;
    try { st = deps.lstat(cursor); } catch { /* not there yet */ }
    if (st?.isSymbolicLink()) return { error: 'the project folder is, or sits below, a link; links are not followed' };
    if (cursor === cwd) break;
    const up = path.dirname(cursor);
    if (up === cursor) break;
    cursor = up;
  }
  try {
    if (!isInside(deps.realpath(cwd), deps.realpath(abs))) return { error: 'the project folder must be inside the current folder' };
  } catch { /* the folder is created by the first write; the lexical check above stands */ }
  return { abs };
}

async function gatedState(deps, hubVersion, repo, revision) {
  const r = await deps.run('uvx', ['--from', `huggingface_hub==${hubVersion}`, 'hf', 'models', 'info', repo, '--revision', revision, '--expand', 'gated'], { timeoutMs: INFO_TIMEOUT_MS });
  if (r?.status === 'refused') return { refused: true, error: r.reason || 'uvx was refused' };
  if (r?.status === 'missing') return { error: 'uvx was not found: uv is a machine-wide item that needs its own approval and is never installed by this script' };
  if (r?.status !== 'ok' || r.code !== 0) return { error: `the gated check of ${repo} did not complete` };
  const out = String(r.stdout ?? r.out);
  const start = out.indexOf('{');
  const end = out.lastIndexOf('}');
  try {
    const info = JSON.parse(out.slice(start, end + 1));
    if (!Object.hasOwn(info, 'gated')) return { error: `the gated check of ${repo} did not report a gated flag` };
    return { gated: info.gated };
  } catch { return { error: `the gated check of ${repo} did not return readable JSON` }; }
}

/** Run the command line against `deps`; returns `{ code, out, err }` and prints nothing itself. */
export async function runCli(argv, deps) {
  if (argv[0] === 'help' || argv[0] === '--help') return { code: 0, out: HELP, err: '' };
  const parsed = parseArgv(argv, {
    stack: 'value', project: 'value', entry: 'value', package: 'value', runtime: 'bool', 'dry-run': 'bool', sheet: 'value', 'hub-version': 'value',
    'replace-mismatched': 'bool',
  });
  if (parsed.error) return usage(parsed.error);
  const { opts } = parsed;
  if (parsed.positionals.length) return usage('unexpected argument');
  if (!opts.stack || !opts.project || !opts.entry) return usage('--stack, --project and --entry are required');
  const cwd = deps.cwd();
  const stackRead = loadStack(deps, path.resolve(cwd, opts.stack));
  if (stackRead.error) return failed(1, stackRead.error);
  const { stack } = stackRead;
  const ids = [...new Set(splitList(opts.entry))];
  const entries = ids.map(id => stack.entries.find(e => e.id === id));
  if (!ids.length || entries.some(e => !e || e.option !== 'A')) return refuse('every --entry must be an option A entry of the stack');
  const heldEntry = entries.find(e => e.status === 'held');
  if (heldEntry) return refuse(`a held entry cannot be fetched: ${heldEntry.label} is held: ${heldEntry.holdReason}`);
  if (opts.package && entries.length !== 1) return usage('--package needs exactly one --entry');

  const project = projectPath(deps, opts.project);
  if (project.error) return refuse(project.error);

  // The consent journey (references/asking.md).
  const read = readRecord(deps, project.abs, stack.modality);
  if (read.error) return refuse(read.error);
  const { record, triage } = read;
  if (record.pick !== 'A') return refuse('the recorded pick is not option A');
  if (record.answeredBy !== 'user') return refuse('the recorded answer did not come from the user (a timeout is not consent)');
  const accepted = Array.isArray(record.licenceAccepted) ? record.licenceAccepted : [];
  for (const entry of entries) {
    // One acceptance per entry and licence name: an entry with several makers needs each of its licences accepted.
    for (const name of new Set(entryLicences(entry).map(l => l.licence.name))) {
      if (!accepted.some(a => a?.entry === entry.id && a?.licence === name && isValidDate(a?.on))) {
        return refuse(`the licence ${entry.licences ? `${cleanLabel(name)} ` : ''}of ${entry.label} has not been accepted in the project record`);
      }
    }
    const useErr = stack.runtimes.find(r => r.id === entry.runtime)?.kind === 'python' ? null : useProblem(entry, record, triage);
    if (useErr) return refuse(useErr);
    const isPythonEntry = stack.runtimes.find(r => r.id === entry.runtime)?.kind === 'python';
    const regionErr = isPythonEntry ? null : regionProblem(entry, record, triage);
    if (regionErr) return refuse(regionErr);
    if (entry.needsSignIn && record.hfLogin !== true) return refuse(`${entry.label} requires a sign-in. ${gateNotice(entry)}${SIGN_IN}`);
  }
  for (const entry of entries) {
    if (entry.alternative && record.route !== entryRoute(entry)) {
      return refuse(`${entry.label} is another way to run option A, and the user has not chosen it; ask the follow-up question after the pick and record the answer`);
    }
  }

  let machine = null;
  if (opts.sheet) {
    const sheet = loadSheet(deps, path.resolve(cwd, opts.sheet));
    if (sheet.error) return failed(1, sheet.error);
    machine = deriveMachine(sheet.sheet);
  }
  if (opts.runtime && !machine) return refuse('--runtime needs --sheet to choose the build for this computer');

  if (Array.isArray(stack.routeOrder) && machine) {
    // The recorded needs count only when they are known needs of this modality; anything else falls back to the cautious
    // branch, which treats every task an entry shares with an earlier runtime as a reason to ask.
    const known = NEEDS_BY_MODALITY[stack.modality] ?? [];
    const asked = Array.isArray(record.needs) && record.needs.length > 0 && record.needs.every(n => known.includes(n)) ? record.needs : null;
    const fitFn = m => entry => {
      const r = fitFor(stack.modality)(m, stack.runtimes.find(x => x.id === entry.runtime), entry, {});
      return r.verdict !== 'no-fit' && r.verdict !== 'unknown';
    };
    const resAsked = resolveComfySameModel({ stack, machine, needs: asked, fits: fitFn(machine) });
    const computedAlts = routeAlternatives(resAsked.stack, resAsked.machine, asked, fitFn(resAsked.machine));
    const resCautious = asked ? resolveComfySameModel({ stack, machine, needs: null, fits: fitFn(machine) }) : resAsked;
    const cautious = asked ? routeAlternatives(resCautious.stack, resCautious.machine, null, fitFn(resCautious.machine)) : computedAlts;
    const servesAsked = entry => asked && Array.isArray(entry.tasks) && entry.tasks.some(n => asked.includes(n));
    for (const entry of entries) {
      if ((computedAlts.has(entry.id) || (!servesAsked(entry) && cautious.has(entry.id))) && record.route !== entryRoute(entry)) {
        return refuse(`${entry.label} is another way to run option A, and the user has not chosen it; ask the follow-up question after the pick and record the answer`);
      }
    }
  }

  const modelsDir = path.join(project.abs, 'media', 'models', stack.modality);
  const held = heldBytes(deps, project.abs, modelsDir, stack);
  if (held.error) return refuse(held.error);

  // The plan: one package per entry and runtime builds derived from the picked fits.
  const plan = [];
  const conversionPlans = [];
  const runtimePlansMap = new Map();
  const fitState = { usedDiskBytes: 0, buildsCounted: new Set(), recordedEncoderBytes: null };
  for (const entry of entries) {
    if (entry.runtime === 'comfyui' && !machine) return refuse('the ComfyUI route needs --sheet to check the NVIDIA card and installation');
    if (isLtxSdcpp(entry) && !machine) return refuse('the experimental LTX-2.5 route needs --sheet to check the device and memory');
    const isPython = stack.runtimes?.find?.(r => r.id === entry.runtime)?.kind === 'python';
    if (isPython && !machine) return refuse('the Python tier needs --sheet to check the device, memory and fit');
    if (isPython) {
      const hostErr = pythonHostMismatch(machine, deps);
      if (hostErr) return refuse(hostErr);
      const consentErr = pythonConsentProblem(entry, record, triage);
      if (consentErr) return refuse(consentErr);
    }
    if (appleOnlyRuntime(stack.runtimes.find(r => r.id === entry.runtime)) && !machine) {
      return refuse(`${entry.label} runs only on Apple silicon and needs --sheet to check the device and memory`);
    }
    if (!machine && Array.isArray(stack.routeOrder) && record.route !== entryRoute(entry)) {
      const idx = stack.routeOrder.findIndex(item => item.runtime === entry.runtime);
      if (idx > 0) {
        const earlier = new Set(stack.routeOrder.slice(0, idx).map(item => item.runtime));
        const idxOfEntry = stack.entries.findIndex(x => x.id === entry.id);
        const idxOf = id => stack.entries.findIndex(x => x.id === id);
        const hasEarlier = stack.entries.some(other => other.option === 'A' && other.status !== 'held' && !other.alternative
          && earlier.has(other.runtime) && other.tasks.some(t => entry.tasks.includes(t))
          && (!isText(other.sameModelAs) || idxOfEntry >= idxOf(other.sameModelAs)));
        if (hasEarlier) {
          return refuse(`${entry.label} can be another way to run option A and needs --sheet to check which way this computer uses`);
        }
      }
    }
    if (!REPO_RE.test(String(entry.maker))) return refuse(`${entry.label}: entry.maker is not a valid owner/repo`);
    const priorConversion = entry.encoderConversion
      ? await matchingConversion(deps, project.abs, modelsDir, entry, entry.packages[0], held.convertedFiles)
      : { record: null };
    if (priorConversion.error) return refuse(priorConversion.error);
    fitState.recordedEncoderBytes = priorConversion.record?.bytes ?? null;
    const chosen = chooseForEntry(stack, entry, opts.package, machine, fitState);
    if (chosen.error) return refuse(chosen.error);
    if (isPython) {
      const pyRuntime = stack.runtimes.find(r => r.id === entry.runtime);
      // chooseForEntry counted the first fit's disk; a fall to the processor route is fitted and counted instead.
      const otherDisk = fitState.usedDiskBytes - (chosen.diskNeedBytes ?? 0);
      const lockSelection = selectPythonRoute(deps, { ...entry, packages: [chosen.pkg] }, machine, pyRuntime, chosen, { usedDiskBytes: otherDisk });
      if (lockSelection.error) return refuse(pythonUnavailableReason(stack, entry, lockSelection.error));
      if (lockSelection.fit && lockSelection.fit !== chosen) fitState.usedDiskBytes = otherDisk + (lockSelection.fit.diskNeedBytes ?? 0);
      const tools = resolvePythonTools(deps, entry.python, { uv: deps.resolve?.('uv'), requireUv: true, requireTar: true });
      if (tools.error) return refuse(pythonUnavailableReason(stack, entry, tools.error));
    }
    const comfyApproved = Array.isArray(record.machineWideApproved)
      && (record.machineWideApproved.includes('ComfyUI') || record.machineWideApproved.includes(comfyInstallName(machine)));
    if (entry.runtime === 'comfyui' && !machine.comfyui && !comfyApproved) {
      return refuse(`needs a step: ${comfyInstallText(machine)} Ask for the separate machine-wide approval`);
    }
    if (entry.runtime === 'comfyui' && machine.comfyui && entry.minComfyui && !meetsVersionFloor(machine.comfyuiVersion, entry.minComfyui)) {
      const versionState = machine.comfyuiVersion ? `found version ${machine.comfyuiVersion}` : 'installed version could not be read';
      return refuse(`needs a step: update ComfyUI (${versionState}): ${entry.minComfyuiReason}`);
    }
    if (!isAllowedPrecision(entry, chosen.pkg)) return refuse(`the package ${cleanLabel(chosen.pkg.id)} is below the Q4 floor and is never fetched`);
    if (opts.runtime && chosen.runtime.delivery !== 'user-managed') {
      if (!chosen.runtime || !chosen.build) return refuse('no runtime build exists for this computer');
      if (chosen.build.kind === 'pypi-wheel') return refuse('a PyPI wheel needs the separate project environment described on its runtime card');
      const rtKey = `${chosen.runtime.id}\0${chosen.build.asset}`;
      if (!runtimePlansMap.has(rtKey)) runtimePlansMap.set(rtKey, { runtime: chosen.runtime, build: chosen.build });
    }
    for (const file of chosen.pkg.files) {
      if (!REPO_RE.test(String(file.repo))) return refuse(`${entry.label}: file.repo is not a valid owner/repo`);
      if (!safeRelative(file.path)) return refuse(`${entry.label}: a file path in the stack is not a plain relative path`);
      if ((chosen.runtime?.kind === 'python' ? isPythonPickle(file.path) : isPickle(file.path)) && !isAllowedPickle(stack.modality, entry, file)) return refuse(`${cleanLabel(file.path)} is a pickle file and is never fetched`);
      if (!repoAllowed(file.repo, entry, stack.modality)) return refuse(`the repository ${cleanLabel(file.repo)} is not from the maker or an allowed source`);
      if (!HEX40.test(String(file.revision))) return refuse(`${cleanLabel(file.repo)} is not pinned to a 40-character commit (a branch is never fetched)`);
      plan.push({ entry, pkg: chosen.pkg, file, target: fileTarget(modelsDir, entry, file) });
    }
    if (entry.encoderConversion) {
      const conv = entry.encoderConversion;
      const inputFile = chosen.pkg.files.find(f => f.slot === conv.slot);
      if (inputFile) {
        const inputTarget = fileTarget(modelsDir, entry, inputFile);
        const outputTarget = fileTarget(modelsDir, entry, { ...inputFile, path: conv.outputPath });
        const inputRel = posix(path.relative(path.resolve(cwd), inputTarget.abs));
        const outputRel = posix(path.relative(path.resolve(cwd), outputTarget.abs));
        const estimatedBytes = encoderStagedBytes(entry, chosen.pkg, priorConversion.record?.bytes) ?? conv.estimatedBytes;
        const command = `sd-cli ${conv.mode} -m ${inputTarget.abs} --type ${conv.type} -o ${outputTarget.abs}`;
        conversionPlans.push({
          entry, conv, runtime: chosen.runtime, build: chosen.build, inputRel, inputAbs: inputTarget.abs, inputBytes: inputFile.bytes,
          outputRel, outputAbs: outputTarget.abs, modelRel: posix(path.relative(modelsDir, outputTarget.abs)), estimatedBytes, command,
          existingRecord: priorConversion.record ?? null,
        });
      }
    }
  }
  const runtimePlans = [...runtimePlansMap.values()];
  // One file on disk counts once, however many entries list it (a text encoder shared by several entries).
  const diskPlan = [...new Map(plan.map(p => [targetKey(p.target.rel), p])).values()];
  const modelBytes = diskPlan.reduce((sum, p) => sum + p.file.bytes, 0);
  const runtimeBytes = runtimePlans.reduce((sum, rp) => sum + buildBytes(rp.build), 0);
  const totalBytes = modelBytes + runtimeBytes;
  const comfy = entries.find(e => e.runtime === 'comfyui');
  const budgetSource = comfy ? ` Download budget heuristic from ${comfy.evidence.source}, read ${comfy.evidence.readOn}.` : '';
  // O2 over runs: what the project already holds for the modality (manifest files and recorded runtime archives) plus what this
  // run adds that it does not hold yet. Fetching entries one at a time still meets the go-ahead.
  const fileKey = targetKey;
  // Held and planned archives are keyed by their full destination under the project, never by the file name alone.
  const plannedAssets = runtimePlans.flatMap(rp => [rp.build, ...(rp.build.companion ? [rp.build.companion] : [])].map(item => assetKey(project.abs, rp.runtime, rp.build, item)));
  // Everything held that this run does not touch, plus everything this run plans at its stack size (a replaced file counts at
  // its new size, a held file is never counted twice).
  const heldOther = held.bytes
    - diskPlan.reduce((sum, p) => sum + (held.files.get(fileKey(p.target.rel)) ?? 0), 0)
    - plannedAssets.reduce((sum, key) => sum + (held.assets.get(key) ?? 0), 0);
  const runningTotal = heldOther + modelBytes + runtimeBytes;
  const adds = Math.max(0, runningTotal - held.bytes);
  if (runningTotal > LARGE_DOWNLOAD_BYTES && record.largeDownloadApproved !== true) {
    if (held.bytes > 0) {
      return refuse(`the project already holds ${round2(held.bytes / 1e9)} GB for ${stack.modality} and this run adds ${round2(adds / 1e9)} GB, ${round2(runningTotal / 1e9)} GB in all, above 20 GB, and needs its own go-ahead (largeDownloadApproved)${budgetSource}`);
    }
    return refuse(`the download is ${round2(totalBytes / 1e9)} GB, above 20 GB, and needs its own go-ahead (largeDownloadApproved)${budgetSource}`);
  }

  const conversionBytes = conversionPlans.reduce((sum, cp) => sum + cp.estimatedBytes, 0);
  if (machine && Number.isFinite(machine.freeDiskGiB)) {
    const need = modelBytes * 1.2 + conversionBytes + runtimeBytes;
    if (need / GIB > machine.freeDiskGiB) return refuse(`free disk is below the ${round2(need / GIB)} GiB these files need`);
  }

  const runtimeMinutes = [...new Set(runtimePlans.map(rp => rp.runtime.id))].reduce((sum, id) => sum + stack.runtimes.find(r => r.id === id).setupMinutes, 0);
  const minutes = setupMinutes(totalBytes, runtimeMinutes);
  const relDir = posix(path.relative(path.resolve(cwd), modelsDir));
  const runtimeLines = runtimePlans.flatMap(rp => [
    `- runtime ${rp.runtime.name} ${rp.runtime.tag}: ${rp.build.asset} (${rp.build.bytes} bytes)`,
    rp.build.companion ? `- runtime companion ${rp.runtime.name} ${rp.runtime.tag}: ${rp.build.companion.asset} (${rp.build.companion.bytes} bytes)` : null,
  ]);
  const conversionLines = conversionPlans.flatMap(cp => [
    `- local encoder conversion (${cp.entry.id}, one-time, pinned runtime binary only, no fetched code):`,
    `    - input: ${cp.inputRel} (${cp.inputBytes} bytes)`,
    `    - command: ${cp.command}`,
    `    - output: ${cp.outputRel} (${cp.existingRecord ? `recorded ${cp.estimatedBytes} bytes` : `estimated ${round2(cp.estimatedBytes / 1e9)} GB / ${cp.estimatedBytes} bytes; assumed upper estimate ceil(bf16 x ${cp.conv.upperEstimateFactor})`}, recorded with path, bytes and SHA-256 in manifest at first conversion, not pinned)`,
    `    - consent: requires ${cp.conv.consentKey}: true in media/project.json before running`,
  ]);
  const summary = [
    comfy ? `${plan.length} file(s), ${round2(totalBytes / 1e9)} GB into ${relDir}.${budgetSource}`
      : `${plan.length} file(s), ${round2(totalBytes / 1e9)} GB, about ${minutes} minutes assuming a 100 Mbit/s connection, into ${relDir}`,
    held.bytes > 0 ? `the project already holds ${round2(held.bytes / 1e9)} GB for ${stack.modality}; with this run ${round2(runningTotal / 1e9)} GB` : null,
    ...plan.map(p => `- ${p.entry.id}: ${p.file.repo}@${p.file.revision.slice(0, 12)} ${p.file.path} (${p.file.bytes} bytes)`),
    ...runtimeLines,
    ...conversionLines,
  ].filter(Boolean).join('\n');
  if (opts['dry-run']) return { code: 0, out: `dry run, nothing was touched or run:\n${summary}\n`, err: '' };

  const hubVersion = opts['hub-version'] ?? stack.hubVersion;
  if (!hubVersion || !VERSION.test(String(hubVersion))) return refuse('the huggingface_hub version to use is missing: pass --hub-version with the tested pin');

  const uvxErr = checkExecutable(deps, 'uvx');
  if (uvxErr) return refuse(uvxErr);
  for (const tool of unique(runtimePlans.flatMap(rp => [rp.build, ...(rp.build.companion ? [rp.build.companion] : [])].map(item => unpackTool(rp.build.os, item.asset))))) {
    const toolErr = checkExecutable(deps, tool);
    if (toolErr) return refuse(toolErr);
  }

  // Verify every destination directory and file path is safe and unlinked before any external call.
  for (const [target, label] of [
    [modelsDir, 'models'],
    [path.join(modelsDir, 'manifest.json'), 'manifest'],
    ...plan.map(({ file, target }) => [target.abs, file.path]),
    ...plan.map(({ file, target }) => [target.localDir, file.repo]),
  ]) {
    const err = checkSafePath(deps, project.abs, target, label);
    if (err) return refuse(err);
  }
  if (runtimePlans.length) {
    const rtRoot = path.join(project.abs, 'media', 'runtimes');
    const rtRootErr = checkSafePath(deps, project.abs, rtRoot, 'runtimes');
    if (rtRootErr) return refuse(rtRootErr);
    for (const { runtime, build } of runtimePlans) {
      const rtDir = path.join(rtRoot, runtime.id, runtime.tag, buildFolder(build));
      const inner = linkInside(deps, rtDir);
      if (inner.error) return refuse(inner.error);
      if (inner.link) return refuse(`the runtime folder holds a link that points outside it (${cleanLabel(inner.link)}); nothing is unpacked over it`);
      for (const [target, label] of [
        [rtDir, 'runtime'],
        [path.join(rtDir, '.unpacked.json'), 'runtime marker'],
        ...[build, ...(build.companion ? [build.companion] : [])].flatMap(item => [
          [path.join(rtDir, item.asset), item.asset],
          [path.join(rtDir, `${item.asset}.part`), `${item.asset}.part`],
        ]),
      ]) {
        const err = checkSafePath(deps, project.abs, target, label);
        if (err) return refuse(err);
      }
    }
  }

  // The live gated check of every repository at its pinned revision (D23), cached per repo@revision.
  const gatedCache = new Map();
  for (const { entry, file } of plan) {
    const key = `${file.repo}@${file.revision}`;
    let state = gatedCache.get(key);
    if (!state) {
      state = await gatedState(deps, hubVersion, file.repo, file.revision);
      if (state.error) return refuse(state.error);
      gatedCache.set(key, state);
    }
    if (state.gated === false) continue;
    if (!isMakerRepo(file.repo, entry)) return refuse(`${cleanLabel(file.repo)} is gated, and an allowed mirror must be ungated`);
    if (record.hfLogin !== true) return refuse(`${cleanLabel(file.repo)} is gated and no sign-in is recorded. ${gateNotice(entry)}${SIGN_IN}`);
  }

  // A file already in the project that does not match the stack stops the run before anything is written (D23), unless the user
  // asked for it to be replaced.
  const replace = opts['replace-mismatched'] === true;
  const mismatch = (label, got, want) => failed(3, `${label} is already in the project but ${got.nonFile ? 'is not a regular file' : got.unreadable ? 'cannot be read' : `does not match the stack (${got.bytes !== want.bytes ? 'size' : 'sha256'})`}; it was left as it is. Run again with --replace-mismatched to delete it and download it again`);
  const isMatch = (got, want) => Boolean(got && !got.nonFile && !got.unreadable && got.bytes === want.bytes && got.sha256 === want.sha256.toLowerCase());
  const cachedModels = new Map();
  for (const { file, target: { abs: target } } of plan) {
    if (cachedModels.has(target)) continue;
    const existing = await hashIfThere(deps, target);
    if (existing?.link) return refuse(`${file.path} is a link; links are not followed`);
    const matches = isMatch(existing, file);
    if (existing && !matches && (!replace || existing.nonFile)) return mismatch(file.path, existing, file);
    cachedModels.set(target, { existing, matches });
  }
  for (const { runtime, build } of runtimePlans) {
    const dir = path.join(project.abs, 'media', 'runtimes', runtime.id, runtime.tag, buildFolder(build));
    for (const item of [build, ...(build.companion ? [build.companion] : [])]) {
      const have = await hashIfThere(deps, path.join(dir, item.asset));
      if (have?.link) return refuse(`${item.asset} is a link; links are not followed`);
      if (have && !isMatch(have, item) && (!replace || have.nonFile)) return mismatch(item.asset, have, item);
    }
  }

  // Downloads and verification. From the first write on, a stop is exit 4 and says what was kept and what was removed.
  const verified = [];
  const kept = [];
  const removed = [];
  let downloaded = 0;
  let wrote = false;
  // Rows merge by (entry, target): another entry's row for a shared target stays, this run's row for the same entry replaces the old one.
  const mergedRows = () => [...held.manifestFiles.filter(f => !verified.some(v => sameSlot(f, v))), ...verified];
  let convertedRows = [...held.convertedFiles];
  const writeManifest = () => {
    const manifestFile = path.join(modelsDir, 'manifest.json');
    const manifestPlan = planWrite(deps, manifestFile, MANIFEST_SCHEMA, 'manifest');
    if (manifestPlan.error) return { error: manifestPlan.error };
    const manifest = {
      schema: MANIFEST_SCHEMA,
      modality: stack.modality,
      files: mergedRows(),
      ...(convertedRows.length ? { converted: convertedRows } : {}),
    };
    try { writeAtomic(deps, manifestPlan.file, `${JSON.stringify(manifest, null, 2)}\n`); } catch (error) {
      return { error: `could not write the manifest (${error?.code ?? 'error'})` };
    }
    return { rel: manifestPlan.rel };
  };
  const stop = reason => {
    if (!wrote && !kept.length && !removed.length) return refuse(reason);
    if (verified.length) writeManifest();
    return failed(4, `stopped after writing: ${reason}\nkept (verified): ${kept.length ? kept.join(', ') : 'none'}\nremoved: ${removed.length ? removed.join(', ') : 'none'}`);
  };
  const failedAfter = message => {
    return failed(3, kept.length ? `${message}\nkept (verified): ${kept.join(', ')}` : message);
  };
  const doneThisRun = new Set();
  for (const { entry, file, target: { abs: target, rel, localDir } } of plan) {
    const { existing, matches } = cachedModels.get(target);
    if (matches || doneThisRun.has(target)) {
      verified.push({ entry: entry.id, ...pickFile(file, rel) });
      continue;
    }
    if (existing) {
      try { deps.unlink(target); } catch { return failedAfter(`could not delete the mismatched ${file.path}`); }
      wrote = true;
      removed.push(`${file.path} (did not match, replaced on request)`);
    }
    const run = await deps.run('uvx', ['--from', `huggingface_hub==${hubVersion}`, 'hf', 'download', file.repo, file.path, '--revision', file.revision, '--local-dir', localDir], { timeoutMs: DOWNLOAD_TIMEOUT_MS });
    // hf download may create folders or partial files even when it fails; a runner that refused or found no uvx wrote nothing.
    if (run?.status !== 'refused' && run?.status !== 'missing') wrote = true;
    if (run?.status === 'refused') return stop(run.reason || 'uvx was refused');
    if (run?.status !== 'ok' || run.code !== 0) return failedAfter(`the download of ${file.path} did not complete (${run?.status ?? 'error'}); nothing else was fetched`);
    downloaded += 1;
    const got = await hashIfThere(deps, target);
    if (got?.link) {
      try { deps.unlink(target); removed.push(`${file.path} (a link)`); } catch { /* reported below */ }
      return stop(`${file.path} arrived as a link; links are not followed`);
    }
    if (!got || got.bytes !== file.bytes || got.sha256 !== file.sha256.toLowerCase()) {
      try { deps.unlink(target); } catch { /* already gone */ }
      return failedAfter(`snapshot broken: ${file.path} does not match the stack (${got ? (got.bytes !== file.bytes ? 'size' : 'sha256') : 'missing'}); re-read with hf-fit --refresh and tell the lead`);
    }
    verified.push({ entry: entry.id, ...pickFile(file, rel) });
    doneThisRun.add(target);
    kept.push(file.path);
  }

  let runtimeDone = false;
  for (const runtimePlan of runtimePlans) {
    const done = await fetchRuntime(deps, project.abs, runtimePlan, { replace });
    if (done.wrote) wrote = true;
    kept.push(...(done.kept ?? []));
    removed.push(...(done.removed ?? []));
    if (done.refused) return stop(done.error);
    if (done.error) {
      if (verified.length) writeManifest();
      return failedAfter(done.error);
    }
    if (done.fetched) runtimeDone = true;
  }

  const pendingConversions = [];
  let converted = false;
  for (const cp of conversionPlans) {
    if (cp.existingRecord) continue;
    if (record[cp.conv.consentKey] !== true) {
      pendingConversions.push(cp);
      continue;
    }
    if (!cp.runtime || !cp.build) {
      return stop(`the pinned runtime build for ${cp.entry.label} is not present; re-run with --runtime before its approved conversion`);
    }
    const { binary } = runtimeBinary(project.abs, cp.runtime, cp.build);
    const runtimePathError = checkSafePath(deps, project.abs, binary, 'pinned runtime executable');
    if (runtimePathError) return stop(runtimePathError);
    if (!runtimeBuildPresent(deps, project.abs, cp.runtime, cp.build)) {
      return stop(`the pinned runtime build for ${cp.entry.label} is not present; re-run with --runtime before its approved conversion`);
    }
    const binaryErr = checkExecutable(deps, binary);
    if (binaryErr) return stop(binaryErr);
    const outputPathError = checkSafePath(deps, project.abs, cp.outputAbs, 'converted encoder');
    if (outputPathError) return stop(outputPathError);
    const oldOutput = await hashIfThere(deps, cp.outputAbs);
    if (oldOutput?.link) return stop('the converted encoder output is a link; links are not followed');
    if (oldOutput && (oldOutput.nonFile || oldOutput.unreadable)) return stop('the existing converted encoder output cannot be safely inspected');
    if (oldOutput && !replace) return stop('an unrecorded or mismatched converted encoder already exists; inspect it or re-run with --replace-mismatched');
    if (oldOutput) {
      try { deps.unlink(cp.outputAbs); } catch { return stop('could not remove the unrecorded or mismatched converted encoder'); }
      wrote = true;
      removed.push(`${cp.modelRel} (unrecorded or mismatched conversion, replaced on request)`);
    }

    const args = ['-M', 'convert', '-m', cp.inputAbs, '--type', cp.conv.type, '-o', cp.outputAbs];
    wrote = true;
    const run = await deps.run(binary, args, { timeoutMs: DOWNLOAD_TIMEOUT_MS });
    if (run?.status !== 'ok' || run.code !== 0) {
      const partial = await hashIfThere(deps, cp.outputAbs);
      if (partial?.link) return stop(`the conversion output became a link after the conversion failed; it was left untouched`);
      if (partial && !partial.nonFile && !partial.unreadable) {
        try { deps.unlink(cp.outputAbs); removed.push(`${cp.modelRel} (incomplete conversion)`); } catch { /* the stop reports the remaining output */ }
      }
      return stop(`the local encoder conversion did not complete (${run?.status ?? 'error'}); no converted file was recorded`);
    }
    const output = await hashIfThere(deps, cp.outputAbs);
    if (output?.link) return stop('the converted encoder output is a link; links are not followed');
    if (!output || output.nonFile || output.unreadable || !Number.isSafeInteger(output.bytes) || output.bytes <= 0 || !HEX64.test(output.sha256)) {
      if (output && !output.nonFile && !output.unreadable) {
        try { deps.unlink(cp.outputAbs); removed.push(`${cp.modelRel} (invalid conversion output)`); } catch { /* the stop reports the remaining output */ }
      }
      return stop('the local encoder conversion produced no readable, non-empty file; nothing was recorded');
    }
    const row = {
      path: cp.modelRel,
      bytes: output.bytes,
      sha256: output.sha256.toLowerCase(),
      convertedAt: new Date(deps.now?.() ?? Date.now()).toISOString(),
    };
    convertedRows = [...convertedRows.filter(item => item.path !== row.path), row];
    kept.push(`${cp.modelRel} (converted)`);
    converted = true;
  }

  if (downloaded === 0 && !runtimeDone && !converted && deps.readText(path.join(modelsDir, 'manifest.json')) !== null && (!held.manifestValid || sameRows(mergedRows(), held.manifestFiles))) {
    if (pendingConversions.length) {
      return { code: 1, out: `nothing to download; local encoder conversion is still to be approved (${pendingConversions.map(cp => cp.conv.consentKey).join(', ')})\n`, err: '' };
    }
    return { code: 1, out: 'nothing to do: every file is already present and verified\n', err: '' };
  }
  const written = writeManifest();
  if (written.error) return failedAfter(written.error);
  const conversionNote = pendingConversions.length
    ? `local encoder conversion is still to be approved (${pendingConversions.map(cp => cp.conv.consentKey).join(', ')})`
    : null;
  return { code: 0, out: `done: ${verified.length} file(s) verified (${downloaded} downloaded), manifest ${written.rel}${conversionNote ? `\n${conversionNote}` : ''}\n`, err: '' };
}

/**
 * What the project already holds for the stack's modality: the files its manifest records and the runtime archives its markers
 * record for this stack's builds. Read-only; an unreadable manifest counts as nothing held.
 */
function heldBytes(deps, projectAbs, modelsDir, stack) {
  const files = new Map();
  const assets = new Map();
  let manifestFiles = [];
  let convertedFiles = [];
  let manifestValid = false;
  const manifestErr = checkSafePath(deps, projectAbs, path.join(modelsDir, 'manifest.json'), 'manifest');
  if (manifestErr) return { error: manifestErr };
  try {
    const parsed = parseJson(deps.readText(path.join(modelsDir, 'manifest.json')) ?? '');
    if (parsed?.schema === MANIFEST_SCHEMA && parsed.modality === stack.modality && Array.isArray(parsed.files)) {
      manifestFiles = parsed.files.filter(f => f && typeof f.repo === 'string' && typeof f.path === 'string' && Number.isSafeInteger(f.bytes) && f.bytes >= 0);
      if (Array.isArray(parsed.converted)) {
        convertedFiles = parsed.converted.filter(c => c && typeof c.path === 'string' && Number.isSafeInteger(c.bytes) && c.bytes >= 0 && typeof c.sha256 === 'string');
      }
      manifestValid = true;
    }
  } catch { manifestFiles = []; convertedFiles = []; }
  for (const f of manifestFiles) files.set(targetKey(rowTarget(f)), f.bytes);
  // A verified file kept after a stop (exit 3 writes no manifest) still counts: any stack file at its pinned size is held.
  const stackFiles = stack.entries.filter(e => e.option === 'A').flatMap(e => (e.packages ?? []).flatMap(p => (p.files ?? []).map(f => ({ entry: e, file: f }))));
  for (const { entry, file: f } of stackFiles) {
    if (typeof f.path !== 'string' || !safeRelative(f.path) || !REPO_RE.test(String(f.repo))) continue;
    const { rel, abs: target } = fileTarget(modelsDir, entry, f);
    const key = targetKey(rel);
    if (files.has(key)) continue;
    if (checkSafePath(deps, projectAbs, target, f.path)) continue;
    try {
      const st = deps.lstat(target);
      if (st.isFile() && st.size === f.bytes) files.set(key, f.bytes);
    } catch { /* not there */ }
  }
  for (const runtime of stack.runtimes) {
    for (const build of runtime.builds ?? []) {
      const dir = path.join(projectAbs, 'media', 'runtimes', runtime.id, runtime.tag, buildFolder(build));
      const markerFile = path.join(dir, '.unpacked.json');
      const markerErr = checkSafePath(deps, projectAbs, markerFile, 'runtime marker');
      if (markerErr) return { error: markerErr };
      let marker = null;
      try { marker = parseJson(deps.readText(markerFile) ?? ''); } catch { marker = null; }
      for (const item of [build, ...(build.companion ? [build.companion] : [])]) {
        if (marker?.schema === UNPACKED_SCHEMA && marker.assets?.[item.asset] === item.sha256.toLowerCase()) { assets.set(assetKey(projectAbs, runtime, build, item), item.bytes); continue; }
        // A verified archive kept after a stop has no marker yet: it counts when a regular file of its size is there.
        try {
          const st = deps.lstat(path.join(dir, item.asset));
          if (st.isFile() && st.size === item.bytes) assets.set(assetKey(projectAbs, runtime, build, item), item.bytes);
        } catch { /* not there */ }
      }
    }
  }
  const bytes = [...files.values(), ...assets.values()].reduce((a, b) => a + b, 0);
  return { files, assets, bytes, manifestFiles, manifestValid, convertedFiles };
}

/** Where a link points relative to its containing folder; absolute junctions retain component order. */
function linkTarget(deps, link, rootDir, linkName) {
  let raw;
  try { raw = deps.readLink?.(link); } catch { return { error: 'could not read an existing link target' }; }
  if (typeof raw !== 'string' || raw === '') return { error: 'could not read an existing link target' };
  const extendedPrefix = raw.startsWith('\\\\?\\') || raw.startsWith('\\??\\');
  const target = extendedPrefix ? raw.slice(4) : raw;
  if (path.win32.isAbsolute(target) || path.isAbsolute(target)) {
    const base = path.resolve(rootDir);
    const root = path.win32.parse(base).root;
    if (!root || path.win32.parse(target).root !== root) return { error: 'an existing absolute link target is not a plain in-folder path' };
    const components = value => posix(value.slice(root.length)).split('/').filter(part => part !== '' && part !== '.');
    const baseParts = components(base);
    const targetParts = components(target);
    if (targetParts.length < baseParts.length || baseParts.some((part, i) => targetParts[i] !== part)) {
      return { error: 'an existing absolute link target is not a plain in-folder path' };
    }
    const relativeParts = targetParts.slice(baseParts.length);
    const parentParts = linkName.split('/').slice(0, -1).filter(Boolean);
    if (relativeParts.length === parentParts.length && relativeParts.every((part, i) => part === parentParts[i])) return { target: '.' };
    const relative = [...parentParts.map(() => '..'), ...relativeParts].join('/');
    return { target: relative || '.' };
  }
  const relative = posix(raw).replace(/\/+$/, '');
  return { target: relative || '.' };
}

/** Existing paths and links under `dir`; any incomplete scan is an error rather than an empty result. */
function linksIn(deps, dir) {
  const found = [];
  const stack = [{ abs: dir, rel: '', depth: 0 }];
  let work = 0;
  while (stack.length) {
    const { abs, rel, depth } = stack.pop();
    let names;
    try { names = deps.readDir(abs); } catch { return { links: found, error: `could not be listed: existing directory (${cleanLabel(rel || '.')})` }; }
    for (const name of names) {
      if (++work > 10000) return { links: found, error: 'existing path scan exceeds the work limit' };
      const child = path.join(abs, name);
      const childRel = rel ? `${rel}/${name}` : name;
      let st;
      try { st = deps.lstat(child); } catch (error) {
        if (error?.code === 'ENOENT') continue;
        return { links: found, error: `could not inspect an existing path (${cleanLabel(childRel)})` };
      }
      if (st.isSymbolicLink()) {
        const target = linkTarget(deps, child, dir, childRel);
        if (target.error) return { links: found, error: `${target.error} (${cleanLabel(childRel)})` };
        found.push({ name: childRel, target: target.target });
      } else {
        found.push({ name: childRel });
        if (st.isDirectory()) {
          if (depth >= 32) return { links: found, error: 'existing directory scan exceeds the depth limit' };
          stack.push({ abs: child, rel: childRel, depth: depth + 1 });
        }
      }
    }
  }
  return { links: found, error: null };
}

/** Scan existing links: outside links or an incomplete inspection fail closed; links are never entered. */
function linkInside(deps, dir) {
  let root;
  try { root = deps.realpath(dir); } catch (error) {
    if (error?.code === 'ENOENT') return { link: null, error: null };
    return { link: null, error: 'could not resolve the runtime folder for link inspection' };
  }
  const stack = [{ abs: dir, rel: '', depth: 0 }];
  let work = 0;
  while (stack.length) {
    const { abs, rel, depth } = stack.pop();
    let names;
    try { names = deps.readDir(abs); } catch { return { link: null, error: `could not be listed: existing directory (${cleanLabel(rel || '.')})` }; }
    for (const name of names) {
      if (++work > 10000) return { link: null, error: 'existing link scan exceeds the work limit' };
      const child = path.join(abs, name);
      const childRel = rel ? `${rel}/${name}` : name;
      let st;
      try { st = deps.lstat(child); } catch (error) {
        if (error?.code === 'ENOENT') continue;
        return { link: null, error: `could not inspect an existing path (${cleanLabel(childRel)})` };
      }
      if (st.isSymbolicLink()) {
        let real = null;
        try { real = deps.realpath(child); } catch (error) {
          if (error?.code === 'ENOENT') continue;
          return { link: null, error: `could not resolve an existing link (${cleanLabel(childRel)})` };
        }
        if (!isInside(root, real)) return { link: childRel, error: null };
      }
      if (st.isDirectory() && !st.isSymbolicLink()) {
        if (depth >= 32) return { link: null, error: 'existing directory scan exceeds the depth limit' };
        stack.push({ abs: child, rel: childRel, depth: depth + 1 });
      }
    }
  }
  return { link: null, error: null };
}

/** A manifest row: the stack's file plus its `target` (the path under media/models/<modality>, forward slashes). */
const pickFile = (f, target) => ({ repo: f.repo, revision: f.revision, path: f.path, target, bytes: f.bytes, sha256: f.sha256.toLowerCase() });
/** The target of a manifest row; a row from an earlier manifest has none, and its target is its path. */
const rowTarget = row => (typeof row.target === 'string' && row.target !== '' ? row.target : row.path);
/** The project-relative destination of a runtime archive, the key the 20 GB count uses for held and planned archives alike. */
const assetKey = (projectAbs, runtime, build, item) => targetKey(posix(path.relative(projectAbs, path.join(projectAbs, 'media', 'runtimes', runtime.id, runtime.tag, buildFolder(build), item.asset))));
/** Whether a held row is the row that a verified one replaces: the same target and the same entry (a row without an entry, or for other bytes, is stale). */
const sameSlot = (held, row) => targetKey(rowTarget(held)) === targetKey(row.target)
  && (held.entry === undefined || held.entry === row.entry || held.repo !== row.repo || held.revision !== row.revision || String(held.sha256).toLowerCase() !== row.sha256);
/** The same rows, whatever their order. */
const canonical = value => (Array.isArray(value) ? `[${value.map(canonical).join(',')}]` : value && typeof value === 'object'
  ? `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}` : JSON.stringify(value));
const sameRows = (a, b) => a.length === b.length && canonical(a.map(canonical).sort()) === canonical(b.map(canonical).sort());

/** `null` only when the file is absent; `{ link }`, `{ nonFile }` or `{ unreadable }` otherwise, or its size and SHA-256. */
async function hashIfThere(deps, file) {
  let st;
  try { st = deps.lstat(file); } catch (error) { return error?.code === 'ENOENT' ? null : { unreadable: true }; }
  if (st.isSymbolicLink()) return { link: true };
  if (!st.isFile()) return { nonFile: true };
  try { const h = await deps.hashFile(file); return { bytes: h.bytes, sha256: String(h.sha256).toLowerCase() }; } catch { return { unreadable: true }; }
}

/** The first member that an existing link in `dir` would redirect (a link on the member's own path or on a folder above it). */
function writesThroughExisting(deps, dir, members) {
  for (const m of members ?? []) {
    const segs = String(m.name).replace(/\\/g, '/').split('/').filter(s => s !== '' && s !== '.');
    let cursor = dir;
    for (const seg of segs) {
      cursor = path.join(cursor, seg);
      let st = null;
      try { st = deps.lstat(cursor); } catch (error) {
        if (error?.code === 'ENOENT') break;
        return { member: null, error: `could not inspect an existing path while checking ${cleanLabel(m.name)}` };
      }
      if (st.isSymbolicLink()) return { member: m.name, error: null };
    }
  }
  return { member: null, error: null };
}

/** The first incoming symbolic link that would replace a folder already in `dir` (tar would not replace a folder with a link, and which of them wins is not the same everywhere). */
function linkOverFolder(deps, dir, members) {
  for (const m of members ?? []) {
    if (m.type !== 'symbolic link') continue;
    const segs = String(m.name).replace(/\\/g, '/').split('/').filter(s => s !== '' && s !== '.');
    try {
      if (deps.lstat(path.join(dir, ...segs)).isDirectory()) return { member: m.name, error: null };
    } catch (error) {
      if (error?.code === 'ENOENT') continue;
      return { member: null, error: `could not inspect an existing path while checking ${cleanLabel(m.name)}` };
    }
  }
  return { member: null, error: null };
}

/**
 * The unpacker for an archive of a build: GNU tar on Linux cannot read a zip, so a Linux zip goes to `unzip`; Windows (System32
 * bsdtar) and macOS (bsdtar) read zip with `tar`. The build was chosen for this computer, so its `os` is this computer's.
 */
export function unpackTool(os, asset) {
  return /\.zip$/i.test(asset) && os === 'linux' ? 'unzip' : 'tar';
}

/** Download the runtime build (and companion), verify each, unpack with `tar` or `unzip`, and record `.unpacked.json`. */
/** One folder per build, named by its asset without the archive extension, so two builds never unpack over each other. */
function buildFolder(build) {
  return build.asset.replace(/.(zip|tar.gz|tgz|tar.xz)$/i, '');
}

async function fetchRuntime(deps, projectAbs, { runtime, build }, { replace = false } = {}) {
  const dir = path.join(projectAbs, 'media', 'runtimes', runtime.id, runtime.tag, buildFolder(build));
  const markerFile = path.join(dir, '.unpacked.json');
  let assetsState = {};
  try {
    const raw = deps.readText(markerFile);
    if (raw) {
      const parsed = parseJson(raw);
      if (parsed?.schema === UNPACKED_SCHEMA && parsed.assets && typeof parsed.assets === 'object') {
        assetsState = { ...parsed.assets };
      }
    }
  } catch { assetsState = {}; }

  let fetched = false;
  let wrote = false;
  const kept = [];
  const removed = [];
  const lister = deps.listArchive ?? listArchive;
  const items = [build, ...(build.companion ? [build.companion] : [])];
  for (const item of items) {
    const archive = path.join(dir, item.asset);
    const part = `${archive}.part`;
    const wantSha = item.sha256.toLowerCase();
    const have = await hashIfThere(deps, archive);
    if (have?.link) return { refused: true, error: `${item.asset} is a link; links are not followed`, kept, removed, wrote };
    if (have?.unreadable) return { refused: true, error: `could not inspect ${item.asset}`, kept, removed, wrote };
    const archiveReady = Boolean(have && have.bytes === item.bytes && have.sha256 === wantSha);
    if (archiveReady && assetsState[item.asset] === wantSha) continue;

    if (!archiveReady) {
      if (have) {
        if (!replace) return { error: `${item.asset} is already in the project but does not match the stack; it was left as it is. Run again with --replace-mismatched to delete it and download it again`, kept, removed, wrote };
        try { deps.unlink(archive); wrote = true; removed.push(`${item.asset} (did not match, replaced on request)`); } catch { return { error: `could not delete the mismatched ${item.asset}`, kept, removed, wrote }; }
      }
      let partStat = null;
      try {
        partStat = deps.lstat(part);
      } catch (error) {
        if (error?.code !== 'ENOENT') return { refused: true, error: `could not inspect ${item.asset}.part`, kept, removed, wrote };
      }
      if (partStat?.isSymbolicLink()) return { refused: true, error: `${item.asset}.part is a link; links are not followed`, kept, removed, wrote };
      if (partStat) {
        try { deps.unlink(part); } catch { return { error: `could not delete ${item.asset}.part`, kept, removed, wrote }; }
      }
      deps.mkdir(dir);
      wrote = true;
      const url = `https://github.com/${runtime.name}/releases/download/${runtime.tag}/${item.asset}`;
      try { await deps.download(url, part); } catch {
        try { deps.unlink(part); } catch { /* already gone */ }
        return { error: `the runtime download did not complete (${item.asset})`, kept, removed, wrote };
      }
      const got = await hashIfThere(deps, part);
      if (got?.link) return { refused: true, error: `${item.asset}.part is a link; links are not followed`, kept, removed, wrote };
      if (got?.unreadable) return { refused: true, error: `could not inspect ${item.asset}.part`, kept, removed, wrote };
      if (!got || got.bytes !== item.bytes || got.sha256 !== wantSha) {
        try { deps.unlink(part); } catch { /* already gone */ }
        return { error: `snapshot broken: ${item.asset} does not match the stack (${got ? (got.bytes !== item.bytes ? 'size' : 'sha256') : 'missing'}); re-read with hf-fit --refresh and tell the lead`, kept, removed, wrote };
      }
      try { deps.rename(part, archive); } catch {
        try { deps.unlink(part); } catch { /* already gone */ }
        return { error: `could not write ${item.asset}`, kept, removed, wrote };
      }
      kept.push(item.asset);
    }

    // List before unpacking: one unsafe member refuses the whole archive, which is deleted; nothing is unpacked (finding 1).
    const listed = await lister(archive);
    const pinMismatch = !listed?.error && item.listing ? listingMismatch(item.listing, listed?.members ?? []) : null;
    const through = listed?.error ? null : writesThroughExisting(deps, dir, listed?.members);
    const overFolder = listed?.error ? null : linkOverFolder(deps, dir, listed?.members);
    const existing = linksIn(deps, dir);
    const outside = linkInside(deps, dir);
    const problem = listed?.error ? `could not be listed (${listed.error})`
      : pinMismatch ?? existing.error ?? outside.error ?? through?.error ?? overFolder?.error
        ?? archiveProblem(listed?.members, existing.links) ?? (through?.member ? `${cleanLabel(through.member)} would be written through a link already in the folder` : null)
          ?? (overFolder?.member ? `${cleanLabel(overFolder.member)} is a link over a folder already there` : null)
          ?? (outside.link ? `the folder holds a link that points outside it (${cleanLabel(outside.link)})` : null);
    if (problem) {
      // A refusal, so the run ends through the write-aware stop (exit 4 with what was kept and removed); a removal is recorded only when it happened.
      let gone = false;
      try { deps.unlink(archive); gone = true; wrote = true; } catch { /* reported in the message */ }
      if (gone) {
        const at = kept.indexOf(item.asset);
        if (at >= 0) kept.splice(at, 1);
        removed.push(`${item.asset} (unsafe)`);
      }
      return { refused: true, error: `${item.asset} holds an unsafe member (${problem}); ${gone ? 'the archive was removed' : 'could not remove the archive, so it is still in the folder'} and nothing was unpacked`, kept, removed, wrote };
    }

    const tool = unpackTool(build.os, item.asset);
    const args = tool === 'unzip' ? ['-q', '-o', archive, '-d', dir] : ['-xf', archive, '-C', dir];
    const tar = await deps.run(tool, args, { timeoutMs: UNPACK_TIMEOUT_MS });
    if (tar?.status === 'refused') return { refused: true, error: `${tar.reason || `${tool} was refused`}; nothing was unpacked from ${item.asset}`, kept, removed, wrote };
    wrote = true;
    if (tar?.status !== 'ok' || tar.code !== 0) return { error: `unpacking ${item.asset} did not complete`, kept, removed, wrote };
    assetsState[item.asset] = wantSha;
    writeAtomic(deps, markerFile, `${JSON.stringify({ schema: UNPACKED_SCHEMA, assets: assetsState }, null, 2)}\n`);
    fetched = true;
  }
  return { fetched, kept, removed, wrote };
}

runMain(import.meta.url, runCli);
