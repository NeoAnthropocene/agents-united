// The widened comfy-offload fit (MiniMax H3 shape): optional audio_vae and lora files, int8-convrot, the 17n+5 frame rule.
// Cases H1 to H9 use a synthetic entry built from the shipped Wan entry. Cases S1 to S8 load the shipped MiniMax H3 entry. Fake data only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { entryLicences, isAllowedPrecision, SLOTS, validateStack, deriveMachine } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { pickVideo } from '../../registry/skills/creative-tech-triage/scripts/fit-video.mjs';
import { buildOptions, renderOptions, runCli } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { runCli as fetchStack } from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { listing, makeDeps, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const video = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/video.json', import.meta.url));
const wanId = 'video.a.wan22-ti2v-5b.comfy';
const h3Id = 'video.a.h3-shape.comfy';
const GIB = 1024 ** 3;
const REV = 'c'.repeat(40);
const found = { status: 'found', via: 'folder', version: '0.47.0' };

const file = (slot, path, bytes, extra = {}) => ({ slot, repo: 'Comfy-Org/H3-Shape', revision: REV, path, bytes, sha256: `${slot.length}`.repeat(64).slice(0, 64), gated: false, ...extra });
const h3Files = () => [
  file('diffusion_model', 'diffusion_models/h3_shape_int8_convrot.safetensors', 21 * GIB),
  file('text_encoder', 'text_encoders/h3_shape_text_nvfp4.safetensors', 15 * GIB),
  file('vae', 'vae/h3_shape_video_vae.safetensors', 3 * GIB),
  file('audio_vae', 'vae/h3_shape_audio_vae.safetensors', 1 * GIB),
  file('lora', 'loras/h3_shape_turbo_lora.safetensors', 2 * GIB, { optional: true }),
];

/** The shipped stack with a synthetic H3-shaped comfy-offload entry added next to Wan. */
function withH3(mutate = () => {}) {
  const stack = readJson(video);
  const wan = stack.entries.find(e => e.id === wanId);
  const entry = structuredClone(wan);
  delete entry.sameModelAs;
  delete entry.installWhen;
  entry.id = h3Id;
  entry.label = 'H3-shaped synthetic entry';
  entry.jobs = [{ clip: '864x480, about 5 s', frames: 124, frameRule: '17n+5', fps: 24, activationGiB: 3 }];
  entry.packages = [{ id: 'h3_shape_int8', precision: 'int8-convrot', files: h3Files() }];
  stack.entries.push(entry);
  mutate(entry, stack);
  return { stack, entry };
}
const errorsOf = mutate => validateStack(withH3(mutate).stack).join('\n');
const comfyRuntime = stack => stack.runtimes.find(r => r.id === 'comfyui');
const machineWith = (memoryGiB, freeDiskGiB = 2000, sheetName = 'nvidia-24') => {
  const sheet = readJson(sheetPath(sheetName));
  sheet.memoryGiB = memoryGiB;
  sheet.freeDiskGiB = freeDiskGiB;
  sheet.comfyui = found;
  return deriveMachine(sheet);
};

test('H1. an H3-shaped package (five files, int8-convrot, 124 frames with the 17n+5 rule) is accepted', () => {
  assert.deepEqual(validateStack(withH3().stack), []);
  assert.ok(SLOTS.includes('lora'));
});

test('H2. without optional audio_vae and lora the three-file shape is still accepted, and audio_vae alone is accepted', () => {
  assert.deepEqual(validateStack(withH3(e => { e.packages[0].files = e.packages[0].files.slice(0, 3); }).stack), []);
  assert.deepEqual(validateStack(withH3(e => { e.packages[0].files = e.packages[0].files.slice(0, 4); }).stack), []);
});

test('H3. the frame rule: 17n+5 only when the job names it, and no other rule value is accepted', () => {
  assert.deepEqual(validateStack(withH3(e => { e.jobs[0].frames = 107; }).stack), [], '107 = 17 x 6 + 5');
  assert.match(errorsOf(e => { e.jobs[0].frames = 123; }), /frames must be 17n\+5/);
  assert.match(errorsOf(e => { e.jobs[0].frameRule = '8n+1'; }), /frameRule must be 17n\+5/);
  assert.match(errorsOf(e => { e.jobs[0].frameRule = true; }), /frameRule must be 17n\+5/);
  assert.match(errorsOf(e => { delete e.jobs[0].frameRule; }), /frames must be 4n\+1/);
  assert.match(errorsOf(e => { e.jobs[0].frames = 2; }), /frames must be 17n\+5/);
});

test('H4. the optional marker: only the lora slot may carry it, only as true, and a lora must carry it', () => {
  assert.match(errorsOf(e => { e.packages[0].files[2].optional = true; }), /optional is allowed only on a lora file/);
  assert.match(errorsOf(e => { e.packages[0].files[3].optional = true; }), /optional is allowed only on a lora file/);
  assert.match(errorsOf(e => { e.packages[0].files[4].optional = 'yes'; }), /optional must be true/);
  assert.match(errorsOf(e => { delete e.packages[0].files[4].optional; }), /lora file must set optional: true/);
});

test('H5. no second file in any slot, and no file in a slot outside diffusion_model, text_encoder, vae, audio_vae and lora', () => {
  assert.match(errorsOf(e => { e.packages[0].files.push(file('audio_vae', 'vae/second_audio.safetensors', GIB)); }), /at most one audio_vae file/);
  assert.match(errorsOf(e => { e.packages[0].files.push(file('lora', 'loras/second.safetensors', GIB, { optional: true })); }), /at most one lora file/);
  assert.match(errorsOf(e => { e.packages[0].files.push(file('vae', 'vae/second_vae.safetensors', GIB)); }), /exactly one vae/);
  assert.match(errorsOf(e => { e.packages[0].files.push(file('tokenizer', 'tok/t.safetensors', GIB)); }), /pin only the diffusion_model, text_encoder and vae files/);
  assert.match(errorsOf(e => { e.packages[0].files[3].slot = 'upscaler'; }), /pin only the diffusion_model/);
});

test('H6. int8-convrot is accepted only when the diffusion_model file is an int8_convrot file', () => {
  const { entry } = withH3();
  assert.equal(isAllowedPrecision(entry, entry.packages[0]), true);
  assert.match(errorsOf(e => { e.packages[0].files[0].path = 'diffusion_models/h3_shape_fp16.safetensors'; }), /comfy-offload package precision must be f16, bf16 or a GGUF rank/);
  assert.match(errorsOf(e => { e.packages[0].precision = 'int4'; }), /comfy-offload package precision must be f16, bf16 or a GGUF rank/);
});

test('H7. Wan as shipped still refuses a fourth file outside audio_vae and lora, int8-convrot on f16 files, and 124 frames', () => {
  const shipped = readJson(video);
  assert.deepEqual(validateStack(shipped), []);
  const wanErrors = mutate => {
    const stack = readJson(video);
    mutate(stack.entries.find(e => e.id === wanId));
    return validateStack(stack).join('\n');
  };
  assert.match(wanErrors(e => { e.packages[0].files.push(file('llm', 'split_files/llm/x.safetensors', GIB)); }), /pin only the diffusion_model, text_encoder and vae files/);
  assert.match(wanErrors(e => { e.packages[0].files.push(file('tokenizer', 'split_files/tok/x.safetensors', GIB)); }), /pin only the diffusion_model, text_encoder and vae files/);
  assert.match(wanErrors(e => { e.packages[0].files.push(file('vae', 'split_files/vae/x.safetensors', GIB)); }), /exactly one vae/);
  assert.match(wanErrors(e => { e.packages[0].files[2].optional = true; }), /optional is allowed only on a lora file/);
  assert.match(wanErrors(e => { e.packages[0].precision = 'int8-convrot'; }), /comfy-offload package precision must be f16, bf16 or a GGUF rank/);
  assert.match(wanErrors(e => { e.jobs[0].frames = 124; }), /frames must be 4n\+1/);
});

test('H8. frameRule is for comfy-offload jobs only: a stable-diffusion.cpp entry refuses it', () => {
  const stack = readJson(video);
  const sd = stack.entries.find(e => e.id === 'video.a.wan22-ti2v-5b');
  sd.jobs[0].frameRule = '17n+5';
  assert.match(validateStack(stack).join('\n'), /frameRule is only for comfy-offload entries/);
});

test('H9. the optional lora is counted in the system memory rule and in the disk rule', () => {
  const { stack, entry } = withH3();
  const runtime = comfyRuntime(stack);
  const all = entry.packages[0].files.reduce((s, f) => s + f.bytes, 0);
  const without = all - 2 * GIB;
  const h = entry.fitHeuristic;
  const need = bytes => bytes / GIB * h.offloadFileMultiplier + h.offloadReserveGiB;
  const between = (need(without) + need(all)) / 2;
  assert.ok(need(without) < between && between < need(all));
  // With the lora in the package the machine is refused; the same machine takes the package without it.
  assert.deepEqual([pickVideo(machineWith(between), runtime, entry).verdict, pickVideo(machineWith(between), runtime, entry).reason], ['no-fit', 'memory']);
  const trimmed = structuredClone(entry);
  trimmed.packages[0].files = trimmed.packages[0].files.filter(f => f.slot !== 'lora');
  assert.match(pickVideo(machineWith(between), runtime, trimmed).verdict, /^fits/);
  // With room for everything the added bytes and the 1.2 disk factor cover all five files.
  const fit = pickVideo(machineWith(need(all) + 1), runtime, entry);
  assert.match(fit.verdict, /^fits/);
  assert.equal(fit.addedFileBytes, all);
  assert.equal(fit.diskNeedBytes, all * 1.2);
  // Disk: free space that holds the files without the lora but not with it is refused.
  const diskBetween = (without * 1.2 / GIB + all * 1.2 / GIB) / 2;
  const refused = pickVideo(machineWith(need(all) + 1, diskBetween), runtime, entry);
  assert.deepEqual([refused.verdict, refused.reason], ['no-fit', 'disk']);
  assert.match(pickVideo(machineWith(need(all) + 1, diskBetween), runtime, trimmed).verdict, /^fits/);
});

// ------------------------------------------------------------------------------------------------ the shipped MiniMax H3 entry
const shippedId = 'video.a.minimax-h3.comfy';
const shippedEntry = stack => stack.entries.find(e => e.id === shippedId);
const TOTAL_BYTES = 20970379616 + 15687142551 + 2811065184 + 605254808 + 1956193000;
const T2V = ['text-to-video'];
const ALT = 'Another model for video: MiniMax H3, one pilot on a 16 GB card';
const withoutH3 = stack => ({ ...stack, entries: stack.entries.filter(e => e.id !== shippedId) });
const buildFor = (sheetName, { memoryGiB = 64, region = 'no', us = 'no', use = 'company', needs = T2V, stack = readJson(video), comfyui = { status: 'found', via: 'folder', version: '0.47.0' }, realism = 'yes' } = {}) => {
  const sheet = readJson(sheetPath(sheetName));
  sheet.memoryGiB = memoryGiB;
  sheet.comfyui = comfyui;
  // Footage is asked by default, so option A's mark is what these cases compare (code creation first marks C or D otherwise).
  const result = buildOptions({ sheet, stack, needs, use, regionEuUkKr: region, regionUs: us, realism });
  const card = result.options[0];
  return { result, card, alt: (card.alternatives ?? []).find(a => a.label === ALT) };
};

test('S1. the shipped entry: untested without a mark, an 8 GiB floor of ours, on simulation, five files with the optional LoRA, no 12 GB claim', () => {
  const stack = readJson(video);
  assert.deepEqual(validateStack(stack), []);
  const e = shippedEntry(stack);
  assert.equal(e.runtime, 'comfyui');
  assert.equal(e.fit, 'comfy-offload');
  assert.equal(e.untested, true);
  assert.equal(e.status, 'candidate');
  assert.equal(e.markedWhileUntested, undefined);
  assert.match(e.fitNote, /^On cards below 16 GB this is simulated only/);
  assert.match(e.fitNote, /It needs 47\.06 GiB of system memory/);
  assert.match(e.fitNote, /Measured on ComfyUI 0\.47\.0 with its default loader/);
  assert.match(e.fitNote, /Not tested on any other real card or for image to video/);
  assert.equal(e.needsSignIn, false);
  assert.deepEqual(e.pilots, [{ machineClass: 'nvidia-16gb', on: '2026-12-10', evidence: 'Plan 053 Log, entry 2026-12-10 (MiniMax H3 in ComfyUI): three runs on one machine on 2026-12-07 and 2026-12-10, 864x480 and 1344x768 at 20 steps and 1344x768 with the 8-step turbo LoRA; a 16 GB NVIDIA card with 96 GiB (about 103 GB) of system memory; less system memory is not tested' }]);
  assert.equal(e.fitHeuristic.minimumVramGiB, 8);
  assert.equal(e.fitHeuristic.recommendedVramGiB, 24);
  assert.match(e.fitHeuristic.minimumNote, /^Ours, not sourced, and on 8 GB cards resting on simulation only/);
  assert.match(e.fitHeuristic.minimumNote, /no such machine is available to this project/);
  assert.equal(e.fitHeuristic.recommendedNote, 'Ours, not sourced. To be revisited: one run at each size fitted on a 16 GB card (Log 2026-12-10), which is not yet enough to lower it.');
  assert.deepEqual(e.jobs.map(j => [j.clip, j.frames, j.fps, j.frameRule, j.activationGiB]), [['864x480, about 5 s', 124, 24, '17n+5', 3], ['1344x768, about 5 s', 124, 24, '17n+5', 5]]);
  const files = e.packages[0].files;
  assert.deepEqual(files.map(f => f.slot), ['diffusion_model', 'text_encoder', 'vae', 'audio_vae', 'lora']);
  assert.deepEqual(files.filter(f => f.optional).map(f => f.slot), ['lora']);
  assert.ok(files.every(f => f.gated === false && /^[0-9a-f]{64}$/.test(f.sha256)));
  assert.equal(files.reduce((s, f) => s + f.bytes, 0), TOTAL_BYTES);
  assert.equal(e.packages[0].precision, 'int8-convrot');
  assert.equal(e.minComfyui, '>=0.36.0');
  assert.match(e.minComfyuiReason, /floor is ours/);
  assert.deepEqual(e.licence.excludesRegions, ['eu', 'uk', 'kr', 'us']);
  assert.equal(e.licence.revenueLimitUsd, 20000000);
  assert.equal(e.licence.credit, 'MiniMax H3');
  assert.doesNotMatch(JSON.stringify(e), /12 ?GB|12 ?GiB/);
});

test('S1b. the entry is a static alternative, so it never takes the default place from Wan (D33)', () => {
  const e = shippedEntry(readJson(video));
  assert.equal(e.alternative, ALT);
});

test('S2. hidden for projects made in the EU, the UK, Korea and the USA, with no note; offered as an alternative, labelled untested, where the answers are no', () => {
  for (const [region, us] of [['yes', 'no'], ['no', 'yes'], ['no', 'unknown'], ['yes', 'yes']]) {
    const { card, alt } = buildFor('nvidia-24', { region, us });
    assert.equal(alt, undefined, `${region}/${us}`);
    assert.ok(!card.notes.some(n => /MiniMax/.test(n)), `${region}/${us}: no region note`);
    assert.ok(!/MiniMax/.test(card.description), `${region}/${us}`);
  }
  const { card, alt } = buildFor('nvidia-24');
  assert.deepEqual(alt.picks.map(p => [p.entry, p.clip, p.frames, p.fps]), [[shippedId, '864x480, about 5 s', 124, 24]]);
  assert.match(card.description, /Another model for video: MiniMax H3, one pilot on a 16 GB card\./);
  assert.match(card.description, /on cards below 16 GB this is simulated only/);
});

test('S3. D33: with ComfyUI found and region answers no, the default pick and the mark are what they are without the H3 entry (24, 16 and 8 GB cards)', async t => {
  for (const [name, memoryGiB, altVerdict] of [['nvidia-24', 64, 'fits'], ['nvidia-16', 64, 'fits-offload'], ['nvidia-8', 64, 'fits-offload']]) {
    for (const needs of [T2V, ['text-to-video', 'image-to-video']]) {
      const withH3 = buildFor(name, { memoryGiB, needs });
      const without = buildFor(name, { memoryGiB, needs, stack: withoutH3(readJson(video)) });
      assert.ok(withH3.card.picks.length > 0);
      assert.deepEqual(withH3.card.picks, without.card.picks, `${name}: the picks are unchanged`);
      assert.deepEqual(withH3.result.options.map(o => [o.letter, o.recommended]), without.result.options.map(o => [o.letter, o.recommended]), `${name}: the mark is unchanged`);
      assert.equal(withH3.card.picks.some(p => p.entry === shippedId), false);
      assert.deepEqual(withH3.alt.picks.map(p => [p.entry, p.verdict]).slice(0, 1), [[shippedId, altVerdict]], `${name}: H3 is listed as the untested alternative`);
    }
  }
  assert.equal(buildFor('nvidia-24').card.picks[0].entry, 'video.a.wan22-t2v-a14b');
  assert.equal(buildFor('nvidia-16').card.picks[0].entry, 'video.a.wan22-ti2v-5b.comfy');
  assert.equal(buildFor('nvidia-24').result.options.find(o => o.recommended).letter, 'A', 'footage asked: option A carries the mark');
  assert.equal(buildFor('nvidia-24', { realism: 'no' }).result.options.find(o => o.recommended).letter, 'D', 'footage not asked, no catalog: native coding');
  // The same through the command line with the catalog: the recommended letter is the one without H3.
  const cwd = useDir(t);
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.memoryGiB = 64;
  sheet.comfyui = found;
  const file = writeJson(cwd, 'n24.json', sheet);
  const out = await runCli(['options', '--sheet', file, '--stack', video, '--need', 'text-to-video', '--region-eu-uk-kr', 'no', '--region-us', 'no', '--realism', 'yes', '--json'], makeDeps(cwd).deps);
  assert.equal(out.code, 0, out.err);
  const noH3 = writeJson(cwd, 'noh3.json', withoutH3(readJson(video)));
  const base = await runCli(['options', '--sheet', file, '--stack', noH3, '--need', 'text-to-video', '--region-eu-uk-kr', 'no', '--region-us', 'no', '--realism', 'yes', '--json'], makeDeps(cwd).deps);
  const letters = o => JSON.parse(o.out).options.find(x => x.recommended).letter;
  assert.equal(letters(out), letters(base));
});

test('S4. the card floor is 8 GiB, on simulation: 8 and 12 GB cards with 64 GiB get H3 (offload), with 32 GiB the memory rule refuses it', () => {
  const stack = readJson(video);
  const e = shippedEntry(stack);
  const runtime = comfyRuntime(stack);
  for (const name of ['nvidia-8', 'nvidia-12']) {
    assert.deepEqual(buildFor(name, { memoryGiB: 64 }).alt.picks.map(p => p.verdict), ['fits-offload'], name);
    assert.equal(pickVideo(machineWith(64, 2000, name), runtime, e).verdict, 'fits-offload', name);
    const fit = pickVideo(machineWith(32, 2000, name), runtime, e);
    assert.deepEqual([fit.verdict, fit.reason], ['no-fit', 'memory'], name);
    assert.equal(buildFor(name, { memoryGiB: 32 }).alt, undefined, `${name}: the shipped sheets' 32 GiB still get no alternative`);
  }
  assert.deepEqual(buildFor('nvidia-16').alt.picks.map(p => p.verdict), ['fits-offload']);
});

test('B1. option (b), the user\'s view: an 8 GB and a 12 GB card with 64 GiB of RAM see the H3 alternative, unverified on their class; with 32 GiB they do not; the pick and the mark are unchanged', () => {
  for (const [name, machineClass] of [['nvidia-8', 'nvidia-8gb'], ['nvidia-12', 'nvidia-12gb']]) {
    const { card, alt, result } = buildFor(name, { memoryGiB: 64, region: 'no', us: 'no' });
    assert.ok(alt, `${name}: the H3 alternative is shown with 64 GiB`);
    assert.deepEqual([alt.picks[0].entry, alt.picks[0].verdict, alt.picks[0].clip], [shippedId, 'fits-offload', '864x480, about 5 s'], name);
    assert.ok(card.description.includes('Another model for video: MiniMax H3, one pilot on a 16 GB card.'), `${name}: the label`);
    assert.ok(card.description.includes('simulated only'), `${name}: labelled simulated`);
    assert.ok(card.description.includes(`unverified on ${machineClass}`), `${name}: unverified on ${machineClass}`);
    const without = buildFor(name, { memoryGiB: 64, region: 'no', us: 'no', stack: withoutH3(readJson(video)) });
    assert.deepEqual(card.picks, without.card.picks, `${name}: the picks are unchanged`);
    assert.deepEqual(result.options.map(o => [o.letter, o.recommended]), without.result.options.map(o => [o.letter, o.recommended]), `${name}: the mark is unchanged`);
    const small = buildFor(name, { memoryGiB: 32, region: 'no', us: 'no' });
    assert.equal(small.alt, undefined, `${name}: no alternative with 32 GiB`);
    assert.ok(!/MiniMax/.test(small.card.description), `${name}: no MiniMax in the description with 32 GiB`);
    assert.ok(!small.card.notes.some(n => /MiniMax/.test(n)), `${name}: no MiniMax in the notes with 32 GiB`);
  }
});

test('S5. the system memory rule counts all five files: 47.06 GiB, so a 16 GB card with 32 GB gets no H3 and with 64 GB gets it', () => {
  assert.equal(Math.round((TOTAL_BYTES / GIB * 1.1 + 4) * 100) / 100, 47.06);
  const stack = readJson(video);
  const runtime = comfyRuntime(stack);
  const e = shippedEntry(stack);
  assert.equal(buildFor('nvidia-16', { memoryGiB: 32 }).alt, undefined);
  assert.deepEqual([pickVideo(machineWith(32, 2000, 'nvidia-16'), runtime, e).verdict, pickVideo(machineWith(47, 2000, 'nvidia-16'), runtime, e).reason], ['no-fit', 'memory'], '47 GiB is below 47.06');
  assert.equal(buildFor('nvidia-16', { memoryGiB: 47 }).alt, undefined);
  assert.deepEqual(buildFor('nvidia-16', { memoryGiB: 48 }).alt.picks.map(p => p.verdict), ['fits-offload']);
  assert.deepEqual(buildFor('nvidia-16', { memoryGiB: 64 }).alt.picks.map(p => p.verdict), ['fits-offload']);
});

test('S6. the lane needs NVIDIA CUDA: a Mac, an AMD card and a computer without a graphics card get no H3 and no H3 note', () => {
  const stack = readJson(video);
  const e = shippedEntry(stack);
  const runtime = comfyRuntime(stack);
  for (const name of ['apple-silicon-16', 'amd-8', 'cpu-only-16', 'intel-mac-16']) {
    const { card, alt } = buildFor(name);
    assert.equal(alt, undefined, name);
    assert.ok(!card.notes.some(n => /MiniMax/.test(n)) && !/MiniMax/.test(card.description), name);
  }
  for (const name of ['apple-silicon-16', 'amd-8']) {
    const sheet = readJson(sheetPath(name));
    sheet.memoryGiB = 64;
    sheet.comfyui = found;
    assert.match(pickVideo(deriveMachine(sheet), runtime, e).reason, /requires NVIDIA CUDA/, name);
  }
});

test('S7. company use shows the licence condition, the credit line and the downstream rules', () => {
  const { card } = buildFor('nvidia-24', { use: 'company' });
  assert.match(card.description, /separate prior written authorisation from MiniMax \(licence IV\.1\), not a paid licence/);
  assert.match(card.description, /bound to terms at least as protective \(V\.2\)/);
  assert.match(card.description, /not be used to train other AI models \(V\.3\)/);
  assert.match(card.description, /disclosed when published \(acceptable use policy 12\)/);
  assert.match(card.description, /credit line "MiniMax H3"/);
  assert.match(card.description, /USD 20,000,000/);
});

test('S8. the optional LoRA is in the download list and its bytes are in the total', async t => {
  const { card, alt } = buildFor('nvidia-24');
  assert.equal(alt.picks[0].downloadBytes, TOTAL_BYTES);
  assert.match(card.description, /about 42\.03 GB/);
  assert.match(card.description, /five files, 42,030,035,159 bytes \(39\.14 GiB\), system memory 39\.14 GiB x 1\.1 \+ 4 \u2248 47\.06 GiB/);

  const cwd = useDir(t);
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.memoryGiB = 64;
  sheet.comfyui = found;
  const sheetFile = writeJson(cwd, 'n24.json', sheet);
  const entry = shippedEntry(readJson(video));
  writeJson(cwd, 'proj/media/project.json', {
    triage: { video: { pick: 'A', answeredBy: 'user', use: 'company', largeDownloadApproved: true, needs: T2V, route: 'minimax-h3', regionEuUkKr: 'no', regionUs: 'no', licenceAccepted: [{ entry: shippedId, licence: entry.licence.name, on: '2026-12-06' }] } },
  });
  const before = listing(cwd);
  const { deps, calls } = makeDeps(cwd);
  const res = await fetchStack(['--project', 'proj', '--entry', shippedId, '--stack', video, '--sheet', sheetFile, '--dry-run'], deps);
  assert.equal(res.code, 0, res.err);
  for (const f of entry.packages[0].files) assert.ok(res.out.includes(f.path), `the download list names ${f.path}`);
  assert.match(res.out, /minimax_h3_fl2v_turbo_8step_v1\.0_comfyui_bf16\.safetensors/);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
  assert.deepEqual(listing(cwd), before);
});

// ------------------------------------------------------------------------------------------------ revision 2
const fetchRecord = (cwd, over = {}, top = {}) => {
  const entry = shippedEntry(readJson(video));
  writeJson(cwd, 'proj/media/project.json', {
    triage: { ...top, video: { pick: 'A', answeredBy: 'user', use: 'company', largeDownloadApproved: true, needs: T2V, route: 'minimax-h3', regionEuUkKr: 'no', regionUs: 'no', licenceAccepted: [{ entry: shippedId, licence: entry.licence.name, on: '2026-12-06' }], ...over } },
  });
};
const fetchH3 = async (t, over, top) => {
  const cwd = useDir(t);
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.memoryGiB = 64;
  sheet.comfyui = found;
  const sheetFile = writeJson(cwd, 'n24.json', sheet);
  fetchRecord(cwd, over, top);
  return fetchStack(['--project', 'proj', '--entry', shippedId, '--stack', video, '--sheet', sheetFile, '--dry-run'], makeDeps(cwd).deps);
};

test('R2-1. the entry has its own route id: a record that says comfyui (a prior ComfyUI pick) is refused, minimax-h3 is not', async t => {
  assert.equal(shippedEntry(readJson(video)).route, 'minimax-h3');
  const wrong = await fetchH3(t, { route: 'comfyui' });
  assert.equal(wrong.code, 2);
  assert.match(wrong.err, /is another way to run option A, and the user has not chosen it/);
  const right = await fetchH3(t, { route: 'minimax-h3' });
  assert.equal(right.code, 0, right.err);
  // The triage offers that route id in the follow-up question, as it does for MOSS Image.
  const { result } = buildFor('nvidia-24');
  assert.ok(result.askRoute.options.some(o => o.label === ALT), 'the route question lists the alternative');
  assert.equal(buildFor('nvidia-24').alt.route, 'minimax-h3');
});

test('R2-2. fetch refuses a region-excluded entry outside the Python tier unless both region answers are no', async t => {
  const refusals = [
    [{ regionEuUkKr: 'yes' }, {}, /not offered in the EU, the UK or South Korea/],
    [{ regionUs: 'yes' }, {}, /not offered in the USA/],
    [{ regionUs: undefined }, {}, /region answer is missing; record use and region answers through the triage first/],
    [{ regionEuUkKr: undefined }, {}, /region answer is missing/],
    [{ regionUs: 'maybe' }, {}, /region answer is missing/],
    [{}, { regionEuUkKr: 'yes' }, /not offered in the EU, the UK or South Korea/],
    [{ regionUs: null }, {}, /excludes the USA and the US region answer is missing; record use and region answers through the triage first/],
    [{ regionEuUkKr: null }, {}, /excludes regions .EU.UK.South Korea. and the region answer is missing; record use and region answers through the triage first/],
    [{}, { regionUs: null }, /excludes the USA and the US region answer is missing; record use and region answers through the triage first/],
    [{}, { regionEuUkKr: null }, /excludes regions .EU.UK.South Korea. and the region answer is missing; record use and region answers through the triage first/],
    [{ regionUs: 'no' }, { regionUs: 'yes' }, /not offered in the USA/],
  ];
  for (const [over, top, said] of refusals) {
    const r = await fetchH3(t, over, top);
    assert.equal(r.code, 2, JSON.stringify([over, top]));
    assert.match(r.err, said, JSON.stringify([over, top]));
  }
  const ok = await fetchH3(t, {}, { regionEuUkKr: 'no', regionUs: 'no' });
  assert.equal(ok.code, 0, ok.err);
  assert.equal((await fetchH3(t, {})).code, 0);
});

test('R2-2a. a licence of one\'s own from the maker, recorded for that name, lifts the region refusal', async t => {
  const name = shippedEntry(readJson(video)).licence.name;
  const row = { licence: name, answeredBy: 'user', on: '2026-12-24' };
  const held = await fetchH3(t, { regionUs: 'yes' }, { ownLicences: [row] });
  assert.equal(held.code, 0, held.err);
  for (const bad of [{ ...row, licence: 'Another' }, { ...row, answeredBy: 'timeout' }]) {
    const r = await fetchH3(t, { regionUs: 'yes' }, { ownLicences: [bad] });
    assert.match(r.err, /not offered in the USA/, JSON.stringify(bad));
  }
  const missing = await fetchH3(t, { regionUs: undefined });
  assert.match(missing.err, /give the reason in the question .references.asking.md, step 1./);
});

test('R2-2b. no other shipped option A entry outside the Python tier excludes a region, so no other fetch is newly refused', () => {
  const dir = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/', import.meta.url));
  const found = [];
  for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.json'))) {
    const stack = readJson(dir + name);
    const kind = id => stack.runtimes?.find(r => r.id === id)?.kind;
    for (const e of stack.entries.filter(x => x.option === 'A')) {
      if (kind(e.runtime) !== 'python' && entryLicences(e).some(l => (l.licence.excludesRegions ?? []).length > 0)) found.push(e.id);
    }
  }
  assert.deepEqual(found, [shippedId]);
});

test('G1. a lora file is refused outside a comfy-offload entry: stable-diffusion.cpp video entries and other stacks do not take one', () => {
  const sd = readJson(video);
  sd.entries.find(e => e.id === 'video.a.wan22-ti2v-5b').packages[0].files.push(file('lora', 'loras/x_lora.safetensors', GIB, { optional: true }));
  assert.match(validateStack(sd).join(String.fromCharCode(10)), /lora file is for comfy-offload and comfy-stage entries only/);
  const image = readJson(fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/image.json', import.meta.url)));
  const entry = image.entries.find(e => e.option === 'A' && Array.isArray(e.packages) && e.packages[0]?.files?.length);
  entry.packages[0].files[0] = { ...entry.packages[0].files[0], slot: 'lora' };
  assert.match(validateStack(image).join(String.fromCharCode(10)), /lora file is for comfy-offload and comfy-stage entries only/);
  assert.deepEqual(validateStack(readJson(video)), [], 'the shipped H3 entry, a comfy-offload entry, still carries its lora');
});

// ------------------------------------------------------------------------------------------------ the USA question for an alternative
const ASK_LINE = 'Ask the USA question before relying on this list.';
const askCase = (sheetName, opts) => {
  const r = buildFor(sheetName, opts);
  return { ...r, text: renderOptions(r.result), routeLabels: (r.result.askRoute?.options ?? []).map(o => o.label) };
};

test('U1. USA unknown, EU/UK/Korea no, H3 fits: the USA question is raised (flag, note, render line) and H3 is not shown yet', () => {
  const r = askCase('nvidia-24', { region: 'no', us: 'unknown' });
  assert.equal(r.result.askUs, true);
  assert.ok(r.result.notes.some(n => /not offered in the USA is held out until the USA question is answered/.test(n)));
  assert.ok(r.text.includes(ASK_LINE));
  assert.equal(r.alt, undefined);
  assert.ok(!r.routeLabels.includes(ALT));
  assert.ok(!/MiniMax/.test(r.card.description));
});

test('U2. not raised when the EU/UK/Korea answer is yes', () => {
  const r = askCase('nvidia-24', { region: 'yes', us: 'unknown' });
  assert.equal(r.result.askUs, false);
  assert.ok(!r.text.includes(ASK_LINE));
});

test('U3. not raised when the EU/UK/Korea answer is not given (it counts as yes)', () => {
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.memoryGiB = 64;
  sheet.comfyui = found;
  const result = buildOptions({ sheet, stack: readJson(video), needs: T2V, use: 'company', regionUs: 'unknown' });
  assert.equal(result.askUs, false);
  assert.ok(!renderOptions(result).includes(ASK_LINE));
});

test('U4. not raised when H3 does not fit this machine', () => {
  for (const [name, memoryGiB] of [['nvidia-8', 32], ['nvidia-12', 32], ['nvidia-16', 32], ['apple-silicon-16', 64]]) {
    const r = askCase(name, { memoryGiB, region: 'no', us: 'unknown' });
    assert.equal(r.result.askUs, false, name);
    assert.ok(!r.text.includes(ASK_LINE), name);
  }
});

test('U5. once the USA answer is recorded there is no question: yes hides H3, no shows it', () => {
  const yes = askCase('nvidia-24', { region: 'no', us: 'yes' });
  assert.equal(yes.result.askUs, false);
  assert.equal(yes.alt, undefined);
  assert.ok(!yes.text.includes(ASK_LINE));
  const no = askCase('nvidia-24', { region: 'no', us: 'no' });
  assert.equal(no.result.askUs, false);
  assert.ok(no.alt);
  assert.ok(no.routeLabels.includes(ALT));
  assert.ok(!no.text.includes(ASK_LINE));
});

test('U6. not raised for a stack with no such alternative: the video stack without the H3 entry, the image stack and the sound stack', () => {
  const noH3 = askCase('nvidia-24', { region: 'no', us: 'unknown', stack: withoutH3(readJson(video)) });
  assert.equal(noH3.result.askUs, false);
  assert.ok(!noH3.text.includes(ASK_LINE));
  const dir = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/', import.meta.url));
  for (const [name, needs] of [['image.json', ['text-to-image']], ['sound.json', ['sound-effects']]]) {
    const stack = readJson(dir + name);
    const sheet = readJson(sheetPath('nvidia-24'));
    sheet.memoryGiB = 64;
    sheet.comfyui = found;
    const result = buildOptions({ sheet, stack, needs, use: 'company', regionEuUkKr: 'no', regionUs: 'unknown' });
    assert.equal(result.askUs, false, name);
  }
});

test('U7. D33: in the asking situation the default pick and the recommended mark are the same with the USA answer unknown and no', () => {
  for (const [name, memoryGiB] of [['nvidia-24', 64], ['nvidia-16', 64]]) {
    const unknown = buildFor(name, { memoryGiB, region: 'no', us: 'unknown' });
    const no = buildFor(name, { memoryGiB, region: 'no', us: 'no' });
    assert.deepEqual(unknown.card.picks, no.card.picks, name);
    assert.deepEqual(unknown.result.options.map(o => [o.letter, o.recommended]), no.result.options.map(o => [o.letter, o.recommended]), name);
    assert.equal(unknown.card.picks.some(p => p.entry === shippedId), false);
    assert.equal(unknown.result.askUs, true, name);
  }
});

test('U8. an explicit null for regionUs or regionEuUkKr is refused as malformed, as is any other stray value', () => {
  const run = over => {
    const sheet = readJson(sheetPath('nvidia-24'));
    sheet.memoryGiB = 64;
    sheet.comfyui = found;
    return buildOptions({ sheet, stack: readJson(video), needs: T2V, use: 'company', regionEuUkKr: 'no', regionUs: 'no', ...over });
  };
  assert.throws(() => run({ regionUs: null }), /regionUs/);
  assert.throws(() => run({ regionEuUkKr: null }), /regionEuUkKr/);
  assert.throws(() => run({ regionUs: 'maybe' }), /regionUs/);
  assert.throws(() => run({ regionEuUkKr: 'unknown' }), /regionEuUkKr/);
  assert.doesNotThrow(() => run({ regionUs: undefined }));
  assert.doesNotThrow(() => run({ regionUs: 'unknown', regionEuUkKr: undefined }));
});

// ------------------------------------------------------------------------------------------------ the exact rule (review fix)
/** The shipped stack with copies of the H3 entry under the same label; each spec is [id, route, tasks, usable] and usable copies lose the region exclusion. */
const withCopies = (specs, { before = false } = {}) => {
  const stack = readJson(video);
  const h3 = shippedEntry(stack);
  const copies = specs.map(([id, route, tasks, unrestricted]) => {
    const c = structuredClone(h3);
    c.id = id;
    c.route = route;
    c.tasks = tasks;
    if (unrestricted) delete c.licence.excludesRegions;
    return c;
  });
  const at = stack.entries.indexOf(h3);
  stack.entries.splice(before ? at : at + 1, 0, ...copies);
  return stack;
};
const askFor = (stack, needs = T2V) => {
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.memoryGiB = 64;
  sheet.comfyui = found;
  return buildOptions({ sheet, stack, needs, use: 'company', regionEuUkKr: 'no', regionUs: 'unknown' });
};

test('U9. H3 and an unrestricted fallback under one label: the label shows now, but USA no would pick H3, so the question is asked', () => {
  const stack = withCopies([['video.a.h3-fallback.comfy', 'minimax-h3', T2V, true]]);
  const result = askFor(stack);
  assert.equal(result.askUs, true);
  assert.ok(renderOptions(result).includes(ASK_LINE));
});

test('U10. an unrestricted entry ahead of H3 takes the pick either way, so H3 is never picked and the question is not asked', () => {
  const stack = withCopies([['video.a.h3-fallback.comfy', 'minimax-h3', T2V, true]], { before: true });
  const result = askFor(stack);
  assert.equal(result.askUs, false);
  assert.ok(!renderOptions(result).includes(ASK_LINE));
});

test('U11. two H3 entries with distinct routes split the needs: USA no shows both in the description, so the question is asked even without one route', () => {
  const needs = ['text-to-video', 'image-to-video'];
  const stack = withCopies([['video.a.h3-second.comfy', 'minimax-h3-second', ['image-to-video'], false]]);
  const first = shippedEntry(stack);
  first.tasks = ['text-to-video'];
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.memoryGiB = 64;
  sheet.comfyui = found;
  const noAnswer = buildOptions({ sheet, stack, needs, use: 'company', regionEuUkKr: 'no', regionUs: 'unknown' });
  assert.equal(noAnswer.askUs, true);
  const answeredNo = buildOptions({ sheet, stack, needs, use: 'company', regionEuUkKr: 'no', regionUs: 'no' });
  assert.equal(answeredNo.askUs, false);
  assert.match(answeredNo.options[0].description, /MiniMax H3, one pilot on a 16 GB card/);
  assert.ok(answeredNo.options[0].description.includes('MiniMax H3 (base, INT8 ConvRot)'));
});

test('U12. a label that mixes H3 with a non-static entry that excludes the USA: the new pick under USA no is the non-static entry, so no question is asked', () => {
  // Route order here: stable-diffusion.cpp first (the default), ComfyUI second with its text-to-video route label set to H3's label, so the
  // ComfyUI Wan entry (a route alternative, not a static one) joins H3's label. That Wan entry is made USA-excluded.
  const stack = readJson(video);
  const sd = stack.routeOrder.find(r => r.runtime === 'stable-diffusion-cpp');
  const comfy = stack.routeOrder.find(r => r.runtime === 'comfyui');
  delete sd.alternativeLabels;
  delete sd.alternativeLabelsWhenInstall;
  delete comfy.when;
  comfy.alternativeLabels = { 'text-to-video': ALT };
  stack.routeOrder = [sd, comfy];
  stack.entries.find(e => e.id === wanId).licence.excludesRegions = ['us'];
  // A 16 GB card with 40 GiB of system memory: H3 needs 47.06 GiB, so it does not fit; the Wan entry does.
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.memoryGiB = 40;
  sheet.comfyui = found;
  const build = us => buildOptions({ sheet, stack, needs: T2V, use: 'company', regionEuUkKr: 'no', regionUs: us });
  assert.equal(pickVideo(machineWith(40, 2000, 'nvidia-16'), comfyRuntime(stack), shippedEntry(stack)).verdict, 'no-fit');
  const answeredNo = build('no');
  const alt = (answeredNo.options[0].alternatives ?? []).find(a => a.label === ALT);
  assert.deepEqual(alt?.picks.map(p => p.entry), [wanId], 'with USA no the mixed label shows the non-static Wan entry and not H3');
  const unknown = build('unknown');
  assert.equal(unknown.askUs, false);
  assert.ok(!renderOptions(unknown).includes(ASK_LINE));
});

test('P1. the 16 GB pilot record: a 16 GB machine loses "unverified on nvidia-16gb" on the H3 alternative, a 24 GB machine keeps "unverified on nvidia-24gb", the fit note still shows and the mark is unchanged', () => {
  const noPilots = readJson(video);
  shippedEntry(noPilots).pilots = [];
  const altPart = card => {
    const i = card.description.indexOf(ALT);
    assert.ok(i >= 0, 'the alternative label is in the description');
    const rest = card.description.slice(i + ALT.length);
    const ends = card.alternatives.map(x => x.label).filter(l => l !== ALT).map(l => rest.indexOf(l)).filter(k => k >= 0);
    return ends.length ? rest.slice(0, Math.min(...ends)) : rest;
  };
  for (const [name, machineClass, gone] of [['nvidia-16', 'nvidia-16gb', true], ['nvidia-24', 'nvidia-24gb', false]]) {
    const withPilot = buildFor(name);
    const emptied = buildFor(name, { stack: noPilots });
    const text = altPart(withPilot.card);
    assert.equal(text.includes(`unverified on ${machineClass}`), !gone, `${name}: unverified on ${machineClass}`);
    assert.ok(altPart(emptied.card).includes(`unverified on ${machineClass}`), `${name}: without the pilot the mark is there`);
    assert.match(text, /on cards below 16 GB this is simulated only/, name);
    assert.equal(withPilot.result.options.find(o => o.recommended).letter, emptied.result.options.find(o => o.recommended).letter, `${name}: the recommended letter is unchanged`);
  }
});
