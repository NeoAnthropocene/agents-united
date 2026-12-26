#!/usr/bin/env node
/**
 * creative-tech-triage: from a system-specs sheet, a stack file and the user's needs, build the option cards A to D and the
 * `ask-user` request that the lead asks word for word. Read-only except `--out` and `page`. Node 20+, built-ins only.
 *
 *   node triage.mjs options --sheet <json> --stack <json> --need music,sfx [--project <dir>] [--language en] [--use personal|company]
 *                           [--region-eu-uk-kr yes|no] [--region-us yes|no] [--realism yes|no] [--editable yes|no] [--acted yes|no] [--connected elevenlabs,...] [--catalog <dir>] [--json] [--out <file>]
 *                           [--service "<name>=<need>[,<need>...]"] (repeatable) [--comfyui-patch <pull request number>[,...]]
 *
 * --service names a connected service that the stack does not list; its name is text from a server, so it is checked.
 * Option C points at entries of the external-skill-catalog Skill by id; the licence line and the caution are read from
 * that catalog (default: the sibling folder ../../external-skill-catalog), never copied into the stack.
 *   node triage.mjs page <stack.json> [--check]      # writes the sibling .md page; --check exits 1 when it differs
 *
 * Exit codes: 0 done, 1 an input could not be used (or `page --check` differs), 2 a usage error or a refused --out.
 * The UTC day determines whether a price needs rechecking. A live balance is shown only on stdout.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NO_BACKEND_REASON, TOO_SLOW_LINE, TOO_SLOW_REASON, belowMakerSentence, encoderStagedBytes, isLtxSdcpp, noBackendLine, videoWhere } from './fit-video.mjs';
import {
  ALTERNATIVE_TASKS, BALANCE_PROFILES, COMFY_INSTALL_STEP, GENERATED_MARK, NEEDS, NEEDS_BY_MODALITY, OPTIONS_SCHEMA, LARGE_DOWNLOAD_BYTES, HEX64, OS_FAMILIES, buildBytes, comfyInstallText, comfyuiVersion, deriveMachine, entryRoute, fileTarget, hasComfyui, isInside, isObject, isText, isValidDate, meetsVersionFloor, parseJson, routeAlternatives, routeOrder, safeRelative, withAlternativeOn,
  loadAndOverlayAddendum, loadSheet, loadStack, parseArgv, planWrite, entryLicences, helperLicences, helperCompanyUseProblem, round2, runMain, setupMinutes, shown,
  splitList, writeAtomic, cleanLabel, printable, fileKey, fitComfyHelpers, fitStableDiffusionHelpers, gateNotice, helperAcceptance, projectPath, readTriageRecord,
  validPilot,
  comfyuiFloorMet, parseComfyuiPatches,
} from './lib.mjs';
export { meetsVersionFloor } from './lib.mjs';
import { fitFor, passesFor } from './fit-registry.mjs';

const LETTERS = ['A', 'B', 'C', 'D'];
const MUSIC_NEEDS = ['music', 'music-vocals'];
const DEFAULT_CATALOG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'external-skill-catalog');
const STACK_DIR = fileURLToPath(new URL('../references/stacks/', import.meta.url));
const COPYLEFT_CLASSES = ['share-alike', 'file-level-copyleft'];
/** The words a person reads for each need id; the ids stay in the data only. */
export const NEED_NAMES = {
  music: 'music', 'music-vocals': 'music with vocals', 'music-cover': 'a cover of a song from your own or a public-domain recording', sfx: 'sound effects', speech: 'speech', transcription: 'speech to text', 'word-times': 'the time of each spoken word', isolation: 'voice isolation',
  image: 'images', 'image-edit': 'image edits', 'image-control': "images that follow a reference image's colour regions and depth",
  '3d-scene': '3D scenes from a written brief', '3d-from-image': '3D models from a reference image', '3d-realistic': 'realistic 3D models from a photo',
  '3d-from-views': 'a 3D mesh from two pictures of one object, the front and the back',
  '3d-texture': 'textures for an existing 3D mesh from pictures of it',
  '3d-buildable': 'an object somebody will print, cut or build',
  '3d-refine': 'more surface detail on an existing 3D mesh',
  'text-to-video': 'video from a text prompt', 'image-to-video': 'video from a still image',
  'video-with-audio': 'video with synced sound',
};
/** The words of the question for each modality ("How should the images for this project be made?"). */
const QUESTION_NOUN = { image: 'images', '3d': '3D models', video: 'video clips' };
// The maintainer's decision of 2026-12-12 ("TripoSR, with note"): an available untested A takes the fallback mark when nothing else
// can do the request (TripoSR for realistic 3D alone), with its fit note shown. Set false to give that fallback mark to D.
const UNTESTED_A_TAKES_FALLBACK_MARK = true;
const EDITABLE_NEED_ERROR = '--editable is for music: ask for the music or music-vocals need with it';
const ACTED_NEED_ERROR = '--acted is for speech: ask for the speech need with it';
const NOT_DIRECTED = 'This voice reads evenly and cannot be directed';
const REALISM_3D_ERROR = '--realism is not used for 3D: ask for the 3d-realistic need instead';
const GOOD_VERDICTS = ['fits', 'fits-offload'];
/** ADR 0115: said when a gated entry is the only option left, so that its card text still reaches the user. */
const ONLY_GATED_NOTE = 'There is no route question, because option D is the only option: put its text, word for word, into the go-ahead question for the 3D Builds page.';
/** What option B sends out, per modality, with its verb. */
const SENT_WORDS = {
  sound: 'your text or audio is',
  image: 'your prompt and any input image are',
  '3d': 'your brief, any reference image and any 3D file are',
  video: 'your prompt and any input image are',
};
/** "a and b", "a, b and c". */
const andList = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const orList = items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`);
const sentence = text => `${text[0].toUpperCase()}${text.slice(1)}.`;
/** A name a server gives itself: letters, digits, spaces and . & + -, 1 to 40 characters, starting with a letter or digit. */
const SERVICE_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .&+-]{0,39}$/u;
const UNCHECKED = 'cost and terms not checked';
/** The clause for connected services the stack does not list: nothing is claimed about their price or where they run. */
function unlistedSentence(services, sent) {
  const one = services.length === 1;
  const who = one ? `${services[0].label} is a connected service that makes ${andList(services[0].covers.map(needName))}`
    : `${andList(services.map(s => `${s.label} for ${andList(s.covers.map(needName))}`))} are connected services`;
  return `${who}, so ${sent.replace(/ (is|are)$/, ' may be')} sent to ${one ? 'it' : 'them'}`;
}
/** Option B's first clause for one service ("X makes ... on its own servers") or several ("X for ... and Y for ... work on their own servers"). */
function serviceSentence(services, sent) {
  if (services.length === 1) {
    const s = services[0];
    return `${bare(s.label)} makes ${andList(s.covers.map(needName))} on its own servers, so ${sent} sent to it and you pay it per use`;
  }
  const parts = services.map(s => `${bare(s.label)} for ${andList(s.covers.map(needName))}`);
  return `${andList(parts)} work on their own servers, so ${sent} sent to them and you pay them per use`;
}
const REGION_NAMES = { eu: 'the EU', uk: 'the UK', kr: 'South Korea', us: 'the USA' };

const gb = bytes => `${round2(bytes / 1e9)} GB`;
const list = items => items.join(', ');
const needName = need => NEED_NAMES[need] ?? need;
const needList = needs => list(needs.map(needName));
/** True when the named needs take a plural verb ("sound effects are"). */
const plural = needs => needs.length > 1 || ['sfx', 'image', 'image-edit', 'image-control', '3d-scene', '3d-from-image', '3d-realistic'].includes(needs[0]);
/** A label without its trailing bracket, for a sentence that already says the need: "Stable Audio 3 Small (music)" -> "Stable Audio 3 Small". */
const bare = label => String(label).replace(/\s*\([^()]*\)$/, '');
const unique = items => [...new Set(items)];

function revenueText(licence) {
  return Number.isFinite(licence.revenueLimitUsd) ? `free only below USD ${licence.revenueLimitUsd.toLocaleString('en-US')} revenue a year` : null;
}

/** The short licence heads-up of an entry, or null when its licence needs none. */
function headsUp(entry) {
  if (!entry.licences && !entry.fileLicences) return licenceHeadsUp(entry.licence);
  // Several makers or file licences: every licence is named, the clean ones too, each with its repository or file.
  return entryLicences(entry).map(({ repo, file, licence }) => `${file ?? repo}: ${licenceHeadsUp(licence) ?? `${licence.name}, no conditions`}`).join('; ');
}

export const NON_COMMERCIAL_HEADS_UP = 'non-commercial use only, which the licence defines as research or evaluation only; commercial use needs a separate licence from the maker';

function licenceHeadsUp(l) {
  if (l.commercial === 'yes' && !l.credit && !isText(l.note)) return null;
  const parts = [];
  if (l.commercial === 'conditional' && l.revenueUse === 'commercial' && Number.isFinite(l.revenueLimitUsd)) {
    parts.push(`annual revenue threshold USD ${l.revenueLimitUsd.toLocaleString('en-US')}. ${l.condition}`);
  } else if (l.commercial === 'conditional') parts.push(revenueText(l) || (l.credit ? null : l.condition) || 'free only under conditions');
  if (l.commercial === 'unclear') parts.push('the licence terms are unclear, read them before use');
  if (l.commercial === 'no') parts.push(l.offerForCompany === true ? NON_COMMERCIAL_HEADS_UP : 'personal use only');
  if (l.credit) parts.push(`it needs the credit line "${l.credit}"`);
  const said = parts.filter(Boolean);
  // The card description supplies the final punctuation.
  const note = isText(l.note) ? `. ${l.note.trim().replace(/\.$/, '')}` : '';
  return said.length || note ? `${l.name}${said.length ? `, ${said.join(', and ')}` : ''}${note}` : null;
}

/** Pick option A entries for each need; returns the picks and the reasons for skipped entries. */
function pickModels({ machine, stack, needs, language, use, regionEuUkKr, regionUs, recordedEncoderBytes = null }) {
  const runtimes = new Map(stack.runtimes.map(r => [r.id, r]));
  const picks = [];
  const skipped = [];
  const chosen = new Map();
  let usedDiskBytes = 0;
  const buildsCounted = new Set();
  const filesCounted = new Set();
  let noBackend = null;
  let askUs = false;
  let unknownMemory = false;
  let tooSlow = false;
  // Order-independent (finding 5): the need fewest option A entries cover is fitted first, then the modality's own order, so a
  // shared entry chosen for a constrained need can be reused for a broader one when the disk is tight. Picks are shown in the
  // order the needs were given.
  // An acted-first voice is not counted, so it does not change which need is fitted first.
  const covering = need => stack.entries.filter(e => e.option === 'A' && e.status !== 'held' && !e.actedFirst && e.tasks.includes(need)).length;
  const order = NEEDS_BY_MODALITY[stack.modality] ?? [];
  const rank = n => (order.includes(n) ? order.indexOf(n) : Number.MAX_SAFE_INTEGER);
  const fitOrder = [...needs].sort((a, b) => covering(a) - covering(b) || rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
  const rtOrder = routeOrder(stack, machine);
  const rtRank = rtOrder ? new Map(rtOrder.map((item, i) => [item.runtime, i])) : null;
  const rtRankOf = entry => (rtRank?.has(entry.runtime) ? rtRank.get(entry.runtime) : Number.MAX_SAFE_INTEGER);
  for (const need of fitOrder) {
    const matches = stack.entries.filter(e => e.option === 'A' && e.tasks.includes(need));
    // For synced audio compare complete routes before offering to install ComfyUI.
    const passes = need === 'video-with-audio' ? [{}] : passesFor(stack.modality);
    if (rtOrder) matches.sort((a, b) => rtRankOf(a) - rtRankOf(b));
    else if (stack.modality === 'sound' && machine.comfyui) matches.sort((a, b) => Number(b.runtime === 'comfyui') - Number(a.runtime === 'comfyui'));
    else if (need === 'video-with-audio' && !machine.comfyui) matches.sort((a, b) => Number(a.runtime === 'comfyui') - Number(b.runtime === 'comfyui'));
    const entries = matches.some(e => e.status !== 'held') ? matches.filter(e => e.status !== 'held') : matches;
    const groups = rtOrder ? [...new Set(entries.map(rtRankOf))].map(r => entries.filter(e => rtRankOf(e) === r)) : [entries];
    const reasons = new Map();
    let done = false;
    for (const group of groups) {
      for (const [passAt, pass] of passes.entries()) {
        const last = passAt === passes.length - 1;
        for (const entry of group) {
          // A skip is said once, on the last pass.
          const note = reason => { if (last) skipped.push(`${entry.label}: skipped for ${needName(need)}, ${reason}`); };
          if (entry.status === 'held') { note(`held: ${entry.holdReason}`); continue; }
          const langs = entry.languages ?? ['any'];
          if (language && !langs.includes('any') && !langs.includes(language)) { note(`it does not cover the language ${cleanLabel(language)}`); continue; }
          const licences = entryLicences(entry).map(x => x.licence);
          if (licences.some(l => l.commercial === 'no' && !(l.offerForCompany === true && isText(entry.alternative) && entry._staticAlt !== false)) && use === 'company') { note('licence does not allow company use'); continue; }
          const excluded = licences.flatMap(l => l.excludesRegions ?? []);
          const blocked = ['eu', 'uk', 'kr'].filter(r => excluded.includes(r));
          if (blocked.length && regionEuUkKr === 'yes') { note(`not offered in ${list(blocked.map(r => REGION_NAMES[r]))}`); continue; }
          if (excluded.includes('us') && regionUs === 'yes') { note('not offered in the USA'); continue; }
          const prior = chosen.get(entry.id);
          const fit = prior ?? fitFor(stack.modality)(machine, runtimes.get(entry.runtime), entry, {
            usedDiskBytes, buildsCounted, filesCounted, ...pass,
            ...(isLtxSdcpp(entry) && Number.isSafeInteger(recordedEncoderBytes) ? { recordedEncoderBytes } : {}),
          });
          if (fit.verdict === 'unknown') { unknownMemory = true; continue; }
          if (fit.verdict === 'no-fit' && fit.reason === TOO_SLOW_REASON) { tooSlow = true; continue; }
          if (fit.verdict === 'no-fit' && fit.reason === NO_BACKEND_REASON) { noBackend = noBackendLine(machine); continue; }
          if (fit.verdict === 'no-fit') {
            if (reasons.get(entry.id) !== 'disk') reasons.set(entry.id, fit.reason);
            note(`does not fit this computer (${reasons.get(entry.id)})`);
            continue;
          }
          if (entry.goodFitOnly === true && !GOOD_VERDICTS.includes(fit.verdict)) { note('it is offered only where it fits well, and here it would run slowly'); continue; }
          if (excluded.includes('us') && regionUs === 'unknown') { askUs = true; note('held out until the USA question is answered'); continue; }
          if (!prior) {
            chosen.set(entry.id, fit);
            usedDiskBytes += fit.diskNeedBytes;
            if (fit.build) buildsCounted.add(fit.build.asset);
            for (const f of fit.pkg.files) filesCounted.add(fileKey(f));
          }
          picks.push({
            need, entry: entry.id, label: entry.label, package: fit.pkg.id, precision: fit.pkg.precision, device: fit.device,
            verdict: fit.verdict, downloadBytes: fit.downloadBytes, addedBytes: prior ? 0 : fit.addedFileBytes ?? fit.downloadBytes,
            needGiB: round2(fit.needGiB), availableGiB: round2(fit.availableGiB),
            mode: entry.mode ?? null, headsUp: headsUp(entry), notes: fit.notes,
            runtime: entry.runtime, build: fit.build?.asset ?? null, buildBytes: fit.build ? buildBytes(fit.build) : 0,
            ...(fit.clip === undefined ? {} : { clip: fit.clip, frames: fit.frames, fps: fit.fps, ...(fit.makerSize === false ? { makerSize: false } : {}) }),
          });
          done = true;
          break;
        }
        if (done) break;
      }
      if (done) break;
    }
  }
  picks.sort((a, b) => needs.indexOf(a.need) - needs.indexOf(b.need));
  return { picks, skipped, askUs, unknownMemory, tooSlow, noBackend };
}

/** Card steps for picked entries whose licences carry `needsAcceptance`, in `entryLicences` order. */
function acceptanceSteps(picks, entriesById) {
  const steps = [];
  const seen = new Set();
  for (const id of unique(picks.map(p => p.entry))) {
    const entry = entriesById.get(id);
    if (!entry) continue;
    for (const { licence: l } of entryLicences(entry)) {
      if (l?.needsAcceptance !== true) continue;
      const key = `${entry.id}\0${l.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      steps.push(`show the user the ${printable(l.name)} first (${printable(l.url)}), which forbids ${printable(l.forbids)}; record the acceptance only on the user's own yes, and a timeout or no answer records nothing; nothing is fetched until it is recorded`);
    }
  }
  return steps;
}

function cardA({ stack, machine, needs, picked, use, dTasks }) {
  const { picks, skipped, unknownMemory } = picked;
  const covered = unique(picks.map(p => p.need));
  const uncovered = needs.filter(n => !covered.includes(n));
  const entriesById = new Map(stack.entries.map(e => [e.id, e]));
  const runtimes = new Map(stack.runtimes.map(r => [r.id, r]));
  const builds = new Map(picks.filter(p => p.build).map(p => [p.build, { bytes: p.buildBytes, runtime: p.runtime }]));
  const downloadBytes = [...picks.map(p => p.addedBytes), ...[...builds.values()].map(b => b.bytes)].reduce((a, b) => a + b, 0);
  const runtimeMinutes = unique([...builds.values()].map(b => b.runtime)).reduce((sum, id) => sum + runtimes.get(id).setupMinutes, 0);
  const machineWide = picks.length && machine.uv !== 'present' ? ['uv'] : [];
  const comfy = picks.find(p => p.runtime === 'comfyui');
  const comfyEntry = comfy ? entriesById.get(comfy.entry) : null;
  const evidence = comfyEntry?.evidence;
  const installComfy = Boolean(comfy && !machine.comfyui);
  // Every ComfyUI pick's floor is checked, not only the first pick's (a mixed request can put an entry without a floor first).
  const floorEntry = machine.comfyui ? unique(picks.filter(p => p.runtime === 'comfyui').map(p => p.entry)).map(id => entriesById.get(id))
    .find(e => e?.minComfyui && !comfyuiFloorMet(machine, e)) : undefined;
  const updateComfy = Boolean(floorEntry);
  const comfyVersionState = machine.comfyuiVersion ? `found version ${machine.comfyuiVersion}` : 'installed version could not be read';
  const comfyUpdateStep = updateComfy ? `update ComfyUI (${comfyVersionState}): ${floorEntry.minComfyuiReason}` : null;
  const comfyStep = installComfy ? comfyInstallText(machine) : comfyUpdateStep;
  if (installComfy) machineWide.push('ComfyUI');
  const notes = [...skipped];
  for (const n of unique(picks.flatMap(p => p.notes.map(x => `${p.label}: ${x}`)))) notes.push(n);
  for (const note of unique(picks.map(p => entriesById.get(p.entry)).filter(e => e?.untested === true && isText(e.fitNote)).map(e => e.fitNote))) {
    notes.push(note);
  }
  for (const entry of unique(picks.map(p => entriesById.get(p.entry))).filter(e => e?.fit === 'comfy-stage')) {
    for (const extra of entry.extras ?? []) notes.push(`${extra.label}: optional prompt rewriter, not part of the download or the fit (${extra.note})`);
  }
  const verified = picks.length > 0 && unique(picks.map(p => p.entry)).every(id =>
    (entriesById.get(id).pilots ?? []).some(x => validPilot(x, machine.machineClass)));
  const setup = {
    downloadBytes, minutes: comfy ? null : picks.length ? setupMinutes(downloadBytes, runtimeMinutes) : 0,
    largeDownload: downloadBytes > LARGE_DOWNLOAD_BYTES, machineWide,
  };
  const card = {
    letter: 'A', label: 'Open models on this computer', available: picks.length > 0 && !installComfy && !updateComfy, recommended: false, needsStep: comfyStep,
    description: '', picks: picks.map(({ addedBytes: _a, headsUp: _h, notes: _n, runtime: _r, build: _b, buildBytes: _bb, ...p }) => p), setup, verified, notes,
  };
  if (!picks.length && picked.noBackend) {
    card.description = [picked.noBackend, ...skipped].join(' ');
    return { card, covered, uncovered };
  }
  if (!picks.length && picked.tooSlow) { card.description = TOO_SLOW_LINE; return { card, covered, uncovered }; }
  if (!picks.length) {
    const why = unknownMemory ? 'the total memory of this computer is not determined'
      : skipped.length ? skipped[0].replace(/^[^:]+: skipped for [^,]+, /, '') : `no free model in the stack covers ${needList(needs)}`;
    card.description = `Not suitable on this computer: ${why}.`;
    return { card, covered, uncovered };
  }
  const where = p => p.runtime === 'comfyui'
    ? `${bare(p.label).includes('ComfyUI') ? '' : 'in ComfyUI '}on the NVIDIA card${p.verdict === 'fits-offload' ? ', with idle parts in system memory' : ''}${p.clip !== undefined ? ` (${p.clip} per clip: ${p.frames} frames at ${p.fps} fps)` : ''}`
    : p.clip !== undefined ? videoWhere(p) : p.device === 'cpu' ? 'running slowly on the processor'
      : p.verdict === 'fits-offload' ? 'on the graphics card with the text encoder in system memory'
        : `on the ${p.device === 'metal' ? 'Apple graphics chip' : 'graphics card'}`;
  const what = picks.map(p => `${needName(p.need)} with ${bare(p.label)} ${where(p)}`);
  const heads = unique(picks.map(p => p.headsUp).filter(Boolean));
  const fallbackD = uncovered.filter(n => dTasks.includes(n));
  const notCovered = uncovered.filter(n => !dTasks.includes(n));
  const second = [
    comfy ? `Download heuristic: about ${gb(downloadBytes)} from the pinned file sizes (${evidence.source}, read ${evidence.readOn})` : `Setup: about ${gb(downloadBytes)} to download, roughly ${setup.minutes} minutes assuming a 100 Mbit/s connection`,
    ...acceptanceSteps(picks, entriesById),
    installComfy ? `needs a step: ${comfyInstallText(machine)} You'll be asked separately` : null,
    updateComfy ? `needs a step: ${comfyUpdateStep}` : null,
    machineWide.includes('uv') ? "uv has to be installed on this computer first (you'll be asked about that separately)" : null,
    ...unique(picks.map(p => entriesById.get(p.entry)).filter(e => e.needsSignIn).map(e => {
      if (e.fit === 'comfy-stage') {
        const pick = picks.find(p => p.entry === e.id);
        const pkg = e.packages.find(p => p.id === pick?.package);
        const gatedRepos = unique((pkg?.files ?? []).filter(f => f.gated === true).map(f => f.repo));
        // A package of the entry without a gated file still names the maker, as every other gated entry does.
        const repos = gatedRepos.length ? gatedRepos : [e.maker];
        return `you need a free Hugging Face account. ${gateNotice(e)}Agree to the terms at ${andList(repos.map(repo => `https://huggingface.co/${repo}`))} and type hf auth login in your own terminal; the agent never handles the token`;
      }
      return `you need a free Hugging Face account. ${gateNotice(e)}Agree to the terms at https://huggingface.co/${e.maker} and type hf auth login in your own terminal; the agent never handles the token`;
    })),
    ...unique(picks.map(p => entriesById.get(p.entry)).filter(e => e.encoderConversion).map(e => {
      const convBytes = encoderStagedBytes(e, e.packages[0]) ?? e.encoderConversion.estimatedBytes;
      return `a one-time local conversion of the text encoder, about ${gb(convBytes)} (an estimate), with its own go-ahead; only the pinned runtime runs`;
    })),
    ...unique(picks.map(p => entriesById.get(p.entry)).filter(isLtxSdcpp).map(e =>
      `experimental route. Fit is a heuristic based on the largest staged part with idle parts kept in system memory. Requires the model-specific text encoder and convolutional video decoder; automatic duration is not supported so clip length is set explicitly. ${e.hardwareNote}`)),
    setup.largeDownload ? 'this is a large download and needs its own go-ahead' : null,
    fallbackD.length ? `${needList(fallbackD)} ${plural(fallbackD) ? 'fall' : 'falls'} back to option D` : null,
    notCovered.length ? `${needList(notCovered)} ${plural(notCovered) ? 'are' : 'is'} not covered by this option` : null,
    heads.length ? `licence heads-up: ${heads.join('; ')}` : null,
    use === 'company' ? 'company use: the copyright line is added' : null,
    ...unique(picks.filter(p => p.makerSize === false).map(p => belowMakerSentence(p, bare(p.label)))),
    ...unique(picks.map(p => entriesById.get(p.entry)).filter(e => e?.untested === true && isText(e.fitNote)).map(e => `${e.fitNote[0].toLowerCase()}${e.fitNote.slice(1).replace(/\.$/, '')}`)),
    // What a listener said about the picked package, so that the user reads it before the download.
    ...unique(picks.map(p => entriesById.get(p.entry).packages.find(x => x.id === p.package)?.heardNote).filter(isText)).map(note => note.replace(/\.$/, '')),
    verified ? null : `unverified on ${machine.machineClass}`,
  ].filter(Boolean).join('; ');
  const local = picks.some(p => entriesById.get(p.entry).licence.modelCard)
    ? 'your prompts and media stay on this computer' : 'nothing leaves this computer';
  card.description = `Open models make ${list(what)}; ${local} and there is no per-use charge. ${second}.`;
  return { card, covered, uncovered };
}

/** A note may quote several read dates, as the image services do. Compare whole UTC days. */
function datedCostNote(note, today) {
  if (!isText(note)) return null;
  const dayMs = 86400000;
  const cutoff = (Math.floor(today / dayMs) - 90) * dayMs;
  for (const [, date] of note.matchAll(/\bread (\d{4}-\d{2}-\d{2})\b/g)) {
    if (Date.parse(date) < cutoff) return `${note}, check the provider's page`;
  }
  return note;
}

function cardB({ stack, needs, connected, extra, balances, today }) {
  const names = new Set(connected.map(s => s.toLowerCase()));
  const services = stack.entries.filter(e => e.option === 'B' && e.tasks.some(t => needs.includes(t))).map(e => ({
    entry: e.id, label: e.label, server: e.server, connected: names.has(String(e.server).toLowerCase()),
    covers: needs.filter(n => e.tasks.includes(n)), connectStep: e.connectStep ?? null, costNote: datedCostNote(e.costNote, today),
  }));
  // A service the stack does not list is connected by definition; one that covers no asked need gets no line.
  for (const s of extra) {
    const covers = needs.filter(n => s.needs.includes(n));
    if (covers.length) services.push({ entry: null, label: s.name, server: null, connected: true, covers, connectStep: null, costNote: null, unlisted: true });
  }
  if (!services.length) return null;
  const ready = services.filter(s => s.connected);
  const available = ready.length > 0;
  const steps = unique(services.filter(s => !s.connected && s.connectStep).map(s => s.connectStep));
  const shownServices = available ? ready : services;
  const listed = shownServices.filter(s => !s.unlisted);
  const unlisted = shownServices.filter(s => s.unlisted);
  const costNotes = !listed.length ? [] : shownServices.map(s => {
    if (s.unlisted) return `${s.label}: ${UNCHECKED}`;
    const balance = balances.get(s.entry);
    const remaining = balance ? `you have ${balance} left` : s.connected && 'the balance could not be read';
    const details = [s.costNote, remaining].filter(Boolean).join(', ');
    return shownServices.length > 1 && details ? `${bare(s.label)}: ${details}` : details;
  }).filter(Boolean);
  const card = {
    letter: 'B', label: 'Connected services', available, recommended: false,
    needsStep: available ? null : (steps[0] ?? 'connect the service first'),
    description: '', picks: [], services, setup: { downloadBytes: 0, minutes: 0, largeDownload: false, machineWide: [] }, verified: null,
    notes: services.filter(s => s.costNote).map(s => `${s.label}: ${s.costNote}`),
  };
  card.description = `${[
    listed.length ? serviceSentence(listed, SENT_WORDS[stack.modality] ?? SENT_WORDS.sound) : null,
    unlisted.length ? unlistedSentence(unlisted, SENT_WORDS[stack.modality] ?? SENT_WORDS.sound) : null,
    available ? 'already connected' : `first step${steps.length > 1 ? 's' : ''}: ${steps.join('; ') || 'connect the service'}`,
    costNotes.length ? `cost: ${costNotes.join('; ')}` : listed.length ? null : UNCHECKED,
  ].filter(Boolean).join('; ')}.`;
  return card;
}

/**
 * Read the catalog's entries for a domain and its source rows; null when the catalog is not installed or unreadable.
 * Read-only: the files are only parsed.
 */
export function loadCatalog(deps, dir, domain) {
  const read = file => {
    try {
      const text = deps.readText(file);
      return text === null || text === undefined ? null : JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch { return null; }
  };
  const entries = read(path.join(dir, 'entries', `${domain}.json`));
  const sources = read(path.join(dir, 'sources.json'));
  if (!isObject(entries) || !Array.isArray(entries.entries) || !isObject(sources) || !isObject(sources.sources)) return null;
  return { entries: entries.entries, sources: sources.sources };
}

/** Resolve one pointer to the catalog's own words: the licence line (entry first, then source row), the note and its caution. */
function resolveCatalog(catalog, pointer) {
  if (!catalog || !isObject(pointer)) return null;
  const entry = catalog.entries.find(e => isObject(e) && e.id === pointer.entry);
  if (!entry || entry.visible !== true) return null;
  const source = catalog.sources[entry.source];
  if (!isObject(source) || !isText(source.repo) || !isText(source.commit)) return null;
  const licence = entry.licence ?? source.licence;
  const licenceClass = entry.licenceClass ?? source.licenceClass ?? null;
  const note = isText(entry.licenceNote) ? entry.licenceNote : null;
  const at = note ? note.indexOf('Caution:') : -1;
  return {
    catalogEntry: entry.id,
    licenceLine: `${entry.id} · ${licence ?? 'licence not stated'} · ${source.repo}@${source.commit.slice(0, 7)}`,
    licenceClass,
    copyleftQuestion: COPYLEFT_CLASSES.includes(licenceClass),
    licenceNote: note,
    caution: at >= 0 ? note.slice(at) : null,
  };
}

/** The catalog ids a stack entry points at: one `entry`, or a family of `entries`. */
const pointedIds = pointer => (isObject(pointer) ? (Array.isArray(pointer.entries) ? pointer.entries : [pointer.entry]) : []);

function cardC({ stack, needs, catalog }) {
  const wanted = stack.entries.filter(e => e.option === 'C' && e.tasks.some(t => needs.includes(t)));
  const ready = wanted.map(e => ({
    e, infos: e.catalog?.domain !== stack.modality ? [] : pointedIds(e.catalog).map(id => resolveCatalog(catalog, { domain: e.catalog.domain, entry: id })).filter(Boolean),
  })).filter(x => x.infos.length).map(x => ({ ...x, info: x.infos[0] }));
  if (!ready.length) {
    const missed = unique(wanted.flatMap(e => e.tasks.filter(t => needs.includes(t))));
    const reason = !wanted.length ? `no external Skill covers ${needList(needs)}`
      : !catalog ? 'option C is left out: the external Skill catalog is not installed here'
        : `option C is left out: the external Skill catalog has no entry for ${needList(missed)}`;
    return { card: null, reason };
  }
  const covered = unique(ready.flatMap(x => x.e.tasks.filter(t => needs.includes(t))));
  const parts = ready.map(({ e, info, infos }) => {
    const said = needList(e.tasks.filter(t => needs.includes(t)));
    const copyleft = infos.some(i => i.copyleftQuestion) ? '; a separate yes or no is asked for its copyleft files before anything is fetched' : '';
    if (!Array.isArray(e.catalog.entries)) return `${said} with ${info.catalogEntry} (licence: ${info.licenceLine}${copyleft})`;
    // A family: one licence line per distinct licence and pin, without the entry ids.
    const lines = unique(infos.map(i => i.licenceLine.slice(i.licenceLine.indexOf(' · ') + 3)));
    const noun = `${bare(e.label).replace(/\s+Skills?$/i, '').toLowerCase()}s`;
    return `${said} with ${infos.length} ${noun} from the catalog (licence: ${lines.join('; ')}${copyleft})`;
  });
  const cautions = unique(ready.flatMap(x => x.infos.filter(i => i.caution).map(i => `${i.catalogEntry}: ${i.caution}`)));
  const quality = unique(ready.map(x => x.e.qualityNote).filter(isText));
  return {
    card: {
      letter: 'C', label: 'External Skills', available: true, recommended: false, needsStep: null,
      description: `Skills from the external Skill catalog make ${list(parts)}; you add them to the project first, `
        + `and their own pages state quality, privacy and cost.${cautions.length ? ` ${cautions.join(' ')}` : ''}${quality.length ? ` Quality: ${quality.join(' ')}` : ''}`,
      picks: [], catalog: ready.flatMap(({ e, infos }) => infos.map(info => ({ entry: e.id, ...info }))), setup: { downloadBytes: 0, minutes: 0, largeDownload: false, machineWide: [] },
      verified: null, notes: unique(ready.flatMap(x => x.infos.filter(i => i.licenceNote).map(i => `${i.catalogEntry}: ${i.licenceNote}`))),
    },
    coversAll: needs.every(n => covered.includes(n)),
  };
}

function minutesRange(entry, count) {
  const m = entry.minutesPerAsset;
  const [lo, hi] = Array.isArray(m) ? m : m && typeof m === 'object' ? [m.min, m.max] : [m, m];
  return Number.isFinite(lo) && Number.isFinite(hi) ? [lo * count, hi * count] : null;
}

function cardD({ stack, needs: asked }) {
  const all = stack.entries.filter(e => e.option === 'D');
  // ADR 0115: a gated entry (already filtered to what this session offers) speaks only for the needs it covers; the bundled
  // helpers answer for the rest, so a request without such a need reads as it did before.
  const gated = all.filter(e => e.gate && e.tasks.some(t => asked.includes(t)));
  const gatedNeeds = asked.filter(n => gated.some(e => e.tasks.includes(n)));
  const needs = asked.filter(n => !gatedNeeds.includes(n));
  const entries = all.filter(e => !e.gate);
  const first = entries[0];
  const tasks = unique(entries.flatMap(e => e.tasks ?? []));
  const covered = needs.filter(n => tasks.includes(n));
  const uncovered = needs.filter(n => !tasks.includes(n));
  const range = first && covered.length ? minutesRange(first, covered.length) : null;
  const helpers = unique(entries.flatMap(e => e.helpers ?? []));
  const time = range ? ` about ${range[0] === range[1] ? range[0] : `${range[0]} to ${range[1]}`} minutes in all (a rough estimate)` : ' a few minutes per asset (a rough estimate)';
  const quality = (first?.qualityNote ?? 'basic, good for placeholders and simple beds').replace(/\.$/, '');
  const missing = uncovered.length ? `; ${needList(uncovered)} ${plural(uncovered) ? 'are' : 'is'} not covered` : '';
  const coded = covered.length === 0
    ? `The bundled helpers do not cover ${needList(needs)}; they use your subscription quota with no extra charge, and everything stays on this computer. Quality: ${quality}.`
    : `The bundled helpers${uncovered.length || gated.length ? ` (covering ${needList(covered)}${missing})` : ''} take${time}; they use your subscription quota with no extra charge, `
      + `and everything stays on this computer. Quality: ${quality}.`;
  const onlyGated = gated.length > 0 && needs.length === 0;
  const description = !gated.length ? coded
    : onlyGated ? gated.map(e => e.cardText).join(' ')
      : [coded, ...gated.map(e => `For ${needList(e.tasks.filter(t => asked.includes(t)))}: ${e.label}. ${e.cardText}`)].join(' ');
  return {
    card: {
      letter: 'D', label: onlyGated ? gated[0].label : 'Native coding', available: true, recommended: false, needsStep: null,
      description,
      picks: [], helpers: onlyGated ? [] : helpers, setup: { downloadBytes: 0, minutes: 0, largeDownload: false, machineWide: [] }, verified: null, notes: [],
    },
    tasks: [...tasks, ...gated.flatMap(e => e.tasks)],
    gated: gated.length > 0,
  };
}

/** Build the option cards and the `ask-user` request from a sheet, a stack and the answers. */
/**
 * Apply the same-model rule for option A ComfyUI entries that carry `sameModelAs`: compare against what
 * non-ComfyUI entries alone pick per need, trimming ComfyUI tasks where a stronger model wins and setting
 * `comfyuiPreferred` / `comfyuiInstallAlternative` on the returned machine object.
 */
export function resolveComfySameModel({ stack, machine, needs, language = null, use = 'company', regionEuUkKr = 'yes', regionUs = 'unknown', fits, recordedEncoderBytes = null }) {
  if (!Array.isArray(stack?.entries)) return { stack, machine };
  const hasSameModel = stack.entries.some(e => e.option === 'A' && e.status !== 'held' && !e.alternative && isText(e.sameModelAs));
  if (!hasSameModel) return { stack, machine };
  const evalNeeds = Array.isArray(needs) && needs.length > 0 ? needs : (NEEDS_BY_MODALITY[stack.modality] ?? []);
  const primaryNonComfy = stack.entries.filter(e => !e.alternative && (e.option === 'A' || e.status !== 'held') && e.runtime !== 'comfyui');
  // Compare only the needs a same-model entry serves, so another need (LTX audio) does not spend the disk the comparison counts.
  const sameModelTasks = new Set(stack.entries.filter(e => e.option === 'A' && e.status !== 'held' && !e.alternative && isText(e.sameModelAs)).flatMap(e => e.tasks));
  const compareNeeds = evalNeeds.filter(n => sameModelTasks.has(n));
  const sdPicked = pickModels({ machine, stack: { ...stack, entries: primaryNonComfy }, needs: compareNeeds, language, use, regionEuUkKr, regionUs, recordedEncoderBytes });
  const idxOf = id => stack.entries.findIndex(x => x.id === id);
  let installPreferred = false;
  const adjustedEntries = [];
  for (const e of stack.entries) {
    if (e.option !== 'A' || e.status === 'held' || e.alternative || !isText(e.sameModelAs)) {
      adjustedEntries.push(e);
      continue;
    }
    const sameIdx = idxOf(e.sameModelAs);
    const eFits = Boolean(fits(e));
    const allowedTasks = [];
    for (const n of e.tasks) {
      if (!evalNeeds.includes(n)) continue;
      const sdPick = sdPicked.picks.find(p => p.need === n);
      if (machine.comfyui) {
        const orderOk = !sdPick || (sameIdx >= 0 && idxOf(sdPick.entry) >= sameIdx);
        if (orderOk && (eFits || !sdPick)) allowedTasks.push(n);
      } else if (e.installWhen !== 'never') {
        // installWhen never: without a found ComfyUI the entry adds no task and never sets installPreferred; it is offered only where ComfyUI is found.
        const belowOk = e.installWhen !== 'below-maker-size' || sdPick?.makerSize === false;
        if (sdPick?.entry === e.sameModelAs && belowOk && eFits) {
          allowedTasks.push(n);
          installPreferred = true;
        }
      }
    }
    if (allowedTasks.length > 0) {
      adjustedEntries.push(allowedTasks.length === e.tasks.length ? e : { ...e, tasks: allowedTasks });
    }
  }
  return {
    stack: { ...stack, entries: adjustedEntries },
    machine: {
      ...machine,
      comfyuiPreferred: Boolean(machine.comfyui || installPreferred),
      comfyuiInstallAlternative: Boolean(!machine.comfyui && installPreferred),
    },
  };
}

function buildOptionsForStack({ sheet, stack, needs, language, use, regionEuUkKr, regionUs, realism, editable, acted, connected, services, balances, today, overlaid, catalog, recordedEncoderBytes, comfyuiPatches, host, pageTypes }) {
  // ADR 0115: a gated entry is offered only when the caller names its host and the account lists its page type.
  const offered = e => !e.gate || (host === e.gate.host && pageTypes.includes(e.gate.pageType));
  const closed = stack.entries.filter(e => !offered(e) && e.tasks.some(t => needs.includes(t)));
  stack = { ...stack, entries: stack.entries.filter(offered) };
  const noRoute = needs.filter(n => closed.some(e => e.tasks.includes(n)) && !stack.entries.some(e => e.tasks.includes(n)));
  const baseMachine = { ...deriveMachine(sheet), comfyuiPatches };
  const fullEntriesById = new Map(stack.entries.map(e => [e.id, e]));
  const fitCheck = m => entry => {
    const r = fitFor(stack.modality)(m, stack.runtimes.find(x => x.id === entry.runtime), entry, {
      ...(isLtxSdcpp(entry) && Number.isSafeInteger(recordedEncoderBytes) ? { recordedEncoderBytes } : {}),
    });
    return r.verdict !== 'no-fit' && r.verdict !== 'unknown';
  };
  const resolved = resolveComfySameModel({
    stack, machine: baseMachine, needs, language, use, regionEuUkKr, regionUs,
    fits: fitCheck(baseMachine), recordedEncoderBytes,
  });
  stack = resolved.stack;
  const machine = resolved.machine;
  const fits = fitCheck(machine);
  const altMap = routeAlternatives(stack, machine, needs, fits);
  const alternatives = [...altMap.entries()].map(([id, label]) => {
    const e = fullEntriesById.get(id);
    return { ...e, alternative: label, _staticAlt: Boolean(e.alternative) };
  });
  stack = { ...stack, entries: stack.entries.filter(e => !e.alternative && (e.option === 'A' || e.status !== 'held')) };
  const context = { machine, needs, language, use, regionEuUkKr, regionUs };
  let picked = pickModels({ ...context, stack, recordedEncoderBytes });
  // An alternative entry marked offerAlone is offered by itself when no default way covers a need it serves: it joins the default
  // list behind the entries already there (its own fit is checked like any entry's), and its route is recorded without a question,
  // because it is the only way option A runs here. Without the mark an alternative is shown only next to a default pick.
  const alone = new Map();
  const missing = needs.filter(n => !picked.picks.some(p => p.need === n));
  const aloneEntries = missing.length
    ? alternatives.filter(e => e._staticAlt && e.offerAlone === true && e.status !== 'held' && e.tasks.some(t => missing.includes(t))) : [];
  if (aloneEntries.length) {
    const withAlone = { ...stack, entries: [...stack.entries, ...aloneEntries] };
    const again = pickModels({ ...context, stack: withAlone, recordedEncoderBytes });
    for (const e of aloneEntries) if (again.picks.some(p => p.entry === e.id)) alone.set(e.id, e);
    if (alone.size) { stack = withAlone; picked = again; }
    // when none of them is offered either, the card still says why (a region, the memory), after what the default entries said
    else picked = { ...picked, skipped: [...picked.skipped, ...again.skipped.filter(line => aloneEntries.some(e => line.startsWith(`${e.label}: `)))] };
  }
  const d = cardD({ stack, needs });
  const a = cardA({ stack, machine, needs, picked, use, dTasks: d.tasks });
  const records = [];
  const routeOptions = [];
  const leadSentence = text => `${text.split('; ')[0].replace(/\.$/, '')}.`;
  const bestAtText = (picks, changedNeeds) => {
    const order = NEEDS_BY_MODALITY[stack.modality] ?? [];
    const needsInOrder = unique(changedNeeds).sort((a, b) => (order.includes(a) ? order.indexOf(a) : Number.MAX_SAFE_INTEGER)
      - (order.includes(b) ? order.indexOf(b) : Number.MAX_SAFE_INTEGER));
    const items = needsInOrder.map(need => ({ need, pick: picks.find(p => p.need === need) }))
      .map(({ need, pick }) => ({ need, text: fullEntriesById.get(pick?.entry)?.bestAt }))
      .filter(item => isText(item.text));
    if (!items.length) return null;
    const clean = value => value.replace(/\.$/, '');
    // One text for every changed need (one entry covering them all) is said once, without need names.
    const body = new Set(items.map(item => clean(item.text))).size === 1 ? clean(items[0].text) : items.map(item => needName(item.need) + ': ' + clean(item.text)).join('; ');
    return 'Best at: ' + body + '.';
  };
  const aloneBestAt = bestAtText(picked.picks, picked.picks.filter(p => alone.has(p.entry)).map(p => p.need));
  if (aloneBestAt) a.card.description += ' ' + aloneBestAt;
  const defaultDescription = a.card.description;
  const acceptanceSentences = (picksList, byId) => acceptanceSteps(picksList, byId).map(s => ` ${sentence(s)}`).join('');
  const rtOrder = routeOrder(stack, machine);
  const rtRank = rtOrder ? new Map(rtOrder.map((item, i) => [item.runtime, i])) : null;
  // One label's picks under one set of answers; null when the label is not shown. Used once with the real answers and, to decide the USA question, once with the USA answer set to no.
  const evaluateLabel = (labelEntries, ctx) => {
    const alternateStack = { ...stack, entries: labelEntries };
    let alternatePicks = pickModels({ ...ctx, stack: alternateStack, recordedEncoderBytes });
    if (!picked.picks.length || !alternatePicks.picks.length) return null;
    const defaultNeeds = unique(picked.picks.map(p => p.need));
    const altNeeds = unique(alternatePicks.picks.map(p => p.need));
    const kept = defaultNeeds.filter(n => !altNeeds.includes(n));
    let keptPicks = [];
    if (kept.length) {
      const labelIds = new Set(labelEntries.map(e => e.id));
      const keptByEntry = new Map();
      for (const p of picked.picks) {
        if (!kept.includes(p.need)) continue;
        if (!keptByEntry.has(p.entry)) keptByEntry.set(p.entry, []);
        keptByEntry.get(p.entry).push(p.need);
      }
      const keptEntries = [...keptByEntry.entries()].map(([id, tasks]) => ({ ...fullEntriesById.get(id), tasks }));
      const combined = pickModels({ ...ctx, stack: { ...stack, entries: [...labelEntries, ...keptEntries] }, recordedEncoderBytes });
      const labelOk = altNeeds.every(n => combined.picks.some(p => p.need === n && labelIds.has(p.entry)));
      const keptOk = kept.every(n => combined.picks.some(p => p.need === n && keptByEntry.has(p.entry) && !labelIds.has(p.entry)));
      if (!labelOk || !keptOk) return null;
      keptPicks = combined.picks.filter(p => !labelIds.has(p.entry));
      alternatePicks = { ...combined, picks: combined.picks.filter(p => labelIds.has(p.entry)) };
      // The record holds one route, including any route required by a pick this alternative keeps.
      const requiredRoutes = keptPicks.filter(p => alone.has(p.entry)).map(p => entryRoute(alone.get(p.entry)));
      if (requiredRoutes.some(route => alternatePicks.picks.some(p => entryRoute(fullEntriesById.get(p.entry)) !== route))) return null;
    }
    return { alternateStack, alternatePicks, kept, keptPicks };
  };
  const isStaticUsExcluded = e => e?._staticAlt === true && entryLicences(e).some(({ licence: l }) => (l.excludesRegions ?? []).includes('us'));
  let askUsForAlternative = false;
  for (const label of unique(alternatives.map(e => e.alternative))) {
    const labelEntries = alternatives.filter(e => e.alternative === label);
    if (labelEntries.some(e => alone.has(e.id))) continue;
    if (labelEntries.some(e => !e._staticAlt)) {
      if (!rtRank) continue;
      const labelNeeds = unique(labelEntries.flatMap(e => e.tasks.filter(t => needs.includes(t))));
      const labelRuntimes = unique(labelEntries.map(e => e.runtime));
      if (!labelNeeds.length || !labelNeeds.every(n => {
        const p = picked.picks.find(x => x.need === n);
        const pRank = p ? rtRank.get(p.runtime) : undefined;
        return pRank !== undefined && labelRuntimes.every(rt => rtRank.has(rt) && pRank < rtRank.get(rt));
      })) continue;
    }
    const shown = evaluateLabel(labelEntries, context);
    // The USA question is raised when answering no would add a static entry that excludes the USA to the picks shown now.
    if (!askUsForAlternative && regionUs === 'unknown' && regionEuUkKr === 'no' && labelEntries.some(isStaticUsExcluded)) {
      const ifNo = evaluateLabel(labelEntries, { ...context, regionUs: 'no' });
      const shownIds = new Set((shown?.alternatePicks.picks ?? []).map(p => p.entry));
      if (ifNo?.alternatePicks.picks.some(p => isStaticUsExcluded(labelEntries.find(e => e.id === p.entry)) && !shownIds.has(p.entry))) askUsForAlternative = true;
    }
    if (!shown) continue;
    const { alternateStack, alternatePicks, kept, keptPicks } = shown;
    const { card: alternate } = cardA({ stack: alternateStack, machine, needs, picked: alternatePicks, use, dTasks: [] });
    a.card.description += ` ${label}${/[.!?]$/.test(label) ? '' : '.'} ${alternate.description}`;
    const routeIds = unique(alternatePicks.picks.map(p => entryRoute(fullEntriesById.get(p.entry))));
    if (routeIds.length === 1) {
      records.push({ label, route: routeIds[0], picks: alternate.picks });
      const hasNonCommercialOffer = alternatePicks.picks.some(p =>
        entryLicences(fullEntriesById.get(p.entry)).some(({ licence: l }) => l?.commercial === 'no' && l?.offerForCompany === true));
      const keptSentence = kept.length ? ` ${needList(kept)[0].toUpperCase()}${needList(kept).slice(1)} ${plural(kept) ? 'stay' : 'stays'} with the default way.` : '';
      const ncSentence = hasNonCommercialOffer ? ` ${NON_COMMERCIAL_HEADS_UP[0].toUpperCase()}${NON_COMMERCIAL_HEADS_UP.slice(1)}.` : '';
      const changedNeeds = alternatePicks.picks.filter(p => picked.picks.find(x => x.need === p.need)?.entry !== p.entry).map(p => p.need);
      const bestAt = bestAtText(alternatePicks.picks, changedNeeds);
      const acceptanceText = acceptanceSentences([...alternatePicks.picks, ...keptPicks], fullEntriesById);
      const extrasText = unique(alternatePicks.picks.map(p => p.entry))
        .flatMap(id => fullEntriesById.get(id)?.extras ?? [])
        .map(extra => ' Optional prompt rewriter: ' + extra.label + ' (' + extra.note + '), not part of the download or the fit.').join('');
      routeOptions.push({ label, description: `${leadSentence(alternate.description)}${keptSentence}${ncSentence}${acceptanceText}${extrasText}`, bestAt, changedNeeds });
    }
  }
  let askRoute = null;
  if (records.length) {
    a.card.alternatives = [...records];
    const defaultBestAt = bestAtText(picked.picks, routeOptions.flatMap(o => o.changedNeeds));
    const defaultAcceptance = acceptanceSentences(picked.picks, fullEntriesById);
    const hasBestAt = Boolean(defaultBestAt || routeOptions.some(o => o.bestAt));
    askRoute = {
      question: 'Option A can run in more than one way on this computer. Which way should it use?',
      options: [
        { label: hasBestAt ? 'Default (Recommended)' : 'Default', description: `${leadSentence(defaultDescription)}${defaultAcceptance}${defaultBestAt ? ` ${defaultBestAt}` : ''}` },
        ...routeOptions.map(o => ({ label: o.label, description: `${o.description}${o.bestAt ? ` ${o.bestAt}` : ''}` })),
      ],
    };
  }
  const b = cardB({ stack, needs, connected, extra: services, balances, today });
  const cResult = cardC({ stack, needs, catalog });
  const c = cResult.card ? cResult : null;
  const notes = [];
  if (overlaid.length) notes.push(`measured by specialist, pending sheet update: ${overlaid.join(', ')}`);
  if (!c) notes.push(cResult.reason);
  if (picked.unknownMemory) notes.push('the total memory of this computer is not determined, so no model fit can be judged; run system-specs collect --refresh');
  const askUs = picked.askUs || askUsForAlternative;
  if (askUs) notes.push('a model that is not offered in the USA is held out until the USA question is answered');
  if (!a.card.available && !a.card.needsStep) notes.push(a.card.description);

  const realistic = stack.modality === '3d' ? needs.includes('3d-realistic') : realism === 'yes';
  if (realism === 'yes') notes.push('a realistic result was asked, so external Skills and native coding are not counted for the recommended mark');

  // Music that must stay changeable (notes, exact hits, stems): an external Skill keeps the mark also for finished music (ADR 0105).
  const keepsC = editable === 'yes' && Boolean(c?.coversAll);
  if (keepsC) notes.push('music that can be changed later was asked, so an external Skill that covers it keeps the recommended mark');

  const options = [a.card, b, c?.card, d.card].filter(Boolean);
  // Speech that must be acted: a connected service that a person heard takes the mark (`actedNote` in the stack).
  const heardActed = new Set(stack.entries.filter(e => isText(e.actedNote)).map(e => e.id));
  const actedB = acted === 'yes' && Boolean(b) && needs.every(n => b.services.some(s => s.connected && s.covers.includes(n) && (n !== 'speech' || heardActed.has(s.entry))));
  if (acted === 'yes') {
    const say = (card, lines) => { if (lines.length) card.description = `${card.description.replace(/\.$/, '')}. ${unique(lines).join('. ')}.`; };
    const noteOf = id => stack.entries.find(e => e.id === id)?.actedNote;
    if (a.card.available) say(a.card, picked.picks.filter(p => p.need === 'speech').map(p => noteOf(p.entry) ?? NOT_DIRECTED));
    if (b) {
      const lines = b.services.filter(s => s.connected || !b.available).map(s => noteOf(s.entry)).filter(isText);
      // The mark follows evidence: a connected voice nobody here has heard is offered, and heard on one line first.
      const unheard = b.services.filter(s => s.connected && s.covers.includes('speech') && !heardActed.has(s.entry)).map(s => bare(s.label));
      if (unheard.length) lines.push(`Nobody here has heard ${orList(unheard)} act: ask for one short line before the whole job`);
      say(b, lines);
    }
  }

  const allFits = a.uncovered.length === 0 && picked.picks.length > 0;
  const cpuOnly = machine.machineClass === 'cpu-only';
  // An untested pick needs markedWhileUntested to qualify as a full good fit.
  const aUntested = picked.picks.some(p => fullEntriesById.get(p.entry)?.untested === true && fullEntriesById.get(p.entry)?.markedWhileUntested !== true);
  const aGood = allFits && !aUntested && picked.picks.every(p => GOOD_VERDICTS.includes(p.verdict) || (cpuOnly && p.verdict === 'fits-slow'));
  const bCovers = b && a.uncovered.length > 0 && a.uncovered.every(n => b.services.some(s => s.connected && s.covers.includes(n)));
  const dCoversAll = needs.every(n => d.tasks.includes(n));
  const cCounts = c && c.coversAll && (!realistic || keepsC);
  const dCounts = dCoversAll && !realistic;

  // Full coding coverage leads, then a good local fit, then connected services. Fall back to what covers the remaining needs.
  let recommended;
  if (actedB) recommended = 'B';
  else if (cCounts) recommended = 'C';
  else if (dCounts) recommended = 'D';
  else if (aGood) recommended = 'A';
  else if (b && needs.every(n => b.services.some(s => s.connected && s.covers.includes(n)))) recommended = 'B';
  else if (bCovers) recommended = 'B';
  else if (a.card.available && (!aUntested || UNTESTED_A_TAKES_FALLBACK_MARK)) recommended = 'A';
  else recommended = 'D';
  if (recommended === 'D' && !dCounts && b && needs.every(n => b.services.some(s => s.covers.includes(n)))) recommended = 'B';
  for (const o of options) o.recommended = o.letter === recommended;
  // ADR 0115: nothing here makes what was asked, so no route is offered or marked and one line says why.
  const noRouteLines = unique(closed.filter(e => e.tasks.some(t => noRoute.includes(t))).map(e => e.unavailableText));
  notes.push(...noRouteLines);
  const nothing = needs.every(n => noRoute.includes(n));
  if (nothing) Object.assign(d.card, { available: false, recommended: false, description: noRouteLines.join(' '), helpers: [] });

  const selectable = options.filter(o => o.available || o.needsStep);
  const asked = options.filter(o => o.letter === 'A' || o.available || o.needsStep);
  const askUser = selectable.length < 2 ? null : {
    question: `How should the ${QUESTION_NOUN[stack.modality] ?? stack.modality} for this project be made?`,
    options: asked.map(o => ({ label: `${o.letter}. ${o.label}${o.recommended ? ' (Recommended)' : ''}`, description: o.description })),
  };
  if (!askUser && !nothing) notes.push(d.gated ? ONLY_GATED_NOTE : 'only the bundled tools remain, so there is nothing to ask');

  const first = picked.picks[0];
  return {
    schema: OPTIONS_SCHEMA,
    machineClass: machine.machineClass,
    device: first?.device ?? null,
    options,
    notes,
    askUs,
    askUser,
    ...(askRoute ? { askRoute, needs: [...needs] } : {}),
    ...(alone.size ? { routeAlone: [...alone.values()].map(e => ({ route: entryRoute(e), label: e.alternative, entry: e.id })), needs: [...needs] } : {}),
  };
}

/**
 * Pure builder for the four options A to D and the `ask-user` choice list (and `askRoute` when option A has more than one way).
 */
export function buildOptions({ sheet, stack, needs, language = null, use = 'company', regionEuUkKr = 'yes', regionUs = 'unknown', realism, editable, acted, connected = [], services = [], balances = new Map(), today = Date.now(), overlaid = [], catalog = null, recordedEncoderBytes = null, comfyuiPatches = [], host = null, pageTypes = [] }) {
  if (![undefined, 'unknown', 'yes', 'no'].includes(regionUs)) throw new Error(`regionUs must be unknown, yes or no, not ${JSON.stringify(regionUs)}`);
  if (![undefined, 'yes', 'no'].includes(regionEuUkKr)) throw new Error(`regionEuUkKr must be yes or no, not ${JSON.stringify(regionEuUkKr)}`);
  if (realism !== undefined && stack.modality === '3d') throw new Error(REALISM_3D_ERROR);
  if (![undefined, 'yes', 'no'].includes(realism)) throw new Error(`realism must be yes or no, not ${JSON.stringify(realism)}`);
  if (![undefined, 'yes', 'no'].includes(editable)) throw new Error(`editable must be yes or no, not ${JSON.stringify(editable)}`);
  if (editable !== undefined && !needs.some(n => MUSIC_NEEDS.includes(n))) throw new Error(EDITABLE_NEED_ERROR);
  if (![undefined, 'yes', 'no'].includes(acted)) throw new Error(`acted must be yes or no, not ${JSON.stringify(acted)}`);
  if (acted !== undefined && !needs.includes('speech')) throw new Error(ACTED_NEED_ERROR);
  // A voice that can be directed is tried first; one that cannot stays as the fallback where nothing else fits.
  // A voice that needs a sample is fetched by its id only, never picked here.
  stack = { ...stack, entries: stack.entries.filter(e => e.needsSample !== true) };
  const actedRank = e => (e.actedFirst === true ? 0 : isText(e.actedNote) ? 1 : 2);
  if (acted === 'yes') stack = { ...stack, entries: [...stack.entries].sort((a, b) => actedRank(a) - actedRank(b)) };
  const args = { sheet, needs, language, use, regionEuUkKr, regionUs, realism, editable, acted, connected, services, balances, today, overlaid, catalog, recordedEncoderBytes, comfyuiPatches, host, pageTypes };
  const rStatic = buildOptionsForStack({ ...args, stack });
  const family = sheet?.os?.family;
  if (!OS_FAMILIES.includes(family)) return rStatic;
  const aloneIds = new Set((rStatic.routeAlone ?? []).map(r => r.entry));
  const staticDefaultPicks = (rStatic.options.find(o => o.letter === 'A')?.picks ?? []).filter(p => !aloneIds.has(p.entry));
  // On a sheet whose OS family is a key of an entry's alternativeOn, rebuild with that entry demoted to an alternative
  // only when the static card made it the default pick for every asked need it serves. Where another default wins the need,
  // or where the entry is the static pick for one asked need it serves but not for another, keep the static card. After the
  // rebuild, keep the rebuilt card only when, for each demoted entry and each asked need it serves, the rebuilt card's
  // option A pick for that need is an entry listed in the rebuilt routeAlone whose python.code.repo equals the demoted
  // entry's python.code.repo (the same model's way offered alone in its place); otherwise return the static card so the
  // demoted way stays the pick.
  const demoted = [];
  for (const entry of stack.entries) {
    if (!isObject(entry) || !isObject(entry.alternativeOn) || !Object.hasOwn(entry.alternativeOn, family)) continue;
    const servedAsked = Array.isArray(entry.tasks) ? needs.filter(n => entry.tasks.includes(n)) : [];
    if (servedAsked.length === 0) continue;
    if (servedAsked.every(n => staticDefaultPicks.some(p => p.need === n && p.entry === entry.id))) {
      demoted.push({ entry, servedAsked });
    }
  }
  if (!demoted.length) return rStatic;
  const rRebuilt = buildOptionsForStack({ ...args, stack: withAlternativeOn(stack, family, demoted.map(d => d.entry.id)) });
  const rebuiltPicks = rRebuilt.options.find(o => o.letter === 'A')?.picks ?? [];
  const rebuiltAloneIds = new Set((rRebuilt.routeAlone ?? []).map(r => r.entry));
  const entriesById = new Map(stack.entries.map(e => [e.id, e]));
  const replacedBySameModelAlone = demoted.every(({ entry, servedAsked }) => {
    const repo = entry.python?.code?.repo;
    if (!isText(repo)) return false;
    return servedAsked.every(n => {
      const pick = rebuiltPicks.find(p => p.need === n);
      return Boolean(pick && rebuiltAloneIds.has(pick.entry) && entriesById.get(pick.entry)?.python?.code?.repo === repo);
    });
  });
  return replacedBySameModelAlone ? rRebuilt : rStatic;
}

/** Render the options as plain text with the `ask-user` block at the end. */
export function renderOptions(result) {
  const lines = [`# creative-tech-triage options (${OPTIONS_SCHEMA})`, '', `Machine class: ${result.machineClass}; device: ${result.device ?? 'none'}`, ''];
  for (const o of result.options) {
    lines.push(`${o.letter}. ${o.label}${o.recommended ? ' [recommended]' : ''}${o.available ? '' : o.needsStep ? ` [needs a step: ${o.needsStep}]` : ' [not available]'}`);
    lines.push(`   ${o.description}`);
    for (const p of o.picks) lines.push(`   - ${needName(p.need)}: ${p.label}, ${p.precision} on ${p.device} (${p.verdict}), needs ${p.needGiB} GiB of ${p.availableGiB} GiB`);
    for (const n of o.notes) lines.push(`   * ${n}`);
  }
  if (result.notes.length) lines.push('', 'Notes:', ...result.notes.map(n => `- ${n}`));
  if (result.askUs) lines.push('', 'Ask the USA question before relying on this list.');
  if (result.askUser) lines.push('', '```ask-user', JSON.stringify(result.askUser, null, 2), '```');
  if (result.askRoute) {
    const routes = result.options.find(o => o.letter === 'A')?.alternatives ?? [];
    lines.push(
      '',
      `Ask only after the user picks A, before the licence step. Record route: ${routes.map(r => `"${r.route}" for ${r.label}`).join(', ')}; Default records route: null, which replaces an earlier choice; a timeout is no answer.${Array.isArray(result.needs) ? ` Keep the asked list and record needs: ${JSON.stringify(result.needs)}.` : ''}`,
      '```ask-user',
      JSON.stringify(result.askRoute, null, 2),
      '```',
    );
  }
  if (result.routeAlone && (result.askRoute || result.routeAlone.length > 1)) {
    lines.push('', 'Option A has more than one route choice, and the record holds one route: ask the route question where there is one and do not record the route of an entry offered alone automatically.');
  } else if (result.routeAlone) {
    lines.push(
      '',
      `Option A runs in only one way here, so there is no route question. After the user picks A, before the licence step, record route: ${result.routeAlone.map(r => `"${r.route}" for ${r.label}`).join(', ')} without asking (fetch-stack and convert-stack refuse an alternative entry the record does not name).${Array.isArray(result.needs) ? ` Keep the asked list and record needs: ${JSON.stringify(result.needs)}.` : ''}`,
    );
  }
  return `${lines.join('\n')}\n`;
}

const short = (text, n) => `${String(text).slice(0, n)}...`;

const helperTasks = { 'background-removal': 'Background removal', upscaling: 'Upscaling', 'depth-estimation': 'Depth estimation' };

const helperLaneNames = { comfyui: 'ComfyUI', 'stable-diffusion-cpp': 'stable-diffusion.cpp' };
const helperBuildNames = { cuda: 'CUDA', vulkan: 'Vulkan', rocm: 'ROCm' };

/** The user's own yes to a helper's licence is recorded before it is used: the text the lookup prints for a pick that has none yet. */
const waitingText = waiting => waiting.map(h => `${h.label} is not ready to use until the user has accepted its ${h.licence.name}: show the user the licence first (${h.licence.url}), which forbids ${h.licence.forbids}; record the acceptance only on the user's own yes, and a timeout or no answer records nothing.`).join(' ');

/**
 * The background-removal line of the ComfyUI lane. `state.ready` are the picks the found ComfyUI can run (or all of them when the
 * install step is offered), `state.blocked` the ones below their floor. A pick whose licence needs an acceptance is named as ready only
 * when the record holds one; otherwise the line says to show the licence and offers the picks that need none.
 */
function backgroundComfyLine(title, helpers, sheet, state, { comfyFound, comfyVersion, record }) {
  const { hardware, ready, blocked } = state;
  const accepts = hardware.map(h => ({ h, ...helperAcceptance(h, record) }));
  const waiting = accepts.filter(a => a.needed && !a.on).map(a => a.h);
  const accepted = accepts.filter(a => a.needed && a.on && ready.includes(a.h));
  const usable = ready.filter(h => !waiting.includes(h));
  const waitingSentence = waiting.length ? ` ${waitingText(waiting)}` : '';
  const acceptedSentence = [...new Map(accepted.map(a => [`${a.h.licence.name}|${a.on}`, a])).values()]
    .map(a => ` Licence: ${a.h.licence.name} (${a.h.licence.url}), accepted ${a.on}.`).join('');
  let readyText = '';
  if (usable.length) {
    const phrases = usable.map((h, i) => (i === 0
      ? `${h.label} with ComfyUI (fit heuristic, unverified)${h.pickNote ? `, ${h.pickNote}` : ''}`
      : `${h.label}${h.pickNote ? ` ${h.pickNote}` : ''}`));
    // The other files of a picked source that fit as well, named for their cases (large photos, camouflaged subjects).
    const also = helpers.filter(s => s.alsoNote && s.status === 'candidate' && s.lane === 'comfyui' && s.task === 'background-removal'
      && usable.some(p => p !== s && p.source === s.source) && !usable.includes(s)
      && (!comfyFound || meetsVersionFloor(comfyVersion, s.minComfyui)) && fitComfyHelpers([s], sheet, s.task).length === 1);
    // Each alternate is a helper of its own: one that needs an acceptance is named plainly only when its own acceptance is recorded.
    const alsoText = s => { const a = helperAcceptance(s, record); return a.needed && !a.on ? `${s.alsoNote} (needs its own ${s.licence.name} acceptance first)` : s.alsoNote; };
    readyText = `${phrases.join('; ')}.${also.length ? ` ${sentence(also.map(alsoText).join(', '))}` : ''}`;
  }
  if (!blocked.length) {
    const install = comfyFound ? '' : ` ${COMFY_INSTALL_STEP}`;
    return `${title}: ${readyText}${readyText ? '' : waitingText(waiting)}${install}${readyText ? acceptedSentence + waitingSentence : ''} See the helper card for use.`;
  }
  const versionState = comfyVersion ? `found version ${comfyVersion}` : 'installed version could not be read';
  const reasons = blocked.map(h => `${h.label} (${h.minComfyuiReason})`).join('; ');
  const tail = `${acceptedSentence}${waitingSentence} See the helper card for use.`;
  // Below the floor the user keeps the existing pick that needs no ComfyUI.
  const plain = helpers.find(h => h.task === 'background-removal' && h.status === 'candidate' && h.lane !== 'comfyui');
  return ready.length
    ? `${title}: ${readyText || list(ready.map(h => h.label)) + ' with ComfyUI (fit heuristic, unverified).'} Step: update ComfyUI (${versionState}) to also offer ${reasons}.${tail}`
    : `${title}: ${list(hardware.map(h => h.label))} with ComfyUI (fit heuristic, unverified). Step: update ComfyUI (${versionState}): ${reasons}.${plain ? ` Until then, use ${plain.label} (the pick without ComfyUI).` : ''}${tail}`;
}

/** Notes for other fitting files of the picked source, in catalog order. */
function alsoHelperNotes(helpers, first, sheet, meets, options) {
  return helpers.filter(h => h !== first && h.source === first.source && h.alsoNote && meets(h)
    && fitComfyHelpers([h], sheet, first.task, options).length)
    .map(h => `; ${h.alsoNote}`).join('');
}

/**
 * The line for a prompt-driven background remover (a helper with a `promptNote`): the one that cuts out what the user names. It stands
 * beside the main background-removal line and never in it: such a helper is not a pick for plain background removal, and it must not
 * decide the "ready" set that keeps the plain BiRefNet pick named below a ComfyUI floor. It is printed only when the helper fits, meets
 * its own floor on the found ComfyUI (an unreadable version does not), or ComfyUI is not found and its install step is offered. A
 * source is named once, by its first fitting file; an `alsoNote` file of the same source that fits too is named as the better choice.
 */
function promptHelperLine(helpers, sheet, { comfyFound, comfyVersion, allowComfyInstall, installShown }) {
  if (!sheet || !(comfyFound || allowComfyInstall)) return null;
  const meets = h => !comfyFound || meetsVersionFloor(comfyVersion, h.minComfyui);
  const prompt = helpers.filter(h => h.promptNote && h.task === 'background-removal');
  const first = fitComfyHelpers(prompt, sheet, 'background-removal', { prompt: true }).find(meets);
  if (!first) return null;
  const better = alsoHelperNotes(prompt, first, sheet, meets, { prompt: true });
  const install = comfyFound || installShown ? '' : ` ${COMFY_INSTALL_STEP}`;
  return `To cut out only what the user names: ${first.label} with ComfyUI (fit heuristic, unverified)${better}; ${first.promptNote}.${install}`;
}

/**
 * Separate line(s) for ComfyUI alternatives (helpers with `alternative`): never part of the main pick or the
 * "ready" set behind the plain-BiRefNet sentence. Non-commercial alternatives require an explicit `use` answer (`personal` vs `company`),
 * refuse company projects in one short sentence before showing licences, and require one recorded acceptance per `needsAcceptance` licence.
 */
function alternativeHelperLines(helpers, sheet, { comfyFound, comfyVersion, allowComfyInstall, installShown, record, triage }) {
  if (!sheet || !(comfyFound || allowComfyInstall)) return [];
  const meets = h => !comfyFound || meetsVersionFloor(comfyVersion, h.minComfyui);
  const alts = ALTERNATIVE_TASKS.flatMap(task => fitComfyHelpers(helpers, sheet, task, { alternative: true })).filter(meets);
  const out = [];
  for (const h of alts) {
    const prefix = `Personal-only alternative for ${helperTasks[h.task].toLowerCase()}:`;
    const useProblem = helperCompanyUseProblem(h, record, triage);
    if (useProblem?.kind === 'missing') continue;
    if (useProblem?.kind === 'company') {
      out.push(`${prefix} ${sentence(`${useProblem.message}, so it is not offered for company projects`)}`);
      continue;
    }
    const acc = helperAcceptance(h, record);
    const install = comfyFound || installShown ? '' : ` ${COMFY_INSTALL_STEP}`;
    // A helper whose pinned template loads another file by default says so on its own line, not only on the card.
    const caution = h.caution ? ` Caution for ${h.label}: ${h.caution}.` : '';
    if (acc.needed && !acc.on) {
      const missingText = acc.missing.map(l => `${l.name} (${l.url}), which forbids ${l.forbids}`).join('; and ');
      const already = acc.accepted.length ? ` Already accepted: ${acc.accepted.map(a => `${a.licence.name} (${a.licence.url}), accepted ${a.on}`).join('; ')}.` : '';
      const noun = acc.missing.length === 1 ? `its ${missingText}` : `its licences: ${missingText}`;
      out.push(`${prefix} ${h.label} with ComfyUI (fit heuristic, unverified) is not ready to use until the user has accepted ${noun}; record one acceptance per licence (entry ${h.id}) only on the user's own yes, and a timeout or no answer records nothing.${already}${install}${caution} See the helper card for use.`);
    } else {
      const acceptedText = acc.accepted.length ? ` ${acc.accepted.length === 1 ? 'Licence' : 'Licences'}: ${acc.accepted.map(a => `${a.licence.name} (${a.licence.url}), accepted ${a.on}`).join('; ')}.` : '';
      out.push(`${prefix} ${h.label} with ComfyUI (fit heuristic, unverified).${install}${acceptedText}${caution} See the helper card for use.`);
    }
  }
  return out;
}

function depthHelperLine(helpers, sheet, { hardware, ready }, { comfyFound, comfyVersion }) {
  const first = ready[0] ?? hardware[0];
  if (!first) return null;
  const pick = `${helperTasks[first.task]}: ${first.label} with ComfyUI (fit heuristic, unverified)`;
  if (!ready.length) {
    const versionState = comfyVersion ? `found version ${comfyVersion}` : 'installed version could not be read';
    return `${pick}. Step: update ComfyUI (${versionState}): ${first.label} (${first.minComfyuiReason}). See the helper card for use.`;
  }
  const also = alsoHelperNotes(helpers, first, sheet, h => !comfyFound || meetsVersionFloor(comfyVersion, h.minComfyui));
  const install = comfyFound ? '' : ` ${COMFY_INSTALL_STEP}`;
  return `${pick}${also}.${install} See the helper card for use.`;
}

export function renderHelperPicks(helpers, sheet, allowComfyInstall, runtimes = [], record = null, triage = null) {
  const comfyFound = hasComfyui(sheet);
  const comfyVersion = comfyuiVersion(sheet);
  // The ComfyUI picks of one task: those that fit, split into the ones this ComfyUI can run and the ones below their floor.
  const comfyPicks = task => {
    const hardware = sheet && (comfyFound || allowComfyInstall) ? fitComfyHelpers(helpers, sheet, task) : [];
    return {
      hardware,
      ready: comfyFound ? hardware.filter(h => meetsVersionFloor(comfyVersion, h.minComfyui)) : hardware,
      blocked: comfyFound ? hardware.filter(h => !meetsVersionFloor(comfyVersion, h.minComfyui)) : [],
    };
  };
  const upscalePicks = comfyPicks('upscaling');
  const { hardware: hardwareComfyPicks, ready: readyComfyPicks, blocked: blockedComfyPicks } = upscalePicks;
  const stableRuntime = runtimes.find(runtime => runtime.id === 'stable-diffusion-cpp');
  const stablePicks = sheet && !comfyFound && stableRuntime
    ? fitStableDiffusionHelpers(helpers, sheet, stableRuntime) : [];
  const cautions = picks => picks.filter(h => h.caution).map(h => ` Caution for ${h.label}: ${h.caution}.`).join('');
  const lines = Object.entries(helperTasks).map(([task, title]) => {
    if (task === 'depth-estimation') return depthHelperLine(helpers, sheet, comfyPicks(task), { comfyFound, comfyVersion });
    if (task === 'background-removal') {
      const state = comfyPicks(task);
      if (state.hardware.length) return backgroundComfyLine(title, helpers, sheet, state, { comfyFound, comfyVersion, record });
    }
    if (task === 'upscaling' && hardwareComfyPicks.length) {
      if (!comfyFound) {
        return `${title}: ${list(readyComfyPicks.map(h => h.label))} with ComfyUI (fit heuristic, unverified). ${COMFY_INSTALL_STEP}${cautions(readyComfyPicks)} See the helper card for use.`;
      }
      if (!blockedComfyPicks.length) {
        return `${title}: ${list(readyComfyPicks.map(h => h.label))} with ComfyUI (fit heuristic, unverified).${cautions(readyComfyPicks)} See the helper card for use.`;
      }
      const versionState = comfyVersion ? `found version ${comfyVersion}` : 'installed version could not be read';
      const reasons = blockedComfyPicks.map(h => `${h.label} (${h.minComfyuiReason})`).join('; ');
      if (readyComfyPicks.length) {
        return `${title}: ${list(readyComfyPicks.map(h => h.label))} with ComfyUI (fit heuristic, unverified). Step: update ComfyUI (${versionState}) to also offer ${reasons}.${cautions(hardwareComfyPicks)} See the helper card for use.`;
      }
      return `${title}: ${list(hardwareComfyPicks.map(h => h.label))} with ComfyUI (fit heuristic, unverified). Step: update ComfyUI (${versionState}): ${reasons}.${cautions(hardwareComfyPicks)} See the helper card for use.`;
    }
    if (task === 'upscaling' && stablePicks.length) {
      return `${title}: ${list(stablePicks.map(h => `${h.label} (${helperBuildNames[h.buildBackend]} build)`))} with stable-diffusion.cpp (fit heuristic, unverified).${cautions(stablePicks)} See the helper card for use.`;
    }
    if (task === 'upscaling' && sheet && !comfyFound && sheet.os.family === 'macos') {
      return 'Upscaling: not offered here on Mac; the documentation reports SeedVR2 testing on Vulkan, not Metal. See the helper card for details.';
    }
    if (task === 'upscaling' && sheet && !comfyFound) {
      return 'Upscaling: not offered here: no matching supported graphics build and memory fit this computer.';
    }
    if (task === 'upscaling') return sheet
      ? 'No upscaler is offered: no supported build and memory fit this computer.'
      : 'No upscaler is offered without a machine sheet.';
    const picked = helpers.find(h => h.task === task && h.status === 'candidate' && h.lane !== 'comfyui');
    return picked ? `${title}: ${picked.label}. See the helper card for use.` : 'No background remover is offered.';
  }).filter(Boolean);
  const bgHasComfy = comfyPicks('background-removal').hardware.length > 0;
  const promptLine = promptHelperLine(helpers, sheet, { comfyFound, comfyVersion, allowComfyInstall, installShown: bgHasComfy });
  // An alternative line carries the install step only when no other helper line does, so a pick line never loses it to an alternative.
  const altLines = alternativeHelperLines(helpers, sheet, {
    comfyFound, comfyVersion, allowComfyInstall, record, triage,
    installShown: bgHasComfy || Boolean(promptLine) || lines.some(line => line.includes(COMFY_INSTALL_STEP)),
  });
  const extra = [promptLine, ...altLines].filter(Boolean);
  if (extra.length) lines.splice(1, 0, ...extra);
  // The install step is said once across all the helper lines: the first line that carries it keeps it.
  let stepShown = false;
  return lines.map(line => {
    if (!line.includes(COMFY_INSTALL_STEP)) return line;
    if (!stepShown) { stepShown = true; return line; }
    return line.replace(` ${COMFY_INSTALL_STEP}`, '');
  });
}

/** Render the stack as the human-readable page (generated, never hand-edited). */
export function renderStackPage(stack) {
  const out = [
    `<!-- ${GENERATED_MARK}: do not edit; run node scripts/triage.mjs page references/stacks/${stack.modality}.json -->`,
    `# ${stack.modality} stack`, '',
    `Read on ${stack.readOn ?? 'an unknown date'}. Every route is unverified until a pilot on a machine class is recorded.`, '',
    '## Runtimes', '',
  ];
  const slots = stack.entries.some(e => (e.packages ?? []).some(p => (p.files ?? []).some(f => f.slot !== undefined)));
  for (const r of stack.runtimes) {
    if (r.delivery === 'user-managed') {
      out.push(`### ${r.name} (${r.id})`, '', `User-managed runtime: current ComfyUI release (no version pin), licence ${r.licence}. Desktop install size and time unverified. [Download page](${r.downloadPage}), read ${r.readOn}.`, '');
      continue;
    }
    out.push(`### ${r.name} (${r.id})`, '', `Tag ${r.tag ?? 'unknown'}, commit ${r.commit ? short(r.commit, 12) : 'unknown'}, licence ${r.licence ?? 'unknown'}, about ${r.setupMinutes} minutes of setup.`, '',
      '| OS | Arch | Backend | Asset | Bytes | Companion |', '|---|---|---|---|---|---|');
    for (const b of r.builds) {
      const backend = b.minDriver ? `${b.backend} (driver >= ${b.minDriver})` : b.backend;
      const companion = b.companion ? `${b.companion.asset} (${b.companion.bytes} bytes)` : 'none';
      out.push(`| ${b.os} | ${b.arch} | ${backend} | ${b.asset} | ${b.bytes} | ${companion} |`);
    }
    out.push('');
  }
  const section = (title, option, render) => {
    const entries = stack.entries.filter(e => e.option === option);
    if (!entries.length) return;
    out.push(`## ${title}`, '');
    for (const e of entries) out.push(...render(e));
  };
  section('Option A: free models on this computer', 'A', e => {
    const licenceText = l => `${l.name} (${l.spdx ?? 'no SPDX id'}), commercial use ${l.commercial ?? 'unclear'}${l.commercial === 'no' && l.offerForCompany === true ? ', shown for company work too as an alternative with that heads-up; the user decides' : ''}${l.condition ? `, ${l.condition}` : ''}${Number.isFinite(l.revenueLimitUsd) ? `, revenue limit USD ${l.revenueLimitUsd}` : ''}${l.credit ? `, credit "${l.credit}"` : ''}${(l.excludesRegions ?? []).length ? `, not offered in ${list(l.excludesRegions)}` : ''}.${l.note ? ` ${l.note}` : ''}`;
    const osNames = { windows: 'Windows', linux: 'Linux', macos: 'macOS' };
    const firstFor = () => {
      const repo = e.python?.code?.repo;
      if (!isText(repo) || !Array.isArray(e.tasks)) return null;
      const sibling = stack.entries.find(other => other.id !== e.id && other.option === 'A' && other.offerAlone === true
        && other.status !== 'held' && other.python?.code?.repo === repo
        && Array.isArray(other.tasks) && other.tasks.some(t => e.tasks.includes(t)));
      return sibling ? String(sibling.label).split(' (')[0] : null;
    };
    const altOnLines = isObject(e.alternativeOn)
      ? Object.keys(e.alternativeOn).map(family => {
        const first = firstFor();
        return first
          ? `On ${osNames[family] ?? family}: shown as another way; ${first} comes first.`
          : `On ${osNames[family] ?? family}: shown as another way.`;
      }) : [];
    const rows = [`### ${e.label} (\`${e.id}\`)`, '',
      `Tasks: ${list(e.tasks)}. Languages: ${list(e.languages ?? ['any'])}. ${Array.isArray(e.makers) ? `Makers: ${list(e.makers)}` : `Maker: ${e.maker}`}${e.makerGated ? ' (gated)' : ''}.${e.mode ? ` Mode: ${e.mode}.` : ''}`,
      `Licence: ${licenceText(e.licence)}`,
      ...(e.licence.modelCard ? [`The [model card](${e.licence.modelCard.url}), read ${e.licence.modelCard.readOn}, links to the licence on main. [Pinned licence](${e.licence.url}). ${e.licence.modelCard.gateNotice}`] : []),
      ...(e.hardwareNote ? [e.hardwareNote] : []),
      ...entryLicences(e).slice(1).map(x => `Licence of ${x.file ? `\`${x.file}\`` : x.repo}: ${licenceText(x.licence)}`),
      ...(e.alternative ? [e.alternative + '.'] : []),
      ...altOnLines,
      ...(e.status === 'held' ? [`Held: ${e.holdReason}`] : []),
      ...(e.runtime === 'comfyui' && e.status !== 'held' ? [`Workflow: ${e.workflow.configuration} [Pinned templates](https://github.com/${e.workflow.repo}/tree/${e.workflow.revision}/templates).${e.minComfyui ? ` Floor: ComfyUI version ${e.minComfyui.slice(2)} or newer (${e.minComfyuiReason}).` : ''} Model sizes are heuristic budgets from [the listing](${e.evidence.source}), read ${e.evidence.readOn}. [Licence](${e.licence.url})${e.licence.readOn ? `, read ${e.licence.readOn}` : ''}.`] : []),
      ...(stack.modality === 'sound' && e.fit === 'comfy-stage' && e.status !== 'held'
        ? e.workflow.templates.map(t => `[${t}](https://github.com/${e.workflow.repo}/blob/${e.workflow.revision}/${t}), SHA-256 \`${e.workflow.sha256[t]}\`, workflow licence ${e.workflow.licence}.`) : []),
      `Evidence: ${e.evidence?.status ?? 'none'}. Pilots: ${(e.pilots ?? []).length ? list(e.pilots.map(p => p.machineClass)) : 'none (unverified)'}.`, '',
      ...(slots
        ? ['| Package | Precision | Slot | Repo | Revision | Path | Bytes | SHA-256 |', '|---|---|---|---|---|---|---|---|']
        : ['| Package | Precision | Repo | Revision | Path | Bytes | SHA-256 |', '|---|---|---|---|---|---|---|'])];
    for (const p of e.packages) {
      for (const f of p.files) {
        rows.push(slots ? `| ${p.id} | ${p.precision} | ${f.slot ?? '-'} | ${f.repo} | ${short(f.revision, 12)} | ${f.path} | ${f.bytes} | ${short(f.sha256, 16)} |`
          : `| ${p.id} | ${p.precision} | ${f.repo} | ${short(f.revision, 12)} | ${f.path} | ${f.bytes} | ${short(f.sha256, 16)} |`);
      }
    }
    rows.push('');
    return rows;
  });
  section('Option B: online services', 'B', e => [`- **${e.label}** (\`${e.id}\`): ${list(e.tasks)}; server ${e.server}; ${e.connectStep ?? 'no connect step recorded'}.${e.costNote ? ` Cost: ${e.costNote}.` : ''}`, '']);
  section('Option C: external Skills', 'C', e => [Array.isArray(e.catalog?.entries)
    ? `- **${e.label}** (\`${e.id}\`): ${list(e.tasks)}; catalog entries ${list(e.catalog.entries.map(id => `\`${id}\``))} in external-skill-catalog entries/${e.catalog.domain}.json, which holds their licence lines and cautions.`
    : `- **${e.label}** (\`${e.id}\`): ${list(e.tasks)}; catalog entry \`${e.catalog?.entry}\` in external-skill-catalog entries/${e.catalog?.domain}.json, which holds its licence line and caution.`, '']);
  section('Option D: bundled helpers', 'D', e => [e.gate
    ? `- **${e.label}** (\`${e.id}\`): ${list(e.tasks)}; offered only on ${e.gate.host} with the page type ${e.gate.pageType}. ${e.cardText}`
    : `- **${e.label}** (\`${e.id}\`): ${list(e.tasks)}; helpers ${list(e.helpers ?? [])}.`, '']);
  if (stack.helpers?.length) {
    const [background, upscale] = renderHelperPicks(stack.helpers);
    const hasComfyCandidates = stack.helpers.some(h => h.lane === 'comfyui' && h.status === 'candidate');
    const hasStableCandidates = stack.helpers.some(h => h.lane === 'stable-diffusion-cpp' && h.status === 'candidate');
    const comfyTasks = stack.helpers.some(h => h.task === 'depth-estimation' && h.lane === 'comfyui' && h.status === 'candidate')
      ? 'upscaling, background removal and depth estimation' : 'upscaling and background removal';
    out.push('## Image helpers', '', background, hasComfyCandidates
      ? hasStableCandidates
        ? `A found ComfyUI is used first (with an update step when below a version floor or unreadable); stable-diffusion.cpp offers SeedVR2 only when ComfyUI is not found and the pinned build and memory fit. ComfyUI picks (${comfyTasks}) depend on the machine sheet; without ComfyUI the BiRefNet pick above stays. See the [helper card](../helpers.md) for fit details and smoke commands.`
        : `ComfyUI picks (${comfyTasks}) depend on the machine sheet. See the [helper card](../helpers.md) for the lookup and install step.`
      : upscale, '');
    for (const h of stack.helpers) {
      const lane = h.lane ? ` ${helperLaneNames[h.lane]} lane.` : '';
      const floor = h.minComfyui ? ` Floor: ComfyUI version ${h.minComfyui.slice(2)} or newer.` : '';
      const licence = helperLicences(h).map(({ scope, licence: l }) =>
        ` Licence${scope ? ` of \`${scope}\`` : ''}: ${l.name}, commercial use ${l.commercial}. ${l.condition}${/[.!?]$/.test(l.condition) ? '' : '.'} [Licence text](${l.url}).${l.needsAcceptance ? ` Needs the user's recorded acceptance (id \`${h.id}\`) before it is used.` : ''}`,
      ).join('');
      const w = h.workflow;
      const workflow = w ? ` Pinned template: [${w.templates[0]}](https://github.com/${w.repo}/blob/${w.revision}/${w.templates[0]}), SHA-256 ${short(w.sha256, 16)}, ${w.licence}, [docs](${w.source}), read ${w.readOn}.` : '';
      out.push(`- **${h.label}** (${h.source}, ${h.revision}, read ${h.readOn}).${lane}${floor}${licence}${workflow}${h.caution ? ` Caution: ${h.caution}.` : ''}${h.status === 'held' ? ` Held: ${h.holdReason}` : ''}${h.pilots?.length ? ` Pilots: ${h.pilots.map(p => `${p.machineClass} (${p.on})`).join(', ')}.` : ''}${h.id ? ` Files: ${h.files.map(f => `\`${f.path}\` (${f.bytes} bytes, SHA-256 ${f.sha256})`).join('; ')}.` : ''}`);
    }
    out.push('');
  }
  if ((stack.notes ?? []).length) out.push('## Notes', '', ...stack.notes.map(n => `- ${n}`), '');
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

async function loadRecordedEncoderBytes(deps, cwd, projectInput, stack) {
  const entry = stack.entries.find(isLtxSdcpp);
  if (!entry?.encoderConversion) return { bytes: null };
  const project = path.resolve(cwd, projectInput);
  if (!isInside(cwd, project)) return { error: 'the project folder must stay inside the current folder' };
  const modelsDir = path.join(project, 'media', 'models', stack.modality);
  const manifestFile = path.join(modelsDir, 'manifest.json');
  let cursor = path.resolve(cwd);
  for (const part of path.relative(cursor, manifestFile).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    try {
      if (deps.lstat(cursor).isSymbolicLink()) return { error: 'the project manifest path is, or sits below, a link; links are not followed' };
    } catch (error) {
      if (error?.code !== 'ENOENT') return { error: 'could not inspect the project manifest path' };
    }
  }
  const text = deps.readText(manifestFile);
  if (text === null || text === undefined) return { bytes: null };
  let manifest;
  try { manifest = parseJson(text); } catch { return { error: 'the video model manifest is not valid JSON' }; }
  if (manifest?.schema !== 'creative-tech-triage-manifest/1' || manifest.modality !== stack.modality) return { error: 'the video model manifest is not a valid video manifest' };
  if (!Array.isArray(manifest.converted)) return { bytes: null };
  const input = entry.packages[0]?.files.find(file => file.slot === entry.encoderConversion.slot);
  if (!input) return { error: 'the LTX encoder conversion input is missing from the stack' };
  const output = fileTarget(modelsDir, entry, { ...input, path: entry.encoderConversion.outputPath });
  const expectedPath = path.relative(modelsDir, output.abs).replace(/\\/g, '/');
  const record = manifest.converted.find(item => item?.path === expectedPath && Number.isSafeInteger(item.bytes) && item.bytes > 0
    && typeof item.sha256 === 'string' && HEX64.test(item.sha256)
    && typeof item.convertedAt === 'string' && Number.isFinite(Date.parse(item.convertedAt)));
  if (!record || !safeRelative(record.path)) return { bytes: null };
  if (!isInside(cwd, output.abs)) return { error: 'the recorded converted encoder path must stay inside the current folder' };
  cursor = path.resolve(cwd);
  for (const part of path.relative(cursor, output.abs).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    try {
      if (deps.lstat(cursor).isSymbolicLink()) return { error: 'the recorded converted encoder path is, or sits below, a link; links are not followed' };
    } catch (error) {
      return error?.code === 'ENOENT' ? { bytes: null } : { error: 'could not inspect the recorded converted encoder path' };
    }
  }
  let stat;
  try { stat = deps.lstat(output.abs); } catch (error) {
    return error?.code === 'ENOENT' ? { bytes: null } : { error: 'could not inspect the recorded converted encoder' };
  }
  if (stat.isSymbolicLink()) return { error: 'the recorded converted encoder is a link; links are not followed' };
  if (!stat.isFile()) return { bytes: null };
  try {
    const actual = await deps.hashFile(output.abs);
    return actual.bytes === record.bytes && String(actual.sha256).toLowerCase() === record.sha256.toLowerCase()
      ? { bytes: record.bytes } : { bytes: null };
  } catch { return { error: 'could not verify the recorded converted encoder' }; }
}

const HELP = `creative-tech-triage: option cards from a system-specs sheet and a stack file.

  node triage.mjs options --sheet <json> --stack <json> --need music,sfx [--language en] [--use personal|company]
                          [--region-eu-uk-kr yes|no] [--region-us yes|no] [--realism yes|no] [--editable yes|no] [--acted yes|no] [--connected elevenlabs,...]
                          [--service "<name>=<need>[,<need>...]"] (repeatable: a connected service the stack does not list)
                          [--addendum <file>] [--catalog <dir>] [--project <dir>] [--json] [--out <file>]
                          [--comfyui-patch <pull request number>[,...]] (a ComfyUI development build that includes it)
                          [--host claude --page-types "3D Builds"] (only after the account's type list showed it; default: not available)
                          [--balance <entryId>=<amount> <unit>] (repeatable, stdout only)
  node triage.mjs balance --entry <entryId> [--stack <json>]
  node triage.mjs page <stack.json> [--check]
  node triage.mjs helpers <stack.json> [--sheet <json>] [--allow-comfyui-install] [--project <dir>]
  node triage.mjs help

Needs, per modality: ${Object.entries(NEEDS_BY_MODALITY).map(([m, n]) => `${m}: ${n.join(', ')}`).join('; ')}. Without an answer: --use company, --region-eu-uk-kr yes, --region-us unknown, --realism no (3D uses the 3d-realistic need), --editable no (music only), --acted no (speech only).
Exit codes: 0 done, 1 an input could not be used or page --check differs, 2 a usage error or a refused --out.
`;

const usage = message => ({ code: 2, out: '', err: `${message}\n\n${HELP}` });
const refuse = message => ({ code: 2, out: '', err: `${message}\n` });
const fail = message => ({ code: 1, out: '', err: `${message}\n` });
const YES_NO = ['yes', 'no'];

/** `--service "<name>=<need>[,<need>...]"`: connected services that the stack does not list. */
function parseServices(values, stack) {
  const services = [];
  const seen = new Set();
  const key = text => String(text).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  const allowed = NEEDS_BY_MODALITY[stack.modality] ?? NEEDS;
  for (const value of values) {
    const at = value.indexOf('=');
    const name = value.slice(0, Math.max(at, 0)).trimEnd();
    const needs = at < 0 ? [] : unique(splitList(value.slice(at + 1)));
    if (!needs.length) return { error: '--service needs "<name>=<need>[,<need>...]"' };
    if (!SERVICE_NAME.test(name)) return { error: '--service: a name is 1 to 40 letters, digits, spaces and . & + -, starting with a letter or digit' };
    const unknown = needs.filter(n => !allowed.includes(n));
    if (unknown.length) return { error: `--service: unknown need: ${unknown.map(cleanLabel).join(', ')}; use ${allowed.join(', ')}` };
    const known = stack.entries.find(e => e.option === 'B' && [e.server, bare(e.label)].some(k => key(k) === key(name)));
    if (known) return { error: `--service: the stack lists ${bare(known.label)}: use --connected ${known.server}` };
    const same = name.toLowerCase().replace(/ +/g, ' ');
    if (seen.has(same)) return { error: '--service: give each name once' };
    seen.add(same);
    services.push({ name, needs });
  }
  return { services };
}

/** Run the command line against `deps`; returns `{ code, out, err }` and prints nothing itself. */
export async function runCli(argv, deps) {
  const [command, ...rest] = argv;
  if (command === undefined) return usage('missing command');
  if (['help', '--help', '-h'].includes(command)) return { code: 0, out: HELP, err: '' };
  if (command === 'page') return runPage(rest, deps);
  if (command === 'balance') return runBalance(rest, deps);
  if (command === 'helpers') {
    const parsed = parseArgv(rest, { sheet: 'value', project: 'value', 'allow-comfyui-install': 'bool' });
    if (parsed.error) return usage(parsed.error);
    if (parsed.positionals.length !== 1) return usage('helpers needs one stack file');
    const loaded = loadStack(deps, path.resolve(deps.cwd(), parsed.positionals[0]));
    if (loaded.error) return fail(loaded.error);
    const specs = parsed.opts.sheet ? loadSheet(deps, path.resolve(deps.cwd(), parsed.opts.sheet)) : {};
    if (specs.error) return fail(specs.error);
    // The recorded acceptances and use answer: read from media/project.json without failing when triage.<modality> is absent.
    let record = null;
    let triage = null;
    if (parsed.opts.project !== undefined) {
      const project = projectPath(deps, parsed.opts.project);
      if (project.error) return refuse(project.error);
      ({ record, triage } = readTriageRecord(deps, project.abs, loaded.stack.modality));
    }
    const picks = renderHelperPicks(loaded.stack.helpers ?? [], specs.sheet, parsed.opts['allow-comfyui-install'], loaded.stack.runtimes, record, triage);
    return { code: 0, out: picks.join('\n') + '\n', err: '' };
  }
  if (command !== 'options') return usage(`unknown command "${cleanLabel(command)}"`);

  const parsed = parseArgv(rest, {
    sheet: 'value', stack: 'value', need: 'value', language: 'value', use: 'value', 'region-eu-uk-kr': 'value', 'region-us': 'value',
    realism: 'value', editable: 'value', acted: 'value', connected: 'value', service: 'list', balance: 'pair', addendum: 'value', catalog: 'value', project: 'value', json: 'bool', out: 'value',
    'comfyui-patch': 'value', host: 'value', 'page-types': 'value',
  });
  if (parsed.error) return usage(parsed.error);
  const { opts } = parsed;
  if (parsed.positionals.length) return usage('unexpected argument');
  if (!opts.sheet || !opts.stack || !opts.need) return usage('--sheet, --stack and --need are required');
  const needs = unique(splitList(opts.need));
  const unknown = needs.filter(n => !NEEDS.includes(n));
  if (!needs.length || unknown.length) return usage(`unknown need: ${unknown.map(cleanLabel).join(', ') || '(none given)'}; use ${NEEDS.join(', ')}`);
  const use = opts.use ?? 'company';
  if (!['personal', 'company'].includes(use)) return usage('--use must be personal or company');
  const regionEuUkKr = opts['region-eu-uk-kr'] ?? 'yes';
  const regionUs = opts['region-us'] ?? 'unknown';
  const comfyuiPatches = parseComfyuiPatches(opts['comfyui-patch']);
  if (comfyuiPatches.error) return usage(comfyuiPatches.error);
  if (!YES_NO.includes(regionEuUkKr)) return usage('--region-eu-uk-kr must be yes or no');
  if (opts['region-us'] !== undefined && !YES_NO.includes(regionUs)) return usage('--region-us must be yes or no');

  let plan = null;
  if (opts.out !== undefined) {
    if (opts.balance) return refuse('a live balance is shown only in the question: omit --out');
    plan = planWrite(deps, opts.out, OPTIONS_SCHEMA);
    if (plan.error) return refuse(plan.error);
  }
  const cwd = deps.cwd();
  const sheet = loadSheet(deps, path.resolve(cwd, opts.sheet));
  if (sheet.error) return fail(sheet.error);
  let activeSheet = sheet.sheet;
  let overlaid = [];
  if (opts.addendum !== undefined) {
    const merged = loadAndOverlayAddendum(deps, activeSheet, opts.addendum);
    if (merged.error) return refuse(merged.error);
    activeSheet = merged.sheet;
    overlaid = merged.overlaid;
  }
  const stack = loadStack(deps, path.resolve(cwd, opts.stack));
  if (stack.error) return fail(stack.error);
  const { realism } = opts;
  if (realism !== undefined && stack.stack.modality === '3d') return usage(REALISM_3D_ERROR);
  if (realism !== undefined && !YES_NO.includes(realism)) return usage('--realism must be yes or no');
  const { editable } = opts;
  if (editable !== undefined && !YES_NO.includes(editable)) return usage('--editable must be yes or no');
  if (editable !== undefined && !needs.some(n => MUSIC_NEEDS.includes(n))) return usage(EDITABLE_NEED_ERROR);
  const { acted } = opts;
  if (acted !== undefined && !YES_NO.includes(acted)) return usage('--acted must be yes or no');
  if (acted !== undefined && !needs.includes('speech')) return usage(ACTED_NEED_ERROR);
  const recorded = opts.project === undefined ? { bytes: null }
    : await loadRecordedEncoderBytes(deps, cwd, opts.project, stack.stack);
  if (recorded.error) return refuse(recorded.error);
  const connected = splitList(opts.connected);
  const extra = parseServices(opts.service ?? [], stack.stack);
  if (extra.error) return usage(extra.error);
  const balances = new Map();
  for (const [assignment, unit] of opts.balance ?? []) {
    const parts = /^([^=]+)=(-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?)$/.exec(assignment);
    const service = parts && stack.stack.entries.find(e => e.id === parts[1] && e.option === 'B');
    if (!service || !/^[\p{L}]+(?:[ -][\p{L}]+)*$/u.test(unit)) return usage('--balance needs an option B entryId=<amount> and a unit');
    const amount = Number(parts[2].replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount < 0 || parts[2].startsWith('-')) return usage('--balance amount must be a finite non-negative number');
    if (balances.has(service.id)) return usage('give one balance per service');
    balances.set(service.id, `${parts[2]} ${unit}`);
  }
  const allowed = NEEDS_BY_MODALITY[stack.stack.modality];
  const foreign = allowed ? needs.filter(n => !allowed.includes(n)) : [];
  if (foreign.length) return usage(`not ${/^[aeiou]/i.test(stack.stack.modality) ? 'an' : 'a'} ${stack.stack.modality} need: ${foreign.map(cleanLabel).join(', ')}; use ${allowed.join(', ')}`);

  const result = buildOptions({
    sheet: activeSheet, stack: stack.stack, needs, language: opts.language ?? null, use, regionEuUkKr, regionUs, realism, editable, acted,
    connected, services: extra.services, balances, today: deps.now?.(), overlaid, recordedEncoderBytes: recorded.bytes, comfyuiPatches: comfyuiPatches.patches,
    host: opts.host ?? null, pageTypes: splitList(opts['page-types']),
    catalog: loadCatalog(deps, opts.catalog !== undefined ? path.resolve(cwd, opts.catalog) : DEFAULT_CATALOG, stack.stack.modality),
  });
  const text = opts.json ? `${JSON.stringify(result, null, 2)}\n` : renderOptions(result);
  if (plan) {
    try { writeAtomic(deps, plan.file, text); } catch (error) { return fail(`could not write the output (${error?.code ?? 'error'})`); }
    return { code: 0, out: `options written: ${plan.rel}\n`, err: '' };
  }
  return { code: 0, out: text, err: '' };
}

async function runBalance(rest, deps) {
  const { opts, positionals, error } = parseArgv(rest, { entry: 'value', stack: 'value' });
  if (error || positionals.length || !opts.entry) return usage('balance needs --entry <entryId> and optionally --stack <json>');
  const files = opts.stack ? [path.resolve(deps.cwd(), opts.stack)] : Object.keys(NEEDS_BY_MODALITY).map(m => path.join(STACK_DIR, m + '.json'));
  const readers = [];
  for (const file of files) {
    const loaded = loadStack(deps, file);
    if (loaded.error) return fail(loaded.error);
    readers.push(...loaded.stack.entries.filter(e => e.option === 'B' && e.balance));
  }
  const entry = readers.find(e => e.id === opts.entry);
  if (!entry) return refuse(`Entries with a balance reader: ${readers.map(e => e.id).join(', ') || 'none'}`);
  const { method, url, keyHeader, keyEnv, fields } = entry.balance;
  const profile = BALANCE_PROFILES[entry.server];
  const key = deps.env[keyEnv];
  if (!key) return fail(`the balance could not be read: ${keyEnv} is missing`);
  const visibleKey = typeof key === 'string' ? /^[\x21-\x7e]+$/.exec(key) : null;
  if (!visibleKey || visibleKey[0] !== key) return fail('the balance could not be read: API key contains unsupported characters');
  const unread = () => fail('the balance could not be read');
  try {
    const response = await deps.fetch(url, { method, headers: { [keyHeader]: key }, redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (!response.ok) return unread();
    const data = await response.json();
    const used = data?.[fields.used];
    const limit = data?.[fields.limit];
    if (![used, limit].every(n => Number.isSafeInteger(n) && n >= 0)) return unread();
    const reset = data[fields.reset];
    if (reset != null && (!Number.isSafeInteger(reset) || reset < 0)) return unread();
    const date = reset == null ? '' : `, resets ${new Date(reset * 1000).toISOString().slice(0, 10)}`;
    const remaining = used > limit ? `${used - limit} ${profile.unit} over the limit` : `${limit - used} ${profile.unit} left`;
    return { code: 0, out: `${entry.label}: ${remaining}${date}\n`, err: '' };
  } catch {
    // Transport and parser messages may quote request headers or provider response bodies.
    return unread();
  }
}

async function runPage(rest, deps) {
  const parsed = parseArgv(rest, { check: 'bool' });
  if (parsed.error) return usage(parsed.error);
  if (parsed.positionals.length !== 1) return usage('page needs one stack file');
  const cwd = deps.cwd();
  const stackFile = path.resolve(cwd, parsed.positionals[0]);
  const stack = loadStack(deps, stackFile);
  if (stack.error) return fail(stack.error);
  const pageFile = stackFile.replace(/\.json$/i, '') + '.md';
  const text = renderStackPage(stack.stack);
  const existing = deps.readText(pageFile);
  if (parsed.opts.check) {
    const same = existing !== null && existing !== undefined && existing.replace(/\r\n/g, '\n') === text;
    return same ? { code: 0, out: `page is current: ${shown(cwd, pageFile)}\n`, err: '' }
      : { code: 1, out: '', err: `page differs from the stack: run node triage.mjs page ${shown(cwd, stackFile)}\n` };
  }
  const plan = planWrite(deps, pageFile, GENERATED_MARK, 'page');
  if (plan.error) return refuse(plan.error);
  try { writeAtomic(deps, plan.file, text); } catch (error) { return fail(`could not write the page (${error?.code ?? 'error'})`); }
  return { code: 0, out: `page written: ${plan.rel}\n`, err: '' };
}

runMain(import.meta.url, runCli);
