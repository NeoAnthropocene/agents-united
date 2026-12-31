// A model licence that leaves out regions: the runner asks one Yes/No question before it uses the model. The rule is data
// (references/workflows/licence-regions.json), so a second licence needs no code. A fake ComfyUI; nothing is rendered.
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error -- plain JavaScript helper of the Skill, no types
import { answerOf, askFor, graphStrings, holdsOwnLicence, licencesFor, loadRules, stateOf, withAnswer } from '../registry/skills/creative-tech-triage/scripts/licence-regions.mjs';
// @ts-expect-error -- plain JavaScript helper of the Skill, no types
import { main as runMain } from '../registry/skills/creative-tech-triage/scripts/run-template.mjs';
// @ts-expect-error -- plain JavaScript helper of the Skill, no types
import { loadCatalog, main as catalogMain } from '../registry/skills/creative-tech-triage/scripts/workflow-catalog.mjs';

interface Licence { name: string; model: string; url: string; readOn: string; files: string[]; excludesRegions: string[]; counts: string; instead?: string; insteadWorkflows?: string[]; ownLicence?: string }
interface Rules { regions: Record<string, { name: string; field: string }>; licences: Licence[] }
interface State { state: 'run' | 'ask' | 'refused'; codes: string[] }

const SKILL = path.resolve('registry/skills/creative-tech-triage');
const WORKFLOWS = path.join(SKILL, 'references/workflows');
const rules = loadRules() as Rules;
const h3 = rules.licences[0]!;
const NOT_WORKFLOWS = ['jobs.json', 'standard.json', 'licence-regions.json'];
const state = (triage: unknown, licence: Licence = h3, data: Rules = rules): State => stateOf(data, licence, triage) as State;
const matched = (strings: string[], data: Rules = rules): string[] => (licencesFor(data, strings) as Licence[]).map(item => item.model);

// Every official template that names MiniMax H3 and runs on the user's computer, with the H3 file that it loads as its main
// model. Read on 2026-12-24 from the installed template package (comfyui_workflow_templates 0.11.142).
const FL2VA = 'minimax_h3_fl2va_pruned_int8_convrot.safetensors', REF2VA = 'minimax_h3_ref2va_pruned_int8_convrot.safetensors', IMAGE = 'minimax_h3_image_pruned_int8_convrot.safetensors', FAST = 'fastvideo_fasth3_8step_v2_pruned_int8_convrot.safetensors';
const TEMPLATES: Record<string, string> = {
  image_minimax_h3_image_edit: IMAGE, image_minimax_h3_image_t2i: IMAGE, image_minimax_h3_image_character_swap: IMAGE, image_tatami_t2mat: IMAGE,
  image_minimax_h3_t2i: FL2VA, image_p_h3_image_edit: FL2VA, image_p_h3_t2i: FL2VA,
  video_minimax_h3_i2v: FL2VA, video_minimax_h3_t2v: FL2VA, video_minimax_h3_i2v_continuation: FL2VA, video_pika_h3_flex_t2v: FL2VA, video_pika_h3_flex_fl2va: FL2VA,
  video_minimax_h3_r2v: REF2VA, video_minimax_h3_multiframe_reference: REF2VA, video_minimax_h3_fun_controlnet_union: REF2VA, video_pika_h3_flex_ref2va: REF2VA,
  video_fastvideo_fasth3_i2v: FAST, video_fastvideo_fasth3_t2v: FAST, video_fasth3_ominiref_r2v: 'fasth3_omniref_8step_pruned_int8_convrot.safetensors',
};

// a second licence that exists only here: other files, other places, one of them new
const MADE_UP: Rules = {
  regions: { ...rules.regions, ch: { name: 'Switzerland', field: 'regionCh' } },
  licences: [...rules.licences, { name: 'Test Model Licence', model: 'Test Model', url: 'https://example.invalid/licence', readOn: '2026-12-24', files: ['testmodel'], excludesRegions: ['ch', 'us'], counts: 'made, used or shown' }],
};

describe('the rule as data', () => {
  it('says the same as the stack entry of the model', () => {
    const stack = JSON.parse(fs.readFileSync(path.join(SKILL, 'references/stacks/video.json'), 'utf8')) as { entries: Array<{ id: string; licence: { name: string; url: string; excludesRegions: string[] } }> };
    const licence = stack.entries.find(entry => entry.id === 'video.a.minimax-h3.comfy')!.licence;
    expect({ name: h3.name, url: h3.url, excludesRegions: h3.excludesRegions }).toEqual({ name: licence.name, url: licence.url, excludesRegions: licence.excludesRegions });
    expect(h3).toMatchObject({ model: 'MiniMax H3', readOn: '2026-12-24', counts: 'made, used or shown', ownLicence: 'https://platform.minimax.io/h3-license' });
    for (const code of h3.excludesRegions) expect(rules.regions[code]?.field, code).toBe(code === 'us' ? 'regionUs' : 'regionEuUkKr');
  });

  it('names workflows to take instead that exist and do not ask', () => {
    const catalog = loadCatalog() as { jobs: Array<{ ours?: Array<{ name?: string }> }>; templates: Array<{ name: string; models: string[] }> };
    const names = new Set([...catalog.templates.map(item => item.name), ...catalog.jobs.flatMap(job => job.ours ?? []).flatMap(item => item.name ?? [])]);
    expect(h3.insteadWorkflows).toEqual(['clip-first-look', 'clip-to-a-place', 'video_ltx2_5_t2v']);
    for (const name of h3.insteadWorkflows!) expect(names.has(name), name).toBe(true);
    expect(h3.instead).toBe('LTX 2.5 instead. It is faster, but a thing in a moving hand smears or breaks more easily, and it makes one shot per clip, no cut inside it.');
  });

  it('catches every workflow file of ours that uses H3, and no other', () => {
    const files = fs.readdirSync(WORKFLOWS).filter(file => file.endsWith('.json') && !NOT_WORKFLOWS.includes(file));
    const strings = (value: unknown): string[] => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
    const caught = files.filter(file => matched(strings(JSON.parse(fs.readFileSync(path.join(WORKFLOWS, file), 'utf8')))).length);
    expect(caught.sort()).toEqual(files.filter(file => file.startsWith('video_h3_')).sort());
    expect(caught.length).toBeGreaterThan(5);
  });

  it.each(['minimax_h3_fl2va_pruned_int8_convrot.safetensors', 'sub\\MiniMax_H3_audio_vae_fp32.safetensors', 'fastvideo_fasth3_8step_v2.safetensors', 'fasth3_omniref_8step.safetensors', 'pika_h3_flex_fl2va_v1_bf16.safetensors', 'h3_image_character_swap_v1.safetensors'])('%s is a file of H3', file => {
    expect(matched([file])).toEqual(['MiniMax H3']);
  });

  it.each(['MiniMax-H3-ref2v.safetensors', 'minimaxh3.safetensors', 'MiniMax H3 ref2v.gguf', 'minimax.h3.fp8.safetensors', 'Fast-H3-omni.safetensors', 'PikaH3Flex.safetensors', 'H3-Image-Character-Swap.safetensors'])('%s is a file of H3 too: case and separators do not count', file => {
    expect(matched([file])).toEqual(['MiniMax H3']);
  });

  it.each(['ltx-2.5-22b.safetensors', 'minimax_music_3.safetensors', 'image_character_swap_v1.safetensors', 'qwen_image_edit_2509.safetensors', 'tripo_h3.1.safetensors', 'fast_wan_h3.safetensors', 'minimax_remover.safetensors'])('%s is not a file of H3', file => {
    expect(matched([file])).toEqual([]);
  });

  it('counts model files only: no prompt, no picture and no name for the result', () => {
    expect(matched(['a very fast H3 car', 'in the style of MiniMax H3', 'minimax_h3_frame.png', 'video/MiniMax_H3', 'agents-universe/fasth3.mp4 [temp]'])).toEqual([]);
  });

  it('knows every local template of the catalogue that names H3, and the api_ ones stay out', () => {
    const { templates } = loadCatalog() as { templates: Array<{ name: string; models: string[]; service: boolean }> };
    const named = templates.filter(item => item.models.some(model => /minimax[\s_-]*h3/i.test(model)));
    // A new template of this kind: look at the files that it loads, then add it here.
    expect(named.filter(item => !item.service).map(item => item.name).sort()).toEqual(Object.keys(TEMPLATES).sort());
    for (const item of named.filter(row => row.service)) expect(item.name).toMatch(/^api_/);
  });

  it('reads the file name only, from string inputs of the graph', () => {
    expect(matched(['minimax_h3/other.safetensors', 'ltx-2.5.safetensors'])).toEqual([]);
    expect(graphStrings({ 1: { inputs: { unet_name: 'a.safetensors', steps: 4, image: ['2', 0] } } })).toEqual(['a.safetensors']);
  });
});

describe('the recorded answers', () => {
  it('asks all places without an answer, and runs when each is no', () => {
    expect(state(undefined)).toEqual({ state: 'ask', codes: ['eu', 'uk', 'kr', 'us'] });
    expect(state({ regionEuUkKr: 'no', regionUs: 'no' }).state).toBe('run');
  });

  it('asks only what lacks an answer', () => {
    expect(state({ regionEuUkKr: 'no' })).toEqual({ state: 'ask', codes: ['us'] });
    expect(state({ video: { regionUs: 'no' } })).toEqual({ state: 'ask', codes: ['eu', 'uk', 'kr'] });
  });

  it('refuses on any yes, at every level, and yes beats no', () => {
    expect(state({ regionUs: 'yes' })).toEqual({ state: 'refused', codes: ['us'] });
    for (const level of ['image', 'video', 'sound', '3d']) expect(state({ regionEuUkKr: 'no', regionUs: 'no', [level]: { regionUs: 'yes' } }).state, level).toBe('refused');
  });

  it('reads an invalid value as a missing answer', () => {
    expect(answerOf({ regionUs: 'maybe' }, 'regionUs')).toBeUndefined();
    expect(answerOf({ regionUs: 'no', video: { regionUs: null } }, 'regionUs')).toBeUndefined();
    expect(state({ regionEuUkKr: 'no', regionUs: 'No' })).toEqual({ state: 'ask', codes: ['us'] });
  });

  it('takes a licence of the user\'s own only for that name, from the user, with a date', () => {
    const row = { licence: h3.name, answeredBy: 'user', on: '2026-12-24' };
    expect(state({ regionUs: 'yes', ownLicences: [row] }).state).toBe('run');
    for (const bad of [{ ...row, licence: 'Another' }, { ...row, answeredBy: 'timeout' }, { ...row, on: 'soon' }]) expect(holdsOwnLicence({ ownLicences: [bad] }, h3.name), JSON.stringify(bad)).toBe(false);
    expect(holdsOwnLicence({ ownLicences: 'yes' }, h3.name)).toBe(false);
  });

  it('works for a second licence without a change of code', () => {
    const other = MADE_UP.licences.at(-1)!;
    expect(matched(['testmodel_fp8.safetensors'], MADE_UP)).toEqual(['Test Model']);
    expect(state({ regionUs: 'no' }, other, MADE_UP)).toEqual({ state: 'ask', codes: ['ch'] });
    expect(askFor(MADE_UP, other, ['ch']).question).toContain('Will this work be made, used or shown in Switzerland?');
    expect(withAnswer({}, { rules: MADE_UP, licence: other, region: 'no', on: '2026-12-24' }).triage).toMatchObject({ regionCh: 'no', regionUs: 'no' });
    // a place that no answer can cover is never run
    expect(state({ regionUs: 'no' }, { ...other, excludesRegions: ['zz'] }, MADE_UP).state).toBe('refused');
  });

  it('asks one question with its reason, built from the data', () => {
    const ask = askFor(rules, h3, ['eu', 'uk', 'kr', 'us']) as { question: string; options: Array<{ label: string; description: string }> };
    expect(ask.question).toBe(`This would be made with MiniMax H3. Its licence does not cover the European Union, the United Kingdom, South Korea and the USA, neither for making the work nor for using or showing it (licence: ${h3.url}). Will this work be made, used or shown in the European Union, the United Kingdom, South Korea or the USA?`);
    expect(ask.options).toEqual([
      { label: 'No', description: 'We use MiniMax H3 and I write down your answer, once for this project. Work that is online for everyone can also be seen in these places.' },
      { label: 'Yes', description: `We do not use MiniMax H3. We take ${h3.instead} If you already hold a licence of your own from the maker that covers this, say so: then we can use it. A request is not a licence.` },
    ]);
  });
});

const NODES = {
  UNETLoader: { input: { required: { unet_name: [['minimax_h3_int8.safetensors', 'other.safetensors']] } } },
  LoadImage: { input: { required: { image: [['sample.png'], { image_upload: true }] } } },
  SaveImage: { input: { required: { images: ['IMAGE', {}], model: ['MODEL', {}], text: ['STRING', {}] } }, output_node: true },
};
const graphOf = (file: string): object => ({
  nodes: [
    { id: 1, type: 'LoadImage', mode: 0, widgets_values: ['sample.png', 'image'] },
    { id: 2, type: 'UNETLoader', mode: 0, widgets_values: [file] },
    { id: 3, type: 'SaveImage', mode: 0, inputs: [{ name: 'images', type: 'IMAGE', link: 1 }, { name: 'model', type: 'MODEL', link: 2 }], widgets_values: ['a sample text of the maker'] },
  ],
  links: [[1, 1, 0, 3, 0, 'IMAGE'], [2, 2, 0, 3, 1, 'MODEL']],
});

describe('a run of a model whose licence leaves out places', () => {
  const touched: string[] = [];
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'licence-regions-'));
  const record = path.join(project, 'media', 'project.json');
  let server: http.Server, url = '';
  beforeAll(async () => {
    server = http.createServer((request, response) => {
      const route = request.url!.split('?')[0]!;
      const answer = (value: unknown): void => { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify(value)); };
      request.resume().on('end', () => {
        if (route === '/object_info') return answer(NODES);
        if (route === '/templates/video_minimax_h3_t2v.json') return answer(graphOf('minimax_h3_int8.safetensors'));
        if (route === '/templates/plain.json') return answer(graphOf('other.safetensors'));
        const listed = TEMPLATES[/^\/templates\/(.+)\.json$/.exec(route)?.[1] ?? ''];
        if (listed) return answer(graphOf(listed));
        if (route.startsWith('/templates/')) { response.statusCode = 404; return response.end(); }
        touched.push(route);
        if (route === '/queue') return answer({ queue_running: [], queue_pending: [] });
        if (route === '/upload/image') return answer({ name: 'a.png', subfolder: 'agents-universe' });
        if (route === '/prompt') return answer({ prompt_id: 'p', node_errors: {} });
        if (route === '/history/p') return answer({ p: { status: { completed: true, status_str: 'success', messages: [] }, outputs: { 3: { images: [{ filename: 'x.png', subfolder: '', type: 'output' }] } } } });
        if (route === '/view') return response.end('a picture');
        return answer({ system: { comfyui_version: '0.49.0' } });
      });
    });
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    fs.writeFileSync(path.join(project, 'jar.png'), 'jar');
  });
  beforeEach(() => { touched.length = 0; fs.rmSync(path.join(project, 'media'), { recursive: true, force: true }); });
  afterAll(async () => { server.closeAllConnections(); await new Promise(done => server.close(done)); fs.rmSync(project, { recursive: true, force: true }); });

  const call = async (...argv: string[]): Promise<[number, string]> => {
    const lines: string[] = [];
    const code = await runMain([...argv, '--server', url, '--project', project], (line: string) => lines.push(line)) as number;
    return [code, lines.join('\n')];
  };
  const H3 = 'video_minimax_h3_t2v';
  const run = (...argv: string[]): Promise<[number, string]> => call('run', H3, '--file', 'jar.png', '--set', '3.text=a jar', '--licence', 'x', '--out', 'media/assets/a', ...argv);
  const save = (value: unknown): void => { fs.mkdirSync(path.dirname(record), { recursive: true }); fs.writeFileSync(record, typeof value === 'string' ? value : JSON.stringify(value)); };
  const saved = (): { triage: Record<string, unknown> } & Record<string, unknown> => JSON.parse(fs.readFileSync(record, 'utf8')) as { triage: Record<string, unknown> };
  const askBlock = (text: string): { question: string; options: unknown[] } => JSON.parse(/```ask-user\n([\s\S]*?)\n```/.exec(text)![1]!) as { question: string; options: unknown[] };

  it('refuses with the question, and uploads and queues nothing', async () => {
    const [code, text] = await run();
    expect(code).toBe(2);
    expect(askBlock(text)).toEqual(askFor(rules, h3, ['eu', 'uk', 'kr', 'us']));
    for (const part of ['word for word', 'through the lead', 'do not answer it yourself', 'language or address', 'is not a No', 'no legal advice', `answer ${H3} --region no`, '--region yes', '--region own-licence']) expect(text.toLowerCase(), part).toContain(part.toLowerCase());
    expect(touched).toEqual([]);
    expect(fs.existsSync(record)).toBe(false);
  });

  it.each(Object.keys(TEMPLATES))('asks before the official template %s', async name => {
    const [code, text] = await call('run', name, '--out', 'a');
    expect([code, text]).toEqual([2, expect.stringContaining('```ask-user')]);
    expect(touched).toEqual([]);
  });

  it('asks before it complains about a missing file or a sample text, and before a dry run', async () => {
    for (const argv of [['run', H3, '--out', 'a'], ['run', H3, '--file', 'jar.png', '--set', '3.text=a', '--out', 'a', '--dry-run']]) {
      const [code, text] = await call(...argv);
      expect([code, text]).toEqual([2, expect.stringContaining('```ask-user')]);
      expect(text).not.toMatch(/sample of the template|it needs --file|"workflow"|nobody here has checked/);
    }
    expect(touched).toEqual([]);
  });

  it('is caught when the user swaps a file in, and the answer command repeats that setting', async () => {
    const [code, text] = await call('run', 'plain', '--set', '2.unet_name=minimax_h3_int8.safetensors', '--out', 'a');
    expect([code, text]).toEqual([2, expect.stringContaining('answer plain --region no --set "2.unet_name=minimax_h3_int8.safetensors"')]);
    expect((await call('answer', 'plain', '--region', 'no', '--set', '2.unet_name=minimax_h3_int8.safetensors'))[0]).toBe(0);
  });

  it('never asks for a workflow without such files', async () => {
    const [code, text] = await call('run', 'plain', '--file', 'jar.png', '--set', '3.text=a', '--licence', 'x', '--out', 'media/assets/p');
    expect([code, text]).toEqual([0, expect.not.stringContaining('ask-user')]);
    expect(await call('answer', 'plain', '--region', 'no')).toEqual([2, expect.stringMatching(/nothing to record/)]);
    expect(fs.existsSync(record)).toBe(false);
  });

  it('runs after "no", which it writes once for the project', async () => {
    const [code, text] = await call('answer', H3, '--region', 'no');
    expect(code, text).toBe(0);
    expect(saved()).toEqual({ triage: { regionEuUkKr: 'no', regionUs: 'no', regionAnswer: { answeredBy: 'user', on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) as string, licence: h3.name } } });
    expect((await run())[0]).toBe(0);
    expect(touched).toContain('/prompt');
  });

  it('asks only about the USA when the other places have an answer', async () => {
    save({ triage: { video: { regionEuUkKr: 'no' } } });
    const [, text] = await run();
    expect(askBlock(text).question).toContain('Will this work be made, used or shown in the USA?');
  });

  it('refuses without a question after "yes", and names what to take', async () => {
    await call('answer', H3, '--region', 'yes');
    expect(saved().triage).toMatchObject({ regionEuUkKr: 'yes', regionUs: 'yes' });
    const [code, text] = await run();
    expect(code).toBe(2);
    expect(text).not.toContain('ask-user');
    for (const part of ['The user said the work is made, used or shown in', 'MiniMax H3 is not used', h3.instead!, 'clip-first-look', 'video_ltx2_5_t2v', 'only when the user says that they hold one', 'a request is not a licence']) expect(text.toLowerCase(), part).toContain(part.toLowerCase());
    expect(touched).toEqual([]);
  });

  it('marks only the places that the user named', async () => {
    expect((await call('answer', H3, '--region', 'yes', '--places', 'us'))[0]).toBe(0);
    expect(saved().triage).toMatchObject({ regionUs: 'yes', regionEuUkKr: 'no' });
    expect(await call('answer', H3, '--region', 'yes', '--places', 'mars')).toEqual([2, expect.stringContaining('--places')]);
    expect(await call('answer', H3, '--region', 'no', '--places', 'us')).toEqual([2, expect.stringContaining('--places')]);
    expect(await call('answer', H3, '--region', 'maybe')).toEqual([2, expect.stringContaining('--region')]);
  });

  it('records a licence of the user\'s own and leaves the region answers', async () => {
    save({ triage: { regionUs: 'yes' } });
    expect((await call('answer', H3, '--region', 'own-licence'))[0]).toBe(0);
    expect(saved().triage).toMatchObject({ regionUs: 'yes', ownLicences: [{ licence: h3.name, answeredBy: 'user' }] });
    expect(saved().triage).not.toHaveProperty('regionEuUkKr');
    expect((await run())[0]).toBe(0);
    // a later answer about the places takes the place of it
    await call('answer', H3, '--region', 'yes');
    expect((await run())[0]).toBe(2);
  });

  it('corrects an answer also where it stands under a modality, and keeps every other field', async () => {
    const before = { schemaVersion: 1, renderer: 'native', triage: { use: 'company', video: { regionUs: 'yes', pick: 'A' }, sound: { use: 'personal' } } };
    save(before);
    expect((await run())[0]).toBe(2);
    await call('answer', H3, '--region', 'no');
    const after = saved();
    expect(after).toEqual({ ...before, triage: { ...before.triage, video: { regionUs: 'no', pick: 'A' }, regionUs: 'no', regionEuUkKr: 'no', regionAnswer: expect.any(Object) as object } });
    expect((await run('--out', 'media/assets/c'))[0]).toBe(0);
  });

  it('reads a broken record as no answer and never writes over it', async () => {
    save('{ "triage": ');
    expect((await run())[1]).toContain('```ask-user');
    const [code, text] = await call('answer', H3, '--region', 'no');
    expect([code, text]).toEqual([2, expect.stringContaining('not valid JSON')]);
    expect(fs.readFileSync(record, 'utf8')).toBe('{ "triage": ');
  });

  it('does not write through a symbolic link', async context => {
    const target = path.join(project, 'elsewhere.json');
    fs.writeFileSync(target, '{}');
    fs.mkdirSync(path.dirname(record), { recursive: true });
    try { fs.symlinkSync(target, record); } catch { context.skip(); }
    expect(await call('answer', H3, '--region', 'no')).toEqual([2, expect.stringContaining('link')]);
    expect(fs.readFileSync(target, 'utf8')).toBe('{}');
  });

  it('shows the licence and whether the question is answered', async () => {
    const [code, text] = await call('show', H3);
    expect(code).toBe(0);
    expect(text).toContain(`licence: ${h3.name} (${h3.url})`);
    expect(text).toContain('the question where the work is made, used or shown comes first');
    await call('answer', H3, '--region', 'no');
    expect((await call('show', H3))[1]).toContain('the question where the work is made, used or shown is answered');
    expect((await call('show', 'plain'))[1]).not.toContain('made, used or shown');
  });
});

describe('the finder', () => {
  const find = async (job: string): Promise<string[]> => {
    const lines: string[] = [];
    await catalogMain(['find', job, '--offline', '--limit', '20'], (line: string) => lines.push(line));
    return lines.join('\n').split('\n');
  };
  const MARK = 'asks where the work is made, used or shown first';

  it('marks every H3 workflow that it lists, and no other', async () => {
    for (const job of ['image-to-video', 'first-last-frame']) {
      const rows = (await find(job)).filter(line => /^ {2}(OURS|PINNED|STANDARD)/.test(line));
      const h3Rows = rows.filter(line => line.includes(MARK));
      expect(h3Rows.length, job).toBeGreaterThan(1);
      for (const line of rows.filter(row => /ltx|wan/i.test(row.split(':')[0]!))) expect(line, job).not.toContain(MARK);
      for (const line of rows.filter(row => /video_(minimax_)?h3|pika_h3|fasth3/.test(row.split(':')[0]!))) expect(line, job).toContain(MARK);
    }
  });
});
