import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';

/**
 * Plan 053: the image chain as one workflow Skill. Five stage cards (hero still, instruction edit, colour-and-depth variant, cut-out, upscale) in
 * `references/stages.md`; the runbook, the gate table and the rollback line in `SKILL.md`. The tests pin that every first-choice entry exists in the
 * triage stack with the need and the runtime the card names, that every template the card names is one that entry pins, that the personal-use line sits on
 * the variant stage, that the gate and rollback shape of the sibling workflow Skills holds, and that the Skill is wired to the bundle and the designer.
 */

const SKILL = 'workflow-agency-image-production';
const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const skillText = (): string => read(`registry/skills/${SKILL}/SKILL.md`);
const stagesText = (): string => read(`registry/skills/${SKILL}/references/stages.md`);

interface StackItem { workflow?: { templates?: string[] }; id?: string; label?: string; tasks?: string[]; runtime?: string; licence?: { name?: string; commercial?: string; needsAcceptance?: boolean } }
const stack = (): { entries: StackItem[]; helpers: StackItem[] } =>
  JSON.parse(read('registry/skills/creative-tech-triage/references/stacks/image.json')) as { entries: StackItem[]; helpers: StackItem[] };
const entry = (id: string): StackItem => {
  const found = stack().entries.find(e => e.id === id);
  expect(found, `stack entry ${id}`).toBeDefined();
  return found!;
};
const helperByLabel = (label: string): StackItem => {
  const found = stack().helpers.find(h => h.label === label);
  expect(found, `stack helper ${label}`).toBeDefined();
  return found!;
};
const stageCards = (): string[] => stagesText().split(/^(?=## Stage \d)/m).filter(s => /^## Stage \d/.test(s));
const card = (n: number): string => {
  const found = stageCards().find(c => c.startsWith(`## Stage ${n}`));
  expect(found, `stage card ${n}`).toBeDefined();
  return found!;
};

// What the triage offers first. Stage 2 differs from the proposal: with ComfyUI found the triage prints FLUX.2 klein 4B on stable-diffusion.cpp first and MOSS-Image
// in ComfyUI as "another model in ComfyUI", so the card names the first and the piloted ComfyUI route side by side (PILOTED_EDIT below).
const FIRST_CHOICE: Array<{ n: number; need: string; id: string; runtime: string; template?: string }> = [
  { n: 1, need: 'image', id: 'image.a.z-image-turbo.comfy', runtime: 'comfyui', template: 'image_z_image_turbo_int8.json' },
  { n: 2, need: 'image-edit', id: 'image.a.flux2-klein-4b', runtime: 'stable-diffusion-cpp' },
  { n: 3, need: 'image-control', id: 'image.a.moss-image-control.comfy', runtime: 'comfyui', template: 'image_moss_image_color_depth_control.json' },
];
const PILOTED_EDIT = { id: 'image.a.moss-image.comfy', template: 'image_moss_image_edit.json' };

describe('tier 1: the five stage cards', () => {
  it('has the Skill, its LICENSE, its stage file and its evals', () => {
    for (const rel of ['SKILL.md', 'LICENSE', 'references/stages.md', 'evals/evals.json']) {
      expect(fs.existsSync(path.resolve(`registry/skills/${SKILL}/${rel}`)), rel).toBe(true);
    }
  });

  it('holds exactly five stage cards, numbered 1 to 5, in order', () => {
    const heads = stageCards().map(c => /^## Stage (\d)/.exec(c)![1]);
    expect(heads).toEqual(['1', '2', '3', '4', '5']);
  });

  it('names the three triage needs of the first three stages, and each is a need the triage knows', () => {
    const lib = read('registry/skills/creative-tech-triage/scripts/lib.mjs');
    for (const { n, need } of FIRST_CHOICE) {
      expect(card(n)).toContain(`\`${need}\``);
      expect(lib).toMatch(new RegExp(`image: \\[[^\\]]*'${need}'`));
    }
  });

  it('gives every card the same ten fields, including the owner, the runner and "verified on"', () => {
    for (let n = 1; n <= 5; n++) {
      for (const field of ['Need', 'First choice', 'Other routes', 'Template or command', 'Inputs', 'Output', 'Check', 'Owner', 'Runner', 'Verified on']) {
        expect(card(n), `stage ${n} field ${field}`).toContain(`**${field}:**`);
      }
    }
  });
});

describe('tier 2: the cards agree with the triage stack', () => {
  for (const { n, need, id, runtime, template } of FIRST_CHOICE) {
    it(`stage ${n}: ${id} exists with need ${need} on ${runtime}${template ? `, and pins ${template}` : ''}`, () => {
      const e = entry(id);
      expect(e.tasks).toContain(need);
      expect(e.runtime).toBe(runtime);
      if (template) {
        expect(e.workflow?.templates?.some(t => t.endsWith(`/${template}`))).toBe(true);
        expect(card(n)).toContain(`\`${template}\``);
      }
      expect(card(n)).toContain(`\`${id}\``);
    });
  }

  it('stage 2 also names the piloted ComfyUI edit route and the template that entry pins', () => {
    const e = entry(PILOTED_EDIT.id);
    expect(e.tasks).toContain('image-edit');
    expect(e.runtime).toBe('comfyui');
    expect(e.workflow?.templates?.some(t => t.endsWith(`/${PILOTED_EDIT.template}`))).toBe(true);
    expect(card(2)).toContain(`\`${PILOTED_EDIT.id}\``);
    expect(card(2)).toContain(`\`${PILOTED_EDIT.template}\``);
  });

  it('stage 3 says it needs ComfyUI, because the triage offers no other route for image-control', () => {
    expect(card(3)).toMatch(/needs ComfyUI|only (route|runtime) is ComfyUI|only on ComfyUI/i);
  });

  it('stage 1 names the stable-diffusion.cpp route that exists for the same need', () => {
    expect(entry('image.a.z-image-turbo').tasks).toContain('image');
    expect(card(1)).toContain('`image.a.z-image-turbo`');
  });

  it('stage 4 names the BiRefNet v2 helper and the template it pins, and says the DINOv3 License is accepted once', () => {
    const h = stack().helpers.find(x => x.id === 'image.helper.birefnet-v2-dis5k');
    expect(h).toBeDefined();
    expect(h!.workflow?.templates).toContain('templates/utility_birefnet_v2_remove_background.json');
    const text = card(4);
    expect(text).toContain('`image.helper.birefnet-v2-dis5k`');
    expect(text).toContain('`utility_birefnet_v2_remove_background.json`');
    expect(text).toMatch(/DINOv3 License/);
    expect(text).toMatch(/accepted once/);
    expect(text).toContain('`image.helper.birefnet-v1`');
  });

  it('stage 5 names SeedVR2 and Kandinsky ImageSR as the stack labels them, and says what is unpiloted and what invents detail', () => {
    helperByLabel('Kandinsky ImageSR 2.0 INT8 ConvRot');
    helperByLabel('SeedVR2 3B INT8 ConvRot');
    const text = card(5);
    expect(text).toContain('SeedVR2');
    expect(text).toContain('Kandinsky ImageSR');
    expect(text).toMatch(/\*\*First choice:\*\*[^\n]*`image_kandinsky_sharp_large`[^\n]*then `image_seedvr2_keep_grain`/);
    expect(text).toMatch(/creativity 1/);
    expect(text).toMatch(/MIT[^\n]*Apache-2\.0/);
    expect(text).toMatch(/custom node/i);
    expect(text).toMatch(/12 GB/);
    expect(text).toMatch(/invents detail/);
    expect(text).toMatch(/SeedVR2[^\n]*unverified|unverified[^\n]*SeedVR2/);
  });

  it('says helpers are not fetched by fetch-stack and gives the acquisition steps; the cut-out is not offered without ComfyUI', () => {
    for (const n of [4, 5]) expect(card(n)).toMatch(/not fetched by `fetch-stack`|not fetched by fetch-stack/);
    expect(card(4)).toContain('ComfyUI/models/background_removal/');
    expect(card(4)).toMatch(/SHA-256/);
    expect(card(4)).toMatch(/per (helper )?file|each file/i);
    expect(card(4)).toMatch(/not offered without ComfyUI/);
    expect(card(4)).toMatch(/900 x 900/);
    expect(card(4)).toMatch(/2B/);
    expect(card(5)).toContain('ComfyUI/models/diffusion_models/');
    expect(card(5)).toContain('ComfyUI/models/vae/');
  });

  it('gives Kandinsky both local loader paths and its prerequisites, so it never downloads its unpinned default', () => {
    const text = card(5);
    expect(text).toContain('transformer_weights');
    expect(text).toMatch(/`model` field/);
    expect(text).toMatch(/bfloat16/);
    expect(text).toMatch(/0\.2\.42/);
    expect(text).toMatch(/12 GB/);
  });

  it('gives complete commands: seed and size on the stable-diffusion.cpp edit, offline setup and output on mflux, project paths on SeedVR2', () => {
    expect(card(2)).toMatch(/sd-cli[^\n]* -r <[^>]+>[^\n]*-W <[^>]+> -H <[^>]+>[^\n]*--seed <[^>]+>[^\n]*-o media\/assets\//);
    expect(card(2)).toMatch(/HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 mflux-generate-flux2-edit[^\n]*--output media\/assets\//);
    expect(card(1)).toMatch(/HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 mflux-generate-z-image-turbo[^\n]*--output media\/assets\//);
    expect(card(5)).toMatch(/-M dgl --script[^\n]*--check/);
    expect(card(5)).toMatch(/media\/assets\/<[^>]+>/);
  });

  it('states the fit condition for "offered first when ComfyUI is found" and the DINOv3 acceptance per file', () => {
    expect(card(1)).toMatch(/ComfyUI[^\n]*(and|if) the (entry|files?) fit/i);
    expect(card(4)).toMatch(/helper id/);
    expect(card(4)).toMatch(/light/);
  });

  it('puts the personal-use line on the colour-and-depth stage and its reason: MoGe 3, CC BY-NC-SA', () => {
    const text = card(3);
    expect(text).toMatch(/personal use only/i);
    expect(text).toContain('MoGe 3');
    expect(text).toContain('CC BY-NC-SA');
    expect(text).toMatch(/not offered for company work|never for company work|company work: skip/i);
  });

  it('says the colour map was never tried and that Depth Anything 3 is not a stage', () => {
    expect(card(3)).toMatch(/colour map[^\n]*(never|not) tried|never tried[^\n]*colour map/i);
    expect(stagesText()).toMatch(/Depth Anything 3 is not a stage/);
  });

  it('keeps the licence warnings on the other routes: Qwen-Image 2.1 non-commercial; Ideogram 4.6 and FLUX 3 klein conditional', () => {
    const text = card(1) + card(2);
    expect(text).toMatch(/Qwen-Image 2\.1[^\n]*non-commercial/);
    expect(text).toMatch(/Ideogram 4\.6/);
    expect(text).toMatch(/FLUX 3 klein/);
  });

  it('marks the chain, SeedVR2 and the stable-diffusion.cpp and mflux routes unverified', () => {
    const all = stagesText() + skillText();
    expect(all).toMatch(/whole chain[^\n]*unverified|unverified[^\n]*whole chain/i);
    expect(all).toMatch(/mflux[^\n]*unverified|unverified[^\n]*mflux/i);
    expect(all).toMatch(/stable-diffusion\.cpp[^\n]*unverified|unverified[^\n]*stable-diffusion\.cpp/i);
  });
});

describe('tier 2: licence lines come from the stack fields, not name fragments', () => {
  it('states non-commercial where the stack says commercial "no", conditions where it says "conditional", and accepts per helper where needsAcceptance', () => {
    const qwen = entry('image.a.qwen-image-21.comfy').licence as { commercial: string; name: string };
    expect(qwen.commercial).toBe('no');
    expect(card(1)).toMatch(/Qwen-Image 2\.1[^\n]*non-commercial/);
    expect(card(2)).toMatch(/Qwen-Image 2\.1[^\n]*non-commercial/);
    for (const id of ['image.a.ideogram-46.comfy', 'image.a.flux3-klein.comfy']) {
      const l = entry(id).licence as { commercial: string; needsAcceptance?: boolean };
      expect(l.commercial).toBe('conditional');
      expect(l.needsAcceptance).toBe(true);
    }
    expect(card(1)).toMatch(/Ideogram 4\.6[^\n]*licence conditions[^\n]*acceptance/);
    expect(card(1)).toMatch(/FLUX 3 klein[^\n]*licence conditions|FLUX 3 klein[^\n]*conditions/);
    const ctl = entry('image.a.moss-image-control.comfy') as StackItem & { fileLicences: Record<string, { name: string; commercial: string }> };
    const nc = Object.entries(ctl.fileLicences).filter(([, l]) => l.commercial === 'no');
    expect(nc.map(([f]) => path.basename(f))).toEqual(['moge_3_vitg_fp16.safetensors']);
    expect(card(3)).toContain(nc[0]![1].name);
    expect(card(3)).toContain('moge_3_vitg_fp16.safetensors');
    const v2 = stack().helpers.find(x => x.id === 'image.helper.birefnet-v2-dis5k') as StackItem & { licence: { name: string; needsAcceptance?: boolean; commercial: string } };
    const v1 = stack().helpers.find(x => x.id === 'image.helper.birefnet-v1') as StackItem & { licence: { name: string; needsAcceptance?: boolean } };
    expect(v2.licence.needsAcceptance).toBe(true);
    expect(card(4)).toContain(v2.licence.name);
    expect(v1.licence.needsAcceptance).toBeFalsy();
    expect(card(4)).toContain(v1.licence.name);
  });
});

describe('tier 3: the triage first routes the cards claim, run on the 16 GB fixture sheet', () => {
  const SHEET = path.resolve('tests/fixtures/creative-tech-triage/sheets/nvidia-16.json');
  const STACK = path.resolve('registry/skills/creative-tech-triage/references/stacks/image.json');
  const TRIAGE = path.resolve('registry/skills/creative-tech-triage/scripts/triage.mjs');
  const withComfy = (): string => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-image-sheet-'));
    const sheet = JSON.parse(read('tests/fixtures/creative-tech-triage/sheets/nvidia-16.json')) as { comfyui: unknown };
    sheet.comfyui = { status: 'found', via: 'folder', version: '0.48.2' };
    const file = path.join(dir, 'sheet.json');
    fs.writeFileSync(file, JSON.stringify(sheet));
    return file;
  };
  const picks = (sheet: string, needs: string, use: string): { a: { available: boolean; picks?: Array<{ need: string; entry: string }> }; routeAlone?: Array<{ entry: string }> } => {
    const out = JSON.parse(execFileSync('node', [TRIAGE, 'options', '--sheet', sheet, '--stack', STACK, '--need', needs, '--use', use, '--json'], { encoding: 'utf8' })) as { options: Array<{ letter: string; available: boolean; picks?: Array<{ need: string; entry: string }> }>; routeAlone?: Array<{ entry: string }> };
    return { a: out.options.find(o => o.letter === 'A')!, routeAlone: out.routeAlone };
  };

  it('with ComfyUI found and a fitting card: one call for all three needs prints Z-Image Turbo in ComfyUI, FLUX.2 klein 4B on stable-diffusion.cpp and the control route', () => {
    const r = picks(withComfy(), 'image,image-edit,image-control', 'personal');
    const byNeed = Object.fromEntries((r.a.picks ?? []).map(p => [p.need, p.entry]));
    for (const { need, id } of FIRST_CHOICE) expect(byNeed[need], need).toBe(id);
    expect(r.routeAlone?.map(x => x.entry)).toContain('image.a.moss-image-control.comfy');
  });

  it('with ComfyUI not found: stable-diffusion.cpp for stages 1 and 2, and no route for stage 3', () => {
    const r = picks(SHEET, 'image,image-edit,image-control', 'personal');
    const byNeed = Object.fromEntries((r.a.picks ?? []).map(p => [p.need, p.entry]));
    expect(byNeed['image']).toBe('image.a.z-image-turbo');
    expect(byNeed['image-edit']).toBe('image.a.flux2-klein-4b');
    expect(byNeed['image-control']).toBeUndefined();
    const alone = picks(SHEET, 'image-control', 'personal');
    expect(alone.a.available).toBe(false);
  });

  it('for company work stage 3 has no route even with ComfyUI found', () => {
    const r = picks(withComfy(), 'image-control', 'company');
    expect(r.a.available).toBe(false);
  });
});

describe('tier 3: provenance records of the chain pass image-check, one asset id per stage', () => {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer): number => { let x = 0xffffffff; for (const v of b) x = crcTable[(x ^ v) & 255]! ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const png = (w: number, h: number): Buffer => {
    const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
    const raw = Buffer.concat(Array.from({ length: h }, () => Buffer.alloc(1 + w * 3)));
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  };
  const record = (file: string, asset: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({
    file, asset, attempt: 1, createdAt: '2026-12-14T10:00:00Z', route: 'local', server: 'local (ComfyUI 0.48.2)', model: 'Z-Image Turbo in ComfyUI',
    modelRevision: '6fc90a3b1b653e935a0d175e260736de25b84df5', runtime: 'ComfyUI 0.48.2', prompt: 'a teapot on a table', seed: 42,
    parameters: { aspectRatio: '4:5', imageSize: '1K', width: 64, height: 80, steps: 8 }, approvedBy: 'the user: go', estimatedCostUsd: 0,
    disclosure: 'Generated locally with Z-Image Turbo; no provider mark. Platform label: label rule not checked.', inputImages: [], usedIn: [], notes: 'checked', ...over,
  });
  const check = (dir: string): { status: number | null; findings: Array<{ type: string }> } => {
    const r = spawnSync('node', [path.resolve('registry/skills/image-creation/scripts/image-check.mjs'), dir, '--json'], { encoding: 'utf8' });
    return { status: r.status, findings: (JSON.parse(r.stdout) as { findings: Array<{ type: string }> }).findings };
  };
  const write = (dir: string, file: string, asset: string, over: Record<string, unknown> = {}): void => {
    fs.writeFileSync(path.join(dir, file), png(64, 80));
    fs.writeFileSync(path.join(dir, file.replace(/\.png$/, '.provenance.json')), JSON.stringify(record(file, asset, over)));
  };

  it('accepts a generated record and a helper record (prompt none, seed 0), the sidecar named with the extension replaced', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-image-check-'));
    write(dir, 'teapot-hero-a1.png', 'teapot-hero');
    write(dir, 'teapot-cutout-a1.png', 'teapot-cutout', {
      prompt: 'none (cut-out of media/assets/teapot-hero-a1.png)', seed: 0, inputImages: ['media/assets/teapot-hero-a1.png'],
      model: 'BiRefNet v2 general (dis5k)', modelRevision: 'cdde562a53680d340ea4ce19dd645c9b4d5079ea', parameters: { aspectRatio: '4:5', imageSize: 'source size', width: 64, height: 80 },
    });
    expect(fs.existsSync(path.join(dir, 'teapot-hero-a1.provenance.json'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'teapot-hero-a1.png.provenance.json'))).toBe(false);
    const r = check(dir);
    expect(r.findings).toEqual([]);
    expect(r.status).toBe(0);
  });

  it('flags a helper record without a prompt marker or an integer seed, and counts attempts per asset id', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-image-check-'));
    write(dir, 'teapot-cutout-a1.png', 'teapot-cutout', { prompt: '', seed: null });
    expect(check(dir).findings.map(f => f.type)).toContain('incomplete');
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-image-check-'));
    for (const stage of ['hero', 'edit', 'variant', 'cutout', 'upscale']) write(dir2, `teapot-${stage}-a1.png`, `teapot-${stage}`);
    expect(check(dir2).findings).toEqual([]);
    const dir3 = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-image-check-'));
    for (const n of [1, 2, 3, 4]) write(dir3, `teapot-hero-a${n}.png`, 'teapot-hero', { attempt: n });
    expect(check(dir3).findings.map(f => f.type)).toContain('attempts');
  });
});

describe('tier 3: the runbook, the gates and the rules that must hold in the text', () => {
  it('has frontmatter in the shape of the sibling workflows', () => {
    const m = /^---\n([\s\S]*?)\n---\n/.exec(skillText());
    expect(m).not.toBeNull();
    const fm = m![1]!;
    expect(fm).toMatch(new RegExp(`^name: ${SKILL}$`, 'm'));
    expect(fm).toMatch(/^description: .*trigger phrases/m);
    expect(fm).toMatch(/Skip /);
    expect(fm).toMatch(/author: agents-universe/);
    expect(fm).toMatch(/version: "1\.0\.0"/);
    expect(fm).toMatch(/license: MIT/);
  });

  it('has the standard sections, a mermaid graph, phases 0 to 4, four or more gate rows and a rollback line', () => {
    const text = skillText();
    for (const h of ['Overview & Purpose', 'Execution Triggers', 'Input/Output Requirements', 'Step-by-Step Runbook', 'Code & Config Exemplars', 'Edge Cases & Error Recovery', 'Verification Checklist']) {
      expect(text, h).toContain(`## ${h}`);
    }
    expect(text).toContain('```mermaid');
    for (let p = 0; p <= 4; p++) expect(text).toMatch(new RegExp(`Phase ${p}:`));
    expect(text.match(/^\| Phase/gm)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(text).toMatch(/^Rollback protocol:/m);
  });

  it('asks for one go-ahead that names how many images, and holds the two-regeneration cap across stages', () => {
    const text = skillText();
    expect(text).toMatch(/go-ahead/i);
    expect(text).toMatch(/names how many|how many images/i);
    expect(text).toMatch(/two regenerations/);
    expect(text).toMatch(/across (all )?stages|every stage|all five stages/i);
  });

  it('writes a provenance file beside every saved image before it moves on, and never overwrites', () => {
    const text = skillText();
    expect(text).toMatch(/provenance/i);
    expect(text).toMatch(/before (it|the file) moves|before the next stage|before it goes to the next/i);
    expect(text).toMatch(/new file/i);
    expect(text).toMatch(/never (an )?overwrit/i);
  });

  it('installs and downloads nothing before the triage pick and its consents', () => {
    expect(skillText()).toMatch(/Nothing installs or downloads before the (triage )?pick/);
  });

  it('gives the local jobs to the creative designer and the questions to the lead (ADR 0093)', () => {
    const text = skillText() + stagesText();
    expect(text).toMatch(/creative designer\)[^\n]*runs every local job with her guarded shell/i);
    expect(text).toMatch(/Chris \(the lead\) asks the user every question word for word/);
  });

  it('shows one triage options call for every need of the job, the fetch line with --sheet and --runtime, the helpers line and the file check', () => {
    const text = skillText();
    expect(text).toMatch(/triage\.mjs" options --sheet <[^>]+> --stack [^\n]*image\.json --need <[^>]+> --use personal\|company/);
    expect(text).toMatch(/--need image,image-edit,image-control/);
    expect(text).toMatch(/fetch-stack\.mjs" --stack [^\n]*--project <[^>]+> --sheet <[^>]+> --entry <[^>]+>/);
    expect(text).toMatch(/--runtime/);
    expect(text).toMatch(/triage\.mjs" helpers [^\n]*image\.json/);
    expect(text).toMatch(/image-check\.mjs/);
    expect(text).toMatch(/once for the whole job|one question for the whole job/i);
  });

  it('asks the ComfyUI folder question in the triage words before the options, and shows the install step only after a yes', () => {
    const text = skillText();
    expect(text).toContain('Do you have ComfyUI installed on this computer? If so, which folder is it in?');
    expect(text).toMatch(/system-specs[^\n]* collect --comfyui <folder>/);
    expect(text).toMatch(/--allow-comfyui-install/);
    expect(text).toMatch(/new (System Specs )?sheet/i);
  });

  it('sends option B to the hosted route of image-creation and its go-ahead card, and the stage cards do not list B as a route', () => {
    const text = skillText();
    expect(text).toMatch(/Option B[^\n]*does not apply/);
    expect(text).toMatch(/hosted go-ahead card/);
    expect(text).toMatch(/spending ceiling/);
    for (let n = 1; n <= 5; n++) expect(card(n)).not.toMatch(/Option B:/);
    for (let n = 1; n <= 2; n++) expect(card(n)).toMatch(/Option B \(hosted\)[^\n]*not a route of this runbook/);
  });

  it('gives each stage its own asset id, so the cap is checked per stage output, and never the old "at most three attempts at this asset" line', () => {
    const text = skillText() + stagesText();
    for (const id of ['<name>-hero', '<name>-edit', '<name>-variant', '<name>-cutout', '<name>-upscale']) expect(text).toContain(id);
    expect(text).not.toMatch(/attempts at this asset are at most three/);
    expect(text).toMatch(/rollback[^\n]*(counts|count)[^\n]*asset id of the stage/i);
  });

  it('names the provenance file as image-check does (extension replaced) and the helper record markers', () => {
    const text = skillText() + stagesText();
    expect(text).toMatch(/\.png[^\n]*\.provenance\.json[^\n]*(replaced|not kept)|extension is replaced/i);
    expect(text).toContain('`prompt` to `none (');
    expect(text).toMatch(/`seed` to `0`/);
  });

  it('hands files on without defining a hand-over format and without linking a creative-peers file', () => {
    const text = skillText() + stagesText();
    expect(text).toMatch(/hand-over record of the creative-peers protocol when `audiovisual-review` carries it/);
    expect(text).toMatch(/otherwise with the paths and provenance files/);
    expect(text).not.toMatch(/\]\([^)]*creative-peers/);
  });

  it('has no cost or USD figure', () => {
    const text = skillText() + stagesText();
    expect(text).not.toMatch(/\bUSD\b|\$\s?\d|\bdollars?\b|\bper image cost\b/i);
  });

  it('links only files that exist on this branch', () => {
    const dir = path.resolve(`registry/skills/${SKILL}`);
    const files: Array<[string, string]> = [[skillText(), 'SKILL.md'], [stagesText(), 'references/stages.md']];
    for (const [text, rel] of files) {
      const base = path.dirname(path.join(dir, rel));
      for (const m of text.matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)(?:#[^)]*)?\)/g)) {
        expect(fs.existsSync(path.resolve(base, m[1]!)), `link ${m[1]} in ${rel}`).toBe(true);
      }
    }
  });
});

describe('tier 3: evals, bundle and designer wiring', () => {
  it('has about five evals, all prepared-not-run, with the four required situations', () => {
    const evals = JSON.parse(read(`registry/skills/${SKILL}/evals/evals.json`)) as { skill_name: string; status: string; evals: Array<{ prompt: string; expected_output: string; status: string }> };
    expect(evals.skill_name).toBe(SKILL);
    expect(evals.status).toBe('prepared-not-run');
    expect(evals.evals.length).toBeGreaterThanOrEqual(5);
    for (const e of evals.evals) expect(e.status).toBe('prepared-not-run');
    const all = evals.evals.map(e => `${e.prompt}\n${e.expected_output}`).join('\n');
    expect(all).toMatch(/company/i);
    expect(all).toMatch(/without ComfyUI|no ComfyUI|ComfyUI is not found/i);
    expect(all).toMatch(/third regeneration|third regenerat/i);
    expect(all).toMatch(/colour map/i);
  });

  it('is listed in the digital-agency and full bundles', () => {
    const bundles = (JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { skills?: string[] }> }).bundles;
    expect(bundles['digital-agency']!.skills).toContain(SKILL);
    expect(bundles['full']!.skills).toContain(SKILL);
  });

  it('is only in the digital-agency scope: not in the canonical designer or the marketing bundles, and in the skill tables of her host file and of the digital-agency lead', () => {
    // Scope: the digital-agency Bundle only (maintainer). The canonical designer's `skills:` and the marketing bundles stay without it.
    expect(read('registry/agents/subagent-marketing-creative-designer.md')).not.toContain(SKILL);
    const bundles = (JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { skills?: string[] }> }).bundles;
    for (const name of ['growth-marketing', 'performance-paid-acquisition']) expect(bundles[name]!.skills).not.toContain(SKILL);
    expect(read('registry/hosts/claude/agents/agency-creative-designer.md')).toMatch(new RegExp(`^\\| .*\\| \`${SKILL}\` \\|`, 'm'));
    expect(read('registry/hosts/claude/agents/orchestrator-digital-agency.md')).toMatch(new RegExp(`^\\| .*\\| \`${SKILL}\` \\|`, 'm'));
  });
});
