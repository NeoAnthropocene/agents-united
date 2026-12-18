#!/usr/bin/env node
/**
 * refit-ideogram-lora: re-lay an Ideogram 4.6 LoRA saved by diffusers so that ComfyUI applies it. Node 20+, built-ins only.
 *
 *   node refit-ideogram-lora.mjs <in.safetensors>                       report the layout, write nothing
 *   node refit-ideogram-lora.mjs <in.safetensors> --out <out.safetensors> [--sha256 <pin of the input>]
 *
 * Why: diffusers names the attention parts to_q, to_k and to_v; the model ComfyUI loads has one fused `qkv` weight. ComfyUI
 * then logs "lora key not loaded" for every key and renders as if the LoRA were absent, with no error. The fused update is the
 * same numbers in one place: A = [Aq; Ak; Av] stacked, B = diag(Bq, Bk, Bv), so B x A equals the three updates one under another.
 * No value is recomputed or rounded.
 *
 * Exit codes: 0 done or nothing to do, 2 refused (nothing was written).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ELEMENT_BYTES = { BF16: 2, F16: 2, F32: 4 };
const DIFFUSERS_KEY = /^transformer\.layers\.(\d+)\.attention\.(to_q|to_k|to_v|to_out\.0)\.lora_([AB])\.weight$/;
const COMFY_KEY = /^diffusion_model\.layers\.\d+\./;
const FUSED = ['to_q', 'to_k', 'to_v'];
const MAX_HEADER_BYTES = 100 * 1024 * 1024;

export class Refusal extends Error {}

/** @param {Buffer} file */
export function readSafetensors(file) {
  if (file.length < 8) throw new Refusal('not a safetensors file: too short');
  const size = Number(file.readBigUInt64LE(0));
  if (size > MAX_HEADER_BYTES || 8 + size > file.length) throw new Refusal('not a safetensors file: the header does not fit');
  let header;
  try {
    header = JSON.parse(file.subarray(8, 8 + size).toString('utf8'));
  } catch {
    throw new Refusal('not a safetensors file: the header is not JSON');
  }
  const tensors = new Map();
  for (const [name, t] of Object.entries(header)) {
    if (name === '__metadata__') continue;
    const [from, to] = t.data_offsets ?? [];
    const bytes = ELEMENT_BYTES[t.dtype] * (t.shape ?? []).reduce((a, b) => a * b, 1);
    if (!(bytes === to - from) || 8 + size + to > file.length) throw new Refusal(`tensor ${name}: size, shape and type do not agree`);
    tensors.set(name, { dtype: t.dtype, shape: t.shape, data: file.subarray(8 + size + from, 8 + size + to) });
  }
  return tensors;
}

/** @param {Map<string, {dtype: string, shape: number[], data: Buffer}>} tensors */
export function writeSafetensors(tensors) {
  const header = { __metadata__: { format: 'pt', refit: 'Ideogram 4.6 diffusers LoRA keys re-laid for ComfyUI (fused qkv)' } };
  let at = 0;
  for (const [name, t] of tensors) {
    header[name] = { dtype: t.dtype, shape: t.shape, data_offsets: [at, at + t.data.length] };
    at += t.data.length;
  }
  let json = JSON.stringify(header);
  json += ' '.repeat((8 - (Buffer.byteLength(json) % 8)) % 8);
  const size = Buffer.alloc(8);
  size.writeBigUInt64LE(BigInt(Buffer.byteLength(json)));
  return Buffer.concat([size, Buffer.from(json), ...[...tensors.values()].map((t) => t.data)]);
}

/** @returns {'comfyui' | 'diffusers' | 'other'} */
export function layoutOf(names) {
  const list = [...names];
  if (list.length && list.every((n) => DIFFUSERS_KEY.test(n))) return 'diffusers';
  if (list.length && list.every((n) => COMFY_KEY.test(n))) return 'comfyui';
  return 'other';
}

/** Re-lay every layer. Throws a Refusal rather than writing a file that is only partly right. */
export function refit(tensors) {
  const layers = new Map();
  for (const [name, t] of tensors) {
    const [, layer, part, side] = name.match(DIFFUSERS_KEY);
    if (t.shape.length !== 2) throw new Refusal(`tensor ${name}: expected two dimensions`);
    if (!layers.has(layer)) layers.set(layer, {});
    layers.get(layer)[part + side] = t;
  }
  const out = new Map();
  for (const [layer, p] of [...layers].sort((a, b) => a[0] - b[0])) {
    const base = `diffusion_model.layers.${layer}.attention.`;
    const a = FUSED.map((q) => p[`${q}A`]);
    const b = FUSED.map((q) => p[`${q}B`]);
    if ([...a, ...b].some((t) => !t)) throw new Refusal(`layer ${layer}: to_q, to_k and to_v are not all there`);
    const { dtype } = a[0];
    const width = a[0].shape[1];
    const rows = b[0].shape[0];
    if ([...a, ...b].some((t) => t.dtype !== dtype) || a.some((t) => t.shape[1] !== width) || b.some((t, i) => t.shape[0] !== rows || t.shape[1] !== a[i].shape[0]))
      throw new Refusal(`layer ${layer}: the parts do not share one type and shape`);
    const rank = a.reduce((sum, t) => sum + t.shape[0], 0);
    out.set(`${base}qkv.lora_A.weight`, { dtype, shape: [rank, width], data: Buffer.concat(a.map((t) => t.data)) });
    const e = ELEMENT_BYTES[dtype];
    const fused = Buffer.alloc(3 * rows * rank * e);
    let column = 0;
    b.forEach((t, i) => {
      const line = t.shape[1] * e;
      for (let r = 0; r < rows; r += 1) t.data.copy(fused, ((i * rows + r) * rank + column) * e, r * line, (r + 1) * line);
      column += t.shape[1];
    });
    out.set(`${base}qkv.lora_B.weight`, { dtype, shape: [3 * rows, rank], data: fused });
    if (Boolean(p['to_out.0A']) !== Boolean(p['to_out.0B'])) throw new Refusal(`layer ${layer}: to_out has only one side`);
    for (const side of ['A', 'B']) if (p[`to_out.0${side}`]) out.set(`${base}o.lora_${side}.weight`, p[`to_out.0${side}`]);
  }
  return out;
}

export function main(argv, print = console.log) {
  const args = [...argv];
  const take = (flag) => {
    const i = args.indexOf(flag);
    if (i < 0) return undefined;
    const [, value] = args.splice(i, 2);
    if (!value) throw new Refusal(`${flag} needs a value`);
    return value;
  };
  try {
    const out = take('--out');
    const pin = take('--sha256');
    if (args.length !== 1 || args[0].startsWith('--')) throw new Refusal('usage: refit-ideogram-lora.mjs <in.safetensors> [--out <out.safetensors>] [--sha256 <pin>]');
    const file = readFileSync(args[0]);
    if (pin && createHash('sha256').update(file).digest('hex') !== pin.toLowerCase()) throw new Refusal('the input does not match the given SHA-256');
    const tensors = readSafetensors(file);
    const layout = layoutOf(tensors.keys());
    if (layout === 'comfyui') {
      print(`${tensors.size} keys, already in ComfyUI's layout: use the file as it is`);
      return 0;
    }
    if (layout === 'other') throw new Refusal('these keys are neither an Ideogram 4.6 diffusers LoRA nor ComfyUI\'s layout');
    if (!out) {
      print(`${tensors.size} keys in diffusers' layout: ComfyUI loads none of them. Run again with --out <new file>`);
      return 0;
    }
    if (existsSync(out)) throw new Refusal('the output file exists; give a new name');
    const result = refit(tensors);
    const bytes = writeSafetensors(result);
    writeFileSync(out, bytes, { flag: 'wx' });
    print(`${tensors.size} keys re-laid as ${result.size}; ${bytes.length} bytes, SHA-256 ${createHash('sha256').update(bytes).digest('hex')}`);
    return 0;
  } catch (error) {
    if (!(error instanceof Refusal) && !['ENOENT', 'EEXIST', 'EISDIR', 'EACCES'].includes(error.code)) throw error;
    print(`refused: ${error.message}`);
    return 2;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
