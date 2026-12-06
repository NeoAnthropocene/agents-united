// The widened comfy-offload fit (MiniMax H3 shape): optional audio_vae and lora files, int8-convrot, the 17n+5 frame rule.
// The entry here is a synthetic one built from the shipped Wan entry; no H3 entry ships in this step. Fake data only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isAllowedPrecision, SLOTS, validateStack, deriveMachine } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { pickVideo } from '../../registry/skills/creative-tech-triage/scripts/fit-video.mjs';
import { readJson, sheetPath } from '../fixtures/creative-tech-triage/helpers.mjs';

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
  assert.match(errorsOf(e => { e.packages[0].files.push(file('audio_vae', 'vae/second_audio.safetensors', GIB)); }), /more than one audio_vae file|exactly one audio_vae/);
  assert.match(errorsOf(e => { e.packages[0].files.push(file('lora', 'loras/second.safetensors', GIB, { optional: true })); }), /more than one lora file|exactly one lora/);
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
  assert.equal(pickVideo(machineWith(between), runtime, trimmed).verdict, 'fits-offload');
  // With room for everything the added bytes and the 1.2 disk factor cover all five files.
  const fit = pickVideo(machineWith(need(all) + 1), runtime, entry);
  assert.equal(fit.verdict, 'fits-offload');
  assert.equal(fit.addedFileBytes, all);
  assert.equal(fit.diskNeedBytes, all * 1.2);
  // Disk: free space that holds the files without the lora but not with it is refused.
  const diskBetween = (without * 1.2 / GIB + all * 1.2 / GIB) / 2;
  const refused = pickVideo(machineWith(need(all) + 1, diskBetween), runtime, entry);
  assert.deepEqual([refused.verdict, refused.reason], ['no-fit', 'disk']);
  assert.equal(pickVideo(machineWith(need(all) + 1, diskBetween), runtime, trimmed).verdict, 'fits-offload');
});
