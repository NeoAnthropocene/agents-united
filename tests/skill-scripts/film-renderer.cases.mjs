import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as native from '../../registry/skills/native-motion-production/scripts/render-native.mjs';
import * as remotion from '../../registry/skills/remotion-production/scripts/project.mjs';
import { diagnose } from '../../registry/skills/remotion-production/scripts/diagnose.mjs';
import { selectTechnique } from '../../registry/skills/motion-design-direction/scripts/techniques.mjs';
import { main as projectCommand } from '../../registry/skills/workflow-agency-motion-production/scripts/project.mjs';
import { defaultPreferences, validateMediaRequest, validatePreferences } from '../../registry/skills/audiovisual-review/scripts/review.mjs';

const read = file => readFileSync(new URL('../../registry/' + file, import.meta.url), 'utf8');
const preferences = defaultPreferences('hyperframes', 'local', false, 0);

test('both leads give the same job and licence guidance before timing', () => {
  // The Claude lead holds this text in a file it opens first (ADR 0113). Only that file's own headings are taken out before the comparison.
  const rules = ['agents/orchestrator-digital-agency.md', 'skills/workflow-agency-motion-production/references/lead-production.md'].map(file =>
    read(file).replace(/\r\n/g, '\n').replace(/^## .*\n\n/gm, '').split('Present each request as')[1].split('Offer **local, API or hybrid**')[0]);
  assert.match(read('hosts/claude/agents/orchestrator-digital-agency.md'),
    /\*\*When a job has film, motion or sound, read `lead-production\.md` before you propose a treatment or ask about a renderer\*\*: `\.claude\/skills\/workflow-agency-motion-production\/references\/lead-production\.md`/);
  assert.equal(rules[0], rules[1]);
  const rule = rules[0];
  assert.match(rule, /simple and short.*one or two scenes.*15 seconds.*Native Claude motion graphics.*no question/is);
  assert.match(rule, /longer or complex.*one question before.*timing/is);
  assert.match(rule, /HyperFrames.*Apache-2\.0.*free for every company.*GSAP.*no-charge/is);
  assert.match(rule, /Remotion.*React.*free for individuals, non-profits and companies with up to three employees.*paid licence/is);
  assert.match(rule, /keep.*user already chose/i);
  assert.match(rule, /install nothing before.*yes/i);
  assert.match(rule, /Recommend HyperFrames\. Recommend Remotion only when the project already uses it or the user asks for it/);
  assert.doesNotMatch(rule, /clearly eligible/i);
  assert.match(rule, /people or animals.*walk.*before.*timing.*stiff.*without walking figures.*footage/is);
  assert.match(rule, /nobody can be asked.*Native.*report/i);
});

for (const file of ['agents/subagent-motion-designer.md', 'hosts/claude/agents/agency-motion-designer.md']) {
  test(file + ' asks the lead once and uses the existing outside Skill route', () => {
    const role = read(file);
    assert.match(role, /Before timing.*15 seconds.*long or complex.*Native.*no renderer.*lead once.*wait.*never switch alone/i);
    assert.match(role, /HyperFrames.*Media Request.*creative-tech-triage.*option C/i);
    assert.match(role, /For Remotion, Chris must read.*remotion-setup\.md/);
    assert.doesNotMatch(role, /external-skill-catalog|recommended starting point/);
  });
}

async function emptyProject(t) {
  const project = await mkdtemp(join(tmpdir(), 'film-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  return project;
}

test('project init and status keep HyperFrames and reject unknown renderers', async t => {
  const project = await emptyProject(t);
  const init = renderer => projectCommand(['init', '--project', project, '--renderer', renderer,
    '--audio', 'local', '--generated-footage', 'no', '--budget-usd', '0']);
  assert.equal((await init('invented')).errors[0].code, 'preferences.renderer');
  assert.equal((await init('hyperframes')).ok, true);
  assert.equal((await init('native')).errors[0].code, 'project.exists');
  assert.deepEqual((await projectCommand(['status', '--project', project])).preferences, preferences);
  assert.match((await projectCommand(['--help'])).help, /hyperframes/);
});

test('the answers of the triage and the film choices live in one project.json, whichever comes first', async t => {
  const triage = { regionEuUkKr: 'no', regionUs: 'no', regionAnswer: { answeredBy: 'user', on: '2026-12-24', licence: 'X' } };
  const args = project => ['init', '--project', project, '--renderer', 'hyperframes', '--audio', 'local', '--generated-footage', 'no', '--budget-usd', '0'];
  const saved = async (project, value) => { await mkdir(join(project, 'media'), { recursive: true }); await writeFile(join(project, 'media/project.json'), value); };
  const first = await emptyProject(t);
  await saved(first, JSON.stringify({ triage }));
  assert.equal((await projectCommand(args(first))).ok, true);
  assert.deepEqual(JSON.parse(await readFile(join(first, 'media/project.json'), 'utf8')), { ...preferences, triage });
  assert.equal((await projectCommand(['status', '--project', first])).ok, true);
  assert.equal((await projectCommand(args(first))).errors[0].code, 'project.exists');
  for (const other of [JSON.stringify({ triage, note: 'mine' }), JSON.stringify({ triage: 'no' }), '{ "triage": {', '[]']) {
    const project = await emptyProject(t);
    await saved(project, other);
    assert.equal((await projectCommand(args(project))).errors[0].code, 'project.exists', other);
    assert.equal(await readFile(join(project, 'media/project.json'), 'utf8'), other);
  }
});

async function film(t) {
  const project = await emptyProject(t);
  await mkdir(join(project, 'media'));
  await writeFile(join(project, 'media/project.json'), JSON.stringify(preferences));
  return project;
}

test('Native stops before planning, scaffolding or rendering a HyperFrames project without timing', async t => {
  const project = await film(t);
  for (const check of [native.scaffold, native.render, native.inspectProject]) {
    await assert.rejects(check(project), /HyperFrames.*not checked.*Native/i);
  }
  assert.equal(existsSync(join(project, 'media/native')), false);
});

test('Remotion stops before asking for a HyperFrames film’s Remotion licence', async t => {
  const project = await film(t);
  assert.throws(() => remotion.preflight(preferences), /HyperFrames.*not checked.*Remotion/i);
  await assert.rejects(remotion.inspectProject(project), /HyperFrames.*not checked.*Remotion/i);
});

test('Remotion diagnostics report HyperFrames as not checked before any probes or release lookup', async t => {
  const project = await film(t);
  const probes = [];
  const report = await diagnose({ project, checkRelease: true }, {
    resolveFfmpeg: () => probes.push('ffmpeg'),
    probe: () => probes.push('system'),
    fetchLatestVersions: () => probes.push('release'),
  });
  assert.deepEqual(probes, []);
  assert.equal(report.productionReady, false);
  assert.match(report.checks.renderer.message, /HyperFrames.*not checked.*Remotion/i);
});

test('HyperFrames keeps the prompt card without borrowing another renderer’s mapping', () => {
  const choice = selectTechnique('character-reaction', 'hyperframes');
  assert.equal(choice.renderer, 'hyperframes');
  assert.equal(choice.card.id, 'character-reaction');
  assert.match(choice.mapping, /HyperFrames.*not checked/i);
  assert.throws(() => selectTechnique('character-reaction', 'invented'), /renderer/);
});

test('the film Skills name all three renderers and keep their defaults', () => {
  const workflow = read('skills/workflow-agency-motion-production/SKILL.md');
  assert.match(workflow, /up to about 15 seconds uses Native.*ask once before timing: HyperFrames, Remotion or Native/);
  assert.match(workflow, /1920x1080\/60fps H264\/AAC.*-16 LUFS/);
  assert.match(read('skills/motion-design-direction/SKILL.md'), /Native, HyperFrames or Remotion/);
});

test('the project contract, shot guide and choice cards cover all three routes', () => {
  const contract = read('skills/workflow-agency-motion-production/references/project-contract.md');
  assert.equal(contract.match(/native\|hyperframes\|remotion\|fframes/g)?.length, 2);
  assert.match(read('skills/video-generation/references/shot-production.md'), /native\|hyperframes\|remotion\|fframes/);
  for (const file of ['motion-design-direction/references/direction.md', 'external-skill-catalog/references/hyperframes.md',
    'workflow-agency-motion-production/references/production-gates.md']) {
    const text = read('skills/' + file);
    for (const term of ['Native', 'HyperFrames', 'Remotion', '15 seconds', 'licence']) assert.ok(text.includes(term), file + ': ' + term);
  }
  assert.match(read('skills/remotion-production/references/preflight.md'), /5-0-changes.*2026-12-17.*contractors, freelancers and founders.*four or more.*Company License.*4\.0/i);
});

test('media requests and project preferences agree on the four film renderers', () => {
  const request = JSON.parse(read('skills/workflow-agency-motion-production/assets/media-request.example.json'));
  for (const renderer of ['native', 'hyperframes', 'remotion', 'fframes']) {
    request.proposedRoute.renderer = renderer;
    assert.deepEqual(validateMediaRequest(request), []);
    assert.deepEqual(validatePreferences({ ...preferences, renderer }), []);
  }
  request.proposedRoute.renderer = 'invented';
  assert.match(validateMediaRequest(request)[0].message, /hyperframes/);
  assert.match(validatePreferences({ ...preferences, renderer: 'invented' })[0].message, /hyperframes/);
  request.proposedRoute.renderer = null;
  assert.equal(validateMediaRequest(request)[0].code, 'request.route');
  request.format = 'wav';
  assert.deepEqual(validateMediaRequest(request), []);
});

test('an fframes choice is kept by the project file and refused by the other renderers\u2019 helpers', async t => {
  const chosen = defaultPreferences('fframes', 'local', false, 0);
  assert.deepEqual(validatePreferences(chosen), []);
  assert.throws(() => remotion.preflight(chosen, {}), /fframes project not checked by the Remotion helper/);
  assert.match(selectTechnique('character-reaction', 'fframes').mapping, /fframes.*not checked/i);
  const project = await emptyProject(t);
  await mkdir(join(project, 'media'), { recursive: true });
  await writeFile(join(project, 'media/project.json'), JSON.stringify(chosen));
  const report = await diagnose({ project, checkRelease: true }, {
    resolveFfmpeg: () => assert.fail('probed'), probe: () => assert.fail('probed'), fetchLatestVersions: () => assert.fail('probed'),
  });
  assert.match(report.checks.renderer.message, /fframes.*not checked.*Remotion/i);
});
