// Plan 053: the 3d-texture need, UltraTex in ComfyUI: colour and material textures for an existing 3D mesh, from one picture
// or from the front and pictures the user already has of the other sides. The shipped entry and its one-file exception to D23
// (the maintainer's FLUX.2 Klein 9B KV int8 file), the package rules, the measured-memory fit, the licence (non-commercial),
// the chain with 3d-from-views and 3d-refine, the fetch dry run, the two shipped workflows and the guide. No network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ALLOWED_OWNERS, NEEDS_BY_MODALITY, TEXTURE_MODEL_EXCEPTION, entryRoute, fileTarget, validateStack } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { buildOptions, NEED_NAMES } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { runCli as fetchStack } from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { makeDeps, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const SKILL = new URL('../../registry/skills/creative-tech-triage/', import.meta.url);
const STACK = fileURLToPath(new URL('references/stacks/3d.json', SKILL));
const ULTRATEX = '3d.a.ultratex.comfy';
const PKG = 'ultratex_flux2_klein_9b_kv_int8_convrot';
const PIXAL = '3d.a.pixal3d-multiview.comfy';
const V31 = '3d.a.direct3d-v3-1.comfy';
const KV_REPO = 'wraps/FLUX.2-klein-9B-KV-INT8-ConvRot-ComfyUI';
const KV_REVISION = '686016cf4a324e5c5a1a8855b11446533f0eef5f';
const KV_PATH = 'flux-2-klein-9b-kv-int8-convrot.safetensors';
const FILES = [KV_PATH, 'loras/ultratex_flux2_klein_9b_albedo_lora_bf16.safetensors',
  'loras/ultratex_flux2_klein_9b_metallic_roughness_lora_bf16.safetensors', 'embeddings/flux-2-klein-9b_empty_prompt.safetensors',
  'vae/ultratex_flux2_vae_fp32.safetensors', 'background_removal/birefnet.safetensors'];
const SLOTS = ['diffusion_model', 'lora', 'lora', 'embedding', 'vae', 'background_removal'];
const BIREFNET_BYTES = 444473596;
const WORKFLOWS = { one: 'references/workflows/3d_ultratex_one_image.json', views: 'references/workflows/3d_ultratex_views.json' };
const text = rel => fs.readFileSync(new URL(rel, SKILL), 'utf8').replace(/\r\n/g, '\n');
const stack = () => readJson(STACK);
const ultratex = s => s.entries.find(e => e.id === ULTRATEX);
const comfy = version => (version ? { status: 'found', via: 'folder', version } : { status: 'not found', via: null, version: null });
const nvidia = (vramGiB, version) => {
  const base = readJson(sheetPath('nvidia-24'));
  return { ...base, gpus: [{ ...base.gpus[0], name: 'NVIDIA GeForce RTX fixture', vramGiB }], comfyui: comfy(version) };
};
const optionA = (sheet, needs = ['3d-texture'], use = 'personal') => {
  const result = buildOptions({ sheet, stack: stack(), needs, use });
  return { result, a: result.options.find(o => o.letter === 'A') };
};
const problemsWith = change => {
  const s = stack();
  change(ultratex(s), s);
  return validateStack(s).join('\n');
};

// ------------------------------------------------------------------------------------------------ the shipped data

test('3d-texture is a 3D need with a plain label, listed after 3d-refine', () => {
  assert.deepEqual(NEEDS_BY_MODALITY['3d'], ['3d-scene', '3d-from-image', '3d-realistic', '3d-from-views', '3d-refine', '3d-texture', '3d-buildable']);
  assert.equal(NEED_NAMES['3d-texture'], 'textures for an existing 3D mesh from pictures of it');
});

test('the shipped UltraTex entry validates: one need, ComfyUI 0.48.2, the FLUX Non-Commercial License, one measured package', () => {
  const s = stack();
  assert.deepEqual(validateStack(s), []);
  const e = ultratex(s);
  assert.deepEqual(e.tasks, ['3d-texture']);
  assert.equal(e.runtime, 'comfyui');
  assert.equal(e.fit, 'comfy-stage');
  assert.equal(e.maker, 'Comfy-Org/UltraTex');
  assert.equal(e.minComfyui, '>=0.48.2');
  assert.match(e.minComfyuiReason, /17636/);
  assert.equal(e.minComfyuiUnreleased, undefined);
  assert.equal(e.licence.name, 'FLUX Non-Commercial License v2.1');
  assert.equal(e.licence.commercial, 'no');
  assert.equal(e.licence.needsAcceptance, true);
  assert.match(e.licence.url, /black-forest-labs\/flux2\/blob\/[0-9a-f]{40}\/model_licenses\//);
  assert.match(e.licence.condition, /outputs may be used for any purpose/i);
  assert.deepEqual(e.packages.map(p => p.id), [PKG]);
  const [pkg] = e.packages;
  assert.deepEqual(pkg.files.map(f => f.path), FILES);
  assert.deepEqual(pkg.files.map(f => f.slot), SLOTS);
  assert.ok(pkg.files.every(f => f.stage === undefined && f.optional === undefined));
  assert.deepEqual(pkg.files.filter(f => f.slot === 'lora').map(f => f.precision), ['fp32', 'fp32'], 'the LoRA files hold float32 tensors');
  assert.equal(pkg.workingGiB, 12.5);
  assert.equal(e.workflow.revision, 'd2d7d6f6fb92e046538df0a8bef766a319dd7a3e');
  assert.deepEqual(e.workflow.sha256, { 'templates/3d_ultratex_texture_3d_model.json': '16a651a27294d9b2d4cbb3b65f57bcf76325a465004da62aa01c0a08c74b90f9' });
});

test('the KV model comes from a one-file exception to D23, pinned to its revision and path, and its owner stays unlisted', () => {
  assert.deepEqual({ ...TEXTURE_MODEL_EXCEPTION, paths: [...TEXTURE_MODEL_EXCEPTION.paths] },
    { repo: KV_REPO, revision: KV_REVISION, paths: [KV_PATH], folder: 'diffusion_models', need: '3d-texture' });
  assert.ok(Object.isFrozen(TEXTURE_MODEL_EXCEPTION));
  assert.ok(!ALLOWED_OWNERS.includes('wraps'));
  const kv = ultratex(stack()).packages[0].files[0];
  assert.deepEqual([kv.repo, kv.revision, kv.path, kv.bytes, kv.sha256], [KV_REPO, KV_REVISION, KV_PATH, 9439891920,
    'b446f68e990a43f78887a6d15fc52ba84ea6cf1d2d9ca89d7f5e6d113240c886']);
  const target = fileTarget(path.join('m', '3d'), ultratex(stack()), kv);
  assert.deepEqual(target, { rel: `diffusion_models/${KV_PATH}`, abs: path.join('m', '3d', 'diffusion_models', KV_PATH),
    localDir: path.join('m', '3d', 'diffusion_models') }, 'hf download --local-dir puts the root file in diffusion_models');
  const d23 = /D23: the repository wraps\/FLUX\.2-klein-9B-KV-INT8-ConvRot-ComfyUI of entry/;
  assert.match(problemsWith(e => { e.packages[0].files[0].revision = 'a'.repeat(40); }), d23);
  assert.match(problemsWith(e => { e.packages[0].files[0].path = 'other.safetensors'; }), d23);
  assert.match(problemsWith(e => { e.packages[0].files[1].repo = KV_REPO; e.packages[0].files[1].revision = KV_REVISION; }), d23);
  assert.match(problemsWith((e, s) => { s.entries.find(x => x.id === PIXAL).packages[0].files[0] = { ...e.packages[0].files[0] }; }),
    /D23: the repository wraps\/FLUX\.2-klein-9B-KV-INT8-ConvRot-ComfyUI of entry 3d\.a\.pixal3d-multiview\.comfy/);
});

test('the texture package rules refuse a missing or third LoRA, an optional file, a stage, a missing embedding and a second need', () => {
  const files = e => e.packages[0].files;
  const without = slot => e => { e.packages[0].files = files(e).filter(f => f.slot !== slot); };
  const cases = [
    [e => { e.packages[0].files = files(e).filter((f, i) => i !== 2); }, /needs exactly two lora files: albedo, then metallic and roughness/],
    [e => { files(e).splice(3, 0, { ...files(e)[1] }); }, /needs exactly two lora files: albedo, then metallic and roughness/],
    [e => { files(e)[1].optional = true; }, /a 3d-texture package loads every file; optional is not allowed/],
    [e => { files(e)[0].stage = 512; }, /a 3d-texture package has no stages/],
    [without('embedding'), /needs exactly one embedding file/],
    [without('vae'), /needs exactly one vae file/],
    [without('background_removal'), /needs exactly one background_removal file/],
    [e => { files(e)[3].slot = 'text_encoder'; }, /3D texture slots must be one of diffusion_model, lora, embedding, vae, background_removal/],
    [e => { files(e)[0].precision = 'fp32'; e.packages[0].precision = 'fp32'; }, /fp32/],
    [e => { delete e.packages[0].workingGiB; }, /workingGiB must be the measured card memory/],
    [e => { e.tasks = ['3d-texture', '3d-refine']; }, /a ComfyUI 3D entry covers one need: 3d-refine, 3d-from-views or 3d-texture/],
  ];
  for (const [change, reason] of cases) assert.match(problemsWith(change), reason);
});

// ------------------------------------------------------------------------------------------------ the fit

const FIT_CASES = [
  ['a 16 GB card with ComfyUI 0.48.2', nvidia(16, '0.48.2'), null],
  ['a 16 GB card with ComfyUI 0.49.0', nvidia(16, '0.49.0'), null],
  ['a 16 GB card without ComfyUI, behind the install step', nvidia(16, null), /Install the current ComfyUI release/],
  ['a 16 GB card with ComfyUI 0.48.1, behind an update step', nvidia(16, '0.48.1'), /update ComfyUI \(found version 0\.48\.1\)/],
];
for (const [name, sheet, step] of FIT_CASES) {
  test(`3d-texture fit: ${name} gets UltraTex`, () => {
    const { result, a } = optionA(sheet);
    assert.deepEqual(a.picks.map(p => [p.need, p.entry, p.package, p.verdict]), [['3d-texture', ULTRATEX, PKG, 'fits']]);
    assert.equal(a.picks[0].needGiB, 13.5, 'the measured 12.5 GiB plus 1 GiB');
    if (step) assert.match(a.needsStep, step);
    else assert.ok(!a.needsStep);
    assert.deepEqual(result.options.map(o => o.letter), ['A', 'D'], 'no service and no external Skill textures a mesh');
  });
}

test('3d-texture fit: a 12 GB card hears that the card is too small', () => {
  const { a } = optionA(nvidia(12, '0.48.2'));
  assert.equal(a.available, false);
  assert.match(JSON.stringify(a), /memory/);
});

for (const name of ['amd-8', 'apple-silicon-16', 'cpu-only-16', 'nvidia-8']) {
  test(`3d-texture fit: ${name} is not suitable`, () => {
    const { a } = optionA({ ...readJson(sheetPath(name)), comfyui: comfy('0.48.2') });
    assert.equal(a.available, false);
    assert.deepEqual(a.picks, []);
  });
}

// ------------------------------------------------------------------------------------------------ the licence

test('the option card names the FLUX Non-Commercial License before the download and says personal use only', () => {
  const { a } = optionA(nvidia(16, '0.48.2'));
  assert.match(a.description, /show the user the FLUX Non-Commercial License v2\.1 first/);
  assert.match(a.description, /personal use only/);
});

test('company use: UltraTex is not offered, and the card says the licence does not allow company use', () => {
  const { a } = optionA(nvidia(16, '0.48.2'), ['3d-texture'], 'company');
  assert.deepEqual(a.picks, []);
  assert.match(JSON.stringify(a), /licence does not allow company use/);
});

// ------------------------------------------------------------------------------------------------ the chain

test('3d-from-views, 3d-refine and 3d-texture together: one option A card, the cut-out model counted once', () => {
  const { a } = optionA(nvidia(16, '0.48.2'), ['3d-from-views', '3d-refine', '3d-texture']);
  assert.deepEqual(a.picks.map(p => [p.need, p.entry]), [['3d-from-views', PIXAL], ['3d-refine', V31], ['3d-texture', ULTRATEX]]);
  const total = a.picks.reduce((sum, p) => sum + p.downloadBytes, 0) - 2 * BIREFNET_BYTES;
  assert.match(a.description, new RegExp(`about ${(total / 1e9).toFixed(2).replace('.', '\\.')} GB`), 'BiRefNet is counted once');
});

// ------------------------------------------------------------------------------------------------ the fetch

test('fetch dry run: UltraTex lists six files, the KV model in diffusion_models, and touches nothing', async t => {
  const cwd = useDir(t);
  const entry = ultratex(stack());
  writeJson(cwd, 'proj/media/project.json', { triage: { '3d': { pick: 'A', answeredBy: 'user', use: 'personal', needs: ['3d-texture'], route: entryRoute(entry),
    licenceAccepted: [{ entry: ULTRATEX, licence: entry.licence.name, on: '2026-12-14' }] } } });
  const sheet = writeJson(cwd, 'sheet.json', nvidia(16, '0.48.2'));
  const { deps, calls } = makeDeps(cwd);
  const out = await fetchStack(['--stack', STACK, '--entry', ULTRATEX, '--project', 'proj', '--package', PKG, '--sheet', sheet, '--dry-run'], deps);
  assert.equal(out.code, 0, out.err);
  assert.ok(out.out.includes(`${KV_PATH} to diffusion_models/${KV_PATH} (`), 'the KV model goes to ComfyUI\'s diffusion_models folder');
  for (const f of FILES.slice(1)) assert.ok(out.out.includes(f), f);
  assert.match(out.out, /6 file\(s\), 11\.2 GB into proj\/media\/models\/3d/);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});

// ------------------------------------------------------------------------------------------------ the shipped workflows

const wholeLinks = wf => {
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
  const source = (node, name) => byId.get(links.get(node.inputs.find(i => i.name === name)?.link)?.[1]);
  return { byId, source };
};

for (const [kind, rel] of Object.entries(WORKFLOWS)) {
  test(`the ${kind === 'one' ? 'one-picture' : 'front-and-views'} workflow is the pinned template with the KV model, an unwrap and a framed camera`, () => {
    const wf = JSON.parse(text(rel));
    const entry = ultratex(stack());
    const template = entry.workflow.templates[0];
    assert.deepEqual(wf.extra.agents_universe.derivedFrom, { repo: entry.workflow.repo, revision: entry.workflow.revision, path: template,
      sha256: entry.workflow.sha256[template], licence: 'MIT' });
    assert.equal(wf.extra.frontendVersion, undefined);
    assert.ok(!text(rel).includes('"ver"'), 'no frontend version stamps');
    const { source } = wholeLinks(wf);
    const nodes = type => wf.nodes.filter(n => n.type === type);
    assert.deepEqual(nodes('UNETLoader').map(n => n.widgets_values[0]), [KV_PATH]);
    assert.deepEqual(nodes('UNETLoader').map(n => n.properties.models.map(m => [m.name, m.directory])), [[[KV_PATH, 'diffusion_models']]],
      'the missing-model hint names the KV file, not the template\'s base model');
    assert.deepEqual(nodes('LoraLoaderModelOnly').map(n => n.widgets_values[0]).sort(),
      ['ultratex_flux2_klein_9b_albedo_lora_bf16.safetensors', 'ultratex_flux2_klein_9b_metallic_roughness_lora_bf16.safetensors']);
    // the mesh: Get 3D Components -> Decimate -> Smooth Normals -> Unwrap feeds the renders, both bakes and the GLB
    const unwrap = nodes('UnwrapMesh');
    assert.equal(unwrap.length, 1);
    assert.equal(source(unwrap[0], 'mesh').type, 'MeshSmoothNormals');
    assert.equal(source(source(unwrap[0], 'mesh'), 'mesh').type, 'DecimateMesh');
    for (const type of ['RenderMesh', 'BakeTextureFromViews', 'ApplyTextureToMesh']) {
      for (const n of nodes(type)) assert.equal(source(n, 'mesh')?.type, 'UnwrapMesh', `${type} reads the unwrapped mesh`);
    }
    const orbit = nodes('CreateCameraOrbit')[0];
    const cam = source(orbit, 'camera_info');
    assert.equal(cam.type, 'CreateCameraInfo');
    assert.equal(source(cam, 'mesh')?.type, 'UnwrapMesh', 'the camera is framed on the mesh');
    const cond = nodes('UltraTexConditioning')[0];
    const linked = name => cond.inputs.find(i => i.name === name)?.link != null;
    if (kind === 'one') {
      assert.equal(cond.widgets_values[0], 'off');
      assert.equal(source(cond, 'reference').type, 'ResizeAndPadImage');
    } else {
      assert.equal(cond.widgets_values[0], 'on');
      assert.deepEqual(['right', 'back', 'left', 'top', 'bottom'].map(v => linked(`extra_views.${v}`)), [true, true, true, false, false]);
      const loadedFrom = name => {
        let node = source(cond, name);
        while (node.type !== 'LoadImage') node = source(node, 'images');
        return node.title;
      };
      assert.equal(loadedFrom('reference'), 'Load Image (front view)');
      assert.equal(loadedFrom('extra_views.back'), 'Load Image (back view)');
      assert.equal(loadedFrom('extra_views.right'), "Load Image (the object's own left side)", 'the camera at +X sees the object\'s own left side');
      assert.equal(loadedFrom('extra_views.left'), "Load Image (the object's own right side)");
      for (const crop of nodes('ImageCropToMask')) assert.equal(crop.widgets_values[2], 1.1, 'framed with 1.1 padding like the renders');
    }
  });
}

// ------------------------------------------------------------------------------------------------ the guide

test('the guide says when to texture from one picture or from ready views, and the 3D table lists the need', () => {
  const guide = text('references/3d-texture.md');
  assert.match(guide, /^# 3D texture: UltraTex in ComfyUI/m);
  assert.match(guide, /`3d-texture`/);
  for (const rel of Object.values(WORKFLOWS)) assert.match(guide, new RegExp(rel.replace('references/', '').replace(/\./g, '\\.')));
  assert.match(guide, /Pick the views workflow whenever pictures of the other sides exist/);
  assert.match(guide, /FLUX Non-Commercial License/);
  assert.match(guide, /\*\*Flux KV Cache\.\*\*[^\n]*twice as slow[^\n]*leave it out/, 'the tested KV cache node is named and left out');
  assert.match(guide, /\*\*Top and bottom pictures\.\*\*[^\n]*not the 1\.1 of the side views/, 'top and bottom pictures need their own framing');
  assert.doesNotMatch(guide, /^- the `FluxKVCache` node;$/m);
  assert.match(text('references/3d.md'), /\| `3d-texture` \| textures for an existing 3D mesh from pictures of it \| A \(UltraTex in ComfyUI\) only \|/);
  assert.match(text('SKILL.md'), /`3d-texture` \(ComfyUI, \[templates\]\(references\/workflows\/index\.md\), \[3d-refine\]\(references\/3d-refine\.md\), \[3d-texture\]\(references\/3d-texture\.md\)\)/);
});
