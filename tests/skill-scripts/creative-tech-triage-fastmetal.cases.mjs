import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as lib from '../../registry/skills/creative-tech-triage/scripts/lib.mjs';
import * as triage from '../../registry/skills/creative-tech-triage/scripts/triage.mjs';
import * as fetchStack from '../../registry/skills/creative-tech-triage/scripts/fetch-stack.mjs';
import { makeDeps, readJson, sheetPath, useDir, writeJson } from '../fixtures/creative-tech-triage/helpers.mjs';

const VIDEO = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/video.json', import.meta.url));
const IMAGE = fileURLToPath(new URL('../../registry/skills/creative-tech-triage/references/stacks/image.json', import.meta.url));
const CATALOG_DIR = fileURLToPath(new URL('../../registry/skills/external-skill-catalog/', import.meta.url));
const SHEETS_DIR = path.dirname(sheetPath('apple-silicon-16'));

const FM5 = 'video.a.fastmetal-5b';
const FM14 = 'video.a.fastmetal-14b';
const W21 = 'video.a.wan21-t2v-1.3b';
const LTX_SD = 'video.a.ltx25.sdcpp';
const HUB = '2.4.0';

const HOLD_REASON = 'Held until the maintainer answers the install question: the two example scripts and the FastVideo source have only a git id in the listings (a git id is not a pin), so there is no hash-locked install path yet (the FastVideo 0.2.1 wheel has a SHA-256, but whether it holds the MLX modules the scripts import is unverified).';
const RIFE = 'mlx-community/RIFE-4.25';
const RIFE_REV = '6b650eaa5664aab280119511fe944861491aa15e';
const CONFIGS = ['mlx_dit.json', 'model_index.json', 'scheduler/scheduler_config.json', 'text_encoder/config.json', 'text_encoder/model.safetensors.index.json', 'tokenizer/special_tokens_map.json', 'tokenizer/tokenizer_config.json', 'vae/config.json'];
const accepted = (entry, on = '2026-12-03') => lib.entryLicences(entry).map(l => ({ entry: entry.id, licence: l.licence.name, on }));

function unheldVideo() {
  const stack = readJson(VIDEO);
  for (const id of [FM5, FM14]) {
    const entry = stack.entries.find(e => e.id === id);
    assert.ok(entry, `missing ${id}`);
    delete entry.status;
    delete entry.holdReason;
  }
  return stack;
}

function withoutFastMetal() {
  const stack = readJson(VIDEO);
  stack.routeOrder = stack.routeOrder.filter(r => r.runtime !== 'fastmetal');
  stack.runtimes = stack.runtimes.filter(r => r.id !== 'fastmetal');
  stack.entries = stack.entries.filter(e => e.id !== FM5 && e.id !== FM14);
  return stack;
}

function loadVideoCatalog() {
  return triage.loadCatalog(lib.fsDeps(), CATALOG_DIR, 'video');
}

function allSheetNames() {
  return fs.readdirSync(SHEETS_DIR).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
}

// ------------------------------------------------------------------------------------------------ 1. shipped stack hold & parity

test('1. shipped stack: both FastMetal entries are held and options match the stack without FastMetal on every sheet and need', () => {
  const shipped = readJson(VIDEO);
  for (const id of [FM5, FM14]) {
    const entry = shipped.entries.find(e => e.id === id);
    assert.ok(entry, `missing ${id}`);
    assert.equal(entry.status, 'held');
    assert.equal(entry.holdReason, HOLD_REASON);
  }
  const stripped = withoutFastMetal();
  const catalog = loadVideoCatalog();
  const needLists = [
    ['text-to-video', 'image-to-video', 'video-with-audio'],
    ['text-to-video'],
    ['image-to-video'],
    ['video-with-audio'],
  ];
  for (const sheetName of allSheetNames()) {
    const sheet = readJson(sheetPath(sheetName));
    for (const needs of needLists) {
      const withFm = triage.buildOptions({ sheet, stack: shipped, needs, catalog });
      const noFm = triage.buildOptions({ sheet, stack: stripped, needs, catalog });
      assert.deepEqual(withFm, noFm, `${sheetName} ${needs.join(',')}`);
      assert.equal(triage.renderOptions(withFm), triage.renderOptions(noFm), `${sheetName} ${needs.join(',')} rendered`);
    }
  }
});

// ------------------------------------------------------------------------------------------------ 2. unheld apple-silicon-16

test('2. unheld copy on apple-silicon-16: FastMetal 5B fits on metal, is not recommended, includes fitNote once, and offers sd.cpp alternative', () => {
  const stack = unheldVideo();
  const sheet = readJson(sheetPath('apple-silicon-16'));
  const catalog = loadVideoCatalog();
  const result = triage.buildOptions({ sheet, stack, needs: ['text-to-video'], catalog });
  const a = result.options[0];
  assert.equal(a.letter, 'A');
  assert.equal(a.picks.length, 1);
  assert.equal(a.picks[0].entry, FM5);
  assert.equal(a.picks[0].device, 'metal');
  assert.equal(a.picks[0].needGiB, 9.34);
  assert.equal(a.picks[0].availableGiB, 10.4);
  assert.equal(a.picks[0].verdict, 'fits');
  assert.equal(a.recommended, false);
  assert.equal(result.options.find(o => o.letter === 'C').recommended, true);
  // Footage asked: C does not count, nothing is connected, so the untested A takes the fallback mark (UNTESTED_A_TAKES_FALLBACK_MARK).
  assert.equal(triage.buildOptions({ sheet, stack, needs: ['text-to-video'], catalog, realism: 'yes' }).options[0].recommended, true);

  const fitNote = stack.entries.find(e => e.id === FM5).fitNote;
  assert.equal(a.notes.filter(n => n === fitNote).length, 1);
  assert.match(a.description, /on the Apple graphics chip with FastMetal \(704x1280, about 3 seconds per clip: 81 frames at 24 fps\)/);

  assert.ok(Array.isArray(a.alternatives));
  const sdAlt = a.alternatives.find(alt => alt.route === 'stable-diffusion-cpp');
  assert.ok(sdAlt, 'expected stable-diffusion-cpp alternative');
  assert.ok(result.askRoute);
  const rendered = triage.renderOptions(result);
  assert.ok(rendered.includes('and record needs: ["text-to-video"]'));
});

// ------------------------------------------------------------------------------------------------ 3. unheld apple-silicon-64 & 32

test('3. unheld copy: 14B appears as an alternative on apple-silicon-64 with large download and is absent on apple-silicon-32', () => {
  const stack = unheldVideo();
  const catalog = loadVideoCatalog();

  const res64 = triage.buildOptions({ sheet: readJson(sheetPath('apple-silicon-64')), stack, needs: ['text-to-video'], catalog });
  const a64 = res64.options[0];
  assert.ok(Array.isArray(a64.alternatives));
  const fm14Alt = a64.alternatives.find(alt => alt.route === 'fastmetal-14b');
  assert.ok(fm14Alt, 'expected fastmetal-14b alternative on 64 GB');
  assert.equal(fm14Alt.picks[0].entry, FM14);
  assert.ok(fm14Alt.picks[0].downloadBytes > lib.LARGE_DOWNLOAD_BYTES);
  assert.match(a64.description, /large download/);

  const res32 = triage.buildOptions({ sheet: readJson(sheetPath('apple-silicon-32')), stack, needs: ['text-to-video'], catalog });
  const a32 = res32.options[0];
  assert.equal((a32.alternatives ?? []).some(alt => alt.route === 'fastmetal-14b'), false);
});

// ------------------------------------------------------------------------------------------------ 4. unheld non-Apple sheets

test('4. unheld copy on non-Apple sheets: no FastMetal pick and output equals shipped stack', () => {
  const unheld = unheldVideo();
  const shipped = readJson(VIDEO);
  const catalog = loadVideoCatalog();
  for (const sheetName of ['nvidia-24', 'nvidia-8', 'amd-8']) {
    const sheet = readJson(sheetPath(sheetName));
    for (const needs of [['text-to-video'], ['text-to-video', 'image-to-video']]) {
      const rUnheld = triage.buildOptions({ sheet, stack: unheld, needs, catalog });
      const rShipped = triage.buildOptions({ sheet, stack: shipped, needs, catalog });
      assert.equal(rUnheld.options[0].picks.some(p => p.entry.startsWith('video.a.fastmetal')), false);
      assert.deepEqual(rUnheld, rShipped, `${sheetName} ${needs.join(',')}`);
      assert.equal(triage.renderOptions(rUnheld), triage.renderOptions(rShipped));
    }
  }
});

// ------------------------------------------------------------------------------------------------ 5. validateStack on unheld copy

test('5. validateStack on unheld copy is clean and catches missing roots, forbidden flags, bad decodeBackend, offline env and unknown routeOrder runtime', () => {
  assert.deepEqual(lib.validateStack(unheldVideo()), []);

  const checkErr = (mutate, pattern) => {
    const s = unheldVideo();
    mutate(s);
    const errs = lib.validateStack(s);
    assert.ok(errs.length > 0, `expected validation error matching ${pattern}`);
    if (pattern) assert.match(errs.join('\n'), pattern);
  };

  checkErr(s => {
    const args = s.entries.find(e => e.id === FM5).run.args;
    const idx = args.indexOf('--vae-root');
    args.splice(idx, 2);
  }, /--model-root or both --text-encoder-root and --vae-root/);
  checkErr(s => {
    const args = s.entries.find(e => e.id === FM14).run.args;
    const idx = args.indexOf('--model-root');
    args.splice(idx, 2);
  }, /--model-root or both --text-encoder-root and --vae-root/);
  checkErr(s => {
    s.entries.find(e => e.id === FM5).run.args.push('--fast');
  }, /--fast/);
  checkErr(s => {
    s.entries.find(e => e.id === FM5).decodeBackend = 'taehv';
  }, /decodeBackend must be wan-vae/);
  checkErr(s => {
    delete s.entries.find(e => e.id === FM5).run.env.HF_HUB_OFFLINE;
  }, /HF_HUB_OFFLINE/);
  checkErr(s => {
    s.routeOrder[0].runtime = 'unknown-rt';
  }, /routeOrder item must have a known runtime id/);
});

// ------------------------------------------------------------------------------------------------ 6 & 7 & 8. fetch-stack route checks

function setupFetch(t, stack, record, extraOver = {}) {
  const cwd = useDir(t);
  const stackFile = writeJson(cwd, 'stack.json', stack);
  writeJson(cwd, `proj/media/project.json`, { triage: { [stack.modality]: record } });
  const { deps } = makeDeps(cwd, extraOver);
  const run = args => fetchStack.runCli(['--stack', stackFile, '--project', 'proj', '--hub-version', HUB, ...args], deps);
  return { cwd, stackFile, run };
}

test('6. fetch on shipped stack: FastMetal held, LTX sd.cpp needs route when ComfyUI found, no route when ComfyUI absent, Wan without --sheet allowed', async t => {
  const shipped = readJson(VIDEO);
  const fm5 = shipped.entries.find(e => e.id === FM5);
  const ltx = shipped.entries.find(e => e.id === LTX_SD);
  const w21 = shipped.entries.find(e => e.id === W21);

  // FastMetal refused as held
  const sHeld = setupFetch(t, shipped, {
    pick: 'A', answeredBy: 'user',
    licenceAccepted: [{ entry: FM5, licence: fm5.licence.name, on: '2026-12-03' }],
  });
  const heldRes = await sHeld.run(['--entry', FM5, '--sheet', sheetPath('apple-silicon-16'), '--dry-run']);
  assert.equal(heldRes.code, 2);
  assert.match(heldRes.err, /held/);

  // ComfyUI found on NVIDIA 48 GiB sheet
  const comfySheet = readJson(sheetPath('nvidia-24'));
  comfySheet.gpus[0].vramGiB = 48;
  comfySheet.comfyui = { status: 'found', via: 'folder', version: null };

  const baseLtxRecord = {
    pick: 'A', answeredBy: 'user', hfLogin: true, largeDownloadApproved: true,
    licenceAccepted: [{ entry: LTX_SD, licence: ltx.licence.name, on: '2026-12-03' }],
  };
  const sComfyNoRoute = setupFetch(t, shipped, baseLtxRecord);
  const comfySheetFile = writeJson(sComfyNoRoute.cwd, 'comfy.json', comfySheet);
  const rNoRoute = await sComfyNoRoute.run(['--entry', LTX_SD, '--sheet', comfySheetFile, '--dry-run']);
  assert.equal(rNoRoute.code, 2);
  assert.match(rNoRoute.err, /another way to run option A/);

  const sComfyWithRoute = setupFetch(t, shipped, { ...baseLtxRecord, route: 'stable-diffusion-cpp' });
  const comfySheetFile2 = writeJson(sComfyWithRoute.cwd, 'comfy.json', comfySheet);
  const rWithRoute = await sComfyWithRoute.run(['--entry', LTX_SD, '--sheet', comfySheetFile2, '--dry-run']);
  assert.doesNotMatch(rWithRoute.err, /another way to run option A/);
  assert.equal(rWithRoute.code, 0, rWithRoute.err);

  // Without ComfyUI found: no route needed
  const noComfySheet = readJson(sheetPath('nvidia-24'));
  noComfySheet.gpus[0].vramGiB = 48;
  noComfySheet.comfyui = { status: 'not found', via: null, version: null };
  const sNoComfy = setupFetch(t, shipped, baseLtxRecord);
  const noComfyFile = writeJson(sNoComfy.cwd, 'nocomfy.json', noComfySheet);
  const rNoComfy = await sNoComfy.run(['--entry', LTX_SD, '--sheet', noComfyFile, '--dry-run']);
  assert.equal(rNoComfy.code, 0, rNoComfy.err);

  // Wan entry without --sheet accepted on shipped stack once route is recorded
  const sWan = setupFetch(t, shipped, {
    pick: 'A', answeredBy: 'user', route: 'stable-diffusion-cpp',
    licenceAccepted: [{ entry: W21, licence: w21.licence.name, on: '2026-12-03' }],
  });
  const rWan = await sWan.run(['--entry', W21, '--dry-run']);
  assert.equal(rWan.code, 0, rWan.err);
});

test('7. fetch on unheld copy: route checks for Wan on Mac, --sheet check without --sheet, FastMetal 5B dry-run 17 files, and FastMetal 14B route check', async t => {
  const unheld = unheldVideo();
  const fm5 = unheld.entries.find(e => e.id === FM5);
  const fm14 = unheld.entries.find(e => e.id === FM14);
  const w21 = unheld.entries.find(e => e.id === W21);

  // W21 on apple-silicon-16 with needs: ['text-to-video'] and no route -> refused
  const sW21NoRoute = setupFetch(t, unheld, {
    pick: 'A', answeredBy: 'user', needs: ['text-to-video'],
    licenceAccepted: [{ entry: W21, licence: w21.licence.name, on: '2026-12-03' }],
  });
  const rW21NoRoute = await sW21NoRoute.run(['--entry', W21, '--sheet', sheetPath('apple-silicon-16'), '--dry-run']);
  assert.equal(rW21NoRoute.code, 2);
  assert.match(rW21NoRoute.err, /another way to run option A/);

  // W21 with route: 'stable-diffusion-cpp' -> passes route check
  const sW21WithRoute = setupFetch(t, unheld, {
    pick: 'A', answeredBy: 'user', needs: ['text-to-video'], route: 'stable-diffusion-cpp',
    licenceAccepted: [{ entry: W21, licence: w21.licence.name, on: '2026-12-03' }],
  });
  const rW21WithRoute = await sW21WithRoute.run(['--entry', W21, '--sheet', sheetPath('apple-silicon-16'), '--dry-run']);
  assert.equal(rW21WithRoute.code, 0, rW21WithRoute.err);

  // W21 without --sheet -> refused
  const rW21NoSheet = await sW21NoRoute.run(['--entry', W21, '--dry-run']);
  assert.equal(rW21NoSheet.code, 2);
  assert.match(rW21NoSheet.err, /needs --sheet to check which way/);

  // FM5 with apple-silicon-16 and no route -> dry-runs and plans 7 files under FastVideo/FastMetal-5B-QAD/
  const sFm5 = setupFetch(t, unheld, {
    pick: 'A', answeredBy: 'user',
    licenceAccepted: accepted(fm5),
  });
  const rFm5 = await sFm5.run(['--entry', FM5, '--sheet', sheetPath('apple-silicon-16'), '--dry-run']);
  assert.equal(rFm5.code, 0, rFm5.err);
  assert.match(rFm5.out, /\b17 file\(s\)/);
  assert.equal((rFm5.out.match(/^- video\.a\.fastmetal-5b:/gm) ?? []).length, 17);
  for (const f of fm5.packages[0].files) {
    const rel = lib.fileTarget('media/models/video', fm5, f).rel;
    assert.ok(f.repo === RIFE ? rel.startsWith('mlx-community/RIFE-4.25/') : rel.startsWith('FastVideo/FastMetal-5B-QAD/'), rel);
  }

  // FM14 without route -> refused
  const sFm14NoRoute = setupFetch(t, unheld, {
    pick: 'A', answeredBy: 'user', largeDownloadApproved: true,
    licenceAccepted: accepted(fm14),
  });
  const rFm14NoRoute = await sFm14NoRoute.run(['--entry', FM14, '--sheet', sheetPath('apple-silicon-64'), '--dry-run']);
  assert.equal(rFm14NoRoute.code, 2);
  assert.match(rFm14NoRoute.err, /another way to run option A/);

  // FM14 with route: 'fastmetal-14b' on apple-silicon-64 -> not refused for the route
  const sFm14WithRoute = setupFetch(t, unheld, {
    pick: 'A', answeredBy: 'user', route: 'fastmetal-14b', largeDownloadApproved: true,
    licenceAccepted: accepted(fm14),
  });
  const rFm14WithRoute = await sFm14WithRoute.run(['--entry', FM14, '--sheet', sheetPath('apple-silicon-64'), '--dry-run']);
  assert.doesNotMatch(rFm14WithRoute.err, /another way to run option A/);
  assert.equal(rFm14WithRoute.code, 0, rFm14WithRoute.err);
});

test('8. old record whose route is a runtime id still passes for entries without a route field', async t => {
  const image = readJson(IMAGE);
  const mfluxK = image.entries.find(e => e.id === 'image.a.mflux-flux2-klein-4b');
  assert.equal(mfluxK.route, undefined);
  const sImg = setupFetch(t, image, {
    pick: 'A', answeredBy: 'user', route: 'mflux',
    licenceAccepted: [{ entry: mfluxK.id, licence: mfluxK.licence.name, on: '2026-12-03' }],
  });
  const rImg = await sImg.run(['--entry', mfluxK.id, '--sheet', sheetPath('apple-silicon-32'), '--dry-run']);
  assert.equal(rImg.code, 0, rImg.err);

  const unheld = unheldVideo();
  const w21 = unheld.entries.find(e => e.id === W21);
  assert.equal(w21.route, undefined);
  const sVid = setupFetch(t, unheld, {
    pick: 'A', answeredBy: 'user', route: 'stable-diffusion-cpp',
    licenceAccepted: [{ entry: W21, licence: w21.licence.name, on: '2026-12-03' }],
  });
  const rVid = await sVid.run(['--entry', W21, '--sheet', sheetPath('apple-silicon-16'), '--dry-run']);
  assert.equal(rVid.code, 0, rVid.err);
});

// ------------------------------------------------------------------------------------------------ 9-10. the maintainer's answers of 2026-12-03

test('9. Q1: each FastMetal package pins its small configuration files by size and SHA-256 at the model revision; ema/ stays out', () => {
  const shipped = readJson(VIDEO);
  for (const [id, repo] of [[FM5, 'FastVideo/FastMetal-5B-QAD'], [FM14, 'FastVideo/FastMetal-14B-QAD']]) {
    const entry = shipped.entries.find(e => e.id === id);
    const files = entry.packages[0].files;
    const revision = files.find(f => f.path === 'mlx_dit.safetensors').revision;
    for (const p of CONFIGS) {
      const f = files.find(x => x.repo === repo && x.path === p);
      assert.ok(f, `${id}: ${p} is pinned`);
      assert.equal(f.revision, revision);
      assert.match(f.sha256, /^[0-9a-f]{64}$/);
      assert.ok(Number.isInteger(f.bytes) && f.bytes > 0);
    }
    assert.ok(!files.some(f => f.path.startsWith('ema/')), `${id}: no ema/ file`);
    assert.match(entry.evidence.source, /git blob/);
  }
});

test('10. Q3: fast mode uses exactly mlx-community/RIFE-4.25 at its pinned revision, and only on a FastMetal entry', () => {
  const shipped = readJson(VIDEO);
  assert.deepEqual(lib.validateStack(shipped), []);
  for (const id of [FM5, FM14]) {
    const entry = shipped.entries.find(e => e.id === id);
    const rife = entry.packages[0].files.filter(f => f.repo === RIFE);
    assert.deepEqual(rife.map(f => f.path).sort(), ['config.json', 'model.safetensors']);
    assert.ok(rife.every(f => f.revision === RIFE_REV));
    assert.equal(rife.find(f => f.path === 'model.safetensors').sha256, '40bd5bdc9b41d22ad2fad79da325dcd68988a90d8b8e8fb7b67ed5eedebccf5f');
    assert.deepEqual(entry.fastMode.args, ['--fast']);
    assert.equal(entry.fastMode.env.RIFE_MLX_WEIGHTS_DIR, 'media/models/video/mlx-community/RIFE-4.25');
    assert.ok(!entry.run.args.includes('--fast'));
  }
  const broken = (mutate, pattern) => {
    const copy = readJson(VIDEO);
    mutate(copy);
    const errs = lib.validateStack(copy);
    assert.ok(errs.some(e => pattern.test(e)), `expected ${pattern}, got ${JSON.stringify(errs)}`);
  };
  const fm5 = s => s.entries.find(e => e.id === FM5);
  const rifeFile = s => fm5(s).packages[0].files.find(f => f.repo === RIFE && f.path === 'model.safetensors');
  broken(s => { rifeFile(s).revision = 'a'.repeat(40); }, /RIFE-4.25/);
  broken(s => { rifeFile(s).repo = 'mlx-community/RIFE-4.26'; }, /mlx-community\/RIFE-4\.26/);
  broken(s => { fm5(s).fastMode.env.RIFE_MLX_WEIGHTS_DIR = 'media/models/video/other'; }, /RIFE_MLX_WEIGHTS_DIR/);
  broken(s => { fm5(s).fastMode.args = ['--fast', '--taehv-source-path', 'x']; }, /fastMode/);
  broken(s => { fm5(s).packages[0].files = fm5(s).packages[0].files.filter(f => f.repo !== RIFE); }, /fastMode/);
  broken(s => { const args = fm5(s).run.args; args[args.indexOf('--decode-backend') + 1] = 'taehv'; }, /--decode-backend wan-vae/);
  broken(s => { fm5(s).run.env = { HF_HUB_OFFLINE: '1' }; }, /TRANSFORMERS_OFFLINE/);
  const image = readJson(IMAGE);
  const klein = image.entries.find(e => e.id === 'image.a.mflux-flux2-klein-4b');
  klein.makers.push(RIFE);
  klein.licences = { [RIFE]: { name: 'MIT License', spdx: 'MIT', commercial: 'yes' } };
  assert.ok(lib.validateStack(image).some(e => /RIFE-4.25 is allowed only for the FastMetal fast mode/.test(e)), 'the exception is for FastMetal entries only');
});

// ------------------------------------------------------------------------------------------------ 11. review fixes (Claude Sonnet 5.5 review)

test('11a. FastMetal run arguments are an allowlist of single --flag value pairs, and run.env holds only the two offline switches', () => {
  const broken = (mutate, pattern) => {
    const copy = readJson(VIDEO);
    mutate(copy.entries.find(e => e.id === FM5));
    const errs = lib.validateStack(copy);
    assert.ok(errs.some(e => pattern.test(e)), `expected ${pattern}, got ${JSON.stringify(errs)}`);
  };
  broken(e => e.run.args.push('--decode-backend', 'taehv'), /--decode-backend more than once/);
  broken(e => e.run.args.push('--mlx-checkpoint', '/etc/x'), /--mlx-checkpoint more than once/);
  broken(e => e.run.args.push('--decode-backend=taehv'), /not an allowed flag/);
  broken(e => e.run.args.push('--fas'), /not an allowed flag/);
  broken(e => e.run.args.push('--taehv-source', 'x'), /not an allowed flag/);
  broken(e => e.run.args.push('--vae-root=https://x'), /not an allowed flag/);
  broken(e => { e.run.env.HF_ENDPOINT = 'https://example.invalid'; }, /run.env must hold only/);
});

test('11b. the RIFE exception needs the FastMetal runtime and cannot be reached by a case variant of the repository', () => {
  const asSdcpp = readJson(VIDEO);
  asSdcpp.entries.find(e => e.id === FM5).runtime = 'stable-diffusion-cpp';
  assert.ok(lib.validateStack(asSdcpp).some(e => /mlx-peak needs the fastmetal runtime/.test(e)), JSON.stringify(lib.validateStack(asSdcpp)));
  const variant = readJson(VIDEO);
  const wan = variant.entries.find(e => e.id === W21);
  wan.makers = [wan.maker, 'MLX-community/RIFE-4.25'];
  wan.licences = { 'MLX-community/RIFE-4.25': { name: 'MIT License', spdx: 'MIT', commercial: 'yes' } };
  assert.ok(lib.validateStack(variant).some(e => /RIFE-4.25 is allowed only for the FastMetal fast mode/i.test(e)), JSON.stringify(lib.validateStack(variant)));
});

test('11c. fetch reads a recorded needs list cautiously when it is empty, unknown, or does not name a need the entry serves', async t => {
  const shipped = readJson(VIDEO);
  const ltx = shipped.entries.find(e => e.id === LTX_SD);
  const comfySheet = readJson(sheetPath('nvidia-24'));
  comfySheet.gpus[0].vramGiB = 48;
  comfySheet.comfyui = { status: 'found', via: 'folder', version: null };
  for (const needs of [[], ['not-a-need'], ['text-to-video']]) {
    const s = setupFetch(t, shipped, {
      pick: 'A', answeredBy: 'user', hfLogin: true, largeDownloadApproved: true, needs,
      licenceAccepted: [{ entry: LTX_SD, licence: ltx.licence.name, on: '2026-12-03' }],
    });
    const sheetFile = writeJson(s.cwd, 'comfy.json', comfySheet);
    const r = await s.run(['--entry', LTX_SD, '--sheet', sheetFile, '--dry-run']);
    assert.equal(r.code, 2, `needs ${JSON.stringify(needs)}: ${r.err}`);
    assert.match(r.err, /another way to run option A/);
  }
});
