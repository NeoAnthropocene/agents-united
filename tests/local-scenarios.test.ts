// The page of local scenarios and the workflow index say the same thing: every workflow that the page names can be
// found and run, and every picture or film workflow of ours has a row with the words that worked.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

interface Ours { run?: string; file?: string; name?: string; set?: string[]; what: string }
interface Job { id: string; group: string; ours?: Ours[] }

const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const GMP = 'registry/skills/generative-media-prompting';
const WORKFLOWS = 'registry/skills/creative-tech-triage/references/workflows';
const page = read(`${GMP}/references/local-scenarios.md`);
const { jobs } = JSON.parse(read(`${WORKFLOWS}/jobs.json`)) as { jobs: Job[] };
const { templates } = JSON.parse(read(`${WORKFLOWS}/standard.json`)) as { templates: Array<{ name: string }> };
const ours = jobs.flatMap(job => job.ours ?? []);
const nameOf = (item: Ours): string | undefined => item.name ?? item.file?.replace(/\.json$/, '');
const rows = page.split('\n').filter(line => /^\| ("|The same, )/.test(line)).map(line => line.split(/(?<!\\)\|/).map(cell => cell.trim()));
const named = (cell: string): string[] => [...cell.matchAll(/`([a-z0-9_-]+)`/g)].map(match => match[1]!);

describe('the local scenarios and the index agree', () => {
  it('names only workflows that the index knows', () => {
    const known = new Set([...ours.map(nameOf), ...templates.map(template => template.name)]);
    expect(rows.length).toBeGreaterThan(15);
    for (const row of rows) {
      expect(named(row[2]!).length, row[1]).toBeGreaterThan(0);
      for (const name of named(row[2]!)) expect(known.has(name), name).toBe(true);
    }
  });

  it('gives each row words that worked and something to look for', () => {
    for (const row of rows) {
      expect(row, row[1]).toHaveLength(6);
      expect(row[3]!.length, row[1]).toBeGreaterThan(3);
      expect(row[4]!.length, row[1]).toBeGreaterThan(3);
    }
  });

  it('has a row for every workflow of ours that runs one of these models', () => {
    const mine = ours.filter(item => /flux3|qwen_image_2_1|moss_image|minimax_h3|video_h3|seedvr2_3b|frame_interpolation|kandinsky/.test(JSON.stringify(item)) && nameOf(item)).map(nameOf);
    const shown = new Set(rows.flatMap(row => named(row[2]!)));
    expect(mine.length).toBeGreaterThan(12);
    for (const name of mine) expect(shown.has(name!), name).toBe(true);
  });

  it('shows boxes that the layout workflow takes', () => {
    const boxes = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(page)![1]!) as Array<{ x: number; y: number; width: number; height: number; metadata: { type: string; text: string; desc: string } }>;
    for (const box of boxes) {
      expect(['text', 'obj']).toContain(box.metadata.type);
      expect(box.metadata.desc).not.toBe('');
      expect(Math.max(box.x + box.width, box.y + box.height)).toBeLessThanOrEqual(1024);
    }
  });
});

describe('the rules that cost something when they are missed', () => {
  it('says which results may not be sold, and where H3 is not licensed', () => {
    expect(page).toMatch(/\| Qwen-Image 2\.1 \| No: research and evaluation only \|/);
    expect(page).toContain('Not licensed in the EU, the UK, South Korea and the USA');
    for (const item of ours.filter(entry => /qwen_image_2_1/.test(JSON.stringify(entry)))) expect(item.what, nameOf(item)).toContain('Non-commercial licence');
  });

  it('says at each H3 workflow where its licence does not reach', () => {
    const h3 = ours.filter(entry => /minimax_h3|video_h3/.test(JSON.stringify(entry)));
    expect(h3.length).toBeGreaterThan(5);
    for (const item of h3) expect(item.what, nameOf(item)).toContain('The H3 licence leaves out the EU, the UK, South Korea and the USA');
  });

  it('gives every second a part when a clip with speech is made longer', () => {
    const row = page.split('\n').find(line => line.startsWith('|') && line.includes('video_h3_continue_with_sound')) ?? '';
    expect(row).toContain('silent, her mouth closed');
  });

  it('never gives the fast H3 file 4 steps for text alone', () => {
    const quick = ours.find(item => item.name === 'quick-film')!;
    expect(quick.set).toContain('140:138.value=8');
  });

  it('gives each H3 model only the fast file that was made for it', () => {
    const graphs = fs.readdirSync(path.resolve(WORKFLOWS)).filter(name => name.startsWith('video_h3_')).map(name => read(`${WORKFLOWS}/${name}`));
    const sets = ours.filter(item => item.set).map(item => JSON.stringify(item));
    const withReferences = [...graphs.filter(text => text.includes('minimax_h3_ref2va')), ...sets.filter(text => /h3_r2v|fun_controlnet_union|ref2va/.test(text))];
    expect(withReferences.length).toBeGreaterThan(3);
    for (const text of withReferences) expect(text).not.toMatch(/fl2v_turbo|flex_fl2va/);
    for (const text of graphs.filter(entry => entry.includes('minimax_h3_fl2va'))) expect(text).not.toMatch(/ref2v_turbo|flex_ref2va/);
    expect(ours.find(item => item.name === 'person-and-product')!.set).toContain('145.lora_name=minimax_h3_ref2v_turbo_8step_v1.1_768p_comfyui_bf16.safetensors');
  });

  it('asks for permission before it copies the moves of a real person', () => {
    const row = page.split('\n').find(line => line.startsWith('|') && line.includes('video_h3_move_like_this')) ?? '';
    expect(row).toMatch(/only with consent/);
    expect(read(`${WORKFLOWS}/video_h3_move_like_this.json`)).toContain('only with permission');
  });

  it('is found from the Skill and from the index', () => {
    expect(read(`${GMP}/SKILL.md`)).toContain('](references/local-scenarios.md)');
    expect(read(`${WORKFLOWS}/index.md`)).toContain('the page local-scenarios.md of the Skill generative-media-prompting');
  });
});
