// Plan 053: the 3D designer learns its routes from the workflow Skill `workflow-agency-3d-production`, not from the triage
// guides. Every 3D need that option A covers in the shipped stack must reach the designer there: named in the route section with
// its engine and guide, and in the eval that asks what the triage can do for 3D. Fails when a stack gains an option A need that the
// designer's Skill does not name. Text only, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { NEEDS_BY_MODALITY } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { readJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const ROOT = new URL('../../registry/skills/', import.meta.url);
const read = rel => fs.readFileSync(new URL(rel, ROOT), 'utf8').replace(/\r\n/g, '\n');
const stack = readJson(new URL('creative-tech-triage/references/stacks/3d.json', ROOT));
const skill = read('workflow-agency-3d-production/SKILL.md');
const routes = skill.slice(skill.indexOf('## Phase 1: Consultation'), skill.indexOf('## Phase 2: Production'));
const evals = JSON.parse(read('workflow-agency-3d-production/evals/evals.json')).evals;
const optionANeeds = [...new Set(stack.entries.filter(e => e.option === 'A' && e.status !== 'held').flatMap(e => e.tasks))];
const ENGINES = {
  '3d-realistic': /TRELLIS\.2 on trellis\.cpp/,
  '3d-from-views': /Pixal3D/,
  '3d-refine': /Direct3D-V3/,
  '3d-texture': /UltraTex/,
};
const GUIDES = { '3d-from-views': '3d-refine.md', '3d-refine': '3d-refine.md', '3d-texture': '3d-texture.md' };

test('the option A needs of the shipped 3D stack are the ones this file knows', () => {
  assert.deepEqual(optionANeeds.sort(), Object.keys(ENGINES).sort());
  for (const need of optionANeeds) assert.ok(NEEDS_BY_MODALITY['3d'].includes(need), need);
});

for (const need of Object.keys(ENGINES)) {
  test(`the 3D designer's route section names ${need} with its engine${GUIDES[need] ? ' and guide' : ''}`, () => {
    assert.ok(routes.includes(`\`${need}\``), `${need} is named`);
    assert.match(routes, ENGINES[need]);
    if (GUIDES[need]) assert.ok(routes.includes(`creative-tech-triage/references/${GUIDES[need]}`), GUIDES[need]);
  });
}

test('the route section says how the ComfyUI routes are set up, in which order, and which one is personal only', () => {
  assert.match(routes, /ComfyUI routes are set up by `fetch-stack` alone/);
  assert.match(routes, /`3d-from-views`, then `3d-refine`, then `3d-texture`/);
  assert.match(routes, /UltraTex is non-commercial: personal projects only/);
  assert.match(routes, /ready pictures of the other sides/);
  assert.doesNotMatch(routes, /option A \(trellis\.cpp\) covers only/, 'the old trellis-only sentence is gone');
});

test('the eval that asks what the triage does for 3D names every option A need', () => {
  const ev = evals.find(e => /what creative-tech-triage can do for 3D/.test(e.prompt));
  assert.ok(ev, 'the 3D triage eval exists');
  for (const need of optionANeeds) assert.ok(ev.expected_output.includes(need), need);
  assert.doesNotMatch(ev.expected_output, /only a realistic model from a photo gets route A/);
});

test('the triage table names both option A engines for 3d-realistic', () => {
  assert.match(read('creative-tech-triage/references/3d.md'),
    /\| `3d-realistic` \| realistic 3D models from a photo \| A \(TRELLIS\.2 on trellis\.cpp, or TripoSG in the Python tier\) only \|/);
});

test('the route section says which 3D routes a pilot ran, from the stack, and which have none', () => {
  const SHORT = { triposr: 'TripoSR', triposg: 'TripoSG', 'triposg-nocompile': 'TripoSG', 'pixal3d-multiview.comfy': 'Pixal3D',
    'direct3d-v3.comfy': 'Direct3D-V3', 'direct3d-v3-1.comfy': 'Direct3D-V3', 'ultratex.comfy': 'UltraTex', trellis2: 'TRELLIS.2' };
  const piloted = stack.entries.filter(e => Array.isArray(e.pilots) && e.pilots.length > 0);
  assert.ok(piloted.length > 0, 'the stack records pilots');
  for (const e of piloted) {
    const name = SHORT[e.id.replace(/^3d\.a\./, '')];
    assert.ok(name, `a short name for ${e.id}`);
    assert.ok(routes.includes(name), `${name} is named`);
    for (const p of e.pilots) assert.equal(p.machineClass, 'nvidia-16gb', `${e.id}: the route section speaks of one 16 GB NVIDIA class only`);
  }
  assert.match(routes, /piloted on one machine with a 16 GB NVIDIA card on Windows 11/);
  assert.match(routes, /TRELLIS\.2 on trellis\.cpp and routes C and D have no pilot/);
  assert.match(routes, /every entry is still a candidate/);
  assert.doesNotMatch(routes, /every route remains unverified live/);
});
