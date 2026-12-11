// Plan 053: ComfyUI image-entry validation, staged fit, option cards and byte-identical legacy output. Fixture data only; no network.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { buildOptions } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { readJson, sheetPath } from '../fixtures/creative-tech-triage/helpers.mjs';

const imageFit = await import('../../registry/skills/creative-tech-triage/scripts/fit-image.mjs').catch(() => null);
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const IMAGE = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/image.json', import.meta.url));
const VIDEO = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/video.json', import.meta.url));
const STACKS = path.dirname(IMAGE);
const SHEETS = fileURLToPath(new URL('../fixtures/creative-tech-triage/sheets/', import.meta.url));
const GIB = 1024 ** 3;
const REV = '1'.repeat(40);
const WORKFLOW_REV = '2'.repeat(40);
const SHA = 'a'.repeat(64);
const MAIN = 'image.a.fixture-comfy-stage';
const GATED = 'image.a.fixture-comfy-gated';
const NON_COMMERCIAL = 'image.a.fixture-comfy-non-commercial';
const EDIT = 'image.a.fixture-comfy-edit';
const EXTRAS = 'image.a.fixture-comfy-extras';
const INT8 = 'fixture_int8_convrot';
const BF16 = 'fixture_bf16';
const Z = 'image.a.z-image-turbo';
const K = 'image.a.flux2-klein-4b';
const FOUND = { status: 'found', via: 'folder', version: '0.48.0' };

function fixtureFile(entryId, packageId, slot, precision, sizeGiB, override = {}) {
  const pathPart = override.pathPart ?? slot;
  return {
    slot,
    repo: 'Comfy-Org/fixture-image',
    revision: REV,
    path: `fixture/${entryId}/${packageId}/${pathPart}.safetensors`,
    bytes: Math.round(sizeGiB * GIB),
    sha256: SHA,
    gated: false,
    precision,
    ...override,
  };
}

function fixturePackage(entryId, id, precision, sizes = { diffusion: 11, text: 4, vae: 1 }) {
  return {
    id,
    precision,
    files: [
      fixtureFile(entryId, id, 'diffusion_model', precision, sizes.diffusion),
      fixtureFile(entryId, id, 'text_encoder', 'fp32', sizes.text),
      fixtureFile(entryId, id, 'vae', 'bf16', sizes.vae),
    ],
  };
}

function fixtureEntry(id = MAIN, task = 'image') {
  return {
    id,
    option: 'A',
    label: `Fixture staged ${task}`,
    tasks: [task],
    runtime: 'comfyui',
    maker: 'Comfy-Org/fixture-image',
    status: 'candidate',
    fit: 'comfy-stage',
    bestAt: 'General fixture images',
    ...(task === 'image' ? { sameModelAs: Z } : { sameModelAs: K }),
    minComfyui: '>=0.48.0',
    minComfyuiReason: 'fixture core-node floor',
    workflow: {
      repo: 'Comfy-Org/workflow_templates',
      revision: WORKFLOW_REV,
      templates: ['templates/fixture_image.json'],
      customNodes: [],
      sha256: { 'templates/fixture_image.json': SHA },
      licence: 'MIT',
      source: 'https://example.invalid/fixture-workflow',
      readOn: '2026-12-01',
      configuration: 'Fixture core-node workflow',
    },
    evidence: { status: 'fixture pinned listing', source: 'https://example.invalid/fixture-listing', readOn: '2026-12-01' },
    licence: {
      name: 'Fixture permissive licence', spdx: null, url: 'https://example.invalid/fixture-licence', commercial: 'yes',
      condition: null, revenueLimitUsd: null, credit: null, excludesRegions: [],
    },
    packages: [
      fixturePackage(id, INT8, 'int8_convrot'),
      fixturePackage(id, BF16, 'bf16', { diffusion: 6, text: 2, vae: 1 }),
    ],
  };
}

function fixtureStack() {
  const stack = readJson(IMAGE);
  stack.runtimes.push({
    id: 'comfyui', name: 'Comfy-Org/ComfyUI', delivery: 'user-managed', licence: 'GPL-3.0',
    downloadPage: 'https://comfy.org/download', readOn: '2026-12-01', builds: [], pin: 'comfyui-core',
  });
  stack.routeOrder = [
    { runtime: 'comfyui', when: 'comfyui-preferred' },
    { runtime: 'stable-diffusion-cpp', alternativeLabels: { image: 'Route without ComfyUI: stable-diffusion.cpp' } },
    { runtime: 'mflux' },
  ];
  const main = fixtureEntry();
  const gated = fixtureEntry(GATED);
  gated.label = 'Fixture gated alternative';
  gated.alternative = 'Gated fixture alternative';
  gated.bestAt = 'Fine detail with short prompts';
  gated.needsSignIn = true;
  gated.licence = {
    ...gated.licence,
    name: 'Fixture conditional licence', commercial: 'conditional', revenueLimitUsd: 1000000,
    modelCard: {
      url: `https://huggingface.co/Comfy-Org/fixture-image/tree/${REV}`, readOn: '2026-12-01',
      gateNotice: 'The fixture gate shares contact details. ',
    },
  };
  for (const pkg of gated.packages) {
    pkg.files[0].repo = 'Comfy-Org/fixture-gated-weights';
    pkg.files[0].gated = true;
  }
  const nonCommercial = fixtureEntry(NON_COMMERCIAL);
  nonCommercial.label = 'Fixture non-commercial alternative';
  nonCommercial.alternative = 'Non-commercial fixture alternative';
  nonCommercial.licence = { ...nonCommercial.licence, name: 'Fixture non-commercial licence', commercial: 'no' };
  const edit = fixtureEntry(EDIT, 'image-edit');
  edit.loraRequired = true;
  for (const pkg of edit.packages) {
    pkg.files.push(fixtureFile(EDIT, pkg.id, 'lora', 'bf16', 0.25, { optional: false }));
  }
  const extras = fixtureEntry(EXTRAS);
  extras.label = 'Fixture staged image with extras';
  extras.extras = [{ label: 'Fixture rewriter', repo: 'Comfy-Org/fixture-rewriter', revision: REV, note: 'fixture note' }];
  stack.entries = [main, gated, nonCommercial, edit, extras, ...stack.entries];
  return stack;
}

const entryOf = (stack, id = MAIN) => stack.entries.find(e => e.id === id);
const fitModule = () => { assert.ok(imageFit, 'fit-image.mjs exists'); return imageFit; };
const errorsFor = (mutate, id = MAIN) => {
  const stack = fixtureStack();
  mutate(entryOf(stack, id), stack);
  return lib.validateStack(stack);
};
const expectBad = (mutate, pattern, id = MAIN) => {
  const errors = errorsFor(mutate, id);
  assert.match(errors.join('\n'), pattern, errors.join('\n'));
};
const machineFor = (name, mutate = () => {}) => {
  const sheet = readJson(sheetPath(name));
  sheet.comfyui = FOUND;
  mutate(sheet);
  return lib.deriveMachine(sheet);
};
const comfyFit = (machine, entry = entryOf(fixtureStack()), options = {}) => fitModule().pickImage(machine, { id: 'comfyui', builds: [] }, entry, options);

// ------------------------------------------------------------------------------------------------ validation

test('CI-V1: the complete fixture validates, and every shipped stack keeps zero validation errors', () => {
  assert.deepEqual(lib.validateStack(fixtureStack()), []);
  for (const file of fs.readdirSync(STACKS).filter(f => f.endsWith('.json')).sort()) {
    assert.deepEqual(lib.validateStack(readJson(path.join(STACKS, file))), [], file);
  }
});

test('CI-V2: one or two text encoders, fp32 encoder/VAE files and an optional LoRA are valid', () => {
  for (const count of [1, 2]) {
    const stack = fixtureStack();
    const entry = entryOf(stack);
    entry.packages = [entry.packages[0]];
    const pkg = entry.packages[0];
    if (count === 2) pkg.files.push(fixtureFile(MAIN, INT8, 'text_encoder', 'fp32', 0.5, { pathPart: 'text_encoder_second' }));
    pkg.files.push(fixtureFile(MAIN, INT8, 'lora', 'bf16', 0.25, { optional: true }));
    pkg.files.find(f => f.slot === 'vae').precision = 'fp32';
    assert.deepEqual(lib.validateStack(stack), [], `text encoders: ${count}`);
  }
});

test('CI-V3: every package slot count and allowed slot is enforced', () => {
  const cases = [
    [p => { p.files = p.files.filter(f => f.slot !== 'diffusion_model'); }, /exactly one diffusion_model/],
    [p => { p.files.push(structuredClone(p.files.find(f => f.slot === 'diffusion_model'))); }, /exactly one diffusion_model/],
    [p => { p.files = p.files.filter(f => f.slot !== 'text_encoder'); }, /one or two text_encoder/],
    [p => {
      const text = p.files.find(f => f.slot === 'text_encoder');
      p.files.push(structuredClone(text), structuredClone(text));
    }, /one or two text_encoder/],
    [p => { p.files = p.files.filter(f => f.slot !== 'vae'); }, /exactly one vae/],
    [p => { p.files.push(structuredClone(p.files.find(f => f.slot === 'vae'))); }, /exactly one vae/],
    [p => {
      p.files.push(
        fixtureFile(MAIN, INT8, 'lora', 'bf16', 0.2, { optional: true, pathPart: 'lora_one' }),
        fixtureFile(MAIN, INT8, 'lora', 'bf16', 0.2, { optional: true, pathPart: 'lora_two' }),
      );
    }, /at most one lora/],
    [p => { p.files[1].slot = 'llm'; }, /only diffusion_model, text_encoder, vae and lora slots/],
  ];
  for (const [mutate, pattern] of cases) expectBad(e => mutate(e.packages[0]), pattern);
});

test('CI-V4: optional is LoRA-only, and a required LoRA is restricted to an image-edit-only entry', () => {
  expectBad(e => { e.packages[0].files[0].optional = true; }, /optional is allowed only on a lora file/);
  expectBad(e => {
    e.packages[0].files.push(fixtureFile(MAIN, INT8, 'lora', 'bf16', 0.2, { optional: false }));
  }, /lora file must set optional: true/);
  expectBad(e => { e.loraRequired = true; }, /loraRequired requires tasks exactly \['image-edit'\]/);
  expectBad(e => {
    e.loraRequired = false;
    e.packages[0].files.push(fixtureFile(MAIN, INT8, 'lora', 'bf16', 0.2, { optional: true }));
  }, /loraRequired must be true when present/);
  assert.deepEqual(errorsFor(() => {}, EDIT), []);
});

test('CI-V5: every staged file requires safetensors, a D23 owner, a full revision, gated boolean and a named precision', () => {
  expectBad(e => { e.packages[0].files[0].path = 'fixture/model.gguf'; }, /must end in \.safetensors/);
  expectBad(e => { e.packages[0].files[0].repo = 'outside-owner/fixture'; }, /D23: the repository outside-owner\/fixture/);
  expectBad(e => { e.packages[0].files[0].revision = 'main'; }, /40-character lowercase/);
  expectBad(e => { delete e.packages[0].files[0].gated; }, /gated must be true or false/);
  expectBad(e => { delete e.packages[0].files[0].precision; }, /precision must be one of int8, int8_convrot, fp16, bf16, fp32/);
  expectBad(e => { e.packages[0].files[0].precision = 'q8_0'; }, /precision must be one of int8, int8_convrot, fp16, bf16, fp32/);
});

test('CI-V6: fp32 is encoder/VAE-only, forbidden path precisions name the order, and nvfp4 explains the missing compute capability', () => {
  expectBad(e => { e.packages[0].files[0].precision = 'fp32'; }, /fp32 is allowed only on a text_encoder or vae file/);
  for (const word of ['w4a8', 'mixed', 'fp8']) {
    expectBad(e => { e.packages[0].files[0].path = `fixture/${word.toUpperCase()}_model.safetensors`; }, /maintainer's precision order: int8 \/ int8_convrot, then fp16, then bf16/);
  }
  for (const mutate of [
    e => { e.packages[0].files[0].precision = 'nvfp4'; },
    e => { e.packages[0].files[0].path = 'fixture/model_nvfp4.safetensors'; },
  ]) {
    expectBad(mutate, /sheet records no compute capability yet, so an nvfp4 file cannot be checked; the int8 file is the pick anyway/);
  }
});

test('CI-V7: package precision names its diffusion file and packages follow int8/int8_convrot, fp16, bf16 order', () => {
  expectBad(e => { e.packages[0].precision = 'bf16'; }, /package precision must name its diffusion_model file's precision/);
  expectBad(e => { e.packages.reverse(); }, /packages must be ordered int8 \/ int8_convrot, then fp16, then bf16/);
  expectBad(e => { e.packages[1].precision = 'q8_0'; e.packages[1].files[0].precision = 'q8_0'; }, /package precision must name its diffusion_model file's precision|precision must be one of/);
  const stack = fixtureStack();
  const entry = entryOf(stack);
  const fp16 = fixturePackage(MAIN, 'fixture_fp16', 'fp16', { diffusion: 5, text: 2, vae: 1 });
  entry.packages = [entry.packages[0], fp16, entry.packages[1]];
  assert.deepEqual(lib.validateStack(stack), []);
});

test('CI-V8: workflow pin, per-template SHA-256, licence, source and read date are required', () => {
  const pinCases = [
    [w => { w.revision = 'main'; }, /pinned workflow revision and an empty customNodes array/],
    [w => { w.customNodes = [{ name: 'fixture' }]; }, /pinned workflow revision and an empty customNodes array/],
    [w => { w.templates = []; }, /pinned workflow revision and an empty customNodes array/],
    [w => { w.repo = 'not-a-repo'; }, /pinned workflow revision and an empty customNodes array/],
    [w => { delete w.sha256; }, /one 64-hex sha256 per workflow template and nothing else/],
    [w => { w.sha256 = {}; }, /one 64-hex sha256 per workflow template and nothing else/],
    [w => { w.sha256.extra = SHA; }, /one 64-hex sha256 per workflow template and nothing else/],
    [w => { w.sha256['templates/fixture_image.json'] = 'bad'; }, /one 64-hex sha256 per workflow template and nothing else/],
    [w => { delete w.licence; }, /workflow licence must be text/],
    [w => { w.source = 'http://example.invalid/workflow'; }, /workflow source must be an https URL/],
    [w => { w.readOn = '2026-02-30'; }, /workflow readOn must be a valid date/],
  ];
  for (const [mutate, pattern] of pinCases) expectBad(e => mutate(e.workflow), pattern);
});

test('CI-V9: minComfyui and dated listing evidence are mandatory', () => {
  expectBad(e => { delete e.minComfyui; }, /comfy-stage requires minComfyui with minComfyuiReason/);
  expectBad(e => { delete e.minComfyuiReason; }, /minComfyuiReason/);
  expectBad(e => { delete e.evidence; }, /download budget needs a dated listing and its evidence/);
  expectBad(e => { e.evidence.source = 'http://example.invalid/listing'; }, /download budget needs a dated listing and its evidence/);
  expectBad(e => { e.evidence.readOn = '2026-13-01'; }, /download budget needs a dated listing and its evidence/);
});

test('CI-V10: bestAt is required, short, one line and at most one sentence', () => {
  expectBad(e => { delete e.bestAt; }, /bestAt is required/);
  expectBad(e => { e.bestAt = 'x'.repeat(91); }, /bestAt must be one line of at most 90 characters with no internal full stop/);
  expectBad(e => { e.bestAt = 'Two sentences. Here.'; }, /bestAt must be one line of at most 90 characters with no internal full stop/);
  expectBad(e => { e.bestAt = 'Two lines\nhere'; }, /bestAt must be one line of at most 90 characters with no internal full stop/);
});

test('CI-V11: every listed superlative is refused as a whole word with the owner-page reason', () => {
  for (const word of ['best', 'fastest', 'highest', 'most', 'top', 'leading', 'state-of-the-art', 'unmatched', 'world-class']) {
    expectBad(e => { e.bestAt = `A ${word.toUpperCase()} fixture`; }, /a superlative needs the owner's page and is not allowed in bestAt/);
  }
  const stack = fixtureStack();
  entryOf(stack).bestAt = 'Fine detail with short prompts.';
  assert.deepEqual(lib.validateStack(stack), []);
});

test('CI-V12: a gated file requires sign-in and a pinned Hugging Face model-card gate notice', () => {
  expectBad(e => { e.needsSignIn = false; }, /gated files require needsSignIn: true/, GATED);
  expectBad(e => { delete e.licence.modelCard; }, /gated model card needs a gate notice and a pinned Hugging Face URL/, GATED);
  expectBad(e => { e.licence.modelCard.gateNotice = ''; }, /gated model card needs a gate notice and a pinned Hugging Face URL/, GATED);
  expectBad(e => { e.licence.modelCard.url = 'https://huggingface.co/Comfy-Org/fixture-image/tree/main'; }, /gated model card needs a gate notice and a pinned Hugging Face URL/, GATED);
});

test('CI-V13: extras are optional pinned prompt-rewriter records with a D23 owner and text', () => {
  expectBad(e => { e.extras = {}; }, /extras must be a list of label, repo, revision and note/, EXTRAS);
  expectBad(e => { e.extras[0].repo = 'outside-owner/rewriter'; }, /D23: the repository outside-owner\/rewriter/, EXTRAS);
  expectBad(e => { e.extras[0].revision = 'main'; }, /extras revision must be a 40-character lowercase commit/, EXTRAS);
  expectBad(e => { e.extras[0].label = ''; }, /extras label and note must be text/, EXTRAS);
  expectBad(e => { e.extras[0].note = ''; }, /extras label and note must be text/, EXTRAS);
  expectBad(e => { delete e.extras; }, /^$/, EXTRAS);
});

test('CI-V14: comfy-stage is refused outside the image modality', () => {
  const stack = readJson(VIDEO);
  const entry = stack.entries.find(e => e.runtime === 'comfyui');
  entry.fit = 'comfy-stage';
  assert.match(lib.validateStack(stack).join('\n'), /fit comfy-stage is only for ComfyUI image entries/);
});

// ------------------------------------------------------------------------------------------------ fit

test('CI-F1: comfyImageStages sums text encoders and includes a required edit LoRA in diffusion', () => {
  const { comfyImageStages } = fitModule();
  const plain = comfyImageStages(entryOf(fixtureStack()).packages[0]);
  assert.deepEqual(plain, { textEncoderBytes: 4 * GIB, diffusionBytes: 11 * GIB, vaeBytes: GIB, largestBytes: 11 * GIB });
  const edit = entryOf(fixtureStack(), EDIT).packages[0];
  assert.deepEqual(comfyImageStages(edit), {
    textEncoderBytes: 4 * GIB, diffusionBytes: 11.25 * GIB, vaeBytes: GIB, largestBytes: 11.25 * GIB,
  });
});

test('CI-F2: a 16 GB NVIDIA sheet fits by the largest stage when the whole-package card sum would not fit', () => {
  const fit = comfyFit(machineFor('nvidia-16'));
  assert.equal(fit.verdict, 'fits');
  assert.equal(fit.pkg.id, INT8);
  assert.equal(fit.device, 'cuda');
  assert.equal(fit.build, null);
  assert.equal(fit.needGiB, 14.75);
  assert.ok((lib.packageBytes(fit.pkg) / GIB) * 1.25 + 1 > 16);
  assert.equal(fit.downloadBytes, 16 * GIB);
  assert.equal(fit.addedFileBytes, 16 * GIB);
  assert.equal(fit.diskNeedBytes, 16 * GIB * 1.2);
  assert.deepEqual(fit.notes, [
    'Fit is a heuristic (the largest loading stage x 1.25 + 1 GiB on the card, the package x 1.1 + 4 GiB in system memory), unverified. Download size from the pinned listing (read 2026-12-01).',
  ]);
});

test('CI-F3: the next bf16 package is the fallback when int8 does not fit the card', () => {
  const fit = comfyFit(machineFor('nvidia-12'));
  assert.equal(fit.verdict, 'fits');
  assert.equal(fit.pkg.id, BF16);
  assert.equal(fit.needGiB, 8.5);
});

test('CI-F4: system-memory failure is distinct from card memory, and disk remains disk', () => {
  const memory = comfyFit(machineFor('nvidia-16', sheet => { sheet.memoryGiB = 12; }));
  assert.deepEqual([memory.verdict, memory.reason], ['no-fit', 'system memory']);
  const disk = comfyFit(machineFor('nvidia-16', sheet => { sheet.freeDiskGiB = 1; }));
  assert.deepEqual([disk.verdict, disk.reason], ['no-fit', 'disk']);
});

test('CI-F5: held, Apple, CPU-only, AMD and Intel take the image-specific refusal reasons', () => {
  const held = entryOf(fixtureStack());
  held.status = 'held';
  assert.deepEqual(comfyFit(machineFor('nvidia-16'), held), { verdict: 'no-fit', reason: 'held', notes: [] });
  for (const [name, reason] of [
    ['apple-silicon-16', 'no ComfyUI image route on Apple yet'],
    ['cpu-only-16', 'not offered without an NVIDIA card with CUDA'],
    ['amd-8', 'not offered without an NVIDIA card with CUDA'],
  ]) {
    const fit = comfyFit(machineFor(name));
    assert.deepEqual([fit.verdict, fit.reason], ['no-fit', reason], name);
  }
  const intel = machineFor('amd-8', sheet => { sheet.gpus[0].name = 'Intel Arc Fixture'; });
  const intelFit = comfyFit(intel);
  assert.deepEqual([intelFit.verdict, intelFit.reason], ['no-fit', 'not offered without an NVIDIA card with CUDA']);
});

test('CI-F6: unknown NVIDIA memory and unknown system memory return unknown', () => {
  const nvidia = comfyFit(machineFor('nvidia-16', sheet => { sheet.gpus[0].vramGiB = null; }));
  assert.deepEqual([nvidia.verdict, nvidia.reason], ['unknown', 'memory unknown']);
  const system = comfyFit(machineFor('nvidia-16', sheet => { sheet.memoryGiB = null; }));
  assert.deepEqual([system.verdict, system.reason], ['unknown', 'memory unknown']);
});

test('CI-F7: missing Desktop has the video rule, package selection is honored, and shared files count once on disk', () => {
  const noDesktop = comfyFit(machineFor('nvidia-16', sheet => { sheet.comfyui = { status: 'not found', via: null, version: null }; sheet.os.architecture = 'arm64'; }));
  assert.deepEqual([noDesktop.verdict, noDesktop.reason], ['no-fit', 'ComfyUI Desktop unavailable for this system']);
  const selected = comfyFit(machineFor('nvidia-16'), entryOf(fixtureStack()), { packageId: BF16 });
  assert.equal(selected.pkg.id, BF16);
  const filesCounted = new Set(selected.pkg.files.map(lib.fileKey));
  const shared = comfyFit(machineFor('nvidia-16'), entryOf(fixtureStack()), { packageId: BF16, filesCounted });
  assert.equal(shared.addedFileBytes, 0);
  assert.equal(shared.diskNeedBytes, 0);
});

test('CI-F8: every shipped non-ComfyUI image entry delegates to pickEntry byte-for-byte on every sheet', () => {
  const { pickImage } = fitModule();
  const stack = readJson(IMAGE);
  let compared = 0;
  for (const file of fs.readdirSync(SHEETS).filter(f => f.endsWith('.json')).sort()) {
    const sheet = readJson(path.join(SHEETS, file));
    const machine = lib.deriveMachine(sheet);
    for (const entry of stack.entries.filter(e => e.option === 'A')) {
      const runtime = stack.runtimes.find(r => r.id === entry.runtime);
      assert.deepEqual(pickImage(machine, runtime, entry), lib.pickEntry(machine, runtime, entry), `${file} ${entry.id}`);
      compared += 1;
    }
  }
  assert.equal(compared, fs.readdirSync(SHEETS).filter(f => f.endsWith('.json')).length * stack.entries.filter(e => e.option === 'A').length);
});

// ------------------------------------------------------------------------------------------------ cards and routes

const cardFor = (stack, needs = ['image'], sheetName = 'nvidia-16', use = 'company') => {
  const sheet = readJson(sheetPath(sheetName));
  sheet.comfyui = FOUND;
  return buildOptions({ sheet, stack, needs, use, today: Date.parse('2026-12-11T00:00:00Z') });
};

test('CI-C1: ComfyUI found picks the staged image and uses the existing install-free card wording and download line', () => {
  const result = cardFor(fixtureStack());
  const card = result.options[0];
  assert.equal(card.picks[0].entry, MAIN);
  assert.equal(card.available, true);
  assert.match(card.description, /images with Fixture staged image in ComfyUI on the NVIDIA card/);
  assert.match(card.description, /Download heuristic: about .* from the pinned file sizes \(https:\/\/example\.invalid\/fixture-listing, read 2026-12-01\)/);
  assert.doesNotMatch(card.description, /clip|offload|idle parts/i);
  assert.ok(card.notes.some(n => n.includes('Fit is a heuristic (the largest loading stage')));
  assert.ok(result.askRoute);
  assert.ok(result.askRoute.options.some(o => o.label === 'Route without ComfyUI: stable-diffusion.cpp'));
});

test('CI-C2: an older ComfyUI gets the update step; absent ComfyUI gets install only through the same-model offer', () => {
  const oldSheet = readJson(sheetPath('nvidia-16'));
  oldSheet.comfyui = { status: 'found', via: 'folder', version: '0.24.0' };
  const old = buildOptions({ sheet: oldSheet, stack: fixtureStack(), needs: ['image'] }).options[0];
  assert.match(old.needsStep, /^update ComfyUI \(found version 0\.24\.0\): fixture core-node floor/);

  const absentSheet = readJson(sheetPath('nvidia-16'));
  absentSheet.comfyui = { status: 'not found', via: null, version: null };
  const install = buildOptions({ sheet: absentSheet, stack: fixtureStack(), needs: ['image'] }).options[0];
  assert.equal(install.picks[0].entry, MAIN);
  assert.match(install.needsStep, /^Install the current ComfyUI release/);

  const offStack = fixtureStack();
  offStack.entries = offStack.entries.filter(e => e.id === MAIN || e.runtime !== 'comfyui');
  delete entryOf(offStack).sameModelAs;
  const off = buildOptions({ sheet: absentSheet, stack: offStack, needs: ['image'] }).options[0];
  assert.equal(off.picks[0].entry, Z);
  assert.equal(off.needsStep, null);
  assert.doesNotMatch(off.description, /Install the current ComfyUI release/);
});

test('CI-C3: the image gate sentence names each gated repository of the picked package, not the entry maker', () => {
  const result = cardFor(fixtureStack());
  const text = result.options[0].description;
  assert.match(text, /Agree to the terms at https:\/\/huggingface\.co\/Comfy-Org\/fixture-gated-weights and type hf auth login/);
  assert.doesNotMatch(text, /Agree to the terms at https:\/\/huggingface\.co\/Comfy-Org\/fixture-image and type hf auth login/);
});

test('CI-C4: Default (Recommended) and Best at appear on the route choices that carry bestAt', () => {
  const alternativeBestAt = fixtureStack();
  delete entryOf(alternativeBestAt).bestAt;
  const result = cardFor(alternativeBestAt);
  const options = result.askRoute.options;
  assert.equal(options[0].label, 'Default (Recommended)');
  assert.doesNotMatch(options[0].description, /Best at:/);
  const gated = options.find(o => o.label === 'Gated fixture alternative');
  assert.match(gated.description, / Best at: Fine detail with short prompts$/);

  const own = fixtureStack();
  entryOf(own).bestAt = 'Small fixture batches';
  entryOf(own, GATED).bestAt = undefined;
  const ownOptions = cardFor(own).askRoute.options;
  assert.equal(ownOptions[0].label, 'Default (Recommended)');
  assert.match(ownOptions[0].description, / Best at: Small fixture batches$/);
});

test('CI-C5: with no bestAt choice the route question is unchanged; extras add one note each', () => {
  const bare = fixtureStack();
  for (const entry of bare.entries) delete entry.bestAt;
  const result = cardFor(bare);
  assert.equal(result.askRoute.options[0].label, 'Default');
  assert.ok(result.askRoute.options.every(o => !o.description.includes('Best at:')));

  const onlyExtras = fixtureStack();
  onlyExtras.entries = onlyExtras.entries.filter(e => e.id === EXTRAS || !e.id.includes('fixture-comfy'));
  const extrasCard = cardFor(onlyExtras).options[0];
  assert.equal(extrasCard.picks[0].entry, EXTRAS);
  assert.ok(extrasCard.notes.includes('Fixture rewriter: optional prompt rewriter, not part of the download or the fit (fixture note)'));
});

test('CI-C6: the non-commercial fixture has no offerForCompany and is withheld for company use but offered personally', () => {
  const stack = fixtureStack();
  assert.equal(Object.hasOwn(entryOf(stack, NON_COMMERCIAL).licence, 'offerForCompany'), false);
  const company = cardFor(stack);
  assert.ok(!company.askRoute.options.some(o => o.label === 'Non-commercial fixture alternative'));
  const personal = cardFor(stack, ['image'], 'nvidia-16', 'personal');
  assert.ok(personal.askRoute.options.some(o => o.label === 'Non-commercial fixture alternative'));
});

// ------------------------------------------------------------------------------------------------ unchanged parent output

test('CI-U1: all 576 shipped-image buildOptions combinations match the parent-commit JSON hash', () => {
  const stack = readJson(IMAGE);
  const states = [
    ['found-0.48.0', { status: 'found', via: 'folder', version: '0.48.0' }],
    ['found-0.24.0', { status: 'found', via: 'folder', version: '0.24.0' }],
    ['found-unreadable', { status: 'found', via: 'desktop app', version: null }],
    ['not-found', { status: 'not found', via: null, version: null }],
  ];
  const matrix = {};
  for (const file of fs.readdirSync(SHEETS).filter(f => f.endsWith('.json')).sort()) {
    for (const needs of [['image'], ['image-edit'], ['image', 'image-edit']]) {
      for (const use of ['personal', 'company']) {
        for (const [stateName, comfyui] of states) {
          for (const allow of [false, true]) {
            const sheet = readJson(path.join(SHEETS, file));
            sheet.comfyui = comfyui;
            const key = `${file}|${needs.join(',')}|${use}|${stateName}|install=${allow}`;
            matrix[key] = JSON.stringify(buildOptions({ sheet, stack, needs, use, today: Date.parse('2026-12-11T00:00:00Z') }));
          }
        }
      }
    }
  }
  assert.equal(Object.keys(matrix).length, 576);
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(matrix)).digest('hex'), 'a2eec62860e66689a2e7e96d4df833413ede7a2766e4dbeba67066498d726a5c');
});
