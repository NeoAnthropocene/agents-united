import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import * as specs from '../../registry/skills/system-specs/scripts/specs.mjs';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import * as hfFit from '../../registry/skills/creative-tech-triage/scripts/hf-fit.mjs';
import {
  CLASSES, GiB, LEAK, MIRROR, listing, makeDeps, ok, readJson, recordedPath, sheetPath, stackPath, useDir, writeJson,
} from '../fixtures/creative-tech-triage/helpers.mjs';

const NEEDS = 'music,sfx,speech';
const FIXTURES = path.dirname(sheetPath('base'));
/** The fixture catalog (two visible sound entries and a hidden one) and a folder with no catalog in it. */
const CATALOG = path.join(FIXTURES, '..', 'catalog');
const NO_CATALOG = path.join(FIXTURES, '..', 'no-catalog-here');

/** Run `triage options --json` on a fixture sheet and stack; returns the parsed result and the raw run. */
async function options(t, sheet, stack = 'base', extra = [], need = NEEDS, over = {}) {
  const cwd = over.cwd ?? useDir(t);
  const { deps, calls } = makeDeps(cwd);
  const sheetFile = over.sheetFile ?? sheetPath(sheet);
  const stackFile = over.stackFile ?? stackPath(stack);
  const catalog = extra.includes('--catalog') ? [] : ['--catalog', NO_CATALOG];
  const run = await triage.runCli(['options', '--sheet', sheetFile, '--stack', stackFile, '--need', need, '--json', ...catalog, ...extra], deps);
  assert.equal(run.code, 0, run.err);
  return { run, result: JSON.parse(run.out), calls, cwd, deps };
}

const summary = result => result.options.find(o => o.letter === 'A').picks.map(p => `${p.need}:${p.precision}@${p.device}:${p.verdict}`);
const letters = result => result.options.map(o => o.letter);
const card = (result, letter) => result.options.find(o => o.letter === letter);
const recommended = result => result.options.filter(o => o.recommended).map(o => o.letter);
const noNetwork = calls => assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);

/** Derive a stack from a fixture, write it in a folder, and return its path. */
function derived(dir, name, change) {
  const stack = readJson(stackPath('base'));
  change(stack);
  return writeJson(dir, `${name}.json`, stack);
}

// ------------------------------------------------------------------------------------------------ fixtures

test('every fixture sheet is accepted by system-specs readSheet as schema 4 and holds no private value', () => {
  for (const name of [...CLASSES, 'intel-mac-16', 'unknown-memory']) {
    const text = fs.readFileSync(sheetPath(name), 'utf8');
    const read = specs.readSheet(JSON.parse(text));
    assert.ok(read, name);
    assert.equal(read.schema, 4, name);
    assert.doesNotMatch(text, LEAK, name);
  }
});

test('every synthetic stack passes the stack validation and carries pinned-looking revisions', () => {
  for (const name of ['base', 'region-excluded', 'ask-us', 'noncommercial', 'big', 'no-build']) {
    assert.deepEqual(lib.validateStack(readJson(stackPath(name))), [], name);
  }
});

// ------------------------------------------------------------------------------------------------ the fit rules

test('the machine class of each fixture sheet follows the O9 labels', () => {
  const classOf = name => lib.deriveMachine(specs.readSheet(readJson(sheetPath(name))).sheet).machineClass;
  assert.deepEqual(CLASSES.map(classOf), ['cpu-only', 'nvidia-8gb', 'nvidia-24gb', 'nvidia-4gb', 'apple-silicon', 'amd']);
  assert.equal(classOf('unknown-memory'), 'cpu-only');
});

test('setup minutes round the download time up at 100 Mbit/s and add the runtime setup', () => {
  assert.equal(lib.setupMinutes(1e9, 3), 2 + 3); // 80 s -> 2 min
  assert.equal(lib.setupMinutes(0, 3), 3);
  assert.equal(lib.setupMinutes(7.5e9, 0), 10); // exactly 600 s
  assert.equal(lib.setupMinutes(7.5e9 + 1, 0), 11);
});

test('memory need is the package size x 1.25 + 1 and a package is the sum of its files', () => {
  const pkg = { files: [{ bytes: 2 * GiB }, { bytes: 2 * GiB }] };
  assert.equal(lib.packageBytes(pkg), 4 * GiB);
  assert.equal(lib.memoryNeedGiB(pkg), 6);
});

test('the stack validation names a malformed stack', () => {
  assert.match(lib.validateStack({ schema: 'other' }).join(), /schema must be/);
  const broken = readJson(stackPath('base'));
  broken.entries[0].packages[0].files[0].sha256 = 'zz';
  assert.match(lib.validateStack(broken).join(), /a file needs repo/);
});

// ------------------------------------------------------------------------------------------------ the five machine classes

const EXPECTED = {
  'cpu-only-16': { cls: 'cpu-only', device: 'cpu', picks: ['music:q8_0@cpu:fits-slow', 'sfx:q8_0@cpu:fits-slow', 'speech:q8_0@cpu:fits-slow'], wide: ['uv'], build: 'rt-linux-x64-cpu.tar.gz' },
  'nvidia-8': { cls: 'nvidia-8gb', device: 'cuda', picks: ['music:q8_0@cuda:fits', 'sfx:f16@cuda:fits', 'speech:f16@cuda:fits'], wide: [], build: 'rt-windows-x64-cuda.zip' },
  'nvidia-24': { cls: 'nvidia-24gb', device: 'cuda', picks: ['music:f16@cuda:fits', 'sfx:f16@cuda:fits', 'speech:f16@cuda:fits'], wide: [], build: 'rt-windows-x64-cuda.zip' },
  'nvidia-4': { cls: 'nvidia-4gb', device: 'cuda', picks: ['music:q5_k_m@cuda:fits', 'sfx:q8_0@cuda:fits', 'speech:f16@cuda:fits'], wide: ['uv'], build: 'rt-windows-x64-cuda.zip' },
  'apple-silicon-16': { cls: 'apple-silicon', device: 'metal', picks: ['music:f16@metal:fits', 'sfx:f16@metal:fits', 'speech:f16@metal:fits'], wide: [], build: 'rt-macos-arm64-metal.tar.gz' },
  'amd-8': { cls: 'amd', device: 'vulkan', picks: ['music:q8_0@vulkan:fits', 'sfx:f16@vulkan:fits', 'speech:f16@vulkan:fits'], wide: ['uv'], build: 'rt-linux-x64-vulkan.tar.gz' },
};

for (const name of CLASSES) {
  test(`${name}: the option list, the picks and the setup are as the fit rules say`, async t => {
    const want = EXPECTED[name];
    const { result, calls } = await options(t, name);
    assert.equal(result.schema, 'creative-tech-triage-options/1');
    assert.equal(result.machineClass, want.cls);
    assert.equal(result.device, want.device);
    assert.deepEqual(letters(result), ['A', 'B', 'D']); // C is dropped: this run has no catalog
    assert.deepEqual(recommended(result), ['D']);
    assert.deepEqual(summary(result), want.picks);
    const a = card(result, 'A');
    assert.equal(a.verified, false);
    assert.match(a.description, new RegExp(`unverified on ${want.cls}`));
    assert.deepEqual(a.setup.machineWide, want.wide);
    assert.equal(a.setup.largeDownload, false);
    const stack = readJson(stackPath('base'));
    const sizes = new Map(stack.entries.filter(e => e.option === 'A').flatMap(e => e.packages).map(p => [p.id, p.files.reduce((s, f) => s + f.bytes, 0)]));
    const buildBytes = stack.runtimes[0].builds.find(b => b.asset === want.build).bytes;
    const expectBytes = a.picks.reduce((s, p) => s + sizes.get(p.package), 0) + buildBytes;
    assert.equal(a.setup.downloadBytes, expectBytes);
    assert.equal(a.setup.minutes, Math.ceil(((expectBytes / 1e9) * 8 * 1000) / 100 / 60) + 3);
    assert.match(a.description, /assuming a 100 Mbit\/s connection/);
    assert.equal(result.askUs, false);
    noNetwork(calls);
  });
}

test('the ask-user block has one question, two to four options in the order A to D, and one Recommended label', async t => {
  const { result } = await options(t, 'nvidia-8');
  const ask = result.askUser;
  assert.match(ask.question, /sound/);
  assert.ok(ask.options.length >= 2 && ask.options.length <= 4);
  assert.deepEqual(ask.options.map(o => o.label[0]), ['A', 'B', 'D']);
  assert.deepEqual(ask.options.filter(o => /\(Recommended\)$/.test(o.label)).map(o => o.label[0]), ['D']);
  for (const o of ask.options) assert.ok(o.description.length > 20);
  assert.match(ask.options[1].description, /connect ElevenLabs/);
  assert.match(ask.options[2].description, /subscription quota/);
});

test('the text output ends with the ask-user block and holds no machine detail', async t => {
  const cwd = useDir(t);
  const { deps } = makeDeps(cwd);
  const run = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base'), '--need', NEEDS], deps);
  assert.equal(run.code, 0);
  assert.match(run.out, /```ask-user\n[\s\S]*\n```\n$/);
  assert.match(run.out, /D\. Native coding \[recommended\]/);
  assert.doesNotMatch(run.out, LEAK);
  assert.ok(!run.out.includes(cwd));
});

test('the same inputs give byte-identical output and the output has no clock, user, host or path', async t => {
  const first = await options(t, 'amd-8');
  const second = await options(t, 'amd-8');
  assert.equal(first.run.out, second.run.out);
  assert.doesNotMatch(first.run.out, LEAK);
  assert.doesNotMatch(first.run.out, /20\d\d-\d\d-\d\d/);
});

test('a sheet and a stack with CRLF line ends are read', async t => {
  const dir = useDir(t);
  const sheetFile = writeJson(dir, 'sheet.json', readJson(sheetPath('nvidia-8')), { crlf: true });
  const stackFile = writeJson(dir, 'stack.json', readJson(stackPath('base')), { crlf: true });
  const { result } = await options(t, 'x', 'x', [], NEEDS, { sheetFile, stackFile });
  assert.deepEqual(summary(result), EXPECTED['nvidia-8'].picks);
});

// ------------------------------------------------------------------------------------------------ memory, disk and builds

test('unknown total memory: the fit is unknown, option A is one not-suitable line, and nothing is picked', async t => {
  const { result } = await options(t, 'unknown-memory');
  const a = card(result, 'A');
  assert.equal(a.available, false);
  assert.deepEqual(a.picks, []);
  assert.match(a.description, /^Not suitable on this computer: .*memory/);
  assert.notEqual(recommended(result)[0], 'A');
  assert.deepEqual(result.askUser.options.map(o => o.label[0]), ['A', 'B', 'D']);
  assert.match(result.askUser.options[0].description, /^Not suitable on this computer: .*memory/);
  assert.ok(result.notes.some(n => /memory .*not determined/.test(n)));
});

test('free memory below the need adds a note and never changes the verdict', async t => {
  const { result } = await options(t, 'nvidia-4'); // 3 GiB free, music needs 3.75
  const a = card(result, 'A');
  assert.equal(a.picks[0].verdict, 'fits');
  assert.ok(a.notes.includes('Music Small: close other programs first'));
});

test('a GPU that cannot hold the package falls back to the processor with the verdict fits-slow', async t => {
  const cwd = useDir(t);
  const stackFile = derived(cwd, 'only-f16', stack => {
    const music = stack.entries.find(e => e.id === 'sound.a.music-small');
    music.packages = music.packages.filter(p => p.precision === 'f16'); // 8.5 GiB needed, 8 GiB of VRAM
  });
  const { result } = await options(t, 'nvidia-8', 'x', [], 'music', { stackFile, cwd });
  assert.deepEqual(summary(result), ['music:f16@cpu:fits-slow']);
  assert.equal(result.device, 'cpu');
});

test('Apple silicon never falls back to the processor: it uses 65 percent of the memory', async t => {
  const cwd = useDir(t);
  const stackFile = derived(cwd, 'only-f16', stack => {
    const music = stack.entries.find(e => e.id === 'sound.a.music-small');
    music.packages = [{ ...music.packages[0], files: [{ ...music.packages[0].files[0], bytes: Math.round(8 * GiB) }] }]; // needs 11 GiB, has 10.4
  });
  const { result } = await options(t, 'apple-silicon-16', 'x', [], 'music', { stackFile, cwd });
  const a = card(result, 'A');
  assert.equal(a.available, false);
  assert.match(a.description, /does not fit this computer \(memory\)/);
});

test('free disk below the need refuses the pick with reason disk, and an unknown disk adds a note', async t => {
  const dir = useDir(t);
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.freeDiskGiB = 2;
  const sheetFile = writeJson(dir, 'low-disk.json', sheet);
  const { result } = await options(t, 'x', 'base', [], 'music', { sheetFile, cwd: dir });
  assert.equal(card(result, 'A').available, false);
  assert.match(card(result, 'A').description, /\(disk\)/);
  const unknown = readJson(sheetPath('nvidia-8'));
  unknown.freeDiskGiB = null;
  const unknownFile = writeJson(dir, 'unknown-disk.json', unknown);
  const again = await options(t, 'x', 'base', [], 'music', { sheetFile: unknownFile, cwd: dir });
  assert.ok(card(again.result, 'A').notes.some(n => /free disk unknown/.test(n)));
});

test('a stack without a runtime build for the machine: option A is not suitable, reason no runtime build', async t => {
  const { result } = await options(t, 'cpu-only-16', 'no-build');
  const a = card(result, 'A');
  assert.equal(a.available, false);
  assert.match(a.description, /no runtime build/);
  assert.equal(recommended(result)[0], 'D');
});

test('a package above 20 GB is marked as a large download', async t => {
  const { result } = await options(t, 'nvidia-24', 'big', [], 'music');
  const a = card(result, 'A');
  assert.equal(a.picks[0].verdict, 'fits-slow'); // 29.4 GiB needed, more than the 24 GiB of VRAM, less than the 60 GiB of RAM
  assert.equal(a.setup.largeDownload, true);
  assert.ok(a.setup.downloadBytes > 20e9);
  assert.match(a.description, /large download/);
});

// ------------------------------------------------------------------------------------------------ licences and regions

test('a conditional licence adds a heads-up and company use adds the copyright line flag; nothing is excluded for it', async t => {
  const { result } = await options(t, 'nvidia-24', 'base', [], 'music');
  const a = card(result, 'A');
  assert.equal(a.picks[0].entry, 'sound.a.music-small');
  assert.match(a.description, /licence heads-up: Example Community Licence, free only below USD 1,000,000 revenue a year, and it needs the credit line "Powered by Example"/);
  assert.doesNotMatch(a.description, /free for a small business/, "the long licence condition stays out of the short heads-up");
  assert.match(a.description, /company use: the copyright line is added/);
  const personal = await options(t, 'nvidia-24', 'base', ['--use', 'personal'], 'music');
  assert.doesNotMatch(card(personal.result, 'A').description, /copyright line/);
  assert.equal(card(personal.result, 'A').picks[0].entry, 'sound.a.music-small');
});

test('no answer counts as company use and as inside the EU, the UK or South Korea', async t => {
  const none = await options(t, 'nvidia-24', 'region-excluded', [], 'music');
  const answered = await options(t, 'nvidia-24', 'region-excluded', ['--use', 'company', '--region-eu-uk-kr', 'yes'], 'music');
  assert.equal(none.run.out, answered.run.out);
});

test('a model that excludes a region the work is made in is skipped with the reason, and the next entry is picked', async t => {
  const excluded = await options(t, 'nvidia-24', 'region-excluded', [], 'music');
  const a = card(excluded.result, 'A');
  assert.equal(a.picks[0].entry, 'sound.a.music-alt');
  assert.ok(a.notes.some(n => /Music Small: skipped for music, not offered in the EU/.test(n)));
  const outside = await options(t, 'nvidia-24', 'region-excluded', ['--region-eu-uk-kr', 'no'], 'music');
  assert.equal(card(outside.result, 'A').picks[0].entry, 'sound.a.music-small');
});

test('a model that excludes the USA is held out and the USA question is asked until it is answered', async t => {
  const unknown = await options(t, 'nvidia-24', 'ask-us', [], 'music');
  assert.equal(unknown.result.askUs, true);
  assert.equal(card(unknown.result, 'A').picks[0].entry, 'sound.a.music-alt');
  const no = await options(t, 'nvidia-24', 'ask-us', ['--region-us', 'no'], 'music');
  assert.equal(no.result.askUs, false);
  assert.equal(card(no.result, 'A').picks[0].entry, 'sound.a.music-small');
  const yes = await options(t, 'nvidia-24', 'ask-us', ['--region-us', 'yes'], 'music');
  assert.equal(yes.result.askUs, false);
  assert.equal(card(yes.result, 'A').picks[0].entry, 'sound.a.music-alt');
  assert.match(card(yes.result, 'A').notes.join('\n'), /not offered in the USA/);
});

test('the USA question is not asked when no model that excludes it would be the pick', async t => {
  const { result } = await options(t, 'nvidia-24', 'base', [], NEEDS);
  assert.equal(result.askUs, false);
});

test('a licence that does not allow company use is skipped for company use and offered for personal use', async t => {
  const company = await options(t, 'nvidia-24', 'noncommercial', [], 'music');
  assert.equal(card(company.result, 'A').picks[0].entry, 'sound.a.music-alt');
  assert.ok(card(company.result, 'A').notes.some(n => /licence does not allow company use/.test(n)));
  const personal = await options(t, 'nvidia-24', 'noncommercial', ['--use', 'personal'], 'music');
  assert.equal(card(personal.result, 'A').picks[0].entry, 'sound.a.music-small');
  assert.match(card(personal.result, 'A').description, /personal use only/);
});

test('a language the entry does not cover leaves that need to option D', async t => {
  const { result } = await options(t, 'nvidia-24', 'base', ['--language', 'de'], 'music,speech');
  const a = card(result, 'A');
  assert.deepEqual(a.picks.map(p => p.need), ['music']);
  assert.match(a.description, /speech falls back to option D/);
});

// ------------------------------------------------------------------------------------------------ the other options and the recommendation

test('option C appears only when a catalog entry covering a need is available, and the reason is a note otherwise', async t => {
  const without = await options(t, 'nvidia-24', 'base', [], 'music');
  assert.deepEqual(letters(without.result), ['A', 'B', 'D']);
  assert.ok(without.result.notes.includes('option C is left out: the external Skill catalog is not installed here'));
  const catalog = ['--catalog', CATALOG];
  const coded = await options(t, 'nvidia-24', 'base', catalog, 'music');
  assert.deepEqual(recommended(coded.result), ['C']);
  const withC = await options(t, 'nvidia-24', 'base', [...catalog, '--realism', 'yes'], 'music');
  assert.deepEqual(letters(withC.result), ['A', 'B', 'C', 'D']);
  assert.equal(card(withC.result, 'C').available, true);
  assert.deepEqual(recommended(withC.result), ['A']);
  assert.deepEqual(withC.result.askUser.options.map(o => o.label[0]), ['A', 'B', 'C', 'D']);
});

test('without a usable option A the recommendation goes to C when it is available', async t => {
  const dir = useDir(t);
  const stackFile = derived(dir, 'c-only', stack => {
    stack.entries = stack.entries.filter(e => e.option !== 'A');
  });
  const { result } = await options(t, 'nvidia-8', 'x', ['--catalog', CATALOG], 'music', { stackFile, cwd: dir });
  assert.equal(card(result, 'A').available, false);
  assert.deepEqual(recommended(result), ['C']);
  assert.deepEqual(result.askUser.options.map(o => o.label[0]), ['A', 'B', 'C', 'D']);
  assert.match(result.askUser.options[0].description, /^Not suitable on this computer:/);
});

test('a service covering realistic speech takes the mark and shows its connection step until connected', async t => {
  const dir = useDir(t);
  const stackFile = derived(dir, 'no-a', stack => { stack.entries = stack.entries.filter(e => e.option !== 'A'); });
  const coded = await options(t, 'nvidia-8', 'x', [], 'speech', { stackFile, cwd: dir });
  assert.deepEqual(recommended(coded.result), ['D']);
  const unconnected = await options(t, 'nvidia-8', 'x', ['--realism', 'yes'], 'speech', { stackFile, cwd: dir });
  assert.deepEqual(recommended(unconnected.result), ['B']);
  assert.equal(card(unconnected.result, 'B').available, false);
  assert.match(card(unconnected.result, 'B').needsStep, /connect ElevenLabs with your own key, about 5 minutes and a restart of the session/);
  const connected = await options(t, 'nvidia-8', 'x', ['--connected', 'elevenlabs', '--realism', 'yes'], 'speech', { stackFile, cwd: dir });
  assert.deepEqual(recommended(connected.result), ['B']);
  assert.equal(card(connected.result, 'B').available, true);
  assert.equal(card(connected.result, 'B').needsStep, null);
});

test('with realism asked, a full good A takes the mark over connected services', async t => {
  const connected = ['--connected', 'elevenlabs,fish-audio'];
  assert.deepEqual(recommended((await options(t, 'nvidia-8', 'base', connected)).result), ['D']);
  const { result } = await options(t, 'nvidia-8', 'base', [...connected, '--realism', 'yes']);
  assert.deepEqual(recommended(result), ['A']);
  assert.equal(card(result, 'B').available, true);
});

test('mixed cover with realism asked: A is recommended when it covers part of the needs and the rest falls back to D', async t => {
  const dir = useDir(t);
  const stackFile = derived(dir, 'no-isolator', stack => { stack.entries = stack.entries.filter(e => e.id !== 'sound.a.isolator'); });
  const coded = await options(t, 'nvidia-8', 'x', [], 'music,isolation', { stackFile, cwd: dir });
  assert.deepEqual(recommended(coded.result), ['D']);
  const { result } = await options(t, 'nvidia-8', 'x', ['--realism', 'yes'], 'music,isolation', { stackFile, cwd: dir });
  assert.deepEqual(recommended(result), ['A']);
  assert.match(card(result, 'A').description, /isolation falls back to option D/);
});

test('with realism asked, slow GPU picks can still give A the fallback mark', async t => {
  const cwd = useDir(t);
  const stackFile = derived(cwd, 'only-f16', stack => {
    const music = stack.entries.find(e => e.id === 'sound.a.music-small');
    music.packages = music.packages.filter(p => p.precision === 'f16');
  });
  const coded = await options(t, 'nvidia-8', 'x', [], 'music', { stackFile, cwd });
  assert.deepEqual(recommended(coded.result), ['D']);
  const { result } = await options(t, 'nvidia-8', 'x', ['--realism', 'yes'], 'music', { stackFile, cwd });
  assert.equal(card(result, 'A').picks[0].verdict, 'fits-slow');
  assert.deepEqual(recommended(result), ['A']);
});

test('option D estimates the production time as needs times the per-asset range and mentions the subscription quota', async t => {
  const { result } = await options(t, 'nvidia-8', 'base', [], 'music,sfx');
  assert.match(card(result, 'D').description, /about 4 to 12 minutes in all \(a rough estimate\)/);
  assert.match(card(result, 'D').description, /subscription quota/);
});

test('when only D remains there is nothing to ask', async t => {
  const dir = useDir(t);
  const stackFile = derived(dir, 'd-only', stack => { stack.entries = stack.entries.filter(e => e.option === 'D'); });
  const { result } = await options(t, 'nvidia-8', 'x', [], 'music', { stackFile, cwd: dir });
  assert.equal(result.askUser, null);
  assert.deepEqual(recommended(result), ['D']);
});

// ------------------------------------------------------------------------------------------------ the command line

test('an unknown need, a bad answer and missing options exit 2 and write nothing', async t => {
  const cwd = useDir(t);
  const { deps, calls } = makeDeps(cwd);
  const base = ['options', '--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base')];
  for (const extra of [['--need', 'music,thunder'], ['--need', ''], ['--need', 'music', '--use', 'both'], ['--need', 'music', '--region-us', 'maybe'],
    ['--need', 'music', '--region-eu-uk-kr', 'perhaps'], ['--need', 'music', '--unknown'], []]) {
    const run = await triage.runCli([...base, ...extra], deps);
    assert.equal(run.code, 2, extra.join(' '));
  }
  assert.equal((await triage.runCli(['bogus'], deps)).code, 2);
  assert.equal((await triage.runCli([], deps)).code, 2);
  assert.deepEqual(listing(cwd), []);
  noNetwork(calls);
});

test('an unreadable or invalid sheet or stack exits 1 without a stack trace or a path', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  fs.writeFileSync(path.join(dir, 'bad.json'), '{ nope');
  fs.writeFileSync(path.join(dir, 'other.json'), '{"schemaVersion": 4}');
  for (const [sheet, stack] of [[path.join(dir, 'missing.json'), stackPath('base')], [path.join(dir, 'bad.json'), stackPath('base')],
    [path.join(dir, 'other.json'), stackPath('base')], [sheetPath('nvidia-8'), path.join(dir, 'bad.json')]]) {
    const run = await triage.runCli(['options', '--sheet', sheet, '--stack', stack, '--need', 'music'], deps);
    assert.equal(run.code, 1);
    assert.doesNotMatch(run.err, LEAK);
    assert.ok(!run.err.includes(dir));
    assert.doesNotMatch(run.err, /\bat \w/);
  }
});

test('--out writes inside the current folder and overwrites only its own file', async t => {
  const cwd = useDir(t);
  const { deps } = makeDeps(cwd);
  const args = ['options', '--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base'), '--need', 'music'];
  const first = await triage.runCli([...args, '--json', '--out', 'out/options.json'], deps);
  assert.equal(first.code, 0);
  assert.equal(first.out, 'options written: out/options.json\n');
  assert.equal(JSON.parse(fs.readFileSync(path.join(cwd, 'out', 'options.json'), 'utf8')).schema, 'creative-tech-triage-options/1');
  assert.equal((await triage.runCli([...args, '--json', '--out', 'out/options.json'], deps)).code, 0);
  assert.deepEqual(listing(cwd), ['out', 'out/options.json']);
  const text = await triage.runCli([...args, '--out', 'out/options.md'], deps);
  assert.equal(text.code, 0);
  assert.match(fs.readFileSync(path.join(cwd, 'out', 'options.md'), 'utf8'), /^# creative-tech-triage options \(creative-tech-triage-options\/1\)/);
});

test('--out refuses an existing file it did not write, a path outside the folder, and the folder itself', async t => {
  const cwd = useDir(t);
  const { deps } = makeDeps(cwd);
  const args = ['options', '--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base'), '--need', 'music', '--json'];
  fs.writeFileSync(path.join(cwd, 'notes.json'), '{"mine": true}\n');
  for (const out of ['notes.json', '../escape.json', '.', path.join(cwd, '..', 'escape2.json')]) {
    const run = await triage.runCli([...args, '--out', out], deps);
    assert.equal(run.code, 2, out);
    assert.doesNotMatch(run.err, LEAK);
  }
  assert.equal(fs.readFileSync(path.join(cwd, 'notes.json'), 'utf8'), '{"mine": true}\n');
  assert.deepEqual(listing(cwd), ['notes.json']);
});

test('--out refuses a link', async t => {
  const cwd = useDir(t);
  const outside = useDir(t, 'cts-out-');
  const { deps } = makeDeps(cwd);
  const target = path.join(outside, 'target.json');
  fs.writeFileSync(target, '{}');
  try { fs.symlinkSync(target, path.join(cwd, 'link.json'), 'file'); } catch (error) { t.skip(`cannot create a link here (${error.code})`); return; }
  const run = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base'), '--need', 'music', '--out', 'link.json'], deps);
  assert.equal(run.code, 2);
  assert.equal(fs.readFileSync(target, 'utf8'), '{}');
  try { fs.symlinkSync(outside, path.join(cwd, 'dir-link'), 'junction'); } catch { return; }
  const viaDir = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base'), '--need', 'music', '--out', 'dir-link/x.json'], deps);
  assert.equal(viaDir.code, 2);
  assert.deepEqual(fs.readdirSync(outside), ['target.json']);
});

// ------------------------------------------------------------------------------------------------ the generated page

test('page writes the sibling .md from the stack, deterministically, and --check says when it differs', async t => {
  const cwd = useDir(t);
  const stackFile = path.join(cwd, 'sound.json');
  fs.copyFileSync(stackPath('base'), stackFile);
  const { deps, calls } = makeDeps(cwd);
  assert.equal((await triage.runCli(['page', 'sound.json', '--check'], deps)).code, 1); // no page yet
  const written = await triage.runCli(['page', 'sound.json'], deps);
  assert.equal(written.code, 0);
  assert.equal(written.out, 'page written: sound.md\n');
  const page = fs.readFileSync(path.join(cwd, 'sound.md'), 'utf8');
  assert.match(page, /^<!-- creative-tech-triage generated: do not edit/);
  assert.match(page, /Music Small/);
  assert.match(page, /audio-cpp\/audio\.cpp-gguf/);
  assert.doesNotMatch(page, LEAK);
  assert.equal((await triage.runCli(['page', 'sound.json', '--check'], deps)).code, 0);
  await triage.runCli(['page', 'sound.json'], deps);
  assert.equal(fs.readFileSync(path.join(cwd, 'sound.md'), 'utf8'), page);
  fs.writeFileSync(path.join(cwd, 'sound.md'), page.replace(/\n/g, '\r\n')); // CRLF checkout is the same page
  assert.equal((await triage.runCli(['page', 'sound.json', '--check'], deps)).code, 0);
  fs.writeFileSync(path.join(cwd, 'sound.md'), `${page}\nhand edit\n`);
  const differs = await triage.runCli(['page', 'sound.json', '--check'], deps);
  assert.equal(differs.code, 1);
  assert.equal(fs.readFileSync(path.join(cwd, 'sound.md'), 'utf8'), `${page}\nhand edit\n`); // --check never writes
  noNetwork(calls);
});

test('page never overwrites a hand-written page', async t => {
  const cwd = useDir(t);
  fs.copyFileSync(stackPath('base'), path.join(cwd, 'sound.json'));
  fs.writeFileSync(path.join(cwd, 'sound.md'), '# my notes\n');
  const { deps } = makeDeps(cwd);
  assert.equal((await triage.runCli(['page', 'sound.json'], deps)).code, 2);
  assert.equal(fs.readFileSync(path.join(cwd, 'sound.md'), 'utf8'), '# my notes\n');
  assert.equal((await triage.runCli(['page'], deps)).code, 2);
});

// ------------------------------------------------------------------------------------------------ hf-fit

test('hf-fit prints the verdict of every package from the same rules as triage', async t => {
  const cwd = useDir(t);
  const { deps, calls } = makeDeps(cwd);
  const run = await hfFit.runCli(['--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base'), '--json'], deps);
  assert.equal(run.code, 0, run.err);
  const table = JSON.parse(run.out);
  assert.equal(table.machineClass, 'nvidia-8gb');
  const music = table.entries.find(e => e.id === 'sound.a.music-small').packages;
  assert.deepEqual(music.map(p => `${p.precision}:${p.device}:${p.verdict}`), ['f16:cpu:fits-slow', 'q8_0:cuda:fits', 'q5_k_m:cuda:fits']);
  assert.equal(music[1].needGiB, 5);
  assert.equal(music[1].availableGiB, 8);
  const text = await hfFit.runCli(['--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base')], deps);
  assert.match(text.out, /music_small_q8_0: q8_0, 3.2 GiB, needs 5 GiB, cuda \(8 GiB available\), fits/);
  const unknown = JSON.parse((await hfFit.runCli(['--sheet', sheetPath('unknown-memory'), '--stack', stackPath('base'), '--json'], deps)).out);
  assert.ok(unknown.entries.every(e => e.packages.every(p => p.verdict === 'unknown')));
  noNetwork(calls);
});

test('hf-fit --refresh asks the injected fetch for one listing with only the repo and revision, and reports no difference', async t => {
  const cwd = useDir(t);
  const tree = readJson(recordedPath('tree-audio-mirror'));
  const { deps, calls } = makeDeps(cwd, { fetch: async () => ({ ok: true, status: 200, json: async () => tree }) });
  const revision = '1'.repeat(40);
  const run = await hfFit.runCli(['--refresh', MIRROR, '--stack', stackPath('base')], deps);
  assert.equal(run.code, 0, run.err);
  assert.match(run.out, /file\(s\) match the stack/);
  assert.equal(calls.fetch.length, 1);
  const [url, init] = calls.fetch[0];
  assert.equal(url, `https://huggingface.co/api/models/${MIRROR}/tree/${revision}?recursive=true`);
  assert.deepEqual(Object.keys(init ?? {}).sort(), ['headers', 'signal']);
  assert.ok(init.signal instanceof AbortSignal);
  assert.deepEqual(init.headers, { accept: 'application/json' });
  assert.doesNotMatch(JSON.stringify(calls.fetch), /token|authorization|cookie|bearer/i);
  assert.equal(calls.run.length + calls.download.length, 0);
  assert.deepEqual(listing(cwd), []);
});

test('hf-fit --refresh lists the differences against the stack rows and never writes the stack', async t => {
  const cwd = useDir(t);
  const stackFile = path.join(cwd, 'stack.json');
  fs.copyFileSync(stackPath('base'), stackFile);
  const before = fs.readFileSync(stackFile, 'utf8');
  const tree = readJson(recordedPath('tree-audio-mirror')).filter(t => t.path !== 'sfx-small-q8_0.gguf');
  const changed = tree.find(t => t.path === 'music-small-f16.gguf');
  changed.lfs.oid = 'f'.repeat(64);
  tree.find(t => t.path === 'music-small-q8_0.gguf').lfs.size += 1;
  tree.find(t => t.path === 'vocals-turbo-q8_0.gguf').lfs = undefined; // a file without an LFS hash
  const { deps } = makeDeps(cwd, { fetch: async () => ({ ok: true, status: 200, json: async () => tree }) });
  const run = await hfFit.runCli(['--refresh', MIRROR, '--stack', 'stack.json', '--revision', '2'.repeat(40)], deps);
  assert.equal(run.code, 1);
  assert.match(run.out, /sfx-small-q8_0\.gguf: missing in the live listing/);
  assert.match(run.out, /music-small-f16\.gguf: sha256 stack a+\.\.\., live f+\.\.\./);
  assert.match(run.out, /music-small-q8_0\.gguf: bytes stack \d+, live \d+/);
  assert.match(run.out, /vocals-turbo-q8_0\.gguf: the live listing has no sha256/);
  assert.match(run.out, /the stack rows pin other revisions/);
  assert.equal(fs.readFileSync(stackFile, 'utf8'), before);
  assert.deepEqual(listing(cwd), ['stack.json']);
});

test('hf-fit --refresh refuses a bad repo id, an unknown repo without a revision, and reports a failed request', async t => {
  const cwd = useDir(t);
  const { deps, calls } = makeDeps(cwd, { fetch: async () => { throw new Error('offline'); } });
  assert.equal((await hfFit.runCli(['--refresh', 'not a repo', '--stack', stackPath('base')], deps)).code, 2);
  assert.equal((await hfFit.runCli(['--refresh', '../x/y', '--stack', stackPath('base')], deps)).code, 2);
  const missingRepo = await hfFit.runCli(['--refresh', 'someone/else', '--stack', stackPath('base')], deps);
  assert.equal(missingRepo.code, 1);
  assert.match(missingRepo.err, /no file rows in the stack/);
  assert.doesNotMatch(missingRepo.err, /--revision/);
  assert.equal((await hfFit.runCli(['--refresh', MIRROR, '--stack', stackPath('base'), '--revision', 'a..b'], deps)).code, 2);
  assert.equal((await hfFit.runCli(['--refresh', MIRROR, '--stack', stackPath('base'), '--sheet', sheetPath('nvidia-8')], deps)).code, 2);
  assert.equal(calls.fetch.length, 0);
  const down = await hfFit.runCli(['--refresh', MIRROR, '--stack', stackPath('base')], deps);
  assert.equal(down.code, 1);
  assert.doesNotMatch(down.err, /offline|\bat \w/);
  assert.deepEqual(listing(cwd), []);
});

// ------------------------------------------------------------------------------------------------ review findings regressions

test('safeRunner refuses .cmd and .bat shims on win32 without calling spawn', async () => {
  assert.equal(typeof lib.safeRunner, 'function');
  let spawned = false;
  const runner = lib.safeRunner({ PATH: 'C:\\bin' }, 'win32', {
    resolve: cmd => (cmd === 'uvx' ? 'C:\\bin\\uvx.cmd' : 'C:\\bin\\tar.bat'),
    spawnFn: () => { spawned = true; throw new Error('must not spawn'); },
  });
  for (const cmd of ['uvx', 'tar']) {
    const res = await runner(cmd, ['--version'], { timeoutMs: 5000 });
    assert.equal(res.status, 'refused', cmd);
    assert.match(res.reason, /\.cmd|\.bat|batch/i);
  }
  assert.equal(spawned, false);
});

test('safeRunner spawns with an argument array, no shell, and no token variables in the child environment (D24)', async () => {
  const { EventEmitter } = await import('node:events');
  const { PassThrough } = await import('node:stream');
  let seen = null;
  const runner = lib.safeRunner({ PATH: '/bin', HF_TOKEN: 'hf_secret', HUGGING_FACE_HUB_TOKEN: 'hf_secret2', GITHUB_TOKEN: 'gh', HF_TOKEN_PATH: '/x', HF_HOME: '/h' }, 'linux', {
    resolve: () => '/bin/uvx',
    spawnFn: (file, args, opts) => {
      seen = { file, args, opts };
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.unref = () => {};
      setImmediate(() => { child.stdout.end('ok'); child.emit('close', 0); });
      return child;
    },
  });
  const res = await runner('uvx', ['--from', 'huggingface_hub==2.4.0', 'hf', 'version'], { timeoutMs: 5000 });
  assert.equal(res.status, 'ok');
  assert.equal(seen.file, '/bin/uvx');
  assert.ok(Array.isArray(seen.args));
  assert.equal(seen.opts.shell, false);
  for (const key of ['HF_TOKEN', 'HUGGING_FACE_HUB_TOKEN', 'GITHUB_TOKEN']) assert.equal(key in seen.opts.env, false, key);
  assert.equal(seen.opts.env.HF_HOME, '/h');
  assert.equal(seen.opts.env.HF_TOKEN_PATH, '/x', 'the login file the user chose stays findable');
});

test('on Windows tar is always System32 tar.exe (bsdtar reads zip), never a tar found first on PATH', () => {
  const env = { SystemRoot: String.raw`C:\Windows`, PATH: String.raw`C:\Program Files\Git\usr\bin` };
  assert.equal(lib.resolveCommand('tar', env, 'win32').toLowerCase(), String.raw`c:\windows\system32\tar.exe`);
});

test('validateStack checks companion, minDriver, safe path segments and runtime owner/repo', () => {
  const stack = readJson(stackPath('base'));
  const build = stack.runtimes[0].builds.find(b => b.backend === 'cuda');
  build.minDriver = '580';
  build.companion = { asset: 'rt-cudart-win-x64.zip', bytes: 50000000, sha256: 'a'.repeat(64) };
  assert.deepEqual(lib.validateStack(stack), []);

  const badComp = structuredClone(stack);
  badComp.runtimes[0].builds[1].companion = { asset: '../bad.zip', bytes: -1, sha256: 'nope' };
  assert.ok(lib.validateStack(badComp).length > 0);

  const badDriver = structuredClone(stack);
  badDriver.runtimes[0].builds[1].minDriver = '580-beta';
  assert.ok(lib.validateStack(badDriver).length > 0);

  for (const mutate of [
    s => { s.modality = '../sound'; },
    s => { s.runtimes[0].id = 'a/b'; },
    s => { s.runtimes[0].tag = 'v1\\0'; },
    s => { s.runtimes[0].builds[0].asset = 'dir:file.zip'; },
    s => { s.runtimes[0].name = 'not-owner-repo'; },
    s => { s.runtimes[0].name = 'a/b/c'; },
  ]) {
    const bad = structuredClone(stack);
    mutate(bad);
    assert.ok(lib.validateStack(bad).length > 0);
  }
});

test('minDriver skips incompatible or driver-unknown builds and companion bytes enter setup, disk and page', async t => {
  const cwd = useDir(t);
  const compBytes = 200_000_000;
  const stackFile = derived(cwd, 'driver-comp', stack => {
    const cuda = stack.runtimes[0].builds.find(b => b.backend === 'cuda');
    cuda.minDriver = '580';
    cuda.companion = { asset: 'rt-cudart-win-x64.zip', bytes: compBytes, sha256: 'a'.repeat(64) };
  });
  // nvidia-8 has driver 560.94 (< 580) and vulkan present -> skips cuda, picks vulkan
  const older = await options(t, 'nvidia-8', 'x', [], 'music', { stackFile, cwd });
  assert.equal(card(older.result, 'A').picks[0].device, 'vulkan');

  // driver unknown -> skips build with minDriver
  const noDriverSheet = readJson(sheetPath('nvidia-8'));
  noDriverSheet.gpus[0].driver = null;
  const noDriverFile = writeJson(cwd, 'nodriver.json', noDriverSheet);
  const unknownDriver = await options(t, 'x', 'x', [], 'music', { sheetFile: noDriverFile, stackFile, cwd });
  assert.equal(card(unknownDriver.result, 'A').picks[0].device, 'vulkan');

  // driver 580.0 -> picks cuda and counts companion bytes in downloadBytes, setup minutes and disk check
  const newDriverSheet = readJson(sheetPath('nvidia-8'));
  newDriverSheet.gpus[0].driver = '580.0';
  const newDriverFile = writeJson(cwd, 'newdriver.json', newDriverSheet);
  const newer = await options(t, 'x', 'x', [], 'music', { sheetFile: newDriverFile, stackFile, cwd });
  const a = card(newer.result, 'A');
  assert.equal(a.picks[0].device, 'cuda');
  const stack = readJson(stackFile);
  const cuda = stack.runtimes[0].builds.find(b => b.backend === 'cuda');
  const pkgBytes = stack.entries[0].packages.find(p => p.id === a.picks[0].package).files[0].bytes;
  assert.equal(a.setup.downloadBytes, pkgBytes + cuda.bytes + compBytes);
  assert.equal(a.setup.minutes, Math.ceil((((pkgBytes + cuda.bytes + compBytes) / 1e9) * 8 * 1000) / 100 / 60) + 3);

  // low disk where model + build fits without companion, fails with companion
  const tightSheet = readJson(sheetPath('nvidia-8'));
  tightSheet.gpus[0].driver = '580.0';
  // 2.36 GB * 1.2 + 0.15 GB ~= 2.78 GiB, with +0.2 GB companion ~= 2.97 GiB; set freeDiskGiB = 2 -> disk no-fit on cuda
  tightSheet.freeDiskGiB = 2;
  const tightFile = writeJson(cwd, 'tight.json', tightSheet);
  const tight = await options(t, 'x', 'x', [], 'music', { sheetFile: tightFile, stackFile, cwd });
  assert.equal(card(tight.result, 'A').available, false);
  assert.match(card(tight.result, 'A').description, /\(disk\)/);

  // stack page renders companion
  const page = triage.renderStackPage(stack);
  assert.match(page, /rt-cudart-win-x64\.zip/);
  assert.match(page, /200000000/);
});

test('user-facing descriptions contain no precision tokens or .mjs file names while keeping device words', async t => {
  const forbidden = /\b(?:f16|bf16|f32|q8_0|q6_k|q5_k_m|q4_k_m|gguf)\b|\.mjs\b/i;
  for (const name of CLASSES) {
    const { result } = await options(t, name);
    for (const o of result.options) {
      assert.doesNotMatch(o.description, forbidden, `${name} card ${o.letter}`);
    }
    for (const o of result.askUser.options) {
      assert.doesNotMatch(o.description, forbidden, `${name} askUser ${o.label}`);
    }
    const descA = card(result, 'A').description;
    if (name === 'cpu-only-16') assert.match(descA, /running slowly on the processor/);
    else if (name === 'apple-silicon-16') assert.match(descA, /on the Apple graphics chip/);
    else assert.match(descA, /on the graphics card/);
  }
});

test('O9: verified is true only when every picked entry has a valid pilot for the machine class', async t => {
  const cwd = useDir(t);
  const goodPilot = { machineClass: 'nvidia-8gb', on: '2026-11-29', evidence: 'smoke and 10s clip ok' };

  const allPiloted = derived(cwd, 'piloted-all', stack => {
    stack.entries.find(e => e.id === 'sound.a.music-small').pilots = [goodPilot];
    stack.entries.find(e => e.id === 'sound.a.sfx-small').pilots = [goodPilot];
  });
  const okAll = await options(t, 'nvidia-8', 'x', [], 'music,sfx', { stackFile: allPiloted, cwd });
  assert.equal(card(okAll.result, 'A').verified, true);
  assert.doesNotMatch(card(okAll.result, 'A').description, /unverified on/);

  const partial = derived(cwd, 'piloted-part', stack => {
    stack.entries.find(e => e.id === 'sound.a.music-small').pilots = [goodPilot];
  });
  const resPart = await options(t, 'nvidia-8', 'x', [], 'music,sfx', { stackFile: partial, cwd });
  assert.equal(card(resPart.result, 'A').verified, false);
  assert.match(card(resPart.result, 'A').description, /unverified on nvidia-8gb/);

  for (const badPilot of [
    { machineClass: 'nvidia-8gb', on: '2026-02-30', evidence: 'bad date' },
    { machineClass: 'nvidia-8gb', on: '2026-11-29', evidence: '   ' },
    { machineClass: 'nvidia-8gb', evidence: 'missing date' },
    { machineClass: 'nvidia-24gb', on: '2026-11-29', evidence: 'wrong class' },
  ]) {
    const invalidFile = derived(cwd, 'piloted-bad', stack => {
      stack.entries.find(e => e.id === 'sound.a.music-small').pilots = [badPilot];
    });
    const resBad = await options(t, 'nvidia-8', 'x', [], 'music', { stackFile: invalidFile, cwd });
    assert.equal(card(resBad.result, 'A').verified, false);
    assert.match(card(resBad.result, 'A').description, /unverified on nvidia-8gb/);
  }
});

test('Intel Mac uses macos/x64/metal build (metal with dedicated GPU, else cpu) and Apple silicon never falls back to cpu', async t => {
  const cwd = useDir(t);
  const stackFile = derived(cwd, 'intel-mac-stack', stack => {
    stack.runtimes[0].builds.push({
      os: 'macos', arch: 'x64', backend: 'metal',
      asset: 'rt-macos-x64-metal.tar.gz', bytes: 65000000, sha256: '7'.repeat(64),
    });
  });

  // Integrated GPU Intel Mac -> cpu on macos/x64/metal build, available 16 - 4 = 12 GiB, fits-slow
  const integrated = await options(t, 'intel-mac-16', 'x', [], 'music,sfx', { stackFile, cwd });
  assert.equal(integrated.result.machineClass, 'cpu-only');
  assert.equal(integrated.result.device, 'cpu');
  const picksInt = card(integrated.result, 'A').picks;
  assert.equal(picksInt[0].device, 'cpu');
  assert.equal(picksInt[0].verdict, 'fits-slow');
  assert.equal(picksInt[0].availableGiB, 12);

  // Dedicated GPU Intel Mac with Metal present -> metal for fitting models, cpu fallback for larger
  const dedSheet = readJson(sheetPath('intel-mac-16'));
  dedSheet.gpus = [{ name: 'AMD Radeon Pro 5500M', vramGiB: 8, kind: 'dedicated', driver: null }];
  dedSheet.gpuBackends.metal = 'present';
  const dedFile = writeJson(cwd, 'intel-mac-ded.json', dedSheet);
  const dedicated = await options(t, 'x', 'x', [], 'music,sfx', { sheetFile: dedFile, stackFile, cwd });
  assert.equal(dedicated.result.machineClass, 'amd');
  const dedPicks = card(dedicated.result, 'A').picks;
  assert.equal(dedPicks.find(p => p.need === 'sfx').device, 'metal');
  assert.equal(dedPicks.find(p => p.need === 'sfx').verdict, 'fits');
  assert.equal(dedPicks.find(p => p.need === 'sfx').availableGiB, 8);
  assert.equal(dedPicks.find(p => p.need === 'music').precision, 'q8_0');
  assert.equal(dedPicks.find(p => p.need === 'music').device, 'metal');

  // Force music f16 only (> 8 GiB VRAM) -> falls back to cpu (12 GiB RAM) on same macos/x64/metal build
  const f16Only = derived(cwd, 'intel-mac-f16', stack => {
    stack.runtimes[0].builds.push({
      os: 'macos', arch: 'x64', backend: 'metal',
      asset: 'rt-macos-x64-metal.tar.gz', bytes: 65000000, sha256: '7'.repeat(64),
    });
    const m = stack.entries.find(e => e.id === 'sound.a.music-small');
    m.packages = m.packages.filter(p => p.precision === 'f16');
  });
  const fallbackCpu = await options(t, 'x', 'x', [], 'music', { sheetFile: dedFile, stackFile: f16Only, cwd });
  assert.equal(card(fallbackCpu.result, 'A').picks[0].device, 'cpu');
  assert.equal(card(fallbackCpu.result, 'A').picks[0].verdict, 'fits-slow');

  // Dedicated GPU Intel Mac without Metal present -> cpu
  const noMetalSheet = readJson(sheetPath('intel-mac-16'));
  noMetalSheet.gpus = [{ name: 'AMD Radeon Pro 5500M', vramGiB: 8, kind: 'dedicated', driver: null }];
  noMetalSheet.gpuBackends.metal = 'not determined';
  const noMetalFile = writeJson(cwd, 'intel-mac-nometal.json', noMetalSheet);
  const noMetal = await options(t, 'x', 'x', [], 'sfx', { sheetFile: noMetalFile, stackFile, cwd });
  assert.equal(card(noMetal.result, 'A').picks[0].device, 'cpu');
  assert.equal(card(noMetal.result, 'A').picks[0].verdict, 'fits-slow');

  // Apple silicon without a Metal build (even with a macos/arm64/cpu build) -> no runtime build
  const armCpuStack = derived(cwd, 'arm-cpu-only', stack => {
    stack.runtimes[0].builds = [{
      os: 'macos', arch: 'arm64', backend: 'cpu',
      asset: 'rt-macos-arm64-cpu.tar.gz', bytes: 65000000, sha256: '8'.repeat(64),
    }];
  });
  const appleNoMetal = await options(t, 'apple-silicon-16', 'x', [], 'music', { stackFile: armCpuStack, cwd });
  assert.equal(card(appleNoMetal.result, 'A').available, false);
  assert.match(card(appleNoMetal.result, 'A').description, /no runtime build/);
});

test('partial C is not recommended, B includes costNote, and A distinguishes D fallback from uncovered needs', async t => {
  const cwd = useDir(t);
  const cPartial = derived(cwd, 'c-partial', stack => {
    stack.entries = stack.entries.filter(e => e.option !== 'A');
    stack.entries.find(e => e.id === 'sound.b.elevenlabs').costNote = 'fixture service price';
  });
  const resC = await options(t, 'nvidia-8', 'x', ['--catalog', CATALOG], 'music,speech', { stackFile: cPartial, cwd });
  assert.ok(card(resC.result, 'C'));
  assert.deepEqual(recommended(resC.result), ['D']);
  assert.match(card(resC.result, 'B').description, /fixture service price/);

  const dSubset = derived(cwd, 'd-subset', stack => {
    stack.entries = stack.entries.filter(e => e.id !== 'sound.a.sfx-small' && e.id !== 'sound.a.speech-82m');
    stack.entries.find(e => e.option === 'D').tasks = ['music', 'sfx'];
  });
  const resD = await options(t, 'nvidia-8', 'x', [], 'music,sfx,speech', { stackFile: dSubset, cwd });
  const descA = card(resD.result, 'A').description;
  assert.match(descA, /sound effects fall back to option D/);
  assert.match(descA, /speech is not covered by this option/);
  assert.doesNotMatch(descA, /speech falls back to option D/);
});

test('hf-fit fitPackage enforces free disk and the D26 precision floor', async t => {
  const cwd = useDir(t);
  const lowSheet = readJson(sheetPath('nvidia-8'));
  lowSheet.freeDiskGiB = 2;
  const lowFile = writeJson(cwd, 'low-disk.json', lowSheet);
  const { deps } = makeDeps(cwd);
  const lowRun = await hfFit.runCli(['--sheet', lowFile, '--stack', stackPath('base'), '--json'], deps);
  assert.equal(lowRun.code, 0, lowRun.err);
  const lowTable = JSON.parse(lowRun.out);
  const q8 = lowTable.entries.find(e => e.id === 'sound.a.music-small').packages.find(p => p.id === 'music_small_q8_0');
  assert.equal(q8.verdict, 'no-fit');
  assert.equal(q8.reason, 'disk');

  const floorStack = derived(cwd, 'floor', stack => {
    stack.entries[0].packages.push({
      id: 'music_small_q3_k_m', precision: 'q3_k_m',
      files: [{ repo: MIRROR, revision: '1'.repeat(40), path: 'music-small-q3_k_m.gguf', bytes: 100_000_000, sha256: '1'.repeat(64) }],
    });
  });
  const floorRun = await hfFit.runCli(['--sheet', sheetPath('nvidia-8'), '--stack', floorStack, '--json'], deps);
  assert.equal(floorRun.code, 0, floorRun.err);
  const q3 = JSON.parse(floorRun.out).entries[0].packages.find(p => p.id === 'music_small_q3_k_m');
  assert.equal(q3.verdict, 'no-fit');
  assert.equal(q3.reason, 'precision');
});

test('isMainModule compares paths case-insensitively on win32 and case-sensitively elsewhere', () => {
  assert.equal(typeof lib.isMainModule, 'function');
  const modUrl = new URL('file:///C:/repo/scripts/lib.mjs').href;
  const realpathWin = p => (String(p).includes('alias') ? 'C:\\Repo\\Scripts\\lib.mjs' : 'c:\\repo\\scripts\\lib.mjs');
  assert.equal(lib.isMainModule(modUrl, { argv1: 'alias.mjs', platform: 'win32', realpath: realpathWin }), true);
  assert.equal(lib.isMainModule(modUrl, { argv1: 'alias.mjs', platform: 'linux', realpath: realpathWin }), false);
});

test('makeDownloader passes an AbortSignal timeout and removes .part on error', async t => {
  assert.equal(typeof lib.makeDownloader, 'function');
  const cwd = useDir(t);
  let gotInit = null;
  const dl = lib.makeDownloader(async (_url, init) => {
    gotInit = init;
    return { ok: false, status: 500, body: null };
  }, 5000);
  const part = path.join(cwd, 'file.part');
  await assert.rejects(() => dl('https://github.com/o/r/releases/download/b/a.bin', part), /download failed/);
  assert.equal(gotInit.redirect, 'manual');
  assert.ok(gotInit.signal instanceof AbortSignal);
  assert.equal(fs.existsSync(part), false);
});

test('triage options --addendum overlays only unknown sheet fields and refuses invalid addenda', async t => {
  const cwd = useDir(t);
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.gpuBackends.cuda = 'not determined';
  sheet.gpuBackends.vulkan = 'absent'; // already known -> must not be overwritten
  const uv = sheet.tools.find(x => x.name === 'uv');
  uv.status = 'not determined';
  uv.version = null;
  const sheetFile = writeJson(cwd, 'sheet.json', sheet);
  const addFile = writeJson(cwd, 'addendum.json', {
    format: 'system-specs-addendum/1',
    by: 'sound-designer',
    measuredAt: '2026-11-29T12:00:00Z',
    fields: {
      'gpuBackends.cuda': 'present',
      'gpuBackends.vulkan': 'present',
      'tools.uv': { status: 'present', version: '0.9.0' },
    },
  });
  const { deps } = makeDeps(cwd);
  const res = await triage.runCli(['options', '--sheet', sheetFile, '--stack', stackPath('base'), '--need', 'music', '--addendum', addFile, '--json'], deps);
  assert.equal(res.code, 0, res.err);
  const out = JSON.parse(res.out);
  assert.equal(card(out, 'A').picks[0].device, 'cuda');
  assert.deepEqual(card(out, 'A').setup.machineWide, []);
  assert.ok(out.notes.some(n => /measured by specialist, pending sheet update.*gpuBackends\.cuda.*tools\.uv/.test(n) && !n.includes('gpuBackends.vulkan')));

  const badFile = writeJson(cwd, 'bad-add.json', { format: 'wrong', by: 'x', measuredAt: '2026-11-29T12:00:00Z', fields: { freeMemoryGiB: 4 } });
  assert.equal((await triage.runCli(['options', '--sheet', sheetFile, '--stack', stackPath('base'), '--need', 'music', '--addendum', badFile], deps)).code, 2);
  assert.equal((await triage.runCli(['options', '--sheet', sheetFile, '--stack', stackPath('base'), '--need', 'music', '--addendum', '../outside.json'], deps)).code, 2);
});

test('multi-GPU picks the largest dedicated GPU with a present backend and matching runtime build', async t => {
  const cwd = useDir(t);
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.gpus = [
    { name: 'AMD Radeon RX 6900 XT', vramGiB: 16, kind: 'dedicated', driver: null },
    { name: 'NVIDIA GeForce RTX 3070', vramGiB: 8, kind: 'dedicated', driver: '560.94' },
  ];
  sheet.gpuBackends = { cuda: 'present', rocm: 'absent', vulkan: 'absent', metal: 'not applicable' };
  const sheetFile = writeJson(cwd, 'multi-gpu.json', sheet);
  const { result } = await options(t, 'x', 'base', [], 'music', { sheetFile, cwd });
  assert.equal(result.machineClass, 'nvidia-8gb');
  assert.equal(card(result, 'A').picks[0].device, 'cuda');
  assert.equal(card(result, 'A').picks[0].availableGiB, 8);
});

// ------------------------------------------------------------------------------------------------ option C points at the catalog

test('option C shows each catalog entry with the licence line and the caution as the catalog states them, copied from nowhere else', async t => {
  const { result, run } = await options(t, 'nvidia-8', 'base', ['--catalog', CATALOG], 'music,sfx');
  const c = card(result, 'C');
  assert.deepEqual(c.catalog.map(x => x.catalogEntry), ['example/music-banks', 'example/sfx-banks']);
  // The licence is resolved field by field: the entry first, then its source row.
  assert.equal(c.catalog[0].licenceLine, 'example/music-banks · MIT AND GPL-3.0-or-later · example-owner/banks-music@1111111');
  assert.equal(c.catalog[1].licenceLine, 'example/sfx-banks · MIT · example-owner/banks-sfx@2222222');
  assert.deepEqual(c.catalog.map(x => x.licenceClass), ['file-level-copyleft', 'permissive']);
  assert.deepEqual(c.catalog.map(x => x.copyleftQuestion), [true, false]);
  assert.ok(c.description.includes('music with example/music-banks (licence: example/music-banks · MIT AND GPL-3.0-or-later · example-owner/banks-music@1111111; a separate yes or no is asked for its copyleft files before anything is fetched)'), c.description);
  assert.ok(c.description.includes('sound effects with example/sfx-banks (licence: example/sfx-banks · MIT · example-owner/banks-sfx@2222222)'), c.description);
  assert.ok(c.description.includes('example/music-banks: Caution: the repository is days old and moves fast.'), c.description);
  assert.ok(c.description.includes('example/sfx-banks: Caution: this pin was taken when the repository was 7 days old.'), c.description);
  assert.deepEqual(c.notes, [
    'example/music-banks: MIT except scripts/host.py, which is GPL-3.0-or-later. Caution: the repository is days old and moves fast.',
    'example/sfx-banks: MIT. Caution: this pin was taken when the repository was 7 days old.',
  ]);
  const ask = result.askUser.options.find(o => o.label.startsWith('C.'));
  assert.equal(ask.description, c.description);
  assert.equal(JSON.parse(run.out).options.find(o => o.letter === 'C').available, true);
  // The stack holds only the pointer: no licence or caution text is copied into it.
  for (const e of readJson(stackPath('base')).entries.filter(x => x.option === 'C')) {
    assert.deepEqual(Object.keys(e).sort(), ['catalog', 'id', 'label', 'option', 'tasks']);
  }
});

test('option C leaves out a pointer the catalog cannot resolve or hides, with a plain note when none is left', async t => {
  const dir = useDir(t);
  const hidden = derived(dir, 'hidden', stack => {
    stack.entries = stack.entries.filter(e => e.option !== 'C' || e.tasks.includes('sfx'));
    stack.entries.find(e => e.option === 'C').catalog.entry = 'example/hidden-banks';
  });
  const res = await options(t, 'nvidia-8', 'x', ['--catalog', CATALOG], 'sfx', { stackFile: hidden, cwd: dir });
  assert.deepEqual(letters(res.result), ['A', 'B', 'D']);
  assert.ok(res.result.notes.includes('option C is left out: the external Skill catalog has no entry for sound effects'), res.result.notes.join('\n'));
  const missing = derived(dir, 'missing', stack => { stack.entries.find(e => e.option === 'C').catalog.entry = 'example/not-there'; });
  const res2 = await options(t, 'nvidia-8', 'x', ['--catalog', CATALOG], 'music,sfx', { stackFile: missing, cwd: dir });
  assert.deepEqual(card(res2.result, 'C').catalog.map(x => x.catalogEntry), ['example/sfx-banks']);
  const none = await options(t, 'nvidia-8', 'base', ['--catalog', CATALOG], 'speech');
  assert.ok(none.result.notes.includes('no external Skill covers speech'), none.result.notes.join('\n'));
});

test('the stack validation wants a catalog pointer on every option C entry', () => {
  const broken = readJson(stackPath('base'));
  delete broken.entries.find(e => e.option === 'C').catalog;
  assert.match(lib.validateStack(broken).join(), /option C needs a catalog pointer/);
});

test('printed options say needs in plain words and carry no doubled bracket', async t => {
  const { result, run } = await options(t, 'nvidia-8', 'base', ['--catalog', CATALOG], 'music,sfx,isolation');
  const a = card(result, 'A');
  assert.match(a.description, /^Open models make music with Music Small on the graphics card, sound effects with SFX Small on the graphics card/);
  assert.doesNotMatch(a.description, /\)\s*\(/);
  const text = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base'), '--need', 'music-vocals,isolation', '--catalog', CATALOG], makeDeps(useDir(t)).deps);
  assert.equal(text.code, 0, text.err);
  assert.doesNotMatch(text.out, /(?<![\w/.-])(?:sfx|music-vocals)(?![\w/.-])|(?<![\w/.-]|voice )isolation(?![\w/.-])/, 'no need id in the printed text');
  const said = [...result.notes, ...result.options.flatMap(o => [o.description, ...o.notes]),
    ...result.askUser.options.flatMap(o => [o.label, o.description]), result.askUser.question].join('\n');
  assert.ok(run.out.includes('"need": "sfx"'), 'the need key keeps its id in the data');
  assert.doesNotMatch(said, /(?<![\w/.-])(?:sfx|music-vocals)(?![\w/.-])|(?<![\w/.-]|voice )isolation(?![\w/.-])/, 'no need id in a card, note or ask-user field');
});

// ------------------------------------------------------------------------------------------------ needs per modality

test('needs are listed per modality: sound has transcription (speech to text) beside speech (text to speech)', () => {
  assert.deepEqual(lib.NEEDS_BY_MODALITY.sound, ['music', 'music-vocals', 'sfx', 'speech', 'transcription', 'word-times', 'isolation', 'music-cover']);
  assert.ok(lib.NEEDS.includes('transcription'));
  assert.equal(triage.NEED_NAMES.transcription, 'speech to text');
  assert.equal(triage.NEED_NAMES.speech, 'speech');
});

test('a transcription need with no stack entry is said in plain words and falls to no option', async t => {
  const { result } = await options(t, 'nvidia-8', 'base', [], 'transcription');
  const a = card(result, 'A');
  assert.equal(a.available, false);
  assert.match(a.description, /^Not suitable on this computer: no free model in the stack covers speech to text\.$/);
  assert.match(card(result, 'D').description, /^The bundled helpers do not cover speech to text;/);
  const said = [...result.notes, ...result.options.map(o => o.description)].join('\n');
  assert.doesNotMatch(said, /\btranscription\b/, 'the need id is never printed');
});

test('a need of another modality, or no known need, is a usage error that lists the needs of the stack', async t => {
  const { deps } = makeDeps(useDir(t));
  const other = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', stackPath('base'), '--need', 'music,video'], deps);
  assert.equal(other.code, 2);
  assert.match(other.err, /unknown need: video/);
  const help = await triage.runCli(['help'], deps);
  assert.match(help.out, /Needs, per modality: sound: music, music-vocals, sfx, speech, transcription, word-times, isolation/);
});

test('the stack validation refuses an entry task that is not a need of its modality', () => {
  const broken = readJson(stackPath('base'));
  broken.entries[0].tasks = ['music', 'video'];
  assert.match(lib.validateStack(broken).join(), /a task is not a sound need/);
  const free = readJson(stackPath('base'));
  free.modality = 'other';
  free.entries[0].tasks = ['anything'];
  assert.doesNotMatch(lib.validateStack(free).join(), /is not a/, 'a modality without a need list is not checked');
});

test('a held stack entry or helper needs a non-empty reason', () => {
  const stack = readJson(stackPath('base'));
  stack.entries[0].status = 'held';
  assert.match(lib.validateStack(stack).join(), /held.*reason/i);
  stack.entries[0].holdReason = 'Missing evidence';
  stack.helpers = [{
    task: 'upscaling', label: 'Fixture', status: 'held',
    source: 'fixture/upscaler', revision: 'v1.0.0', readOn: '2026-12-01',
    files: [{ path: 'fixture.zip', bytes: 42 }],
  }];
  assert.match(lib.validateStack(stack).join(), /held.*reason/i);
});

test('a held entry with a working package is never picked', async t => {
  const stackFile = derived(useDir(t), 'held', stack => {
    Object.assign(stack.entries.find(e => e.option === 'A' && e.tasks.includes('music')), {
      status: 'held', holdReason: 'Missing evidence',
    });
  });
  const { result } = await options(t, 'nvidia-24', 'base', [], NEEDS, { stackFile });
  assert.equal(card(result, 'A').picks.some(p => p.need === 'music'), false);
});

// ---- Plan 053: per-OS order in the triage card

function pythonPlatformStack() {
  const hash = 'a'.repeat(64);
  const revision = 'b'.repeat(40);
  const licence = { name: 'MIT', commercial: 'yes', url: 'https://example.org/licence' };
  const makeEntry = (id, label, repo, filePath) => ({
    id,
    option: 'A',
    label,
    tasks: ['3d-realistic'],
    maker: repo,
    makers: [repo],
    licence,
    runtime: 'python-tier',
    status: 'candidate',
    packages: [{ id: id.replace(/\W+/g, '_'), precision: 'f16', files: [{ repo, revision, path: filePath, bytes: 1000, sha256: hash }] }],
    python: {
      requires: '>=3.10',
      torchMin: '2.6.0',
      devices: ['cuda', 'cpu'],
      memory: { cudaGiB: 6, source: 'https://example.org/readme' },
      environmentBytes: { cuda: 6e9, mps: 2e9, cpu: 1.5e9 },
      code: { repo: 'example/code', commit: revision, licence, files: [{ path: 'model.py', bytes: 1, sha256: hash }] },
      requirements: {
        'windows-x86_64-cu126': { python: '3.10', index: 'https://download.pytorch.org/whl/cu126', packages: [{ name: 'example', version: '1.0', sha256: [hash] }] },
        'linux-x86_64-cu126': { python: '3.10', index: 'https://download.pytorch.org/whl/cu126', packages: [{ name: 'example', version: '1.0', sha256: [hash] }] },
      },
      runner: 'triposg-mc',
      cutout: 'birefnet',
    },
  });
  return {
    schema: lib.STACK_SCHEMA,
    modality: '3d',
    runtimes: [{ id: 'python-tier', name: 'astral-sh/uv', tag: 'python-tier', kind: 'python', setupMinutes: 30, builds: [] }],
    entries: [
      makeEntry('3d.a.way-x', 'Way X', 'example/way-x', 'model-x.safetensors'),
      makeEntry('3d.a.way-y', 'Way Y', 'example/way-y', 'model-y.safetensors'),
      { id: '3d.b.hosted', option: 'B', label: 'Hosted 3D', tasks: ['3d-realistic'] },
    ],
  };
}

test('per-OS order: withAlternativeOn returns the same stack when ids is empty or unaffected, transforms only named entries, and never mutates input', () => {
  const stack = readJson(stackPath('base'));
  const music = stack.entries.find(e => e.id === 'sound.a.music-small');
  const untouched = stack.entries.find(e => e.id === 'sound.a.sfx-small');
  music.alternativeOn = { windows: 'Another way (music)' };

  const snapshot = structuredClone(stack);
  assert.equal(lib.withAlternativeOn(stack, 'windows', []), stack);
  assert.equal(lib.withAlternativeOn(stack, 'windows', new Set()), stack);
  assert.equal(lib.withAlternativeOn(stack, 'linux', ['sound.a.music-small']), stack);
  assert.equal(lib.withAlternativeOn(stack, 'other', ['sound.a.music-small']), stack);

  const win = lib.withAlternativeOn(stack, 'windows', ['sound.a.music-small']);
  assert.notEqual(win, stack);
  assert.notEqual(win.entries, stack.entries);
  const winMusic = win.entries.find(e => e.id === music.id);
  const winUntouched = win.entries.find(e => e.id === untouched.id);
  assert.notEqual(winMusic, music);
  assert.equal(winMusic.alternative, 'Another way (music)');
  assert.equal(winUntouched, untouched);
  assert.deepEqual(stack, snapshot);
});

test('per-OS order: validateStack checks alternativeOn rules and per-OS copy invariants', () => {
  const valid = pythonPlatformStack();
  const vx = valid.entries.find(e => e.id === '3d.a.way-x');
  const vy = valid.entries.find(e => e.id === '3d.a.way-y');
  vx.alternative = 'Another way (X)';
  vx.offerAlone = true;
  vx.route = 'way-x';
  vy.route = 'way-y';
  vy.alternativeOn = { windows: 'Another way (Y)' };
  assert.deepEqual(lib.validateStack(valid), []);

  for (const [label, mutate, expected] of [
    ['alternativeOn with static alternative', s => {
      const e = s.entries.find(x => x.id === '3d.a.way-x');
      e.alternative = 'Static alt';
      e.route = 'way-x';
      e.alternativeOn = { windows: 'Other alt' };
    }, /^entry 3d\.a\.way-x: alternativeOn is only allowed on an option A entry without a static alternative label$/],
    ['alternativeOn on non-A entry', s => {
      s.entries.find(x => x.option === 'B').alternativeOn = { windows: 'Alt' };
    }, /^entry 3d\.b\.hosted: alternativeOn is only allowed on an option A entry without a static alternative label$/],
    ['unknown family in alternativeOn', s => {
      const y = s.entries.find(x => x.id === '3d.a.way-y');
      y.route = 'way-y';
      y.alternativeOn = { freebsd: 'Alt' };
    }, /^entry 3d\.a\.way-y: alternativeOn must map OS families \(windows, linux, macos\) to non-empty labels$/],
    ['empty label in alternativeOn', s => {
      const y = s.entries.find(x => x.id === '3d.a.way-y');
      y.route = 'way-y';
      y.alternativeOn = { windows: '   ' };
    }, /^entry 3d\.a\.way-y: alternativeOn must map OS families \(windows, linux, macos\) to non-empty labels$/],
    ['empty alternativeOn object', s => {
      const y = s.entries.find(x => x.id === '3d.a.way-y');
      y.route = 'way-y';
      y.alternativeOn = {};
    }, /^entry 3d\.a\.way-y: alternativeOn must map OS families \(windows, linux, macos\) to non-empty labels$/],
    ['non-object alternativeOn', s => {
      const y = s.entries.find(x => x.id === '3d.a.way-y');
      y.route = 'way-y';
      y.alternativeOn = ['windows'];
    }, /^entry 3d\.a\.way-y: alternativeOn must map OS families \(windows, linux, macos\) to non-empty labels$/],
    ['alternativeOn without route', s => {
      s.entries.find(x => x.id === '3d.a.way-y').alternativeOn = { windows: 'Alt' };
    }, /^entry 3d\.a\.way-y: an entry that becomes another way on a system must carry its own route$/],
    ['alternativeOn route shared with a static alternative', s => {
      const x = s.entries.find(e => e.id === '3d.a.way-x');
      x.alternative = 'Static alt';
      x.route = 'way-x';
      const y = s.entries.find(e => e.id === '3d.a.way-y');
      y.alternativeOn = { windows: 'Alt' };
      y.route = 'way-x';
    }, /^entry 3d\.a\.way-y: route way-x is shared with 3d\.a\.way-x; an alternative way needs a route of its own$/],
    ['alternativeOn route shared with another default way\'s route', s => {
      const z = structuredClone(s.entries.find(e => e.id === '3d.a.way-x'));
      z.id = '3d.a.way-z';
      z.packages[0].files[0].path = 'model-z.safetensors';
      s.entries.push(z);
      const y = s.entries.find(e => e.id === '3d.a.way-y');
      y.route = 'python-tier';
      y.alternativeOn = { windows: 'Alt' };
    }, /^entry 3d\.a\.way-y: route python-tier is shared with 3d\.a\.way-x; an alternative way needs a route of its own$/],
    ['alternativeOn in a stack with routeOrder', s => {
      s.routeOrder = [{ runtime: 'python-tier' }];
      const y = s.entries.find(e => e.id === '3d.a.way-y');
      y.route = 'way-y';
      y.alternativeOn = { windows: 'Alt' };
    }, /^entry 3d\.a\.way-y: alternativeOn cannot be used in a stack with routeOrder$/],
  ]) {
    const bad = pythonPlatformStack();
    mutate(bad);
    const errors = lib.validateStack(bad);
    assert.ok(errors.some(message => expected.test(message)), `${label}: ${errors.join('; ')}`);
  }

  const nonPythonAltOn = readJson(stackPath('base'));
  const np = nonPythonAltOn.entries.find(x => x.id === 'sound.a.music-small');
  np.route = 'music-alt';
  np.alternativeOn = { windows: 'Alt' };
  const npAltErrors = lib.validateStack(nonPythonAltOn);
  assert.ok(npAltErrors.some(msg => /^entry sound\.a\.music-small: alternativeOn is only allowed on an option A entry of a python runtime$/.test(msg)), npAltErrors.join('; '));

  // Per-family validation does not repeat a message the base pass already reported.
  const dedup = pythonPlatformStack();
  const dy = dedup.entries.find(e => e.id === '3d.a.way-y');
  dy.route = 'way-y';
  dy.alternativeOn = { windows: 'Another way (Y)' };
  dy.licence = { name: 'NC', commercial: 'no', offerForCompany: true, condition: 'personal only', url: 'https://example.org/lic' };
  const dedupErrors = lib.validateStack(dedup);
  const companyMsgs = dedupErrors.filter(m => /offerForCompany is not allowed on a Python runtime/.test(m));
  assert.equal(companyMsgs.length, 1, dedupErrors.join('; '));
  assert.equal(companyMsgs[0].startsWith('windows:'), false, companyMsgs[0]);
});

test('per-OS order: static alternatives may share a route id with each other and with a default way', () => {
  const stack = readJson(stackPath('base'));
  const speech = stack.entries.find(e => e.id === 'sound.a.speech-82m');
  const music = stack.entries.find(e => e.id === 'sound.a.music-small');
  speech.alternative = 'Another way (speech)';
  assert.ok(!lib.validateStack(stack).some(m => /an alternative way needs a route of its own/.test(m)), `shares with a default way: ${lib.validateStack(stack).join('; ')}`);
  for (const e of stack.entries.filter(e => e.option === 'A' && e.runtime === speech.runtime)) e.alternative = 'Another way (' + e.id + ')';
  assert.ok(!lib.validateStack(stack).some(m => /an alternative way needs a route of its own/.test(m)), `alternatives only: ${lib.validateStack(stack).join('; ')}`);
  assert.equal(music.runtime, speech.runtime);
});

test('per-OS order: all four shipped stacks validate without errors', () => {
  const stacksDir = new URL('../../registry/skills/creative-tech-triage/references/stacks/', import.meta.url);
  for (const name of ['3d.json', 'image.json', 'sound.json', 'video.json']) {
    const stack = JSON.parse(fs.readFileSync(new URL(name, stacksDir), 'utf8'));
    assert.deepEqual(lib.validateStack(stack), [], name);
  }
});

test('per-OS order: stack page shows the alternativeOn line with the same-model offerAlone entry and changes nothing else', () => {
  const stack = JSON.parse(fs.readFileSync(new URL('../../registry/skills/creative-tech-triage/references/stacks/3d.json', import.meta.url), 'utf8'));
  const line = 'On Windows: shown as another way; TripoSG without a compile step comes first.';
  const page = triage.renderStackPage(stack);
  assert.ok(page.includes(line), 'expected page line');
  assert.doesNotMatch(page, /On Windows: the default way/);
  const plainStack = structuredClone(stack);
  delete plainStack.entries.find(e => e.id === '3d.a.triposg').alternativeOn;
  const plainPage = triage.renderStackPage(plainStack);
  assert.equal(page.replace(`\n${line}`, ''), plainPage);
});

test('per-OS order: sheet with no or unknown os.family and partial-need alternativeOn both keep the static card', () => {
  const shipped = JSON.parse(fs.readFileSync(new URL('../../registry/skills/creative-tech-triage/references/stacks/3d.json', import.meta.url), 'utf8'));
  const shippedStatic = structuredClone(shipped);
  for (const entry of shippedStatic.entries) delete entry.alternativeOn;
  const noTrellis = structuredClone(shipped);
  noTrellis.entries = noTrellis.entries.filter(e => e.id !== '3d.a.trellis2');
  delete noTrellis.entries.find(e => e.id === '3d.a.triposg-nocompile').python.fallback;
  const noTrellisStatic = structuredClone(noTrellis);
  for (const entry of noTrellisStatic.entries) delete entry.alternativeOn;

  for (const osMode of ['other', 'missing']) {
    const sheet = readJson(sheetPath('nvidia-16'));
    if (osMode === 'other') sheet.os.family = 'other';
    else delete sheet.os.family;
    const fullRes = triage.buildOptions({ sheet, stack: shipped, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'no' });
    const fullStaticRes = triage.buildOptions({ sheet, stack: shippedStatic, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'no' });
    assert.deepEqual(fullRes, fullStaticRes, `full ${osMode}`);
    assert.equal(triage.renderOptions(fullRes), triage.renderOptions(fullStaticRes), `full ${osMode} text`);

    const ntRes = triage.buildOptions({ sheet, stack: noTrellis, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'no' });
    const ntStaticRes = triage.buildOptions({ sheet, stack: noTrellisStatic, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'no' });
    assert.deepEqual(ntRes, ntStaticRes, `noTrellis ${osMode}`);
    assert.equal(ntRes.routeAlone, undefined, `noTrellis ${osMode}`);
  }

  const syn = pythonPlatformStack();
  const early = structuredClone(syn.entries[0]);
  early.id = '3d.a.early';
  early.label = 'Early Scene';
  early.tasks = ['3d-scene'];
  early.packages[0].files[0].path = 'early.safetensors';
  const compile = syn.entries[0];
  compile.id = '3d.a.compile';
  compile.label = 'Compile Way';
  compile.tasks = ['3d-scene', '3d-realistic'];
  compile.route = 'way-compile';
  compile.alternativeOn = { windows: 'Another way (compile)' };
  const nocompile = syn.entries[1];
  nocompile.id = '3d.a.nocompile';
  nocompile.label = 'No-Compile Way';
  nocompile.tasks = ['3d-realistic'];
  nocompile.alternative = 'Another way (nocompile)';
  nocompile.offerAlone = true;
  nocompile.route = 'way-nocompile';
  syn.entries = [early, compile, nocompile];
  assert.deepEqual(lib.validateStack(syn), []);

  const winSheet = readJson(sheetPath('nvidia-16'));
  winSheet.os.family = 'windows';
  // Compile wins 3d-realistic statically, but NOT 3d-scene (won by early), so keep the static card.
  const partial = triage.buildOptions({ sheet: winSheet, stack: syn, needs: ['3d-scene', '3d-realistic'], use: 'personal', regionEuUkKr: 'no' });
  assert.deepEqual(card(partial, 'A').picks.map(p => [p.need, p.entry]), [['3d-scene', '3d.a.early'], ['3d-realistic', '3d.a.compile']]);
  assert.equal(partial.routeAlone, undefined);

  // When only 3d-realistic is asked, compile wins every asked need it serves, so Windows demotes it.
  const onlyRealistic = triage.buildOptions({ sheet: winSheet, stack: syn, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'no' });
  assert.deepEqual(card(onlyRealistic, 'A').picks.map(p => p.entry), ['3d.a.nocompile']);
  assert.deepEqual(onlyRealistic.routeAlone, [{ route: 'way-nocompile', label: 'Another way (nocompile)', entry: '3d.a.nocompile' }]);
  assert.deepEqual(card(onlyRealistic, 'A').alternatives.map(a => [a.route, a.picks.map(p => p.entry)]), [['way-compile', ['3d.a.compile']]]);
});

test('per-OS order: on Windows the demoted way stays the pick when the way that would take its place does not fit', () => {
  const syn = pythonPlatformStack();
  const early = structuredClone(syn.entries[0]);
  early.id = '3d.a.early';
  early.label = 'Early Scene';
  early.tasks = ['3d-scene'];
  early.packages[0].files[0].path = 'early.safetensors';
  const compile = syn.entries[0];
  compile.id = '3d.a.compile';
  compile.label = 'Compile Way';
  compile.tasks = ['3d-scene', '3d-realistic'];
  compile.route = 'way-compile';
  compile.alternativeOn = { windows: 'Another way (compile)' };
  const nocompile = syn.entries[1];
  nocompile.id = '3d.a.nocompile';
  nocompile.label = 'No-Compile Way';
  nocompile.tasks = ['3d-realistic'];
  nocompile.alternative = 'Another way (nocompile)';
  nocompile.offerAlone = true;
  nocompile.route = 'way-nocompile';
  nocompile.python.memory.cudaGiB = 32;
  syn.entries = [early, compile, nocompile];
  assert.deepEqual(lib.validateStack(syn), []);

  const plain = structuredClone(syn);
  delete plain.entries.find(e => e.id === '3d.a.compile').alternativeOn;

  const winSheet = readJson(sheetPath('nvidia-16'));
  winSheet.os.family = 'windows';
  const res = triage.buildOptions({ sheet: winSheet, stack: syn, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'no' });
  const expected = triage.buildOptions({ sheet: winSheet, stack: plain, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'no' });
  assert.deepEqual(res, expected);
  assert.equal(triage.renderOptions(res), triage.renderOptions(expected));
  assert.deepEqual(card(res, 'A').picks.map(p => [p.need, p.entry]), [['3d-realistic', '3d.a.compile']]);
  assert.equal(res.routeAlone, undefined);
});

test("per-OS order: on Windows the static card stays when a later default way would take the demoted way's need", () => {
  const syn = pythonPlatformStack();
  const compile = syn.entries[0];
  compile.id = '3d.a.compile';
  compile.label = 'Compile Way';
  compile.tasks = ['3d-realistic'];
  compile.route = 'way-compile';
  compile.alternativeOn = { windows: 'Another way (compile)' };
  const nocompile = syn.entries[1];
  nocompile.id = '3d.a.nocompile';
  nocompile.label = 'No-Compile Way';
  nocompile.tasks = ['3d-realistic'];
  nocompile.alternative = 'Another way (nocompile)';
  nocompile.offerAlone = true;
  nocompile.route = 'way-nocompile';
  const later = structuredClone(syn.entries[0]);
  delete later.route;
  delete later.alternativeOn;
  later.id = '3d.a.later';
  later.label = 'Later Default Way';
  later.tasks = ['3d-realistic'];
  later.maker = 'example/later';
  later.makers = ['example/later'];
  later.packages = [{ id: '3d_a_later', precision: 'f16', files: [{ ...later.packages[0].files[0], repo: 'example/later', path: 'model-later.safetensors' }] }];
  later.python.code.repo = 'example/other-code';
  syn.entries = [compile, nocompile, later];
  assert.deepEqual(lib.validateStack(syn), []);

  const plain = structuredClone(syn);
  delete plain.entries.find(e => e.id === '3d.a.compile').alternativeOn;

  const winSheet = readJson(sheetPath('nvidia-16'));
  winSheet.os.family = 'windows';
  const res = triage.buildOptions({ sheet: winSheet, stack: syn, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'no' });
  const expected = triage.buildOptions({ sheet: winSheet, stack: plain, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'no' });
  assert.deepEqual(res, expected);
  assert.equal(triage.renderOptions(res), triage.renderOptions(expected));
  assert.deepEqual(card(res, 'A').picks.map(p => [p.need, p.entry]), [['3d-realistic', '3d.a.compile']]);
  assert.equal(res.routeAlone, undefined);
});
