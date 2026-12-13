import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAllowedPrecision, validateStack } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { buildOptions, NEED_NAMES, renderStackPage } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { fitTable } from '../../registry/skills/creative-tech-triage/scripts/hf-fit.mjs';
import { runCli as fetchStack } from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { GiB, makeDeps, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const shipped = name => readJson(new URL(`../../registry/skills/creative-tech-triage/references/stacks/${name}.json`, import.meta.url));
const found = { status: 'found', via: 'folder', version: '0.48.0' };
const absent = { status: 'not found', via: null, version: null };
const sheet = (name, comfyui = found) => ({ ...readJson(sheetPath(name)), comfyui });
const pin = '1'.repeat(40);
const digest = '2'.repeat(64);
const maker = 'Comfy-Org/fixture-sound';
const template = 'templates/fixture_sound.json';
const readOn = '2026-12-12';
const licence = { name: 'Fixture terms', url: 'https://example.invalid/terms', commercial: 'yes' };

function entry(id, tasks, stages) {
  const files = stages.map(([slot, size], i) => ({
    slot, path: `${id}/${slot}-${i}.safetensors`, repo: maker, revision: pin,
    bytes: size * GiB, sha256: digest, precision: 'int8', gated: false,
  }));
  return {
    id, label: id, option: 'A', tasks, runtime: 'comfyui', fit: 'comfy-stage', status: 'candidate',
    maker, licence: { ...licence }, bestAt: 'Fixture sound generation', minComfyui: '>=0.48.0',
    minComfyuiReason: 'Fixture audio nodes', packages: [{ id: 'int8', precision: 'int8', files }],
    evidence: { status: 'fixture listing', source: 'https://example.invalid/listing', readOn },
    workflow: {
      repo: 'Comfy-Org/workflow_templates', revision: pin, templates: [template], sha256: { [template]: digest },
      configuration: 'Fixture audio workflow', customNodes: [], licence: 'MIT', source: 'https://example.invalid/workflow', readOn,
    },
  };
}

function fixture() {
  const stack = shipped('sound');
  stack.entries = stack.entries.filter(e => e.runtime !== 'comfyui');
  stack.runtimes = [stack.runtimes.find(r => r.id === 'audio-cpp'), shipped('image').runtimes.find(r => r.id === 'comfyui')];
  stack.routeOrder = [
    { runtime: 'comfyui', when: 'comfyui-found' },
    { runtime: 'audio-cpp', alternativeLabels: { music: 'Use audio.cpp' } },
  ];
  const split = entry('split', ['music'], [['diffusion_model', 3], ['text_encoder', 9], ['vae', 1]]);
  const checkpoint = entry('checkpoint', ['sfx'], [['checkpoint', 6], ['text_encoder', 3], ['text_encoder', 5]]);
  const cover = entry('cover', ['music-cover'], [['checkpoint', 3], ['audio_encoder', 5]]);
  Object.assign(cover, { alternative: 'Cover an existing song', offerAlone: true, route: 'cover-route',
    pilots: [{ machineClass: 'nvidia-8gb', on: readOn, evidence: 'Fixture pilot' }], speed: { cpu: 'not measured', gpu: 'fixture timing', evidence: 'pilot' } });
  cover.fileLicences = { [cover.packages[0].files[1].path]: {
    ...licence, name: 'Encoder terms', needsAcceptance: true, acceptanceScope: 'cover', forbids: 'resale',
  } };
  stack.entries.push(split, checkpoint, cover);
  return { stack, split, checkpoint, cover };
}

test('sound accepts split, checkpoint with two encoders, and cover packages', () => {
  assert.deepEqual(validateStack(fixture().stack), []);
  assert.match(NEED_NAMES['music-cover'], /your own.*public.domain/i);
});

test('a sound VAE can use fp32 while the text encoder keeps the sound precision ladder', () => {
  const { stack, split } = fixture();
  split.packages[0].files.find(f => f.slot === 'vae').precision = 'fp32';
  assert.deepEqual(validateStack(stack), []);
  split.packages[0].files.find(f => f.slot === 'text_encoder').precision = 'fp32';
  assert.match(validateStack(stack).join('\n'), /text_encoder.*precision/);
});

test('only a sound checkpoint may be fp32, ranked last, and the fetch takes it only without a smaller package', () => {
  const { stack, checkpoint, split } = fixture();
  const pkg = checkpoint.packages[0];
  pkg.precision = 'fp32';
  pkg.files.find(f => f.slot === 'checkpoint').precision = 'fp32';
  assert.deepEqual(validateStack(stack), []);
  assert.equal(isAllowedPrecision(checkpoint, pkg), true);
  checkpoint.packages.unshift({ id: 'smaller', precision: 'bf16', files: pkg.files.map(f => ({ ...f, path: f.path.replace('.safetensors', '-bf16.safetensors'), precision: 'bf16' })) });
  assert.deepEqual(validateStack(stack), []);
  assert.equal(isAllowedPrecision(checkpoint, pkg), false);
  checkpoint.packages.reverse();
  assert.match(validateStack(stack).join('\n'), /packages must be ordered .* then fp32/);
  checkpoint.packages.reverse();
  pkg.files.find(f => f.slot === 'text_encoder').precision = 'fp32';
  assert.match(validateStack(stack).join('\n'), /text_encoder.*precision/);
  const splitPkg = split.packages[0];
  splitPkg.precision = 'fp32';
  splitPkg.files.find(f => f.slot === 'diffusion_model').precision = 'fp32';
  assert.match(validateStack(stack).join('\n'), /fp32 is allowed only on a sound checkpoint|precision must be one of/);
});

const realStack = shipped('sound');
const installed = { ...found, version: '0.48.2' };
const minimax = 'sound.a.minimax-music-3.comfy';
const yue = 'sound.a.yue2-3b.comfy';
const yueCover = 'sound.a.yue2-3b-cover.comfy';
const sa3 = 'sound.a.stable-audio-3-medium.comfy';
function realOptions(needs, use = 'personal', device = 'nvidia-16', state = installed) {
  return buildOptions({ sheet: sheet(device, state), stack: realStack, needs, use });
}

test('the shipped sound stack offers MiniMax first for vocals and names its acceptance', () => {
  assert.deepEqual(validateStack(realStack), []);
  const result = realOptions(['music-vocals']);
  const card = result.options[0];
  assert.equal(card.picks[0].entry, minimax);
  assert.match(card.description, /show the user the MiniMax-Music3 Community License first/);
  assert.equal(realOptions(['music-vocals'], 'company').options[0].picks[0].entry, minimax);
  assert.ok(result.askRoute.options.some(o => o.label.includes('YuE2')));
  assert.ok(result.askRoute.options.some(o => o.label.includes('audio.cpp')));
});

test('only YuE2 covers personal recordings and its helper is exclusive to that route', () => {
  const result = realOptions(['music-cover']);
  assert.deepEqual(result.options[0].picks.map(p => p.entry), [yueCover]);
  assert.equal(result.askRoute, undefined);
  const song = realStack.entries.find(e => e.id === yue);
  const cover = realStack.entries.find(e => e.id === yueCover);
  assert.deepEqual(song.tasks, ['music', 'music-vocals']);
  assert.deepEqual(cover.tasks, ['music-cover']);
  assert.deepEqual(song.packages[0].files.map(f => f.slot), ['checkpoint']);
  assert.deepEqual(cover.packages[0].files.map(f => f.slot), ['checkpoint', 'audio_encoder']);
  assert.deepEqual(cover.packages[0].files[0], song.packages[0].files[0]);
  for (const scope of ['YuE2-3B', 'SheetSage2']) {
    assert.ok(result.options[0].description.includes(`show the user the CC-BY-NC-4.0 (${scope}) first`));
  }
  const company = realOptions(['music-cover'], 'company');
  assert.deepEqual(company.options[0].picks, []);
  assert.match(company.options[0].description, /licence does not allow company use/);
});

test('without ComfyUI the shipped stack uses audio.cpp, and 8 GB excludes MiniMax', () => {
  const missing = realOptions(['music', 'music-vocals'], 'personal', 'nvidia-16', absent);
  assert.deepEqual(missing.options[0].picks.map(p => realStack.entries.find(e => e.id === p.entry).runtime), ['audio-cpp', 'audio-cpp']);
  assert.equal(missing.askRoute, undefined);
  assert.deepEqual(realOptions(['music-cover'], 'personal', 'nvidia-16', absent).options[0].picks, []);
  const small = realOptions(['music-vocals'], 'personal', 'nvidia-8');
  assert.ok(!small.options[0].picks.some(p => p.entry === minimax));
  assert.ok(small.askRoute.options.some(o => o.label.includes('YuE2')));
  const row = fitTable(sheet('nvidia-8', installed), realStack).entries.find(e => e.id === minimax);
  assert.equal(row.packages[0].verdict, 'no-fit');
});

test('Stable Audio 3 Medium leads sound effects with its licence, keeps audio.cpp as a fallback and needs more than 8 GB', () => {
  const company = realOptions(['sfx'], 'company');
  assert.deepEqual(company.options[0].picks.map(p => p.entry), [sa3]);
  assert.match(company.options[0].description, /show the user the Stability AI Community License first/);
  assert.ok(company.askRoute.options.some(o => o.label === 'Use audio.cpp'));
  const both = realOptions(['music', 'sfx']);
  assert.deepEqual(both.options[0].picks.map(p => [p.need, p.entry]), [['music', minimax], ['sfx', sa3]]);
  const entry = realStack.entries.find(e => e.id === sa3);
  assert.deepEqual(entry.tasks, ['music', 'sfx']);
  assert.equal(entry.packages[0].precision, 'fp32');
  assert.equal(entry.licence.commercial, 'conditional');
  assert.equal(entry.makerGated, true);
  const small = realOptions(['sfx'], 'personal', 'nvidia-8');
  assert.ok(!small.options[0].picks.some(p => p.entry === sa3));
  assert.equal(fitTable(sheet('nvidia-8', installed), realStack).entries.find(e => e.id === sa3).packages[0].verdict, 'no-fit');
  const missing = realOptions(['sfx'], 'personal', 'nvidia-16', absent);
  assert.deepEqual(missing.options[0].picks.map(p => realStack.entries.find(e => e.id === p.entry).runtime), ['audio-cpp']);
});

test('sound enforces staged pins, slot shapes, precision, and the gated-maker rule', () => {
  for (const [change, problem] of [
    [({ split }) => { split.packages[0].files[0].precision = 'fp8'; }, /precision/],
    [({ split }) => { split.packages[0].files[0].slot = 'unknown_slot'; }, /slot/],
    [({ split }) => { split.tasks = ['speech']; }, /ComfyUI sound.*music/],
    [({ split }) => { delete split.workflow.sha256[template]; }, /one 64-hex sha256/],
    [({ cover }) => { cover.packages[0].files[1].slot = 'depth_model'; }, /slot/],
    [({ cover }) => { cover.tasks.push('music'); }, /audio_encoder.*music-cover/],
    [({ split }) => { split.packages[0].files.pop(); }, /vae/],
    [({ checkpoint }) => { checkpoint.packages[0].files[2].slot = 'diffusion_model'; }, /checkpoint/],
    [({ cover }) => { Object.assign(cover.packages[0].files[1], { gated: true, repo: 'Comfy-Org/mirror' }); }, /gated file must come from/],
    [({ stack }) => { stack.entries.find(e => e.runtime === 'audio-cpp').tasks.push('music-cover'); }, /music-cover.*ComfyUI/],
  ]) {
    const data = fixture();
    change(data);
    assert.match(validateStack(data.stack).join('\n'), problem);
  }
  for (const modality of ['video', '3d']) {
    for (const option of ['A', 'D']) {
      const stack = shipped(modality);
      const e = stack.entries.find(entry => entry.option === option);
      e.fit = 'comfy-stage';
      assert.match(validateStack(stack).join('\n'), /fit comfy-stage is only for/);
    }
  }
});

test('a standalone checkpoint fits by its own size and accepts each staged model precision', () => {
  const { stack, checkpoint } = fixture();
  const pkg = checkpoint.packages[0];
  pkg.files = [pkg.files[0]];
  for (const precision of ['int8', 'int8_convrot', 'fp16', 'bf16']) {
    pkg.precision = pkg.files[0].precision = precision;
    assert.deepEqual(validateStack(stack), []);
    const table = fitTable(sheet('nvidia-12'), stack);
    assert.equal(table.entries.find(e => e.id === checkpoint.id).packages[0].needGiB, 8.5);
  }
});

test('sound fits the largest stage, including the encoder pair and separate cover helper', () => {
  const { stack } = fixture();
  for (const [card, expected] of [
    ['nvidia-8', [null, null, 7.25]], ['nvidia-12', [null, 11, 7.25]], ['nvidia-16', [12.25, 11, 7.25]],
  ]) {
    const rows = fitTable(sheet(card), stack).entries.slice(-3);
    assert.deepEqual(rows.map(e => e.packages[0].needGiB), expected);
    assert.deepEqual(rows.map(e => e.packages[0].verdict), expected.map(n => n === null ? 'no-fit' : 'fits'));
  }
});

test('a fitting ComfyUI lane comes first, with audio.cpp alone on an absent installation', () => {
  const { stack } = fixture();
  const options = (device, state, needs) => buildOptions({ sheet: sheet(device, state), stack, needs });
  const on = options('nvidia-16', found, ['music']);
  assert.equal(on.options[0].picks[0].entry, 'split');
  assert.ok(on.askRoute.options.some(o => o.label === 'Use audio.cpp'));
  for (const [device, state] of [['nvidia-8', found], ['nvidia-16', absent], ['amd-8', found]]) {
    const result = options(device, state, ['music']);
    assert.ok(stack.entries.some(e => e.id === result.options[0].picks[0].entry && e.runtime === 'audio-cpp'));
    assert.equal(result.askRoute, undefined);
  }
  assert.equal(options('nvidia-8', found, ['music-cover']).options[0].picks[0].entry, 'cover');
  assert.deepEqual(options('nvidia-16', absent, ['music-cover']).options[0].picks, []);
  delete stack.routeOrder;
  assert.equal(options('nvidia-16', found, ['music']).options[0].picks[0].entry, 'split');
});

test('the sound page identifies the pinned template, its digest, file terms and pilot', () => {
  const { stack } = fixture();
  const page = renderStackPage(stack);
  assert.ok(page.includes(`https://github.com/Comfy-Org/workflow_templates/blob/${pin}/${template}`));
  assert.ok(page.includes(digest));
  assert.match(page, /Licence of .+audio_encoder.+Encoder terms/);
  assert.match(page, /Pilots: nvidia-8/);
});

test('sound fetch dry run checks route, all terms, sheet, installation and floor for the requested package', async t => {
  const cwd = useDir(t);
  const { stack, cover } = fixture();
  const stackFile = writeJson(cwd, 'sound.json', stack);
  const { deps, calls } = makeDeps(cwd);
  const base = { pick: 'A', answeredBy: 'user', needs: ['music-cover'], route: cover.route,
    licenceAccepted: ['Fixture terms', 'Encoder terms (cover)'].map(licence => ({ entry: cover.id, licence, on: readOn })) };
  async function run(record = {}, state = found, useSheet = true) {
    writeJson(cwd, 'proj/media/project.json', { triage: { sound: { ...base, ...record } } });
    const sheetFile = writeJson(cwd, 'sheet.json', sheet('nvidia-8', state));
    return fetchStack(['--stack', stackFile, '--entry', cover.id, '--project', 'proj', '--package', 'int8',
      ...(useSheet ? ['--sheet', sheetFile] : []), '--dry-run'], deps);
  }
  for (const [result, reason] of [
    [await run({ route: 'different' }), /route/i],
    [await run({ licenceAccepted: [] }), /also not yet accepted: Encoder terms \(cover\)/],
    [await run({}, found, false), /needs --sheet/],
    [await run({ machineWideApproved: ['ComfyUI'] }, absent), /collect a new System Specs sheet/],
    [await run({}, { ...found, version: '0.47.0' }), /update ComfyUI/],
  ]) {
    assert.equal(result.code, 2, result.err);
    assert.match(result.err, reason);
  }
  const result = await run();
  assert.equal(result.code, 0, result.err);
  for (const f of cover.packages[0].files) assert.ok(result.out.includes(f.path), result.out);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});
