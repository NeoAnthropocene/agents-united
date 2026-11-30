#!/usr/bin/env node
/**
 * fetch-stack: download the files of the picked option A entries into the project, after every consent of the journey is on
 * record, and verify each file's size and SHA-256 against the stack. Node 20+, built-ins only.
 *
 *   node fetch-stack.mjs --stack <json> --project <dir> --entry <id>[,<id>] [--package <id>] [--runtime] [--dry-run]
 *                        [--sheet <json>] [--hub-version <version>]
 *
 * Files come from Hugging Face through `uvx --from huggingface_hub==<version> hf download` (the injected runner, an argument
 * array, a timeout). The script never passes or reads a token, never runs `hf auth login`, never installs uv, and refuses a
 * project path that is a link or outside the current folder. `--runtime` downloads the runtime build for this machine from the
 * GitHub release (the injected downloader) and unpacks it with the system `tar`. `--dry-run` prints the plan and touches nothing.
 * The package of an entry is `--package`, else the fit rules' pick when `--sheet` is given, else the entry's first package.
 *
 * Exit codes: 0 done, 1 nothing to do, 2 refused (nothing was written), 3 a download failed or a file did not verify.
 */
import path from 'node:path';
import {
  ALLOWED_OWNERS, HEX40, isPickle, isAllowedPrecision, LARGE_DOWNLOAD_BYTES, REPO_RE, SOUND_MIRROR, GIB, buildBytes, deriveMachine, fitPackage,
  isInside, isValidDate, loadSheet, loadStack, nearestRealpath, packageBytes, parseArgv, parseJson, pickEntry, planWrite, round2,
  runMain, setupMinutes, splitList, writeAtomic, cleanLabel,
} from './lib.mjs';

export const MANIFEST_SCHEMA = 'creative-tech-triage-manifest/1';
export const UNPACKED_SCHEMA = 'creative-tech-triage-unpacked/1';
const DOWNLOAD_TIMEOUT_MS = 4 * 60 * 60 * 1000;
const INFO_TIMEOUT_MS = 60 * 1000;
const UNPACK_TIMEOUT_MS = 10 * 60 * 1000;
const VERSION = /^\d+(\.\d+){1,3}$/;
const SIGN_IN = 'Sign in yourself in your own terminal with "hf auth login", accept the model terms on its Hugging Face page, then tell the lead so that hfLogin is recorded; this script never takes or passes a token.';
const SHELL_METACHARS = /[&|%$^"<>`$;\\:\x00-\x1f\x7f-\x9f]/;

const usage = message => ({ code: 2, out: '', err: `${message}\n\n${HELP}` });
const refuse = message => ({ code: 2, out: '', err: `refused: ${message}\n` });
const failed = (code, message) => ({ code, out: '', err: `${message}\n` });
const ownerOf = repo => repo.split('/')[0];
const posix = file => file.replace(/\\/g, '/');
const safeRelative = file => typeof file === 'string' && file !== '' && !SHELL_METACHARS.test(file)
  && file.split('/').every(p => p && p !== '.' && p !== '..' && !p.startsWith('-'));

const unique = items => [...new Set(items)];

const HELP = `fetch-stack: download and verify the files of the picked option A entries.

  node fetch-stack.mjs --stack <json> --project <dir> --entry <id>[,<id>] [--package <id>] [--runtime] [--dry-run]
                       [--sheet <json>] [--hub-version <version>]

Exit codes: 0 done, 1 nothing to do, 2 refused (nothing was written), 3 a download failed or a file did not verify.
`;

/** Whether a repository may be fetched for an entry: the maker's own repository (exactly), the audio.cpp mirror (sound), or an allowed owner. */
export function repoAllowed(repo, entry, modality) {
  const owner = ownerOf(repo);
  if (String(repo).toLowerCase() === String(entry.maker).toLowerCase()) return true;
  if (modality === 'sound' && repo === SOUND_MIRROR) return true;
  return ALLOWED_OWNERS.includes(owner);
}

/** Pick the package and runtime build for one entry. */
function chooseForEntry(stack, entry, packageId, machine, state) {
  const runtime = stack.runtimes.find(r => r.id === entry.runtime);
  if (packageId) {
    const pkg = entry.packages.find(p => p.id === packageId);
    if (!pkg) return { error: `the entry ${cleanLabel(entry.id)} has no package ${cleanLabel(packageId)}` };
    if (!machine) return { pkg, runtime, build: null, diskNeedBytes: 0 };
    const fit = fitPackage(machine, runtime, entry, pkg);
    if (fit.verdict === 'no-fit') {
      if (fit.reason === 'disk') return { error: `free disk is below the ${round2((packageBytes(pkg) * 1.2) / GIB)} GiB these files need` };
      return { error: `${cleanLabel(entry.id)} does not fit this computer (${fit.reason})` };
    }
    if (fit.verdict === 'unknown') return { error: `${cleanLabel(entry.id)}: memory is unknown` };
    return { pkg, runtime, build: fit.build, diskNeedBytes: 0 };
  }
  if (machine) {
    const fit = pickEntry(machine, runtime, entry, state);
    if (fit.verdict === 'no-fit') return { error: `${cleanLabel(entry.id)} does not fit this computer (${fit.reason})` };
    if (fit.verdict === 'unknown') return { error: `${cleanLabel(entry.id)}: memory is unknown` };
    if (fit.pkg) {
      state.usedDiskBytes += fit.diskNeedBytes;
      state.buildsCounted.add(fit.build.asset);
      return { pkg: fit.pkg, runtime, build: fit.build };
    }
  }
  return { pkg: entry.packages[0], runtime, build: null };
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

/** Read the project record's `triage.<modality>` block; returns `{ record }` or `{ error }` (a refusal text). */
function readRecord(deps, projectAbs, modality) {
  const recFile = path.join(projectAbs, 'media', 'project.json');
  const linkErr = checkSafePath(deps, projectAbs, recFile, 'project record');
  if (linkErr) return { error: linkErr };
  const text = deps.readText(recFile);
  if (text === null || text === undefined) return { error: 'D20: there is no project record yet (media/project.json); ask the A-D question first' };
  let parsedRecord;
  try { parsedRecord = parseJson(text); } catch { return { error: 'the project record media/project.json is not valid JSON' }; }
  const record = parsedRecord?.triage?.[modality];
  if (!record || typeof record !== 'object') return { error: `D20: the project record has no triage.${modality} answer; ask the A-D question first` };
  return { record };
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
  if (opts.package && entries.length !== 1) return usage('--package needs exactly one --entry');

  const project = projectPath(deps, opts.project);
  if (project.error) return refuse(project.error);

  // The consent journey (references/asking.md).
  const read = readRecord(deps, project.abs, stack.modality);
  if (read.error) return refuse(read.error);
  const { record } = read;
  if (record.pick !== 'A') return refuse('D20: the recorded pick is not option A');
  if (record.answeredBy !== 'user') return refuse('D20: the recorded answer did not come from the user (a timeout is not consent)');
  const accepted = Array.isArray(record.licenceAccepted) ? record.licenceAccepted : [];
  for (const entry of entries) {
    if (!accepted.some(a => a?.entry === entry.id && a?.licence === entry.licence.name && isValidDate(a?.on))) {
      return refuse(`D22: the licence of ${entry.label} has not been accepted in the project record`);
    }
  }

  let machine = null;
  if (opts.sheet) {
    const sheet = loadSheet(deps, path.resolve(cwd, opts.sheet));
    if (sheet.error) return failed(1, sheet.error);
    machine = deriveMachine(sheet.sheet);
  }
  if (opts.runtime && !machine) return refuse('--runtime needs --sheet to choose the build for this computer');

  // The plan: one package per entry and runtime builds derived from the picked fits.
  const plan = [];
  const runtimePlansMap = new Map();
  const fitState = { usedDiskBytes: 0, buildsCounted: new Set() };
  for (const entry of entries) {
    if (!REPO_RE.test(String(entry.maker))) return refuse(`${entry.label}: entry.maker is not a valid owner/repo`);
    const chosen = chooseForEntry(stack, entry, opts.package, machine, fitState);
    if (chosen.error) return refuse(chosen.error);
    if (!isAllowedPrecision(entry, chosen.pkg)) return refuse(`D26: the package ${cleanLabel(chosen.pkg.id)} is below the Q4 floor and is never fetched`);
    if (opts.runtime) {
      if (!chosen.runtime || !chosen.build) return refuse('no runtime build exists for this computer');
      const rtKey = `${chosen.runtime.id}\0${chosen.build.asset}`;
      if (!runtimePlansMap.has(rtKey)) runtimePlansMap.set(rtKey, { runtime: chosen.runtime, build: chosen.build });
    }
    for (const file of chosen.pkg.files) {
      if (!REPO_RE.test(String(file.repo))) return refuse(`${entry.label}: file.repo is not a valid owner/repo`);
      if (!safeRelative(file.path)) return refuse(`${entry.label}: a file path in the stack is not a plain relative path`);
      if (isPickle(file.path)) return refuse(`D26: ${cleanLabel(file.path)} is a pickle file and is never fetched`);
      if (!repoAllowed(file.repo, entry, stack.modality)) return refuse(`D23: the repository ${cleanLabel(file.repo)} is not from the maker or an allowed source`);
      if (!HEX40.test(String(file.revision))) return refuse(`D23: ${cleanLabel(file.repo)} is not pinned to a 40-character commit (a branch is never fetched)`);
      plan.push({ entry, pkg: chosen.pkg, file });
    }
  }
  const runtimePlans = [...runtimePlansMap.values()];
  const modelBytes = plan.reduce((sum, p) => sum + p.file.bytes, 0);
  const runtimeBytes = runtimePlans.reduce((sum, rp) => sum + buildBytes(rp.build), 0);
  const totalBytes = modelBytes + runtimeBytes;
  if (totalBytes > LARGE_DOWNLOAD_BYTES && record.largeDownloadApproved !== true) {
    return refuse(`O2: the download is ${round2(totalBytes / 1e9)} GB, above 20 GB, and needs its own go-ahead (largeDownloadApproved)`);
  }
  if (machine && Number.isFinite(machine.freeDiskGiB)) {
    const need = modelBytes * 1.2 + runtimeBytes;
    if (need / GIB > machine.freeDiskGiB) return refuse(`free disk is below the ${round2(need / GIB)} GiB these files need`);
  }

  const modelsDir = path.join(project.abs, 'media', 'models', stack.modality);
  const runtimeMinutes = [...new Set(runtimePlans.map(rp => rp.runtime.id))].reduce((sum, id) => sum + stack.runtimes.find(r => r.id === id).setupMinutes, 0);
  const minutes = setupMinutes(totalBytes, runtimeMinutes);
  const relDir = posix(path.relative(path.resolve(cwd), modelsDir));
  const runtimeLines = runtimePlans.flatMap(rp => [
    `- runtime ${rp.runtime.name} ${rp.runtime.tag}: ${rp.build.asset} (${rp.build.bytes} bytes)`,
    rp.build.companion ? `- runtime companion ${rp.runtime.name} ${rp.runtime.tag}: ${rp.build.companion.asset} (${rp.build.companion.bytes} bytes)` : null,
  ]);
  const summary = [
    `${plan.length} file(s), ${round2(totalBytes / 1e9)} GB, about ${minutes} minutes assuming a 100 Mbit/s connection, into ${relDir}`,
    ...plan.map(p => `- ${p.entry.id}: ${p.file.repo}@${p.file.revision.slice(0, 12)} ${p.file.path} (${p.file.bytes} bytes)`),
    ...runtimeLines,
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
    ...plan.map(({ file }) => [path.join(modelsDir, ...file.path.split('/')), file.path]),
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
    const isMaker = ownerOf(file.repo) === ownerOf(entry.maker);
    if (!isMaker) return refuse(`D23: ${cleanLabel(file.repo)} is gated, and an allowed mirror must be ungated`);
    if (record.hfLogin !== true) return refuse(`D24: ${cleanLabel(file.repo)} is gated and no sign-in is recorded. ${SIGN_IN}`);
  }

  // Downloads and verification.
  const verified = [];
  let downloaded = 0;
  for (const { entry, file } of plan) {
    const target = path.join(modelsDir, ...file.path.split('/'));
    const existing = await hashIfThere(deps, target);
    if (existing?.link) return refuse(`${file.path} is a link; links are not followed`);
    if (existing && existing.bytes === file.bytes && existing.sha256 === file.sha256.toLowerCase()) {
      verified.push({ entry: entry.id, ...pickFile(file) });
      continue;
    }
    if (existing) { try { deps.unlink(target); } catch { /* the download below reports a problem */ } }
    const run = await deps.run('uvx', ['--from', `huggingface_hub==${hubVersion}`, 'hf', 'download', file.repo, file.path, '--revision', file.revision, '--local-dir', modelsDir], { timeoutMs: DOWNLOAD_TIMEOUT_MS });
    if (run?.status === 'refused') return refuse(run.reason || 'uvx was refused');
    if (run?.status !== 'ok' || run.code !== 0) return failed(3, `the download of ${file.path} did not complete (${run?.status ?? 'error'}); nothing else was fetched`);
    downloaded += 1;
    const got = await hashIfThere(deps, target);
    if (got?.link) return refuse(`${file.path} is a link; links are not followed`);
    if (!got || got.bytes !== file.bytes || got.sha256 !== file.sha256.toLowerCase()) {
      try { deps.unlink(target); } catch { /* already gone */ }
      return failed(3, `snapshot broken: ${file.path} does not match the stack (${got ? (got.bytes !== file.bytes ? 'size' : 'sha256') : 'missing'}); re-read with hf-fit --refresh and tell the lead`);
    }
    verified.push({ entry: entry.id, ...pickFile(file) });
  }

  let runtimeDone = false;
  for (const runtimePlan of runtimePlans) {
    const done = await fetchRuntime(deps, project.abs, runtimePlan);
    if (done.refused) return refuse(done.error);
    if (done.error) return failed(3, done.error);
    if (done.fetched) runtimeDone = true;
  }

  if (downloaded === 0 && !runtimeDone && deps.readText(path.join(modelsDir, 'manifest.json')) !== null) {
    return { code: 1, out: 'nothing to do: every file is already present and verified\n', err: '' };
  }
  const manifestFile = path.join(modelsDir, 'manifest.json');
  const manifestPlan = planWrite(deps, manifestFile, MANIFEST_SCHEMA, 'manifest');
  if (manifestPlan.error) return failed(3, manifestPlan.error);
  const manifest = { schema: MANIFEST_SCHEMA, modality: stack.modality, files: verified };
  try { writeAtomic(deps, manifestPlan.file, `${JSON.stringify(manifest, null, 2)}\n`); } catch (error) {
    return failed(3, `could not write the manifest (${error?.code ?? 'error'})`);
  }
  return { code: 0, out: `done: ${verified.length} file(s) verified (${downloaded} downloaded), manifest ${manifestPlan.rel}\n`, err: '' };
}

const pickFile = f => ({ repo: f.repo, revision: f.revision, path: f.path, bytes: f.bytes, sha256: f.sha256.toLowerCase() });

async function hashIfThere(deps, file) {
  let st;
  try { st = deps.lstat(file); } catch { return null; }
  if (st.isSymbolicLink()) return { link: true };
  if (!st.isFile()) return null;
  try { const h = await deps.hashFile(file); return { bytes: h.bytes, sha256: String(h.sha256).toLowerCase() }; } catch { return null; }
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

async function fetchRuntime(deps, projectAbs, { runtime, build }) {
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
  const items = [build, ...(build.companion ? [build.companion] : [])];
  for (const item of items) {
    const archive = path.join(dir, item.asset);
    const part = `${archive}.part`;
    const wantSha = item.sha256.toLowerCase();
    const have = await hashIfThere(deps, archive);
    if (have?.link) return { refused: true, error: `${item.asset} is a link; links are not followed` };
    const archiveReady = Boolean(have && have.bytes === item.bytes && have.sha256 === wantSha);
    if (archiveReady && assetsState[item.asset] === wantSha) continue;

    if (!archiveReady) {
      if (have) { try { deps.unlink(archive); } catch { /* the download reports a problem */ } }
      try {
        const pst = deps.lstat(part);
        if (pst.isSymbolicLink()) return { refused: true, error: `${item.asset}.part is a link; links are not followed` };
        deps.unlink(part);
      } catch { /* not there */ }
      deps.mkdir(dir);
      const url = `https://github.com/${runtime.name}/releases/download/${runtime.tag}/${item.asset}`;
      try { await deps.download(url, part); } catch {
        try { deps.unlink(part); } catch { /* already gone */ }
        return { error: `the runtime download did not complete (${item.asset})` };
      }
      const got = await hashIfThere(deps, part);
      if (got?.link) return { refused: true, error: `${item.asset}.part is a link; links are not followed` };
      if (!got || got.bytes !== item.bytes || got.sha256 !== wantSha) {
        try { deps.unlink(part); } catch { /* already gone */ }
        return { error: `snapshot broken: ${item.asset} does not match the stack (${got ? (got.bytes !== item.bytes ? 'size' : 'sha256') : 'missing'}); re-read with hf-fit --refresh and tell the lead` };
      }
      try { deps.rename(part, archive); } catch {
        try { deps.unlink(part); } catch { /* already gone */ }
        return { error: `could not write ${item.asset}` };
      }
    }

    const tool = unpackTool(build.os, item.asset);
    const args = tool === 'unzip' ? ['-q', '-o', archive, '-d', dir] : ['-xf', archive, '-C', dir];
    const tar = await deps.run(tool, args, { timeoutMs: UNPACK_TIMEOUT_MS });
    if (tar?.status === 'refused') return { refused: true, error: tar.reason || `${tool} was refused` };
    if (tar?.status !== 'ok' || tar.code !== 0) return { error: `unpacking ${item.asset} did not complete` };
    assetsState[item.asset] = wantSha;
    writeAtomic(deps, markerFile, `${JSON.stringify({ schema: UNPACKED_SCHEMA, assets: assetsState }, null, 2)}\n`);
    fetched = true;
  }
  return { fetched };
}

runMain(import.meta.url, runCli);
