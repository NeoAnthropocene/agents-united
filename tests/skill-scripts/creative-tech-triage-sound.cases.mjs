// Plan 053 TRI-2: the shipped sound stack on the five machine classes of the acceptance (CPU-only 16 GB, NVIDIA 8 GB,
// NVIDIA 24 GB, Apple silicon 16 GB, AMD) plus a 4 GB NVIDIA card. Deterministic: fixture sheets, fake deps, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { validateStack } from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import { CLASSES, makeDeps, readJson, sheetPath, stackPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const SOUND = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/sound.json', import.meta.url));

/** Run `triage options --json` on the shipped sound stack; returns the result and the recorded calls. */
async function run(t, sheet, need, extra = [], stack = SOUND) {
  const { deps, calls } = makeDeps(useDir(t));
  const out = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', stack, '--need', need, '--json', ...extra], deps);
  assert.equal(out.code, 0, out.err);
  return { result: JSON.parse(out.out), calls, out: out.out };
}

/** One line per option: letter, recommended mark, the step mark, and the option A picks. */
const shape = result => result.options.map(o => o.letter + (o.recommended ? '*' : '') + (o.needsStep ? '(step)' : '')
  + (o.letter === 'A' ? '[' + o.picks.map(p => `${p.need}:${p.precision}@${p.device}:${p.verdict}`).join(' ') + ']' : ''));

const EXPECTED = {
  'cpu-only-16': {
    class: 'cpu-only',
    'music,sfx': ['A[music:q8_0@cpu:fits-slow sfx:q8_0@cpu:fits-slow]', 'B(step)', 'C*', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cpu:fits-slow speech:q8_0@cpu:fits-slow isolation:f32@cpu:fits-slow]', 'B(step)', 'D'],
  },
  'nvidia-8': {
    class: 'nvidia-8gb',
    'music,sfx': ['A[music:f16@cuda:fits sfx:f16@cuda:fits]', 'B(step)', 'C*', 'D'],
    // ACE-Step 1.5 Turbo Q8_0 needs about 8.2 GiB, more than the card: it runs on the processor, said honestly.
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cpu:fits-slow speech:bf16@cuda:fits isolation:f32@cuda:fits]', 'B(step)', 'D'],
  },
  'nvidia-24': {
    class: 'nvidia-24gb',
    'music,sfx': ['A[music:f16@cuda:fits sfx:f16@cuda:fits]', 'B(step)', 'C*', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cuda:fits speech:bf16@cuda:fits isolation:f32@cuda:fits]', 'B(step)', 'D'],
  },
  'apple-silicon-16': {
    class: 'apple-silicon',
    'music,sfx': ['A[music:f16@metal:fits sfx:f16@metal:fits]', 'B(step)', 'C*', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@metal:fits speech:bf16@metal:fits isolation:f32@metal:fits]', 'B(step)', 'D'],
  },
  'amd-8': {
    class: 'amd',
    'music,sfx': ['A[music:f16@vulkan:fits sfx:f16@vulkan:fits]', 'B(step)', 'C*', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cpu:fits-slow speech:bf16@vulkan:fits isolation:f32@vulkan:fits]', 'B(step)', 'D'],
  },
  'nvidia-4': {
    class: 'nvidia-4gb',
    'music,sfx': ['A[music:f16@cuda:fits sfx:f16@cuda:fits]', 'B(step)', 'C*', 'D'],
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
      if (need === 'music,sfx') {
        const c = result.options.find(o => o.letter === 'C');
        assert.deepEqual(c.catalog.map(x => x.catalogEntry), ['owoevan/music-production', 'owoevan/sound-effects']);
      } else {
        assert.ok(result.notes.includes('no external Skill covers music with vocals, speech, voice isolation'), result.notes.join('\n'));
      }
      assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
      assert.doesNotMatch(out, /[A-Za-z]:\\\\|\/home\/|\/Users\//, 'no absolute path in the output');
    });
  }
}

const TRANSCRIPTION_SHAPES = {
  'cpu-only-16': ['A*[transcription:q8_0@cpu:fits-slow]', 'D'],
  'nvidia-8': ['A*[transcription:f16@cuda:fits]', 'D'],
  'nvidia-24': ['A*[transcription:f16@cuda:fits]', 'D'],
  'apple-silicon-16': ['A*[transcription:f16@metal:fits]', 'D'],
  'amd-8': ['A*[transcription:f16@vulkan:fits]', 'D'],
};

for (const [sheet, expected] of Object.entries(TRANSCRIPTION_SHAPES)) {
  test(`shipped sound stack on ${sheet}: speech recognition follows language coverage and the fit rules`, async t => {
    const cases = [
      { extra: [], entry: 'sound.a.phonon-2' },
      { extra: ['--language', 'de'], entry: 'sound.a.parakeet-tdt-0-6b-v3',
        note: 'Phonon-2: skipped for speech to text, it does not cover the language de' },
      { extra: ['--language', 'xx'], entry: null,
        note: 'Phonon-2: skipped for speech to text, it does not cover the language xx' },
    ];
    for (const { extra, entry, note } of cases) {
      const { result, calls } = await run(t, sheet, 'transcription', extra);
      const a = result.options[0];
      assert.deepEqual(shape(result), entry ? expected : ['A[]', 'D*']);
      assert.deepEqual(a.picks.map(p => p.entry), entry ? [entry] : []);
      if (note) assert.ok(a.notes.includes(note), a.notes.join('\n'));
      assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
    }
  });
}

// Qwen3-ASR 1.7B and 0.6B cover the same languages. The language pick stays as it was; inside the same language the larger model
// is taken only where it gets a good fit (on a graphics card or the Apple chip), otherwise the smaller one stays.
// Fit figures (GiB, memory need = size x 1.25 + 1): 1.7B 16-bit 5.76, 1.7B Q8_0 3.88, 0.6B 16-bit 3.19, 0.6B Q8_0 2.34.
// Available: CPU-only 16 GB 12 (processor), NVIDIA 4 GB 4, NVIDIA 8 GB 8, NVIDIA 24 GB 24, Apple 16 GB 10.4, AMD 8 GB 8 (Vulkan).
const QWEN_ONLY_PICKS = {
  'cpu-only-16': ['sound.a.qwen3-asr-0-6b', 'qwen3_asr_0_6b_q8_0', 'cpu', 'fits-slow'],
  'nvidia-4': ['sound.a.qwen3-asr-1-7b', 'qwen3_asr_1_7b_q8_0', 'cuda', 'fits'],
  'nvidia-8': ['sound.a.qwen3-asr-1-7b', 'qwen3_asr_1_7b_f16', 'cuda', 'fits'],
  'nvidia-24': ['sound.a.qwen3-asr-1-7b', 'qwen3_asr_1_7b_f16', 'cuda', 'fits'],
  'apple-silicon-16': ['sound.a.qwen3-asr-1-7b', 'qwen3_asr_1_7b_f16', 'metal', 'fits'],
  'amd-8': ['sound.a.qwen3-asr-1-7b', 'qwen3_asr_1_7b_f16', 'vulkan', 'fits'],
};

for (const [sheet, [entry, pkg, device, verdict]] of Object.entries(QWEN_ONLY_PICKS)) {
  test(`shipped sound stack on ${sheet}: a language only Qwen3-ASR covers takes the larger model only on a good fit`, async t => {
    for (const language of ['zh', 'ja', 'tr']) {
      const { result, calls } = await run(t, sheet, 'transcription', ['--language', language]);
      const a = result.options[0];
      assert.deepEqual(a.picks.map(p => [p.entry, p.package, p.device, p.verdict]), [[entry, pkg, device, verdict]], `${sheet} ${language}`);
      if (device === 'cpu') {
        assert.ok(a.notes.includes('Qwen3-ASR 1.7B: skipped for speech to text, it is offered only where it fits well, and here it would run slowly'), a.notes.join('\n'));
      }
      assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
    }
  });
}

test('goodFitOnly keeps an entry whose fit verdict is fits-offload', async t => {
  const stack = readJson(SOUND);
  const entry = stack.entries.find(e => e.id === 'sound.a.qwen3-asr-1-7b');
  entry.offload = true;
  entry.packages = entry.packages.filter(p => p.id === 'qwen3_asr_1_7b_q8_0');
  const file = entry.packages[0].files[0];
  file.slot = 'diffusion_model';
  const offloadFile = {
    ...file,
    path: file.path.replace('.gguf', '-offload.gguf'),
    bytes: 1_000_000_000,
    sha256: '4bc2462eca3a3a8f56abcd860d0943ffdc0546547dde55a9d08589607d6f3936',
  };
  delete offloadFile.slot;
  entry.packages[0].files.push(offloadFile);
  const stackFile = writeJson(useDir(t), 'sound-good-fit-offload.json', stack);
  const { result } = await run(t, 'nvidia-4', 'transcription', ['--language', 'zh'], stackFile);
  assert.deepEqual(result.options[0].picks.map(p => [p.entry, p.package, p.verdict]), [
    ['sound.a.qwen3-asr-1-7b', 'qwen3_asr_1_7b_q8_0', 'fits-offload'],
  ]);
});

test('shipped sound stack on NVIDIA 4 GB: English and German picks do not change when the 1.7B model is added', async t => {
  const en = await run(t, 'nvidia-4', 'transcription', ['--language', 'en']);
  assert.deepEqual(en.result.options[0].picks.map(p => [p.entry, p.package]), [['sound.a.phonon-2', 'phonon_2_f16']]);
  const de = await run(t, 'nvidia-4', 'transcription', ['--language', 'de']);
  assert.deepEqual(de.result.options[0].picks.map(p => [p.entry, p.package]), [['sound.a.parakeet-tdt-0-6b-v3', 'parakeet_tdt_0_6b_v3_f16']]);
});

test('shipped sound stack: Qwen3-ASR 1.7B sits between Parakeet and Qwen3-ASR 0.6B and keeps the same languages', () => {
  const stack = readJson(SOUND).entries;
  const ids = stack.map(e => e.id);
  assert.equal(ids.indexOf('sound.a.qwen3-asr-1-7b'), ids.indexOf('sound.a.qwen3-asr-0-6b') - 1);
  assert.ok(ids.indexOf('sound.a.parakeet-tdt-0-6b-v3') < ids.indexOf('sound.a.qwen3-asr-1-7b'));
  const big = stack.find(e => e.id === 'sound.a.qwen3-asr-1-7b');
  const small = stack.find(e => e.id === 'sound.a.qwen3-asr-0-6b');
  assert.deepEqual(big.languages, small.languages);
  assert.equal(big.languageNote, small.languageNote);
  assert.equal(big.goodFitOnly, true);
  assert.equal(small.goodFitOnly, undefined);
  assert.equal(big.maker, 'Qwen/Qwen3-ASR-1.7B');
  assert.deepEqual(big.packages.map(p => [p.id, p.precision, p.files[0].path, p.files[0].bytes, p.files[0].sha256]), [
    ['qwen3_asr_1_7b_f16', 'f16', 'Qwen3-ASR-1.7B-GGUF/qwen3-asr-1.7b-f16.gguf', 4087660800, '59baf62f2454a1b4d1d9ffed730dbf1d0bce28ed6fec30897de17f9d6d452fc3'],
    ['qwen3_asr_1_7b_q8_0', 'q8_0', 'Qwen3-ASR-1.7B-GGUF/qwen3-asr-1.7b-q8_0.gguf', 2473017600, '3bc2462eca3a3a8f56abcd860d0943ffdc0546547dde55a9d08589607d6f3936'],
  ]);
  for (const p of big.packages) {
    assert.equal(p.files.length, 1);
    assert.equal(p.files[0].repo, 'audio-cpp/audio.cpp-gguf');
    assert.equal(p.files[0].revision, '260c7cdefe0c7508190235869deae079782dd5e4');
    assert.equal(p.files[0].gated, false);
  }
  assert.equal(big.licence.spdx, 'Apache-2.0');
  assert.equal(big.licence.commercial, 'yes');
  assert.equal(big.licence.url, 'https://huggingface.co/Qwen/Qwen3-ASR-1.7B/blob/7278e1e70fe206f11671096ffdd38061171dd6e5/README.md');
  assert.equal(big.evidence.status, 'verified-listing');
  assert.equal(big.evidence.readOn, '2026-11-30');
});

test('a stack without the 1.7B entry still picks Qwen3-ASR 0.6B for a Qwen-only language, on a card and on a processor', async t => {
  const stack = readJson(SOUND);
  stack.entries = stack.entries.filter(e => e.id !== 'sound.a.qwen3-asr-1-7b');
  const file = writeJson(useDir(t), 'sound-without-1-7b.json', stack);
  const card = await run(t, 'nvidia-8', 'transcription', ['--language', 'zh'], file);
  assert.deepEqual(card.result.options[0].picks.map(p => [p.entry, p.package, p.device]), [['sound.a.qwen3-asr-0-6b', 'qwen3_asr_0_6b_f16', 'cuda']]);
  const cpu = await run(t, 'cpu-only-16', 'transcription', ['--language', 'zh'], file);
  assert.deepEqual(cpu.result.options[0].picks.map(p => [p.entry, p.package, p.device]), [['sound.a.qwen3-asr-0-6b', 'qwen3_asr_0_6b_q8_0', 'cpu']]);
});

test('goodFitOnly is a generic entry flag that must be true or false', () => {
  const stack = readJson(SOUND);
  stack.entries.find(e => e.id === 'sound.a.qwen3-asr-1-7b').goodFitOnly = 'yes';
  assert.ok(validateStack(stack).some(e => /goodFitOnly must be true or false/.test(e)), validateStack(stack).join('\n'));
  assert.deepEqual(validateStack(readJson(SOUND)), []);
});

const ENGLISH_PICKS = {
  'cpu-only-16': ['sound.a.phonon-2', 'phonon_2_q8_0', 'cpu', 'fits-slow'],
  'nvidia-4': ['sound.a.phonon-2', 'phonon_2_f16', 'cuda', 'fits'],
  'nvidia-8': ['sound.a.phonon-2', 'phonon_2_f16', 'cuda', 'fits'],
  'nvidia-24': ['sound.a.phonon-2', 'phonon_2_f16', 'cuda', 'fits'],
  'apple-silicon-16': ['sound.a.phonon-2', 'phonon_2_f16', 'metal', 'fits'],
  'amd-8': ['sound.a.phonon-2', 'phonon_2_f16', 'vulkan', 'fits'],
};

for (const [sheet, expected] of Object.entries(ENGLISH_PICKS)) {
  test(`shipped sound stack on ${sheet}: English speech to text picks Phonon-2 for company and personal use`, async t => {
    for (const use of ['company', 'personal']) {
      for (const extra of [[], ['--language', 'en']]) {
        const { result } = await run(t, sheet, 'transcription', ['--use', use, ...extra]);
        assert.deepEqual(result.options[0].picks.map(p => [p.entry, p.package, p.device, p.verdict]), [expected], `${sheet} ${use} ${extra}`);
      }
    }
  });
}

test('shipped sound stack: the Phonon-2 licence allows company use and notes the upstream data terms', () => {
  const { licence } = readJson(SOUND).entries.find(e => e.id === 'sound.a.phonon-2');
  assert.equal(licence.commercial, 'yes');
  assert.equal(licence.spdx, 'CC-BY-4.0');
  assert.equal(licence.condition, undefined);
  const note = licence.note;
  assert.match(note, /FermionResearch\/Phonon-2 at revision 3e6ab3a81d73b4d424ff34cc72535deb606378ef, read 2026-11-30/);
  assert.match(note, /includes SPGISpeech, "used under Kensho's public terms"/);
  assert.match(note, /kensho\/spgispeech dataset card \(read 2026-11-30\)/);
  assert.ok(note.includes('"The Content is provided for academic research purposes and internal use only"'));
  assert.match(note, /derivative works without Kensho's consent/);
  assert.match(note, /doubt about the upstream data terms/);
  assert.match(note, /Nobody here has asked Fermion or Kensho/);
  assert.match(note, /not legal advice\.$/);
  assert.doesNotMatch(note, /CHiME|CC-BY-SA|the licence terms are unclear/);
});

test('shipped sound stack: the Phonon-2 heads-up prints the note after the licence list for company and personal use', async t => {
  const { licence } = readJson(SOUND).entries.find(e => e.id === 'sound.a.phonon-2');
  for (const use of ['company', 'personal']) {
    const { result } = await run(t, 'nvidia-8', 'transcription', ['--language', 'en', '--use', use]);
    const companyUse = use === 'company' ? '; company use: the copyright line is added' : '';
    assert.equal(result.options[0].description,
      'Open models make speech to text with Phonon-2 on the graphics card; nothing leaves this computer and there is no per-use charge. '
      + 'Setup: about 2.38 GB to download, roughly 7 minutes assuming a 100 Mbit/s connection; '
      + `licence heads-up: ${licence.name}, it needs the credit line "${licence.credit}". `
      + `${licence.note?.slice(0, -1)}${companyUse}; unverified on nvidia-8gb.`);
  }
});

test('a licence note is printed even when an entry allows company use and needs no credit', async t => {
  const stack = readJson(SOUND);
  const { licence } = stack.entries.find(e => e.id === 'sound.a.phonon-2');
  licence.commercial = 'yes';
  delete licence.condition;
  delete licence.credit;
  licence.note = 'Fixture licence note.';
  const file = writeJson(useDir(t), 'sound-note-no-credit.json', stack);
  const { result } = await run(t, 'nvidia-8', 'transcription', [], file);
  assert.match(result.options[0].description, /licence heads-up: Creative Commons Attribution 4\.0(?: International)?\. Fixture licence note;/);
});

test('the sound page prints the Phonon-2 note after the licence list', () => {
  const { licence: l } = readJson(SOUND).entries.find(e => e.id === 'sound.a.phonon-2');
  const lines = fs.readFileSync(SOUND.replace(/\.json$/, '.md'), 'utf8').split(/\r?\n/);
  assert.ok(lines.includes(`Licence: ${l.name} (${l.spdx}), commercial use yes, credit "${l.credit}". ${l.note}`));
  assert.ok(lines.includes('Licence: Apache License 2.0 (Apache-2.0), commercial use yes.'));
});

test('an empty licence note is refused by the stack check', () => {
  const stack = readJson(SOUND);
  const phonon = stack.entries.find(e => e.id === 'sound.a.phonon-2');
  phonon.licence.note = '   ';
  const errors = validateStack(stack);
  assert.ok(errors.some(e => /sound\.a\.phonon-2: the licence note of FermionResearch\/Phonon-2 must be non-empty text/.test(e)), errors.join('\n'));
});

test('speech recognition skips a personal-use model for company use and offers it for personal use', async t => {
  const stack = stackPath('transcription-noncommercial');
  const company = await run(t, 'nvidia-24', 'transcription', ['--use', 'company'], stack);
  const personal = await run(t, 'nvidia-24', 'transcription', ['--use', 'personal'], stack);
  assert.deepEqual(company.result.options[0].picks, []);
  assert.match(company.result.options[0].notes.join('\n'), /skipped for speech to text, licence does not allow company use/);
  assert.deepEqual(personal.result.options[0].picks.map(p => p.entry), ['sound.a.music-small']);
  for (const { calls } of [company, personal]) {
    assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
  }
});

test('shipped sound stack: the Stable Audio heads-up names the revenue limit and the credit line in short (D22)', async t => {
  const coded = await run(t, 'cpu-only-16', 'music');
  assert.equal(coded.result.options.find(o => o.recommended).letter, 'C');
  const { result } = await run(t, 'cpu-only-16', 'music', ['--realism', 'yes']);
  const a = result.options.find(o => o.letter === 'A');
  assert.match(a.description, /licence heads-up: Stability AI Community License, free only below USD 1,000,000 revenue a year, and it needs the credit line "Powered by Stability AI"/);
  assert.match(a.description, /company use: the copyright line is added/);
  const ask = result.askUser;
  assert.ok(ask && ask.options.length >= 2 && ask.options.length <= 4, 'the ask-user block holds 2 to 4 options');
  assert.match(ask.options[0].label, /\(Recommended\)$/);
});

test('shipped sound stack: a connected ElevenLabs makes option B available without a step', async t => {
  const coded = await run(t, 'nvidia-8', 'music,sfx', ['--connected', 'elevenlabs']);
  assert.equal(coded.result.options.find(o => o.recommended).letter, 'C', 'external Skills cover both needs');
  const { result } = await run(t, 'nvidia-8', 'music,sfx', ['--connected', 'elevenlabs', '--realism', 'yes']);
  const b = result.options.find(o => o.letter === 'B');
  assert.equal(b.available, true);
  assert.equal(b.needsStep, null);
  assert.equal(b.recommended, false, 'B is not recommended while local models cover the needs');
});

test('shipped sound stack: descriptions have no precision tokens or .mjs names, SFX licence URL is its own, and D omits speech', async t => {
  const sound = readJson(SOUND);
  assert.equal(
    sound.entries.find(e => e.id === 'sound.a.stable-audio-3-small-sfx').licence.url,
    'https://huggingface.co/stabilityai/stable-audio-3-small-sfx/blob/05ca3857881c94a2b84026b1111c537d78f5f9f0/LICENSE.md',
  );
  const d = sound.entries.find(e => e.option === 'D');
  assert.deepEqual(d.tasks, ['music', 'sfx']);
  assert.doesNotMatch(d.qualityNote, /speech/i);

  const forbidden = /\b(?:f16|bf16|f32|q8_0|q6_k|q5_k_m|q4_k_m|gguf)\b|\.mjs\b/i;
  for (const sheet of Object.keys(EXPECTED)) {
    for (const need of ['music,sfx', 'music-vocals,speech,isolation']) {
      const { result } = await run(t, sheet, need);
      for (const o of result.options) assert.doesNotMatch(o.description, forbidden, `${sheet} ${need} ${o.letter}`);
      for (const o of result.askUser.options) assert.doesNotMatch(o.description, forbidden, `${sheet} ${need} askUser ${o.label}`);
    }
  }

  const { result: uncoveredSpeech } = await run(t, 'nvidia-8', 'music-vocals,speech', ['--language', 'hu']);
  const descA = uncoveredSpeech.options.find(o => o.letter === 'A').description;
  assert.match(descA, /speech is not covered by this option/);
  assert.doesNotMatch(descA, /speech falls back to option D/);
});

test('shipped sound stack: minDriver chooses cuda12.4 for driver 560.94 and cuda13.3 for driver 580+, with companion bytes', async t => {
  const sound = readJson(SOUND);
  const cuda12 = sound.runtimes[0].builds.find(b => b.variant === 'cuda12.4');
  const cuda13 = sound.runtimes[0].builds.find(b => b.variant === 'cuda13.3');
  const musicF16 = sound.entries.find(e => e.id === 'sound.a.stable-audio-3-small-music').packages[0].files[0].bytes;

  const { result: older } = await run(t, 'nvidia-8', 'music');
  const aOld = older.options.find(o => o.letter === 'A');
  assert.equal(aOld.setup.downloadBytes, musicF16 + cuda12.bytes + cuda12.companion.bytes);

  const cwd = useDir(t);
  const sheet580 = readJson(sheetPath('nvidia-8'));
  sheet580.gpus[0].driver = '580.0';
  const sheetFile = writeJson(cwd, 'nvidia-580.json', sheet580);
  const { deps } = makeDeps(cwd);
  const out = await triage.runCli(['options', '--sheet', sheetFile, '--stack', SOUND, '--need', 'music', '--json'], deps);
  assert.equal(out.code, 0, out.err);
  const aNew = JSON.parse(out.out).options.find(o => o.letter === 'A');
  assert.equal(aNew.setup.downloadBytes, musicF16 + cuda13.bytes + cuda13.companion.bytes);
});

test('shipped sound stack: Intel Mac uses macos/x64/metal build on cpu with fits-slow', async t => {
  const { result } = await run(t, 'intel-mac-16', 'music,sfx');
  assert.equal(result.machineClass, 'cpu-only');
  assert.equal(result.device, 'cpu');
  const a = result.options.find(o => o.letter === 'A');
  assert.equal(a.available, true);
  assert.deepEqual(a.picks.map(p => `${p.need}:${p.precision}@${p.device}:${p.verdict}`), [
    'music:q8_0@cpu:fits-slow',
    'sfx:q8_0@cpu:fits-slow',
  ]);
});

// ------------------------------------------------------------------------------------------------ option C and the printed words

const CATALOG_DIR = fileURLToPath(new URL('../../registry/skills/external-skill-catalog/', import.meta.url));

test('shipped sound stack: every option C entry points at a visible sound entry of the catalog and copies none of its text', () => {
  const catalog = readJson(CATALOG_DIR + 'entries/sound.json');
  const stack = readJson(SOUND);
  const cs = stack.entries.filter(e => e.option === 'C');
  assert.deepEqual(cs.map(e => e.catalog), [
    { domain: 'sound', entry: 'owoevan/music-production' },
    { domain: 'sound', entry: 'owoevan/sound-effects' },
  ]);
  for (const e of cs) {
    assert.ok(catalog.entries.some(x => x.id === e.catalog.entry && x.visible === true), e.catalog.entry);
    // The music entry alone says what code is better at than a model (ADR 0105); that is ours, not the catalog's.
    const own = e.id === 'sound.c.music-skill' ? ['qualityNote'] : [];
    assert.deepEqual(Object.keys(e).sort(), ['catalog', 'id', 'label', 'option', ...own, 'tasks'], 'no licence, caution or availability copied into the stack');
  }
});

test('shipped sound stack: option C carries the licence line and the caution of each catalog entry as the catalog shows them', async t => {
  const { result } = await run(t, 'nvidia-8', 'music,sfx');
  const c = result.options.find(o => o.letter === 'C');
  const catalog = readJson(CATALOG_DIR + 'entries/sound.json').entries;
  const sources = readJson(CATALOG_DIR + 'sources.json').sources;
  for (const [i, id] of ['owoevan/music-production', 'owoevan/sound-effects'].entries()) {
    const entry = catalog.find(x => x.id === id);
    const source = sources[entry.source];
    const line = id + ' · ' + (entry.licence ?? source.licence) + ' · ' + source.repo + '@' + source.commit.slice(0, 7);
    assert.equal(c.catalog[i].licenceLine, line);
    assert.ok(c.description.includes(line), line);
    assert.equal(c.notes[i], id + ': ' + entry.licenceNote);
    const caution = entry.licenceNote.slice(entry.licenceNote.indexOf('Caution:'));
    assert.ok(c.description.includes(id + ': ' + caution), caution);
  }
  assert.match(c.description, /MIT AND GPL-3\.0-or-later AND Apache-2\.0/);
  assert.match(c.description, /a separate yes or no is asked for its copyleft files before anything is fetched/);
  assert.match(c.description, /the repository is young \(first commit 2026-11-02\) and moves fast/);
  const ask = result.askUser.options.map(o => o.label);
  assert.deepEqual(ask.map(l => l[0]), ['A', 'B', 'C', 'D']);
});

// A plan step id (TRI-3, SND-2, ...), a decision id (O9, D31) or a plan or ADR number. SHA-256, UTF-8 and GPL-3.0 are not step ids.
test('shipped sound stack: the time of each spoken word comes from the pinned aligner, in its languages only', async t => {
  const picks = { 'cpu-only-16': ['q8_0', 'cpu'], 'nvidia-4': ['f16', 'cuda'], 'nvidia-8': ['f16', 'cuda'], 'nvidia-24': ['f16', 'cuda'], 'apple-silicon-16': ['f16', 'metal'], 'amd-8': ['f16', 'vulkan'] };
  for (const [sheet, [precision, device]] of Object.entries(picks)) {
    for (const language of ['en', 'de', 'tr']) {
      const { result } = await run(t, sheet, 'word-times', ['--language', language]);
      assert.deepEqual(result.options[0].picks.map(p => [p.entry, p.precision, p.device]), [['sound.a.qwen3-forced-aligner-0-6b', precision, device]], `${sheet} ${language}`);
    }
  }
  const { result } = await run(t, 'nvidia-8', 'word-times', ['--language', 'pl']);
  assert.deepEqual(result.options[0].picks, []);
  const entry = readJson(SOUND).entries.find(e => e.id === 'sound.a.qwen3-forced-aligner-0-6b');
  assert.match(entry.languageNote, /maker does not list Turkish/);
});

// A need id said raw (sfx, music-vocals, isolation, transcription), but not inside a name such as owoevan-dev/sfx-skill; "voice isolation" is the plain name.
const NEED_ID = /(?<![\w/.-])(?:sfx|music-vocals|transcription|word-times)(?![\w/.-])|(?<![\w/.-]|voice )isolation(?![\w/.-])/;
const STEP_ID = /\b(?!SHA-|UTF-8\b)[A-Z]{2,5}-\d+\b(?!\.\d)|\b[OD]\d{1,2}\b|\bPlan \d+|\bADR \d+/;

test('shipped sound stack: no printed card, note or ask-user field names a plan step, on every machine class and need', async t => {
  const needSets = ['music', 'sfx', 'music,sfx', 'speech', 'music-vocals,speech,isolation', 'music,sfx,speech,music-vocals,isolation', 'transcription', 'music,transcription', 'transcription,word-times'];
  for (const sheet of [...CLASSES, 'intel-mac-16', 'unknown-memory']) {
    for (const need of needSets) {
      for (const extra of [[], ['--use', 'personal', '--region-us', 'yes', '--connected', 'elevenlabs']]) {
        const { deps } = makeDeps(useDir(t));
        const text = await triage.runCli(['options', '--sheet', sheetPath(sheet), '--stack', SOUND, '--need', need, ...extra], deps);
        assert.equal(text.code, 0, text.err);
        if (need.includes('transcription')) {
          assert.match(text.out, /speech to text/);
          assert.doesNotMatch(text.out, NEED_ID);
        }
        assert.doesNotMatch(text.out, STEP_ID, sheet + ' ' + need + ' (text)');
        const { result } = await run(t, sheet, need, extra);
        const said = [...result.notes, ...result.options.flatMap(o => [o.label, o.description, ...o.notes, o.needsStep ?? '']),
          ...(result.askUser ? [result.askUser.question, ...result.askUser.options.flatMap(o => [o.label, o.description])] : [])].join('\n');
        assert.doesNotMatch(said, STEP_ID, sheet + ' ' + need + ' (json)');
        assert.doesNotMatch(said, NEED_ID, sheet + ' ' + need + ': needs in plain words');
        assert.doesNotMatch(said, /\)\s*\(/, sheet + ' ' + need + ': no doubled bracket');
      }
    }
  }
  assert.match('see TRI-3', STEP_ID);
  assert.match('arrive with SND-2', STEP_ID);
  assert.doesNotMatch('SHA-256, UTF-8 and GPL-3.0-or-later', STEP_ID);
});

test('shipped sound stack: option A and option D name the needs in plain words', async t => {
  const { result } = await run(t, 'nvidia-8', 'music,sfx');
  assert.match(result.options[0].description, /^Open models make music with Stable Audio 3 Small on the graphics card, sound effects with Stable Audio 3 Small on the graphics card;/);
  const cpu = await run(t, 'cpu-only-16', 'music');
  assert.match(cpu.result.options[0].description, /^Open models make music with Stable Audio 3 Small running slowly on the processor;/);
  const d = (await run(t, 'nvidia-8', 'music,music-vocals,isolation')).result.options.find(o => o.letter === 'D');
  assert.match(d.description, /\(covering music; music with vocals, voice isolation (is|are) not covered\)/);
});

test('finished music: a model keeps the mark, and code stands beside it with what it is better at (ADR 0105)', async t => {
  const { result } = await run(t, 'nvidia-8', 'music', ['--realism', 'yes']);
  assert.equal(result.options.find(o => o.recommended).letter, 'A');
  const c = result.options.find(o => o.letter === 'C');
  assert.equal(c.available, true);
  assert.match(c.description, /notes stay changeable/);
  assert.match(c.description, /exact moments/);
  assert.match(c.description, /stem/);
  assert.match(c.description, /A music model is the choice for singing/);
  assert.doesNotMatch(c.description, /sounds better/i);
});

test('music that must stay changeable: --editable yes gives code the mark, also for finished music', async t => {
  const note = 'music that can be changed later was asked, so an external Skill that covers it keeps the recommended mark';
  for (const extra of [['--editable', 'yes'], ['--editable', 'yes', '--realism', 'yes']]) {
    const { result } = await run(t, 'nvidia-8', 'music', extra);
    assert.equal(result.options.find(o => o.recommended).letter, 'C', extra.join(' '));
    assert.ok(result.notes.includes(note), result.notes.join('\n'));
  }
  const sung = await run(t, 'nvidia-24', 'music-vocals', ['--editable', 'yes', '--realism', 'yes']);
  assert.equal(sung.result.options.find(o => o.recommended).letter, 'A', 'no external Skill sings');
  assert.ok(!sung.result.notes.includes(note));
});

test('--editable no matches unsaid, takes yes or no, and is for music only', async t => {
  const said = await run(t, 'nvidia-8', 'music', ['--realism', 'yes', '--editable', 'no']);
  const unsaid = await run(t, 'nvidia-8', 'music', ['--realism', 'yes']);
  assert.deepEqual(said.result, unsaid.result);
  const { deps } = makeDeps(useDir(t));
  const call = (need, value) => triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', SOUND, '--need', need, '--editable', value], deps);
  const wrong = await call('music', 'maybe');
  assert.equal(wrong.code, 2);
  assert.match(wrong.err, /--editable must be yes or no/);
  const speech = await call('speech', 'yes');
  assert.equal(speech.code, 2);
  assert.match(speech.err, /--editable is for music/);
});

test('speech that must be acted: a connected service that was heard takes the mark, the local voice is one that can be directed', async t => {
  const letter = r => r.options.find(o => o.recommended).letter;
  const card = (r, l) => r.options.find(o => o.letter === l);
  const plain = await run(t, 'nvidia-24', 'speech', ['--language', 'en', '--connected', 'elevenlabs']);
  assert.equal(letter(plain.result), 'A', 'neutral narration keeps the local mark');
  const acted = await run(t, 'nvidia-24', 'speech', ['--language', 'en', '--connected', 'elevenlabs', '--acted', 'yes']);
  assert.equal(letter(acted.result), 'B');
  assert.equal(card(acted.result, 'A').picks[0].entry, VOICEDESIGN, 'the voice heard best for acted speech comes first');
  assert.ok(card(acted.result, 'A').available, 'the local way stays an open choice');
  assert.match(card(acted.result, 'A').description, /One listener accepted a take .* as usable for an ad/);
  assert.match(card(acted.result, 'B').description, /One listener .*one 18-second ad in English/);
});

test('--acted yes: nothing connected keeps the local mark and says what connecting gives; an unheard service gets no mark', async t => {
  const none = await run(t, 'nvidia-24', 'speech', ['--language', 'en', '--acted', 'yes']);
  assert.equal(none.result.options.find(o => o.recommended).letter, 'A');
  assert.match(none.result.options.find(o => o.letter === 'B').description, /first step.*One listener/);
  const fish = await run(t, 'nvidia-24', 'speech', ['--language', 'en', '--acted', 'yes', '--connected', 'fish-audio']);
  assert.equal(fish.result.options.find(o => o.recommended).letter, 'A');
  assert.doesNotMatch(fish.result.options.find(o => o.letter === 'B').description, /One listener/);
  const both = await run(t, 'nvidia-24', 'speech,transcription', ['--language', 'en', '--acted', 'yes', '--connected', 'elevenlabs']);
  assert.equal(both.result.options.find(o => o.recommended).letter, 'A', 'the service does not cover the second need');
});

test('--acted yes: a computer where only Kokoro fits says that this voice cannot be directed', async t => {
  const { result } = await run(t, 'cpu-only-16', 'speech', ['--language', 'en', '--acted', 'yes']);
  const a = result.options.find(o => o.letter === 'A');
  if (a.picks[0]?.entry === 'sound.a.kokoro-82m') assert.match(a.description, /cannot be directed/);
  else assert.equal(a.picks[0].entry, 'sound.a.voxcpm2');
});

test('--acted no matches unsaid, takes yes or no, and is for speech only', async t => {
  const said = await run(t, 'nvidia-8', 'speech', ['--acted', 'no', '--connected', 'elevenlabs']);
  const unsaid = await run(t, 'nvidia-8', 'speech', ['--connected', 'elevenlabs']);
  assert.deepEqual(said.result, unsaid.result);
  const { deps } = makeDeps(useDir(t));
  const call = (need, value) => triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', SOUND, '--need', need, '--acted', value], deps);
  assert.match((await call('speech', 'maybe')).err, /--acted must be yes or no/);
  const music = await call('music', 'yes');
  assert.equal(music.code, 2);
  assert.match(music.err, /--acted is for speech/);
});

test('speech: Kokoro keeps its languages, VoxCPM2 speaks German, Turkish and the others that Kokoro lacks', async t => {
  const pick = async (sheet, language) => {
    const { result } = await run(t, sheet, 'speech', language ? ['--language', language] : []);
    const [p] = result.options.find(o => o.letter === 'A').picks;
    return `${p.entry}:${p.precision}@${p.device}`;
  };
  for (const language of [null, 'en', 'es', 'fr', 'hi', 'it', 'ja', 'pt', 'zh']) {
    assert.equal(await pick('nvidia-24', language), 'sound.a.kokoro-82m:bf16@cuda', String(language));
  }
  for (const language of ['de', 'tr', 'nl', 'pl']) {
    assert.equal(await pick('nvidia-24', language), 'sound.a.voxcpm2:bf16@cuda', language);
  }
  assert.equal(await pick('nvidia-8', 'de'), 'sound.a.voxcpm2:bf16@cuda');
});

test('VoxCPM2: a graphics card gets the large package where it fits, and an option with the small one says how it was heard before the download', async t => {
  const entry = readJson(SOUND).entries.find(e => e.id === 'sound.a.voxcpm2');
  const heard = entry.packages.find(p => p.precision === 'q8_0').heardNote;
  assert.match(heard, /one listener found .* worse than .*bf16/i);
  assert.match(heard, /in German.*one man's voice.*four lines/);
  assert.match(heard, /audio\.cpp 0\.9\.6/);
  assert.equal(entry.packages.find(p => p.precision === 'bf16').heardNote, undefined);
  const optionA = async sheet => (await run(t, sheet, 'speech', ['--language', 'de'])).result.options.find(o => o.letter === 'A');
  for (const sheet of ['nvidia-4', 'cpu-only-16']) {
    const small = await optionA(sheet);
    assert.equal(small.picks[0].precision, 'q8_0', sheet);
    assert.ok(small.description.includes(heard.replace(/\.$/, '')), small.description);
  }
  for (const sheet of ['nvidia-8', 'nvidia-16', 'nvidia-24']) {
    const option = await optionA(sheet);
    assert.equal(option.picks[0].precision, 'bf16', sheet);
    assert.ok(!option.description.includes('one listener'), sheet);
  }
  const stack = readJson(SOUND);
  stack.entries.find(e => e.id === 'sound.a.voxcpm2').packages[1].heardNote = '';
  assert.ok(validateStack(stack).some(e => /heardNote of package voxcpm2_q8_0 must be non-empty text/.test(e)));
});

test('VoxCPM2: the entry and its card say what was heard, that the speaker changes between requests, and the consent rule', () => {
  const entry = readJson(SOUND).entries.find(e => e.id === 'sound.a.voxcpm2');
  assert.equal(entry.languages.length, 30);
  assert.deepEqual(entry.pilots.map(p => p.machineClass), ['nvidia-16gb']);
  assert.match(entry.pilots[0].evidence, /audio\.cpp 0\.9\.6.*bf16.*q8_0.*placed by hand/);
  assert.match(entry.languageNote, /German, English and Turkish/);
  assert.match(entry.hardwareNote, /0\.9\.6/);
  assert.match(entry.hardwareNote, /one listener found q8_0 worse/i);
  const page = fs.readFileSync(new URL('../../registry/skills/creative-tech-triage/references/stacks/sound.md', import.meta.url), 'utf8');
  assert.ok(page.includes(entry.hardwareNote));
  const card = fs.readFileSync(new URL('../../registry/skills/creative-tech-triage/references/models/voxcpm2.md', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  assert.match(card, /Separate requests do not keep the same speaker, even with the same seed and the same description\./);
  assert.match(card, /One line, or one continuous text: way A/);
  assert.match(card, /Several lines by the same speaker[^.]*: way B/);
  assert.match(card, /"voice_ref".*"reference_text".*"ultimate_clone": true/);
  assert.match(card, /do not ask the user about A or B/);
  assert.match(card, /found the q8_0 file worse/);
  assert.match(card, /say so before the download/);
  assert.match(card, /longer than about 450 characters, set `text_chunk_size` to 450/);
  assert.match(card, /real person's voice only with that person's consent/);
  const runtime = fs.readFileSync(new URL('../../registry/skills/creative-tech-triage/references/runtimes/audio-cpp.md', import.meta.url), 'utf8');
  assert.ok(runtime.includes('../models/voxcpm2.md'), 'the runtime card leads to the model card');
});

const VOICEDESIGN = 'sound.a.qwen3-tts-1-7b-voicedesign';
const SAMPLE_ENTRIES = ['sound.a.qwen3-tts-1-7b-base', 'sound.a.dots-tts-soar'];
const optionA = result => result.options.find(o => o.letter === 'A');
const actedRun = (t, sheet, language) => run(t, sheet, 'speech', ['--language', language, '--acted', 'yes']);

test('--acted yes: English and German take Qwen3-TTS VoiceDesign bf16 on a large card, and the text names Base', async t => {
  for (const language of ['en', 'de']) {
    const a = optionA((await actedRun(t, 'nvidia-24', language)).result);
    assert.deepEqual(a.picks.map(p => [p.entry, p.precision, p.device]), [[VOICEDESIGN, 'bf16', 'cuda']], language);
    assert.match(a.description, /Qwen3-TTS Base/);
    assert.match(a.description, /other languages, other voices and long texts were not judged/);
  }
});

test('--acted yes: a language Qwen3-TTS does not speak takes VoxCPM2 and says that the listener rejected it', async t => {
  const a = optionA((await actedRun(t, 'nvidia-24', 'tr')).result);
  assert.equal(a.picks[0].entry, 'sound.a.voxcpm2');
  assert.match(a.description, /the listener rejected its cleaned voice for an ad/);
});

test('--acted yes: a computer without a graphics card never takes a Qwen voice', async t => {
  for (const language of ['en', 'de', 'zh']) {
    const a = optionA((await actedRun(t, 'cpu-only-16', language)).result);
    assert.ok(a.picks.every(p => !p.entry.includes('qwen3-tts')), language);
  }
});

test('a voice that needs a sample is never picked and never listed as skipped, and can still be fetched by its id', async t => {
  for (const sheet of ['cpu-only-16', 'nvidia-4', 'nvidia-8', 'nvidia-24', 'apple-silicon-16', 'amd-8']) {
    for (const language of ['en', 'de', 'tr', 'xx']) {
      for (const acted of ['yes', 'no']) {
        const { out } = await run(t, sheet, 'speech', ['--language', language, '--acted', acted]);
        assert.doesNotMatch(out, /speaks from a voice sample|qwen3-tts-1-7b-base|dots-tts/, `${sheet} ${language} ${acted}`);
      }
    }
  }
  for (const id of SAMPLE_ENTRIES) {
    const cwd = useDir(t);
    writeJson(cwd, 'proj/media/project.json', { triage: { sound: { pick: 'A', answeredBy: 'user', licenceAccepted: [{ entry: id, licence: 'Apache License 2.0', on: '2026-12-26' }] } } });
    const { deps, calls } = makeDeps(cwd);
    const res = await fetchStack.runCli(['--stack', SOUND, '--project', 'proj', '--entry', id, '--dry-run'], deps);
    assert.equal(res.code, 0, res.err);
    assert.match(res.out, /-bf16\.gguf/);
    assert.deepEqual([calls.run.length, calls.download.length], [0, 0]);
  }
});

test('actedFirst and needsSample are refused when they are wrong', () => {
  const problems = (id, change) => {
    const stack = readJson(SOUND);
    change(stack.entries.find(e => e.id === id));
    return validateStack(stack).join('\n');
  };
  assert.match(problems(VOICEDESIGN, e => { e.actedFirst = false; }), /actedFirst must be true and needs an actedNote/);
  assert.match(problems(VOICEDESIGN, e => { delete e.actedNote; }), /actedFirst must be true and needs an actedNote/);
  assert.match(problems(SAMPLE_ENTRIES[0], e => { e.needsSample = 'yes'; }), /needsSample must be true on a speech entry/);
  assert.match(problems('sound.a.kokoro-82m', e => { e.needsSample = true; e.tasks = ['sfx']; }), /needsSample must be true on a speech entry/);
  assert.match(problems(VOICEDESIGN, e => { e.needsSample = true; }), /cannot have both actedFirst and needsSample/);
});

test('the three new speech entries follow VoxCPM2, have no pilot and name the version they ran on', () => {
  const { entries } = readJson(SOUND);
  const ids = entries.map(e => e.id);
  const at = ids.indexOf('sound.a.voxcpm2');
  assert.deepEqual(ids.slice(at + 1, at + 4), [VOICEDESIGN, ...SAMPLE_ENTRIES]);
  for (const id of [VOICEDESIGN, ...SAMPLE_ENTRIES]) {
    const e = entries.find(x => x.id === id);
    assert.deepEqual(e.pilots, [], id);
    assert.match(e.hardwareNote, /audio\.cpp 0\.9\.4/, id);
    assert.match(e.speed.evidence, /0\.9\.4.*not on the pinned 0\.9\.6/, id);
    assert.deepEqual(e.packages.map(p => p.precision), ['bf16', 'q8_0'], id);
  }
});

// A connected sound service the stack does not list (`--service "<name>=<needs>"`): offered like a listed one, marked by evidence only.
const optionB = result => result.options.find(o => o.letter === 'B');
const marked = result => result.options.find(o => o.recommended).letter;
const EXAMPLE = 'Example Voices';

test('--service: only an unlisted service connected makes option B available, with cost and terms not checked', async t => {
  const { result } = await run(t, 'nvidia-8', 'music,sfx', ['--service', `${EXAMPLE}=music,sfx`]);
  const b = optionB(result);
  assert.equal(b.available, true);
  assert.equal(b.needsStep, null);
  assert.deepEqual(b.services.filter(s => s.connected), [{ entry: null, label: EXAMPLE, server: null, connected: true, covers: ['music', 'sfx'], connectStep: null, costNote: null, unlisted: true }]);
  assert.match(b.description, /Example Voices is a connected service that makes music and sound effects/);
  assert.match(b.description, /cost and terms not checked/);
  assert.doesNotMatch(b.description, /pay (it|them) per use|balance could not be read|ElevenLabs|first step/);
  assert.ok(b.notes.every(n => !n.startsWith(EXAMPLE)));
});

test('--service: listed and unlisted connected services stand side by side', async t => {
  const { result } = await run(t, 'nvidia-8', 'music', ['--connected', 'elevenlabs', '--service', `${EXAMPLE}=music`]);
  const b = optionB(result);
  assert.deepEqual(b.services.map(s => s.label), ['ElevenLabs (online service)', EXAMPLE]);
  assert.match(b.description, /ElevenLabs makes music on its own servers, so your text or audio is sent to it and you pay it per use/);
  assert.match(b.description, /Example Voices is a connected service that makes music/);
  assert.match(b.description, /ElevenLabs: Starter USD 6 [^;]*.*the balance could not be read/);
  assert.match(b.description, /Example Voices: cost and terms not checked/);
  assert.doesNotMatch(b.description, /Example Voices: [^;.]*balance/);
});

test('--service: repeatable; only asked needs count, and a service that covers none gets no line', async t => {
  const { result, out } = await run(t, 'nvidia-8', 'sfx', ['--service', `${EXAMPLE}=music,sfx`, '--service', 'Sample Songs=music', '--service', 'Demo Sounds & Co.=sfx']);
  assert.deepEqual(optionB(result).services.filter(s => s.unlisted).map(s => [s.label, s.covers]), [[EXAMPLE, ['sfx']], ['Demo Sounds & Co.', ['sfx']]]);
  assert.doesNotMatch(out, /Sample Songs/);
});

test('--service: option B exists for a need the stack has no service entry for', async t => {
  const stack = readJson(SOUND);
  stack.entries = stack.entries.filter(e => e.option !== 'B');
  const file = writeJson(useDir(t), 'no-b.json', stack);
  const none = await run(t, 'nvidia-8', 'speech', ['--language', 'en'], file);
  assert.equal(optionB(none.result), undefined);
  const { result } = await run(t, 'nvidia-8', 'speech', ['--language', 'en', '--service', `${EXAMPLE}=speech`], file);
  assert.equal(optionB(result).available, true);
  assert.ok(result.askUser.options.some(o => o.label.startsWith('B. Connected services')));
});

test('--service: it takes the recommended mark in the normal steps exactly as a connected stack service does', async t => {
  const stack = readJson(SOUND);
  stack.entries = stack.entries.filter(e => e.option === 'B');
  const file = writeJson(useDir(t), 'only-b.json', stack);
  const { result } = await run(t, 'nvidia-8', 'music', ['--service', `${EXAMPLE}=music`], file);
  assert.equal(marked(result), 'B');
  const text = triage.renderOptions(result);
  assert.match(text, /B\. Connected services \[recommended\]/);
});

test('--service with --acted yes: no early mark, and the card says once that nobody here has heard it act', async t => {
  const args = ['--language', 'en', '--acted', 'yes', '--service', `${EXAMPLE}=speech`];
  const { result } = await run(t, 'nvidia-24', 'speech', args);
  assert.equal(marked(result), 'A', 'the mark follows evidence, the offer does not');
  const b = optionB(result);
  assert.equal(b.available, true);
  assert.equal(b.description.split('Nobody here has heard').length - 1, 1);
  assert.match(b.description, /Nobody here has heard Example Voices act: ask for one short line before the whole job\./);
  assert.doesNotMatch(b.description, /One listener/);

  const both = await run(t, 'nvidia-24', 'speech', [...args, '--connected', 'elevenlabs,fish-audio']);
  assert.equal(marked(both.result), 'B', 'the heard service keeps the early mark');
  const card = optionB(both.result).description;
  assert.match(card, /One listener/);
  assert.match(card, /Nobody here has heard Fish Audio or Example Voices act: ask for one short line before the whole job\./);

  const plain = await run(t, 'nvidia-24', 'speech', ['--language', 'en', '--service', `${EXAMPLE}=speech`]);
  assert.doesNotMatch(optionB(plain.result).description, /Nobody here/);
});

test('--service: a bad name, a bad need, a repeat or a stack service is a usage error', async t => {
  const { deps } = makeDeps(useDir(t));
  const call = async (...services) => {
    const out = await triage.runCli(['options', '--sheet', sheetPath('nvidia-8'), '--stack', SOUND, '--need', 'music', ...services.flatMap(s => ['--service', s])], deps);
    return out;
  };
  for (const bad of ['=music', ' Lead=music', '-x=music', `${'a'.repeat(41)}=music`, 'Bad\nName=music', 'Bad\u202eName=music', 'Name (x)=music', 'a/b=music', 'a,b=music', 'No needs', 'No needs=']) {
    const out = await call(bad);
    assert.equal(out.code, 2, JSON.stringify(bad));
    assert.match(out.err, /--service/, JSON.stringify(bad));
    assert.doesNotMatch(out.err, /\u202e/);
  }
  for (const good of [`${'a'.repeat(40)}=music`, '4 Ton + Co. & Sons-2=music', 'Örnek Sesler=music', 'サウンド=music', 'हिन्दी आवाज़=music']) {
    assert.equal((await call(good)).code, 0, good);
  }
  assert.match((await call(`${EXAMPLE}=dance`)).err, /--service: unknown need: dance/);
  assert.match((await call(`${EXAMPLE}=image`)).err, /--service: unknown need: image/);
  assert.match((await call(`${EXAMPLE}=music`, 'example voices=sfx')).err, /--service: give each name once/);
  for (const [name, server] of [['ElevenLabs', 'elevenlabs'], ['elevenlabs', 'elevenlabs'], ['Fish Audio', 'fish-audio'], ['fish-audio', 'fish-audio']]) {
    const out = await call(`${name}=music`);
    assert.equal(out.code, 2, name);
    assert.match(out.err, new RegExp(`use --connected ${server}`), name);
  }
  assert.match((await triage.runCli(['help'], deps)).out, /--service "<name>=<need>\[,<need>\.\.\.\]"/);
});
