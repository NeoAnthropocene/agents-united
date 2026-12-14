// Plan 053: the 3d-refine need, Direct3D-V3 in ComfyUI. The two shipped entries (version 1.1 first, waiting for a ComfyUI
// release; version 1.0 working on 0.48.2), the staged 3D package rules, the measured-memory fit, the option lists, the fetch
// dry run and the guide that tells the agent when and how to use it. Fixture sheets, fake deps, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { NEEDS_BY_MODALITY, entryRoute, validateStack } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { pickComfyStage } from '../../registry/skills/creative-tech-triage/scripts/fit-comfy-stage.mjs';
import { buildOptions, NEED_NAMES } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { runCli as fetchStack } from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { makeDeps, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const SKILL = new URL('../../registry/skills/creative-tech-triage/', import.meta.url);
const STACK = fileURLToPath(new URL('references/stacks/3d.json', SKILL));
const V31 = '3d.a.direct3d-v3-1.comfy';
const V3 = '3d.a.direct3d-v3.comfy';
const text = rel => fs.readFileSync(new URL(rel, SKILL), 'utf8').replace(/\r\n/g, '\n');
const stack = () => readJson(STACK);
const comfy = version => (version ? { status: 'found', via: 'folder', version } : { status: 'not found', via: null, version: null });
const nvidia = (vramGiB, version) => {
  const base = readJson(sheetPath('nvidia-24'));
  return { ...base, gpus: [{ ...base.gpus[0], name: 'NVIDIA GeForce RTX fixture', vramGiB }], comfyui: comfy(version) };
};
const optionA = (sheet, needs = ['3d-refine']) => {
  const result = buildOptions({ sheet, stack: stack(), needs });
  return { result, a: result.options.find(o => o.letter === 'A') };
};
const problemsWith = change => {
  const s = stack();
  change(s.entries.find(e => e.id === V3), s);
  return validateStack(s).join('\n');
};

// ------------------------------------------------------------------------------------------------ the shipped data

test('3d-refine is a 3D need with a plain label', () => {
  assert.deepEqual(NEEDS_BY_MODALITY['3d'], ['3d-scene', '3d-from-image', '3d-realistic', '3d-refine']);
  assert.equal(NEED_NAMES['3d-refine'], 'more surface detail on an existing 3D mesh');
});

test('the shipped 3D stack validates, lists version 1.1 before version 1.0 and pins the same workflow for both', () => {
  const s = stack();
  assert.deepEqual(validateStack(s), []);
  const ids = s.entries.map(e => e.id);
  assert.ok(ids.indexOf(V31) >= 0 && ids.indexOf(V31) < ids.indexOf(V3), 'version 1.1 is listed first');
  const [v31, v3] = [V31, V3].map(id => s.entries.find(e => e.id === id));
  for (const e of [v31, v3]) {
    assert.deepEqual(e.tasks, ['3d-refine']);
    assert.equal(e.runtime, 'comfyui');
    assert.equal(e.fit, 'comfy-stage');
    assert.equal(e.licence.spdx, 'MIT');
    assert.deepEqual(Object.keys(e.fileLicences), ['clip_vision/dino_v3_vit_h_bf16.safetensors']);
    assert.deepEqual(e.packages.map(p => [p.id.replace(/^direct3d_v3(_1_1)?_/, ''), p.files.filter(f => f.slot === 'diffusion_model').map(f => f.stage)]),
      [['int8_convrot_1536', [512, 1024, 1536]], ['int8_convrot_1024', [512, 1024]]]);
  }
  assert.equal(v31.workflow.revision, v3.workflow.revision);
  assert.deepEqual(v31.workflow.sha256, v3.workflow.sha256);
  assert.equal(v31.minComfyui, '>=0.49.0');
  assert.equal(v31.minComfyuiUnreleased, true);
  assert.match(v31.minComfyuiReason, /pull request 18397/);
  assert.equal(v3.minComfyui, '>=0.48.2');
  assert.equal(v3.minComfyuiUnreleased, undefined);
  assert.ok(v31.packages[0].files.every(f => f.slot !== 'diffusion_model' || f.path.includes('direct3d_v3_1.1_')));
  assert.ok(v3.packages[0].files.every(f => f.slot !== 'diffusion_model' || !f.path.includes('_1.1_')));
});

test('the 3D package rules refuse a wrong stage list, a missing encoder, a foreign slot, no measured memory and a wrong need', () => {
  const cases = [
    [e => { e.packages[0].files[0].stage = 1024; e.packages[0].files[1].stage = 512; }, /stages 512 and 1024, or 512, 1024 and 1536, in that order/],
    [e => { e.packages[1].files = e.packages[1].files.filter(f => f.stage !== 1024); }, /stages 512 and 1024/],
    [e => { e.packages[0].files[0].precision = 'bf16'; }, /every stage model must have the same precision|precision/],
    [e => { e.packages[0].files = e.packages[0].files.filter(f => f.slot !== 'clip_vision'); }, /needs exactly one clip_vision file/],
    [e => { e.packages[0].files = e.packages[0].files.filter(f => f.slot !== 'background_removal'); }, /needs exactly one background_removal file/],
    [e => { e.packages[0].files.find(f => f.slot === 'clip_vision').slot = 'text_encoder'; }, /3D slots must be one of diffusion_model, clip_vision, background_removal/],
    [e => { e.packages[0].files.find(f => f.slot === 'clip_vision').stage = 512; }, /stage is only for a diffusion_model file/],
    [e => { delete e.packages[0].workingGiB; }, /workingGiB must be the measured card memory/],
    [e => { e.packages[0].workingGiB = 0; }, /workingGiB must be the measured card memory/],
    [e => { e.tasks = ['3d-realistic']; }, /covers 3d-refine only/],
    [e => { e.minComfyuiUnreleased = true; delete e.minComfyui; }, /minComfyuiUnreleased must be true and needs minComfyui/],
    [e => { e.minComfyuiUnreleased = 'yes'; }, /minComfyuiUnreleased must be true/],
    [(e, s) => { s.entries.find(x => x.id === '3d.a.trellis2').minComfyuiUnreleased = true; }, /minComfyuiUnreleased is only for ComfyUI comfy-stage entries/],
  ];
  for (const [change, reason] of cases) assert.match(problemsWith(change), reason);
});

test('workingGiB and stage stay 3D-only: an image ComfyUI package that carries them is refused', () => {
  const s = readJson(fileURLToPath(new URL('references/stacks/image.json', SKILL)));
  const entry = s.entries.find(e => e.runtime === 'comfyui' && e.fit === 'comfy-stage');
  entry.packages[0].workingGiB = 9;
  assert.match(validateStack(s).join('\n'), /workingGiB and stage are only for ComfyUI 3D packages/);
});

// ------------------------------------------------------------------------------------------------ the fit

test('the 3D ComfyUI fit reads the measured working memory plus 1 GiB, not the file sizes', () => {
  const entry = stack().entries.find(e => e.id === V3);
  const machine = { ...nvidia(16, '0.48.2') };
  const derived = buildOptions({ sheet: machine, stack: stack(), needs: ['3d-refine'] }).options.find(o => o.letter === 'A').picks[0];
  assert.equal(derived.needGiB, entry.packages[0].workingGiB + 1);
  assert.equal(derived.needGiB, 14.5);
  const fileGiB = Math.max(...entry.packages[0].files.map(f => f.bytes)) / 1024 ** 3;
  assert.ok(fileGiB * 1.25 + 1 < 4, 'the file-size rule would have said about 3 GiB, far under the measured need');
  assert.equal(typeof pickComfyStage, 'function');
});

const FIT_CASES = [
  ['a 16 GB card with ComfyUI 0.48.2 gets version 1.0, three stages', nvidia(16, '0.48.2'), V3, '_1536', null],
  ['a 16 GB card with ComfyUI 0.49.0 gets version 1.1, three stages', nvidia(16, '0.49.0'), V31, '_1536', null],
  ['a 24 GB card with ComfyUI 0.50.1 gets version 1.1, three stages', nvidia(24, '0.50.1'), V31, '_1536', null],
  ['a 12 GB card with ComfyUI 0.48.2 gets version 1.0, two stages', nvidia(12, '0.48.2'), V3, '_1024', null],
  ['a 12 GB card with ComfyUI 0.49.0 gets version 1.1, two stages', nvidia(12, '0.49.0'), V31, '_1024', null],
  ['a 16 GB card without ComfyUI gets version 1.0 behind the install step', nvidia(16, null), V3, '_1536', /Install the current ComfyUI release/],
  ['a 16 GB card with ComfyUI 0.48.1 gets version 1.0 behind an update step', nvidia(16, '0.48.1'), V3, '_1536', /update ComfyUI \(found version 0\.48\.1\)/],
];
for (const [name, sheet, entry, pkg, step] of FIT_CASES) {
  test(`3d-refine fit: ${name}`, () => {
    const { result, a } = optionA(sheet);
    assert.deepEqual(a.picks.map(p => [p.need, p.entry]), [['3d-refine', entry]]);
    assert.ok(a.picks[0].package.endsWith(pkg), a.picks[0].package);
    assert.equal(a.picks[0].verdict, 'fits');
    if (step) assert.match(a.needsStep, step);
    else {
      assert.equal(a.available, true);
      assert.ok(!a.needsStep);
      assert.equal(result.options.find(o => o.recommended)?.letter, 'A');
    }
    assert.deepEqual(result.options.map(o => o.letter), ['A', 'D'], 'no service and no external Skill refines a mesh');
  });
}

test('3d-refine fit: a 10 GB card hears that the card is too small, not that version 1.1 waits for a release', () => {
  const { a } = optionA(nvidia(10, '0.48.2'));
  assert.equal(a.available, false);
  assert.deepEqual(a.picks, []);
  assert.match(a.description, /does not fit this computer \(memory\)/);
  assert.doesNotMatch(a.description, /waits for a ComfyUI release/);
});

test('3d-refine fit: version 1.1 alone, on ComfyUI 0.48.2, says it waits for the 0.49.0 release and why', () => {
  const s = stack();
  s.entries = s.entries.filter(e => e.id !== V3);
  const result = buildOptions({ sheet: nvidia(16, '0.48.2'), stack: s, needs: ['3d-refine'] });
  const a = result.options.find(o => o.letter === 'A');
  assert.equal(a.available, false);
  assert.match(a.description, /waits for a ComfyUI release \(0\.49\.0 or newer\): the Direct3D-V3 1\.1 weights load only with ComfyUI pull request 18397/);
});

for (const name of ['amd-8', 'apple-silicon-16', 'cpu-only-16', 'nvidia-8']) {
  test(`3d-refine fit: ${name} is not suitable`, () => {
    const { a } = optionA({ ...readJson(sheetPath(name)), comfyui: comfy('0.48.2') });
    assert.equal(a.available, false);
    assert.deepEqual(a.picks, []);
  });
}

test('3d-realistic and 3d-refine together: option A picks TRELLIS.2 for the mesh and Direct3D-V3 for the detail', () => {
  const { a } = optionA(nvidia(16, '0.48.2'), ['3d-realistic', '3d-refine']);
  assert.deepEqual(a.picks.map(p => [p.need, p.entry]), [['3d-realistic', '3d.a.trellis2'], ['3d-refine', V3]]);
});

test('the option card names the DINOv3 License before the download', () => {
  const { a } = optionA(nvidia(16, '0.48.2'));
  assert.match(a.description, /show the user the DINOv3 License first/);
});

// ------------------------------------------------------------------------------------------------ the fetch

async function dryRun(t, entryId, pkg, version) {
  const cwd = useDir(t);
  const entry = stack().entries.find(e => e.id === entryId);
  const licences = [...new Set([entry.licence.name, ...Object.values(entry.fileLicences).map(l => l.name)])];
  writeJson(cwd, 'proj/media/project.json', { triage: { '3d': { pick: 'A', answeredBy: 'user', needs: ['3d-refine'], route: entryRoute(entry),
    licenceAccepted: licences.map(licence => ({ entry: entryId, licence, on: '2026-12-14' })) } } });
  const sheet = writeJson(cwd, 'sheet.json', nvidia(16, version));
  const { deps, calls } = makeDeps(cwd);
  const out = await fetchStack(['--stack', STACK, '--entry', entryId, '--project', 'proj', '--package', pkg, '--sheet', sheet, '--dry-run'], deps);
  return { out, calls };
}

test('fetch dry run: version 1.0 on ComfyUI 0.48.2 lists the five files in ComfyUI folders and touches nothing', async t => {
  const { out, calls } = await dryRun(t, V3, 'direct3d_v3_int8_convrot_1536', '0.48.2');
  assert.equal(out.code, 0, out.err);
  for (const f of ['diffusion_models/direct3d_v3_512_int8_convrot.safetensors', 'diffusion_models/direct3d_v3_1024_int8_convrot.safetensors',
    'diffusion_models/direct3d_v3_1536_int8_convrot.safetensors', 'clip_vision/dino_v3_vit_h_bf16.safetensors', 'background_removal/birefnet.safetensors']) {
    assert.ok(out.out.includes(f), f);
  }
  assert.match(out.out, /5 file\(s\), 6\.16 GB into proj\/media\/models\/3d/);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});

test('fetch dry run: version 1.1 is refused on ComfyUI 0.48.2 and accepted on 0.49.0', async t => {
  const refused = await dryRun(t, V31, 'direct3d_v3_1_1_int8_convrot_1536', '0.48.2');
  assert.equal(refused.out.code, 2);
  assert.match(refused.out.err, /waits for a ComfyUI release \(0\.49\.0 or newer\)/);
  const accepted = await dryRun(t, V31, 'direct3d_v3_1_1_int8_convrot_1024', '0.49.0');
  assert.equal(accepted.out.code, 0, accepted.out.err);
  assert.match(accepted.out.out, /4 file\(s\)/);
  assert.ok(!accepted.out.out.includes('_1536_'), 'the two-stage package leaves the 1536 file out');
  assert.deepEqual(accepted.calls, { run: [], fetch: [], download: [] });
});

// ------------------------------------------------------------------------------------------------ the guide

test('the guide tells the agent why, when and how, and keeps the version rule in step with the stack', () => {
  const guide = text('references/3d-refine.md');
  for (const heading of ['## What it is, and what it is not', '## When the 3D designer asks for `3d-refine`', '## The front image',
    '## Version 1.1 or 1.0', '## The fit', '## The licences', '## How to run it', '## The smoke test', '## What the pilot measured']) {
    assert.ok(guide.includes(heading), heading);
  }
  const v31 = stack().entries.find(e => e.id === V31);
  assert.ok(guide.includes(`minComfyui: ">=${v31.minComfyui.slice(2)}"`));
  assert.ok(guide.includes('minComfyuiUnreleased: true'));
  assert.match(guide, /pull request 18397/);
  assert.match(guide, /refiner/);
  assert.match(guide, /untextured/);
  assert.match(guide, /dino_v3_vit_h_bf16\.safetensors/);
  for (const e of stack().entries.filter(x => x.tasks.includes('3d-refine'))) {
    for (const p of e.packages) assert.ok(guide.includes(String(p.workingGiB)), `${p.id} working memory ${p.workingGiB}`);
  }
  assert.match(text('references/3d.md'), /\| `3d-refine` \| more surface detail on an existing 3D mesh \| A \(Direct3D-V3 in ComfyUI\) only \|/);
  assert.match(text('references/3d.md'), /\[3D refine\]\(3d-refine\.md\)/);
  assert.match(text('SKILL.md'), /`3d-refine` \(ComfyUI; more detail on an existing mesh, see \[3d-refine\]\(references\/3d-refine\.md\)\)/);
});
