import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as convert from '../../registry/skills/creative-tech-triage/scripts/convert-stack.mjs';
import { ok, listing, makeDeps, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';
import assert from 'node:assert/strict';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { pickEntry3d } from '../../registry/skills/creative-tech-triage/scripts/fit-3d.mjs';
import { buildOptions } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { readJson, sheetPath } from '../fixtures/creative-tech-triage/helpers.mjs';

const catalogue = new URL('../../registry/skills/creative-tech-triage/references/stacks/3d.json', import.meta.url);
test('shipped Python catalogue entries are fully hashed and held only for the package lock (SF3D also for open_clip)', () => {
  const stack = readJson(catalogue);
  assert.deepEqual(lib.validateStack(stack), []);
  for (const id of ['triposg', 'sf3d', 'triposr']) {
    const entry = stack.entries.find(e => e.id === '3d.a.' + id);
    assert.equal(entry?.status, 'held');
    assert.deepEqual(entry.python.requirements, []);
    assert.deepEqual(entry.python.buildRequirements, []);
    assert.match(entry.holdReason, /hash-pinned package lock .* is not written yet/);
    assert.doesNotMatch(entry.holdReason, /Q5/);
    const source = entry.python.build.source;
    const files = [...entry.packages.flatMap(p => p.files), ...entry.python.code.files, ...(source.kind === 'git' ? source.files : [source])];
    assert.deepEqual(files.filter(f => !/^[0-9a-f]{64}$/.test(f.sha256 ?? '')).map(f => f.path), [], id);
  }
  const triposr = stack.entries.find(e => e.id === '3d.a.triposr');
  assert.equal(triposr.holdReason, 'The hash-pinned package lock (torch and every dependency, per platform) is not written yet; resolving it needs its own go-ahead.');
  const sf3d = stack.entries.find(e => e.id === '3d.a.sf3d');
  assert.match(sf3d.holdReason, /laion\/CLIP-ViT-B-32-laion2B-s34B-b79K.*1a25a446712ba5ee05982a381eed697ef9b435cf.*not a D23 owner.*open_clip_pytorch_model\.bin.*torch\.load.*D26/);
  const sha = (e, repo, p) => stack.entries.find(x => x.id === e).packages[0].files.find(f => f.repo === repo && f.path === p).sha256;
  assert.equal(sha('3d.a.triposr', 'stabilityai/TripoSR', 'config.yaml'), '74ca708ce086bf68e97709ea6b3d91f14717921c04691e84043f0eb8fcc68e62');
  assert.equal(sha('3d.a.triposg', 'ZhengPeng7/BiRefNet', 'birefnet.py'), '208771ae626f653d64128fbf2d6ac9f8e645c5cc5e286258a73ec3322bbfe5ef');
  assert.equal(sha('3d.a.sf3d', 'stabilityai/stable-fast-3d', 'model.safetensors'), 'a3416e1cf654e7d4f5e75f116cec2c3f0a14501a77d30c2f6068bbda178de388');
  assert.equal(sha('3d.a.sf3d', 'facebook/dinov2-large', 'config.json'), '12df51c069a2dc1305e34ba71ef58bc2407ea553b75f4722a1715c1bce3bbed0');
});

test('shipped TripoSG entryLicences include non-commercial diso and region-restricted Tencent code licence', () => {
  const stack = readJson(catalogue);
  const triposg = stack.entries.find(e => e.id === '3d.a.triposg');
  const licences = lib.entryLicences(triposg);
  const diso = licences.find(x => x.repo === 'pypi:diso');
  assert.equal(diso?.licence.name, 'CC-BY-NC-4.0');
  assert.equal(diso?.licence.commercial, 'no');
  const code = licences.find(x => x.repo === 'VAST-AI-Research/TripoSG');
  assert.match(code?.licence.name, /Tencent/);
  assert.deepEqual(code?.licence.excludesRegions, ['eu', 'uk', 'kr']);
});

const hash = 'a'.repeat(64);
const revision = 'b'.repeat(40);
const licence = { name: 'MIT', commercial: 'yes', url: 'https://example.org/licence' };
const exception = { repo: 'stabilityai/TripoSR', revision: '5b521936b01fbe1890f6f9baed0254ab6351c04a', path: 'model.ckpt',
  bytes: 1677246742, sha256: '429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee' };
const lock = [{ name: 'example', version: '1.0', sha256: [hash] }];
function fixture() {
  const code = { repo: 'example/code', commit: revision, licence, files: [{ path: 'model.py', bytes: 1, sha256: hash }] };
  const entry = { id: '3d.a.triposr', option: 'A', label: 'test mesh', tasks: ['3d-realistic'], maker: exception.repo,
    makers: [exception.repo], licence, runtime: 'python-tier', status: 'candidate',
    packages: [{ id: 'mesh', precision: 'f32', files: [{ ...exception }] }],
    python: { requires: '>=3.9', torchMin: '2.6.0', devices: ['cuda', 'cpu'], memory: { cudaGiB: 6, source: 'https://example.org/readme' },
      environmentBytes: { cuda: 6e9, mps: 2e9, cpu: 1.5e9 }, code, build: { package: 'mesh', needs: ['c-compiler', 'cmake'],
        cudaOptional: true, source: { kind: 'git', repo: 'example/build', commit: revision, files: [{ path: 'pyproject.toml', bytes: 1, sha256: hash }] },
        licence: { ...licence, name: 'MPL-2.0', copyleft: 'file-level-copyleft' } },
      requirements: structuredClone(lock), buildRequirements: structuredClone(lock), runner: 'triposr', cutout: 'birefnet' } };
  const runtime = { id: entry.runtime, name: 'astral-sh/uv', tag: 'python-tier', kind: 'python', setupMinutes: 30, builds: [] };
  return { schema: lib.STACK_SCHEMA, modality: '3d', runtimes: [runtime], entries: [entry] };
}

test('D26 accepts exactly the pinned TripoSR checkpoint', () => {
  assert.deepEqual(lib.validateStack(fixture()), []);
  assert.ok(Object.isFrozen(lib.PICKLE_EXCEPTION));
});
for (const [label, change, entryId, modality] of [
  ['DINO bin', { repo: 'facebook/dino-vitb16', path: 'pytorch_model.bin' }],
  ['RMBG pth', { repo: 'briaai/RMBG-1.4', path: 'model.pth' }],
  ['RMBG bin', { repo: 'briaai/RMBG-1.4', path: 'pytorch_model.bin' }],
  ['DINOv2 bin', { repo: 'facebook/dinov2-large', path: 'pytorch_model.bin' }],
  ['revision', { revision }], ['digest', { sha256: hash }], ['size', { bytes: 1 }],
  ['entry id', {}, 'other'], ['modality', {}, undefined, 'image'], ['pt', { path: 'model.pt' }],
  ['case', { path: 'MODEL.CKPT' }], ['trailing dot', { path: 'model.ckpt.' }], ['trailing space', { path: 'model.ckpt ' }],
]) test('D26 refuses ' + label, () => {
  const stack = fixture();
  const entry = stack.entries[0];
  Object.assign(entry.packages[0].files[0], change);
  if (entryId) entry.id = entryId;
  if (modality) stack.modality = modality;
  assert.match(lib.validateStack(stack).join(' '), /D26/);
});

for (const [field, change] of [
  ['requires', p => { p.requires = '--system'; }], ['torchMin', p => { p.torchMin = 'unknown'; }],
  ['devices', p => { p.devices.push('vulkan'); }], ['memory', p => { p.memory.cudaGiB = 0; }],
  ['source URL', p => { p.memory.source = '/tmp'; }], ['commit', p => { p.code.commit = 'main'; }],
  ['code path', p => { p.code.files[0].path = '../run.py'; }], ['code licence', p => { delete p.code.licence; }],
  ['build needs', p => { p.build.needs.push('sudo'); }], ['build source', p => { p.build.source.kind = 'url'; }],
  ['runtime lock', p => { p.requirements = []; }], ['build lock', p => { p.buildRequirements = []; }],
  ['lock injection', p => { p.requirements[0].name = '--index-url'; }], ['runner', p => { p.runner = 'custom'; }],
  ['cutout', p => { p.cutout = 'rembg'; }],
]) test('invalid Python block refuses ' + field, () => {
  const stack = fixture();
  change(stack.entries[0].python);
  assert.ok(lib.validateStack(stack).some(e => /python/i.test(e)));
});

test('missing ordinary package and source hashes and empty locks are held-only', () => {
  const stack = fixture(), entry = stack.entries[0];
  entry.packages[0].files[0].path = 'config.json';
  for (const file of [entry.packages[0].files[0], entry.python.code.files[0], entry.python.build.source.files[0]]) {
    delete file.sha256;
    assert.ok(lib.validateStack(stack).length);
    Object.assign(entry, { status: 'held', holdReason: 'owner listing lacks hashes' });
    assert.deepEqual(lib.validateStack(stack), []);
    file.sha256 = hash;
    entry.status = 'candidate';
  }
  entry.python.requirements = entry.python.buildRequirements = [];
  entry.status = 'held';
  assert.deepEqual(lib.validateStack(stack), []);
});
test('licences include code and build and enforce agreement of same-name terms', () => {
  const stack = fixture(), e = stack.entries[0];
  assert.deepEqual(lib.entryLicences(e).map(x => x.repo), [e.maker, 'example/code', 'example/build']);
  e.python.code.licence = { ...licence, commercial: 'no' };
  assert.match(lib.validateStack(stack).join(' '), /terms differ/);
});

for (const family of ['windows', 'linux']) for (const vram of [8, 6, 4]) test(family + ' NVIDIA ' + vram + ' GiB fit', () => {
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.os.family = family;
  sheet.gpus.find(g => g.kind === 'dedicated').vramGiB = vram;
  const stack = fixture(), machine = { ...lib.deriveMachine(sheet), compiler: 'present', cmake: 'present' };
  const fit = pickEntry3d(machine, stack.runtimes[0], stack.entries[0]);
  assert.equal(fit.device, vram >= 7 ? 'cuda' : 'cpu');
  assert.match(fit.notes.join(' '), /model.ckpt/);
  if (family === 'windows') assert.match(fit.notes.join(' '), /cl.exe/);
});
test('CPU, old NVIDIA, AMD, Apple memory floor and build tools', () => {
  const stack = fixture(), entry = stack.entries[0];
  entry.python.devices.push('mps');
  entry.python.memory.macMinGiB = 32;
  const fit = (sheet, extra) => pickEntry3d({ ...lib.deriveMachine(readJson(sheetPath(sheet))), compiler: 'present', cmake: 'present', ...extra }, stack.runtimes[0], entry);
  assert.equal(fit('amd-8').device, 'cpu');
  assert.equal(fit('nvidia-8', { gpu: { vendor: 'nvidia', name: 'GTX 970', vramGiB: 8 } }).device, 'cpu');
  assert.equal(fit('apple-silicon-16').device, 'cpu');
  assert.equal(fit('apple-silicon-16', { memoryGiB: 36 }).device, 'mps');
  assert.equal(fit('cpu-only-16').verdict, 'fits-slow');
  assert.match(fit('cpu-only-16', { family: 'linux', compiler: 'absent' }).reason, /no C compiler found/);
  assert.match(fit('cpu-only-16', { cmake: 'absent' }).reason, /cmake/);
  entry.python.requires = '==3.10.*';
  assert.match(fit('cpu-only-16', { python: '3.12.2' }).notes.join(' '), /needs Python ==3.10.\*: getting it/);
});

const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const yes = { on: '2026-12-03', answeredBy: 'user' };
function project(t, runner = 'triposr') {
  const root = useDir(t), stack = fixture(), entry = stack.entries[0], p = entry.python;
  p.runner = runner;
  entry.id = '3d.a.' + runner;
  const models = path.join(root, 'project/media/models/3d');
  const src = Buffer.from('fake source'), wheel = 'mesh-1-py3-none-any.whl';
  for (const f of [...p.code.files, ...p.build.source.files]) Object.assign(f, { bytes: src.length, sha256: sha(src) });
  const f = entry.packages[0].files[0];
  if (runner !== 'triposr') Object.assign(f, { path: 'model.safetensors', bytes: src.length, sha256: sha(src) });
  const original = path.join(models, f.repo, f.path);
  fs.mkdirSync(path.dirname(original), { recursive: true });
  fs.writeFileSync(original, src);
  writeJson(models, 'manifest.json', { schema: 'creative-tech-triage-manifest/1', modality: '3d',
    files: [{ ...f, entry: entry.id, target: f.repo + '/' + f.path }] });
  const record = { pick: 'A', answeredBy: 'user', licenceAccepted: ['MIT', 'MPL-2.0'].map(licence => ({ entry: entry.id, licence, ...yes })),
    copyleftAccepted: [{ entry: entry.id, licence: 'MPL-2.0', ...yes }] };
  const save = () => { writeJson(root, 'stack.json', stack); writeJson(root, 'project/media/project.json', { triage: { '3d': record } }); };
  save();
  const calls = [], urls = [], sourceResponse = { bytes: src };
  const { deps } = makeDeps(root, {
    env: { PATH: '/fake', HTTPS_PROXY: 'fixture-proxy', TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD: '1', INCLUDE: 'fixture-include' },
    runId: () => 'fixture', resolve: tool => '/fake/' + tool,
    hashFile: file => file === original ? { bytes: f.bytes, sha256: f.sha256 } : lib.sha256File(file),
    fetchBytes: async (url, opts) => { urls.push({ url, opts }); return sourceResponse.bytes; },
    runEnv: async (cmd, args, opts) => {
      calls.push({ cmd, args, opts });
      if (args[0] === 'python') return ok('/fake/python3.10');
      if (args.includes('--version')) return ok('Python 3.10.8');
      if (args[0] === 'venv') {
        const bin = path.join(args.at(-1), 'bin');
        fs.mkdirSync(bin, { recursive: true }); fs.writeFileSync(path.join(bin, 'python'), 'fake interpreter');
      }
      if (args[0] === 'build') fs.writeFileSync(path.join(args[args.indexOf('--out-dir') + 1], wheel), 'fake wheel');
      if (args[0] === '-I' && !args.includes('--version')) fs.writeFileSync(args.at(-1), 'glTF');
      return ok();
    },
  });
  const go = (...args) => convert.runCli(['--stack', 'stack.json', '--project', 'project', '--entry', entry.id, ...args], deps);
  const approve = async () => {
    const dry = await go('--dry-run');
    assert.equal(dry.code, 0, dry.err);
    record.pythonTierApproved = { ...yes, setupDigest: dry.out.match(/setupDigest: ([a-f0-9]{64})/)[1] }; save();
    return dry;
  };
  return { root, models, stack, entry, p, original, record, save, calls, urls, sourceResponse, deps, go, approve };
}

test('setup preview is read only; approved git build and offline smoke use isolated child environments', async t => {
  const f = project(t), before = listing(f.root);
  const dry = await f.approve();
  assert.deepEqual(listing(f.root), before);
  assert.deepEqual(f.urls, []);
  for (const word of ['setup.py', 'CMake', 'recorded, not pinned', 'cmake', '3.10', 'pyproject.toml', 'uv build', 'lock', 'disk', 'runner']) assert.ok(dry.out.includes(word), word);
  let result = await f.go();
  assert.equal(result.code, 0, result.err);
  const rec = readJson(path.join(f.models, 'python-tier.json'));
  assert.equal(rec.schema, 'creative-tech-triage-python-tier/1');
  assert.equal(rec.entries[f.entry.id].wheel.sha256, sha('fake wheel'));
  assert.ok(!JSON.stringify(rec).includes('/fake'));
  assert.ok(f.urls.every(u => u.url.startsWith('https://raw.githubusercontent.com/') && u.url.includes(revision)));
  const install = f.calls.find(c => c.args.includes('--require-hashes'));
  for (const flag of ['--no-config', '--no-python-downloads', '--no-deps', '--only-binary', ':all:']) assert.ok(install.args.includes(flag));
  assert.equal(install.opts.env.HTTPS_PROXY, 'fixture-proxy');
  const build = f.calls.find(c => c.args[0] === 'build');
  for (const flag of ['--wheel', '--no-build-isolation', '--no-config']) assert.ok(build.args.includes(flag));
  assert.equal(build.opts.env.INCLUDE, 'fixture-include');
  assert.equal(build.opts.env.HTTPS_PROXY, undefined);
  assert.ok(f.calls.filter(c => c !== build).every(c => c.opts.env.INCLUDE === undefined));
  fs.writeFileSync(path.join(f.root, 'project/photo.png'), 'image');
  result = await f.go('--run', 'photo.png', '--out', 'mesh.glb');
  assert.equal(result.code, 0, result.err);
  const smoke = f.calls.at(-1);
  assert.equal(smoke.args[0], '-I');
  assert.equal(smoke.opts.timeoutMs, 600000);
  for (const flag of ['HF_HUB_OFFLINE', 'TRANSFORMERS_OFFLINE', 'TORCH_FORCE_WEIGHTS_ONLY_LOAD']) assert.equal(smoke.opts.env[flag], '1');
  for (const flag of ['HTTPS_PROXY', 'TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD']) assert.equal(smoke.opts.env[flag], undefined);
  assert.ok(fs.existsSync(path.join(f.root, 'project/mesh.glb')));
  assert.equal((await f.go('--run', 'photo.png', '--out', '../outside.glb')).code, 2);
});

for (const [label, change, reason] of [
  ['held', f => Object.assign(f.entry, { status: 'held', holdReason: 'pending listing' }), /held/],
  ['D20', f => { f.record.answeredBy = 'agent'; }, /D20/],
  ['D22', f => { f.record.licenceAccepted.pop(); }, /D22/],
  ['copyleft', f => { f.record.copyleftAccepted[0].answeredBy = 'agent'; }, /copyleft/i],
  ['stray pickle', f => fs.writeFileSync(path.join(path.dirname(f.original), 'pytorch_model.bin'), 'stray'), /pickle/],
  ['batch shim', f => { f.deps.resolve = tool => '/fake/' + tool + '.cmd'; }, /shim|\\.cmd/],
  ['compiler', f => { f.deps.resolve = tool => tool === 'uv' ? '/fake/uv' : null; }, /not offered here/],
]) test('preflight refuses ' + label + ' before writing or fetching', async t => {
  const f = project(t); change(f); f.save();
  const before = listing(f.root), r = await f.go('--dry-run');
  assert.equal(r.code, 2, r.err); assert.match(r.err, reason);
  assert.deepEqual(listing(f.root), before); assert.deepEqual(f.urls, []);
});

test('stack, toolchain and embedded runner hashes bind approval', async t => {
  const f = project(t); await f.approve();
  f.p.requires = '>=3.10'; f.save();
  assert.equal((await f.go()).code, 2);
  f.p.requires = '>=3.9'; f.save();
  f.deps.resolve = tool => tool === 'cc' ? null : '/fake/' + tool;
  assert.equal((await f.go()).code, 2);
  assert.notEqual(convert.setupDigest(f.entry, 'cpu', [], hash), convert.setupDigest(f.entry, 'cpu', [], 'b'.repeat(64)));
  assert.deepEqual(f.urls, []);
});

test('damaged pinned source removes all setup writes', async t => {
  const f = project(t); await f.approve(); const before = listing(f.root);
  f.sourceResponse.bytes = Buffer.from('wrong');
  const result = await f.go();
  assert.equal(result.code, 3, result.err); assert.deepEqual(listing(f.root), before);
});

function sdistProject(t) {
  const f = project(t, 'triposg'), source = Buffer.from('fake source');
  const pin = { kind: 'sdist', index: 'https://pypi.org/simple', version: '1.0', filename: 'mesh-1.0.tar.gz', bytes: source.length, sha256: sha(source) };
  Object.assign(f.p.build, { source: pin, needs: ['c-compiler', 'cuda-toolkit'], fallback: '3d.a.trellis2' });
  f.p.devices = ['cuda'];
  f.deps.env.CUDA_HOME = '/fake/cuda';
  f.deps.isDir = dir => dir === '/fake/cuda';
  const members = [{ name: 'mesh-1.0/setup.py', type: 'file' }];
  f.deps.listArchive = async () => members;
  const row = { filename: pin.filename, hashes: { sha256: pin.sha256 }, url: 'https://files.pythonhosted.org/packages/example/' + pin.filename };
  f.deps.fetchBytes = async (url, opts) => {
    f.urls.push({ url, opts });
    if (url === pin.index + '/mesh/') {
      assert.match(opts.headers.Accept, /json/);
      return Buffer.from(JSON.stringify({ files: [row] }));
    }
    assert.ok(url === row.url || url.startsWith('https://raw.githubusercontent.com/'));
    return source;
  };
  const run = f.deps.runEnv;
  f.deps.runEnv = async (cmd, args, opts) => {
    if (args[0] === '-xzf') {
      const dir = path.join(args.at(-1), 'mesh-1.0');
      fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'setup.py'), source);
    }
    return run(cmd, args, opts);
  };
  f.save();
  return { ...f, members, row };
}

for (const runner of ['sf3d', 'triposg']) test(runner + ' fixture builds one wheel and invokes the isolated smoke runner', async t => {
  const f = runner === 'sf3d' ? project(t, runner) : sdistProject(t);
  await f.approve();
  const result = await f.go();
  assert.equal(result.code, 0, result.err);
  if (runner === 'triposg') {
    const build = f.calls.find(c => c.args[0] === 'build');
    assert.equal(build.opts.env.CUDA_HOME, '/fake/cuda');
    assert.ok(f.calls.filter(c => c !== build).every(c => c.opts.env.CUDA_HOME === undefined));
    assert.ok(f.urls.some(s => s.url === f.row.url));
  }
  fs.writeFileSync(path.join(f.root, 'project/photo.png'), 'image');
  assert.equal((await f.go('--run', 'photo.png', '--out', 'mesh.glb')).code, 0);
});

for (const [label, change] of [
  ['foreign host', f => { f.row.url = 'https://elsewhere.test/mesh-1.0.tar.gz'; }],
  ['simple index hash', f => { f.row.hashes.sha256 = hash; }],
  ['absolute member', f => { f.members[0].name = '/mesh-1.0/setup.py'; }],
  ['traversal', f => { f.members[0].name = 'mesh-1.0/../setup.py'; }],
  ['sibling package', f => { f.members[0].name = 'other/setup.py'; }],
  ['symbolic link', f => Object.assign(f.members[0], { type: 'symbolic link', target: 'other' })],
  ['hard link', f => Object.assign(f.members[0], { type: 'hard link', target: 'other' })],
  ['pickle member', f => { f.members[0].name = 'mesh-1.0/model.pt'; }],
]) test('sdist refuses ' + label + ' before extraction and cleans setup', async t => {
  const f = sdistProject(t); await f.approve(); change(f);
  const before = listing(f.root), result = await f.go();
  assert.equal(result.code, 3, result.err);
  assert.deepEqual(listing(f.root), before);
  assert.ok(!f.calls.some(c => c.args.includes('-xzf')));
});

for (const [label, damage] of [
  ['runner', f => fs.appendFileSync(f.runnerFile, 'changed')],
  ['code', f => fs.appendFileSync(path.join(f.runDir, 'code/model.py'), 'changed')],
  ['unlisted code', f => fs.writeFileSync(path.join(f.runDir, 'code/torch.py'), 'changed')],
  ['wheel', f => fs.appendFileSync(path.join(f.runDir, 'wheels/mesh-1-py3-none-any.whl'), 'changed')],
]) test('smoke rechecks ' + label + ' and never publishes an output on mismatch', async t => {
  const f = project(t); await f.approve(); assert.equal((await f.go()).code, 0);
  f.runDir = path.join(f.models, '.python', f.entry.id, 'run-fixture');
  f.runnerFile = path.join(f.runDir, 'runner.py');
  if (process.platform !== 'win32') assert.equal(fs.statSync(f.runDir).mode & 0o777, 0o700);
  fs.chmodSync(f.runnerFile, 0o644); fs.chmodSync(path.join(f.runDir, 'code/model.py'), 0o644);
  damage(f);
  fs.writeFileSync(path.join(f.root, 'project/photo.png'), 'image');
  const result = await f.go('--run', 'photo.png', '--out', 'mesh.glb');
  assert.equal(result.code, 3, result.err);
  assert.ok(!fs.existsSync(path.join(f.root, 'project/mesh.glb')));
  assert.ok(!f.calls.some(c => c.args[0] === '-I' && !c.args.includes('--version')));
});

test('missing Python prints a separate install question and never runs the install', async t => {
  const f = project(t);
  f.deps.runEnv = async (cmd, args) => { assert.equal(args[0], 'python'); assert.equal(args[1], 'find'); return { code: 1, status: 'ok' }; };
  const result = await f.go('--dry-run');
  assert.equal(result.code, 2); assert.match(result.err, /uv python install 3.9.*own go-ahead/);
});
test('TripoSG missing nvcc or CUDA folder names trellis.cpp and never builds', async t => {
  const f = sdistProject(t);
  f.deps.isDir = () => false;
  const result = await f.go('--dry-run');
  assert.equal(result.code, 2); assert.match(result.err, /CUDA_HOME.*trellis.cpp/);
  f.deps.resolve = name => name === 'nvcc' ? null : '/fake/' + name;
  assert.match((await f.go('--dry-run')).err, /nvcc.*trellis.cpp/);
});
test('an occupied lock and existing output stay untouched', async t => {
  const f = project(t); await f.approve();
  const dir = path.join(f.models, '.python');
  fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'lock'), 'other');
  const r = await f.go();
  assert.equal(r.code, 2); assert.equal(fs.readFileSync(path.join(dir, 'lock'), 'utf8'), 'other');
  assert.deepEqual(f.urls, []);
});
test('extra wheel makes the whole build fail and restores the original file tree', async t => {
  const f = project(t); await f.approve();
  const before = listing(f.root), run = f.deps.runEnv;
  f.deps.runEnv = async (cmd, args, opts) => {
    const r = await run(cmd, args, opts);
    if (args[0] === 'build') fs.writeFileSync(path.join(args[args.indexOf('--out-dir') + 1], 'extra.whl'), 'bad');
    return r;
  };
  const result = await f.go();
  assert.equal(result.code, 4); assert.deepEqual(listing(f.root), before);
});

test('embedded runners use verified local cutout and explicit offline loaders', () => {
  const { triposr, triposg, sf3d } = convert.PYTHON_RUNNERS;
  for (const source of [triposr, triposg, sf3d]) {
    assert.match(source, /BiRefNet_config.py/);
    assert.match(source, /spec_from_file_location/);
    assert.doesNotMatch(source, /rembg\.new_session|briarmbg|snapshot_download|hf_hub_download/);
  }
  assert.match(triposr, /weights_only=True/);
  assert.ok(triposr.indexOf('hashlib.sha256(buf)') >= 0 && triposr.indexOf('hashlib.sha256(buf)') < triposr.indexOf('torch.load('));
  assert.match(triposr, /torch\.load\(io\.BytesIO\(buf\)/);
  assert.match(triposg, /use_safetensors=True/); assert.match(triposg, /rmbg_net=None/);
  assert.match(sf3d, /open_clip/); assert.match(sf3d, /dinov2-large/);
});

test('buildOptions applies TripoSG commercial and region restrictions and offers it for personal use outside EU/UK/KR', () => {
  const stack = readJson(catalogue);
  stack.entries = stack.entries.filter(e => e.option !== 'A' || e.id === '3d.a.triposg');
  const triposg = stack.entries[0];
  triposg.status = 'candidate';
  delete triposg.holdReason;
  for (const f of [...triposg.packages[0].files, ...triposg.python.code.files]) {
    if (!Object.hasOwn(f, 'sha256')) f.sha256 = hash;
  }
  triposg.python.requirements = structuredClone(lock);
  triposg.python.buildRequirements = structuredClone(lock);
  assert.deepEqual(lib.validateStack(stack), []);

  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.os.family = 'linux';
  sheet.gpus.find(g => g.kind === 'dedicated').vramGiB = 12;
  sheet.tools.find(t => t.name === 'c compiler').status = 'present';

  const company = buildOptions({ sheet, stack, needs: ['3d-realistic'], use: 'company', regionEuUkKr: 'no' }).options[0];
  assert.equal(company.available, false);
  assert.deepEqual(company.picks, []);
  assert.match(company.notes.join('\n'), /licence does not allow company use/);

  const restricted = buildOptions({ sheet, stack, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'yes' }).options[0];
  assert.equal(restricted.available, false);
  assert.deepEqual(restricted.picks, []);
  assert.match(restricted.notes.join('\n'), /not offered in .*the EU.*the UK.*South Korea/);

  const offered = buildOptions({ sheet, stack, needs: ['3d-realistic'], use: 'personal', regionEuUkKr: 'no' }).options[0];
  assert.equal(offered.available, true);
  assert.equal(offered.picks.length, 1);
  assert.equal(offered.picks[0].entry, '3d.a.triposg');
  assert.equal(offered.picks[0].device, 'cuda');
});

