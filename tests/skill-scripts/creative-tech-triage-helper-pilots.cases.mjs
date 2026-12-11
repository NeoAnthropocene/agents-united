// Plan 053, ComfyUI-lane pilot of 2026-12-11: a helper may carry pilot records with the same shape and the same check as an
// entry's (`validPilot`, shared from lib.mjs); the stack page shows them on the helper's bullet; no pick and no lookup line
// changes on any fixture sheet. Fixture sheets, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { readJson, sheetPath } from '../fixtures/creative-tech-triage/helpers.mjs';

const IMAGE = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/image.json', import.meta.url));
const SHEETS = fileURLToPath(new URL('../fixtures/creative-tech-triage/sheets/', import.meta.url));
const PILOTED = ['image.helper.birefnet-v2-dis5k', 'image.helper.birefnet-v2-lite-dis5k', 'image.helper.birefnet-v1', 'image.helper.wevisone-vl-2b-int8'];
const NOT_PILOTED = ['image.helper.birefnet-v2-hrsod', 'image.helper.birefnet-v2-cod', 'image.helper.wevisone-vl-4b-int8'];
const GOOD = { machineClass: 'nvidia-16gb', on: '2026-12-11', evidence: 'one machine' };

const withoutPilots = stack => { for (const h of stack.helpers) delete h.pilots; return stack; };
const helperById = (stack, id) => stack.helpers.find(h => h.id === id);

test('HP1. validPilot is one shared rule: lib exports it, and it accepts and refuses for entries exactly as before', () => {
  assert.equal(typeof lib.validPilot, 'function');
  assert.equal(lib.validPilot(GOOD, 'nvidia-16gb'), true);
  assert.equal(lib.validPilot({ ...GOOD, evidence: ['a', 'b'] }, 'nvidia-16gb'), true);
  assert.equal(lib.validPilot(GOOD, 'nvidia-24gb'), false, 'another class');
  assert.equal(lib.validPilot({ ...GOOD, on: '2026-13-40' }, 'nvidia-16gb'), false, 'a bad date');
  assert.equal(lib.validPilot({ ...GOOD, evidence: '' }, 'nvidia-16gb'), false, 'empty evidence');
  assert.equal(lib.validPilot({ ...GOOD, evidence: [] }, 'nvidia-16gb'), false, 'an empty evidence list');
  assert.equal(lib.validPilot(null, 'nvidia-16gb'), false);
  const source = fs.readFileSync(fileURLToPath(new URL('../../registry/skills/creative-tech-triage/scripts/triage.mjs', import.meta.url)), 'utf8');
  assert.doesNotMatch(source, /function validPilot\(|validPilot\s*=/, 'triage.mjs keeps no second copy of the rule');
  assert.match(source, /^\s*validPilot,$/m, 'triage.mjs imports the rule from lib.mjs');
  // The entry side (a pilot on the machine class reads "verified" on the card) is pinned by creative-tech-triage-comfy-h3 P1.
});

test('HP2. validateStack refuses a malformed helper pilot and accepts a well-formed one', () => {
  const ok = readJson(IMAGE);
  helperById(ok, PILOTED[0]).pilots = [GOOD];
  assert.deepEqual(lib.validateStack(ok), []);
  const bad = [
    'not a list',
    [{ ...GOOD, on: 'yesterday' }],
    [{ ...GOOD, evidence: '' }],
    [{ ...GOOD, evidence: [] }],
    [{ on: '2026-12-11', evidence: 'no class' }],
    [{ ...GOOD, machineClass: '' }],
    [null],
  ];
  for (const pilots of bad) {
    const stack = readJson(IMAGE);
    helperById(stack, PILOTED[0]).pilots = pilots;
    const errors = lib.validateStack(stack);
    assert.ok(errors.some(e => /pilots/.test(e)), `refused: ${JSON.stringify(pilots)} -> ${JSON.stringify(errors)}`);
  }
});

test('HP3. the shipped image stack records the 2026-12-11 nvidia-16gb pilot on the four helpers that ran, and on no other', () => {
  const stack = readJson(IMAGE);
  assert.deepEqual(lib.validateStack(stack), []);
  for (const id of PILOTED) {
    const pilots = helperById(stack, id).pilots;
    assert.equal(pilots?.length, 1, id);
    assert.ok(lib.validPilot(pilots[0], 'nvidia-16gb'), id);
    assert.equal(pilots[0].on, '2026-12-11', id);
    const text = [pilots[0].evidence].flat().join(' ');
    for (const limit of ['0.48.2', '18 custom node packs', 'sage attention', 'latest frontend', 'shared', 'whole-card', 'one machine']) {
      assert.ok(text.includes(limit), `${id}: the evidence names "${limit}"`);
    }
  }
  for (const id of NOT_PILOTED) assert.equal(helperById(stack, id).pilots, undefined, id);
  assert.deepEqual(stack.helpers.filter(h => h.pilots !== undefined).map(h => h.id), PILOTED, 'no other helper has a pilot');
});

test('HP4. the stack page shows the pilot on the helper bullet, and a bullet without one is unchanged', () => {
  const stack = readJson(IMAGE);
  const page = triage.renderStackPage(stack);
  const bare = triage.renderStackPage(withoutPilots(readJson(IMAGE)));
  assert.equal(page.replaceAll(' Pilots: nvidia-16gb (2026-12-11).', ''), bare, 'only the pilot fragments differ');
  for (const id of PILOTED) {
    const line = page.split('\n').find(l => l.startsWith(`- **${helperById(stack, id).label}**`));
    assert.ok(line.includes(' Pilots: nvidia-16gb (2026-12-11). Files: '), id);
  }
  assert.equal(fs.readFileSync(IMAGE.replace(/\.json$/, '.md'), 'utf8').replace(/\r\n/g, '\n'), page, 'the generated page is current');
});

test('HP5. no pick and no lookup line changes on any fixture sheet, ComfyUI state or install choice', () => {
  const shipped = readJson(IMAGE);
  const bare = withoutPilots(readJson(IMAGE));
  const states = [
    null,
    { status: 'not found', via: null, version: null },
    { status: 'found', via: 'folder', version: '0.48.2' },
    { status: 'found', via: 'folder', version: '0.47.0' },
    { status: 'found', via: 'desktop app', version: null },
  ];
  let compared = 0;
  for (const file of fs.readdirSync(SHEETS).filter(f => f.endsWith('.json'))) {
    for (const comfyui of states) {
      for (const allow of [false, true]) {
        const sheet = readJson(sheetPath(file.replace(/\.json$/, '')));
        if (comfyui) sheet.comfyui = comfyui;
        const a = triage.renderHelperPicks(shipped.helpers, sheet, allow, shipped.runtimes);
        const b = triage.renderHelperPicks(bare.helpers, sheet, allow, bare.runtimes);
        assert.deepEqual(a, b, `${file} ${JSON.stringify(comfyui)} allow=${allow}`);
        compared += 1;
      }
    }
  }
  assert.ok(compared >= 100, `compared ${compared} cases`);
});

test('HP6. on the piloted class with ComfyUI found, the lookup lines keep "(fit heuristic, unverified)" (an open point for the maintainer, not built)', () => {
  const stack = readJson(IMAGE);
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.48.2' };
  const lines = triage.renderHelperPicks(stack.helpers, sheet, false, stack.runtimes);
  const background = lines.find(l => l.startsWith('Background removal:'));
  const named = lines.find(l => l.startsWith('To cut out only what the user names:'));
  assert.match(background, /^Background removal: BiRefNet v1 with ComfyUI \(fit heuristic, unverified\)/);
  assert.match(named, /^To cut out only what the user names: WeVisOne-VL 2B INT8 with ComfyUI \(fit heuristic, unverified\)/);
  assert.ok(!lines.join('\n').includes('Pilots:'), 'the lookup prints no pilot text');
});
