// Plan 053 3D-2 groundwork: an option A entry with several maker repositories (makers, licences) and the per-modality fit
// registry. Fixture stack, fake deps, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { FITS, fitFor, pickSound } from '../../registry/skills/creative-tech-triage/scripts/fit-registry.mjs';
import { pickVideo } from '../../registry/skills/creative-tech-triage/scripts/fit-video.mjs';
import { pickImage } from '../../registry/skills/creative-tech-triage/scripts/fit-image.mjs';
import { makeDeps, ok, readJson, sheetPath, stackPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const DUO = 'sound.a.duo';
const MIT = 'MIT';
const CODEC = 'Example Codec Licence';
const stack = () => readJson(stackPath('multi-maker'));
const withEntry = edit => { const s = stack(); edit(s.entries[0]); return s; };
const errorsOf = edit => lib.validateStack(withEntry(edit));

async function options(t, stackObj, extra = []) {
  const cwd = useDir(t);
  const file = writeJson(cwd, 'stack.json', stackObj);
  const { deps } = makeDeps(cwd);
  const out = await triage.runCli(['options', '--sheet', sheetPath('nvidia-24'), '--stack', file, '--need', 'music', '--json', ...extra], deps);
  assert.equal(out.code, 0, out.err);
  return JSON.parse(out.out);
}

// ------------------------------------------------------------------------------------------------ repositories

test('the fixture stack with a multi-maker entry is valid', () => {
  assert.deepEqual(lib.validateStack(stack()), []);
});

test('repoAllowed: the maker, each makers item and the allowed sources pass; any other repository is refused', () => {
  const entry = stack().entries[0];
  assert.equal(fetchStack.repoAllowed('makerco/duo', entry, 'sound'), true);
  assert.equal(fetchStack.repoAllowed('otherco/duo-codec', entry, 'sound'), true);
  assert.equal(fetchStack.repoAllowed('audio-cpp/audio.cpp-gguf', entry, 'sound'), true);
  assert.equal(fetchStack.repoAllowed('leejet/anything', entry, 'sound'), true);
  for (const repo of ['otherco/duo-codec2', 'otherco/duo', 'otherco/duo-codec-extra', 'otherco/Duo-Codec', 'OTHERCO/duo-codec', 'evilco/duo-codec', 'otherco']) {
    assert.equal(fetchStack.repoAllowed(repo, entry, 'sound'), false, repo);
  }
});

test('repoAllowed: a makers repository is allowed for its own entry only, and an entry without makers is unchanged', () => {
  const { makers, licences, ...single } = stack().entries[0];
  assert.equal(fetchStack.repoAllowed('otherco/duo-codec', single, 'sound'), false);
  const other = { ...single, id: 'sound.a.other', maker: 'someco/other' };
  assert.equal(fetchStack.repoAllowed('otherco/duo-codec', other, 'sound'), false);
  assert.equal(fetchStack.repoAllowed('someco/other', other, 'sound'), true);
});

const ACCEPT = (licence, on = '2026-11-29', entry = DUO) => ({ entry, licence, on });

async function fetchWith(t, licenceAccepted, s = stack(), extra = []) {
  const cwd = useDir(t);
  const file = writeJson(cwd, 'stack.json', s);
  writeJson(cwd, 'proj/media/project.json', { triage: { [s.modality]: { pick: 'A', answeredBy: 'user', licenceAccepted } } });
  const { deps } = makeDeps(cwd);
  return fetchStack.runCli(['--stack', file, '--project', 'proj', '--entry', DUO, '--dry-run', '--hub-version', '1.2.3', ...extra], deps);
}

test('fetch: a file from a makers repository is planned; a file from any other repository is refused (D23)', async t => {
  const accepted = [ACCEPT(MIT), ACCEPT(CODEC)];
  const refused = await fetchWith(t, accepted, withEntry(e => { e.packages[0].files[1].repo = 'evilco/duo-codec'; }));
  assert.equal(refused.code, 2);
  assert.match(refused.err, /the repository evilco.duo-codec is not from the maker/);
  const good = await fetchWith(t, accepted);
  assert.doesNotMatch(good.err, /D22|D23/);
});

// ------------------------------------------------------------------------------------------------ the validator

test('the validator refuses a makers item that is not owner/repo, a duplicate and a maker missing from makers', () => {
  assert.match(errorsOf(e => { e.makers = ['makerco/duo', 'nope']; }).join('\n'), /a makers item is not owner\/repo/);
  assert.match(errorsOf(e => { e.makers = ['makerco/duo', 7]; }).join('\n'), /a makers item is not owner\/repo/);
  assert.match(errorsOf(e => { e.makers = ['makerco/duo', 'otherco/duo-codec', 'otherco/duo-codec']; }).join('\n'), /lists otherco\/duo-codec twice/);
  assert.match(errorsOf(e => { e.makers = ['otherco/duo-codec']; e.licences = {}; }).join('\n'), /maker must be one of makers/);
  assert.match(errorsOf(e => { e.makers = []; }).join('\n'), /makers must be a non-empty list/);
  assert.match(errorsOf(e => { e.makers = 'makerco/duo'; }).join('\n'), /makers must be a non-empty list/);
});

test('the validator refuses a makers repository with no licence, and a licences key that is not another maker', () => {
  assert.match(errorsOf(e => { delete e.licences; }).join('\n'), /otherco\/duo-codec is in makers and has no licence in licences/);
  assert.match(errorsOf(e => { e.licences = {}; }).join('\n'), /has no licence in licences/);
  assert.match(errorsOf(e => { e.licences['strayco/x'] = { name: 'MIT' }; }).join('\n'), /licences has strayco\/x/);
  assert.match(errorsOf(e => { e.licences['makerco/duo'] = { name: 'MIT' }; }).join('\n'), /licences has makerco\/duo/);
  assert.match(errorsOf(e => { delete e.makers; }).join('\n'), /makers must be a non-empty list/);
  assert.match(errorsOf(e => { e.licences['otherco/duo-codec'] = { spdx: 'MIT' }; }).join('\n'), /licence of otherco\/duo-codec needs a name/);
  assert.match(errorsOf(e => { e.licences = []; }).join('\n'), /licences must be an object/);
});

test('an entry without makers and licences validates as before', () => {
  assert.deepEqual(errorsOf(e => { delete e.makers; delete e.licences; e.packages[0].files[1].repo = 'leejet/codec'; }), []);
});

// ------------------------------------------------------------------------------------------------ the card

test('the option card names every licence of the entry, each with its repository', async t => {
  const a = (await options(t, stack(), ['--use', 'company'])).options[0];
  assert.equal(a.picks[0].entry, DUO);
  assert.match(a.description, /makerco\/duo: MIT, no conditions/);
  assert.match(a.description, /otherco\/duo-codec: Example Codec Licence, free only below USD 500,000 revenue a year, and it needs the credit line "Codec by Otherco"/);
  assert.match(a.description, /licence heads-up: makerco\/duo: MIT, no conditions; otherco\/duo-codec: Example Codec Licence/);
});

test('company use takes the strictest licence: one commercial no skips the entry, personal use keeps it', async t => {
  const strict = stack();
  strict.entries[0].licences['otherco/duo-codec'].commercial = 'no';
  const company = (await options(t, strict, ['--use', 'company'])).options[0];
  assert.deepEqual(company.picks, []);
  assert.match(company.notes.join('\n'), /Duo Music: skipped for music, licence does not allow company use/);
  const personal = (await options(t, strict, ['--use', 'personal'])).options[0];
  assert.equal(personal.picks.length, 1);
  assert.match(personal.description, /otherco\/duo-codec: Example Codec Licence, personal use only/);
  const first = stack();
  first.entries[0].licence.commercial = 'no';
  assert.deepEqual((await options(t, first, ['--use', 'company'])).options[0].picks, []);
});

test('the region limits of every licence apply to the entry', async t => {
  const limited = stack();
  limited.entries[0].licences['otherco/duo-codec'].excludesRegions = ['eu'];
  const eu = (await options(t, limited, ['--region-eu-uk-kr', 'yes'])).options[0];
  assert.deepEqual(eu.picks, []);
  assert.match(eu.notes.join('\n'), /not offered in/);
});

// ------------------------------------------------------------------------------------------------ the acceptance

test('D22: every licence of an entry with several makers must be accepted, by name and date', async t => {
  for (const accepted of [[], [ACCEPT(MIT)], [ACCEPT(CODEC)], [ACCEPT(MIT), ACCEPT(CODEC, 'soon')], [ACCEPT(MIT), ACCEPT(CODEC, '2026-11-29', 'sound.a.other')]]) {
    const run = await fetchWith(t, accepted);
    assert.equal(run.code, 2, JSON.stringify(accepted));
    assert.match(run.err, /the licence .* of Duo Music has not been accepted/);
  }
  const missing = await fetchWith(t, [ACCEPT(MIT)]);
  assert.match(missing.err, /Example Codec Licence/);
  const both = await fetchWith(t, [ACCEPT(MIT), ACCEPT(CODEC)]);
  assert.doesNotMatch(both.err, /D22/);
});

test('D22: two repositories under one licence name need that acceptance once', async t => {
  const same = withEntry(e => { e.licences['otherco/duo-codec'] = structuredClone(e.licence); });
  assert.deepEqual(lib.validateStack(same), []);
  const run = await fetchWith(t, [ACCEPT(MIT)], same);
  assert.doesNotMatch(run.err, /D22/);
  const keyOrder = withEntry(e => { e.licences['otherco/duo-codec'] = Object.fromEntries(Object.entries(structuredClone(e.licence)).reverse()); });
  assert.deepEqual(lib.validateStack(keyOrder), [], 'the same fields in another order are identical');
});

test('two makers may have the same licence terms with different notes', () => {
  const sameTerms = withEntry(e => {
    e.licence.note = 'Maker-specific context.';
    e.licences['otherco/duo-codec'] = { ...structuredClone(e.licence), note: 'Other-maker-specific context.' };
  });
  assert.deepEqual(lib.validateStack(sameTerms), []);
});

test('the validator refuses two licences of one entry that share a name but differ in any field, naming both repositories', () => {
  const differs = errorsOf(e => { e.licences['otherco/duo-codec'] = { ...structuredClone(e.licence), commercial: 'no' }; });
  assert.equal(differs.length, 1);
  assert.match(differs[0], /entry sound\.a\.duo: makerco\/duo and otherco\/duo-codec share the licence name MIT but their terms differ/);
  assert.match(errorsOf(e => { e.licences['otherco/duo-codec'] = { ...structuredClone(e.licence), url: 'https://example.invalid/other' }; }).join('\n'), /share the licence name MIT/);
  assert.match(errorsOf(e => { e.licences['otherco/duo-codec'] = { ...structuredClone(e.licence), excludesRegions: ['eu'] }; }).join('\n'), /share the licence name MIT/);
});

test('the validator refuses makers and licences keys that are equal ignoring case, naming both', () => {
  const dupe = errorsOf(e => { e.makers.push('OtherCo/duo-codec'); e.licences['OtherCo/duo-codec'] = structuredClone(e.licences['otherco/duo-codec']); });
  assert.match(dupe.join('\n'), /makers lists otherco\/duo-codec and OtherCo\/duo-codec, which are one repository ignoring case/);
  assert.match(dupe.join('\n'), /licences lists otherco\/duo-codec and OtherCo\/duo-codec, which are one repository ignoring case/);
  const keysOnly = errorsOf(e => { e.licences['OTHERCO/DUO-CODEC'] = structuredClone(e.licences['otherco/duo-codec']); });
  assert.match(keysOnly.join('\n'), /licences lists otherco\/duo-codec and OTHERCO\/DUO-CODEC/);
});

// ------------------------------------------------------------------------------------------------ the stack page

test('the stack page renders each licence of a multi-maker entry, and an entry without makers is rendered as before', () => {
  const page = triage.renderStackPage(stack());
  assert.match(page, /Makers: makerco\/duo, otherco\/duo-codec\./);
  assert.match(page, /^Licence: MIT \(MIT\), commercial use yes\.$/m);
  assert.match(page, /^Licence of otherco\/duo-codec: Example Codec Licence \(LicenseRef-Codec\), commercial use conditional, free for a small business, revenue limit USD 500000, credit "Codec by Otherco"\.$/m);
  const plain = withEntry(e => { delete e.makers; delete e.licences; });
  const text = triage.renderStackPage({ ...stack(), entries: [plain.entries[0]] });
  assert.match(text, /Maker: makerco\/duo\./);
  assert.doesNotMatch(text, /Licence of /);
  assert.doesNotMatch(text, /Makers:/);
});

test('the shipped sound and image stack pages are current', async t => {
  for (const name of ['sound', 'image']) {
    const file = path.resolve('registry/skills/creative-tech-triage/references/stacks', `${name}.json`);
    const { deps } = makeDeps(useDir(t), { readText: p => fs.readFileSync(p, 'utf8') });
    const run = await triage.runCli(['page', file, '--check'], deps);
    assert.equal(run.code, 0, run.err);
  }
});

// ------------------------------------------------------------------------------------------------ the fit registry

test('the fit registry: sound pickSound (pickEntry for every non-ComfyUI entry), image pickImage (pickEntry for every non-ComfyUI entry), video pickVideo, an unregistered modality falls back to pickEntry', () => {
  assert.equal(fitFor('sound'), pickSound);
  assert.equal(fitFor('image'), pickImage);
  assert.equal(fitFor('unregistered'), lib.pickEntry);
  assert.equal(fitFor('toString'), lib.pickEntry);
  assert.equal(fitFor('video'), pickVideo);
  assert.deepEqual(Object.keys(FITS).sort(), ['3d', 'image', 'sound', 'video']);
});

test('a registered modality fit is the one triage and fetch-stack both call, with the pickEntry arguments', async t => {
  const seen = [];
  FITS.fakemod = (machine, runtime, entry, state) => { seen.push({ machine, runtime, entry, state }); return lib.pickEntry(machine, runtime, entry, state); };
  t.after(() => { delete FITS.fakemod; });
  assert.equal(fitFor('fakemod'), FITS.fakemod);
  const fake = { ...stack(), modality: 'fakemod' };

  const card = await options(t, fake);
  assert.equal(card.options[0].picks[0].entry, DUO);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].entry.id, DUO);
  assert.equal(seen[0].runtime.id, 'rt');
  assert.equal(seen[0].state.usedDiskBytes, 0);
  assert.ok(seen[0].state.buildsCounted instanceof Set);
  assert.equal(typeof seen[0].machine.memoryGiB, 'number');

  const before = seen.length;
  const run = await fetchWith(t, [ACCEPT(MIT), ACCEPT(CODEC)], fake, ['--sheet', sheetPath('nvidia-24')]);
  assert.doesNotMatch(run.err, /D22/);
  assert.equal(seen.length, before + 1, 'fetch-stack called the registered fit');
  assert.equal(seen.at(-1).entry.id, DUO);
});

// ------------------------------------------------------------------------------------------------ per-repository folders (Plan 053 3D-2)

const TRIO = 'sound.a.trio';
const PLAIN = 'sound.a.plain';
const multiRepo = () => readJson(stackPath('multi-repo'));
const fileOf = (s, id, i) => s.entries.find(e => e.id === id).packages[0].files[i];
const SHARED = 'otherco/duo-codec/model.gguf';

test('fileTarget: an entry with makers puts each file under its repository folder, any other entry keeps the plain path', () => {
  const s = multiRepo();
  const duo = s.entries[0];
  const [own, codec] = duo.packages[0].files;
  const root = path.join('base', 'media', 'models', 'sound');
  const a = lib.fileTarget(root, duo, own);
  assert.deepEqual([a.rel, a.abs, a.localDir], ['makerco/duo/model.gguf', path.join(root, 'makerco', 'duo', 'model.gguf'), path.join(root, 'makerco', 'duo')]);
  const b = lib.fileTarget(root, duo, codec);
  assert.deepEqual([b.rel, b.localDir], ['otherco/duo-codec/model.gguf', path.join(root, 'otherco', 'duo-codec')]);
  const plain = s.entries.find(e => e.id === PLAIN);
  const c = lib.fileTarget(root, plain, plain.packages[0].files[0]);
  assert.deepEqual([c.rel, c.abs, c.localDir], ['plain.gguf', path.join(root, 'plain.gguf'), root]);
  const nested = lib.fileTarget(root, plain, { repo: 'leejet/plain', path: 'sub/dir/x.gguf' });
  assert.equal(nested.rel, 'sub/dir/x.gguf');
});

function layoutProject(t, s = multiRepo(), over = {}) {
  const cwd = useDir(t);
  const file = writeJson(cwd, 'stack.json', s);
  const accepted = [ACCEPT(MIT), ACCEPT(CODEC), ACCEPT(MIT, '2026-11-29', TRIO), ACCEPT(CODEC, '2026-11-29', TRIO), ACCEPT(MIT, '2026-11-29', PLAIN)];
  writeJson(cwd, 'proj/media/project.json', { triage: { sound: { pick: 'A', answeredBy: 'user', licenceAccepted: accepted, ...over } } });
  const models = path.join(cwd, 'proj', 'media', 'models', 'sound');
  const rows = new Map(s.entries.flatMap(e => e.packages).flatMap(p => p.files).map(f => [`${f.repo}/${f.path}`, f]));
  const store = new Map();
  const downloads = [];
  const real = lib.fsDeps();
  const { deps, calls } = makeDeps(cwd, {
    run: async (cmd, args) => {
      const at = args.indexOf('hf');
      if (args[at + 1] === 'models') return ok(JSON.stringify({ gated: false }));
      assert.equal(args[at + 1], 'download');
      const [repo, name] = [args[at + 2], args[at + 3]];
      const localDir = args[args.indexOf('--local-dir') + 1];
      const row = rows.get(`${repo}/${name}`);
      const target = path.join(localDir, ...name.split('/'));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, 'stand-in');
      store.set(target, { bytes: row.bytes, sha256: row.sha256 });
      downloads.push({ repo, name, localDir, target });
      return ok();
    },
    hashFile: async f => store.get(f) ?? real.hashFile(f),
  });
  const run = (entries, extra = []) => fetchStack.runCli(['--stack', file, '--project', 'proj', '--entry', entries, '--hub-version', '1.2.3', ...extra], deps);
  return { cwd, models, run, downloads, calls, store, file };
}

const manifestOf = models => readJson(path.join(models, 'manifest.json'));

test('fetch: each file of a makers entry lands under its repository folder, hf gets that folder, the manifest row has a target', async t => {
  const p = layoutProject(t);
  const run = await p.run(DUO);
  assert.equal(run.code, 0, run.err);
  assert.deepEqual(p.downloads.map(d => [d.repo, d.name, path.relative(p.models, d.localDir).replace(/\\/g, '/')]), [
    ['makerco/duo', 'model.gguf', 'makerco/duo'],
    ['otherco/duo-codec', 'model.gguf', 'otherco/duo-codec'],
  ], 'two repositories, one file name, two folders');
  assert.ok(fs.existsSync(path.join(p.models, 'makerco', 'duo', 'model.gguf')));
  assert.ok(fs.existsSync(path.join(p.models, 'otherco', 'duo-codec', 'model.gguf')));
  assert.ok(!fs.existsSync(path.join(p.models, 'model.gguf')));
  const rows = manifestOf(p.models).files;
  assert.deepEqual(rows[0], { entry: DUO, repo: 'makerco/duo', revision: '2'.repeat(40), path: 'model.gguf', target: 'makerco/duo/model.gguf', bytes: 1073741824, sha256: 'd'.repeat(64) });
  assert.deepEqual(rows.map(r => r.target), ['makerco/duo/model.gguf', SHARED]);
});

test('fetch: an entry without makers keeps the plain layout, its row target equals its path', async t => {
  const p = layoutProject(t);
  const run = await p.run(PLAIN);
  assert.equal(run.code, 0, run.err);
  assert.deepEqual(p.downloads.map(d => d.localDir), [p.models]);
  assert.ok(fs.existsSync(path.join(p.models, 'plain.gguf')));
  const [row] = manifestOf(p.models).files;
  assert.equal(row.target, 'plain.gguf');
  assert.equal(row.target, row.path);
});

test('fetch: a file shared by two entries is downloaded once, and each entry has its own manifest row with one target', async t => {
  const p = layoutProject(t);
  const run = await p.run(`${DUO},${TRIO}`);
  assert.equal(run.code, 0, run.err);
  assert.equal(p.downloads.filter(d => d.repo === 'otherco/duo-codec').length, 1);
  const rows = manifestOf(p.models).files.filter(r => r.target === SHARED);
  assert.deepEqual(rows.map(r => r.entry), [DUO, TRIO]);
  const again = await p.run(`${DUO},${TRIO}`);
  assert.equal(again.code, 1, 'every target is already present and verified');
  assert.match(again.out, /nothing to do/);
});

test('fetch: a file at the target that does not match stops the run; --replace-mismatched deletes it and downloads it again', async t => {
  const p = layoutProject(t);
  const there = path.join(p.models, 'makerco', 'duo', 'model.gguf');
  fs.mkdirSync(path.dirname(there), { recursive: true });
  fs.writeFileSync(there, 'something else');
  const stopped = await p.run(DUO);
  assert.equal(stopped.code, 3);
  assert.match(stopped.err, /model\.gguf is already in the project but does not match the stack/);
  assert.equal(p.downloads.length, 0);
  assert.equal(fs.readFileSync(there, 'utf8'), 'something else');
  const replaced = await p.run(DUO, ['--replace-mismatched']);
  assert.equal(replaced.code, 0, replaced.err);
  assert.equal(fs.readFileSync(there, 'utf8'), 'stand-in');
});

test('fetch: a link at any folder of the target is refused before any process, and nothing is written through it', async t => {
  for (const link of ['makerco', 'makerco/duo']) {
    const p = layoutProject(t);
    const outside = path.join(p.cwd, 'outside');
    fs.mkdirSync(outside, { recursive: true });
    const at = path.join(p.models, ...link.split('/'));
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.symlinkSync(outside, at, 'junction');
    const run = await p.run(DUO);
    assert.equal(run.code, 2, link);
    assert.match(run.err, /link/);
    assert.equal(p.calls.run.length, 0);
    assert.deepEqual(fs.readdirSync(outside), []);
  }
});

test('the 20 GB count reads rows by target, and an earlier manifest row without a target counts by its path', async t => {
  const p = layoutProject(t);
  writeJson(p.cwd, 'proj/media/models/sound/manifest.json', {
    schema: 'creative-tech-triage-manifest/1', modality: 'sound',
    files: [{ entry: 'sound.a.old', repo: 'oldco/old', revision: '5'.repeat(40), path: 'old.gguf', bytes: 19.5e9, sha256: 'a'.repeat(64) }],
  });
  const run = await p.run(DUO);
  assert.equal(run.code, 2);
  assert.match(run.err, /the project already holds 19\.5 GB for sound/);
  // A held row at the same target is not counted twice: the file is replaced at its stack size.
  writeJson(p.cwd, 'proj/media/models/sound/manifest.json', {
    schema: 'creative-tech-triage-manifest/1', modality: 'sound',
    files: [{ entry: DUO, repo: 'makerco/duo', revision: '2'.repeat(40), path: 'model.gguf', target: 'makerco/duo/model.gguf', bytes: 19.5e9, sha256: 'd'.repeat(64) }],
  });
  const replaced = await p.run(DUO, ['--dry-run']);
  assert.equal(replaced.code, 0, replaced.err);
});

test('an earlier manifest without targets is kept as it is when a later run adds rows', async t => {
  const p = layoutProject(t);
  const old = { entry: 'sound.a.old', repo: 'oldco/old', revision: '5'.repeat(40), path: 'old.gguf', bytes: 5, sha256: 'a'.repeat(64) };
  writeJson(p.cwd, 'proj/media/models/sound/manifest.json', { schema: 'creative-tech-triage-manifest/1', modality: 'sound', files: [old] });
  const run = await p.run(PLAIN);
  assert.equal(run.code, 0, run.err);
  const files = manifestOf(p.models).files;
  assert.deepEqual(files[0], old);
  assert.equal(files[1].target, 'plain.gguf');
});

// ------------------------------------------------------------------------------------------------ target collisions

const collisions = s => lib.validateStack(s).filter(e => /target collision/.test(e));

test('the validator accepts several repositories with one file name under makers, and identical files shared by entries and packages', () => {
  assert.deepEqual(lib.validateStack(multiRepo()), []);
  const s = multiRepo();
  const duo = s.entries[0];
  duo.packages.push({ ...structuredClone(duo.packages[0]), id: 'duo_second' });
  assert.deepEqual(lib.validateStack(s), [], 'the same package files twice');
  const upper = multiRepo();
  fileOf(upper, DUO, 1).sha256 = 'E'.repeat(64);
  assert.deepEqual(lib.validateStack(upper), [], 'a digest in another case is the same file');
});

test('the validator refuses two different files on one target, naming both, with or without makers and across entries', () => {
  const same = multiRepo();
  const plain = same.entries.find(e => e.id === PLAIN);
  plain.packages[0].files.push({ repo: 'leejet/other', revision: '6'.repeat(40), path: 'plain.gguf', bytes: 10, sha256: 'f'.repeat(64) });
  const one = collisions(same);
  assert.equal(one.length, 1);
  assert.match(one[0], /sound\.a\.plain\/plain_q8_0 leejet\/plain@444444444444 plain\.gguf and sound\.a\.plain\/plain_q8_0 leejet\/other@666666666666 plain\.gguf .* media\/models\/sound\/plain\.gguf/);

  const across = multiRepo();
  const second = structuredClone(plain);
  second.id = 'sound.a.plain2'; second.label = 'Plain Two'; second.maker = 'leejet/plain2';
  second.packages[0].files = [{ repo: 'leejet/plain2', revision: '7'.repeat(40), path: 'plain.gguf', bytes: 11, sha256: 'a'.repeat(64) }];
  across.entries.push(second);
  assert.match(collisions(across)[0], /sound\.a\.plain\/plain_q8_0 .* and sound\.a\.plain2\/plain_q8_0 /);

  const sameRepoOtherRev = multiRepo();
  fileOf(sameRepoOtherRev, TRIO, 1).revision = '8'.repeat(40);
  assert.match(collisions(sameRepoOtherRev)[0], /otherco\/duo-codec@333333333333 model\.gguf and sound\.a\.trio\/trio_q8_0 otherco\/duo-codec@888888888888 model\.gguf/);
  const otherBytes = multiRepo();
  fileOf(otherBytes, TRIO, 1).bytes += 1;
  assert.equal(collisions(otherBytes).length, 1);
});

test('a makers entry and a plain entry collide when the plain path equals the repository folder path', () => {
  const s = multiRepo();
  fileOf(s, PLAIN, 0).path = 'makerco/duo/model.gguf';
  assert.match(collisions(s)[0], /sound\.a\.duo\/duo_q8_0 makerco\/duo@222222222222 model\.gguf and sound\.a\.plain\/plain_q8_0 leejet\/plain@444444444444 makerco\/duo\/model\.gguf are different .*sound\/makerco\/duo\/model\.gguf/);
});

test('targets compare without case, and after the Windows trailing dot and space rule', () => {
  const caseS = multiRepo();
  fileOf(caseS, PLAIN, 0).path = 'Plain.GGUF';
  const extra = structuredClone(caseS.entries.find(e => e.id === PLAIN));
  extra.id = 'sound.a.plain3'; extra.maker = 'leejet/plain3';
  extra.packages[0].files = [{ repo: 'leejet/plain3', revision: '9'.repeat(40), path: 'plain.gguf', bytes: 3, sha256: 'b'.repeat(64) }];
  caseS.entries.push(extra);
  assert.equal(collisions(caseS).length, 1, 'Plain.GGUF and plain.gguf');

  const dots = multiRepo();
  const duo = dots.entries[0];
  duo.makers.push('otherco/duo-codec.');
  duo.licences['otherco/duo-codec.'] = { name: 'Example Codec Licence' };
  duo.packages[0].files.push({ repo: 'otherco/duo-codec.', revision: '3'.repeat(40), path: 'model.gguf', bytes: 7, sha256: 'c'.repeat(64) });
  assert.equal(collisions(dots).length, 1, 'a repository folder ending in a dot is the folder without it on Windows');

  const upperRepo = multiRepo();
  const d = upperRepo.entries[0];
  d.makers.push('OtherCo/Duo-Codec');
  d.licences['OtherCo/Duo-Codec'] = { name: 'Example Codec Licence' };
  d.packages[0].files.push({ repo: 'OtherCo/Duo-Codec', revision: '3'.repeat(40), path: 'model.gguf', bytes: 7, sha256: 'c'.repeat(64) });
  assert.equal(collisions(upperRepo).length, 1, 'repository folders that differ only by case');
});

test('fetch: a stack with a target collision is refused as a stack error before anything runs', async t => {
  const s = multiRepo();
  fileOf(s, TRIO, 1).bytes += 1;
  const p = layoutProject(t, s);
  const run = await p.run(DUO);
  assert.equal(run.code, 1);
  assert.match(run.err, /target collision/);
  assert.equal(p.calls.run.length, 0);
});

// ------------------------------------------------------------------------------------------------ the coding-first mark

const CATALOG_DIR = path.join(path.dirname(stackPath('base')), '..', 'catalog');
const NO_CATALOG_DIR = path.join(path.dirname(stackPath('base')), '..', 'no-catalog-here');
const WITH_C = ['--catalog', CATALOG_DIR];
const cfStack = (edit = () => {}) => {
  const s = readJson(stackPath('coding-first'));
  edit(s);
  return s;
};
const dropSfxA = s => { s.entries = s.entries.filter(e => e.id !== 'sound.a.sfx-small'); };
const dropSfxC = s => { s.entries = s.entries.filter(e => e.id !== 'sound.c.sfx-skill'); };
const dropAllC = s => { s.entries = s.entries.filter(e => e.option !== 'C'); };
const partialD = s => { s.entries.find(e => e.option === 'D').tasks = ['music']; };

async function mark(t, s, extra = []) {
  const cwd = useDir(t);
  const file = writeJson(cwd, 'stack.json', s);
  const { deps } = makeDeps(cwd);
  const catalog = extra.includes('--catalog') ? [] : ['--catalog', NO_CATALOG_DIR];
  const out = await triage.runCli(['options', '--sheet', sheetPath('nvidia-24'), '--stack', file, '--need', 'music,sfx', '--json', ...catalog, ...extra], deps);
  assert.equal(out.code, 0, out.err);
  return JSON.parse(out.out).options.filter(o => o.recommended).map(o => o.letter);
}

test('external Skills, then native coding, take the mark over a full good A', async t => {
  assert.deepEqual(await mark(t, cfStack(), WITH_C), ['C']);
  assert.deepEqual(await mark(t, cfStack()), ['D']);
});

test('A partial and D all -> C when C covers every need', async t => {
  assert.deepEqual(await mark(t, cfStack(dropSfxA), WITH_C), ['C']);
});

test('A partial and D all -> D when C does not cover every need', async t => {
  assert.deepEqual(await mark(t, cfStack(dropSfxA)), ['D'], 'no catalog');
  assert.deepEqual(await mark(t, cfStack(s => { dropSfxA(s); dropSfxC(s); }), WITH_C), ['D'], 'C covers one need only');
});

test('A all and D partial -> A', async t => {
  assert.deepEqual(await mark(t, cfStack(partialD)), ['A']);
});

test('neither covers all -> C when C covers all', async t => {
  assert.deepEqual(await mark(t, cfStack(s => { dropSfxA(s); partialD(s); }), WITH_C), ['C']);
});

test('neither covers all and no C -> connected B covering every need, else available A', async t => {
  const none = () => cfStack(s => { dropSfxA(s); partialD(s); dropAllC(s); });
  assert.deepEqual(await mark(t, none()), ['A'], 'partial A takes the fallback mark');
  assert.deepEqual(await mark(t, none(), ['--connected', 'elevenlabs']), ['B'], 'connected B covers every need');
  assert.deepEqual(await mark(t, cfStack(s => { s.entries = s.entries.filter(e => e.option === 'D'); partialD(s); })), ['D']);
});

test('neither covers all, no C and D covers no need -> the existing order (B when connected services cover the rest, else partial A)', async t => {
  const noD = () => cfStack(s => {
    dropSfxA(s);
    dropAllC(s);
    s.entries.find(e => e.option === 'D').tasks = ['speech'];
    s.entries.find(e => e.server === 'elevenlabs').tasks = ['sfx'];
  });
  assert.deepEqual(await mark(t, noD(), ['--connected', 'elevenlabs']), ['B']);
  assert.deepEqual(await mark(t, noD()), ['A']);
});

test('realism gives a full good A the mark over C and D, then considers connected services', async t => {
  const realistic = [...WITH_C, '--realism', 'yes'];
  assert.deepEqual(await mark(t, cfStack(), [...realistic, '--connected', 'elevenlabs']), ['A']);
  const untested = cfStack(s => {
    Object.assign(s.entries.find(e => e.id === 'sound.a.music-small'), { untested: true, fitNote: 'Untested on this machine.' });
  });
  assert.deepEqual(await mark(t, untested, [...realistic, '--connected', 'elevenlabs']), ['B'], 'B covers all when a full A is untested');
  assert.deepEqual(await mark(t, cfStack(dropSfxA), realistic), ['A']);
  assert.deepEqual(await mark(t, cfStack(dropSfxA), [...realistic, '--connected', 'elevenlabs']), ['B']);
  assert.deepEqual(await mark(t, cfStack(dropSfxA), ['--connected', 'elevenlabs']), ['D']);
});

test('realism moves the fallback mark from D to a service that can cover every need after connection', async t => {
  const noA = cfStack(s => { s.entries = s.entries.filter(e => e.option !== 'A'); });
  assert.deepEqual(await mark(t, noA), ['D']);
  assert.deepEqual(await mark(t, noA, ['--realism', 'yes']), ['B']);
  noA.entries.find(e => e.server === 'elevenlabs').tasks = ['music'];
  assert.deepEqual(await mark(t, noA, ['--realism', 'yes']), ['D']);
});

test('the validator refuses a stack that still sets codingFirst', () => {
  assert.deepEqual(lib.validateStack(cfStack()), []);
  for (const value of [true, false, 'true', 1, 0, null, [], {}]) {
    const stack = cfStack();
    stack.codingFirst = value;
    assert.deepEqual(lib.validateStack(stack), ['codingFirst is gone: the coding-first order applies to every stack']);
  }
});

const realismNote = 'a realistic result was asked, so external Skills and native coding are not counted for the recommended mark';
const shippedStack = modality => new URL(`../../registry/skills/creative-tech-triage/references/stacks/${modality}.json`, import.meta.url);

for (const [modality, need] of [['image', 'image'], ['video', 'text-to-video'], ['sound', 'music']]) {
  test(`${modality}: realism no matches unsaid, and yes adds one note and preserves the option cards`, t => {
    const { deps } = makeDeps(useDir(t));
    const directory = fileURLToPath(new URL('../../registry/skills/external-skill-catalog/', import.meta.url));
    const catalog = triage.loadCatalog(deps, directory, modality);
    const args = { sheet: readJson(sheetPath('nvidia-24')), stack: readJson(shippedStack(modality)), needs: [need], catalog };
    const unsaid = triage.buildOptions(args);
    assert.deepEqual(triage.buildOptions({ ...args, realism: 'no' }), unsaid);
    const yes = triage.buildOptions({ ...args, realism: 'yes' });
    assert.equal(unsaid.options.find(o => o.recommended).letter, 'C');
    assert.equal(yes.options.find(o => o.recommended).letter, 'A');
    assert.ok(!unsaid.notes.includes(realismNote));
    assert.deepEqual(yes.notes, [...unsaid.notes, realismNote]);
    const cards = result => result.options.map(({ recommended, ...card }) => card);
    assert.deepEqual(cards(yes), cards(unsaid));
  });
}

test('realism takes yes or no, and 3D uses the 3d-realistic need for realism', async t => {
  const { deps } = makeDeps(useDir(t));
  const sheet = sheetPath('nvidia-24');
  for (const [modality, need, value, message] of [
    ['sound', 'music', 'maybe', '--realism must be yes or no'],
    ['3d', '3d-realistic', 'yes', '--realism is not used for 3D: ask for the 3d-realistic need instead'],
    ['3d', '3d-scene', 'no', '--realism is not used for 3D: ask for the 3d-realistic need instead'],
  ]) {
    const stack = shippedStack(modality);
    const args = { sheet: readJson(sheet), stack: readJson(stack), needs: [need] };
    const run = await triage.runCli(['options', '--sheet', sheet, '--stack', fileURLToPath(stack), '--need', need, '--realism', value], deps);
    assert.equal(run.code, 2);
    assert.equal(run.err.split('\n')[0], message);
    const error = modality === '3d' ? message : 'realism must be yes or no, not "maybe"';
    assert.throws(() => triage.buildOptions({ ...args, realism: value }), { message: error });
    if (modality === '3d') assert.ok(!triage.buildOptions(args).notes.includes(realismNote));
  }
});

// ------------------------------------------------------------------------------------------------ the third review's findings

test('review 3 (5): a model file may not take the manifest path or sit under the downloader folder .cache (any case)', async t => {
  const plainWith = file => { const s = multiRepo(); fileOf(s, PLAIN, 0).path = file; return s; };
  const reserved = s => lib.validateStack(s).filter(e => /reserved/.test(e));
  for (const file of ['manifest.json', 'Manifest.JSON', '.cache/x.gguf', '.CACHE/huggingface/x.gguf']) {
    assert.equal(reserved(plainWith(file)).length, 1, file);
  }
  for (const file of ['sub/manifest.json', 'manifest.json.bak', '.cache2/x.gguf', 'sub/.cache/x.gguf']) assert.deepEqual(reserved(plainWith(file)), [], file);
  const makersWith = file => { const s = multiRepo(); fileOf(s, DUO, 0).path = file; return s; };
  assert.equal(reserved(makersWith('.cache/huggingface/x')).length, 1, 'hf download keeps its metadata under <local-dir>/.cache');
  assert.equal(reserved(makersWith('manifest.json')).length, 1, 'a first segment of manifest.json is reserved in a repository folder too (it would make a folder where convert-stack or a reader expects a file)');
  const p = layoutProject(t, plainWith('manifest.json'));
  const run = await p.run(PLAIN);
  assert.equal(run.code, 1);
  assert.match(run.err, /reserved/);
  assert.equal(p.calls.run.length, 0);
});

test('review 3 (6): a maker is the entry\'s own repository, exactly: no case-folding, no owner-only match', () => {
  const entry = stack().entries[0];
  for (const repo of ['MAKERCO/DUO', 'makerco/Duo', 'Makerco/duo']) assert.equal(fetchStack.repoAllowed(repo, entry, 'sound'), false, repo);
  const plain = multiRepo().entries.find(e => e.id === PLAIN);
  assert.equal(fetchStack.repoAllowed('leejet/plain', plain, 'sound'), true);
  assert.equal(fetchStack.repoAllowed('Leejet/Plain', plain, 'sound'), false);
});

test('review 3 (9): separate fetches keep each other\'s manifest rows for a shared target', async t => {
  const p = layoutProject(t);
  assert.equal((await p.run(DUO)).code, 0);
  assert.equal((await p.run(TRIO)).code, 0);
  const rows = manifestOf(p.models).files;
  assert.deepEqual(rows.filter(r => r.target === SHARED).map(r => r.entry), [DUO, TRIO], 'both entries own the shared file');
  assert.equal(rows.length, 4);
});

test('review 3 (9): a run that downloads nothing but covers a new entry still records that entry\'s rows', async t => {
  const s = multiRepo();
  s.entries.find(e => e.id === TRIO).packages[0].files = [fileOf(s, TRIO, 1)];
  const p = layoutProject(t, s);
  assert.equal((await p.run(DUO)).code, 0);
  const second = await p.run(TRIO);
  assert.equal(second.code, 0, second.out + second.err);
  assert.deepEqual(manifestOf(p.models).files.filter(r => r.target === SHARED).map(r => r.entry), [DUO, TRIO]);
  assert.equal(p.downloads.filter(d => d.repo === 'otherco/duo-codec').length, 1, 'the shared file was downloaded once');
  assert.equal((await p.run(TRIO)).code, 1, 'nothing left to record');
  assert.equal((await p.run(DUO)).code, 1, 'the order of the rows does not matter');
});

test('review 3 (10): targets that differ only by Unicode normalisation collide, and the 20 GB count sees them as one file', async () => {
  const s = multiRepo();
  fileOf(s, PLAIN, 0).path = 'café.gguf';
  const extra = structuredClone(s.entries.find(e => e.id === PLAIN));
  extra.id = 'sound.a.plain4'; extra.maker = 'leejet/plain4';
  extra.packages[0].files = [{ repo: 'leejet/plain4', revision: '9'.repeat(40), path: 'café.gguf', bytes: 3, sha256: 'b'.repeat(64) }];
  s.entries.push(extra);
  assert.equal(collisions(s).length, 1, 'café and cafe + combining acute');
  const dirs = multiRepo();
  fileOf(dirs, PLAIN, 0).path = 'café/a.gguf';
  const second = structuredClone(dirs.entries.find(e => e.id === PLAIN));
  second.id = 'sound.a.plain5'; second.maker = 'leejet/plain5';
  second.packages[0].files = [{ repo: 'leejet/plain5', revision: '9'.repeat(40), path: 'café/A.gguf', bytes: 3, sha256: 'b'.repeat(64) }];
  dirs.entries.push(second);
  assert.equal(collisions(dirs).length, 1, 'each segment is normalised');
});

test('review 3 (10): a held row and a planned file that are one destination up to normalisation count once', async t => {
  const s = multiRepo();
  fileOf(s, PLAIN, 0).path = 'café.gguf';
  const p = layoutProject(t, s);
  writeJson(p.cwd, 'proj/media/models/sound/manifest.json', {
    schema: 'creative-tech-triage-manifest/1', modality: 'sound',
    files: [{ entry: 'sound.a.old', repo: 'oldco/old', revision: '5'.repeat(40), path: 'café.gguf', bytes: 19.95e9, sha256: 'a'.repeat(64) }],
  });
  const run = await p.run(PLAIN, ['--dry-run']);
  assert.equal(run.code, 0, run.out + run.err);
});

test('each maker licence may carry a note: printed on the card and page, and refused when empty', async t => {
  const s = withEntry(e => {
    e.licence = { ...e.licence, note: 'First maker note.' };
    e.licences['otherco/duo-codec'] = { ...e.licences['otherco/duo-codec'], note: 'Second maker note.' };
  });
  assert.deepEqual(lib.validateStack(s), []);
  const a = (await options(t, s, ['--use', 'company'])).options.find(o => o.letter === 'A');
  assert.equal(a.picks.length, 1);
  assert.match(a.description, /licence heads-up: makerco\/duo: MIT\. First maker note; otherco\/duo-codec: Example Codec Licence, free only below USD 500,000 revenue a year, and it needs the credit line "Codec by Otherco"\. Second maker note; company use: the copyright line is added/);
  assert.doesNotMatch(a.description, /\.[.;]/);
  const page = triage.renderStackPage(s);
  assert.match(page, /^Licence: MIT \(MIT\), commercial use yes\. First maker note\.$/m);
  assert.match(page, /^Licence of otherco\/duo-codec: Example Codec Licence \(LicenseRef-Codec\), commercial use conditional, free for a small business, revenue limit USD 500000, credit "Codec by Otherco"\. Second maker note\.$/m);
  assert.match(errorsOf(e => { e.licence.note = ''; }).join('\n'), /entry sound\.a\.duo: the licence note of makerco\/duo must be non-empty text/);
  assert.match(errorsOf(e => { e.licences['otherco/duo-codec'].note = '   '; }).join('\n'), /entry sound\.a\.duo: the licence note of otherco\/duo-codec must be non-empty text/);
  assert.match(errorsOf(e => { e.licences['otherco/duo-codec'].note = 42; }).join('\n'), /entry sound\.a\.duo: the licence note of otherco\/duo-codec must be non-empty text/);
});
