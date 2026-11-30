// Plan 053 TRI-2: the shipped sound stack on the five machine classes of the acceptance (CPU-only 16 GB, NVIDIA 8 GB,
// NVIDIA 24 GB, Apple silicon 16 GB, AMD) plus a 4 GB NVIDIA card. Deterministic: fixture sheets, fake deps, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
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
    'music,sfx': ['A*[music:q8_0@cpu:fits-slow sfx:q8_0@cpu:fits-slow]', 'B(step)', 'C', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cpu:fits-slow speech:q8_0@cpu:fits-slow isolation:f32@cpu:fits-slow]', 'B(step)', 'D'],
  },
  'nvidia-8': {
    class: 'nvidia-8gb',
    'music,sfx': ['A*[music:f16@cuda:fits sfx:f16@cuda:fits]', 'B(step)', 'C', 'D'],
    // ACE-Step 1.5 Turbo Q8_0 needs about 8.2 GiB, more than the card: it runs on the processor, said honestly.
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cpu:fits-slow speech:bf16@cuda:fits isolation:f32@cuda:fits]', 'B(step)', 'D'],
  },
  'nvidia-24': {
    class: 'nvidia-24gb',
    'music,sfx': ['A*[music:f16@cuda:fits sfx:f16@cuda:fits]', 'B(step)', 'C', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cuda:fits speech:bf16@cuda:fits isolation:f32@cuda:fits]', 'B(step)', 'D'],
  },
  'apple-silicon-16': {
    class: 'apple-silicon',
    'music,sfx': ['A*[music:f16@metal:fits sfx:f16@metal:fits]', 'B(step)', 'C', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@metal:fits speech:bf16@metal:fits isolation:f32@metal:fits]', 'B(step)', 'D'],
  },
  'amd-8': {
    class: 'amd',
    'music,sfx': ['A*[music:f16@vulkan:fits sfx:f16@vulkan:fits]', 'B(step)', 'C', 'D'],
    'music-vocals,speech,isolation': ['A*[music-vocals:q8_0@cpu:fits-slow speech:bf16@vulkan:fits isolation:f32@vulkan:fits]', 'B(step)', 'D'],
  },
  'nvidia-4': {
    class: 'nvidia-4gb',
    'music,sfx': ['A*[music:f16@cuda:fits sfx:f16@cuda:fits]', 'B(step)', 'C', 'D'],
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
      { extra: ['--use', 'personal'], entry: 'sound.a.phonon-2' },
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
        assert.ok(a.notes.includes('Qwen3-ASR 1.7B: skipped for speech to text, it would run only on the processor here'), a.notes.join('\n'));
      }
      assert.deepEqual([calls.run.length, calls.fetch.length, calls.download.length], [0, 0, 0]);
    }
  });
}

test('shipped sound stack on NVIDIA 4 GB: English and German picks do not change when the 1.7B model is added', async t => {
  const en = await run(t, 'nvidia-4', 'transcription', ['--language', 'en', '--use', 'personal']);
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

// An entry whose licence is "unclear" is skipped for a company request and still offered for a personal one.
// English or no language given: Phonon-2 is first and now unclear, so a company request falls to Parakeet-TDT 0.6B v3 (it lists en and has no
// flag: 16-bit needs 2.46 GiB, Q8_0 needs 2.07 GiB, so it fits every class; on the processor the Q8_0 file is tried first).
const ENGLISH_PICKS = {
  'cpu-only-16': { personal: ['sound.a.phonon-2', 'phonon_2_q8_0', 'cpu', 'fits-slow'], company: ['sound.a.parakeet-tdt-0-6b-v3', 'parakeet_tdt_0_6b_v3_q8_0', 'cpu', 'fits-slow'] },
  'nvidia-4': { personal: ['sound.a.phonon-2', 'phonon_2_f16', 'cuda', 'fits'], company: ['sound.a.parakeet-tdt-0-6b-v3', 'parakeet_tdt_0_6b_v3_f16', 'cuda', 'fits'] },
  'nvidia-8': { personal: ['sound.a.phonon-2', 'phonon_2_f16', 'cuda', 'fits'], company: ['sound.a.parakeet-tdt-0-6b-v3', 'parakeet_tdt_0_6b_v3_f16', 'cuda', 'fits'] },
  'nvidia-24': { personal: ['sound.a.phonon-2', 'phonon_2_f16', 'cuda', 'fits'], company: ['sound.a.parakeet-tdt-0-6b-v3', 'parakeet_tdt_0_6b_v3_f16', 'cuda', 'fits'] },
  'apple-silicon-16': { personal: ['sound.a.phonon-2', 'phonon_2_f16', 'metal', 'fits'], company: ['sound.a.parakeet-tdt-0-6b-v3', 'parakeet_tdt_0_6b_v3_f16', 'metal', 'fits'] },
  'amd-8': { personal: ['sound.a.phonon-2', 'phonon_2_f16', 'vulkan', 'fits'], company: ['sound.a.parakeet-tdt-0-6b-v3', 'parakeet_tdt_0_6b_v3_f16', 'vulkan', 'fits'] },
};

for (const [sheet, expected] of Object.entries(ENGLISH_PICKS)) {
  test(`shipped sound stack on ${sheet}: English speech to text skips Phonon-2 for company use and keeps it for personal use`, async t => {
    for (const extra of [[], ['--language', 'en']]) {
      const company = await run(t, sheet, 'transcription', ['--use', 'company', ...extra]);
      const personal = await run(t, sheet, 'transcription', ['--use', 'personal', ...extra]);
      const row = r => r.result.options[0].picks.map(p => [p.entry, p.package, p.device, p.verdict]);
      assert.deepEqual(row(company), [expected.company], `${sheet} company ${extra}`);
      assert.deepEqual(row(personal), [expected.personal], `${sheet} personal ${extra}`);
      assert.ok(company.result.options[0].notes.some(n => /^Phonon-2: skipped for speech to text, company use not cleared: .*SPGISpeech/.test(n)), company.result.options[0].notes.join('\n'));
      assert.ok(!personal.result.options[0].notes.some(n => /company use not cleared/.test(n)));
    }
  });
}

test('shipped sound stack: Phonon-2 is marked unclear, its condition quotes the Kensho terms and says it is not legal advice, and it prints beside the heads-up', async t => {
  const phonon = readJson(SOUND).entries.find(e => e.id === 'sound.a.phonon-2');
  assert.equal(phonon.licence.commercial, 'unclear');
  assert.equal(phonon.licence.spdx, 'CC-BY-4.0');
  const c = phonon.licence.condition;
  assert.match(c, /FermionResearch\/Phonon-2 at revision 3e6ab3a81d73b4d424ff34cc72535deb606378ef, read 2026-11-30/);
  assert.match(c, /"used under Kensho's public terms"/);
  assert.ok(c.includes('"The Content is provided for academic research purposes and internal use only"'));
  assert.match(c, /derivative works without Kensho's consent/);
  assert.match(c, /Nobody here has asked Fermion or Kensho/);
  assert.match(c, /not legal advice/);
  assert.doesNotMatch(c, /CHiME|CC-BY-SA/, 'the CHiME-6 fact stays on the card');
  const { result } = await run(t, 'nvidia-8', 'transcription', ['--use', 'personal']);
  assert.match(result.options[0].description, /the licence terms are unclear, read them before use, and it needs the credit line ".*". The licence allows company use/);
});

test('shipped sound stack: the Phonon-2 heads-up reads as a comma list, then the condition as its own sentences, for a personal and a company request', async t => {
  const phonon = readJson(SOUND).entries.find(e => e.id === 'sound.a.phonon-2');
  const parakeet = readJson(SOUND).entries.find(e => e.id === 'sound.a.parakeet-tdt-0-6b-v3');
  const condition = phonon.licence.condition;
  assert.ok(condition.endsWith('.'));
  const personal = await run(t, 'nvidia-8', 'transcription', ['--use', 'personal']);
  assert.equal(personal.result.options[0].description,
    'Open models make speech to text with Phonon-2 on the graphics card; nothing leaves this computer and there is no per-use charge. '
    + 'Setup: about 2.38 GB to download, roughly 7 minutes assuming a 100 Mbit/s connection; '
    + `licence heads-up: ${phonon.licence.name}, the licence terms are unclear, read them before use, and it needs the credit line "${phonon.licence.credit}". `
    + `${condition.slice(0, -1)}; unverified on nvidia-8gb.`);
  const company = await run(t, 'nvidia-8', 'transcription', ['--use', 'company']);
  assert.equal(company.result.options[0].description,
    'Open models make speech to text with Parakeet-TDT 0.6B v3 on the graphics card; nothing leaves this computer and there is no per-use charge. '
    + 'Setup: about 2.33 GB to download, roughly 7 minutes assuming a 100 Mbit/s connection; '
    + `licence heads-up: ${parakeet.licence.name}, it needs the credit line "${parakeet.licence.credit}"; company use: the copyright line is added; unverified on nvidia-8gb.`);
  assert.ok(company.result.options[0].notes.includes(`Phonon-2: skipped for speech to text, company use not cleared: ${condition}`));
  assert.doesNotMatch(personal.result.options[0].description, /\.[;,]|, The /);
});

test('the sound page prints the Phonon-2 licence line with the condition as its own sentences, and no other licence line changes', () => {
  const phonon = readJson(SOUND).entries.find(e => e.id === 'sound.a.phonon-2');
  const l = phonon.licence;
  const page = fs.readFileSync(SOUND.replace(/\.json$/, '.md'), 'utf8');
  assert.ok(page.includes(`Licence: ${l.name} (${l.spdx}), commercial use unclear, credit "${l.credit}". ${l.condition}\n`), 'the unclear line');
  assert.ok(page.includes('Licence: Apache License 2.0 (Apache-2.0), commercial use yes.\n'));
  assert.doesNotMatch(page, /commercial use unclear, The /);
});

test('unclear licence rule is generic: any entry with it is skipped for company use with its own condition in the note', async t => {
  const stack = readJson(SOUND);
  const big = stack.entries.find(e => e.id === 'sound.a.qwen3-asr-1-7b');
  big.licence.commercial = 'unclear';
  big.licence.condition = 'Test condition.';
  const file = writeJson(useDir(t), 'sound-unclear-1-7b.json', stack);
  const company = await run(t, 'nvidia-8', 'transcription', ['--language', 'zh', '--use', 'company'], file);
  assert.deepEqual(company.result.options[0].picks.map(p => p.entry), ['sound.a.qwen3-asr-0-6b']);
  assert.ok(company.result.options[0].notes.includes('Qwen3-ASR 1.7B: skipped for speech to text, company use not cleared: Test condition.'), company.result.options[0].notes.join('\n'));
  const personal = await run(t, 'nvidia-8', 'transcription', ['--language', 'zh', '--use', 'personal'], file);
  assert.deepEqual(personal.result.options[0].picks.map(p => p.entry), ['sound.a.qwen3-asr-1-7b']);
});

test('an entry with an unclear licence and no condition is refused by the stack check', () => {
  const stack = readJson(SOUND);
  const phonon = stack.entries.find(e => e.id === 'sound.a.phonon-2');
  delete phonon.licence.condition;
  assert.ok(validateStack(stack).some(e => /sound\.a\.phonon-2: an unclear licence needs a condition/.test(e)), validateStack(stack).join('\n'));
  phonon.licence.condition = '   ';
  assert.ok(validateStack(stack).some(e => /an unclear licence needs a condition/.test(e)));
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

test('shipped sound stack: descriptions have no precision tokens or .mjs names, SFX licence URL is its own, and D omits speech', async t => {
  const sound = readJson(SOUND);
  assert.equal(
    sound.entries.find(e => e.id === 'sound.a.stable-audio-3-small-sfx').licence.url,
    'https://huggingface.co/stabilityai/stable-audio-3-small-sfx/blob/main/LICENSE.md',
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

  const { result: uncoveredSpeech } = await run(t, 'nvidia-8', 'music-vocals,speech', ['--language', 'de']);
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
    assert.deepEqual(Object.keys(e).sort(), ['catalog', 'id', 'label', 'option', 'tasks'], 'no licence, caution or availability copied into the stack');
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
  assert.match(c.description, /days old/);
  const ask = result.askUser.options.map(o => o.label);
  assert.deepEqual(ask.map(l => l[0]), ['A', 'B', 'C', 'D']);
});

// A plan step id (TRI-3, SND-2, ...), a decision id (O9, D31) or a plan or ADR number. SHA-256 and GPL-3.0 are not step ids.
// A need id said raw (sfx, music-vocals, isolation, transcription), but not inside a name such as owoevan-dev/sfx-skill; "voice isolation" is the plain name.
const NEED_ID = /(?<![\w/.-])(?:sfx|music-vocals|transcription)(?![\w/.-])|(?<![\w/.-]|voice )isolation(?![\w/.-])/;
const STEP_ID = /\b(?!SHA-)[A-Z]{2,5}-\d+\b(?!\.\d)|\b[OD]\d{1,2}\b|\bPlan \d+|\bADR \d+/;

test('shipped sound stack: no printed card, note or ask-user field names a plan step, on every machine class and need', async t => {
  const needSets = ['music', 'sfx', 'music,sfx', 'speech', 'music-vocals,speech,isolation', 'music,sfx,speech,music-vocals,isolation', 'transcription', 'music,transcription'];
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
  assert.doesNotMatch('SHA-256 and GPL-3.0-or-later', STEP_ID);
});

test('shipped sound stack: option A and option D name the needs in plain words', async t => {
  const { result } = await run(t, 'nvidia-8', 'music,sfx');
  assert.match(result.options[0].description, /^Open models make music with Stable Audio 3 Small on the graphics card, sound effects with Stable Audio 3 Small on the graphics card;/);
  const cpu = await run(t, 'cpu-only-16', 'music');
  assert.match(cpu.result.options[0].description, /^Open models make music with Stable Audio 3 Small running slowly on the processor;/);
  const d = (await run(t, 'nvidia-8', 'music,music-vocals,isolation')).result.options.find(o => o.letter === 'D');
  assert.match(d.description, /\(covering music; music with vocals, voice isolation (is|are) not covered\)/);
});
