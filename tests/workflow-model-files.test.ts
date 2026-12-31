// Every model file that a shipped workflow names is a file that a package of a stack installs.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REFERENCES = path.resolve('registry/skills/creative-tech-triage/references');
const MODEL_FILE = /\.(safetensors|ckpt|pt|pth|gguf|bin|onnx)$/i;
// Files that a workflow names but no stack package lists under that exact name. The image and video workflows
// below are fitted at run time by workflow-job (fitFiles takes the same model in another precision that the
// stack installs, or names what is missing), so they need no hand edit. Nothing for 3D is allowed here: the
// 3D workflows are opened by hand in ComfyUI, so every name in them has to be a file a package fetches.
const FITTED_AT_RUN_TIME = new Set<string>([
  'seedvr2_7b_int8_convrot.safetensors',
  'minimax_h3_fl2v_turbo_8step_v1.2_768p_comfyui_bf16.safetensors',
  'minimax_h3_fun_controlnet_union_pruned_int8_convrot.safetensors',
  'minimax_h3_ref2v_turbo_8step_v1.1_768p_comfyui_bf16.safetensors',
  'minimax_h3_ref2va_pruned_int8_convrot.safetensors',
  'minimax_h3_video_vae_fp16.safetensors',
  'pika_h3_flex_fl2va_v1_bf16.safetensors',
  'qwen3vl_32b_minimax_h3_int8_convrot.safetensors',
  'rt_detr_v4-x-hgnet_fp16.safetensors',
  'sdpose_wholebody_fp16.safetensors',
]);

const walk = (value: unknown, found: Set<string>): void => {
  if (typeof value === 'string') { if (MODEL_FILE.test(value)) found.add(value); return; }
  if (Array.isArray(value)) { for (const item of value) walk(item, found); return; }
  if (value && typeof value === 'object') for (const item of Object.values(value)) walk(item, found);
};
// A file that no stack package holds may come with its own source in the workflow, as ComfyUI writes it
// (`properties.models`): a pinned address, the folder and the SHA-256. The finder prints the address when the file is missing.
interface ModelSource { name: string; url: string; directory: string; hash?: string; hash_type?: string }
interface GraphNode { properties?: { models?: ModelSource[] }; widgets_values?: unknown }
const sourcesIn = (file: string): ModelSource[] => {
  const workflow = JSON.parse(fs.readFileSync(path.join(REFERENCES, 'workflows', file), 'utf8')) as { nodes: GraphNode[] };
  return workflow.nodes.flatMap(node => node.properties?.models ?? []).filter(model => model.hash !== undefined);
};
const base = (file: string): string => file.replace(/\\/g, '/').split('/').pop() as string;

const stackFiles = (): Set<string> => {
  const files = new Set<string>();
  for (const name of fs.readdirSync(path.join(REFERENCES, 'stacks')).filter(file => file.endsWith('.json'))) {
    const found = new Set<string>();
    walk(JSON.parse(fs.readFileSync(path.join(REFERENCES, 'stacks', name), 'utf8')), found);
    for (const file of found) files.add(base(file));
  }
  return files;
};

describe('the model files of the shipped workflows', () => {
  const installed = stackFiles();
  const workflows = fs.readdirSync(path.join(REFERENCES, 'workflows')).filter(file => file.endsWith('.json') && !['jobs.json', 'standard.json', 'licence-regions.json'].includes(file));

  it('has stack files to compare with', () => {
    expect(installed.size).toBeGreaterThan(50);
    expect(workflows.length).toBeGreaterThan(0);
  });

  for (const file of workflows) {
    it(`${file} names only files that a stack package installs or that carry their own source`, () => {
      const named = new Set<string>();
      walk(JSON.parse(fs.readFileSync(path.join(REFERENCES, 'workflows', file), 'utf8')), named);
      const fitted = !file.startsWith('3d_');
      const sourced = new Set(sourcesIn(file).flatMap(model => [model.name, base(model.url)]));
      const missing = [...named].filter(name => !installed.has(base(name)) && !sourced.has(base(name)) && !(fitted && FITTED_AT_RUN_TIME.has(base(name))));
      expect(missing, `${file} names files that no stack package installs`).toEqual([]);
    });
  }

  it('gives the three files of the enlargers an address at a fixed revision, a folder and a checksum', () => {
    const all = [...sourcesIn('video_h3_long_take_chain_upscale.json'), ...sourcesIn('video_twice_as_large.json')];
    expect(all.map(model => `${model.directory}/${model.name}`).sort()).toEqual([
      'frame_interpolation/film_net_fp16.safetensors', 'latent_upscale_models/minimax_h3_latent_upscaler_3d_fp16.safetensors', 'upscale_models/4x_NMKD-Siax_200k.pth',
    ]);
    for (const model of all) {
      expect(model.url, model.name).toMatch(/^https:\/\/huggingface\.co\/[^/]+\/[^/]+\/resolve\/[0-9a-f]{40}\//);
      expect([model.hash_type, model.hash?.length], model.name).toEqual(['SHA256', 64]);
    }
  });
});
