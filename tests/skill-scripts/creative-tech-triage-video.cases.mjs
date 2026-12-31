// Plan 053 VID-1: the shipped video stack (stable-diffusion.cpp running Wan 2.2 A14B, Wan 2.2 TI2V-5B and Wan 2.1 1.3B), the video
// fit rule (largest component x 1.25 + an activation allowance for the clip, offload always on), the "too slow for generated
// video" class of machines without a graphics card or Apple silicon (O1: option A is one line), the O2 go-ahead across runs, and the
// refusals. Fixture sheets, fake deps, no network, no model file and no runtime is ever downloaded or run.
//
// HAND-WORKED EXPECTATIONS (written before the code; GiB = 2^30 bytes; L = largest file of the package, S = sum of its files).
// Rule on a graphics card (cuda, rocm, vulkan): fits when L x 1.25 + A <= card memory AND S x 1.1 + 4 <= system memory.
// Rule on Apple silicon (available = 0.65 x memory): L x 1.25 + A <= available AND S <= memory - 4. Slow, so never "fits".
// The allowance A belongs to the clip (job), largest clip first: A14B 720p 5 GiB / 480p 3 GiB; TI2V-5B 1280x704 5 GiB / 832x480 2 GiB;
// 1.3B 832x480 2 GiB. Packages are tried highest rung first inside each job.
// Sizes (L / S in GiB): A14B q8 14.35/34.56, q6 11.18/26.94, q5 10.05/24.20, q4 8.99/21.62;
//   5B f16 9.31/16.25, q8 5.63/11.97, q6 4.35/9.58, q5 3.86/8.72, q4 3.40/7.91; 1.3B enc q8 5.63/8.51, enc q4 3.40/6.28.
//
//  nvidia-24 (24 GiB card, 64 GiB RAM): A14B job 720p A=5: q8 14.35 x 1.25 + 5 = 22.93 <= 24; RAM 34.56 x 1.1 + 4 = 42.0 <= 64
//     -> text-to-video: A14B q8_0 @cuda fits-offload, 1280x720 about 5 s (81 frames), needs 22.93 of 24. 37.1 GB > 20 GB: own go-ahead.
//     image-to-video: the I2V A14B, same numbers (22.94).
//  nvidia-8 (8 GiB card, 32 GiB RAM): A14B: q4 8.99 x 1.25 + 3 = 14.2 > 8 in both jobs. TI2V-5B job 720p A=5: q4 3.40 x 1.25 + 5 = 9.26 > 8.
//     job 480p A=2: f16 13.6 no, q8 9.04 no, q6 4.35 x 1.25 + 2 = 7.43 <= 8 and RAM 9.58 x 1.1 + 4 = 14.5 <= 32
//     -> 5B q6_k @cuda fits-offload, 832x480 about 2 s (49 frames), needs 7.43 of 8. Serves both needs as ONE pick.
//  ORDER ACROSS ENTRIES (VID-1 review 5): every entry's largest clip is tried, in stack order, before any entry's smaller clip. An entry
//     with one clip size only (the 1.3B) counts as a smaller clip. So on 12 and 16 GiB the 5B at 720p wins over the A14B at 480p.
//  nvidia-12 (12 GiB, 32 GiB RAM): pass 1 (720p): A14B q4 8.99 x 1.25 + 5 = 16.24 > 12; TI2V-5B f16 16.6 no, q8 5.63 x 1.25 + 5 = 12.04 > 12,
//     q6 4.35 x 1.25 + 5 = 10.43 <= 12, RAM 14.5 <= 32 -> 5B q6_k @cuda fits-offload, 1280x704 about 5 s (121 frames), needs 10.43 of 12.
//  nvidia-16 (16 GiB, 32 GiB RAM): pass 1: A14B 720p q4 16.24 > 16 (q5 17.56, q6 18.98, q8 22.93 no); TI2V-5B f16 16.6 no, q8 12.04 <= 16,
//     RAM 11.97 x 1.1 + 4 = 17.2 <= 32 -> 5B q8_0 @cuda fits-offload, 1280x704 (121 frames), needs 12.04 of 16. (Before: A14B q5_k_m 480p.)
//  Re-checked: nvidia-24 (A14B 720p q8 first, unchanged), nvidia-8 and amd-8 (pass 1 nothing: A14B 480p-only is the second job and the
//     5B 720p q4 is 9.26 > 8; the 1.3B has one clip and waits for pass 2 where the 5B 480p q6 comes first: unchanged), apple (5B q5 720p, unchanged).
//  amd-8 (Vulkan 8 GiB, Linux, rocm absent): the same numbers as nvidia-8, device vulkan.
//  nvidia-4 (4 GiB card, 16 GiB RAM): the smallest is 1.3B enc q4: 3.40 x 1.25 + 2 = 6.26 > 4 -> nothing fits (reason memory); C marked.
//  apple-silicon-16 (available 10.4, S <= 12): A14B no (q4 at 480p: 14.2). 5B job 720p A=5: f16 no, q8 12.04 no, q6 4.35 x 1.25 + 5 = 10.43 > 10.4
//     no, q5 3.86 x 1.25 + 5 = 9.83 <= 10.4 and S 8.72 <= 12 -> 5B q5_k_m @metal fits-slow, 1280x704 about 5 s (121 frames).
//     A is offered but not marked: C is the mark on Macs until the MLX route (VID-3).
//  cpu-only-16: no graphics card, no Apple chip -> the class "too slow": option A is the single line, C is the mark.
//  intel-mac-16: stable-diffusion.cpp has no build for it -> "no runtime build"; C marked.
// Both needs: nvidia-24 -> two A14B sets (text-to-video q8_0 and image-to-video q8_0, a large download; both hold the same text encoder
//   and VAE, which count once: the two sets alone are 37.1 + 37.1 = 74.2 GB, minus the shared files); nvidia-8, amd-8 and
//   apple -> the same 5B package serves both needs (downloaded once).
// O2 across runs (fetch): run 1 fetches TI2V-5B f16 (17.45 GB, under 20 GB). Run 2 fetches 1.3B with the Q8_0 encoder (9.14 GB). WORKING
//   CORRECTED: the brief paired TI2V-5B q8_0 (12.85 GB) with it, but both sets hold the same umt5-xxl-encoder-Q8_0.gguf (6.04 GB), which a
//   held file is never counted twice for: 12.85 + 9.14 - 6.04 = 15.95 GB, under 20 GB. With 5B f16 first: 17.45 + 9.14 - 6.04 = 20.54 GB
//   > 20 GB -> refused (exit 2, nothing written) without largeDownloadApproved, allowed with it. The A14B q4_k_m set alone (23.2 GB) needs it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { CLASSES, LEAK, listing, makeDeps, ok, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const STACKS = '../../registry/skills/creative-tech-triage/references/stacks/';
const VIDEO = fileURLToPath(new URL(`${STACKS}video.json`, import.meta.url));
const IMAGE = fileURLToPath(new URL(`${STACKS}image.json`, import.meta.url));
const CATALOG_DIR = fileURLToPath(new URL('../../registry/skills/external-skill-catalog/', import.meta.url));
const A14B_T = 'video.a.wan22-t2v-a14b';
const A14B_I = 'video.a.wan22-i2v-a14b';
const TI2V = 'video.a.wan22-ti2v-5b';
const W21 = 'video.a.wan21-t2v-1.3b';
const wanEntries = stack => stack.entries.filter(e => [A14B_T, A14B_I, TI2V, W21].includes(e.id));
const T2V = 'text-to-video';
const I2V = 'image-to-video';
const HUB = '2.4.0';
const TOO_SLOW = 'Not suitable on this computer: it is too slow for generated video without a graphics card or Apple silicon.';

async function run(t, sheet, need, extra = [], stackFile = VIDEO) {
  const { deps, calls } = makeDeps(useDir(t));
  const out = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', stackFile, '--need', need, '--json', ...extra], deps);
  assert.equal(out.code, 0, out.err);
  return { result: JSON.parse(out.out), calls, out: out.out };
}

const shape = result => result.options.map(o => o.letter + (o.recommended ? '*' : '') + (o.needsStep ? '(step)' : '')
  + (o.letter === 'A' ? '[' + o.picks.map(p => `${p.need}:${p.precision}@${p.device}:${p.verdict}`).join(' ') + ']' : ''));

const LETTERS = (a, c = 'C') => [a, 'B(step)', c, 'D'];
// The hand-worked picks, per sheet and need list.
const EXPECTED = {
  'cpu-only-16': { class: 'cpu-only', [T2V]: LETTERS('A[]', 'C*'), [I2V]: LETTERS('A[]', 'C*'), both: LETTERS('A[]', 'C*') },
  'nvidia-8': {
    class: 'nvidia-8gb', [T2V]: LETTERS('A(step)[text-to-video:f16@cuda:fits-offload]', 'C*'), [I2V]: LETTERS('A(step)[image-to-video:f16@cuda:fits-offload]', 'C*'),
    both: LETTERS('A(step)[text-to-video:f16@cuda:fits-offload image-to-video:f16@cuda:fits-offload]', 'C*'),
  },
  'nvidia-12': {
    class: 'nvidia-12gb', [T2V]: LETTERS('A[text-to-video:q6_k@cuda:fits-offload]', 'C*'), [I2V]: LETTERS('A[image-to-video:q6_k@cuda:fits-offload]', 'C*'),
    both: LETTERS('A[text-to-video:q6_k@cuda:fits-offload image-to-video:q6_k@cuda:fits-offload]', 'C*'),
  },
  'nvidia-16': {
    class: 'nvidia-16gb', [T2V]: LETTERS('A[text-to-video:q8_0@cuda:fits-offload]', 'C*'), [I2V]: LETTERS('A[image-to-video:q8_0@cuda:fits-offload]', 'C*'),
    both: LETTERS('A[text-to-video:q8_0@cuda:fits-offload image-to-video:q8_0@cuda:fits-offload]', 'C*'),
  },
  'nvidia-24': {
    class: 'nvidia-24gb', [T2V]: LETTERS('A[text-to-video:q8_0@cuda:fits-offload]', 'C*'), [I2V]: LETTERS('A[image-to-video:q8_0@cuda:fits-offload]', 'C*'),
    both: LETTERS('A[text-to-video:q8_0@cuda:fits-offload image-to-video:q8_0@cuda:fits-offload]', 'C*'),
  },
  'nvidia-4': { class: 'nvidia-4gb', [T2V]: LETTERS('A[]', 'C*'), [I2V]: LETTERS('A[]', 'C*'), both: LETTERS('A[]', 'C*') },
  'apple-silicon-16': {
    class: 'apple-silicon', [T2V]: LETTERS('A[text-to-video:q5_k_m@metal:fits-slow]', 'C*'), [I2V]: LETTERS('A[image-to-video:q5_k_m@metal:fits-slow]', 'C*'),
    both: LETTERS('A[text-to-video:q5_k_m@metal:fits-slow image-to-video:q5_k_m@metal:fits-slow]', 'C*'),
  },
  'amd-8': {
    class: 'amd', [T2V]: LETTERS('A[text-to-video:q6_k@vulkan:fits-offload]', 'C*'), [I2V]: LETTERS('A[image-to-video:q6_k@vulkan:fits-offload]', 'C*'),
    both: LETTERS('A[text-to-video:q6_k@vulkan:fits-offload image-to-video:q6_k@vulkan:fits-offload]', 'C*'),
  },
};

for (const [sheet, want] of Object.entries(EXPECTED)) {
  for (const [label, need] of [[T2V, T2V], [I2V, I2V], ['both', `${T2V},${I2V}`]]) {
    test(`shipped video stack on ${sheet} for ${label}: the expected option list, A to D in order, unverified, no network`, async t => {
      const { result, calls, out } = await run(t, sheet, need);
      assert.equal(result.machineClass, want.class);
      assert.deepEqual(shape(result), want[label]);
      assert.equal(result.options.filter(o => o.recommended).length, 1);
      const a = result.options[0];
      assert.equal(a.verified, false, 'no pilot record for this machine class');
      assert.deepEqual(result.askUser.options.map(o => o.label[0]), ['A', 'B', 'C', 'D']);
      assert.equal(result.askUser.question, 'How should the video clips for this project be made?');
      assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
      assert.doesNotMatch(out, /[A-Za-z]:\\\\|\/home\/|\/Users\//);
    });
  }
}

test('the picks carry the clip, its frame count and the memory the rule counted (worked by hand above)', async t => {
  const want = [
    ['nvidia-24', T2V, { clip: '1280×720, about 5 s', frames: 81, fps: 16, entry: A14B_T, needGiB: 22.93, availableGiB: 24 }],
    ['nvidia-24', I2V, { clip: '1280×720, about 5 s', frames: 81, fps: 16, entry: A14B_I, needGiB: 22.94, availableGiB: 24 }],
    ['nvidia-8', T2V, { clip: '1280×704, about 5 s', frames: 121, fps: 24, entry: 'video.a.wan22-ti2v-5b.comfy', needGiB: 8, availableGiB: 8 }],
    ['nvidia-12', T2V, { clip: '1280×704, about 5 s', frames: 121, fps: 24, entry: TI2V, needGiB: 10.43, availableGiB: 12 }],
    ['nvidia-16', I2V, { clip: '1280×704, about 5 s', frames: 121, fps: 24, entry: TI2V, needGiB: 12.04, availableGiB: 16 }],
    ['amd-8', I2V, { clip: '832×480, about 2 s', frames: 49, fps: 24, makerSize: false, entry: TI2V, needGiB: 7.43, availableGiB: 8 }],
    ['apple-silicon-16', T2V, { clip: '1280×704, about 5 s', frames: 121, fps: 24, entry: TI2V, needGiB: 9.83, availableGiB: 10.4 }],
  ];
  for (const [sheet, need, expect] of want) {
    const { result } = await run(t, sheet, need);
    const pick = result.options[0].picks[0];
    for (const [key, value] of Object.entries(expect)) assert.equal(pick[key], value, `${sheet} ${need} ${key}`);
  }
});

test('the pick says in plain words what the clip is and where the parts sit', async t => {
  const nv = await run(t, 'nvidia-8', T2V);
  assert.match(nv.result.options[0].description, /^Open models make video from a text prompt with Wan 2\.2 TI2V-5B in ComfyUI on the NVIDIA card, with idle parts in system memory \(1280×704, about 5 s per clip: 121 frames at 24 fps\);/);
  const hi = await run(t, 'nvidia-24', I2V);
  assert.match(hi.result.options[0].description, /video from a still image with Wan 2\.2 A14B on the graphics card, idle parts kept in system memory \(1280×720, about 5 s per clip: 81 frames at 16 fps\)/);
  const mac = await run(t, 'apple-silicon-16', T2V);
  assert.match(mac.result.options[0].description, /with Wan 2\.2 TI2V-5B on the Apple graphics chip, slowly with this runtime \(1280×704, about 5 s per clip: 121 frames at 24 fps\)/);
  assert.match(mac.result.options[0].notes.join('\n'), /close other programs first/, 'free memory 6 GiB is below the 9.83 GiB the rule counted');
});

const BELOW_MAKER = /the clip size 832×480 is smaller than the sizes the maker of Wan 2\.2 TI2V-5B supports, so quality may be lower \(unverified\)/;

test('the 8 GB TI2V-5B size 832×480 is below the maker sizes: the card says so wherever that job is offered, and only there', async t => {
  const stack = readJson(VIDEO);
  const nv16 = readJson(sheetPath('nvidia-8'));
  nv16.memoryGiB = 16;
  for (const need of [T2V, I2V]) {
    const card = triage.buildOptions({ sheet: nv16, stack, needs: [need] }).options[0];
    assert.match(card.description, BELOW_MAKER, 'nvidia-8-16 ' + need);
    assert.equal(card.picks[0].makerSize, false);
  }
  const amd = (await run(t, 'amd-8', I2V)).result.options[0];
  assert.match(amd.description, BELOW_MAKER, 'amd-8 ' + I2V);
  assert.equal(amd.picks[0].makerSize, false);
  for (const [sheet, need] of [['nvidia-12', T2V], ['nvidia-16', I2V], ['nvidia-24', T2V], ['apple-silicon-16', T2V]]) {
    const card = (await run(t, sheet, need)).result.options[0];
    assert.doesNotMatch(card.description, /maker/, sheet + ' ' + need + ': a maker size is no reason to say it');
    assert.equal(card.picks[0].makerSize, undefined);
  }
});

test('the stack marks the one job below the maker sizes as data, and every job carries its frame rate with its source', () => {
  const stack = readJson(VIDEO);
  const flagged = stack.entries.flatMap(e => (e.jobs ?? []).filter(j => j.makerSize !== undefined).map(j => e.id + ' ' + j.clip + ' ' + j.makerSize));
  assert.deepEqual(flagged, [TI2V + ' 832×480, about 2 s false']);
  const fps = id => stack.entries.find(e => e.id === id).jobs.map(j => j.fps);
  assert.deepEqual(fps(A14B_T), [16, 16]);
  assert.deepEqual(fps(A14B_I), [16, 16]);
  assert.deepEqual(fps(TI2V), [24, 24]);
  assert.deepEqual(fps(W21), [16]);
  const notes = stack.notes.join('\n');
  assert.match(notes, /sample_fps/);
  assert.match(notes, /--fps/);
  assert.match(notes, /--video-frames/);
  // a job's length in seconds follows from its frames and its rate
  for (const e of wanEntries(stack)) {
    for (const j of e.jobs) {
      const seconds = j.frames / j.fps;
      const stated = /about (\d) s/.exec(j.clip)[1];
      assert.ok(Math.abs(seconds - Number(stated)) < 0.2, e.id + ' ' + j.clip + ': ' + seconds + ' s');
    }
  }
});

test('the video reference states the below-maker fact for 8 GB, the 1280×704 numbers computed by the rule, and the frame rate in the smoke test', () => {
  const page = fs.readFileSync(fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/video.md', import.meta.url)), 'utf8');
  assert.match(page, /832 × 480 is smaller than the sizes the maker of TI2V-5B supports \(1280 × 704 and 704 × 1280\)/);
  assert.match(page, /9\.26 GiB[^.]*more than 8 GiB[^.]*no package at 1280 × 704 fits with the 720p allowance/);
  assert.match(page, /extrapolation[^.]*not in the table/);
  assert.match(page, /89 frames/);
  assert.match(page, /--video-frames 33 --fps <16 for A14B and the 1\.3B model, 24 for the 5B model>/);
});

test('the Wan smoke test gives the 5B model the maker\'s guidance and shift, per model, and names the dark-lower-part case', () => {
  const page = fs.readFileSync(fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/video.md', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const at = page.indexOf('## The Wan smoke test (D29)');
  assert.ok(at >= 0, 'the heading "## The Wan smoke test (D29)" is missing');
  const rest = page.slice(at + 1);
  const next = rest.search(/\n## /);
  const section = next < 0 ? page.slice(at) : page.slice(at, at + 1 + next);
  const fence = /```text\n([^\n]*)\n```/.exec(section);
  assert.ok(fence, 'no ```text block inside the Wan smoke test section');
  const command = fence[1];
  const flags = /<sampling flags: ([^>]*)>/.exec(command);
  assert.ok(flags, 'the command has no <sampling flags: ...> placeholder');
  assert.equal(flags[1], '--cfg-scale 5.0 --flow-shift 5.0 for the 5B model; --steps 10 --high-noise-steps 8 --cfg-scale 3.5 --flow-shift 3.0 for A14B; --cfg-scale 6.0 --flow-shift 3.0 for the 1.3B model');
  const outside = command.replace(flags[0], '');
  assert.ok(!outside.includes('--cfg-scale') && !outside.includes('--flow-shift'), 'a sampling flag sits outside the per-model list');
  assert.ok(section.includes('**The 5B model: `--cfg-scale 5.0 --flow-shift 5.0`.**'));
  assert.match(section, /A clip lit at the top and near black below came from the sampling flags in our 5B pilot, not from the rung or the build/);
});

test('the stack validation wants a positive whole frame rate on every video job and a boolean makerSize', () => {
  const mutate = (id, fn) => { const s = readJson(VIDEO); fn(s.entries.find(e => e.id === id)); return lib.validateStack(s).join(); };
  for (const bad of [undefined, 0, -16, 1.5, '24', Number.NaN, null]) {
    assert.match(mutate(TI2V, e => { if (bad === undefined) delete e.jobs[0].fps; else e.jobs[0].fps = bad; }), /fps must be a positive whole number/, String(bad));
  }
  assert.match(mutate(A14B_T, e => { delete e.jobs[1].fps; }), /832×480, about 5 s: fps must be a positive whole number/);
  assert.match(mutate(W21, e => { delete e.jobs[0].fps; }), /fps must be a positive whole number/);
  assert.match(mutate(TI2V, e => { e.jobs[1].makerSize = 'false'; }), /makerSize must be false when present/);
  assert.match(mutate(TI2V, e => { e.jobs[1].makerSize = true; }), /makerSize must be false when present/);
  assert.equal(mutate(TI2V, e => { e.jobs[1].fps = 24; }), '');
});

test('O2: the A14B sets are above 20 GB and ask their own go-ahead; both needs on the big card download two sets', async t => {
  const stack = readJson(VIDEO);
  const bytes = id => stack.entries.flatMap(e => e.packages ?? []).find(p => p.id === id).files.reduce((s, f) => s + f.bytes, 0);
  const cuda = stack.runtimes[0].builds.find(b => b.backend === 'cuda');
  const one = await run(t, 'nvidia-24', T2V);
  assert.equal(one.result.options[0].setup.downloadBytes, bytes('wan22_t2v_a14b_q8_0') + cuda.bytes + cuda.companion.bytes);
  assert.equal(one.result.options[0].setup.largeDownload, true);
  assert.match(one.result.options[0].description, /this is a large download and needs its own go-ahead/);
  const both = await run(t, 'nvidia-24', `${T2V},${I2V}`);
  // The two A14B sets hold the same text encoder and VAE (same repo, revision and path): those files count once (VID-1 review 3).
  const files = id => stack.entries.flatMap(e => e.packages ?? []).find(p => p.id === id).files;
  const key = f => `${f.repo}@${f.revision}/${f.path}`;
  const shared = files('wan22_t2v_a14b_q8_0').filter(f => files('wan22_i2v_a14b_q8_0').some(g => key(g) === key(f))).reduce((s, f) => s + f.bytes, 0);
  assert.ok(shared > 6e9, 'the encoder and the VAE are shared');
  assert.equal(both.result.options[0].setup.downloadBytes, bytes('wan22_t2v_a14b_q8_0') + bytes('wan22_i2v_a14b_q8_0') - shared + cuda.bytes + cuda.companion.bytes);
  const small = await run(t, 'nvidia-8', `${T2V},${I2V}`);
  assert.equal(small.result.options[0].setup.downloadBytes, bytes('wan22_ti2v_5b_comfy_fp16'), 'one 5B ComfyUI package serves both needs, downloaded once');
  assert.equal(small.result.options[0].setup.largeDownload, false);
});

// ------------------------------------------------------------------------------------------------ O1: the too-slow class

test('O1: without a graphics card or Apple silicon option A is one not-suitable line, said once, and C is the mark', async t => {
  const { result } = await run(t, 'cpu-only-16', `${T2V},${I2V}`);
  const a = result.options[0];
  assert.equal(a.available, false);
  assert.equal(a.description, TOO_SLOW);
  assert.deepEqual(a.picks, []);
  assert.deepEqual(a.notes, [], 'no per-model skip line');
  assert.deepEqual(result.notes.filter(n => /too slow/.test(n)), [TOO_SLOW], 'said once in the notes');
  assert.equal(result.askUser.options[0].description, TOO_SLOW);
  assert.equal(result.options.find(o => o.recommended).letter, 'C');
  assert.deepEqual(result.askUser.options.map(o => o.label[0]), ['A', 'B', 'C', 'D']);
});

test('O1: a card too small for every clip is a memory refusal, not the too-slow class; an Intel Mac has no runtime build', async t => {
  const four = await run(t, 'nvidia-4', T2V);
  assert.equal(four.result.options[0].available, false);
  assert.notEqual(four.result.options[0].description, TOO_SLOW);
  assert.match(four.result.options[0].description, /^Not suitable on this computer: does not fit this computer \(memory\)/);
  // Review finding 3: integrated graphics only (no build for the Intel Mac either) is the too-slow class, one line for any needs.
  for (const need of [T2V, I2V, `${T2V},${I2V}`, 'video-with-audio']) {
    const intel = await run(t, 'intel-mac-16', need);
    assert.equal(intel.result.options[0].description, TOO_SLOW, need);
    assert.match(intel.result.options[0].description, /too slow for generated video/);
    assert.deepEqual(intel.result.options[0].notes, [], `${need}: no per-model skip note`);
    assert.equal(intel.result.options.find(o => o.recommended).letter, need === 'video-with-audio' ? 'B' : 'C');
  }
  const unknown = await run(t, 'unknown-memory', T2V);
  assert.match(unknown.result.options[0].description, /memory of this computer is not determined/);
});

test('without the catalog D is marked for composed motion, and footage marks an offered A or a service', async t => {
  const dir = useDir(t);
  const none = ['--catalog', path.join(dir, 'no-catalog')];
  const coded = await run(t, 'nvidia-24', T2V, none);
  assert.equal(coded.result.options.find(o => o.recommended).letter, 'D');
  const footage = [...none, '--realism', 'yes'];
  const big = await run(t, 'nvidia-24', T2V, footage);
  assert.deepEqual(big.result.options.map(o => o.letter), ['A', 'B', 'D']);
  assert.equal(big.result.options.find(o => o.recommended).letter, 'A');
  const mac = await run(t, 'apple-silicon-16', T2V, footage);
  assert.equal(mac.result.options.find(o => o.recommended).letter, 'A', 'A is offered on the Mac for footage');
  for (const sheet of ['cpu-only-16', 'nvidia-4']) {
    const composed = await run(t, sheet, T2V, none);
    assert.equal(composed.result.options.find(o => o.recommended).letter, 'D', sheet);
  }
  const cpu = await run(t, 'cpu-only-16', T2V, footage);
  assert.equal(cpu.result.options.find(o => o.recommended).letter, 'B', 'a service can make the footage once connected');
  assert.ok(cpu.result.notes.some(n => /external Skill catalog is not installed here/.test(n)), cpu.result.notes.join('\n'));
  const small = await run(t, 'nvidia-4', T2V, footage);
  assert.equal(small.result.options.find(o => o.recommended).letter, 'B');
});

test('a CPU-only laptop marks a service for footage even with the video catalog installed', async t => {
  const { result } = await run(t, 'cpu-only-16', T2V, ['--realism', 'yes']);
  assert.equal(result.options[0].description, TOO_SLOW);
  assert.equal(result.options.find(o => o.recommended).letter, 'B');
  assert.ok(result.options.some(o => o.letter === 'C' && o.available));
});

test('VID-1 review 3: a file two picked sets share counts once on disk too: the room left decides, not the doubled sum', async t => {
  const stack = readJson(VIDEO);
  const pkgs = id => stack.entries.flatMap(e => e.packages ?? []).find(p => p.id === id);
  const key = f => `${f.repo}@${f.revision}/${f.path}`;
  const a = pkgs('wan22_t2v_a14b_q8_0').files;
  const b = pkgs('wan22_i2v_a14b_q8_0').files;
  const sum = fs_ => fs_.reduce((s, f) => s + f.bytes, 0);
  const shared = sum(a.filter(f => b.some(g => key(g) === key(f))));
  const cuda = stack.runtimes[0].builds.find(x => x.backend === 'cuda');
  const build = cuda.bytes + cuda.companion.bytes;
  const once = (sum(a) + sum(b) - shared) * 1.2 + build;
  const twice = (sum(a) + sum(b)) * 1.2 + build;
  const GIB = 2 ** 30;
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.freeDiskGiB = Math.floor((once / GIB + twice / GIB) / 2);
  assert.ok(sheet.freeDiskGiB * GIB > once && sheet.freeDiskGiB * GIB < twice);
  const file = writeJson(useDir(t), 'tight-disk.json', sheet);
  const { deps } = makeDeps(useDir(t));
  const args = ['options', '--sheet', file, '--stack', VIDEO, '--need', `${T2V},${I2V}`, '--json'];
  const coded = await triage.runCli(args, deps);
  assert.equal(coded.code, 0, coded.err);
  assert.equal(JSON.parse(coded.out).options.find(o => o.recommended).letter, 'C');
  const out = await triage.runCli([...args, '--realism', 'yes'], deps);
  assert.equal(out.code, 0, out.err);
  assert.deepEqual(shape(JSON.parse(out.out)), LETTERS('A*[text-to-video:q8_0@cuda:fits-offload image-to-video:q8_0@cuda:fits-offload]'));
});

test('VID-1 review 4: a graphics card with no usable backend gets its own one-line reason, not the too-slow-without-a-card line', async t => {
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.gpuBackends.cuda = 'absent';
  sheet.gpuBackends.vulkan = 'absent';
  const file = writeJson(useDir(t), 'no-backend.json', sheet);
  const { deps } = makeDeps(useDir(t));
  const out = await triage.runCli(['options', '--sheet', file, '--stack', VIDEO, '--need', `${T2V},${I2V}`, '--json'], deps);
  assert.equal(out.code, 0, out.err);
  const a = JSON.parse(out.out).options[0];
  const LINE = 'Not suitable on this computer: the graphics card has no usable driver or backend for stable-diffusion.cpp (cuda, vulkan); generated video is too slow on the processor alone.';
  assert.equal(a.available, false);
  assert.equal(a.description, LINE);
  assert.deepEqual(a.picks, []);
  assert.deepEqual(a.notes, []);
  assert.notEqual(a.description, TOO_SLOW);
});

test('review 3: a dedicated card with no runtime build for its OS gets the no-backend line once, for any needs, with no per-model notes', async t => {
  const sheet = readJson(sheetPath('nvidia-8'));
  // The runtime has no linux CUDA build, and vulkan is absent: the card has no build to run on at all (no device option).
  sheet.os.family = 'linux';
  sheet.gpuBackends.cuda = 'present';
  sheet.gpuBackends.vulkan = 'absent';
  const file = writeJson(useDir(t), 'no-build.json', sheet);
  for (const need of [T2V, I2V, `${T2V},${I2V}`, 'video-with-audio']) {
    const { deps } = makeDeps(useDir(t));
    const out = await triage.runCli(['options', '--sheet', file, '--stack', VIDEO, '--need', need, '--json'], deps);
    assert.equal(out.code, 0, out.err);
    const a = JSON.parse(out.out).options[0];
    if (need === 'video-with-audio') {
      assert.match(a.description, /memory/); // CUDA is present, but the ComfyUI package cannot fit.
    } else {
      assert.match(a.description, /^Not suitable on this computer: the graphics card has no usable driver or backend for stable-diffusion\.cpp \(cuda, vulkan\)/, need);
      assert.deepEqual(a.notes, [], need);
    }
    assert.deepEqual(a.picks, []);
  }
});

// ------------------------------------------------------------------------------------------------ the other options

test('option B names the hosted services and says what is sent; option D is composed motion, not photoreal footage', async t => {
  const { result } = await run(t, 'nvidia-8', T2V);
  const b = result.options.find(o => o.letter === 'B');
  assert.match(b.description, /^Higgsfield for video from a text prompt, Kling for video from a text prompt and Comfy Cloud for video from a text prompt work on their own servers, so your prompt and any input image are sent to them and you pay them per use;/);
  assert.match(b.description, /without native audio/);
  assert.doesNotMatch(b.description.replace('without native audio', ''), /\b(?:sound|audio)\b/i);
  assert.deepEqual(b.services.map(s => s.server), ['higgsfield', 'klingai', 'comfy-cloud']);
  const d = result.options.find(o => o.letter === 'D');
  assert.match(d.description, /Quality: composed motion, not photoreal footage/);
  const connected = await run(t, 'cpu-only-16', T2V, ['--connected', 'higgsfield']);
  assert.match(connected.result.options.find(o => o.letter === 'B').description, /^Higgsfield makes video from a text prompt on its own servers/);
});

test('option C points at video entries of the catalog, shows their licence as the catalog states it, and says it is composed motion', async t => {
  const { result } = await run(t, 'cpu-only-16', `${T2V},${I2V}`);
  const c = result.options.find(o => o.letter === 'C');
  const catalog = readJson(CATALOG_DIR + 'entries/video.json').entries;
  const sources = readJson(CATALOG_DIR + 'sources.json').sources;
  const stack = readJson(VIDEO);
  const ce = stack.entries.find(e => e.option === 'C');
  assert.equal(ce.catalog.domain, 'video');
  assert.ok(ce.catalog.entries.includes('hyperframes/hyperframes'));
  for (const id of ce.catalog.entries) {
    const entry = catalog.find(x => x.id === id);
    assert.ok(entry && entry.visible === true && entry.option === 'C', id);
    assert.ok(sources[entry.source].commit, id);
  }
  assert.equal(c.catalog.filter(x => x.entry === ce.id).length, ce.catalog.entries.length);
  assert.equal(c.catalog.filter(x => x.entry === 'video.c.shader-art').length, 2);
  assert.match(c.description, /licence: .*Apache-2\.0/);
  assert.match(c.description, /Quality: composed motion \(HTML, titles and motion graphics\), not photoreal footage/);
  assert.match(ce.label, /not photoreal/);
});

test('a C pointer to another domain is not resolved', async t => {
  const other = readJson(VIDEO);
  for (const e of other.entries.filter(x => x.option === 'C')) e.catalog.domain = 'image';
  const { result } = await run(t, 'nvidia-8', T2V, [], writeJson(useDir(t), 'other.json', other));
  assert.deepEqual(result.options.map(o => o.letter), ['A', 'B', 'D']);
});

// A plan step id, a decision id or a plan or ADR number; SHA-256 and GPL-3.0 are not step ids.
const STEP_ID = /\b(?!SHA-|LTX-2\.x Community License Agreement\b)[A-Z]{2,5}-\d+\b(?!\.\d)|\b[OD]\d{1,2}\b|\bPlan \d+|\bADR \d+/;
const NEED_ID = /(?<![\w/.-])(?:text-to-video|image-to-video|video-with-audio)(?![\w/.-])/;

test('no printed card, note or ask-user field names a plan step or a raw need id, on every machine class and video need', async t => {
  for (const sheet of [...CLASSES, 'intel-mac-16', 'unknown-memory']) {
    for (const need of [T2V, I2V, `${T2V},${I2V}`, 'video-with-audio']) {
      for (const extra of [[], ['--use', 'personal', '--connected', 'higgsfield,klingai']]) {
        const { deps } = makeDeps(useDir(t));
        const text = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', VIDEO, '--need', need, ...extra], deps);
        assert.equal(text.code, 0, text.err);
        assert.doesNotMatch(text.out, STEP_ID, `${sheet} ${need} (text)`);
        const { result } = await run(t, sheet, need, extra);
        const said = [...result.notes, ...result.options.flatMap(o => [o.label, o.description, ...o.notes, o.needsStep ?? '']),
          ...(result.askUser ? [result.askUser.question, ...result.askUser.options.flatMap(o => [o.label, o.description])] : [])].join('\n');
        assert.doesNotMatch(said, STEP_ID, `${sheet} ${need}`);
        assert.doesNotMatch(said, NEED_ID, `${sheet} ${need}: needs in plain words`);
        assert.doesNotMatch(said, /\)\s*\(/, `${sheet} ${need}: no doubled bracket`);
      }
    }
  }
});

// ------------------------------------------------------------------------------------------------ usage errors

test('a need of another modality is refused with "not a video need", and a video need is refused on the image stack', async t => {
  const { deps } = makeDeps(useDir(t));
  const wrong = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', VIDEO, '--need', 'image'], deps);
  assert.equal(wrong.code, 2);
  assert.match(wrong.err, /^not a video need: image; use text-to-video, image-to-video/);
  const music = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', VIDEO, '--need', 'music'], deps);
  assert.match(music.err, /not a video need/);
  const back = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', IMAGE, '--need', T2V], deps);
  assert.equal(back.code, 2);
  assert.match(back.err, /not an image need: text-to-video/);
  const unknown = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', VIDEO, '--need', 'video'], deps);
  assert.match(unknown.err, /unknown need: video; use .*text-to-video, image-to-video/);
});

// ------------------------------------------------------------------------------------------------ the stack itself

const packagesOf = stack => stack.entries.filter(e => e.option === 'A').flatMap(e => e.packages);

test('shipped video stack: validates, every file pinned by a 40-character revision and SHA-256, from an allowed source, no pickle (D23, D26)', () => {
  const stack = readJson(VIDEO);
  assert.deepEqual(lib.validateStack(stack), []);
  assert.equal(stack.modality, 'video');
  assert.deepEqual(stack.entries.filter(e => e.option === 'A').map(e => e.id), [A14B_T, A14B_I, TI2V, W21, 'video.a.fastmetal-5b', 'video.a.fastmetal-14b', 'video.a.ltx25.int8-comfy', 'video.a.wan22-ti2v-5b.comfy', 'video.a.minimax-h3.comfy', 'video.a.ltx25.sdcpp']);
  for (const e of wanEntries(stack)) {
    assert.equal(e.licence.spdx, 'Apache-2.0');
    assert.equal(e.licence.commercial, 'yes');
    assert.equal(e.makerGated, false);
    assert.deepEqual(e.pilots, []);
    assert.equal(e.fit, 'largest-component');
    for (const p of e.packages) {
      assert.deepEqual(p.files.map(f => f.slot).sort(), e.id === W21 || e.id === TI2V
        ? ['diffusion_model', 't5xxl', 'vae'] : ['diffusion_model', 'high_noise_diffusion_model', 't5xxl', 'vae'], p.id);
      for (const f of p.files) {
        assert.match(f.revision, /^[0-9a-f]{40}$/);
        assert.match(f.sha256, /^[0-9a-f]{64}$/);
        assert.equal(f.gated, false);
        assert.ok(/\.(gguf|safetensors)$/.test(f.path), f.path);
        assert.ok(fetchStack.repoAllowed(f.repo, e, stack.modality), f.repo);
        assert.ok(!/^Wan-AI\//.test(f.repo), 'the maker repositories hold pickle files and are not a source');
      }
    }
  }
  assert.deepEqual(packagesOf(stack).filter(p => /^wan22_(t2v|i2v)_a14b/.test(p.id)).map(p => p.precision), ['q8_0', 'q6_k', 'q5_k_m', 'q4_k_m', 'q8_0', 'q6_k', 'q5_k_m', 'q4_k_m']);
  assert.deepEqual(packagesOf(stack).filter(p => /^wan22_ti2v/.test(p.id)).map(p => p.precision), ['f16', 'q8_0', 'q6_k', 'q5_k_m', 'q4_k_m', 'f16']);
  assert.deepEqual(stack.entries.find(e => e.id === W21).packages.map(p => p.precision), ['f16', 'f16']);
});

test('shipped video stack: Wan shares the image runtime pin and flags; ComfyUI is user-managed', () => {
  const stack = readJson(VIDEO);
  const image = readJson(IMAGE);
  assert.deepEqual(stack.runtimes.map(r => r.id), ['stable-diffusion-cpp', 'comfyui', 'fastmetal']);
  assert.deepEqual(stack.runtimes[0], image.runtimes.find(r => r.id === 'stable-diffusion-cpp'));
  assert.equal(stack.runtimes[1].delivery, 'user-managed');
  for (const e of wanEntries(stack)) {
    assert.equal(e.flags.diffusion_model, '--diffusion-model');
    assert.equal(e.flags.t5xxl, '--t5xxl');
    assert.equal(e.flags.vae, '--vae');
    assert.equal(e.runtime, 'stable-diffusion-cpp');
  }
  assert.equal(stack.entries.find(e => e.id === A14B_T).flags.high_noise_diffusion_model, '--high-noise-diffusion-model');
  assert.equal(stack.entries.find(e => e.id === A14B_I).flags.init_image, '-i');
  assert.equal(stack.entries.find(e => e.id === A14B_T).promptGuide, 'generative-media-prompting/references/models/wan22-a14b.md');
  assert.equal(stack.entries.find(e => e.id === TI2V).promptGuide, 'generative-media-prompting/references/models/wan22-a14b.md');
  assert.equal(stack.entries.find(e => e.id === W21).promptGuide, 'generative-media-prompting/references/models/wan21-1-3b.md');
  assert.ok(stack.notes.some(n => /heuristic/i.test(n) && /largest/.test(n)), 'the fit rule is stated once, labelled a heuristic');
});

test('shipped video stack: the jobs are ordered largest clip first, frames follow 4n+1, and the allowances are the estimates of the research', () => {
  const stack = readJson(VIDEO);
  const jobs = id => stack.entries.find(e => e.id === id).jobs;
  assert.deepEqual(jobs(A14B_T), [{ clip: '1280×720, about 5 s', frames: 81, fps: 16, activationGiB: 5 }, { clip: '832×480, about 5 s', frames: 81, fps: 16, activationGiB: 3 }]);
  assert.deepEqual(jobs(A14B_I), jobs(A14B_T));
  assert.deepEqual(jobs(TI2V), [{ clip: '1280×704, about 5 s', frames: 121, fps: 24, activationGiB: 5 }, { clip: '832×480, about 2 s', frames: 49, fps: 24, makerSize: false, activationGiB: 2 }]);
  assert.deepEqual(jobs(W21), [{ clip: '832×480, about 2 s', frames: 33, fps: 16, activationGiB: 2 }]);
  for (const e of wanEntries(stack)) for (const j of e.jobs) assert.equal((j.frames - 1) % 4, 0);
});

test('shipped video stack: the maker, licence and evidence of every entry are recorded; the stack page is generated and current', async () => {
  const stack = readJson(VIDEO);
  for (const e of wanEntries(stack)) {
    assert.match(e.maker, /^Wan-AI\/Wan2\.[12]-/);
    assert.equal(e.evidence.status, 'verified-listing');
    assert.equal(e.evidence.readOn, '2026-11-30');
    assert.deepEqual(e.speed, { cpu: 'not offered', gpu: 'not measured', evidence: 'none' });
  }
  const { deps } = makeDeps(path.dirname(VIDEO));
  const check = await triage.runCli(['page', 'video.json', '--check'], deps);
  assert.equal(check.code, 0, check.err);
  const page = fs.readFileSync(VIDEO.replace(/\.json$/, '.md'), 'utf8');
  assert.match(page, /\| high_noise_diffusion_model \|/);
  assert.match(page, /\| t5xxl \|/);
  assert.match(page, /catalog entries .* in external-skill-catalog entries\/video\.json/);
});

test('the stack validation refuses a largest-component entry without usable jobs, and the new slots are known', () => {
  const mutate = fn => { const s = readJson(VIDEO); fn(s.entries.find(e => e.id === TI2V)); return lib.validateStack(s).join(); };
  assert.match(mutate(e => { delete e.jobs; }), /jobs must be a non-empty list/);
  assert.match(mutate(e => { e.jobs = []; }), /jobs must be a non-empty list/);
  assert.match(mutate(e => { e.jobs[0].activationGiB = 0; }), /activationGiB must be a positive number/);
  assert.match(mutate(e => { e.jobs[0].activationGiB = '5'; }), /activationGiB must be a positive number/);
  assert.match(mutate(e => { e.jobs[1].activationGiB = Number.NaN; }), /activationGiB must be a positive number/);
  assert.match(mutate(e => { delete e.jobs[0].clip; }), /a job needs a clip/);
  assert.match(mutate(e => { e.jobs[0].clip = '  '; }), /a job needs a clip/);
  assert.match(mutate(e => { e.jobs[0].frames = 80; }), /frames must be 4n\+1/);
  assert.match(mutate(e => { e.fit = 'sum'; }), /fit must be largest-component/);
  assert.match(mutate(e => { e.packages[0].files[0].slot = 'clip_vision'; }), /slot must be one of/);
  assert.match(mutate(e => { e.packages[0].files[0].slot = 'text_encoder'; }), /text_encoder slot is for ComfyUI entries only/);
  assert.equal(mutate(() => {}), '');
});

test('review 4: a video entry needs fit, valid jobs and exactly one file per slot (both experts for A14B)', () => {
  const mutate = (id, fn) => { const s = readJson(VIDEO); fn(s.entries.find(e => e.id === id)); return lib.validateStack(s).join(); };
  assert.match(mutate(A14B_T, e => { delete e.fit; }), /fit must be largest-component/);
  assert.match(mutate(A14B_T, e => { delete e.fit; delete e.jobs[0].activationGiB; }), /fit must be largest-component/);
  assert.match(mutate(A14B_T, e => { delete e.jobs[0].activationGiB; }), /activationGiB must be a positive number/);
  assert.match(mutate(TI2V, e => { e.jobs[0].frames = 1.5; }), /frames must be 4n\+1/);
  assert.match(mutate(TI2V, e => { e.packages[0].files.push({ ...e.packages[0].files[0] }); }), /more than one diffusion_model file/);
  assert.match(mutate(TI2V, e => { e.packages[0].files = e.packages[0].files.filter(f => f.slot !== 'vae'); }), /needs exactly one vae file|no vae file/);
  assert.match(mutate(A14B_T, e => { e.packages[0].files = e.packages[0].files.filter(f => f.slot !== 'high_noise_diffusion_model'); }), /exactly one high_noise_diffusion_model/);
  assert.match(mutate(A14B_T, e => { e.packages[1].files = e.packages[1].files.filter(f => f.slot !== 'diffusion_model'); }), /exactly one diffusion_model/);
});

test('review 5: a video file pin needs a 40-character lowercase revision, an allowed source and a gguf or safetensors path', () => {
  const mutate = fn => { const s = readJson(VIDEO); fn(s.entries.find(e => e.id === TI2V).packages[0].files[0], s); return lib.validateStack(s).join(); };
  assert.match(mutate(f => { f.revision = 'main'; }), /40-character lowercase/);
  assert.match(mutate(f => { f.revision = f.revision.toUpperCase(); }), /40-character lowercase/);
  assert.match(mutate(f => { f.repo = 'someone-else/gguf'; }), /D23: .*someone-else\/gguf.* not from the maker or an allowed source/);
  assert.match(mutate(f => { f.path = 'model.bin'; }), /\.gguf or \.safetensors/);
  assert.equal(mutate(f => { f.repo = 'Wan-AI/Wan2.2-TI2V-5B'; f.path = 'wan2.2_ti2v_5B_fp16.safetensors'; }), '', 'the maker repository, exactly');
  assert.match(mutate(f => { f.repo = 'wan-ai/Wan2.2-TI2V-5B'; }), /not from the maker or an allowed source/);
});

test('D26: no pickle file in any pinned video file, and the validation refuses one', () => {
  const stack = readJson(VIDEO);
  const paths = packagesOf(stack).flatMap(p => p.files).map(f => f.path);
  assert.ok(paths.every(p => /\.(gguf|safetensors|json)$/.test(p) || p === 'tokenizer/spiece.model'), paths.join());
  for (const bad of ['Wan2.1_VAE.pth', 'models_t5_umt5-xxl-enc-bf16.pth', 'model.ckpt', 'x/weights.pt', 'pytorch_model.bin']) {
    const broken = readJson(VIDEO);
    broken.entries[0].packages[0].files[0].path = bad;
    assert.match(lib.validateStack(broken).join(), /D26: .* is a pickle file/, bad);
  }
});

// ------------------------------------------------------------------------------------------------ the fetch: D20 to D26 and O2

const ACCEPT = (entry, licence = 'Apache License 2.0', on = '2026-11-30') => ({ entry, licence, on });
const RECORD = (over = {}) => ({ pick: 'A', answeredBy: 'user', route: 'stable-diffusion-cpp', licenceAccepted: [A14B_T, A14B_I, TI2V, W21].map(id => ACCEPT(id)), ...over });

function project(t, { record = RECORD(), stack = readJson(VIDEO) } = {}) {
  const cwd = useDir(t);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  writeJson(cwd, 'proj/media/project.json', { triage: { video: record } });
  return { cwd, stackFile, stack };
}

/** Fakes of uvx, tar, unzip and the downloader for video files; nothing real runs and no model file exists. */
function fakes(stack) {
  const store = new Map();
  const rows = new Map(packagesOf(stack).flatMap(p => p.files).map(f => [`${f.repo}/${f.path}`, f]));
  const builds = new Map(stack.runtimes.flatMap(r => r.builds.flatMap(b => b.companion ? [[b.asset, b], [b.companion.asset, b.companion]] : [[b.asset, b]])));
  return {
    store,
    run: async (cmd, args, opts) => {
      assert.ok(Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0);
      if (cmd === 'tar' || cmd === 'unzip') return ok();
      assert.equal(cmd, 'uvx');
      const at = args.indexOf('hf');
      if (args[at + 1] === 'models') return ok(JSON.stringify({ id: args[at + 3], gated: false }));
      const [repo, file] = [args[at + 2], args[at + 3]];
      const row = rows.get(`${repo}/${file}`);
      const target = path.join(args[at + 7], ...file.split('/'));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, 'stand-in');
      store.set(target, { bytes: row.bytes, sha256: row.sha256 });
      return ok();
    },
    download: async (url, dest) => {
      const asset = decodeURIComponent(url.split('/').pop());
      fs.writeFileSync(dest, 'stand-in');
      store.set(dest, { bytes: builds.get(asset).bytes, sha256: builds.get(asset).sha256 });
    },
    hashFile: async f => {
      const found = store.get(f);
      if (!found) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return found;
    },
  };
}

function setup(t, options = {}) {
  const p = project(t, options.project);
  const f = fakes(p.stack);
  const rename = (from, to) => {
    fs.renameSync(from, to);
    if (f.store.has(from)) { f.store.set(to, f.store.get(from)); f.store.delete(from); }
  };
  const { deps, calls } = makeDeps(p.cwd, {
    run: f.run, download: f.download, hashFile: f.hashFile, rename, platform: 'linux',
    listArchive: async () => ({ members: [{ name: 'bin/sd-cli', type: 'file' }] }),
    resolve: cmd => `/fake/bin/${cmd}`, isFile: file => String(file).startsWith('/fake/bin/'),
  });
  const fetch = (extra = []) => fetchStack.runCli(['--stack', p.stackFile, '--project', 'proj', '--hub-version', HUB, ...extra], deps);
  const record = () => JSON.parse(fs.readFileSync(path.join(p.cwd, 'proj/media/project.json'), 'utf8'));
  const approve = () => writeJson(p.cwd, 'proj/media/project.json', { triage: { video: { ...RECORD(), largeDownloadApproved: true } } });
  return { ...p, f, deps, calls, fetch, record, approve };
}

const downloads = calls => calls.run.filter(([cmd, args]) => cmd === 'uvx' && args.includes('download'));
const GB = n => Math.round(n / 1e7) / 100;

async function refused(t, options, extra, pattern, code = 2) {
  const s = setup(t, options);
  const before = listing(s.cwd);
  const res = await s.fetch(extra);
  assert.equal(res.code, code, res.out + res.err);
  assert.match(res.err, pattern);
  assert.deepEqual(listing(s.cwd), before, 'a refusal writes nothing');
  assert.doesNotMatch(res.err + res.out, LEAK);
  assert.equal(downloads(s.calls).length + s.calls.download.length, 0);
  return s;
}

test('O2 across runs: the Wan 2.2 5B set fits under 20 GB, the next set that would pass 20 GB in all is refused until the go-ahead', async t => {
  const stack = readJson(VIDEO);
  const total = id => packagesOf(stack).find(p => p.id === id).files.reduce((s, f) => s + f.bytes, 0);
  assert.equal(GB(total('wan22_ti2v_5b_f16')), 17.45);
  assert.equal(GB(total('wan21_t2v_1_3b_umt5_q8_0')), 9.14);
  const s = setup(t);
  const first = await s.fetch(['--entry', TI2V, '--package', 'wan22_ti2v_5b_f16']);
  assert.equal(first.code, 0, first.out + first.err);
  assert.equal(downloads(s.calls).length, 3, 'diffusion model, text encoder and VAE');
  const before = listing(s.cwd);
  const second = await s.fetch(['--entry', W21, '--package', 'wan21_t2v_1_3b_umt5_q8_0']);
  assert.equal(second.code, 2, second.out + second.err);
  assert.match(second.err, /the project already holds 17\.45 GB for video and this run adds 3\.09 GB, 20\.54 GB in all, above 20 GB/);
  assert.deepEqual(listing(s.cwd), before, 'nothing written by the refusal');
  assert.equal(downloads(s.calls).length, 3);
  s.approve();
  const third = await s.fetch(['--entry', W21, '--package', 'wan21_t2v_1_3b_umt5_q8_0']);
  assert.equal(third.code, 0, third.out + third.err);
  assert.equal(downloads(s.calls).length, 5, 'the shared Q8 encoder is held already: only the new DiT and VAE are fetched');
});

test('O2: a held file that two sets share is counted once, so 5B Q8_0 then 1.3B (Q8_0 encoder) stays under 20 GB', async t => {
  const s = setup(t);
  assert.equal((await s.fetch(['--entry', TI2V, '--package', 'wan22_ti2v_5b_q8_0'])).code, 0);
  const second = await s.fetch(['--entry', W21, '--package', 'wan21_t2v_1_3b_umt5_q8_0']);
  assert.equal(second.code, 0, second.out + second.err);
  const other = await s.fetch(['--entry', W21, '--package', 'wan21_t2v_1_3b_umt5_q4_k_m']);
  assert.equal(other.code, 0, other.out + other.err);
});

test('O2: the A14B Q4_K_M set alone is 23.2 GB and needs its own go-ahead, in one run', async t => {
  const refusal = await refused(t, {}, ['--entry', A14B_T, '--package', 'wan22_t2v_a14b_q4_k_m'], /the download is 23\.21 GB, above 20 GB, and needs its own go-ahead/);
  refusal.approve();
  const done = await refusal.fetch(['--entry', A14B_T, '--package', 'wan22_t2v_a14b_q4_k_m']);
  assert.equal(done.code, 0, done.out + done.err);
  assert.equal(downloads(refusal.calls).length, 4, 'two experts, the text encoder and the VAE');
});

test('fetch with a sheet takes the video fit: the 8 GiB card picks the Q6_K 5B set; an explicit set that does not fit, or no card at all, is refused', async t => {
  const s = setup(t);
  const dry = await s.fetch(['--entry', TI2V, '--sheet', sheetPath('nvidia-8'), '--dry-run']);
  assert.equal(dry.code, 0, dry.err);
  assert.match(dry.out, /Wan2\.2-TI2V-5B-Q6_K\.gguf/);
  assert.doesNotMatch(dry.out, /Q8_0\.gguf/);
  assert.equal(s.calls.run.length + s.calls.download.length, 0);
  const big = await s.fetch(['--entry', A14B_T, '--sheet', sheetPath('nvidia-24'), '--runtime', '--dry-run', '--package', 'wan22_t2v_a14b_q8_0']);
  assert.equal(big.code, 2, 'above 20 GB without the go-ahead');
  await refused(t, {}, ['--entry', TI2V, '--sheet', sheetPath('nvidia-8'), '--package', 'wan22_ti2v_5b_q8_0', '--dry-run'], /does not fit this computer \(memory\)/);
  await refused(t, {}, ['--entry', TI2V, '--sheet', sheetPath('cpu-only-16'), '--dry-run'], /does not fit this computer \(too-slow\)/);
  await refused(t, {}, ['--entry', TI2V, '--sheet', sheetPath('cpu-only-16'), '--package', 'wan22_ti2v_5b_q4_k_m', '--dry-run'], /does not fit this computer \(too-slow\)/);
});

test('D20, D22, D23 and D26 for video: no consent, a licence not accepted, a foreign repository, a branch and a pickle are refused before anything runs', async t => {
  await refused(t, { project: { record: RECORD({ answeredBy: 'timeout' }) } }, ['--entry', TI2V, '--package', 'wan22_ti2v_5b_q4_k_m'], /timeout is not consent/);
  await refused(t, { project: { record: RECORD({ licenceAccepted: [ACCEPT(A14B_T)] }) } }, ['--entry', TI2V, '--package', 'wan22_ti2v_5b_q4_k_m'], /the licence of Wan 2\.2 TI2V-5B/);
  const other = readJson(VIDEO);
  const foreign = other.entries.find(e => e.id === TI2V).packages[4].files[1];
  // A path of its own, so the target-collision check (dfd733e0) does not fire before D23.
  Object.assign(foreign, { repo: 'someone-else/umt5-xxl-encoder-gguf', path: 'foreign-umt5.gguf' });
  await refused(t, { project: { stack: other } }, ['--entry', TI2V, '--package', 'wan22_ti2v_5b_q4_k_m'], /D23: .*someone-else.umt5-xxl-encoder-gguf.* not from the maker or an allowed source/, 1);
  const branch = readJson(VIDEO);
  Object.assign(branch.entries.find(e => e.id === TI2V).packages[4].files[2], { revision: 'main', path: 'branch-vae.safetensors' });
  await refused(t, { project: { stack: branch } }, ['--entry', TI2V, '--package', 'wan22_ti2v_5b_q4_k_m'], /D23: .* not pinned to a 40-character lowercase commit/, 1);
  const pickle = readJson(VIDEO);
  pickle.entries.find(e => e.id === W21).packages[0].files[2].path = 'Wan2.1_VAE.pth';
  const res = await fetchStack.runCli(['--stack', writeJson(useDir(t), 's.json', pickle), '--project', 'proj', '--entry', W21, '--dry-run'], makeDeps(useDir(t)).deps);
  assert.equal(res.code, 1, 'the stack no longer validates (D26)');
  assert.match(res.err, /D26: .* is a pickle file/);
});

test('the maker repository itself is allowed only by its exact name', () => {
  const stack = readJson(VIDEO);
  const e = stack.entries.find(x => x.id === TI2V);
  assert.equal(fetchStack.repoAllowed('Wan-AI/Wan2.2-TI2V-5B', e, 'video'), true);
  assert.equal(fetchStack.repoAllowed('Wan-AI/Wan2.2-T2V-A14B', e, 'video'), false);
  assert.equal(fetchStack.repoAllowed('QuantStack/anything', e, 'video'), true, 'an allowed owner');
});

// A connected video service the stack does not list (`--service "<name>=<needs>"`).
const cardOfB = result => result.options.find(o => o.letter === 'B');

test('--service (video): only an unlisted service makes option B available, and says what may be sent to it', async t => {
  const { result } = await run(t, 'nvidia-8', 'text-to-video', ['--service', 'Example Pictures=text-to-video']);
  const b = cardOfB(result);
  assert.equal(b.available, true);
  assert.deepEqual(b.services.filter(s => s.connected).map(s => [s.label, s.unlisted]), [['Example Pictures', true]]);
  assert.match(b.description, /Example Pictures is a connected service that makes .*, so your prompt and any input image may be sent to it; already connected; cost and terms not checked\.$/);
  assert.ok(result.askUser.options.some(o => o.label.startsWith('B. Connected services')));
});

test('--service (video): it stands beside a listed service', async t => {
  const { result } = await run(t, 'nvidia-8', 'text-to-video', ['--connected', 'higgsfield', '--service', 'Example Pictures=text-to-video']);
  const b = cardOfB(result);
  assert.equal(b.services.filter(s => s.connected).length, 2);
  assert.match(b.description, /on its own servers/);
  assert.match(b.description, /Example Pictures: cost and terms not checked/);
});

test('--service (video): a need of another kind of work is a usage error', async t => {
  const { deps } = makeDeps(useDir(t));
  const out = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', VIDEO, '--need', 'text-to-video', '--service', 'Example Pictures=image'], deps);
  assert.equal(out.code, 2);
  assert.match(out.err, /--service: unknown need: image/);
});

// Four users with four sets of connected services: the card names as connected exactly what that user has.
for (const [who, args, connected] of [
  ['nothing connected', [], []],
  ['Higgsfield only', ['--connected', 'higgsfield'], ['Higgsfield']],
  ['an unlisted service only', ['--service', `Example Pictures=${T2V}`], ['Example Pictures']],
  ['Higgsfield and an unlisted service', ['--connected', 'higgsfield', '--service', `Example Pictures=${T2V}`], ['Higgsfield', 'Example Pictures']],
]) {
  test(`connected services (video): ${who}`, async t => {
    const { result } = await run(t, 'nvidia-8', T2V, args);
    const b = cardOfB(result);
    assert.deepEqual(b.services.filter(s => s.connected).map(s => s.label.replace(/ \([^()]*\)$/, '')), connected);
    assert.equal(b.available, connected.length > 0);
    assert.equal(/already connected/.test(b.description), connected.length > 0);
    if (!connected.length) return assert.match(b.description, /first steps?: /);
    for (const name of ['Higgsfield', 'Kling', 'Comfy', 'Example Pictures']) {
      assert.equal(b.description.includes(name), connected.some(c => c.startsWith(name)), name);
    }
  });
}
