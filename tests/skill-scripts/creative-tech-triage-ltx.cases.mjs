// Hand-worked option lists for synced audio (A local, B Comfy Cloud connect step, D coding;
// * recommended, D cannot supply synced footage). Each row is ComfyUI present / absent.
// nvidia-24:        A* B D / A*(install step) B D
// nvidia-16:        A(empty) B* D / same (32 GiB system memory; parked files need about 44.68 GiB)
// nvidia-8:         A(empty) B* D / same
// apple-silicon-16: A(empty) B* D / same
// amd-8:            A(empty) B* D / same
// cpu-only-16:      A(empty) B* D / same
// A 16 GiB CUDA card with sufficient RAM fits with offload. Ordinary video still picks Wan.
// Fit heuristic, read 2026-12-01: https://github.com/NeoAnthropocene/agents-united/blob/823db53d8e6f227d9ee596b51cefaee1f22bfc63/docs/research/2026-11-skill-gap/video-stack-research.md
// Package budget from https://huggingface.co/Lightricks/LTX-2.5/tree/69ecadd4932572caf956135d41cbcdbd697aa442 (read 2026-12-01).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildOptions, runCli } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { runCli as fetchStack } from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { validateStack } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { fitTable } from '../../registry/skills/creative-tech-triage/scripts/hf-fit.mjs';
import { listing, makeDeps, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const video = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/video.json', import.meta.url));
const id = 'video.a.ltx25.int8-comfy';
const need = 'video-with-audio';
const sheets = ['nvidia-24', 'nvidia-16', 'nvidia-8', 'apple-silicon-16', 'amd-8', 'cpu-only-16'];
const found = { status: 'found', via: 'folder', version: null };
const find = stack => stack.entries.find(e => e.id === id);

const revision = '69ecadd4932572caf956135d41cbcdbd697aa442';
const evidence = "sizes and SHA-256 from the maintainer's signed-in listing of the gated repository, read 2026-12-01 at revision 69ecadd4...; not downloaded, not verified against the bytes";

test('candidate pins match the two-stage distilled workflow and the gated maker listing', () => {
  const stack = readJson(video);
  const e = find(stack);
  assert.equal(e.status, 'candidate');
  assert.equal(e.evidence.status, evidence);
  assert.equal(e.packages.length, 1);
  const files = e.packages[0].files;
  assert.deepEqual(files.map(f => [f.slot, f.bytes]), [
    ['diffusion_model', 21504034224], ['llm', 15372969374], ['vae', 1472223346],
    ['audio_vae', 364866540], ['upscaler', 995778752],
  ]);
  for (const f of files) {
    assert.equal(f.repo, 'Lightricks/LTX-2.5');
    assert.equal(f.revision, revision);
    assert.equal(f.gated, 'auto');
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
    assert.match(f.path, /\.safetensors$/);
  }
  assert.match(e.licence.url, /Lightricks\/LTX-2\/[a-f0-9]{40}\/LICENSE-2_x$/);
  assert.equal(e.needsSignIn, true);
  assert.equal(e.makerGated, 'auto');
  assert.equal(e.audioOut, 'source-only');
  assert.equal(e.promptGuide, 'generative-media-prompting/references/models/ltx25.md');
  assert.equal(e.licence.commercial, 'conditional');
  assert.equal(e.licence.revenueLimitUsd, 10000000);
  assert.deepEqual(e.workflow.customNodes, []);
  assert.deepEqual(validateStack(stack), []);
  e.workflow.customNodes.push({ owner: 'Example', name: 'ExampleNodes', revision: 'main', licence: 'MIT' });
  assert.match(validateStack(stack).join(), /hold.*custom node/i);
});

test('conditional ComfyUI licences require a pinned URL, quote, and finite revenue limit', () => {
  const stack = readJson(video);
  const entry = find(stack);
  assert.deepEqual(validateStack(stack), []);

  const unpinned = structuredClone(stack);
  find(unpinned).licence.url = 'https://github.com/Lightricks/LTX-2/tree/main/LICENSE-2_x';
  assert.notDeepEqual(validateStack(unpinned), []);

  for (const licence of [
    { ...entry.licence, quote: undefined },
    { ...entry.licence, revenueLimitUsd: Infinity },
  ]) {
    const invalid = structuredClone(stack);
    find(invalid).licence = licence;
    assert.notDeepEqual(validateStack(invalid), []);
  }
});

for (const name of sheets) {
  test(`${name}: present or absent, ordinary video keeps its Wan pick and synced audio follows the local fit`, async t => {
    const cwd = useDir(t);
    const { deps, calls } = makeDeps(cwd);
    for (const present of [true, false]) {
      const sheet = readJson(sheetPath(name));
      if (present) sheet.comfyui = found;
      const input = writeJson(cwd, 'sheet.json', sheet);
      const res = await runCli(['options', '--sheet', input, '--stack', video, '--need', need, '--json'], deps);
      assert.equal(res.code, 0, res.err);
      const { options } = JSON.parse(res.out);
      assert.deepEqual(options.map(x => x.letter + (x.recommended ? '*' : '')),
        name === 'nvidia-24' ? ['A*', 'B', 'D'] : ['A', 'B*', 'D']);
      const regular = buildOptions({ sheet, stack: readJson(video), needs: ['text-to-video'] });
      assert.ok(regular.options[0].picks.every(p => p.entry !== id));
      const a = options[0];
      assert.equal(a.picks[0]?.entry, name === 'nvidia-24' ? id : undefined);
      if (name !== 'nvidia-24') continue;
      assert.equal(a.setup.downloadBytes, 39709872236);
      assert.match(a.description, /heuristic.*2026-12-01/);
      assert.equal(a.available, present);
      assert.equal(a.needsStep, present ? null : 'install ComfyUI Desktop');
      assert.match(a.description, /free Hugging Face account.*agree.*hf auth login/i);
      assert.match(a.description, /USD 10,000,000/);
      assert.match(a.description, /large download.*go-ahead/);
      assert.equal(a.setup.largeDownload, true);
      assert.doesNotMatch(a.description, /\b(?:VID|IMG|TRI)-\d|\b[DO]\d+\b/);
    }
    assert.deepEqual(calls, { run: [], fetch: [], download: [] });
  });
}

test('offload fits at 16 GiB with enough RAM and a sheet tool or probe can establish presence', () => {
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.memoryGiB = 45;
  sheet.tools.push({ name: 'comfyui', status: 'present', version: null });
  const stack = readJson(video);
  const card = () => buildOptions({ sheet, stack, needs: [need] }).options[0];
  assert.equal(fitTable(sheet, stack).entries.find(e => e.id === id).packages[0].verdict, 'fits-offload');
  assert.equal(card().picks[0].verdict, 'fits-offload');
  assert.equal(card().needsStep, null);
  sheet.memoryGiB = 44;
  assert.deepEqual(card().picks, []);
  sheet.memoryGiB = 45;
  sheet.gpuBackends.cuda = 'absent';
  assert.deepEqual(card().picks, []);
});

test('ComfyUI fit is unknown when NVIDIA VRAM is unknown', () => {
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.gpus[0].vramGiB = null;
  sheet.comfyui = found;
  const fit = fitTable(sheet, readJson(video)).entries.find(e => e.id === id).packages[0];
  assert.equal(fit.verdict, 'unknown');
  assert.equal(fit.reason, 'memory unknown');
});

test('ComfyUI fit uses the NVIDIA card with the most VRAM', () => {
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.gpus = [
    { ...sheet.gpus[0], name: 'NVIDIA GeForce RTX 4070', vramGiB: 12 },
    { ...sheet.gpus[0], name: 'NVIDIA GeForce RTX 4090', vramGiB: 24 },
  ];
  sheet.comfyui = found;
  const fit = fitTable(sheet, readJson(video)).entries.find(e => e.id === id).packages[0];
  assert.equal(fit.availableGiB, 24);
  assert.equal(fit.verdict, 'fits');
});

test('options CLI accepts a declared ComfyUI tool on an otherwise valid sheet', async t => {
  const cwd = useDir(t);
  const sheet = readJson(sheetPath('nvidia-24'));
  // The extra reading must be named exactly `comfyui` and agree with the sheet's comfyui field (review of lane A).
  sheet.comfyui = found;
  sheet.tools.push({ name: 'comfyui', status: 'present', version: null });
  const { deps } = makeDeps(cwd);
  const options = async () => runCli(['options', '--sheet', writeJson(cwd, 'tools.json', sheet), '--stack', video, '--need', need, '--json'], deps);
  const result = await options();
  assert.equal(result.code, 0, result.err);
  assert.equal(JSON.parse(result.out).options[0].needsStep, null);
  sheet.tools.pop();
  sheet.comfyui = { status: 'not found', via: null, version: null };
  sheet.os.family = 'linux';
  const linux = await options();
  assert.equal(linux.code, 0, linux.err);
  assert.equal(JSON.parse(linux.out).options[0].needsStep, 'install ComfyUI');
});

test('a held node, licence, sign-in, fit, install and large-download gates all precede fetch', async t => {
  const cwd = useDir(t);
  const { deps, calls } = makeDeps(cwd);
  const stack = readJson(video);
  assert.deepEqual(validateStack(stack), []);
  const e = find(stack);
  e.status = 'held';
  e.holdReason = 'Required pack Example/ExampleNodes has no pinned commit.';
  e.workflow.customNodes.push({ owner: 'Example', name: 'ExampleNodes', revision: null, licence: 'MIT' });
  const held = writeJson(cwd, 'held.json', stack);
  const heldCard = buildOptions({ sheet: readJson(sheetPath('nvidia-24')), stack, needs: [need] }).options[0];
  assert.deepEqual(heldCard.picks, []);
  assert.match(heldCard.description, /ExampleNodes/);
  const record = { pick: 'A', answeredBy: 'user', use: 'company', hfLogin: true, largeDownloadApproved: true,
    licenceAccepted: [{ entry: id, licence: find(stack).licence.name, on: '2026-12-01' }] };
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.comfyui = found;
  const present = writeJson(cwd, 'present.json', sheet);
  async function check(source, input, overrides, pattern) {
    writeJson(cwd, 'proj/media/project.json', { triage: { video: { ...record, ...overrides } } });
    const before = listing(cwd);
    const r = await fetchStack(['--project','proj','--entry',id,'--stack',source,'--dry-run','--package',e.packages[0].id,
      ...(input ? ['--sheet', input] : [])], deps);
    assert.equal(r.code, pattern ? 2 : 0, r.err);
    if (pattern) assert.match(r.err, pattern);
    if (!pattern || overrides.largeDownloadApproved === false) {
      assert.match(r.out || r.err, /heuristic/i);
      assert.match(r.out || r.err, /https:\/\/huggingface.co\/Lightricks\/LTX-2\.5\/tree\/[a-f0-9]{40}/);
      assert.match(r.out || r.err, /2026-12-01/);
    }
    assert.deepEqual(listing(cwd), before);
  }
  await check(held, null, {}, /held.*ExampleNodes/i);
  await check(video, present, { licenceAccepted: [], annualRevenueUsd: 10000001 }, /licence.*not been accepted/);
  await check(video, present, { hfLogin: false }, /hf auth login/);
  await check(video, present, { largeDownloadApproved: false }, /largeDownloadApproved/);
  await check(video, null, {}, /--sheet/);
  for (const name of sheets.slice(1)) await check(video, sheetPath(name), {}, /does not fit/);
  await check(video, sheetPath('nvidia-24'), {}, /install ComfyUI Desktop/);
  await check(video, sheetPath('nvidia-24'), { machineWideApproved: ['ComfyUI Desktop'] }, null);
  await check(video, present, {}, null);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});
