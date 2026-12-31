// Plan 053 IMG-1: the shipped image stack (stable-diffusion.cpp, Z-Image Turbo, FLUX.2 klein 4B) on the machine classes of the
// acceptance, the image fit rule (files loaded together, the text encoder kept in system memory when the card is too small, Q4
// first on a processor), the four options, and the D20 and D22 to D24 refusals for image entries. Fixture sheets, fake deps,
// no network.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as specs from '../../registry/skills/system-specs/scripts/specs.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { CLASSES, LEAK, listing, makeDeps, ok, readJson, sheetPath, useDir, withoutListings, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const IMAGE = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/image.json', import.meta.url));
const CATALOG_DIR = fileURLToPath(new URL('../../registry/skills/external-skill-catalog/', import.meta.url));
const Z = 'image.a.z-image-turbo';
const K = 'image.a.flux2-klein-4b';
const MOSS = 'image.a.moss-image';
const QWEN = 'image.a.qwen-image-21';
const STACK_3D = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/3d.json', import.meta.url));
const MOSS_LABEL = 'Another model for images: MOSS Image, untested';
const QWEN_LABEL = 'Non-commercial alternative for images: Qwen-Image 2.1, untested';
const MFLUX_LABEL = 'Faster option on Apple silicon (heuristic)';
const HUB = '2.4.0';
const KANDINSKY_CAUTION = 'it invents detail it cannot know (in the pilot a small face came back as a different face), so use it to make pictures look sharp, not to recover what was really there; photos were not tested. It runs only through the maker\'s custom node, and its install runs pip in ComfyUI\'s Python, which can change packages other nodes use; the Skill does not run that install (see the helper card)';

// The shipped stack offers Kandinsky ImageSR as a candidate after its pilot (Plan 053, 2026-12-10). This copy overrides both the
// status (candidate, no hold reason) and minCudaGiB (to 8), so the mechanism cases test the version floor and the update step on
// 8 GB sheets; the shipped-stack cases at the end of the file do not use it.
function withKandinskyCandidate(stack) {
  const helper = stack.helpers.find(h => h.label === 'Kandinsky ImageSR 2.0 INT8 ConvRot');
  helper.status = 'candidate';
  delete helper.holdReason;
  // The shipped 12 GB floor is pinned by the two shipped-stack cases at the end of the file.
  helper.minCudaGiB = 8;
  return stack;
}
const candidateStackFile = dir => writeJson(dir, 'image-kandinsky-candidate.json', withKandinskyCandidate(readJson(IMAGE)));

async function run(t, sheet, need, extra = [], stackFile = IMAGE) {
  const { deps, calls } = makeDeps(useDir(t));
  const out = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', stackFile, '--need', need, '--json', ...extra], deps);
  assert.equal(out.code, 0, out.err);
  return { result: JSON.parse(out.out), calls, out: out.out };
}

const shape = result => result.options.map(o => o.letter + (o.recommended ? '*' : '') + (o.needsStep ? '(step)' : '')
  + (o.letter === 'A' ? '[' + o.picks.map(p => `${p.need}:${p.precision}@${p.device}:${p.verdict}`).join(' ') + ']' : ''));

// Worked by hand from the rule: need = sum of the files x 1.25 + 1 GiB; with offload the card holds the diffusion model x 1.25 + 1.
// Z-Image Turbo sets: q8_0 14.0, q6_k 10.4, q4_k 8.8 GiB; diffusion only 8.7, 7.1, 5.5. klein 4B sets: q8_0 11.4, q4_0 7.2; diffusion 6.0, 3.9.
const EXPECTED = {
  'cpu-only-16': { class: 'cpu-only', both: ['A*[image:q4_k@cpu:fits-slow image-edit:q4_0@cpu:fits-slow]', 'B(step)', 'C', 'D'] },
  'nvidia-8': { class: 'nvidia-8gb', both: ['A*[image:q6_k@cuda:fits-offload image-edit:q4_0@cuda:fits]', 'B(step)', 'C', 'D'] },
  'nvidia-24': { class: 'nvidia-24gb', both: ['A*[image:q8_0@cuda:fits image-edit:q8_0@cuda:fits]', 'B(step)', 'C', 'D'] },
  'nvidia-4': { class: 'nvidia-4gb', both: ['A*[image:q4_k@cpu:fits-slow image-edit:q4_0@cuda:fits-offload]', 'B(step)', 'C', 'D'] },
  'apple-silicon-16': { class: 'apple-silicon', both: ['A*[image:q4_k@metal:fits image-edit:q4_0@metal:fits]', 'B(step)', 'C', 'D'] },
  'amd-8': { class: 'amd', both: ['A*[image:q6_k@vulkan:fits-offload image-edit:q4_0@vulkan:fits]', 'B(step)', 'C', 'D'] },
};

for (const [sheet, want] of Object.entries(EXPECTED)) {
  test(`shipped image stack on ${sheet}: the expected option list, A to D in order, unverified, no network`, async t => {
    const { result, calls, out } = await run(t, sheet, 'image,image-edit');
    assert.equal(result.machineClass, want.class);
    assert.deepEqual(shape(result), want.both);
    assert.equal(result.options.filter(o => o.recommended).length, 1);
    const a = result.options[0];
    assert.equal(a.verified, false, 'no pilot has run (O9)');
    assert.match(a.description, new RegExp(`unverified on ${want.class}`));
    assert.match(a.description, /assuming a 100 Mbit\/s connection/);
    assert.deepEqual(result.askUser.options.map(o => o.label[0]), ['A', 'B', 'C', 'D']);
    assert.equal(result.askUser.question, 'How should the images for this project be made?');
    assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
    assert.doesNotMatch(out, /[A-Za-z]:\\\\|\/home\/|\/Users\//);
  });
}

test('shipped image stack: an Intel Mac has no stable-diffusion.cpp build, so option A is one not-suitable line', async t => {
  const { result } = await run(t, 'intel-mac-16', 'image');
  const a = result.options[0];
  assert.equal(a.available, false);
  assert.match(a.description, /^Not suitable on this computer: .*no runtime build/);
  assert.deepEqual(result.options.map(o => o.letter), ['A', 'B', 'C', 'D']);
});

test('shipped image stack: the offload pick says so in plain words and keeps the encoder out of the card memory', async t => {
  const { result } = await run(t, 'nvidia-8', 'image');
  const a = result.options[0];
  assert.match(a.description, /^Open models make images with Z-Image Turbo on the graphics card with the text encoder in system memory;/);
  assert.equal(a.picks[0].needGiB, 7.13);
  assert.equal(a.picks[0].availableGiB, 8);
  const cpu = await run(t, 'cpu-only-16', 'image,image-edit');
  assert.match(cpu.result.options[0].description, /images with Z-Image Turbo running slowly on the processor, image edits with FLUX\.2 klein 4B running slowly on the processor/);
});

test('shipped image stack: setup counts both sets, the runtime build and the CUDA companion, and above 20 GB asks its own go-ahead', async t => {
  const stack = readJson(IMAGE);
  const { result } = await run(t, 'nvidia-24', 'image,image-edit');
  const bytes = id => stack.entries.flatMap(e => e.packages ?? []).find(p => p.id === id).files.reduce((s, f) => s + f.bytes, 0);
  const cuda = stack.runtimes[0].builds.find(b => b.backend === 'cuda');
  const total = bytes('z_image_turbo_q8_0') + bytes('flux2_klein_4b_q8_0') + cuda.bytes + cuda.companion.bytes;
  assert.equal(result.options[0].setup.downloadBytes, total);
  assert.ok(total > 20e9, 'both Q8 sets and the CUDA build pass 20 GB');
  assert.equal(result.options[0].setup.largeDownload, true);
  assert.match(result.options[0].description, /this is a large download and needs its own go-ahead/);
});

test('shipped image stack: option C points at the illustration entries of the catalog and shows their licence as the catalog states it', async t => {
  const { result } = await run(t, 'nvidia-8', 'image');
  const c = result.options.find(o => o.letter === 'C');
  const sources = readJson(CATALOG_DIR + 'sources.json').sources;
  const styles = c.catalog.filter(x => x.entry === 'image.c.illustration-styles');
  const shaders = c.catalog.filter(x => x.entry === 'image.c.shader-art');
  assert.deepEqual([styles.length, shaders.length, c.catalog.length], [14, 2, 16]);
  const line = `MIT · ${sources['mengto-skills'].repo}@${sources['mengto-skills'].commit.slice(0, 7)}`;
  assert.ok(styles.every(x => x.licenceLine.endsWith(line)), 'each entry line ends with the source licence and pin');
  assert.ok(c.description.includes('images with 14 illustration styles from the catalog'), c.description);
  assert.ok(c.description.includes(`(licence: ${line})`), c.description);
  assert.ok(c.description.includes('images with 2 shader sources from the catalog'), c.description);
  for (const id of ['glsl-studies', 'shader-skills']) assert.ok(c.description.includes(`MIT · ${sources[id].repo}@${sources[id].commit.slice(0, 7)}`), c.description);
  assert.match(c.description, /never a photograph/);
  const stack = readJson(IMAGE);
  const ce = stack.entries.find(e => e.option === 'C');
  assert.deepEqual(Object.keys(ce).sort(), ['catalog', 'id', 'label', 'option', 'tasks']);
  const catalog = readJson(CATALOG_DIR + 'entries/image.json').entries;
  for (const id of ce.catalog.entries) assert.ok(catalog.some(x => x.id === id && x.visible === true), id);
});

test('shipped image stack: an image edit is not covered by option C or D, and that is said in plain words', async t => {
  const { result } = await run(t, 'nvidia-8', 'image-edit');
  assert.deepEqual(result.options.map(o => o.letter), ['A', 'B', 'D']);
  assert.ok(result.notes.includes('no external Skill covers image edits'), result.notes.join('\n'));
  assert.match(result.options.find(o => o.letter === 'D').description, /^The bundled helpers do not cover image edits;/);
});

// A plan step id, a decision id or a plan or ADR number; SHA-256 and GPL-3.0 are not step ids.
const STEP_ID = /\b(?!SHA-)[A-Z]{2,5}-\d+\b(?!\.\d)|\b[OD]\d{1,2}\b|\bPlan \d+|\bADR \d+/;
const NEED_ID = /(?<![\w/.-])(?:image-edit)(?![\w/.-])/;
// The lookup prints the background-removal line first and the upscaling line second. The version-floor cases below look at the
// upscaling line only: below ComfyUI 0.48.0 the background-removal line carries its own update step.
const lineOf = (out, title) => out.split('\n').find(l => l.startsWith(`${title}:`)) ?? '';
const upscalingOf = out => out.split('\n').filter(l => /^(Upscaling|No upscaler)/.test(l)).join('\n');

test('shipped image stack: no printed card, note or ask-user field names a plan step or a raw need id, on every machine class', async t => {
  for (const sheet of [...CLASSES, 'intel-mac-16', 'unknown-memory']) {
    for (const need of ['image', 'image-edit', 'image,image-edit']) {
      for (const extra of [[], ['--use', 'personal', '--connected', 'image-gen']]) {
        const { deps } = makeDeps(useDir(t));
        const text = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', IMAGE, '--need', need, ...extra], deps);
        assert.equal(text.code, 0, text.err);
        assert.doesNotMatch(text.out, STEP_ID, `${sheet} ${need} (text)`);
        const { result } = await run(t, sheet, need, extra);
        const said = [...result.notes, ...result.options.flatMap(o => [o.label, o.description, ...o.notes, o.needsStep ?? '']),
          ...(result.askUser ? [result.askUser.question, ...result.askUser.options.flatMap(o => [o.label, o.description])] : [])].join('\n');
        assert.doesNotMatch(said, STEP_ID, `${sheet} ${need}`);
        assert.doesNotMatch(said, NEED_ID, `${sheet} ${need}: needs in plain words`);
        assert.doesNotMatch(said, /\)\s*\(/, `${sheet} ${need}: no doubled bracket`);
      }
    }
  }
});

// ------------------------------------------------------------------------------------------------ the stack itself

test('shipped image stack: passes validation, pins every file by a 40-character revision and SHA-256, and from an allowed source', () => {
  const stack = readJson(IMAGE);
  assert.deepEqual(lib.validateStack(stack), []);
  for (const e of stack.entries.filter(x => x.option === 'A')) {
    for (const p of e.packages) {
      if (e.runtime === 'stable-diffusion-cpp') {
        const expected = e.id === MOSS ? ['diffusion_model', 'llm', 'tokenizer', 'vae'] : ['diffusion_model', 'llm', 'vae'];
        assert.deepEqual(p.files.map(f => f.slot).sort(), expected, p.id);
      }
      for (const f of p.files) {
        assert.match(f.revision, /^[0-9a-f]{40}$/);
        assert.match(f.sha256, /^[0-9a-f]{64}$/);
        assert.ok(fetchStack.repoAllowed(f.repo, e, stack.modality), f.repo);
      }
    }
  }
  const moss = stack.entries.find(e => e.id === MOSS);
  const qwen = stack.entries.find(e => e.id === QWEN);
  for (const e of [moss, qwen]) {
    assert.equal(e.option, 'A');
    assert.equal(e.untested, true);
    assert.ok(lib.isText(e.fitNote), e.id);
    assert.ok(lib.isText(e.alternative), e.id);
    assert.ok(lib.isText(e.route), e.id);
  }
  assert.equal(moss.route, 'moss-image');
  assert.equal(qwen.route, 'qwen-image-21');
  assert.notEqual(moss.route, qwen.route);
  assert.equal(qwen.licence.commercial, 'no');
  assert.equal(qwen.licence.offerForCompany, true);
  assert.equal(stack.runtimes[0].tag, 'master-1117-0d71f96');
  assert.match(stack.runtimes[0].commit, /^[0-9a-f]{40}$/);
});

test('D26: no pickle file in any pinned image file, and the validation refuses one', () => {
  const stack = readJson(IMAGE);
  const paths = stack.entries.flatMap(e => e.packages ?? []).flatMap(p => p.files).map(f => f.path);
  assert.ok(paths.every(p => /\.(gguf|safetensors)$/.test(p) || /^tokenizer\/(tokenizer\.json|tokenizer_config\.json|chat_template\.jinja)$/.test(p)), paths.join());
  for (const bad of ['model.ckpt', 'weights.pt', 'x/RealESRGAN_x4plus.pth', 'pytorch_model.bin', 'a.pkl', 'b.pickle']) {
    const broken = readJson(IMAGE);
    broken.entries[0].packages[0].files[0].path = bad;
    assert.match(lib.validateStack(broken).join(), /D26: .* is a pickle file/, bad);
  }
});

test('the stack validation wants one diffusion model slot per package when an entry offloads', () => {
  const broken = readJson(IMAGE);
  broken.entries[0].packages[0].files[0].slot = 'llm';
  assert.match(lib.validateStack(broken).join(), /offload needs exactly one diffusion_model file/);
});

test('the image stack page is generated and current', async t => {
  const { deps } = makeDeps(path.dirname(IMAGE));
  const check = await triage.runCli(['page', 'image.json', '--check'], deps);
  assert.equal(check.code, 0, check.err);
  const page = fs.readFileSync(IMAGE.replace(/\.json$/, '.md'), 'utf8');
  assert.match(page, /stable-diffusion\.cpp/);
  assert.match(page, /\| diffusion_model \|/);
  assert.match(page, /catalog entries .* in external-skill-catalog entries\/image\.json/);
});

// ------------------------------------------------------------------------------------------------ licences and the refusals

test('D22: an image model whose licence forbids company use is skipped for company work and offered for personal work', async t => {
  const dir = useDir(t);
  const stack = readJson(IMAGE);
  Object.assign(stack.entries.find(e => e.id === K).licence, { name: 'Example Non-Commercial Licence', spdx: null, commercial: 'no' });
  const file = writeJson(dir, 'nc.json', stack);
  const company = await run(t, 'nvidia-8', 'image-edit', [], file);
  assert.equal(company.result.options[0].available, false);
  assert.match(company.result.options[0].description, /licence does not allow company use/);
  const personal = await run(t, 'nvidia-8', 'image-edit', ['--use', 'personal'], file);
  assert.deepEqual(personal.result.options[0].picks.map(p => p.entry), [K]);
  assert.match(personal.result.options[0].description, /personal use only/);
});

const ACCEPT = (entry, licence = 'Apache License 2.0', on = '2026-11-30') => ({ entry, licence, on });
const RECORD = (over = {}) => ({ pick: 'A', answeredBy: 'user', licenceAccepted: [ACCEPT(Z), ACCEPT(K)], ...over });

function project(t, { record = RECORD(), stack = readJson(IMAGE), withRecord = true } = {}) {
  const cwd = useDir(t);
  const stackFile = writeJson(cwd, 'stack.json', withoutListings(stack));
  if (withRecord) writeJson(cwd, 'proj/media/project.json', { triage: { image: record } });
  else fs.mkdirSync(path.join(cwd, 'proj'));
  return { cwd, stackFile, stack };
}

/** Fakes of uvx, tar, unzip and the downloader for image files; nothing real runs. */
function fakes(stack, { gated = {}, corrupt = {} } = {}) {
  const store = new Map();
  const rows = new Map(stack.entries.filter(e => e.option === 'A').flatMap(e => e.packages).flatMap(p => p.files).map(f => [`${f.repo}/${f.path}`, f]));
  const builds = new Map(stack.runtimes.flatMap(r => r.builds.flatMap(b => b.companion ? [[b.asset, b], [b.companion.asset, b.companion]] : [[b.asset, b]])));
  const unpack = [];
  return {
    store, unpack,
    run: async (cmd, args, opts) => {
      assert.ok(Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0);
      if (cmd === 'tar' || cmd === 'unzip') { unpack.push([cmd, ...args]); return ok(); }
      assert.equal(cmd, 'uvx');
      const at = args.indexOf('hf');
      assert.deepEqual(args.slice(0, at), ['--from', `huggingface_hub==${HUB}`]);
      if (args[at + 1] === 'models') {
        const repo = args[at + 3];
        return ok(JSON.stringify({ id: repo, gated: Object.hasOwn(gated, repo) ? gated[repo] : false }));
      }
      const [repo, file] = [args[at + 2], args[at + 3]];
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
      store.set(dest, { bytes: builds.get(asset).bytes, sha256: builds.get(asset).sha256 });
    },
    hashFile: async f => {
      const found = store.get(f);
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
  const { deps, calls } = makeDeps(p.cwd, {
    run: f.run, download: f.download, hashFile: f.hashFile, rename, platform: options.platform ?? 'linux',
    listArchive: async () => ({ members: [{ name: 'bin/sd-cli', type: 'file' }] }), // stand-in archives; real listing: hardening cases
    resolve: cmd => `/fake/bin/${cmd}`, isFile: file => String(file).startsWith('/fake/bin/'),
  });
  const fetch = (extra = []) => fetchStack.runCli(['--stack', p.stackFile, '--project', 'proj', '--hub-version', HUB, ...extra], deps);
  return { ...p, f, deps, calls, fetch };
}

const downloads = calls => calls.run.filter(([cmd, args]) => cmd === 'uvx' && args.includes('download'));

async function refused(t, options, extra, pattern) {
  const s = setup(t, options);
  const before = listing(s.cwd);
  const res = await s.fetch(extra);
  assert.equal(res.code, 2, res.out + res.err);
  assert.match(res.err, pattern);
  assert.deepEqual(listing(s.cwd), before, 'a refusal writes nothing');
  assert.doesNotMatch(res.err + res.out, LEAK);
  assert.equal(downloads(s.calls).length + s.calls.download.length, 0);
  return { ...s, res };
}

// The shipped image stack has a routeOrder, so a fetch without --sheet stops at the no-sheet route gate: the same-model ComfyUI
// entry can be another way to run option A. A sheet copy with ComfyUI not found (the fetched entry fits on it) makes the
// stable-diffusion.cpp entry the default way, so the fetch reaches the check the case is about. It lives in its own folder, so
// the nothing-was-written listing checks stay about the project folder only.
const noComfySheet = t => {
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.comfyui = { status: 'not found', via: null, version: null };
  return writeJson(useDir(t), 'sheet-nocomfy.json', sheet);
};

test('D20 for image: no record, a timeout answer and a pick other than A are refused before anything runs', async t => {
  await refused(t, { project: { withRecord: false } }, ['--entry', Z], /no project record yet/);
  await refused(t, { project: { record: RECORD({ answeredBy: 'timeout' }) } }, ['--entry', Z], /timeout is not consent/);
  for (const pick of ['B', 'C', 'D']) await refused(t, { project: { record: RECORD({ pick }) } }, ['--entry', Z], /the recorded pick is not option A/);
});

test('D22 for image: a licence not accepted by name and date is refused', async t => {
  await refused(t, { project: { record: RECORD({ licenceAccepted: [ACCEPT(Z)] }) } }, ['--entry', K], /the licence of FLUX\.2 klein 4B/);
  await refused(t, { project: { record: RECORD({ licenceAccepted: [ACCEPT(Z, 'MIT')] }) } }, ['--entry', Z], /the licence of Z-Image Turbo .* has not been accepted/);
  await refused(t, { project: { record: RECORD({ licenceAccepted: [{ entry: Z, licence: 'Apache License 2.0' }] }) } }, ['--entry', Z], /the licence of Z-Image Turbo .* has not been accepted/);
});

test('D23 for image: a repository outside the maker and the allowed owners, or not pinned to a commit, is refused', async t => {
  const other = readJson(IMAGE);
  other.entries.find(e => e.id === Z).packages.forEach(p => { p.files[1].repo = 'someone-else/Qwen3-4B-Instruct-2507-GGUF'; });
  await refused(t, { project: { stack: other } }, ['--entry', Z, '--sheet', noComfySheet(t)], /the repository someone-else.Qwen3-4B-Instruct-2507-GGUF is not from the maker or an allowed source/);
  // The VAE file above cannot carry the branch mutation any more: the same-model ComfyUI entry pins the same path at another
  // revision, so a VAE at a branch would fail the stack's target-collision check at load. The Qwen3 encoder has no counterpart
  // there, so the branch refusal is shown on it instead.
  const branch = readJson(IMAGE);
  branch.entries.find(e => e.id === Z).packages.forEach(p => { p.files[1].revision = 'main'; });
  await refused(t, { project: { stack: branch } }, ['--entry', Z, '--sheet', noComfySheet(t)], /not pinned to a 40-character commit/);
});

test('D23 for image: a mirror found gated in the live check stops the download before any file of it is fetched', async t => {
  const s = setup(t, { fakes: { gated: { 'Comfy-Org/Z-Image-Turbo': 'auto' } } });
  const res = await s.fetch(['--entry', Z, '--sheet', noComfySheet(t)]);
  assert.notEqual(res.code, 0);
  assert.match(res.err, /gated/);
  assert.ok(!downloads(s.calls).some(([, args]) => args.includes('Comfy-Org/Z-Image-Turbo')), 'the gated mirror is never downloaded');
});

test('D23 for image: a file whose SHA-256 differs is not kept', async t => {
  const s = setup(t, { fakes: { corrupt: { 'split_files/vae/ae.safetensors': { sha256: '0'.repeat(64) } } } });
  const res = await s.fetch(['--entry', Z, '--sheet', noComfySheet(t)]);
  assert.equal(res.code, 3, res.out + res.err);
  assert.match(res.err, /ae\.safetensors/);
  assert.ok(!fs.existsSync(path.join(s.cwd, 'proj/media/models/image/split_files/vae/ae.safetensors')));
});

test('fetch for image: every file of the picked set verifies, and a Linux runtime zip is unpacked with unzip, a Windows one with tar', async t => {
  const s = setup(t);
  const res = await s.fetch(['--entry', `${Z},${K}`, '--sheet', sheetPath('cpu-only-16'), '--runtime']);
  assert.equal(res.code, 0, res.out + res.err);
  assert.equal(downloads(s.calls).length, 6, 'diffusion model, text encoder and VAE for each of the two entries');
  assert.deepEqual(s.f.unpack.map(u => u[0]), ['unzip']);
  assert.deepEqual(s.f.unpack[0].slice(1, 3), ['-q', '-o']);
  const w = setup(t, { platform: 'win32' });
  const res2 = await w.fetch(['--entry', K, '--sheet', sheetPath('nvidia-8'), '--runtime']);
  assert.equal(res2.code, 0, res2.out + res2.err);
  assert.deepEqual(w.f.unpack.map(u => u[0]), ['tar', 'tar'], 'the CUDA build and its runtime archive');
});

test('fetch for image: the dry run lists every file with its pinned revision and the runtime with its companion, and runs nothing', async t => {
  const s = setup(t);
  const res = await s.fetch(['--entry', K, '--sheet', sheetPath('nvidia-8'), '--runtime', '--dry-run']);
  assert.equal(res.code, 0, res.err);
  assert.match(res.out, /leejet\/FLUX\.2-klein-4B-GGUF@3b1f5a9dc3ab flux-2-klein-4b-Q4_0\.gguf/);
  assert.match(res.out, /runtime companion leejet\/stable-diffusion\.cpp master-1117-0d71f96: cudart-sd-bin-win-cu12-x64\.zip/);
  assert.equal(s.calls.run.length + s.calls.download.length, 0);
});

test('shipped image stack: option B says what goes to the provider for images, not for sound', async t => {
  const { result } = await run(t, 'nvidia-8', 'image');
  const b = result.options.find(o => o.letter === 'B');
  assert.match(b.description, /^The image-gen server for images and Comfy Cloud for images work on their own servers, so your prompt and any input image are sent to them and you pay them per use;/);
  assert.match(b.description, /the lead adds the image-gen server with your own provider key, about 5 minutes and a restart of the session/);
  assert.match(b.description, /the lead adds the Comfy Cloud server \(https:\/\/cloud\.comfy\.org\/mcp\) and you sign in with your Comfy account, then restart the session/);
  assert.doesNotMatch(b.description, /sound|audio/);
});

// ------------------------------------------------------------------------------------------------ the cross-host review's findings

test('review: a digest must be a 64-hex string, never an array or a number that only prints like one', () => {
  const s = readJson(IMAGE);
  s.entries[0].packages[0].files[0].sha256 = [s.entries[0].packages[0].files[0].sha256];
  assert.match(lib.validateStack(s).join(), /a file needs repo, revision, path, bytes and a sha256/);
  const r = readJson(IMAGE);
  r.runtimes[0].builds[0].sha256 = [r.runtimes[0].builds[0].sha256];
  assert.match(lib.validateStack(r).join(), /a build needs os, arch, backend, safe asset, bytes and sha256/);
});

test('review: a runtime asset that is not an archive, and a path segment Windows would rename, are refused by the validation', () => {
  const s = readJson(IMAGE);
  s.runtimes[0].builds[0].asset = 'weights.pth';
  assert.match(lib.validateStack(s).join(), /a runtime asset must be a \.zip, \.tar\.gz or \.tgz archive/);
  const w = readJson(IMAGE);
  w.entries[0].packages[0].files[0].path = 'model.pth. ';
  const errors = lib.validateStack(w).join();
  assert.match(errors, /a segment ending in a dot or a space/);
  assert.match(errors, /D26: .* is a pickle file/, 'the pickle suffix is seen through the trailing dot and space');
  assert.equal(lib.isPickle('dir/model.ckpt.'), true);
  assert.equal(lib.isPickle('z_image_turbo-Q4_K.gguf'), false);
});

test('review: a rung below Q4 is never fetched, by name or as the first package, with or without a sheet (D26)', async t => {
  const low = readJson(IMAGE);
  const z = low.entries.find(e => e.id === Z);
  z.packages[0].precision = 'q3_k';
  // Without --sheet the run stops at the route gate first: the same-model ComfyUI entry can be another way to run option A.
  const bare = setup(t, { project: { stack: low } });
  const before = listing(bare.cwd);
  const gate = await bare.fetch(['--entry', Z, '--dry-run']);
  assert.equal(gate.code, 2, gate.out + gate.err);
  assert.match(gate.err, /Z-Image Turbo \(text to image\) can be another way to run option A and needs --sheet to check which way this computer uses/);
  assert.deepEqual(listing(bare.cwd), before, 'a refusal writes nothing');
  // A sheet would move this run off the Q4 floor (the fitter skips a q3_k package and picks q6_k instead, and --package would
  // refuse it as a bad fit), so the Q4-floor refusals keep their exact wording through the recorded route, without a sheet.
  await refused(t, { project: { stack: low, record: RECORD({ route: 'stable-diffusion-cpp' }) } }, ['--entry', Z, '--dry-run'], /the package z_image_turbo_q8_0 is below the Q4 floor/);
  await refused(t, { project: { stack: low, record: RECORD({ route: 'stable-diffusion-cpp' }) } }, ['--entry', Z, '--package', 'z_image_turbo_q8_0', '--dry-run'], /below the Q4 floor/);
  assert.equal(lib.isAllowedPrecision(z, z.packages[1]), true);
});

test('review: without --sheet the Z-Image Turbo fetch is refused at the route gate, exit 2, and writes nothing', async t => {
  await refused(t, {}, ['--entry', Z], /Z-Image Turbo \(text to image\) can be another way to run option A and needs --sheet to check which way this computer uses/);
});

test('review: on a sheet where ComfyUI is found, the Z-Image Turbo fetch needs the recorded stable-diffusion-cpp route', async t => {
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.48.2' };
  const noRoute = setup(t, { project: { record: RECORD({ needs: ['image'] }) } });
  const noRouteRes = await noRoute.fetch(['--entry', Z, '--sheet', writeJson(noRoute.cwd, 'comfy.json', sheet), '--dry-run']);
  assert.equal(noRouteRes.code, 2, noRouteRes.out + noRouteRes.err);
  assert.match(noRouteRes.err, /Z-Image Turbo \(text to image\) is another way to run option A, and the user has not chosen it; ask the follow-up question after the pick and record the answer/);
  const withRoute = setup(t, { project: { record: RECORD({ route: 'stable-diffusion-cpp', needs: ['image'] }) } });
  const passed = await withRoute.fetch(['--entry', Z, '--sheet', writeJson(withRoute.cwd, 'comfy.json', sheet), '--dry-run']);
  assert.equal(passed.code, 0, passed.err);
  assert.match(passed.out, /^dry run, nothing was touched or run:/);
  assert.match(passed.out, /z_image_turbo-Q8_0.gguf/);
});

test('review: the maker is matched by its exact repository, not by its owner', () => {
  const stack = readJson(IMAGE);
  const z = stack.entries.find(e => e.id === Z);
  assert.equal(fetchStack.repoAllowed('Tongyi-MAI/Z-Image-Turbo', z, 'image'), true);
  assert.equal(fetchStack.repoAllowed('Tongyi-MAI/Some-Other-Repo', z, 'image'), false);
  assert.equal(fetchStack.repoAllowed('leejet/anything', z, 'image'), true, 'an allowed owner');
});

test('review: option D is not the mark for an image edit it cannot do while option B covers it after its step', async t => {
  const { result } = await run(t, 'intel-mac-16', 'image-edit');
  assert.equal(result.options[0].available, false);
  assert.deepEqual(result.options.filter(o => o.recommended).map(o => o.letter), ['B']);
});

test('review: an option C pointer names exactly one of entry or entries, and a pointer to another domain is not resolved', async t => {
  const both = readJson(IMAGE);
  both.entries.find(e => e.option === 'C').catalog.entry = 'mengto/illustration-flat';
  assert.match(lib.validateStack(both).join(), /option C needs a catalog pointer/);
  const empty = readJson(IMAGE);
  Object.assign(empty.entries.find(e => e.option === 'C').catalog, { entry: 'mengto/illustration-flat', entries: [] });
  assert.match(lib.validateStack(empty).join(), /option C needs a catalog pointer/);
  const dir = useDir(t);
  const other = readJson(IMAGE);
  for (const e of other.entries.filter(x => x.option === 'C')) e.catalog.domain = 'video';
  const { result } = await run(t, 'nvidia-8', 'image', [], writeJson(dir, 'other.json', other));
  assert.deepEqual(result.options.map(o => o.letter), ['A', 'B', 'D']);
});

test('review: the offload recipe keeps the VAE on the processor too, as the fit counts it', () => {
  const text = fs.readFileSync(IMAGE.replace(/stacks[\/]image\.json$/, 'image.md'), 'utf8');
  assert.match(text, /--clip-on-cpu --vae-on-cpu --vae-tiling/);
  assert.ok(readJson(IMAGE).notes.some(n => n.includes('--clip-on-cpu --vae-on-cpu --vae-tiling')));
});

const MFLUX_Z = 'image.a.mflux-z-image-turbo';
const MFLUX_K = 'image.a.mflux-flux2-klein-4b';

test('32 GB Apple silicon sheet offers FLUX.2 klein 4B on mflux as a structured alternative and prints two ask-user blocks', async t => {
  const s32 = readJson(sheetPath('apple-silicon-32'));
  const s64 = readJson(sheetPath('apple-silicon-64'));
  assert.deepEqual([s32.fingerprint.hash, s64.fingerprint.hash], [specs.fingerprintHash(s32.fingerprint.parts), specs.fingerprintHash(s64.fingerprint.parts)]);
  assert.ok(specs.validateSheet(s32));
  assert.ok(specs.validateSheet(s64));

  const { result } = await run(t, 'apple-silicon-32', 'image,image-edit');
  const a = result.options[0];
  assert.deepEqual(a.picks.map(p => p.entry), [Z, K]);
  assert.equal(a.alternatives.length, 3);
  assert.deepEqual(a.alternatives.map(x => x.route), ['moss-image', 'qwen-image-21', 'mflux']);
  const mfluxAlt = a.alternatives.find(x => x.route === 'mflux');
  assert.equal(mfluxAlt.label, MFLUX_LABEL);
  assert.deepEqual(mfluxAlt.picks.map(p => [p.need, p.entry]), [['image', MFLUX_K], ['image-edit', MFLUX_K]]);
  assert.deepEqual(result.askRoute.options.map(o => o.label), ['Default', MOSS_LABEL, QWEN_LABEL, MFLUX_LABEL]);
  const routeSaid = [result.askRoute.question, ...result.askRoute.options.flatMap(o => [o.label, o.description])].join('\n');
  assert.doesNotMatch(routeSaid, STEP_ID);
  assert.doesNotMatch(routeSaid, /\b(?:bf16|f16|gguf|safetensors)\b|--[a-z]/i);

  const { deps } = makeDeps(useDir(t));
  const text = await triage.runCli(['options', '--sheet', sheetPath('apple-silicon-32'), '--stack', IMAGE, '--need', 'image,image-edit'], deps);
  assert.equal(text.code, 0, text.err);
  assert.equal((text.out.match(/```ask-user/g) ?? []).length, 2);
  assert.ok(text.out.includes(`Ask only after the user picks A, before the licence step. Record route: "moss-image" for ${MOSS_LABEL}, "qwen-image-21" for ${QWEN_LABEL}, "mflux" for ${MFLUX_LABEL}; Default records route: null, which replaces an earlier choice; a timeout is no answer.`));
  assert.doesNotMatch(text.out, STEP_ID);
});

test('64 GB Apple silicon sheet offers Z-Image Turbo for images and FLUX.2 klein 4B for edits on mflux', async t => {
  const { result } = await run(t, 'apple-silicon-64', 'image,image-edit');
  const a = result.options[0];
  assert.deepEqual(a.picks.map(p => p.entry), [Z, K]);
  assert.equal(a.alternatives.length, 3);
  assert.deepEqual(a.alternatives.map(x => x.route), ['moss-image', 'qwen-image-21', 'mflux']);
  const mfluxAlt = a.alternatives.find(x => x.route === 'mflux');
  assert.deepEqual(mfluxAlt.picks.map(p => [p.need, p.entry]), [['image', MFLUX_Z], ['image-edit', MFLUX_K]]);
  assert.deepEqual(result.askRoute.options.map(o => o.label), ['Default', MOSS_LABEL, QWEN_LABEL, MFLUX_LABEL]);
});

test('review: a route that covers only some needs says which needs stay with the default way', async t => {
  const stack = readJson(IMAGE);
  stack.entries = stack.entries.filter(e => e.id !== MFLUX_K);
  const { result } = await run(t, 'apple-silicon-64', 'image,image-edit', [], writeJson(useDir(t), 'mflux-z-only.json', stack));
  const mfluxAlt = result.options[0].alternatives.find(x => x.route === 'mflux');
  const mfluxOpt = result.askRoute.options.find(o => o.label === MFLUX_LABEL);
  assert.deepEqual(mfluxAlt.picks.map(p => [p.need, p.entry]), [['image', MFLUX_Z]]);
  assert.match(mfluxOpt.description, /Image edits stay with the default way\.$/);
  assert.doesNotMatch(result.askRoute.options[0].description, /default way/);
});

test('every other sheet keeps byte-identical options output to the stack without mflux and emits no mflux route', async t => {
  const sheetsDir = path.dirname(sheetPath('apple-silicon-16'));
  const otherSheets = fs.readdirSync(sheetsDir)
    .filter(f => f.endsWith('.json') && !['apple-silicon-32.json', 'apple-silicon-64.json'].includes(f))
    .map(f => f.slice(0, -5))
    .sort();
  const withoutMflux = readJson(IMAGE);
  withoutMflux.entries = withoutMflux.entries.filter(e => e.runtime !== 'mflux');
  const noMfluxFile = writeJson(useDir(t), 'no-mflux.json', withoutMflux);

  for (const sheet of otherSheets) {
    const withMflux = await run(t, sheet, 'image,image-edit');
    const noMflux = await run(t, sheet, 'image,image-edit', [], noMfluxFile);
    assert.equal(withMflux.out, noMflux.out, sheet);
    assert.deepEqual(withMflux.result, noMflux.result, sheet);
    assert.ok((withMflux.result.options[0].alternatives ?? []).every(x => x.route !== 'mflux'), sheet);
    const { deps } = makeDeps(useDir(t));
    const text = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', IMAGE, '--need', 'image,image-edit'], deps);
    const noMfluxText = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', noMfluxFile, '--need', 'image,image-edit'], deps);
    assert.equal(text.code, 0, text.err);
    assert.equal(text.out, noMfluxText.out, sheet);
    assert.doesNotMatch(text.out, /"mflux"/, sheet);
  }
});

test('fetch enforces route choice and Apple-only sheet checks for mflux and prints no internal id prefix in refusals', async t => {
  const mfluxRecord = (over = {}) => RECORD({
    licenceAccepted: [ACCEPT(Z), ACCEPT(K), ACCEPT(MFLUX_Z), ACCEPT(MFLUX_K)],
    ...over,
  });

  const rNoRoute = await refused(t, { project: { record: mfluxRecord() } }, ['--entry', MFLUX_K], /another way to run option A/);
  const rNoSheet = await refused(t, { project: { record: mfluxRecord({ route: 'mflux' }) } }, ['--entry', MFLUX_K], /runs only on Apple silicon/);

  const s32 = setup(t, { project: { record: mfluxRecord({ route: 'mflux' }) } });
  const dry = await s32.fetch(['--entry', MFLUX_K, '--sheet', sheetPath('apple-silicon-32'), '--dry-run']);
  assert.equal(dry.code, 0, dry.err);
  assert.match(dry.out, /7 file\(s\)/);
  assert.equal((dry.out.match(/^- image\.a\.mflux-flux2-klein-4b:/gm) ?? []).length, 7);
  assert.equal(s32.calls.run.length + s32.calls.download.length, 0);

  const rMem = await refused(t, { project: { record: mfluxRecord({ route: 'mflux' }) } }, ['--entry', MFLUX_Z, '--sheet', sheetPath('apple-silicon-32')], /Z-Image Turbo with mflux does not fit this computer \(memory\)/);
  const rBuild = await refused(t, { project: { record: mfluxRecord({ route: 'mflux' }) } }, ['--entry', MFLUX_K, '--sheet', sheetPath('nvidia-24')], /does not fit this computer \(no runtime build\)/);

  const rNoRecord = await refused(t, { project: { withRecord: false } }, ['--entry', Z], /no project record/);
  const rTimeout = await refused(t, { project: { record: RECORD({ answeredBy: 'timeout' }) } }, ['--entry', Z], /timeout is not consent/);
  const rLicence = await refused(t, { project: { record: RECORD({ licenceAccepted: [ACCEPT(Z)] }) } }, ['--entry', K], /has not been accepted/);

  for (const errText of [rNoRoute, rNoSheet, rMem, rBuild, rNoRecord, rTimeout, rLicence].map(x => x.res.err)) {
    assert.doesNotMatch(errText, /\b[DO]\d{1,2}:/, errText);
  }
});

test('a fixture-mlx alternative keeps default picks on Apple silicon and is absent on other classes', async t => {
  const stack = readJson(IMAGE);
  const alternative = structuredClone(stack.entries.find(e => e.id === Z));
  Object.assign(alternative, { id: 'image.a.fixture-mlx', label: 'mflux fit fixture', runtime: 'mflux', alternative: 'Faster option (heuristic)!' });
  stack.entries.unshift(alternative);
  const stackFile = writeJson(useDir(t), 'alternative.json', stack);
  for (const sheet of Object.keys(EXPECTED)) {
    const { result } = await run(t, sheet, 'image,image-edit', [], stackFile);
    const a = result.options[0];
    assert.deepEqual(a.picks.map(p => p.entry), [Z, K], sheet);
    if (sheet === 'apple-silicon-16') {
      assert.ok(a.description.includes('Faster option (heuristic)! Open models make images with mflux fit fixture'));
      assert.doesNotMatch(a.description, /!\./);
    } else assert.doesNotMatch(JSON.stringify(result), /mflux/);
  }
});

test('the faster alternative is not offered when no default option A entry fits', async t => {
  const stack = readJson(IMAGE);
  const alternative = structuredClone(stack.entries.find(e => e.id === Z));
  Object.assign(alternative, { id: 'image.a.fixture-mlx', label: 'mflux fit fixture', runtime: 'mflux', alternative: 'Faster option (heuristic)' });
  stack.entries = [alternative, ...stack.entries.filter(e => e.option !== 'A')];
  const { result } = await run(t, 'apple-silicon-16', 'image,image-edit', [], writeJson(useDir(t), 'alternative-without-default.json', stack));
  assert.ok(!result.options[0].description.includes('Faster option (heuristic)'));
});

test('the helper lookup keeps BiRefNet and requires ComfyUI or consent to show its install step', async t => {
  const dir = useDir(t);
  const { deps, calls } = makeDeps(dir);
  const stackFile = candidateStackFile(dir);
  const sheet = readJson(sheetPath('nvidia-8'));
  const check = async (extra, expected) => {
    const result = await triage.runCli(['helpers', stackFile, ...extra], deps);
    assert.equal(result.code, 0, result.err);
    assert.match(result.out, /Background removal: BiRefNet/);
    assert.match(result.out, expected);
    assert.doesNotMatch(result.out, STEP_ID);
    assert.doesNotMatch(result.out, /Real-ESRGAN|RMBG/);
    assert.doesNotMatch(result.out, STEP_ID);
    return result.out;
  };
  sheet.comfyui = { status: 'not found', via: null, version: null };
  const without = ['--sheet', writeJson(dir, 'without-comfy.json', sheet)];
  await check([], /No upscaler is offered/);
  await check(without, /SeedVR2 3B INT8 ConvRot.*stable-diffusion\.cpp/);
  const installedOffer = await check([...without, '--allow-comfyui-install'], /Install the current ComfyUI release from Comfy-Org\/ComfyUI \(GPL-3\.0\)\./);
  assert.match(installedOffer, /SeedVR2 3B INT8 ConvRot.*Kandinsky ImageSR 2\.0 INT8 ConvRot.*ComfyUI/);
  assert.doesNotMatch(installedOffer, /Install ComfyUI version|0\.46\.0|0\.47\.0/);
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.46.0' };
  const withComfy = ['--sheet', writeJson(dir, 'with-comfy.json', sheet)];
  const found = await check(withComfy, /Upscaling: SeedVR2 3B INT8.*ComfyUI/);
  assert.doesNotMatch(found, /Upscaling:[^.]*Kandinsky/);
  assert.match(found, /Step: update ComfyUI \(found version 0\.46\.0\) to also offer Kandinsky ImageSR 2\.0 INT8 ConvRot \(requires Comfy Kitchen version 0\.2\.42 or newer, ComfyUI version 0\.47\.0 or newer\)/);
  sheet.comfyui.version = '0.47.0';
  const meetsAll = await check(['--sheet', writeJson(dir, 'with-comfy-047.json', sheet)], /Upscaling: SeedVR2 3B INT8 ConvRot, Kandinsky ImageSR 2\.0 INT8 ConvRot with ComfyUI/);
  assert.doesNotMatch(upscalingOf(meetsAll), /stable-diffusion\.cpp|Install the current ComfyUI|update ComfyUI/);
  assert.doesNotMatch(meetsAll, /stable-diffusion\.cpp|Install the current ComfyUI/);
  assert.doesNotMatch(found, /stable-diffusion\.cpp/);
  assert.doesNotMatch(found, /Install the current ComfyUI/);
  sheet.comfyui.version = '0.27.0';
  const outdated = ['--sheet', writeJson(dir, 'outdated-comfy.json', sheet)];
  const outdatedOut = await check(outdated, /Step: update ComfyUI \(found version 0\.27\.0\)/);
  assert.match(outdatedOut, /SeedVR2 3B INT8 ConvRot \(built-in SeedVR2 requires ComfyUI version 0\.28\.0 or newer\)/);
  assert.match(outdatedOut, /Kandinsky ImageSR 2\.0 INT8 ConvRot \(requires Comfy Kitchen version 0\.2\.42 or newer, ComfyUI version 0\.47\.0 or newer\)/);
  const outdatedInstallOut = await check([...outdated, '--allow-comfyui-install'], /Step: update ComfyUI \(found version 0\.27\.0\)/);
  assert.doesNotMatch(outdatedInstallOut, /Install the current ComfyUI/);
  assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
});

test('stable-diffusion.cpp offers only fitting SeedVR2 variants when ComfyUI is absent, without changing image picks', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.comfyui = { status: 'not found', via: null, version: null };
  const result = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, 'nvidia-no-comfy.json', sheet)], deps);
  assert.equal(result.code, 0, result.err);
  assert.match(result.out, /Upscaling: SeedVR2 3B INT8 ConvRot \(CUDA build\) with stable-diffusion\.cpp/);
  assert.doesNotMatch(result.out, /7B Sharp|Real-ESRGAN/);

  const large = readJson(sheetPath('nvidia-24'));
  large.comfyui = { status: 'not found', via: null, version: null };
  const roomy = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, 'nvidia-24-no-comfy.json', large)], deps);
  assert.equal(roomy.code, 0, roomy.err);
  assert.match(roomy.out, /SeedVR2 3B INT8 ConvRot.*SeedVR2 7B Sharp INT8/);

  const { result: picks } = await run(t, 'nvidia-8', 'image,image-edit');
  assert.deepEqual(shape(picks), EXPECTED['nvidia-8'].both);
  const card = fs.readFileSync(IMAGE.replace(/stacks[\\/]image\.json$/, 'helpers.md'), 'utf8');
  assert.ok(card.includes('.\\bin\\Release\\sd-cli.exe -M dgl --script ..\\docs\\dgl\\seedvr2\\seedvr2-3b-image-upscale.dgl --check'));
  assert.ok(card.includes('./bin/sd-cli -M dgl --script ../docs/dgl/seedvr2/seedvr2-3b-image-upscale.dgl --check'));
  assert.match(card, /Nothing was run here/);
});

test('stable-diffusion.cpp never offers SeedVR2 on a CPU-only sheet, even with ample system memory', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheet = readJson(sheetPath('cpu-only-16'));
  sheet.memoryGiB = 64;
  sheet.freeMemoryGiB = 60;
  sheet.fingerprint.parts.memory = crypto.createHash('sha256').update('memory|64').digest('hex').slice(0, 8);
  sheet.fingerprint.hash = specs.fingerprintHash(sheet.fingerprint.parts);
  sheet.comfyui = { status: 'not found', via: null, version: null };
  assert.ok(specs.validateSheet(sheet), 'the modified fixture remains a valid system-specs sheet');
  const result = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, 'cpu-no-comfy.json', sheet)], deps);
  assert.equal(result.code, 0, result.err);
  assert.match(result.out, /Upscaling: not offered here: no matching supported graphics build and memory fit this computer/);
  assert.doesNotMatch(result.out, /Upscaling: SeedVR2 .*stable-diffusion\.cpp/);
});

test('stable-diffusion.cpp tries Vulkan when CUDA needs more disk, and names the selected build', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.freeDiskGiB = 5;
  sheet.comfyui = { status: 'not found', via: null, version: null };
  assert.ok(specs.validateSheet(sheet), 'the modified fixture remains a valid system-specs sheet');
  assert.equal(sheet.gpuBackends.cuda, 'present');
  assert.equal(sheet.gpuBackends.vulkan, 'present');
  assert.equal(sheet.gpus[0].vramGiB, 8);
  const result = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, 'nvidia-dual-backend.json', sheet)], deps);
  assert.equal(result.code, 0, result.err);
  assert.match(result.out, /Upscaling: SeedVR2 3B INT8 ConvRot \(Vulkan build\) with stable-diffusion\.cpp \(fit heuristic, unverified\)/);
});

test('the ComfyUI helper picks first, and unsupported Metal is explained while Real-ESRGAN stays held', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const stackFile = candidateStackFile(dir);
  for (const [fixture, expected, vramGiB] of [
    ['nvidia-4', /No upscaler is offered/],
    ['nvidia-8', /SeedVR2 3B INT8 ConvRot, Kandinsky ImageSR 2\.0 INT8 ConvRot/],
    ['nvidia-8', /SeedVR2 3B FP16, Kandinsky ImageSR 2\.0 INT8 ConvRot/, 10],
    ['nvidia-12', /SeedVR2 7B FP8, Kandinsky ImageSR 2\.0 INT8 ConvRot/],
    ['nvidia-24', /SeedVR2 7B FP16, Kandinsky ImageSR 2\.0 INT8 ConvRot/],
  ]) {
    const sheet = readJson(sheetPath(fixture));
    sheet.comfyui = { status: 'found', via: 'desktop app', version: null };
    if (vramGiB) sheet.gpus[0].vramGiB = vramGiB;
    const result = await triage.runCli(['helpers', stackFile, '--sheet', writeJson(dir, fixture + '.json', sheet)], deps);
    assert.equal(result.code, 0, result.err);
    if (fixture !== 'nvidia-4') {
      assert.match(result.out, /Step: update ComfyUI \(installed version could not be read\)/);
      assert.match(result.out, /built-in SeedVR2 requires ComfyUI version 0\.28\.0 or newer/);
      assert.match(result.out, /requires Comfy Kitchen version 0\.2\.42 or newer, ComfyUI version 0\.47\.0 or newer/);
    }
    sheet.comfyui = { status: 'found', via: 'folder', version: '0.47.0' };
    const known = await triage.runCli(['helpers', stackFile, '--sheet', writeJson(dir, fixture + '-047.json', sheet)], deps);
    assert.equal(known.code, 0, known.err);
    assert.match(known.out, expected);
    assert.doesNotMatch(upscalingOf(known.out), /update ComfyUI/);
    assert.doesNotMatch(known.out, /stable-diffusion\.cpp|Install the current ComfyUI/);
    assert.equal(result.code, 0, result.err);
    assert.match(result.out, expected);
    assert.doesNotMatch(result.out, STEP_ID);
  }
  const mac = readJson(sheetPath('apple-silicon-16'));
  mac.comfyui = { status: 'not found', via: null, version: null };
  const notMetal = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, 'mac-no-comfy.json', mac)], deps);
  assert.equal(notMetal.code, 0, notMetal.err);
  assert.match(notMetal.out, /not offered here.*Metal/i);
  assert.doesNotMatch(notMetal.out, /^Upscaling: SeedVR2/m);

  const page = triage.renderStackPage(readJson(IMAGE));
  assert.match(page, /Real-ESRGAN-ncnn-vulkan[^\n]*stable-diffusion\.cpp[^\n]*Held:[^\n]*SHA-256/);
  assert.match(page, /Kandinsky ImageSR 2\.0 INT8 ConvRot[^\n]*ComfyUI lane\. Floor: ComfyUI version 0\.47\.0 or newer\./);
  assert.doesNotMatch(page.split('\n').find(line => line.includes('Kandinsky ImageSR 2.0 INT8 ConvRot')), /Held:/);
  assert.match(page, /SeedVR2 7B FP16[^\n]*ComfyUI lane\. Floor: ComfyUI version 0\.28\.0 or newer\./);
  assert.match(page, /SeedVR2 3B INT8 ConvRot[^\n]*stable-diffusion\.cpp lane/);
  assert.match(page, /A found ComfyUI is used first \(with an update step when below a version floor or unreadable\); stable-diffusion\.cpp offers SeedVR2 only when ComfyUI is not found/);
});

test('helper status controls availability and an offered release needs every asset digest', async t => {
  const stack = readJson(IMAGE);
  const upscaler = {
    task: 'upscaling', lane: 'stable-diffusion-cpp', label: 'Fixture upscaler', status: 'held', holdReason: 'Missing release hashes',
    source: 'fixture/upscaler', revision: 'a'.repeat(40), readOn: '2026-12-01',
    files: [{ path: 'fixture.zip', bytes: 42 }],
  };
  stack.helpers = [upscaler];
  assert.deepEqual(lib.validateStack(stack), []);
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheetFile = writeJson(dir, 'nvidia-8.json', readJson(sheetPath('nvidia-8')));
  const stackFile = () => writeJson(useDir(t), 'helper.json', stack);
  assert.match((await triage.runCli(['helpers', stackFile()], deps)).out, /No upscaler is offered/);
  assert.match((await triage.runCli(['helpers', stackFile(), '--sheet', sheetFile], deps)).out, /Upscaling: not offered here/);
  upscaler.status = 'candidate';
  assert.match(lib.validateStack(stack).join(), /sha256/);
  upscaler.files[0].sha256 = 'a'.repeat(64);
  upscaler.revision = 'main';
  assert.match(lib.validateStack(stack).join(), /revision/);
  upscaler.revision = 'a'.repeat(40);
  assert.match((await triage.runCli(['helpers', stackFile(), '--sheet', sheetFile], deps)).out, /Upscaling: Fixture upscaler/);
});


test('stack validation checks ComfyUI floor format and reason when present', () => {
  const badFloor = readJson(IMAGE);
  badFloor.helpers.find(h => h.label === 'Kandinsky ImageSR 2.0 INT8 ConvRot').minComfyui = '0.47.0';
  assert.match(lib.validateStack(badFloor).join(), /minComfyui/);

  const missingReason = readJson(IMAGE);
  delete missingReason.helpers.find(h => h.label === 'Kandinsky ImageSR 2.0 INT8 ConvRot').minComfyuiReason;
  assert.match(lib.validateStack(missingReason).join(), /minComfyuiReason/);

  const reasonWithoutFloor = readJson(IMAGE);
  delete reasonWithoutFloor.helpers.find(h => h.label === 'Kandinsky ImageSR 2.0 INT8 ConvRot').minComfyui;
  assert.match(lib.validateStack(reasonWithoutFloor).join(), /minComfyuiReason/);

  const wrongLane = readJson(IMAGE);
  wrongLane.helpers.find(h => h.lane === 'stable-diffusion-cpp' && h.status === 'candidate').minComfyui = '>=0.28.0';
  assert.match(lib.validateStack(wrongLane).join(), /minComfyui/);
});

test('meetsVersionFloor rejects unreadable versions and compares components numerically', async t => {
  assert.equal(triage.meetsVersionFloor('1..0', '>=0.28.0'), false);
  assert.equal(triage.meetsVersionFloor('', '>=0.28.0'), false);
  assert.equal(triage.meetsVersionFloor('v0.47.0', '>=0.47.0'), false);
  assert.equal(triage.meetsVersionFloor('0.47.0-rc1', '>=0.47.0'), false);
  assert.equal(triage.meetsVersionFloor('0.9.0', '>=0.28.0'), false);
  assert.equal(triage.meetsVersionFloor('0.28.0', '>=0.28.0'), true);
  assert.equal(triage.meetsVersionFloor('0.100.0', '>=0.47.0'), true);

  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const stackFile = candidateStackFile(dir);
  const runVersion = async (name, version) => {
    const sheet = readJson(sheetPath('nvidia-8'));
    sheet.comfyui = { status: 'found', via: 'folder', version };
    const result = await triage.runCli(['helpers', stackFile, '--sheet', writeJson(dir, name, sheet)], deps);
    assert.equal(result.code, 0, result.err);
    return result.out;
  };

  const belowBoth = await runVersion('nvidia-090.json', '0.9.0');
  assert.match(belowBoth, /Step: update ComfyUI \(found version 0\.9\.0\): SeedVR2 3B INT8 ConvRot \(built-in SeedVR2 requires ComfyUI version 0\.28\.0 or newer\); Kandinsky ImageSR 2\.0 INT8 ConvRot \(requires Comfy Kitchen version 0\.2\.42 or newer, ComfyUI version 0\.47\.0 or newer\)/);

  const atSeedvr2Floor = await runVersion('nvidia-0280.json', '0.28.0');
  assert.match(atSeedvr2Floor, /Upscaling: SeedVR2 3B INT8 ConvRot with ComfyUI/);
  assert.match(atSeedvr2Floor, /Step: update ComfyUI \(found version 0\.28\.0\) to also offer Kandinsky ImageSR 2\.0 INT8 ConvRot/);

  const aboveAll = await runVersion('nvidia-01000.json', '0.100.0');
  assert.match(aboveAll, /Upscaling: SeedVR2 3B INT8 ConvRot, Kandinsky ImageSR 2\.0 INT8 ConvRot with ComfyUI/);
  assert.doesNotMatch(aboveAll, /update ComfyUI/);
});

test('apple silicon with found ComfyUI 0.46.0 offers SeedVR2 without a CUDA-only Kandinsky update step', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const stackFile = candidateStackFile(dir);
  const mac = readJson(sheetPath('apple-silicon-16'));
  mac.comfyui = { status: 'found', via: 'folder', version: '0.46.0' };
  const result = await triage.runCli(['helpers', stackFile, '--sheet', writeJson(dir, 'mac-046.json', mac)], deps);
  assert.equal(result.code, 0, result.err);
  assert.match(result.out, /Upscaling: SeedVR2 3B FP16 with ComfyUI/);
  assert.doesNotMatch(result.out, /Kandinsky/);
  assert.doesNotMatch(upscalingOf(result.out), /update ComfyUI/);
  assert.doesNotMatch(result.out, /Install the current ComfyUI/);
  assert.doesNotMatch(result.out, /stable-diffusion\.cpp/);
});

test('helper lane detects ComfyUI when recorded only in sheet.tools (with or without a readable version)', () => {
  const stack = withKandinskyCandidate(readJson(IMAGE));

  for (const omitField of [false, true]) {
    const sheet = readJson(sheetPath('nvidia-8'));
    if (omitField) delete sheet.comfyui;
    else sheet.comfyui = { status: 'not found', via: null, version: null };
    sheet.tools.push({ name: 'comfyui', status: 'present', version: '0.47.0' });
    const out = triage.renderHelperPicks(stack.helpers, sheet, false, stack.runtimes).join('\n');
    assert.match(out, /Upscaling: SeedVR2 3B INT8 ConvRot, Kandinsky ImageSR 2\.0 INT8 ConvRot with ComfyUI/);
    assert.doesNotMatch(upscalingOf(out), /Install the current ComfyUI release|update ComfyUI|stable-diffusion\.cpp/);
    assert.doesNotMatch(out, /Install the current ComfyUI release|stable-diffusion\.cpp/);
  }

  const unreadable = readJson(sheetPath('nvidia-8'));
  delete unreadable.comfyui;
  unreadable.tools.push({ name: 'ComfyUI', status: 'present', version: null });
  const blocked = triage.renderHelperPicks(stack.helpers, unreadable, false, stack.runtimes).join('\n');
  assert.match(blocked, /Step: update ComfyUI \(installed version could not be read\):/);
  assert.doesNotMatch(blocked, /Install the current ComfyUI release|stable-diffusion\.cpp/);
});

// ------------------------------------------------------------------------------------------------ MOSS Image and Qwen-Image 2.1

test('slot validation: tokenizer validates and an unknown slot name is refused', () => {
  const stack = readJson(IMAGE);
  assert.deepEqual(lib.validateStack(stack), []);
  const broken = readJson(IMAGE);
  broken.entries.find(e => e.id === MOSS).packages[0].files[2].slot = 'unknown_slot';
  assert.match(lib.validateStack(broken).join(), /entry image\.a\.moss-image: slot must be one of .*tokenizer/);
});

test('offerForCompany validation refuses non-true value "yes"', () => {
  const stack = readJson(IMAGE);
  stack.entries.find(e => e.id === QWEN).licence.offerForCompany = 'yes';
  assert.match(lib.validateStack(stack).join(), /entry image\.a\.qwen-image-21:.*offerForCompany.*must be true/);
});

test('offerForCompany validation refuses commercial: "yes" licence', () => {
  const stack = readJson(IMAGE);
  stack.entries.find(e => e.id === MOSS).licence.offerForCompany = true;
  assert.match(lib.validateStack(stack).join(), /entry image\.a\.moss-image:.*offerForCompany.*commercial.*"no"/);
});

test('offerForCompany validation refuses entry without static alternative', () => {
  const stack = readJson(IMAGE);
  delete stack.entries.find(e => e.id === QWEN).alternative;
  assert.match(lib.validateStack(stack).join(), /entry image\.a\.qwen-image-21:.*offerForCompany.*alternative/);
});

test('offerForCompany validation refuses licence without condition', () => {
  const stack = readJson(IMAGE);
  stack.entries.find(e => e.id === QWEN).licence.condition = null;
  assert.match(lib.validateStack(stack).join(), /entry image\.a\.qwen-image-21:.*offerForCompany.*condition/);
  stack.entries.find(e => e.id === QWEN).licence.condition = '';
  assert.match(lib.validateStack(stack).join(), /entry image\.a\.qwen-image-21:.*offerForCompany.*condition/);
});

test('offerForCompany validation refuses licence without https url', () => {
  const stack = readJson(IMAGE);
  stack.entries.find(e => e.id === QWEN).licence.url = 'http://huggingface.co/Qwen/Qwen-Image-2.1';
  assert.match(lib.validateStack(stack).join(), /entry image\.a\.qwen-image-21:.*offerForCompany.*https url/);
});

test('offerForCompany validation refuses Python-runtime entry', () => {
  const stack3d = readJson(STACK_3D);
  const triposg = stack3d.entries.find(e => e.id === '3d.a.triposg');
  triposg.alternative = 'Alternative 3D model';
  triposg.python.build.licence.condition = 'Non-commercial only.';
  triposg.python.build.licence.offerForCompany = true;
  const errors = lib.validateStack(stack3d);
  assert.match(errors.join(), /entry 3d\.a\.triposg:.*offerForCompany.*Python runtime/);
  assert.equal(errors.filter(e => /offerForCompany/.test(e)).length, 1);
});

const NC_HEADS_UP = 'non-commercial use only, which the licence defines as research or evaluation only; commercial use needs a separate licence from the maker';
const NC_SENTENCE = `${NC_HEADS_UP[0].toUpperCase()}${NC_HEADS_UP.slice(1)}.`;

test('MOSS and Qwen-Image 2.1 on nvidia-24: default stays Z-Image Turbo, both appear in askRoute with Qwen heads-up for company and personal work', async t => {
  for (const extra of [[], ['--use', 'personal']]) {
    const { result, out } = await run(t, 'nvidia-24', 'image', extra);
    const a = result.options[0];
    assert.deepEqual(a.picks.map(p => p.entry), [Z]);
    assert.deepEqual(a.alternatives.map(x => x.route), ['moss-image', 'qwen-image-21']);
    assert.deepEqual(result.askRoute.options.map(o => o.label), ['Default', MOSS_LABEL, QWEN_LABEL]);
    const qwenStart = a.description.indexOf(QWEN_LABEL);
    assert.ok(qwenStart !== -1, a.description);
    const qwenText = a.description.slice(qwenStart);
    assert.ok(qwenText.includes(NC_HEADS_UP), qwenText);
    assert.doesNotMatch(qwenText, /personal use only|licence does not allow company use/);
    assert.doesNotMatch(out, /personal use only|licence does not allow company use/);
  }
});

test('askRoute includes the full non-commercial heads-up sentence on the Qwen option for both company and personal work, and not on MOSS', async t => {
  for (const extra of [[], ['--use', 'personal']]) {
    const { result } = await run(t, 'nvidia-24', 'image', extra);
    const qwenOpt = result.askRoute.options.find(o => o.label === QWEN_LABEL);
    const mossOpt = result.askRoute.options.find(o => o.label === MOSS_LABEL);
    assert.ok(qwenOpt.description.includes(NC_SENTENCE), qwenOpt.description);
    assert.ok(!mossOpt.description.toLowerCase().includes('non-commercial') && !mossOpt.description.includes(NC_HEADS_UP), mossOpt.description);
  }
});

test('company use skips a commercial: "no" entry with offerForCompany when it has no static alternative', () => {
  const stack = readJson(IMAGE);
  const qwen = stack.entries.find(e => e.id === QWEN);
  delete qwen.alternative;
  stack.entries = [qwen, ...stack.entries.filter(e => e.id !== QWEN)];
  const result = triage.buildOptions({ sheet: readJson(sheetPath('nvidia-24')), stack, needs: ['image'], use: 'company' });
  const a = result.options.find(o => o.letter === 'A');
  assert.deepEqual(a.picks.map(p => p.entry), [Z]);
  assert.ok(a.notes.some(n => /Qwen-Image 2\.1.*licence does not allow company use/.test(n)), a.notes.join('\n'));
});

test('mixed route disk budget: on nvidia-24 with 20 GiB free, Z-Image Turbo + klein fit while Qwen and MOSS routes are skipped', async t => {
  const stack = readJson(IMAGE);
  const pkgDisk = (entryId, pkgId) => lib.packageBytes(stack.entries.find(e => e.id === entryId).packages.find(p => p.id === pkgId)) * 1.2;
  const cudaBytes = lib.buildBytes(stack.runtimes[0].builds.find(b => b.os === 'windows' && b.arch === 'x64' && b.backend === 'cuda'));
  assert.ok((pkgDisk(Z, 'z_image_turbo_q6_k') + pkgDisk(K, 'flux2_klein_4b_q8_0') + cudaBytes) / lib.GIB <= 20);
  assert.ok((pkgDisk(QWEN, 'qwen_image_21_q4_k') + pkgDisk(K, 'flux2_klein_4b_q8_0') + cudaBytes) / lib.GIB > 20);
  assert.ok((pkgDisk(QWEN, 'qwen_image_21_q8_0') + cudaBytes) / lib.GIB <= 20);
  assert.ok((pkgDisk(QWEN, 'qwen_image_21_q8_0') + pkgDisk(K, 'flux2_klein_4b_q4_0') + cudaBytes) / lib.GIB > 20);

  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.freeDiskGiB = 20;
  assert.ok(specs.validateSheet(sheet));
  const sheetFile = writeJson(useDir(t), 'nvidia-24-20g.json', sheet);
  const { deps } = makeDeps(useDir(t));
  const out = await triage.runCli(['options', '--sheet', sheetFile, '--stack', IMAGE, '--need', 'image,image-edit', '--json'], deps);
  assert.equal(out.code, 0, out.err);
  const result = JSON.parse(out.out);
  const a = result.options[0];
  assert.deepEqual(a.picks.map(p => [p.need, p.entry, p.precision]), [['image', Z, 'q6_k'], ['image-edit', K, 'q8_0']]);
  assert.equal(Object.hasOwn(a, 'alternatives'), false);
  assert.equal(Object.hasOwn(result, 'askRoute'), false);
  assert.ok(!a.description.includes(QWEN_LABEL) && !a.description.includes(MOSS_LABEL), a.description);

  const withoutAlts = readJson(IMAGE);
  withoutAlts.entries = withoutAlts.entries.filter(e => e.id !== MOSS && e.id !== QWEN && e.sameModelAs !== MOSS && e.sameModelAs !== QWEN);
  const withoutOut = await triage.runCli(['options', '--sheet', sheetFile, '--stack', writeJson(useDir(t), 'no-alts.json', withoutAlts), '--need', 'image,image-edit', '--json'], deps);
  assert.equal(withoutOut.code, 0, withoutOut.err);
  assert.deepEqual(a.picks, JSON.parse(withoutOut.out).options[0].picks);
});

test('mixed route disk budget: when combined fit succeeds at a lower rung, the alternate record and card use the lower rung', () => {
  const stack = readJson(IMAGE);
  const altEdit = structuredClone(stack.entries.find(e => e.id === K));
  Object.assign(altEdit, { id: 'image.a.alt-edit', label: 'Alt Edit (image edits)', tasks: ['image-edit'], alternative: 'Another editor', route: 'alt-edit' });
  stack.entries.push(altEdit);
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.freeDiskGiB = 20;
  const result = triage.buildOptions({ sheet, stack, needs: ['image', 'image-edit'] });
  const a = result.options[0];
  const alt = a.alternatives?.find(x => x.route === 'alt-edit');
  assert.ok(alt, 'expected alt-edit route when lower rung fits with kept default');
  assert.deepEqual(alt.picks.map(p => [p.need, p.entry, p.precision]), [['image-edit', 'image.a.alt-edit', 'q4_0']]);
  assert.ok(a.description.includes('Another editor'), a.description);
});

test('Qwen-Image 2.1 is never the default pick even after a pilot, and is not offered when no default entry fits', async t => {
  const dir = useDir(t);
  const stack = readJson(IMAGE);
  const qwen = stack.entries.find(e => e.id === QWEN);
  qwen.pilots = [{ machineClass: 'nvidia-24gb', on: '2026-12-04', evidence: 'pilot verified' }];
  delete qwen.untested;
  delete qwen.fitNote;
  assert.deepEqual(lib.validateStack(stack), []);
  const { result } = await run(t, 'nvidia-24', 'image', [], writeJson(dir, 'qwen-piloted.json', stack));
  const a = result.options[0];
  assert.deepEqual(a.picks.map(p => p.entry), [Z]);
  assert.ok(a.alternatives.some(x => x.route === 'qwen-image-21'));

  for (const id of [Z, K]) {
    const entry = stack.entries.find(e => e.id === id);
    entry.status = 'held';
    entry.holdReason = 'held for test';
  }
  assert.deepEqual(lib.validateStack(stack), []);
  const { result: noDefault } = await run(t, 'nvidia-24', 'image', [], writeJson(dir, 'qwen-no-default.json', stack));
  assert.deepEqual(noDefault.options[0].picks, []);
  assert.equal(noDefault.options[0].available, false);
  assert.equal(Object.hasOwn(noDefault, 'askRoute'), false);
  assert.equal(Object.hasOwn(noDefault.options[0], 'alternatives'), false);
});

test('untested MOSS and Qwen alternatives do not change the recommendation mark on nvidia-24', async t => {
  const dir = useDir(t);
  const stack = readJson(IMAGE);
  stack.entries = stack.entries.filter(e => e.id !== MOSS && e.id !== QWEN && e.sameModelAs !== MOSS && e.sameModelAs !== QWEN);
  const coded = await run(t, 'nvidia-24', 'image');
  assert.equal(coded.result.options.find(o => o.recommended).letter, 'C');
  const photo = ['--realism', 'yes'];
  const { result: full } = await run(t, 'nvidia-24', 'image', photo);
  const { result: without } = await run(t, 'nvidia-24', 'image', photo, writeJson(dir, 'without-new.json', stack));
  assert.deepEqual(full.options.filter(o => o.recommended).map(o => o.letter), ['A']);
  assert.deepEqual(full.options.filter(o => o.recommended).map(o => o.letter), without.options.filter(o => o.recommended).map(o => o.letter));
});

test('a commercial: "no" licence without offerForCompany is still skipped for company work alongside Qwen', async t => {
  const dir = useDir(t);
  const stack = readJson(IMAGE);
  Object.assign(stack.entries.find(e => e.id === K).licence, { name: 'Example Non-Commercial Licence', spdx: null, commercial: 'no' });
  const { result } = await run(t, 'nvidia-24', 'image,image-edit', [], writeJson(dir, 'mixed-nc.json', stack));
  const a = result.options[0];
  assert.deepEqual(a.picks.map(p => p.entry), [Z]);
  assert.match(a.notes.join('\n'), /FLUX\.2 klein 4B.*licence does not allow company use/);
  assert.ok(a.alternatives.some(x => x.route === 'qwen-image-21'));
});

test('fetch dry run enforces route and per-licence acceptance for Qwen-Image 2.1 and lists all files including MOSS tokenizer', async t => {
  const QWEN_LIC = 'Qwen Research License Agreement';
  const APACHE = 'Apache License 2.0';

  await refused(t, { project: { record: RECORD({ licenceAccepted: [ACCEPT(QWEN, QWEN_LIC), ACCEPT(QWEN, APACHE)] }) } }, ['--entry', QWEN], /another way to run option A/);
  await refused(t, { project: { record: RECORD({ route: 'qwen-image-21', licenceAccepted: [ACCEPT(QWEN, QWEN_LIC)] }) } }, ['--entry', QWEN], /the licence Apache License 2\.0 of Qwen-Image 2\.1 .* has not been accepted/);
  await refused(t, { project: { record: RECORD({ route: 'qwen-image-21', licenceAccepted: [ACCEPT(QWEN, APACHE)] }) } }, ['--entry', QWEN], /the licence Qwen Research License Agreement of Qwen-Image 2\.1 .* has not been accepted/);

  const qwenSetup = setup(t, { project: { record: RECORD({ route: 'qwen-image-21', licenceAccepted: [ACCEPT(QWEN, QWEN_LIC), ACCEPT(QWEN, APACHE)] }) } });
  const qwenDry = await qwenSetup.fetch(['--entry', QWEN, '--sheet', sheetPath('nvidia-24'), '--dry-run']);
  assert.equal(qwenDry.code, 0, qwenDry.err);
  assert.match(qwenDry.out, /3 file\(s\)/);
  assert.match(qwenDry.out, /qwen_image_2\.1-Q8_0\.gguf/);
  assert.match(qwenDry.out, /Qwen3VL-8B-Instruct-Q8_0\.gguf/);
  assert.match(qwenDry.out, /vae\/qwen_image_2\.1_vae_bf16\.safetensors/);
  assert.equal(qwenSetup.calls.run.length + qwenSetup.calls.download.length, 0);

  await refused(t, { project: { record: RECORD({ licenceAccepted: [ACCEPT(MOSS, APACHE)] }) } }, ['--entry', MOSS], /another way to run option A/);

  const mossSetup = setup(t, { project: { record: RECORD({ route: 'moss-image', licenceAccepted: [ACCEPT(MOSS, APACHE)] }) } });
  const mossDry = await mossSetup.fetch(['--entry', MOSS, '--sheet', sheetPath('nvidia-24'), '--dry-run']);
  assert.equal(mossDry.code, 0, mossDry.err);
  assert.match(mossDry.out, /4 file\(s\)/);
  assert.match(mossDry.out, /MOSS-Image-SFT-Q8_0\.gguf/);
  assert.match(mossDry.out, /Qwen3\.5-9B-Q8_0\.gguf/);
  assert.match(mossDry.out, /tokenizer\/tokenizer\.json/);
  assert.match(mossDry.out, /vae\/flux2-vae\.safetensors/);
  assert.equal(mossSetup.calls.run.length + mossSetup.calls.download.length, 0);
});

test('the image stack page shows Qwen offerForCompany sentence and MOSS tokenizer slot', async t => {
  const { deps } = makeDeps(path.dirname(IMAGE));
  const check = await triage.runCli(['page', 'image.json', '--check'], deps);
  assert.equal(check.code, 0, check.err);
  const page = fs.readFileSync(IMAGE.replace(/\.json$/, '.md'), 'utf8');
  assert.match(page, /Qwen Research License Agreement \(no SPDX id\), commercial use no, shown for company work too as an alternative with that heads-up; the user decides/);
  assert.match(page, /\| moss_image_sft_q8_0 \| q8_0 \| tokenizer \| OpenMOSS-Team\/MOSS-Image-SFT \| .* \| tokenizer\/tokenizer\.json \|/);
});

test('the shipped image stack offers Kandinsky ImageSR on ComfyUI 0.47.0 or newer and not below it', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheet = readJson(sheetPath('nvidia-12'));
  const helper = readJson(IMAGE).helpers.find(h => h.label === 'Kandinsky ImageSR 2.0 INT8 ConvRot');
  assert.equal(helper.status, 'candidate');
  assert.equal('holdReason' in helper, false);
  assert.equal(helper.minCudaGiB, 12);

  sheet.comfyui = { status: 'found', via: 'folder', version: '0.47.0' };
  const found = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, 'offered-found.json', sheet)], deps);
  assert.equal(found.code, 0, found.err);
  assert.match(found.out, /Upscaling: SeedVR2 7B FP8, Kandinsky ImageSR 2\.0 INT8 ConvRot with ComfyUI/);
  assert.doesNotMatch(upscalingOf(found.out), /update ComfyUI/);
  assert.doesNotMatch(found.out, /stable-diffusion\.cpp|Install the current ComfyUI/);
  assert.equal(helper.caution, KANDINSKY_CAUTION);
  assert.match(found.out, /Caution for Kandinsky ImageSR 2\.0 INT8 ConvRot: it invents detail it cannot know \(in the pilot a small face came back as a different face\), so use it to make pictures look sharp, not to recover what was really there; photos were not tested\. It runs only through the maker's custom node, and its install runs pip in ComfyUI's Python, which can change packages other nodes use; the Skill does not run that install \(see the helper card\)\. See the helper card for use\./);
  assert.ok(found.out.includes("runs only through the maker's custom node"));
  assert.ok(found.out.includes('the Skill does not run that install'));

  sheet.comfyui = { status: 'found', via: 'folder', version: '0.100.0' };
  const newer = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, 'offered-newer.json', sheet)], deps);
  assert.equal(newer.code, 0, newer.err);
  assert.match(newer.out, /Upscaling: SeedVR2 7B FP8, Kandinsky ImageSR 2\.0 INT8 ConvRot with ComfyUI/);
  assert.doesNotMatch(newer.out, /update ComfyUI/);

  sheet.comfyui = { status: 'not found', via: null, version: null };
  const install = await triage.runCli(['helpers', IMAGE, '--allow-comfyui-install', '--sheet', writeJson(dir, 'offered-install.json', sheet)], deps);
  assert.equal(install.code, 0, install.err);
  assert.match(install.out, /SeedVR2 7B FP8, Kandinsky ImageSR 2\.0 INT8 ConvRot with ComfyUI/);

  // Below the floor the helper is not offered and the update step names it. An unreadable version still lists the helper,
  // and the update step names it as well (the same rule the candidate-copy cases above pin).
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.46.0' };
  const old = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, 'offered-old.json', sheet)], deps);
  assert.equal(old.code, 0, old.err);
  assert.match(old.out, /Upscaling: SeedVR2 7B FP8 with ComfyUI/);
  assert.doesNotMatch(old.out, /Upscaling:[^.]*Kandinsky/);
  assert.match(old.out, /Caution for Kandinsky ImageSR 2\.0 INT8 ConvRot: it invents detail/);
  assert.match(old.out, /Step: update ComfyUI \(found version 0\.46\.0\) to also offer Kandinsky ImageSR 2\.0 INT8 ConvRot \(requires Comfy Kitchen version 0\.2\.42 or newer, ComfyUI version 0\.47\.0 or newer\)/);

  sheet.comfyui = { status: 'found', via: 'folder', version: null };
  const unreadable = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, 'offered-unreadable.json', sheet)], deps);
  assert.equal(unreadable.code, 0, unreadable.err);
  assert.match(unreadable.out, /Upscaling:[^\n]*Kandinsky ImageSR 2\.0 INT8 ConvRot/);
  assert.match(unreadable.out, /Step: update ComfyUI \(installed version could not be read\):[^\n]*Kandinsky ImageSR 2\.0 INT8 ConvRot \(requires Comfy Kitchen version 0\.2\.42 or newer, ComfyUI version 0\.47\.0 or newer\)/);

  const page = triage.renderStackPage(readJson(IMAGE));
  const line = page.split('\n').find(l => l.includes('Kandinsky ImageSR 2.0 INT8 ConvRot'));
  assert.match(line, /ComfyUI lane\. Floor: ComfyUI version 0\.47\.0 or newer\. Caution: it invents detail it cannot know/);
  assert.doesNotMatch(line, /Held:/);
});

test('the shipped image stack does not offer Kandinsky ImageSR below its 12 GB floor, even at ComfyUI 0.47.0', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  // The floor is the maintainer's ruling of 2026-12-10, not a measurement on a 12 GB card.
  assert.equal(readJson(IMAGE).helpers.find(h => h.label === 'Kandinsky ImageSR 2.0 INT8 ConvRot').minCudaGiB, 12);
  const base = readJson(sheetPath('nvidia-8'));
  const eleven = structuredClone(base);
  eleven.gpus[0].vramGiB = 11;
  for (const [name, sheet] of [['nvidia-8', base], ['eleven-gb', eleven]]) {
    sheet.comfyui = { status: 'found', via: 'folder', version: '0.47.0' };
    const res = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, `floor-${name}.json`, sheet)], deps);
    assert.equal(res.code, 0, res.err);
    assert.doesNotMatch(res.out, /Kandinsky/, name);
    assert.doesNotMatch(res.out, /invents detail/, name);
    assert.match(res.out, /Upscaling: SeedVR2/, name);
  }
  // The install path on the 8 GiB sheet does not list Kandinsky either.
  const installBase = structuredClone(base);
  installBase.comfyui = { status: 'not found', via: null, version: null };
  const install8 = await triage.runCli(['helpers', IMAGE, '--allow-comfyui-install', '--sheet', writeJson(dir, 'floor-install-nvidia-8.json', installBase)], deps);
  assert.equal(install8.code, 0, install8.err);
  assert.match(install8.out, /Upscaling: SeedVR2/);
  assert.doesNotMatch(install8.out, /Kandinsky|invents detail/);
  const twelve = readJson(sheetPath('nvidia-12'));
  twelve.comfyui = { status: 'found', via: 'folder', version: '0.47.0' };
  const res12 = await triage.runCli(['helpers', IMAGE, '--sheet', writeJson(dir, 'floor-nvidia-12.json', twelve)], deps);
  assert.match(res12.out, /Upscaling:[^\n]*Kandinsky ImageSR 2\.0 INT8 ConvRot/);
});

// ------------------------------------------------------------------------------------------------ BiRefNet v2 and v1 in the ComfyUI lane (Plan 053)

const BIR_V2 = 'image.helper.birefnet-v2-dis5k';
const BIR_LITE = 'image.helper.birefnet-v2-lite-dis5k';
const BIR_HRSOD = 'image.helper.birefnet-v2-hrsod';
const BIR_COD = 'image.helper.birefnet-v2-cod';
const BIR_V1 = 'image.helper.birefnet-v1';
const DINOV3 = 'DINOv3 License';
const DINOV3_URL = 'https://ai.meta.com/resources/models-and-libraries/dinov3-license/';
const BIR_READY = 'Background removal: BiRefNet v2 general (dis5k) with ComfyUI (fit heuristic, unverified); BiRefNet v1 for everyday cut-outs and soft edges such as hair. For large photos use the HRSOD file at resolution 2048 or more, for camouflaged subjects the COD file.';
const LAMEBG = 'Background removal: BiRefNet. See the helper card for use.';

function birSheet(dir, name, { fixture = 'nvidia-8', comfy = { status: 'found', via: 'folder', version: '0.48.0' }, vramGiB } = {}) {
  const sheet = readJson(sheetPath(fixture));
  sheet.comfyui = comfy;
  if (vramGiB !== undefined) sheet.gpus[0].vramGiB = vramGiB;
  return writeJson(dir, `${name}.json`, sheet);
}

// A sheet with a card too small for the sheet validator (1.6 GiB) is handed straight to the renderer.
function birRender(vramGiB, comfyVersion, record = null) {
  const stack = readJson(IMAGE);
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.comfyui = { status: 'found', via: 'folder', version: comfyVersion };
  sheet.gpus[0].vramGiB = vramGiB;
  return triage.renderHelperPicks(stack.helpers, sheet, false, stack.runtimes, record).find(l => l.startsWith('Background removal:'));
}

function birProject(dir, accepted, name = 'proj') {
  writeJson(dir, `${name}/media/project.json`, { triage: { image: { pick: 'A', answeredBy: 'user', ...(accepted === undefined ? {} : { licenceAccepted: accepted }) } } });
  return name;
}

async function birLookup(deps, sheetFile, extra = [], stack = IMAGE) {
  const res = await triage.runCli(['helpers', stack, '--sheet', sheetFile, ...extra], deps);
  assert.equal(res.code, 0, res.err);
  return res.out;
}

const birHelper = (stack, id) => stack.helpers.find(h => h.id === id);
const fixtureBg = (extra = {}) => ({
  task: 'background-removal', label: 'Fixture background remover', lane: 'comfyui', minComfyui: '>=0.48.0', minComfyuiReason: 'fixture floor',
  status: 'candidate', source: 'fixture/bg', revision: 'a'.repeat(40), readOn: '2026-12-11',
  files: [{ path: 'background_removal/f.safetensors', bytes: 600000000, sha256: 'b'.repeat(64) }], ...extra,
});

test('BiRefNet: validation accepts a ComfyUI background-removal helper and still refuses other lanes', () => {
  const stack = readJson(IMAGE);
  stack.helpers = [fixtureBg()];
  assert.deepEqual(lib.validateStack(stack), []);
  stack.helpers = [fixtureBg({ lane: 'stable-diffusion-cpp', minComfyui: undefined, minComfyuiReason: undefined })];
  assert.match(lib.validateStack(stack).join(), /Fixture background remover: invalid lane/);
  stack.helpers = [fixtureBg({ lane: 'vulkan' })];
  assert.match(lib.validateStack(stack).join(), /invalid lane/);
  stack.helpers = [{ ...fixtureBg(), task: 'upscaling', lane: 'stable-diffusion-cpp', minComfyui: undefined, minComfyuiReason: undefined }];
  assert.deepEqual(lib.validateStack(stack), []);
});

test('BiRefNet: the helper licence, id and workflow objects are validated', () => {
  const licence = { name: DINOV3, url: DINOV3_URL, commercial: 'yes', condition: 'fixture condition', forbids: 'fixture uses', needsAcceptance: true };
  const workflow = {
    repo: 'Comfy-Org/workflow_templates', revision: 'c'.repeat(40), templates: ['templates/x.json'], sha256: 'd'.repeat(64), licence: 'MIT',
    customNodes: [], source: 'https://docs.comfy.org/tutorials/utility/x', readOn: '2026-12-11',
  };
  const errors = helper => { const s = readJson(IMAGE); s.helpers = Array.isArray(helper) ? helper : [helper]; return lib.validateStack(s).join(); };
  assert.equal(errors(fixtureBg({ id: 'image.helper.fixture', licence, workflow })), '');
  assert.match(errors(fixtureBg({ licence })), /needsAcceptance needs a safe id/);
  assert.match(errors(fixtureBg({ id: 'image.helper.fixture', licence: { ...licence, needsAcceptance: 'yes' } })), /needsAcceptance must be true/);
  assert.match(errors(fixtureBg({ id: 'image.helper.fixture', licence: { ...licence, forbids: undefined } })), /needs a forbids text/);
  assert.match(errors(fixtureBg({ id: 'bad id/x' })), /id must be a safe id/);
  assert.match(errors([fixtureBg({ id: 'image.helper.same' }), fixtureBg({ id: 'image.helper.same', label: 'Other' })]), /id image\.helper\.same is used twice/);
  for (const [bad, pattern] of [
    [{ name: '' }, /licence needs a name/], [{ commercial: 'maybe' }, /commercial must be yes, no, conditional or unclear/],
    [{ url: 'http://x.example/l' }, /licence needs an https url/], [{ condition: '' }, /licence needs a condition/],
  ]) assert.match(errors(fixtureBg({ id: 'image.helper.fixture', licence: { ...licence, ...bad } })), pattern);
  for (const [bad, pattern] of [
    [{ revision: 'main' }, /workflow/], [{ templates: [] }, /workflow/], [{ templates: ['templates/x.txt'] }, /workflow/],
    [{ customNodes: [{ name: 'n' }] }, /workflow/], [{ sha256: 'zz' }, /workflow/], [{ licence: '' }, /workflow/],
    [{ source: 'http://docs.example/x' }, /workflow/], [{ readOn: '2026-13-40' }, /workflow/], [{ repo: 'not a repo' }, /workflow/],
  ]) assert.match(errors(fixtureBg({ id: 'image.helper.fixture', workflow: { ...workflow, ...bad } })), pattern, JSON.stringify(bad));
  // Upscaling does not accept a workflow pin.
  assert.match(errors({ ...fixtureBg({ workflow }), task: 'upscaling' }), /workflow/);
});

test('BiRefNet: the shipped stack lists the five candidates, in order, pinned to the owners\' listings', () => {
  const stack = readJson(IMAGE);
  assert.deepEqual(lib.validateStack(stack), []);
  // The prompt-driven WeVisOne-VL and alternative helpers (RMBG-3.0) are background-removal helpers too, but not picks of the plain task; they have cases of their own.
  const bg = stack.helpers.filter(h => h.task === 'background-removal' && !h.promptNote && !h.alternative);
  assert.equal(bg[0].label, 'BiRefNet');
  assert.equal(bg[0].lane, undefined, 'the laneless BiRefNet stays first and unchanged');
  assert.equal(bg[0].source, 'ZhengPeng7/BiRefNet');
  assert.deepEqual(bg.slice(1).map(h => h.id), [BIR_V2, BIR_LITE, BIR_HRSOD, BIR_COD, BIR_V1]);
  assert.deepEqual(bg.slice(1).map(h => h.label), [
    'BiRefNet v2 general (dis5k)', 'BiRefNet v2 light (lite_dis5k)', 'BiRefNet v2 large photos (hrsod)', 'BiRefNet v2 camouflaged subjects (cod)', 'BiRefNet v1',
  ]);
  const V2_REV = 'cdde562a53680d340ea4ce19dd645c9b4d5079ea';
  const files = {
    [BIR_V2]: ['background_removal/birefnet_v2_dis5k_bf16.safetensors', 624812706, '173c6334faa6e6622a08fbc7ecc69187ccf797323006be9cd51aae31d85a18e1'],
    [BIR_LITE]: ['background_removal/birefnet_v2_lite_dis5k_bf16.safetensors', 70840762, 'a48ac78f2032585406560961102e9a217d424c80649ebc737a42d5c09dbc212a'],
    [BIR_HRSOD]: ['background_removal/birefnet_v2_hrsod_bf16.safetensors', 624812706, '4381665909516655f8c9c12b0182e044f0f24824a6a2ef0ec70ce34c8c6e0ee0'],
    [BIR_COD]: ['background_removal/birefnet_v2_cod_bf16.safetensors', 624812706, 'ed154cac39f6b67e54da65934902d79d15c414bdd056cb57e03cae8bbc256842'],
  };
  for (const [id, [file, bytes, sha256]] of Object.entries(files)) {
    const h = birHelper(stack, id);
    assert.deepEqual([h.source, h.revision, h.lane, h.status, h.minComfyui], ['Comfy-Org/BiRefNet-v2', V2_REV, 'comfyui', 'candidate', '>=0.48.0'], id);
    assert.equal(h.minComfyuiReason, 'built-in BiRefNet v2 support (DINOv3 backbone) requires ComfyUI version 0.48.0 or newer');
    assert.deepEqual(h.files, [{ path: file, bytes, sha256 }], id);
    assert.deepEqual([h.licence.name, h.licence.url, h.licence.commercial, h.licence.needsAcceptance], [DINOV3, DINOV3_URL, 'yes', true], id);
    assert.match(h.licence.condition, /military or warfare/);
    assert.match(h.licence.condition, /facebookresearch\/dinov3 LICENSE\.md, last updated August 19, 2025/);
    assert.deepEqual([h.workflow.repo, h.workflow.revision, h.workflow.templates, h.workflow.sha256, h.workflow.licence, h.workflow.customNodes, h.workflow.source],
      ['Comfy-Org/workflow_templates', 'd005a1d19176a2eff9cd9d47a9dc954f262ccea9', ['templates/utility_birefnet_v2_remove_background.json'],
        'c1c7b5b662beacb481a306c15a0d0cbdd7be169b28aa782baef768167aff075e', 'MIT', [], 'https://docs.comfy.org/tutorials/utility/remove-background-birefnet-v2'], id);
  }
  const v1 = birHelper(stack, BIR_V1);
  assert.deepEqual([v1.source, v1.revision, v1.lane, v1.status, v1.minComfyui], ['Comfy-Org/BiRefNet', '884af709e9b795d89dafbf97f29c8d6a2386f5c6', 'comfyui', 'candidate', '>=0.48.0']);
  assert.equal(v1.minComfyuiReason, "ComfyUI 0.48.0 matches BiRefNet's training normalization and resolution");
  assert.deepEqual(v1.files, [{ path: 'background_removal/birefnet.safetensors', bytes: 444473596, sha256: '9ab37426bf4de0567af6b5d21b16151357149139362e6e8992021b8ce356a154' }]);
  assert.deepEqual([v1.licence.name, v1.licence.commercial, v1.licence.needsAcceptance], ['MIT', 'yes', undefined], 'v1 is MIT and needs no acceptance');
  assert.deepEqual([v1.workflow.revision, v1.workflow.templates, v1.workflow.sha256, v1.workflow.source],
    ['eabca39e45ea28b45ebba760e0d39aad3433acfb', ['templates/utility_birefnet_remove_background.json'], '6ab1e7d2335a562542802bf6a6411c6ad64e17e9916b47f4b619bc1e3fdf2140', 'https://docs.comfy.org/tutorials/utility/remove-background-birefnet']);
  assert.equal(stack.helpers.filter(h => h.licence?.needsAcceptance && !h.alternative).length, 4, 'only the four v2 helpers among main helpers need an acceptance');
  assert.ok(bg[0].licence === undefined, 'the laneless pick never needs an acceptance');
  for (const h of stack.helpers.filter(h => h.files.some(f => /\.(bin|pt|pth|ckpt|pkl|pickle)$/.test(f.path)))) assert.fail(`${h.label} pins a pickle file`);
});

test('BiRefNet: fitComfyHelpers filters by task, keeps the first fit per source, and offers nothing without a graphics backend', () => {
  const stack = readJson(IMAGE);
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.48.0' };
  const ids = (task, s = sheet) => lib.fitComfyHelpers(stack.helpers, s, task).map(h => h.id ?? h.label);
  assert.deepEqual(ids('background-removal'), [BIR_V2, BIR_V1], 'four v2 helpers yield one pick (dis5k) and v1 is a second source');
  const upscalers = ids('upscaling');
  assert.ok(upscalers.length > 0 && upscalers.every(x => /^(SeedVR2|Kandinsky)/.test(x)), upscalers.join());
  const small = structuredClone(sheet);
  small.gpus[0].vramGiB = 1.6;
  assert.deepEqual(ids('background-removal', small), [BIR_LITE, BIR_V1], 'lite when dis5k (1.73 GiB) does not fit');
  small.gpus[0].vramGiB = 1.2;
  assert.deepEqual(ids('background-removal', small), [BIR_LITE], 'v1 needs 1.52 GiB');
  small.gpus[0].vramGiB = 1.0;
  assert.deepEqual(ids('background-removal', small), []);
  const cpu = readJson(sheetPath('cpu-only-16'));
  cpu.comfyui = { status: 'found', via: 'folder', version: '0.48.0' };
  assert.deepEqual(ids('background-removal', cpu), [], 'no graphics backend: no ComfyUI helper, even for a small model');
  const lowDisk = structuredClone(sheet);
  lowDisk.freeDiskGiB = 0.45;
  assert.deepEqual(ids('background-removal', lowDisk), [BIR_LITE], 'disk is 1.2 times the bytes');
});

test('BiRefNet: a background-removal helper never appears in the Upscaling line and an upscaler never in the background line', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const out = await birLookup(deps, birSheet(dir, 'ready', { fixture: 'nvidia-12' }), ['--project', birProject(dir, [{ entry: BIR_V2, licence: DINOV3, on: '2026-12-11' }])]);
  const background = lineOf(out, 'Background removal');
  const upscaling = lineOf(out, 'Upscaling');
  assert.match(background, /BiRefNet v2 general/);
  assert.doesNotMatch(background, /SeedVR2|Kandinsky/);
  assert.match(upscaling, /SeedVR2/);
  assert.doesNotMatch(upscaling, /BiRefNet/);
});

test('BiRefNet: the lookup with an accepted DINOv3 licence names v2 as ready, with the fixed wording', async t => {
  const dir = useDir(t);
  const { deps, calls } = makeDeps(dir);
  // The large-photo and camouflage files are helpers of their own: the plain wording needs an acceptance for each of them.
  const project = birProject(dir, [BIR_V2, BIR_HRSOD, BIR_COD].map(entry => ({ entry, licence: DINOV3, on: '2026-12-11' })));
  for (const version of ['0.48.0', '0.100.0']) {
    const out = await birLookup(deps, birSheet(dir, `ready-${version}`, { comfy: { status: 'found', via: 'folder', version } }), ['--project', project]);
    const line = lineOf(out, 'Background removal');
    assert.ok(line.startsWith(BIR_READY), line);
    assert.ok(line.includes(`Licence: ${DINOV3} (${DINOV3_URL}), accepted 2026-12-11.`), line);
    assert.ok(line.endsWith('See the helper card for use.'), line);
    assert.doesNotMatch(out, /update ComfyUI/);
    assert.doesNotMatch(out, STEP_ID);
    assert.doesNotMatch(out, /RMBG|Real-ESRGAN/);
  }
  assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
});

test('BiRefNet: without a matching acceptance v2 is named but not as ready, the DINOv3 licence is shown first, and v1 is offered meanwhile', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheetFile = birSheet(dir, 'ready');
  const okAcceptance = { entry: BIR_V2, licence: DINOV3, on: '2026-12-11' };
  const cases = {
    'no --project': [],
    'a project folder with no record': ['--project', 'empty'],
    'a record without any acceptance': ['--project', birProject(dir, undefined, 'bare')],
    'an empty acceptance list': ['--project', birProject(dir, [], 'emptylist')],
    'a wrong licence name': ['--project', birProject(dir, [{ ...okAcceptance, licence: 'MIT' }], 'wrongname')],
    'a wrong helper id': ['--project', birProject(dir, [{ ...okAcceptance, entry: BIR_LITE }], 'wrongid')],
    'an invalid date': ['--project', birProject(dir, [{ ...okAcceptance, on: '2026-13-40' }], 'baddate')],
    'a date Date.parse would normalise': ['--project', birProject(dir, [{ ...okAcceptance, on: '2026-02-30' }], 'feb30')],
    'a missing date': ['--project', birProject(dir, [{ entry: BIR_V2, licence: DINOV3 }], 'nodate')],
    'a record that is not a list': ['--project', birProject(dir, { entry: BIR_V2, licence: DINOV3, on: '2026-12-11' }, 'notlist')],
  };
  fs.mkdirSync(path.join(dir, 'empty'));
  for (const [name, extra] of Object.entries(cases)) {
    const out = await birLookup(deps, sheetFile, extra);
    const line = lineOf(out, 'Background removal');
    assert.match(line, /^Background removal: BiRefNet v1 with ComfyUI \(fit heuristic, unverified\), for everyday cut-outs and soft edges such as hair\./, name);
    assert.doesNotMatch(line, /Background removal: BiRefNet v2 general \(dis5k\) with ComfyUI/, name);
    assert.match(line, /BiRefNet v2 general \(dis5k\) is not ready to use/, name);
    assert.ok(line.indexOf(DINOV3_URL) !== -1 && line.indexOf(DINOV3_URL) < line.indexOf('military'), `${name}: the link comes first`);
    for (const word of ['military or warfare', 'nuclear', 'espionage', 'guns or illegal weapons', 'ITAR', 'sanctioned']) assert.ok(line.includes(word), `${name}: ${word}`);
    assert.match(line, /record the acceptance only on the user's own yes/, name);
    assert.doesNotMatch(line, /HRSOD|COD file/, name);
    assert.doesNotMatch(line, /accepted 20/, name);
  }
});

test('BiRefNet: an acceptance for the helper that is picked makes it ready; the lite pick needs its own', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const forV2 = birProject(dir, [{ entry: BIR_V2, licence: DINOV3, on: '2026-12-11' }], 'forv2');
  const forLite = birProject(dir, [{ entry: BIR_LITE, licence: DINOV3, on: '2026-12-11' }], 'forlite');
  const roomy = birSheet(dir, 'roomy');
  const record = (...accepted) => ({ pick: 'A', answeredBy: 'user', licenceAccepted: accepted });
  assert.match(lineOf(await birLookup(deps, roomy, ['--project', forV2]), 'Background removal'), /^Background removal: BiRefNet v2 general \(dis5k\) with ComfyUI/);
  assert.match(lineOf(await birLookup(deps, roomy, ['--project', forLite]), 'Background removal'), /BiRefNet v2 general \(dis5k\) is not ready to use/);
  const lite = birRender(1.6, '0.48.0', record({ entry: BIR_LITE, licence: DINOV3, on: '2026-12-11' }));
  assert.match(lite, /^Background removal: BiRefNet v2 light \(lite_dis5k\) with ComfyUI \(fit heuristic, unverified\), about twice as fast, per the ComfyUI docs; BiRefNet v1 for everyday cut-outs and soft edges such as hair\./);
  assert.doesNotMatch(lite, /HRSOD|COD file|general \(dis5k\)/);
  assert.match(birRender(1.6, '0.48.0', record({ entry: BIR_V2, licence: DINOV3, on: '2026-12-11' })), /BiRefNet v2 light \(lite_dis5k\) is not ready to use/);
});

test('BiRefNet: v1 and the laneless pick never need an acceptance', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const withNone = lineOf(await birLookup(deps, birSheet(dir, 'a')), 'Background removal');
  assert.match(withNone, /^Background removal: BiRefNet v1 with ComfyUI \(fit heuristic, unverified\)/);
  const stack = readJson(IMAGE);
  assert.equal(birHelper(stack, BIR_V1).licence.needsAcceptance, undefined);
  assert.equal(stack.helpers.find(h => h.label === 'BiRefNet' && !h.lane).licence, undefined);
  const noSheet = await triage.runCli(['helpers', IMAGE, '--project', birProject(dir, [])], deps);
  assert.equal(noSheet.code, 0, noSheet.err);
  assert.equal(lineOf(noSheet.out, 'Background removal'), LAMEBG);
});

test('BiRefNet: below ComfyUI 0.48.0, or with an unreadable version, the lookup prints the update step with each reason', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const below = lineOf(await birLookup(deps, birSheet(dir, 'b047', { comfy: { status: 'found', via: 'folder', version: '0.47.0' } })), 'Background removal');
  assert.match(below, /^Background removal: BiRefNet v2 general \(dis5k\), BiRefNet v1 with ComfyUI \(fit heuristic, unverified\)\. Step: update ComfyUI \(found version 0\.47\.0\): BiRefNet v2 general \(dis5k\) \(built-in BiRefNet v2 support \(DINOv3 backbone\) requires ComfyUI version 0\.48\.0 or newer\); BiRefNet v1 \(ComfyUI 0\.48\.0 matches BiRefNet's training normalization and resolution\)\./);
  assert.match(below, /DINOv3 License/, 'a named v2 pick carries the acceptance text');
  assert.doesNotMatch(below, /is ready|accepted 20/);
  const unreadable = lineOf(await birLookup(deps, birSheet(dir, 'bnull', { comfy: { status: 'found', via: 'desktop app', version: null } })), 'Background removal');
  assert.match(unreadable, /Step: update ComfyUI \(installed version could not be read\): BiRefNet v2 general \(dis5k\) \(built-in BiRefNet v2 support/);
  const small = birRender(1.6, '0.30.0');
  assert.match(small, /BiRefNet v2 light \(lite_dis5k\), BiRefNet v1 with ComfyUI.*Step: update ComfyUI \(found version 0\.30\.0\): BiRefNet v2 light \(lite_dis5k\) \(/);
  const withInstall = lineOf(await birLookup(deps, birSheet(dir, 'binst', { comfy: { status: 'found', via: 'folder', version: '0.47.0' } }), ['--allow-comfyui-install']), 'Background removal');
  assert.doesNotMatch(withInstall, /Install the current ComfyUI/);
  assert.match(withInstall, /Step: update ComfyUI \(found version 0\.47\.0\)/);
});

test('BiRefNet: ComfyUI not found names the install step only with consent, and without consent the line is the plain BiRefNet pick', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const notFound = birSheet(dir, 'nf', { comfy: { status: 'not found', via: null, version: null } });
  assert.equal(lineOf(await birLookup(deps, notFound), 'Background removal'), LAMEBG);
  const consent = lineOf(await birLookup(deps, notFound, ['--allow-comfyui-install']), 'Background removal');
  assert.match(consent, /^Background removal: BiRefNet v1 with ComfyUI \(fit heuristic, unverified\), for everyday cut-outs and soft edges such as hair\. Install the current ComfyUI release from Comfy-Org\/ComfyUI \(GPL-3\.0\)\./);
  assert.match(consent, /BiRefNet v2 general \(dis5k\) is not ready to use/);
  const accepted = lineOf(await birLookup(deps, notFound, ['--allow-comfyui-install', '--project', birProject(dir, [BIR_V2, BIR_HRSOD, BIR_COD].map(entry => ({ entry, licence: DINOV3, on: '2026-12-11' })))]), 'Background removal');
  assert.ok(accepted.startsWith(BIR_READY.replace(/\.$/, '')), accepted);
  assert.ok(accepted.includes('Install the current ComfyUI release from Comfy-Org/ComfyUI (GPL-3.0).'), accepted);
  const noSheet = await triage.runCli(['helpers', IMAGE, '--allow-comfyui-install'], deps);
  assert.equal(lineOf(noSheet.out, 'Background removal'), LAMEBG);
});

test('BiRefNet: with no graphics backend the background line stays the plain BiRefNet pick, on a found ComfyUI too', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const cpu = birSheet(dir, 'cpu', { fixture: 'cpu-only-16' });
  assert.equal(lineOf(await birLookup(deps, cpu), 'Background removal'), LAMEBG);
  assert.equal(lineOf(await birLookup(deps, cpu, ['--allow-comfyui-install']), 'Background removal'), LAMEBG);
});

test('BiRefNet: the project folder of the lookup must stay inside the current folder', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheetFile = birSheet(dir, 'ready');
  const outside = await triage.runCli(['helpers', IMAGE, '--sheet', sheetFile, '--project', '..'], deps);
  assert.equal(outside.code, 2);
  assert.match(outside.err, /project folder must be inside the current folder/);
  assert.equal(outside.out, '');
});

test('BiRefNet: the generated image page lists the new helpers with lane, floor, licence and template, and says nothing only about upscaling', () => {
  const page = triage.renderStackPage(readJson(IMAGE));
  assert.match(page, /BiRefNet v2 general \(dis5k\)[^\n]*ComfyUI lane\. Floor: ComfyUI version 0\.48\.0 or newer\. Licence: DINOv3 License, commercial use yes[^\n]*Needs the user's recorded acceptance/);
  assert.match(page, /BiRefNet v1[^\n]*ComfyUI lane\. Floor: ComfyUI version 0\.48\.0 or newer\. Licence: MIT, commercial use yes/);
  assert.doesNotMatch(page.split('\n').find(l => l.startsWith('- **BiRefNet v1**')), /acceptance/);
  assert.match(page, /utility_birefnet_v2_remove_background\.json/);
  assert.match(page, /ComfyUI picks \(upscaling, background removal and depth estimation\)/);
  assert.match(page, /## Image helpers\n\nBackground removal: BiRefNet\. See the helper card for use\./);
  assert.doesNotMatch(page, /ComfyUI upscaling picks/);
});

test('BiRefNet: the cards say what the lookup does, the acceptance step and the reworded RMBG-2.0 reasons', () => {
  const read = rel => fs.readFileSync(path.join(path.dirname(IMAGE), '..', rel), 'utf8').replace(/\r\n/g, '\n');
  const helpers = read('helpers.md');
  for (const text of ['Remove Background: BiRefNet v2', 'Remove Background: BiRefNet`', DINOV3, DINOV3_URL, 'd005a1d19176a2eff9cd9d47a9dc954f262ccea9', 'eabca39e45ea28b45ebba760e0d39aad3433acfb',
    'c1c7b5b662beacb481a306c15a0d0cbdd7be169b28aa782baef768167aff075e', '6ab1e7d2335a562542802bf6a6411c6ad64e17e9916b47f4b619bc1e3fdf2140', '--project',
    'only on the user\'s own answer', 'a timeout or no answer records nothing', 'about twice as fast', 'No run happened', 'still points to v1 for general use and matting']) {
    assert.ok(helpers.includes(text), `helpers.md: ${text}`);
  }
  assert.ok(read('asking.md').includes('Helper acceptance:'));
  assert.match(read('asking.md'), /Helper acceptance:[^\n]*only on the user's own answer[^\n]*a timeout or no answer records nothing/);
  const reason = 'Its repository is gated, its licence is non-commercial (CC BY-NC 4.0), and it ships a pickle file';
  assert.ok(helpers.includes(reason), 'helpers.md');
  assert.ok(read('runtimes/trellis-cpp.md').includes(reason), 'trellis-cpp.md');
  const note = readJson(STACK_3D).entries.find(e => e.id === '3d.a.trellis2').makersNote;
  assert.ok(note.includes(reason), '3d.json makersNote');
  for (const text of [helpers, read('runtimes/trellis-cpp.md'), note]) assert.doesNotMatch(text, /non-MIT licence/);
});

test('BiRefNet: the tested pins hold the five files and the two template commits as candidates, equal to the stack', () => {
  const pins = readJson(fileURLToPath(new URL('../../registry/tested-pins.json', import.meta.url))).entries;
  const stack = readJson(IMAGE);
  for (const id of [BIR_V2, BIR_LITE, BIR_HRSOD, BIR_COD, BIR_V1]) {
    const h = birHelper(stack, id);
    const row = pins.find(p => p.kind === 'hf-file' && p.pin.revision === h.revision && p.pin.path === h.files[0].path);
    assert.ok(row, id);
    assert.deepEqual([row.pin.bytes, row.pin.sha256, row.status], [h.files[0].bytes, h.files[0].sha256, 'candidate'], id);
    assert.ok(row.usedBy.some(u => u.path.endsWith('references/stacks/image.json')), id);
  }
  const v2row = pins.find(p => p.pin?.path === 'background_removal/birefnet_v2_dis5k_bf16.safetensors');
  assert.equal(v2row.licence.spdx, 'NOASSERTION');
  assert.match(v2row.licence.note, /DINOv3/);
  assert.equal(pins.find(p => p.pin?.path === 'background_removal/birefnet.safetensors').licence.spdx, 'MIT');
  for (const [commit, template] of [['d005a1d19176a2eff9cd9d47a9dc954f262ccea9', 'c1c7b5b662beacb481a306c15a0d0cbdd7be169b28aa782baef768167aff075e'], ['eabca39e45ea28b45ebba760e0d39aad3433acfb', '6ab1e7d2335a562542802bf6a6411c6ad64e17e9916b47f4b619bc1e3fdf2140']]) {
    const row = pins.find(p => p.kind === 'git-commit' && p.pin.commit === commit);
    assert.ok(row, commit);
    assert.deepEqual([row.status, row.licence.spdx], ['candidate', 'MIT']);
    assert.ok(row.checked.evidence.join().includes(template), commit);
  }
});

test('BiRefNet: an alternate file is named plainly only with its own acceptance, else with the note that it needs one', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheetFile = birSheet(dir, 'alt');
  const on = entry => ({ entry, licence: DINOV3, on: '2026-12-11' });
  const NEEDS = '(needs its own DINOv3 License acceptance first)';
  const line = async (accepted, name) => lineOf(await birLookup(deps, sheetFile, ['--project', birProject(dir, accepted, name)]), 'Background removal');
  const onlyV2 = await line([on(BIR_V2)], 'altv2');
  assert.match(onlyV2, new RegExp(`For large photos use the HRSOD file at resolution 2048 or more ${NEEDS.replace(/[()]/g, '\\$&')}, for camouflaged subjects the COD file ${NEEDS.replace(/[()]/g, '\\$&')}\\.`));
  const withHrsod = await line([on(BIR_V2), on(BIR_HRSOD)], 'althr');
  assert.match(withHrsod, /the HRSOD file at resolution 2048 or more, for camouflaged subjects the COD file \(needs its own DINOv3 License acceptance first\)\./);
  const withCod = await line([on(BIR_V2), on(BIR_COD)], 'altcod');
  assert.match(withCod, /the HRSOD file at resolution 2048 or more \(needs its own DINOv3 License acceptance first\), for camouflaged subjects the COD file\./);
  assert.ok((await line([on(BIR_V2), on(BIR_HRSOD), on(BIR_COD)], 'altall')).startsWith(BIR_READY));
  // An acceptance of the alternates alone does not make the general file ready.
  assert.match(await line([on(BIR_HRSOD), on(BIR_COD)], 'altnov2'), /BiRefNet v2 general \(dis5k\) is not ready to use/);
});

test('BiRefNet: needsAcceptance is allowed only where the lookup enforces it, and a helper id must not equal an entry id', () => {
  const licence = { name: DINOV3, url: DINOV3_URL, commercial: 'yes', condition: 'c', forbids: 'f', needsAcceptance: true };
  const errors = (helpers, mutate) => { const s = readJson(IMAGE); s.helpers = helpers; mutate?.(s); return lib.validateStack(s).join(); };
  assert.equal(errors([fixtureBg({ id: 'image.helper.fixture', licence })]), '');
  const upscaler = { ...fixtureBg({ id: 'image.helper.fixture', licence }), task: 'upscaling' };
  assert.match(errors([upscaler]), /needsAcceptance is enforced only for ComfyUI background-removal helpers and ComfyUI personal-only alternatives/);
  const sd = { ...upscaler, lane: 'stable-diffusion-cpp', minComfyui: undefined, minComfyuiReason: undefined };
  assert.match(errors([sd]), /needsAcceptance is enforced only for ComfyUI background-removal helpers and ComfyUI personal-only alternatives/);
  // The depth pick line never reads the acceptance record, so only a depth alternative may ask for acceptance.
  assert.match(errors([fixtureBg({ id: 'image.helper.fixture', licence, task: 'depth-estimation' })]), /needsAcceptance is enforced only for ComfyUI background-removal helpers and ComfyUI personal-only alternatives/);
  const laneless = fixtureBg({ id: 'image.helper.fixture', licence, lane: undefined, minComfyui: undefined, minComfyuiReason: undefined });
  assert.match(errors([laneless]), /needsAcceptance is enforced only/);
  assert.match(errors([fixtureBg({ id: Z })]), /is also an entry id; one acceptance must not serve both/);
});

test('BiRefNet: a helper workflow names exactly one template', () => {
  const s = readJson(IMAGE);
  const h = birHelper(s, BIR_V1);
  h.workflow.templates = [...h.workflow.templates, 'templates/other.json'];
  assert.match(lib.validateStack(s).join(), /exactly one template path/);
});

test('BiRefNet: each helper bullet of the page shows the full SHA-256 of its model file', () => {
  const page = triage.renderStackPage(readJson(IMAGE));
  for (const id of [BIR_V2, BIR_LITE, BIR_HRSOD, BIR_COD, BIR_V1]) {
    const h = birHelper(readJson(IMAGE), id);
    const bullet = page.split('\n').find(l => l.startsWith(`- **${h.label}**`));
    assert.ok(bullet.includes(`\`${h.files[0].path}\` (${h.files[0].bytes} bytes, SHA-256 ${h.files[0].sha256})`), id);
  }
});

test('BiRefNet: the card says how to choose the file in the v2 template', () => {
  const card = fs.readFileSync(path.join(path.dirname(IMAGE), '..', 'helpers.md'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(card, /loads the general file \(dis5k\) by default: to use the light, large-photo or camouflage file, pick it in the loader, and for the large-photo file on large photos set the resolution to 2048 or more/);
  assert.match(card, /each file's full SHA-256 is on its bullet in the \[image stack\]/);
});

test('BiRefNet: below the floor or with an unreadable version, the plain BiRefNet pick stays until the update', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const UNTIL = 'Until then, use BiRefNet (the pick without ComfyUI).';
  for (const [name, comfy] of [['below', { status: 'found', via: 'folder', version: '0.47.0' }], ['unreadable', { status: 'found', via: 'desktop app', version: null }]]) {
    const line = lineOf(await birLookup(deps, birSheet(dir, `until-${name}`, { comfy })), 'Background removal');
    assert.match(line, /Step: update ComfyUI/, name);
    assert.ok(line.includes(UNTIL), `${name}: ${line}`);
    assert.ok(line.indexOf('Step: update ComfyUI') < line.indexOf(UNTIL), name);
  }
  // A ComfyUI that meets the floor, and the not-found lines, do not carry the sentence.
  const ready = lineOf(await birLookup(deps, birSheet(dir, 'until-ready')), 'Background removal');
  assert.ok(!ready.includes('Until then'));
  // The label is read from the stack: the first background-removal candidate without a lane.
  const stack = readJson(IMAGE);
  stack.helpers.find(h => h.label === 'BiRefNet' && !h.lane).label = 'Plain remover';
  const sheet = readJson(sheetPath('nvidia-8'));
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.47.0' };
  const renamed = triage.renderHelperPicks(stack.helpers, sheet, false, stack.runtimes).find(l => l.startsWith('Background removal:'));
  assert.ok(renamed.includes('Until then, use Plain remover (the pick without ComfyUI).'), renamed);
});

// ------------------------------------------------------------------------------------------------ WeVisOne-VL, a prompt-driven background remover in the ComfyUI lane (Plan 053)

const WV_2B = 'image.helper.wevisone-vl-2b-int8';
const WV_4B = 'image.helper.wevisone-vl-4b-int8';
const WV_REV = '135355350443103e34089dd39264fe0651691929';
const WV_TEMPLATE_COMMIT = 'eabca39e45ea28b45ebba760e0d39aad3433acfb';
const WV_PREFIX = 'To cut out only what the user names: ';
const WV_ASK = 'ask the user what to cut out before the workflow runs: the model cuts out what the prompt names.';
const WV_2B_LINE = `${WV_PREFIX}WeVisOne-VL 2B INT8 with ComfyUI (fit heuristic, unverified); ${WV_ASK}`;
const WV_BOTH_LINE = `${WV_PREFIX}WeVisOne-VL 2B INT8 with ComfyUI (fit heuristic, unverified); WeVisOne-VL 4B INT8 is the better-quality choice per the ComfyUI docs (unverified); ${WV_ASK}`;
const wvLine = out => out.split('\n').find(l => l.startsWith(WV_PREFIX)) ?? '';
const isWv = h => /^WeVisOne-VL/.test(h.label);
const withoutWv = stack => { stack.helpers = stack.helpers.filter(h => !isWv(h)); return stack; };

test('WeVisOne: validation accepts a prompt note on a ComfyUI background-removal helper and refuses it elsewhere', () => {
  const errors = helpers => { const s = readJson(IMAGE); s.helpers = helpers; return lib.validateStack(s).join(); };
  const apache = { name: 'Apache-2.0', url: 'https://spdx.org/licenses/Apache-2.0.html', commercial: 'yes', condition: 'c' };
  assert.equal(errors([fixtureBg({ promptNote: 'ask the user what to cut out', licence: apache })]), '');
  assert.match(errors([fixtureBg({ promptNote: '' })]), /promptNote must be a non-empty text/);
  assert.match(errors([fixtureBg({ promptNote: 5 })]), /promptNote must be a non-empty text/);
  assert.match(errors([{ ...fixtureBg({ promptNote: 'x' }), task: 'upscaling' }]), /promptNote is only for ComfyUI background-removal helpers/);
  assert.match(errors([fixtureBg({ promptNote: 'x', lane: undefined, minComfyui: undefined, minComfyuiReason: undefined })]), /promptNote is only for ComfyUI background-removal helpers/);
  const licence = { name: 'Fixture licence', url: 'https://example.com/l', commercial: 'yes', condition: 'c', forbids: 'f', needsAcceptance: true };
  assert.match(errors([fixtureBg({ id: 'image.helper.fixture', licence, promptNote: 'x' })]), /promptNote needs a licence that asks for no acceptance/);
});

test('WeVisOne: a prompt helper needs a licence object and an explicit ComfyUI floor', () => {
  const errors = helpers => { const s = readJson(IMAGE); s.helpers = helpers; return lib.validateStack(s).join(); };
  const apache = { name: 'Apache-2.0', url: 'https://spdx.org/licenses/Apache-2.0.html', commercial: 'yes', condition: 'c' };
  assert.match(errors([fixtureBg({ promptNote: 'x' })]), /promptNote needs a licence object/);
  assert.match(errors([fixtureBg({ promptNote: 'x', licence: apache, minComfyui: undefined, minComfyuiReason: undefined })]), /promptNote needs an explicit minComfyui/);
});

test('WeVisOne: a 4B file with a higher floor than the 2B file is named only when the found ComfyUI meets that floor', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const stack = readJson(IMAGE);
  const four = birHelper(stack, WV_4B);
  four.minComfyui = '>=0.46.0';
  four.minComfyuiReason = 'fixture: a higher floor for the 4B file';
  const file = writeJson(dir, 'image-wv-floor.json', stack);
  const at = version => birSheet(dir, `wv-floor-${version}`, { fixture: 'nvidia-12', comfy: { status: 'found', via: 'folder', version } });
  assert.equal(wvLine(await birLookup(deps, at('0.45.0'), [], file)), WV_2B_LINE, '0.45.0 meets the 2B floor only');
  assert.equal(wvLine(await birLookup(deps, at('0.46.0'), [], file)), WV_BOTH_LINE, '0.46.0 meets both');
});

test('WeVisOne: with ComfyUI absent and the install step offered, it is printed once across the whole output, also when only the prompt helper fits', async t => {
  const stack = readJson(IMAGE);
  const sheet = readJson(sheetPath('nvidia-12'));
  sheet.comfyui = { status: 'not found', via: null, version: null };
  const STEP = 'Install the current ComfyUI release from Comfy-Org/ComfyUI';
  const count = text => text.split(STEP).length - 1;
  const full = triage.renderHelperPicks(stack.helpers, sheet, true, stack.runtimes).join('\n');
  assert.equal(count(full), 1, 'a BiRefNet helper and an upscaler both fit: one step for all lines');
  const only = stack.helpers.filter(h => isWv(h) || (!h.lane && h.task === 'background-removal'));
  const promptOnly = triage.renderHelperPicks(only, sheet, true, stack.runtimes);
  assert.ok(!promptOnly[0].includes('with ComfyUI'), 'no plain ComfyUI helper fits');
  assert.equal(count(promptOnly.join('\n')), 1, 'the prompt line carries the step when nothing else does');
  assert.ok(promptOnly[1].startsWith(WV_PREFIX) && promptOnly[1].includes(STEP));
});

test('WeVisOne: the shipped stack pins the two INT8 files from the owner\'s listing, read 2026-12-11, and holds no BF16 file or maker source', () => {
  const stack = readJson(IMAGE);
  assert.deepEqual(lib.validateStack(stack), []);
  const wv = stack.helpers.filter(isWv);
  assert.deepEqual(wv.map(h => h.id), [WV_2B, WV_4B], '2B INT8 first, then 4B INT8');
  assert.deepEqual(wv.map(h => h.label), ['WeVisOne-VL 2B INT8', 'WeVisOne-VL 4B INT8']);
  const files = [
    ['text_encoders/wevisone_vl_2b_int8_convrot.safetensors', 2890564784, '88f3b1be21ff0828f20f0a711a14e00c55f401bceafad3c8943b7ce2c577a03e'],
    ['text_encoders/wevisone_vl_4b_int8_convrot.safetensors', 5290417304, '4acfe262119243f5cf1bf56e8f3035b2acd6857aef7c00053cc8c5146e8721d9'],
  ];
  wv.forEach((h, i) => {
    assert.deepEqual([h.task, h.lane, h.status, h.source, h.revision, h.minComfyui, h.readOn], ['background-removal', 'comfyui', 'candidate', 'Comfy-Org/WeVisOne-VL', WV_REV, '>=0.45.0', '2026-12-11'], h.label);
    assert.match(h.minComfyuiReason, /WeVisOneDetect/);
    assert.deepEqual(h.files, [{ path: files[i][0], bytes: files[i][1], sha256: files[i][2] }], h.label);
    assert.deepEqual([h.licence.name, h.licence.commercial, h.licence.needsAcceptance], ['Apache-2.0', 'yes', undefined], h.label);
    assert.match(h.licence.condition, /Qwen3-VL/);
    assert.deepEqual([h.workflow.repo, h.workflow.revision, h.workflow.templates, h.workflow.licence, h.workflow.customNodes, h.workflow.source],
      ['Comfy-Org/workflow_templates', WV_TEMPLATE_COMMIT, ['templates/utility_image_segment_wevisone_vl.json'], 'MIT', [], 'https://docs.comfy.org/tutorials/utility/wevisone-vl'], h.label);
    assert.match(h.workflow.sha256, /^[0-9a-f]{64}$/);
    assert.ok(h.promptNote.includes('ask the user what to cut out before the workflow runs'), h.label);
  });
  // Lower-case file names: the BF16 guard is case-insensitive. (BiRefNet's own files are bf16 repacks, so the guard is for this repository.)
  const wvRepo = stack.helpers.filter(h => h.source === 'Comfy-Org/WeVisOne-VL');
  assert.deepEqual(wvRepo.map(h => h.id), [WV_2B, WV_4B]);
  for (const h of wvRepo) for (const file of h.files) assert.doesNotMatch(file.path, /bf16/i, 'the BF16 files are not pinned');
  for (const h of stack.helpers) for (const src of [h.source, ...h.files.map(x => x.source)]) assert.doesNotMatch(src ?? '', /^tencent\/WeVisOne-VL/i, 'the maker repositories are never a source');
  assert.equal(wv[1].alsoNote, 'WeVisOne-VL 4B INT8 is the better-quality choice per the ComfyUI docs (unverified)');
});

test('WeVisOne: a small card where only BiRefNet fits prints no WeVisOne line and the BiRefNet line is as before', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const small = birSheet(dir, 'wv-small', { vramGiB: 4 });
  const out = await birLookup(deps, small);
  assert.equal(wvLine(out), '');
  assert.doesNotMatch(out, /WeVisOne/);
  const without = writeJson(dir, 'image-no-wv.json', withoutWv(readJson(IMAGE)));
  assert.equal(out, await birLookup(deps, small, [], without), 'byte-identical to the stack without WeVisOne');
});

test('WeVisOne: where both fit, the BiRefNet line is unchanged and the WeVisOne sentence follows it as a line of its own, exact', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheet = birSheet(dir, 'wv-both', { fixture: 'nvidia-12' });
  const out = await birLookup(deps, sheet);
  const without = writeJson(dir, 'image-no-wv.json', withoutWv(readJson(IMAGE)));
  const lines = out.split('\n');
  const bg = lines.findIndex(l => l.startsWith('Background removal:'));
  assert.equal(lines[bg + 1], WV_BOTH_LINE);
  assert.equal(lines[bg], lineOf(await birLookup(deps, sheet, [], without), 'Background removal'), 'the main line is the same with or without WeVisOne');
  assert.doesNotMatch(lines[bg], /WeVisOne/);
  assert.ok(lines[bg].startsWith('Background removal: BiRefNet v1 with ComfyUI'), lines[bg]);
  assert.ok(lines[bg + 2].startsWith('Upscaling:'), 'the Upscaling line is next');
  assert.doesNotMatch(lineOf(out, 'Upscaling'), /WeVisOne/);
  assert.doesNotMatch(out, STEP_ID);
  // Only the 2B file fits a 6 GB card: the better-quality sentence is not printed.
  assert.equal(wvLine(await birLookup(deps, birSheet(dir, 'wv-six', { vramGiB: 6 }))), WV_2B_LINE);
});

test('WeVisOne: on a large card both are named and the main line still leads with BiRefNet', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const out = await birLookup(deps, birSheet(dir, 'wv-large', { fixture: 'nvidia-24' }));
  assert.equal(wvLine(out), WV_BOTH_LINE);
  assert.ok(lineOf(out, 'Background removal').startsWith('Background removal: BiRefNet v1 with ComfyUI'), 'BiRefNet leads (v2 waits for its acceptance)');
});

test('WeVisOne: on ComfyUI 0.47.0 only WeVisOne meets its floor, yet the plain BiRefNet sentence is still printed and WeVisOne is only the extra line', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const out = await birLookup(deps, birSheet(dir, 'wv-047', { fixture: 'nvidia-12', comfy: { status: 'found', via: 'folder', version: '0.47.0' } }));
  const lines = out.split('\n');
  const bg = lines.findIndex(l => l.startsWith('Background removal:'));
  assert.ok(lines[bg].includes('Until then, use BiRefNet (the pick without ComfyUI).'), lines[bg]);
  assert.match(lines[bg], /Step: update ComfyUI \(found version 0\.47\.0\)/);
  assert.doesNotMatch(lines[bg], /WeVisOne/);
  assert.equal(lines[bg + 1], WV_BOTH_LINE);
  assert.doesNotMatch(out, /update ComfyUI[^\n]*WeVisOne/);
  // The same through the renderer: the extra line is a separate entry.
  const stack = readJson(IMAGE);
  const sheet = readJson(sheetPath('nvidia-12'));
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.47.0' };
  const picks = triage.renderHelperPicks(stack.helpers, sheet, false, stack.runtimes);
  assert.deepEqual(picks.map(l => l.split(':')[0]), ['Background removal', 'To cut out only what the user names', 'Upscaling', 'Depth estimation']);
});

test('WeVisOne: below its own floor, with an unreadable version, or with no ComfyUI the sentence is not printed', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  for (const [name, comfy] of [['044', { status: 'found', via: 'folder', version: '0.44.0' }], ['null', { status: 'found', via: 'desktop app', version: null }]]) {
    const out = await birLookup(deps, birSheet(dir, `wv-${name}`, { fixture: 'nvidia-12', comfy }));
    assert.equal(wvLine(out), '', name);
    assert.ok(lineOf(out, 'Background removal').includes('Until then, use BiRefNet'), name);
  }
  const first = birSheet(dir, 'wv-045', { fixture: 'nvidia-12', comfy: { status: 'found', via: 'folder', version: '0.45.0' } });
  assert.equal(wvLine(await birLookup(deps, first)), WV_BOTH_LINE, 'the floor itself meets it');
  const notFound = birSheet(dir, 'wv-nf', { fixture: 'nvidia-12', comfy: { status: 'not found', via: null, version: null } });
  const plain = await birLookup(deps, notFound);
  assert.equal(lineOf(plain, 'Background removal'), LAMEBG, 'with no ComfyUI the plain line is unchanged');
  assert.equal(wvLine(plain), '');
  assert.doesNotMatch(plain, /WeVisOne/);
  assert.equal(wvLine(await triage.runCli(['helpers', IMAGE, '--allow-comfyui-install'], deps).then(r => r.out)), '', 'no sheet, no sentence');
  // With the install step offered the sentence is named with the step, once.
  const offered = await birLookup(deps, notFound, ['--allow-comfyui-install']);
  assert.equal(wvLine(offered), WV_BOTH_LINE);
  assert.equal([lineOf(offered, 'Background removal'), wvLine(offered)].join('\n').split('Install the current ComfyUI release').length - 1, 1, 'the install step is printed once for the two lines');
  assert.ok(!wvLine(offered).includes('Install'), 'the BiRefNet line carries it');
  // A card too small for the sheet validator is handed straight to the renderer, as in birRender.
  const stack = readJson(IMAGE);
  const tiny = readJson(sheetPath('nvidia-8'));
  tiny.comfyui = { status: 'not found', via: null, version: null };
  tiny.gpus[0].vramGiB = 1.2;
  assert.deepEqual(triage.renderHelperPicks(stack.helpers, tiny, true, stack.runtimes).filter(l => l.startsWith(WV_PREFIX)), [], 'the card is too small for WeVisOne');
});

test('WeVisOne: a prompt helper is never part of the main pick, even alone in a stack', () => {
  const stack = readJson(IMAGE);
  const sheet = readJson(sheetPath('nvidia-12'));
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.47.0' };
  const onlyWv = stack.helpers.filter(h => isWv(h) || (!h.lane && h.task === 'background-removal'));
  const picks = triage.renderHelperPicks(onlyWv, sheet, false, stack.runtimes);
  assert.equal(picks[0], LAMEBG, 'the plain pick stays the background-removal line');
  assert.ok(picks[1].startsWith(WV_PREFIX), picks[1]);
});

test('WeVisOne: the generated image page shows both bullets with lane, floor, licence, pinned template and full SHA-256', () => {
  const page = triage.renderStackPage(readJson(IMAGE));
  for (const [label, file] of [['WeVisOne-VL 2B INT8', 'text_encoders/wevisone_vl_2b_int8_convrot.safetensors'], ['WeVisOne-VL 4B INT8', 'text_encoders/wevisone_vl_4b_int8_convrot.safetensors']]) {
    const bullet = page.split('\n').find(l => l.startsWith(`- **${label}**`));
    assert.ok(bullet, label);
    assert.match(bullet, /ComfyUI lane\. Floor: ComfyUI version 0\.45\.0 or newer\. Licence: Apache-2\.0, commercial use yes\./);
    assert.doesNotMatch(bullet, /acceptance/);
    assert.ok(bullet.includes(`https://github.com/Comfy-Org/workflow_templates/blob/${WV_TEMPLATE_COMMIT}/templates/utility_image_segment_wevisone_vl.json`), label);
    assert.ok(bullet.includes(`\`${file}\``), label);
    assert.match(bullet, /SHA-256 [0-9a-f]{64}\)\.$/);
  }
  assert.match(page, /## Image helpers\n\nBackground removal: BiRefNet\. See the helper card for use\./, 'the page head is unchanged');
});

test('WeVisOne: the cards say to ask for the prompt first, keep the maker repositories and BF16 files out, and give the floor reason', () => {
  const read = rel => fs.readFileSync(path.join(path.dirname(IMAGE), '..', rel), 'utf8').replace(/\r\n/g, '\n');
  const helpers = read('helpers.md');
  for (const text of ['WeVisOne-VL', WV_REV, 'ask the user what to cut out before the workflow runs', 'the model cuts out what the prompt names', 'utility_image_segment_wevisone_vl.json',
    'mask_decoder.pt', 'tencent/WeVisOne-VL', '540a82ee722bda1f32a1fbd97fcadadeb22d548b', 'v0.45.0', 'INT8 ConvRot first', 'BF16 files are larger', 'WeVisOneDetect', 'https://docs.comfy.org/tutorials/utility/wevisone-vl']) {
    assert.ok(helpers.includes(text), `helpers.md: ${text}`);
  }
  assert.match(helpers, /BiRefNet stays the pick/);
  const asking = read('asking.md');
  assert.match(asking, /Prompt helper:[^\n]*user's own words[^\n]*before the workflow runs[^\n]*a timeout or no answer runs nothing[^\n]*not a licence or consent record/);
  assert.ok(asking.indexOf('Helper acceptance:') < asking.indexOf('Prompt helper:') && asking.indexOf('Prompt helper:') - asking.indexOf('Helper acceptance:') < 1500, 'near the helper acceptance sentence');
});

test('WeVisOne: the tested pins hold the two files, and the template is on the shared commit row, equal to the stack', () => {
  const pins = readJson(fileURLToPath(new URL('../../registry/tested-pins.json', import.meta.url))).entries;
  const stack = readJson(IMAGE);
  for (const id of [WV_2B, WV_4B]) {
    const h = birHelper(stack, id);
    const rows = pins.filter(p => p.kind === 'hf-file' && p.pin.revision === h.revision && p.pin.path === h.files[0].path);
    assert.equal(rows.length, 1, id);
    assert.deepEqual([rows[0].pin.bytes, rows[0].pin.sha256, rows[0].status, rows[0].licence.spdx], [h.files[0].bytes, h.files[0].sha256, 'candidate', 'Apache-2.0'], id);
    assert.ok(rows[0].usedBy.some(u => u.path.endsWith('references/stacks/image.json')), id);
  }
  const commitRows = pins.filter(p => p.kind === 'git-commit' && p.pin.commit === WV_TEMPLATE_COMMIT);
  assert.equal(commitRows.length, 1, 'one row for the shared template commit');
  assert.ok(commitRows[0].checked.evidence.join().includes(birHelper(stack, WV_2B).workflow.sha256));
  assert.ok(commitRows[0].checked.evidence.join().includes('6ab1e7d2335a562542802bf6a6411c6ad64e17e9916b47f4b619bc1e3fdf2140'), 'the BiRefNet v1 evidence is kept');
});

// ------------------------------------------------------------------------------------------------ RMBG-3.0, a personal-only ComfyUI background-removal alternative (Plan 053)

const RMBG3 = 'image.helper.rmbg-3-int8';
const RMBG3_LABEL = 'RMBG-3.0 INT8 ConvRot (personal-only alternative, never the default pick)';
const RMBG3_REV = '63880aa074782b09e7ae17184960dfd6de70ab85';
const RMBG3_CC = 'CC BY-NC 4.0';
const RMBG3_CC_URL = 'https://creativecommons.org/licenses/by-nc/4.0/';
// The morning's ruling on the VAE (FLUX Non-Commercial License v2.1, needing acceptance), replaced the same day: kept here as the
// licence an older project record may still hold, and as the shape of a second non-commercial licence in the validation fixtures.
const RMBG3_FLUX = 'FLUX Non-Commercial License v2.1';
const RMBG3_FLUX_URL = 'https://github.com/black-forest-labs/flux2/blob/b56ac61450f56ea7d32374c2fa54e77a262067f6/model_licenses/LICENSE-FLUX-NON-COMMERICAL';
// The maintainer's ruling of 2026-12-11 that replaces it: the VAE file is under Apache-2.0, commercial use yes, no acceptance.
const RMBG3_VAE = 'Apache-2.0';
const RMBG3_VAE_URL = 'https://spdx.org/licenses/Apache-2.0.html';
const RMBG3_TEMPLATE_COMMIT = 'eabca39e45ea28b45ebba760e0d39aad3433acfb';
const RMBG3_TEMPLATE_SHA = '3b4cfc46e32398e2e8bf508e552cb6fd9e3a7fb529d15897bda2b60c08928974';
const RMBG3_PREFIX = 'Personal-only alternative for background removal: ';
const rmbg3Line = out => out.split('\n').find(l => l.startsWith(RMBG3_PREFIX)) ?? '';
const withoutRmbg3 = stack => { stack.helpers = stack.helpers.filter(h => h.id !== RMBG3); return stack; };

function rmbg3Project(dir, { use, topUse, accepted, omitImage = false } = {}, name = 'rmbg3-proj') {
  writeJson(dir, `${name}/media/project.json`, {
    triage: {
      ...(topUse === undefined ? {} : { use: topUse }),
      ...(omitImage ? {} : {
        image: {
          pick: 'A',
          answeredBy: 'user',
          ...(use === undefined ? {} : { use }),
          ...(accepted === undefined ? {} : { licenceAccepted: accepted }),
        },
      }),
    },
  });
  return name;
}

test('RMBG-3.0: validation accepts alternative and multi-licence helpers and refuses invalid shapes', () => {
  const errors = helpers => { const s = readJson(IMAGE); s.helpers = helpers; return lib.validateStack(s).join(); };
  const cc = { name: RMBG3_CC, url: RMBG3_CC_URL, commercial: 'no', condition: 'c', forbids: 'commercial use', needsAcceptance: true };
  const flux = { name: RMBG3_FLUX, url: RMBG3_FLUX_URL, commercial: 'no', condition: 'c2', forbids: 'commercial or production use', needsAcceptance: true };
  const alt = 'Personal-only alternative for background removal: fixture, never the default pick';
  const vaeFile = { path: 'vae/flux2-vae.safetensors', bytes: 336211292, sha256: 'c'.repeat(64) };
  const altFiles = [...fixtureBg().files, vaeFile];
  assert.equal(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, licences: { 'vae/flux2-vae.safetensors': flux }, files: altFiles })]), '');
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: '', licence: cc })]), /alternative must be a non-empty text/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: 5, licence: cc })]), /alternative must be a non-empty text/);
  assert.match(errors([{ ...fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc }), task: 'upscaling' }]), /alternative is only for ComfyUI background-removal and depth-estimation helpers/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, lane: undefined, minComfyui: undefined, minComfyuiReason: undefined })]), /alternative is only for ComfyUI background-removal and depth-estimation helpers/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, promptNote: 'x', licence: { ...cc, needsAcceptance: undefined, forbids: undefined } })]), /cannot have both promptNote and alternative/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt })]), /alternative needs a licence object/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, minComfyui: undefined, minComfyuiReason: undefined })]), /alternative needs an explicit minComfyui/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, licences: {} })]), /licences must be a non-empty object/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', licences: { 'vae/x.safetensors': flux } })]), /licences requires a primary licence object/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, licences: { 'vae/x.safetensors': { ...flux, forbids: undefined } } })]), /needs a forbids text/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, licences: { 'vae/x.safetensors': { ...flux, commercial: 'maybe' } } })]), /commercial must be yes, no, conditional or unclear/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, licences: { 'vae/x.safetensors': cc } })]), /duplicate licence name/);
  const free = { name: 'Apache-2.0', url: 'https://spdx.org/licenses/Apache-2.0.html', commercial: 'yes', condition: 'c' };
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', promptNote: 'x', licence: free, licences: { 'vae/x.safetensors': flux } })]), /promptNote needs a licence that asks for no acceptance/);

  // Rule 1a: a ComfyUI background-removal helper with a non-commercial licence must carry alternative.
  assert.match(errors([fixtureBg({ id: 'image.helper.nc', licence: cc })]), /non-commercial licence must carry alternative/);
  assert.match(errors([fixtureBg({ id: 'image.helper.nc', promptNote: 'x', licence: { ...cc, needsAcceptance: undefined, forbids: undefined } })]), /non-commercial licence must carry alternative/);
  assert.equal(errors([fixtureBg({ id: 'image.helper.nc', alternative: alt, licence: cc })]), '');

  // Rule 1b: a helper with alternative must have at least one licence with commercial "no".
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: free })]), /alternative needs at least one licence with commercial "no"/);
  assert.equal(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: free, licences: { 'vae/flux2-vae.safetensors': flux }, files: altFiles })]), '');

  // Rule 1d: the maintainer's "shown and accepted before use" does not hang on a data field: every non-commercial licence of an alternative needs acceptance.
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: { ...cc, needsAcceptance: undefined } })]), /every non-commercial licence of an alternative needs needsAcceptance/);
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, licences: { 'vae/flux2-vae.safetensors': { ...flux, needsAcceptance: undefined } }, files: altFiles })]), /every non-commercial licence of an alternative needs needsAcceptance/);
  assert.equal(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: { ...free, needsAcceptance: undefined }, licences: { 'vae/flux2-vae.safetensors': flux }, files: altFiles })]), '', 'a free licence beside them needs none');
  // Rule 1c: scoped licences is allowed only on a helper with alternative.
  assert.match(errors([fixtureBg({ id: 'image.helper.noalt', licence: free, licences: { 'vae/flux2-vae.safetensors': { ...free, name: 'MIT' } }, files: altFiles })]), /licences is only allowed on a helper with alternative/);
  assert.equal(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, licences: { 'vae/flux2-vae.safetensors': flux }, files: altFiles })]), '');

  // Rule 2: each scope key in licences must equal the path of one of the helper's pinned files.
  assert.match(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, licences: { 'vae/other.safetensors': flux }, files: altFiles })]), /licence scope vae\/other\.safetensors must match a pinned file path/);
  assert.equal(errors([fixtureBg({ id: 'image.helper.alt', alternative: alt, licence: cc, licences: { 'vae/flux2-vae.safetensors': flux }, files: altFiles })]), '');
});

test('RMBG-3.0: the shipped stack pins the three INT8 ConvRot files, one licence to accept, the VAE under Apache-2.0 and the template, with no BF16 or pickle files', () => {
  const stack = readJson(IMAGE);
  assert.deepEqual(lib.validateStack(stack), []);
  const h = birHelper(stack, RMBG3);
  assert.ok(h, 'rmbg-3-int8 helper is present');
  assert.deepEqual([h.task, h.lane, h.status, h.source, h.revision, h.minComfyui, h.readOn],
    ['background-removal', 'comfyui', 'candidate', 'briaai/RMBG-3.0-Comfy', RMBG3_REV, '>=0.46.0', '2026-12-11']);
  assert.equal(h.label, RMBG3_LABEL);
  assert.match(h.alternative, /alternative/i);
  assert.match(h.alternative, /never the default pick/i);
  assert.match(h.minComfyuiReason, /0\.46\.0/);
  assert.match(h.minComfyuiReason, /https:\/\/docs\.comfy\.org\/tutorials\/utility\/rmbg-3-0/);
  assert.deepEqual(h.files, [
    { path: 'diffusion_models/rmbg3_int8_convrot.safetensors', bytes: 8408562474, sha256: 'bc29b9a87ed378596c5ca5bc0c5bdfaa8aabc8415d33f3c767f9a3cbd9fd566d' },
    { path: 'text_encoders/qwen3vl_4b_int8_convrot.safetensors', bytes: 4858559240, sha256: '32de113cbf8282b02cbff0794b637b9d6676da09314a1db5a30bcea9bf4ee01c' },
    { path: 'vae/flux2-vae.safetensors', bytes: 336211292, sha256: '868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3' },
  ]);
  assert.equal(lib.packageBytes(h), 13603333006);
  assert.equal(Math.round(lib.memoryNeedGiB(h) * 100) / 100, 16.84);
  for (const helper of stack.helpers.filter(x => x.source === 'briaai/RMBG-3.0-Comfy')) {
    for (const f of helper.files) assert.doesNotMatch(f.path, /bf16/i, 'the BF16 files are not pinned');
  }
  const licences = lib.helperLicences(h);
  assert.equal(licences.length, 2);
  const [cc, vae] = licences;
  assert.deepEqual([cc.licence.name, cc.licence.url, cc.licence.commercial, cc.licence.needsAcceptance], [RMBG3_CC, RMBG3_CC_URL, 'no', true]);
  assert.match(cc.licence.forbids, /commercial use without a separate agreement with Bria/);
  assert.match(cc.licence.condition, /cc-by-nc-4\.0/);
  // The VAE keeps a scoped licence so the record says what the ruling rests on; it asks for no acceptance and forbids nothing.
  assert.deepEqual([vae.scope, vae.licence.name, vae.licence.url, vae.licence.commercial, vae.licence.needsAcceptance, vae.licence.forbids],
    ['vae/flux2-vae.safetensors', RMBG3_VAE, RMBG3_VAE_URL, 'yes', undefined, undefined]);
  assert.deepEqual(lib.helperLicences(h).filter(({ licence }) => licence.needsAcceptance === true).map(({ licence }) => licence.name), [RMBG3_CC], 'one licence to accept');
  const c = vae.licence.condition;
  assert.ok(c.startsWith('The maintainer ruled on 2026-12-11 that this file is under Apache-2.0, replacing the ruling of the same morning (FLUX Non-Commercial License v2.1).'), c);
  assert.ok(c.includes('50fe5162777813d869182b139e83b10743caef15'), 'README revision');
  assert.ok(c.includes('"The autoencoder is released under Apache 2.0"'), 'README sentence, quoted');
  assert.ok(c.includes('868fe7b343cc8f3a19dbcfcafbc3d5f888802be3f89bd81b65b3621a066ce8f3'), 'the linked file hash');
  assert.ok(c.includes('e8af80c9dd820ab07ee4171d024f03e5c4b3024b'), 'FLUX.2-dev revision of the signed-in listing');
  assert.match(c, /signed-in listing[^\n]*cannot be seen by an anonymous reader/);
  assert.match(c, /Not established: whether BFL means the grant to hold for copies inside other packages/);
  assert.doesNotMatch(c, /not a shown identity|revocable/);
  assert.deepEqual([h.workflow.repo, h.workflow.revision, h.workflow.templates, h.workflow.sha256, h.workflow.licence, h.workflow.customNodes, h.workflow.source, h.workflow.readOn],
    ['Comfy-Org/workflow_templates', RMBG3_TEMPLATE_COMMIT, ['templates/utility_rmbg3_remove_background.json'], RMBG3_TEMPLATE_SHA, 'MIT', [], 'https://docs.comfy.org/tutorials/utility/rmbg-3-0', '2026-12-11']);
});

test('RMBG-3.0: lookup output after dropping RMBG-3.0 line(s) is byte-identical to output without RMBG-3.0 on every sheet fixture at 0.48.0, 0.47.0, and absent (with and without install)', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const without = writeJson(dir, 'image-no-rmbg3.json', withoutRmbg3(readJson(IMAGE)));
  const sheetsDir = path.join(path.dirname(sheetPath('nvidia-24')));
  const sheetFiles = fs.readdirSync(sheetsDir).filter(f => f.endsWith('.json')).sort();
  assert.ok(sheetFiles.length >= 6, 'reads every sheet fixture');
  const dropRmbg3 = out => out.split('\n').filter(l => !l.startsWith(RMBG3_PREFIX)).join('\n');
  const birAccepted = [BIR_V2, BIR_HRSOD, BIR_COD].map(entry => ({ entry, licence: DINOV3, on: '2026-12-11' }));
  const bothAccepted = [
    { entry: RMBG3, licence: RMBG3_CC, on: '2026-12-11' },
    { entry: RMBG3, licence: RMBG3_FLUX, on: '2026-12-11' },
  ];
  fs.mkdirSync(path.join(dir, 'rmbg3-id-norecord'));
  const personalBirProj = rmbg3Project(dir, { use: 'personal', accepted: birAccepted }, 'rmbg3-id-personal-bir');
  const personalAllProj = rmbg3Project(dir, { use: 'personal', accepted: [...birAccepted, ...bothAccepted] }, 'rmbg3-id-personal');
  const companyProj = rmbg3Project(dir, { use: 'company', accepted: [...birAccepted, ...bothAccepted] }, 'rmbg3-id-company');
  const comfyStates = [
    ['0.48.0', { status: 'found', via: 'folder', version: '0.48.0' }, []],
    ['0.47.0', { status: 'found', via: 'folder', version: '0.47.0' }, []],
    ['absent', { status: 'not found', via: null, version: null }, []],
    ['absent-install', { status: 'not found', via: null, version: null }, ['--allow-comfyui-install']],
  ];
  const projectStates = [
    ['no-project', []],
    ['no-record', ['--project', 'rmbg3-id-norecord']],
    ['personal-bir-v2', ['--project', personalBirProj]],
    ['personal-all', ['--project', personalAllProj]],
    ['company', ['--project', companyProj]],
  ];
  const stack = readJson(IMAGE);
  for (const file of sheetFiles) {
    const baseSheet = readJson(path.join(sheetsDir, file));
    for (const [label, comfy, comfyArgs] of comfyStates) {
      const sheet = structuredClone(baseSheet);
      sheet.comfyui = comfy;
      assert.equal(lib.fitComfyHelpers(stack.helpers, sheet, 'background-removal').some(h => h.id === RMBG3), false, `${file} ${label}: fitComfyHelpers main excludes RMBG-3.0`);
      const writtenSheet = writeJson(dir, `cmp-${file}-${label}`, sheet);
      for (const [projName, projArgs] of projectStates) {
        const extra = [...comfyArgs, ...projArgs];
        const withOut = await birLookup(deps, writtenSheet, extra);
        const withoutOut = await birLookup(deps, writtenSheet, extra, without);
        assert.equal(dropRmbg3(withOut), withoutOut, `${file} ${label} ${projName}: full lookup byte-identical after dropping RMBG-3.0`);
      }
    }
  }
  // Even when RMBG-3.0 is the only ComfyUI background-removal helper in a stack, the plain BiRefNet pick stays.
  const onlyRmbg3 = stack.helpers.filter(h => h.id === RMBG3 || (!h.lane && h.task === 'background-removal'));
  const sheet24 = readJson(sheetPath('nvidia-24'));
  sheet24.comfyui = { status: 'found', via: 'folder', version: '0.48.0' };
  const picks = triage.renderHelperPicks(onlyRmbg3, sheet24, false, stack.runtimes, { use: 'personal', licenceAccepted: bothAccepted });
  assert.equal(picks[0], LAMEBG);
  assert.ok(picks[1].startsWith(RMBG3_PREFIX), picks[1]);
});

test('RMBG-3.0: heuristic fit (~16.84 GiB) and ComfyUI floor (>=0.46.0) control when the alternative line appears', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const proj = rmbg3Project(dir, { use: 'personal' }, 'fit-personal');
  for (const version of ['0.48.0', '0.46.0']) {
    const out = await birLookup(deps, birSheet(dir, `rmbg3-${version}`, { fixture: 'nvidia-24', comfy: { status: 'found', via: 'folder', version } }), ['--project', proj]);
    assert.ok(rmbg3Line(out).startsWith(RMBG3_PREFIX), `${version}: offered`);
  }
  for (const [name, comfy] of [['045', { status: 'found', via: 'folder', version: '0.45.0' }], ['null', { status: 'found', via: 'desktop app', version: null }], ['absent', { status: 'not found', via: null, version: null }]]) {
    const out = await birLookup(deps, birSheet(dir, `rmbg3-no-${name}`, { fixture: 'nvidia-24', comfy }), ['--project', proj]);
    assert.equal(rmbg3Line(out), '', name);
    assert.doesNotMatch(out, /RMBG-3\.0/, name);
  }
  const absent = birSheet(dir, 'rmbg3-install', { fixture: 'nvidia-24', comfy: { status: 'not found', via: null, version: null } });
  const offered = await birLookup(deps, absent, ['--allow-comfyui-install', '--project', proj]);
  assert.ok(rmbg3Line(offered).startsWith(RMBG3_PREFIX), 'offered with install step');
  assert.equal(offered.split('Install the current ComfyUI release from Comfy-Org/ComfyUI').length - 1, 1, 'install step printed once');
  for (const fixture of ['nvidia-12', 'nvidia-8', 'apple-silicon-16', 'cpu-only-16']) {
    const out = await birLookup(deps, birSheet(dir, `rmbg3-small-${fixture}`, { fixture }), ['--project', proj]);
    assert.equal(rmbg3Line(out), '', fixture);
  }
  const sixteen = birSheet(dir, 'rmbg3-16gb', { fixture: 'nvidia-24', vramGiB: 16 });
  assert.equal(rmbg3Line(await birLookup(deps, sixteen, ['--project', proj])), '', '16 GB does not meet 16.84 GiB heuristic');
  const twenty = birSheet(dir, 'rmbg3-20gb', { fixture: 'nvidia-24', vramGiB: 20 });
  assert.ok(rmbg3Line(await birLookup(deps, twenty, ['--project', proj])).startsWith(RMBG3_PREFIX), '20 GB meets 16.84 GiB heuristic');
  const tightDisk = readJson(sheetPath('nvidia-24'));
  tightDisk.comfyui = { status: 'found', via: 'folder', version: '0.48.0' };
  tightDisk.freeDiskGiB = 15;
  assert.equal(rmbg3Line(await birLookup(deps, writeJson(dir, 'rmbg3-disk.json', tightDisk), ['--project', proj])), '', 'disk < 1.2 * bytes does not fit');

  // Pin the exact set of shipped test machine sheets where RMBG-3.0 appears at ComfyUI 0.48.0 in a personal project with its licence accepted (the record also holds the morning's VAE acceptance, which does no harm).
  const acceptedProj = rmbg3Project(dir, {
    use: 'personal',
    accepted: [{ entry: RMBG3, licence: RMBG3_CC, on: '2026-12-11' }, { entry: RMBG3, licence: RMBG3_FLUX, on: '2026-12-11' }],
  }, 'fit-accepted');
  const sheetsDir = path.dirname(sheetPath('nvidia-24'));
  const shownOn = [];
  for (const file of fs.readdirSync(sheetsDir).filter(f => f.endsWith('.json')).sort()) {
    const name = file.slice(0, -5);
    const out = await birLookup(deps, birSheet(dir, `fit-all-${name}`, { fixture: name }), ['--project', acceptedProj]);
    if (rmbg3Line(out)) shownOn.push(name);
  }
  assert.deepEqual(shownOn, ['apple-silicon-32', 'apple-silicon-64', 'nvidia-24']);
});

test('RMBG-3.0: personal project asks for one acceptance (CC BY-NC 4.0), link first, and an older record holding the old VAE acceptance does no harm', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheet = birSheet(dir, 'rmbg3-acc', { fixture: 'nvidia-24' });
  const accCc = { entry: RMBG3, licence: RMBG3_CC, on: '2026-12-11' };
  const accFlux = { entry: RMBG3, licence: RMBG3_FLUX, on: '2026-12-11' };
  const before = rmbg3Line(await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'personal' }, 'acc-none')]));
  assert.equal(
    before,
    `${RMBG3_PREFIX}${RMBG3_LABEL} with ComfyUI (fit heuristic, unverified) is not ready to use until the user has accepted its CC BY-NC 4.0 (${RMBG3_CC_URL}), which forbids commercial use without a separate agreement with Bria; record one acceptance per licence (entry ${RMBG3}) only on the user's own yes, and a timeout or no answer records nothing. See the helper card for use.`,
  );
  assert.ok(before.indexOf(RMBG3_CC_URL) < before.indexOf('commercial use without a separate agreement with Bria'));
  assert.doesNotMatch(before, /FLUX|Apache|licences:/);
  assert.doesNotMatch(before, STEP_ID);

  const ready = `${RMBG3_PREFIX}${RMBG3_LABEL} with ComfyUI (fit heuristic, unverified). Licence: CC BY-NC 4.0 (${RMBG3_CC_URL}), accepted 2026-12-11. See the helper card for use.`;
  const onlyCc = rmbg3Line(await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'personal', accepted: [accCc] }, 'acc-cc')]));
  assert.equal(onlyCc, ready, 'the one CC BY-NC 4.0 acceptance makes it ready');

  // A record written under the morning's ruling holds a second acceptance for the VAE; it neither blocks nor stands in for the one asked.
  const onlyFlux = rmbg3Line(await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'personal', accepted: [accFlux] }, 'acc-flux')]));
  assert.equal(onlyFlux, before, 'the old VAE acceptance alone does not make it ready and is not shown');
  const both = rmbg3Line(await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'personal', accepted: [accCc, accFlux] }, 'acc-both')]));
  assert.equal(both, ready, 'the old VAE acceptance beside the CC one changes nothing');

  for (const [name, list] of [
    ['wrong-id', [{ ...accCc, entry: 'image.helper.other' }, accFlux]],
    ['bad-date', [{ ...accCc, on: '2026-02-30' }, accFlux]],
  ]) {
    const partial = rmbg3Line(await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'personal', accepted: list }, `acc-${name}`)]));
    assert.equal(partial, before, name);
  }
});

// No shipped row has two licences to accept since the VAE ruling, but the lookup's several-licence lines still exist: pin them on a
// test-only copy of the stack whose RMBG-3.0 VAE carries a second non-commercial licence that needs acceptance (never in image.json).
test('Several licences to accept: a test-only helper with two non-commercial licences gets the plural lines, link first, and the plural company refusal', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheet = birSheet(dir, 'two-lic', { fixture: 'nvidia-24' });
  const stack = readJson(IMAGE);
  const fluxForbids = 'commercial or production purposes, military purposes, surveillance, biometric processing, unlawful content, and using outputs to train a model that competes with FLUX';
  birHelper(stack, RMBG3).licences['vae/flux2-vae.safetensors'] = {
    name: RMBG3_FLUX, url: RMBG3_FLUX_URL, commercial: 'no', condition: 'test-only second licence', forbids: fluxForbids, needsAcceptance: true,
  };
  assert.deepEqual(lib.validateStack(stack), []);
  const twoLic = writeJson(dir, 'image-two-licences.json', stack);
  const line = async (name, opts) => rmbg3Line(await birLookup(deps, sheet, ['--project', rmbg3Project(dir, opts, name)], twoLic));
  const accCc = { entry: RMBG3, licence: RMBG3_CC, on: '2026-12-11' };
  const accFlux = { entry: RMBG3, licence: RMBG3_FLUX, on: '2026-12-11' };

  const before = await line('two-none', { use: 'personal' });
  assert.equal(
    before,
    `${RMBG3_PREFIX}${RMBG3_LABEL} with ComfyUI (fit heuristic, unverified) is not ready to use until the user has accepted its licences: CC BY-NC 4.0 (${RMBG3_CC_URL}), which forbids commercial use without a separate agreement with Bria; and FLUX Non-Commercial License v2.1 (${RMBG3_FLUX_URL}), which forbids ${fluxForbids}; record one acceptance per licence (entry ${RMBG3}) only on the user's own yes, and a timeout or no answer records nothing. See the helper card for use.`,
  );
  assert.ok(before.indexOf(RMBG3_CC_URL) < before.indexOf('commercial use without a separate agreement with Bria'));
  assert.ok(before.indexOf(RMBG3_FLUX_URL) < before.indexOf('commercial or production purposes'));

  const onlyCc = await line('two-cc', { use: 'personal', accepted: [accCc] });
  assert.match(onlyCc, /is not ready to use until the user has accepted its FLUX Non-Commercial License v2\.1/);
  assert.ok(onlyCc.includes(`Already accepted: CC BY-NC 4.0 (${RMBG3_CC_URL}), accepted 2026-12-11.`));
  const onlyFlux = await line('two-flux', { use: 'personal', accepted: [accFlux] });
  assert.match(onlyFlux, /is not ready to use until the user has accepted its CC BY-NC 4\.0/);
  assert.ok(onlyFlux.includes(`Already accepted: FLUX Non-Commercial License v2.1 (${RMBG3_FLUX_URL}), accepted 2026-12-11.`));

  const after = await line('two-both', { use: 'personal', accepted: [accCc, accFlux] });
  assert.equal(
    after,
    `${RMBG3_PREFIX}${RMBG3_LABEL} with ComfyUI (fit heuristic, unverified). Licences: CC BY-NC 4.0 (${RMBG3_CC_URL}), accepted 2026-12-11; FLUX Non-Commercial License v2.1 (${RMBG3_FLUX_URL}), accepted 2026-12-11. See the helper card for use.`,
  );

  const company = await line('two-company', { use: 'company', accepted: [accCc, accFlux] });
  assert.equal(
    company,
    `${RMBG3_PREFIX}The licences CC BY-NC 4.0 and FLUX Non-Commercial License v2.1 of ${RMBG3_LABEL} do not allow company use, so it is not offered for company projects.`,
  );
});

test('RMBG-3.0: company-use refusal blocks non-commercial helpers on company projects and withholds them when use is missing, without affecting BiRefNet v2 or WeVisOne-VL', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheet = birSheet(dir, 'rmbg3-use', { fixture: 'nvidia-24' });
  const birAccepted = [BIR_V2, BIR_HRSOD, BIR_COD].map(entry => ({ entry, licence: DINOV3, on: '2026-12-11' }));
  const allAccepted = [...birAccepted, { entry: RMBG3, licence: RMBG3_CC, on: '2026-12-11' }, { entry: RMBG3, licence: RMBG3_FLUX, on: '2026-12-11' }];

  const companyOut = await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'company', accepted: birAccepted }, 'use-co')]);
  const companyLine = rmbg3Line(companyOut);
  assert.equal(
    companyLine,
    `${RMBG3_PREFIX}The licence CC BY-NC 4.0 of ${RMBG3_LABEL} does not allow company use, so it is not offered for company projects.`,
  );
  assert.doesNotMatch(companyLine, /is not ready to use|https:\/\//, 'company project is refused before licences are shown');
  assert.ok(lineOf(companyOut, 'Background removal').startsWith(BIR_READY), 'BiRefNet v2 unaffected by company refusal');
  assert.equal(wvLine(companyOut), WV_BOTH_LINE, 'WeVisOne-VL unaffected by company refusal');

  const companyAcceptedOut = await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'company', accepted: allAccepted }, 'use-co-acc')]);
  assert.equal(rmbg3Line(companyAcceptedOut), companyLine, 'accepted licences do not bypass company refusal');

  const staleOut = await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'personal', topUse: 'company', accepted: allAccepted }, 'use-stale')]);
  assert.equal(rmbg3Line(staleOut), companyLine, 'top-level triage.use=company overrides stale per-modality personal answer');

  const topOnlyCo = await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { topUse: 'company', omitImage: true }, 'use-top-co')]);
  assert.equal(rmbg3Line(topOnlyCo), companyLine, 'top-level triage.use=company refuses even without triage.image');

  const topCoMalformed = await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'trial', topUse: 'company', accepted: allAccepted }, 'use-top-co-bad')]);
  assert.equal(rmbg3Line(topCoMalformed), companyLine, 'top-level triage.use=company wins even with malformed per-modality use');

  const topOnlyPersonal = await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { topUse: 'personal', omitImage: true }, 'use-top-pe')]);
  assert.match(rmbg3Line(topOnlyPersonal), /is not ready to use/, 'top-level triage.use=personal offers RMBG-3.0');

  fs.mkdirSync(path.join(dir, 'empty-proj'));
  fs.mkdirSync(path.join(dir, 'bad-json', 'media'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'bad-json', 'media', 'project.json'), '{not valid json', 'utf8');
  const noProjBg = lineOf(await birLookup(deps, sheet, []), 'Background removal');
  for (const [name, extra] of [
    ['no-project', []],
    ['empty-folder', ['--project', 'empty-proj']],
    ['bad-json', ['--project', 'bad-json']],
    ['missing-use', ['--project', rmbg3Project(dir, {}, 'use-missing')]],
    ['invalid-use', ['--project', rmbg3Project(dir, { use: 'trial' }, 'use-invalid')]],
  ]) {
    const out = await birLookup(deps, sheet, extra);
    assert.equal(rmbg3Line(out), '', `${name}: missing, malformed or invalid use does not offer RMBG-3.0`);
    assert.equal(lineOf(out, 'Background removal'), noProjBg, `${name}: BiRefNet line unchanged`);
  }

  const stack = readJson(IMAGE);
  const rmbg3 = birHelper(stack, RMBG3);
  const v2 = birHelper(stack, BIR_V2);
  const wv = birHelper(stack, WV_2B);
  assert.equal(lib.helperCompanyUseProblem(rmbg3, { use: 'company' }, null)?.kind, 'company');
  assert.equal(lib.helperCompanyUseProblem(rmbg3, { use: 'trial' }, { use: 'company' })?.kind, 'company');
  assert.equal(lib.helperCompanyUseProblem(rmbg3, { use: 'personal' }, null), null);
  assert.equal(lib.helperCompanyUseProblem(rmbg3, {}, null)?.kind, 'missing');
  assert.equal(lib.helperCompanyUseProblem(v2, { use: 'company' }, null), null);
  assert.equal(lib.helperCompanyUseProblem(wv, { use: 'company' }, null), null);
});

test('RMBG-3.0: generated image page, helper card, asking.md and tested-pins.json match the stack', () => {
  const stack = readJson(IMAGE);
  const page = triage.renderStackPage(stack);
  const bullet = page.split('\n').find(l => l.startsWith(`- **${RMBG3_LABEL}**`));
  assert.ok(bullet, 'image.md bullet for RMBG-3.0');
  assert.ok(bullet.includes('ComfyUI lane. Floor: ComfyUI version 0.46.0 or newer.'));
  assert.ok(bullet.includes('Licence: CC BY-NC 4.0, commercial use no.'));
  assert.ok(bullet.includes(`Licence of \`vae/flux2-vae.safetensors\`: ${RMBG3_VAE}, commercial use yes.`));
  assert.ok(bullet.includes(RMBG3_CC_URL) && bullet.includes(RMBG3_VAE_URL));
  assert.ok(!bullet.includes(`${RMBG3_FLUX}, commercial use no`) && !bullet.includes(RMBG3_FLUX_URL), 'the old VAE ruling is named only as the one replaced');
  assert.equal(bullet.split(`Needs the user's recorded acceptance (id \`${RMBG3}\`) before it is used.`).length - 1, 1);
  assert.ok(bullet.includes(`https://github.com/Comfy-Org/workflow_templates/blob/${RMBG3_TEMPLATE_COMMIT}/templates/utility_rmbg3_remove_background.json`));
  for (const f of birHelper(stack, RMBG3).files) {
    assert.ok(bullet.includes(`\`${f.path}\` (${f.bytes} bytes, SHA-256 ${f.sha256})`), f.path);
  }

  const read = rel => fs.readFileSync(path.join(path.dirname(IMAGE), '..', rel), 'utf8').replace(/\r\n/g, '\n');
  const helpers = read('helpers.md');
  assert.match(helpers, /RMBG-2\.0 is never used\./);
  assert.match(helpers, /### ComfyUI lane \(RMBG-3\.0, an alternative for personal projects\)/);
  for (const text of [
    'soft alpha matte', 'good on hair and fine edges', 'unverified here', 'never the default pick', 'company projects are refused',
    RMBG3_CC, RMBG3_CC_URL, RMBG3_REV, '50fe5162777813d869182b139e83b10743caef15', 'cannot be seen by an anonymous reader',
    'diffusion_models/rmbg3_int8_convrot.safetensors', 'text_encoders/qwen3vl_4b_int8_convrot.safetensors', 'vae/flux2-vae.safetensors',
    'BF16 files', 'INT8 ConvRot comes first', '0.46.0', 'TextGenerateV2', 'TextEncodeFibo2', 'ComfySwitchNode',
    'utility_rmbg3_remove_background.json', RMBG3_TEMPLATE_SHA, 'BriaRemoveImageBackground', '16.84 GiB',
    'apple-silicon-32', 'apple-silicon-64', 'nvidia-24', '20 GB card', 'Nothing has run',
  ]) {
    assert.ok(helpers.includes(text), `helpers.md: ${text}`);
  }
  // No sentence may still say two licences, or show the morning's VAE ruling as a licence to accept.
  const rmbgStart = helpers.indexOf('### ComfyUI lane (RMBG-3.0');
  const rmbgEnd = helpers.indexOf('\n### ', rmbgStart + 1);
  const rmbgCard = helpers.slice(rmbgStart, rmbgEnd === -1 ? undefined : rmbgEnd);
  assert.doesNotMatch(rmbgCard, /two (non-commercial )?licences|both licences|per licence/);
  assert.ok(!rmbgCard.includes(`[${RMBG3_FLUX}]`) && !rmbgCard.includes(RMBG3_FLUX_URL), 'the morning\'s VAE licence is not linked as a licence of the file');
  assert.ok(rmbgCard.includes(`[${RMBG3_VAE}](${RMBG3_VAE_URL}) (\`commercial: "yes"\`, no acceptance)`), 'the VAE bullet links Apache-2.0, no acceptance');

  const asking = read('asking.md');
  assert.match(asking, /non-commercial licence is offered for personal projects only[^\n]*use answer \(`use`, recorded in the triage\) decides it, and a company project is refused before any licence is shown\./);
  assert.doesNotMatch(asking, /RMBG-3\.0\) records one acceptance per licence|several licences \(such as RMBG-3\.0\)/);
  assert.ok(asking.includes('RMBG-3.0 needs one, for CC BY-NC 4.0.'), 'asking.md names the one acceptance RMBG-3.0 needs');

  const pins = readJson(fileURLToPath(new URL('../../registry/tested-pins.json', import.meta.url))).entries;
  const h = birHelper(stack, RMBG3);
  for (const f of h.files) {
    const rows = pins.filter(p => p.kind === 'hf-file' && p.name === 'briaai/RMBG-3.0-Comfy' && p.pin.revision === h.revision && p.pin.path === f.path);
    assert.equal(rows.length, 1, f.path);
    assert.deepEqual([rows[0].pin.bytes, rows[0].pin.sha256, rows[0].status], [f.bytes, f.sha256, 'candidate'], f.path);
    assert.ok(rows[0].usedBy.some(u => u.path.endsWith('references/stacks/image.json')), f.path);
  }
  const vaeRow = pins.find(p => p.id === 'rmbg-3-int8-vae-comfy');
  assert.equal(vaeRow.licence.spdx, 'Apache-2.0', 'the register records the VAE under Apache-2.0');
  assert.doesNotMatch(vaeRow.licence.note, /FLUX Non-Commercial License v2\.1 \(https|Non-commercial and non-production use only/);
  const commitRows = pins.filter(p => p.kind === 'git-commit' && p.pin.commit === RMBG3_TEMPLATE_COMMIT);
  assert.equal(commitRows.length, 1, 'still one row for shared eabca39e commit');
  assert.ok(commitRows[0].checked.evidence.join().includes(RMBG3_TEMPLATE_SHA));
  assert.ok(commitRows[0].checked.evidence.join().includes('6ab1e7d2335a562542802bf6a6411c6ad64e17e9916b47f4b619bc1e3fdf2140'));
  assert.ok(commitRows[0].checked.evidence.join().includes('78b7825baabe3330bb4e04a922976daccb60a90b53ecfc88321c0c0d722614f6'));
});

const DEPTH_TASK = 'depth-estimation';
const DEPTH_MONO = 'Depth Anything 3 Mono-Large';
const DEPTH_STEM = `Depth estimation: ${DEPTH_MONO} with ComfyUI (fit heuristic, unverified)`;
const DEPTH_ALSO = 'for depth in metres, Depth Anything 3 Metric-Large';
const DEPTH_CARD = 'See the helper card for use.';
const DEPTH_READY = `${DEPTH_STEM}; ${DEPTH_ALSO}. ${DEPTH_CARD}`;
const depthHelpers = stack => stack.helpers.filter(h => h.task === DEPTH_TASK && !h.alternative);

test('Depth estimation accepts a ComfyUI helper, allows personal-only alternatives and keeps promptNote out', () => {
  const stack = readJson(IMAGE);
  const licence = { name: 'Apache-2.0', url: 'https://spdx.org/licenses/Apache-2.0.html', commercial: 'yes', condition: 'fixture licence' };
  const helper = fixtureBg({ task: DEPTH_TASK, id: 'image.helper.fixture', licence });
  const errors = overrides => {
    stack.helpers = [{ ...helper, ...overrides }];
    return lib.validateStack(stack).join();
  };
  assert.equal(errors({}), '');
  assert.equal(errors({ pilots: [{ machineClass: 'nvidia-24gb', on: '2026-12-11', evidence: 'fixture only' }] }), '');
  for (const lane of ['stable-diffusion-cpp', undefined]) assert.match(errors({ lane }), /invalid lane/);
  assert.match(errors({ promptNote: 'fixture prompt' }), /promptNote is only for ComfyUI background-removal/);
  assert.match(errors({ alternative: 'fixture alternative' }), /alternative needs at least one licence with commercial "no"/);
  const nc = { ...licence, commercial: 'no', forbids: 'fixture restriction', needsAcceptance: true };
  assert.equal(errors({ alternative: 'fixture alternative', licence: nc }), '', 'a non-commercial depth helper may be a personal-only alternative');
  assert.match(errors({ licences: { [helper.files[0].path]: { ...licence, name: 'Other' } } }), /licences is only allowed/);
  assert.match(errors({ licence: { ...licence, needsAcceptance: true, forbids: 'fixture restriction' } }), /needsAcceptance is enforced only for ComfyUI background-removal helpers and ComfyUI personal-only alternatives/);
});

test('Non-commercial depth helpers must carry alternative', () => {
  const stack = readJson(IMAGE);
  const helper = depthHelpers(stack)[0];
  helper.licence.commercial = 'no';
  assert.deepEqual(lib.validateStack(stack), [
    `helper ${helper.label}: a ComfyUI helper with a non-commercial licence must carry alternative`,
  ]);
});

test('Non-commercial depth helpers can be personal-only alternatives when every such licence needs acceptance', () => {
  const stack = readJson(IMAGE);
  const helper = depthHelpers(stack)[0];
  helper.licence.commercial = 'no';
  helper.alternative = 'Personal-only alternative';
  assert.match(lib.validateStack(stack).join(), /every non-commercial licence of an alternative needs needsAcceptance/);
  Object.assign(helper.licence, { forbids: 'fixture restriction', needsAcceptance: true });
  assert.deepEqual(lib.validateStack(stack), []);
});

test('Personal-only alternative tasks require both a listed task and the ComfyUI lane', () => {
  assert.equal(lib.alternativeTask(fixtureBg()), true);
  assert.equal(lib.alternativeTask(fixtureBg({ task: DEPTH_TASK })), true);
  assert.equal(lib.alternativeTask(fixtureBg({ task: 'upscaling' })), false);
  assert.equal(lib.alternativeTask(fixtureBg({ lane: undefined })), false);
});

test('Depth estimation accepts one ComfyUI workflow template and upscaling still refuses a workflow', () => {
  const stack = readJson(IMAGE);
  const workflow = birHelper(stack, BIR_V1).workflow;
  const helper = fixtureBg({ task: DEPTH_TASK, workflow });
  stack.helpers = [helper];
  assert.deepEqual(lib.validateStack(stack), []);
  helper.task = 'upscaling';
  assert.match(lib.validateStack(stack).join(), /workflow is only for ComfyUI background-removal and depth-estimation helpers/);
  helper.task = DEPTH_TASK;
  workflow.templates.push('templates/extra.json');
  assert.match(lib.validateStack(stack).join(), /exactly one template path/);
});

test('Depth estimation pins four single-file candidates and only Mono-Large pins the template', () => {
  const stack = readJson(IMAGE);
  const depth = depthHelpers(stack);
  assert.deepEqual(depth.map(h => h.label), [DEPTH_MONO, 'Depth Anything 3 Base', 'Depth Anything 3 Small', 'Depth Anything 3 Metric-Large (depth in metres)']);
  assert.deepEqual(stack.helpers.filter(h => h.source === 'Comfy-Org/Depth-Anything-3'), depth);
  assert.deepEqual(depth.map(h => h.files.length), [1, 1, 1, 1]);
  assert.deepEqual(depth.map(h => lib.round2(lib.memoryNeedGiB(h))), [2.56, 1.63, 1.16, 2.56]);
  const pins = readJson(fileURLToPath(new URL('../../registry/tested-pins.json', import.meta.url))).entries;
  const rows = pins.filter(p => p.kind === 'hf-file' && p.name === 'Comfy-Org/Depth-Anything-3');
  assert.equal(rows.length, 4);
  for (const h of depth) {
    assert.equal(h.revision, '8265be070134dc7459217308cdc03109bde199b0');
    assert.equal(h.minComfyui, '>=0.25.0');
    assert.equal(h.licence.name, 'Apache-2.0');
    assert.equal(h.licence.commercial, 'yes');
    assert.equal(h.pilots, undefined);
    const row = rows.find(p => p.pin.path === h.files[0].path);
    assert.deepEqual(row?.pin, { revision: h.revision, ...h.files[0] });
    assert.equal(row.status, 'candidate');
  }
  assert.deepEqual(depth.filter(h => h.workflow).map(h => h.label), [DEPTH_MONO]);
  const w = depth[0].workflow;
  assert.deepEqual(w.templates, ['templates/utility_depth_anything3_image_depth_estimation.json']);
  assert.equal(w.sha256, '42666ae9745bffa7dc5593a610cd2d642e6edfb034aa8436794ceb5159881020');
  const templateRows = pins.filter(p => p.kind === 'git-commit' && p.pin.commit === w.revision);
  assert.equal(templateRows.length, 1);
  assert.ok(templateRows[0].checked.evidence.some(e => e.includes(w.templates[0]) && e.includes(w.sha256)));
});

test('Depth estimation generated image page and helper card describe the four pinned files', () => {
  const page = triage.renderStackPage(readJson(IMAGE));
  const bullets = page.split('\n').filter(line => line.startsWith('- **Depth Anything 3 '));
  const files = [
    ['Mono-Large', 'mono_large', 1336748056, '9b44eda5bedba5b4e125686fdb79d1db309c1b9785277576eb930f885b008f96'],
    ['Base', 'base', 541524124, '418c0d2ea857e2d1215fa51baa46833f499a62eb2400ec63d337aa20d326414f'],
    ['Small', 'small', 137254980, '9c0a53d157c5b315d4c82908a43d93eeaa3a9ac3de9d15c2b4242ef46b5508ad'],
    ['Metric-Large (depth in metres)', 'metric_large', 1336748056, 'b6eac00c060931fb15a97c1ba77d2e49d866b83ff7da631289279b3c1c0c99c8'],
  ];
  assert.equal(bullets.length, files.length);
  for (const [label, variant, bytes, sha] of files) {
    const bullet = bullets.find(line => line.startsWith(`- **Depth Anything 3 ${label}**`));
    assert.ok(bullet, label);
    assert.ok(bullet.includes('ComfyUI lane. Floor: ComfyUI version 0.25.0 or newer. Licence: Apache-2.0, commercial use yes.'), label);
    assert.ok(bullet.includes(`\`geometry_estimation/depth_anything_3_${variant}.safetensors\` (${bytes} bytes, SHA-256 ${sha})`), label);
    if (variant === 'mono_large') {
      assert.ok(bullet.includes('https://github.com/Comfy-Org/workflow_templates/blob/eabca39e45ea28b45ebba760e0d39aad3433acfb/templates/utility_depth_anything3_image_depth_estimation.json), SHA-256 42666ae9745bffa7...'));
    } else {
      assert.doesNotMatch(bullet, /Pinned template/);
    }
  }

  const helpers = fs.readFileSync(path.join(path.dirname(IMAGE), '..', 'helpers.md'), 'utf8').replace(/\r\n/g, '\n');
  const card = helpers.split('\n## ').find(section => section.startsWith('Depth estimation (Depth Anything 3)\n'));
  assert.ok(card, 'Depth Anything 3 section in helpers.md');
  for (const text of ['one picture', 'relative depth', 'Only Metric-Large gives depth in metres.',
    'Video needs a separate template', 'Surface normals and albedo belong to a later Marigold slice.', 'Nothing has run.']) {
    assert.ok(card.includes(text), text);
  }
});

test('Depth estimation prefers Mono-Large then Base then Small and names Metric-Large only as a fitting alternate', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const file = birSheet(dir, 'depth-ready', { fixture: 'nvidia-24', comfy: { status: 'found', via: 'folder', version: '0.25.0' } });
  assert.equal(lineOf(await birLookup(deps, file), 'Depth estimation'), DEPTH_READY);
  const depth = depthHelpers(readJson(IMAGE));
  const metric = depth.at(-1);
  const sheet = readJson(file);
  const line = helpers => triage.renderHelperPicks(helpers, sheet).find(l => l.startsWith('Depth estimation:'));
  assert.equal(line([metric]), `Depth estimation: ${metric.label} with ComfyUI (fit heuristic, unverified). ${DEPTH_CARD}`);
  metric.minComfyui = '>=0.26.0';
  assert.equal(line(depth), `${DEPTH_STEM}. ${DEPTH_CARD}`);
  metric.minComfyui = '>=0.25.0';
  for (const [vram, variant] of [[2, 'Base'], [1.5, 'Small']]) {
    sheet.gpus[0].vramGiB = vram;
    assert.equal(line(depth), `Depth estimation: Depth Anything 3 ${variant} with ComfyUI (fit heuristic, unverified). ${DEPTH_CARD}`);
  }
  sheet.gpus[0].vramGiB = 1;
  assert.equal(line(depth), undefined);
});

test('Depth estimation explains the ComfyUI update for old and unreadable versions even with install enabled', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const reason = 'built-in Depth Anything 3 requires ComfyUI version 0.25.0 or newer';
  for (const [version, state] of [['0.24.0', 'found version 0.24.0'], [null, 'installed version could not be read']]) {
    const sheet = birSheet(dir, 'depth-update', { comfy: { status: 'found', via: 'folder', version } });
    const output = await birLookup(deps, sheet, ['--allow-comfyui-install']);
    assert.equal(lineOf(output, 'Depth estimation'), `${DEPTH_STEM}. Step: update ComfyUI (${state}): ${DEPTH_MONO} (${reason}). ${DEPTH_CARD}`);
  }
});

test('Depth estimation with absent ComfyUI needs the install switch and shares one install step', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const file = birSheet(dir, 'depth-install', { comfy: { status: 'not found', via: null, version: null } });
  assert.equal(lineOf(await birLookup(deps, file), 'Depth estimation'), '');
  const output = await birLookup(deps, file, ['--allow-comfyui-install']);
  assert.equal(lineOf(output, 'Depth estimation'), DEPTH_READY);
  assert.equal(output.split(lib.COMFY_INSTALL_STEP).length - 1, 1);
  const depth = depthHelpers(readJson(IMAGE));
  assert.equal(triage.renderHelperPicks(depth, readJson(file), true).at(-1), `${DEPTH_STEM}; ${DEPTH_ALSO}. ${lib.COMFY_INSTALL_STEP} ${DEPTH_CARD}`);
  assert.ok(triage.renderHelperPicks(depth, null, true).every(l => !l.startsWith('Depth estimation:')));
});

test('Depth estimation changes only its own lookup line on every sheet, ComfyUI state and project record', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const stack = readJson(IMAGE);
  // This case compares the current code with and without depth helpers. The lead compares against the parent commit outside the case files.
  const depth = depthHelpers(stack);
  assert.equal(depth.length, 4);
  stack.helpers = stack.helpers.filter(h => !depth.includes(h));
  const without = writeJson(dir, 'without-depth.json', stack);
  const accepted = [BIR_V2, BIR_HRSOD, BIR_COD].map(entry => ({ entry, licence: DINOV3, on: '2026-12-11' }));
  const all = [...accepted, ...[RMBG3_CC, RMBG3_FLUX].map(licence => ({ entry: RMBG3, licence, on: '2026-12-11' }))];
  fs.mkdirSync(path.join(dir, 'no-record'));
  const projects = [null, 'no-record', rmbg3Project(dir, { use: 'personal', accepted: [] }, 'personal-none'),
    rmbg3Project(dir, { use: 'personal', accepted }, 'personal-bir'),
    rmbg3Project(dir, { use: 'personal', accepted: all }, 'personal-all'), rmbg3Project(dir, { use: 'company', accepted: all }, 'company')];
  const absent = { status: 'not found', via: null, version: null };
  const states = [absent, ...['0.48.0', '0.47.0', '0.24.0', null].map(version => ({ status: 'found', via: 'folder', version }))];
  const sheets = path.dirname(sheetPath('nvidia-24'));
  for (const file of fs.readdirSync(sheets).filter(f => f.endsWith('.json'))) {
    const sheet = readJson(path.join(sheets, file));
    const fits = lib.fitComfyHelpers(depth, sheet, DEPTH_TASK).length > 0;
    for (const comfy of states) {
      const fixture = writeJson(dir, 'comparison-sheet.json', { ...sheet, comfyui: comfy });
      for (const install of [false, true]) {
        const args = install ? ['--allow-comfyui-install'] : [];
        for (const project of projects) {
          const extra = project ? [...args, '--project', project] : args;
          const context = `${file}, ${comfy.status}, ${comfy.version}, ${extra.join(' ')}`;
          const output = await birLookup(deps, fixture, extra);
          const withoutDepth = await birLookup(deps, fixture, extra, without);
          const line = lineOf(output, 'Depth estimation');
          if (fits && (comfy.status === 'found' || install)) {
            assert.ok(line, context);
            assert.equal(output, withoutDepth + line + '\n', context);
            const upscale = lineOf(output, 'Upscaling');
            if (upscale) assert.ok(output.indexOf(upscale) < output.indexOf(line), context);
            if (comfy.status === 'found') assert.ok(!line.includes(lib.COMFY_INSTALL_STEP), context);
          } else {
            assert.equal(line, '', context);
            assert.equal(output, withoutDepth, context);
          }
        }
      }
    }
  }
});

test('The image page names depth estimation only when a depth candidate exists, with or without stable-diffusion.cpp', () => {
  for (const stable of [true, false]) {
    const stack = readJson(IMAGE);
    if (!stable) stack.helpers = stack.helpers.filter(h => h.lane !== 'stable-diffusion-cpp');
    const intro = () => triage.renderStackPage(stack).split('\n').find(l => l.includes('ComfyUI picks ('));
    const withDepth = intro();
    assert.ok(withDepth.includes('(upscaling, background removal and depth estimation)'));
    stack.helpers.filter(h => h.task === DEPTH_TASK).forEach(h => { h.status = 'held'; });
    assert.equal(intro(), withDepth.replace('upscaling, background removal and depth estimation', 'upscaling and background removal'));
  }
});

// MoGe 2 and MoGe 3 (Comfy-Org/MoGe) as personal-only depth alternatives under the maker's CC BY-NC-SA 4.0 (the maintainer's "V1 plus
// personal-only"; MoGe 1 waits for the maintainer's answer and is not in the stack).
const MOGE_SOURCE = 'Comfy-Org/MoGe';
const MOGE_REV = '1484985258ba7ef45c314144fcf0e90924ffbf44';
const MOGE_PREFIX = 'Personal-only alternative for depth estimation: ';
const MOGE2 = 'image.helper.moge-2-vitl-normal';
const MOGE3L = 'image.helper.moge-3-vitl';
const MOGE3G = 'image.helper.moge-3-vitg';
const MOGE_IDS = [MOGE2, MOGE3L, MOGE3G];
const MOGE_LABEL = {
  [MOGE2]: 'MoGe 2 ViT-L normal (personal-only alternative, never the default pick)',
  [MOGE3L]: 'MoGe 3 ViT-L (personal-only alternative, never the default pick)',
  [MOGE3G]: 'MoGe 3 ViT-G (personal-only alternative, never the default pick)',
};
const MOGE_LICENCE = 'CC BY-NC-SA 4.0';
const MOGE_LICENCE_URL = 'https://creativecommons.org/licenses/by-nc-sa/4.0/';
const MOGE_FORBIDS = 'commercial use and sharing adapted weights under other terms (ShareAlike), and it requires attribution';
const MOGE3L_CAUTION = 'the pinned template loads moge_3_vitg_fp16 by default, and its model download link fetches that 2.5 GB file: pick moge_3_vitl_fp16 in the Load MoGe Model node before running';
const MOGE_TEMPLATES_COMMIT = 'eabca39e45ea28b45ebba760e0d39aad3433acfb';
const MOGE2_TEMPLATE = 'templates/utility_moge_depth_estimation.json';
const MOGE2_TEMPLATE_SHA = '9b15656cc8a6ef9d26b713df8fbfcee462fcd86c25d3c9dca0793f31edbca987';
const MOGE3_TEMPLATE = 'templates/utility_moge3_geometry_estimation.json';
const MOGE3_TEMPLATE_SHA = '68d2257a61c4158a5f3952454a1150e1c6db39a39fdbabc9186f792742806fc6';
const mogeLines = out => out.split('\n').filter(l => l.startsWith(MOGE_PREFIX));
const altLines = out => out.split('\n').filter(l => l.startsWith('Personal-only alternative for '));
const mogeAcc = (id, on = '2026-12-11') => ({ entry: id, licence: MOGE_LICENCE, on });
const mogeNotReady = id => `${MOGE_PREFIX}${MOGE_LABEL[id]} with ComfyUI (fit heuristic, unverified) is not ready to use until the user has accepted its ${MOGE_LICENCE} (${MOGE_LICENCE_URL}), which forbids ${MOGE_FORBIDS}; record one acceptance per licence (entry ${id}) only on the user's own yes, and a timeout or no answer records nothing.${id === MOGE3L ? ` Caution for ${MOGE_LABEL[MOGE3L]}: ${MOGE3L_CAUTION}.` : ''} See the helper card for use.`;
const mogeReady = id => `${MOGE_PREFIX}${MOGE_LABEL[id]} with ComfyUI (fit heuristic, unverified). Licence: ${MOGE_LICENCE} (${MOGE_LICENCE_URL}), accepted 2026-12-11.${id === MOGE3L ? ` Caution for ${MOGE_LABEL[MOGE3L]}: ${MOGE3L_CAUTION}.` : ''} See the helper card for use.`;
const mogeCompany = id => `${MOGE_PREFIX}The licence ${MOGE_LICENCE} of ${MOGE_LABEL[id]} does not allow company use, so it is not offered for company projects.`;
// MoGe lines per shipped sheet (ComfyUI 0.48.0 found, a personal project): the same sheets as Depth Anything 3; a 4 GiB card holds ViT-G (3.91 GiB).
const MOGE_SHOWN_ON = { 'amd-8': 0, 'apple-silicon-16': 3, 'apple-silicon-32': 3, 'apple-silicon-64': 3, 'cpu-only-16': 0, 'intel-mac-16': 0, 'nvidia-12': 3, 'nvidia-16': 3, 'nvidia-24': 3, 'nvidia-4': 3, 'nvidia-8': 3, 'unknown-memory': 0 };
const withoutMoge = stack => { stack.helpers = stack.helpers.filter(h => h.source !== MOGE_SOURCE); return stack; };

test('MoGe: the shipped stack pins MoGe 2 ViT-L normal, MoGe 3 ViT-L and MoGe 3 ViT-G as personal-only depth alternatives after Depth Anything 3', () => {
  const stack = readJson(IMAGE);
  assert.deepEqual(lib.validateStack(stack), []);
  assert.deepEqual(lib.ALTERNATIVE_TASKS, ['background-removal', 'depth-estimation']);
  const moge = stack.helpers.filter(h => h.source === MOGE_SOURCE);
  assert.deepEqual(moge.map(h => h.id), MOGE_IDS, 'catalogue order');
  assert.deepEqual(stack.helpers.slice(-3), moge, 'after the Depth Anything 3 helpers');
  assert.deepEqual(moge.map(h => h.files), [
    [{ path: 'geometry_estimation/moge_2_vitl_normal_fp16.safetensors', bytes: 661859924, sha256: 'cb1a692d03235671e959e81360d7b4d9f44aefadb1f852d6ca6aa17799d5e31f' }],
    [{ path: 'geometry_estimation/moge_3_vitl_fp16.safetensors', bytes: 740652334, sha256: '52ad9a13037a28fd65003cae7df056c8f903f5aed2c3a5c802be0f5c74a6a7b8' }],
    [{ path: 'geometry_estimation/moge_3_vitg_fp16.safetensors', bytes: 2501605198, sha256: 'a587e42936ae7080b419df4c047b0f0b075d3492418f76ce81fb0779925a1fe6' }],
  ]);
  assert.deepEqual(moge.map(h => lib.round2(lib.memoryNeedGiB(h))), [1.77, 1.86, 3.91]);
  assert.deepEqual(moge.map(h => h.minComfyui), ['>=0.22.0', '>=0.37.0', '>=0.37.0']);
  assert.match(moge[0].minComfyuiReason, /0\.22\.0[^\n]*#13878[^\n]*77e2ed5e[^\n]*0\.21\.1/);
  for (const h of moge.slice(1)) assert.match(h.minComfyuiReason, /0\.37\.0[^\n]*#16381[^\n]*a2f455c9[^\n]*0\.36\.0/);
  assert.equal(moge.find(h => h.files.some(f => /moge_1/.test(f.path))), undefined, 'MoGe 1 waits for the maintainer');
  for (const h of moge) {
    assert.deepEqual([h.task, h.lane, h.status, h.revision, h.readOn, h.label], [DEPTH_TASK, 'comfyui', 'candidate', MOGE_REV, '2026-12-11', MOGE_LABEL[h.id]]);
    assert.match(h.alternative, /never the default pick/);
    assert.equal(h.licences, undefined);
    const l = h.licence;
    assert.deepEqual([l.name, l.url, l.commercial, l.needsAcceptance, l.forbids], [MOGE_LICENCE, MOGE_LICENCE_URL, 'no', true, MOGE_FORBIDS]);
    for (const text of ['085eb036a49278290eb3d00e8d0d7b53b0fce8dc', '"Model Weights: Released under the CC BY-NC-SA 4.0 license for non-commercial use only"',
      'does not apply to the model weights', 'Comfy-Org/MoGe is tagged mit', 'cover the code, not these weights', 'does not match',
      'non-commercial or research-only terms', 'No identity']) {
      assert.ok(l.condition.includes(text), `${h.id} condition: ${text}`);
    }
    assert.ok(l.condition.includes({ [MOGE2]: 'microsoft/moge-2-vitl-normal', [MOGE3L]: 'microsoft/moge-3-vitl', [MOGE3G]: 'microsoft/moge-3-vitg' }[h.id]), h.id);
    assert.deepEqual([h.workflow.repo, h.workflow.revision, h.workflow.licence, h.workflow.customNodes, h.workflow.source, h.workflow.readOn],
      ['Comfy-Org/workflow_templates', MOGE_TEMPLATES_COMMIT, 'MIT', [], 'https://docs.comfy.org/tutorials/utility/moge', '2026-12-11']);
  }
  assert.deepEqual(moge.map(h => [h.workflow.templates, h.workflow.sha256]), [
    [[MOGE2_TEMPLATE], MOGE2_TEMPLATE_SHA], [[MOGE3_TEMPLATE], MOGE3_TEMPLATE_SHA], [[MOGE3_TEMPLATE], MOGE3_TEMPLATE_SHA],
  ]);
  assert.deepEqual(moge.map(h => h.caution), [undefined, MOGE3L_CAUTION, undefined], 'only the helper whose template loads another file carries a caution');
});

test('MoGe: alternatives are fitted per helper, while every other pick keeps one helper per source', () => {
  const stack = readJson(IMAGE);
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.comfyui = { status: 'found', via: 'folder', version: '0.48.0' };
  assert.deepEqual(lib.fitComfyHelpers(stack.helpers, sheet, DEPTH_TASK, { alternative: true }).map(h => h.id), MOGE_IDS);
  assert.deepEqual(lib.fitComfyHelpers(stack.helpers, sheet, DEPTH_TASK).map(h => h.source), ['Comfy-Org/Depth-Anything-3']);
  assert.deepEqual(lib.fitComfyHelpers(stack.helpers, sheet, 'background-removal', { alternative: true }).map(h => h.id), [RMBG3]);
});

test('MoGe: a personal project sees one line per alternative, background removal first, then depth in catalogue order, each asking its own acceptance', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheet = birSheet(dir, 'moge-order', { fixture: 'nvidia-24' });
  const none = await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'personal' }, 'moge-none')]);
  const alts = altLines(none);
  assert.equal(alts.length, 4);
  assert.ok(alts[0].startsWith(RMBG3_PREFIX));
  assert.deepEqual(alts.slice(1), MOGE_IDS.map(mogeNotReady));
  const all4 = none.split('\n');
  const at = all4.indexOf(alts[0]);
  assert.deepEqual(all4.slice(at, at + 4), alts, 'the personal-only lines stand together');
  assert.ok(all4[at - 1].startsWith('Background removal:') || all4[at - 1].startsWith('To cut out only what the user names:'), 'after the background-removal lines');
  assert.ok(at + 4 < all4.indexOf(lineOf(none, 'Depth estimation')), 'before the depth pick');
  assert.doesNotMatch(alts.slice(1).join('\n'), STEP_ID);

  const one = await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'personal', accepted: [mogeAcc(MOGE2)] }, 'moge-one')]);
  assert.deepEqual(mogeLines(one), [mogeReady(MOGE2), mogeNotReady(MOGE3L), mogeNotReady(MOGE3G)], 'one acceptance serves one helper');
  const all = await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'personal', accepted: MOGE_IDS.map(id => mogeAcc(id)) }, 'moge-all')]);
  assert.deepEqual(mogeLines(all), MOGE_IDS.map(mogeReady));
  for (const [name, list] of [
    ['wrong-licence', MOGE_IDS.map(id => ({ ...mogeAcc(id), licence: 'MIT' }))],
    ['bad-date', MOGE_IDS.map(id => mogeAcc(id, '2026-02-30'))],
    ['other-entry', [{ ...mogeAcc(MOGE2), entry: RMBG3 }]],
  ]) {
    const out = await birLookup(deps, sheet, ['--project', rmbg3Project(dir, { use: 'personal', accepted: list }, `moge-${name}`)]);
    assert.deepEqual(mogeLines(out), MOGE_IDS.map(mogeNotReady), name);
  }
});

test('MoGe: company projects are refused once per helper before any licence is shown, and a missing use answer withholds the lines', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const sheet = birSheet(dir, 'moge-use', { fixture: 'nvidia-24' });
  const accepted = MOGE_IDS.map(id => mogeAcc(id));
  for (const [name, opts] of [
    ['company', { use: 'company', accepted }],
    ['top-company', { topUse: 'company', omitImage: true }],
    ['stale-personal', { use: 'personal', topUse: 'company', accepted }],
  ]) {
    const lines = mogeLines(await birLookup(deps, sheet, ['--project', rmbg3Project(dir, opts, `moge-${name}`)]));
    assert.deepEqual(lines, MOGE_IDS.map(mogeCompany), name);
    assert.doesNotMatch(lines.join('\n'), /https:\/\/|is not ready to use|Caution/, name);
  }
  fs.mkdirSync(path.join(dir, 'moge-norecord'));
  for (const extra of [[], ['--project', 'moge-norecord'], ['--project', rmbg3Project(dir, { use: 'trial' }, 'moge-trial')]]) {
    assert.deepEqual(mogeLines(await birLookup(deps, sheet, extra)), [], extra.join(' '));
  }
  const stack = readJson(IMAGE);
  for (const id of MOGE_IDS) assert.equal(lib.helperCompanyUseProblem(birHelper(stack, id), { use: 'company' }, null)?.kind, 'company');
});

test('MoGe: each line keeps its own ComfyUI floor (0.22.0 for MoGe 2, 0.37.0 for MoGe 3), and a missing ComfyUI needs the install switch', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const proj = rmbg3Project(dir, { use: 'personal' }, 'moge-floor');
  const ids = out => mogeLines(out).map(l => MOGE_IDS.find(id => l.includes(MOGE_LABEL[id])));
  for (const [version, expected] of [['0.48.0', MOGE_IDS], ['0.37.0', MOGE_IDS], ['0.36.0', [MOGE2]], ['0.22.0', [MOGE2]], ['0.21.1', []], [null, []]]) {
    const out = await birLookup(deps, birSheet(dir, `moge-${version}`, { fixture: 'nvidia-24', comfy: { status: 'found', via: 'folder', version } }), ['--project', proj]);
    assert.deepEqual(ids(out), expected, String(version));
    assert.ok(!out.includes(lib.COMFY_INSTALL_STEP), String(version));
  }
  const absent = birSheet(dir, 'moge-absent', { fixture: 'nvidia-24', comfy: { status: 'not found', via: null, version: null } });
  assert.deepEqual(ids(await birLookup(deps, absent, ['--project', proj])), []);
  const install = await birLookup(deps, absent, ['--allow-comfyui-install', '--project', proj]);
  assert.deepEqual(ids(install), MOGE_IDS);
  assert.equal(install.split(lib.COMFY_INSTALL_STEP).length - 1, 1, 'one install step for the whole lookup');
});

test('MoGe: the lines show on the shipped sheets that fit, and ViT-G (about 3.91 GiB) drops first', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const proj = rmbg3Project(dir, { use: 'personal' }, 'moge-sheets');
  const sheets = path.dirname(sheetPath('nvidia-24'));
  const shown = {};
  for (const file of fs.readdirSync(sheets).filter(f => f.endsWith('.json')).sort()) {
    const name = file.slice(0, -5);
    const out = await birLookup(deps, birSheet(dir, `moge-all-${name}`, { fixture: name }), ['--project', proj]);
    shown[name] = mogeLines(out).length;
  }
  assert.deepEqual(shown, MOGE_SHOWN_ON);
  // Cards below 2 GiB are handed straight to the renderer, as the sheet validator refuses them.
  const at = async vramGiB => {
    const sheet = readJson(sheetPath('nvidia-24'));
    sheet.comfyui = { status: 'found', via: 'folder', version: '0.48.0' };
    sheet.gpus[0].vramGiB = vramGiB;
    const stack = readJson(IMAGE);
    return triage.renderHelperPicks(stack.helpers, sheet, false, stack.runtimes, { use: 'personal' }).filter(l => l.startsWith(MOGE_PREFIX)).map(l => MOGE_IDS.find(id => l.includes(MOGE_LABEL[id])));
  };
  assert.deepEqual(await at(3), [MOGE2, MOGE3L], 'a 3 GB card fits MoGe 2 and MoGe 3 ViT-L, not ViT-G');
  assert.deepEqual(await at(1.8), [MOGE2], 'MoGe 2 needs 1.77 GiB, MoGe 3 ViT-L 1.86 GiB');
  assert.deepEqual(await at(1.7), [], 'below MoGe 2');
});

test('MoGe: every other lookup line stays byte-identical with and without the MoGe helpers, on every sheet, ComfyUI state, install switch and record', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const without = writeJson(dir, 'image-no-moge.json', withoutMoge(readJson(IMAGE)));
  const bir = [BIR_V2, BIR_HRSOD, BIR_COD].map(entry => ({ entry, licence: DINOV3, on: '2026-12-11' }));
  const all = [...bir, ...[RMBG3_CC, RMBG3_FLUX].map(licence => ({ entry: RMBG3, licence, on: '2026-12-11' })), ...MOGE_IDS.map(id => mogeAcc(id))];
  fs.mkdirSync(path.join(dir, 'no-record'));
  const projects = [null, 'no-record', rmbg3Project(dir, { use: 'personal' }, 'p-none'), rmbg3Project(dir, { use: 'personal', accepted: bir }, 'p-bir'),
    rmbg3Project(dir, { use: 'personal', accepted: all }, 'p-all'), rmbg3Project(dir, { use: 'company', accepted: all }, 'p-company'),
    rmbg3Project(dir, { topUse: 'company', omitImage: true }, 'p-top-company')];
  const states = [{ status: 'not found', via: null, version: null },
    ...['0.48.0', '0.37.0', '0.36.0', '0.24.0', '0.22.0', null].map(version => ({ status: 'found', via: 'folder', version }))];
  const sheets = path.dirname(sheetPath('nvidia-24'));
  let compared = 0;
  let withLines = 0;
  for (const file of fs.readdirSync(sheets).filter(f => f.endsWith('.json')).sort()) {
    const sheet = readJson(path.join(sheets, file));
    for (const comfy of states) {
      const fixture = writeJson(dir, 'moge-cmp.json', { ...sheet, comfyui: comfy });
      for (const args of [[], ['--allow-comfyui-install']]) {
        for (const project of projects) {
          const extra = project ? [...args, '--project', project] : args;
          const out = await birLookup(deps, fixture, extra);
          const base = await birLookup(deps, fixture, extra, without);
          const dropped = out.split('\n').filter(l => !l.startsWith(MOGE_PREFIX)).join('\n');
          assert.equal(dropped, base, `${file} ${comfy.version} ${extra.join(' ')}`);
          compared++;
          if (mogeLines(out).length) withLines++;
        }
      }
    }
  }
  assert.equal(compared, 12 * 7 * 2 * 7);
  assert.ok(withLines > 0);
});

test('MoGe: generated page, helper card and tested pins match the stack', () => {
  const stack = readJson(IMAGE);
  const page = triage.renderStackPage(stack);
  for (const id of MOGE_IDS) {
    const h = birHelper(stack, id);
    const bullet = page.split('\n').find(l => l.startsWith(`- **${h.label}**`));
    assert.ok(bullet, id);
    assert.ok(bullet.includes(`ComfyUI lane. Floor: ComfyUI version ${h.minComfyui.slice(2)} or newer.`), id);
    assert.ok(bullet.includes(`Licence: ${MOGE_LICENCE}, commercial use no.`), id);
    assert.equal(bullet.split(`Needs the user's recorded acceptance (id \`${id}\`) before it is used.`).length - 1, 1, id);
    assert.ok(bullet.includes(`https://github.com/Comfy-Org/workflow_templates/blob/${MOGE_TEMPLATES_COMMIT}/${h.workflow.templates[0]}`), id);
    assert.ok(bullet.includes(`\`${h.files[0].path}\` (${h.files[0].bytes} bytes, SHA-256 ${h.files[0].sha256})`), id);
    assert.equal(bullet.includes(`Caution: ${MOGE3L_CAUTION}.`), id === MOGE3L, id);
  }
  const read = rel => fs.readFileSync(path.join(path.dirname(IMAGE), '..', rel), 'utf8').replace(/\r\n/g, '\n');
  const card = read('helpers.md');
  const start = card.indexOf('### MoGe 2 and MoGe 3 (personal-only alternatives)');
  assert.ok(start > card.indexOf('## Depth estimation'), 'the MoGe part follows Depth Anything 3');
  const end = card.indexOf('\n## ', start);
  const part = card.slice(start, end === -1 ? undefined : end);
  for (const text of [MOGE_LICENCE, MOGE_LICENCE_URL, 'never the default pick', 'company projects are refused', 'ShareAlike', 'attribution',
    'tagged `mit`', 'covers the code', '085eb036a49278290eb3d00e8d0d7b53b0fce8dc', 'non-commercial or research-only terms', MOGE_REV,
    ...MOGE_IDS, 'moge_2_vitl_normal_fp16.safetensors', 'moge_3_vitl_fp16.safetensors', 'moge_3_vitg_fp16.safetensors', '0.22.0', '0.37.0',
    MOGE2_TEMPLATE_SHA, MOGE3_TEMPLATE_SHA, 'pick `moge_3_vitl_fp16`', 'MoGe 1', 'not in the stack', 'Nothing has run']) {
    assert.ok(part.includes(text), `card: ${text}`);
  }
  assert.doesNotMatch(part, /MoGe 1 (is|as) (a )?(normal|MIT)/, 'MoGe 1 is not described as shipped');
  const pins = readJson(fileURLToPath(new URL('../../registry/tested-pins.json', import.meta.url))).entries;
  for (const h of stack.helpers.filter(x => x.source === MOGE_SOURCE)) {
    // The helper row has no stackRef; a stack entry that also loads the file has its own stackRef row (CI-D, Color & Depth Control).
    const rows = pins.filter(p => p.kind === 'hf-file' && p.name === MOGE_SOURCE && p.pin.path === h.files[0].path && !p.pin.stackRef);
    assert.equal(rows.length, 1, h.id);
    assert.deepEqual(rows[0].pin, { revision: MOGE_REV, ...h.files[0] }, h.id);
    assert.equal(rows[0].licence.spdx, 'CC-BY-NC-SA-4.0', h.id);
    assert.match(rows[0].licence.note, /tagged mit/, h.id);
    assert.equal(rows[0].status, 'candidate', h.id);
    assert.ok(rows[0].usedBy.some(u => u.path.endsWith('references/stacks/image.json')), h.id);
  }
  const commit = pins.filter(p => p.kind === 'git-commit' && p.pin.commit === MOGE_TEMPLATES_COMMIT);
  assert.equal(commit.length, 1);
  const evidence = commit[0].checked.evidence.join('\n');
  for (const text of [MOGE2_TEMPLATE, MOGE2_TEMPLATE_SHA, MOGE3_TEMPLATE, MOGE3_TEMPLATE_SHA]) assert.ok(evidence.includes(text), text);
});

test('MoGe: on a stack without ComfyUI background removal, the install step stays on a pick line, and moves to a MoGe line only when no other line has it', async t => {
  const dir = useDir(t);
  const { deps } = makeDeps(dir);
  const proj = rmbg3Project(dir, { use: 'personal' }, 'moge-install');
  const sheet = birSheet(dir, 'moge-install', { fixture: 'nvidia-24', comfy: { status: 'not found', via: null, version: null } });
  const args = ['--allow-comfyui-install', '--project', proj];
  // A test-only stack: the shipped one without its ComfyUI background-removal helpers, so the background line carries no install step.
  const noBackground = readJson(IMAGE);
  noBackground.helpers = noBackground.helpers.filter(h => !(h.task === 'background-removal' && h.lane === 'comfyui'));
  const out = await birLookup(deps, sheet, args, writeJson(dir, 'no-bg.json', noBackground));
  const base = await birLookup(deps, sheet, args, writeJson(dir, 'no-bg-no-moge.json', withoutMoge(structuredClone(noBackground))));
  assert.equal(mogeLines(out).length, 3);
  assert.equal(out.split(lib.COMFY_INSTALL_STEP).length - 1, 1);
  assert.ok(!mogeLines(out).some(l => l.includes(lib.COMFY_INSTALL_STEP)), 'no MoGe line takes the step from a pick line');
  assert.equal(out.split('\n').filter(l => !l.startsWith(MOGE_PREFIX)).join('\n'), base);
  // With MoGe as the only ComfyUI helpers, the first MoGe line says the install step once.
  const only = readJson(IMAGE);
  only.helpers = only.helpers.filter(h => h.lane !== 'comfyui' || h.source === MOGE_SOURCE);
  const lines = mogeLines(await birLookup(deps, sheet, args, writeJson(dir, 'only-moge.json', only)));
  assert.deepEqual(lines.map(l => l.includes(lib.COMFY_INSTALL_STEP)), [true, false, false]);
});

// A connected image service the stack does not list (`--service "<name>=<needs>"`).
const cardOfB = result => result.options.find(o => o.letter === 'B');

test('--service (image): only an unlisted service makes option B available, and says what may be sent to it', async t => {
  const { result } = await run(t, 'nvidia-8', 'image', ['--service', 'Example Pictures=image']);
  const b = cardOfB(result);
  assert.equal(b.available, true);
  assert.deepEqual(b.services.filter(s => s.connected).map(s => [s.label, s.unlisted]), [['Example Pictures', true]]);
  assert.match(b.description, /Example Pictures is a connected service that makes .*, so your prompt and any input image may be sent to it; already connected; cost and terms not checked\.$/);
  assert.ok(result.askUser.options.some(o => o.label.startsWith('B. Connected services')));
});

test('--service (image): it stands beside a listed service', async t => {
  const { result } = await run(t, 'nvidia-8', 'image', ['--connected', 'image-gen', '--service', 'Example Pictures=image']);
  const b = cardOfB(result);
  assert.equal(b.services.filter(s => s.connected).length, 2);
  assert.match(b.description, /on its own servers/);
  assert.match(b.description, /Example Pictures: cost and terms not checked/);
});

test('--service (image): a need of another kind of work is a usage error', async t => {
  const { deps } = makeDeps(useDir(t));
  const out = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', IMAGE, '--need', 'image', '--service', 'Example Pictures=text-to-video'], deps);
  assert.equal(out.code, 2);
  assert.match(out.err, /--service: unknown need: text-to-video/);
});
