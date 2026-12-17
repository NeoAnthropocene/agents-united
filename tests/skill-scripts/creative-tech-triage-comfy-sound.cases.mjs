import assert from 'node:assert/strict';
import fs from 'node:fs';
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

// ACE Music V1 Flash (Plan 053, slice 4c). The ComfyUI lane puts a found ComfyUI first (routeOrder has no use condition), so
// the entry is a recorded alternative that is never the default: MiniMax stays the ComfyUI pick and ACE-Step 1.5 Turbo
// (MIT, audio.cpp) stays the pick wherever ComfyUI is missing, too old, or MiniMax does not fit.
const ace = 'sound.a.ace-music-v1-flash.comfy';
const turbo = 'sound.a.ace-step-1-5-turbo';
const aceLabel = 'Use ACE Music V1 Flash in ComfyUI';
const aceEntry = () => realStack.entries.find(e => e.id === ace);
const aceRoute = (needs, use, device, version) => realOptions(needs, use, device, { ...found, version }).askRoute?.options.map(o => o.label) ?? [];

test('ACE Music V1 Flash is a validated ComfyUI alternative with its pinned checkpoint, template and pilot', () => {
  const entry = aceEntry();
  assert.ok(entry, 'the shipped sound stack has the ACE Music V1 Flash entry');
  assert.deepEqual(validateStack(realStack), []);
  assert.deepEqual([entry.option, entry.runtime, entry.fit, entry.status], ['A', 'comfyui', 'comfy-stage', 'candidate']);
  assert.deepEqual(entry.tasks, ['music', 'music-vocals']);
  assert.deepEqual([entry.route, entry.alternative, entry.installWhen], ['ace-music-v1-flash-comfy', aceLabel, 'never']);
  assert.equal(entry.maker, 'ACE-Music/ACE-Music-V1-Flash');
  assert.equal(entry.makerGated, false);
  assert.equal(entry.promptGuide, 'generative-media-prompting/references/models/ace-music-v1-flash.md');
  assert.equal(entry.minComfyui, '>=0.49.0');
  assert.match(entry.minComfyuiReason, /18379/);
  assert.deepEqual(entry.packages.map(p => [p.precision, p.files.map(f => [f.slot, f.precision, f.gated])]), [['int8_convrot', [['checkpoint', 'int8_convrot', false]]]]);
  assert.deepEqual(entry.packages[0].files[0], {
    repo: 'Comfy-Org/ACE-Music-V1-Flash', revision: '2af5ac7828712fb1cffb6aece3b57726e5cb9e3d',
    path: 'checkpoints/ace_music_v1_flash_int8_convrot.safetensors', bytes: 6916029163,
    sha256: '488199ccb20e60b094a89b4f0a1e3a1d490a474e82eafe81ccb7c8baaa7fa71f', gated: false, slot: 'checkpoint', precision: 'int8_convrot',
  });
  assert.equal(entry.workflow.revision, '9c8a4c6118b70478780197f17be9685503c6d5c5');
  assert.deepEqual(entry.workflow.templates, ['templates/audio_ace_music_flash.json']);
  assert.deepEqual(entry.workflow.customNodes, []);
  assert.equal(entry.workflow.sha256['templates/audio_ace_music_flash.json'], 'ea7f3cf3e9ed19f9e3676805262d5edd6a0d5eb57a3ad961933f8536c979480a');
  const pilot = entry.pilots[0];
  assert.deepEqual([pilot.machineClass, pilot.on], ['nvidia-16gb', '2026-12-12']);
  assert.match(pilot.evidence, /9,774/);
  assert.match(pilot.evidence, /9,422/);
  assert.match(pilot.evidence, /maintainer passed the listen/);
  assert.match(entry.speed.gpu, /59\.5 s and 59\.7 s songs in 26\.1 s cold and 22\.1 s warm/);
  assert.ok(pilot.evidence.startsWith('Team SCOUT, '));
  assert.match(entry.evidence.status, /Team SCOUT confirmed.*Team ENCORE read the Hub tree.*file name and size only/);
  assert.equal(entry.languages.length, 30);
  assert.deepEqual(entry.languages.slice(0, 5), ['en', 'zh', 'ja', 'ko', 'es']);
  assert.match(entry.languageNote, /maker's list of 30 singing languages/i);
  assert.match(entry.languageNote, /Piloted here: English, and Spanish in one song/);
  assert.match(entry.languageNote, /other 28 are the maker's claim/);
  const second = entry.pilots[1];
  assert.deepEqual([second.machineClass, second.on], ['nvidia-16gb', '2026-12-17']);
  assert.ok(second.evidence.startsWith('Team ENCORE, '));
  for (const figure of ['0.49.0', '179.4 s', '56.1 s', '10,718 MiB', '145.5 s', '49.3 s', '10,842 MiB', 'no cold figure', 'one blind listener', "maintainer passed the listen on both songs on 2026-12-17"]) assert.match(second.evidence, new RegExp(figure.replace(/[.]/g, '\\.'), 'i'));
  assert.doesNotMatch(second.evidence, /pending/);
  const files = ['registry/skills/generative-media-prompting/references/models/ace-music-v1-flash.md', 'plans/053-snd-comfyui-sound-lane.md', 'plans/README.md'];
  for (const file of files) assert.doesNotMatch(fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'), /listen[^.\n]{0,40}pending/i, file);
  assert.match(fs.readFileSync(new URL(`../../${files[0]}`, import.meta.url), 'utf8'), /maintainer passed the listen on both songs on 2026-12-17/);
  assert.match(entry.speed.gpu, /179\.4 s song in 56\.1 s and a 145\.5 s song in 49\.3 s/);
  assert.match(entry.notes, /never the default/);
  assert.match(entry.notes, /ACE-Step 1\.5 Turbo.*MIT/);
  assert.match(entry.notes, /English songs default to MiniMax Music 3/);
  assert.match(entry.notes, /language MiniMax does not list defaults to Turbo/);
  assert.ok(realStack.notes.some(n => /ACE Music V1 Flash.*never the default/.test(n)));
});

test('ACE Music V1 Flash licence: conditional, all-source revenue, link, service and training terms, no MiniMax-style revenueUse', () => {
  assert.ok(aceEntry(), 'the shipped sound stack has the ACE Music V1 Flash entry');
  const l = aceEntry().licence;
  assert.equal(l.name, 'ACE Music v1 Flash Community License Agreement');
  assert.equal(l.spdx, null);
  assert.equal(l.commercial, 'conditional');
  assert.equal(l.revenueLimitUsd, 500000);
  assert.equal(l.revenueUse, undefined);
  assert.equal(l.credit, 'ACE Music');
  assert.equal(l.needsAcceptance, true);
  assert.match(l.url, /ACE-Music\/ACE-Music-V1-Flash\/blob\/24af681c6be59f85cca8213a898de2e0b854ea04\/LICENSE$/);
  for (const term of [/commercial use is allowed/i, /all sources/i, /30 days/, /90 days/, /another business.*counts too/i,
    /"ACE Music" linked to https:\/\/acemusic\.ai/, /single audio files need no link/i,
    /main purpose is generating music for others needs a separate written licence whatever the revenue/i, /train other AI models/i,
    /uses already running may continue for 90 days from that date, and after that you need a separate written licence/i,
    /copy of the licence and the maker's NOTICE text \(section 3\)/i, /bind its users to the terms.*report infringing or abusive outputs \(section 5\)/i]) {
    assert.match(l.condition, term);
  }
  assert.match(l.forbids, /500,000/);
  assert.match(l.forbids, /Exhibit A/);
});

test('ACE Music V1 Flash needs ComfyUI 0.49.0, fits 12 and 16 GB but not 8 GB, and is never the default', () => {
  for (const [version, listed] of [['0.48.2', false], ['0.49.0', true]]) {
    for (const [needs, use] of [[['music-vocals'], 'company'], [['music-vocals'], 'personal'], [['music'], 'company'], [['music'], 'personal']]) {
      const result = realOptions(needs, use, 'nvidia-16', { ...found, version });
      assert.deepEqual(result.options[0].picks.map(p => p.entry), [minimax], `${needs} ${use} ${version}`);
      assert.equal(aceRoute(needs, use, 'nvidia-16', version).includes(aceLabel), listed, `${needs} ${use} ${version}`);
      assert.ok(aceRoute(needs, use, 'nvidia-16', version).includes('Use audio.cpp'));
    }
  }
  const question = realOptions(['music-vocals'], 'personal', 'nvidia-16', { ...found, version: '0.49.0' }).askRoute.options.map(o => o.label);
  assert.deepEqual(question, ['Default (Recommended)', aceLabel, 'Use YuE2 3B in ComfyUI (personal use only)', 'Use audio.cpp']);
  assert.ok(question.length >= 2 && question.length <= 4, 'asking.md allows 2 to 4 options in one question');
  const spanish = buildOptions({ sheet: sheet('nvidia-16', { ...found, version: '0.49.0' }), stack: realStack, needs: ['music-vocals'], use: 'personal', language: 'es' });
  assert.equal(spanish.options[0].picks[0].entry, turbo);
  assert.ok(spanish.askRoute.options.some(o => o.label === aceLabel));
  const row = card => fitTable(sheet(card, { ...found, version: '0.49.0' }), realStack).entries.find(e => e.id === ace).packages[0];
  assert.equal(row('nvidia-8').verdict, 'no-fit');
  assert.equal(row('nvidia-12').verdict, 'fits');
  assert.equal(row('nvidia-16').verdict, 'fits');
  assert.ok(Math.abs(row('nvidia-16').needGiB - 9.05) < 0.01);
  assert.ok(aceRoute(['music-vocals'], 'company', 'nvidia-12', '0.49.0').includes(aceLabel));
  assert.ok(!aceRoute(['music-vocals'], 'company', 'nvidia-8', '0.49.0').includes(aceLabel));
});

test('where ACE Music cannot run, the default stays as before: Turbo (MIT, audio.cpp) without ComfyUI or on 8 GB, MiniMax below ComfyUI 0.49.0', () => {
  const cases = [['nvidia-8', installed, turbo], ['nvidia-16', absent, turbo], ['nvidia-16', { ...found, version: '0.48.2' }, minimax]];
  for (const [device, state, expected] of cases) {
    for (const use of ['company', 'personal']) {
      const result = realOptions(['music-vocals'], use, device, state);
      assert.equal(result.options[0].picks[0].entry, expected, `${device} ${use}`);
      assert.ok(!(result.askRoute?.options ?? []).some(o => o.label === aceLabel), `${device} ${use}`);
    }
  }
  const t = realStack.entries.find(e => e.id === turbo);
  assert.equal(t.licence.spdx, 'MIT');
  assert.equal(t.licence.commercial, 'yes');
  const route = realOptions(['music-vocals'], 'company', 'nvidia-16', { ...found, version: '0.49.0' }).askRoute;
  const option = route?.options.find(o => o.label === aceLabel);
  assert.ok(option, 'the route question lists ACE Music V1 Flash on 0.49.0');
  assert.match(option.description, /show the user the ACE Music v1 Flash Community License Agreement first/i);
  assert.match(option.description, /500,000/);
  assert.match(option.description, /Best at: /);
});

test('ACE Music V1 Flash has a pin row that matches its checkpoint row, and the generated page and Skill text name it', () => {
  const pins = readJson(new URL('../../registry/tested-pins.json', import.meta.url));
  const row = pins.entries.find(e => e.id === 'hf-sound-ace-music-v1-flash-checkpoint');
  assert.ok(row, 'registry/tested-pins.json has hf-sound-ace-music-v1-flash-checkpoint');
  const file = aceEntry().packages[0].files[0];
  assert.equal(row.kind, 'hf-file');
  assert.equal(row.name, file.repo);
  assert.deepEqual({ ...row.pin, stackRef: undefined }, { revision: file.revision, path: file.path, bytes: file.bytes, sha256: file.sha256, stackRef: undefined });
  assert.deepEqual(row.pin.stackRef, { path: 'registry/skills/creative-tech-triage/references/stacks/sound.json', entry: ace });
  assert.deepEqual(row.usedBy.map(u => u.match), [file.revision]);
  assert.equal(row.status, 'candidate');
  const page = fs.readFileSync(new URL('../../registry/skills/creative-tech-triage/references/stacks/sound.md', import.meta.url), 'utf8');
  assert.ok(page.includes(ace));
  assert.ok(page.includes('ea7f3cf3e9ed19f9e3676805262d5edd6a0d5eb57a3ad961933f8536c979480a'));
  assert.ok(page.includes(file.path));
  const audio = fs.readFileSync(new URL('../../registry/skills/audio-generation/SKILL.md', import.meta.url), 'utf8');
  assert.match(audio, /`music-vocals` \([^)]*ACE Music V1 Flash/);
});

test('no marked gap is left in the ACE entry, card, plan or index', () => {
  const files = ['registry/skills/creative-tech-triage/references/stacks/sound.json', 'registry/skills/creative-tech-triage/references/stacks/sound.md',
    'registry/skills/generative-media-prompting/references/models/ace-music-v1-flash.md', 'plans/053-snd-comfyui-sound-lane.md', 'plans/README.md'];
  for (const file of files) assert.ok(!fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').includes('[GAP:'), `${file} still has a [GAP: marker`);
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
