// Fit heuristic, read 2026-12-01: https://github.com/NeoAnthropocene/agents-universe/blob/823db53d8e6f227d9ee596b51cefaee1f22bfc63/docs/research/2026-11-skill-gap/video-stack-research.md
// Package budget from https://huggingface.co/Lightricks/LTX-2.5/tree/69ecadd4932572caf956135d41cbcdbd697aa442 (read 2026-12-01).
import { fingerprintHash } from '../../registry/skills/system-specs/scripts/specs.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildOptions, renderHelperPicks, renderStackPage, runCli } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { runCli as fetchStack } from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { COMFY_INSTALL_STEP, comfyuiVersion, deriveMachine, hasComfyui, validateStack } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { pickVideo } from '../../registry/skills/creative-tech-triage/scripts/fit-video.mjs';
import { fitTable } from '../../registry/skills/creative-tech-triage/scripts/hf-fit.mjs';
import { listing, makeDeps, ok, readJson, sheetPath, useDir, withoutListings, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const video = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/video.json', import.meta.url));
/** The video stack for a fetch run: the stand-in runtime archives cannot meet its real listing pins. */
const fetchVideo = t => writeJson(useDir(t), 'video.json', withoutListings(readJson(video)));
const id = 'video.a.ltx25.int8-comfy';
const sdId = 'video.a.ltx25.sdcpp';
const need = 'video-with-audio';
const sheets = ['nvidia-24', 'nvidia-16', 'nvidia-8', 'apple-silicon-16', 'amd-8', 'cpu-only-16'];
const found = { status: 'found', via: 'folder', version: null };
const find = stack => stack.entries.find(e => e.id === id);

const revision = '69ecadd4932572caf956135d41cbcdbd697aa442';
const evidence = "sizes and SHA-256 from the maintainer's signed-in listing of the gated repository, read 2026-12-01 at revision 69ecadd4...; not downloaded, not verified against the bytes";

const cardUrl = `https://huggingface.co/Lightricks/LTX-2.5/blob/${revision}/README.md`;
function checkNotice(text) {
  assert.match(text, /Agree and Access.*Hugging Face.*contact details with Lightricks/i);
  assert.match(text, /marketing and targeted ads/i);
  assert.match(text, /opt out.*privacy policy/i);
  assert.ok(text.includes(cardUrl));
  assert.ok(text.indexOf('Agree and Access') < text.indexOf('hf auth login'));
  if (text.includes('Agree to the terms')) assert.ok(text.indexOf('opt out') < text.indexOf('Agree to the terms'));
}

function makeLtxFetchDeps(cwd, { conversionStatus = 'ok' } = {}) {
  const stack = readJson(video);
  const entry = stack.entries.find(e => e.id === sdId);
  const runtime = stack.runtimes.find(r => r.id === entry.runtime);
  const expected = new Map();
  const bytesOnDisk = Buffer.from('fake fixture bytes');
  for (const file of entry.packages[0].files) {
    const target = path.join(cwd, 'proj', 'media', 'models', 'video', file.repo, ...file.path.split('/'));
    expected.set(target, { bytes: file.bytes, sha256: file.sha256 });
  }
  const assets = new Map();
  for (const build of runtime.builds) {
    for (const item of [build, ...(build.companion ? [build.companion] : [])]) assets.set(item.asset, item);
  }
  const outputRel = path.join(entry.packages[0].files.find(file => file.slot === 'llm').repo, ...entry.encoderConversion.outputPath.split('/'));
  const outputAbs = path.join(cwd, 'proj', 'media', 'models', 'video', outputRel);
  const converted = Buffer.from('converted fixture');
  const convertedHash = crypto.createHash('sha256').update(converted).digest('hex');
  const { deps, calls } = makeDeps(cwd, {
    resolve: () => null,
    listArchive: async () => ({ members: [] }),
    hashFile: async file => {
      const archive = file.endsWith('.part') ? file.slice(0, -5) : file;
      const found = expected.get(file) ?? expected.get(archive);
      if (!found) throw new Error('test fixture has no hash for this file');
      return found;
    },
    download: async (url, dest) => {
      const item = assets.get(path.basename(new URL(url).pathname));
      assert.ok(item, `unexpected runtime asset ${path.basename(dest)}`);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, bytesOnDisk);
      expected.set(dest, { bytes: item.bytes, sha256: item.sha256 });
      expected.set(dest.slice(0, -5), { bytes: item.bytes, sha256: item.sha256 });
    },
    run: async (cmd, args) => {
      if (cmd === 'uvx' && args.includes('info')) return ok('{"gated":false}');
      if (cmd === 'uvx' && args.includes('download')) {
        const file = entry.packages[0].files.find(candidate => candidate.path === args[5]);
        assert.ok(file, `unexpected model path ${args[5]}`);
        const localDir = args[args.indexOf('--local-dir') + 1];
        const target = path.join(localDir, ...file.path.split('/'));
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, bytesOnDisk);
        expected.set(target, { bytes: file.bytes, sha256: file.sha256 });
        return ok();
      }
      if (cmd === 'unzip' || cmd === 'tar') {
        const dirFlag = cmd === 'unzip' ? '-d' : '-C';
        const runtimeDir = args[args.indexOf(dirFlag) + 1];
        fs.mkdirSync(runtimeDir, { recursive: true });
        fs.writeFileSync(path.join(runtimeDir, 'sd-cli'), 'fake runtime');
        fs.writeFileSync(path.join(runtimeDir, 'sd-cli.exe'), 'fake runtime');
        return ok();
      }
      if (cmd.endsWith('sd-cli') || cmd.endsWith('sd-cli.exe')) {
        if (conversionStatus !== 'ok') return { status: conversionStatus, code: 1 };
        const output = args[args.indexOf('-o') + 1];
        fs.mkdirSync(path.dirname(output), { recursive: true });
        fs.writeFileSync(output, converted);
        expected.set(output, { bytes: converted.length, sha256: convertedHash });
        return ok();
      }
      assert.fail(`unexpected command ${cmd}`);
    },
  });
  return { deps, calls, outputAbs, outputRel: outputRel.replace(/\\/g, '/'), converted, convertedHash };
}

test('both LTX routes cite the pinned model card and the immutable commercial licence', () => {
  for (const entry of readJson(video).entries.filter(e => [id, sdId].includes(e.id))) {
    const { modelCard, url } = entry.licence;
    assert.equal(modelCard.url, cardUrl);
    assert.equal(modelCard.readOn, '2026-12-02');
    assert.equal(modelCard.license, 'other');
    assert.equal(modelCard.license_name, 'ltx-2.x-community-license-agreement');
    assert.equal(modelCard.license_link, 'https://github.com/Lightricks/LTX-2/blob/main/LICENSE-2_x');
    assert.ok(url.endsWith('/c3a7efb18256cba2d76cc32f5b47811d7c9ad642/LICENSE-2_x'));
  }
});

test('sd.cpp uses four ungated Unsloth GGUF rungs, projected Gemma 4, conv video VAE and audio VAE', () => {
  const stack = readJson(video);
  const entry = stack.entries.find(e => e.id === sdId);
  assert.ok(entry);
  assert.equal(entry.status, 'candidate');
  assert.equal(entry.fit, 'largest-component');
  assert.equal(entry.needsSignIn, true);
  assert.deepEqual(entry.packages.map(p => p.precision), ['q8_0', 'q6_k', 'q5_k_m', 'ud-q4_k_xl']);
  const sizes = [22779666816, 17806270848, 15631524224, 14000234880];
  for (const [i, pkg] of entry.packages.entries()) {
    assert.deepEqual(pkg.files.map(f => [f.slot, f.path, f.bytes]), [
      ['diffusion_model', `ltx-2.5-22b-dev-${pkg.precision.toUpperCase()}.gguf`, sizes[i]],
      ['llm', 'text_encoders/gemma4-12b-with-proj-ltx-2.5-bf16.safetensors', 26263858182],
      ['vae', 'vae/ltx-2.5-video-vae-conv-bf16.safetensors', 1452269922],
      ['audio_vae', 'vae/ltx-2.5-audio-vae-bf16.safetensors', 364866540],
    ]);
    for (const f of pkg.files) {
      assert.equal(f.repo, 'unsloth/LTX-2.5-GGUF');
      assert.equal(f.revision, 'ac3c540c6025903784336e99b2dc179385c4c3b7');
      assert.equal(f.gated, false);
      assert.match(f.sha256, /^[a-f0-9]{64}$/);
    }
  }
  const pins = JSON.parse(fs.readFileSync(new URL('../../registry/tested-pins.json', import.meta.url), 'utf8'));
  assert.equal(pins.entries.some(pin => pin.id === 'hf-video-ltx25-sdcpp-q4-k-m'), false);
  assert.deepEqual(validateStack(stack), []);
  entry.packages[0].files[0].repo = 'city96/LTX-2.5-GGUF';
  assert.match(validateStack(stack).join(), /unsloth\/LTX-2.5-GGUF/);
});

test('sd.cpp requires an encoder conversion block whose estimate matches the stored factor', () => {
  const stack = readJson(video);
  const entry = stack.entries.find(e => e.id === sdId);
  assert.deepEqual(validateStack(stack), []);
  delete entry.encoderConversion;
  assert.match(validateStack(stack).join(), /encoderConversion/);
  entry.encoderConversion = readJson(video).entries.find(e => e.id === sdId).encoderConversion;
  entry.encoderConversion.estimatedBytes += 1;
  assert.match(validateStack(stack).join(), /estimatedBytes/);
});

test('sd.cpp keeps the maker gate and conditional licence when loading a stack by path', () => {
  const stack = readJson(video);
  const entry = stack.entries.find(e => e.id === sdId);
  entry.needsSignIn = false;
  assert.match(validateStack(stack).join(), /sign-in/);
  entry.needsSignIn = true;
  entry.licence.url = entry.licence.modelCard.license_link;
  assert.match(validateStack(stack).join(), /pinned.*licence|licence.*pinned/);
});

test('LTX validation requires the gate notice and a pinned Hugging Face model card', () => {
  const stack = readJson(video);
  assert.deepEqual(validateStack(stack), []);

  for (const edit of [
    entry => { delete entry.licence.modelCard.gateNotice; },
    entry => { entry.licence.modelCard.url = 'https://huggingface.co/Lightricks/LTX-2.5/blob/main/README.md'; },
  ]) {
    const invalid = structuredClone(stack);
    edit(find(invalid));
    assert.notDeepEqual(validateStack(invalid), []);
  }
});

test('sd.cpp stays a primary fallback when found ComfyUI is held and an alternative when it fits', () => {
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.gpus[0].vramGiB = 48;
  const stack = readJson(video);
  const options = () => buildOptions({ sheet, stack, needs: [need] });
  const table = () => fitTable(sheet, stack).entries.find(e => e.id === sdId);
  let result = options();
  const card = result.options[0];
  assert.equal(card.picks[0].entry, sdId);
  assert.equal(card.picks[0].needGiB, 31.52);
  assert.equal(card.picks[0].downloadBytes, 50860661460);
  assert.equal(card.picks[0].precision, 'q8_0');
  assert.equal(table().packages[0].needGiB, 31.52);
  assert.equal(card.recommended, true);
  assert.equal(card.needsStep, null);
  assert.match(card.description, /experimental/i);
  assert.match(card.description, /heuristic/i);
  assert.match(card.description, /USD 10,000,000/);
  checkNotice(card.description);
  checkNotice(result.askUser.options[0].description);
  sheet.memoryGiB = 35;
  assert.equal(options().options[0].picks.some(p => p.entry === sdId), false);
  sheet.memoryGiB = 36;
  assert.equal(options().options[0].picks[0].precision, 'ud-q4_k_xl');
  sheet.gpus[0].vramGiB = 15;
  assert.ok(table().packages.every(p => p.verdict === 'no-fit'));
  sheet.gpus[0].vramGiB = 48;
  sheet.comfyui = found;
  const comfyEntry = stack.entries.find(e => e.id === id);
  comfyEntry.status = 'held';
  comfyEntry.holdReason = 'test hold';
  result = options();
  assert.deepEqual(result.options[0].picks.map(p => p.entry), [sdId]);
  assert.doesNotMatch(result.options[0].description, /Alternative for synced audio/);
  comfyEntry.status = 'candidate';
  delete comfyEntry.holdReason;
  result = options();
  assert.deepEqual(result.options[0].picks.map(p => p.entry), [id]);
  assert.equal(result.options[0].picks.some(p => p.entry === sdId), false);
  assert.match(result.options[0].description, /alternative.*experimental/i);
  checkNotice(result.askUser.options[0].description);
});

test('pickVideo refuses a held sd.cpp entry directly', () => {
  const stack = readJson(video);
  const entry = { ...stack.entries.find(e => e.id === sdId), status: 'held', holdReason: 'test hold' };
  const machine = deriveMachine(readJson(sheetPath('nvidia-24')));
  const runtime = stack.runtimes.find(r => r.id === entry.runtime);
  assert.deepEqual(pickVideo(machine, runtime, entry), { verdict: 'no-fit', reason: 'held', notes: [] });
});

test('the documented macOS route fits sufficient unified memory, AMD is outside the LTX guide', () => {
  const stack = readJson(video);
  const fits = sheet => fitTable(sheet, stack).entries.find(e => e.id === sdId).packages;
  const mac = readJson(sheetPath('apple-silicon-16'));
  mac.memoryGiB = 96;
  assert.equal(fits(mac)[0].verdict, 'fits-slow');
  const amd = readJson(sheetPath('amd-8'));
  amd.memoryGiB = 96;
  amd.gpus[0].vramGiB = 48;
  assert.ok(fits(amd).every(p => p.verdict === 'no-fit'));
});

test('both routes disclose the maker gate before a fetch sign-in, even through the ungated mirror', async t => {
  const cwd = useDir(t);
  const { deps, calls } = makeDeps(cwd);
  for (const entry of [id, sdId]) {
    const licence = find(readJson(video)).licence.name;
    writeJson(cwd, 'proj/media/project.json', { triage: { video: { pick: 'A', answeredBy: 'user',
      licenceAccepted: [{ entry, licence, on: '2026-12-02' }], hfLogin: false } } });
    const result = await fetchStack(['--project','proj','--entry',entry,'--stack',video,'--dry-run'], deps);
    assert.equal(result.code, 2);
    checkNotice(result.err);
  }
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});

test('sd.cpp dry-run requires a fitting sheet and plans the same package as the option card', async t => {
  const cwd = useDir(t);
  const { deps, calls } = makeDeps(cwd);
  const sheet = readJson(sheetPath('nvidia-24'));
  const stack = readJson(video);
  const licence = find(stack).licence.name;
  writeJson(cwd, 'proj/media/project.json', { triage: { video: { pick: 'A', answeredBy: 'user',
    licenceAccepted: [{ entry: sdId, licence, on: '2026-12-02' }], hfLogin: true, largeDownloadApproved: true } } });
  const args = ['--stack', video, '--project', 'proj', '--entry', sdId, '--dry-run'];
  assert.match((await fetchStack(args, deps)).err, /--sheet/);
  const dryRun = () => fetchStack([...args, '--sheet', writeJson(cwd, 'sheet.json', sheet)], deps);
  sheet.gpus[0].vramGiB = 12;
  assert.match((await dryRun()).err, /does not fit/);
  sheet.gpus[0].vramGiB = 48;
  const result = await dryRun();
  assert.equal(result.code, 0, result.err);
  assert.match(result.out, /50\.86 GB/);
  assert.match(result.out, /sd-cli -M convert -m [^\n]*gemma4-12b-with-proj-ltx-2\.5-bf16\.safetensors --type q8_0 -o [^\n]*gemma4-12b-with-proj-ltx-2\.5-Q8_0\.gguf/);
  assert.match(result.out, /14\.45 GB/);
  assert.match(result.out, /encoderConversionApproved/);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
  const realArgs = ['--stack', fetchVideo(t), '--project', 'proj', '--entry', sdId, '--sheet', writeJson(cwd, 'sheet.json', sheet)];
  const unapproved = makeLtxFetchDeps(cwd);
  const permittedDownloads = await fetchStack([...realArgs, '--runtime'], unapproved.deps);
  assert.equal(permittedDownloads.code, 0, permittedDownloads.err);
  assert.match(permittedDownloads.out, /conversion.*still.*approved/i);
  assert.ok(unapproved.calls.run.some(([, args]) => args.includes('download')));
  assert.equal(unapproved.calls.run.filter(([cmd]) => /sd-cli(?:\.exe)?$/.test(cmd)).length, 0);
});

test('fetch-stack runs one approved conversion with the pinned runtime and skips its matching manifest record', async t => {
  const cwd = useDir(t);
  const stack = readJson(video);
  const entry = stack.entries.find(e => e.id === sdId);
  const licence = entry.licence.name;
  const record = { pick: 'A', answeredBy: 'user', hfLogin: true, largeDownloadApproved: true,
    encoderConversionApproved: true, licenceAccepted: [{ entry: sdId, licence, on: '2026-12-02' }] };
  writeJson(cwd, 'proj/media/project.json', { triage: { video: record } });
  const harness = makeLtxFetchDeps(cwd);
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.os.family = 'linux';
  sheet.gpus[0].vramGiB = 48;
  const args = ['--stack', fetchVideo(t), '--project', 'proj', '--entry', sdId, '--sheet', writeJson(cwd, 'sheet.json', sheet), '--runtime'];
  const inputFile = entry.packages[0].files.find(f => f.slot === 'llm');
  const input = path.join(cwd, 'proj', 'media', 'models', 'video', inputFile.repo, ...inputFile.path.split('/'));
  const plan = await fetchStack([...args, '--dry-run'], harness.deps);
  assert.equal(plan.code, 0, plan.err);
  assert.ok(plan.out.includes(`-m ${input} --type q8_0 -o ${harness.outputAbs}`));
  const result = await fetchStack(args, harness.deps);
  assert.equal(result.code, 0, result.err);
  const conversions = harness.calls.run.filter(([cmd]) => /sd-cli(?:\.exe)?$/.test(cmd));
  assert.equal(conversions.length, 1);
  assert.deepEqual(conversions[0][1], ['-M', 'convert', '-m', input, '--type', 'q8_0', '-o', harness.outputAbs]);
  const manifest = readJson(path.join(cwd, 'proj/media/models/video/manifest.json'));
  assert.deepEqual(manifest.converted, [{
    path: harness.outputRel,
    bytes: harness.converted.length,
    sha256: harness.convertedHash,
    convertedAt: '2026-11-29T12:00:00.000Z',
  }]);

  const rerun = await fetchStack(args, harness.deps);
  assert.equal(rerun.code, 1, rerun.err);
  assert.equal(harness.calls.run.filter(([cmd]) => /sd-cli(?:\.exe)?$/.test(cmd)).length, 1);
});

test('fetch-stack reports an approved conversion failure as exit 4 after the model downloads', async t => {
  const cwd = useDir(t);
  const entry = readJson(video).entries.find(e => e.id === sdId);
  writeJson(cwd, 'proj/media/project.json', { triage: { video: {
    pick: 'A', answeredBy: 'user', hfLogin: true, largeDownloadApproved: true, encoderConversionApproved: true,
    licenceAccepted: [{ entry: sdId, licence: entry.licence.name, on: '2026-12-02' }],
  } } });
  const harness = makeLtxFetchDeps(cwd, { conversionStatus: 'error' });
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.os.family = 'linux';
  sheet.gpus[0].vramGiB = 48;
  const sheetFile = writeJson(cwd, 'sheet.json', sheet);
  const args = ['--stack', fetchVideo(t), '--project', 'proj', '--entry', sdId, '--sheet', sheetFile, '--runtime'];
  const result = await fetchStack(args, harness.deps);
  assert.equal(result.code, 4);
  assert.match(result.err, /stopped after writing:.*conversion/i);
  assert.ok(harness.calls.run.some(([, args]) => args.includes('download')));
  assert.equal(harness.calls.run.filter(([cmd]) => /sd-cli(?:\.exe)?$/.test(cmd)).length, 1);
  assert.equal(readJson(path.join(cwd, 'proj/media/models/video/manifest.json')).converted, undefined);
  const rec = readJson(path.join(cwd, 'proj/media/project.json'));
  rec.triage.video.encoderConversionApproved = false;
  writeJson(cwd, 'proj/media/project.json', rec);
  const gatedStop = makeDeps(cwd, {
    run: async cmd => {
      assert.notEqual(cmd, 'sd-cli');
      return { status: 'refused', reason: 'reached gated check past encoder consent' };
    },
  });
  const allowed = await fetchStack(args.filter(arg => arg !== '--runtime'), gatedStop.deps);
  assert.equal(allowed.code, 2);
  assert.match(allowed.err, /reached gated check past encoder consent/);
  assert.equal(gatedStop.calls.run.length, 1);
  assert.equal(gatedStop.calls.run[0][0], 'uvx');
});

test('candidate pins match the two-stage distilled workflow and the gated maker listing', () => {
  const stack = readJson(video);
  const e = find(stack);
  assert.equal(e.status, 'candidate');
  assert.equal(e.evidence.status, evidence);
  assert.equal(e.packages.length, 1);
  const files = e.packages[0].files;
  assert.deepEqual(files.map(f => [f.slot, f.bytes]), [
    ['diffusion_model', 21504034224], ['llm', 15372969374], ['vae', 1472223346],
    ['audio_vae', 364866540], ['upscaler', 995778752],
  ]);
  for (const f of files) {
    assert.equal(f.repo, 'Lightricks/LTX-2.5');
    assert.equal(f.revision, revision);
    assert.equal(f.gated, 'auto');
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
    assert.match(f.path, /\.safetensors$/);
  }
  assert.match(e.licence.url, /Lightricks\/LTX-2\/[a-f0-9]{40}\/LICENSE-2_x$/);
  assert.equal(e.needsSignIn, true);
  assert.equal(e.makerGated, 'auto');
  assert.equal(e.audioOut, 'source-only');
  assert.equal(e.promptGuide, 'generative-media-prompting/references/models/ltx25.md');
  assert.equal(e.licence.commercial, 'conditional');
  assert.equal(e.licence.revenueLimitUsd, 10000000);
  assert.deepEqual(e.workflow.customNodes, []);
  assert.deepEqual(validateStack(stack), []);
  e.workflow.customNodes.push({ owner: 'Example', name: 'ExampleNodes', revision: 'main', licence: 'MIT' });
  assert.match(validateStack(stack).join(), /hold.*custom node/i);
});

test('conditional ComfyUI licences require a pinned URL, quote, and finite revenue limit', () => {
  const stack = readJson(video);
  const entry = find(stack);
  assert.deepEqual(validateStack(stack), []);

  const unpinned = structuredClone(stack);
  find(unpinned).licence.url = 'https://github.com/Lightricks/LTX-2/tree/main/LICENSE-2_x';
  assert.notDeepEqual(validateStack(unpinned), []);

  for (const licence of [
    { ...entry.licence, quote: undefined },
    { ...entry.licence, revenueLimitUsd: Infinity },
  ]) {
    const invalid = structuredClone(stack);
    find(invalid).licence = licence;
    assert.notDeepEqual(validateStack(invalid), []);
  }
});

for (const name of sheets) {
  test(`${name}: present or absent, ordinary video keeps its Wan pick and synced audio follows the local fit`, async t => {
    const cwd = useDir(t);
    const { deps, calls } = makeDeps(cwd);
    for (const present of [true, false]) {
      const sheet = readJson(sheetPath(name));
      if (present) sheet.comfyui = found;
      const input = writeJson(cwd, 'sheet.json', sheet);
      const res = await runCli(['options', '--sheet', input, '--stack', video, '--need', need, '--json'], deps);
      assert.equal(res.code, 0, res.err);
      const { options } = JSON.parse(res.out);
      assert.equal(fitTable(sheet, readJson(video)).entries.find(e => e.id === sdId).packages.some(p => p.verdict !== 'no-fit'), name === 'nvidia-24');
      assert.deepEqual(options.map(x => x.letter + (x.recommended ? '*' : '')),
        name === 'nvidia-24' ? ['A*', 'B', 'D'] : ['A', 'B*', 'D']);
      const regular = buildOptions({ sheet, stack: readJson(video), needs: ['text-to-video'] });
      assert.ok(regular.options[0].picks.every(p => p.entry !== id));
      const a = options[0];
      assert.equal(a.picks[0]?.entry, name === 'nvidia-24' ? (present ? id : sdId) : undefined);
      if (name !== 'nvidia-24' || !present) continue;
      assert.equal(a.setup.downloadBytes, 39709872236);
      assert.match(a.description, /heuristic.*2026-12-01/);
      assert.equal(a.available, present);
      assert.equal(a.needsStep, present ? null : `${COMFY_INSTALL_STEP} On Windows the Desktop build is that release.`);
      assert.match(a.description, /free Hugging Face account.*agree.*hf auth login/i);
      checkNotice(a.description);
      assert.match(a.description, /USD 10,000,000/);
      assert.match(a.description, /large download.*go-ahead/);
      assert.equal(a.setup.largeDownload, true);
      assert.doesNotMatch(a.description, /\b(?:VID|IMG|TRI)-\d|\b[DO]\d+\b/);
    }
    assert.deepEqual(calls, { run: [], fetch: [], download: [] });
  });
}

test('offload fits at 16 GiB with enough RAM and a sheet tool or probe can establish presence', () => {
  const sheet = readJson(sheetPath('nvidia-16'));
  sheet.memoryGiB = 45;
  sheet.tools.push({ name: 'comfyui', status: 'present', version: null });
  const stack = readJson(video);
  const card = () => buildOptions({ sheet, stack, needs: [need] }).options[0];
  assert.equal(fitTable(sheet, stack).entries.find(e => e.id === id).packages[0].verdict, 'fits-offload');
  assert.equal(card().picks[0].verdict, 'fits-offload');
  assert.equal(card().needsStep, null);
  sheet.memoryGiB = 44;
  assert.deepEqual(card().picks, []);
  sheet.memoryGiB = 45;
  sheet.gpuBackends.cuda = 'absent';
  assert.deepEqual(card().picks, []);
});

test('ComfyUI fit is unknown when NVIDIA VRAM is unknown', () => {
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.gpus[0].vramGiB = null;
  sheet.comfyui = found;
  const fit = fitTable(sheet, readJson(video)).entries.find(e => e.id === id).packages[0];
  assert.equal(fit.verdict, 'unknown');
  assert.equal(fit.reason, 'memory unknown');
});

test('ComfyUI fit uses the NVIDIA card with the most VRAM', () => {
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.gpus = [
    { ...sheet.gpus[0], name: 'NVIDIA GeForce RTX 4070', vramGiB: 12 },
    { ...sheet.gpus[0], name: 'NVIDIA GeForce RTX 4090', vramGiB: 24 },
  ];
  sheet.comfyui = found;
  const fit = fitTable(sheet, readJson(video)).entries.find(e => e.id === id).packages[0];
  assert.equal(fit.availableGiB, 24);
  assert.equal(fit.verdict, 'fits');
});

test('options CLI accepts a declared ComfyUI tool on an otherwise valid sheet', async t => {
  const cwd = useDir(t);
  const sheet = readJson(sheetPath('nvidia-24'));
  // The extra reading must be named exactly `comfyui` and agree with the sheet's comfyui field (review of lane A).
  sheet.comfyui = found;
  sheet.tools.push({ name: 'comfyui', status: 'present', version: null });
  const { deps } = makeDeps(cwd);
  const options = async () => runCli(['options', '--sheet', writeJson(cwd, 'tools.json', sheet), '--stack', video, '--need', need, '--json'], deps);
  const result = await options();
  assert.equal(result.code, 0, result.err);
  assert.equal(JSON.parse(result.out).options[0].needsStep, null);
  sheet.tools.pop();
  sheet.comfyui = { status: 'not found', via: null, version: null };
  sheet.os.family = 'linux';
  sheet.gpus[0].vramGiB = 16;
  const linux = await options();
  assert.equal(linux.code, 0, linux.err);
  assert.equal(JSON.parse(linux.out).options[0].needsStep, COMFY_INSTALL_STEP);
});

test('a held node, licence, sign-in, fit, install and large-download gates all precede fetch', async t => {
  const cwd = useDir(t);
  const { deps, calls } = makeDeps(cwd);
  const stack = readJson(video);
  assert.deepEqual(validateStack(stack), []);
  const e = find(stack);
  e.status = 'held';
  stack.entries = stack.entries.filter(entry => entry.id !== sdId);
  e.holdReason = 'Required pack Example/ExampleNodes has no pinned commit.';
  e.workflow.customNodes.push({ owner: 'Example', name: 'ExampleNodes', revision: null, licence: 'MIT' });
  const held = writeJson(cwd, 'held.json', stack);
  const heldCard = buildOptions({ sheet: readJson(sheetPath('nvidia-24')), stack, needs: [need] }).options[0];
  assert.deepEqual(heldCard.picks, []);
  assert.match(heldCard.description, /ExampleNodes/);
  const record = { pick: 'A', answeredBy: 'user', use: 'company', hfLogin: true, largeDownloadApproved: true,
    licenceAccepted: [{ entry: id, licence: find(stack).licence.name, on: '2026-12-01' }] };
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.comfyui = found;
  const present = writeJson(cwd, 'present.json', sheet);
  async function check(source, input, overrides, pattern) {
    writeJson(cwd, 'proj/media/project.json', { triage: { video: { ...record, ...overrides } } });
    const before = listing(cwd);
    const r = await fetchStack(['--project','proj','--entry',id,'--stack',source,'--dry-run','--package',e.packages[0].id,
      ...(input ? ['--sheet', input] : [])], deps);
    assert.equal(r.code, pattern ? 2 : 0, r.err);
    if (pattern) assert.match(r.err, pattern);
    if (!pattern || overrides.largeDownloadApproved === false) {
      assert.match(r.out || r.err, /heuristic/i);
      assert.match(r.out || r.err, /https:\/\/huggingface.co\/Lightricks\/LTX-2\.5\/tree\/[a-f0-9]{40}/);
      assert.match(r.out || r.err, /2026-12-01/);
    }
    assert.deepEqual(listing(cwd), before);
  }
  await check(held, null, {}, /held.*ExampleNodes/i);
  await check(video, present, { licenceAccepted: [], annualRevenueUsd: 10000001 }, /licence.*not been accepted/);
  await check(video, present, { hfLogin: false }, /hf auth login/);
  await check(video, present, { largeDownloadApproved: false }, /largeDownloadApproved/);
  await check(video, null, {}, /--sheet/);
  for (const name of sheets.slice(1)) await check(video, sheetPath(name), {}, /does not fit/);
  await check(video, sheetPath('nvidia-24'), {}, /Install the current ComfyUI release from Comfy-Org\/ComfyUI \(GPL-3\.0\)\. On Windows the Desktop build is that release\./);
  const approvedInstall = /Install ComfyUI first \(the approved step\), collect a new System Specs sheet, and run fetch again/;
  await check(video, sheetPath('nvidia-24'), { machineWideApproved: ['ComfyUI'] }, approvedInstall);
  await check(video, sheetPath('nvidia-24'), { machineWideApproved: ['ComfyUI Desktop'] }, approvedInstall);
  await check(video, present, {}, null);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});

// 121 frames at 24 fps. Q8, Q6, Q5 and UD-Q4 staged VRAM (GiB, largest staged part x 1.25 + A), respectively:
// 480p (A=3): 29.52, 23.73, 21.20, 19.82. 720p (A=5): 31.52, 25.73, 23.20, 21.82.
// RAM (sum staged x 1.1 + 4 GiB): 44.00, 38.90, 36.67, 35.01.
// Q8_0 encoder upper estimate: ceil(26,263,858,182 * 0.55) = 14,445,122,001 bytes (13.45 GiB). BF16 stays on disk.
// Each string contains the indices of ALL fitting transformers, in the order above.
test('staged LTX fit on dedicated NVIDIA cards, by resolution, transformer, and RAM', () => {
  const stack = readJson(video);
  const entry = stack.entries.find(e => e.id === sdId);
  const runtime = stack.runtimes.find(r => r.id === entry.runtime);
  const sheet = readJson(sheetPath('nvidia-24'));
  for (const [vram, small, large] of [[8,'',''], [12,'',''], [16,'',''], [24,'123','23'],
    [32,'0123','0123'], [48,'0123','0123']]) {
    for (const ram of [32, 64]) {
      sheet.gpus[0].vramGiB = vram;
      sheet.memoryGiB = ram;
      for (const [jobs, expected] of [['rest', small], ['first', large]]) {
        const actual = entry.packages.flatMap((p, i) => {
          const fit = pickVideo(deriveMachine(sheet), runtime, entry, { jobs, packageId: p.id });
          return fit.verdict === 'fits-offload' ? [i] : [];
        });
        assert.equal(actual.join(''), ram === 32 ? '' : expected, [vram, ram, jobs].join('/'));
      }
    }
  }
});

test('triage fits with a matching recorded encoder size from the project manifest', async t => {
  const cwd = useDir(t);
  const entry = readJson(video).entries.find(e => e.id === sdId);
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.os.family = 'linux';
  sheet.memoryGiB = 35;
  // A changed memory figure needs its fingerprint part, or the sheet is not valid.
  sheet.fingerprint.parts.memory = crypto.createHash('sha256').update(`memory|${sheet.memoryGiB}`).digest('hex').slice(0, 8);
  sheet.fingerprint.hash = fingerprintHash(sheet.fingerprint.parts);
  sheet.gpus[0].vramGiB = 48;
  const recordedBytes = 12 * 1024 ** 3;
  const outputRel = `${entry.packages[0].files.find(file => file.slot === 'llm').repo}/${entry.encoderConversion.outputPath}`;
  const output = path.join(cwd, 'proj', 'media', 'models', 'video', ...outputRel.split('/'));
  const payload = Buffer.from('converted test');
  const sha256 = crypto.createHash('sha256').update(payload).digest('hex');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, payload);
  writeJson(cwd, 'proj/media/models/video/manifest.json', {
    schema: 'creative-tech-triage-manifest/1', modality: 'video', files: [], converted: [{
    path: outputRel, bytes: recordedBytes, sha256, convertedAt: '2026-12-02T00:00:00.000Z',
    }],
  });
  const { deps } = makeDeps(cwd, {
    hashFile: async file => {
      if (file !== output) throw new Error('unexpected hash');
      return { bytes: recordedBytes, sha256 };
    },
  });
  const result = await runCli(['options', '--sheet', writeJson(cwd, 'sheet.json', sheet), '--stack', video, '--need', need,
    '--project', 'proj', '--json'], deps);
  assert.equal(result.code, 0, result.err);
  assert.equal(JSON.parse(result.out).options[0].picks[0].precision, 'ud-q4_k_xl');
});

test('the card uses plain words while video.md holds the offload smoke recipe, conversion command, and metrics', () => {
  const stack = readJson(video);
  const result = buildOptions({ sheet: readJson(sheetPath('nvidia-24')), stack, needs: [need] });
  const card = result.options[0];
  const askDesc = result.askUser.options[0].description;
  for (const text of [card.description, askDesc]) {
    for (const pattern of [/one-time local conversion of the text encoder, about 14\.45 GB/, /with its own go-ahead/i,
      /estimate/i, /experimental/i, /automatic duration is not supported/i, /convolutional video decoder/i,
      /model-specific text encoder/i]) {
      assert.match(text, pattern);
    }
    for (const forbidden of [/\bGGUF\b/i, /\bsafetensors\b/i, /\b(?:UD-)?Q[2-8]_[0-9A-Z_]+\b/, /\bbf16\b/i,
      /--[a-z-]+/, /-M\s+convert/, /gemma4-12b/i, /ltx-2\.5-22b/i]) {
      assert.doesNotMatch(text, forbidden);
    }
  }
  const doc = fs.readFileSync(new URL('../../registry/skills/creative-tech-triage/references/video.md', import.meta.url), 'utf8');
  assert.match(doc, /sd-cli -M vid_gen [^\n]*--offload-to-cpu[^\n]*smoke-ltx\.webm/);
  assert.match(doc, /--llm [^\s]*gemma4-12b-with-proj-ltx-2\.5-Q8_0\.gguf/);
  assert.match(doc, /-M convert -m \S*bf16\.safetensors --type q8_0 -o /);
  assert.match(doc, /LPIPS/);
  assert.match(doc, /PSNR/);
  assert.match(doc, /0\.183/);
  assert.match(doc, /21\.4/);
  assert.match(doc, /0\.55/);
  assert.match(doc, /assumed upper bound, not a measured size.*0\.55/i);
  assert.match(doc, /14,445,122,001/);
  assert.match(doc, /not offered: below D26's Q4 floor/);
  assert.doesNotMatch(doc, /general quantization guide documents `--type` values/);
  assert.match(doc, /only `--type q8_0`/);
  assert.match(doc, /nominal fixture sizes in GiB/i);
  assert.match(doc, /retail "24 GB" card is 22\.35 GiB.*does not reach the 23\.x GiB rows/i);
  assert.match(doc, /UD-Q4_K_XL.*35\.01 GiB/);
  assert.match(doc, /`--offload-to-cpu` is passed on every platform.*gains nothing in unified memory/i);
});

test('ComfyUI runtime uses the comfyui-core unpinned exception with no commit or builds and renders without Reference commit', () => {
  const stack = readJson(video);
  const rt = stack.runtimes.find(r => r.id === 'comfyui');
  assert.equal(rt.delivery, 'user-managed');
  assert.equal(rt.pin, 'comfyui-core');
  assert.equal(rt.commit, undefined);
  assert.equal(rt.tag, undefined);
  assert.deepEqual(rt.builds, []);
  const entry = find(stack);
  assert.match(entry.workflow.revision, /^[0-9a-f]{40}$/);

  for (const edit of [
    r => { r.commit = 'd9e719ead762b978bab04d22b25b089e5ba03dbb'; },
    r => { r.tag = 'v0.47.0'; },
    r => { r.pin = 'comfyui-user-managed'; },
    r => { delete r.pin; },
    r => { r.builds = [{ os: 'linux', arch: 'x64', backend: 'cuda', asset: 'comfy.zip', bytes: 1, sha256: 'a'.repeat(64) }]; },
  ]) {
    const mutated = structuredClone(stack);
    edit(mutated.runtimes.find(r => r.id === 'comfyui'));
    assert.notDeepEqual(validateStack(mutated), []);
  }

  const page = renderStackPage(stack);
  assert.match(page, /User-managed runtime: current ComfyUI release \(no version pin\), licence GPL-3\.0\./);
  assert.doesNotMatch(page, /Reference commit/i);
  assert.doesNotMatch(page, /d9e719/);
});

test('hasComfyui and comfyuiVersion detect ComfyUI from sheet.tools alone across both video and helper lanes', () => {
  assert.equal(hasComfyui(null), false);
  assert.equal(hasComfyui({}), false);
  assert.equal(comfyuiVersion(null), null);
  assert.equal(hasComfyui({ comfyui: { status: 'found', via: 'folder', version: '0.47.0' }, tools: [] }), true);
  assert.equal(comfyuiVersion({ comfyui: { status: 'found', via: 'folder', version: '0.47.0' }, tools: [] }), '0.47.0');
  assert.equal(hasComfyui({ comfyui: { status: 'not found', via: null, version: null }, tools: [{ name: 'comfyui', status: 'present', version: '0.47.0' }] }), true);
  assert.equal(comfyuiVersion({ comfyui: { status: 'not found', via: null, version: null }, tools: [{ name: 'comfyui', status: 'present', version: '0.47.0' }] }), '0.47.0');
  assert.equal(hasComfyui({ tools: [{ name: 'ComfyUI', status: 'present', version: null }] }), true);
  assert.equal(comfyuiVersion({ tools: [{ name: 'ComfyUI', status: 'present', version: null }] }), null);
  assert.equal(hasComfyui({ tools: [{ name: 'comfyui', status: 'absent', version: '0.47.0' }] }), false);
  assert.equal(comfyuiVersion({ tools: [{ name: 'comfyui', status: 'absent', version: '0.47.0' }] }), null);

  const imageStack = readJson(fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/image.json', import.meta.url)));
  const videoStack = readJson(video);
  const kandinsky = imageStack.helpers.find(h => h.label === 'Kandinsky ImageSR 2.0 INT8 ConvRot');
  kandinsky.status = 'candidate'; // set explicitly, so this case tests the ComfyUI lane detection whatever the shipped status
  delete kandinsky.holdReason;
  for (const omitField of [false, true]) {
    const sheet = readJson(sheetPath('nvidia-24'));
    if (omitField) delete sheet.comfyui;
    else sheet.comfyui = { status: 'not found', via: null, version: null };
    sheet.tools.push({ name: 'comfyui', status: 'present', version: '0.47.0' });

    const machine = deriveMachine(sheet);
    assert.equal(machine.comfyui, true);
    assert.equal(machine.comfyuiVersion, '0.47.0');

    const videoCard = buildOptions({ sheet, stack: videoStack, needs: [need] }).options[0];
    assert.equal(videoCard.picks[0].entry, id);
    assert.equal(videoCard.available, true);
    assert.equal(videoCard.needsStep, null);

    const helperOut = renderHelperPicks(imageStack.helpers, sheet, false, imageStack.runtimes).join('\n');
    assert.match(helperOut, /Upscaling: SeedVR2 [^,]+, Kandinsky ImageSR 2\.0 INT8 ConvRot with ComfyUI/);
    // Below ComfyUI 0.48.0 the background-removal line carries its own update step; this case is about the upscaling line.
    assert.doesNotMatch(helperOut.split('\n').filter(l => l.startsWith('Upscaling')).join('\n'), /Install the current ComfyUI release|update ComfyUI|stable-diffusion\.cpp/);
    assert.doesNotMatch(helperOut, /Install the current ComfyUI release|stable-diffusion\.cpp/);
  }
});

test('video ComfyUI lane uses shared install wording, validates minComfyui floors, and emits update ComfyUI steps', async t => {
  const winSheet = readJson(sheetPath('nvidia-16'));
  winSheet.memoryGiB = 45;
  const winCard = buildOptions({ sheet: winSheet, stack: readJson(video), needs: [need] }).options[0];
  assert.equal(winCard.picks[0].entry, id);
  assert.equal(winCard.available, false);
  assert.equal(winCard.needsStep, `${COMFY_INSTALL_STEP} On Windows the Desktop build is that release.`);
  assert.ok(winCard.setup.machineWide.includes('ComfyUI'));
  assert.match(winCard.description, /needs a step: Install the current ComfyUI release from Comfy-Org\/ComfyUI \(GPL-3\.0\)\. On Windows the Desktop build is that release\. You'll be asked separately/);
  assert.doesNotMatch(winCard.description, /\)\s*\(/);

  const linuxSheet = readJson(sheetPath('nvidia-16'));
  linuxSheet.memoryGiB = 45;
  linuxSheet.os.family = 'linux';
  const linuxCard = buildOptions({ sheet: linuxSheet, stack: readJson(video), needs: [need] }).options[0];
  assert.equal(linuxCard.needsStep, COMFY_INSTALL_STEP);
  assert.doesNotMatch(linuxCard.needsStep, /Windows/);

  const validFloored = readJson(video);
  const comfyEntry = find(validFloored);
  comfyEntry.minComfyui = '>=0.28.0';
  comfyEntry.minComfyuiReason = 'requires ComfyUI version 0.28.0 or newer';
  assert.deepEqual(validateStack(validFloored), []);
  assert.match(renderStackPage(validFloored), /Floor: ComfyUI version 0\.28\.0 or newer \(requires ComfyUI version 0\.28\.0 or newer\)\./);

  const badFormat = readJson(video);
  find(badFormat).minComfyui = '0.28.0';
  find(badFormat).minComfyuiReason = 'reason';
  assert.match(validateStack(badFormat).join(), /minComfyui/);

  const missingReason = readJson(video);
  find(missingReason).minComfyui = '>=0.28.0';
  assert.match(validateStack(missingReason).join(), /minComfyuiReason/);

  const reasonWithoutFloor = readJson(video);
  find(reasonWithoutFloor).minComfyuiReason = 'reason';
  assert.match(validateStack(reasonWithoutFloor).join(), /minComfyuiReason/);

  const wrongRuntime = readJson(video);
  wrongRuntime.entries.find(e => e.id === sdId).minComfyui = '>=0.28.0';
  wrongRuntime.entries.find(e => e.id === sdId).minComfyuiReason = 'reason';
  assert.match(validateStack(wrongRuntime).join(), /minComfyui/);

  const olderSheet = readJson(sheetPath('nvidia-24'));
  olderSheet.comfyui = { status: 'found', via: 'folder', version: '0.27.0' };
  const olderCard = buildOptions({ sheet: olderSheet, stack: validFloored, needs: [need] }).options[0];
  assert.equal(olderCard.picks[0].entry, id);
  assert.equal(olderCard.available, false);
  assert.equal(olderCard.needsStep, 'update ComfyUI (found version 0.27.0): requires ComfyUI version 0.28.0 or newer');
  assert.match(olderCard.description, /needs a step: update ComfyUI \(found version 0\.27\.0\): requires ComfyUI version 0\.28\.0 or newer/);

  const unreadableSheet = readJson(sheetPath('nvidia-24'));
  unreadableSheet.comfyui = { status: 'found', via: 'folder', version: null };
  const unreadableCard = buildOptions({ sheet: unreadableSheet, stack: validFloored, needs: [need] }).options[0];
  assert.equal(unreadableCard.available, false);
  assert.equal(unreadableCard.needsStep, 'update ComfyUI (installed version could not be read): requires ComfyUI version 0.28.0 or newer');

  const readySheet = readJson(sheetPath('nvidia-24'));
  readySheet.comfyui = { status: 'found', via: 'folder', version: '0.28.0' };
  const readyCard = buildOptions({ sheet: readySheet, stack: validFloored, needs: [need] }).options[0];
  assert.equal(readyCard.available, true);
  assert.equal(readyCard.needsStep, null);

  const cwd = useDir(t);
  const { deps } = makeDeps(cwd);
  const flooredPath = writeJson(cwd, 'floored-video.json', validFloored);
  writeJson(cwd, 'proj/media/project.json', { triage: { video: {
    pick: 'A', answeredBy: 'user', use: 'company', hfLogin: true, largeDownloadApproved: true,
    licenceAccepted: [{ entry: id, licence: comfyEntry.licence.name, on: '2026-12-01' }],
  } } });
  const runFetch = async (name, sheet) => fetchStack([
    '--project', 'proj', '--entry', id, '--stack', flooredPath, '--dry-run', '--sheet', writeJson(cwd, name, sheet),
  ], deps);

  const olderFetch = await runFetch('older.json', olderSheet);
  assert.equal(olderFetch.code, 2);
  assert.match(olderFetch.err, /update ComfyUI \(found version 0\.27\.0\): requires ComfyUI version 0\.28\.0 or newer/);

  const unreadableFetch = await runFetch('unreadable.json', unreadableSheet);
  assert.equal(unreadableFetch.code, 2);
  assert.match(unreadableFetch.err, /update ComfyUI \(installed version could not be read\): requires ComfyUI version 0\.28\.0 or newer/);

  const readyFetch = await runFetch('ready.json', readySheet);
  assert.equal(readyFetch.code, 0, readyFetch.err);

  assert.equal(find(readJson(video)).minComfyui, undefined);
  const videoDoc = fs.readFileSync(new URL('../../registry/skills/creative-tech-triage/references/video.md', import.meta.url), 'utf8');
  assert.ok(videoDoc.includes(COMFY_INSTALL_STEP));
  assert.match(videoDoc, /no minimum ComfyUI version floor is recorded for LTX-2\.5/i);
});
