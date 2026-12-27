// The workflow index of the ComfyUI lane (ADR 0103): every official template has a job, ours come first, the page is made
// from the data, and a template file becomes a job for ComfyUI's server without a change that nobody asked for. No network.
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- plain JavaScript helper of the Skill, no types
import { buildStandard, jobOf, loadCatalog, localServer, main as catalogMain, matchJobs, renderPage, shelf } from '../registry/skills/creative-tech-triage/scripts/workflow-catalog.mjs';
// @ts-expect-error -- plain JavaScript helper of the Skill, no types
import { controls, dropFile, fileInputs, fitFiles, prune, readiness, sampleText, setValue, stem, toJob } from '../registry/skills/creative-tech-triage/scripts/workflow-job.mjs';
// @ts-expect-error -- plain JavaScript helper of the Skill, no types
import { clipFacts, main as runMain, parseRun, wordsThatWorked } from '../registry/skills/creative-tech-triage/scripts/run-template.mjs';

interface Ours { run?: string; file?: string; name?: string; set?: string[]; without?: string[]; licence?: string; what: string; base: string | null; tried: string }
interface Job { id: string; group: string; say: string; words?: string; need?: string; ours?: Ours[] }
interface Template { name: string; title: string; job: string; models: string[]; service: boolean; customNodes?: string[] }
interface Catalog { jobs: Job[]; templates: Template[]; pinned: Map<string, { entry: string; tried: string | null }>; source: { revision: string } }
interface ApiJob { graph: Record<string, { class_type: string; inputs: Record<string, unknown>; _meta?: { title: string } }>; about: Record<string, unknown>; problems: string[] }

const SKILL = 'registry/skills/creative-tech-triage';
const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const catalog = loadCatalog() as Catalog;
const said = async (command: (argv: string[], print: (line: string) => void) => Promise<number>, argv: string[]): Promise<[number, string]> => {
  const lines: string[] = [];
  const code = await command(argv, line => lines.push(line));
  return [code, lines.join('\n')];
};

describe('the index', () => {
  it('offers a fast way from a first to a last picture, with its licence named', () => {
    const ours = catalog.jobs.find(job => job.id === 'first-last-frame')?.ours ?? [];
    expect(ours.find(item => item.name === 'picture-to-picture')).toMatchObject({ base: 'video_pika_h3_flex_fl2va', licence: 'MiniMax H3 Community License Agreement' });
  });

  it('has one long take first for a person who does something, without a last picture', () => {
    const ours = catalog.jobs.find(job => job.id === 'image-to-video')?.ours ?? [];
    expect(ours[0]).toMatchObject({ name: 'one-long-take', base: 'video_pika_h3_flex_fl2va', without: ['147'] });
    expect((matchJobs(catalog.jobs, 'one long take without a cut') as Job[]).map(job => job.id)).toContain('image-to-video');
  });

  it('enlarges a clip with nodes of ComfyUI itself and a model that client work may use', () => {
    const ours = catalog.jobs.find(job => job.id === 'enlarge-video')?.ours ?? [];
    expect(ours[0]?.file).toBe('video_twice_as_large.json');
    expect(ours[0]?.what).toMatch(/For personal work only.*CC BY-NC-SA 4\.0/);
    const file = JSON.parse(read(`${SKILL}/references/workflows/video_twice_as_large.json`)) as { nodes: Array<{ type: string; widgets_values: unknown[] }> };
    const of = (type: string): unknown[] => file.nodes.find(item => item.type === type)!.widgets_values;
    expect(of('UpscaleModelLoader')).toEqual(['4x_NMKD-Siax_200k.pth']);
    // four times as large and half of that again: twice as large
    expect(of('ImageScaleBy')).toEqual(['lanczos', 0.5]);
    // in parts of 16 frames, so that a long clip does not fill the memory (ADR 0119: no node pack for it)
    expect(of('RebatchImages')).toEqual([16]);
    expect(of('StartLoop')).toEqual(['List', false]);
    expect(JSON.stringify(file)).not.toMatch(/"cnr_id":"(?!comfy-core)/);
  });

  it('carries one long take on past 15 seconds with H3 Motion Context, one clip per run', () => {
    const ours = catalog.jobs.find(job => job.id === 'extend-video')?.ours ?? [];
    expect(ours[0]?.file).toBe('video_h3_long_take_chain.json');
    expect(ours[0]?.what).toMatch(/23\.last_clip=true.*ComfyUI-H3-Motion-Context \(GPL-3\.0\)/);
    expect(catalog.jobs.find(job => job.id === 'image-to-video')?.ours?.[0]?.what).toContain('video_h3_long_take_chain');
    const file = JSON.parse(read(`${SKILL}/references/workflows/video_h3_long_take_chain.json`)) as { nodes: Array<{ id: number; type: string; widgets_values: unknown[] }> };
    const at = (id: number): { type: string; widgets_values: unknown[] } => file.nodes.find(item => item.id === id)!;
    expect(at(8).widgets_values[0]).toBe('pika_h3_flex_fl2va_v1_bf16.safetensors');
    // the setting the pack's author tested: masked hold of 22 frames, 18 frames of sound, Geiru drop on
    expect(at(14)).toMatchObject({ type: 'MiniMaxH3MotionContext', widgets_values: ['22', 18, 'masked', true, 12] });
    expect(at(13)).toMatchObject({ type: 'MiniMaxH3MotionContextLoadLatent', widgets_values: ['h3_chain', 0, false, 'output'] });
    expect(at(20)).toMatchObject({ type: 'MiniMaxH3MotionContextSaveLatent', widgets_values: expect.arrayContaining(['h3_chain/clip', 1]) as unknown[] });
    expect(at(23).type).toBe('MiniMaxH3MotionContextTrim');
    expect(at(23).widgets_values.at(-1)).toBe(false);
    // Chain Upscale refines with what Save Latent records: words without the first picture, or its first frames come out doubled
    const links = (file as unknown as { links: Array<[number, number, number, number, number, string]> }).links;
    const from = (to: number, slot: number): number => links.find(link => link[3] === to && link[4] === slot)![1];
    const saved = file.nodes.find(item => item.id === 20) as unknown as { inputs: Array<{ name: string }> };
    const recorded = from(20, saved.inputs.findIndex(input => input.name === 'conditioning'));
    expect(at(recorded).type).toBe('MiniMaxH3ImageToVideo');
    expect((file.nodes.find(item => item.id === recorded) as unknown as { inputs: Array<{ name: string }> }).inputs.map(input => input.name)).not.toContain('first_frame');
    expect((file.nodes.find(item => item.id === 12) as unknown as { inputs: Array<{ name: string }> }).inputs.map(input => input.name)).toContain('first_frame');
  });

  it('wires every link of our workflow files into an input of the same type', () => {
    // ComfyUI refuses a FLOAT into an INT before anything runs; the page draws it without a word
    const folder = `${SKILL}/references/workflows`;
    const any = new Set(['*', 'COMBO', 'COMFY_MATCHTYPE_V3']);
    const wrong: string[] = [];
    for (const name of fs.readdirSync(folder).filter(item => item.endsWith('.json') && !['jobs.json', 'standard.json', 'licence-regions.json'].includes(item))) {
      const file = JSON.parse(read(`${folder}/${name}`)) as { nodes: Array<{ id: number; inputs?: Array<{ name: string; type: string }> }>; links: Array<[number, number, number, number, number, string]> };
      const byId = new Map(file.nodes.map(node => [node.id, node]));
      for (const [, from, slot, to, at, type] of file.links) {
        const input = byId.get(to)?.inputs?.[at];
        if (!input || any.has(String(type)) || any.has(String(input.type))) continue;
        if (!String(input.type).split(',').includes(String(type))) wrong.push(`${name}: ${from}.${slot} -> ${to}.${input.name}, ${type} into ${input.type}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('makes a Motion Context chain sharp with Chain Upscale, one run per clip and one to join', () => {
    const ours = catalog.jobs.find(job => job.id === 'enlarge-video')?.ours ?? [];
    const entry = ours.find(item => item.file === 'video_h3_long_take_chain_upscale.json');
    expect(entry?.what).toMatch(/5\.clip_index=n.*5\.make_movie=true.*Comfyui-MMH3-UltimateUpscale \(MIT, one part GPL-3\.0, one copied file without a stated licence\)/);
    expect(catalog.jobs.find(job => job.id === 'extend-video')?.ours?.[0]?.what).toContain('video_h3_long_take_chain_upscale');
    const file = JSON.parse(read(`${SKILL}/references/workflows/video_h3_long_take_chain_upscale.json`)) as { nodes: Array<{ id: number; type: string; widgets_values: unknown[] }> };
    const upscale = file.nodes.find(item => item.type === 'MiniMaxH3ChainUpscale')!;
    // the chain folder of video_h3_long_take_chain, and the README's settings: 1.5x, refine on, euler, start noise 63, 4 steps
    expect(upscale.widgets_values.slice(0, 12)).toEqual(['h3_chain', '', 1, true, '22', 'minimax_h3_latent_upscaler_3d_fp16.safetensors', '1.5x', 2, true, 'euler', 63, 4]);
  });

  it('gives every official template a job that the index knows, and every job a sentence of the user', () => {
    const ids = new Set(catalog.jobs.map(job => job.id));
    expect(ids.size).toBe(catalog.jobs.length);
    expect(catalog.templates.length).toBeGreaterThan(800);
    expect([...new Set(catalog.templates.map(template => template.job))].filter(job => !ids.has(job))).toEqual([]);
    for (const job of catalog.jobs) expect(job.say.length, job.id).toBeGreaterThan(10);
  });

  it('enlarges a picture with Kandinsky first and SeedVR2 second, each with its licence and the warning about faces and words', () => {
    const ours = catalog.jobs.find(job => job.id === 'enlarge-picture')?.ours ?? [];
    expect(ours.map(item => [item.file, item.licence])).toEqual([['image_kandinsky_sharp_large.json', 'MIT'], ['image_seedvr2_keep_grain.json', 'Apache-2.0']]);
    expect(ours[0]?.what).toMatch(/face[\s\S]*24:11\.creativity=1/);
    expect(ours[0]?.what).toMatch(/invents/);
    expect(ours[0]?.what).toMatch(/newer than ComfyUI 0\.49\.0/);
    const file = JSON.parse(read(`${SKILL}/references/workflows/image_kandinsky_sharp_large.json`)) as { definitions: { subgraphs: Array<{ nodes: Array<{ id: number; type: string; widgets_values: unknown[]; properties?: { models?: Array<{ url: string; hash?: string }> } }> }> } };
    const nodes = file.definitions.subgraphs[0]!.nodes;
    const value = (id: number): unknown => nodes.find(node => node.id === id)?.widgets_values[0];
    // twice as large, in tiles: without them a 2264 x 3400 result took 15.9 of 16.3 GB
    expect([value(4), value(19)]).toEqual([2, true]);
    for (const model of nodes.flatMap(node => node.properties?.models ?? [])) { expect(model.url).toMatch(/\/resolve\/[0-9a-f]{40}\//); expect(model.hash).toMatch(/^[0-9a-f]{64}$/); }
  });

  it('lists every workflow file of the folder as ours, and only files and scripts that exist', () => {
    const ours = catalog.jobs.flatMap(job => job.ours ?? []);
    const files = fs.readdirSync(path.resolve(SKILL, 'references/workflows')).filter(file => file.endsWith('.json') && !['jobs.json', 'standard.json', 'licence-regions.json'].includes(file));
    expect([...new Set(ours.flatMap(item => item.file ?? []))].sort()).toEqual(files.sort());
    // one workflow may serve two jobs, with the same settings in both
    const settings = new Map<string, string>();
    for (const { name, base, set, without } of ours) if (name) { const all = JSON.stringify({ base, set, without }); expect(settings.get(name) ?? all, name).toBe(all); settings.set(name, all); }
    const names = new Set(catalog.templates.map(template => template.name));
    for (const item of ours) {
      expect(item.tried, item.what).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (item.base) expect(names.has(item.base), item.base).toBe(true);
      expect([item.run, item.file, item.name].filter(Boolean), item.what).toHaveLength(1);
      if (item.name) {
        expect(names.has(item.name) || files.includes(`${item.name}.json`), item.name).toBe(false);
        expect(item.base && item.set?.length, item.name).toBeTruthy();
        // a standard base needs its licence read once, for everybody; a pinned one has it in its stack entry
        expect(Boolean(item.licence) || catalog.pinned.has(item.base!), item.name).toBe(true);
      }
      const ideogram = item.run ? /^run-ideogram\.mjs ([a-z, ]+) \(/.exec(item.run) : null;
      if (ideogram) for (const name of ideogram[1]!.matchAll(/([a-z]+)/g)) expect(read('registry/skills/generative-media-prompting/scripts/run-ideogram.mjs')).toMatch(new RegExp(`^  ${name[1]!}: \\{`, 'm'));
      else if (item.run) {
        // a script of another Skill: `<script> ... (<skill>)`, and the script is there
        const [, script, skill] = /^([\w.-]+\.(?:mjs|py)) .*\(([a-z0-9-]+)\)$/.exec(item.run) ?? [];
        expect(script && fs.existsSync(path.resolve('registry/skills', skill!, 'scripts', script)), item.run).toBe(true);
      }
    }
  });

  it('names triage needs that the triage has', () => {
    const skill = read(`${SKILL}/SKILL.md`);
    for (const job of catalog.jobs) if (job.need) expect(skill, job.id).toContain(`\`${job.need}\``);
  });

  it('knows every template that a stack entry or helper pins', () => {
    const names = new Set(catalog.templates.map(template => template.name));
    expect(catalog.pinned.size).toBeGreaterThan(20);
    // The Direct3D template is an unmerged official draft (pull request 1573); our two refine files are made from it.
    expect([...catalog.pinned.keys()].filter(name => !names.has(name))).toEqual(['3d_direct3d_v3_refine']);
  });

  it('is the page that the data makes', () => {
    expect(read(`${SKILL}/references/workflows/index.md`)).toBe(renderPage(catalog));
  });

  it('says on the page what a standard template is not, and names no paid one', () => {
    const page = read(`${SKILL}/references/workflows/index.md`);
    expect(page).toContain('the licence of the model is **not** checked');
    const paid = new Set(catalog.templates.filter(template => template.service).map(template => template.name));
    expect([...page.matchAll(/[\w.-]+/g)].map(match => match[0]).filter(name => paid.has(name))).toEqual([]);
  });
});

describe('finding a workflow', () => {
  it.each([
    ['put my sound on the clip', 'add-sound'], ['enlarge-picture', 'enlarge-picture'], ['make the picture larger and sharper', 'enlarge-picture'], ['remove background', 'cut-out'],
    ['slow motion', 'smooth-video'], ['swap product', 'change-picture'], ['outpaint', 'extend-picture'], ['cover of my song recording', 'music-cover'],
    ['the same woman with our teapot in one clip', 'references-to-video'], ['two reference images to video', 'references-to-video'], ['dance like in this clip', 'move-like-this-video'],
  ])('%s -> %s', (words, id) => {
    expect((matchJobs(catalog.jobs, words) as Job[]).map(job => job.id)).toContain(id);
  });

  it('puts pinned ones first and leaves paid and third-party ones out until asked', () => {
    const { shown, services } = shelf(catalog, 'cut-out') as { shown: Template[]; services: number };
    const flags = shown.map(template => catalog.pinned.has(template.name));
    expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)));
    expect(shown.some(template => template.service || template.customNodes)).toBe(false);
    expect((shelf(catalog, 'cut-out', { services: true }) as { shown: Template[] }).shown.filter(template => template.service)).toHaveLength(services);
  });

  it('shows ours before the official ones, and the jobs when nothing matches', async () => {
    const [code, text] = await said(catalogMain, ['find', 'refine-3d', '--offline']);
    expect(code).toBe(0);
    expect(text).toContain('OURS      run-template.mjs run 3d_direct3d_v3_refine_front_back:');
    expect(text).toContain('would run on this computer: no upload, no credits');
    const [none, jobs] = await said(catalogMain, ['find', 'zzzz', '--offline']);
    expect(none).toBe(2);
    expect(jobs).toContain('enlarge-picture');
  });

  it('marks a Hunyuan3D template of the 3D group as deferred to the 3D designer, not as a ready standard one', async () => {
    const [, text] = await said(catalogMain, ['find', 'image-to-3d', '--offline']);
    const line = text.split('\n').find(row => row.includes('3d_hunyuan3d-v2.1')) ?? '';
    expect(line).toContain('deferred (ADR 0089), ask the 3D designer');
    expect(line).not.toContain('STANDARD');
    expect(text).toMatch(/STANDARD {2}3d_pixal3d_trellis2_image_to_model/);
  });

  it('names the neighbours of a job, because one clip from two pictures is not "image to video"', async () => {
    const [, text] = await said(catalogMain, ['find', 'image-to-video', '--offline']);
    const near = text.split('\n').find(line => line.includes('Another film job?')) ?? '';
    expect(near).toContain('references-to-video "a film with this product and this person"');
    expect(near).toContain('move-like-this-video');
    expect(near).not.toContain('image-to-video "');
    expect(text.indexOf(near)).toBeLessThan(text.indexOf('OURS'));
  });

  it('refuses an address that is not this computer, in both scripts', async () => {
    expect(localServer('http://127.0.0.1:8188')).toBe('http://127.0.0.1:8188');
    for (const url of ['http://example.com:8188', 'https://127.0.0.1:8188', 'http://user@127.0.0.1:8188', 'nonsense']) expect(() => localServer(url), url).toThrow();
    expect(await said(runMain, ['show', 'x', '--server', 'http://example.com'])).toEqual([2, expect.stringContaining('on this computer')]);
  });
});

describe('a new official list', () => {
  const group = [{ title: 'Image', templates: [{ name: 'a', title: 'Upscale', tags: ['Image Upscale'], models: ['M'], openSource: true, size: 2e9, usage: 3, date: '2026-01-01' }, { name: 'api_b', title: 'Text to Image', tags: [], openSource: true }] }];

  it('keeps what a choice needs and marks paid ones', () => {
    const { templates } = buildStandard(group, { revision: 'a'.repeat(40), readOn: '2026-12-18' }) as { templates: Template[] };
    expect(templates[0]).toMatchObject({ name: 'a', job: 'enlarge-picture', service: false, gb: 2, models: ['M'] });
    expect(templates[1]).toMatchObject({ name: 'api_b', job: 'new-picture', service: true });
  });

  it('needs a full commit and a date', () => {
    expect(() => buildStandard(group, { revision: 'main', readOn: '2026-12-18' })).toThrow(/40-character/);
    expect(() => buildStandard(group, { revision: 'a'.repeat(40), readOn: 'today' })).toThrow(/date/);
  });

  it('reads a film from what comes out, not from the shelf it stands on', () => {
    expect(jobOf({ name: 'x', title: 'Car', tags: [], io: { outputs: [{ mediaType: 'video' }] } }, 'Product')).toBe('text-to-video');
  });
});

// ---------------------------------------------------------------------------------------------- a workflow file as a job

const NODES = {
  LoadImage: { input: { required: { image: [['old.png'], { image_upload: true }] } } },
  UNETLoader: { input: { required: { unet_name: [['sub\\m_int8_convrot.safetensors', 'm_fp8_scaled.safetensors', 'other.safetensors'], {}], weight_dtype: [['default', 'fp8'], {}] } } },
  Resize: { input: { required: { input: ['IMAGE', {}], how: ['COMFY_DYNAMICCOMBO_V3', { options: [{ key: 'size', inputs: { required: { width: ['INT', {}], height: ['INT', {}] } } }, { key: 'times', inputs: { required: { factor: ['FLOAT', { min: 1, max: 4 }] } } }] }], filter: [['area', 'lanczos'], {}] } } },
  Sample: { input: { required: { model: ['MODEL', {}], image: ['IMAGE', {}], seed: ['INT', { control_after_generate: true }], steps: ['INT', { min: 1, max: 100 }], text: ['STRING', { multiline: true }], added: ['INT', { default: 5 }] } } },
  SaveImage: { input: { required: { images: ['IMAGE', {}], filename_prefix: ['STRING', {}] } }, output_node: true },
  PreviewImage: { input: { required: { images: ['IMAGE', {}] } }, output_node: true },
  PaidNode: { input: { required: { image: ['IMAGE', {}] } }, output_node: true, api_node: true },
};
const link = (id: number, from: number, to: number, slot = 0): object => ({ id, origin_id: from, origin_slot: 0, target_id: to, target_slot: slot, type: 'IMAGE' });
const workflow = (own?: unknown[]): Record<string, unknown> => ({
  nodes: [
    { id: 1, type: 'LoadImage', mode: 0, widgets_values: ['sample.png', 'image'], outputs: [{ name: 'IMAGE', type: 'IMAGE' }] },
    { id: 2, type: 'sub', mode: 0, inputs: [{ name: 'image', type: 'IMAGE', link: 10 }, { name: 'seed', type: 'INT', link: null, widget: { name: 'seed' } }], widgets_values: own ?? [], properties: own ? {} : { proxyWidgets: [['5', 'seed']] }, outputs: [{ name: 'out', type: 'IMAGE' }] },
    { id: 3, type: 'SaveImage', mode: 0, inputs: [{ name: 'images', type: 'IMAGE', link: 11 }], widgets_values: ['x'] },
    { id: 4, type: 'PreviewImage', mode: 0, inputs: [{ name: 'images', type: 'IMAGE', link: 12 }], widgets_values: [] },
    { id: 5, type: 'MarkdownNote', mode: 0, widgets_values: ['note'] },
    { id: 6, type: 'PaidNode', mode: 2, inputs: [{ name: 'image', type: 'IMAGE', link: 13 }] },
  ],
  links: [[10, 1, 0, 2, 0, 'IMAGE'], [11, 2, 0, 3, 0, 'IMAGE'], [12, 1, 0, 4, 0, 'IMAGE'], [13, 1, 0, 6, 0, 'IMAGE']],
  definitions: { subgraphs: [{
    id: 'sub', name: 'Sub', inputNode: { id: -10 },
    inputs: [{ name: 'image', type: 'IMAGE', linkIds: [1] }, { name: 'seed', type: 'INT', linkIds: [2] }],
    outputs: [{ name: 'out', type: 'IMAGE', linkIds: [6] }],
    nodes: [
      { id: 7, type: 'Resize', mode: 0, inputs: [{ name: 'input', type: 'IMAGE', link: 1 }], outputs: [{ type: 'IMAGE' }], widgets_values: ['times', 2, 'lanczos'] },
      { id: 8, type: 'Resize', mode: 4, inputs: [{ name: 'input', type: 'IMAGE,MASK', link: 3 }], outputs: [{ type: 'IMAGE' }], widgets_values: ['size', 8, 8, 'area'] },
      { id: 9, type: 'UNETLoader', mode: 0, outputs: [{ type: 'MODEL' }], widgets_values: ['m_bf16.safetensors', 'default'], properties: { models: [{ name: 'm_bf16.safetensors', url: 'https://example.com/m', directory: 'diffusion_models' }] } },
      { id: 5, type: 'Sample', mode: 0, inputs: [{ name: 'model', type: 'MODEL', link: 5 }, { name: 'image', type: 'IMAGE', link: 4 }, { name: 'seed', type: 'INT', link: 2, widget: { name: 'seed' } }], outputs: [{ type: 'IMAGE' }], widgets_values: [7, 'fixed', 20, 'a jar'] },
    ],
    links: [link(1, -10, 7), { ...link(2, -10, 5, 2), origin_slot: 1 }, link(3, 7, 8), link(4, 8, 5, 1), link(5, 9, 5), link(6, 5, -20)],
  }] },
});
const job = (own?: unknown[]): ApiJob => prune(toJob(workflow(own), NODES), NODES) as ApiJob;

describe('a workflow file becomes a job', () => {
  it('opens the subgraph, passes a skipped node by, drops notes, previews and switched-off nodes', () => {
    const { graph, problems } = job();
    expect(problems).toEqual([]);
    expect(Object.keys(graph).sort()).toEqual(['1', '2:5', '2:7', '2:9', '3']);
    expect(graph['2:5']!.inputs).toEqual({ model: ['2:9', 0], image: ['2:7', 0], seed: 7, steps: 20, text: 'a jar', added: 5 });
    expect(graph['2:7']!.inputs).toEqual({ input: ['1', 0], how: 'times', 'how.factor': 2, filter: 'lanczos' });
    expect(graph['3']!.inputs).toEqual({ images: ['2:5', 0], filename_prefix: 'x' });
  });

  it('takes the value that the outer box of a subgraph holds', () => {
    expect(job([99]).graph['2:5']!.inputs.seed).toBe(99);
  });

  it('takes the same model in another precision, the lighter one first, and says so', () => {
    const made = job();
    expect(fitFiles(made)).toEqual({ swapped: [{ at: '2:9.unet_name', from: 'm_bf16.safetensors', to: 'm_int8_convrot.safetensors' }], missing: [] });
    expect(made.graph['2:9']!.inputs.unet_name).toBe('sub\\m_int8_convrot.safetensors');
    expect(stem('qwen_3_4b_fp8_scaled.safetensors')).toBe('qwen_3_4b');
    for (const file of ['qwen3vl_32b_minimax_h3_nvfp4_awq', 'qwen3vl_32b_minimax_h3_int8_convrot']) expect(stem(`${file}.safetensors`)).toBe('qwen3vl_32b_minimax_h3');
    for (const file of ['qwen3.5_9b_w4a8_gptq', 'qwen3.5_9b_int8_convrot']) expect(stem(`${file}.safetensors`)).toBe('qwen3.5_9b');
    expect(stem('qwen3.5_9b_flux3_prompt_upsampler_w4a8.safetensors')).not.toBe(stem('qwen3.5_9b_int8_convrot.safetensors'));
    expect(stem('seedvr2_3b_int8_convrot.safetensors')).not.toBe(stem('seedvr2_7b_int8_convrot.safetensors'));
  });

  it('takes BiRefNet v2 when the user has it and not v1, names its licence, and never the other way round', () => {
    const cut = (file: string, options: string[]): ApiJob => ({ graph: { 1: { class_type: 'LoadBackgroundRemovalModel', inputs: { bg_removal_name: file } } }, about: { 1: { specs: { bg_removal_name: [options, {}] } } }, problems: [] }) as unknown as ApiJob;
    const v1 = 'birefnet.safetensors', v2 = 'birefnet_v2_dis5k_bf16.safetensors', lite = 'birefnet_v2_lite_dis5k_bf16.safetensors';
    expect(fitFiles(cut(v1, [lite, v2]))).toEqual({ swapped: [{ at: '1.bg_removal_name', from: v1, to: v2, licence: 'DINOv3 License' }], missing: [] });
    expect(fitFiles(cut(v1, [v2, v1]))).toEqual({ swapped: [], missing: [] });
    expect(fitFiles(cut(v1, [lite]))).toMatchObject({ swapped: [], missing: [{ value: v1 }] });
    expect(fitFiles(cut(v2, [v1]))).toMatchObject({ swapped: [], missing: [{ value: v2 }] });
  });

  it('says ready, what is missing, and where the maker keeps it', () => {
    expect(readiness(workflow(), NODES)).toMatchObject({ state: 'ready', paidNodes: [], otherPrecision: [{ to: 'm_int8_convrot.safetensors' }] });
    const bare = { ...NODES, UNETLoader: { input: { required: { unet_name: [['other.safetensors'], {}], weight_dtype: [['default'], {}] } } } };
    expect(readiness(workflow(), bare)).toMatchObject({ state: 'files missing', missingFiles: [{ name: 'm_bf16.safetensors', folder: 'diffusion_models', url: 'https://example.com/m' }] });
    // with the settings of a tuned workflow: the model that they name counts, not the one of the template
    expect(readiness(workflow(), bare, { set: ['2:9.unet_name=other.safetensors'] })).toMatchObject({ state: 'ready' });
    expect(readiness(workflow(), bare, { set: ['2:9.unet_name=gone_int8.safetensors'] })).toMatchObject({ state: 'files missing', missingFiles: [{ name: 'gone_int8.safetensors' }] });
    expect(readiness(workflow(), NODES, { set: ['2:5.nothing=1'] })).toMatchObject({ state: 'does not fit this ComfyUI' });
    const { Sample: _gone, ...older } = NODES;
    expect(readiness(workflow(), older)).toMatchObject({ state: 'nodes missing', missingNodes: ['Sample'] });
  });

  it('leaves out what stands behind a switch that is off, so its missing file stops nobody, and takes it back when the switch is on', () => {
    const nodes = { ...NODES, PrimitiveBoolean: { input: { required: { value: ['BOOLEAN', {}] } } }, ComfySwitchNode: { input: { required: { switch: ['BOOLEAN', {}] }, optional: { on_false: ['IMAGE', {}], on_true: ['IMAGE', {}] } } } };
    const file = (on: boolean): object => ({
      nodes: [
        { id: 1, type: 'UNETLoader', mode: 0, widgets_values: ['other.safetensors', 'default'] },
        { id: 2, type: 'UNETLoader', mode: 0, widgets_values: ['turbo.safetensors', 'default'] },
        { id: 3, type: 'PrimitiveBoolean', mode: 0, widgets_values: [on] },
        { id: 4, type: 'ComfySwitchNode', mode: 0, inputs: [{ name: 'switch', type: 'BOOLEAN', link: 1, widget: { name: 'switch' } }, { name: 'on_false', type: 'IMAGE', link: 2 }, { name: 'on_true', type: 'IMAGE', link: 3 }], widgets_values: [false] },
        { id: 5, type: 'SaveImage', mode: 0, inputs: [{ name: 'images', type: 'IMAGE', link: 4 }], widgets_values: ['x'] },
      ],
      links: [[1, 3, 0, 4, 0, 'BOOLEAN'], [2, 1, 0, 4, 1, 'IMAGE'], [3, 2, 0, 4, 2, 'IMAGE'], [4, 4, 0, 5, 0, 'IMAGE']],
    });
    const off = prune(toJob(file(false), nodes), nodes) as ApiJob;
    expect(Object.keys(off.graph).sort()).toEqual(['1', '3', '4', '5']);
    expect(off.graph['4']!.inputs).toEqual({ switch: ['3', 0], on_false: ['1', 0] });
    expect(readiness(file(false), nodes)).toMatchObject({ state: 'ready' });
    expect(readiness(file(true), nodes)).toMatchObject({ state: 'files missing', missingFiles: [{ name: 'turbo.safetensors' }] });
  });

  it('sends a list of boxes as a value, not as a link, takes one from the user, and does not run an editor that nothing uses', () => {
    const nodes = { ...NODES, CreateBoundingBoxes: { input: { required: { boxes: ['BOUNDING_BOXES', {}] } }, output_node: true }, Layout: { input: { required: { element: ['BOUNDING_BOX', { forceInput: true }], text: ['STRING', {}] } }, output_node: true } };
    const file = (used: boolean): object => ({ nodes: [{ id: 1, type: 'CreateBoundingBoxes', mode: 0, widgets_values: [[{ x: 1 }]] }, { id: 2, type: 'Layout', mode: 0, inputs: used ? [{ name: 'element', type: 'BOUNDING_BOX', link: 1 }] : [], widgets_values: ['a'] }], links: used ? [[1, 1, 0, 2, 0, 'BOUNDING_BOX']] : [] });
    const made = prune(toJob(file(true), nodes), nodes) as ApiJob;
    expect(made.graph['1']!.inputs).toEqual({ boxes: { __value__: [{ x: 1 }] } });
    setValue(made, '1.boxes=[{"x":5}]');
    expect(made.graph['1']!.inputs.boxes).toEqual({ __value__: [{ x: 5 }] });
    expect(() => setValue(made, '1.boxes=left')).toThrow(/list/);
    expect(Object.keys((prune(toJob(file(false), nodes), nodes) as ApiJob).graph)).toEqual(['2']);
  });

  it('leaves a second picture out when the node can do without it, and refuses when it cannot', () => {
    const nodes = { ...NODES, Edit: { input: { required: { image: ['IMAGE', {}], images: ['COMFY_AUTOGROW_V3', {}] }, optional: { mask: ['IMAGE', {}] } }, output_node: true } };
    const load = (id: number): object => ({ id, type: 'LoadImage', mode: 0, widgets_values: ['sample.png', 'image'] });
    const file = { nodes: [load(1), load(2), load(3), { id: 4, type: 'Edit', mode: 0, inputs: [{ name: 'image', type: 'IMAGE', link: 1 }, { name: 'images.image_2', type: 'IMAGE', link: 2 }, { name: 'mask', type: 'IMAGE', link: 3 }], widgets_values: [] }], links: [[1, 1, 0, 4, 0, 'IMAGE'], [2, 2, 0, 4, 1, 'IMAGE'], [3, 3, 0, 4, 2, 'IMAGE']] };
    const made = toJob(file, nodes) as ApiJob;
    dropFile(made, '2', nodes);
    dropFile(made, '3', nodes);
    expect(Object.keys(made.graph)).toEqual(['1', '4']);
    expect(made.graph['4']!.inputs).toEqual({ image: ['1', 0] });
    expect(() => dropFile(made, '1', nodes)).toThrow(/needs/);
  });

  it('refuses to guess when the stored values no longer fit the node', () => {
    const changed = { ...NODES, Sample: { input: { required: { ...NODES.Sample.input.required, steps: ['BOOLEAN', {}] } } } };
    expect((toJob(workflow(), changed) as ApiJob).problems.join()).toContain('2:5 Sample: the stored value of steps');
  });

  it('reads a value that can be two kinds of number, and refuses a file whose stored value it cannot place', () => {
    const audio = { input: { required: { frames: ['INT', {}], rate: ['FLOAT,INT', { widgetType: 'FLOAT' }], batch: ['INT', {}] } }, output_node: true };
    const file = { nodes: [{ id: 1, type: 'Audio', mode: 0, inputs: [{ name: 'rate', type: 'FLOAT,INT', link: null, widget: { name: 'rate' } }], widgets_values: [97, 25, 1] }], links: [] };
    expect((toJob(file, { Audio: audio }) as ApiJob).graph['1']!.inputs).toEqual({ frames: 97, rate: 25, batch: 1 });
    const unknown = { ...audio, input: { required: { ...audio.input.required, rate: ['NEW_KIND', {}] } } };
    expect((toJob(file, { Audio: unknown }) as ApiJob).problems.join()).toContain('1 Audio: the stored value of rate');
    // a control that only the page draws stores nothing: no value is left over, so nothing has shifted
    expect((toJob({ ...file, nodes: [{ ...file.nodes[0], widgets_values: [97, 1] }] }, { Audio: unknown }) as ApiJob)).toMatchObject({ graph: { 1: { inputs: { frames: 97, batch: 1 } } }, problems: [] });
    const wired = { ...audio, input: { required: { frames: ['INT', {}], rate: ['FLOAT', { forceInput: true }], batch: ['INT', {}] } } };
    expect(toJob({ ...file, nodes: [{ ...file.nodes[0], widgets_values: [97, 1] }] }, { Audio: wired })).toMatchObject({ graph: { 1: { inputs: { frames: 97, batch: 1 } } }, problems: [] });
  });

  it('shows the file and the usual controls, and sets a value only when it is allowed', () => {
    const made = job();
    expect(fileInputs(made)).toMatchObject([{ key: '1', input: 'image' }]);
    expect((controls(made) as Array<{ at: string; port: string }>).map(control => [control.at, control.port])).toEqual([['2:5.seed', 'seed']]);
    setValue(made, '2:5.text=a = b');
    setValue(made, '2:7.how.factor=3');
    expect(setValue(made, '2:9.unet_name=m_bf16.safetensors').value).toBe('sub\\m_int8_convrot.safetensors');
    expect(made.graph['2:5']!.inputs.text).toBe('a = b');
    expect(made.graph['2:7']!.inputs['how.factor']).toBe(3);
    for (const [text, why] of [['2:7.how.factor=9', /between 1 and 4/], ['2:5.steps=x', /number/], ['2:7.filter=blur', /takes one of: area, lanczos/], ['1.image=x.png', /--file 1=/], ['nope.x=1', /has no nope\.x/], ['2:7.how=size', /ComfyUI page/]] as const) expect(() => setValue(made, text), text).toThrow(why);
  });
});

/** The few boxes of an MP4 file that say what it holds. */
const box = (type: string, ...parts: Buffer[]): Buffer => { const body = Buffer.concat(parts), head = Buffer.alloc(8); head.writeUInt32BE(body.length + 8); head.write(type, 4, 'latin1'); return Buffer.concat([head, body]); };
const words = (...values: number[]): Buffer => { const data = Buffer.alloc(values.length * 4); values.forEach((value, i) => data.writeUInt32BE(value, i * 4)); return data; };
const track = (kind: string, samples: number, size: [number, number] = [0, 0]): Buffer => box('trak',
  box('tkhd', Buffer.alloc(76), words(size[0] * 65536, size[1] * 65536)),
  box('mdia', box('mdhd', words(0, 0, 0, 12288, 24576, 0)), box('hdlr', words(0, 0), Buffer.from(kind, 'latin1'), Buffer.alloc(12)), box('minf', box('stbl', box('stsz', words(0, 0, samples))))));
const clip = (sound = true): Buffer => Buffer.concat([box('ftyp', Buffer.from('isom')), box('mdat', Buffer.alloc(20)), box('moov', track('vide', 49, [640, 360]), ...(sound ? [track('soun', 90)] : []))]);

describe('a run against a ComfyUI', () => {
  // The seed, the text and the file are the things a job sets; this fake answers as ComfyUI 0.49.0 does.
  const sent: Array<{ prompt: ApiJob['graph'] }> = [];
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'workflow-index-'));
  let saved = 'x_00001_.png', queue: unknown[] = [], server: http.Server, url = '';
  beforeAll(async () => {
    server = http.createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', chunk => chunks.push(chunk as Buffer)).on('end', () => {
        const route = request.url!.split('?')[0]!;
        const answer = (value: unknown): void => { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify(value)); };
        if (route === '/object_info') answer(NODES);
        else if (['/templates/mine.json', '/templates/video_ltx2_5_i2v.json'].includes(route)) answer(workflow());
        else if (route === '/queue') answer({ queue_running: queue, queue_pending: [] });
        else if (route === '/upload/image') answer({ name: 'a.png', subfolder: 'agents-universe' });
        else if (route === '/prompt') { sent.push(JSON.parse(Buffer.concat(chunks).toString()) as { prompt: ApiJob['graph'] }); answer({ prompt_id: 'p', node_errors: {} }); }
        else if (route === '/history/p') answer({ p: { status: { completed: true, status_str: 'success', messages: [] }, outputs: { '2:7': { images: [{ filename: 'preview.png', subfolder: '', type: 'temp' }] }, 3: { images: [{ filename: saved, subfolder: '', type: 'output' }] } } } });
        else if (route === '/view') response.end(request.url!.includes('.mp4') ? clip() : 'a picture');
        else if (route === '/system_stats') answer({ system: { comfyui_version: '0.49.0' } });
        else { response.statusCode = 404; response.end(); }
      });
    });
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    fs.writeFileSync(path.join(project, 'jar.png'), 'jar');
  });
  afterAll(async () => { server.closeAllConnections(); await new Promise(done => server.close(done)); fs.rmSync(project, { recursive: true, force: true }); });
  const run = (...argv: string[]): Promise<[number, string]> => said(runMain, ['run', 'mine', '--server', url, '--project', project, ...argv]);

  it('sends the workflow with only the changes, and writes the result and a record', async () => {
    const [code, text] = await run('--file', 'jar.png', '--set', '2:5.text=a red jar', '--seed', '42', '--out', 'media/jar');
    expect([code, text]).toEqual([0, expect.stringContaining('"media/jar.png"')]);
    expect(sent.at(-1)!.prompt['2:5']!.inputs).toMatchObject({ text: 'a red jar', seed: 42, steps: 20 });
    expect(sent.at(-1)!.prompt['1']!.inputs.image).toBe('agents-universe/a.png [temp]');
    expect(fs.readFileSync(path.join(project, 'media/jar.png'), 'utf8')).toBe('a picture');
    const record = JSON.parse(fs.readFileSync(path.join(project, 'media/jar.run.json'), 'utf8')) as Record<string, unknown>;
    expect(record).toMatchObject({ workflow: 'mine', shelf: 'standard', files: ['media/jar.png'], comfyui: '0.49.0', inputs: [{ node: '1', file: 'jar.png' }], otherPrecision: [{ to: 'm_int8_convrot.safetensors' }] });
    expect(JSON.stringify(record)).not.toContain(path.basename(project));
    expect(await run('--file', 'jar.png', '--set', '2:5.text=a', '--out', 'media/jar')).toEqual([2, expect.stringContaining('new name')]);
  });

  it('says what a clip is and puts six frames beside it, so that an agent without a player can look', async () => {
    saved = 'x_00001_.mp4';
    const [code, text] = await run('--file', 'jar.png', '--set', '2:5.text=a', '--out', 'clip');
    saved = 'x_00001_.png';
    expect([code, text]).toEqual([0, expect.stringContaining('"media/clip.mp4"'.replace('media/', ''))]);
    expect(JSON.parse(fs.readFileSync(path.join(project, 'clip.run.json'), 'utf8'))).toMatchObject({ clips: [{ file: 'clip.mp4', width: 640, height: 360, frames: 49, seconds: 2, sound: true, look: 'clip.look.png' }] });
    expect(text).toContain('video_own_sound --file 1=clip.mp4 --file 2=<sound>');
    expect(fs.readFileSync(path.join(project, 'clip.look.png'), 'utf8')).toBe('a picture');
    const frames = Object.values(sent.at(-1)!.prompt).filter(node => node.class_type === 'ImageFromBatch').map(node => node.inputs.batch_index);
    expect(frames).toEqual([0, 10, 19, 29, 38, 48]);
  });

  it('gives the result one ending, also when --out already has it', async () => {
    const [code, text] = await run('--file', 'jar.png', '--set', '2:5.text=a', '--out', 'media/wide.png');
    expect([code, text]).toEqual([0, expect.stringContaining('"media/wide.png"')]);
    expect(fs.existsSync(path.join(project, 'media/wide.run.json'))).toBe(true);
  });

  it('ends with a command to copy, so that nobody guesses the options', async () => {
    const [code, text] = await said(runMain, ['show', 'mine', '--server', url]);
    expect(code).toBe(0);
    expect(text).toContain('run-template.mjs run mine --file 1=<path> --seed 1 --out media/assets/<name>-a1 --licence');
  });

  it('lets an agent without a player look at a clip that the user gave', async () => {
    fs.mkdirSync(path.join(project, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(project, 'assets/dance.mp4'), clip());
    const look = (...argv: string[]): Promise<[number, string]> => said(runMain, ['look', ...argv, '--server', url, '--project', project]);
    const [code, text] = await look('assets/dance.mp4');
    expect([code, text]).toEqual([0, expect.stringContaining('640x360, 2 seconds, 49 frames (24.5 a second), with sound')]);
    expect(text).toContain('assets/dance.look.png');
    expect(fs.readFileSync(path.join(project, 'assets/dance.look.png'), 'utf8')).toBe('a picture');
    expect(await look('assets/dance.mp4', '--out', 'media/dance')).toEqual([0, expect.stringContaining('media/dance.look.png')]);
    expect(await look('assets/none.mp4')).toEqual([2, expect.stringContaining('no such file')]);
    expect(await look('jar.png')).toEqual([2, expect.stringContaining('MP4 or MOV')]);
  });

  it('shows the words that worked with a workflow of ours, so that nobody has to search for them', () => {
    expect(wordsThatWorked('video_h3_move_like_this').join(' ')).toMatch(/only with consent.*the same moves in words/);
    expect(wordsThatWorked('person-and-product').join(' ')).toContain('what is in `<Picture 2>`');
    expect(wordsThatWorked('video_h3_move')).toEqual([]);
    expect(wordsThatWorked('talking-clip', path.join(project, 'no-such-page.md'))).toEqual([]);
  });

  it('reads a clip from its own file, and says nothing about one that it cannot read', () => {
    expect(clipFacts(clip())).toEqual({ width: 640, height: 360, frames: 49, seconds: 2, sound: true });
    expect(clipFacts(clip(false))).toMatchObject({ sound: false });
    expect(clipFacts(Buffer.from('not a clip at all'))).toBeNull();
  });

  it('takes tuned settings of ours by their name, with the licence that we read', async () => {
    const tuned = catalog.jobs.flatMap(item => item.ours ?? []).find(item => item.name === 'clip-first-look')!;
    expect(tuned.set).toContain('398:362.value=2');
    // The fake carries another graph under that name, so the first setting does not exist in it: the settings are applied, and a changed template is said.
    const [code, text] = await said(runMain, ['run', 'clip-first-look', '--server', url, '--project', project, '--file', 'jar.png', '--out', 'x']);
    expect([code, text]).toEqual([2, expect.stringMatching(/clip-first-look no longer fits.*this workflow has no 403\./)]);
  });

  it('stops before ComfyUI works: busy, no file, the sample text, a result outside the project', async () => {
    const before = sent.length;
    const good = ['--file', 'jar.png', '--set', '2:5.text=a', '--out', 'busy'];
    queue = [['someone else']];
    expect(await run(...good)).toEqual([4, expect.stringContaining('busy')]);
    queue = [];
    expect(await run('--set', '2:5.text=a', '--out', 'n')).toEqual([2, expect.stringContaining('--file 1=<path>')]);
    expect(await run('--file', 'nope.png', '--set', '2:5.text=a', '--out', 'n')).toEqual([2, expect.stringContaining('no such file')]);
    expect(await run('--file', 'jar.png', '--set', '2:5.text=a', '--out', '../n')).toEqual([2, expect.stringContaining('inside the project')]);
    expect(await said(runMain, ['run', 'gone', '--server', url, '--out', 'n'])).toEqual([2, expect.stringContaining('does not carry it')]);
    expect(await said(runMain, ['run', 'mine', '--server', 'http://127.0.0.1:9', '--out', 'n'])).toEqual([3, expect.stringContaining('ask the user to start it')]);
    expect(sent.length).toBe(before);
  });

  it('knows the text of the maker from a text of the user', () => {
    const open = workflow();
    const graph = (open.definitions as { subgraphs: Array<{ inputs: object[]; nodes: Array<{ id: number; inputs?: object[] }>; links: object[] }> }).subgraphs[0]!;
    graph.inputs.push({ name: 'prompt', type: 'STRING', linkIds: [9] });
    graph.links.push({ ...link(9, -10, 5, 3), origin_slot: 2 });
    graph.nodes.find(node => node.id === 5)!.inputs!.push({ name: 'text', type: 'STRING', link: 9, widget: { name: 'text' } });
    const made = prune(toJob(open, NODES), NODES) as ApiJob;
    expect(sampleText(made)).toEqual(['2:5.text']);
    made.graph['2:5']!._meta = { title: 'Negative Prompt' };
    expect(sampleText(made)).toEqual([]);
  });
});

describe('the workflows that we ship', () => {
  it.each(fs.readdirSync(path.resolve(SKILL, 'references/workflows')).filter(file => file.endsWith('.json') && !['jobs.json', 'standard.json', 'licence-regions.json'].includes(file)))('%s names its nodes and model files in the form the runner reads', file => {
    const shipped = JSON.parse(read(`${SKILL}/references/workflows/${file}`)) as { nodes: Array<{ type: string; widgets_values?: unknown }> };
    expect(shipped.nodes.length).toBeGreaterThan(4);
    for (const node of shipped.nodes) if (node.widgets_values) expect(Array.isArray(node.widgets_values), node.type).toBe(true);
  });
});

describe('the command line', () => {
  it('reads repeated options and refuses a wrong call before it talks to ComfyUI', async () => {
    expect(parseRun(['run', 'x', '--file', 'a.png', '--file', '3=b.png', '--set', '1.a=-1', '--out', 'o'])).toMatchObject({ command: 'run', name: 'x', opts: { file: ['a.png', '3=b.png'], set: ['1.a=-1'], out: 'o' } });
    for (const argv of [[], ['run'], ['burn', 'x'], ['run', 'x', '--nope'], ['run', 'x', '--out']]) expect((await said(runMain, argv))[0], argv.join(' ')).toBe(2);
    expect((await said(catalogMain, ['nope']))[0]).toBe(2);
  });
});

describe('the creative roles know the index', () => {
  const lead = read('registry/hosts/claude/agents/orchestrator-digital-agency.md');
  const lines = read('registry/skills/creative-direction/references/brief-lines.md');
  const line = /^ComfyUI job: (First step,.*)$/m.exec(lines)?.[1] ?? '';

  it('the lead has one fixed line for the briefs, and its template asks for it', () => {
    for (const part of ['`creative-tech-triage`', 'references/workflows/index.md', 'workflow-catalog.mjs', 'run-template.mjs', 'build none from memory']) expect(line, part).toContain(part);
    expect(lead).toMatch(/^ComfyUI job: <only when /m);
    for (const text of [lines, read('registry/agents/orchestrator-digital-agency.md')]) for (const part of ['no upload, no credits', 'video_own_sound', 'one finished file']) expect(text, part).toContain(part);
  });

  it.each(['agency-creative-designer', 'agency-motion-designer', 'agency-sound-designer', 'agency-3d-designer'])('%s starts a ComfyUI job at the index', role => {
    const text = read(`registry/hosts/claude/agents/${role}.md`);
    expect(text).toContain('references/workflows/index.md');
    expect(text).toContain('run-template.mjs');
  });

  it('reaches the same index on every host: the shared roles, the lead\'s line and the page for local footage', () => {
    for (const role of ['subagent-marketing-creative-designer', 'subagent-motion-designer', 'orchestrator-digital-agency']) {
      const text = read(`registry/agents/${role}.md`);
      expect(text, role).toContain('references/workflows/index.md');
      expect(text, role).toContain('run-template.mjs');
    }
    const footage = read('registry/skills/video-generation/references/local-footage.md');
    expect(footage).toContain('references/workflows/index.md');
    expect(footage).toContain('local-scenarios.md');
    expect(footage).toContain('run-template.mjs look');
  });
});
