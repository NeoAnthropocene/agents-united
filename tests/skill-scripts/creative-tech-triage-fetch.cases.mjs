import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import {
  LEAK, MIRROR, listing, makeDeps, ok, readJson, sheetPath, stackPath, useDir, writeJson,
} from '../fixtures/creative-tech-triage/helpers.mjs';

const HUB = '1.2.3';
const MUSIC = 'sound.a.music-small';
const SPEECH = 'sound.a.speech-82m';
const ACCEPTED = id => ({ entry: id, licence: 'Example Community Licence', on: '2026-11-29' });
const RECORD = (over = {}) => ({ pick: 'A', answeredBy: 'user', licenceAccepted: [ACCEPTED(MUSIC), ACCEPTED(SPEECH)], ...over });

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
function fakes(stack, { gated = {}, corrupt = {}, runtimeCorrupt = null } = {}) {
  const store = new Map();
  const rows = rowsOf(stack);
  const builds = new Map(stack.runtimes.flatMap(r => r.builds).map(b => [b.asset, b]));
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
      assert.deepEqual(args.slice(0, at), ['--from', `huggingface_hub==${HUB}`]);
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
  const { deps, calls } = makeDeps(p.cwd, { run: f.run, download: f.download, hashFile: f.hashFile });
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
  await refused(t, { project: { withRecord: false } }, ['--entry', MUSIC], /D20/);
  const s = setup(t);
  writeJson(s.cwd, 'proj/media/project.json', { triage: { other: {} } });
  const run = await s.fetch(['--entry', MUSIC]);
  assert.equal(run.code, 2);
  assert.match(run.err, /D20/);
  noDownload(s.calls);
});

test('D20: a pick that is not option A is refused', async t => {
  for (const pick of ['B', 'C', 'D', null, undefined]) {
    await refused(t, { project: { record: RECORD({ pick }) } }, ['--entry', MUSIC], /D20/);
  }
});

test('D20: an answer that came from a timeout, or from no one, is not consent', async t => {
  for (const answeredBy of ['timeout', 'assistant', undefined]) {
    await refused(t, { project: { record: RECORD({ answeredBy }) } }, ['--entry', MUSIC], /D20.*not come from the user/);
  }
});

test('D22: an entry without an accepted licence is refused, also when another entry was accepted', async t => {
  await refused(t, { project: { record: RECORD({ licenceAccepted: [] }) } }, ['--entry', MUSIC], /D22/);
  await refused(t, { project: { record: RECORD({ licenceAccepted: undefined }) } }, ['--entry', MUSIC], /D22/);
  await refused(t, { project: { record: RECORD({ licenceAccepted: [ACCEPTED(SPEECH)] }) } }, ['--entry', MUSIC], /D22/);
  await refused(t, {}, ['--entry', `${MUSIC},sound.a.sfx-small`], /D22.*SFX Small/);
});

test('D23: a repository that is neither the maker, the allowed list nor the audio.cpp mirror is refused', async t => {
  for (const repo of ['randomuser/model', 'audio-cpp/another-repo', 'makerco2/music-small', 'Unsloth/x']) {
    const stack = readJson(stackPath('base'));
    stack.entries.find(e => e.id === MUSIC).packages.forEach(p => p.files.forEach(f => { f.repo = repo; }));
    await refused(t, { project: { stack } }, ['--entry', MUSIC], /D23.*not from the maker or an allowed source/);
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
    await refused(t, { project: { stack } }, ['--entry', MUSIC], /D23.*40-character commit/);
  }
});

test('D23: a mirror that the live check reports as gated is refused and nothing is downloaded', async t => {
  const s = await refused(t, { fakes: { gated: { [MIRROR]: true } } }, ['--entry', MUSIC], /D23.*gated/, { network: true });
  assert.ok(s.f.log.every(([, sub]) => sub === 'models'), 'only gated checks ran');
  const auto = await refused(t, { fakes: { gated: { [MIRROR]: 'auto' } }, project: { record: RECORD({ hfLogin: true }) } }, ['--entry', MUSIC], /D23.*gated/, { network: true });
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
  const withoutLogin = await refused(t, { project: { stack }, fakes: { gated: { 'makerco/music-small': true } } }, ['--entry', MUSIC], /D24.*hf auth login.*never takes or passes a token/s, { network: true });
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
  await refused(t, { project: { stack: readJson(stackPath('big')), record: RECORD({ licenceAccepted: [ACCEPTED('sound.a.music-big')] }) } }, ['--entry', 'sound.a.music-big'], /O2.*20 GB/);
  const ok20 = setup(t, { project: { stack: readJson(stackPath('big')), record: RECORD({ licenceAccepted: [ACCEPTED('sound.a.music-big')], largeDownloadApproved: true }) } });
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
  const dir = path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0');
  assert.equal(dest, path.join(dir, 'rt-windows-x64-cuda.zip'));
  const tar = s.calls.run.find(([cmd]) => cmd === 'tar');
  assert.deepEqual(tar[1], ['-xf', dest, '-C', dir]);
  assert.ok(s.calls.run.findIndex(([cmd]) => cmd === 'tar') > s.calls.run.findLastIndex(([cmd, args]) => cmd === 'uvx' && args.includes('download')));
  assert.equal(s.calls.fetch.length, 0);
});

test('--runtime with a corrupt archive exits 3, deletes only the archive and never unpacks it', async t => {
  const s = setup(t, { fakes: { runtimeCorrupt: { sha256: '0'.repeat(64) } } });
  const run = await s.fetch(['--entry', MUSIC, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(run.code, 3);
  assert.match(run.err, /snapshot broken: rt-windows-x64-cuda\.zip/);
  assert.ok(!fs.existsSync(path.join(s.cwd, 'proj', 'media', 'runtimes', 'rt', 'v1.0.0', 'rt-windows-x64-cuda.zip')));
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
