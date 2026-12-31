import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import { checkSkillLayout, LAID_OUT_DIR, supportingText } from './helpers/skill-layout.ts';
import { validateRewrittenSkill } from './helpers/skill-contract.ts';
// @ts-expect-error -- a plain ES module of the contributor tooling, without type declarations.
import { scanSkillText, uncoveredHits } from '../scripts/tested-pins.mjs';

/**
 * Plan 053 PRM-1 — `generative-media-prompting`, first cut (D43 to D51). The Skill turns a model that `creative-tech-triage` picked into a
 * prompt, a mode, a size, frames and the stable-diffusion.cpp command line, and checks the parameters before a run. No model has run a
 * prompt from this Skill: nothing here claims better output. Every number on a model card sits in its `## Numbers` table with a source
 * and a read date (D50), and every card names the runtime tag it was checked against (D51).
 */

const SKILL = 'generative-media-prompting';
const SKILLS = path.resolve('registry/skills');
const DIR = path.join(SKILLS, SKILL);
const REFS = path.join(DIR, 'references');
const MODEL_INDEX = 'references/models/index.md';
const SCRIPT = path.join(DIR, 'scripts', 'check-params.mjs');
const RUNTIME_TAG = 'master-1117-0d71f96';
const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

const REFERENCES = ['ideogram-playbook.md', 'principles.md', 'expand-prompt.md', 'vocabulary.md', 'sizes.md', 'sdcpp-flags.md', 'hosted.md'];
const SOUND_MODES = ['song', 'instrumental', 'sound-effect', 'music-cover'];
const MODES = [
  't2i', 'i2i', 'inpaint-outpaint', 'edit-single', 'edit-multi-ref', 'control', 'upscale', 'transparent-rgba',
  't2v', 'i2v', 'first-last-frame', 'reference-to-video', 'video-edit-vace', 'speech-to-video', 'video-with-audio', 'multi-shot',
  ...SOUND_MODES,
];
/** The eight cards of D48, by file; the checker uses the same ids. */
const CARDS: Record<string, string> = {
  'z-image-turbo': 'Z-Image Turbo',
  'flux2-klein-4b': 'FLUX.2 klein 4B',
  'flux3-klein': 'FLUX 3 Image Klein (distilled)',
  'qwen-image': 'Qwen-Image',
  'qwen-image-edit': 'Qwen-Image-Edit',
  sdxl: 'SDXL',
  'wan22-a14b': 'Wan 2.2',
  'wan21-1-3b': 'Wan 2.1 1.3B',
  ltx25: 'LTX-2.5',
  // PRM-2 batch 1: natural-language text-to-image with a real negative prompt.
  chroma: 'Chroma',
  'ernie-image': 'ERNIE-Image',
  'longcat-image': 'LongCat-Image',
  'qwen-image-21': 'Qwen-Image 2.1',
  'qwen-image-layered': 'Qwen-Image-Layered',
  // PRM-2 batch 3: distilled single/few-step CLIP models without negative prompts.
  'sd-turbo': 'SD-Turbo',
  'sdxl-turbo': 'SDXL-Turbo',
  sdxs: 'SDXS',
  // PRM-2 batch 4: Z-Image (base), Ovis-Image, LLaDA-Image and MOSS Image.
  'z-image': 'Z-Image',
  'ovis-image': 'Ovis-Image',
  'llada-image': 'LLaDA-Image',
  'moss-image': 'MOSS Image',
  'ideogram-46': 'Ideogram 4.6 dev',
  'minimax-h3': 'MiniMax H3',
  'minimax-music-3': 'MiniMax Music 3',
  'ace-music-v1-flash': 'ACE Music V1 Flash',
  'yue2-3b': 'YuE2 3B',
  'stable-audio-3-medium': 'Stable Audio 3 Medium',
};
const COMFY_ONLY_CARDS = new Map([
  ['ideogram-46', 'ComfyUI >=0.48.0'], ['flux3-klein', 'ComfyUI >=0.48.0'], ['minimax-h3', 'ComfyUI >=0.47.0'],
  ['minimax-music-3', 'ComfyUI >=0.48.2'], ['yue2-3b', 'ComfyUI >=0.48.2'], ['stable-audio-3-medium', 'ComfyUI >=0.48.2'],
  ['ace-music-v1-flash', 'ComfyUI >=0.49.0 (lane requirement, ComfyUI-only, no stable-diffusion.cpp entry)'],
]);

function section(text: string, heading: string): string {
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start < 0) return '';
  const rest = text.slice(start + heading.length + 5);
  const next = rest.search(/\n## /);
  return next < 0 ? rest : rest.slice(0, next);
}

function check(model: string, args: string[], mode?: string) {
  const res = spawnSync(process.execPath, [SCRIPT, '--model', model, ...(mode ? ['--mode', mode] : []), '--', ...args], { encoding: 'utf8' });
  const out = res.stdout ? (JSON.parse(res.stdout) as { block: Array<{ rule: string }>; warn: Array<{ rule: string }> }) : { block: [], warn: [] };
  return { status: res.status, stderr: res.stderr, block: out.block.map(item => item.rule), warn: out.warn.map(item => item.rule) };
}

describe('generative-media-prompting: shape', () => {
  it('passes the layout gate and the rewrite contract, and is on the laid-out list', () => {
    expect(checkSkillLayout(SKILLS, SKILL)).toEqual([]);
    expect(validateRewrittenSkill(SKILL, read(path.join(DIR, 'SKILL.md')), supportingText(DIR))).toEqual([]);
    expect(fs.existsSync(path.join(LAID_OUT_DIR, SKILL))).toBe(true);
  });

  it('has the expected references, mode files and model cards', () => {
    for (const file of REFERENCES) expect(fs.existsSync(path.join(REFS, file)), file).toBe(true);
    expect(fs.readdirSync(path.join(REFS, 'modes')).sort()).toEqual(['index.md', ...MODES.map(mode => `${mode}.md`)].sort());
    expect(fs.readdirSync(path.join(REFS, 'models')).sort()).toEqual(['index.md', ...Object.keys(CARDS).map(card => `${card}.md`)].sort());
  });

  it('routes from SKILL.md to the model index, modes, triage Skill and hosted recipes', () => {
    const skill = read(path.join(DIR, 'SKILL.md'));
    for (const file of REFERENCES) expect(skill, file).toContain(`references/${file}`);
    expect(skill).toContain('references/modes/index.md');
    const modesListed = [...read(path.join(REFS, 'modes', 'index.md')).matchAll(/\]\(([^)]+)\)/g)].map(link => link[1]);
    expect(modesListed.sort()).toEqual(MODES.map(mode => `${mode}.md`).sort());
    expect(skill).toContain(MODEL_INDEX);
    expect(skill).toMatch(/^1\. \*\*Card\.\*\* .*references\/models\/index\.md/m);
    const listed = [...read(path.join(DIR, MODEL_INDEX)).matchAll(/\]\(([^)]+)\)/g)].map(link => link[1]);
    const cards = fs.readdirSync(path.join(REFS, 'models')).filter(file => file !== 'index.md');
    expect(listed.sort()).toEqual(cards.sort());
    expect(skill).toContain('scripts/check-params.mjs');
    expect(skill).toContain('creative-tech-triage');
    const hosted = read(path.join(REFS, 'hosted.md'));
    expect(hosted).toContain('image-generation');
  });

  it.each(SOUND_MODES)('%s states the lyrics and artist rules', mode => {
    const guidance = read(path.join(REFS, 'modes', `${mode}.md`));
    expect(guidance).toMatch(/lyrics must be the user's own or written fresh by the agent/i);
    expect(guidance).toMatch(/never use the lyrics of an existing song/i);
    expect(guidance).toMatch(/never use "in the style of" a named living artist in an example/i);
  });

  it('requires a user-owned or public-domain input recording for a music cover', () => {
    const cover = read(path.join(REFS, 'modes', 'music-cover.md'));
    expect(cover).toMatch(/the input recording must be the user's own or in the public domain/i);
  });

  it('shows the expanded prompt and lyrics before every song run in step 5', () => {
    const skill = read(path.join(DIR, 'SKILL.md'));
    const show = /^5\. \*\*Show\.\*\* (.+)$/m.exec(skill)?.[1] ?? '';
    expect(show).toMatch(/show the expanded prompt and (?:the )?lyrics before every song run/i);
  });

  it('states the showing rule of D44 and the language rule of D47 in the router', () => {
    const skill = read(path.join(DIR, 'SKILL.md'));
    expect(skill).toMatch(/before every video run/i);
    expect(skill).toMatch(/more than four/i);
    expect(skill).toMatch(/as written/i);
    expect(skill).toMatch(/English/);
  });

  it('routes ComfyUI-only cards through the pinned template rather than the stable-diffusion.cpp checker', () => {
    const skill = read(path.join(DIR, 'SKILL.md'));
    const assembly = /^6\. \*\*Assemble and check\.\*\* (.+)$/m.exec(skill)?.[1] ?? '';
    expect(assembly).toMatch(/Runtime:.*ComfyUI only has no flags or checker/i);
    expect(assembly).toMatch(/keep the pinned template's sampler, scheduler, steps and guidance/i);
    expect(assembly).toMatch(/put the prompt and size into its nodes/i);
    expect(assembly).toMatch(/record the template path, revision and each changed widget value/i);
    expect(skill).toMatch(/the checked command line or the ComfyUI template record in the project record/i);
  });

  // Plan 053 ComfyUI lane follow-up (2026-12-12): workflows are kept as pinned links, never copied into the repository, so the
  // runbook checks the template's bytes against the stack entry's SHA-256 before using it.
  it('checks the ComfyUI template against the pinned SHA-256 before use', () => {
    const skill = read(path.join(DIR, 'SKILL.md'));
    const assembly = /^6\. \*\*Assemble and check\.\*\* (.+)$/m.exec(skill)?.[1] ?? '';
    expect(assembly).toMatch(/pinned link/i);
    expect(assembly).toMatch(/`workflow\.sha256`/);
    expect(assembly).toMatch(/a mismatch stops the run/i);
    expect(assembly).toMatch(/ComfyUI's own template list .* only if its SHA-256 matches/i);
    expect(skill).toMatch(/- \[ \] .*template's SHA-256 matched/i);
  });

  it('ships no second-hand or unchecked source in any file (D50, PRM-1 review): no "via web search", "not re-read", "not re-checked" or fb226da', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(abs);
        else if (/\.(md|mjs|json)$/.test(entry.name)) files.push(abs);
      }
    };
    walk(DIR);
    for (const file of files) expect(read(file), path.relative(DIR, file)).not.toMatch(/via web search|not re-read|not re-checked|fb226da|research thread|read 2026-11-29/i);
  });

  it('cites, outside the model cards, only the pinned runtime, its recipe copies, or a maker source a card already reads first-hand', () => {
    const cardUrls = new Set<string>();
    for (const card of Object.keys(CARDS)) {
      for (const match of read(path.join(REFS, 'models', `${card}.md`)).matchAll(/https:\/\/[^\s,)]+/g)) cardUrls.add(match[0]);
    }
    const pinned = /^https:\/\/(raw\.githubusercontent\.com|github\.com)\/leejet\/stable-diffusion\.cpp\/(blob\/|tree\/)?0d71f963af9c94941f4a67e8ea145935651dd756\//;
    const others = [path.join(DIR, MODEL_INDEX), ...REFERENCES.map(file => path.join(REFS, file)), ...MODES.map(mode => path.join(REFS, 'modes', `${mode}.md`))];
    for (const file of others) {
      for (const match of read(file).matchAll(/https:\/\/[^\s,)]+/g)) {
        const url = match[0];
        expect(pinned.test(url) || cardUrls.has(url), `${path.relative(DIR, file)} cites ${url}`).toBe(true);
      }
    }
  });

  it('carries no version pin that tested-pins would read as unlisted', () => {
    const hits = (uncoveredHits(JSON.parse(read(path.resolve('registry/tested-pins.json'))), scanSkillText(path.resolve('.'))) as Array<{ path: string }>)
      .filter(hit => hit.path.replace(/\\/g, '/').includes(`skills/${SKILL}/`));
    expect(hits).toEqual([]);
  });
});

describe.each(Object.entries(CARDS))('model card %s', (card, title) => {
  const text = (): string => read(path.join(REFS, 'models', `${card}.md`));

  it('names its model, the modes and the runtime tag it was checked against (D51)', () => {
    expect(text()).toContain(title);
    expect(text()).toMatch(/^Modes: /m);
    const comfyRuntime = COMFY_ONLY_CARDS.get(card);
    if (comfyRuntime) expect(text()).toContain(`Runtime: ${comfyRuntime}`);
    else expect(text()).toContain(`stable-diffusion.cpp ${RUNTIME_TAG}`);
  });

  it('keeps every number in its Numbers table, each row with a source that the Sources list defines with a read date (D50)', () => {
    const numbers = section(text(), 'Numbers');
    const sources = section(text(), 'Sources');
    const rows = numbers.split('\n').filter(line => /^\|/.test(line) && !/^\|\s*-/.test(line)).slice(1);
    expect(rows.length).toBeGreaterThan(0);
    const defined = new Map([...sources.matchAll(/^- \[(S\d+)\] (.+)$/gm)].map(match => [match[1], match[2]]));
    for (const [id, line] of defined) expect(line, id).toMatch(/read 2026-\d\d-\d\d/);
    // PRM-2 review: every web source names its commit or sha (or is the pinned runtime), and the card says what it left out.
    for (const [id, line] of defined) {
      const url = /https:\/\/\S+/.exec(line)?.[0];
      expect(url, `${id} names no URL`).toBeDefined();
      if (url) expect(/[0-9a-f]{40}/.test(url) || /^https:\/\/(arxiv\.org|docs\.)/.test(url), `${id}: ${url} names no commit or sha`).toBe(true);
    }
    expect(sources, 'a "- Left out:" line').toMatch(/^- Left out: /m);
    // D50: every source was read first-hand by this work; no second-hand or unchecked source ships (PRM-1 review).
    expect(sources).not.toMatch(/via web search|not re-read|not re-checked|fb226da/i);
    expect(text()).not.toMatch(/not re-checked at master-1117-0d71f96/);
    for (const row of rows) {
      const tags = [...row.matchAll(/\[(S\d+)\]/g)].map(match => match[1]);
      expect(tags.length, row).toBeGreaterThan(0);
      for (const tag of tags) expect(defined.has(tag), `${row} cites ${tag}`).toBe(true);
    }
    // Outside the Numbers table, a card states no size, step, cfg, frame, fps or prompt-weight number of its own.
    const rest = text().replace(numbers, '').replace(sources, '');
    expect(rest).not.toMatch(/\b\d{3,4}\s*[x×]\s*\d{3,4}\b|\b\d+\s*(steps|fps|frames)\b|cfg(-scale)?\s*[= ]\s*\d/i);
    // Codex review of batch 4: a prompt weight such as (phrase:1.2) is a number too. Checked on the batch 4 cards; earlier cards predate the rule.
    if (['z-image', 'ovis-image', 'llada-image', 'moss-image', 'ideogram-46'].includes(card)) expect(rest).not.toMatch(/\(\w[^()]*:\d+\.\d+\)/);
  });
});

describe('sound card licences and lyrics', () => {
  function checkLyrics(card: string): void {
    const prompt = section(card, 'Prompt');
    expect(prompt).toMatch(/user's own lyrics or lyrics written fresh by the agent/i);
    expect(prompt).toMatch(/never use the lyrics of an existing song/i);
  }

  it('gives MiniMax commercial terms, public disclosure and the lyrics rule', () => {
    const card = read(path.join(REFS, 'models', 'minimax-music-3.md'));
    expect(card).toContain('MiniMax-Music3 Community License');
    expect(card).toMatch(/display `MiniMax-Music3` prominently in the interface of a commercial product or service/i);
    expect(card).toMatch(/prior written permission.*annual revenue.*affiliates.*exceeds US\$20 million/i);
    expect(card).toMatch(/third parties.*generat.*safeguards/i);
    expect(card).toMatch(/tell the user.*public.*machine-generated.*Exhibit A item 11/i);
    checkLyrics(card);
  });

  it('gives ACE commercial terms, service licensing, attribution and the lyrics rule', () => {
    const card = read(path.join(REFS, 'models', 'ace-music-v1-flash.md'));
    expect(card).toContain('ACE Music v1 Flash Community License Agreement');
    expect(card).toMatch(/commercial use is allowed.*§4\.1/i);
    expect(card).toMatch(/revenue.*affiliates.*exceeds US\$500,000.*notify.*in writing within 30 days/i);
    expect(card).toMatch(/after 90 days.*separate written licence.*§4\.2/i);
    expect(card).toMatch(/main purpose.*generating music.*for others.*separate written licence.*regardless of revenue.*§4\.3/i);
    expect(card).toMatch(/outside your company.*display \[ACE Music\]\(https:\/\/acemusic\.ai\).*§3/i);
    checkLyrics(card);
  });

  it('ties ACE to its stack entry and to ACE-Step 1.5 Turbo, and drops the unreleased-ComfyUI wording', () => {
    const card = read(path.join(REFS, 'models', 'ace-music-v1-flash.md'));
    expect(card).toMatch(/^Stack entry: `sound\.a\.ace-music-v1-flash\.comfy`/m);
    expect(card).not.toMatch(/none yet|no stack entry yet|#18379 \(none/i);
    expect(card).toMatch(/Pilot \(2026-12-12, /);
    expect(card).toMatch(/ACE-Step 1\.5 Turbo/);
  });

  it('limits YuE2 and its cover helper to personal use and checks the recording and lyrics', () => {
    const card = read(path.join(REFS, 'models', 'yue2-3b.md'));
    const opening = card.split('\n').find(line => line.trim() && !line.startsWith('#'));
    expect(opening).toMatch(/personal use only.*refuse company projects/i);
    expect(opening).toMatch(/YuE2.*SheetSage2.*CC-BY-NC-4\.0/i);
    expect(section(card, 'Modes and phrasing')).toMatch(/input recording must be the user's own or in the public domain/i);
    checkLyrics(card);
  });
});

// Codex review of PRM-2: each recipe value a card quotes is the value in that recipe's pinned copy, row by row,
// so swapping the base and Turbo numbers, or citing the wrong recipe, fails.
describe('PRM-2 cards quote the pinned recipe values on the right row', () => {
  const RECIPES = path.resolve('tests/fixtures/sdcpp-recipes', RUNTIME_TAG);
  const BATCH3 = new Set(['sd-turbo', 'sdxl-turbo', 'sdxs']);
  const BATCH4 = new Set(['z-image', 'ovis-image', 'llada-image', 'moss-image']);
  const ROWS: Array<[card: string, row: string, recipe: string, key: 'steps' | 'cfg_scale' | 'sampling_method' | 'scheduler' | 'flow_shift' | 'size_multiple' | 'size' | 'custom_sigmas']> = [
    ['chroma', 'Steps', 'chroma', 'steps'],
    ['chroma', 'CFG scale', 'chroma', 'cfg_scale'],
    ['ernie-image', 'Steps, base ERNIE-Image', 'ernie-image', 'steps'],
    ['ernie-image', 'Steps, ERNIE-Image-Turbo', 'ernie-image-turbo', 'steps'],
    ['ernie-image', 'CFG scale, base ERNIE-Image', 'ernie-image', 'cfg_scale'],
    ['ernie-image', 'CFG scale, ERNIE-Image-Turbo', 'ernie-image-turbo', 'cfg_scale'],
    ['longcat-image', 'Steps', 'longcat-image', 'steps'],
    ['longcat-image', 'CFG scale', 'longcat-image', 'cfg_scale'],
    ['wan22-a14b', 'TI2V-5B steps, guidance, shift', 'wan22-ti2v-5b', 'steps'],
    ['wan22-a14b', 'TI2V-5B steps, guidance, shift', 'wan22-ti2v-5b', 'cfg_scale'],
    ['qwen-image-21', 'Steps, base', 'qwen-image-21', 'steps'],
    ['qwen-image-21', 'Steps, Turbo', 'qwen-image-21-turbo', 'steps'],
    ['qwen-image-21', 'CFG scale, base', 'qwen-image-21', 'cfg_scale'],
    ['qwen-image-21', 'CFG scale, Turbo', 'qwen-image-21-turbo', 'cfg_scale'],
    ['qwen-image-21', 'Sampler, base and Turbo', 'qwen-image-21', 'sampling_method'],
    ['qwen-image-21', 'Sampler, base and Turbo', 'qwen-image-21-turbo', 'sampling_method'],
    ['qwen-image-21', 'Size multiple, base and Turbo', 'qwen-image-21', 'size_multiple'],
    ['qwen-image-21', 'Size multiple, base and Turbo', 'qwen-image-21-turbo', 'size_multiple'],
    ['qwen-image-21', 'Default size, base and Turbo', 'qwen-image-21', 'size'],
    ['qwen-image-21', 'Default size, base and Turbo', 'qwen-image-21-turbo', 'size'],
    ['qwen-image-21', 'Turbo sigma preset', 'qwen-image-21-turbo', 'custom_sigmas'],
    ['qwen-image-layered', 'Steps', 'qwen-image-layered', 'steps'],
    ['qwen-image-layered', 'CFG scale', 'qwen-image-layered', 'cfg_scale'],
    ['qwen-image-layered', 'Sampler', 'qwen-image-layered', 'sampling_method'],
    ['qwen-image-layered', 'Flow shift', 'qwen-image-layered', 'flow_shift'],
    ['qwen-image-layered', 'Width and height', 'qwen-image-layered', 'size'],
    ['sd-turbo', 'Steps', 'sd-turbo', 'steps'],
    ['sd-turbo', 'CFG scale', 'sd-turbo', 'cfg_scale'],
    ['sd-turbo', 'Sampler', 'sd-turbo', 'sampling_method'],
    ['sd-turbo', 'Sampler', 'sd-turbo', 'scheduler'],
    ['sd-turbo', 'Size multiple', 'sd-turbo', 'size_multiple'],
    ['sd-turbo', 'Default size in recipe', 'sd-turbo', 'size'],
    ['sdxl-turbo', 'Steps', 'sdxl-turbo', 'steps'],
    ['sdxl-turbo', 'CFG scale', 'sdxl-turbo', 'cfg_scale'],
    ['sdxl-turbo', 'Size multiple', 'sdxl-turbo', 'size_multiple'],
    ['sdxl-turbo', 'Default size in recipe', 'sdxl-turbo', 'size'],
    ['sdxs', 'Steps', 'sdxs', 'steps'],
    ['sdxs', 'CFG scale', 'sdxs', 'cfg_scale'],
    ['sdxs', 'Size multiple', 'sdxs', 'size_multiple'],
    ['sdxs', 'Default size in recipe', 'sdxs', 'size'],
    ['z-image', 'Steps', 'z-image', 'steps'],
    ['z-image', 'CFG scale', 'z-image', 'cfg_scale'],
    ['z-image', 'Sampler', 'z-image', 'sampling_method'],
    ['z-image', 'Default size in recipe', 'z-image', 'size'],
    ['ovis-image', 'Steps', 'ovis-image', 'steps'],
    ['ovis-image', 'CFG scale', 'ovis-image', 'cfg_scale'],
    ['ovis-image', 'Sampler', 'ovis-image', 'sampling_method'],
    ['ovis-image', 'Default size in recipe', 'ovis-image', 'size'],
    ['llada-image', 'Steps, base', 'llada-image', 'steps'],
    ['llada-image', 'Steps, Turbo', 'llada-image-turbo', 'steps'],
    ['llada-image', 'CFG scale, base', 'llada-image', 'cfg_scale'],
    ['llada-image', 'CFG scale, Turbo', 'llada-image-turbo', 'cfg_scale'],
    ['llada-image', 'Sampler and scheduler', 'llada-image', 'sampling_method'],
    ['llada-image', 'Sampler and scheduler', 'llada-image', 'scheduler'],
    ['llada-image', 'Sampler and scheduler', 'llada-image-turbo', 'sampling_method'],
    ['llada-image', 'Size multiple', 'llada-image', 'size_multiple'],
    ['llada-image', 'Size multiple', 'llada-image-turbo', 'size_multiple'],
    ['llada-image', 'Default size in recipe', 'llada-image', 'size'],
    ['llada-image', 'Default size in recipe', 'llada-image-turbo', 'size'],
    ['moss-image', 'Steps', 'moss-image-base', 'steps'],
    ['moss-image', 'Steps', 'moss-image-sft', 'steps'],
    ['moss-image', 'CFG scale', 'moss-image-base', 'cfg_scale'],
    ['moss-image', 'CFG scale', 'moss-image-sft', 'cfg_scale'],
    ['moss-image', 'Sampler', 'moss-image-base', 'sampling_method'],
    ['moss-image', 'Sampler', 'moss-image-sft', 'sampling_method'],
    ['moss-image', 'Flow shift', 'moss-image-base', 'flow_shift'],
    ['moss-image', 'Flow shift', 'moss-image-sft', 'flow_shift'],
    ['moss-image', 'Size multiple', 'moss-image-base', 'size_multiple'],
    ['moss-image', 'Size multiple', 'moss-image-sft', 'size_multiple'],
    ['moss-image', 'Default size in recipe', 'moss-image-base', 'size'],
    ['moss-image', 'Default size in recipe', 'moss-image-sft', 'size'],
  ];
  it('the Wan 2.2 card, the VID-1 promptGuide target, has a TI2V-5B section that names its checker id', () => {
    const card = read(path.join(REFS, 'models', 'wan22-a14b.md'));
    const ti2v = section(card, 'TI2V-5B');
    expect(ti2v).toContain('--model wan22-ti2v-5b');
    expect(ti2v).toMatch(/never `--high-noise-diffusion-model`/);
    expect(card).not.toMatch(/does not check TI2V-5B/);
  });
  // Codex review of TI2V-5B: each TI2V row quotes its labelled recipe value and cites the recipe's source tag; shift, sizes, frame rule and fps too.
  describe('the TI2V-5B rows match the pinned wan22-ti2v-5b.json, labelled and with the source tag', () => {
    type Ti2vRecipe = { size_multiple: number; defaults: Record<string, number>; video_constraints: { frame_step: number; frame_offset: number } };
    const recipe = JSON.parse(fs.readFileSync(path.join(RECIPES, 'wan22-ti2v-5b.json'), 'utf8')) as Ti2vRecipe;
    const rowCells = (label: string): { value: string; sources: string } => {
      const numbers = section(read(path.join(REFS, 'models', 'wan22-a14b.md')), 'Numbers');
      const row = numbers.split(String.fromCharCode(10)).find(line => line.startsWith(`| ${label} |`));
      expect(row, `a "${label}" row`).toBeDefined();
      const cells = row!.split('|').map(cell => cell.trim());
      return { value: cells[2]!, sources: cells[3]! };
    };
    const d = recipe.defaults;
    it('steps, guidance, shift and frames carry their labels and [S13]', () => {
      const { value, sources } = rowCells('TI2V-5B steps, guidance, shift');
      for (const [key, num] of [['steps', d.steps], ['cfg_scale', d.cfg_scale], ['flow_shift', d.flow_shift], ['video_frames', d.video_frames]] as const) {
        expect(value, key).toContain(`\`${key}: ${num}\``);
      }
      expect(value).toContain('`wan22-ti2v-5b.json`');
      expect(sources).toContain('[S13]');
    });
    it('both sizes, the default size and the multiple are the recipe and maker values, with [S13]', () => {
      const { value, sources } = rowCells('Native sizes (TI2V-5B)');
      expect(value).toContain(`\`${d.width}x${d.height}\``);
      expect(value).toContain(`\`${d.height}x${d.width}\``);
      expect(value).toContain(`\`size_multiple: ${recipe.size_multiple}\``);
      expect(sources).toContain('[S13]');
    });
    it('the frame rule and the frame/fps row match the recipe frame step and offset and the maker 24 fps, citing [S13] and [S9]', () => {
      const { value, sources } = rowCells('TI2V-5B frames and fps');
      expect(value).toContain(`\`frame_step: ${recipe.video_constraints.frame_step}\``);
      expect(value).toContain(`\`frame_offset: ${recipe.video_constraints.frame_offset}\``);
      expect(value).toContain('`24` fps');
      expect(sources).toContain('[S13]');
      expect(sources).toContain('[S9]');
      const frameRule = rowCells('Frame rule (A14B / TI2V-5B)');
      expect(frameRule.value).toMatch(/about `5` s on TI2V-5B/);
      expect(frameRule.sources).toContain('[S13]');
    });
    it('labels the generic required-flags row as A14B and points to the TI2V-5B section', () => {
      expect(rowCells('Required model flags (A14B; TI2V-5B: see its section)').value).toContain('`--high-noise-diffusion-model');
    });
  });

  describe('MOSS Image Numbers rows state the maker and ComfyUI template values in their own clauses', () => {
    const rowCells = (label: string): { clauses: string[]; sources: string } => {
      const numbers = section(read(path.join(REFS, 'models', 'moss-image.md')), 'Numbers');
      const row = numbers.split('\n').find(line => line.startsWith(`| ${label} |`));
      expect(row, `a "${label}" row`).toBeDefined();
      const cells = row!.split('|').map(cell => cell.trim());
      return {
        clauses: cells[2]!.split(';').map(part => part.trim()),
        sources: cells[3]!,
      };
    };

    it('Steps row states maker default 50 and ComfyUI template 25 steps in their own clauses', () => {
      const { clauses, sources } = rowCells('Steps');
      expect(clauses).toContain('maker default `50` and "Best results are achieved with >= 50 steps" (`num_inference_steps=50` in Diffusers examples)');
      expect(clauses).toContain('ComfyUI templates run `25` steps');
      expect(sources).toContain('[S6]');
      expect(sources).toContain('[S7]');
    });

    it('CFG scale row states maker default 3 and ComfyUI template CFG 2.5 in their own clauses', () => {
      const { clauses, sources } = rowCells('CFG scale');
      expect(clauses).toContain('maker default `3` (`3.0`), recommended range `3.0` to `6.0` (raise for short prompts)');
      expect(clauses).toContain('ComfyUI templates use CFG `2.5`');
      expect(sources).toContain('[S6]');
      expect(sources).toContain('[S7]');
    });

    it('Sampler row states maker Euler and ComfyUI template er_sde in their own clauses', () => {
      const { clauses, sources } = rowCells('Sampler');
      expect(clauses).toContain('maker recommends Flow-matching `Euler`');
      expect(clauses).toContain('ComfyUI templates use `er_sde` with `simple` scheduler');
      expect(sources).toContain('[S6]');
      expect(sources).toContain('[S7]');
    });
  });

  it.each(ROWS)('%s row "%s" quotes %s.json %s', (card, label, recipe, key) => {
    const pinned = JSON.parse(fs.readFileSync(path.join(RECIPES, `${recipe}.json`), 'utf8')) as {
      size_multiple?: number;
      defaults: { width?: number; height?: number } & Record<string, number | string | number[] | undefined>;
    };
    const defaults = pinned.defaults;
    const values = {
      ...defaults,
      size: defaults.width === undefined || defaults.height === undefined ? undefined : `${defaults.width}x${defaults.height}`,
      size_multiple: pinned.size_multiple,
      flow_shift: typeof defaults.flow_shift === 'number' ? defaults.flow_shift.toFixed(1) : undefined,
      custom_sigmas: Array.isArray(defaults.custom_sigmas)
        ? defaults.custom_sigmas.map(sigma => Number.isInteger(sigma) ? sigma.toFixed(1) : String(sigma)).join(',')
        : undefined,
    };
    const value = (values as Record<string, unknown>)[key];
    expect(value, `${recipe}.json ${key}`).toBeDefined();
    const numbers = section(read(path.join(REFS, 'models', `${card}.md`)), 'Numbers');
    const row = numbers.split('\n').find(line => line.startsWith(`| ${label} |`));
    expect(row, `${card} has a "${label}" row`).toBeDefined();
    if (card.startsWith('qwen-image-')) {
      const valueCell = row!.split('|')[2]!;
      const sources = section(read(path.join(REFS, 'models', `${card}.md`)), 'Sources');
      const recipeSource = sources.split('\n').find(line => line.includes(`/${recipe}.json (copied from `));
      expect(recipeSource).toBeDefined();
      // The recipe's source tag sits in this row's own Source cell, and the value, the recipe file and the recipe wording sit in one sentence of the Value cell.
      const sourceCell = row!.split('|')[3]!;
      expect(sourceCell).toContain(recipeSource!.split(' ')[1]);
      const sentence = valueCell.split(/\. /).find(part => part.includes(`\`${String(value)}\``));
      expect(sentence, `${card} "${label}" has the value in a sentence`).toBeDefined();
      expect(sentence).toContain(`\`${recipe}.json\``);
      expect(sentence).toContain(key === 'size_multiple' ? 'recipe constraint' : 'recipe default');
    } else {
      const file = `${recipe}.json`.replace(/[.-]/g, ch => `\\${ch}`);
      expect(row).toMatch(new RegExp('`(?:' + key + ': )?' + String(value) + '`[^;|]*?`' + file + '`'));
      if (BATCH3.has(card) || BATCH4.has(card)) {
        // Codex review of batch 3: the recipe's own source tag is in this row's Source cell, and the value carries its recipe role.
        const sources = section(read(path.join(REFS, 'models', `${card}.md`)), 'Sources');
        const recipeTag = /^- (\[S\d+\]) /.exec(sources.split('\n').find(line => line.includes(`/${recipe}.json (copied from `)) ?? '')?.[1];
        expect(recipeTag, `${card} lists ${recipe}.json as a source`).toBeDefined();
        expect(row!.split('|')[3]!, `${card} "${label}" cites the recipe`).toContain(recipeTag!);
        const role = key === 'size_multiple' ? 'recipe constraint' : 'recipe default';
        expect(row).toMatch(new RegExp('`' + String(value) + '` \\([^)]*`' + file + '`, ' + role + '[;)]'));
      }
    }
  });
});

// The "Stack entry" line of each card names, by id, exactly the creative-tech-triage stack entries whose promptGuide is that card.
describe('card Stack entry lines match the creative-tech-triage stacks', () => {
  const STACKS = path.resolve('registry/skills/creative-tech-triage/references/stacks');
  const entries = ['image.json', 'video.json', 'sound.json'].flatMap(file =>
    (JSON.parse(fs.readFileSync(path.join(STACKS, file), 'utf8')) as { entries: Array<{ id: string; promptGuide?: string }> }).entries);
  it.each(Object.keys(CARDS))('card %s names the stack entries that point at it', card => {
    const line = /^Stack entry: (.*)$/m.exec(read(path.join(REFS, 'models', `${card}.md`)))?.[1];
    expect(line, `${card} has a Stack entry line`).toBeDefined();
    const expected = entries.filter(entry => entry.promptGuide === `${SKILL}/references/models/${card}.md`).map(entry => entry.id).sort();
    const named = [...line!.matchAll(/`((?:image|video|sound)\.[a-z]\.[^`]+)`/g)].map(match => match[1]).sort();
    expect(named).toEqual(expected);
    if (expected.length === 0) expect(line).toMatch(/^no stack entry yet/);
    else expect(line).not.toMatch(/no stack entry/);
  });
});

describe('scripts/check-params.mjs (D49)', () => {
  it('passes a correct Z-Image Turbo command line built from the pinned stack entry', () => {
    const r = check('z-image-turbo', ['-p', 'a red fox in fresh snow', '-W', '1024', '-H', '1024', '--steps', '8', '--cfg-scale', '1']);
    expect(r.status).toBe(0);
    expect(r.block).toEqual([]);
  });

  it('warns, and does not block, on a negative prompt sent to a model that ignores it', () => {
    const r = check('z-image-turbo', ['-p', 'a street at dawn', '-n', 'cars, people', '-W', '1024', '-H', '1024', '--cfg-scale', '1']);
    expect(r.status).toBe(0);
    expect(r.warn).toContain('negative-ignored');
  });

  it('blocks a size that is not a multiple the model needs (1920x1080 on FLUX.2 klein)', () => {
    const r = check('flux2-klein-4b', ['-p', 'a product shot', '-W', '1920', '-H', '1080']);
    expect(r.status).toBe(1);
    expect(r.block).toContain('size-multiple');
  });

  it('blocks a Wan frame count that is not 4n+1 and warns on a missing frame count', () => {
    const base = ['-M', 'vid_gen', '-p', 'waves roll onto a beach', '-W', '832', '-H', '480', '--fps', '16'];
    expect(check('wan21-1-3b', [...base, '--video-frames', '80']).block).toContain('frames-rule');
    expect(check('wan21-1-3b', [...base, '--video-frames', '81']).block).toEqual([]);
    const missing = check('wan21-1-3b', base);
    expect(missing.status).toBe(0);
    expect(missing.block).toEqual([]);
    expect(missing.warn).toContain('frames-missing');
  });

  it('blocks an LTX frame count that is not 8n+1', () => {
    const base = ['-M', 'vid_gen', '-p', 'a cyclist rides through rain', '-W', '1280', '-H', '704', '--fps', '24'];
    expect(check('ltx25', [...base, '--video-frames', '120']).block).toContain('frames-rule');
    expect(check('ltx25', [...base, '--video-frames', '121']).block).not.toContain('frames-rule');
  });

  it('blocks swapped Wan 2.2 high-noise and low-noise files, and a missing high-noise file', () => {
    const base = ['-M', 'vid_gen', '-p', 'a kite over a field', '-W', '832', '-H', '480', '--video-frames', '81', '--fps', '16'];
    const right = ['--diffusion-model', 'wan2.2_t2v_low_noise_14B_Q4_K_M.gguf', '--high-noise-diffusion-model', 'wan2.2_t2v_high_noise_14B_Q4_K_M.gguf'];
    const swapped = ['--diffusion-model', 'wan2.2_t2v_high_noise_14B_Q4_K_M.gguf', '--high-noise-diffusion-model', 'wan2.2_t2v_low_noise_14B_Q4_K_M.gguf'];
    expect(check('wan22-a14b', [...base, ...right]).block).toEqual([]);
    expect(check('wan22-a14b', [...base, ...swapped]).block).toContain('wan-files-swapped');
    expect(check('wan22-a14b', [...base, '--diffusion-model', 'wan2.2_t2v_low_noise_14B_Q4_K_M.gguf']).block).toContain('wan-pair-missing');
  });

  it('blocks Qwen-Image-Edit without its required model argument', () => {
    const base = ['-p', 'Replace the red cup with a blue mug', '-r', 'in.png', '-W', '1024', '-H', '1024'];
    expect(check('qwen-image-edit', base, 'edit-single').block).toContain('required-flag');
    expect(check('qwen-image-edit', [...base, '--model-args', 'qwen_image_zero_cond_t=true'], 'edit-single').block).not.toContain('required-flag');
  });

  it('blocks a video model run without vid_gen, and image-to-video without its first frame', () => {
    expect(check('wan21-1-3b', ['-p', 'x moves', '-W', '832', '-H', '480', '--video-frames', '81', '--fps', '16']).block).toContain('video-mode-missing');
    expect(check('wan22-a14b', ['-M', 'vid_gen', '-p', 'she turns her head', '-W', '832', '-H', '480', '--video-frames', '81', '--fps', '16',
      '--diffusion-model', 'low_noise.gguf', '--high-noise-diffusion-model', 'high_noise.gguf'], 'i2v').block).toContain('input-image-missing');
  });

  it('refuses an unknown model or no arguments with exit 2', () => {
    expect(check('no-such-model', ['-p', 'x']).status).toBe(2);
    expect(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }).status).toBe(2);
  });

  it('runs nothing: no child process, no network, no file write in the script text', () => {
    const src = read(SCRIPT);
    // No process.exit after a write: output still queued on a slow pipe would be cut off. The script sets process.exitCode.
    expect(src).not.toMatch(/process\.exit\(/);
    expect(src).not.toMatch(/child_process|fetch\(|https?:\/\/[^\s'"`]*\.(gguf|safetensors)|writeFileSync|appendFileSync/);
  });
});

describe('evals (layout gate: at most five) cover every silent failure the research names and the showing rule of D44', () => {
  const evals = (): Array<{ prompt: string; expected_output: string }> => (JSON.parse(read(path.join(DIR, 'evals', 'evals.json'))) as { evals: Array<{ prompt: string; expected_output: string }> }).evals;
  const all = (): string => evals().map(item => `${item.prompt}\n${item.expected_output}`).join('\n');

  it.each([
    ['a negative prompt sent to a model that ignores it', /negative/i],
    ['a wrong Wan frame count', /Wan[\s\S]*4n\+1|4n\+1[\s\S]*Wan/],
    ['a wrong LTX frame count', /LTX[\s\S]*8n\+1|8n\+1[\s\S]*LTX/],
    ['Qwen-Image-Edit without its required flag', /qwen_image_zero_cond_t/],
    ['an image-to-video prompt that describes the picture again', /image-to-video[\s\S]*(only what moves|motion only|describes the picture)/i],
    ['swapped Wan files', /high-noise[\s\S]*low-noise|low-noise[\s\S]*high-noise/i],
    ['an unsupported size', /1920\s*x\s*1080|1920x1080/],
    ['the showing rule of D44', /show[\s\S]*expanded prompt/i],
  ])('covers %s', (_name, pattern) => {
    expect(all()).toMatch(pattern);
  });

  it('stays within the gate: five evals at most', () => {
    expect(evals().length).toBeLessThanOrEqual(5);
  });
});

describe('wiring', () => {
  it('ships in digital-agency, full and the marketing media add-on only (ADR 0109)', () => {
    const bundles = (JSON.parse(read(path.resolve('registry/bundles.json'))) as { bundles: Record<string, { skills?: string[] }> }).bundles;
    const holders = Object.entries(bundles).filter(([, bundle]) => bundle.skills?.includes(SKILL)).map(([name]) => name).sort();
    expect(holders).toEqual(['digital-agency', 'full', 'marketing-media-production']);
  });

  it('gives the image stack entries of option A a promptGuide that names an existing card', () => {
    const stack = JSON.parse(read(path.join(SKILLS, 'creative-tech-triage', 'references', 'stacks', 'image.json'))) as { entries: Array<{ id: string; option: string; promptGuide?: string }> };
    const local = stack.entries.filter(entry => entry.option === 'A');
    expect(local.length).toBeGreaterThan(0);
    for (const entry of local) {
      expect(entry.promptGuide, entry.id).toMatch(/^generative-media-prompting\/references\/models\/[a-z0-9-]+\.md$/);
      expect(fs.existsSync(path.join(SKILLS, entry.promptGuide!)), entry.promptGuide).toBe(true);
    }
  });

  it('has an in-house provenance record', () => {
    const records = (JSON.parse(read(path.resolve('host-library/_upstream/skills.json'))) as { skills: Record<string, { provenance?: string }> }).skills;
    expect(records[SKILL]?.provenance).toBe('in-house');
  });

  it('declares the frontmatter and sound routing the router needs', () => {
    const meta = YAML.parse(/^---\n([\s\S]*?)\n---/.exec(read(path.join(DIR, 'SKILL.md')))![1]) as Record<string, unknown>;
    expect(meta.name).toBe(SKILL);
    const description = String(meta.description);
    expect(description).toMatch(/^Use when .*\bmusic and sound\b/i);
    expect(description).toMatch(/Skip it for .*hosted sound and sound governance \(`?audio-generation`?\)/i);
  });
});

// Plan 053 ComfyUI lane follow-up (2026-12-12): the FUSION object-blending LoRA for Ideogram 4.6 is a bring-your-own note in the
// card, not a pinned stack file (an Ideogram package holds one LoRA); its repository states no licence, and the maintainer treats it
// as under the Ideogram 4.6 licence (2026-12-12). The card names the pinned edit template as the workflow to use.
describe('ideogram-46 card: the FUSION LoRA is a bring-your-own note with the workflow link', () => {
  const card = (): string => read(path.join(REFS, 'models', 'ideogram-46.md'));
  const FUSION_REV = '65b3d908daab05ea60c11c96aac18645d9764ff6';

  it('names the file, its size and hash, the trigger sentence and the loader node, and says the user brings it', () => {
    const text = card();
    expect(text).toContain('IG46_FUSION_v0.1.safetensors');
    expect(text).toContain('7ea5cf5aea494bacf2a2419bc120b9f24bc7ad3a9e1604c31e9b579e55bcd00b');
    expect(text).toContain('Blend the object into the image seamlessly');
    expect(text).toContain('LoraLoaderModelOnly');
    expect(text).toMatch(/bring(s)? (it|their own)/i);
    expect(text).toMatch(/no licence/i);
    // The maintainer's decision of 2026-12-12: the FUSION LoRA is treated as under the Ideogram 4.6 licence.
    const bullet = text.split('\n').find(line => line.includes('IG46_FUSION_v0.1.safetensors')) ?? '';
    expect(bullet).toMatch(/maintainer decided on 2026-12-12 to treat it as under the Ideogram 4\.6 Non-Commercial Model Agreement/);
    expect(bullet).toMatch(/same acceptance as the base model/i);
    expect(bullet).not.toMatch(/personal experiments/);
  });

  it('cites the FUSION card at its revision and the pinned edit template as the workflow', () => {
    const text = card();
    expect(text).toMatch(new RegExp(`- \\[S\\d+\\] https://huggingface\\.co/siraxe/FUSION_ideogram_4\\.6/blob/${FUSION_REV}/README\\.md`));
    const bullet = text.split('\n').find(line => line.includes('LoraLoaderModelOnly')) ?? '';
    expect(bullet).toContain('[S3]');
    expect(text).toMatch(/Pilot \(2026-12-12, /);
  });

  it('keeps the file out of the triage stack: nothing fetches it', () => {
    const stack = fs.readFileSync(path.resolve('registry/skills/creative-tech-triage/references/stacks/image.json'), 'utf8');
    expect(stack).not.toContain('FUSION');
  });
});
