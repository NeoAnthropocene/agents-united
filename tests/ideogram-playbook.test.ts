// The Ideogram 4.6 playbook: the page, the script and the two role files say the same thing, so an ordinary request
// ("put our new jar in the hand") reaches the right function without the user naming one.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain JavaScript helper of the Skill, no types
import { BASE_FILES, ENTRY, FUNCTIONS, LORAS } from '../registry/skills/generative-media-prompting/scripts/run-ideogram.mjs';

interface FunctionSettings { images: number; snapback: boolean; magic: boolean | null; draft: boolean; lora?: string; loraUse?: string }
interface StackFile { path: string }
interface StackEntry { id: string; packages: Array<{ files: StackFile[] }>; workflow: { configuration: string } }

const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const GMP = 'registry/skills/generative-media-prompting';
const playbook = read(`${GMP}/references/ideogram-playbook.md`);
const card = read(`${GMP}/references/models/ideogram-46.md`);
const lead = read('registry/hosts/claude/agents/orchestrator-digital-agency.md');
const designer = read('registry/hosts/claude/agents/agency-creative-designer.md');
const functions = FUNCTIONS as Record<string, FunctionSettings>;
const rows = new Map(playbook.split('\n').flatMap(line => {
  const cells = line.split('|').map(cell => cell.trim());
  const name = /^`(\w+)`$/.exec(cells[2] ?? '')?.[1];
  return name ? [[name, { steps: cells[4]!, snapback: cells[5]!, check: cells[6]! }] as const] : [];
}));

describe('the playbook table and the script agree', () => {
  it('has one row per function, each with something to look for', () => {
    expect([...rows.keys()].sort()).toEqual(Object.keys(functions).sort());
    for (const [name, row] of rows) expect(row.check.length, name).toBeGreaterThan(10);
  });

  it.each(Object.entries(functions))('%s: Snapback, steps, Magic Prompt, draft and LoRA', (name, settings) => {
    const row = rows.get(name)!;
    expect(row.snapback.replaceAll('*', '')).toBe(settings.images === 0 ? 'none' : settings.snapback ? 'on' : 'off');
    expect(row.steps).toContain('12');
    expect(/Magic Prompt on/.test(row.steps)).toBe(settings.magic === true);
    expect(/--draft/.test(row.steps)).toBe(settings.draft);
    expect(/skin LoRA|FUSION LoRA/.test(row.steps)).toBe(settings.lora !== undefined);
    if (settings.loraUse === 'optional') expect(row.steps).toContain('if it is there');
  });

  it('the poster example is JSON that the script accepts, with the keys in the maker\'s order', () => {
    const example = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(playbook)![1]!) as Record<string, object>;
    expect(Object.keys(example)).toEqual(['high_level_description', 'style_description', 'compositional_deconstruction']);
    expect(Object.keys(example.style_description!)).toEqual(['aesthetics', 'lighting', 'medium', 'art_style', 'color_palette']);
  });

  it('loads exactly the files that the stack entry pins', () => {
    const stack = JSON.parse(read('registry/skills/creative-tech-triage/references/stacks/image.json')) as { entries: StackEntry[] };
    const entry = stack.entries.find(e => e.id === ENTRY)!;
    const pinned = entry.packages[0]!.files.map(file => path.posix.basename(file.path)).sort();
    expect(Object.values(BASE_FILES as Record<string, string[]>).map(([, , file]) => file!).sort()).toEqual(pinned);
    expect(entry.workflow.configuration).toContain('ideogram-playbook.md');
  });
});

describe('the optional LoRAs are the user\'s own files', () => {
  it('names size, hash, trigger and licence on the card, and the stack fetches none', () => {
    const stack = read('registry/skills/creative-tech-triage/references/stacks/image.json');
    for (const [file, hash] of [
      ['ID46dev_NB3_000001400.safetensors', 'c390c3b27166e311a49689ba4bf770aea19c7acc76b69de0e9a21c5d6695649f'],
      ['ideogram_4.6_dev_dmd2_2steps_linoyts.safetensors', 'be7ea57b8dbdf21ef669451fb28c0fa5a6d41babc2696f4c8c7a9537441da6f4'],
    ] as const) {
      const bullet = card.split('\n').find(line => line.startsWith('- **') && line.includes(file)) ?? '';
      expect(bullet).toContain(hash);
      expect(bullet).toMatch(/bring your own/);
      expect(bullet).toMatch(/licence|License|Model Agreement/);
      expect(stack).not.toContain(file);
    }
    expect(card).toContain(`\`${(LORAS as Record<string, { trigger: string }>).skin!.trigger}\``);
  });
});

describe('the creative is told to open the playbook', () => {
  const lines = read('registry/skills/creative-direction/references/brief-lines.md');
  const line = /^Picture change: First step, .+$/m.exec(lines)?.[0] ?? '';

  it('the lead holds one line for both briefs, and its template asks for it', () => {
    expect(line).toContain('`generative-media-prompting`');
    expect(line).toContain('`references/ideogram-playbook.md`');
    expect(line).toMatch(/before you name a model/);
    expect(line).toMatch(/name the function in your report/);
    expect(lines).toMatch(/word for word into \*\*both\*\* of her briefs, the consultation and the work/);
    expect(lead).toMatch(/^Picture change: <only when a picture that exists must change/m);
  });

  it('the designer picks the function herself and builds no graph of her own', () => {
    const block = /\*\*Changing a picture that exists\.\*\* .+/.exec(designer)?.[0] ?? '';
    expect(block).toMatch(/never names a method: you pick it/);
    expect(block).toMatch(/build no ComfyUI graph of your own/);
    expect(block).toMatch(/Do not look at running programs/);
  });

  it('says when Ideogram is not the pick, and the Skill points to the page first', () => {
    const notFor = /Do not take it for these:\n([\s\S]*?)\n\n/.exec(playbook)?.[1] ?? '';
    expect(notFor.split('\n').length).toBeGreaterThanOrEqual(5);
    expect(playbook).toMatch(/accepted licence for `image\.a\.ideogram-46\.comfy`/);
    expect(read(`${GMP}/SKILL.md`)).toMatch(/^1\. \*\*Card\.\*\* A picture that exists and must change.*references\/ideogram-playbook\.md/m);
  });
});
