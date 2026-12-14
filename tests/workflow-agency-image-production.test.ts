import fs from 'node:fs';
import path from 'node:path';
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

interface StackItem { workflow?: { templates?: string[] }; id?: string; label?: string; tasks?: string[]; runtime?: string }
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
    expect(text).toMatch(/custom node/i);
    expect(text).toMatch(/12 GB/);
    expect(text).toMatch(/invents detail/);
    expect(text).toMatch(/SeedVR2[^\n]*unverified|unverified[^\n]*SeedVR2/);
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

describe('tier 3: the runbook, the gates and the rules that must hold in the text', () => {
  it('has frontmatter in the shape of the sibling workflows', () => {
    const m = /^---\n([\s\S]*?)\n---\n/.exec(skillText());
    expect(m).not.toBeNull();
    const fm = m![1]!;
    expect(fm).toMatch(new RegExp(`^name: ${SKILL}$`, 'm'));
    expect(fm).toMatch(/^description: .*trigger phrases/m);
    expect(fm).toMatch(/Skip /);
    expect(fm).toMatch(/author: agents-united/);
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

  it('keeps the shell with the lead: the creative designer runs no local job', () => {
    const text = skillText() + stagesText();
    expect(text).toMatch(/creative designer[^\n]*(no shell|holds no shell|runs no local)/i);
    expect(text).toMatch(/lead runs/i);
  });

  it('shows the triage options, fetch-stack and helpers commands with placeholders, and the file check', () => {
    const text = skillText();
    expect(text).toMatch(/triage\.mjs" options --sheet <[^>]+> --stack [^\n]*image\.json --need image/);
    expect(text).toMatch(/fetch-stack\.mjs" --stack [^\n]*--project <[^>]+> --entry <[^>]+>/);
    expect(text).toMatch(/triage\.mjs" helpers [^\n]*image\.json/);
    expect(text).toMatch(/image-check\.mjs/);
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
