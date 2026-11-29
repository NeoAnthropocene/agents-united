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

/** Run `triage options --json` on a fixture sheet and stack; returns the parsed result and the raw run. */
async function options(t, sheet, stack = 'base', extra = [], need = NEEDS, over = {}) {
  const cwd = over.cwd ?? useDir(t);
  const { deps, calls } = makeDeps(cwd);
  const sheetFile = over.sheetFile ?? sheetPath(sheet);
  const stackFile = over.stackFile ?? stackPath(stack);
  const run = await triage.runCli(['options', '--sheet', sheetFile, '--stack', stackFile, '--need', need, '--json', ...extra], deps);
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
  for (const name of [...CLASSES, 'unknown-memory']) {
    const text = fs.readFileSync(sheetPath(name), 'utf8');
    const read = specs.readSheet(JSON.parse(text));
    assert.ok(read, name);
    assert.equal(read.schema, 4, name);
    assert.doesNotMatch(text, LEAK, name);
  }
});

test('every synthetic stack passes the stack validation and carries pinned-looking revisions', () => {
  for (const name of ['base', 'c-available', 'region-excluded', 'ask-us', 'noncommercial', 'big', 'no-build']) {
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
    assert.deepEqual(letters(result), ['A', 'B', 'D']); // C is dropped: no catalog entry is available yet
    assert.deepEqual(recommended(result), ['A']);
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
  assert.deepEqual(ask.options.filter(o => /\(Recommended\)$/.test(o.label)).map(o => o.label[0]), ['A']);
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
  assert.match(run.out, /A\. Open models on this computer \[recommended\]/);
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
  assert.deepEqual(result.askUser.options.map(o => o.label[0]), ['B', 'D']);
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
  assert.ok(without.result.notes.includes('external Skills for sound arrive with SND-2'));
  const withC = await options(t, 'nvidia-24', 'c-available', [], 'music');
  assert.deepEqual(letters(withC.result), ['A', 'B', 'C', 'D']);
  assert.equal(card(withC.result, 'C').available, true);
  assert.deepEqual(recommended(withC.result), ['A']);
  assert.deepEqual(withC.result.askUser.options.map(o => o.label[0]), ['A', 'B', 'C', 'D']);
});

test('without a usable option A the recommendation goes to C when it is available', async t => {
  const dir = useDir(t);
  const stackFile = derived(dir, 'c-only', stack => {
    stack.entries = stack.entries.filter(e => e.option !== 'A');
    stack.entries.filter(e => e.option === 'C').forEach(e => { e.available = true; });
  });
  const { result } = await options(t, 'nvidia-8', 'x', [], 'music', { stackFile, cwd: dir });
  assert.equal(card(result, 'A').available, false);
  assert.deepEqual(recommended(result), ['C']);
  assert.deepEqual(result.askUser.options.map(o => o.label[0]), ['B', 'C', 'D']);
});

test('option B is recommended only for a need no A entry covers that a connected service covers', async t => {
  const dir = useDir(t);
  const stackFile = derived(dir, 'no-a', stack => { stack.entries = stack.entries.filter(e => e.option !== 'A'); });
  const unconnected = await options(t, 'nvidia-8', 'x', [], 'speech', { stackFile, cwd: dir });
  assert.deepEqual(recommended(unconnected.result), ['D']);
  assert.equal(card(unconnected.result, 'B').available, false);
  assert.match(card(unconnected.result, 'B').needsStep, /connect ElevenLabs with your own key, about 5 minutes and a restart of the session/);
  const connected = await options(t, 'nvidia-8', 'x', ['--connected', 'elevenlabs'], 'speech', { stackFile, cwd: dir });
  assert.deepEqual(recommended(connected.result), ['B']);
  assert.equal(card(connected.result, 'B').available, true);
  assert.equal(card(connected.result, 'B').needsStep, null);
});

test('B is never recommended over a full A even when connected', async t => {
  const { result } = await options(t, 'nvidia-8', 'base', ['--connected', 'elevenlabs,fish-audio']);
  assert.deepEqual(recommended(result), ['A']);
  assert.equal(card(result, 'B').available, true);
});

test('mixed cover: A is recommended when it covers part of the needs and the rest falls back to D', async t => {
  const dir = useDir(t);
  const stackFile = derived(dir, 'no-isolator', stack => { stack.entries = stack.entries.filter(e => e.id !== 'sound.a.isolator'); });
  const { result } = await options(t, 'nvidia-8', 'x', [], 'music,isolation', { stackFile, cwd: dir });
  assert.deepEqual(recommended(result), ['A']);
  assert.match(card(result, 'A').description, /isolation falls back to option D/);
});

test('a GPU machine whose picks are slow is not given a full A recommendation, but the mixed rule still offers A', async t => {
  const cwd = useDir(t);
  const stackFile = derived(cwd, 'only-f16', stack => {
    const music = stack.entries.find(e => e.id === 'sound.a.music-small');
    music.packages = music.packages.filter(p => p.precision === 'f16');
  });
  const { result } = await options(t, 'nvidia-8', 'x', [], 'music', { stackFile, cwd });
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
  assert.deepEqual(Object.keys(init ?? {}), ['headers']);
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
  assert.equal((await hfFit.runCli(['--refresh', 'someone/else', '--stack', stackPath('base')], deps)).code, 2);
  assert.equal((await hfFit.runCli(['--refresh', MIRROR, '--stack', stackPath('base'), '--revision', 'a..b'], deps)).code, 2);
  assert.equal((await hfFit.runCli(['--refresh', MIRROR, '--stack', stackPath('base'), '--sheet', sheetPath('nvidia-8')], deps)).code, 2);
  assert.equal(calls.fetch.length, 0);
  const down = await hfFit.runCli(['--refresh', MIRROR, '--stack', stackPath('base')], deps);
  assert.equal(down.code, 1);
  assert.doesNotMatch(down.err, /offline|\bat \w/);
  assert.deepEqual(listing(cwd), []);
});
