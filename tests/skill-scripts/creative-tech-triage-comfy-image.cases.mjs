// Plan 053: ComfyUI image-entry validation, staged fit, option cards and byte-identical legacy output. Fixture data only; no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { buildOptions, renderStackPage } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { fitTable } from '../../registry/skills/creative-tech-triage/scripts/hf-fit.mjs';
import { FITS } from '../../registry/skills/creative-tech-triage/scripts/fit-registry.mjs';
import { makeDeps, readJson, sheetPath, stackPath, useDir, withoutListings, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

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
const Z_COMFY = 'image.a.z-image-turbo.comfy';
const MOSS_COMFY = 'image.a.moss-image.comfy';
const MOSS_PACKAGE = 'moss_image_sft_int8_convrot';
const K = 'image.a.flux2-klein-4b';
const FOUND = { status: 'found', via: 'folder', version: '0.48.0' };
const c = lib.printable;
// The closing words of the helper text (triage.mjs waitingText): the acceptance is recorded only on the user's own word.
const ON_USER_WORD = "record the acceptance only on the user's own yes, and a timeout or no answer records nothing";
const cardStep = (name, url, forbids) => `show the user the ${c(name)} first (${c(url)}), which forbids ${c(forbids)}; ${ON_USER_WORD}; nothing is fetched until it is recorded`;
const capital = text => `${text[0].toUpperCase()}${text.slice(1)}.`;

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

function withoutComfy(stack) {
  const copy = structuredClone(stack);
  copy.runtimes = copy.runtimes.filter(r => r.id !== 'comfyui');
  delete copy.routeOrder;
  copy.entries = copy.entries.filter(e => e.runtime !== 'comfyui');
  return copy;
}

function fixtureStack() {
  const stack = withoutComfy(readJson(IMAGE));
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
  gated.maker = 'Comfy-Org/fixture-gated-weights';
  gated.needsSignIn = true;
  gated.licence = {
    ...gated.licence,
    name: 'Fixture conditional licence', commercial: 'conditional', revenueLimitUsd: 1000000,
    modelCard: {
      url: `https://huggingface.co/Comfy-Org/fixture-gated-weights/tree/${REV}`, readOn: '2026-12-01',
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
  nonCommercial.licence = {
    ...nonCommercial.licence,
    name: 'Fixture non-commercial licence', commercial: 'no', needsAcceptance: true, forbids: 'commercial use',
  };
  const edit = fixtureEntry(EDIT, 'image-edit');
  edit.loraRequired = true;
  for (const pkg of edit.packages) {
    pkg.files.push(fixtureFile(EDIT, pkg.id, 'lora', 'bf16', 0.25));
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
    [p => { p.files[1].slot = 'llm'; }, /only diffusion_model, text_encoder, vae, lora and depth_model slots/],
  ];
  for (const [mutate, pattern] of cases) expectBad(e => mutate(e.packages[0]), pattern);
});

test('CI-V4: optional is LoRA-only, and loraRequired supports dual-task ComfyUI entries as well as image-edit-only', () => {
  expectBad(e => { e.packages[0].files[0].optional = true; }, /optional is allowed only on a lora file/);
  for (const optional of [false, 'yes', 1]) {
    expectBad(e => { e.packages[0].files[0].optional = optional; }, /optional must be true when present/);
  }
  expectBad(e => {
    e.packages[1].files = e.packages[1].files.filter(f => f.slot !== 'lora');
  }, /package fixture_bf16: loraRequired needs exactly one lora file/, EDIT);
  expectBad(e => {
    e.packages[0].files.push(fixtureFile(EDIT, INT8, 'lora', 'bf16', 0.2, { pathPart: 'second_lora' }));
  }, /loraRequired needs exactly one lora file/, EDIT);
  expectBad(e => {
    e.packages[0].files.find(f => f.slot === 'lora').optional = true;
  }, /a required lora file must not set optional/, EDIT);
  expectBad(e => {
    e.packages[0].files.push(fixtureFile(MAIN, INT8, 'lora', 'bf16', 0.2, { optional: false }));
  }, /lora file must set optional: true/);
  expectBad(e => { e.loraRequired = true; }, /loraRequired needs exactly one lora file/);
  assert.deepEqual(errorsFor(e => {
    e.tasks = ['image', 'image-edit'];
    e.loraRequired = true;
    e.workflow.loraTemplates = [...e.workflow.templates];
    for (const pkg of e.packages) pkg.files.push(fixtureFile(MAIN, pkg.id, 'lora', 'bf16', 0.2));
  }), []);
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
  expectBad(e => { e.bestAt = 'x'.repeat(91); }, /bestAt must be one line of at most 90 characters with no sentence break/);
  expectBad(e => { e.bestAt = 'Two sentences. Here.'; }, /bestAt must be one line of at most 90 characters with no sentence break/);
  expectBad(e => { e.bestAt = 'Two lines\nhere'; }, /bestAt must be one line of at most 90 characters with no sentence break/);
  const stack = fixtureStack();
  entryOf(stack).bestAt = 'FLUX.2 detail at 1.5x';
  assert.deepEqual(lib.validateStack(stack), []);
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
  expectBad(e => {
    e.licence.modelCard.url += '/a path with spaces';
  }, /gated model card needs a gate notice and a pinned Hugging Face URL/, GATED);
  expectBad(e => {
    e.packages[0].files[0].repo = 'Comfy-Org/fixture-image';
  }, /a gated file must come from entry.maker or entry.makers/, GATED);
  const stack = fixtureStack();
  const entry = entryOf(stack, GATED);
  entry.makers = [entry.maker, 'Comfy-Org/fixture-image'];
  entry.licences = { 'Comfy-Org/fixture-image': structuredClone(entry.licence) };
  entry.packages[0].files[0].repo = 'Comfy-Org/fixture-image';
  assert.deepEqual(lib.validateStack(stack), []);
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

test('CI-V15: every comfy-stage field rendered by the page is validated', () => {
  expectBad(e => { delete e.workflow.configuration; }, /workflow configuration must be text/);
  expectBad(e => { e.maker = 'not a repository'; }, /maker must be owner\/repo/);
  expectBad(e => { e.evidence.source = 'https://user:password@example.invalid/listing'; }, /download budget needs a dated listing and its evidence/);
  expectBad(e => { e.workflow.source = 'https://example.invalid/a path'; }, /workflow source must be an https URL/);
  for (const modelCard of [
    { url: 'http://example.invalid/card', readOn: '2026-12-01' },
    { url: 'https://example.invalid/card', readOn: '2026-02-30' },
  ]) {
    expectBad(e => { e.licence.modelCard = modelCard; }, /model card needs an https URL and a valid readOn/);
  }
});

test('CI-V16: optional bestAt on any option A entry uses the comfy-stage sentence rule', () => {
  const stack = readJson(IMAGE);
  entryOf(stack, Z).bestAt = 'Two sentences. Here.';
  assert.match(lib.validateStack(stack).join('\n'), /entry image.a.z-image-turbo: bestAt must be one line/);
  entryOf(stack, Z).bestAt = 'FLUX.2 detail at 1.5x';
  assert.deepEqual(lib.validateStack(stack), []);
});

test('CI-V25: installWhen never validates next to below-maker-size, an unknown value is refused, and sameModelAs is required except on static ComfyUI alternatives with never', () => {
  assert.deepEqual(errorsFor(e => { e.installWhen = 'never'; }), []);
  expectBad(e => { e.installWhen = 'always'; }, /installWhen must be below-maker-size \(the card offers to install ComfyUI only when the same-model pick is below the maker's own sizes\) or never \(the card never asks to install ComfyUI for that entry; it is offered only where ComfyUI is found\)/);
  expectBad(e => { e.installWhen = 'never'; delete e.sameModelAs; }, /installWhen requires sameModelAs/);
  expectBad(e => { e.installWhen = 'below-maker-size'; delete e.sameModelAs; e.alternative = 'Alt fixture'; }, /installWhen requires sameModelAs/);
  assert.deepEqual(errorsFor(e => { e.installWhen = 'never'; delete e.sameModelAs; e.alternative = 'Alt fixture'; }), []);
  assert.equal(readJson(IMAGE).entries.find(e => e.id === Z_COMFY).installWhen, 'never');
});

test('CI-V26: a required LoRA declares every template that loads it, and loraTemplates stays within workflow.templates', () => {
  const dualTask = e => {
    e.tasks = ['image', 'image-edit'];
    e.loraRequired = true;
    e.workflow.templates = ['templates/fixture_image.json', 'templates/fixture_image_edit.json'];
    e.workflow.sha256 = Object.fromEntries(e.workflow.templates.map(template => [template, SHA]));
    for (const pkg of e.packages) pkg.files.push(fixtureFile(MAIN, pkg.id, 'lora', 'bf16', 0.2));
  };
  expectBad(e => dualTask(e), /loraRequired outside image-edit-only entries needs workflow\.loraTemplates naming every workflow template/);
  expectBad(e => {
    dualTask(e);
    e.workflow.loraTemplates = ['templates/fixture_image.json'];
  }, /loraRequired outside image-edit-only entries needs workflow\.loraTemplates naming every workflow template/);
  expectBad(e => {
    dualTask(e);
    e.workflow.loraTemplates = ['templates/not-a-workflow-template.json'];
  }, /workflow\.loraTemplates must be a subset of workflow\.templates without duplicates/);
  assert.deepEqual(errorsFor(e => {
    dualTask(e);
    e.workflow.loraTemplates = [...e.workflow.templates];
  }), []);
});

// ------------------------------------------------------------------------------------------------ fit

test('CI-F1: comfyImageStages sums text encoders and includes a required edit LoRA in diffusion', () => {
  const { comfyImageStages } = fitModule();
  const basePackage = entryOf(fixtureStack()).packages[0];
  const plain = comfyImageStages(basePackage);
  assert.deepEqual(plain, { textEncoderBytes: 4 * GIB, diffusionBytes: 11 * GIB, vaeBytes: GIB, largestBytes: 11 * GIB });
  const edit = entryOf(fixtureStack(), EDIT).packages[0];
  assert.deepEqual(comfyImageStages(edit), {
    textEncoderBytes: 4 * GIB, diffusionBytes: 11.25 * GIB, vaeBytes: GIB, largestBytes: 11.25 * GIB,
  });
  const twoEncoders = structuredClone(basePackage);
  twoEncoders.files.push(fixtureFile(MAIN, INT8, 'text_encoder', 'fp32', 0.5, { pathPart: 'second_encoder' }));
  assert.equal(comfyImageStages(twoEncoders).textEncoderBytes, 4.5 * GIB);
  const optionalLora = structuredClone(basePackage);
  optionalLora.files.push(fixtureFile(MAIN, INT8, 'lora', 'bf16', 0.25, { optional: true }));
  assert.equal(comfyImageStages(optionalLora).diffusionBytes, 11 * GIB);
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
    ['apple-silicon-16', 'no ComfyUI image route on a Mac yet'],
    ['cpu-only-16', 'not offered without an NVIDIA card with CUDA'],
    ['amd-8', 'not offered without an NVIDIA card with CUDA'],
  ]) {
    const fit = comfyFit(machineFor(name));
    assert.deepEqual([fit.verdict, fit.reason], ['no-fit', reason], name);
  }
  const macWithoutApple = comfyFit(machineFor('apple-silicon-16', sheet => {
    sheet.os.architecture = 'x64';
    sheet.unifiedMemory = false;
  }));
  assert.deepEqual([macWithoutApple.verdict, macWithoutApple.reason], ['no-fit', 'no ComfyUI image route on a Mac yet']);
  const intel = machineFor('amd-8', sheet => { sheet.gpus[0].name = 'Intel Arc Fixture'; });
  const intelFit = comfyFit(intel);
  assert.deepEqual([intelFit.verdict, intelFit.reason], ['no-fit', 'not offered without an NVIDIA card with CUDA']);
});

test('CI-F6: unknown NVIDIA memory and unknown system memory return unknown', () => {
  const nvidia = comfyFit(machineFor('nvidia-16', sheet => { sheet.gpus[0].vramGiB = null; }));
  assert.deepEqual([nvidia.verdict, nvidia.reason], ['unknown', 'memory unknown']);
  const system = comfyFit(machineFor('nvidia-16', sheet => { sheet.memoryGiB = null; }));
  assert.deepEqual([system.verdict, system.reason], ['unknown', 'memory unknown']);
  assert.equal(comfyFit(machineFor('nvidia-16', sheet => { sheet.gpus[0].vramGiB = null; }), entryOf(fixtureStack()), { packageId: 'missing' }).verdict, 'unknown');
  assert.equal(comfyFit(machineFor('nvidia-16', sheet => { sheet.memoryGiB = null; }), entryOf(fixtureStack()), { packageId: 'missing' }).verdict, 'unknown');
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
    for (const entry of stack.entries.filter(e => e.option === 'A' && e.runtime !== 'comfyui')) {
      const runtime = stack.runtimes.find(r => r.id === entry.runtime);
      assert.deepEqual(pickImage(machine, runtime, entry), lib.pickEntry(machine, runtime, entry), `${file} ${entry.id}`);
      compared += 1;
    }
  }
  assert.equal(compared, fs.readdirSync(SHEETS).filter(f => f.endsWith('.json')).length * stack.entries.filter(e => e.option === 'A' && e.runtime !== 'comfyui').length);
});

test('CI-F9: card-only and mixed package failures, CUDA, earlier disk use and unknown disk are distinguished', () => {
  const cardOnly = comfyFit(machineFor('nvidia-4'));
  assert.deepEqual([cardOnly.verdict, cardOnly.reason], ['no-fit', 'memory']);
  const mixedEntry = entryOf(fixtureStack());
  mixedEntry.packages[0].files.find(f => f.slot === 'diffusion_model').bytes = 6 * GIB;
  mixedEntry.packages[1].files.find(f => f.slot === 'diffusion_model').bytes = 11 * GIB;
  const mixed = comfyFit(machineFor('nvidia-12', sheet => { sheet.memoryGiB = 16; }), mixedEntry);
  assert.deepEqual([mixed.verdict, mixed.reason], ['no-fit', 'system memory']);
  const noCuda = comfyFit(machineFor('nvidia-16', sheet => { sheet.gpuBackends.cuda = 'absent'; }));
  assert.deepEqual([noCuda.verdict, noCuda.reason], ['no-fit', 'not offered without an NVIDIA card with CUDA']);
  const diskMachine = machineFor('nvidia-16', sheet => { sheet.freeDiskGiB = 20; });
  assert.equal(comfyFit(diskMachine, entryOf(fixtureStack()), { packageId: INT8 }).verdict, 'fits');
  const disk = comfyFit(diskMachine, entryOf(fixtureStack()), { packageId: INT8, usedDiskBytes: GIB });
  assert.deepEqual([disk.verdict, disk.reason], ['no-fit', 'disk']);
  const unknownDisk = comfyFit(machineFor('nvidia-16', sheet => { sheet.freeDiskGiB = null; }));
  assert.ok(unknownDisk.notes.includes('free disk unknown'));
});

test('CI-F10: hf-fit uses the staged image fit and its evidence wording', () => {
  const table = fitTable(readJson(sheetPath('nvidia-16')), fixtureStack());
  const fit = table.entries.find(e => e.id === MAIN).packages.find(p => p.id === INT8);
  assert.equal(fit.needGiB, 14.75);
  assert.equal(fit.device, 'cuda');
  assert.equal(fit.verdict, 'fits');
  assert.equal(fit.heuristic, 'Fit: largest loading stage x 1.25 + 1 GiB, a heuristic. Sizes: https://example.invalid/fixture-listing. Read 2026-12-01.');
});

test('CI-F11: the fetch precision gate accepts only the staged ComfyUI image rungs', () => {
  const entry = entryOf(fixtureStack());
  for (const precision of ['int8', 'int8_convrot', 'fp16', 'bf16']) {
    assert.equal(lib.isAllowedPrecision(entry, { precision }), true, precision);
  }
  for (const precision of ['fp32', 'f16', 'q4_k_m', 'int8-convrot']) {
    assert.equal(lib.isAllowedPrecision(entry, { precision }), false, precision);
  }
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

test('CI-C3: the image gate names two gated repositories and falls back to the maker without one', () => {
  const stack = fixtureStack();
  const gated = entryOf(stack, GATED);
  gated.makers = [gated.maker, 'Comfy-Org/fixture-gated-vae'];
  gated.licences = { 'Comfy-Org/fixture-gated-vae': structuredClone(gated.licence) };
  for (const pkg of gated.packages) {
    const vae = pkg.files.find(f => f.slot === 'vae');
    vae.repo = 'Comfy-Org/fixture-gated-vae';
    vae.gated = true;
  }
  assert.deepEqual(lib.validateStack(stack), []);
  const text = cardFor(stack).options[0].description;
  assert.match(text, /https:\/\/huggingface\.co\/Comfy-Org\/fixture-gated-weights and https:\/\/huggingface\.co\/Comfy-Org\/fixture-gated-vae/);
  const fallback = fixtureStack();
  for (const pkg of entryOf(fallback, GATED).packages) for (const file of pkg.files) file.gated = false;
  assert.match(cardFor(fallback).options[0].description, /Agree to the terms at https:\/\/huggingface\.co\/Comfy-Org\/fixture-gated-weights and type hf auth login/);
});

test('CI-C4: Default (Recommended) and Best at appear on the route choices that carry bestAt', () => {
  const alternativeBestAt = fixtureStack();
  delete entryOf(alternativeBestAt).bestAt;
  const result = cardFor(alternativeBestAt);
  const options = result.askRoute.options;
  assert.equal(options[0].label, 'Default (Recommended)');
  assert.doesNotMatch(options[0].description, /Best at:/);
  const gated = options.find(o => o.label === 'Gated fixture alternative');
  assert.match(gated.description, / Best at: Fine detail with short prompts\.$/);

  const own = fixtureStack();
  entryOf(own).bestAt = 'Small fixture batches';
  entryOf(own, GATED).bestAt = undefined;
  const ownOptions = cardFor(own).askRoute.options;
  assert.equal(ownOptions[0].label, 'Default (Recommended)');
  assert.match(ownOptions[0].description, / Best at: Small fixture batches\.$/);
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

const twoNeedRouteStack = () => {
  const stack = fixtureStack();
  entryOf(stack, EDIT).bestAt = 'Small fixture edits';
  entryOf(stack, GATED).bestAt = 'Fine detail with short prompts.';
  const editAlternative = fixtureEntry('image.a.fixture-comfy-edit-alternative', 'image-edit');
  editAlternative.label = 'Fixture detailed edit alternative';
  editAlternative.alternative = 'Gated fixture alternative';
  editAlternative.bestAt = 'Careful local edits.';
  editAlternative.loraRequired = true;
  for (const pkg of editAlternative.packages) pkg.files.push(fixtureFile(editAlternative.id, pkg.id, 'lora', 'bf16', 0.25));
  stack.entries.splice(stack.entries.indexOf(entryOf(stack, EDIT)) + 1, 0, editAlternative);
  return stack;
};
const bestAtText = option => option.description.match(/Best at: .*$/)[0];

test('CI-C7: two changed needs list their own bestAt values in modality order, regardless of request order', () => {
  const stack = twoNeedRouteStack();
  assert.deepEqual(lib.validateStack(stack), []);
  const forward = cardFor(stack, ['image', 'image-edit']).askRoute.options;
  assert.equal(bestAtText(forward[0]), 'Best at: images: General fixture images; image edits: Small fixture edits.');
  assert.equal(bestAtText(forward.find(o => o.label === 'Gated fixture alternative')), 'Best at: images: Fine detail with short prompts; image edits: Careful local edits.');
  const reversed = cardFor(stack, ['image-edit', 'image']).askRoute.options;
  assert.equal(bestAtText(reversed[0]), bestAtText(forward[0]));
  assert.equal(bestAtText(reversed.find(o => o.label === 'Gated fixture alternative')), bestAtText(forward.find(o => o.label === 'Gated fixture alternative')));
});

test('CI-C8: a one-need alternative and the default never borrow the unchanged need bestAt', () => {
  const stack = fixtureStack();
  stack.routeOrder = [{ runtime: 'comfyui', when: 'comfyui-preferred' }, { runtime: 'stable-diffusion-cpp' }, { runtime: 'mflux' }];
  entryOf(stack, EDIT).bestAt = 'Small fixture edits';
  entryOf(stack, GATED).bestAt = 'Fine detail with short prompts.';
  const options = cardFor(stack, ['image', 'image-edit']).askRoute.options;
  assert.equal(bestAtText(options[0]), 'Best at: General fixture images.');
  assert.equal(bestAtText(options.find(o => o.label === 'Gated fixture alternative')), 'Best at: Fine detail with short prompts.');
  assert.ok(options.every(o => !o.description.includes('Small fixture edits')));
});

test('CI-C9: an alternative route describes each extras prompt rewriter once', () => {
  const stack = fixtureStack();
  entryOf(stack, EXTRAS).alternative = 'Extras fixture alternative';
  const result = cardFor(stack);
  const option = result.askRoute.options.find(o => o.label === 'Extras fixture alternative');
  const sentence = 'Optional prompt rewriter: Fixture rewriter (fixture note), not part of the download or the fit.';
  assert.equal(option.description.split(sentence).length - 1, 1, option.description);
  assert.notEqual(result.options[0].picks[0].entry, EXTRAS);
});

// ------------------------------------------------------------------------------------------------ unchanged parent output

test('CI-U1: every shipped stack keeps identical buildOptions JSON with the legacy image fitter', () => {
  // The lead runs the parent-code comparison outside the case files; this case stores no output hash.
  const states = [
    { status: 'found', via: 'folder', version: '0.48.0' },
    { status: 'found', via: 'folder', version: '0.47.0' },
    { status: 'found', via: 'folder', version: '0.24.0' },
    { status: 'found', via: 'desktop app', version: null },
    { status: 'not found', via: null, version: null },
  ];
  const originalImageFit = FITS.image;
  let compared = 0;
  try {
    for (const modality of ['sound', 'image', 'video', '3d']) {
      const rawStack = readJson(path.join(STACKS, modality + '.json'));
      const stack = ['image', 'sound'].includes(modality) ? withoutComfy(rawStack) : rawStack;
      const needs = lib.NEEDS_BY_MODALITY[modality];
      const needSets = [...needs.map(need => [need]), needs, [...needs].reverse()];
      for (const file of fs.readdirSync(SHEETS).filter(f => f.endsWith('.json')).sort()) {
        for (const comfyui of states) {
          for (const selectedNeeds of needSets) {
            for (const use of ['personal', 'company']) {
              for (const regionEuUkKr of ['yes', 'no']) {
                const sheet = readJson(path.join(SHEETS, file));
                sheet.comfyui = comfyui;
                const input = { sheet, stack, needs: selectedNeeds, use, regionEuUkKr, today: Date.parse('2026-12-11T00:00:00Z') };
                FITS.image = originalImageFit;
                const current = buildOptions(input);
                for (const option of current.askRoute?.options ?? []) {
                  assert.notEqual(option.label, 'Default (Recommended)');
                  assert.ok(!option.description.includes('Best at:'));
                }
                FITS.image = lib.pickEntry;
                assert.equal(JSON.stringify(buildOptions(input)), JSON.stringify(current), [modality, file, comfyui.version ?? comfyui.status, selectedNeeds.join(','), use, regionEuUkKr].join('|'));
                compared += 1;
              }
            }
          }
        }
      }
    }
  } finally {
    FITS.image = originalImageFit;
  }
  assert.ok(compared > 0);
});

// ------------------------------------------------------------------------------------------------ part 2: fileLicences, needsAcceptance, card, fetch

test('CI-V17: fileLicences validates on ComfyUI image entries only and rejects missing, ambiguous or malformed keys', () => {
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  const encoderPath = `fixture/${MAIN}/${INT8}/text_encoder.safetensors`;
  const extraLicence = {
    name: 'Fixture VAE licence', spdx: null, url: 'https://example.invalid/vae-licence', commercial: 'yes',
    condition: null, revenueLimitUsd: null, credit: null, excludesRegions: [],
  };
  assert.deepEqual(errorsFor(e => { e.fileLicences = { [vaePath]: extraLicence }; }), []);
  // Shared path across packages in the same repo is unambiguous.
  const shared = fixtureStack();
  const sharedEntry = entryOf(shared);
  sharedEntry.packages[1].files.find(f => f.slot === 'vae').path = vaePath;
  sharedEntry.fileLicences = { [vaePath]: extraLicence };
  assert.deepEqual(lib.validateStack(shared), []);

  expectBad(e => { e.fileLicences = {}; }, /fileLicences must be a non-empty object/);
  expectBad(e => { e.fileLicences = []; }, /fileLicences must be a non-empty object/);
  expectBad(e => { e.fileLicences = { 'fixture/missing.safetensors': extraLicence }; }, /does not match any pinned file path/);
  expectBad(e => { e.fileLicences = { [encoderPath]: { url: 'https://example.invalid/no-name' } }; }, /the licence of .* needs a name/);
  expectBad(e => {
    e.packages[1].files.find(f => f.slot === 'vae').path = vaePath;
    e.packages[1].files.find(f => f.slot === 'vae').repo = 'unsloth/fixture-mirror';
    e.fileLicences = { [vaePath]: extraLicence };
  }, /is ambiguous: that path is pinned in more than one repository/);

  const nonComfy = readJson(IMAGE);
  nonComfy.entries.find(e => e.id === Z).fileLicences = { 'split_files/vae/ae.safetensors': extraLicence };
  assert.match(lib.validateStack(nonComfy).join('\n'), /fileLicences is only for ComfyUI image entries/);

  const videoStack = readJson(VIDEO);
  const videoComfy = videoStack.entries.find(e => e.runtime === 'comfyui');
  videoComfy.fileLicences = { [videoComfy.packages[0].files[0].path]: extraLicence };
  assert.match(lib.validateStack(videoStack).join('\n'), /fileLicences is only for ComfyUI image entries/);

  const nonA = readJson(IMAGE);
  nonA.entries.find(e => e.option !== 'A').fileLicences = { 'x.safetensors': extraLicence };
  assert.match(lib.validateStack(nonA).join('\n'), /fileLicences is only for ComfyUI image entries/);
});

test('CI-V18: needsAcceptance and forbids validate on ComfyUI image licences only and require forbids and https url', () => {
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  const encoderPath = `fixture/${MAIN}/${INT8}/text_encoder.safetensors`;
  const okAccept = {
    name: 'Fixture acceptance licence', spdx: null, url: 'https://example.invalid/accept', commercial: 'yes',
    condition: 'show terms first', revenueLimitUsd: null, credit: null, excludesRegions: [],
    needsAcceptance: true, forbids: 'redistribution without notice',
  };
  assert.deepEqual(errorsFor(e => { e.licence = okAccept; }), []);
  assert.deepEqual(errorsFor(e => {
    e.makers = [e.maker, 'Comfy-Org/fixture-vae'];
    e.licences = { 'Comfy-Org/fixture-vae': okAccept };
  }), []);
  assert.deepEqual(errorsFor(e => { e.fileLicences = { [vaePath]: okAccept }; }), []);
  // forbids alone is allowed without needsAcceptance.
  assert.deepEqual(errorsFor(e => { e.licence.forbids = 'commercial resale'; }), []);
  assert.deepEqual(errorsFor(e => { e.fileLicences = { [vaePath]: { ...okAccept, needsAcceptance: undefined } }; }), []);

  expectBad(e => { e.licence.needsAcceptance = false; }, /licence needsAcceptance must be true when present/);
  expectBad(e => { e.licence.needsAcceptance = 'yes'; }, /licence needsAcceptance must be true when present/);
  expectBad(e => { e.licence.needsAcceptance = true; }, /a licence that needs acceptance needs a forbids text/);
  expectBad(e => { e.licence.needsAcceptance = true; e.licence.forbids = '   '; }, /licence forbids must be a non-empty text/);
  expectBad(e => { e.licence.forbids = ''; }, /licence forbids must be a non-empty text/);
  expectBad(e => { e.fileLicences = { [encoderPath]: { ...okAccept, url: 'http://example.invalid/not-https' } }; }, /a licence that needs acceptance needs an https url/);
  expectBad(e => { e.fileLicences = { [vaePath]: { ...okAccept, forbids: undefined } }; }, /a licence that needs acceptance needs a forbids text/);

  for (const field of ['needsAcceptance', 'forbids']) {
    const img = readJson(IMAGE);
    const zEntry = img.entries.find(e => e.id === Z);
    zEntry.licence[field] = field === 'needsAcceptance' ? true : 'something';
    if (field === 'needsAcceptance') zEntry.licence.forbids = 'something';
    assert.match(lib.validateStack(img).join('\n'), new RegExp(`${field} on the licence of ${zEntry.maker.replace('/', '\\/')} is only for ComfyUI image entries`));

    const imgAlt = readJson(IMAGE);
    const qwen = imgAlt.entries.find(e => e.id === 'image.a.qwen-image-21');
    qwen.licences['Qwen/Qwen3-VL-8B-Instruct-GGUF'][field] = field === 'needsAcceptance' ? true : 'something';
    if (field === 'needsAcceptance') qwen.licences['Qwen/Qwen3-VL-8B-Instruct-GGUF'].forbids = 'something';
    assert.match(lib.validateStack(imgAlt).join('\n'), new RegExp(`${field} on the licence of Qwen/Qwen3-VL-8B-Instruct-GGUF is only for ComfyUI image entries`));

    const vid = readJson(VIDEO);
    const vc = vid.entries.find(e => e.runtime === 'comfyui');
    vc.licence[field] = field === 'needsAcceptance' ? true : 'something';
    if (field === 'needsAcceptance') vc.licence.forbids = 'something';
    assert.match(lib.validateStack(vid).join('\n'), new RegExp(`${field} on the licence of .* is only for ComfyUI image entries`));
  }
});

test('CI-V19: non-commercial ComfyUI image licences require needsAcceptance unless offerForCompany + alternative; conditional allows both', () => {
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  expectBad(e => { e.licence.commercial = 'no'; }, /non-commercial licence must set needsAcceptance: true/);
  expectBad(e => {
    e.makers = [e.maker, 'Comfy-Org/fixture-vae'];
    e.licences = { 'Comfy-Org/fixture-vae': { ...structuredClone(e.licence), name: 'Fixture NC 2', commercial: 'no' } };
  }, /non-commercial licence must set needsAcceptance: true/);
  expectBad(e => {
    e.fileLicences = { [vaePath]: { ...structuredClone(e.licence), name: 'Fixture NC File', commercial: 'no' } };
  }, /non-commercial licence must set needsAcceptance: true/);
  assert.deepEqual(errorsFor(() => {}, NON_COMMERCIAL), []);
  // Company exception: offerForCompany: true with an alternative label needs no needsAcceptance.
  assert.deepEqual(errorsFor(e => {
    delete e.licence.needsAcceptance;
    delete e.licence.forbids;
    e.licence.offerForCompany = true;
    e.licence.condition = 'research only';
  }, NON_COMMERCIAL), []);
  expectBad(e => {
    delete e.licence.needsAcceptance;
    delete e.licence.forbids;
    delete e.alternative;
    e.licence.offerForCompany = true;
    e.licence.condition = 'research only';
  }, /offerForCompany requires a static alternative label/, NON_COMMERCIAL);
  // Conditional licences validate both without and with needsAcceptance.
  assert.deepEqual(errorsFor(() => {}, GATED), []);
  assert.deepEqual(errorsFor(e => {
    e.licence.needsAcceptance = true;
    e.licence.forbids = 'revenue above USD 1,000,000 without enterprise licence';
  }, GATED), []);
});

test('CI-V20: two licences of one entry sharing an effective name must have identical terms', () => {
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  const encoderPath = `fixture/${MAIN}/${INT8}/text_encoder.safetensors`;
  // Identical copy (even in reversed key order) is allowed.
  assert.deepEqual(errorsFor(e => {
    e.fileLicences = { [vaePath]: Object.fromEntries(Object.entries(structuredClone(e.licence)).reverse()) };
  }), []);
  // Primary vs fileLicences with differing terms is refused, naming both places.
  expectBad(e => {
    e.fileLicences = { [vaePath]: { ...structuredClone(e.licence), commercial: 'conditional' } };
  }, new RegExp(`entry ${MAIN}: Comfy-Org/fixture-image and ${vaePath.replaceAll('/', '\\/')} share the licence name Fixture permissive licence but their terms differ`));
  // Two fileLicences sharing a name with differing terms is refused, naming both files.
  expectBad(e => {
    e.fileLicences = {
      [encoderPath]: { ...structuredClone(e.licence), name: 'Shared File Licence', url: 'https://example.invalid/a' },
      [vaePath]: { ...structuredClone(e.licence), name: 'Shared File Licence', url: 'https://example.invalid/b' },
    };
  }, new RegExp(`${encoderPath.replaceAll('/', '\\/')} and ${vaePath.replaceAll('/', '\\/')} share the licence name Shared File Licence`));
  // Distinct acceptanceScope gives distinct effective names, so differing terms are allowed; same effective name with differing terms is refused.
  assert.deepEqual(errorsFor(e => {
    e.fileLicences = {
      [encoderPath]: { ...structuredClone(e.licence), name: 'Apache-2.0', acceptanceScope: 'encoder', url: 'https://example.invalid/a' },
      [vaePath]: { ...structuredClone(e.licence), name: 'Apache-2.0', acceptanceScope: 'vae', url: 'https://example.invalid/b' },
    };
  }), []);
  expectBad(e => {
    e.fileLicences = {
      [encoderPath]: { ...structuredClone(e.licence), name: 'Apache-2.0', acceptanceScope: 'same', url: 'https://example.invalid/a' },
      [vaePath]: { ...structuredClone(e.licence), name: 'Apache-2.0', acceptanceScope: 'same', url: 'https://example.invalid/b' },
    };
  }, /share the licence name Apache-2\.0 \(same\) but their terms differ/);
});

test('CI-L1: entryLicences appends fileLicences last with file and repo, and renderStackPage names file licences by file', () => {
  const stack = fixtureStack();
  const entry = entryOf(stack);
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  entry.makers = [entry.maker, 'Comfy-Org/fixture-encoder'];
  entry.licences = {
    'Comfy-Org/fixture-encoder': { ...structuredClone(entry.licence), name: 'Encoder Licence' },
  };
  entry.fileLicences = {
    [vaePath]: { ...structuredClone(entry.licence), name: 'VAE File Licence', commercial: 'conditional', condition: 'attribution required' },
  };
  const list = lib.entryLicences(entry);
  assert.equal(list.length, 3);
  assert.deepEqual(list.map(x => [x.repo, x.file ?? null, x.licence.name]), [
    ['Comfy-Org/fixture-image', null, 'Fixture permissive licence'],
    ['Comfy-Org/fixture-encoder', null, 'Encoder Licence'],
    ['Comfy-Org/fixture-image', vaePath, 'VAE File Licence'],
  ]);
  const page = renderStackPage({ ...stack, entries: [entry] });
  assert.match(page, /^Licence of Comfy-Org\/fixture-encoder: Encoder Licence/m);
  assert.match(page, new RegExp(`^Licence of \`${vaePath.replaceAll('/', '\\/')}\`: VAE File Licence`, 'm'));
});

test('CI-L2: a non-commercial file licence withholds the entry for company use and offers it for personal use', () => {
  const stack = fixtureStack();
  const entry = entryOf(stack);
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  entry.fileLicences = {
    [vaePath]: {
      name: 'Fixture File NC Licence', spdx: null, url: 'https://example.invalid/file-nc', commercial: 'no',
      condition: 'research only', revenueLimitUsd: null, credit: null, excludesRegions: [],
      needsAcceptance: true, forbids: 'commercial work',
    },
  };
  assert.deepEqual(lib.validateStack(stack), []);
  assert.match(lib.companyUseProblem(entry, { use: 'company' }, null), /the licence Fixture File NC Licence of Fixture staged image does not allow company use/);
  assert.equal(lib.companyUseProblem(entry, { use: 'personal' }, null), null);
  const company = cardFor(stack, ['image'], 'nvidia-16', 'company');
  assert.notEqual(company.options[0].picks[0].entry, MAIN);
  assert.ok(company.options[0].notes.some(n => n.includes('Fixture staged image: skipped for images, licence does not allow company use')));
  const personal = cardFor(stack, ['image'], 'nvidia-16', 'personal');
  assert.equal(personal.options[0].picks[0].entry, MAIN);
});

test('CI-C10: the card puts acceptance steps first in entryLicences order, carries them on route choices, and heads-up names file licences by file', () => {
  const stack = fixtureStack();
  const entry = entryOf(stack);
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  entry.licence = {
    ...entry.licence,
    name: 'Primary Acceptance Licence', url: 'https://example.invalid/primary-accept',
    needsAcceptance: true, forbids: 'redistribution',
  };
  entry.fileLicences = {
    [vaePath]: {
      ...structuredClone(entry.licence),
      name: 'File Acceptance Licence', url: 'https://example.invalid/file-accept',
      needsAcceptance: true, forbids: 'hosted commercial service',
    },
  };
  assert.deepEqual(lib.validateStack(stack), []);
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.comfyui = { status: 'not found', via: null, version: null };
  sheet.tools = sheet.tools.map(t => (t.name === 'uv' ? { ...t, status: 'absent' } : t));
  const res = buildOptions({ sheet, stack, needs: ['image'], use: 'personal', today: Date.parse('2026-12-11T00:00:00Z') });
  const card = res.options[0];
  const step1 = cardStep('Primary Acceptance Licence', 'https://example.invalid/primary-accept', 'redistribution');
  const step2 = cardStep('File Acceptance Licence', 'https://example.invalid/file-accept', 'hosted commercial service');
  const idx1 = card.description.indexOf(step1);
  const idx2 = card.description.indexOf(step2);
  const idxInstall = card.description.indexOf('needs a step: Install the current ComfyUI release');
  const idxUv = card.description.indexOf('uv has to be installed');
  assert.ok(idx1 > 0 && idx2 > idx1, 'both acceptance steps appear in entryLicences order');
  assert.ok(idx2 < idxInstall && idx2 < idxUv, 'acceptance steps precede install and uv steps');
  assert.match(card.description, new RegExp(`licence heads-up: Comfy-Org/fixture-image: Primary Acceptance Licence, no conditions; ${vaePath.replaceAll('/', '\\/')}: File Acceptance Licence, no conditions`));

  const defaultRoute = res.askRoute.options.find(o => o.label.startsWith('Default'));
  const altNcRoute = res.askRoute.options.find(o => o.label === 'Non-commercial fixture alternative');
  assert.ok(defaultRoute.description.includes(capital(step1)), defaultRoute.description);
  assert.ok(defaultRoute.description.includes(capital(step2)), defaultRoute.description);
  assert.ok(altNcRoute.description.includes(capital(cardStep('Fixture non-commercial licence', 'https://example.invalid/fixture-licence', 'commercial use'))), altNcRoute.description);
});

test('CI-A1: entryAcceptance and helperAcceptance share licenceAcceptance and helper outputs are unchanged', () => {
  const stack = fixtureStack();
  const entry = entryOf(stack);
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  entry.licence = { ...entry.licence, name: 'Entry Primary', url: 'https://example.invalid/p', needsAcceptance: true, forbids: 'selling weights' };
  entry.fileLicences = {
    [vaePath]: { ...structuredClone(entry.licence), name: 'Entry File', url: 'https://example.invalid/f', needsAcceptance: true, forbids: 'public API hosting' },
  };
  const none = lib.entryAcceptance(entry, {});
  assert.equal(none.needed, true);
  assert.equal(none.on, null);
  assert.equal(none.accepted.length, 0);
  assert.deepEqual(none.missing.map(l => l.name), ['Entry Primary', 'Entry File']);

  const partial = lib.entryAcceptance(entry, {
    licenceAccepted: [
      { entry: MAIN, licence: 'Entry Primary', on: '2026-12-10' },
      { entry: 'other.entry', licence: 'Entry File', on: '2026-12-11' },
      { entry: MAIN, licence: 'Entry File', on: '2026-02-30' },
    ],
  });
  assert.equal(partial.on, null);
  assert.deepEqual(partial.accepted.map(a => [a.licence.name, a.on]), [['Entry Primary', '2026-12-10']]);
  assert.deepEqual(partial.missing.map(l => l.name), ['Entry File']);

  const done = lib.entryAcceptance(entry, {
    licenceAccepted: [
      { entry: MAIN, licence: 'Entry Primary', on: '2026-12-10' },
      { entry: MAIN, licence: 'Entry File', on: '2026-12-11' },
    ],
  });
  assert.equal(done.on, '2026-12-11');
  assert.equal(done.missing.length, 0);

  // helperAcceptance matches licenceAcceptance directly and keeps shipped helper outputs identical.
  const img = readJson(IMAGE);
  const rmbg3 = img.helpers.find(h => h.id === 'image.helper.rmbg-3-int8');
  const rec = { licenceAccepted: [{ entry: rmbg3.id, licence: rmbg3.licence.name, on: '2026-12-11' }] };
  assert.deepEqual(lib.helperAcceptance(rmbg3, rec), lib.licenceAcceptance(rmbg3.id, lib.helperLicences(rmbg3), rec));
  assert.deepEqual(lib.helperAcceptance(rmbg3, rec).missing.map(l => l.name), []);
  assert.equal(lib.helperAcceptance(rmbg3, rec).on, '2026-12-11');
  const v1 = img.helpers.find(h => h.id === 'image.helper.birefnet-v1');
  assert.deepEqual(lib.helperAcceptance(v1, {}), { needed: false, on: null, accepted: [], missing: [] });
});

test('CI-FE1: fetch enforces file licences and needsAcceptance with exact refusals and passes when accepted', async t => {
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  const makeStack = () => {
    const stack = fixtureStack();
    const entry = entryOf(stack);
    entry.licence = {
      ...entry.licence,
      name: 'Fixture Primary Licence', url: 'https://example.invalid/primary',
      needsAcceptance: true, forbids: 'redistribution without attribution',
    };
    entry.fileLicences = {
      [vaePath]: {
        ...structuredClone(entry.licence),
        name: 'Fixture File Licence', url: 'https://example.invalid/file',
        needsAcceptance: true, forbids: 'commercial service hosting',
      },
    };
    return withoutListings(stack);
  };
  const runFetch = (tCtx, licenceAccepted) => {
    const cwd = useDir(tCtx);
    const stack = makeStack();
    const stackFile = writeJson(cwd, 'stack.json', stack);
    const sheet = readJson(sheetPath('nvidia-16'));
    sheet.comfyui = FOUND;
    const sheetFile = writeJson(cwd, 'sheet.json', sheet);
    writeJson(cwd, 'proj/media/project.json', {
      triage: { image: { pick: 'A', answeredBy: 'user', licenceAccepted } },
    });
    const { deps, calls } = makeDeps(cwd);
    return fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--entry', MAIN, '--sheet', sheetFile, '--dry-run'], deps)
      .then(res => ({ res, calls }));
  };

  // Missing primary needsAcceptance
  const r1 = await runFetch(t, []);
  assert.equal(r1.res.code, 2);
  assert.equal(
    r1.res.err.trim(),
    `refused: the licence of Fixture staged image has not been accepted in the project record; it forbids ${c('redistribution without attribution')}: show the user the licence first (${c('https://example.invalid/primary')}); ${ON_USER_WORD}; also not yet accepted: ${c('Fixture File Licence')} of \`${c(vaePath)}\` (${c('https://example.invalid/file')}), which forbids ${c('commercial service hosting')}`,
  );
  assert.equal(r1.calls.run.length + r1.calls.fetch.length + r1.calls.download.length, 0);

  // Primary accepted, file licence missing -> names the file and what it forbids
  const r2 = await runFetch(t, [{ entry: MAIN, licence: 'Fixture Primary Licence', on: '2026-12-11' }]);
  assert.equal(r2.res.code, 2);
  assert.equal(
    r2.res.err.trim(),
    `refused: the licence ${c('Fixture File Licence')} of \`${c(vaePath)}\` in Fixture staged image has not been accepted in the project record; it forbids ${c('commercial service hosting')}: show the user the licence first (${c('https://example.invalid/file')}); ${ON_USER_WORD}`,
  );

  // Another entry id does not count
  const r3 = await runFetch(t, [
    { entry: MAIN, licence: 'Fixture Primary Licence', on: '2026-12-11' },
    { entry: GATED, licence: 'Fixture File Licence', on: '2026-12-11' },
  ]);
  assert.equal(r3.res.code, 2);
  assert.ok(r3.res.err.includes(`the licence ${c('Fixture File Licence')} of \`${c(vaePath)}\``), r3.res.err);

  // Invalid dates do not count
  for (const badDate of ['2026-02-30', 'soon', null]) {
    const r4 = await runFetch(t, [
      { entry: MAIN, licence: 'Fixture Primary Licence', on: '2026-12-11' },
      { entry: MAIN, licence: 'Fixture File Licence', on: badDate },
    ]);
    assert.equal(r4.res.code, 2);
    assert.match(r4.res.err, /has not been accepted in the project record/);
  }

  // All accepted passes the licence step cleanly with no network calls
  const okRun = await runFetch(t, [
    { entry: MAIN, licence: 'Fixture Primary Licence', on: '2026-12-11' },
    { entry: MAIN, licence: 'Fixture File Licence', on: '2026-12-11' },
  ]);
  assert.equal(okRun.res.code, 0, okRun.res.err);
  assert.match(okRun.res.out, /^dry run, nothing was touched or run:/);
  assert.equal(okRun.calls.run.length + okRun.calls.fetch.length + okRun.calls.download.length, 0);
});

test('CI-V21: every licence of a ComfyUI image entry states commercial terms and an https url', () => {
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  const fileLicence = { name: 'Fixture File Licence', url: 'https://example.invalid/file', commercial: 'yes', condition: null };
  assert.deepEqual(errorsFor(e => { e.fileLicences = { [vaePath]: fileLicence }; }), []);
  for (const commercial of ['conditional', 'unclear']) {
    assert.deepEqual(errorsFor(e => { e.fileLicences = { [vaePath]: { ...fileLicence, commercial } }; }), [], commercial);
  }
  const commercialRefusal = /licence commercial must be yes, no, conditional or unclear/;
  const urlRefusal = /licence needs an https url/;
  // a file licence, named by its file
  for (const commercial of [undefined, 'maybe', true]) {
    const errors = errorsFor(e => { e.fileLicences = { [vaePath]: { ...fileLicence, commercial } }; }).join('\n');
    assert.match(errors, commercialRefusal, String(commercial));
    assert.ok(errors.includes(vaePath), errors);
  }
  for (const url of [undefined, 'http://example.invalid/file', 'example.invalid/file', '']) {
    const errors = errorsFor(e => { e.fileLicences = { [vaePath]: { ...fileLicence, url } }; }).join('\n');
    assert.match(errors, urlRefusal, String(url));
    assert.ok(errors.includes(vaePath), errors);
  }
  // the primary licence and the licence of another maker
  expectBad(e => { delete e.licence.commercial; }, commercialRefusal);
  expectBad(e => { delete e.licence.url; }, urlRefusal);
  const withMaker = e => {
    e.makers = [e.maker, 'Comfy-Org/fixture-vae'];
    e.licences = { 'Comfy-Org/fixture-vae': { ...structuredClone(e.licence), name: 'Fixture Maker Licence' } };
  };
  assert.deepEqual(errorsFor(withMaker), []);
  expectBad(e => { withMaker(e); delete e.licences['Comfy-Org/fixture-vae'].commercial; }, commercialRefusal);
  expectBad(e => { withMaker(e); e.licences['Comfy-Org/fixture-vae'].url = 'http://example.invalid/x'; }, urlRefusal);
});

test('CI-V22: a __proto__ key of fileLicences is an own key that names no pinned file and leaves entryLicences and the prototype alone', () => {
  const stack = fixtureStack();
  const entry = entryOf(stack);
  const base = lib.entryLicences(entry);
  entry.fileLicences = JSON.parse('{"__proto__":{"name":"Proto Licence","commercial":"yes","url":"https://example.invalid/proto"}}');
  assert.equal(Object.hasOwn(entry.fileLicences, '__proto__'), true);
  assert.equal(Object.getPrototypeOf(entry.fileLicences), Object.prototype);
  assert.match(lib.validateStack(stack).join('\n'), /fileLicences key __proto__ does not match any pinned file path/);
  const list = lib.entryLicences(entry);
  assert.deepEqual(list.slice(0, base.length), base);
  assert.equal(list.length, base.length + 1);
  assert.deepEqual([list[base.length].repo, list[base.length].file, list[base.length].licence.name], [null, '__proto__', 'Proto Licence']);
  assert.equal(Object.hasOwn(Object.prototype, 'name'), false);
  assert.equal({}.name, undefined);
});

test('CI-V23: needsAcceptance, forbids and fileLicences are refused on every entry that is not a ComfyUI image entry, whatever its option', () => {
  for (const option of ['B', 'C', 'D']) {
    const stack = readJson(IMAGE);
    const entry = stack.entries.find(e => e.option === option);
    assert.ok(entry, `an option ${option} entry`);
    entry.licence = { name: 'Fixture Licence', url: 'https://example.invalid/licence', commercial: 'yes', needsAcceptance: true, forbids: 'resale' };
    entry.fileLicences = { 'x.safetensors': structuredClone(entry.licence) };
    const errors = lib.validateStack(stack);
    const place = entry.maker ?? entry.id;
    for (const message of [
      `entry ${entry.id}: fileLicences is only for ComfyUI image entries`,
      `entry ${entry.id}: needsAcceptance on the licence of ${place} is only for ComfyUI image entries`,
      `entry ${entry.id}: forbids on the licence of ${place} is only for ComfyUI image entries`,
      `entry ${entry.id}: needsAcceptance on the licence of x.safetensors is only for ComfyUI image entries`,
    ]) assert.ok(errors.includes(message), `${option}: ${message}\n${errors.join('\n')}`);
  }
});

test('CI-C11: on a gated ComfyUI image entry the acceptance step comes before the sign-in step and the ComfyUI install step, and the step text is cleaned', () => {
  const stack = fixtureStack();
  stack.entries = stack.entries.filter(e => e.id === GATED || !e.id.includes('fixture-comfy'));
  const gated = entryOf(stack, GATED);
  delete gated.alternative;
  const forbids = 'resale\nof the weights';
  gated.licence = { ...gated.licence, name: 'Gated Acceptance Licence', url: 'https://example.invalid/gated-accept', needsAcceptance: true, forbids };
  assert.deepEqual(lib.validateStack(stack), []);
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.comfyui = { status: 'not found', via: null, version: null };
  const card = buildOptions({ sheet, stack, needs: ['image'], use: 'personal', today: Date.parse('2026-12-11T00:00:00Z') }).options[0];
  assert.equal(card.picks[0].entry, GATED);
  const accept = card.description.indexOf(cardStep('Gated Acceptance Licence', 'https://example.invalid/gated-accept', forbids));
  const signIn = card.description.indexOf('you need a free Hugging Face account');
  const install = card.description.indexOf('needs a step: Install the current ComfyUI release');
  assert.ok(accept > 0, card.description);
  assert.ok(signIn > accept && install > accept, card.description);
  assert.doesNotMatch(card.description, /[\n\r]/);
});

test('CI-L3: a file licence with commercial no stops company use in fetch with the refusal text, and personal use goes ahead', async t => {
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  const fileLicence = {
    name: 'Fixture File NC Licence', spdx: null, url: 'https://example.invalid/file-nc', commercial: 'no',
    condition: 'research only', revenueLimitUsd: null, credit: null, excludesRegions: [],
    needsAcceptance: true, forbids: 'commercial work',
  };
  const runFetch = async use => {
    const cwd = useDir(t);
    const stack = fixtureStack();
    entryOf(stack).fileLicences = { [vaePath]: fileLicence };
    assert.deepEqual(lib.validateStack(stack), []);
    const stackFile = writeJson(cwd, 'stack.json', withoutListings(stack));
    const sheet = readJson(sheetPath('nvidia-16'));
    sheet.comfyui = FOUND;
    const sheetFile = writeJson(cwd, 'sheet.json', sheet);
    writeJson(cwd, 'proj/media/project.json', {
      triage: { image: { pick: 'A', answeredBy: 'user', use, licenceAccepted: [{ entry: MAIN, licence: entryOf(stack).licence.name, on: '2026-12-11' }, { entry: MAIN, licence: fileLicence.name, on: '2026-12-11' }] } },
    });
    const { deps, calls } = makeDeps(cwd);
    const res = await fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--entry', MAIN, '--sheet', sheetFile, '--dry-run'], deps);
    return { res, calls };
  };
  const company = await runFetch('company');
  assert.equal(company.res.code, 2);
  assert.equal(company.res.err.trim(), `refused: the licence ${c(fileLicence.name)} of Fixture staged image does not allow company use`);
  assert.equal(company.calls.run.length + company.calls.fetch.length + company.calls.download.length, 0);
  const personal = await runFetch('personal');
  assert.equal(personal.res.code, 0, personal.res.err);
  assert.match(personal.res.out, /^dry run, nothing was touched or run:/);
});

test('CI-L4: the file-licence refusal and the needsAcceptance detail print the licence name, file path, forbids and url whole, without control or backtick characters', () => {
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  const hostile = {
    name: 'Evil\nLicence `<b>`', url: 'https://example.invalid/licences/very-long-licence-path?y=1&z=2\n', commercial: 'yes',
    needsAcceptance: true, forbids: 'resale\nof "weights"',
  };
  const entry = entryOf(fixtureStack());
  const accepted = { licenceAccepted: [{ entry: MAIN, licence: entry.licence.name, on: '2026-12-11' }] };
  entry.fileLicences = { [vaePath]: hostile };
  const fileText = lib.licenceAcceptanceProblem(entry, accepted);
  assert.equal(
    fileText,
    'the licence Evil Licence <b> of `fixture/image.a.fixture-comfy-stage/fixture_int8_convrot/vae.safetensors` in Fixture staged image has not been accepted in the project record; it forbids resale of "weights": show the user the licence first (https://example.invalid/licences/very-long-licence-path?y=1&z=2); record the acceptance only on the user\'s own yes, and a timeout or no answer records nothing',
  );
  assert.doesNotMatch(fileText, /[\n\r]/);
  assert.ok(hostile.url.trim().length > 40);
  assert.match(fileText, /\(https:\/\/example\.invalid\/licences\/very-long-licence-path\?y=1&z=2\)/);
  const primary = entryOf(fixtureStack());
  primary.licence = { ...primary.licence, needsAcceptance: true, forbids: hostile.forbids, url: hostile.url };
  const primaryText = lib.licenceAcceptanceProblem(primary, {});
  assert.equal(
    primaryText,
    'the licence of Fixture staged image has not been accepted in the project record; it forbids resale of "weights": show the user the licence first (https://example.invalid/licences/very-long-licence-path?y=1&z=2); record the acceptance only on the user\'s own yes, and a timeout or no answer records nothing',
  );
  assert.doesNotMatch(primaryText, /[\n\r]/);
  // the user's own word, not "show, then record"
  assert.doesNotMatch(primaryText, /and record the acceptance$/);
});

test('CI-A2: a helper with two needsAcceptance licences reports both missing, then one, then none, and is ready only when both are recorded', () => {
  // A test-only copy: the shipped RMBG-3.0 VAE licence (Apache-2.0) needs no acceptance, so it is given one here.
  const img = readJson(IMAGE);
  const rmbg3 = img.helpers.find(h => h.id === 'image.helper.rmbg-3-int8');
  const scopedKey = Object.keys(rmbg3.licences)[0];
  rmbg3.licences[scopedKey] = { ...rmbg3.licences[scopedKey], name: 'Fixture VAE Acceptance Licence', needsAcceptance: true, forbids: 'redistribution' };
  assert.deepEqual(lib.validateStack(img), []);
  const primary = rmbg3.licence.name;
  const scoped = Object.values(rmbg3.licences)[0].name;
  assert.notEqual(primary, scoped);
  assert.equal(rmbg3.licence.needsAcceptance, true);
  assert.equal(Object.values(rmbg3.licences)[0].needsAcceptance, true);
  const record = list => ({ licenceAccepted: list.map(([licence, on, entry = rmbg3.id]) => ({ entry, licence, on })) });
  const names = result => result.missing.map(l => l.name);

  const none = lib.helperAcceptance(rmbg3, record([]));
  assert.deepEqual([none.needed, none.on, none.accepted.length, names(none)], [true, null, 0, [primary, scoped]]);

  const one = lib.helperAcceptance(rmbg3, record([[primary, '2026-12-10']]));
  assert.deepEqual([one.needed, one.on, one.accepted.map(a => a.licence.name), names(one)], [true, null, [primary], [scoped]]);
  // another helper's acceptance and an invalid date do not count
  const stray = lib.helperAcceptance(rmbg3, record([[primary, '2026-12-10'], [scoped, '2026-12-11', 'other.helper'], [scoped, '2026-02-30']]));
  assert.deepEqual([stray.on, names(stray)], [null, [scoped]]);

  const both = lib.helperAcceptance(rmbg3, record([[primary, '2026-12-10'], [scoped, '2026-12-11']]));
  assert.deepEqual([both.needed, both.on, both.accepted.map(a => a.licence.name), names(both)], [true, '2026-12-11', [primary, scoped], []]);
  assert.deepEqual(both, lib.licenceAcceptance(rmbg3.id, lib.helperLicences(rmbg3), record([[primary, '2026-12-10'], [scoped, '2026-12-11']])));

  // the shared function skips a licence without a name (a direct call: such a helper does not validate)
  const nameless = structuredClone(rmbg3);
  nameless.licences['vae/extra.safetensors'] = { needsAcceptance: true };
  assert.deepEqual(names(lib.helperAcceptance(nameless, record([]))), [primary, scoped]);
});

test('CI-C12: a route choice covering only image keeps default image-edit and carries the kept editor acceptance step without altering picks, route or bestAt', () => {
  const stack = fixtureStack();
  const editor = entryOf(stack, EDIT);
  editor.bestAt = 'Small fixture edits';
  editor.licence = {
    ...editor.licence,
    name: 'Fixture Editor Acceptance Licence',
    url: 'https://example.invalid/editor-accept',
    needsAcceptance: true,
    forbids: 'commercial redistribution',
  };
  assert.deepEqual(lib.validateStack(stack), []);
  const res = cardFor(stack, ['image', 'image-edit'], 'nvidia-16', 'personal');

  const gatedRoute = res.askRoute.options.find(o => o.label === 'Gated fixture alternative');
  assert.ok(gatedRoute.description.includes('Image edits stay with the default way.'), gatedRoute.description);
  const editorStep = "Show the user the Fixture Editor Acceptance Licence first (https://example.invalid/editor-accept), which forbids commercial redistribution; record the acceptance only on the user's own yes, and a timeout or no answer records nothing; nothing is fetched until it is recorded.";
  assert.ok(gatedRoute.description.includes(editorStep), gatedRoute.description);
  assert.equal(gatedRoute.description.split(editorStep).length - 1, 1, gatedRoute.description);
  assert.equal(bestAtText(gatedRoute), 'Best at: Fine detail with short prompts.');
  assert.ok(!gatedRoute.description.includes('Small fixture edits'), gatedRoute.description);

  const gatedRecord = res.options[0].alternatives.find(a => a.label === 'Gated fixture alternative');
  assert.equal(gatedRecord.route, 'comfyui');
  assert.deepEqual(gatedRecord.picks.map(p => p.entry), [GATED]);

  const ncRoute = res.askRoute.options.find(o => o.label === 'Non-commercial fixture alternative');
  const ownStep = "Show the user the Fixture non-commercial licence first (https://example.invalid/fixture-licence), which forbids commercial use; record the acceptance only on the user's own yes, and a timeout or no answer records nothing; nothing is fetched until it is recorded.";
  const ownIdx = ncRoute.description.indexOf(ownStep);
  const keptIdx = ncRoute.description.indexOf(editorStep);
  assert.ok(ownIdx > 0 && keptIdx > ownIdx, ncRoute.description);
  assert.equal(ncRoute.description.split(ownStep).length - 1, 1);
  assert.equal(ncRoute.description.split(editorStep).length - 1, 1);
});

test('CI-V24: ComfyUI image entries refuse non-printable licence names and fileLicences keys, leaving other entries untouched', () => {
  const vaePath = `fixture/${MAIN}/${INT8}/vae.safetensors`;
  expectBad(e => { e.licence.name = 'Fixture\nLicence'; }, /licence name must equal its printable form/);
  expectBad(e => {
    e.fileLicences = { [vaePath]: { ...structuredClone(e.licence), name: 'File\nLicence' } };
  }, /licence name must equal its printable form/);
  expectBad(e => {
    e.makers = [e.maker, 'Comfy-Org/fixture-vae'];
    e.licences = { 'Comfy-Org/fixture-vae': { ...structuredClone(e.licence), name: 'Maker\u202eLicence' } };
  }, /licence name must equal its printable form/);
  expectBad(e => {
    e.fileLicences = { 'fixture/a`b.safetensors': structuredClone(e.licence) };
  }, /fileLicences key fixture\/a b\.safetensors must equal its printable form/);

  const nonComfy = readJson(IMAGE);
  nonComfy.entries.find(e => e.id === Z).licence.name = 'Apache\n2.0';
  assert.deepEqual(lib.validateStack(nonComfy), []);
});

test('CI-L5: a scoped maker licence longer than 40 characters containing a slash is printed whole in the refusal', () => {
  const stack = fixtureStack();
  const entry = entryOf(stack);
  const scopedName = 'Example Dual/Community Research and Evaluation Licence v2.1';
  assert.ok(scopedName.length > 40 && scopedName.includes('/'));
  entry.makers = [entry.maker, 'Comfy-Org/fixture-encoder'];
  entry.licences = {
    'Comfy-Org/fixture-encoder': { ...structuredClone(entry.licence), name: scopedName },
  };
  assert.deepEqual(lib.validateStack(stack), []);
  const primaryOnly = { licenceAccepted: [{ entry: MAIN, licence: entry.licence.name, on: '2026-12-11' }] };
  assert.equal(
    lib.licenceAcceptanceProblem(entry, primaryOnly),
    'the licence Example Dual/Community Research and Evaluation Licence v2.1 of Fixture staged image has not been accepted in the project record',
  );
  const bothAccepted = {
    licenceAccepted: [
      { entry: MAIN, licence: entry.licence.name, on: '2026-12-11' },
      { entry: MAIN, licence: scopedName, on: '2026-12-11' },
    ],
  };
  assert.equal(lib.licenceAcceptanceProblem(entry, bothAccepted), null);
});

test('CI-U2: shipped entries keep exact legacy fetch licence refusal text and pass when accepted', async t => {
  const cwd = useDir(t);
  const { deps } = makeDeps(cwd);
  // Single-licence shipped entry (image.a.z-image-turbo)
  const imgFile = writeJson(cwd, 'image.json', withoutListings(readJson(IMAGE)));
  writeJson(cwd, 'proj/media/project.json', { triage: { image: { pick: 'A', answeredBy: 'user', licenceAccepted: [] } } });
  const singleRefusal = await fetchStack.runCli(['--stack', imgFile, '--project', 'proj', '--entry', Z, '--dry-run'], deps);
  assert.equal(singleRefusal.code, 2);
  assert.equal(singleRefusal.err.trim(), 'refused: the licence of Z-Image Turbo (text to image) has not been accepted in the project record');

  // Multi-maker shipped entry (image.a.qwen-image-21)
  const qwenId = 'image.a.qwen-image-21';
  writeJson(cwd, 'proj/media/project.json', {
    triage: { image: { pick: 'A', answeredBy: 'user', use: 'personal', route: 'qwen-image-21', licenceAccepted: [{ entry: qwenId, licence: 'Qwen Research License Agreement', on: '2026-12-11' }] } },
  });
  const multiRefusal = await fetchStack.runCli(['--stack', imgFile, '--project', 'proj', '--entry', qwenId, '--dry-run'], deps);
  assert.equal(multiRefusal.code, 2);
  assert.equal(multiRefusal.err.trim(), 'refused: the licence Apache License 2.0 of Qwen-Image 2.1 (text to image, non-commercial licence, untested) has not been accepted in the project record');

  writeJson(cwd, 'proj/media/project.json', {
    triage: {
      image: {
        pick: 'A', answeredBy: 'user', use: 'personal', route: 'qwen-image-21',
        licenceAccepted: [
          { entry: qwenId, licence: 'Qwen Research License Agreement', on: '2026-12-11' },
          { entry: qwenId, licence: 'Apache License 2.0', on: '2026-12-11' },
        ],
      },
    },
  });
  const multiOk = await fetchStack.runCli(['--stack', imgFile, '--project', 'proj', '--entry', qwenId, '--sheet', sheetPath('nvidia-24'), '--dry-run'], deps);
  assert.equal(multiOk.code, 0, multiOk.err);
  assert.match(multiOk.out, /^dry run, nothing was touched or run:/);

  // Sound shipped entry (sound.a.stable-audio-3-small-music)
  const soundFile = writeJson(cwd, 'sound.json', withoutListings(readJson(stackPath('base'))));
  writeJson(cwd, 'proj/media/project.json', { triage: { sound: { pick: 'A', answeredBy: 'user', licenceAccepted: [] } } });
  const soundRefusal = await fetchStack.runCli(['--stack', soundFile, '--project', 'proj', '--entry', 'sound.a.music-small', '--dry-run'], deps);
  assert.equal(soundRefusal.code, 2);
  assert.equal(soundRefusal.err.trim(), 'refused: the licence of Music Small has not been accepted in the project record');
});

// ------------------------------------------------------------------------------------------------ shipped Z-Image Turbo ComfyUI

test('CI-S1: shipped image.a.z-image-turbo.comfy and all four shipped stacks validate', () => {
  const imageStack = readJson(IMAGE);
  const entry = imageStack.entries.find(e => e.id === Z_COMFY);
  assert.ok(entry, 'image.a.z-image-turbo.comfy is present');
  assert.equal(entry.runtime, 'comfyui');
  assert.equal(entry.fit, 'comfy-stage');
  assert.equal(entry.sameModelAs, Z);
  assert.deepEqual(entry.packages.map(p => p.id), ['z_image_turbo_int8_convrot', 'z_image_turbo_bf16']);
  assert.deepEqual(lib.validateStack(imageStack), []);
  for (const modality of ['sound', 'image', 'video', '3d']) {
    const shipped = readJson(path.join(STACKS, `${modality}.json`));
    assert.deepEqual(lib.validateStack(shipped), [], modality);
  }
});

test('CI-S2: shipped image stack defaults to Z-Image Turbo in ComfyUI int8_convrot on NVIDIA 16 GB with ComfyUI found and offers the non-ComfyUI route', () => {
  const result = cardFor(readJson(IMAGE));
  const card = result.options[0];
  assert.equal(card.available, true);
  assert.equal(card.picks.length, 1);
  assert.equal(card.picks[0].entry, Z_COMFY);
  assert.equal(card.picks[0].package, 'z_image_turbo_int8_convrot');
  assert.ok(result.askRoute);
  assert.ok(result.askRoute.options.some(o => o.label === 'Route without ComfyUI: stable-diffusion.cpp'));
});

test('CI-S3: shipped image stack keeps identical cards without ComfyUI/install preference and on Apple silicon', () => {
  const shipped = readJson(IMAGE);
  const without = withoutComfy(shipped);
  const today = Date.parse('2026-12-11T00:00:00Z');
  const notFound = { status: 'not found', via: null, version: null };
  for (const [sheetName, comfyui] of [
    ['nvidia-8', notFound],
    ['cpu-only-16', notFound],
    ['apple-silicon-16', notFound],
    ['apple-silicon-16', FOUND],
  ]) {
    const sheet = readJson(sheetPath(sheetName));
    sheet.comfyui = comfyui;
    const withEntry = buildOptions({ sheet, stack: shipped, needs: ['image'], use: 'company', today });
    const withoutEntry = buildOptions({ sheet, stack: without, needs: ['image'], use: 'company', today });
    assert.deepEqual(withEntry, withoutEntry, `${sheetName} (${comfyui.status})`);
  }
});

test('CI-S4: shipped Z-Image Turbo ComfyUI packages compute the expected staged heuristic fit figures', () => {
  const imageStack = readJson(IMAGE);
  const entry = imageStack.entries.find(e => e.id === Z_COMFY);
  const runtime = imageStack.runtimes.find(r => r.id === 'comfyui');
  const { comfyImageStages, pickImage } = fitModule();
  const machine = machineFor('nvidia-16');

  const pkgInt8 = entry.packages.find(p => p.id === 'z_image_turbo_int8_convrot');
  const stagesInt8 = comfyImageStages(pkgInt8);
  assert.equal(stagesInt8.largestBytes, stagesInt8.textEncoderBytes);
  assert.equal(stagesInt8.textEncoderBytes, 8044982048);
  assert.equal(lib.round2(stagesInt8.largestBytes / GIB), 7.49);
  const fitInt8 = pickImage(machine, runtime, entry, { packageId: 'z_image_turbo_int8_convrot' });
  assert.equal(fitInt8.verdict, 'fits');
  assert.equal(fitInt8.pkg.id, 'z_image_turbo_int8_convrot');
  assert.equal(lib.round2(fitInt8.needGiB), 10.37);

  const pkgBf16 = entry.packages.find(p => p.id === 'z_image_turbo_bf16');
  const stagesBf16 = comfyImageStages(pkgBf16);
  assert.equal(stagesBf16.largestBytes, stagesBf16.diffusionBytes);
  assert.equal(stagesBf16.diffusionBytes, 12309866400);
  assert.equal(lib.round2(stagesBf16.largestBytes / GIB), 11.46);
  const fitBf16 = pickImage(machine, runtime, entry, { packageId: 'z_image_turbo_bf16' });
  assert.equal(fitBf16.verdict, 'fits');
  assert.equal(fitBf16.pkg.id, 'z_image_turbo_bf16');
  assert.equal(lib.round2(fitBf16.needGiB), 15.33);
});

test('CI-S5: with ComfyUI absent, installWhen never keeps the shipped cards byte-identical on nvidia-12, nvidia-16 and nvidia-24, personal and company', () => {
  const shipped = readJson(IMAGE);
  const without = withoutComfy(shipped);
  const today = Date.parse('2026-12-11T00:00:00Z');
  const notFound = { status: 'not found', via: null, version: null };
  for (const sheetName of ['nvidia-12', 'nvidia-16', 'nvidia-24']) {
    const sheet = readJson(sheetPath(sheetName));
    sheet.comfyui = notFound;
    for (const use of ['personal', 'company']) {
      const withEntry = buildOptions({ sheet, stack: shipped, needs: ['image'], use, today });
      const withoutEntry = buildOptions({ sheet, stack: without, needs: ['image'], use, today });
      assert.equal(JSON.stringify(withEntry), JSON.stringify(withoutEntry), `${sheetName} ${use}`);
    }
  }
});

test('CI-S6: an Intel Mac with a found ComfyUI keeps the not-suitable card, names the ComfyUI image reason and gains one skip line', () => {
  const shipped = readJson(IMAGE);
  const without = withoutComfy(shipped);
  const today = Date.parse('2026-12-11T00:00:00Z');
  const sheet = readJson(sheetPath('intel-mac-16'));
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.48.2' };
  const withEntry = buildOptions({ sheet, stack: shipped, needs: ['image'], today });
  const withoutEntry = buildOptions({ sheet, stack: without, needs: ['image'], today });
  const card = withEntry.options[0];
  assert.equal(card.available, false);
  assert.equal(card.description, 'Not suitable on this computer: does not fit this computer (no ComfyUI image route on a Mac yet).');
  assert.deepEqual(card.notes, [
    'Z-Image Turbo in ComfyUI (text to image): skipped for images, does not fit this computer (no ComfyUI image route on a Mac yet)',
    'Z-Image Turbo (text to image): skipped for images, does not fit this computer (no runtime build)',
    'FLUX.2 klein 4B (image edits): skipped for images, does not fit this computer (no runtime build)',
  ]);
  // Nothing else differs from the without-entry result once the fields that carry that text are taken out: the card's
  // description and notes, the top-level note that repeats the card line, and the ask-user copy of the description.
  const bare = result => {
    const copy = structuredClone(result);
    delete copy.options[0].description;
    delete copy.options[0].notes;
    copy.notes = copy.notes.filter(n => !n.startsWith('Not suitable on this computer: '));
    delete copy.askUser.options[0].description;
    return copy;
  };
  assert.deepEqual(bare(withEntry), bare(withoutEntry));
});

test('CI-M1: shipped MOSS-Image pins the two native templates and one four-file SFT package', () => {
  const stack = readJson(IMAGE);
  const entry = entryOf(stack, MOSS_COMFY);
  assert.ok(entry, 'the MOSS-Image ComfyUI entry is present');
  const sibling = entryOf(stack, 'image.a.moss-image');
  assert.equal(entry.sameModelAs, sibling.id);
  assert.deepEqual(entry.languages, sibling.languages);
  assert.equal(entry.promptGuide, sibling.promptGuide);
  assert.deepEqual(entry.tasks, ['image', 'image-edit']);
  assert.equal(entry.installWhen, 'never');
  assert.equal(entry.minComfyui, '>=0.48.0');
  assert.deepEqual(entry.packages.map(p => [p.id, p.precision]), [[MOSS_PACKAGE, 'int8_convrot']]);
  assert.equal(entry.workflow.revision, '9c8a4c6118b70478780197f17be9685503c6d5c5');
  assert.deepEqual(entry.workflow.sha256, {
    'templates/image_moss_image_t2i.json': '1cb6953f12f70e1693133d7a5b74b8a04734bb8d639ea6af9797743abb353dd5',
    'templates/image_moss_image_edit.json': 'd7e50ab526d810885e81cc4dcc335311dcc706e6380ae7d203430065358e841c',
  });
  const files = entry.packages[0].files;
  assert.ok(files.every(f => f.repo === 'Comfy-Org/MOSS-Image' && f.revision === '2929efe3cdd506c0a430bcfca70a9a8d805cc095' && f.gated === false));
  assert.deepEqual(files.map(f => [f.slot, f.path, f.bytes, f.sha256]), [
    ['diffusion_model', 'diffusion_models/moss_image_sft_int8_convrot.safetensors', 5413698958, 'b4d1475bc7eeffd7b809e82ea13a1fba1fb85c4e18365af3813722faa5c0fe4f'],
    ['text_encoder', 'text_encoders/qwen3.5_9b_int8_convrot.safetensors', 9748121532, '32e3787472f708fa5f83624acbf5ef23f7fc89c439e05065ea57cfe5a97f025a'],
    ['vae', 'vae/flux2-vae_small.safetensors', 249521340, 'd8d52ba036475f5fb07c8b435e176d3d97ebfa82f0d1a1c317f9cc1e25bd013b'],
    ['lora', 'loras/moss_image_edit_lora_rank_64_bf16.safetensors', 297382216, '17a48b8c605dcffdedb92a2b887d18cf316505be90802717669fb6556098dcdf'],
  ]);
  assert.equal(files.find(f => f.slot === 'lora').optional, true);
});

test('CI-M2: NVIDIA 16 GB with ComfyUI offers MOSS-Image for generation, editing and both', () => {
  const stack = readJson(IMAGE);
  for (const needs of [['image'], ['image-edit'], ['image', 'image-edit']]) {
    const result = cardFor(stack, needs);
    const route = result.options[0].alternatives?.find(r => r.picks.some(p => p.entry === MOSS_COMFY));
    assert.ok(route, needs.join('+'));
    assert.deepEqual(route.picks.map(p => [p.need, p.entry, p.package]), needs.map(n => [n, MOSS_COMFY, MOSS_PACKAGE]));
    const option = result.askRoute.options.find(o => o.label === route.label);
    assert.ok(option.description.includes('Best at:'));
    assert.ok(option.description.includes(entryOf(stack, MOSS_COMFY).bestAt));
  }
});

test('CI-M3: MOSS-Image uses the encoder stage on 16 GB and exceeds both 12 and 8 GB', () => {
  const entry = entryOf(readJson(IMAGE), MOSS_COMFY);
  assert.ok(entry);
  assert.deepEqual(fitModule().comfyImageStages(entry.packages[0]), {
    textEncoderBytes: 9748121532, diffusionBytes: 5413698958, vaeBytes: 249521340, largestBytes: 9748121532,
  });
  const fit = comfyFit(machineFor('nvidia-16'), entry);
  assert.equal(fit.verdict, 'fits');
  assert.equal(lib.round2(fit.needGiB), 12.35);
  for (const name of ['nvidia-12', 'nvidia-8']) {
    assert.equal(comfyFit(machineFor(name), entry).reason, 'memory', name);
  }
});

test('CI-M4: D7 excludes MOSS-Image on Apple, and a missing ComfyUI leaves NVIDIA cards unchanged', () => {
  const stack = readJson(IMAGE);
  assert.ok(entryOf(stack, MOSS_COMFY));
  const before = { ...stack, entries: stack.entries.filter(e => e.id !== MOSS_COMFY) };
  for (const name of ['apple-silicon-64', 'nvidia-16']) {
    const sheet = readJson(sheetPath(name));
    sheet.comfyui = name === 'nvidia-16' ? { status: 'not found', via: null, version: null } : FOUND;
    for (const needs of [['image'], ['image-edit']]) {
      const options = { sheet, needs, use: 'company', today: Date.parse('2026-12-12') };
      assert.deepEqual(buildOptions({ ...options, stack }), buildOptions({ ...options, stack: before }));
    }
  }
});

test('CI-M5: MOSS-Image edit fetch refuses below the floor and plans all four files at the floor', async t => {
  const cwd = useDir(t);
  const stack = withoutListings(readJson(IMAGE));
  const entry = entryOf(stack, MOSS_COMFY);
  assert.ok(entry);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  writeJson(cwd, 'proj/media/project.json', { triage: { image: {
    pick: 'A', answeredBy: 'user', route: entry.route, needs: ['image-edit'],
    licenceAccepted: [{ entry: MOSS_COMFY, licence: entry.licence.name, on: '2026-12-12' }],
  } } });
  const sheet = readJson(sheetPath('nvidia-16'));
  const { deps, calls } = makeDeps(cwd);
  const dryRun = version => {
    sheet.comfyui = { ...FOUND, version };
    const sheetFile = writeJson(cwd, 'sheet.json', sheet);
    return fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--entry', MOSS_COMFY, '--sheet', sheetFile, '--dry-run'], deps);
  };
  const old = await dryRun('0.47.9');
  assert.equal(old.code, 2, old.err);
  assert.match(old.err, /update ComfyUI \(found version 0\.47\.9\)/);
  assert.equal(calls.download.length, 0);
  const ready = await dryRun('0.48.0');
  assert.equal(ready.code, 0, ready.err);
  for (const file of entry.packages[0].files) assert.ok(ready.out.includes(path.basename(file.path)), file.path);
});

test('CI-M6: the MOSS-Image route is offered only where the ComfyUI found meets its floor, so it never hides an update step', () => {
  const stack = readJson(IMAGE);
  const routeAt = (version, needs) => {
    const sheet = readJson(sheetPath('nvidia-16'));
    sheet.comfyui = { ...FOUND, version };
    const result = buildOptions({ sheet, stack, needs, use: 'company', today: Date.parse('2026-12-12T00:00:00Z') });
    return (result.options[0].alternatives ?? []).some(r => r.picks.some(p => p.entry === MOSS_COMFY));
  };
  for (const needs of [['image'], ['image-edit']]) {
    assert.equal(routeAt('0.47.0', needs), false, `0.47.0 ${needs}`);
    assert.equal(routeAt(null, needs), false, `unread version ${needs}`);
    assert.equal(routeAt('0.48.0', needs), true, `0.48.0 ${needs}`);
  }
});

test('CI-M7: a route whose one entry covers both image needs says its Best at text once', () => {
  const stack = readJson(IMAGE);
  const result = cardFor(stack, ['image', 'image-edit']);
  const route = result.options[0].alternatives.find(r => r.picks.some(p => p.entry === MOSS_COMFY));
  const option = result.askRoute.options.find(o => o.label === route.label);
  const bestAt = entryOf(stack, MOSS_COMFY).bestAt;
  assert.equal(option.description.split(bestAt).length - 1, 1, option.description);
  assert.ok(option.description.includes(`Best at: ${bestAt}.`), option.description);
});

test('CI-M8: MOSS-Image carries its dated 16 GB NVIDIA pilot and the measured speed', () => {
  const entry = entryOf(readJson(IMAGE), MOSS_COMFY);
  assert.deepEqual(entry.pilots.map(p => [p.machineClass, p.on]), [['nvidia-16gb', '2026-12-12']]);
  assert.ok(entry.pilots.every(p => lib.validPilot(p, 'nvidia-16gb')));
  assert.equal(entry.speed.evidence, 'pilot');
  assert.match(entry.evidence.status, /sizes and SHA-256 equal the pins/);
});

// ------------------------------------------------------------------------------------------------ shipped Qwen-Image 2.1 ComfyUI

const QWEN = 'image.a.qwen-image-21';
const QWEN_COMFY = 'image.a.qwen-image-21.comfy';
const QWEN_COMFY_LABEL = 'Non-commercial alternative in ComfyUI: Qwen-Image 2.1';
const QWEN_COMFY_BEST_AT = 'Dense typography, and instruction edits with up to ten reference images';
const QWEN_COMFY_NC_HEADS_UP = 'non-commercial use only, which the licence defines as research or evaluation only; commercial use needs a separate licence from the maker';
const QWEN_COMFY_NC_SENTENCE = `${QWEN_COMFY_NC_HEADS_UP[0].toUpperCase()}${QWEN_COMFY_NC_HEADS_UP.slice(1)}.`;
const FOUND_048 = { status: 'found', via: 'folder', version: '0.48.0' };
const qwenCardFor = (stack, needs = ['image'], sheetName = 'nvidia-16', use = 'company') => {
  const sheet = readJson(sheetPath(sheetName));
  sheet.comfyui = FOUND_048;
  return buildOptions({ sheet, stack, needs, use, today: Date.parse('2026-12-12T00:00:00Z') });
};

test('CI-Q1: shipped image.a.qwen-image-21.comfy pins the int8_convrot package, both templates, optional PE extras and non-commercial licence', () => {
  const imageStack = readJson(IMAGE);
  const entry = imageStack.entries.find(e => e.id === QWEN_COMFY);
  assert.ok(entry, 'image.a.qwen-image-21.comfy is present');
  assert.equal(entry.option, 'A');
  assert.equal(entry.label, 'Qwen-Image 2.1 in ComfyUI (text to image and editing, non-commercial licence)');
  assert.deepEqual(entry.tasks, ['image', 'image-edit']);
  assert.deepEqual(entry.languages, ['any']);
  assert.equal(entry.runtime, 'comfyui');
  assert.equal(entry.route, 'qwen-image-21-comfy');
  assert.equal(entry.alternative, QWEN_COMFY_LABEL);
  assert.equal(entry.fit, 'comfy-stage');
  assert.equal(entry.maker, 'Qwen/Qwen-Image-2.1');
  assert.equal(entry.makerGated, false);
  assert.equal(entry.needsSignIn, false);
  assert.equal(entry.status, 'candidate');
  assert.equal(entry.sameModelAs, QWEN);
  assert.equal(entry.installWhen, 'never');
  assert.equal(entry.bestAt, QWEN_COMFY_BEST_AT);
  assert.equal(entry.promptGuide, 'generative-media-prompting/references/models/qwen-image-21.md');
  assert.equal(entry.minComfyui, '>=0.48.0');
  assert.equal(entry.workflow.repo, 'Comfy-Org/workflow_templates');
  assert.equal(entry.workflow.revision, '9c8a4c6118b70478780197f17be9685503c6d5c5');
  assert.deepEqual(entry.workflow.templates, [
    'templates/image_qwen_image_2_1_t2i.json',
    'templates/image_qwen_image_2_1_image_edit.json',
  ]);
  assert.deepEqual(entry.workflow.sha256, {
    'templates/image_qwen_image_2_1_t2i.json': 'faf66469c074a04174fd965a9ece6fef26a7a8c1b25a1d8cd1004fec6f42dcdc',
    'templates/image_qwen_image_2_1_image_edit.json': '4cd4f972f6d4d6b0c2cf618f1edc4e5701643aeedf020113ed155c9401020470',
  });
  assert.deepEqual(entry.workflow.customNodes, []);
  assert.equal(entry.workflow.licence, 'MIT');
  assert.equal(entry.workflow.source, 'https://docs.comfy.org/tutorials/image/qwen/qwen-image-2-1');
  assert.deepEqual(entry.packages.map(p => p.id), ['qwen_image_21_int8_convrot']);
  const pkg = entry.packages[0];
  assert.equal(pkg.precision, 'int8_convrot');
  assert.deepEqual(pkg.files, [
    {
      repo: 'Comfy-Org/Qwen-Image-2.1',
      revision: 'aacf31a6d48e707f352ecba714cee0680da3479b',
      path: 'diffusion_models/qwen_image_2.1_int8_convrot.safetensors',
      bytes: 7256783064,
      sha256: 'cb74113cb03faecd79611b01fd7fd642f0aa60d6f0b95086abee214d75eaa57d',
      gated: false,
      slot: 'diffusion_model',
      precision: 'int8_convrot',
    },
    {
      repo: 'Comfy-Org/Qwen-Image-2.1',
      revision: 'aacf31a6d48e707f352ecba714cee0680da3479b',
      path: 'text_encoders/qwen3vl_8b_int8_convrot.safetensors',
      bytes: 9350798360,
      sha256: '8bfd0f6e12abf2d2d697ecc888e5e90b0d6741d6708f05799f53afa560452e8f',
      gated: false,
      slot: 'text_encoder',
      precision: 'int8_convrot',
    },
    {
      repo: 'Comfy-Org/Qwen-Image-2.1',
      revision: 'aacf31a6d48e707f352ecba714cee0680da3479b',
      path: 'vae/qwen_image_2.1_vae_bf16.safetensors',
      bytes: 675509688,
      sha256: 'bb21f7473051e1ac368515dd3f2e15cd44d7a11748ee8823e1ddca3e4876b7c9',
      gated: false,
      slot: 'vae',
      precision: 'bf16',
    },
  ]);
  assert.equal(entry.extras.length, 2);
  assert.deepEqual(entry.extras.map(e => e.label), [
    'Qwen-Image 2.1 PE-T2I prompt rewriter',
    'Qwen-Image 2.1 PE-I2I prompt rewriter',
  ]);
  const expectedExtraPaths = [
    'text_encoders/qwen3.5_9b_qwen_image_2.1_pe_t2i.int8_convrot.safetensors',
    'text_encoders/qwen3.5_9b_qwen_image_2.1_pe_i2i.int8_convrot.safetensors',
  ];
  for (const [idx, extra] of entry.extras.entries()) {
    assert.equal(extra.repo, 'Comfy-Org/Qwen-Image-2.1');
    assert.equal(extra.revision, 'aacf31a6d48e707f352ecba714cee0680da3479b');
    assert.ok(extra.note.includes(expectedExtraPaths[idx]), extra.note);
    assert.ok(extra.note.includes('off by default'), extra.note);
    assert.ok(extra.note.includes('about 9.5 GB'), extra.note);
    assert.ok(extra.note.includes('Qwen Research License Agreement'), extra.note);
    assert.doesNotMatch(extra.note, /\b[0-9a-f]{64}\b/i);
  }
  assert.deepEqual(entry.fileLicences, {
    'text_encoders/qwen3vl_8b_int8_convrot.safetensors': {
      name: 'Apache License 2.0',
      spdx: 'Apache-2.0',
      url: 'https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct/blob/0c351dd01ed87e9c1b53cbc748cba10e6187ff3b/README.md',
      commercial: 'yes',
      condition: 'The Hub card licence of Qwen/Qwen3-VL-8B-Instruct is apache-2.0 at the pinned revision (read by the lead on 2026-12-12); the Comfy-Org repackage holds the same model weights as an int8_convrot file.',
      revenueLimitUsd: null,
      credit: null,
      excludesRegions: [],
    },
  });
  assert.match(entry.workflow.configuration, /int8 \/ int8_convrot, fp16, bf16/);
  assert.match(entry.workflow.configuration, /nvfp4.*refused/);
  assert.equal(entry.licence.name, 'Qwen Research License Agreement');
  assert.equal(entry.licence.commercial, 'no');
  assert.equal(entry.licence.offerForCompany, true);
  assert.equal(entry.licence.needsAcceptance, undefined);
  assert.deepEqual(lib.validateStack(imageStack), []);
});

test('CI-Q2: shipped Qwen-Image 2.1 ComfyUI route is offered on NVIDIA 16 GB with ComfyUI 0.48.0 for image, image-edit and both, with Best at and non-commercial heads-up', () => {
  const imageStack = readJson(IMAGE);
  for (const [needs, expectedDefault] of [
    [['image'], [Z_COMFY]],
    [['image-edit'], [K]],
    [['image', 'image-edit'], [Z_COMFY, K]],
  ]) {
    const result = qwenCardFor(imageStack, needs, 'nvidia-16', 'personal');
    const card = result.options[0];
    assert.deepEqual(card.picks.map(p => p.entry), expectedDefault, needs.join(','));
    const alt = card.alternatives?.find(a => a.route === 'qwen-image-21-comfy');
    assert.ok(alt, needs.join(','));
    assert.equal(alt.label, QWEN_COMFY_LABEL);
    assert.deepEqual(alt.picks.map(p => [p.need, p.entry, p.package]), needs.map(n => [n, QWEN_COMFY, 'qwen_image_21_int8_convrot']));
    const opt = result.askRoute?.options.find(o => o.label === QWEN_COMFY_LABEL);
    assert.ok(opt, needs.join(','));
    assert.ok(opt.description.includes('Best at:'), opt.description);
    assert.ok(opt.description.includes(QWEN_COMFY_BEST_AT), opt.description);
    assert.ok(opt.description.includes(QWEN_COMFY_NC_SENTENCE), opt.description);
    assert.ok(opt.description.includes('Optional prompt rewriter:'), opt.description);
    assert.ok(card.description.includes(QWEN_COMFY_LABEL), card.description);
    assert.ok(card.description.includes(QWEN_COMFY_NC_HEADS_UP), card.description);
  }
});

test('CI-Q3: shipped Qwen-Image 2.1 ComfyUI is never the default pick, even with a recorded pilot and when no default fits', () => {
  const stack = readJson(IMAGE);
  const entry = stack.entries.find(e => e.id === QWEN_COMFY);
  entry.pilots = [{ machineClass: 'nvidia-16gb', on: '2026-12-12', evidence: 'pilot fixture' }];
  assert.deepEqual(lib.validateStack(stack), []);
  const piloted = qwenCardFor(stack, ['image'], 'nvidia-16', 'personal');
  assert.deepEqual(piloted.options[0].picks.map(p => p.entry), [Z_COMFY]);
  assert.ok(piloted.options[0].alternatives.some(a => a.route === 'qwen-image-21-comfy'));

  for (const id of [Z, Z_COMFY, K]) {
    const item = stack.entries.find(e => e.id === id);
    item.status = 'held';
    item.holdReason = 'held for test';
  }
  assert.deepEqual(lib.validateStack(stack), []);
  const noDefault = qwenCardFor(stack, ['image'], 'nvidia-16', 'personal');
  assert.deepEqual(noDefault.options[0].picks, []);
  assert.equal(noDefault.options[0].available, false);
  assert.equal(Object.hasOwn(noDefault, 'askRoute'), false);
  assert.equal(Object.hasOwn(noDefault.options[0], 'alternatives'), false);
});

test('CI-Q4: company work still offers Qwen-Image 2.1 ComfyUI (offerForCompany) with the non-commercial heads-up and no personal-only refusal', () => {
  const imageStack = readJson(IMAGE);
  for (const needs of [['image'], ['image', 'image-edit']]) {
    const result = qwenCardFor(imageStack, needs, 'nvidia-16', 'company');
    const card = result.options[0];
    assert.ok(card.alternatives?.some(a => a.route === 'qwen-image-21-comfy'), needs.join(','));
    const opt = result.askRoute?.options.find(o => o.label === QWEN_COMFY_LABEL);
    assert.ok(opt && opt.description.includes(QWEN_COMFY_NC_SENTENCE), opt?.description);
    assert.ok(card.description.includes(QWEN_COMFY_NC_HEADS_UP), card.description);
    assert.doesNotMatch(card.description, /personal use only|licence does not allow company use/);
  }
});

test('CI-Q5: shipped Qwen-Image 2.1 ComfyUI staged heuristic fit on 16 GB, 12 GB and 8 GB NVIDIA sheets', () => {
  const imageStack = readJson(IMAGE);
  const entry = imageStack.entries.find(e => e.id === QWEN_COMFY);
  const runtime = imageStack.runtimes.find(r => r.id === 'comfyui');
  const { comfyImageStages, pickImage } = fitModule();
  const pkg = entry.packages[0];
  const stages = comfyImageStages(pkg);
  assert.equal(stages.textEncoderBytes, 9350798360);
  assert.equal(stages.diffusionBytes, 7256783064);
  assert.equal(stages.vaeBytes, 675509688);
  assert.equal(stages.largestBytes, 9350798360);

  for (const sheetName of ['nvidia-16', 'nvidia-12']) {
    const machine = machineFor(sheetName, s => { s.comfyui = FOUND_048; });
    const fit = pickImage(machine, runtime, entry);
    assert.equal(fit.verdict, 'fits', sheetName);
    assert.equal(fit.pkg.id, 'qwen_image_21_int8_convrot', sheetName);
    assert.equal(lib.round2(fit.needGiB), 11.89, sheetName);
    assert.equal(fit.availableGiB, sheetName === 'nvidia-16' ? 16 : 12, sheetName);
  }
  const fit8 = pickImage(machineFor('nvidia-8', s => { s.comfyui = FOUND_048; }), runtime, entry);
  assert.deepEqual([fit8.verdict, fit8.reason], ['no-fit', 'memory']);

  const card12 = qwenCardFor(imageStack, ['image', 'image-edit'], 'nvidia-12', 'personal');
  assert.ok(card12.options[0].alternatives?.some(a => a.route === 'qwen-image-21-comfy'));
  const card8 = qwenCardFor(imageStack, ['image', 'image-edit'], 'nvidia-8', 'personal');
  assert.ok(!(card8.options[0].alternatives ?? []).some(a => a.route === 'qwen-image-21-comfy'));
});

test('CI-Q6: shipped Qwen-Image 2.1 ComfyUI is not offered on Apple silicon (D7), even when ComfyUI is found', () => {
  const imageStack = readJson(IMAGE);
  const entry = imageStack.entries.find(e => e.id === QWEN_COMFY);
  const runtime = imageStack.runtimes.find(r => r.id === 'comfyui');
  const { pickImage } = fitModule();
  for (const sheetName of ['apple-silicon-16', 'apple-silicon-32', 'apple-silicon-64']) {
    const machine = machineFor(sheetName, s => { s.comfyui = FOUND_048; });
    const fit = pickImage(machine, runtime, entry);
    assert.deepEqual([fit.verdict, fit.reason], ['no-fit', 'no ComfyUI image route on a Mac yet'], sheetName);
    const result = qwenCardFor(imageStack, ['image', 'image-edit'], sheetName, 'personal');
    const card = result.options[0];
    assert.ok(!card.picks.some(p => p.entry === QWEN_COMFY), sheetName);
    assert.ok(!(card.alternatives ?? []).some(a => a.route === 'qwen-image-21-comfy'), sheetName);
  }
});

test('CI-Q7: shipped Qwen-Image 2.1 ComfyUI fetch requires both licences and the 0.48.0 floor, and plans the three package files without extras for personal and company use', async t => {
  const cwd = useDir(t);
  const stack = withoutListings(readJson(IMAGE));
  const entry = entryOf(stack, QWEN_COMFY);
  assert.ok(entry);
  const encoderPath = 'text_encoders/qwen3vl_8b_int8_convrot.safetensors';
  const encoderLicence = entry.fileLicences[encoderPath];
  assert.ok(encoderLicence);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  const sheet = readJson(sheetPath('nvidia-16'));
  const { deps, calls } = makeDeps(cwd);

  const researchAcceptance = { entry: QWEN_COMFY, licence: entry.licence.name, on: '2026-12-12' };
  const encoderAcceptance = { entry: QWEN_COMFY, licence: encoderLicence.name, on: '2026-12-12' };
  const runFetch = (use, licenceAccepted, version) => {
    writeJson(cwd, 'proj/media/project.json', {
      triage: {
        use,
        image: { pick: 'A', answeredBy: 'user', route: entry.route, needs: ['image-edit'], licenceAccepted },
      },
    });
    sheet.comfyui = { ...FOUND, version };
    const sheetFile = writeJson(cwd, 'sheet.json', sheet);
    return fetchStack.runCli(
      ['--stack', stackFile, '--project', 'proj', '--entry', QWEN_COMFY, '--sheet', sheetFile, '--dry-run'],
      deps,
    );
  };

  for (const use of ['personal', 'company']) {
    const noResearch = await runFetch(use, [encoderAcceptance], '0.48.0');
    assert.equal(noResearch.code, 2, `${use} without research: ${noResearch.err}`);
    assert.match(noResearch.err, /Qwen-Image 2\.1 in ComfyUI.*has not been accepted/);

    const noApache = await runFetch(use, [researchAcceptance], '0.48.0');
    assert.equal(noApache.code, 2, `${use} without apache: ${noApache.err}`);
    assert.match(noApache.err, /Apache License 2\.0.*text_encoders\/qwen3vl_8b_int8_convrot\.safetensors.*has not been accepted/);

    const belowFloor = await runFetch(use, [researchAcceptance, encoderAcceptance], '0.47.9');
    assert.equal(belowFloor.code, 2, `${use} below floor: ${belowFloor.err}`);
    assert.match(belowFloor.err, /update ComfyUI \(found version 0\.47\.9\)/);

    const ready = await runFetch(use, [researchAcceptance, encoderAcceptance], '0.48.0');
    assert.equal(ready.code, 0, `${use} ready: ${ready.err}`);
    assert.doesNotMatch(ready.err, /does not allow company use/);
    const plannedLines = ready.out.split('\n').filter(line => line.startsWith(`- ${QWEN_COMFY}:`));
    assert.equal(plannedLines.length, 3, ready.out);
    for (const file of entry.packages[0].files) {
      assert.ok(ready.out.includes(file.path), `${use} missing ${file.path}`);
    }
    assert.equal(ready.out.includes('pe_t2i'), false, ready.out);
    assert.equal(ready.out.includes('pe_i2i'), false, ready.out);
  }
  assert.equal(calls.download.length, 0);
});

test('CI-Q8: shipped Qwen-Image 2.1 ComfyUI route is offered only when ComfyUI is found and meets >=0.48.0', () => {
  const stack = readJson(IMAGE);
  const routeAt = (comfyui, needs) => {
    const sheet = readJson(sheetPath('nvidia-16'));
    sheet.comfyui = comfyui;
    const result = buildOptions({ sheet, stack, needs, use: 'company', today: Date.parse('2026-12-12T00:00:00Z') });
    return (result.options[0].alternatives ?? []).some(r => r.picks.some(p => p.entry === QWEN_COMFY));
  };
  for (const needs of [['image'], ['image-edit']]) {
    assert.equal(routeAt({ status: 'not found', via: null, version: null }, needs), false, `absent ${needs}`);
    assert.equal(routeAt({ ...FOUND, version: '0.47.0' }, needs), false, `0.47.0 ${needs}`);
    assert.equal(routeAt({ ...FOUND, version: null }, needs), false, `unread version ${needs}`);
    assert.equal(routeAt({ ...FOUND, version: '0.48.0' }, needs), true, `0.48.0 ${needs}`);
  }
});

test('CI-Q9: shipped Qwen-Image 2.1 ComfyUI route says its Best at text once when covering both image needs', () => {
  const stack = readJson(IMAGE);
  const result = qwenCardFor(stack, ['image', 'image-edit']);
  const route = result.options[0].alternatives.find(r => r.picks.some(p => p.entry === QWEN_COMFY));
  assert.ok(route);
  const option = result.askRoute.options.find(o => o.label === route.label);
  assert.ok(option);
  const bestAt = entryOf(stack, QWEN_COMFY).bestAt;
  assert.equal(option.description.split(bestAt).length - 1, 1, option.description);
  assert.ok(option.description.includes(`Best at: ${bestAt}.`), option.description);
});

test('CI-Q10: Qwen-Image 2.1 in ComfyUI carries its dated 16 GB NVIDIA pilot, and its byte check', () => {
  const entry = readJson(IMAGE).entries.find(e => e.id === 'image.a.qwen-image-21.comfy');
  assert.deepEqual(entry.pilots.map(p => [p.machineClass, p.on]), [['nvidia-16gb', '2026-12-12']]);
  assert.ok(entry.pilots.every(p => lib.validPilot(p, 'nvidia-16gb')));
  assert.equal(entry.speed.evidence, 'pilot');
  assert.match(entry.evidence.status, /sizes and SHA-256 equal the pins/);
  assert.doesNotMatch(entry.minComfyuiReason, /until a pilot/);
});

// ------------------------------------------------------------------------------------------------ shipped Ideogram 4.6 dev ComfyUI

const IDEO_COMFY = 'image.a.ideogram-46.comfy';
const IDEO_LABEL = 'Another model in ComfyUI: Ideogram 4.6 dev';
const IDEO_BEST_AT = 'Typography and poster layouts from short prompts, and instruction edits';
const IDEO_HUB_REPO = 'ideogram-ai/Ideogram-4.6-dev-Comfy';
const IDEO_HUB_REV = 'd93b2476272e07ca999f8931ed950b7d8691c2ac';
const IDEO_LICENCE_NAME = 'Ideogram 4.6 Non-Commercial Model Agreement';
const IDEO_T2I_SHA256 = 'd19e86a6c3c51f32f99956f6f93cef1a316a8b0eb64576076f22880dfe9dc120';
const IDEO_EDIT_SHA256 = '75ed0a46b1fa150a9a928502ac36549c83afa35cff2a30d0c76a72c23ce07751';
const IDEO_LICENCE_URL = `https://huggingface.co/${IDEO_HUB_REPO}/blob/${IDEO_HUB_REV}/model_licenses/LICENSE-IDEOGRAM-4-6-NON-COMMERCIAL`;

test('CI-I1: shipped image.a.ideogram-46.comfy pins the int8_convrot package, four files including required LoRA, templates and conditional licence', () => {
  const imageStack = readJson(IMAGE);
  const entry = imageStack.entries.find(e => e.id === IDEO_COMFY);
  assert.ok(entry, 'image.a.ideogram-46.comfy is present');
  assert.equal(entry.option, 'A');
  assert.equal(entry.label, 'Ideogram 4.6 dev in ComfyUI (text to image and editing, licence conditions)');
  assert.deepEqual(entry.tasks, ['image', 'image-edit']);
  assert.deepEqual(entry.languages, ['en']);
  assert.equal(entry.runtime, 'comfyui');
  assert.equal(entry.route, 'ideogram-46-comfy');
  assert.equal(entry.alternative, IDEO_LABEL);
  assert.equal(entry.fit, 'comfy-stage');
  assert.equal(entry.maker, 'ideogram-ai/Ideogram-4.6-dev');
  assert.deepEqual(entry.makers, ['ideogram-ai/Ideogram-4.6-dev', IDEO_HUB_REPO]);
  assert.equal(entry.makerGated, true);
  assert.equal(entry.needsSignIn, true);
  assert.equal(entry.status, 'candidate');
  assert.equal(entry.sameModelAs, undefined);
  assert.equal(entry.installWhen, 'never');
  assert.equal(entry.loraRequired, true);
  assert.equal(entry.bestAt, IDEO_BEST_AT);
  assert.ok(entry.bestAt.length <= 90);
  assert.equal(entry.promptGuide, 'generative-media-prompting/references/models/ideogram-46.md');
  assert.equal(entry.minComfyui, '>=0.48.0');
  assert.match(entry.minComfyuiReason, /PR #18322/);
  assert.match(entry.minComfyuiReason, /PR #18347/);
  assert.match(entry.minComfyuiReason, /0\.48\.1 or later/);
  assert.equal(entry.workflow.repo, 'Comfy-Org/workflow_templates');
  assert.equal(entry.workflow.revision, '9c8a4c6118b70478780197f17be9685503c6d5c5');
  assert.deepEqual(entry.workflow.templates, [
    'templates/image_ideogram_4_6_text_to_image.json',
    'templates/image_ideogram_4_6_image_edit.json',
  ]);
  assert.deepEqual(entry.workflow.loraTemplates, entry.workflow.templates);
  assert.deepEqual(entry.workflow.sha256, {
    'templates/image_ideogram_4_6_text_to_image.json': IDEO_T2I_SHA256,
    'templates/image_ideogram_4_6_image_edit.json': IDEO_EDIT_SHA256,
  });
  assert.deepEqual(entry.workflow.customNodes, []);
  assert.equal(entry.workflow.licence, 'MIT');
  assert.equal(entry.workflow.source, 'https://docs.comfy.org/tutorials/image/ideogram/ideogram-4-6');
  assert.equal(entry.workflow.readOn, '2026-12-12');
  assert.match(entry.workflow.configuration, /CLIPLoader.*ideogram4/i);
  assert.match(entry.workflow.configuration, /Ideogram4Scheduler/);
  assert.match(entry.workflow.configuration, /Ideogram46MagicPrompt/);
  assert.match(entry.workflow.configuration, /Ideogram46Snapback/);
  assert.match(entry.workflow.configuration, /Turing|RTX 20/);
  assert.match(entry.workflow.configuration, /0\.48\.1 or later/);
  assert.doesNotMatch(entry.workflow.configuration, /in no release tag/);
  assert.match(entry.workflow.configuration, /0\.84 GB/);
  assert.deepEqual(entry.packages.map(p => p.id), ['ideogram_46_int8_convrot']);
  const pkg = entry.packages[0];
  assert.equal(pkg.precision, 'int8_convrot');
  assert.deepEqual(pkg.files, [
    {
      repo: IDEO_HUB_REPO,
      revision: IDEO_HUB_REV,
      path: 'diffusion_models/ideogram_4.6_int8_convrot.safetensors',
      bytes: 9588217306,
      sha256: '065b12b2ccd96cf7a79a89d8bb8bd932e7fd756b24ed249c980d1a712042d5af',
      gated: true,
      slot: 'diffusion_model',
      precision: 'int8_convrot',
    },
    {
      repo: IDEO_HUB_REPO,
      revision: IDEO_HUB_REV,
      path: 'text_encoders/qwen3vl_8b_int8_convrot.safetensors',
      bytes: 9350798360,
      sha256: '8bfd0f6e12abf2d2d697ecc888e5e90b0d6741d6708f05799f53afa560452e8f',
      gated: true,
      slot: 'text_encoder',
      precision: 'int8_convrot',
    },
    {
      repo: IDEO_HUB_REPO,
      revision: IDEO_HUB_REV,
      path: 'loras/qwen3vl_8b_ideogram_4.6_magic_prompt_lora_bf16.safetensors',
      bytes: 840052936,
      sha256: '6619532aa6cd3ee869a5efeb7f808b35fbdf48c0e96e52bcba24fdcedf2670c0',
      gated: true,
      slot: 'lora',
      precision: 'bf16',
    },
    {
      repo: IDEO_HUB_REPO,
      revision: IDEO_HUB_REV,
      path: 'vae/flux2-vae.safetensors',
      bytes: 336211292,
      sha256: '868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3',
      gated: true,
      slot: 'vae',
      precision: 'fp32',
    },
  ]);
  const lora = pkg.files.find(f => f.slot === 'lora');
  assert.equal(Object.hasOwn(lora, 'optional'), false);
  const qwenEntry = imageStack.entries.find(e => e.id === QWEN_COMFY);
  const qwenEncoder = qwenEntry.packages[0].files.find(f => f.slot === 'text_encoder');
  const ideoEncoder = pkg.files.find(f => f.slot === 'text_encoder');
  assert.equal(ideoEncoder.bytes, qwenEncoder.bytes);
  assert.equal(ideoEncoder.sha256, qwenEncoder.sha256);

  assert.equal(entry.licence.name, IDEO_LICENCE_NAME);
  assert.equal(entry.licence.spdx, null);
  assert.equal(entry.licence.url, IDEO_LICENCE_URL);
  assert.equal(entry.licence.commercial, 'conditional');
  assert.equal(entry.licence.revenueLimitUsd, 1000000);
  assert.equal(entry.licence.revenueUse, 'commercial');
  assert.equal(entry.licence.credit, null);
  assert.deepEqual(entry.licence.excludesRegions, []);
  assert.equal(entry.licence.needsAcceptance, true);
  assert.ok(entry.licence.forbids && entry.licence.forbids.length > 0);
  assert.match(entry.licence.modelCard?.gateNotice ?? '', /Agree and access repository/);
  assert.match(entry.licence.modelCard?.gateNotice ?? '', /signing in alone does not grant access/i);
  assert.match(entry.licence.modelCard?.url ?? '', new RegExp(`huggingface\\.co/${IDEO_HUB_REPO}/tree/${IDEO_HUB_REV}`));
  assert.ok(entry.fileLicences?.['text_encoders/qwen3vl_8b_int8_convrot.safetensors']);
  assert.deepEqual(
    entry.fileLicences['text_encoders/qwen3vl_8b_int8_convrot.safetensors'],
    qwenEntry.fileLicences['text_encoders/qwen3vl_8b_int8_convrot.safetensors'],
  );
  assert.equal(entry.fileLicences?.['vae/flux2-vae.safetensors']?.name, 'Apache-2.0');
  assert.equal(entry.fileLicences?.['vae/flux2-vae.safetensors']?.commercial, 'yes');
  assert.equal(entry.speed.evidence, 'pilot');
  assert.deepEqual(entry.pilots.map(p => [p.machineClass, p.on]), [['nvidia-16gb', '2026-12-12'], ['nvidia-16gb', '2026-12-18']]);
  assert.deepEqual(lib.validateStack(imageStack), []);
});

test('CI-I2: shipped Ideogram 4.6 dev ComfyUI route is offered on NVIDIA 16 GB with ComfyUI 0.48.0 for image, image-edit and both, saying Best at once', () => {
  const imageStack = readJson(IMAGE);
  for (const [needs, expectedDefault] of [
    [['image'], [Z_COMFY]],
    [['image-edit'], [K]],
    [['image', 'image-edit'], [Z_COMFY, K]],
  ]) {
    const result = qwenCardFor(imageStack, needs, 'nvidia-16', 'personal');
    const card = result.options[0];
    assert.deepEqual(card.picks.map(p => p.entry), expectedDefault, needs.join(','));
    const alt = card.alternatives?.find(a => a.route === 'ideogram-46-comfy');
    assert.ok(alt, needs.join(','));
    assert.equal(alt.label, IDEO_LABEL);
    assert.deepEqual(alt.picks.map(p => [p.need, p.entry, p.package]), needs.map(n => [n, IDEO_COMFY, 'ideogram_46_int8_convrot']));
    const opt = result.askRoute?.options.find(o => o.label === IDEO_LABEL);
    assert.ok(opt, needs.join(','));
    assert.equal(opt.description.split(IDEO_BEST_AT).length - 1, 1, opt.description);
    assert.ok(opt.description.includes(`Best at: ${IDEO_BEST_AT}.`), opt.description);
  }
});

test('CI-I3: shipped Ideogram 4.6 dev ComfyUI route is hidden when ComfyUI is absent, at 0.47.0 or with unread version', () => {
  const stack = readJson(IMAGE);
  const routeAt = (comfyui, needs) => {
    const sheet = readJson(sheetPath('nvidia-16'));
    sheet.comfyui = comfyui;
    const result = buildOptions({ sheet, stack, needs, use: 'company', today: Date.parse('2026-12-12T00:00:00Z') });
    return (result.options[0].alternatives ?? []).some(r => r.picks.some(p => p.entry === IDEO_COMFY));
  };
  for (const needs of [['image'], ['image-edit'], ['image', 'image-edit']]) {
    assert.equal(routeAt({ status: 'not found', via: null, version: null }, needs), false, `absent ${needs}`);
    assert.equal(routeAt({ ...FOUND, version: '0.47.0' }, needs), false, `0.47.0 ${needs}`);
    assert.equal(routeAt({ ...FOUND, version: null }, needs), false, `unread version ${needs}`);
    assert.equal(routeAt({ ...FOUND, version: '0.48.0' }, needs), true, `0.48.0 ${needs}`);
  }
});

test('CI-I4: shipped Ideogram 4.6 dev ComfyUI is never the default pick, even with a pilot and when no default fits', () => {
  const stack = readJson(IMAGE);
  const entry = stack.entries.find(e => e.id === IDEO_COMFY);
  assert.ok(entry);
  entry.pilots = [{ machineClass: 'nvidia-16gb', on: '2026-12-12', evidence: 'pilot fixture' }];
  assert.deepEqual(lib.validateStack(stack), []);
  const piloted = qwenCardFor(stack, ['image', 'image-edit'], 'nvidia-16', 'personal');
  assert.deepEqual(piloted.options[0].picks.map(p => p.entry), [Z_COMFY, K]);
  assert.ok(piloted.options[0].alternatives.some(a => a.route === 'ideogram-46-comfy'));

  for (const id of [Z, Z_COMFY, K]) {
    const item = stack.entries.find(e => e.id === id);
    item.status = 'held';
    item.holdReason = 'held for test';
  }
  assert.deepEqual(lib.validateStack(stack), []);
  const noDefault = qwenCardFor(stack, ['image'], 'nvidia-16', 'personal');
  assert.deepEqual(noDefault.options[0].picks, []);
  assert.equal(noDefault.options[0].available, false);
  assert.equal(Object.hasOwn(noDefault, 'askRoute'), false);
  assert.equal(Object.hasOwn(noDefault.options[0], 'alternatives'), false);
});

test('CI-I5: company work shows Ideogram 4.6 dev with its conditional licence revenue limit, conditions and acceptance step surfaced', () => {
  const imageStack = readJson(IMAGE);
  const entry = entryOf(imageStack, IDEO_COMFY);
  assert.deepEqual(entry.licences[IDEO_HUB_REPO], entry.licence);
  assert.match(entry.licence.condition, /at the end of a calendar month/i);
  assert.match(entry.licence.condition, /outputs generated while you qualified remain commercially usable/i);
  assert.match(entry.licence.condition, /measured separately from yours/i);
  assert.match(entry.licence.condition, /your own products, services or outputs/i);
  assert.match(entry.licence.condition, /at most once a year/i);
  assert.match(entry.licence.condition, /certification signed by an authorized officer/i);
  for (const needs of [['image'], ['image-edit'], ['image', 'image-edit']]) {
    const result = qwenCardFor(imageStack, needs, 'nvidia-16', 'company');
    const card = result.options[0];
    assert.ok(card.alternatives?.some(a => a.route === 'ideogram-46-comfy'), needs.join(','));
    assert.ok(card.description.includes(IDEO_LABEL), card.description);
    assert.ok(card.description.includes('annual revenue threshold USD 1,000,000.'), card.description);
    assert.ok(card.description.includes(IDEO_LICENCE_NAME), card.description);
    const opt = result.askRoute?.options.find(o => o.label === IDEO_LABEL);
    assert.ok(opt, needs.join(','));
    assert.ok(opt.description.includes(IDEO_LICENCE_NAME), opt.description);
    assert.ok(opt.description.includes(IDEO_LICENCE_URL), opt.description);
  }
});

test('CI-I6: Ideogram 4.6 dev fetch enforces acceptances, sign-in, large download and 0.48.0 floor, then plans all four files', async t => {
  const cwd = useDir(t);
  const stack = withoutListings(readJson(IMAGE));
  const entry = entryOf(stack, IDEO_COMFY);
  assert.ok(entry);
  const encoderLicence = entry.fileLicences['text_encoders/qwen3vl_8b_int8_convrot.safetensors'];
  const vaeLicence = entry.fileLicences['vae/flux2-vae.safetensors'];
  assert.ok(encoderLicence && vaeLicence);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  const sheet = readJson(sheetPath('nvidia-16'));
  const { deps, calls } = makeDeps(cwd);

  const ideoAcc = { entry: IDEO_COMFY, licence: entry.licence.name, on: '2026-12-12' };
  const encAcc = { entry: IDEO_COMFY, licence: encoderLicence.name, on: '2026-12-12' };
  const vaeAcc = { entry: IDEO_COMFY, licence: vaeLicence.name, on: '2026-12-12' };
  const allAcc = [ideoAcc, encAcc, vaeAcc];

  const runFetch = ({ use = 'company', licenceAccepted, hfLogin = true, largeDownloadApproved = true, version = '0.48.0' }) => {
    writeJson(cwd, 'proj/media/project.json', {
      triage: {
        use,
        image: {
          pick: 'A',
          answeredBy: 'user',
          route: entry.route,
          needs: ['image', 'image-edit'],
          licenceAccepted,
          hfLogin,
          largeDownloadApproved,
        },
      },
    });
    sheet.comfyui = { ...FOUND, version };
    const sheetFile = writeJson(cwd, 'sheet.json', sheet);
    return fetchStack.runCli(
      ['--stack', stackFile, '--project', 'proj', '--entry', IDEO_COMFY, '--sheet', sheetFile, '--dry-run'],
      deps,
    );
  };

  const noIdeo = await runFetch({ licenceAccepted: [encAcc, vaeAcc] });
  assert.equal(noIdeo.code, 2, noIdeo.err);
  assert.match(noIdeo.err, /Ideogram 4\.6 Non-Commercial Model Agreement.*has not been accepted/);
  assert.ok(noIdeo.err.includes(IDEO_LICENCE_URL), noIdeo.err);

  const noEnc = await runFetch({ licenceAccepted: [ideoAcc, vaeAcc] });
  assert.equal(noEnc.code, 2, noEnc.err);
  assert.match(noEnc.err, /Apache License 2\.0.*text_encoders\/qwen3vl_8b_int8_convrot\.safetensors.*has not been accepted/);

  const noVae = await runFetch({ licenceAccepted: [ideoAcc, encAcc] });
  assert.equal(noVae.code, 2, noVae.err);
  assert.match(noVae.err, /Apache-2\.0.*vae\/flux2-vae\.safetensors.*has not been accepted/);

  // Follow-up from #374: the route card asks only for the licence that needs acceptance, so one dry run must name every
  // licence still to record, with its file and link, instead of one per run.
  const onlyIdeo = await runFetch({ licenceAccepted: [ideoAcc] });
  assert.equal(onlyIdeo.code, 2, onlyIdeo.err);
  for (const [licence, file] of [[encoderLicence, 'text_encoders/qwen3vl_8b_int8_convrot.safetensors'], [vaeLicence, 'vae/flux2-vae.safetensors']]) {
    assert.ok(onlyIdeo.err.includes(licence.name), onlyIdeo.err);
    assert.ok(onlyIdeo.err.includes(file), onlyIdeo.err);
    assert.ok(onlyIdeo.err.includes(licence.url), onlyIdeo.err);
  }
  assert.doesNotMatch(onlyIdeo.err, /Non-Commercial Model Agreement/);

  const noLogin = await runFetch({ licenceAccepted: allAcc, hfLogin: false });
  assert.equal(noLogin.code, 2, noLogin.err);
  assert.match(noLogin.err, /requires a sign-in/);

  const noLarge = await runFetch({ licenceAccepted: allAcc, largeDownloadApproved: false });
  assert.equal(noLarge.code, 2, noLarge.err);
  assert.match(noLarge.err, /above 20 GB.*largeDownloadApproved/);

  const belowFloor = await runFetch({ licenceAccepted: allAcc, version: '0.47.9' });
  assert.equal(belowFloor.code, 2, belowFloor.err);
  assert.match(belowFloor.err, /update ComfyUI \(found version 0\.47\.9\)/);

  const ready = await runFetch({ licenceAccepted: allAcc, version: '0.48.0' });
  assert.equal(ready.code, 0, ready.err);
  const plannedLines = ready.out.split('\n').filter(line => line.startsWith(`- ${IDEO_COMFY}:`));
  assert.equal(plannedLines.length, 4, ready.out);
  for (const file of entry.packages[0].files) {
    assert.ok(ready.out.includes(file.path), `missing ${file.path}\n${ready.out}`);
  }
  assert.equal(calls.download.length, 0);
});

test('ComfyUI install approval requires a fresh sheet finding ComfyUI before fetch', async t => {
  const cwd = useDir(t);
  const stack = withoutListings(fixtureStack());
  const stackFile = writeJson(cwd, 'stack.json', stack);
  const sheet = readJson(sheetPath('nvidia-16'));
  const { deps, calls } = makeDeps(cwd);
  const runFetch = (comfyui, machineWideApproved) => {
    const sheetFile = writeJson(cwd, 'sheet.json', { ...sheet, comfyui });
    writeJson(cwd, 'proj/media/project.json', { triage: { image: {
      pick: 'A', answeredBy: 'user', machineWideApproved,
      licenceAccepted: [{ entry: MAIN, licence: entryOf(stack).licence.name, on: '2026-12-12' }],
    } } });
    return fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--entry', MAIN, '--sheet', sheetFile, '--dry-run'], deps);
  };
  const absent = { status: 'not found', via: null, version: null };
  for (const approval of ['ComfyUI', 'ComfyUI Desktop']) {
    const approved = await runFetch(absent, [approval]);
    assert.equal(approved.code, 2, approved.out + approved.err);
    assert.match(approved.err, /Install ComfyUI first \(the approved step\), collect a new System Specs sheet, and run fetch again/);
  }
  const unapproved = await runFetch(absent, []);
  assert.equal(unapproved.code, 2, unapproved.out + unapproved.err);
  assert.match(unapproved.err, /Ask for the separate machine-wide approval/);
  const found = await runFetch(FOUND, []);
  assert.equal(found.code, 0, found.err);
  assert.ok(found.out.includes(`- ${MAIN}:`), found.out);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});

test('CI-I7: shipped Ideogram 4.6 dev staged fit on 16 GB, 12 GB and 8 GB NVIDIA sheets and refusal on Apple silicon', () => {
  const imageStack = readJson(IMAGE);
  const entry = imageStack.entries.find(e => e.id === IDEO_COMFY);
  assert.ok(entry);
  const runtime = imageStack.runtimes.find(r => r.id === 'comfyui');
  const { comfyImageStages, pickImage } = fitModule();
  const stages = comfyImageStages(entry.packages[0]);
  assert.equal(stages.diffusionBytes, 9588217306 + 840052936);
  assert.equal(stages.textEncoderBytes, 9350798360);
  assert.equal(stages.vaeBytes, 336211292);
  assert.equal(stages.largestBytes, 10428270242);

  const fit16 = pickImage(machineFor('nvidia-16', s => { s.comfyui = FOUND_048; }), runtime, entry);
  assert.equal(fit16.verdict, 'fits');
  assert.equal(fit16.pkg.id, 'ideogram_46_int8_convrot');
  assert.equal(lib.round2(fit16.needGiB), 13.14);
  assert.equal(fit16.availableGiB, 16);

  for (const sheetName of ['nvidia-12', 'nvidia-8']) {
    const fit = pickImage(machineFor(sheetName, s => { s.comfyui = FOUND_048; }), runtime, entry);
    assert.deepEqual([fit.verdict, fit.reason], ['no-fit', 'memory'], sheetName);
    const card = qwenCardFor(imageStack, ['image', 'image-edit'], sheetName, 'personal');
    assert.ok(!(card.options[0].alternatives ?? []).some(a => a.route === 'ideogram-46-comfy'), sheetName);
  }

  for (const sheetName of ['apple-silicon-16', 'apple-silicon-32', 'apple-silicon-64']) {
    const fit = pickImage(machineFor(sheetName, s => { s.comfyui = FOUND_048; }), runtime, entry);
    assert.deepEqual([fit.verdict, fit.reason], ['no-fit', 'no ComfyUI image route on a Mac yet'], sheetName);
    const card = qwenCardFor(imageStack, ['image', 'image-edit'], sheetName, 'personal').options[0];
    assert.ok(!card.picks.some(p => p.entry === IDEO_COMFY), sheetName);
    assert.ok(!(card.alternatives ?? []).some(a => a.route === 'ideogram-46-comfy'), sheetName);
  }
});

test('CI-I8: Ideogram 4.6 dev ComfyUI records its 16 GB pilots, measured speed and downloaded pins', () => {
  const entry = entryOf(readJson(IMAGE), IDEO_COMFY);
  assert.deepEqual(entry.pilots.map(p => [p.machineClass, p.on]), [['nvidia-16gb', '2026-12-12'], ['nvidia-16gb', '2026-12-18']]);
  assert.ok(entry.pilots.every(p => lib.validPilot(p, 'nvidia-16gb')));
  assert.match(entry.pilots[0].evidence, /ComfyUI 0\.48\.2/);
  assert.match(entry.pilots[0].evidence, /both templates as shipped with the magic prompt on/i);
  assert.match(entry.pilots[0].evidence, /two runs each/i);
  assert.match(entry.pilots[0].evidence, /15\.2 GiB/);
  assert.match(entry.pilots[0].evidence, /Turing cards.*below 16 GB.*magic prompt off/i);
  assert.match(entry.pilots[1].evidence, /ComfyUI 0\.49\.0/);
  assert.match(entry.pilots[1].evidence, /ideogram-playbook\.md/);
  assert.match(entry.pilots[1].evidence, /not tested: Turing cards or cards below 16 GB/);
  assert.match(entry.speed.gpu, /11\.5 s per 2 MP text-to-image image/);
  assert.match(entry.speed.gpu, /6\.5 s per edit of a 1360 x 768 image/);
  assert.match(entry.speed.gpu, /37 s.*14 s.*models loading/i);
  assert.equal(entry.speed.evidence, 'pilot');
  assert.match(entry.evidence.status, /four files were downloaded on 2026-12-12/i);
  assert.match(entry.evidence.status, /sizes and SHA-256 equal the pins/i);
  assert.match(entry.evidence.status, /VAE as F32/i);
  assert.match(entry.minComfyuiReason, /2026-12-12 pilot.*0\.48\.2/i);
});

const FLUX3 = 'image.a.flux3-klein.comfy';
const FLUX3_ROUTE = 'flux3-klein-comfy';
const FLUX3_PACKAGE = 'flux3_klein_int8_convrot';
const FLUX3_REPO = 'black-forest-labs/flux-3-image-klein-comfy';
const FLUX3_REV = '09192d1abae1e57e1a2fcbc5b701cd1d9e2abd51';
const FLUX3_ENCODER = 'text_encoders/qwen3vl_4b_int8_convrot.safetensors';
const FLUX3_EXTRA = 'text_encoders/qwen3.5_9b_flux3_prompt_upsampler_int8_convrot.safetensors';
const fluxEntry = stack => {
  const entry = entryOf(stack, FLUX3);
  assert.ok(entry, 'the distilled FLUX 3 klein ComfyUI entry is shipped');
  return entry;
};

test('CI-K1: distilled FLUX 3 klein pins both workflows, three gated package files and one optional upsampler', () => {
  const stack = readJson(IMAGE);
  const entry = fluxEntry(stack);
  assert.deepEqual(lib.validateStack(stack), []);
  assert.equal(entry.route, FLUX3_ROUTE);
  assert.equal(entry.alternative, 'Another model in ComfyUI: FLUX 3 klein');
  assert.equal(entry.installWhen, 'never');
  assert.equal(entry.minComfyui, '>=0.48.0');
  assert.equal(entry.sameModelAs, undefined);
  assert.equal(entry.maker, FLUX3_REPO);
  assert.equal(entry.makerGated, true);
  assert.equal(entry.needsSignIn, true);
  assert.deepEqual(entry.tasks, ['image', 'image-edit']);
  assert.deepEqual(entry.languages, ['en']);
  assert.deepEqual(entry.packages.map(p => [p.id, p.precision]), [[FLUX3_PACKAGE, 'int8_convrot']]);
  assert.deepEqual(entry.packages[0].files.map(f => [f.slot, f.path, f.bytes, f.sha256]), [
    ['diffusion_model', 'diffusion_models/flux3-image-klein-int8-convrot.safetensors', 5827874779, '847d8933548afd93df4af2cac2498e70891bf28d9dae06d695f536992e168fe2'],
    ['text_encoder', FLUX3_ENCODER, 4858559240, '32de113cbf8282b02cbff0794b637b9d6676da09314a1db5a30bcea9bf4ee01c'],
    ['vae', 'vae/flux2-vae.safetensors', 336211292, '868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3'],
  ]);
  assert.ok(entry.packages[0].files.every(f => f.repo === FLUX3_REPO && f.revision === FLUX3_REV && f.gated));
  assert.equal(entry.workflow.revision, '9c8a4c6118b70478780197f17be9685503c6d5c5');
  assert.deepEqual(entry.workflow.sha256, {
    'templates/image_flux3_klein_distilled_t2i.json': 'b9866ee8ceab2d74f458113899b7be8c3d036d1b7c97256b6cf787fcd706893d',
    'templates/image_flux3_klein_distilled_image_edit.json': '6fc91ad3807102c31937fbb2cb669e89fa19e70e76c5f2cf9eb9e26a9c49ddce',
  });
  assert.equal(entry.extras.length, 1);
  const [extra] = entry.extras;
  assert.equal(extra.repo, FLUX3_REPO);
  assert.equal(extra.revision, FLUX3_REV);
  assert.ok(extra.note.includes(FLUX3_EXTRA));
  assert.equal(extra.bytes, 9748113996);
  assert.equal(extra.sha256, 'cb8cb9b9dcd2569509de755dca54d96fd93a16a7aabfd2f4051f0a144230620f');
  assert.equal(entry.licence.commercial, 'conditional');
  assert.equal(entry.licence.needsAcceptance, true);
  assert.equal(entry.licence.revenueLimitUsd, 5000000);
  assert.equal(entry.fileLicences[FLUX3_ENCODER].spdx, 'Apache-2.0');
  assert.equal(entry.fileLicences['vae/flux2-vae.safetensors'].spdx, 'Apache-2.0');
});

test('CI-K2: the FLUX 3 klein alternative covers each image need and both, with one Best at line and the company licence heads-up', () => {
  const stack = readJson(IMAGE);
  const entry = fluxEntry(stack);
  for (const [needs, defaults] of [[['image'], [Z_COMFY]], [['image-edit'], [K]], [['image', 'image-edit'], [Z_COMFY, K]]]) {
    const result = cardFor(stack, needs, 'nvidia-16', 'company');
    const card = result.options[0];
    assert.deepEqual(card.picks.map(p => p.entry), defaults);
    const alt = card.alternatives.find(a => a.route === FLUX3_ROUTE);
    assert.deepEqual(alt?.picks.map(p => [p.need, p.entry, p.package]), needs.map(n => [n, FLUX3, FLUX3_PACKAGE]));
    const option = result.askRoute.options.find(o => o.label === entry.alternative);
    assert.equal(option.description.split(`Best at: ${entry.bestAt}.`).length - 1, 1);
    assert.ok(option.description.includes(entry.licence.forbids));
    assert.ok(card.description.includes('USD 5,000,000'));
    assert.ok(card.description.includes(entry.licence.condition));
  }
});

test('CI-K3: FLUX 3 klein requires installed ComfyUI with a readable version meeting the floor', () => {
  const stack = readJson(IMAGE);
  fluxEntry(stack);
  for (const needs of [['image'], ['image-edit']]) {
    const sheet = readJson(sheetPath('nvidia-16'));
    for (const version of [undefined, '0.47.0', null, '0.48.0']) {
      if (version !== undefined) sheet.comfyui = { ...FOUND, version };
      const card = buildOptions({ sheet, stack, needs }).options[0];
      assert.equal((card.alternatives ?? []).some(a => a.route === FLUX3_ROUTE), version === '0.48.0');
    }
  }
});

test('CI-K4: even a piloted FLUX 3 klein cannot become the default when the primary models are held', () => {
  const stack = readJson(IMAGE);
  fluxEntry(stack).pilots = [{ machineClass: 'nvidia-16gb', on: '2026-12-12', evidence: 'pilot fixture' }];
  for (const id of [Z, Z_COMFY, K]) {
    Object.assign(entryOf(stack, id), { status: 'held', holdReason: 'held for test' });
  }
  for (const need of ['image', 'image-edit']) {
    assert.deepEqual(cardFor(stack, [need]).options[0].picks, []);
  }
});

test('CI-K5: FLUX 3 klein fits its largest loading stage on NVIDIA 16, 12 and 8 GB, and is absent on Apple', () => {
  const stack = readJson(IMAGE);
  const entry = fluxEntry(stack);
  assert.deepEqual(fitModule().comfyImageStages(entry.packages[0]), {
    textEncoderBytes: 4858559240, diffusionBytes: 5827874779, vaeBytes: 336211292, largestBytes: 5827874779,
  });
  for (const gb of [16, 12, 8]) {
    const sheet = `nvidia-${gb}`;
    const fit = comfyFit(machineFor(sheet), entry);
    assert.equal(fit.verdict, 'fits', sheet);
    assert.equal(lib.round2(fit.needGiB), 7.78);
    assert.equal(fit.availableGiB, gb);
    assert.equal(fit.downloadBytes, 11022645311);
    assert.ok(cardFor(stack, ['image'], sheet).options[0].alternatives.some(a => a.route === FLUX3_ROUTE));
  }
  for (const sheet of ['apple-silicon-16', 'apple-silicon-32', 'apple-silicon-64']) {
    assert.equal(comfyFit(machineFor(sheet), entry).verdict, 'no-fit');
    const card = cardFor(stack, ['image', 'image-edit'], sheet).options[0];
    assert.ok(!card.picks.some(p => p.entry === FLUX3));
    assert.ok(!(card.alternatives ?? []).some(a => a.route === FLUX3_ROUTE));
  }
});

test('CI-K6: FLUX 3 klein fetch enforces the model and file acceptances and sign-in, and plans only the package', async t => {
  const stack = withoutListings(readJson(IMAGE));
  const entry = fluxEntry(stack);
  const cwd = useDir(t);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  const sheetFile = writeJson(cwd, 'sheet.json', { ...readJson(sheetPath('nvidia-16')), comfyui: FOUND });
  const { deps, calls } = makeDeps(cwd);
  const names = [entry.licence.name, entry.fileLicences[FLUX3_ENCODER].name, entry.fileLicences['vae/flux2-vae.safetensors'].name];
  const fetchWith = (licences, hfLogin = true) => {
    const licenceAccepted = licences.map(licence => ({ entry: FLUX3, licence, on: '2026-12-12' }));
    writeJson(cwd, 'proj/media/project.json', { triage: { use: 'company', image: {
      pick: 'A', answeredBy: 'user', route: FLUX3_ROUTE, needs: ['image-edit'], licenceAccepted, hfLogin,
    } } });
    return fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--entry', FLUX3, '--sheet', sheetFile, '--dry-run'], deps);
  };
  for (const [idx, name] of names.entries()) {
    const refusal = await fetchWith(names.filter(n => n !== name));
    assert.equal(refusal.code, 2);
    assert.match(refusal.err, /has not been accepted/);
    assert.ok(refusal.err.includes([entry.licence.url, FLUX3_ENCODER, 'vae/flux2-vae.safetensors'][idx]));
  }
  assert.match((await fetchWith(names, false)).err, /requires a sign-in/);
  const ready = await fetchWith(names);
  assert.equal(ready.code, 0, ready.err);
  const lines = ready.out.split('\n').filter(line => line.startsWith(`- ${FLUX3}:`));
  assert.equal(lines.length, 3);
  for (const f of entry.packages[0].files) assert.ok(lines.some(line => line.includes(f.path)));
  assert.doesNotMatch(ready.out, /upsampler/);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});

test('CI-K7: FLUX 3 klein in ComfyUI carries its dated 16 GB NVIDIA pilot, and its byte check', () => {
  const entry = fluxEntry(readJson(IMAGE));
  assert.deepEqual(entry.pilots.map(p => [p.machineClass, p.on]), [['nvidia-16gb', '2026-12-12']]);
  assert.ok(entry.pilots.every(p => lib.validPilot(p, 'nvidia-16gb')));
  assert.equal(entry.speed.evidence, 'pilot');
  assert.match(entry.evidence.status, /sizes and SHA-256 equal the pins/);
  assert.doesNotMatch(entry.evidence.status, /inferred from size|unverified/i);
  assert.match(entry.minComfyuiReason, /2026-12-12 pilot loaded the int8_convrot package on 0\.48\.2/);
});

test('CI-S9: Z-Image Turbo in ComfyUI carries its dated 16 GB NVIDIA pilot, and its byte check', () => {
  const entry = readJson(IMAGE).entries.find(e => e.id === Z_COMFY);
  assert.deepEqual(entry.pilots.map(p => [p.machineClass, p.on]), [['nvidia-16gb', '2026-12-12']]);
  assert.ok(entry.pilots.every(p => lib.validPilot(p, 'nvidia-16gb')));
  assert.equal(entry.speed.evidence, 'pilot');
  assert.match(entry.evidence.status, /sizes and SHA-256 equal the pins/);
});

const CONTROL = 'image.a.moss-image-control.comfy';
const CONTROL_ROUTE = 'moss-image-control-comfy';
const CONTROL_LORA = 'loras/moss_image_color_depth_control.safetensors';
const CONTROL_DEPTH = 'geometry_estimation/moge_3_vitg_fp16.safetensors';
const CONTROL_TEMPLATE = 'templates/image_moss_image_color_depth_control.json';
const controlEntry = stack => {
  const entry = entryOf(stack, CONTROL);
  assert.ok(entry, 'the shipped Color & Depth Control entry exists');
  return entry;
};

test('CI-D1: the control template pins the three MOSS base files, required adapter and MoGe weights', () => {
  const stack = readJson(IMAGE);
  const entry = controlEntry(stack);
  const base = entryOf(stack, MOSS_COMFY);
  const moge = stack.helpers.find(h => h.id === 'image.helper.moge-3-vitg');
  assert.deepEqual(entry.tasks, ['image-control']);
  assert.deepEqual(entry.languages, base.languages);
  assert.deepEqual(entry.licence, base.licence);
  assert.equal(entry.installWhen, 'never');
  assert.equal(entry.minComfyui, '>=0.48.0');
  assert.equal(entry.loraRequired, true);
  assert.deepEqual(entry.workflow.templates, [CONTROL_TEMPLATE]);
  assert.deepEqual(entry.workflow.loraTemplates, [CONTROL_TEMPLATE]);
  assert.equal(entry.workflow.revision, base.workflow.revision);
  assert.deepEqual(entry.workflow.sha256, { [CONTROL_TEMPLATE]: '701ee652c9af2e2449902fa702eecfbc237edb22c5a909e969856fb5f5e6e43d' });
  assert.deepEqual(entry.packages.map(p => [p.id, p.precision]), [['moss_image_sft_int8_convrot_control', 'int8_convrot']]);
  const files = entry.packages[0].files;
  assert.equal(files.length, 5);
  assert.deepEqual(files.filter(f => !['lora', 'depth_model'].includes(f.slot)), base.packages[0].files.filter(f => f.slot !== 'lora'));
  assert.deepEqual(files.find(f => f.slot === 'lora'), {
    repo: 'Comfy-Org/MOSS-Image', revision: '2929efe3cdd506c0a430bcfca70a9a8d805cc095', path: CONTROL_LORA,
    bytes: 313063368, sha256: 'e5c0c3efd05e4269207a39de6005798f14c90c6687c89c54eaffe4b76c43a763', gated: false, slot: 'lora', precision: 'bf16',
  });
  assert.deepEqual(files.find(f => f.slot === 'depth_model'), {
    ...moge.files[0], repo: moge.source, revision: moge.revision, gated: false, slot: 'depth_model', precision: 'fp16',
  });
  const depthLicence = entry.fileLicences[CONTROL_DEPTH];
  assert.equal(depthLicence.name, moge.licence.name);
  assert.equal(depthLicence.commercial, 'no');
  assert.equal(depthLicence.needsAcceptance, true);
  assert.equal(depthLicence.forbids, moge.licence.forbids);
  assert.equal(entry.fileLicences[CONTROL_LORA].spdx, 'Apache-2.0');
  assert.equal(entry.fileLicences[CONTROL_LORA].commercial, 'yes');
});

test('CI-D2: image-control is an image need and the stack still rejects an unknown need', () => {
  assert.deepEqual(lib.NEEDS_BY_MODALITY.image, ['image', 'image-edit', 'image-control']);
  assert.ok(lib.NEEDS.includes('image-control'));
  assert.deepEqual(errorsFor(e => { e.tasks = ['image-control']; }), []);
  expectBad(e => { e.tasks = ['unknown-image-need']; }, /not an image need/);
});

test('CI-D3: at most one fp16 or bf16 depth model belongs in a staged ComfyUI image package', () => {
  const depth = precision => fixtureFile(MAIN, INT8, 'depth_model', precision, 2);
  for (const precision of ['fp16', 'bf16']) {
    assert.deepEqual(errorsFor(e => e.packages[0].files.push(depth(precision))), []);
  }
  expectBad(e => e.packages[0].files.push(depth('fp16'), depth('bf16')), /at most one depth_model/);
  for (const precision of ['fp32', 'int8', 'int8_convrot']) {
    expectBad(e => e.packages[0].files.push(depth(precision)), /depth_model.*fp16 or bf16/);
  }
  expectBad(e => e.packages[0].files.push(depth('fp16')), /depth_model.*comfy-stage/, Z);
  for (const option of ['B', 'C', 'D']) {
    const stack = readJson(IMAGE);
    stack.entries.find(e => e.option === option).packages = [{ files: [depth('fp16')] }];
    assert.match(lib.validateStack(stack).join('\n'), /depth_model.*comfy-stage/, option);
  }
});

test('CI-D4: depth loads separately and counts toward the card, system memory and disk budgets', () => {
  const entry = controlEntry(readJson(IMAGE));
  const pkg = entry.packages[0];
  const machine = machineFor('nvidia-16');
  assert.deepEqual(fitModule().comfyImageStages(pkg), {
    textEncoderBytes: 9748121532, diffusionBytes: 5413698958 + 313063368, vaeBytes: 249521340,
    depthModelBytes: 2501605198, largestBytes: 9748121532,
  });
  const fit = comfyFit(machine, entry);
  assert.equal(fit.verdict, 'fits');
  assert.equal(lib.round2(fit.needGiB), 12.35);
  assert.equal(fit.downloadBytes, 18226010396);
  assert.equal(comfyFit({ ...machine, memoryGiB: 22 }, entry).reason, 'system memory');
  assert.equal(comfyFit({ ...machine, freeDiskGiB: 20 }, entry).reason, 'disk');
  for (const name of ['nvidia-12', 'nvidia-8']) assert.equal(comfyFit(machineFor(name), entry).reason, 'memory');
  // Make depth the largest stage so dropping it from the maximum cannot pass on the shipped encoder alone.
  pkg.files.find(f => f.slot === 'depth_model').bytes = 13 * GIB;
  assert.equal(comfyFit(machine, entry).reason, 'memory');
});

test('CI-D5: a control-only personal request offers the sole route with Best at and the MoGe acceptance step', () => {
  const stack = readJson(IMAGE);
  const entry = controlEntry(stack);
  const r = cardFor(stack, ['image-control'], 'nvidia-16', 'personal');
  assert.deepEqual(r.routeAlone, [{ route: CONTROL_ROUTE, label: entry.alternative, entry: CONTROL }]);
  assert.deepEqual(r.needs, ['image-control']);
  const card = r.options[0];
  assert.equal(card.available, true);
  assert.deepEqual(card.picks.map(p => p.entry), [CONTROL]);
  assert.ok(card.description.includes("images that follow a reference image's colour regions and depth"));
  assert.ok(card.description.includes('Best at: ' + entry.bestAt));
  const l = entry.fileLicences[CONTROL_DEPTH];
  const acceptance = cardStep(l.name, l.url, l.forbids);
  assert.ok(card.description.includes(acceptance));
  assert.ok(card.description.indexOf(acceptance) < card.description.indexOf('licence heads-up'));
  for (const needs of [['image'], ['image-edit']]) {
    const other = cardFor(stack, needs, 'nvidia-16', 'personal');
    assert.ok(!JSON.stringify(other).includes(CONTROL));
  }
});

test('CI-D6: control needs installed ComfyUI at the floor, NVIDIA and personal use', () => {
  const stack = readJson(IMAGE);
  controlEntry(stack);
  for (const [sheetName, comfyui, use] of [
    ['nvidia-16', { status: 'not found', via: null, version: null }, 'personal'],
    ['nvidia-16', { ...FOUND, version: '0.47.0' }, 'personal'],
    ['nvidia-16', { ...FOUND, version: null }, 'personal'],
    ['apple-silicon-64', FOUND, 'personal'], ['nvidia-16', FOUND, 'company'],
  ]) {
    const sheet = { ...readJson(sheetPath(sheetName)), comfyui };
    const r = buildOptions({ sheet, stack, needs: ['image-control'], use });
    assert.equal(r.routeAlone, undefined);
    assert.deepEqual(r.options[0].picks, []);
    if (use === 'company') assert.match(r.options[0].description, /licence does not allow company use/);
  }
});

test('CI-D7: fetch requires the MoGe licence and personal use, then plans exactly the five pinned files', async t => {
  const stack = withoutListings(readJson(IMAGE));
  const entry = controlEntry(stack);
  const cwd = useDir(t);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  const sheetFile = writeJson(cwd, 'sheet.json', { ...readJson(sheetPath('nvidia-16')), comfyui: FOUND });
  const { deps, calls } = makeDeps(cwd);
  const licences = lib.entryLicences(entry).map(x => x.licence.name);
  const fetchWith = (use, names) => {
    writeJson(cwd, 'proj/media/project.json', { triage: { use, image: {
      pick: 'A', answeredBy: 'user', needs: ['image-control'], route: CONTROL_ROUTE,
      licenceAccepted: names.map(licence => ({ entry: CONTROL, licence, on: '2026-12-12' })),
    } } });
    return fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--entry', CONTROL, '--sheet', sheetFile, '--dry-run'], deps);
  };
  const missing = await fetchWith('personal', licences.filter(name => name !== 'CC BY-NC-SA 4.0'));
  assert.equal(missing.code, 2);
  assert.ok(missing.err.includes(CONTROL_DEPTH));
  assert.match(missing.err, /has not been accepted/);
  const company = await fetchWith('company', licences);
  assert.equal(company.code, 2);
  assert.match(company.err, /company/);
  const ready = await fetchWith('personal', licences);
  assert.equal(ready.code, 0, ready.err);
  const lines = ready.out.split('\n').filter(line => line.startsWith('- ' + CONTROL + ':'));
  assert.equal(lines.length, 5);
  for (const file of entry.packages[0].files) assert.ok(lines.some(line => line.includes(file.path)));
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});

test('CI-D8: a mixed request keeps the required control route recordable alongside the default image pick', () => {
  const stack = readJson(IMAGE);
  for (const needs of [['image', 'image-control'], ['image-control', 'image']]) {
    const r = cardFor(stack, needs, 'nvidia-16', 'personal');
    assert.equal(r.routeAlone[0].route, CONTROL_ROUTE);
    assert.deepEqual(r.options[0].picks.map(p => p.need), needs);
    assert.equal(r.options[0].picks.find(p => p.need === 'image-control').entry, CONTROL);
    assert.equal(r.askRoute, undefined, 'a different route for image would leave control without its required record');
  }
});

test('CI-D9: MOSS-Image Color & Depth Control carries its dated 16 GB NVIDIA pilot, the byte check and the LoRA dtype', () => {
  const entry = readJson(IMAGE).entries.find(e => e.id === 'image.a.moss-image-control.comfy');
  assert.deepEqual(entry.pilots.map(p => [p.machineClass, p.on]), [['nvidia-16gb', '2026-12-12']]);
  assert.ok(entry.pilots.every(p => lib.validPilot(p, 'nvidia-16gb')));
  assert.match(entry.pilots[0].evidence, /depth only/);
  assert.equal(entry.speed.evidence, 'pilot');
  assert.match(entry.evidence.status, /sizes and SHA-256 equal the pins/);
  assert.match(entry.evidence.status, /control LoRA BF16/);
});
