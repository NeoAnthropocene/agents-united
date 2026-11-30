// Plan 053 3D-2 groundwork: an option A entry with several maker repositories (makers, licences) and the per-modality fit
// registry. Fixture stack, fake deps, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { FITS, fitFor } from '../../registry/skills/creative-tech-triage/scripts/fit-registry.mjs';
import { pickVideo } from '../../registry/skills/creative-tech-triage/scripts/fit-video.mjs';
import { makeDeps, readJson, sheetPath, stackPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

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
  assert.match(refused.err, /D23: the repository evilco.duo-codec is not from the maker/);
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
    assert.match(run.err, /D22: the licence .* of Duo Music has not been accepted/);
  }
  const missing = await fetchWith(t, [ACCEPT(MIT)]);
  assert.match(missing.err, /Example Codec Licence/);
  const both = await fetchWith(t, [ACCEPT(MIT), ACCEPT(CODEC)]);
  assert.doesNotMatch(both.err, /D22/);
});

test('D22: two repositories under one licence name need that acceptance once', async t => {
  const same = withEntry(e => { e.licences['otherco/duo-codec'].name = MIT; });
  const run = await fetchWith(t, [ACCEPT(MIT)], same);
  assert.doesNotMatch(run.err, /D22/);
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

test('the fit registry: sound and image use pickEntry, video pickVideo, an unregistered modality falls back to pickEntry', () => {
  assert.equal(fitFor('sound'), lib.pickEntry);
  assert.equal(fitFor('image'), lib.pickEntry);
  assert.equal(fitFor('unregistered'), lib.pickEntry);
  assert.equal(fitFor('toString'), lib.pickEntry);
  assert.equal(fitFor('video'), pickVideo);
  assert.deepEqual(Object.keys(FITS).sort(), ['image', 'sound', 'video']);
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
