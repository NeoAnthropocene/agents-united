// Plan 053 3D-2: the 3D stack (trellis.cpp, TRELLIS.2 from the maker's own files), the 3D fit rule by peak memory per stage,
// the coding-first order of D34 in the option lists, the D20 and D22 to D24 refusals for 3D, and the step-id rule over every
// printed 3D card. Fixture sheets, fake deps, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as fit3d from '../../registry/skills/creative-tech-triage/scripts/fit-3d.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { CLASSES, LEAK, listing, makeDeps, ok, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const STACK = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/3d.json', import.meta.url));
const T = '3d.a.trellis2';
const HUB = '2.4.0';
const GIB = 1024 ** 3;

async function run(t, sheet, need, extra = [], stackFile = STACK) {
  const { deps, calls } = makeDeps(useDir(t));
  const out = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', stackFile, '--need', need, '--json', ...extra], deps);
  assert.equal(out.code, 0, out.err);
  return { result: JSON.parse(out.out), calls, out: out.out };
}

const shape = result => result.options.map(o => o.letter + (o.recommended ? '*' : '') + (o.needsStep ? '(step)' : '')
  + (o.letter === 'A' && o.available ? '[' + o.picks.map(p => `${p.need}:${p.precision}@${p.device}:${p.verdict}`).join(' ') + ']' : ''));

// ------------------------------------------------------------------------------------------------ the fit rule, by hand

// Worked by hand before the code: stage need = loaded GGUF bytes / GiB x 1.25 + work; peak = largest stage + 1 GiB.
//   f16  conditioning (birefnet 882749024 + dinov3 606773440) 1.387 GiB -> 1.734 + 1 = 2.73
//        sparse (ss_flow 2586488480 + ss_dec 147379392) 2.546 GiB -> 3.183 + 2 = 5.18   <- peak stage, 6.18 with the runtime
//        shape (2586636032 + 948745344) 3.293 GiB -> 4.116 + 1 = 5.12; texture (2586734336 + 948713888) -> 5.12
//   q8_0 sparse (1376059040 + 147379392) 1.419 GiB -> 1.774 + 2 = 3.77, peak 4.77; shape (1376125952 + 881361568) -> 3.63
//   q4_0 sparse (730496672 + 147379392) 0.818 GiB -> 1.022 + 2 = 3.02, peak 4.02; shape (730520576 + 845423552) -> 2.83
test('3D fit rule: the peak is the largest stage plus 1 GiB, not the sum of every file, for each precision of the shipped stack', () => {
  const entry = readJson(STACK).entries.find(e => e.id === T);
  const peaks = Object.fromEntries(entry.packages.map(p => [p.precision, fit3d.peakNeedGiB(p)]));
  assert.deepEqual(Object.fromEntries(Object.entries(peaks).map(([k, v]) => [k, [Math.round(v.peakGiB * 100) / 100, v.stage]])),
    { f16: [6.18, 'sparse-structure'], q8_0: [4.77, 'sparse-structure'], q4_0: [4.02, 'sparse-structure'] });
  const sum = p => p.stages.flatMap(s => s.loads).reduce((a, l) => a + l.bytes, 0) / GIB * 1.25 + 1;
  assert.ok(sum(entry.packages[0]) > 12, 'loading everything at once would need about twice the peak');
});

test('3D fit rule: a synthetic stack shows the peak follows the largest stage and the disk counts originals and converted files', () => {
  const pkg = { id: 'p', precision: 'f16', files: [{ bytes: 4 * GIB }], stages: [
    { id: 'a', loads: [{ name: 'a.gguf', bytes: 2 * GIB }], workGiB: 0.5, source: 'heuristic' },
    { id: 'b', loads: [{ name: 'b.gguf', bytes: 1 * GIB }, { name: 'a.gguf', bytes: 2 * GIB }], workGiB: 0, source: 'https://example.org/figure' },
  ] };
  assert.deepEqual(fit3d.peakNeedGiB(pkg), { peakGiB: 3 * 1.25 + 1, stage: 'b' });
  assert.equal(fit3d.convertedBytes(pkg), 3 * GIB, 'a file two stages load is counted once');
  const machine = lib.deriveMachine(readJson(sheetPath('nvidia-8')));
  const runtime = { builds: [{ os: 'windows', arch: 'x64', backend: 'cuda', asset: 'r.zip', bytes: 0, sha256: '0'.repeat(64) }] };
  const fit = fit3d.pickEntry3d({ ...machine, freeDiskGiB: 7.75 }, runtime, { id: 'e', packages: [pkg] });
  assert.equal(fit.verdict, 'fits');
  assert.equal(fit.diskNeedBytes, 7 * GIB * 1.1);
  const tight = fit3d.pickEntry3d({ ...machine, freeDiskGiB: 7.65 }, runtime, { id: 'e', packages: [pkg] });
  assert.deepEqual([tight.verdict, tight.reason], ['no-fit', 'disk']);
});

test('3D fit rule: stage data without a source, without loads or with a stray file name is refused, and the pick says so', () => {
  const good = readJson(STACK).entries.find(e => e.id === T);
  assert.deepEqual(fit3d.validate3dEntry(good), []);
  const cases = [
    [e => { delete e.packages[0].stages[1].source; }, /source must be a URL or "heuristic"/],
    [e => { e.packages[0].stages[0].loads = []; }, /loads must list converted \.gguf files/],
    [e => { e.packages[0].stages[0].loads[0].name = '../x.gguf'; }, /loads must list converted \.gguf files/],
    [e => { e.packages[1].stages = []; }, /needs its stages/],
    [e => { e.packages[0].stages[2].id = e.packages[0].stages[1].id; }, /a stage needs a unique id/],
  ];
  const machine = lib.deriveMachine(readJson(sheetPath('nvidia-24')));
  const runtime = readJson(STACK).runtimes[0];
  for (const [mutate, pattern] of cases) {
    const e = structuredClone(good);
    mutate(e);
    assert.match(fit3d.validate3dEntry(e).join('\n'), pattern);
    assert.equal(fit3d.pickEntry3d(machine, runtime, e).verdict, 'no-fit');
  }
});

// ------------------------------------------------------------------------------------------------ option lists per class

// Worked by hand from the peaks above and the builds (Windows and Linux; CUDA, ROCm, Vulkan; no processor-only and no macOS build):
// cpu-only and Apple: no build; nvidia-4: 4.02 GiB > 4; nvidia-8, nvidia-24: f16 on CUDA; amd-8 (Linux, Vulkan only): f16 on Vulkan.
const REALISTIC = {
  'cpu-only-16': { class: 'cpu-only', list: ['A', 'D*'], why: /no runtime build/ },
  'nvidia-8': { class: 'nvidia-8gb', list: ['A*[3d-realistic:f16@cuda:fits]', 'D'] },
  'nvidia-24': { class: 'nvidia-24gb', list: ['A*[3d-realistic:f16@cuda:fits]', 'D'] },
  'nvidia-4': { class: 'nvidia-4gb', list: ['A', 'D*'], why: /does not fit this computer \(memory\)/ },
  'apple-silicon-16': { class: 'apple-silicon', list: ['A', 'D*'], why: /no runtime build/ },
  'amd-8': { class: 'amd', list: ['A*[3d-realistic:f16@vulkan:fits]', 'D'] },
};

for (const [sheet, want] of Object.entries(REALISTIC)) {
  test(`3D stack on ${sheet}, a realistic model from a photo: the expected option list, unverified, no network`, async t => {
    const { result, calls, out } = await run(t, sheet, '3d-realistic');
    assert.equal(result.machineClass, want.class);
    assert.deepEqual(shape(result), want.list);
    const a = result.options[0];
    if (want.why) assert.match(a.description, want.why);
    else {
      assert.equal(a.verified, false, 'no pilot has run (O9)');
      assert.match(a.description, new RegExp(`unverified on ${want.class}`));
      assert.match(a.description, /assuming a 100 Mbit\/s connection/);
      assert.equal(a.picks[0].needGiB, 6.18);
      assert.deepEqual(result.askUser.options.map(o => o.label[0]), ['A', 'D']);
      assert.equal(result.askUser.question, 'How should the 3D models for this project be made?');
    }
    assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
    assert.doesNotMatch(out, /[A-Za-z]:\\\\|\/home\/|\/Users\//);
  });
}

test('D34 coding first: a written brief never offers option A and a reference image marks option C, on every class', async t => {
  for (const sheet of CLASSES) {
    const scene = await run(t, sheet, '3d-scene');
    assert.deepEqual(shape(scene.result), ['A', 'D*'], `${sheet}: a written brief is Three.js`);
    assert.equal(scene.result.options[0].available, false);
    const image = await run(t, sheet, '3d-from-image');
    assert.deepEqual(shape(image.result), ['A', 'C*', 'D'], `${sheet}: a reference image is img2threejs first`);
    assert.match(image.result.options[1].description, /img2threejs\/img2threejs/);
  }
});

test('3D stack: route A on a machine that fits stays within the download, setup and large-download rules', async t => {
  const { result } = await run(t, 'nvidia-24', '3d-realistic');
  const stack = readJson(STACK);
  const pkg = stack.entries.find(e => e.id === T).packages[0];
  const build = stack.runtimes[0].builds.find(b => b.os === 'windows' && b.backend === 'cuda');
  const total = pkg.files.reduce((s, f) => s + f.bytes, 0) + build.bytes;
  const a = result.options[0];
  assert.equal(a.setup.downloadBytes, total);
  assert.ok(total < 20e9, 'the 512 set stays under the separate go-ahead of 20 GB');
  assert.equal(a.setup.largeDownload, false);
  assert.match(a.description, /realistic 3D models from a photo with TRELLIS\.2 on the graphics card/);
});

// ------------------------------------------------------------------------------------------------ the stack itself

test('shipped 3D stack: passes validation, every file pinned by a 40-character revision and SHA-256, no pickle, a candidate', () => {
  const stack = readJson(STACK);
  assert.deepEqual(lib.validateStack(stack), []);
  const entry = stack.entries.find(e => e.id === T);
  assert.deepEqual(entry.packages.map(p => p.precision), ['f16', 'q8_0', 'q4_0']);
  for (const p of entry.packages) {
    for (const f of p.files) {
      assert.match(f.revision, /^[0-9a-f]{40}$/);
      assert.match(f.sha256, /^[0-9a-f]{64}$/);
      assert.match(f.path, /\.(safetensors|json)$/, `${f.path}: the maker's originals are safetensors with their configs`);
      assert.equal(lib.isPickle(f.path), false);
      assert.equal(f.gated, false);
    }
  }
  assert.equal(entry.evidence.status, 'candidate');
  assert.deepEqual(entry.pilots, []);
  assert.equal(stack.runtimes[0].commit, 'c0bed38c1578f7e36e3e50c8ff1e38fa0d47583f');
  assert.equal(stack.runtimes[0].licence, 'MIT');
  assert.ok(!stack.runtimes[0].builds.some(b => b.backend === 'cpu' || b.os === 'macos'), 'the release has neither');
  assert.ok(stack.notes.some(n => /heuristic/.test(n)) && stack.notes.some(n => /unverified/.test(n)));
});

test('D29: the 3D smoke test is written, bounded to one lowest-resolution run of 10 minutes, and nothing runs it here', () => {
  const entry = readJson(STACK).entries.find(e => e.id === T);
  assert.equal(entry.smoke.capMinutes, 10);
  assert.match(entry.smoke.command, /--res 512/);
  assert.match(entry.smoke.command, /--require-gpu/, 'never the slow processor path by surprise');
  const card = fs.readFileSync(path.join(path.dirname(STACK), '..', 'runtimes', 'trellis-cpp.md'), 'utf8');
  assert.match(card, /10 minutes/);
  assert.match(card, /unverified/);
});

test('the 3D stack page is generated and current', async t => {
  const { deps } = makeDeps(path.dirname(STACK));
  const check = await triage.runCli(['page', '3d.json', '--check'], deps);
  assert.equal(check.code, 0, check.err);
});

// ------------------------------------------------------------------------------------------------ the printed words

const STEP_ID = /\b(?!SHA-)[A-Z]{2,5}-\d+\b(?!\.\d)|\b[OD]\d{1,2}\b|\bPlan \d+|\bADR \d+/;
const NEED_ID = /(?<![\w/.-])3d-(?:scene|from-image|realistic)(?![\w/.-])/;

test('shipped 3D stack: no printed card, note or ask-user field names a plan step or a raw need id, on every machine class', async t => {
  for (const sheet of [...CLASSES, 'intel-mac-16', 'unknown-memory']) {
    for (const need of ['3d-scene', '3d-from-image', '3d-realistic', '3d-scene,3d-realistic', '3d-from-image,3d-realistic']) {
      for (const extra of [[], ['--use', 'personal']]) {
        const { deps } = makeDeps(useDir(t));
        const text = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', STACK, '--need', need, ...extra], deps);
        assert.equal(text.code, 0, text.err);
        assert.doesNotMatch(text.out, STEP_ID, `${sheet} ${need} (text)`);
        assert.doesNotMatch(text.out, NEED_ID, `${sheet} ${need} (text): needs in plain words`);
        const { result } = await run(t, sheet, need, extra);
        const said = [...result.notes, ...result.options.flatMap(o => [o.label, o.description, ...o.notes, o.needsStep ?? '']),
          ...(result.askUser ? [result.askUser.question, ...result.askUser.options.flatMap(o => [o.label, o.description])] : [])].join('\n');
        assert.doesNotMatch(said, STEP_ID, `${sheet} ${need}`);
        assert.doesNotMatch(said, NEED_ID, `${sheet} ${need}`);
      }
    }
  }
});

// ------------------------------------------------------------------------------------------------ the refusals of the fetch

const ACCEPT = (entry, licence, on = '2026-11-30') => ({ entry, licence, on });
const LICENCE = readJson(STACK).entries.find(e => e.id === T).licence.name;
const RECORD = (over = {}) => ({ pick: 'A', answeredBy: 'user', licenceAccepted: [ACCEPT(T, LICENCE)], ...over });

/** A 3D stack whose entry keeps only the files the current fetch allows (the maker's own repository and the allowed owners). */
function allowedOnly() {
  const stack = readJson(STACK);
  const e = stack.entries.find(x => x.id === T);
  for (const p of e.packages) p.files = p.files.filter(f => fetchStack.repoAllowed(f.repo, e, stack.modality));
  return stack;
}

function setup(t, { record = RECORD(), stack = allowedOnly(), withRecord = true, gated = {} } = {}) {
  const cwd = useDir(t);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  if (withRecord) writeJson(cwd, 'proj/media/project.json', { triage: { '3d': record } });
  else fs.mkdirSync(path.join(cwd, 'proj'));
  const run = async (cmd, args) => {
    assert.equal(cmd, 'uvx');
    const at = args.indexOf('hf');
    if (args[at + 1] === 'models') return ok(JSON.stringify({ id: args[at + 3], gated: gated[args[at + 3]] ?? false }));
    throw new Error('no download may start in a refusal case');
  };
  const { deps, calls } = makeDeps(cwd, { run, resolve: cmd => `/fake/bin/${cmd}`, isFile: file => String(file).startsWith('/fake/bin/') });
  const fetch = (extra = []) => fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--hub-version', HUB, '--entry', T, ...extra], deps);
  return { cwd, calls, fetch };
}

async function refused(t, options, pattern) {
  const s = setup(t, options);
  const before = listing(s.cwd);
  const res = await s.fetch();
  assert.notEqual(res.code, 0, res.out + res.err);
  assert.match(res.err, pattern);
  assert.deepEqual(listing(s.cwd), before, 'a refusal writes nothing');
  assert.doesNotMatch(res.err + res.out, LEAK);
  assert.equal(s.calls.run.filter(([, args]) => args.includes('download')).length + s.calls.download.length, 0);
}

test('D20 for 3D: no record, a timed-out answer and a pick other than A are refused before anything runs', async t => {
  await refused(t, { withRecord: false }, /D20/);
  await refused(t, { record: RECORD({ answeredBy: 'timeout' }) }, /D20: .*timeout is not consent/);
  for (const pick of ['B', 'C', 'D']) await refused(t, { record: RECORD({ pick }) }, /D20: the recorded pick is not option A/);
});

test('D22 for 3D: a licence not accepted by its full name and a date is refused', async t => {
  await refused(t, { record: RECORD({ licenceAccepted: [] }) }, /D22/);
  await refused(t, { record: RECORD({ licenceAccepted: [ACCEPT(T, 'MIT')] }) }, /D22/);
  await refused(t, { record: RECORD({ licenceAccepted: [{ entry: T, licence: LICENCE }] }) }, /D22/);
});

test('D23 for 3D: a repository outside the maker and the allowed owners is refused, and today that includes two of the maker files', async t => {
  const other = allowedOnly();
  other.entries.find(e => e.id === T).packages.forEach(p => { p.files[0].repo = 'someone-else/TRELLIS.2-4B'; });
  await refused(t, { stack: other }, /D23: the repository someone-else.TRELLIS\.2-4B is not from the maker or an allowed source/);
  // The full entry needs microsoft/TRELLIS-image-large and ZhengPeng7/BiRefNet as well; the fetch takes one maker per entry, so
  // until it accepts several, the shipped entry is refused whole rather than half fetched.
  await refused(t, { stack: readJson(STACK) }, /D23: the repository (microsoft.TRELLIS-image-large|ZhengPeng7.BiRefNet) is not from the maker/);
});

test('D23 for 3D: a mirror found gated in the live check stops the run before any file of it is fetched', async t => {
  const s = setup(t, { gated: { 'timm/vit_large_patch16_dinov3.lvd1689m': 'manual' } });
  const res = await s.fetch();
  assert.notEqual(res.code, 0);
  assert.match(res.err, /gated/);
  assert.equal(s.calls.run.filter(([, args]) => args.includes('download')).length, 0);
});

// ------------------------------------------------------------------------------------------------ the hand-off to 3d-asset-review

test('hand-off: 3d-asset-review receives a generated mesh the same way it receives a coded one', async t => {
  const { inspectGlb } = await import('../../registry/skills/3d-asset-review/scripts/inspect-glb.mjs');
  const project = useDir(t, 'cts-3d-');
  const glb = Buffer.from('glTF stand-in bytes, the same for both routes');
  const coded = 'media/3d/scene.glb';
  const generated = 'media/models/3d/out/photo.glb';
  for (const rel of [coded, generated]) {
    fs.mkdirSync(path.join(project, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(project, rel), glb);
  }
  const budgets = { maxBytes: 1024, maxTriangles: 100, maxTextureDimension: 2048, maxTextureBytes: 16777216 };
  const a = await inspectGlb({ project, asset: coded, budgets });
  const b = await inspectGlb({ project, asset: generated, budgets });
  assert.equal(b.source.path, generated);
  assert.deepEqual({ ...b, source: { ...b.source, path: coded } }, a, 'one inspector, one report shape; only the path differs');
  // The words that send it there: the stack's smoke output is a GLB, the reference and card name the reviewer, and the reviewer has an eval for it.
  const entry = readJson(STACK).entries.find(e => e.id === T);
  assert.match(entry.smoke.output, /^GLB/);
  const ref = fs.readFileSync(path.join(path.dirname(STACK), '..', '3d.md'), 'utf8');
  assert.match(ref, /goes to `3d-asset-review` exactly as a coded GLB does: the same `inspect-glb\.mjs` run, the same four budgets/);
  const evals = readJson(fileURLToPath(new URL('../../registry/skills/3d-asset-review/evals/evals.json', import.meta.url))).evals;
  assert.ok(evals.some(e => /trellis\.cpp/.test(e.prompt) && /exactly as a coded GLB/.test(e.expected_output)));
});
