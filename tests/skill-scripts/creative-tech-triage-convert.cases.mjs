import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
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
const entryOf = stack => stack.entries.find(e => e.id === T);
const scriptBytes = file => Buffer.from(`fixture bytes for ${file}`);
function approvalDigest(stack, packageId = F16, deleteTargets = null) {
  const { convert, layout, runtime, id, packages, makers } = entryOf(stack);
  const { name, commit } = stack.runtimes.find(r => r.id === runtime);
  const { precision } = packages.find(p => p.id === packageId);
  const approval = { runtime: { name, commit }, convert, layout, id, packages, makers, selected: { id: packageId, precision }, deleteTargets };
  const keys = new Set();
  JSON.stringify(approval, (key, value) => { keys.add(key); return value; });
  return sha(JSON.stringify(approval, [...keys].sort()));
}
const recordFor = (over = {}) => ({
  pick: 'A', answeredBy: 'user',
  licenceAccepted: [...new Set(lib.entryLicences(entryOf(readJson(STACK))).map(l => l.licence.name))].map(licence => ({ entry: T, licence, on: '2026-11-29' })),
  conversionApproved: APPROVED, largeDownloadApproved: true, ...over,
});

/**
 * A project with the originals fetched (stand-in files, a manifest with one folder per repository) and the fakes of uv, the
 * downloader and the converter. `go(extra, over)` runs the command line; the project and the store of hashes persist across runs.
 */
function setup(t, { record = recordFor(), withRecord = true, withManifest = true, editStack = null, salt = '', projectName = 'proj', approvedPackage = F16, triageUse = undefined } = {}) {
  const cwd = useDir(t);
  const stack = readJson(STACK);
  for (const script of entryOf(stack).convert.scripts) {
    const bytes = scriptBytes(script.path);
    Object.assign(script, { bytes: bytes.length, sha256: sha(bytes) });
  }
  if (editStack) editStack(stack);
  if (record.conversionApproved === APPROVED) {
    const pkg = entryOf(stack).packages.find(p => p.id === approvedPackage);
    const deleteTargets = record.deleteOriginalsApproved === APPROVED
      ? [...new Set(pkg.files.map(f => lib.targetKey(lib.fileTarget('.', entryOf(stack), f).rel)))].sort() : null;
    record = { ...record, conversionApproved: { ...APPROVED, convertDigest: approvalDigest(stack, approvedPackage, deleteTargets) } };
  }
  const entry = entryOf(stack);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  const project = path.join(cwd, projectName);
  const models = path.join(project, 'media', 'models', '3d');
  if (withRecord) writeJson(cwd, `${projectName}/media/project.json`, { triage: { '3d': record, ...(triageUse === undefined ? {} : { use: triageUse }) } });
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
  if (withManifest) writeJson(cwd, `${projectName}/media/models/3d/manifest.json`, { schema: 'creative-tech-triage-manifest/1', modality: '3d', files: rows });
  const names = [...new Set(entry.packages[0].stages.flatMap(s => s.loads.map(l => l.name)))];
  const runDir = path.join(models, '.convert', 'run-fixture');
  const env = path.join(runDir, 'venv');
  const python = path.join(env, 'bin', 'python');
  const log = { runEnv: [], uv: [], links: [], fetch: [] };
  const scripts = Object.fromEntries(entry.convert.scripts.map(s => [path.basename(s.path), s]));

  function build(over = {}) {
    const fakes = {
      resolve: cmd => (cmd === 'uv' ? '/fake/bin/uv' : null),
      runId: () => 'fixture',
      fetchBytes: async (url, opts) => {
        log.fetch.push([url, opts]);
        return scriptBytes(scripts[path.basename(url)].path);
      },
      hashFile: async file => {
        const found = store.get(file);
        if (found) return found;
        const bytes = fs.readFileSync(file);
        return { bytes: bytes.length, sha256: sha(bytes) };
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
        if (cmd === '/fake/bin/uv') {
          log.uv.push([cmd, args, opts]);
          if (args[0] === 'venv') {
            fs.mkdirSync(path.dirname(python), { recursive: true });
            fs.writeFileSync(python, 'stand-in python');
          } else log.requirements = fs.readFileSync(args.at(-1), 'utf8');
          return ok();
        }
        log.runEnv.push([cmd, args, opts]);
        if (args[0] === '-I') args = args.slice(1);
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
      link: (from, to) => { log.links.push([from, to]); fs.linkSync(from, to); store.set(to, store.get(from)); },
      ...over,
    };
    return makeDeps(cwd, fakes);
  }
  const go = async (extra = [], over = {}, { sheet = true } = {}) => {
    const { deps, calls } = build(over);
    const argv = ['--stack', stackFile, '--project', projectName, '--entry', T, ...(sheet ? ['--package', F16] : []), ...extra];
    const run = await convertStack.runCli(argv, deps);
    return { run, calls };
  };
  return { cwd, stack, entry, stackFile, project, models, store, names, runDir, python, env, log, go, build, abs: (...p) => path.join(models, ...p) };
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

test('the peak plus what the project holds over 20 GB needs largeDownloadApproved', async t => {
  const without = recordFor();
  delete without.largeDownloadApproved;
  await refused(t, { record: without }, [], /O2: the conversion peaks at \d+(\.\d+)? GB.*above 20 GB.*largeDownloadApproved/);
  const s = setup(t);
  const entry = s.entry;
  const f16 = entry.packages.find(p => p.id === F16);
  // Item 5: the peak counts what this run writes (F16, quantized, 3 x the PyPI download, the previous set); the originals count in what the project holds.
  const peak = ((await import('../../registry/skills/creative-tech-triage/scripts/fit-3d.mjs')).conversionBytes(entry, f16) + 3 * entry.convert.pypiDownloadBytes) * 1.1;
  assert.ok(peak + lib.packageBytes(f16) > 20e9);
  assert.match((await s.go(['--dry-run'])).run.out, new RegExp(`${Math.round(peak / 1e7) / 100} GB`));
  // A package that peaks below 20 GB needs no go-ahead: shrink the stack bytes of a small copy.
  const tiny = setup(t, { record: without, editStack: stack => {
    stack.entries = stack.entries.filter(e => e.runtime !== 'python-tier');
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
  assert.deepEqual(s.log.fetch.map(([url]) => url), s.entry.convert.scripts.map(script =>
    `https://raw.githubusercontent.com/pwilkin/trellis.cpp/${commit}/${script.path}`));
  assert.ok(s.log.fetch.every(([, opts]) => opts.timeoutMs > 0));
  assert.equal(calls.download.length + calls.run.length, 0);
  const req = s.log.requirements;
  assert.equal((req.match(/--hash=sha256:/g) ?? []).length, reqHashes(s.stack));
  assert.ok(req.startsWith('gguf==0.19.0 \\\n    --hash=sha256:70bcd10e'));
  assert.ok(!req.includes('\r'));
  assert.ok(req.endsWith('\n') && !req.trimEnd().endsWith('\\'));
  assert.equal(req.split('\n').filter(l => /^\S/.test(l)).length, 10);
  const reqPath = path.join(s.runDir, 'requirements.txt');
  assert.deepEqual(s.log.uv.map(([cmd, args, opts]) => [cmd, args, opts.timeoutMs]), [
    ['/fake/bin/uv', ['venv', '--no-config', '--no-python-downloads', s.env], 10 * 60 * 1000],
    ['/fake/bin/uv', ['pip', 'install', '--no-config', '--python', s.python, '--no-python-downloads', '--require-hashes', '--no-deps', '--only-binary', ':all:', '--index-url', 'https://pypi.org/simple', '-r', reqPath], 20 * 60 * 1000],
  ]);
  const layout = s.entry.layout.files;
  assert.equal(s.log.links.length, layout.length);
  for (const f of layout) {
    const original = s.abs(f.repo, ...f.path.split('/'));
    const linked = path.join(s.runDir, 'input', ...f.as.split('/'));
    assert.deepEqual(s.log.links.find(([, to]) => to === linked)?.[0], original);
  }
  assert.equal(s.log.runEnv.length, 1);
  const [cmd, args, opts] = s.log.runEnv[0];
  assert.equal(cmd, s.python);
  assert.deepEqual(args, ['-I', path.join(s.runDir, 'tools', 'convert.py'), 'ss_flow', 'shape_flow_512', 'tex_flow_512', 'shape_dec', 'tex_dec', 'ss_dec', 'dinov3', 'birefnet']);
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
});

test('a full fake run for q8_0: the F16 files first, then each quantized, both recorded', async t => {
  const s = setup(t, { approvedPackage: Q8 });
  const { run } = await s.go(['--package', Q8], {}, { sheet: false });
  assert.equal(run.code, 0, run.err);
  assert.equal(s.log.runEnv.length, 1 + s.names.length);
  const scriptsDir = path.join(s.runDir, 'tools');
  const quantizeRuns = s.log.runEnv.slice(1);
  assert.deepEqual(quantizeRuns.map(([cmd, args]) => [cmd, args]), s.names.map(name => [s.python, ['-I', path.join(scriptsDir, 'quantize_gguf.py'), path.join(s.runDir, 'out', 'f16', name), path.join(s.runDir, 'out', 'q8_0', name), 'Q8_0']]));
  assert.ok(quantizeRuns.every(([, , o]) => o.timeoutMs === 30 * 60 * 1000));
  const record = readJson(s.abs('converted.json'));
  assert.deepEqual(Object.keys(record.packages).sort(), ['f16', 'q8_0']);
  assert.equal(record.packages.q8_0.files.length, s.names.length);
  for (const name of s.names) assert.ok(fs.existsSync(s.abs('gguf', 'q8_0', name)));
  const q4 = setup(t, { approvedPackage: 'trellis2_512_q4_0' });
  assert.equal((await q4.go(['--package', 'trellis2_512_q4_0'], {}, { sheet: false })).run.code, 0);
  assert.equal(q4.log.runEnv[1][1].at(-1), 'Q4_0');
});

test('the shipped stack runs with the pick of the fit rule when a sheet is given and no package', async t => {
  const s = setup(t);
  fs.copyFileSync(sheetPath('nvidia-24'), path.join(s.cwd, 'sheet.json'));
  const { run } = await s.go(['--sheet', 'sheet.json', '--dry-run'], {}, { sheet: false });
  assert.equal(run.code, 0, run.err);
  assert.match(run.out, /package trellis2_512_f16 \(f16\)/);
});

// ------------------------------------------------------------------------------------------------ failures after a write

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

/**
 * A fake process tree: the spawned child and one grandchild it started. Killing the child alone (child.kill) leaves the grandchild
 * running; the tree kill ends both. What it cannot show: how a real Windows venv launcher (python.exe starting the base interpreter)
 * behaves under taskkill /T, or a real POSIX process group; those are the shared killTree's own behaviour, unverified here.
 */
function fakeTree({ exitCode = 0, hang = false, stdout = 'out' } = {}) {
  const tree = { child: true, grandchild: true, spawned: [] };
  const spawnFn = (file, args, options) => {
    const child = new EventEmitter();
    child.pid = 4242;
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => { tree.child = false; queueMicrotask(() => child.emit('close', null)); return true; };
    child.unref = () => {};
    tree.spawned.push({ file, args, options, child });
    if (!hang) queueMicrotask(() => { child.stdout.end(stdout); child.stderr.end(); tree.child = false; tree.grandchild = false; child.emit('close', exitCode); });
    return child;
  };
  const kill = async (child) => { tree.child = false; tree.grandchild = false; child.emit('close', null); };
  return { tree, spawnFn, kill };
}

test('the real runner: an argument array, no shell, the allowlisted env plus the call env, the run folder as cwd, statuses as safeRunner', async () => {
  const f = fakeTree();
  const runner = convertStack.makeEnvRunner({ PATH: '/bin', HF_TOKEN: 'x', MY_SECRET: 'x', API_KEY: 'x', HOME: '/home/u', KEEP: '1' }, 'linux', { spawnFn: f.spawnFn, kill: f.kill });
  const result = await runner('/py', ['a'], { timeoutMs: 1000, env: { TRELLIS_FAMILY: 'trellis' }, cwd: '/run' });
  assert.deepEqual([result.status, result.code], ['ok', 0]);
  const { file, args, options } = f.tree.spawned[0];
  assert.deepEqual([file, args, options.shell, options.windowsHide, options.cwd, options.detached], ['/py', ['a'], false, true, '/run', true]);
  assert.deepEqual(Object.keys(options.env).sort(), ['NO_COLOR', 'PATH', 'PYTHONUNBUFFERED', 'TRELLIS_FAMILY']);
  const exit3 = fakeTree({ exitCode: 3 });
  assert.deepEqual((({ status, code }) => ({ status, code }))(await convertStack.makeEnvRunner({}, 'linux', exit3)('/py', [], { timeoutMs: 1000 })), { status: 'ok', code: 3 });
  const missing = await convertStack.makeEnvRunner({}, 'linux', { spawnFn: () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); }, kill: f.kill })('/py', [], { timeoutMs: 1 });
  assert.equal(missing.status, 'missing');
  assert.equal((await convertStack.makeEnvRunner({}, 'win32', f)('C:\\x\\tool.cmd', [], { timeoutMs: 1 })).status, 'refused');
});

test('the real runner: a timeout ends the whole process tree through the shared killTree, so a grandchild cannot outlive it', async () => {
  const f = fakeTree({ hang: true });
  const killed = [];
  const runner = convertStack.makeEnvRunner({ PATH: '/bin' }, 'linux', { spawnFn: f.spawnFn, kill: async (child, platform, env, spawnFn) => { killed.push({ platform, spawnFn }); await f.kill(child); } });
  const result = await runner('/py', ['convert.py'], { timeoutMs: 20, cwd: '/run' });
  assert.equal(result.status, 'timeout');
  assert.equal(killed.length, 1, 'the tree kill ran once');
  assert.equal(killed[0].platform, 'linux');
  assert.deepEqual([f.tree.child, f.tree.grandchild], [false, false], 'no process of the tree outlives the timeout');
  assert.equal(convertStack.makeEnvRunner.length >= 2, true);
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
  // Rows are found by entry and target key (item 1), so a row that points elsewhere is no row of this file at all.
  assert.match(run.err, /^refused: model\.safetensors of ZhengPeng7.BiRefNet is not in the manifest; run fetch-stack first/);
  assert.deepEqual(listing(s.cwd), before);
  assert.equal(calls.run.length + calls.download.length + s.log.runEnv.length + s.log.links.length, 0);
  // A row on the right target key but spelled another way (case) is found, and refused as an unsafe location.
  const second = setup(t);
  const m2 = readJson(second.abs('manifest.json'));
  const r2 = m2.files.find(r => r.path === 'model.safetensors' && r.repo === 'ZhengPeng7/BiRefNet');
  r2.target = r2.target.toUpperCase();
  writeJson(second.models, 'manifest.json', m2);
  const again = await second.go();
  assert.equal(again.run.code, 2, again.run.err);
  assert.match(again.run.err, /^refused: the manifest gives model\.safetensors an unsafe location; run fetch-stack first/);
});

test('an existing run folder refuses without reuse', async t => {
  const s = setup(t);
  fs.mkdirSync(s.runDir, { recursive: true });
  fs.writeFileSync(path.join(s.runDir, 'keep'), 'prior run');
  const before = listing(s.cwd);
  const { run } = await s.go();
  assert.equal(run.code, 2, run.err);
  assert.deepEqual(listing(s.cwd), before);
  assert.equal(s.log.fetch.length + s.log.uv.length + s.log.runEnv.length, 0);
});

test('dry-run prints the canonical approval digest and a real run enforces it', async t => {
  const s = setup(t);
  const digest = approvalDigest(s.stack);
  assert.ok((await s.go(['--dry-run'])).run.out.includes('approval digest: ' + digest));
  for (const mutate of [
    stack => { entryOf(stack).convert.requirements.reverse(); },
    stack => { entryOf(stack).layout.files[0].as += '.changed'; },
    stack => { stack.runtimes[0].commit = 'b'.repeat(40); },
    stack => { stack.runtimes[0].name = 'different/runtime'; },
    // review 1.1: the packages are bound too (a package that is not the one run, so the originals still verify)
    stack => { entryOf(stack).packages[1].stages[0].workGiB += 1; },
    stack => { const loads = entryOf(stack).packages[1].stages[0].loads; loads[0].name = `renamed-${loads[0].name}`; },
  ]) {
    const changed = structuredClone(s.stack);
    mutate(changed);
    writeJson(s.cwd, 'stack.json', changed);
    const before = listing(s.cwd);
    const { run } = await s.go();
    assert.equal(run.code, 2, run.err);
    assert.match(run.err, /stack changed since the go-ahead/);
    assert.deepEqual(listing(s.cwd), before);
    assert.ok((await s.go(['--dry-run'])).run.out.includes('approval digest: ' + approvalDigest(changed)));
  }
  await refused(t, { record: recordFor({ conversionApproved: { ...APPROVED } }) }, [], /stack changed since the go-ahead/);
});

const tamper = file => { fs.chmodSync(file, 0o600); fs.writeFileSync(file, 'changed'); };

test('script bytes are verified on receipt and before every Python call', async t => {
  for (const corrupt of [bytes => bytes.subarray(1), bytes => Buffer.alloc(bytes.length)]) {
    const s = setup(t);
    const { run } = await s.go([], { fetchBytes: async () => corrupt(scriptBytes('tools/convert.py')) });
    assert.equal(run.code, 3, run.err);
    assert.match(run.err, /convert\.py.*(size|sha256)/);
    assert.equal(s.log.runEnv.length + s.log.uv.length, 0);
    assert.ok(!fs.existsSync(s.runDir));
  }
  for (const after of ['pip', 'first quantization']) {
    const s = setup(t, { approvedPackage: Q8 });
    const delegate = s.build().deps.runEnv;
    const result = await s.go(['--package', Q8], { runEnv: async (cmd, args, opts) => {
      const ran = await delegate(cmd, args, opts);
      if (after === 'pip' && args[0] === 'pip') tamper(path.join(s.runDir, 'tools', 'convert.py'));
      if (after === 'first quantization' && args.at(-1) === 'Q8_0') tamper(args[1]);
      return ran;
    } }, { sheet: false });
    assert.equal(result.run.code, 3, result.run.err);
    assert.equal(s.log.runEnv.length, after === 'pip' ? 0 : 2);
    assert.ok(!fs.existsSync(s.runDir));
    assert.ok(!fs.existsSync(s.abs('converted.json')));
  }
});

test('a changed linked original fails verification before conversion', async t => {
  const s = setup(t);
  const { run } = await s.go([], { link: (from, to) => {
    fs.linkSync(from, to);
    s.store.set(to, { ...s.store.get(from), sha256: 'f'.repeat(64) });
  } });
  assert.equal(run.code, 3, run.err);
  assert.match(run.err, /original.*does not match/);
  assert.equal(s.log.runEnv.length, 0);
  assert.ok(!fs.existsSync(s.runDir));
});

test('uv and Python receive exactly the private allowlisted environment', async t => {
  const s = setup(t, { approvedPackage: Q8 });
  const allowed = { PATH: '/fake/bin', SYSTEMROOT: 'system', WINDIR: 'win', COMSPEC: 'cmd', PATHEXT: '.EXE', LANG: 'C', LC_ALL: 'C' };
  const env = { ...allowed, HOME: 'parent', PYTHONPATH: 'parent', PIP_EXTRA_INDEX_URL: 'parent', UV_INDEX_URL: 'parent', OPENAI_API_KEY: 'fixture', HF_HOME: 'parent' };
  const { run, calls } = await s.go(['--package', Q8], { env }, { sheet: false });
  assert.equal(run.code, 0, run.err);
  assert.equal(calls.run.length, 0);
  assert.equal(s.log.uv.length, 2);
  for (const [, args, opts] of [...s.log.uv, ...s.log.runEnv]) {
    const tmp = path.join(s.runDir, 'tmp');
    const home = path.join(s.runDir, 'home');
    assert.deepEqual(opts.env, {
      ...allowed, UV_NO_CONFIG: '1', UV_PYTHON_DOWNLOADS: 'never', UV_CACHE_DIR: path.join(s.runDir, 'uv-cache'),
      TMP: tmp, TEMP: tmp, TMPDIR: tmp, HOME: home, USERPROFILE: home, NO_COLOR: '1', PYTHONUNBUFFERED: '1',
      TRELLIS_FAMILY: 'trellis', ...(args.at(-1) === 'Q8_0' ? {} : { TRELLIS_MODELS: path.join(s.runDir, 'input') }),
      TRELLIS_GGUF_OUT: path.join(s.runDir, 'out', args.at(-1) === 'Q8_0' ? 'q8_0' : 'f16'),
    });
    assert.equal(opts.cwd, s.runDir);
  }
});

test('failed verification or publication restores the entire prior set and record', async t => {
  const s = setup(t, { approvedPackage: Q8 });
  const quant = ['--package', Q8];
  const go = over => s.go(quant, over, { sheet: false });
  assert.equal((await go({})).run.code, 0);
  const record = fs.readFileSync(s.abs('converted.json'));
  const files = ['f16', 'q8_0'].flatMap(p => s.names.map(n => s.abs('gguf', p, n)));
  for (const file of files) fs.writeFileSync(file, 'previous ' + path.basename(file));
  const before = listing(s.cwd);
  const delegate = s.build().deps.runEnv;
  for (const fault of ['mismatch', 'missing', 'quantize', 'rename', 'record']) {
    const { run } = await go({
      runEnv: async (cmd, args, opts) => {
        const ran = await delegate(cmd, args, opts);
        if (args.at(-1) === 'Q8_0' && path.basename(args.at(-2)) === s.names.at(-1)) {
          if (fault === 'mismatch') s.store.set(args.at(-2), { bytes: 7, sha256: sha('changed') });
          if (fault === 'missing') fs.unlinkSync(args.at(-2));
          if (fault === 'quantize') throw new Error('fault');
        }
        return ran;
      },
      rename: (from, to) => {
        if ((fault === 'rename' && from.includes(path.join('out', 'q8_0')) && to === files.at(-1))
          || (fault === 'record' && to === s.abs('converted.json'))) throw new Error('fault');
        fs.renameSync(from, to);
      },
    });
    // An unexpected throw (the 'quantize' fault) with nothing of this run left on disk is exit 1 now (review 3.2); a verification mismatch stays 3.
    assert.equal(run.code, ['missing', 'mismatch'].includes(fault) ? 3 : fault === 'quantize' ? 1 : 4, fault + ' ' + run.err);
    assert.deepEqual(listing(s.cwd), before, fault);
    assert.deepEqual(fs.readFileSync(s.abs('converted.json')), record);
    for (const file of files) assert.equal(fs.readFileSync(file, 'utf8'), 'previous ' + path.basename(file));
  }
});

test('unknown precisions and unsafe stage or layout paths refuse before writing', async t => {
  await refused(t, { editStack: stack => {
    const e = entryOf(stack);
    e.packages[0].precision = '../x';
    e.convert.quantTypes['../x'] = 'Q8_0';
  } }, [], /precision/);
  await refused(t, { editStack: stack => { entryOf(stack).convert.quantTypes.q8_0 = 'OTHER'; } }, [], /quantTypes/);
  for (const name of ['../bad.gguf', 'C:bad.gguf', '/bad.gguf', '\\bad.gguf']) {
    await refused(t, { editStack: stack => { entryOf(stack).packages.at(-1).stages[0].loads[0].name = name; } }, [], /stage/);
    await refused(t, { editStack: stack => { entryOf(stack).layout.files[0].as = name; } }, [], /layout/);
  }
});

test('uv install failure removes the run and leaves the original listing', async t => {
  const s = setup(t);
  const before = listing(s.cwd);
  const delegate = s.build().deps.runEnv;
  const { run } = await s.go([], { runEnv: (cmd, args, opts) => args[0] === 'pip' ? { status: 'timeout' } : delegate(cmd, args, opts) });
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /installing the pinned packages did not complete \(timeout\)/);
  assert.match(run.err, /kept: none/);
  assert.match(run.err, /removed: proj\/media\/models\/3d\/\.convert\/run-fixture/);
  assert.deepEqual(listing(s.cwd), before);
  assert.equal(s.log.runEnv.length, 0);
});

test('malformed prior records refuse before writes and ask to move them aside', async t => {
  const s = setup(t);
  const file = { name: 'a.gguf', bytes: 1, sha256: sha('a') };
  const valid = { schema: convertStack.CONVERTED_SCHEMA, entry: T, runtimeCommit: s.stack.runtimes[0].commit, packages: {} };
  for (const text of ['', '{', '{}', ...[null, {}, [file, file], [{ ...file, bytes: 1.5 }], [{ ...file, sha256: 'bad' }], [{ ...file, name: '../a.gguf' }]]
    .map(files => JSON.stringify({ ...valid, packages: { q4_0: { files } } }))]) {
    fs.writeFileSync(s.abs('converted.json'), text);
    const before = listing(s.cwd);
    const { run } = await s.go();
    assert.equal(run.code, 2, run.err);
    assert.match(run.err, /move it aside/);
    assert.equal(fs.readFileSync(s.abs('converted.json'), 'utf8'), text);
    assert.deepEqual(listing(s.cwd), before);
    assert.equal(s.log.fetch.length + s.log.uv.length, 0);
  }
});

test('partial original deletion keeps the failed file and its manifest row', async t => {
  const s = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }) });
  const row = readJson(s.abs('manifest.json')).files[1];
  const { run } = await s.go(['--delete-originals'], { unlink: file => {
    if (file === s.abs(row.target)) throw new Error('in use');
    fs.unlinkSync(file);
  } });
  assert.equal(run.code, 4, run.err);
  assert.deepEqual(readJson(s.abs('manifest.json')).files, [row]);
  assert.ok(fs.existsSync(s.abs(row.target)));
  assert.ok(run.err.split('\n').find(line => line.startsWith('kept:')).includes(row.target));
  assert.ok(!fs.existsSync(s.runDir));
});

test('a redirect stops before any command and removes the run', async t => {
  const s = setup(t);
  const before = listing(s.cwd);
  const { run } = await s.go([], { fetchBytes: async () => { throw new Error('redirect'); } });
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /could not be downloaded/);
  assert.deepEqual(listing(s.cwd), before);
  assert.equal(s.log.runEnv.length + s.log.uv.length + s.log.links.length, 0);
});

test('an occupied final script name cannot be overwritten', async t => {
  const s = setup(t);
  const { run } = await s.go([], { fetchBytes: async () => {
    const tools = path.join(s.runDir, 'tools');
    fs.mkdirSync(tools, { recursive: true });
    fs.writeFileSync(path.join(tools, 'convert.py'), 'occupied');
    return scriptBytes('tools/convert.py');
  } });
  assert.equal(run.code, 4, run.err);
  assert.equal(s.log.uv.length + s.log.runEnv.length, 0);
  assert.ok(!fs.existsSync(s.runDir));
});

test('the default byte fetcher rejects HTTP redirects and requires status 200', async t => {
  const s = setup(t);
  let status;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options]);
    return new Response('unexpected body', { status });
  });
  const { deps } = s.build();
  delete deps.fetchBytes;
  for (status of [301, 206]) {
    const run = await convertStack.runCli(['--stack', s.stackFile, '--project', 'proj', '--entry', T, '--package', F16], deps);
    assert.equal(run.code, 4, run.err);
    assert.match(run.err, /could not be downloaded/);
    assert.ok(!fs.existsSync(s.runDir));
  }
  assert.equal(calls.length, 2);
  assert.ok(calls.every(([, opts]) => opts.redirect === 'error' && opts.signal instanceof AbortSignal));
  assert.equal(s.log.runEnv.length + s.log.uv.length, 0);
});

test('unexpected preflight, hard-link and converter failures have bounded exits', async t => {
  const s = setup(t);
  const before = listing(s.cwd);
  const delegate = s.build().deps.runEnv;
  for (const [code, overrides] of [
    [1, { resolve: () => { throw new Error('fault'); } }],
    [4, { link: () => { throw Object.assign(new Error('cross device'), { code: 'EXDEV' }); } }],
    [4, { runEnv: (cmd, args, opts) => {
      if (cmd !== s.python) return delegate(cmd, args, opts);
      fs.writeFileSync(path.join(opts.env.TRELLIS_GGUF_OUT, s.names[0]), 'partial');
      return { status: 'timeout' };
    } }],
  ]) {
    const { run } = await s.go([], overrides);
    assert.equal(run.code, code, run.err);
    assert.deepEqual(listing(s.cwd), before);
  }
});

test('a previous file that cannot be put back after a failed publish stays in the kept run folder, never deleted', async t => {
  const s = setup(t, { approvedPackage: Q8 });
  const quant = ['--package', Q8];
  assert.equal((await s.go(quant, {}, { sheet: false })).run.code, 0);
  const last = s.abs('gguf', 'q8_0', s.names.at(-1));
  fs.writeFileSync(last, 'previous last');
  const { run } = await s.go(quant, {
    rename: (from, to) => {
      // The new last file cannot be placed, and its previous copy cannot be moved back.
      if (from.includes(path.join('out', 'q8_0')) && to === last) throw new Error('fault');
      if (to === last) throw new Error('fault back');
      fs.renameSync(from, to);
    },
  }, { sheet: false });
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /could not be put back/);
  assert.match(run.err, /kept: [^\n]*run-[^\n]*holds the previous files/);
  const runs = fs.readdirSync(s.abs('.convert')).filter(n => n.startsWith('run-'));
  assert.equal(runs.length, 1, 'the run folder that holds the previous copy is kept');
  const copy = fs.readdirSync(s.abs('.convert', runs[0]), { recursive: true }).map(String).find(p => p.endsWith(s.names.at(-1)) && p.includes('previous'));
  assert.ok(copy, 'the previous copy is still on disk');
  assert.equal(fs.readFileSync(s.abs('.convert', runs[0], copy), 'utf8'), 'previous last');
});

// ------------------------------------------------------------------------------------------------ Team TRI review of the script

const fit3d = await import('../../registry/skills/creative-tech-triage/scripts/fit-3d.mjs');
const round2 = n => Math.round(n * 100) / 100;
const SCRIPT_SRC = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/scripts/convert-stack.mjs', import.meta.url));
const heldOf = err => Number(/already holds (\d+(?:\.\d+)?) GB/.exec(err)?.[1]);
const withoutLarge = () => { const r = recordFor(); delete r.largeDownloadApproved; return r; };
const foreignRow = (over = {}) => ({ entry: 'other.entry', repo: 'x/y', revision: 'r', path: 'z.bin', target: 'x/y/z.bin', bytes: 30e9, sha256: 'a'.repeat(64), ...over });

test('item 1: a row is found by entry id and target key; a decoy row of the same repository and path with another target does not hide it', async t => {
  const s = setup(t);
  const manifest = readJson(s.abs('manifest.json'));
  const first = manifest.files[0];
  manifest.files.unshift({ ...first, entry: 'other.entry', target: first.path, bytes: 1 });
  writeJson(s.models, 'manifest.json', manifest);
  const { run } = await s.go();
  assert.equal(run.code, 0, run.err);
  // Rows that belong to another entry only are not this entry's originals.
  const other = setup(t);
  const m = readJson(other.abs('manifest.json'));
  m.files = m.files.map(r => ({ ...r, entry: 'other.entry' }));
  writeJson(other.models, 'manifest.json', m);
  const refusal = await other.go();
  assert.equal(refusal.run.code, 2, refusal.run.err);
  assert.match(refusal.run.err, /is not in the manifest/);
});

test('item 1: --delete-originals keeps a file that another entry row still lists, with its rows, and says so in kept:', async t => {
  const s = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }) });
  const manifest = readJson(s.abs('manifest.json'));
  const shared = manifest.files[0];
  const foreign = { ...shared, entry: 'other.entry', target: shared.target.toUpperCase() };
  manifest.files.push(foreign);
  writeJson(s.models, 'manifest.json', manifest);
  const deleteTargets = manifest.files.slice(1, -1).map(r => lib.targetKey(r.target)).sort();
  const conversionApproved = { ...APPROVED, convertDigest: approvalDigest(s.stack, F16, deleteTargets) };
  writeJson(s.project, 'media/project.json', { triage: { '3d': recordFor({ conversionApproved, deleteOriginalsApproved: APPROVED }) } });
  const { run } = await s.go(['--delete-originals']);
  assert.equal(run.code, 0, run.err);
  assert.ok(fs.existsSync(s.abs(shared.target)), 'the shared file stays');
  const rows = readJson(s.abs('manifest.json')).files;
  assert.ok(rows.some(r => r.entry === T && r.target === shared.target), 'its rows stay');
  assert.ok(rows.some(r => r.entry === 'other.entry'));
  assert.equal(rows.filter(r => r.entry === T).length, 1, 'only the rows of really deleted files are dropped');
  const kept = run.out.split('\n').concat(run.err.split('\n')).find(line => line.startsWith('kept:'));
  assert.ok(kept?.includes(shared.target), `kept: names the shared file (${kept})`);
});

test('item 2: layout "as" paths and stage loads refuse a trailing dot or space, a Windows reserved name and a case twin, before the run folder exists', async t => {
  const twin = n => (n[0] === n[0].toUpperCase() ? n[0].toLowerCase() : n[0].toUpperCase()) + n.slice(1);
  const asEdits = [
    [stack => { const f = entryOf(stack).layout.files[0]; f.as = `${f.as}.`; }, /ends in a dot or a space/],
    [stack => { const f = entryOf(stack).layout.files[0]; f.as = `sub./${f.as}`; }, /ends in a dot or a space/],
    [stack => { const f = entryOf(stack).layout.files[0]; f.as = `${f.as} `; }, /./],
    [stack => { entryOf(stack).layout.files[0].as = 'aux/model.safetensors'; }, /Windows reserved name/],
    [stack => { entryOf(stack).layout.files[0].as = 'Com1.txt'; }, /Windows reserved name/],
    [stack => { const f = entryOf(stack).layout.files; f[1].as = f[0].as.toUpperCase(); }, /collide/],
  ];
  for (const [editStack, pattern] of asEdits) await refused(t, { editStack }, [], pattern);
  const loadEdits = [
    [stack => { for (const p of entryOf(stack).packages) p.stages[0].loads[0].name = 'CON.gguf'; }, /Windows reserved name/],
    [stack => { for (const p of entryOf(stack).packages) p.stages[0].loads[0].name = 'lpt9.gguf'; }, /Windows reserved name/],
    [stack => { for (const p of entryOf(stack).packages) p.stages[0].loads.push({ ...p.stages[0].loads[0], name: twin(p.stages[0].loads[0].name) }); }, /collide/],
  ];
  for (const [editStack, pattern] of loadEdits) await refused(t, { editStack }, [], pattern);
  // A decomposed and a composed form of one name are twins under NFC; the plain-name rule refuses both anyway.
  await refused(t, { editStack: stack => { const f = entryOf(stack).layout.files; f[0].as = 'café/a.bin'; f[1].as = 'café/a.bin'; } }, [], /layout/);
});

test('item 3: an explicit exit 3 becomes 4 when the run folder could not be removed; it stays 3 when everything was removed', async t => {
  const s = setup(t);
  const { run } = await s.go([], { fetchBytes: async () => scriptBytes('tools/convert.py').subarray(1), removeTree: () => { throw new Error('busy'); } });
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /could not be removed/);
  assert.ok(fs.existsSync(s.runDir));
  const clean = setup(t);
  const ok3 = await clean.go([], { fetchBytes: async () => scriptBytes('tools/convert.py').subarray(1) });
  assert.equal(ok3.run.code, 3, ok3.run.err);
  assert.ok(!fs.existsSync(clean.runDir));
});

test('item 3: exit 1 (an input could not be loaded) is in the header comment and in HELP, and a bad stack file returns it', async t => {
  const s = setup(t);
  const { deps } = s.build();
  const help = await convertStack.runCli(['help'], deps);
  assert.match(help.out, /\b1 an input could not be loaded/);
  assert.match(fs.readFileSync(SCRIPT_SRC, 'utf8').split('*/')[0], /\b1 an input could not be loaded/);
  assert.equal((await convertStack.runCli(['--stack', 'missing.json', '--project', 'proj', '--entry', T], deps)).code, 1);
  fs.writeFileSync(path.join(s.cwd, 'bad.json'), '{');
  assert.equal((await convertStack.runCli(['--stack', 'bad.json', '--project', 'proj', '--entry', T], deps)).code, 1);
});

test('item 4: the 20 GB count takes each target once, and counts the manifest files, the recorded runtime archives and the other precisions of converted.json', async t => {
  const own = lib.packageBytes(entryOf(readJson(STACK)).packages[0]);
  // Two rows with one target count once (case and trailing dots do not make a second target).
  const dup = setup(t, { record: withoutLarge() });
  const manifest = readJson(dup.abs('manifest.json'));
  manifest.files.push(foreignRow(), foreignRow({ target: 'X/Y/Z.bin.' }));
  writeJson(dup.models, 'manifest.json', manifest);
  const a = await dup.go();
  assert.equal(a.run.code, 2, a.run.err);
  assert.equal(heldOf(a.run.err), round2((own + 30e9) / 1e9), a.run.err);
  // converted.json: another precision counts, f16 and this precision do not.
  const rec = setup(t, { record: withoutLarge() });
  const m2 = readJson(rec.abs('manifest.json'));
  m2.files.push(foreignRow());
  writeJson(rec.models, 'manifest.json', m2);
  const file = bytes => ({ name: 'a.gguf', bytes, sha256: sha('a') });
  writeJson(rec.models, 'converted.json', { schema: convertStack.CONVERTED_SCHEMA, entry: T, runtimeCommit: rec.stack.runtimes[0].commit,
    packages: { q4_0: { files: [file(7e9)] }, f16: { files: [file(9e9)] } } });
  const b = await rec.go();
  assert.equal(b.run.code, 2, b.run.err);
  assert.equal(heldOf(b.run.err), round2((own + 30e9 + 7e9) / 1e9), b.run.err);
  // A runtime archive recorded by its marker counts.
  const rt = setup(t, { record: withoutLarge() });
  const m3 = readJson(rt.abs('manifest.json'));
  m3.files.push(foreignRow());
  writeJson(rt.models, 'manifest.json', m3);
  const runtime = rt.stack.runtimes[0];
  const build = runtime.builds[0];
  const dir = path.join(rt.project, 'media', 'runtimes', runtime.id, runtime.tag, build.asset.replace(/\.(zip|tar\.gz|tgz|tar\.xz)$/i, ''));
  writeJson(dir, '.unpacked.json', { schema: 'creative-tech-triage-unpacked/1', assets: { [build.asset]: build.sha256.toLowerCase() } });
  const c = await rt.go();
  assert.equal(c.run.code, 2, c.run.err);
  assert.equal(heldOf(c.run.err), round2((own + 30e9 + build.bytes) / 1e9), c.run.err);
  assert.match(fs.readFileSync(SCRIPT_SRC, 'utf8'), /follow-up: one shared heldBytes in lib\.mjs \(Team TRI\)/);
});

test('item 5: the free-disk figure counts what is written (F16, quantized, PyPI x 3, the previous set) and not the originals; each term is stated', async t => {
  const s = setup(t);
  const f16 = s.entry.packages.find(p => p.id === F16);
  const q8 = s.entry.packages.find(p => p.id === Q8);
  const pypi = s.entry.convert.pypiDownloadBytes;
  const figure = (pkg, previous = 0) => round2((fit3d.conversionBytes(s.entry, pkg) + 3 * pypi + previous) * 1.1 / 1e9);
  const a = (await s.go(['--dry-run'])).run.out;
  assert.match(a, new RegExp(`disk at the peak: ${figure(f16)} GB`));
  for (const term of [/F16 files/, /PyPI wheels[^\n]*heuristic/, /already on disk/, /previous converted files/]) assert.match(a, term);
  const b = (await s.go(['--dry-run', '--package', Q8], {}, { sheet: false })).run.out;
  assert.match(b, new RegExp(`disk at the peak: ${figure(q8)} GB`));
  assert.match(b, /quantized files/);
  // The previous set: its size from converted.json when recorded.
  const rec = setup(t);
  writeJson(rec.models, 'converted.json', { schema: convertStack.CONVERTED_SCHEMA, entry: T, runtimeCommit: rec.stack.runtimes[0].commit,
    packages: { f16: { files: [{ name: rec.names[0], bytes: 4e9, sha256: sha('a') }] } } });
  assert.match((await rec.go(['--dry-run'])).run.out, new RegExp(`disk at the peak: ${figure(f16, 4e9)} GB`));
  // Else what is on disk.
  const disk = setup(t);
  fs.mkdirSync(disk.abs('gguf', 'f16'), { recursive: true });
  fs.writeFileSync(disk.abs('gguf', 'f16', disk.names[0]), Buffer.alloc(60e6));
  assert.match((await disk.go(['--dry-run'])).run.out, new RegExp(`disk at the peak: ${figure(f16, 60e6)} GB`));
  const doc = fs.readFileSync(fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/3d.md', import.meta.url)), 'utf8');
  const section = doc.split('## Getting the files')[1].split('\n## ')[0];
  for (const term of [/F16 output/, /PyPI/i, /heuristic/, /previous/i, /already on disk/]) assert.match(section, term);
});

test('item 6: proxy and certificate variables reach only the package installer, never uv venv or Python; nothing else passes', async t => {
  const names = ['HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'https_proxy', 'http_proxy', 'no_proxy', 'SSL_CERT_FILE', 'SSL_CERT_DIR', 'REQUESTS_CA_BUNDLE'];
  const extra = { ALL_PROXY: 'x', CURL_CA_BUNDLE: 'x', PIP_CERT: 'x', SSL_CERT_PATH: 'x', HTTPS_PROXY_X: 'x', HF_TOKEN: 'x' };
  const env = { PATH: '/fake/bin', ...Object.fromEntries(names.map(n => [n, `v-${n}`])), ...extra };
  assert.deepEqual(convertStack.allowedEnv(env, 'linux', { network: true }), { PATH: '/fake/bin', ...Object.fromEntries(names.map(n => [n, `v-${n}`])) });
  assert.deepEqual(convertStack.allowedEnv(env, 'linux'), { PATH: '/fake/bin' });
  assert.deepEqual(convertStack.allowedEnv({ Https_Proxy: 'p', Path: 'C:\\q', ALL_PROXY: 'x' }, 'win32', { network: true }), { PATH: 'C:\\q', HTTPS_PROXY: 'p' });
  const s = setup(t);
  const { run } = await s.go([], { env });
  assert.equal(run.code, 0, run.err);
  const calls = [...s.log.uv, ...s.log.runEnv];
  const installs = calls.filter(([, args]) => args[0] === 'pip' && args[1] === 'install');
  assert.equal(installs.length, 1);
  for (const [, args, opts] of calls) {
    const installer = args[0] === 'pip' && args[1] === 'install';
    for (const n of names) assert.equal(opts.env[n], installer ? `v-${n}` : undefined, `${n} ${args.slice(0, 2).join(' ')}`);
    for (const n of Object.keys(extra)) assert.ok(!(n in opts.env), n);
  }
});

test('item 7: the originals are hashed again through their links after the converter, and a change stops before publishing', async t => {
  const s = setup(t);
  const delegate = s.build().deps.runEnv;
  const link = path.join(s.runDir, 'input', ...s.entry.layout.files[0].as.split('/'));
  const { run } = await s.go([], { runEnv: async (cmd, args, opts) => {
    const ran = await delegate(cmd, args, opts);
    if (cmd === s.python) s.store.set(link, { ...s.store.get(link), sha256: 'f'.repeat(64) });
    return ran;
  } });
  // Review 3.1: a changed original is damage that stays on disk, so the exit is 4 (not 3) and kept: names it.
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /original[^\n]*changed/);
  const keptLine = run.err.split('\n').find(line => line.startsWith('kept:'));
  assert.ok(keptLine.includes(`${s.entry.layout.files[0].path} (changed during the run; check it)`), keptLine);
  assert.ok(!fs.existsSync(s.abs('gguf')) && !fs.existsSync(s.abs('converted.json')) && !fs.existsSync(s.runDir));
  // A failed conversion no longer claims the originals are untouched without having looked.
  const failed = setup(t);
  const d2 = failed.build().deps.runEnv;
  const r2 = (await failed.go([], { runEnv: (cmd, args, opts) => (cmd === failed.python ? { status: 'timeout' } : d2(cmd, args, opts)) })).run;
  assert.equal(r2.code, 4, r2.err);
  assert.doesNotMatch(r2.err, /untouched/);
  assert.match(r2.err, /checked again and are unchanged/);
  assert.match(fs.readFileSync(SCRIPT_SRC, 'utf8'), /imports only json, struct, sys, os, numpy and gguf/);
});

test('item 8: the default fetcher streams the converter and stops once more than the pinned bytes have arrived', async t => {
  const s = setup(t);
  let pulls = 0;
  let cancelled = false;
  const seen = [];
  t.mock.method(globalThis, 'fetch', async url => {
    seen.push(url);
    return new Response(new ReadableStream({
      pull(controller) { pulls += 1; if (pulls > 2000) controller.close(); else controller.enqueue(new Uint8Array(16)); },
      cancel() { cancelled = true; },
    }), { status: 200 });
  });
  const { deps } = s.build();
  delete deps.fetchBytes;
  const run = await convertStack.runCli(['--stack', s.stackFile, '--project', 'proj', '--entry', T, '--package', F16], deps);
  assert.equal(run.code, 3, run.err);
  assert.match(run.err, /larger than|size/);
  assert.ok(pulls < 50, `read ${pulls} chunks`);
  assert.ok(cancelled, 'the body was cancelled');
  assert.equal(seen.length, 1);
  assert.ok(!fs.existsSync(s.runDir));
  // A body of exactly the pinned size passes through.
  const exact = setup(t);
  t.mock.method(globalThis, 'fetch', async url => new Response(scriptBytes(entryOf(exact.stack).convert.scripts.find(x => url.endsWith(x.path)).path), { status: 200 }));
  const { deps: d2 } = exact.build();
  delete d2.fetchBytes;
  const good = await convertStack.runCli(['--stack', exact.stackFile, '--project', 'proj', '--entry', T, '--package', F16], d2);
  assert.equal(good.code, 0, good.err);
  // The caller passes the pinned byte count.
  const passed = setup(t);
  await passed.go();
  assert.deepEqual(passed.log.fetch.map(([, o]) => o.maxBytes), passed.entry.convert.scripts.map(x => x.bytes));
});

// ------------------------------------------------------------------------------------------------ Antigravity (Gemini) review of the script

const lockOf = s => s.abs('.convert', 'lock');
const present = file => { try { fs.lstatSync(file); return true; } catch { return false; } };
const keptLineOf = text => text.split('\n').find(line => line.startsWith('kept:')) ?? '';
const removedLineOf = text => text.split('\n').find(line => line.startsWith('removed:')) ?? '';
const unlinkFault = () => { throw Object.assign(new Error('busy'), { code: 'EBUSY' }); };

test('review 1.1: the approval digest binds the entry id and every package (files, precision, stages, loads)', () => {
  const stack = readJson(STACK);
  const entry = entryOf(stack);
  const runtime = stack.runtimes.find(r => r.id === entry.runtime);
  const base = convertStack.convertDigest(entry, runtime);
  assert.equal(base, approvalDigest(stack));
  for (const mutate of [
    e => { e.id += 'x'; },
    e => { e.packages[1].files[0].sha256 = 'e'.repeat(64); },
    e => { e.packages[1].files[0].revision = 'other'; },
    e => { e.packages[1].files[0].bytes += 1; },
    e => { e.packages[1].precision = e.packages[1].precision === 'f16' ? 'q4_0' : 'f16'; },
    e => { e.packages[1].stages[0].loads[0].name = 'other.gguf'; },
    e => { e.packages[1].stages.pop(); },
  ]) {
    const copy = structuredClone(entry);
    mutate(copy);
    assert.notEqual(convertStack.convertDigest(copy, runtime), base, mutate.toString());
  }
});

test('review 1.1: the plan tells what the approval digest binds', async t => {
  const { run } = await setup(t).go(['--dry-run']);
  assert.match(run.out, /approval digest: [0-9a-f]{64} \(binds the runtime pin, the convert block, the layout, the entry id and every package/);
});

test('review 1.2: the run folder is private on POSIX, each verified script is made read-only (0o400) after it is written', async t => {
  const s = setup(t);
  const made = [];
  const locked = [];
  const { run } = await s.go([], {
    mkdirNew: (dir, mode) => { made.push([dir, mode]); fs.mkdirSync(dir); },
    chmod: (file, mode) => { locked.push([file, mode, fs.readFileSync(file, 'utf8')]); fs.chmodSync(file, mode); },
  });
  assert.equal(run.code, 0, run.err);
  assert.deepEqual(made, [[s.runDir, 0o700]]);
  assert.deepEqual(locked.map(([file, mode]) => [file, mode]), s.entry.convert.scripts.map(x => [path.join(s.runDir, 'tools', path.basename(x.path)), 0o400]));
  assert.ok(locked.every(([, , text]) => text.startsWith('fixture bytes for')), 'chmod comes after the write');
  // A chmod that fails off Windows stops the run before any Python call.
  const failing = setup(t);
  const before = listing(failing.cwd);
  const r = await failing.go([], { chmod: () => { throw Object.assign(new Error('x'), { code: 'EPERM' }); } });
  assert.equal(r.run.code, 4, r.run.err);
  assert.match(r.run.err, /could not be locked read-only/);
  assert.equal(failing.log.runEnv.length + failing.log.uv.length, 0);
  assert.deepEqual(listing(failing.cwd), before);
});

test('review 1.3: PATH keeps only absolute directories, split on ; for win32 and : elsewhere', () => {
  assert.equal(convertStack.allowedEnv({ PATH: '/usr/bin:rel:../x::/opt/bin:./y' }, 'linux').PATH, '/usr/bin:/opt/bin');
  assert.equal(convertStack.allowedEnv({ Path: 'C:\\Windows;rel;..\\x;;D:\\tools' }, 'win32').PATH, 'C:\\Windows;D:\\tools');
  assert.ok(!('PATH' in convertStack.allowedEnv({ PATH: 'rel:../x' }, 'linux')));
  assert.ok(!('PATH' in convertStack.allowedEnv({ PATH: '' }, 'linux')));
});

test('review 1.3 and the Windows layout: uv venv gets --no-config, python is venv/Scripts/python.exe, no mode on the folder, an EPERM from chmod is ignored', async t => {
  const s = setup(t);
  const delegate = s.build().deps.runEnv;
  const python = path.join(s.env, 'Scripts', 'python.exe');
  const modes = [];
  const seen = [];
  const { run } = await s.go([], {
    platform: 'win32',
    env: { PATH: 'C:\\fake\\bin;rel;..\\x' },
    mkdirNew: (dir, mode) => { modes.push(mode); fs.mkdirSync(dir); },
    chmod: () => { throw Object.assign(new Error('x'), { code: 'EPERM' }); },
    runEnv: async (cmd, args, opts) => {
      seen.push([cmd, args, opts]);
      if (cmd === '/fake/bin/uv' && args[0] === 'venv') {
        fs.mkdirSync(path.dirname(python), { recursive: true });
        fs.writeFileSync(python, 'stand-in python');
        return ok();
      }
      return delegate(cmd, args, opts);
    },
  });
  assert.equal(run.code, 0, run.err);
  assert.deepEqual(modes, [undefined]);
  assert.deepEqual(seen[0][1], ['venv', '--no-config', '--no-python-downloads', s.env]);
  assert.equal(seen[1][1][seen[1][1].indexOf('--python') + 1], python);
  assert.equal(seen[2][0], python);
  assert.ok(seen.every(([, , opts]) => opts.env.PATH === 'C:\\fake\\bin'));
});

test('review 2.1: the input links are removed before the first quantization, and the quantizer gets no TRELLIS_MODELS', async t => {
  const s = setup(t, { approvedPackage: Q8 });
  const delegate = s.build().deps.runEnv;
  const seen = [];
  const { run } = await s.go(['--package', Q8], { runEnv: async (cmd, args, opts) => {
    if (cmd === s.python) seen.push([path.basename(args[1]), present(path.join(s.runDir, 'input')), 'TRELLIS_MODELS' in opts.env]);
    return delegate(cmd, args, opts);
  } }, { sheet: false });
  assert.equal(run.code, 0, run.err);
  assert.deepEqual(seen[0], ['convert.py', true, true]);
  assert.equal(seen.length, 1 + s.names.length);
  for (const quantize of seen.slice(1)) assert.deepEqual(quantize, ['quantize_gguf.py', false, false]);
  // When the links cannot be removed, nothing more runs.
  const stuck = setup(t, { approvedPackage: Q8 });
  const r = await stuck.go(['--package', Q8], { removeTree: dir => { if (dir.endsWith('input')) throw new Error('busy'); fs.rmSync(dir, { recursive: true, force: true }); } }, { sheet: false });
  assert.equal(r.run.code, 4, r.run.err);
  assert.match(r.run.err, /input links could not be removed/);
  assert.equal(stuck.log.runEnv.length, 1);
});

test('review 2.2: an exclusive lock in .convert holds the run id and the time, refuses a second run, and is released on every exit', async t => {
  const s = setup(t);
  const delegate = s.build().deps.runEnv;
  let lockText = null;
  let nested = null;
  let lockBeforeRunDir = null;
  const { run } = await s.go([], {
    mkdirNew: dir => { lockBeforeRunDir = present(lockOf(s)); fs.mkdirSync(dir); },
    runEnv: async (cmd, args, opts) => {
      if (args[0] === 'venv') {
        lockText = fs.readFileSync(lockOf(s), 'utf8');
        nested = await s.go([], { runId: () => 'second' });
      }
      return delegate(cmd, args, opts);
    },
  });
  assert.equal(run.code, 0, run.err);
  assert.equal(lockBeforeRunDir, true, 'the lock is written before the run folder');
  assert.deepEqual(JSON.parse(lockText), { runId: 'fixture', at: '2026-11-29T12:00:00.000Z' });
  assert.equal(nested.run.code, 2, nested.run.err);
  assert.match(nested.run.err, /^refused: another conversion is running, or one stopped without cleaning up; if none is running, remove proj\/media\/models\/3d\/\.convert\/lock yourself/);
  assert.ok(!present(s.abs('.convert')), 'the lock and .convert are gone after a success');
  // A stale lock refuses with exit 2 and is left alone.
  const stale = setup(t);
  fs.mkdirSync(stale.abs('.convert'));
  fs.writeFileSync(lockOf(stale), 'someone else');
  const before = listing(stale.cwd);
  const r = await stale.go();
  assert.equal(r.run.code, 2, r.run.err);
  assert.match(r.run.err, /another conversion is running/);
  assert.equal(fs.readFileSync(lockOf(stale), 'utf8'), 'someone else');
  assert.deepEqual(listing(stale.cwd), before);
  assert.equal(stale.log.fetch.length + stale.log.runEnv.length + stale.log.uv.length, 0);
  // Released after a failure and after a stop at an early write.
  for (const over of [{ fetchBytes: async () => { throw new Error('redirect'); } }, { writeNew: (file, text) => { if (file.endsWith('requirements.txt')) throw new Error('disk'); fs.writeFileSync(file, text, { flag: 'wx' }); } }]) {
    const f = setup(t);
    const b = listing(f.cwd);
    const out = await f.go([], over);
    assert.equal(out.run.code, 4, out.run.err);
    assert.deepEqual(listing(f.cwd), b);
  }
});

test('review 2.2: converted.json or manifest.json changed while the converter ran: exit 4, nothing is published', async t => {
  for (const which of ['manifest', 'converted']) {
    const s = setup(t);
    const delegate = s.build().deps.runEnv;
    const { run } = await s.go([], { runEnv: async (cmd, args, opts) => {
      const ran = await delegate(cmd, args, opts);
      if (cmd === s.python) {
        if (which === 'manifest') { const m = readJson(s.abs('manifest.json')); m.files.push(foreignRow({ bytes: 5 })); writeJson(s.models, 'manifest.json', m); }
        else writeJson(s.models, 'converted.json', { schema: convertStack.CONVERTED_SCHEMA, entry: T, runtimeCommit: s.stack.runtimes[0].commit, packages: {} });
      }
      return ran;
    } });
    assert.equal(run.code, 4, which + run.err);
    assert.match(run.err, /changed while the conversion ran/);
    assert.ok(!present(s.abs('gguf')) && !present(s.runDir) && !present(lockOf(s)), which);
  }
});

test('review 2.2: a manifest that changed after the publish keeps the originals and the converted files', async t => {
  const s = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }) });
  const { run } = await s.go(['--delete-originals'], { rename: (from, to) => {
    fs.renameSync(from, to);
    if (to === s.abs('converted.json')) { const m = readJson(s.abs('manifest.json')); m.files.push(foreignRow({ bytes: 5 })); writeJson(s.models, 'manifest.json', m); }
  } });
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /manifest\.json changed/);
  for (const f of s.entry.packages[0].files) assert.ok(present(s.abs(f.repo, ...f.path.split('/'))), `${f.path} stays`);
  assert.ok(readJson(s.abs('manifest.json')).files.some(r => r.entry === 'other.entry'));
  assert.equal(fs.readdirSync(s.abs('gguf', 'f16')).length, 8);
  assert.ok(!present(lockOf(s)));
});

test('review 2.2: the safe-path check runs again just before each publish and each delete', async t => {
  const link = { isSymbolicLink: () => true, isFile: () => false, isDirectory: () => false };
  const s = setup(t);
  const delegate = s.build().deps.runEnv;
  let armed = false;
  const renames = [];
  const { run } = await s.go([], {
    lstat: file => { if (armed && file === s.abs('gguf')) return link; return fs.lstatSync(file); },
    rename: (from, to) => { renames.push(to); fs.renameSync(from, to); },
    runEnv: async (cmd, args, opts) => { const ran = await delegate(cmd, args, opts); if (cmd === s.python) armed = true; return ran; },
  });
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /link/);
  assert.ok(!renames.some(to => to.startsWith(s.abs('gguf'))), 'nothing was placed');
  assert.ok(!present(s.abs('gguf')) && !present(s.runDir));
  // A link that appears at an original after the publish: it is not unlinked, and kept: names it.
  const d = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }) });
  const first = d.entry.packages[0].files[0];
  const firstAbs = d.abs(first.repo, ...first.path.split('/'));
  let late = false;
  const r = await d.go(['--delete-originals'], {
    lstat: file => { if (late && file === firstAbs) return link; return fs.lstatSync(file); },
    rename: (from, to) => { fs.renameSync(from, to); if (to === d.abs('converted.json')) late = true; },
  });
  assert.equal(r.run.code, 4, r.run.err);
  assert.ok(present(firstAbs), 'the file behind the link is not deleted');
  assert.ok(keptLineOf(r.run.err).includes(`proj/media/models/3d/${first.repo}/${first.path}`), keptLineOf(r.run.err));
});

test('review 2.3: a pre-existing directory at a publish destination stops before any rename, exit 4, nothing moved', async t => {
  const s = setup(t);
  const dest = s.abs('gguf', 'f16', s.names[0]);
  fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(dest, 'inner'), 'keep me');
  const before = listing(s.cwd);
  const renames = [];
  const { run } = await s.go([], { rename: (from, to) => { renames.push([from, to]); fs.renameSync(from, to); } });
  assert.equal(run.code, 4, run.err);
  assert.match(run.err, /is not a regular file/);
  assert.equal(renames.length, 0);
  assert.equal(fs.readFileSync(path.join(dest, 'inner'), 'utf8'), 'keep me');
  assert.deepEqual(listing(s.cwd), before);
});

test('review 2.4: malformed manifest rows do not stop --delete-originals mid-way, and they stay in the manifest', async t => {
  const s = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }) });
  const manifest = readJson(s.abs('manifest.json'));
  const odd = [{ target: '' }, { entry: T, target: '' }, null, 7];
  manifest.files.push(...odd);
  writeJson(s.models, 'manifest.json', manifest);
  const { run } = await s.go(['--delete-originals']);
  assert.equal(run.code, 0, run.err);
  for (const f of s.entry.packages[0].files) assert.ok(!present(s.abs(f.repo, ...f.path.split('/'))), `${f.path} is gone`);
  assert.deepEqual(readJson(s.abs('manifest.json')).files, odd);
});

test('review 3.2: an unexpected throw exits 1 when nothing of this run is left, 4 when something is, and the docs say so', async t => {
  const s = setup(t);
  const before = listing(s.cwd);
  const a = await s.go([], { mkdirNew: () => { throw Object.assign(new Error('x'), { code: 'EACCES' }); } });
  assert.equal(a.run.code, 1, a.run.err);
  assert.match(a.run.err, /failed unexpectedly \(EACCES\)/);
  assert.deepEqual(listing(s.cwd), before, '.convert and the lock were removed again');
  const failMkdir = dir => { if (dir.endsWith('uv-cache')) throw new Error('x'); fs.mkdirSync(dir, { recursive: true }); };
  const b = await s.go([], { mkdir: failMkdir });
  assert.equal(b.run.code, 1, b.run.err);
  assert.deepEqual(listing(s.cwd), before);
  const left = await s.go([], { mkdir: failMkdir, removeTree: () => { throw new Error('busy'); } });
  assert.equal(left.run.code, 4, left.run.err);
  assert.match(keptLineOf(left.run.err), /run-fixture/);
  const help = (await convertStack.runCli(['help'], s.build().deps)).out;
  for (const text of [help, fs.readFileSync(SCRIPT_SRC, 'utf8').split('*/')[0]]) {
    assert.match(text, /\b1 an input could not be loaded[^]*unexpected/);
    assert.match(text, /changed while the converter ran/);
  }
});

test('review 3.3: a new file that cannot be removed while restoring goes into kept:, and nothing says it was put back', async t => {
  const s = setup(t);
  const { run } = await s.go([], {
    rename: (from, to) => { if (to === s.abs('converted.json')) throw new Error('fault'); fs.renameSync(from, to); },
    unlink: file => { if (file.startsWith(s.abs('gguf'))) unlinkFault(); fs.unlinkSync(file); },
  });
  assert.equal(run.code, 4, run.err);
  const kept = keptLineOf(run.err);
  for (const name of s.names) assert.ok(kept.includes(`proj/media/models/3d/gguf/f16/${name}`), kept);
  assert.doesNotMatch(run.err, /were put back/);
});

test('review 3.3 and 3.4: stuck originals go into kept: before the manifest is written, removed: uses project paths, no "originals were removed" while some stayed', async t => {
  const s = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }) });
  const row = readJson(s.abs('manifest.json')).files[1];
  const { run } = await s.go(['--delete-originals'], {
    unlink: file => { if (file === s.abs(row.target)) unlinkFault(); fs.unlinkSync(file); },
    rename: (from, to) => { if (to === s.abs('manifest.json')) throw new Error('fault'); fs.renameSync(from, to); },
  });
  assert.equal(run.code, 4, run.err);
  assert.ok(keptLineOf(run.err).includes(`proj/media/models/3d/${row.target}`), keptLineOf(run.err));
  assert.ok(removedLineOf(run.err).includes('proj/media/models/3d/'), removedLineOf(run.err));
  assert.doesNotMatch(run.err, /the originals were removed/);
  assert.match(run.err, /manifest/);
  assert.ok(!present(lockOf(s)));
  // The plain partial case never claims they were all removed.
  const p = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }) });
  const r2 = readJson(p.abs('manifest.json')).files[1];
  const part = await p.go(['--delete-originals'], { unlink: file => { if (file === p.abs(r2.target)) unlinkFault(); fs.unlinkSync(file); } });
  assert.equal(part.run.code, 4, part.run.err);
  assert.doesNotMatch(part.run.err, /originals were removed/);
});

test('review 3.3: duplicate originals of one target are deleted once, with no false failure', async t => {
  const s = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }), editStack: stack => {
    const files = entryOf(stack).packages[0].files;
    files.push({ ...files[0] });
  } });
  const { run } = await s.go(['--delete-originals']);
  assert.equal(run.code, 0, run.err);
  for (const f of s.entry.packages[0].files) assert.ok(!present(s.abs(f.repo, ...f.path.split('/'))));
});

test('review 3.4: a project folder whose name reads "could not be removed" does not fake a stuck run folder', async t => {
  const s = setup(t, { projectName: 'could not be removed' });
  const { run } = await s.go();
  assert.equal(run.code, 0, run.err);
});

test('untested behaviour named by the review: uv as a .cmd/.bat, links at .convert, gguf and converted.json, a failing uv venv, the run folder that stays after a publish, a matching re-run', async t => {
  await refused(t, {}, [], /uv resolved to a \.cmd\/\.bat script; batch shims are refused/, { over: { resolve: () => 'C:\\tools\\uv.cmd' } });
  await refused(t, {}, [], /batch shims/, { over: { resolve: () => '/x/uv.BAT' } });
  for (const [name, kind] of [['.convert', 'dir'], ['gguf', 'dir'], ['converted.json', 'file']]) {
    const s = setup(t);
    const elsewhere = path.join(s.cwd, 'elsewhere');
    fs.mkdirSync(elsewhere);
    fs.writeFileSync(path.join(elsewhere, 'f'), '');
    try { fs.symlinkSync(kind === 'dir' ? elsewhere : path.join(elsewhere, 'f'), s.abs(name), kind === 'dir' ? 'junction' : 'file'); } catch { t.diagnostic(`links cannot be made here (${name})`); continue; }
    const before = listing(s.cwd);
    const { run } = await s.go();
    assert.equal(run.code, 2, `${name} ${run.err}`);
    if (kind === 'dir') assert.match(run.err, /link/);
    assert.deepEqual(listing(s.cwd), before);
    assert.equal(s.log.runEnv.length + s.log.fetch.length, 0);
  }
  // uv venv fails
  const v = setup(t);
  const before = listing(v.cwd);
  const delegate = v.build().deps.runEnv;
  const bad = await v.go([], { runEnv: (cmd, args, opts) => (args[0] === 'venv' ? { status: 'error', code: null, out: '' } : delegate(cmd, args, opts)) });
  assert.equal(bad.run.code, 4, bad.run.err);
  assert.match(bad.run.err, /uv could not create the environment \(error\)/);
  assert.deepEqual(listing(v.cwd), before);
  // removeTree(runDir) fails after the publish: the files and the record stay, the folder is named, exit 4
  const r = setup(t);
  const done = await r.go([], { removeTree: dir => { if (dir === r.runDir) throw new Error('busy'); fs.rmSync(dir, { recursive: true, force: true }); } });
  assert.equal(done.run.code, 4, done.run.err);
  assert.match(done.run.err, /the run folder could not be removed/);
  assert.match(keptLineOf(done.run.err), /run-fixture \(could not be removed\)/);
  assert.match(keptLineOf(done.run.err), /gguf\/f16 \(8 file\(s\), recorded\)/);
  assert.ok(present(r.abs('converted.json')) && present(r.runDir) && !present(lockOf(r)));
  // a matching re-run against converted.json
  const m = setup(t);
  assert.equal((await m.go()).run.code, 0);
  const record = fs.readFileSync(m.abs('converted.json'), 'utf8');
  const again = await m.go();
  assert.equal(again.run.code, 0, again.run.err);
  assert.equal(fs.readFileSync(m.abs('converted.json'), 'utf8'), record);
  assert.ok(!present(m.runDir) && !present(m.abs('.convert')));
});

test('approval binds the chosen package, makers and exact deletion targets', async t => {
  const s = setup(t, { record: recordFor({ deleteOriginalsApproved: APPROVED }) });
  const preview = async extra => {
    const { run } = await s.go(['--dry-run', ...extra], {}, { sheet: false });
    assert.equal(run.code, 0, run.err);
    return /approval digest: ([0-9a-f]{64})/.exec(run.out)[1];
  };
  const keep = await preview(['--package', F16]);
  assert.notEqual(await preview(['--package', Q8]), keep);
  assert.equal(await preview(['--sheet', sheetPath('nvidia-24')]), keep);
  const deleting = await preview(['--delete-originals']);
  assert.notEqual(deleting, keep);
  const record = recordFor({ conversionApproved: { ...APPROVED, convertDigest: keep }, deleteOriginalsApproved: APPROVED });
  writeJson(s.project, 'media/project.json', { triage: { '3d': record } });
  for (const opts of [['--package', Q8], ['--delete-originals']]) {
    assert.equal((await s.go(opts, {}, { sheet: false })).run.code, 2);
  }
  const manifest = readJson(s.abs('manifest.json'));
  manifest.files.reverse();
  writeJson(s.models, 'manifest.json', manifest);
  assert.equal(await preview(['--delete-originals']), deleting);
  manifest.files.push({ ...manifest.files[0], entry: 'other.entry' });
  writeJson(s.models, 'manifest.json', manifest);
  assert.notEqual(await preview(['--delete-originals']), deleting);
  assert.equal(await preview([]), keep);
  s.entry.makers.reverse();
  writeJson(s.cwd, 'stack.json', s.stack);
  assert.notEqual(await preview([]), keep);
  assert.equal(s.log.fetch.length + s.log.uv.length + s.log.runEnv.length, 0);
});

test('a fresh record can preview conversion and deletion before either approval', async t => {
  const record = recordFor();
  delete record.conversionApproved;
  const s = setup(t, { record });
  const before = listing(s.cwd);
  for (const extra of [[], ['--delete-originals']]) {
    const { run, calls } = await s.go(['--dry-run', ...extra]);
    assert.equal(run.code, 0, run.err);
    assert.match(run.out, /approval digest: [a-f0-9]{64}/);
    assert.deepEqual(listing(s.cwd), before);
    assert.equal(calls.run.length + calls.download.length + s.log.fetch.length + s.log.uv.length + s.log.runEnv.length, 0);
  }
  for (const change of [{ pick: 'D' }, { answeredBy: 'timeout' }, { licenceAccepted: [] }]) {
    await refused(t, { record: { ...record, ...change } }, ['--dry-run', '--delete-originals'], /D20|D22/);
  }
});

test('unreadable conversion records and manifests refuse at preflight and before publish', async t => {
  for (const name of ['converted.json', 'manifest.json']) {
    for (const timing of ['preflight', 'before publish']) {
      for (const fault of ['null', 'throw']) {
        const s = setup(t);
        const file = s.abs(name);
        const createRecord = () => writeJson(s.models, name, { schema: convertStack.CONVERTED_SCHEMA, entry: T, runtimeCommit: s.stack.runtimes[0].commit, packages: {} });
        if (name === 'converted.json' && timing === 'preflight') createRecord();
        const { deps } = s.build();
        let unreadable = timing === 'preflight';
        const { run } = await s.go([], {
          runEnv: async (cmd, args, opts) => {
            const result = await deps.runEnv(cmd, args, opts);
            if (cmd === s.python) {
              if (name === 'converted.json') createRecord();
              unreadable = true;
            }
            return result;
          },
          readText: path => {
            if (path !== file || !unreadable) return deps.readText(path);
            if (fault === 'null') return null;
            throw Object.assign(new Error('permission denied'), { code: 'EACCES' });
          },
        });
        assert.equal(run.code, timing === 'preflight' ? 2 : 4, [name, timing, fault, run.err].join(' '));
        assert.ok(run.err.includes(name + ' exists but cannot be read; fix its permissions or move it aside'), run.err);
        assert.ok(present(file) && !present(s.abs('gguf')) && !present(s.abs('.convert')));
        if (timing === 'preflight') assert.equal(s.log.fetch.length + s.log.uv.length + s.log.runEnv.length, 0);
      }
    }
  }
});

// ------------------------------------------------------------------------------------------------ the company-use recheck (Plan 053)

// Every licence of the entry changes alike, so the equal-name terms stay consistent and the stack stays valid.
const noCommercial = (extra = {}) => stack => { const e = entryOf(stack); for (const l of [e.licence, ...Object.values(e.licences)]) Object.assign(l, { commercial: 'no' }, extra); };
const COMPANY_REFUSAL = `refused: the licence MIT of ${entryOf(readJson(STACK)).label} does not allow company use`;
const MISSING_REFUSAL = `refused: the licence MIT of ${entryOf(readJson(STACK)).label} does not allow commercial use and the use answer is missing; record use and region answers through the triage first`;
const exactLine = line => new RegExp('^' + line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\n?$');
const MISSING_USE = exactLine(MISSING_REFUSAL);

test('a licence that says commercial "no" refuses company use before anything is written, on the dry run and the real run', async t => {
  for (const extra of [['--dry-run'], []]) {
    const s = await refused(t, { editStack: noCommercial(), record: recordFor({ use: 'company' }) }, extra, exactLine(COMPANY_REFUSAL));
    const { run } = await s.go(extra);
    assert.equal(run.err.trim(), COMPANY_REFUSAL);
    assert.equal(run.code, 2);
  }
});

test('a stale per-modality personal answer does not hide a company answer at the top level', async t => {
  for (const extra of [['--dry-run'], []]) {
    const s = await refused(t, { editStack: noCommercial(), record: recordFor({ use: 'personal' }), triageUse: 'company' }, extra, exactLine(COMPANY_REFUSAL));
    assert.equal((await s.go(extra)).run.err.trim(), COMPANY_REFUSAL);
  }
});

test('a commercial "no" licence with no use answer, or a malformed one, is refused with the missing-answer text', async t => {
  for (const extra of [['--dry-run'], []]) {
    await refused(t, { editStack: noCommercial() }, extra, MISSING_USE);
    await refused(t, { editStack: noCommercial(), record: recordFor({ use: 'both' }) }, extra, MISSING_USE);
    await refused(t, { editStack: noCommercial(), record: recordFor({ use: 'personal' }), triageUse: 'both' }, extra, MISSING_USE);
    await refused(t, { editStack: noCommercial(), record: recordFor({ use: 'personal' }), triageUse: null }, extra, MISSING_USE);
  }
});

test('guards: personal use goes ahead, and a licence offered for company work with a static alternative goes ahead', async t => {
  const personal = setup(t, { editStack: noCommercial(), record: recordFor({ use: 'personal' }) });
  assert.equal((await personal.go(['--dry-run'])).run.code, 0);
  assert.equal((await personal.go([])).run.code, 0);
  const offered = noCommercial({ offerForCompany: true });
  // an alternative entry also needs the route the user chose in the record (convert-stack now checks it as fetch-stack does)
  const company = setup(t, { editStack: stack => { offered(stack); entryOf(stack).alternative = 'a static alternative label'; }, record: recordFor({ use: 'company', route: 'trellis-cpp' }) });
  const dry = await company.go(['--dry-run']);
  assert.equal(dry.run.code, 0, dry.run.err);
  const real = await company.go([]);
  assert.equal(real.run.code, 0, real.run.err);
  const open = setup(t, { record: recordFor({ use: 'company' }) });
  assert.equal((await open.go(['--dry-run'])).run.code, 0, 'a commercial yes licence is not touched');
});

// Bytes of every file below the project, to prove a company-use refusal changes nothing, in place too.
const projectBytes = project => Object.fromEntries(fs.readdirSync(project, { recursive: true })
  .map(p => String(p).replace(/\\/g, '/')).sort()
  .filter(rel => fs.statSync(path.join(project, rel)).isFile())
  .map(rel => [rel, fs.readFileSync(path.join(project, rel)).toString('base64')]));

test('a company-use refusal leaves the manifest, the record and every original byte-identical, with deletion approved too', async t => {
  const approved = recordFor({ use: 'company', deleteOriginalsApproved: APPROVED });
  for (const extra of [[], ['--delete-originals']]) {
    const s = setup(t, { editStack: noCommercial(), record: approved });
    const before = projectBytes(s.project);
    assert.ok(Object.keys(before).some(rel => rel.endsWith('manifest.json')), 'the manifest is part of the comparison');
    const { run, calls } = await s.go(extra);
    assert.equal(run.err.trim(), COMPANY_REFUSAL);
    assert.equal(run.code, 2);
    assert.deepEqual(projectBytes(s.project), before, 'a refusal changes no byte');
    assert.equal(calls.run.length + calls.download.length + s.log.runEnv.length + s.log.links.length, 0);
    for (const file of s.entry.packages[0].files) assert.ok(fs.existsSync(s.abs(file.repo, ...file.path.split('/'))), 'every original is still there');
  }
});

// ---- the runner keeps the tail, in arrival order, and what it has on a timeout or an error

function scriptedChild(script, { hang = false, fail = false } = {}) {
  const spawnFn = () => {
    const child = new EventEmitter();
    child.pid = 1;
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => true;
    child.unref = () => {};
    queueMicrotask(async () => {
      for (const [which, text] of script) { child[which].emit('data', Buffer.from(text)); await null; }
      if (fail) child.emit('error', Object.assign(new Error('boom'), { code: 'EIO' }));
      else if (!hang) child.emit('close', 2);
    });
    return child;
  };
  return { spawnFn, kill: async () => {} };
}

test('the real runner: stdout and stderr are interleaved in arrival order in out, and stdout alone stays in stdout', async () => {
  const r = await convertStack.makeEnvRunner({}, 'linux', scriptedChild([['stdout', 'o1\n'], ['stderr', 'e1\n'], ['stdout', 'o2\n'], ['stderr', 'e2\n']]))('/py', [], { timeoutMs: 1000 });
  assert.equal(r.out, 'o1\ne1\no2\ne2\n');
  assert.equal(r.stdout, 'o1\no2\n');
});

test('the real runner: a verbose build keeps the tail (the fatal stderr line), says earlier output was dropped, and stays bounded', async () => {
  const chunk = 'a'.repeat(1023) + '\n';
  const script = Array.from({ length: 3000 }, () => ['stdout', chunk]);
  script.push(['stderr', 'FATAL: the last stderr line\n']);
  const r = await convertStack.makeEnvRunner({}, 'linux', scriptedChild(script))('/py', [], { timeoutMs: 1000 });
  assert.ok(r.out.endsWith('FATAL: the last stderr line\n'));
  assert.ok(r.out.startsWith('[earlier output dropped]\n'));
  assert.ok(Buffer.byteLength(r.out) <= 1024 * 1024 + 100, 'bounded: ' + Buffer.byteLength(r.out));
  assert.ok(r.stdout.length <= 1024 * 1024 && !r.stdout.includes('FATAL'));
  const small = await convertStack.makeEnvRunner({}, 'linux', scriptedChild([['stdout', 'x\n']]))('/py', [], { timeoutMs: 1000 });
  assert.equal(small.out, 'x\n', 'nothing dropped, no marker');
});

test('the real runner: a timeout and an error return what was captured so far', async () => {
  const t = await convertStack.makeEnvRunner({}, 'linux', scriptedChild([['stdout', 'compiling a\n'], ['stderr', 'warning b\n']], { hang: true }))('/py', [], { timeoutMs: 30 });
  assert.equal(t.status, 'timeout');
  assert.equal(t.out, 'compiling a\nwarning b\n');
  assert.equal(t.stdout, 'compiling a\n');
  const e = await convertStack.makeEnvRunner({}, 'linux', scriptedChild([['stderr', 'half a line']], { fail: true }))('/py', [], { timeoutMs: 1000 });
  assert.equal(e.status, 'error');
  assert.equal(e.out, 'half a line');
});

test('D22: convert-stack uses the shared licenceAcceptanceProblem check for missing, wrong-entry, and invalid-date acceptances', async t => {
  const source = fs.readFileSync(fileURLToPath(new URL('../../registry/skills/creative-tech-triage/scripts/convert-stack.mjs', import.meta.url)), 'utf8');
  assert.match(source, /licenceAcceptanceProblem/);
  const baseAccepted = recordFor().licenceAccepted;
  await refused(t, { record: recordFor({ licenceAccepted: baseAccepted.filter(a => a.licence !== 'DINOv3 License') }) }, ['--dry-run'], /refused: D22: the licence DINOv3 License of TRELLIS\.2 \(a textured mesh from a photo\) has not been accepted in the project record/);
  await refused(t, { record: recordFor({ licenceAccepted: [...baseAccepted.filter(a => a.licence !== 'DINOv3 License'), { entry: '3d.a.other', licence: 'DINOv3 License', on: '2026-11-29' }] }) }, ['--dry-run'], /refused: D22: the licence DINOv3 License of TRELLIS\.2/);
  await refused(t, { record: recordFor({ licenceAccepted: [...baseAccepted.filter(a => a.licence !== 'DINOv3 License'), { entry: T, licence: 'DINOv3 License', on: '2026-02-30' }] }) }, ['--dry-run'], /refused: D22: the licence DINOv3 License of TRELLIS\.2/);
  const okRun = await setup(t).go(['--dry-run']);
  assert.equal(okRun.run.code, 0, okRun.run.err);
});
