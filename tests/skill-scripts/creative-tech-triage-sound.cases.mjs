// Plan 053 TRI-2: the shipped sound stack on the five machine classes of the acceptance (CPU-only 16 GB, NVIDIA 8 GB,
// NVIDIA 24 GB, Apple silicon 16 GB, AMD) plus a 4 GB NVIDIA card. Deterministic: fixture sheets, fake deps, no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { makeDeps, sheetPath, useDir } from '../fixtures/creative-tech-triage/helpers.mjs';

const SOUND = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/sound.json', import.meta.url));

/** Run `triage options --json` on the shipped sound stack; returns the result and the recorded calls. */
async function run(t, sheet, need, extra = []) {
  const { deps, calls } = makeDeps(useDir(t));
  const out = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', SOUND, '--need', need, '--json', ...extra], deps);
  assert.equal(out.code, 0, out.err);
  return { result: JSON.parse(out.out), calls, out: out.out };
}

/** One line per option: letter, recommended mark, the step mark, and the option A picks. */
const shape = result => result.options.map(o => o.letter + (o.recommended ? '*' : '') + (o.needsStep ? '(step)' : '')
  + (o.letter === 'A' ? '[' + o.picks.map(p => `${p.need}:${p.precision}@${p.device}:${p.verdict}`).join(' ') + ']' : ''));

const EXPECTED = {
  'cpu-only-16': {
    class: 'cpu-only',
    'music,sfx': ['A*[music:q8_0@cpu:fits-slow sfx:q8_0@cpu:fits-slow]', 'B(step)', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cpu:fits-slow speech:q8_0@cpu:fits-slow isolation:f32@cpu:fits-slow]', 'B(step)', 'D'],
  },
  'nvidia-8': {
    class: 'nvidia-8gb',
    'music,sfx': ['A*[music:f16@cuda:fits sfx:f16@cuda:fits]', 'B(step)', 'D'],
    // ACE-Step 1.5 Turbo Q8_0 needs about 8.2 GiB, more than the card: it runs on the processor, said honestly.
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cpu:fits-slow speech:bf16@cuda:fits isolation:f32@cuda:fits]', 'B(step)', 'D'],
  },
  'nvidia-24': {
    class: 'nvidia-24gb',
    'music,sfx': ['A*[music:f16@cuda:fits sfx:f16@cuda:fits]', 'B(step)', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cuda:fits speech:bf16@cuda:fits isolation:f32@cuda:fits]', 'B(step)', 'D'],
  },
  'apple-silicon-16': {
    class: 'apple-silicon',
    'music,sfx': ['A*[music:f16@metal:fits sfx:f16@metal:fits]', 'B(step)', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@metal:fits speech:bf16@metal:fits isolation:f32@metal:fits]', 'B(step)', 'D'],
  },
  'amd-8': {
    class: 'amd',
    'music,sfx': ['A*[music:f16@vulkan:fits sfx:f16@vulkan:fits]', 'B(step)', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cpu:fits-slow speech:bf16@vulkan:fits isolation:f32@vulkan:fits]', 'B(step)', 'D'],
  },
  'nvidia-4': {
    class: 'nvidia-4gb',
    'music,sfx': ['A*[music:f16@cuda:fits sfx:f16@cuda:fits]', 'B(step)', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cpu:fits-slow speech:bf16@cuda:fits isolation:f32@cuda:fits]', 'B(step)', 'D'],
  },
};

for (const [sheet, expected] of Object.entries(EXPECTED)) {
  for (const need of ['music,sfx', 'music-vocals,speech,isolation']) {
    test(`shipped sound stack on ${sheet}, needs ${need}: the expected option list, A to D in order, no network`, async t => {
      const { result, calls, out } = await run(t, sheet, need);
      assert.equal(result.machineClass, expected.class);
      assert.deepEqual(shape(result), expected[need]);
      assert.deepEqual(result.options.map(o => o.letter), [...result.options.map(o => o.letter)].sort(), 'fixed order A, B, C, D (O3)');
      assert.equal(result.options.filter(o => o.recommended).length, 1, 'exactly one recommended option');
      const a = result.options.find(o => o.letter === 'A');
      assert.equal(a.verified, false, 'no pilot has run: every route is unverified (O9)');
      assert.match(a.description, new RegExp(`unverified on ${expected.class}`));
      assert.match(a.description, /assuming a 100 Mbit\/s connection/);
      assert.ok(result.notes.some(n => /SND-2/.test(n)), 'option C for sound is dropped with its reason');
      assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
      assert.doesNotMatch(out, /[A-Za-z]:\\\\|\/home\/|\/Users\//, 'no absolute path in the output');
    });
  }
}

test('shipped sound stack: the Stable Audio heads-up names the revenue limit and the credit line in short (D22)', async t => {
  const { result } = await run(t, 'cpu-only-16', 'music');
  const a = result.options.find(o => o.letter === 'A');
  assert.match(a.description, /licence heads-up: Stability AI Community License, free only below USD 1,000,000 revenue a year, and it needs the credit line "Powered by Stability AI"/);
  assert.match(a.description, /company use: the copyright line is added/);
  const ask = result.askUser;
  assert.ok(ask && ask.options.length >= 2 && ask.options.length <= 4, 'the ask-user block holds 2 to 4 options');
  assert.match(ask.options[0].label, /\(Recommended\)$/);
});

test('shipped sound stack: a connected ElevenLabs makes option B available without a step', async t => {
  const { result } = await run(t, 'nvidia-8', 'music,sfx', ['--connected', 'elevenlabs']);
  const b = result.options.find(o => o.letter === 'B');
  assert.equal(b.available, true);
  assert.equal(b.needsStep, null);
  assert.equal(b.recommended, false, 'B is not recommended while local models cover the needs');
});
