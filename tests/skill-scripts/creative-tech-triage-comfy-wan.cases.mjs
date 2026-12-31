// Wan 2.2 TI2V-5B ComfyUI 8 GB video entry (maker size) and same-model ordering rules.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildOptions, renderOptions, renderStackPage, runCli } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { runCli as fetchStack } from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { COMFY_INSTALL_STEP, comfyInstallText, deriveMachine, validateStack } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { pickVideo } from '../../registry/skills/creative-tech-triage/scripts/fit-video.mjs';
import { fitTable } from '../../registry/skills/creative-tech-triage/scripts/hf-fit.mjs';
import { listing, makeDeps, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const video = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/video.json', import.meta.url));
const comfyId = 'video.a.wan22-ti2v-5b.comfy';
const sdId = 'video.a.wan22-ti2v-5b';
const a14bT2vId = 'video.a.wan22-t2v-a14b';
const ltxId = 'video.a.ltx25.int8-comfy';
const needs = ['text-to-video', 'image-to-video'];
const found = { status: 'found', via: 'folder', version: null };
const foundFloor = { status: 'found', via: 'folder', version: '0.3.45' };

const findComfy = stack => stack.entries.find(e => e.id === comfyId);

function withoutComfyWan(stack) {
  const copy = structuredClone(stack);
  copy.entries = copy.entries.filter(e => e.id !== comfyId);
  return copy;
}

test('A. 8 GiB NVIDIA, 32 GiB RAM, ComfyUI found: picks Wan 2.2 TI2V-5B in ComfyUI at maker size with sd.cpp alternative', () => {
  const stack = readJson(video);
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.memoryGiB = 32;
  sheet.comfyui = found;

  const result = buildOptions({ sheet, stack, needs });
  const card = result.options[0];
  assert.equal(card.letter, 'A');
  assert.deepEqual(card.picks.map(p => p.entry), [comfyId, comfyId]);
  assert.deepEqual(card.picks.map(p => p.need), needs);
  for (const pick of card.picks) {
    assert.equal(pick.clip, '1280×704, about 5 s');
    assert.equal(pick.frames, 121);
    assert.equal(pick.fps, 24);
    assert.equal(pick.verdict, 'fits-offload');
  }
  assert.match(card.description, /not yet tested by us/);
  const defaultPart = card.description.split('Slower option with stable-diffusion.cpp')[0];
  assert.equal(defaultPart.includes('smaller than the sizes the maker'), false);

  assert.ok(Array.isArray(card.alternatives));
  const alt = card.alternatives.find(a => a.label === 'Slower option with stable-diffusion.cpp' && a.route === 'stable-diffusion-cpp');
  assert.ok(alt, 'expected Slower option with stable-diffusion.cpp alternative');
  assert.deepEqual(alt.picks.map(p => p.entry), [sdId, sdId]);
  assert.ok(alt.picks.every(p => p.clip === '832×480, about 2 s' && p.makerSize === false));

  // When ComfyUI meets >=0.3.45, option A is immediately available with no update step.
  const floorSheet = readJson(sheetPath('nvidia-8'));
  floorSheet.memoryGiB = 32;
  floorSheet.comfyui = foundFloor;
  const floorCard = buildOptions({ sheet: floorSheet, stack, needs }).options[0];
  assert.equal(floorCard.available, true);
  assert.equal(floorCard.needsStep, null);
});

test('B. 8 GiB NVIDIA, 32 GiB RAM, ComfyUI NOT found, Windows x64: offers ComfyUI with install step and no-install sd.cpp alternative', () => {
  const stack = readJson(video);
  const sheet = readJson(sheetPath('nvidia-8'));
  const expectedStep = comfyInstallText(deriveMachine(sheet));
  assert.equal(expectedStep, `${COMFY_INSTALL_STEP} On Windows the Desktop build is that release.`);

  const result = buildOptions({ sheet, stack, needs });
  const card = result.options[0];
  assert.deepEqual(card.picks.map(p => p.entry), [comfyId, comfyId]);
  assert.equal(card.available, false);
  assert.equal(card.needsStep, expectedStep);
  assert.ok(card.description.includes(expectedStep));

  assert.ok(Array.isArray(card.alternatives));
  const alt = card.alternatives.find(a => a.label === 'Route without an install: stable-diffusion.cpp' && a.route === 'stable-diffusion-cpp');
  assert.ok(alt, 'expected Route without an install: stable-diffusion.cpp alternative');
  assert.deepEqual(alt.picks.map(p => p.entry), [sdId, sdId]);
  assert.ok(alt.picks.every(p => p.clip === '832×480, about 2 s'));
  assert.ok(result.askRoute);
  assert.ok(result.askRoute.options.some(o => o.label === 'Route without an install: stable-diffusion.cpp'));
});

test('C & K. 8 GiB NVIDIA, 16 GiB RAM (found or not): ComfyUI 5B exceeds RAM, keeps sd.cpp 832x480 with below-maker sentence once and no install step', () => {
  const stack = readJson(video);
  for (const comfyState of [{ status: 'not found', via: null, version: null }, foundFloor]) {
    const sheet = readJson(sheetPath('nvidia-8'));
    sheet.memoryGiB = 16;
    sheet.comfyui = comfyState;

    const fit = fitTable(sheet, stack).entries.find(e => e.id === comfyId).packages[0];
    assert.equal(fit.verdict, 'no-fit');
    assert.equal(fit.reason, 'memory');

    const result = buildOptions({ sheet, stack, needs });
    const card = result.options[0];
    assert.deepEqual(card.picks.map(p => p.entry), [sdId, sdId]);
    assert.ok(card.picks.every(p => p.clip === '832×480, about 2 s' && p.frames === 49 && p.makerSize === false));
    assert.equal(card.needsStep, null);
    assert.equal(card.available, true);

    const sentence = 'the clip size 832×480 is smaller than the sizes the maker of Wan 2.2 TI2V-5B supports';
    const occurrences = card.description.split(sentence).length - 1;
    assert.equal(occurrences, 1, `expected below-maker sentence once, got ${occurrences}`);
  }
});

test('D. 12 GiB NVIDIA, ComfyUI NOT found: unchanged from today (sd.cpp 5B Q6_K at 1280x704, no install step)', () => {
  const stack = readJson(video);
  const sheet = readJson(sheetPath('nvidia-12'));
  const without = withoutComfyWan(stack);

  const actual = buildOptions({ sheet, stack, needs });
  const expected = buildOptions({ sheet, stack: without, needs });
  assert.deepEqual(actual, expected);

  const card = actual.options[0];
  assert.deepEqual(card.picks.map(p => [p.entry, p.precision, p.clip]), [
    [sdId, 'q6_k', '1280×704, about 5 s'],
    [sdId, 'q6_k', '1280×704, about 5 s'],
  ]);
  assert.equal(card.needsStep, null);
  assert.equal(card.available, true);
  assert.equal(card.picks.some(p => p.entry === comfyId), false);
});

test('E. 12 GiB NVIDIA, ComfyUI found: ComfyUI 5B is default and sd.cpp 5B is alternative', () => {
  const stack = readJson(video);
  const sheet = readJson(sheetPath('nvidia-12'));
  sheet.comfyui = foundFloor;

  const result = buildOptions({ sheet, stack, needs });
  const card = result.options[0];
  assert.deepEqual(card.picks.map(p => p.entry), [comfyId, comfyId]);
  assert.equal(card.available, true);
  assert.equal(card.needsStep, null);
  const alt = card.alternatives?.find(a => a.label === 'Slower option with stable-diffusion.cpp' && a.route === 'stable-diffusion-cpp');
  assert.ok(alt, 'expected Slower option with stable-diffusion.cpp alternative');
  assert.deepEqual(alt.picks.map(p => p.entry), [sdId, sdId]);
});

test('F. 24 GiB NVIDIA, ComfyUI found: text-to-video stays on Wan 2.2 A14B T2V (same-model rule)', () => {
  const stack = readJson(video);
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.comfyui = foundFloor;

  const t2vOnly = buildOptions({ sheet, stack, needs: ['text-to-video'] });
  assert.deepEqual(t2vOnly.options[0].picks.map(p => p.entry), [a14bT2vId]);
  assert.equal(t2vOnly.options[0].picks.some(p => p.entry === comfyId), false);

  const both = buildOptions({ sheet, stack, needs });
  assert.equal(both.options[0].picks.find(p => p.need === 'text-to-video')?.entry, a14bT2vId);
  assert.equal(both.options[0].picks.some(p => p.entry === comfyId), false);
});

test('G. AMD 8 GiB, Apple silicon, CPU-only: ComfyUI 5B is never picked and outputs match stack without it', () => {
  const stack = readJson(video);
  const without = withoutComfyWan(stack);
  const entry = findComfy(stack);
  const runtime = stack.runtimes.find(r => r.id === entry.runtime);

  for (const [sheetName, expectedReason] of [
    ['amd-8', 'requires NVIDIA CUDA'],
    ['apple-silicon-16', 'requires NVIDIA CUDA'],
    ['cpu-only-16', 'too-slow'],
  ]) {
    for (const comfyState of [null, foundFloor]) {
      const sheet = readJson(sheetPath(sheetName));
      if (comfyState) sheet.comfyui = comfyState;
      const fit = pickVideo(deriveMachine(sheet), runtime, entry);
      assert.equal(fit.verdict, 'no-fit');
      assert.equal(fit.reason, expectedReason);

      const actual = buildOptions({ sheet, stack, needs });
      const expected = buildOptions({ sheet, stack: without, needs });
      assert.deepEqual(actual, expected, `${sheetName} comfy=${Boolean(comfyState)}`);
      assert.equal(renderOptions(actual), renderOptions(expected), `${sheetName} render`);
    }
  }
});

test('H. Below 8 GiB VRAM: ComfyUI 5B gives no-fit with reason memory', () => {
  const stack = readJson(video);
  const entry = findComfy(stack);
  const runtime = stack.runtimes.find(r => r.id === entry.runtime);
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.gpus[0].vramGiB = 6;
  sheet.memoryGiB = 32;
  sheet.comfyui = foundFloor;

  const fit = pickVideo(deriveMachine(sheet), runtime, entry);
  assert.equal(fit.verdict, 'no-fit');
  assert.equal(fit.reason, 'memory');
});

test('I. Validation accepts shipped video.json and rejects invalid mutations of the ComfyUI Wan entry', () => {
  const shipped = readJson(video);
  assert.deepEqual(validateStack(shipped), []);

  const entry = findComfy(shipped);
  assert.ok(entry, 'expected video.a.wan22-ti2v-5b.comfy in video.json');
  assert.equal(entry.fit, 'comfy-offload');
  assert.equal(entry.sameModelAs, sdId);
  assert.equal(entry.installWhen, 'below-maker-size');

  const expectRejected = (mutate, pattern) => {
    const mutated = readJson(video);
    mutate(findComfy(mutated), mutated);
    const errs = validateStack(mutated);
    assert.ok(errs.length > 0, `expected validation errors matching ${pattern}`);
    if (pattern) assert.match(errs.join('\n'), pattern);
  };

  expectRejected(e => { e.packages[0].files[0].repo = 'untrusted-owner/Wan-2.2'; }, /owner|allowed|repository/i);
  expectRejected(e => { e.packages[0].files[0].revision = 'main'; }, /40/);
  expectRejected(e => { e.packages[0].files[0].path = 'split_files/diffusion_models/wan2.2.ckpt'; }, /safetensors|D26|pickle/i);
  expectRejected(e => { e.packages[0].files = e.packages[0].files.filter(f => f.slot !== 'diffusion_model'); }, /diffusion_model/);
  expectRejected(e => { e.packages[0].files = e.packages[0].files.filter(f => f.slot !== 'text_encoder'); }, /text_encoder/);
  expectRejected(e => { e.packages[0].files = e.packages[0].files.filter(f => f.slot !== 'vae'); }, /vae/);
  expectRejected(e => { delete e.fitHeuristic.minimumSource; }, /minimumSource|sourced|https/i);
  expectRejected(e => { e.workflow.customNodes = [{ owner: 'Example', name: 'Pack', revision: 'a'.repeat(40), licence: 'MIT' }]; }, /customNodes|empty/i);
  expectRejected(e => { e.sameModelAs = 'video.a.missing'; }, /sameModelAs/);
  expectRejected(e => { e.installWhen = 'always'; }, /installWhen/);
});

test('J. video-with-audio (LTX) and fetch-stack dry-run work for Wan 2.2 TI2V-5B in ComfyUI', async t => {
  const stack = readJson(video);
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.memoryGiB = 45;
  sheet.comfyui = foundFloor;
  const ltxRes = buildOptions({ sheet, stack, needs: ['video-with-audio'] });
  assert.deepEqual(ltxRes.options[0].picks.map(p => p.entry), [ltxId]);

  const cwd = useDir(t);
  const nv8 = readJson(sheetPath('nvidia-8'));
  nv8.memoryGiB = 32;
  nv8.comfyui = foundFloor;
  const nv8Path = writeJson(cwd, 'nv8.json', nv8);

  const cliOut = await runCli(['options', '--sheet', nv8Path, '--stack', video, '--need', 'text-to-video,image-to-video', '--json'], makeDeps(cwd).deps);
  assert.equal(cliOut.code, 0, cliOut.err);
  const parsed = JSON.parse(cliOut.out);
  assert.deepEqual(parsed.options[0].picks.map(p => p.entry), [comfyId, comfyId]);

  // fetch-stack --dry-run succeeds when recorded with the ComfyUI Wan licence and sheet
  const entry = findComfy(stack);
  writeJson(cwd, 'proj/media/project.json', {
    triage: {
      video: {
        pick: 'A',
        answeredBy: 'user',
        use: 'company',
        largeDownloadApproved: true,
        needs: ['text-to-video', 'image-to-video'],
        route: 'comfyui',
        licenceAccepted: [{ entry: comfyId, licence: entry.licence.name, on: '2026-12-03' }],
      },
    },
  });
  const before = listing(cwd);
  const { deps, calls } = makeDeps(cwd);
  const fetchRes = await fetchStack(['--project', 'proj', '--entry', comfyId, '--stack', video, '--sheet', nv8Path, '--dry-run'], deps);
  assert.equal(fetchRes.code, 0, fetchRes.err);
  assert.match(fetchRes.out, /Comfy-Org\/Wan-2\.2/);
  assert.match(fetchRes.out, /umt5_xxl_fp8_e4m3fn_scaled\.safetensors/);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
  assert.deepEqual(listing(cwd), before);

  // The generated page lists the entry with its version floor.
  const page = renderStackPage(stack);
  assert.match(page, /Wan 2\.2 TI2V-5B in ComfyUI/);
  assert.match(page, /Floor: ComfyUI version 0\.3\.45 or newer/);
});

test('L. the ComfyUI route is marked for footage on 8 and 12 GiB (maintainer ruling): option A is recommended although the entry is untested', () => {
  const stack = readJson(video);
  const cases = [['nvidia-8', null], ['nvidia-8', found], ['nvidia-12', found]];
  for (const [name, comfyui] of cases) {
    const sheet = readJson(sheetPath(name));
    if (comfyui) sheet.comfyui = comfyui;
    const coded = buildOptions({ sheet, stack, needs });
    assert.equal(coded.options.find(o => o.recommended).letter, 'D');
    const result = buildOptions({ sheet, stack, needs, realism: 'yes' });
    const a = result.options.find(o => o.letter === 'A');
    assert.ok(a.picks.every(p => p.entry === comfyId), `${name} ${comfyui ? 'found' : 'absent'}: the ComfyUI entry is the default way`);
    assert.equal(a.recommended, true, `${name} ${comfyui ? 'found' : 'absent'}: option A carries the mark`);
    assert.deepEqual(result.options.filter(o => o.recommended).map(o => o.letter), ['A']);
    assert.match(a.description, /not yet tested by us/);
  }
});

test('L2. the untested mark rule stays for other entries: markedWhileUntested needs untested and a fit note', () => {
  const stack = readJson(video);
  const e = findComfy(stack);
  assert.equal(e.markedWhileUntested, true);
  const without = structuredClone(stack);
  delete findComfy(without).untested;
  assert.match(validateStack(without).join(), /markedWhileUntested requires untested: true and a fitNote/);
  const wrong = structuredClone(stack);
  findComfy(wrong).markedWhileUntested = 'yes';
  assert.match(validateStack(wrong).join(), /markedWhileUntested must be true when present/);
  const noMark = structuredClone(stack);
  delete findComfy(noMark).markedWhileUntested;
  const sheet = readJson(sheetPath('nvidia-8'));
  assert.equal(buildOptions({ sheet, stack: noMark, needs, realism: 'yes' }).options[0].recommended, false, 'an untested pick needing installation qualifies for neither the full-fit nor the available-A mark');
});

test('M. a pick note shared by both needs is printed once', () => {
  const stack = readJson(video);
  const sheet = readJson(sheetPath('nvidia-8'));
  const a = buildOptions({ sheet, stack, needs }).options[0];
  const heuristic = a.notes.filter(n => /NVIDIA fit and download budget are heuristics/.test(n));
  assert.equal(heuristic.length, 1, heuristic.join(' | '));
});

// ------------------------------------------------------------------ Codex review of 9f52ce9e (medium 1, 3, 4; low 1 to 4)

test('R-M4. at or above the 16 GiB recommendation the system memory rule still applies (the three files are 16.90 GiB)', () => {
  const stack = readJson(video);
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.memoryGiB = 16;
  sheet.comfyui = foundFloor;
  const fit = pickVideo(deriveMachine(sheet), stack.runtimes.find(r => r.id === 'comfyui'), findComfy(stack));
  assert.equal(fit.verdict, 'no-fit');
  assert.equal(fit.reason, 'memory');
  const a = buildOptions({ sheet, stack, needs: ['text-to-video'] }).options[0];
  assert.deepEqual(a.picks.map(p => p.entry), [sdId], 'stable-diffusion.cpp keeps the 5B');
  sheet.memoryGiB = 24;
  assert.equal(buildOptions({ sheet, stack, needs: ['text-to-video'] }).options[0].picks[0].entry, comfyId, '24 GiB of system memory holds 22.59 GiB');
});

test('R-M3. every ComfyUI pick is checked against its version floor, whatever the order of the needs', () => {
  const stack = readJson(video);
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.memoryGiB = 45;
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.3.44' };
  for (const order of [['video-with-audio', 'text-to-video'], ['text-to-video', 'video-with-audio']]) {
    const a = buildOptions({ sheet, stack, needs: order }).options[0];
    assert.deepEqual([...new Set(a.picks.map(p => p.entry))].sort(), [ltxId, comfyId].sort(), order.join());
    assert.match(String(a.needsStep), /^update ComfyUI \(found version 0\.3\.44\)/, order.join());
  }
});

test('R-M1. the same-model comparison does not charge the disk of a need the ComfyUI entry does not serve', () => {
  const stack = readJson(video);
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.comfyui = foundFloor;
  sheet.freeDiskGiB = 75;
  const a = buildOptions({ sheet, stack, needs: ['text-to-video', 'video-with-audio'] }).options[0];
  const t2v = a.picks.find(p => p.need === 'text-to-video');
  assert.equal(t2v.entry, a14bT2vId, 'the A14B stays the default for text to video');
  assert.equal(a.picks.find(p => p.need === 'video-with-audio').entry, ltxId);
});

test('R-L2. a text_encoder slot is a ComfyUI slot: a stable-diffusion.cpp package that carries one is refused', () => {
  const stack = readJson(video);
  const sd = stack.entries.find(e => e.id === sdId);
  sd.packages[0].files.push({ ...findComfy(stack).packages[0].files.find(f => f.slot === 'text_encoder') });
  assert.match(validateStack(stack).join(), /text_encoder slot is for ComfyUI entries only/);
});

test('R-L3. the comfy-offload package precision must be a ranked precision, never int8-convrot', () => {
  const stack = readJson(video);
  findComfy(stack).packages[0].precision = 'int8-convrot';
  assert.match(validateStack(stack).join(), /comfy-offload package precision must be f16, bf16 or a GGUF rank/);
});

test('R-L4. the workflow names its repository and template, and every file repository is owner/name', () => {
  const noRepo = readJson(video);
  delete findComfy(noRepo).workflow.repo;
  assert.match(validateStack(noRepo).join(), /requires a pinned workflow revision/);
  const noTemplates = readJson(video);
  findComfy(noTemplates).workflow.templates = [];
  assert.match(validateStack(noTemplates).join(), /requires a pinned workflow revision/);
  const bare = readJson(video);
  findComfy(bare).packages[0].files[0].repo = 'Comfy-Org';
  assert.match(validateStack(bare).join(), /D23: the repository Comfy-Org .*not from the maker or an allowed source/);
});

test('R-L1. an old record with no route: a sheetless fetch of the 5B or Wan 2.1 asks for --sheet; the A14B is still accepted', async t => {
  const stack = readJson(video);
  const lic = id => ({ entry: id, licence: stack.entries.find(e => e.id === id).licence.name, on: '2026-11-30' });
  const cwd = useDir(t);
  writeJson(cwd, 'proj/media/project.json', {
    triage: { video: { pick: 'A', answeredBy: 'user', use: 'company', largeDownloadApproved: true, licenceAccepted: [sdId, 'video.a.wan21-t2v-1.3b', a14bT2vId].map(lic) } },
  });
  for (const id of [sdId, 'video.a.wan21-t2v-1.3b']) {
    const r = await fetchStack(['--project', 'proj', '--entry', id, '--stack', video, '--dry-run'], makeDeps(cwd).deps);
    assert.notEqual(r.code, 0, id);
    assert.match(r.err, /needs --sheet to check which way this computer uses/, id);
  }
  const ok = await fetchStack(['--project', 'proj', '--entry', a14bT2vId, '--stack', video, '--dry-run'], makeDeps(cwd).deps);
  assert.equal(ok.code, 0, ok.err);
});

test('N. the 8 GB entry decodes with the core VAEDecodeTiled node, stays untested and keeps its mark (Plan 053 capped runs)', () => {
  const entry = findComfy(readJson(video));
  const prose = fs.readFileSync(fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/video.md', import.meta.url)), 'utf8');
  const section = prose.split('## Wan 2.2 TI2V-5B in ComfyUI')[1].split('\n## ')[0];
  const proseInstruction = section.split('\n').find(line => line.includes('VAEDecodeTiled'));
  assert.ok(proseInstruction, 'expected the decode instruction in references/video.md');
  // In the capped runs, the template's untiled VAEDecode broke the runner mark (7.0 GiB above idle); the tiled node kept within it.
  for (const instruction of [entry.workflow.configuration, proseInstruction]) {
    assert.match(instruction, /VAEDecodeTiled/);
    assert.match(instruction, /in place of the template's `?VAEDecode`?/);
    for (const setting of [/tile_size 512\b/, /overlap 64\b/, /temporal_size 64\b/, /temporal_overlap 8\b/]) assert.match(instruction, setting);
    // The stand-in cap and the control flag are never something the user is told to run.
    assert.equal(/--vram-headroom|--disable-pinned-memory/.test(instruction), false, instruction);
  }
  assert.match(entry.fitNote, /VAEDecodeTiled/);
  assert.equal(/--vram-headroom|--disable-pinned-memory/.test(entry.fitNote), false);
  assert.deepEqual(entry.workflow.customNodes, []);
  assert.equal(entry.untested, true);
  assert.equal(entry.markedWhileUntested, true);
  assert.deepEqual(entry.pilots, []);
  assert.match(entry.fitNote, /^Not yet tested by us on a real 8 GB card/);
  assert.match(entry.fitNote, /measured on a 16 GB card held to an 8 GB budget, not run on a real 8 GB card/);
});
