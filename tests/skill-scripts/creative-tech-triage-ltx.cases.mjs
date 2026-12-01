// Hand-worked, before implementation. With or without ComfyUI the shipped A is held for
// synced audio on ALL six sheets: A unavailable, B (Comfy Cloud connect step, recommended),
// D (does not cover this need). For ordinary video the existing A/B(step)/C/D lists stand:
// nvidia-24 A* A14B Q8, nvidia-16 A* 5B Q8, nvidia-8 and amd-8 A* 5B Q6,
// apple-silicon-16 A 5B Q5 with C*, cpu-only-16 A empty with C*.
// With synthetic complete pins: nvidia-24 A* ready if found, install step otherwise.
// nvidia-16 has only 32 GiB RAM: (36 GiB test files x 1.1 + 4) > 32, so no A
// either way. At 48 GiB RAM the same GPU fits with offload. Below 16, Apple, AMD
// and CPU cannot use this route even with ComfyUI. A held id always refuses. An
// unheld id needs a fitting sheet, install consent if missing, the model licence,
// the user's HF sign-in and the large-download answer, before any file operation.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildOptions, runCli } from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { runCli as fetchStack } from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { validateStack } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import { GiB, listing, makeDeps, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const video = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/video.json', import.meta.url));
const id = 'video.a.ltx25.int8-comfy';
const need = 'video-with-audio';
const sheets = ['nvidia-24', 'nvidia-16', 'nvidia-8', 'apple-silicon-16', 'amd-8', 'cpu-only-16'];
const found = { status: 'found', via: 'folder', version: null };
const find = stack => stack.entries.find(e => e.id === id);

function fixture() {
  const stack = readJson(video);
  const entry = find(stack);
  assert.ok(entry, 'the LTX entry is missing');
  entry.status = 'candidate';
  delete entry.holdReason;
  entry.packages = [{ id: 'fixture', precision: 'int8-convrot', files:
    ['diffusion_model', 'llm', 'vae', 'audio_vae'].map((slot, i) => ({
      slot, repo: entry.maker, path: `fixture/${slot}.safetensors`, revision: '1'.repeat(40),
      bytes: [20, 14, 1, 1][i] * GiB, sha256: String(i).repeat(64), gated: 'auto',
    })) }];
  return stack;
}

test('anonymous evidence leaves the five model files held and the native templates need no extra packs', () => {
  const stack = readJson(video);
  const e = find(stack);
  assert.equal(e?.status, 'held');
  assert.match(e.holdReason, /SHA-256/);
  assert.equal(e.evidence.files.length, 5);
  assert.deepEqual(e.packages, []);
  assert.equal(e.needsSignIn, true);
  assert.equal(e.makerGated, 'auto');
  assert.equal(e.audioOut, 'source-only');
  assert.equal(e.promptGuide, 'generative-media-prompting/references/models/ltx25.md');
  assert.equal(e.licence.commercial, 'conditional');
  assert.equal(e.licence.revenueLimitUsd, 10000000);
  assert.deepEqual(e.workflow.customNodes, []);
  assert.deepEqual(validateStack(stack), []);
  delete e.status;
  assert.match(validateStack(stack).join(), /packages/);
});

for (const name of sheets) {
  test(`${name}: present or absent, the held entry cannot displace a Wan pick or supply synced audio`, async t => {
    const cwd = useDir(t);
    const { deps, calls } = makeDeps(cwd);
    for (const present of [true, false]) {
      const sheet = readJson(sheetPath(name));
      if (present) sheet.comfyui = found;
      const input = writeJson(cwd, 'sheet.json', sheet);
      const res = await runCli(['options', '--sheet', input, '--stack', video, '--need', need, '--json'], deps);
      assert.equal(res.code, 0, res.err);
      const { options } = JSON.parse(res.out);
      assert.deepEqual(options.map(x => x.letter + (x.recommended ? '*' : '')), ['A', 'B*', 'D']);
      assert.deepEqual(options[0].picks, []);
      assert.match(options[0].description, /held.*SHA-256/i);
      const regular = buildOptions({ sheet, stack: readJson(video), needs: ['text-to-video'] });
      assert.ok(regular.options[0].picks.every(p => p.entry !== id));
      const a = buildOptions({ sheet, stack: fixture(), needs: [need] }).options[0];
      assert.equal(a.picks[0]?.entry, name === 'nvidia-24' ? id : undefined);
      if (name !== 'nvidia-24') continue;
      assert.equal(a.available, present);
      assert.equal(a.needsStep, present ? null : 'install ComfyUI Desktop');
      assert.match(a.description, /free Hugging Face account.*agree.*hf auth login/i);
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
  sheet.memoryGiB = 48;
  sheet.tools.push({ name: 'comfyui', status: 'present', version: null });
  const card = () => buildOptions({ sheet, stack: fixture(), needs: [need] }).options[0];
  assert.equal(card().picks[0].verdict, 'fits-offload');
  assert.equal(card().needsStep, null);
  sheet.gpuBackends.cuda = 'absent';
  assert.deepEqual(card().picks, []);
});

test('held id and synthetic complete package: refusal gates precede downloads, including explicit package and dry run', async t => {
  const cwd = useDir(t);
  const { deps, calls } = makeDeps(cwd);
  const stack = fixture();
  assert.deepEqual(validateStack(stack), []);
  const synthetic = writeJson(cwd, 'fixture.json', stack);
  const record = { pick: 'A', answeredBy: 'user', use: 'company', hfLogin: true, largeDownloadApproved: true,
    licenceAccepted: [{ entry: id, licence: find(stack).licence.name, on: '2026-12-01' }] };
  const sheet = readJson(sheetPath('nvidia-24'));
  sheet.comfyui = found;
  const present = writeJson(cwd, 'present.json', sheet);
  async function check(source, input, overrides, pattern) {
    writeJson(cwd, 'proj/media/project.json', { triage: { video: { ...record, ...overrides } } });
    const before = listing(cwd);
    const r = await fetchStack(['--project','proj','--entry',id,'--stack',source,'--dry-run','--package','fixture',
      ...(input ? ['--sheet', input] : [])], deps);
    assert.equal(r.code, pattern ? 2 : 0, r.err);
    if (pattern) assert.match(r.err, pattern);
    assert.deepEqual(listing(cwd), before);
  }
  await check(video, null, {}, /held.*SHA-256/i);
  await check(synthetic, present, { licenceAccepted: [], annualRevenueUsd: 10000001 }, /licence.*not been accepted/);
  await check(synthetic, present, { hfLogin: false }, /hf auth login/);
  await check(synthetic, present, { largeDownloadApproved: false }, /largeDownloadApproved/);
  await check(synthetic, null, {}, /--sheet/);
  for (const name of sheets.slice(1)) await check(synthetic, sheetPath(name), {}, /does not fit/);
  await check(synthetic, sheetPath('nvidia-24'), {}, /install ComfyUI Desktop/);
  await check(synthetic, sheetPath('nvidia-24'), { machineWideApproved: ['ComfyUI Desktop'] }, null);
  await check(synthetic, present, {}, null);
  assert.deepEqual(calls, { run: [], fetch: [], download: [] });
});
