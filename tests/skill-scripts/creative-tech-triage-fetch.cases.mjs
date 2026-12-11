import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import * as fit3d from '../../registry/skills/creative-tech-triage/scripts/fit-3d.mjs';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import {
  LEAK, MIRROR, here, listing, byteListing, makeDeps, ok, readJson, sheetPath, stackPath, useDir, withoutListings, writeJson,
} from '../fixtures/creative-tech-triage/helpers.mjs';

const HUB = '1.2.3';
const MUSIC = 'sound.a.music-small';
const SPEECH = 'sound.a.speech-82m';
const ACCEPTED = (id, licence = 'Example Community Licence', on = '2026-11-29') => ({ entry: id, licence, on });
const RECORD = (over = {}) => ({ pick: 'A', answeredBy: 'user', licenceAccepted: [ACCEPTED(MUSIC), ACCEPTED(SPEECH, 'MIT')], ...over });

/** A project folder with its record; `stack` is the stack object written beside it. */
function project(t, { record = RECORD(), stack = readJson(stackPath('base')), withRecord = true } = {}) {
  const cwd = useDir(t);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  if (withRecord) writeJson(cwd, 'proj/media/project.json', { triage: { sound: record } });
  else fs.mkdirSync(path.join(cwd, 'proj'));
  return { cwd, stackFile, stack };
}

const rowsOf = stack => new Map(stack.entries.filter(e => e.option === 'A').flatMap(e => e.packages).flatMap(p => p.files)
  .map(f => [`${f.repo}/${f.path}`, f]));

/**
 * A fake of uvx, tar and the downloader: `hf models info` answers the gated flag; `hf download` writes a small stand-in file and
 * remembers the size and hash that a verified copy would have (or the ones in `corrupt`); nothing real is ever run.
 */
function fakes(stack, { gated = {}, corrupt = {}, runtimeCorrupt = null, hubVersion = stack.hubVersion ?? HUB } = {}) {
  const store = new Map();
  const rows = rowsOf(stack);
  const builds = new Map(stack.runtimes.flatMap(r => r.builds.flatMap(b => b.companion ? [[b.asset, b], [b.companion.asset, b.companion]] : [[b.asset, b]])));
  const log = [];
  return {
    store, log,
    run: async (cmd, args, opts) => {
      log.push([cmd, args[args.indexOf('hf') + 1] ?? args[0]]);
      assert.ok(Array.isArray(args), 'argument array');
      assert.ok(Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0, 'a timeout');
      if (cmd === 'tar') return ok();
      assert.equal(cmd, 'uvx');
      const at = args.indexOf('hf');
      assert.deepEqual(args.slice(0, at), ['--from', `huggingface_hub==${hubVersion}`]);
      if (args[at + 1] === 'models') {
        assert.deepEqual(args.slice(at + 1, at + 3), ['models', 'info']);
        const repo = args[at + 3];
        assert.equal(args[at + 4], '--revision');
        assert.match(args[at + 5], /^[0-9a-f]{40}$/);
        assert.deepEqual(args.slice(at + 6), ['--expand', 'gated']);
        return ok(JSON.stringify({ id: repo, gated: Object.hasOwn(gated, repo) ? gated[repo] : false }));
      }
      assert.equal(args[at + 1], 'download');
      const [repo, file] = [args[at + 2], args[at + 3]];
      assert.equal(args[at + 4], '--revision');
      assert.match(args[at + 5], /^[0-9a-f]{40}$/);
      assert.equal(args[at + 6], '--local-dir');
      const row = rows.get(`${repo}/${file}`);
      const target = path.join(args[at + 7], ...file.split('/'));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, 'stand-in');
      store.set(target, { bytes: row.bytes, sha256: row.sha256, ...(corrupt[file] ?? {}) });
      return ok();
    },
    download: async (url, dest) => {
      const asset = decodeURIComponent(url.split('/').pop());
      fs.writeFileSync(dest, 'stand-in');
      store.set(dest, { bytes: builds.get(asset).bytes, sha256: builds.get(asset).sha256, ...(runtimeCorrupt ?? {}) });
    },
    hashFile: async file => {
      const found = store.get(file);
      if (!found) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return found;
    },
  };
}

function setup(t, options = {}) {
  const p = project(t, options.project);
  const f = fakes(p.stack, options.fakes);
  const rename = (from, to) => {
    fs.renameSync(from, to);
    if (f.store.has(from)) { f.store.set(to, f.store.get(from)); f.store.delete(from); }
  };
  const listArchive = async () => ({ members: [{ name: 'bin/runtime', type: 'file' }] }); // stand-in archives; real listing: hardening cases
  const { deps, calls } = makeDeps(p.cwd, { run: f.run, download: f.download, hashFile: f.hashFile, rename, listArchive });
  const fetch = (extra = []) => fetchStack.runCli(['--stack', p.stackFile, '--project', 'proj', '--hub-version', HUB, ...extra], deps);
  return { ...p, f, deps, calls, fetch };
}

const downloads = calls => calls.run.filter(([cmd, args]) => cmd === 'uvx' && args.includes('download'));
const noDownload = calls => assert.equal(downloads(calls).length + calls.download.length, 0);

// ------------------------------------------------------------------------------------------------ the refusals (nothing is written)

async function refused(t, options, extra, pattern, { network = false } = {}) {
  const s = setup(t, options);
  const before = listing(s.cwd);
  const run = await s.fetch(extra);
  assert.equal(run.code, 2, run.out + run.err);
  assert.match(run.err, pattern);
  assert.deepEqual(listing(s.cwd), before, 'a refusal writes nothing');
  assert.doesNotMatch(run.err + run.out, LEAK);
  assert.ok(!(run.err + run.out).includes(s.cwd));
  noDownload(s.calls);
  if (!network) assert.equal(s.calls.run.length, 0, 'refused before any process');
  return s;
}

test('D20: no project record and no recorded pick are refused', async t => {
  await refused(t, { project: { withRecord: false } }, ['--entry', MUSIC], /no project record yet/);
  const s = setup(t);
  writeJson(s.cwd, 'proj/media/project.json', { triage: { other: {} } });
  const run = await s.fetch(['--entry', MUSIC]);
  assert.equal(run.code, 2);
  assert.match(run.err, /no triage\.sound answer/);
  noDownload(s.calls);
});

test('D20: a pick that is not option A is refused', async t => {
  for (const pick of ['B', 'C', 'D', null, undefined]) {
    await refused(t, { project: { record: RECORD({ pick }) } }, ['--entry', MUSIC], /recorded pick is not option A/);
  }
});

test('D20: an answer that came from a timeout, or from no one, is not consent', async t => {
  for (const answeredBy of ['timeout', 'assistant', undefined]) {
    await refused(t, { project: { record: RECORD({ answeredBy }) } }, ['--entry', MUSIC], /not come from the user/);
  }
});

// ------------------------------------------------------------------------------------------------ company use of a non-commercial licence, any runtime

const NC_NAME = 'Example NC Licence';
const NC_ROUTE = 'nc-alt-route';

/** The base stack with the speech entry (a plain, non-Python runtime) under a licence that says commercial use "no". */
function ncStack({ offer = false } = {}) {
  const stack = readJson(stackPath('base'));
  const entry = stack.entries.find(e => e.id === SPEECH);
  entry.licence = { name: NC_NAME, spdx: null, url: 'https://example.invalid/licence', commercial: 'no', condition: 'research and personal use only', revenueLimitUsd: null, credit: null, excludesRegions: [] };
  if (offer) {
    entry.licence.offerForCompany = true;
    entry.alternative = 'Non-commercial alternative for speech, untested';
    entry.route = NC_ROUTE;
  }
  return stack;
}
const ncRecord = (over = {}) => RECORD({ licenceAccepted: [ACCEPTED(SPEECH, NC_NAME)], ...over });

test('company use of a commercial "no" licence is refused on a non-Python runtime, from the record or from the triage side', async t => {
  const pattern = /the licence Example NC Licence of Speech 82M does not allow company use/;
  await refused(t, { project: { stack: ncStack(), record: ncRecord({ use: 'company' }) } }, ['--entry', SPEECH], pattern);
  const s = setup(t, { project: { stack: ncStack(), record: ncRecord() } });
  writeJson(s.cwd, 'proj/media/project.json', { triage: { use: 'company', sound: ncRecord() } });
  const run = await s.fetch(['--entry', SPEECH]);
  assert.equal(run.code, 2, run.out + run.err);
  assert.match(run.err, pattern);
  assert.doesNotMatch(run.err + run.out, LEAK);
  noDownload(s.calls);
});

const exactRefusal = text => new RegExp(`^refused: ${text.replaceAll('.', '\\.')}\\n?$`);

test('a stale personal answer in the sound record does not hide a company answer at the top level', async t => {
  const s = setup(t, { project: { stack: ncStack(), record: ncRecord() } });
  writeJson(s.cwd, 'proj/media/project.json', { triage: { use: 'company', sound: ncRecord({ use: 'personal' }) } });
  const run = await s.fetch(['--entry', SPEECH]);
  assert.equal(run.code, 2, run.out + run.err);
  assert.match(run.err, exactRefusal('the licence Example NC Licence of Speech 82M does not allow company use'));
  noDownload(s.calls);
});

test('a company batch is refused for the entry whose licence says commercial "no", also when it comes second', async t => {
  const stack = ncStack();
  const ok1 = 'sound.a.sfx-small';
  const record = ncRecord({ use: 'company', licenceAccepted: [ACCEPTED(ok1, 'Example Open Licence'), ACCEPTED(SPEECH, NC_NAME)] });
  await refused(t, { project: { stack, record } }, ['--entry', ok1, '--entry', SPEECH], exactRefusal('the licence Example NC Licence of Speech 82M does not allow company use'));
});

test('a secondary licence that says commercial "no" refuses company use and names that licence', async t => {
  const stack = ncStack();
  const entry = stack.entries.find(e => e.id === SPEECH);
  const secondary = entry.licence;
  entry.licence = { ...secondary, name: 'MIT', spdx: 'MIT', commercial: 'yes', condition: null };
  entry.makers = [entry.maker, 'helperco/helper-model'];
  entry.licences = { 'helperco/helper-model': secondary };
  const record = ncRecord({ use: 'company', licenceAccepted: [ACCEPTED(SPEECH, 'MIT'), ACCEPTED(SPEECH, NC_NAME)] });
  await refused(t, { project: { stack, record } }, ['--entry', SPEECH], exactRefusal('the licence Example NC Licence of Speech 82M does not allow company use'));
});

test('a commercial "no" licence on a non-Python runtime needs a recorded use answer', async t => {
  const pattern = /the licence Example NC Licence of Speech 82M does not allow commercial use and the use answer is missing; record use and region answers through the triage first/;
  await refused(t, { project: { stack: ncStack(), record: ncRecord() } }, ['--entry', SPEECH], pattern);
  await refused(t, { project: { stack: ncStack(), record: ncRecord({ use: 'both' }) } }, ['--entry', SPEECH], pattern);
});

test('an explicit null use answer at the top level reads as missing, also beside a personal sound answer', async t => {
  const s = setup(t, { project: { stack: ncStack(), record: ncRecord() } });
  writeJson(s.cwd, 'proj/media/project.json', { triage: { use: null, sound: ncRecord({ use: 'personal' }) } });
  const run = await s.fetch(['--entry', SPEECH]);
  assert.equal(run.code, 2, run.out + run.err);
  assert.match(run.err, exactRefusal('the licence Example NC Licence of Speech 82M does not allow commercial use and the use answer is missing; record use and region answers through the triage first'));
  noDownload(s.calls);
});

test('personal use of a commercial "no" licence goes ahead, and so does the offered alternative for company use', async t => {
  const personal = setup(t, { project: { stack: ncStack(), record: ncRecord({ use: 'personal' }) } });
  const a = await personal.fetch(['--entry', SPEECH, '--dry-run']);
  assert.equal(a.code, 0, a.err);
  const offered = setup(t, { project: { stack: ncStack({ offer: true }), record: ncRecord({ use: 'company', route: NC_ROUTE }) } });
  const b = await offered.fetch(['--entry', SPEECH, '--dry-run']);
  assert.equal(b.code, 0, b.err);
  assert.match(b.out, /dry run/);
});

test('D22: an entry without an accepted licence is refused, also when another entry was accepted', async t => {
  await refused(t, { project: { record: RECORD({ licenceAccepted: [] }) } }, ['--entry', MUSIC], /has not been accepted/);
  await refused(t, { project: { record: RECORD({ licenceAccepted: undefined }) } }, ['--entry', MUSIC], /has not been accepted/);
  await refused(t, { project: { record: RECORD({ licenceAccepted: [ACCEPTED(SPEECH)] }) } }, ['--entry', MUSIC], /has not been accepted/);
  await refused(t, {}, ['--entry', `${MUSIC},sound.a.sfx-small`], /licence of SFX Small has not been accepted/);
});

test('D23: a repository that is neither the maker, the allowed list nor the audio.cpp mirror is refused', async t => {
  for (const repo of ['randomuser/model', 'audio-cpp/another-repo', 'makerco2/music-small', 'Unsloth/x']) {
    const stack = readJson(stackPath('base'));
    stack.entries.find(e => e.id === MUSIC).packages.forEach(p => p.files.forEach(f => { f.repo = repo; }));
    await refused(t, { project: { stack } }, ['--entry', MUSIC], /not from the maker or an allowed source/);
  }
});

test('D23: the maker, the allowed owners and the exact audio.cpp mirror pass the owner check', async t => {
  for (const repo of ['makerco/music-small', 'unsloth/anything', 'city96/x', 'QuantStack/y', 'timm/z', 'leejet/w', 'Comfy-Org/v', MIRROR]) {
    const stack = readJson(stackPath('base'));
    stack.entries.find(e => e.id === MUSIC).packages.forEach(p => p.files.forEach(f => { f.repo = repo; }));
    const s = setup(t, { project: { stack } });
    const run = await s.fetch(['--entry', MUSIC, '--dry-run']);
    assert.equal(run.code, 0, `${repo}: ${run.err}`);
  }
});

test('D23: a revision that is not a 40-character commit (a branch) is refused', async t => {
  for (const revision of ['main', 'v1.0', 'abc123', 'B'.repeat(40), `${'b'.repeat(39)}g`]) {
    const stack = readJson(stackPath('base'));
    stack.entries.find(e => e.id === MUSIC).packages.forEach(p => p.files.forEach(f => { f.revision = revision; }));
    await refused(t, { project: { stack } }, ['--entry', MUSIC], /40-character commit/);
  }
});

test('D23: a mirror that the live check reports as gated is refused and nothing is downloaded', async t => {
  const s = await refused(t, { fakes: { gated: { [MIRROR]: true } } }, ['--entry', MUSIC], /is gated/, { network: true });
  assert.ok(s.f.log.every(([, sub]) => sub === 'models'), 'only gated checks ran');
  const auto = await refused(t, { fakes: { gated: { [MIRROR]: 'auto' } }, project: { record: RECORD({ hfLogin: true }) } }, ['--entry', MUSIC], /is gated/, { network: true });
  assert.ok(auto.f.log.length > 0);
});

test('D23: a gated answer that cannot be read is refused', async t => {
  const s = setup(t);
  s.deps.run = async () => ok('not json');
  const run = await s.fetch(['--entry', MUSIC]);
  assert.equal(run.code, 2);
  assert.match(run.err, /gated check .* did not return readable JSON/);
});

test('D23/D24: a gated maker repository needs the recorded sign-in; the refusal gives the steps and no token is ever handled', async t => {
  const stack = readJson(stackPath('base'));
  stack.entries.find(e => e.id === MUSIC).packages.forEach(p => p.files.forEach(f => { f.repo = 'makerco/music-small'; }));
  const withoutLogin = await refused(t, { project: { stack }, fakes: { gated: { 'makerco/music-small': true } } }, ['--entry', MUSIC], /is gated.*hf auth login.*never takes or passes a token/s, { network: true });
  assert.equal(withoutLogin.f.log.length, 1);
  const withLogin = setup(t, { project: { stack, record: RECORD({ hfLogin: true }) }, fakes: { gated: { 'makerco/music-small': true } } });
  const run = await withLogin.fetch(['--entry', MUSIC, '--package', 'music_small_q8_0']);
  assert.equal(run.code, 0, run.err);
  const everyArg = withLogin.calls.run.flatMap(([cmd, args, opts]) => [cmd, ...args, JSON.stringify(opts)]);
  assert.ok(everyArg.length > 3);
  assert.ok(everyArg.every(a => !/token|password|secret|authorization/i.test(a)), 'no argument mentions a token');
  assert.ok(withLogin.calls.run.every(([cmd, args]) => !args.includes('login') && !args.includes('auth') && cmd !== 'pip'), 'never hf auth login, never an install');
  assert.ok(!withLogin.calls.run.some(([cmd, args]) => cmd === 'uv' || args.includes('install')));
});

test('O2: a download above 20 GB needs its own go-ahead, and the approval lets the plan through', async t => {
  await refused(t, { project: { stack: readJson(stackPath('big')), record: RECORD({ licenceAccepted: [ACCEPTED('sound.a.music-big', 'Example Open Licence')] }) } }, ['--entry', 'sound.a.music-big'], /above 20 GB/);
  const ok20 = setup(t, { project: { stack: readJson(stackPath('big')), record: RECORD({ licenceAccepted: [ACCEPTED('sound.a.music-big', 'Example Open Licence')], largeDownloadApproved: true }) } });
  const run = await ok20.fetch(['--entry', 'sound.a.music-big', '--dry-run']);
  assert.equal(run.code, 0, run.err);
  assert.match(run.out, /25\.\d+ GB/);
});

test('the free disk of the sheet below the need is refused, with enough disk the plan is accepted', async t => {
  const s = setup(t);
  const low = readJson(sheetPath('nvidia-8'));
  low.freeDiskGiB = 1;
  const lowFile = writeJson(s.cwd, 'low.json', low);
  const before = listing(s.cwd);
  const run = await s.fetch(['--entry', MUSIC, '--package', 'music_small_q8_0', '--sheet', lowFile]);
  assert.equal(run.code, 2);
  assert.match(run.err, /free disk is below/);
  assert.deepEqual(listing(s.cwd), before);
  const fine = await s.fetch(['--entry', MUSIC, '--package', 'music_small_q8_0', '--sheet', sheetPath('nvidia-8'), '--dry-run']);
  assert.equal(fine.code, 0, fine.err);
  assert.match(fine.out, /music-small-q8_0\.gguf/);
});

test('with a sheet, the package is the one the fit rules pick for the machine', async t => {
  const s = setup(t);
  const run = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--dry-run']);
  assert.match(run.out, /music-small-q8_0\.gguf/);
  const small = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-4'), '--dry-run']);
  assert.match(small.out, /music-small-q5_k_m\.gguf/);
  const first = await s.fetch(['--entry', MUSIC, '--dry-run']);
  assert.match(first.out, /music-small-f16\.gguf/);
});

test('an unknown entry, an entry that is not option A, an unknown package and a missing hub version are refused', async t => {
  await refused(t, {}, ['--entry', 'sound.a.nothing'], /option A entry/);
  await refused(t, {}, ['--entry', 'sound.b.elevenlabs'], /option A entry/);
  await refused(t, {}, ['--entry', MUSIC, '--package', 'nope'], /no package/);
  const s = setup(t);
  const run = await fetchStack.runCli(['--stack', s.stackFile, '--project', 'proj', '--entry', MUSIC], s.deps);
  assert.equal(run.code, 2);
  assert.match(run.err, /huggingface_hub version/);
  assert.equal(s.calls.run.length, 0);
});

test('a project folder outside the current folder, or reached through a link, is refused', async t => {
  const s = setup(t);
  const outside = useDir(t, 'cts-out-');
  writeJson(outside, 'media/project.json', { triage: { sound: RECORD() } });
  for (const project of ['../outside', outside]) {
    const run = await fetchStack.runCli(['--stack', s.stackFile, '--project', project, '--entry', MUSIC, '--hub-version', HUB], s.deps);
    assert.equal(run.code, 2, project);
  }
  try { fs.symlinkSync(outside, path.join(s.cwd, 'linked'), 'junction'); } catch { return; }
  const run = await fetchStack.runCli(['--stack', s.stackFile, '--project', 'linked', '--entry', MUSIC, '--hub-version', HUB], s.deps);
  assert.equal(run.code, 2);
  assert.match(run.err, /link|inside the current folder/);
  assert.equal(s.calls.run.length, 0);
  assert.ok(!fs.existsSync(path.join(outside, 'media', 'models')));
});

test('bad usage exits 2', async t => {
  const s = setup(t);
  for (const argv of [[], ['--stack', s.stackFile], ['--stack', s.stackFile, '--project', 'proj'], ['--bogus'], ['--stack', s.stackFile, '--project', 'proj', '--entry', `${MUSIC},${SPEECH}`, '--package', 'x']]) {
    assert.equal((await fetchStack.runCli(argv, s.deps)).code, 2, argv.join(' '));
  }
  assert.equal(s.calls.run.length, 0);
});

// ------------------------------------------------------------------------------------------------ dry run and the happy path

test('--dry-run prints files, bytes and minutes, touches nothing and starts nothing', async t => {
  const s = setup(t);
  const before = listing(s.cwd);
  const run = await fetchStack.runCli(['--stack', s.stackFile, '--project', 'proj', '--entry', SPEECH, '--dry-run'], s.deps);
  assert.equal(run.code, 0, run.err);
  assert.match(run.out, /dry run, nothing was touched or run/);
  assert.match(run.out, /2 file\(s\)/);
  assert.match(run.out, /minutes assuming a 100 Mbit\/s connection/);
  assert.match(run.out, /speech-q8_0\.gguf \(\d+ bytes\)/);
  assert.match(run.out, /into proj\/media\/models\/sound/);
  assert.deepEqual(listing(s.cwd), before);
  assert.equal(s.calls.run.length + s.calls.download.length + s.calls.fetch.length, 0);
  assert.doesNotMatch(run.out, LEAK);
});

test('a verified download writes the files and a manifest, runs only the injected runner, and a second run has nothing to do', async t => {
  const s = setup(t);
  const run = await s.fetch(['--entry', SPEECH]);
  assert.equal(run.code, 0, run.err);
  assert.match(run.out, /done: 2 file\(s\) verified \(2 downloaded\), manifest proj\/media\/models\/sound\/manifest\.json/);
  const models = path.join(s.cwd, 'proj', 'media', 'models', 'sound');
  assert.ok(fs.existsSync(path.join(models, 'speech-q8_0.gguf')));
  const manifest = JSON.parse(fs.readFileSync(path.join(models, 'manifest.json'), 'utf8'));
  assert.equal(manifest.schema, 'creative-tech-triage-manifest/1');
  assert.deepEqual(manifest.files.map(f => [f.entry, f.repo, f.path, f.revision, f.bytes, f.sha256]),
    s.stack.entries.find(e => e.id === SPEECH).packages[0].files.map(f => [SPEECH, f.repo, f.path, f.revision, f.bytes, f.sha256]));
  assert.deepEqual(s.f.log.map(([cmd, sub]) => `${cmd} ${sub}`), ['uvx models', 'uvx download', 'uvx download']);
  assert.equal(s.calls.download.length + s.calls.fetch.length, 0);
  assert.doesNotMatch(run.out, LEAK);
  assert.ok(!run.out.includes(s.cwd));
  const again = await s.fetch(['--entry', SPEECH]);
  assert.equal(again.code, 1);
  assert.match(again.out, /nothing to do/);
  assert.equal(downloads(s.calls).length, 2);
});

test('the listing shows only the project files: no temporary file is left behind', async t => {
  const s = setup(t);
  await s.fetch(['--entry', SPEECH]);
  assert.deepEqual(listing(s.cwd).filter(p => /\.tmp$/.test(p)), []);
});

test('hashing is checked against the real file content through the real hasher', async t => {
  const content = 'hello';
  const sha256 = crypto.createHash('sha256').update(content).digest('hex');
  const stack = readJson(stackPath('base'));
  const entry = stack.entries.find(e => e.id === SPEECH);
  entry.packages = [{ id: 'mini', precision: 'q8_0', files: [{ repo: MIRROR, revision: '1'.repeat(40), path: 'mini/hello.bin', bytes: 5, sha256 }] }];
  const good = project(t, { stack });
  const run = (cwd, text) => async (cmd, args) => {
    const at = args.indexOf('hf');
    if (args[at + 1] === 'models') return ok('{"gated": false}');
    const target = path.join(args[args.indexOf('--local-dir') + 1], 'mini', 'hello.bin');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
    return ok();
  };
  const goodDeps = makeDeps(good.cwd, { run: run(good.cwd, content) }).deps;
  const done = await fetchStack.runCli(['--stack', good.stackFile, '--project', 'proj', '--entry', SPEECH, '--hub-version', HUB], goodDeps);
  assert.equal(done.code, 0, done.err);
  const bad = project(t, { stack });
  const badDeps = makeDeps(bad.cwd, { run: run(bad.cwd, 'hellp') }).deps;
  const broken = await fetchStack.runCli(['--stack', bad.stackFile, '--project', 'proj', '--entry', SPEECH, '--hub-version', HUB], badDeps);
  assert.equal(broken.code, 3);
  assert.match(broken.err, /snapshot broken: mini\/hello\.bin does not match the stack \(sha256\)/);
  assert.ok(!fs.existsSync(path.join(bad.cwd, 'proj', 'media', 'models', 'sound', 'mini', 'hello.bin')));
});

// ------------------------------------------------------------------------------------------------ verification failures

for (const [label, corrupt, what] of [
  ['a size mismatch', { 'speech-voices.bin': { bytes: 1 } }, 'size'],
  ['a SHA-256 mismatch', { 'speech-voices.bin': { sha256: 'e'.repeat(64) } }, 'sha256'],
]) {
  test(`${label}: exit 3, only the just-downloaded file is deleted, and no manifest is written`, async t => {
    const s = setup(t, { fakes: { corrupt } });
    const run = await s.fetch(['--entry', SPEECH]);
    assert.equal(run.code, 3);
    assert.match(run.err, new RegExp(`snapshot broken: speech-voices\\.bin does not match the stack \\(${what}\\); re-read with hf-fit --refresh and tell the lead`));
    const models = path.join(s.cwd, 'proj', 'media', 'models', 'sound');
    assert.ok(fs.existsSync(path.join(models, 'speech-q8_0.gguf')), 'the earlier verified file stays');
    assert.ok(!fs.existsSync(path.join(models, 'speech-voices.bin')), 'the bad file is removed');
    assert.ok(!fs.existsSync(path.join(models, 'manifest.json')));
    assert.doesNotMatch(run.err, LEAK);
  });
}

test('a failed download exits 3 and fetches nothing more', async t => {
  const s = setup(t);
  const real = s.f.run;
  let n = 0;
  s.deps.run = async (cmd, args, opts) => {
    s.calls.run.push([cmd, args, opts]);
    if (args.includes('download') && ++n === 1) return { status: 'error', code: null, out: '' };
    return real(cmd, args, opts);
  };
  const run = await s.fetch(['--entry', SPEECH]);
  assert.equal(run.code, 3);
  assert.match(run.err, /did not complete/);
  assert.equal(n, 1);
});

test('a missing uvx is reported as a machine-wide item and uv is never installed', async t => {
  const s = setup(t);
  s.deps.run = async (cmd, args, opts) => { s.calls.run.push([cmd, args, opts]); return { status: 'missing', code: null, out: '' }; };
  const run = await s.fetch(['--entry', MUSIC]);
  assert.equal(run.code, 2);
  assert.match(run.err, /uv is a machine-wide item/);
  assert.deepEqual(s.calls.run.map(([cmd]) => cmd), ['uvx']);
});

// ------------------------------------------------------------------------------------------------ the runtime

test('--runtime downloads the build for this machine from the release URL, checks it, and unpacks it with tar', async t => {
  const s = setup(t);
  const run = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(run.code, 0, run.err);
  assert.equal(s.calls.download.length, 1);
  const [url, dest] = s.calls.download[0];
  assert.equal(url, 'https://github.com/example/rt/releases/download/v1.0.0/rt-windows-x64-cuda.zip');
  const dir = path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda');
  const archive = path.join(dir, 'rt-windows-x64-cuda.zip');
  assert.equal(dest, `${archive}.part`);
  assert.equal(fs.existsSync(dest), false);
  assert.equal(fs.existsSync(archive), true);
  const marker = JSON.parse(fs.readFileSync(path.join(dir, '.unpacked.json'), 'utf8'));
  assert.ok(marker.assets?.['rt-windows-x64-cuda.zip']);
  const tar = s.calls.run.find(([cmd]) => cmd === 'tar');
  assert.deepEqual(tar[1], ['-xf', archive, '-C', dir]);
  assert.ok(s.calls.run.findIndex(([cmd]) => cmd === 'tar') > s.calls.run.findLastIndex(([cmd, args]) => cmd === 'uvx' && args.includes('download')));
  assert.equal(s.calls.fetch.length, 0);
});

test('--runtime refuses when an existing-link directory cannot be listed', async t => {
  const s = setup(t);
  const dir = path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda');
  const readDir = s.deps.readDir;
  s.deps.readDir = target => {
    if (target === dir) throw Object.assign(new Error('denied'), { code: 'EACCES' });
    return readDir(target);
  };
  const run = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /could not be listed|could not list|could not inspect|unreadable/i);
  assert.ok(!s.calls.run.some(([cmd]) => cmd === 'tar'));
});

test('--runtime refuses when it cannot read an existing link target', async t => {
  const s = setup(t);
  const dir = path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda');
  fs.mkdirSync(dir, { recursive: true });
  try { fs.symlinkSync('missing-target', path.join(dir, 'blocked'), 'file'); }
  catch { t.skip('this system cannot create a file link'); return; }
  const readLink = s.deps.readLink;
  s.deps.readLink = file => {
    if (path.basename(file) === 'blocked') throw Object.assign(new Error('denied'), { code: 'EACCES' });
    return readLink(file);
  };
  const run = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /link|read|inspect|unreadable/i);
  assert.ok(!s.calls.run.some(([cmd]) => cmd === 'tar'));
});

test('--runtime refuses when a link target exists on disk only under another spelling', async t => {
  const s = setup(t);
  const dir = path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda');
  fs.mkdirSync(path.join(dir, 'Lib'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'Lib', 'foo'), 'x');
  s.deps.listArchive = async () => ({ members: [{ name: 'current', type: 'symbolic link', linkname: 'lib/foo' }] });
  const run = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /spelling|name|unsafe member/i);
  assert.ok(!s.calls.run.some(([cmd]) => cmd === 'tar'));
});

test('--runtime refuses when an existing-link scan gets an unexpected lstat error', async t => {
  const s = setup(t);
  const dir = path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda');
  fs.mkdirSync(dir, { recursive: true });
  const hidden = path.join(dir, 'hidden');
  fs.writeFileSync(hidden, 'x');
  const lstat = s.deps.lstat;
  s.deps.lstat = file => {
    if (file === hidden) throw Object.assign(new Error('I/O failure'), { code: 'EIO' });
    return lstat(file);
  };
  const run = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(run.code, 2, run.err);
  assert.match(run.err, /could not be listed|could not inspect|unreadable/i);
  assert.equal(s.calls.fetch.length, 0, 'the preflight inspection failure occurs before downloading');
  assert.ok(!s.calls.run.some(([cmd]) => cmd === 'tar'));
});

test('--runtime keeps an existing junction to its own containing folder in the link graph', async t => {
  const s = setup(t);
  const dir = path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda');
  fs.mkdirSync(dir, { recursive: true });
  try { fs.symlinkSync(dir, path.join(dir, 'self'), 'junction'); }
  catch { t.skip('this system cannot create a directory link'); return; }
  const run = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(run.code, 0, run.err);
  assert.ok(s.calls.run.some(([cmd]) => cmd === 'tar'));
});

test('--runtime preserves absolute junction target components around an intervening link', async t => {
  const s = setup(t);
  const dir = path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda');
  fs.mkdirSync(path.join(dir, 'a', 'b'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'a', 'target'), 'actual');
  fs.writeFileSync(path.join(dir, 'target'), 'lexical');
  try {
    fs.symlinkSync(path.join(dir, 'a', 'b'), path.join(dir, 'alias'), 'junction');
    const absolute = `${path.join(dir, 'alias')}${path.sep}..${path.sep}target`;
    fs.symlinkSync(absolute, path.join(dir, 'via'), 'file');
  } catch { t.skip('this system cannot create the required links'); return; }
  // `via/../../` climbs above the build folder by name, whatever the links resolve to: refusing is the safe answer (lead, review 4).
  s.deps.listArchive = async () => ({ members: [{ name: 'new', type: 'symbolic link', linkname: 'via/../../' }] });
  const run = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /unsafe member/);
  assert.ok(!s.calls.run.some(([cmd]) => cmd === 'tar' || cmd === 'unzip'), 'nothing is unpacked');
});

test('--runtime with a corrupt archive exits 3, deletes only the archive and never unpacks it', async t => {
  const s = setup(t, { fakes: { runtimeCorrupt: { sha256: '0'.repeat(64) } } });
  const run = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(run.code, 3);
  assert.match(run.err, /snapshot broken: rt-windows-x64-cuda\.zip/);
  assert.ok(!fs.existsSync(path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda', 'rt-windows-x64-cuda.zip')));
  assert.ok(!s.calls.run.some(([cmd]) => cmd === 'tar'));
});

test('--runtime needs a sheet, and a machine without a build is refused', async t => {
  const s = setup(t);
  const noSheet = await s.fetch(['--entry', MUSIC, '--runtime']);
  assert.equal(noSheet.code, 2);
  assert.match(noSheet.err, /--runtime needs --sheet/);
  const stack = readJson(stackPath('no-build'));
  const p = project(t, { stack });
  const { deps } = makeDeps(p.cwd);
  const run = await fetchStack.runCli(['--stack', p.stackFile, '--project', 'proj', '--entry', MUSIC, '--sheet', sheetPath('cpu-only-16'), '--runtime', '--hub-version', HUB], deps);
  assert.equal(run.code, 2);
  assert.match(run.err, /no runtime build/);
});

test('the runner and downloader are the only outside calls: no fetch, no shell string, only uvx and tar', async t => {
  const s = setup(t);
  await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(s.calls.fetch.length, 0);
  assert.deepEqual([...new Set(s.calls.run.map(([cmd]) => cmd))].sort(), ['tar', 'uvx']);
  assert.ok(s.calls.run.every(([, args]) => Array.isArray(args) && args.every(a => typeof a === 'string')));
  assert.ok(s.calls.download.every(([url]) => url.startsWith('https://github.com/')));
});

// ------------------------------------------------------------------------------------------------ review findings regressions

test('refuses .cmd/.bat shims and invalid repo, maker and file.path characters', async t => {
  const s = setup(t);
  s.deps.resolve = cmd => (cmd === 'uvx' ? 'C:\\bin\\uvx.cmd' : null);
  const cmdRes = await s.fetch(['--entry', MUSIC]);
  assert.equal(cmdRes.code, 2);
  assert.match(cmdRes.err, /\.cmd|\.bat|batch/i);
  assert.equal(s.calls.run.length, 0);

  const tarShim = setup(t);
  tarShim.deps.resolve = cmd => (cmd === 'tar' ? 'C:\\bin\\tar.bat' : '/usr/bin/uvx');
  const tarRes = await tarShim.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(tarRes.code, 2);
  assert.match(tarRes.err, /\.cmd|\.bat|batch/i);
  assert.equal(tarShim.calls.run.length, 0);

  for (const badRepo of ['bad repo/x', '-flag/repo', 'a/b/c', 'owner/name&whoami']) {
    const stack = readJson(stackPath('base'));
    stack.entries.find(e => e.id === MUSIC).packages.forEach(p => p.files.forEach(f => { f.repo = badRepo; }));
    await refused(t, { project: { stack } }, ['--entry', MUSIC], /refused:/);
  }
  for (const badMaker of ['bad', '-flag/m', 'a/b/c', 'owner/name;rm']) {
    const stack = readJson(stackPath('base'));
    stack.entries.find(e => e.id === MUSIC).maker = badMaker;
    await refused(t, { project: { stack } }, ['--entry', MUSIC], /refused:/);
  }
  for (const badPath of ['-flag.gguf', 'dir/-bad.gguf', 'a&b.gguf', 'a|b.gguf', 'a%b.gguf', 'a;b.gguf', 'a\nb.gguf', 'a$b.gguf', 'a`b.gguf']) {
    const stack = readJson(stackPath('base'));
    stack.entries.find(e => e.id === MUSIC).packages.forEach((p, i) => { p.files[0].path = badPath.replace('.gguf', `${i}.gguf`); }); // one path per package: a shared path would be a target collision
    // The stack check refuses such a path before the fetch script's own check is reached (it shares safeRelative): exit 1, nothing run.
    const s = setup(t, { project: { stack } });
    const before = listing(s.cwd);
    const run = await s.fetch(['--entry', MUSIC]);
    assert.equal(run.code, 1, run.out + run.err);
    assert.match(run.err, /plain relative path/);
    assert.deepEqual(listing(s.cwd), before, 'a refusal writes nothing');
    assert.equal(s.calls.run.length, 0, 'refused before any process');
  }
});

test('shipped sound.json --runtime on nvidia-8 picks cuda12.4 + companion, or cpu for ACE-Step, or both when both picked', async t => {
  const shipped = path.resolve(here, '../../../registry/skills/creative-tech-triage/references/stacks/sound.json');
  const soundFile = writeJson(useDir(t), 'sound.json', withoutListings(readJson(shipped))); // stand-in archives cannot meet the real listing pins
  const soundStack = readJson(soundFile);
  const stableId = 'sound.a.stable-audio-3-small-music';
  const aceId = 'sound.a.ace-step-1-5-turbo';
  const rec = RECORD({
    licenceAccepted: [
      ACCEPTED(stableId, 'Stability AI Community License'),
      ACCEPTED(aceId, 'MIT'),
    ],
  });

  // 1) Stable Audio only -> picks cuda12.4 (driver 560.94 < 580) + cudart companion
  const p1 = project(t, { stack: soundStack, record: rec });
  const f1 = fakes(soundStack);
  const rename1 = (from, to) => { fs.renameSync(from, to); if (f1.store.has(from)) { f1.store.set(to, f1.store.get(from)); f1.store.delete(from); } };
  const d1 = makeDeps(p1.cwd, { run: f1.run, download: f1.download, hashFile: f1.hashFile, rename: rename1, listArchive: async () => ({ members: [{ name: 'bin/runtime', type: 'file' }] }) });
  const r1 = await fetchStack.runCli(['--stack', soundFile, '--project', 'proj', '--entry', stableId, '--sheet', sheetPath('nvidia-8'), '--runtime'], d1.deps);
  assert.equal(r1.code, 0, r1.err);
  assert.deepEqual(d1.calls.download.map(([u]) => u.split('/').pop()), [
    'audio-v0.9.6-bin-windows-x64-cuda12.4.zip',
    'audio-v0.9.6-cudart-windows-x64-cuda12.4.zip',
  ]);
  const rtDir = path.join(p1.cwd, 'proj', 'media', 'runtimes', 'audio-cpp', 'v0.9.6', 'audio-v0.9.6-bin-windows-x64-cuda12.4');
  const tarArgs1 = d1.calls.run.filter(([c]) => c === 'tar').map(([, a]) => path.basename(a[1]));
  assert.deepEqual(tarArgs1, ['audio-v0.9.6-bin-windows-x64-cuda12.4.zip', 'audio-v0.9.6-cudart-windows-x64-cuda12.4.zip']);
  const marker1 = JSON.parse(fs.readFileSync(path.join(rtDir, '.unpacked.json'), 'utf8'));
  assert.ok(marker1.assets['audio-v0.9.6-bin-windows-x64-cuda12.4.zip']);
  assert.ok(marker1.assets['audio-v0.9.6-cudart-windows-x64-cuda12.4.zip']);

  // 2) ACE-Step only -> falls back to cpu, so only the cpu build is fetched
  const p2 = project(t, { stack: soundStack, record: rec });
  const f2 = fakes(soundStack);
  const rename2 = (from, to) => { fs.renameSync(from, to); if (f2.store.has(from)) { f2.store.set(to, f2.store.get(from)); f2.store.delete(from); } };
  const d2 = makeDeps(p2.cwd, { run: f2.run, download: f2.download, hashFile: f2.hashFile, rename: rename2, listArchive: async () => ({ members: [{ name: 'bin/runtime', type: 'file' }] }) });
  const r2 = await fetchStack.runCli(['--stack', soundFile, '--project', 'proj', '--entry', aceId, '--sheet', sheetPath('nvidia-8'), '--runtime'], d2.deps);
  assert.equal(r2.code, 0, r2.err);
  assert.deepEqual(d2.calls.download.map(([u]) => u.split('/').pop()), ['audio-v0.9.6-bin-windows-x64-cpu.zip']);

  // 3) Both entries -> downloads both cuda12.4 (+ companion) and cpu
  const p3 = project(t, { stack: soundStack, record: rec });
  const f3 = fakes(soundStack);
  const rename3 = (from, to) => { fs.renameSync(from, to); if (f3.store.has(from)) { f3.store.set(to, f3.store.get(from)); f3.store.delete(from); } };
  const d3 = makeDeps(p3.cwd, { run: f3.run, download: f3.download, hashFile: f3.hashFile, rename: rename3, listArchive: async () => ({ members: [{ name: 'bin/runtime', type: 'file' }] }) });
  const r3 = await fetchStack.runCli(['--stack', soundFile, '--project', 'proj', '--entry', `${stableId},${aceId}`, '--sheet', sheetPath('nvidia-8'), '--runtime'], d3.deps);
  assert.equal(r3.code, 0, r3.err);
  assert.deepEqual(d3.calls.download.map(([u]) => u.split('/').pop()), [
    'audio-v0.9.6-bin-windows-x64-cuda12.4.zip',
    'audio-v0.9.6-cudart-windows-x64-cuda12.4.zip',
    'audio-v0.9.6-bin-windows-x64-cpu.zip',
  ]);
  // Each build unpacks into its own folder, the companion beside its main archive: no build overwrites another.
  const unpackDirs = d3.calls.run.filter(([c]) => c === 'tar').map(([, a]) => path.basename(a[a.indexOf('-C') + 1]));
  assert.deepEqual(unpackDirs, ['audio-v0.9.6-bin-windows-x64-cuda12.4', 'audio-v0.9.6-bin-windows-x64-cuda12.4', 'audio-v0.9.6-bin-windows-x64-cpu']);
});

test('the shipped sound.json listing pin, unchanged, refuses an archive that lists differently: exit 4, nothing unpacked', async t => {
  const soundFile = path.resolve(here, '../../../registry/skills/creative-tech-triage/references/stacks/sound.json');
  const soundStack = readJson(soundFile);
  const stableId = 'sound.a.stable-audio-3-small-music';
  const pinned = soundStack.runtimes.flatMap(r => r.builds).find(b => b.asset === 'audio-v0.9.6-bin-windows-x64-cuda12.4.zip');
  assert.ok(pinned.listing.members > 1, 'the shipped build carries its real listing pin');
  const p = project(t, { stack: soundStack, record: RECORD({ licenceAccepted: [ACCEPTED(stableId, 'Stability AI Community License')] }) });
  const f = fakes(soundStack);
  const rename = (from, to) => { fs.renameSync(from, to); if (f.store.has(from)) { f.store.set(to, f.store.get(from)); f.store.delete(from); } };
  const d = makeDeps(p.cwd, { run: f.run, download: f.download, hashFile: f.hashFile, rename, listArchive: async () => ({ members: [{ name: 'bin/runtime', type: 'file' }] }) });
  const r = await fetchStack.runCli(['--stack', soundFile, '--project', 'proj', '--entry', stableId, '--sheet', sheetPath('nvidia-8'), '--runtime'], d.deps);
  assert.equal(r.code, 4, r.out + r.err);
  assert.match(r.err, new RegExp(`lists 1 members where the stack's pinned listing has ${pinned.listing.members}`));
  assert.deepEqual(d.calls.run.filter(([c]) => c === 'tar' || c === 'unzip'), [], 'nothing unpacked');
  assert.ok(!fs.existsSync(path.join(p.cwd, 'proj', 'media', 'runtimes', 'audio-cpp', 'v0.9.6', 'audio-v0.9.6-bin-windows-x64-cuda12.4', '.unpacked.json')));
});

test('links inside media/ and symlinked target files are refused before any run or download', async t => {
  const outside = useDir(t, 'cts-link-out-');
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'x');
  for (const sub of ['models', 'models/sound', 'runtimes']) {
    const s = setup(t);
    const linkPath = path.join(s.cwd, 'proj', 'media', ...sub.split('/'));
    fs.mkdirSync(path.dirname(linkPath), { recursive: true });
    try { fs.symlinkSync(outside, linkPath, 'junction'); } catch { continue; }
    const res = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
    assert.equal(res.code, 2, sub);
    assert.match(res.err, /link/i);
    assert.equal(s.calls.run.length + s.calls.download.length, 0);
  }
  const sFile = setup(t);
  const targetDir = path.join(sFile.cwd, 'proj', 'media', 'models', 'sound');
  fs.mkdirSync(targetDir, { recursive: true });
  try {
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(targetDir, 'music-small-q8_0.gguf'), 'file');
  } catch {
    t.skip('file links cannot be created here');
    return;
  }
  const res = await sFile.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8')]);
  assert.equal(res.code, 2);
  assert.match(res.err, /link/i);
  assert.equal(sFile.calls.run.length, 0);
});

test('failed tar leaves no .unpacked.json marker so a retry unpacks again, then a third run skips tar', async t => {
  const s = setup(t);
  let failTar = true;
  const origRun = s.f.run;
  s.deps.run = async (cmd, args, opts) => {
    s.calls.run.push([cmd, args, opts]);
    if (cmd === 'tar' && failTar) return { status: 'ok', code: 1, out: 'tar failed' };
    return origRun(cmd, args, opts);
  };
  const first = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(first.code, 3);
  const rtDir = path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda');
  assert.equal(fs.existsSync(path.join(rtDir, '.unpacked.json')), false);

  failTar = false;
  const second = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(second.code, 0, second.err);
  assert.equal(fs.existsSync(path.join(rtDir, '.unpacked.json')), true);
  assert.equal(s.calls.run.filter(([c]) => c === 'tar').length, 2);

  const third = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(third.code, 1);
  assert.equal(s.calls.run.filter(([c]) => c === 'tar').length, 2, 'marker matches archive hash, tar skipped');
});

test('O2 counts runtime + companion bytes, licenceAccepted requires matching licence and date, and gated cache keeps per-entry maker check', async t => {
  // 1) O2 with runtime + companion bytes pushing over 20 GB
  const bigPlusRt = readJson(stackPath('base'));
  bigPlusRt.entries[0].packages = [{
    id: 'near20', precision: 'f16',
    files: [{ repo: MIRROR, revision: '1'.repeat(40), path: 'near20.gguf', bytes: 19_500_000_000, sha256: 'a'.repeat(64) }],
  }];
  const cudaBuild = bigPlusRt.runtimes[0].builds.find(b => b.backend === 'cuda');
  cudaBuild.bytes = 400_000_000;
  cudaBuild.companion = { asset: 'rt-cudart.zip', bytes: 600_000_000, sha256: 'b'.repeat(64) };
  await refused(t, { project: { stack: bigPlusRt } }, ['--entry', MUSIC, '--sheet', sheetPath('nvidia-24'), '--runtime'], /above 20 GB/);
  const okO2 = setup(t, { project: { stack: bigPlusRt, record: RECORD({ largeDownloadApproved: true }) } });
  const dry = await okO2.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-24'), '--runtime', '--dry-run']);
  assert.equal(dry.code, 0, dry.err);
  assert.match(dry.out, /20\.5 GB/);

  // 2) licenceAccepted checks licence name and valid YYYY-MM-DD date
  await refused(t, { project: { record: RECORD({ licenceAccepted: [{ entry: MUSIC, licence: 'Wrong Licence', on: '2026-11-29' }] }) } }, ['--entry', MUSIC], /has not been accepted/);
  await refused(t, { project: { record: RECORD({ licenceAccepted: [{ entry: MUSIC, licence: 'Example Community Licence', on: '2026-02-30' }] }) } }, ['--entry', MUSIC], /has not been accepted/);

  // 3) Gated cache per repo@revision runs maker check for every entry
  const sharedStack = readJson(stackPath('base'));
  const m = sharedStack.entries.find(e => e.id === MUSIC);
  const sfx = sharedStack.entries.find(e => e.id === 'sound.a.sfx-small');
  m.maker = 'leejet/shared';
  sfx.maker = 'other/sfx';
  m.packages.forEach(p => p.files.forEach(f => { f.repo = 'leejet/shared'; }));
  sfx.packages.forEach(p => p.files.forEach(f => { f.repo = 'leejet/shared'; f.revision = m.packages[0].files[0].revision; }));
  const sharedRec = RECORD({
    hfLogin: true,
    licenceAccepted: [ACCEPTED(MUSIC), ACCEPTED('sound.a.sfx-small', 'Example Open Licence')],
  });
  const sGate = await refused(t, {
    project: { stack: sharedStack, record: sharedRec },
    fakes: { gated: { 'leejet/shared': true } },
  }, ['--entry', `${MUSIC},sound.a.sfx-small`], /mirror must be ungated/, { network: true });
  assert.equal(sGate.f.log.filter(([, sub]) => sub === 'models').length, 1);
});

test('download failure cleans up .part file', async t => {
  const s = setup(t);
  s.deps.download = async (_url, dest) => {
    fs.writeFileSync(dest, 'partial');
    throw new Error('network drop');
  };
  const res = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(res.code, 3);
  assert.deepEqual(listing(s.cwd).filter(p => p.endsWith('.part')), []);
});

// ------------------------------------------------------------------------------------------------ the third review's finding 6

test('review 3 (6): a gated file from a repository that is not the maker itself is refused even with the sign-in recorded', async t => {
  const withRepos = (maker, repo) => {
    const stack = readJson(stackPath('base'));
    const entry = stack.entries.find(e => e.id === MUSIC);
    entry.maker = maker;
    entry.packages.forEach(p => p.files.forEach(f => { f.repo = repo; }));
    return stack;
  };
  const mirror = setup(t, { project: { stack: withRepos('leejet/model', 'leejet/codec'), record: RECORD({ hfLogin: true }) }, fakes: { gated: { 'leejet/codec': true } } });
  const run = await mirror.fetch(['--entry', MUSIC, '--package', 'music_small_q8_0']);
  assert.equal(run.code, 2, run.out + run.err);
  assert.match(run.err, /leejet.codec is gated, and an allowed mirror must be ungated/);
  assert.equal(downloads(mirror.calls).length, 0);
  const own = setup(t, { project: { stack: withRepos('leejet/model', 'leejet/model'), record: RECORD({ hfLogin: true }) }, fakes: { gated: { 'leejet/model': true } } });
  assert.equal((await own.fetch(['--entry', MUSIC, '--package', 'music_small_q8_0'])).code, 0, 'the maker itself, gated, with the sign-in');
});

// ------------------------------------------------------------------------------------------------ existing-link scan: each guard seen on its own

const runtimeDir = s => path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda');
const runtimeArgs = ['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime'];

test('--runtime refuses an existing absolute link whose target is outside the build folder or only shares a name prefix with it', async t => {
  const outside = useDir(t, 'cts-abs-out-');
  for (const which of ['outside', 'sibling']) {
    const s = setup(t);
    const dir = runtimeDir(s);
    fs.mkdirSync(dir, { recursive: true });
    // A real in-folder link keeps the preflight scan quiet; the link target the scan reads back is the one under test.
    try { fs.symlinkSync(dir, path.join(dir, 'self'), 'junction'); }
    catch { t.skip('this system cannot create a directory link'); return; }
    const reported = which === 'outside' ? outside : `${dir}-other`;
    const readLink = s.deps.readLink;
    s.deps.readLink = file => (path.basename(file) === 'self' ? reported : readLink(file));
    const run = await s.fetch(runtimeArgs);
    assert.equal(run.code, 4, `${which}: ${run.err}`);
    assert.match(run.err, /absolute link target is not a plain in-folder path/, which);
    assert.ok(!s.calls.run.some(([cmd]) => cmd === 'tar'), which);
  }
});

test('--runtime resolves an existing absolute link target component by component, not by its lexical form', async t => {
  const s = setup(t);
  const dir = runtimeDir(s);
  fs.mkdirSync(path.join(dir, 'a', 'b'), { recursive: true });
  try {
    fs.symlinkSync(path.join(dir, 'a', 'b'), path.join(dir, 'alias'), 'junction');
    fs.symlinkSync(dir, path.join(dir, 'via'), 'junction');
  } catch { t.skip('this system cannot create the required links'); return; }
  // The link's real target is the folder itself; the target the scan reads back is `alias/../..`. alias -> a/b, so by components
  // that is the build folder (inside); lexically it would read as the folder above it (outside).
  const readLink = s.deps.readLink;
  s.deps.readLink = file => (path.basename(file) === 'via' ? `${path.join(dir, 'alias')}${path.sep}..${path.sep}..` : readLink(file));
  const run = await s.fetch(runtimeArgs);
  assert.equal(run.code, 0, run.err);
  assert.ok(s.calls.run.some(([cmd]) => cmd === 'tar'));
});

/** Run --runtime with `readDir` of the build folder failing on its n-th call; returns the run and how many calls were made. */
async function runWithReadDirFailingOn(t, n) {
  const s = setup(t);
  const dir = runtimeDir(s);
  const readDir = s.deps.readDir;
  let calls = 0;
  s.deps.readDir = target => {
    if (target === dir && ++calls === n) throw Object.assign(new Error('denied'), { code: 'EACCES' });
    return readDir(target);
  };
  const run = await s.fetch(runtimeArgs);
  return { s, run, get calls() { return calls; } };
}

test('--runtime refuses when only the existing-path scan (first listing of the folder) cannot list it', async t => {
  const r = await runWithReadDirFailingOn(t, 1);
  assert.equal(r.run.code, 4, r.run.err);
  assert.match(r.run.err, /could not be listed: existing directory/);
  assert.ok(!r.s.calls.run.some(([cmd]) => cmd === 'tar'));
});

test('--runtime refuses when only the outside-link scan (second listing of the folder) cannot list it', async t => {
  const r = await runWithReadDirFailingOn(t, 2);
  assert.equal(r.run.code, 4, r.run.err);
  assert.match(r.run.err, /could not be listed: existing directory/);
  assert.ok(!r.s.calls.run.some(([cmd]) => cmd === 'tar'));
});

test('--runtime refuses when only the existing-path scan gets an unexpected lstat error', async t => {
  const s = setup(t);
  const dir = runtimeDir(s);
  fs.mkdirSync(dir, { recursive: true });
  const hidden = path.join(dir, 'hidden');
  fs.writeFileSync(hidden, 'x');
  const lstat = s.deps.lstat;
  let seen = 0;
  // The first look is the preflight outside-link scan; the second is the existing-path scan before unpacking.
  s.deps.lstat = file => {
    if (file === hidden && ++seen === 2) throw Object.assign(new Error('denied'), { code: 'EPERM' });
    return lstat(file);
  };
  const run = await s.fetch(runtimeArgs);
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /could not inspect an existing path \(hidden\)/);
  assert.ok(!s.calls.run.some(([cmd]) => cmd === 'tar'));
});

test('--runtime refuses when a path an archive member is written under cannot be inspected', async t => {
  const s = setup(t);
  const dir = runtimeDir(s);
  s.deps.listArchive = async () => ({ members: [{ name: 'sub/file', type: 'file' }] });
  const lstat = s.deps.lstat;
  s.deps.lstat = file => {
    if (file === path.join(dir, 'sub')) throw Object.assign(new Error('denied'), { code: 'EPERM' });
    return lstat(file);
  };
  const run = await s.fetch(runtimeArgs);
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /could not inspect an existing path while checking sub.file/);
  assert.ok(!s.calls.run.some(([cmd]) => cmd === 'tar'));
});

test('--runtime refuses when a path an incoming link would replace cannot be inspected', async t => {
  const s = setup(t);
  const dir = runtimeDir(s);
  s.deps.listArchive = async () => ({ members: [{ name: 'real', type: 'file' }, { name: 'lnk', type: 'symbolic link', linkname: 'real' }] });
  const lstat = s.deps.lstat;
  let seen = 0;
  // The first look at the link's path is the write-through check; the second is the link-over-folder check.
  s.deps.lstat = file => {
    if (file === path.join(dir, 'lnk') && ++seen === 2) throw Object.assign(new Error('denied'), { code: 'EPERM' });
    return lstat(file);
  };
  const run = await s.fetch(runtimeArgs);
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /could not inspect an existing path while checking lnk/);
  assert.ok(!s.calls.run.some(([cmd]) => cmd === 'tar'));
});

// ------------------------------------------------------------------------------------------------ Python tier (--sheet and D26)

function pythonFetchStack(override = {}) {
  const hash = 'a'.repeat(64);
  const revision = 'b'.repeat(40);
  const licence = { name: 'MIT', commercial: 'yes', url: 'https://example.org/licence' };
  const lock = {
    'linux-x86_64-cu126': {
      python: '3.10',
      index: 'https://download.pytorch.org/whl/cu126',
      packages: [{ name: 'example', version: '1.0', sha256: [hash] }],
    },
    // Without a CUDA toolkit on the sheet, the optional-CUDA build falls to this processor-only lock.
    'linux-x86_64-cpu': {
      python: '3.10',
      index: 'https://download.pytorch.org/whl/cpu',
      packages: [{ name: 'example', version: '1.0', sha256: [hash] }],
    },
  };
  const entry = {
    id: '3d.a.triposr', option: 'A', label: 'TripoSR', tasks: ['3d-realistic'], maker: 'stabilityai/TripoSR',
    makers: ['stabilityai/TripoSR'], licence, runtime: 'python-tier', status: 'candidate',
    packages: [{
      id: 'triposr_f32', precision: 'f32',
      files: [{
        repo: 'stabilityai/TripoSR', revision: '5b521936b01fbe1890f6f9baed0254ab6351c04a',
        path: 'model.ckpt', bytes: 1677246742, sha256: '429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee',
      }],
    }],
    python: {
      requires: '>=3.9', torchMin: '2.6.0', devices: ['cuda', 'cpu'],
      memory: { cudaGiB: 6, source: 'https://example.org/readme' },
      environmentBytes: { cuda: 6e9, mps: 2e9, cpu: 1.5e9 },
      code: { repo: 'example/code', commit: revision, licence, files: [{ path: 'model.py', bytes: 1, sha256: hash }] },
      build: {
        package: 'torchmcubes', needs: ['c-compiler', 'cmake'], cudaOptional: true,
        source: { kind: 'git', repo: 'example/build', commit: revision, files: [{ path: 'pyproject.toml', bytes: 1, sha256: hash }] },
        licence,
      },
      requirements: structuredClone(lock), buildRequirements: structuredClone(lock), runner: 'triposr', cutout: 'birefnet',
    },
  };
  Object.assign(entry, override);
  return {
    schema: 'creative-tech-triage-stack/1', modality: '3d', hubVersion: HUB,
    runtimes: [{ id: 'python-tier', name: 'astral-sh/uv', kind: 'python', tag: 'python-tier', setupMinutes: 30, builds: [] }],
    entries: [entry],
  };
}

test('Python tier fetch requires --sheet and enforces D26 (allows pinned model.ckpt, refuses other pickles)', async t => {
  const rec3d = { pick: 'A', answeredBy: 'user', licenceAccepted: [ACCEPTED('3d.a.triposr', 'MIT')], largeDownloadApproved: true };
  const sheetData = readJson(sheetPath('nvidia-8'));
  sheetData.os.family = 'linux';
  sheetData.freeDiskGiB = 100;
  for (const name of ['c compiler', 'cmake']) sheetData.tools.find(t => t.name === name).status = 'present';
  const makeProject = (stack, { rec = rec3d, sheet = sheetData, over = {} } = {}) => {
    const cwd = useDir(t);
    const stackFile = writeJson(cwd, 'stack.json', stack);
    writeJson(cwd, 'sheet.json', sheet);
    writeJson(cwd, 'proj/media/project.json', { triage: { '3d': rec } });
    const f = fakes(stack);
    const { deps, calls } = makeDeps(cwd, { resolve: cmd => '/fake/' + cmd, run: f.run, download: f.download, hashFile: f.hashFile, ...over });
    return { cwd, stackFile, deps, calls };
  };

  const noSheet = makeProject(pythonFetchStack());
  const refusedNoSheet = await fetchStack.runCli(['--stack', noSheet.stackFile, '--project', 'proj', '--entry', '3d.a.triposr', '--hub-version', HUB], noSheet.deps);
  assert.equal(refusedNoSheet.code, 2, refusedNoSheet.err);
  assert.match(refusedNoSheet.err, /--sheet/);
  assert.equal(noSheet.calls.run.length, 0);

  const allowed = makeProject(pythonFetchStack());
  const okRun = await fetchStack.runCli(['--stack', allowed.stackFile, '--project', 'proj', '--entry', '3d.a.triposr', '--sheet', 'sheet.json', '--hub-version', HUB], allowed.deps);
  assert.equal(okRun.code, 0, okRun.err);
  assert.equal(downloads(allowed.calls).length, 1);
  assert.ok(fs.existsSync(path.join(allowed.cwd, 'proj/media/models/3d/stabilityai/TripoSR/model.ckpt')));

  // loadStack (validateStack / validatePython) refuses disallowed pickle and binary names before fetch-stack's own D26 check
  // can be reached; test the validator refusal directly as well as runCli rejecting the stack with zero fetches/writes.
  for (const badPath of ['other.pt', 'diffusion_pytorch_model.bin']) {
    const badPickleStack = pythonFetchStack();
    badPickleStack.entries[0].packages[0].files[0].path = badPath;
    assert.ok(lib.validateStack(badPickleStack).some(e => /D26/.test(e)), `${badPath}: validator must refuse`);
    const bad = makeProject(badPickleStack);
    const beforeBad = byteListing(bad.cwd);
    const badRun = await fetchStack.runCli(['--stack', bad.stackFile, '--project', 'proj', '--entry', '3d.a.triposr', '--sheet', 'sheet.json', '--hub-version', HUB], bad.deps);
    assert.equal(badRun.code, 1);
    assert.match(badRun.err, /D26/);
    assert.equal(bad.calls.run.length, 0);
    assert.equal(bad.calls.fetch.length, 0);
    assert.equal(bad.calls.download.length, 0);
    assert.deepEqual(byteListing(bad.cwd), beforeBad);
  }
});

test('fetch-stack: an optional-CUDA build without a processor-only lock is refused without a matching toolkit and fetched with one', async t => {
  const rec = { pick: 'A', answeredBy: 'user', licenceAccepted: [ACCEPTED('3d.a.triposr', 'MIT')], largeDownloadApproved: true };
  const sheetData = readJson(sheetPath('nvidia-8'));
  sheetData.os.family = 'linux';
  sheetData.freeDiskGiB = 100;
  for (const name of ['c compiler', 'cmake']) sheetData.tools.find(x => x.name === name).status = 'present';
  const stack = pythonFetchStack();
  delete stack.entries[0].python.requirements['linux-x86_64-cpu'];
  delete stack.entries[0].python.buildRequirements['linux-x86_64-cpu'];
  const run = async over => {
    const cwd = useDir(t);
    const stackFile = writeJson(cwd, 'stack.json', stack);
    writeJson(cwd, 'sheet.json', sheetData);
    writeJson(cwd, 'proj/media/project.json', { triage: { '3d': rec } });
    const f = fakes(stack);
    const { deps, calls } = makeDeps(cwd, { resolve: cmd => '/fake/' + cmd, run: f.run, download: f.download, hashFile: f.hashFile, ...over });
    const before = byteListing(cwd);
    const res = await fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--entry', '3d.a.triposr', '--sheet', 'sheet.json', '--hub-version', HUB], deps);
    return { res, calls, cwd, before };
  };
  const refused = await run({});
  assert.equal(refused.res.code, 2, refused.res.err);
  assert.match(refused.res.err, /not offered here: needs a CUDA 12 toolkit; found none/);
  assert.equal(refused.calls.download.length, 0);
  assert.deepEqual(byteListing(refused.cwd), refused.before);

  const withToolkit = await run({
    env: { PATH: '/fake/bin', CUDA_HOME: '/fake/cuda' },
    isDir: dir => dir === '/fake/cuda' || (fs.existsSync(dir) && fs.statSync(dir).isDirectory()),
    isFile: file => file === '/fake/cuda/bin/nvcc' || (fs.existsSync(file) && fs.statSync(file).isFile()),
    isExecutable: file => file === '/fake/cuda/bin/nvcc',
    realpath: file => { try { return fs.realpathSync(file); } catch { return file; } },
    readText: file => file === '/fake/cuda/version.json' ? JSON.stringify({ cuda: { version: '12.6.85' } }) : (() => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } })(),
  });
  assert.equal(withToolkit.res.code, 0, withToolkit.res.err);
  assert.equal(downloads(withToolkit.calls).length, 1);
});

test('fetch-stack: a fall to the processor route is fitted against, and counted in, the disk that other entries take', async t => {
  const fit3d = await import('../../registry/skills/creative-tech-triage/scripts/fit-3d.mjs');
  const GIB = 1024 ** 3;
  const twoEntryStack = envB => {
    const stack = pythonFetchStack();
    const b = structuredClone(stack.entries[0]);
    b.id = '3d.a.mesh2';
    b.label = 'Mesh 2';
    b.packages[0].id = 'mesh2_f32';
    b.packages[0].files[0] = { ...b.packages[0].files[0], path: 'mesh2.safetensors', bytes: 1000, sha256: 'c'.repeat(64) };
    if (envB) b.python.environmentBytes = envB;
    stack.entries.push(b);
    return stack;
  };
  const baseSheet = readJson(sheetPath('nvidia-8'));
  baseSheet.os.family = 'linux';
  baseSheet.freeDiskGiB = 1000;
  for (const name of ['c compiler', 'cmake']) baseSheet.tools.find(x => x.name === name).status = 'present';
  const need = (stack, i, cuda) => {
    const m = { ...lib.deriveMachine(baseSheet), compiler: 'present', cmake: 'present' };
    if (!cuda) m.backends = { ...m.backends, cuda: 'absent' };
    const fit = fit3d.pickEntry3d(m, stack.runtimes[0], stack.entries[i]);
    assert.equal(fit.device, cuda ? 'cuda' : 'cpu');
    return fit.diskNeedBytes;
  };
  const rec = { pick: 'A', answeredBy: 'user', largeDownloadApproved: true,
    licenceAccepted: [ACCEPTED('3d.a.triposr', 'MIT'), ACCEPTED('3d.a.mesh2', 'MIT')] };
  const fetchBoth = async (stack, freeDiskGiB) => {
    const cwd = useDir(t);
    const stackFile = writeJson(cwd, 'stack.json', stack);
    writeJson(cwd, 'sheet.json', { ...baseSheet, freeDiskGiB });
    writeJson(cwd, 'proj/media/project.json', { triage: { '3d': rec } });
    const f = fakes(stack);
    const { deps } = makeDeps(cwd, { resolve: cmd => '/fake/' + cmd, run: f.run, download: f.download, hashFile: f.hashFile });
    return fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--entry', '3d.a.triposr,3d.a.mesh2', '--sheet', 'sheet.json', '--hub-version', HUB], deps);
  };

  // Both entries fit the CUDA route first and fall to the processor (no toolkit). Disk for the two processor routes fits;
  // counting the first entry's unused CUDA environment instead would not.
  const same = twoEntryStack({ cuda: 6e9, mps: 2e9, cpu: 6e9 });
  const cpuA = need(same, 0, false), cudaA = need(same, 0, true), cpuB = need(same, 1, false);
  const free1 = Math.ceil(Math.max(cudaA, cpuA + cpuB) / GIB);
  assert.ok(free1 * GIB < cudaA + cpuB, 'the disk must not hold the first CUDA environment and the second processor route');
  const fits = await fetchBoth(same, free1);
  assert.equal(fits.code, 0, fits.err);

  // The second entry's CUDA route is small and its processor route large: after the first entry, its processor route no
  // longer fits the disk, so it is not offered.
  const big = twoEntryStack({ cuda: 1e8, mps: 2e9, cpu: 6e9 });
  const cpuA2 = need(big, 0, false), cudaB = need(big, 1, true), cpuB2 = need(big, 1, false);
  const free = Math.ceil(Math.max(cpuA2 + cudaB, cpuB2) / GIB);
  assert.ok(free * GIB < cpuA2 + cpuB2, 'the disk must not hold both processor routes');
  const crowded = await fetchBoth(big, free);
  assert.equal(crowded.code, 2, crowded.err);
  assert.match(crowded.err, /needs a CUDA 12 toolkit; found none/);
});

test('Fixes 3, 4, 5 (fetch-stack Python tier): gates toolkit, compiler/cmake, host OS/arch, and use/region/copyleft before any fetch', async t => {
  const hash = 'a'.repeat(64);
  const sheetBase = readJson(sheetPath('nvidia-8'));
  sheetBase.os.family = 'linux';
  sheetBase.freeDiskGiB = 100;
  for (const name of ['c compiler', 'cmake']) sheetBase.tools.find(t => t.name === name).status = 'present';
  const makeFetch = (stack, { rec, sheet = sheetBase, over = {} } = {}) => {
    const cwd = useDir(t);
    const stackFile = writeJson(cwd, 'stack.json', stack);
    writeJson(cwd, 'sheet.json', sheet);
    writeJson(cwd, 'proj/media/project.json', { triage: { '3d': rec } });
    const f = fakes(stack);
    const { deps, calls } = makeDeps(cwd, { resolve: cmd => '/fake/' + cmd, run: f.run, download: f.download, hashFile: f.hashFile, ...over });
    return { cwd, stackFile, deps, calls };
  };
  const baseRec = { pick: 'A', answeredBy: 'user', licenceAccepted: [ACCEPTED('3d.a.triposr', 'MIT')], largeDownloadApproved: true };
  const assertZeroFetchRefusal = async (proj, pattern) => {
    const before = byteListing(proj.cwd);
    const res = await fetchStack.runCli(['--stack', proj.stackFile, '--project', 'proj', '--entry', '3d.a.triposr', '--sheet', 'sheet.json', '--hub-version', HUB], proj.deps);
    assert.equal(res.code, 2, res.err);
    assert.match(res.err, pattern);
    assert.equal(proj.calls.run.length, 0);
    assert.equal(proj.calls.fetch.length, 0);
    assert.equal(proj.calls.download.length, 0);
    assert.deepEqual(byteListing(proj.cwd), before);
  };

  // Fix 3a: no matching CUDA toolkit
  const noTkStack = pythonFetchStack();
  noTkStack.entries[0].python.devices = ['cuda'];
  noTkStack.entries[0].python.build.needs = ['c-compiler', 'cuda-toolkit'];
  noTkStack.entries[0].python.build.fallback = '3d.a.trellis2';
  await assertZeroFetchRefusal(makeFetch(noTkStack, { rec: baseRec }), /not offered here: needs a CUDA 12 toolkit; found none/);

  // Fix 3b: no compiler on PATH
  await assertZeroFetchRefusal(makeFetch(pythonFetchStack(), { rec: baseRec, over: { resolve: cmd => cmd === 'uv' ? '/fake/uv' : null } }), /not offered here: compiler was not found on PATH/);

  // Fix 3c: missing CMake when needed
  await assertZeroFetchRefusal(makeFetch(pythonFetchStack(), { rec: baseRec, over: { resolve: cmd => cmd === 'cmake' ? null : '/fake/' + cmd } }), /not offered here: cmake was not found on PATH/);

  for (const missing of ['uv', 'tar']) await t.test('missing ' + missing + ' refuses before fetch', async () => {
    const stack = pythonFetchStack();
    if (missing === 'tar') stack.entries[0].python.build.source = {
      kind: 'sdist', index: 'https://pypi.org/simple', version: '1.0', filename: 'torchmcubes-1.0.tar.gz', bytes: 1, sha256: hash,
    };
    const resolve = cmd => cmd === missing ? null : '/fake/' + cmd;
    await assertZeroFetchRefusal(makeFetch(stack, { rec: baseRec, over: { resolve } }), new RegExp('not offered here: ' + missing + ' was not found on PATH'));
  });

  // Fix 4: sheet vs host OS and architecture mismatch
  const winSheet = structuredClone(sheetBase);
  winSheet.os.family = 'windows';
  await assertZeroFetchRefusal(makeFetch(pythonFetchStack(), { rec: baseRec, sheet: winSheet }), /does not match this host/);
  await assertZeroFetchRefusal(makeFetch(pythonFetchStack(), { rec: baseRec, over: { arch: 'arm64' } }), /does not match this host/);

  // Fix 5a: commercial 'no' with use 'company'
  const ncStack = pythonFetchStack();
  ncStack.entries[0].python.code.licence = { name: 'NC-1.0', commercial: 'no', url: 'https://example.org/nc' };
  const ncRec = { ...baseRec, use: 'company', licenceAccepted: [ACCEPTED('3d.a.triposr', 'MIT'), ACCEPTED('3d.a.triposr', 'NC-1.0')] };
  await assertZeroFetchRefusal(makeFetch(ncStack, { rec: ncRec }), /does not allow company or non-personal use/);

  // Fix 5b: excludesRegions ['eu', 'uk', 'kr'] with regionEuUkKr 'yes'
  const euStack = pythonFetchStack();
  euStack.entries[0].python.code.licence = { name: 'EU-Restrict', commercial: 'yes', url: 'https://example.org/eu', excludesRegions: ['eu', 'uk', 'kr'] };
  const euRec = { ...baseRec, regionEuUkKr: 'yes', licenceAccepted: [ACCEPTED('3d.a.triposr', 'MIT'), ACCEPTED('3d.a.triposr', 'EU-Restrict')] };
  await assertZeroFetchRefusal(makeFetch(euStack, { rec: euRec }), /not offered in the EU, the UK or South Korea/);
});

// ---- Plan 053: per-OS order (alternativeRefusal and unchanged fetch gate)

const ALT_TAIL = "; the route to record is the one triage.mjs options prints: askRoute after the user's choice, or routeAlone when the way is offered alone as part of the user's pick of option A";
const preChangeAltOf = label => `${label} is another way to run option A, and the user has not chosen it; ask the follow-up question after the pick and record the answer`;
const altRefusalOf = label => `refused: ${preChangeAltOf(label)}${ALT_TAIL}\n`;

test('per-OS order: alternativeRefusal output across all three refusal sites keeps pre-change prefix and equals full new text', async t => {
  // 1. fetch-stack static alternative check
  const staticStack = readJson(stackPath('base'));
  const speech = staticStack.entries.find(e => e.id === SPEECH);
  speech.alternative = 'Another way (speech)';
  speech.route = 'speech-alt';
  const cwd1 = useDir(t);
  const stackFile1 = writeJson(cwd1, 'stack.json', staticStack);
  writeJson(cwd1, 'proj/media/project.json', { triage: { sound: RECORD() } });
  const f1 = fakes(staticStack);
  const { deps: deps1, calls: calls1 } = makeDeps(cwd1, { platform: 'linux', arch: 'x64', resolve: cmd => '/fake/' + cmd, run: f1.run, download: f1.download, hashFile: f1.hashFile });
  const before1 = byteListing(cwd1);
  const staticRun = await fetchStack.runCli(['--stack', stackFile1, '--project', 'proj', '--entry', SPEECH, '--hub-version', HUB, '--dry-run'], deps1);
  assert.equal(staticRun.code, 2, staticRun.err);
  assert.ok(staticRun.err.startsWith(`refused: ${preChangeAltOf('Speech 82M')}`), staticRun.err);
  assert.equal(staticRun.err, altRefusalOf('Speech 82M'));
  assert.equal(staticRun.err, `refused: ${lib.alternativeRefusal({ label: 'Speech 82M' })}\n`);
  assert.deepEqual(byteListing(cwd1), before1);
  assert.deepEqual([calls1.run.length, calls1.fetch.length, calls1.download.length], [0, 0, 0]);

  // 2. fetch-stack routeOrder / computed alternative check
  const routeStack = readJson(stackPath('base'));
  const rt2 = structuredClone(routeStack.runtimes[0]);
  rt2.id = 'rt2';
  routeStack.runtimes.push(rt2);
  const altMusic = structuredClone(routeStack.entries.find(e => e.id === MUSIC));
  altMusic.id = 'sound.a.music-alt';
  altMusic.label = 'Music Alt';
  altMusic.runtime = 'rt2';
  for (const p of altMusic.packages) for (const f of p.files) f.path = 'alt-' + f.path;
  routeStack.entries.push(altMusic);
  routeStack.routeOrder = [{ runtime: 'rt' }, { runtime: 'rt2', alternativeLabels: { music: 'Second runtime for music' } }];
  assert.deepEqual(lib.validateStack(routeStack), []);
  const cwd2 = useDir(t);
  const stackFile2 = writeJson(cwd2, 'stack.json', routeStack);
  writeJson(cwd2, 'proj/media/project.json', { triage: { sound: RECORD({ licenceAccepted: [ACCEPTED('sound.a.music-alt')] }) } });
  writeJson(cwd2, 'sheet.json', readJson(sheetPath('nvidia-8')));
  const f2 = fakes(routeStack);
  const { deps: deps2, calls: calls2 } = makeDeps(cwd2, { platform: 'linux', arch: 'x64', resolve: cmd => '/fake/' + cmd, run: f2.run, download: f2.download, hashFile: f2.hashFile });
  const before2 = byteListing(cwd2);
  const routeRun = await fetchStack.runCli(['--stack', stackFile2, '--project', 'proj', '--entry', 'sound.a.music-alt', '--sheet', 'sheet.json', '--hub-version', HUB, '--dry-run'], deps2);
  assert.equal(routeRun.code, 2, routeRun.err);
  assert.ok(routeRun.err.startsWith(`refused: ${preChangeAltOf('Music Alt')}`), routeRun.err);
  assert.equal(routeRun.err, altRefusalOf('Music Alt'));
  assert.equal(routeRun.err, `refused: ${lib.alternativeRefusal({ label: 'Music Alt' })}\n`);
  assert.deepEqual(byteListing(cwd2), before2);
  assert.deepEqual([calls2.run.length, calls2.fetch.length, calls2.download.length], [0, 0, 0]);

  // 3. convert-stack alternative check
  const convert = await import('../../registry/skills/creative-tech-triage/scripts/convert-stack.mjs');
  const convCwd = useDir(t);
  const hash = 'a'.repeat(64);
  const revision = 'b'.repeat(40);
  const licence = { name: 'MIT', commercial: 'yes', url: 'https://example.org/licence' };
  const convStack = {
    schema: 'creative-tech-triage-stack/1',
    modality: '3d',
    hubVersion: HUB,
    runtimes: [{ id: 'python-tier', name: 'astral-sh/uv', kind: 'python', tag: 'python-tier', setupMinutes: 30, builds: [] }],
    entries: [{
      id: '3d.a.way-x',
      option: 'A',
      label: 'Way X',
      alternative: 'Another way (X)',
      offerAlone: true,
      route: 'way-x',
      tasks: ['3d-realistic'],
      maker: 'example/way-x',
      makers: ['example/way-x'],
      licence,
      runtime: 'python-tier',
      status: 'candidate',
      packages: [{ id: 'way_x_f16', precision: 'f16', files: [{ repo: 'example/way-x', revision, path: 'model-x.safetensors', bytes: 1000, sha256: hash }] }],
      python: {
        requires: '>=3.10',
        torchMin: '2.6.0',
        devices: ['cuda', 'cpu'],
        memory: { cudaGiB: 6, source: 'https://example.org/readme' },
        environmentBytes: { cuda: 6e9, mps: 2e9, cpu: 1.5e9 },
        code: { repo: 'example/code', commit: revision, licence, files: [{ path: 'model.py', bytes: 1, sha256: hash }] },
        requirements: { 'linux-x86_64-cu126': { python: '3.10', index: 'https://download.pytorch.org/whl/cu126', packages: [{ name: 'example', version: '1.0', sha256: [hash] }] } },
        runner: 'triposg-mc',
        cutout: 'birefnet',
      },
    }],
  };
  const convStackFile = writeJson(convCwd, 'stack.json', convStack);
  const convSheet = readJson(sheetPath('nvidia-8'));
  convSheet.os.family = 'linux';
  convSheet.freeDiskGiB = 100;
  writeJson(convCwd, 'sheet.json', convSheet);
  writeJson(convCwd, 'proj/media/project.json', {
    triage: { '3d': { pick: 'A', answeredBy: 'user', licenceAccepted: [ACCEPTED('3d.a.way-x', 'MIT')] } },
  });
  const { deps: convDeps, calls: convCalls } = makeDeps(convCwd, { platform: 'linux', arch: 'x64', resolve: cmd => '/fake/' + cmd });
  const convBefore = byteListing(convCwd);
  const convRun = await convert.runCli(['--stack', convStackFile, '--project', 'proj', '--entry', '3d.a.way-x', '--sheet', 'sheet.json', '--dry-run'], convDeps);
  assert.equal(convRun.code, 2, convRun.err);
  assert.ok(convRun.err.startsWith(`refused: ${preChangeAltOf('Way X')}`), convRun.err);
  assert.equal(convRun.err, altRefusalOf('Way X'));
  assert.equal(convRun.err, `refused: ${lib.alternativeRefusal({ label: 'Way X' })}\n`);
  assert.deepEqual([convCalls.run.length, convCalls.fetch.length, convCalls.download.length], [0, 0, 0]);
  assert.deepEqual(byteListing(convCwd), convBefore);
});

test('per-OS order: real 3d.json fetch-stack refuses no-compile without route with alternativeRefusal and passes route check with triposg-mc', async t => {
  const stack = readJson(new URL('../../registry/skills/creative-tech-triage/references/stacks/3d.json', import.meta.url));
  const nc = stack.entries.find(e => e.id === '3d.a.triposg-nocompile');
  const compile = stack.entries.find(e => e.id === '3d.a.triposg');
  const trellis = stack.entries.find(e => e.id === '3d.a.trellis2');
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.os.family = 'windows';

  const runFetch = async (entry, record) => {
    const cwd = useDir(t);
    const stackFile = writeJson(cwd, 'stack.json', stack);
    writeJson(cwd, 'sheet.json', sheet);
    writeJson(cwd, 'proj/media/project.json', { triage: { '3d': record } });
    const { deps, calls } = makeDeps(cwd, { platform: 'win32', arch: 'x64', resolve: () => null });
    const before = byteListing(cwd);
    const res = await fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--entry', entry.id, '--sheet', 'sheet.json', '--hub-version', HUB], deps);
    assert.deepEqual(byteListing(cwd), before);
    assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
    return res;
  };

  const ncBase = {
    pick: 'A',
    answeredBy: 'user',
    use: 'personal',
    regionEuUkKr: 'no',
    licenceAccepted: lib.entryLicences(nc).map(({ licence }) => ACCEPTED(nc.id, licence.name)),
  };
  for (const route of [undefined, 'triposg']) {
    const rec = route === undefined ? ncBase : { ...ncBase, route };
    const r = await runFetch(nc, rec);
    assert.equal(r.code, 2, String(route));
    assert.equal(r.err, `refused: ${lib.alternativeRefusal(nc)}\n`, String(route));
  }

  const ncOk = await runFetch(nc, { ...ncBase, route: 'triposg-mc' });
  assert.equal(ncOk.code, 2);
  assert.equal(ncOk.err, `refused: not offered here: uv was not found on PATH; use ${trellis.label} instead. ${fit3d.PYTHON_POLICY}\n`);

  // Unchanged gate: compile entry on Windows needs no route and reaches the CUDA toolkit refusal next.
  const compileRec = {
    pick: 'A',
    answeredBy: 'user',
    use: 'personal',
    regionEuUkKr: 'no',
    licenceAccepted: lib.entryLicences(compile).map(({ licence }) => ACCEPTED(compile.id, licence.name)),
  };
  const compileRes = await runFetch(compile, compileRec);
  assert.equal(compileRes.code, 2);
  assert.equal(compileRes.err, `refused: not offered here: needs a CUDA 12 or 13 toolkit; found none; use ${trellis.label} instead; or choose TripoSG without a compile step, which needs no compiler. ${fit3d.PYTHON_POLICY}\n`);
});
