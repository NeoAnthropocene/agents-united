// Plan 053: the 3d-from-views need, Pixal3D multi-view in ComfyUI: a coarse mesh from two pictures of one object, the front and the back,
// the step before a 3d-refine when the back matters. The shipped entry, its package rules, the measured-memory fit, the
// pairing with 3d-refine, the fetch dry run, the shipped front-and-back workflow and the guide. Fixture sheets, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { NEEDS_BY_MODALITY, entryRoute, validateStack } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { buildOptions, NEED_NAMES } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { runCli as fetchStack } from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { makeDeps, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const SKILL = new URL('../../registry/skills/creative-tech-triage/', import.meta.url);
const STACK = fileURLToPath(new URL('references/stacks/3d.json', SKILL));
const PIXAL = '3d.a.pixal3d-multiview.comfy';
const PKG = 'pixal3d_multiview_int8_convrot';
const V31 = '3d.a.direct3d-v3-1.comfy';
const WORKFLOW = 'references/workflows/3d_pixal3d_front_back.json';
const FILES = ['diffusion_models/pixal3d_multiview_int8_convrot.safetensors', 'clip_vision/dino_v3_L_naf_fp32.safetensors',
  'vae/trellis_2_shape_vae_bf16.safetensors', 'background_removal/birefnet.safetensors'];
const text = rel => fs.readFileSync(new URL(rel, SKILL), 'utf8').replace(/\r\n/g, '\n');
const stack = () => readJson(STACK);
const pixal = s => s.entries.find(e => e.id === PIXAL);
const comfy = version => (version ? { status: 'found', via: 'folder', version } : { status: 'not found', via: null, version: null });
const nvidia = (vramGiB, version) => {
  const base = readJson(sheetPath('nvidia-24'));
  return { ...base, gpus: [{ ...base.gpus[0], name: 'NVIDIA GeForce RTX fixture', vramGiB }], comfyui: comfy(version) };
};
const optionA = (sheet, needs = ['3d-from-views']) => {
  const result = buildOptions({ sheet, stack: stack(), needs });
  return { result, a: result.options.find(o => o.letter === 'A') };
};
const problemsWith = change => {
  const s = stack();
  change(pixal(s), s);
  return validateStack(s).join('\n');
};

// ------------------------------------------------------------------------------------------------ the shipped data

test('3d-from-views is a 3D need with a plain label, listed before 3d-refine', () => {
  assert.deepEqual(NEEDS_BY_MODALITY['3d'], ['3d-scene', '3d-from-image', '3d-realistic', '3d-from-views', '3d-refine', '3d-texture', '3d-buildable']);
  assert.equal(NEED_NAMES['3d-from-views'], 'a 3D mesh from two pictures of one object, the front and the back');
});

test('the shipped Pixal3D entry validates: one need, ComfyUI 0.48.2, MIT with the DINOv3 encoder licence, one measured package', () => {
  const s = stack();
  assert.deepEqual(validateStack(s), []);
  const e = pixal(s);
  assert.deepEqual(e.tasks, ['3d-from-views']);
  assert.equal(e.runtime, 'comfyui');
  assert.equal(e.fit, 'comfy-stage');
  assert.equal(e.maker, 'TencentARC/Pixal3D');
  assert.equal(e.minComfyui, '>=0.48.2');
  assert.equal(e.minComfyuiUnreleased, undefined);
  assert.equal(e.licence.spdx, 'MIT');
  assert.deepEqual(Object.keys(e.fileLicences), ['clip_vision/dino_v3_L_naf_fp32.safetensors']);
  assert.match(e.fileLicences['clip_vision/dino_v3_L_naf_fp32.safetensors'].condition, /Apache-2\.0/);
  assert.deepEqual(e.packages.map(p => p.id), [PKG]);
  const [pkg] = e.packages;
  assert.deepEqual(pkg.files.map(f => f.path), FILES);
  assert.deepEqual(pkg.files.map(f => f.slot), ['diffusion_model', 'clip_vision', 'vae', 'background_removal']);
  assert.ok(pkg.files.every(f => f.stage === undefined));
  assert.equal(pkg.workingGiB, 11);
  assert.equal(e.workflow.revision, 'd2d7d6f6fb92e046538df0a8bef766a319dd7a3e');
  assert.deepEqual(e.workflow.sha256, { 'templates/3d_pixal3d_multi_views.json': 'b4810926f7c2e0acfa1f13ff97888a257ad1c0990e76f4bd887679268de1d7d0' });
});

test('the views package rules refuse a stage, a second model, a missing encoder or VAE, an fp32 model and a second need', () => {
  const files = e => e.packages[0].files;
  const cases = [
    [e => { files(e)[0].stage = 512; }, /a 3d-from-views package has no stages/],
    [e => { files(e).push({ ...files(e)[0] }); }, /needs exactly one diffusion_model file/],
    [e => { e.packages[0].files = files(e).filter(f => f.slot !== 'clip_vision'); }, /needs exactly one clip_vision file/],
    [e => { e.packages[0].files = files(e).filter(f => f.slot !== 'vae'); }, /needs exactly one vae file/],
    [e => { e.packages[0].files = files(e).filter(f => f.slot !== 'background_removal'); }, /needs exactly one background_removal file/],
    [e => { files(e).find(f => f.slot === 'vae').slot = 'text_encoder'; }, /3D slots must be one of diffusion_model, clip_vision, vae, background_removal/],
    [e => { files(e)[0].precision = 'fp32'; e.packages[0].precision = 'fp32'; }, /fp32/],
    [e => { delete e.packages[0].workingGiB; }, /workingGiB must be the measured card memory/],
    [e => { e.tasks = ['3d-from-views', '3d-refine']; }, /a ComfyUI 3D entry covers one need: 3d-refine, 3d-from-views or 3d-texture/],
    [(e, s) => { s.entries.find(x => x.id === V31).packages[0].files.find(f => f.slot === 'clip_vision').slot = 'vae'; }, /3D slots must be one of diffusion_model, clip_vision, background_removal/],
  ];
  for (const [change, reason] of cases) assert.match(problemsWith(change), reason);
});

// ------------------------------------------------------------------------------------------------ the fit

const FIT_CASES = [
  ['a 16 GB card with ComfyUI 0.48.2', nvidia(16, '0.48.2'), null],
  ['a 12 GB card with ComfyUI 0.48.2', nvidia(12, '0.48.2'), null],
  ['a 16 GB card with ComfyUI 0.49.0', nvidia(16, '0.49.0'), null],
  ['a 16 GB card without ComfyUI, behind the install step', nvidia(16, null), /Install the current ComfyUI release/],
  ['a 16 GB card with ComfyUI 0.48.1, behind an update step', nvidia(16, '0.48.1'), /update ComfyUI \(found version 0\.48\.1\)/],
];
for (const [name, sheet, step] of FIT_CASES) {
  test(`3d-from-views fit: ${name} gets Pixal3D`, () => {
    const { result, a } = optionA(sheet);
    assert.deepEqual(a.picks.map(p => [p.need, p.entry, p.package, p.verdict]), [['3d-from-views', PIXAL, PKG, 'fits']]);
    assert.equal(a.picks[0].needGiB, 12, 'the measured 11 GiB plus 1 GiB');
    if (step) assert.match(a.needsStep, step);
    else assert.ok(!a.needsStep);
    assert.deepEqual(result.options.map(o => o.letter), ['A', 'D'], 'no service and no external Skill makes a mesh from several views');
  });
}

test('3d-from-views fit: a 10 GB card hears that the card is too small', () => {
  const { a } = optionA(nvidia(10, '0.48.2'));
  assert.equal(a.available, false);
  assert.match(JSON.stringify(a), /memory/);
});

for (const name of ['amd-8', 'apple-silicon-16', 'cpu-only-16', 'nvidia-8']) {
  test(`3d-from-views fit: ${name} is not suitable`, () => {
    const { a } = optionA({ ...readJson(sheetPath(name)), comfyui: comfy('0.48.2') });
    assert.equal(a.available, false);
    assert.deepEqual(a.picks, []);
  });
}

test('3d-from-views and 3d-refine together: option A picks Pixal3D for the mesh, then Direct3D-V3, and counts BiRefNet once', () => {
  const { a } = optionA(nvidia(16, '0.48.2'), ['3d-from-views', '3d-refine']);
  assert.deepEqual(a.picks.map(p => [p.need, p.entry]), [['3d-from-views', PIXAL], ['3d-refine', V31]]);
  const total = a.picks.reduce((sum, p) => sum + p.downloadBytes, 0) - 444473596;
  assert.match(a.description, new RegExp(`about ${(total / 1e9).toFixed(2).replace('.', '\\.')} GB`), 'the shared cut-out model is counted once');
});

test('the option card names the DINOv3 License before the download', () => {
  const { a } = optionA(nvidia(16, '0.48.2'));
  assert.match(a.description, /show the user the DINOv3 License first/);
});

// ------------------------------------------------------------------------------------------------ the fetch

test('fetch dry run: Pixal3D on ComfyUI 0.48.2 lists the four files in ComfyUI folders and touches nothing', async t => {
  const cwd = useDir(t);
  const entry = pixal(stack());
  const licences = [...new Set([entry.licence.name, ...Object.values(entry.fileLicences).map(l => l.name)])];
  writeJson(cwd, 'proj/media/project.json', { triage: { '3d': { pick: 'A', answeredBy: 'user', needs: ['3d-from-views'], route: entryRoute(entry),
    licenceAccepted: licences.map(licence => ({ entry: PIXAL, licence, on: '2026-12-14' })) } } });
  const sheet = writeJson(cwd, 'sheet.json', nvidia(16, '0.48.2'));
  const { deps, calls } = makeDeps(cwd);
  const out = await fetchStack(['--stack', STACK, '--entry', PIXAL, '--project', 'proj', '--package', PKG, '--sheet', sheet, '--dry-run'], deps);
  assert.equal(out.code, 0, out.err);
  for (const f of FILES) assert.ok(out.out.includes(f), f);
  assert.match(out.out, /4 file\(s\), 8\.34 GB into proj\/media\/models\/3d/);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});

// ------------------------------------------------------------------------------------------------ the shipped workflow

test('the front-and-back workflow is the pinned template cut to two views and the shape, wired whole', () => {
  const wf = JSON.parse(text(WORKFLOW));
  const entry = pixal(stack());
  const template = entry.workflow.templates[0];
  assert.deepEqual(wf.extra.agents_universe.derivedFrom, { repo: entry.workflow.repo, revision: entry.workflow.revision, path: template,
    sha256: entry.workflow.sha256[template], licence: 'MIT' });
  assert.equal(wf.extra.frontendVersion, undefined);
  const byId = new Map(wf.nodes.map(n => [n.id, n]));
  const links = new Map(wf.links.map(l => [l[0], l]));
  for (const n of wf.nodes) {
    for (const input of n.inputs ?? []) {
      if (input.link == null) continue;
      const l = links.get(input.link);
      assert.ok(l && l[3] === n.id && byId.has(l[1]), `${n.type}.${input.name} has a whole link`);
    }
    for (const out of n.outputs ?? []) for (const id of out.links ?? []) assert.equal(links.get(id)?.[1], n.id, `${n.type} output link ${id}`);
  }
  for (const l of wf.links) assert.ok(byId.has(l[1]) && byId.has(l[3]), `link ${l[0]} joins two nodes`);
  const types = wf.nodes.map(n => n.type);
  for (const gone of ['Trellis2TextureStage', 'VaeDecodeTextureTrellis', 'BakeTextureFromVoxel', 'ImageCropV2']) assert.ok(!types.includes(gone), gone);
  const widget = type => wf.nodes.filter(n => n.type === type).map(n => n.widgets_values?.[0]);
  assert.deepEqual(widget('UNETLoader'), ['pixal3d_multiview_int8_convrot.safetensors']);
  assert.deepEqual(widget('CLIPVisionLoader'), ['dino_v3_L_naf_fp32.safetensors']);
  assert.deepEqual(widget('VAELoader'), ['trellis_2_shape_vae_bf16.safetensors']);
  assert.equal(types.filter(t => t === 'SaveGLB').length, 1);
  const cond = wf.nodes.find(n => n.type === 'Pixal3DMultiViewConditioning');
  const linked = Object.fromEntries(cond.inputs.map(i => [i.name, i.link != null]));
  assert.deepEqual([linked.front, linked.left, linked.back, linked.right], [true, false, true, false]);
  const source = (node, name) => byId.get(links.get(node.inputs.find(i => i.name === name).link)[1]);
  for (const view of ['front', 'back']) {
    let node = source(cond, view);
    while (node.type !== 'LoadImage') node = source(node, node.inputs.find(i => i.link != null && i.type === 'IMAGE').name);
    assert.equal(node.title, `Load Image (${view} view)`);
  }
});

// ------------------------------------------------------------------------------------------------ the guide

test('the guide says when to make the coarse mesh from several views, and the 3D table lists the need', () => {
  const guide = text('references/3d-refine.md');
  assert.match(guide, /## A coarse mesh from several views/);
  assert.match(guide, /`3d-from-views`/);
  assert.match(guide, /workflows\/3d_pixal3d_front_back\.json/);
  assert.match(guide, /a coarse mesh made from the front picture alone guesses the back/);
  assert.match(text('references/3d.md'), /\| `3d-from-views` \| a 3D mesh from two pictures of one object, the front and the back \| A \(Pixal3D in ComfyUI\) only \|/);
});
