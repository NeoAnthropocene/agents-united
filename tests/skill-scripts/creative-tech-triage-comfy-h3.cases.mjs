// The widened comfy-offload fit (MiniMax H3 shape): optional audio_vae and lora files, int8-convrot, the 17n+5 frame rule.
// Cases H1 to H9 use a synthetic entry built from the shipped Wan entry. Cases S1 to S8 load the shipped MiniMax H3 entry. Fake data only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isAllowedPrecision, SLOTS, validateStack, deriveMachine } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { pickVideo } from '../../registry/skills/creative-tech-triage/scripts/fit-video.mjs';
import { buildOptions, runCli } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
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
const machineWith = (memoryGiB, freeDiskGiB = 2000) => {
  const sheet = readJson(sheetPath('nvidia-24'));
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
/** The shipped stack with only the H3 entry left among the option A entries, so a card shows what the rules say about it alone. */
const onlyH3 = () => {
  const stack = readJson(video);
  stack.entries = stack.entries.filter(e => e.option !== 'A' || e.id === shippedId);
  return stack;
};
const cardFor = (sheetName, { memoryGiB = 64, region = 'no', us = 'no', use = 'company', comfyui = { status: 'found', via: 'folder', version: '0.47.0' } } = {}) => {
  const sheet = readJson(sheetPath(sheetName));
  sheet.memoryGiB = memoryGiB;
  sheet.comfyui = comfyui;
  const result = buildOptions({ sheet, stack: onlyH3(), needs: T2V, use, regionEuUkKr: region, regionUs: us });
  return { result, card: result.options[0] };
};

test('S1. the shipped entry: untested without a mark, a 16 GiB floor of ours, five files with the optional LoRA, no 12 GB claim', () => {
  const stack = readJson(video);
  assert.deepEqual(validateStack(stack), []);
  const e = shippedEntry(stack);
  assert.equal(e.runtime, 'comfyui');
  assert.equal(e.fit, 'comfy-offload');
  assert.equal(e.untested, true);
  assert.equal(e.markedWhileUntested, undefined);
  assert.match(e.fitNote, /^Not yet tested by us/);
  assert.equal(e.needsSignIn, false);
  assert.deepEqual(e.pilots, []);
  assert.equal(e.fitHeuristic.minimumVramGiB, 16);
  assert.equal(e.fitHeuristic.recommendedVramGiB, 24);
  assert.match(e.fitHeuristic.minimumNote, /^Ours, not sourced/);
  assert.equal(e.fitHeuristic.recommendedNote, 'Ours, not sourced. To be revisited after a pilot.');
  assert.deepEqual(e.jobs.map(j => [j.clip, j.frames, j.fps, j.frameRule, j.activationGiB]), [['1344x768, about 5 s', 124, 24, '17n+5', 5], ['864x480, about 5 s', 124, 24, '17n+5', 3]]);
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

test('S2. hidden for projects made in the EU, the UK, Korea and the USA; offered, labelled untested, where the answers are no', () => {
  for (const [region, us, said] of [['yes', 'no', /not offered in the EU, the UK, South Korea/], ['no', 'yes', /not offered in the USA/]]) {
    const { card } = cardFor('nvidia-24', { region, us });
    assert.deepEqual(card.picks, [], `${region}/${us}`);
    assert.ok(card.notes.some(n => said.test(n)), `${region}/${us}: ${card.notes.join(' | ')}`);
  }
  const { result, card } = cardFor('nvidia-24');
  assert.deepEqual(card.picks.map(p => [p.entry, p.clip, p.frames, p.fps]), [[shippedId, '1344x768, about 5 s', 124, 24]]);
  assert.match(card.description, /not yet tested by us/);
  assert.ok(card.notes.some(n => /^Not yet tested by us/.test(n)));
  // The USA question is still open: the entry is held out until it is answered.
  const open = cardFor('nvidia-24', { us: 'unknown' });
  assert.deepEqual(open.card.picks, []);
  assert.equal(open.result.askUs, true);
});

test('S3. an untested entry does not carry the mark: with the catalog, option C is recommended over the H3 option A', async t => {
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.memoryGiB = 64;
  sheet.comfyui = found;
  const cwd = useDir(t);
  const file = writeJson(cwd, 'n24.json', sheet);
  const out = await runCli(['options', '--sheet', file, '--stack', video, '--need', 'text-to-video', '--region-eu-uk-kr', 'no', '--region-us', 'no', '--json'], makeDeps(cwd).deps);
  assert.equal(out.code, 0, out.err);
  const options = JSON.parse(out.out).options;
  assert.deepEqual(options[0].picks.map(p => p.entry), [shippedId]);
  assert.equal(options.find(o => o.letter === 'A').recommended, false);
  assert.equal(options.find(o => o.recommended).letter, 'C');
});

test('S4. the card floor is 16 GiB of ours: 8 and 12 GB cards are refused, a 16 GB card fits with offload', () => {
  for (const name of ['nvidia-8', 'nvidia-12']) {
    const { card } = cardFor(name);
    assert.deepEqual(card.picks, [], name);
    assert.match(card.description, /does not fit this computer \(memory\)/, name);
  }
  const { card } = cardFor('nvidia-16');
  assert.deepEqual(card.picks.map(p => [p.entry, p.verdict]), [[shippedId, 'fits-offload']]);
});

test('S5. the system memory rule counts all five files: 47.06 GiB, so a 16 GB card with 32 GB is refused and with 64 GB fits', () => {
  assert.equal(Math.round((TOTAL_BYTES / GIB * 1.1 + 4) * 100) / 100, 47.06);
  assert.deepEqual(cardFor('nvidia-16', { memoryGiB: 32 }).card.picks, []);
  assert.match(cardFor('nvidia-16', { memoryGiB: 32 }).card.description, /\(memory\)/);
  assert.deepEqual(cardFor('nvidia-16', { memoryGiB: 47 }).card.picks, [], '47 GiB is below 47.06');
  assert.deepEqual(cardFor('nvidia-16', { memoryGiB: 48 }).card.picks.map(p => p.verdict), ['fits-offload']);
  assert.deepEqual(cardFor('nvidia-16', { memoryGiB: 64 }).card.picks.map(p => p.verdict), ['fits-offload']);
});

test('S6. the lane needs NVIDIA CUDA: a Mac and an AMD card are refused, a computer without a graphics card is too slow', () => {
  for (const name of ['apple-silicon-16', 'amd-8']) {
    const { card } = cardFor(name);
    assert.deepEqual(card.picks, [], name);
    assert.match(card.description, /requires NVIDIA CUDA/, name);
  }
  assert.deepEqual(cardFor('cpu-only-16').card.picks, []);
});

test('S7. company use shows the licence condition, the credit line and the downstream rules', () => {
  const { card } = cardFor('nvidia-24', { use: 'company' });
  assert.match(card.description, /separate prior written authorisation from MiniMax \(licence IV\.1\), not a paid licence/);
  assert.match(card.description, /bound to terms at least as protective \(V\.2\)/);
  assert.match(card.description, /not be used to train other AI models \(V\.3\)/);
  assert.match(card.description, /disclosed when published \(acceptable use policy 12\)/);
  assert.match(card.description, /credit line "MiniMax H3"/);
  assert.match(card.description, /USD 20,000,000/);
});

test('S8. the optional LoRA is in the download list and its bytes are in the total', async t => {
  const { card } = cardFor('nvidia-24');
  assert.equal(card.picks[0].downloadBytes, TOTAL_BYTES);
  assert.match(card.description, /about 42\.03 GB/);
  assert.ok(card.notes.some(n => /five files, 42,030,035,159 bytes \(39\.14 GiB\), system memory 39\.14 x 1\.1 \+ 4 = 47\.06 GiB/.test(n)));

  const cwd = useDir(t);
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.memoryGiB = 64;
  sheet.comfyui = found;
  const sheetFile = writeJson(cwd, 'n24.json', sheet);
  const entry = shippedEntry(readJson(video));
  writeJson(cwd, 'proj/media/project.json', {
    triage: { video: { pick: 'A', answeredBy: 'user', use: 'company', largeDownloadApproved: true, needs: T2V, route: 'comfyui', licenceAccepted: [{ entry: shippedId, licence: entry.licence.name, on: '2026-12-06' }] } },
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

test('G1. a lora file is refused outside a comfy-offload entry: stable-diffusion.cpp video entries and other stacks do not take one', () => {
  const sd = readJson(video);
  sd.entries.find(e => e.id === 'video.a.wan22-ti2v-5b').packages[0].files.push(file('lora', 'loras/x_lora.safetensors', GIB, { optional: true }));
  assert.match(validateStack(sd).join(String.fromCharCode(10)), /lora file is for comfy-offload entries only/);
  const image = readJson(fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/image.json', import.meta.url)));
  const entry = image.entries.find(e => e.option === 'A' && Array.isArray(e.packages) && e.packages[0]?.files?.length);
  entry.packages[0].files[0] = { ...entry.packages[0].files[0], slot: 'lora' };
  assert.match(validateStack(image).join(String.fromCharCode(10)), /lora file is for comfy-offload entries only/);
  assert.deepEqual(validateStack(readJson(video)), [], 'the shipped H3 entry, a comfy-offload entry, still carries its lora');
});
