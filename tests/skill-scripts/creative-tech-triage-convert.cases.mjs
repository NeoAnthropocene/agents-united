// Plan 053: convert-stack, the conversion of the maker's verified originals into the GGUF files the 3D runtime loads. Fake deps only:
// no uv, no Python, no network, no real conversion. The runner is a recording fake that writes small stand-in files.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as convertStack from '../../registry/skills/creative-tech-triage/scripts/convert-stack.mjs';
import { LEAK, listing, makeDeps, ok, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const STACK = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/3d.json', import.meta.url));
const T = '3d.a.trellis2';
const F16 = 'trellis2_512_f16';
const Q8 = 'trellis2_512_q8_0';
const APPROVED = { on: '2026-11-29', answeredBy: 'user' };
const sha = text => crypto.createHash('sha256').update(text).digest('hex');
const sheetFile = ((entryStack = readJson(STACK).entries.find(e => e.id === T)) => () => entryStack)();
void sheetFile;

const entryOf = stack => stack.entries.find(e => e.id === T);
const recordFor = (over = {}) => ({
  pick: 'A', answeredBy: 'user',
  licenceAccepted: [...new Set(lib.entryLicences(entryOf(readJson(STACK))).map(l => l.licence.name))].map(licence => ({ entry: T, licence, on: '2026-11-29' })),
  conversionApproved: APPROVED, largeDownloadApproved: true, ...over,
});

/**
 * A project with the originals fetched (stand-in files, a manifest with one folder per repository) and the fakes of uv, the
 * downloader and the converter. `go(extra, over)` runs the command line; the project and the store of hashes persist across runs.
 */
function setup(t, { record = recordFor(), withRecord = true, withManifest = true, editStack = null, salt = '' } = {}) {
  const cwd = useDir(t);
  const stack = readJson(STACK);
  if (editStack) editStack(stack);
  const entry = entryOf(stack);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  const project = path.join(cwd, 'proj');
  const models = path.join(project, 'media', 'models', '3d');
  if (withRecord) writeJson(cwd, 'proj/media/project.json', { triage: { '3d': record } });
  else fs.mkdirSync(project, { recursive: true });
  const store = new Map();
  const rows = [];
  for (const file of entry.packages[0].files) {
    const abs = path.join(models, file.repo, ...file.path.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, 'stand-in original');
    store.set(abs, { bytes: file.bytes, sha256: file.sha256 });
    rows.push({ entry: T, repo: file.repo, revision: file.revision, path: file.path, target: `${file.repo}/${file.path}`, bytes: file.bytes, sha256: file.sha256 });
  }
  if (withManifest) writeJson(cwd, 'proj/media/models/3d/manifest.json', { schema: 'creative-tech-triage-manifest/1', modality: '3d', files: rows });
  const names = [...new Set(entry.packages[0].stages.flatMap(s => s.loads.map(l => l.name)))];
  const env = path.join(models, '.convert', 'venv');
  const python = path.join(env, 'bin', 'python');
  const log = { runEnv: [], uv: [], links: [] };
  const scripts = Object.fromEntries(entry.convert.scripts.map(s => [path.basename(s.path), s]));

  function build(over = {}) {
    const fakes = {
      resolve: cmd => (cmd === 'uv' ? '/fake/bin/uv' : null),
      hashFile: async file => {
        const found = store.get(file);
        if (!found) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
        return found;
      },
      run: async (cmd, args, opts) => {
        assert.ok(Array.isArray(args) && Number.isFinite(opts.timeoutMs));
        log.uv.push([cmd, args, opts.timeoutMs]);
        assert.equal(cmd, 'uv');
        if (args[0] === 'venv') { fs.mkdirSync(path.dirname(python), { recursive: true }); fs.writeFileSync(python, 'stand-in python'); }
        return ok();
      },
      download: async (url, dest) => {
        const script = scripts[path.basename(dest)];
        fs.writeFileSync(dest, 'stand-in script');
        store.set(dest, { bytes: script.bytes, sha256: script.sha256 });
        return url;
      },
      runEnv: async (cmd, args, opts) => {
        assert.ok(Array.isArray(args) && Number.isFinite(opts.timeoutMs));
        log.runEnv.push([cmd, args, opts]);
        const outDir = opts.env.TRELLIS_GGUF_OUT;
        const put = (file, label) => {
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, 'stand-in gguf');
          store.set(file, { bytes: 1000 + label.length, sha256: sha(`${salt}${label}`) });
        };
        if (path.basename(args[0]) === 'convert.py') for (const name of names) put(path.join(outDir, name), `f16/${name}`);
        else put(args[2], `${args[3]}/${path.basename(args[2])}`);
        return ok();
      },
      link: (from, to) => { log.links.push([from, to]); fs.linkSync(from, to); },
      ...over,
    };
    return makeDeps(cwd, fakes);
  }
  const go = async (extra = [], over = {}, { sheet = true } = {}) => {
    const { deps, calls } = build(over);
    const argv = ['--stack', stackFile, '--project', 'proj', '--entry', T, ...(sheet ? ['--package', F16] : []), ...extra];
    const run = await convertStack.runCli(argv, deps);
    return { run, calls };
  };
  return { cwd, stack, entry, stackFile, project, models, store, names, python, env, log, go, build, abs: (...p) => path.join(models, ...p) };
}

const quiet = result => assert.doesNotMatch((result.out + result.err).replace(/https:\/\/\S+/g, ''), LEAK);

// ------------------------------------------------------------------------------------------------ the refusals (nothing is written)

async function refused(t, options, extra, pattern, { sheet = true, over = {} } = {}) {
  const s = setup(t, options);
  const before = listing(s.cwd);
  const { run, calls } = await s.go(extra, over, { sheet });
  assert.equal(run.code, 2, run.out + run.err);
  assert.match(run.err, pattern);
  assert.match(run.err, /^refused: /);
  assert.deepEqual(listing(s.cwd), before, 'a refusal writes nothing');
  quiet(run);
  assert.ok(!(run.out + run.err).includes(s.cwd));
  assert.equal(calls.run.length + calls.download.length + s.log.runEnv.length + s.log.links.length, 0, 'a refusal runs nothing');
  return s;
}

test('a refusal writes nothing and runs nothing: no record, a timeout answer, a pick that is not A, a missing licence', async t => {
  await refused(t, { withRecord: false }, [], /D20: there is no project record/);
  await refused(t, { record: recordFor({ answeredBy: 'timeout' }) }, [], /timeout is not consent/);
  await refused(t, { record: recordFor({ pick: 'B' }) }, [], /the recorded pick is not option A/);
  await refused(t, { record: recordFor({ licenceAccepted: recordFor().licenceAccepted.slice(1) }) }, [], /D22: the licence/);
  await refused(t, { record: recordFor({ licenceAccepted: [] }) }, [], /D22/);
});

test('the conversion has its own go-ahead: missing, a timeout answer, or a malformed one is refused', async t => {
  const without = recordFor();
  delete without.conversionApproved;
  await refused(t, { record: without }, [], /own go-ahead[^]*runs on this computer in a project-local Python environment/);
  await refused(t, { record: recordFor({ conversionApproved: { on: '2026-11-29', answeredBy: 'timeout' } }) }, [], /own go-ahead/);
  await refused(t, { record: recordFor({ conversionApproved: { on: 'yesterday', answeredBy: 'user' } }) }, [], /own go-ahead/);
  await refused(t, { record: recordFor({ conversionApproved: true }) }, [], /own go-ahead/);
});

test('--delete-originals needs its own recorded yes', async t => {
  await refused(t, {}, ['--delete-originals'], /deleteOriginalsApproved/);
  await refused(t, { record: recordFor({ deleteOriginalsApproved: { on: '2026-11-29', answeredBy: 'timeout' } }) }, ['--delete-originals'], /deleteOriginalsApproved/);
});

test('uv missing: the one step the user does themselves, nothing installed', async t => {
  const s = setup(t);
  const before = listing(s.cwd);
  const { run, calls } = await s.go([], { resolve: () => null });
  assert.equal(run.code, 2);
  assert.match(run.err, /uv was not found\. Install uv yourself, in your own terminal, from https:\/\/docs\.astral\.sh\/uv\/getting-started\/installation\//);
  assert.match(run.err, /never installs uv, Python, a compiler or a CUDA toolkit and never uses sudo/);
  assert.deepEqual(listing(s.cwd), before);
  assert.equal(calls.run.length + calls.download.length + s.log.runEnv.length, 0);
  quiet(run);
});

test('an original that is missing, a link, or does not match the stack: run fetch-stack first, nothing written', async t => {
  const manifestMissing = await refused(t, { withManifest: false }, [], /run fetch-stack first/);
  assert.ok(manifestMissing);
  const gone = setup(t);
  fs.unlinkSync(gone.abs('microsoft/TRELLIS.2-4B/ckpts/ss_flow_img_dit_1_3B_64_bf16.safetensors'));
  const a = await gone.go();
  assert.equal(a.run.code, 2);
  assert.match(a.run.err, /is missing; run fetch-stack first/);
  const wrong = setup(t);
  const target = wrong.abs('timm/vit_large_patch16_dinov3.lvd1689m/model.safetensors');
  wrong.store.set(target, { ...wrong.store.get(target), sha256: 'f'.repeat(64) });
  const before = listing(wrong.cwd);
  const b = await wrong.go();
  assert.equal(b.run.code, 2);
  assert.match(b.run.err, /does not match the stack; run fetch-stack first/);
  assert.deepEqual(listing(wrong.cwd), before);
  const small = setup(t);
  const t2 = small.abs('ZhengPeng7/BiRefNet/config.json');
  small.store.set(t2, { ...small.store.get(t2), bytes: 1 });
  const c = await small.go();
  assert.equal(c.run.code, 2);
  assert.match(c.run.err, /run fetch-stack first/);
  for (const r of [a.run, b.run, c.run]) { quiet(r); assert.equal(r.out, ''); }
  assert.equal(gone.log.runEnv.length + wrong.log.runEnv.length, 0);
});

test('the same file path in two repositories is two different originals (the manifest folder per repository)', async t => {
  const s = setup(t);
  assert.notEqual(s.abs('timm/vit_large_patch16_dinov3.lvd1689m/model.safetensors'), s.abs('ZhengPeng7/BiRefNet/model.safetensors'));
  const { run } = await s.go(['--dry-run']);
  assert.equal(run.code, 0, run.err);
});

test('disk: the sheet must cover the peak; without a sheet the plan says the free disk is unknown', async t => {
  const small = readJson(sheetPath('nvidia-24'));
  small.freeDiskGiB = 10;
  const cwd0 = useDir(t);
  const smallSheet = writeJson(cwd0, 'small.json', small);
  const s = setup(t);
  fs.copyFileSync(smallSheet, path.join(s.cwd, 'small.json'));
  const before = listing(s.cwd);
  const { run } = await s.go(['--sheet', 'small.json', '--package', Q8], {}, { sheet: false });
  assert.equal(run.code, 2, run.err);
  assert.match(run.err, /free disk is below the \d+(\.\d+)? GiB the conversion needs at its peak/);
  assert.deepEqual(listing(s.cwd), before);
  const dry = await setup(t).go(['--dry-run']);
  assert.match(dry.run.out, /free disk unknown/);
  const big = setup(t);
  fs.copyFileSync(sheetPath('nvidia-24'), path.join(big.cwd, 'big.json'));
  const withSheet = await big.go(['--dry-run', '--sheet', 'big.json']);
  assert.equal(withSheet.run.code, 0, withSheet.run.err);
  assert.match(withSheet.run.out, /free disk 500 GiB/);
});

test('the peak over 20 GB needs largeDownloadApproved; the peak counts originals, F16 and quantized files x 1.1', async t => {
  const without = recordFor();
  delete without.largeDownloadApproved;
  await refused(t, { record: without }, [], /O2: the conversion peaks at \d+(\.\d+)? GB.*above 20 GB.*largeDownloadApproved/);
  const s = setup(t);
  const entry = s.entry;
  const f16 = entry.packages.find(p => p.id === F16);
  const peak = (lib.packageBytes(f16) + (await import('../../registry/skills/creative-tech-triage/scripts/fit-3d.mjs')).conversionBytes(entry, f16)) * 1.1;
  assert.ok(peak > 20e9);
  assert.match((await s.go(['--dry-run'])).run.out, new RegExp(`${Math.round(peak / 1e7) / 100} GB`));
  // A package that peaks below 20 GB needs no go-ahead: shrink the stack bytes of a small copy.
  const tiny = setup(t, { record: without, editStack: stack => {
    const e = entryOf(stack);
    for (const p of e.packages) for (const f of p.files) f.bytes = 1000;
    for (const p of e.packages) for (const st of p.stages) for (const l of st.loads) l.bytes = 1000;
  } });
  for (const [abs, row] of tiny.store) tiny.store.set(abs, { ...row, bytes: 1000 });
  const ran = await tiny.go(['--dry-run']);
  assert.equal(ran.run.code, 0, ran.run.err);
});

test('a project path that is a link is refused', async t => {
  const s = setup(t);
  try { fs.symlinkSync(s.project, path.join(s.cwd, 'linked'), 'junction'); } catch { t.skip('links cannot be made here'); return; }
  const before = listing(s.cwd);
  const { deps, calls } = s.build();
  const run = await convertStack.runCli(['--stack', s.stackFile, '--project', 'linked', '--entry', T, '--package', F16], deps);
  assert.equal(run.code, 2);
  assert.match(run.err, /link/);
  assert.deepEqual(listing(s.cwd), before);
  assert.equal(calls.run.length + s.log.runEnv.length, 0);
  const out = await convertStack.runCli(['--stack', s.stackFile, '--project', '../elsewhere', '--entry', T], deps);
  assert.equal(out.code, 2);
  assert.match(out.err, /inside the current folder/);
});

test('arguments and entry: unknown entry, a non-option-A entry, an unknown package, no entry given', async t => {
  const s = setup(t);
  const { deps } = s.build();
  const argv = (...extra) => ['--stack', s.stackFile, '--project', 'proj', ...extra];
  assert.equal((await convertStack.runCli(argv('--entry', 'nope'), deps)).code, 2);
  const other = s.stack.entries.find(e => e.option !== 'A');
  if (other) assert.equal((await convertStack.runCli(argv('--entry', other.id), deps)).code, 2);
  const badPkg = await convertStack.runCli(argv('--entry', T, '--package', 'nope'), deps);
  assert.equal(badPkg.code, 2);
  assert.match(badPkg.err, /no package/);
  assert.equal((await convertStack.runCli(['--stack', s.stackFile, '--project', 'proj'], deps)).code, 2);
  assert.equal((await convertStack.runCli(argv('--entry', T, '--bogus'), deps)).code, 2);
  assert.equal((await convertStack.runCli(['help'], deps)).code, 0);
});

// ------------------------------------------------------------------------------------------------ the plan

test('--dry-run prints the plan in the user words and runs and writes nothing', async t => {
  const s = setup(t);
  const before = listing(s.cwd);
  const { run, calls } = await s.go(['--dry-run']);
  assert.equal(run.code, 0, run.err);
  assert.match(run.out, /^dry run, nothing was touched or run:/);
  assert.match(run.out, /the maker's converter \(2 scripts at commit c0bed38c1578\) runs on this computer in a project-local Python environment/);
  assert.match(run.out, /gguf 0\.19\.0, numpy 2\.2\.6/);
  assert.match(run.out, /about 13\.61 MB/);
  assert.match(run.out, /About 13\.6 MB from PyPI/);
  assert.match(run.out, /expected time: about 18 minutes \(heuristic, unverified\)/);
  assert.match(run.out, /disk at the peak: \d+(\.\d+)? GB/);
  assert.match(run.out, /stay in the project after the conversion/);
  assert.deepEqual(listing(s.cwd), before);
  assert.equal(calls.run.length + calls.download.length + s.log.runEnv.length + s.log.links.length, 0);
  quiet(run);
  const q8 = await s.go(['--dry-run', '--package', Q8], {}, { sheet: false });
  assert.match(q8.run.out, /expected time: about 98 minutes/, 'environment 3 + convert 15 + 8 quantizations x 10 = 98');
  const del = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }) });
  assert.match((await del.go(['--dry-run', '--delete-originals'])).run.out, /are removed after a successful conversion/);
});

// ------------------------------------------------------------------------------------------------ a full fake run

const reqHashes = stack => entryOf(stack).convert.requirements.reduce((sum, r) => sum + r.sha256.length, 0);

test('a full fake run for f16: commit-pinned scripts, hashed requirements, the venv, hard links, the converter command and the record', async t => {
  const s = setup(t);
  const { run, calls } = await s.go();
  assert.equal(run.code, 0, run.err);
  quiet(run);
  const commit = s.stack.runtimes[0].commit;
  assert.deepEqual(calls.download.map(([url, dest]) => [url, path.basename(dest)]), [
    [`https://raw.githubusercontent.com/pwilkin/trellis.cpp/${commit}/tools/convert.py`, 'convert.py'],
    [`https://raw.githubusercontent.com/pwilkin/trellis.cpp/${commit}/tools/quantize_gguf.py`, 'quantize_gguf.py'],
  ]);
  assert.ok(calls.download.every(([url]) => /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[0-9a-f]{40}\//.test(url)));
  const req = fs.readFileSync(s.abs('.convert', 'requirements.txt'), 'utf8');
  assert.equal((req.match(/--hash=sha256:/g) ?? []).length, reqHashes(s.stack));
  assert.ok(req.startsWith('gguf==0.19.0 \\\n    --hash=sha256:70bcd10e'));
  assert.ok(!req.includes('\r'));
  assert.ok(req.endsWith('\n') && !req.trimEnd().endsWith('\\'));
  assert.equal(req.split('\n').filter(l => /^\S/.test(l)).length, 10);
  const reqPath = s.abs('.convert', 'requirements.txt');
  assert.deepEqual(s.log.uv, [
    ['uv', ['venv', '--no-python-downloads', s.env], 10 * 60 * 1000],
    ['uv', ['pip', 'install', '--python', s.python, '--no-python-downloads', '--require-hashes', '--no-deps', '--only-binary', ':all:', '--index-url', 'https://pypi.org/simple', '-r', reqPath], 20 * 60 * 1000],
  ]);
  const layout = s.entry.layout.files;
  assert.equal(s.log.links.length, layout.length);
  for (const f of layout) {
    const original = s.abs(f.repo, ...f.path.split('/'));
    const linked = s.abs('.convert', 'input', ...f.as.split('/'));
    assert.deepEqual(s.log.links.find(([, to]) => to === linked)?.[0], original);
    assert.ok(fs.statSync(original).nlink >= 2 && fs.statSync(linked).nlink >= 2, 'a hard link, not a copy');
  }
  assert.equal(s.log.runEnv.length, 1);
  const [cmd, args, opts] = s.log.runEnv[0];
  assert.equal(cmd, s.python);
  assert.deepEqual(args, [s.abs('.convert', 'tools', 'convert.py'), 'ss_flow', 'shape_flow_512', 'tex_flow_512', 'shape_dec', 'tex_dec', 'ss_dec', 'dinov3', 'birefnet']);
  assert.deepEqual(Object.keys(opts.env).sort(), ['TRELLIS_FAMILY', 'TRELLIS_GGUF_OUT', 'TRELLIS_MODELS']);
  assert.deepEqual(opts.env, { TRELLIS_MODELS: s.abs('.convert', 'input'), TRELLIS_GGUF_OUT: s.abs('gguf', 'f16'), TRELLIS_FAMILY: 'trellis' });
  assert.equal(opts.timeoutMs, 60 * 60 * 1000);
  const record = readJson(s.abs('converted.json'));
  assert.equal(record.schema, 'creative-tech-triage-converted/1');
  assert.equal(record.entry, T);
  assert.equal(record.runtimeCommit, commit);
  assert.deepEqual(record.scripts.map(x => x.path), ['tools/convert.py', 'tools/quantize_gguf.py']);
  assert.equal(record.requirementsSha256, sha(req));
  assert.deepEqual(Object.keys(record.packages), ['f16']);
  assert.equal(record.packages.f16.status, 'recorded, not pinned');
  assert.equal(record.packages.f16.recordedOn, '2026-11-29');
  assert.deepEqual(record.packages.f16.files.map(f => f.name).sort(), [...s.names].sort());
  assert.ok(record.packages.f16.files.every(f => /^[0-9a-f]{64}$/.test(f.sha256) && f.bytes > 0));
  assert.match(run.out, /the originals stay in proj\/media\/models\/3d/);
  assert.ok(fs.existsSync(s.abs('ckpts')) === false && fs.existsSync(s.abs('timm/vit_large_patch16_dinov3.lvd1689m/model.safetensors')), 'the originals stay');
  // A second run of the same package reuses the environment and agrees with the record.
  const before = fs.readFileSync(s.abs('converted.json'), 'utf8');
  const again = await s.go();
  assert.equal(again.run.code, 0, again.run.err);
  assert.equal(s.log.uv.filter(([, a]) => a[0] === 'venv').length, 1, 'the venv is made once');
  assert.deepEqual(readJson(s.abs('converted.json')).packages, JSON.parse(before).packages);
});

test('a full fake run for q8_0: the F16 files first, then each quantized, both recorded', async t => {
  const s = setup(t);
  const { run } = await s.go(['--package', Q8], {}, { sheet: false });
  assert.equal(run.code, 0, run.err);
  assert.equal(s.log.runEnv.length, 1 + s.names.length);
  const scriptsDir = s.abs('.convert', 'tools');
  const quantizeRuns = s.log.runEnv.slice(1);
  assert.deepEqual(quantizeRuns.map(([cmd, args]) => [cmd, args]), s.names.map(name => [s.python, [path.join(scriptsDir, 'quantize_gguf.py'), s.abs('gguf', 'f16', name), s.abs('gguf', 'q8_0', name), 'Q8_0']]));
  assert.ok(quantizeRuns.every(([, , o]) => o.timeoutMs === 30 * 60 * 1000 && Object.keys(o.env).sort().join() === 'TRELLIS_FAMILY,TRELLIS_GGUF_OUT,TRELLIS_MODELS'));
  const record = readJson(s.abs('converted.json'));
  assert.deepEqual(Object.keys(record.packages).sort(), ['f16', 'q8_0']);
  assert.equal(record.packages.q8_0.files.length, s.names.length);
  for (const name of s.names) assert.ok(fs.existsSync(s.abs('gguf', 'q8_0', name)));
  const q4 = setup(t);
  assert.equal((await q4.go(['--package', 'trellis2_512_q4_0'], {}, { sheet: false })).run.code, 0);
  assert.equal(q4.log.runEnv[1][1][3], 'Q4_0');
});

test('the shipped stack runs with the pick of the fit rule when a sheet is given and no package', async t => {
  const s = setup(t);
  fs.copyFileSync(sheetPath('nvidia-24'), path.join(s.cwd, 'sheet.json'));
  const { run } = await s.go(['--sheet', 'sheet.json', '--dry-run'], {}, { sheet: false });
  assert.equal(run.code, 0, run.err);
  assert.match(run.out, /package trellis2_512_f16 \(f16\)/);
});

// ------------------------------------------------------------------------------------------------ failures after a write

test('a converter script that does not match the stack is removed and nothing runs (exit 3)', async t => {
  const s = setup(t);
  const bad = async (url, dest) => {
    fs.writeFileSync(dest, 'tampered');
    s.store.set(dest, path.basename(dest) === 'convert.py' ? { bytes: 14766, sha256: 'e'.repeat(64) } : { bytes: 2090, sha256: s.entry.convert.scripts[1].sha256 });
  };
  const { run, calls } = await s.go([], { download: bad });
  assert.equal(run.code, 3, run.err);
  assert.match(run.err, /snapshot broken: the converter script tools\/convert\.py does not match the stack \(sha256\)/);
  assert.ok(!fs.existsSync(s.abs('.convert', 'tools', 'convert.py')));
  assert.equal(calls.run.length + s.log.runEnv.length + s.log.links.length, 0, 'nothing ran after the mismatch');
  assert.ok(!fs.existsSync(s.abs('converted.json')));
  quiet(run);
  const sized = setup(t);
  const r2 = await sized.go([], { download: async (url, dest) => { fs.writeFileSync(dest, 'x'); sized.store.set(dest, { bytes: 3, sha256: 'a'.repeat(64) }); } });
  assert.equal(r2.run.code, 3);
  assert.match(r2.run.err, /\(size\)/);
});

test('a download that throws is exit 3 with nothing else done', async t => {
  const s = setup(t);
  const { run } = await s.go([], { download: async () => { throw new Error('offline'); } });
  assert.equal(run.code, 3);
  assert.match(run.err, /could not be downloaded/);
  assert.equal(s.log.runEnv.length + s.log.uv.length, 0);
});

test('a quantize failure after the F16 conversion is exit 4: F16 and its record kept, the partial output removed', async t => {
  const s = setup(t);
  let calls = 0;
  const inner = s.build().deps; // the same fakes, to delegate to
  void inner;
  const { run } = await s.go(['--package', Q8], {
    runEnv: async (cmd, args, opts) => {
      s.log.runEnv.push([cmd, args, opts]);
      calls += 1;
      const outDir = opts.env.TRELLIS_GGUF_OUT;
      fs.mkdirSync(outDir, { recursive: true });
      if (path.basename(args[0]) === 'convert.py') {
        for (const name of s.names) { fs.writeFileSync(path.join(outDir, name), 'f16'); s.store.set(path.join(outDir, name), { bytes: 11, sha256: sha(`f16/${name}`) }); }
        return ok();
      }
      fs.writeFileSync(args[2], 'partial');
      return calls >= 4 ? { status: 'ok', code: 1, out: '', stdout: '' } : ok();
    },
  }, { sheet: false });
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /^stopped after writing: quantizing .*\.gguf to q8_0 did not complete/);
  assert.match(run.err, /kept: proj\/media\/models\/3d\/gguf\/f16 \(8 file\(s\), recorded\)/);
  assert.match(run.err, /removed: proj\/media\/models\/3d\/gguf\/q8_0 \(\d+ partial file\(s\)\)/);
  assert.equal(fs.readdirSync(s.abs('gguf', 'f16')).length, 8, 'the F16 files stay');
  assert.deepEqual(fs.readdirSync(s.abs('gguf', 'q8_0')), [], 'the partial quantized output is gone');
  assert.deepEqual(Object.keys(readJson(s.abs('converted.json')).packages), ['f16'], 'the record keeps the F16 files only');
  assert.equal(fs.statSync(s.abs('timm/vit_large_patch16_dinov3.lvd1689m/model.safetensors')).isFile(), true, 'the originals stay');
  quiet(run);
});

test('a converter that fails before writing anything is exit 3; one that wrote part of the output is exit 4 and removes it', async t => {
  const s = setup(t);
  const fail = await s.go([], { runEnv: async (cmd, args, opts) => { s.log.runEnv.push([cmd, args, opts]); return { status: 'ok', code: 1, out: '', stdout: '' }; } });
  assert.equal(fail.run.code, 3, fail.run.err);
  assert.ok(!fs.existsSync(s.abs('converted.json')));
  const t2 = setup(t);
  const partial = await t2.go([], { runEnv: async (cmd, args, opts) => {
    fs.writeFileSync(path.join(opts.env.TRELLIS_GGUF_OUT, 'ss_flow.gguf'), 'half');
    return { status: 'timeout', code: null, out: '', stdout: '' };
  } });
  assert.equal(partial.run.code, 4, partial.run.err);
  assert.match(partial.run.err, /removed: proj\/media\/models\/3d\/gguf\/f16 \(1 partial file\(s\)\)/);
  assert.deepEqual(fs.readdirSync(t2.abs('gguf', 'f16')), []);
});

test('uv failing to make the environment or install is exit 3 and nothing is converted', async t => {
  const s = setup(t);
  const venv = await s.go([], { run: async () => ({ status: 'ok', code: 1, out: '', stdout: '' }) });
  assert.equal(venv.run.code, 3);
  assert.match(venv.run.err, /could not create the environment/);
  assert.equal(s.log.runEnv.length, 0);
  const t2 = setup(t);
  const pip = await t2.go([], { run: async (cmd, args) => {
    if (args[0] === 'venv') { fs.mkdirSync(path.dirname(t2.python), { recursive: true }); fs.writeFileSync(t2.python, 'py'); return ok(); }
    return { status: 'timeout', code: null, out: '', stdout: '' };
  } });
  assert.equal(pip.run.code, 3);
  assert.match(pip.run.err, /installing the pinned packages did not complete \(timeout\)/);
  assert.equal(t2.log.runEnv.length, 0);
});

test('a hard link that cannot be made stops the run: no copy, no conversion (exit 3)', async t => {
  const s = setup(t);
  let made = 0;
  const { run } = await s.go([], { link: (from, to) => {
    made += 1;
    if (made === 3) throw Object.assign(new Error('cross-device'), { code: 'EXDEV' });
    fs.linkSync(from, to);
  } });
  assert.equal(run.code, 3, run.err);
  assert.match(run.err, /could not hard-link .* \(EXDEV\); a copy would double the disk need/);
  assert.equal(s.log.runEnv.length, 0);
  const inputDir = s.abs('.convert', 'input');
  const left = fs.existsSync(inputDir) ? fs.readdirSync(inputDir, { recursive: true, withFileTypes: true }).filter(d => d.isFile()) : [];
  assert.equal(left.length, 0, 'the links made before the failure were removed and nothing was copied');
});

test('a second run whose converted file differs from the record is exit 3: the record is kept, the new output removed', async t => {
  const s = setup(t);
  assert.equal((await s.go()).run.code, 0);
  const recordText = fs.readFileSync(s.abs('converted.json'), 'utf8');
  const second = setup(t);
  void second;
  const changed = await s.go([], {
    runEnv: async (cmd, args, opts) => {
      s.log.runEnv.push([cmd, args, opts]);
      for (const name of s.names) {
        const file = path.join(opts.env.TRELLIS_GGUF_OUT, name);
        fs.writeFileSync(file, 'different');
        s.store.set(file, { bytes: 77, sha256: sha(`other/${name}`) });
      }
      return ok();
    },
  });
  assert.equal(changed.run.code, 3, changed.run.err);
  assert.match(changed.run.err, /ss_flow\.gguf differs from the record \((size|sha256)\)/);
  assert.equal(fs.readFileSync(s.abs('converted.json'), 'utf8'), recordText, 'the record is kept as it was');
  assert.deepEqual(fs.readdirSync(s.abs('gguf', 'f16')), [], 'the new output is removed');
  quiet(changed.run);
  // A record of another entry or runtime commit cannot be compared and is refused before anything runs.
  const foreign = JSON.parse(recordText);
  foreign.runtimeCommit = 'a'.repeat(40);
  fs.writeFileSync(s.abs('converted.json'), `${JSON.stringify(foreign, null, 2)}\n`);
  const refusedRun = await s.go();
  assert.equal(refusedRun.run.code, 2);
  assert.match(refusedRun.run.err, /belongs to another entry or runtime commit/);
});

test('convert.expected, once a maintainer pins it as { precision: [{ name, bytes, sha256 }] }, is compared too (exit 3 without a record)', async t => {
  const s = setup(t);
  const expected = { f16: s.names.map(name => ({ name, bytes: 1000 + `f16/${name}`.length, sha256: sha(`f16/${name}`) })) };
  const pinned = setup(t, { editStack: stack => { entryOf(stack).convert.expected = expected; } });
  const good = await pinned.go();
  assert.equal(good.run.code, 0, good.run.err);
  const wrong = setup(t, { editStack: stack => { entryOf(stack).convert.expected = { f16: expected.f16.map((e, i) => (i === 0 ? { ...e, sha256: 'b'.repeat(64) } : e)) }; } });
  const bad = await wrong.go();
  assert.equal(bad.run.code, 3, bad.run.err);
  assert.match(bad.run.err, /differs from the expected value \(sha256\)/);
  assert.ok(!fs.existsSync(wrong.abs('converted.json')), 'nothing is recorded when the expected value fails');
});

// ------------------------------------------------------------------------------------------------ --delete-originals

test('--delete-originals with its recorded yes removes the originals and the input links, and the manifest stops listing them', async t => {
  const s = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }) });
  const { run } = await s.go(['--delete-originals']);
  assert.equal(run.code, 0, run.err);
  assert.match(run.out, /the originals were removed as you asked/);
  for (const f of s.entry.packages[0].files) assert.ok(!fs.existsSync(s.abs(f.repo, ...f.path.split('/'))), `${f.path} is gone`);
  const left = fs.existsSync(s.abs('.convert', 'input'))
    ? fs.readdirSync(s.abs('.convert', 'input'), { recursive: true, withFileTypes: true }).filter(d => d.isFile()) : [];
  assert.equal(left.length, 0, 'the input links are gone');
  assert.deepEqual(readJson(s.abs('manifest.json')).files, []);
  assert.equal(readJson(s.abs('manifest.json')).schema, 'creative-tech-triage-manifest/1');
  assert.equal(fs.readdirSync(s.abs('gguf', 'f16')).length, 8, 'the converted files stay');
  assert.ok(fs.existsSync(s.abs('converted.json')));
  quiet(run);
});

// ------------------------------------------------------------------------------------------------ the helpers

test('originalPath: the manifest target, which must be where fileTarget puts the file for the entry; never outside', () => {
  const project = path.join(path.sep, 'p');
  const models = path.join(project, 'media', 'models', '3d');
  const multi = { makers: ['a/b', 'c/d'] };
  const single = {};
  assert.equal(convertStack.originalPath(project, models, { repo: 'a/b', path: 'x.json', target: 'a/b/x.json' }, multi), path.join(models, 'a', 'b', 'x.json'));
  assert.equal(convertStack.originalPath(project, models, { repo: 'a/b', path: 'ckpts/x.safetensors' }, single), path.join(models, 'ckpts', 'x.safetensors'), 'an older row reads as target = path');
  assert.equal(convertStack.originalPath(project, models, { repo: 'a/b', path: 'x.json', target: 'c/d/x.json' }, multi), null, 'a row pointing at another repository folder');
  assert.equal(convertStack.originalPath(project, models, { repo: 'a/b', path: 'x.json' }, multi), null, 'a multi-maker row without its target');
  assert.equal(convertStack.originalPath(project, models, { repo: 'a/b', path: '../x' }, single), null);
  assert.equal(convertStack.originalPath(project, models, { repo: 'a/b', path: 'x', target: '../../x' }, single), null);
});

test('requirementsText: one --hash line per wheel hash, the last without a backslash, LF only', () => {
  const text = convertStack.requirementsText([{ name: 'a', version: '1.0', sha256: ['A'.repeat(64), 'b'.repeat(64)] }, { name: 'c', version: '2', sha256: ['c'.repeat(64)] }]);
  assert.equal(text, `a==1.0 \\\n    --hash=sha256:${'a'.repeat(64)} \\\n    --hash=sha256:${'b'.repeat(64)}\nc==2 \\\n    --hash=sha256:${'c'.repeat(64)}\n`);
});

test('the real runner: a fake exec gets an argument array, the env without secrets plus the call env, and statuses map as safeRunner', async () => {
  const seen = [];
  const exec = (cmd, args, options, cb) => { seen.push({ cmd, args, options }); cb(null, 'out', ''); };
  const runner = convertStack.makeEnvRunner({ PATH: '/bin', HF_TOKEN: 'x', MY_SECRET: 'x', API_KEY: 'x', SOME_PASSWORD: 'x', KEEP: '1' }, 'linux', exec);
  const result = await runner('/py', ['a'], { timeoutMs: 5, env: { TRELLIS_FAMILY: 'trellis' } });
  assert.equal(result.status, 'ok');
  assert.equal(seen[0].options.shell, false);
  assert.equal(seen[0].options.windowsHide, true);
  assert.equal(seen[0].options.timeout, 5);
  assert.deepEqual(Object.keys(seen[0].options.env).sort(), ['KEEP', 'NO_COLOR', 'PATH', 'PYTHONUNBUFFERED', 'TRELLIS_FAMILY']);
  const fail = (error) => convertStack.makeEnvRunner({}, 'linux', (c, a, o, cb) => cb(error, '', ''))('/py', [], { timeoutMs: 1 });
  assert.equal((await fail(Object.assign(new Error('x'), { code: 'ENOENT' }))).status, 'missing');
  assert.equal((await fail(Object.assign(new Error('x'), { killed: true }))).status, 'timeout');
  assert.deepEqual((({ status, code }) => ({ status, code }))(await fail(Object.assign(new Error('x'), { code: 3 }))), { status: 'ok', code: 3 });
  assert.equal((await convertStack.makeEnvRunner({}, 'win32', exec)('C:\\x\\tool.cmd', [], { timeoutMs: 1 })).status, 'refused');
});

test('a manifest row whose target is not where fileTarget puts that file is refused before anything runs, even when the bytes there verify', async t => {
  const s = setup(t);
  const manifest = readJson(s.abs('manifest.json'));
  const row = manifest.files.find(r => r.repo === 'ZhengPeng7/BiRefNet' && r.path === 'model.safetensors');
  // Point BiRefNet's row at a copy placed in the DINOv3 repository folder, with BiRefNet's own size and hash.
  row.target = `timm/vit_large_patch16_dinov3.lvd1689m/birefnet-copy/${row.path}`;
  const planted = s.abs(...row.target.split('/'));
  fs.mkdirSync(path.dirname(planted), { recursive: true });
  fs.writeFileSync(planted, 'stand-in original');
  s.store.set(planted, { bytes: row.bytes, sha256: row.sha256 });
  writeJson(s.models, 'manifest.json', manifest);
  const before = listing(s.cwd);
  const { run, calls } = await s.go();
  assert.equal(run.code, 2, run.out + run.err);
  assert.match(run.err, /^refused: the manifest gives model\.safetensors an unsafe location; run fetch-stack first/);
  assert.deepEqual(listing(s.cwd), before);
  assert.equal(calls.run.length + calls.download.length + s.log.runEnv.length + s.log.links.length, 0);
});
