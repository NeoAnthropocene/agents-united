import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Tests for the two Ideogram 4.6 scripts in `registry/skills/generative-media-prompting/scripts/`:
 * `refit-ideogram-lora.mjs` (re-lays a diffusers LoRA for ComfyUI) and `run-ideogram.mjs` (runs one function on a local ComfyUI).
 * The run script is also driven end to end against a fake ComfyUI made with node:http on a free port.
 */

const SCRIPTS = path.resolve('registry/skills/generative-media-prompting/scripts');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Obj = Record<string, any>;
interface Tensor {
  dtype: string;
  shape: number[];
  data: Buffer;
}
interface RefitModule {
  readSafetensors: (file: Buffer) => Map<string, Tensor>;
  writeSafetensors: (tensors: Map<string, Tensor>) => Buffer;
  main: (argv: string[], print: (text: string) => void) => number;
}
interface Png {
  width: number;
  height: number;
  channels: number;
  data: Buffer;
}
interface RunModule {
  ENTRY: string;
  FUNCTIONS: Record<string, Obj>;
  LORAS: Record<string, Obj>;
  parseArgs: (argv: string[]) => { name: string; opts: Obj };
  localServer: (text: string) => string;
  licenceProblem: (dir: string) => string | null;
  readPrompt: (text: string | undefined, editing: boolean) => { prompt: string; json: boolean };
  withTrigger: (prompt: string, lora?: Obj) => string;
  imageSize: (file: Buffer) => { width: number; height: number };
  parseSize: (text: string) => { width: number; height: number };
  planRun: (name: string | undefined, opts: Obj) => Obj;
  findFiles: (plan: Obj, lists: (node: string, input: string) => string[]) => { files: Obj; loras: Obj[]; notes: string[] };
  buildGraph: (plan: Obj, found: Obj, uploads: string[], large?: boolean[]) => Record<string, { class_type: string; inputs: Obj }>;
  readPng: (file: Buffer) => Png;
  compare: (source: Png, result: Png) => Obj;
  checkResult: (plan: Obj, comparison: Obj | null) => string[];
  main: (argv: string[], print: (text: string) => void) => Promise<number>;
}

const load = async <T>(file: string): Promise<T> => (await import(pathToFileURL(path.join(SCRIPTS, file)).href)) as T;
const refit = await load<RefitModule>('refit-ideogram-lora.mjs');
const run = await load<RunModule>('run-ideogram.mjs');

const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()?.();
});
const tempDir = (): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ideogram-test-'));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const capture = (): { lines: string[]; print: (text: string) => void } => {
  const lines: string[] = [];
  return { lines, print: (text: string) => void lines.push(text) };
};

// ---------------------------------------------------------------------------------------------------------------- refit

type Matrix = number[][];
const tensorOf = (rows: Matrix): Tensor => ({ dtype: 'F32', shape: [rows.length, rows[0].length], data: Buffer.from(new Float32Array(rows.flat()).buffer) });
const matrixOf = (t: Tensor): Matrix => {
  const values = new Float32Array(t.data.buffer.slice(t.data.byteOffset, t.data.byteOffset + t.data.length));
  return Array.from({ length: t.shape[0] }, (_, r) => Array.from(values.subarray(r * t.shape[1], (r + 1) * t.shape[1])));
};
const matmul = (b: Matrix, a: Matrix): Matrix => b.map((row) => a[0].map((_, c) => row.reduce((sum, v, k) => sum + v * a[k][c], 0)));

const WIDTH = 6;
const ROWS = 4;
let counter = 1;
const filled = (rows: number, cols: number): Matrix => Array.from({ length: rows }, () => Array.from({ length: cols }, () => counter++));

interface Layer {
  A: Record<string, Matrix>;
  B: Record<string, Matrix>;
}
/** Two layers with distinct values everywhere; `ranks` are the ranks of q, k and v. */
function diffusersLora(ranks: number[]): { tensors: Map<string, Tensor>; layers: Layer[] } {
  const tensors = new Map<string, Tensor>();
  const layers: Layer[] = [];
  for (const layer of [0, 1]) {
    const entry: Layer = { A: {}, B: {} };
    ['to_q', 'to_k', 'to_v'].forEach((part, i) => {
      entry.A[part] = filled(ranks[i], WIDTH);
      entry.B[part] = filled(ROWS, ranks[i]);
    });
    entry.A['to_out.0'] = filled(2, ROWS);
    entry.B['to_out.0'] = filled(ROWS, 2);
    for (const part of Object.keys(entry.A)) {
      tensors.set(`transformer.layers.${layer}.attention.${part}.lora_A.weight`, tensorOf(entry.A[part]));
      tensors.set(`transformer.layers.${layer}.attention.${part}.lora_B.weight`, tensorOf(entry.B[part]));
    }
    layers.push(entry);
  }
  return { tensors, layers };
}

describe('refit-ideogram-lora', () => {
  const setup = (tensors: Map<string, Tensor>): { dir: string; input: string; output: string; bytes: Buffer } => {
    const dir = tempDir();
    const input = path.join(dir, 'in.safetensors');
    const bytes = refit.writeSafetensors(tensors);
    fs.writeFileSync(input, bytes);
    return { dir, input, output: path.join(dir, 'out.safetensors'), bytes };
  };

  it.each([
    ['equal ranks', [2, 2, 2]],
    ['ranks that differ between q, k and v', [2, 1, 3]],
  ])('re-lays the fused update exactly: %s', (_label, ranks) => {
    const { tensors, layers } = diffusersLora(ranks);
    const { input, output, bytes } = setup(tensors);
    const { lines, print } = capture();
    expect(refit.main([input, '--out', output], print)).toBe(0);
    expect(fs.readFileSync(input).equals(bytes)).toBe(true);

    const written = fs.readFileSync(output);
    const result = refit.readSafetensors(written);
    expect([...result.keys()].sort()).toEqual(
      [0, 1].flatMap((l) => ['qkv.lora_A', 'qkv.lora_B', 'o.lora_A', 'o.lora_B'].map((k) => `diffusion_model.layers.${l}.attention.${k}.weight`)).sort(),
    );
    expect(lines.join('\n')).toContain(createHash('sha256').update(written).digest('hex'));

    layers.forEach((layer, l) => {
      const base = `diffusion_model.layers.${l}.attention.`;
      const fusedA = matrixOf(result.get(`${base}qkv.lora_A.weight`) as Tensor);
      const fusedB = matrixOf(result.get(`${base}qkv.lora_B.weight`) as Tensor);
      const parts = ['to_q', 'to_k', 'to_v'];
      expect(fusedA).toEqual(parts.flatMap((p) => layer.A[p]));
      const expected = parts.flatMap((p) => matmul(layer.B[p], layer.A[p]));
      expect(matmul(fusedB, fusedA)).toEqual(expected);
      // each of the three row blocks of the fused product is exactly one part's own update
      parts.forEach((p, i) => expect(matmul(fusedB, fusedA).slice(i * ROWS, (i + 1) * ROWS)).toEqual(matmul(layer.B[p], layer.A[p])));
      expect(matrixOf(result.get(`${base}o.lora_A.weight`) as Tensor)).toEqual(layer.A['to_out.0']);
      expect(matrixOf(result.get(`${base}o.lora_B.weight`) as Tensor)).toEqual(layer.B['to_out.0']);
    });
  });

  it('accepts a matching SHA-256 pin in either case, and with no --out only reports', () => {
    const { tensors } = diffusersLora([2, 2, 2]);
    const { input, output, bytes } = setup(tensors);
    const pin = createHash('sha256').update(bytes).digest('hex');
    expect(refit.main([input, '--out', output, '--sha256', pin.toUpperCase()], capture().print)).toBe(0);
    expect(fs.existsSync(output)).toBe(true);
    const second = path.join(path.dirname(output), 'second.safetensors');
    const report = capture();
    expect(refit.main([input], report.print)).toBe(0);
    expect(fs.existsSync(second)).toBe(false);
    expect(report.lines.join('\n')).toContain('--out');
  });

  it('returns 0 and writes nothing for a file already in ComfyUI layout', () => {
    const comfy = new Map<string, Tensor>([
      ['diffusion_model.layers.0.attention.qkv.lora_A.weight', tensorOf([[1, 2]])],
      ['diffusion_model.layers.0.attention.qkv.lora_B.weight', tensorOf([[3], [4]])],
    ]);
    const { input, output } = setup(comfy);
    const { lines, print } = capture();
    expect(refit.main([input, '--out', output], print)).toBe(0);
    expect(fs.existsSync(output)).toBe(false);
    expect(lines.join('\n')).toMatch(/already in ComfyUI/);
  });

  describe('refuses with exit 2, writes no file and leaves the input as it was', () => {
    const cases: Array<[string, (t: Map<string, Tensor>) => Buffer | Map<string, Tensor>, string[]]> = [
      ['other keys', () => new Map([['model.something.weight', tensorOf([[1]])]]), []],
      [
        'a layer without to_k',
        (t) => new Map([...t].filter(([k]) => !(k.includes('layers.1.') && k.includes('to_k')))),
        [],
      ],
      ['a wrong SHA-256', (t) => t, ['--sha256', '0'.repeat(64)]],
      ['a truncated file', (t) => refit.writeSafetensors(t).subarray(0, refit.writeSafetensors(t).length - 5), []],
      ['a file that is no safetensors', () => Buffer.from('not a safetensors file at all'), []],
    ];
    it.each(cases)('%s', (_label, make, extra) => {
      const made = make(diffusersLora([2, 2, 2]).tensors);
      const dir = tempDir();
      const input = path.join(dir, 'in.safetensors');
      const bytes = Buffer.isBuffer(made) ? made : refit.writeSafetensors(made);
      fs.writeFileSync(input, bytes);
      const output = path.join(dir, 'out.safetensors');
      const { lines, print } = capture();
      expect(refit.main([input, '--out', output, ...extra], print)).toBe(2);
      expect(fs.existsSync(output)).toBe(false);
      expect(fs.readFileSync(input).equals(bytes)).toBe(true);
      expect(lines.join('\n')).toMatch(/^refused: /);
    });

    it('an output file that exists, which stays as it was', () => {
      const { input, output } = setup(diffusersLora([2, 2, 2]).tensors);
      fs.writeFileSync(output, 'keep me');
      expect(refit.main([input, '--out', output], capture().print)).toBe(2);
      expect(fs.readFileSync(output, 'utf8')).toBe('keep me');
    });

    it('a missing input and a call without arguments', () => {
      expect(refit.main([path.join(tempDir(), 'missing.safetensors')], capture().print)).toBe(2);
      expect(refit.main([], capture().print)).toBe(2);
    });
  });
});

// ------------------------------------------------------------------------------------------------------------ run-ideogram

const crc = (zlib as unknown as { crc32: (data: Buffer) => number }).crc32;
const chunk = (type: string, data: Buffer): Buffer => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc(body));
  return Buffer.concat([head, body, tail]);
};
const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};
/** An 8-bit PNG, every row filtered with the next type of `filters` (0 none, 1 sub, 2 up, 3 average, 4 paeth). */
function encodePng(width: number, height: number, channels: 3 | 4, pixel: (x: number, y: number, c: number) => number, filters: number[] = [0]): { file: Buffer; raw: Buffer } {
  const line = width * channels;
  const raw = Buffer.alloc(line * height);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < line; x += 1) raw[y * line + x] = pixel(Math.floor(x / channels), y, x % channels) & 255;
  const filtered = Buffer.alloc((line + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const f = filters[y % filters.length];
    filtered[y * (line + 1)] = f;
    for (let x = 0; x < line; x += 1) {
      const a = x >= channels ? raw[y * line + x - channels] : 0;
      const b = y ? raw[(y - 1) * line + x] : 0;
      const c = y && x >= channels ? raw[(y - 1) * line + x - channels] : 0;
      const predicted = [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][f];
      filtered[y * (line + 1) + 1 + x] = (raw[y * line + x] - predicted) & 255;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = channels === 3 ? 2 : 6;
  const file = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(filtered)), chunk('IEND', Buffer.alloc(0))]);
  return { file, raw };
}
const flatPng = (width: number, height: number, value: (x: number) => number): Buffer => encodePng(width, height, 3, (x) => value(x)).file;

function jpeg(width: number, height: number): Buffer {
  const app = Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]);
  const frame = Buffer.alloc(19);
  frame.set([0xff, 0xc0, 0x00, 0x11, 0x08]);
  frame.writeUInt16BE(height, 5);
  frame.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app, frame, Buffer.alloc(8)]);
}

const planFor = (name: string, ...argv: string[]): Obj => run.planRun(name, run.parseArgs([name, ...argv]).opts);
const EDIT = ['--prompt', 'Change the cup in image 1 to a mug', '--image', 'a.png'];

describe('run-ideogram: arguments, prompt and picture helpers', () => {
  it('parseArgs reads values, repeated --ref, flags and the negations', () => {
    const { name, opts } = run.parseArgs(['replace', '--prompt', 'p', '--ref', 'a.png', '--ref', 'b.png', '--draft', '--no-magic', '--no-snapback', '--dry-run', '--wait', '5']);
    expect(name).toBe('replace');
    expect(opts).toMatchObject({ prompt: 'p', ref: ['a.png', 'b.png'], draft: true, magic: false, snapback: false, 'dry-run': true, wait: '5', server: 'http://127.0.0.1:8188' });
    expect(run.parseArgs(['picture']).opts).toMatchObject({ draft: false, magic: undefined, snapback: undefined, ref: [] });
    expect(run.parseArgs(['skin', '--magic', '--snapback']).opts).toMatchObject({ magic: true, snapback: true });
  });

  it.each([
    [['replace', 'loose words'], /unexpected "loose words"/],
    [['replace', '--nonsense'], /unknown option --nonsense/],
    [['replace', '--prompt'], /--prompt needs a value/],
  ])('parseArgs refuses %j', (argv, message) => {
    expect(() => run.parseArgs(argv)).toThrow(message);
  });

  it('a JSON caption goes to the model as written, also where Magic Prompt is the default', () => {
    const { opts } = run.parseArgs(['light', '--image', 'a.png', '--prompt', '{"instruction_caption":{}}']);
    expect(run.planRun('light', opts)).toMatchObject({ magic: false, json: true });
  });

  it('a recoloured ground is no sign of a shifted picture', () => {
    const little = { unchangedPercent: 8, changedBoxPercent: null };
    expect(run.checkResult({ name: 'words', snapback: true }, little)).toEqual([]);
    expect(run.checkResult({ name: 'replace', snapback: true }, little)).toHaveLength(1);
  });

  it('parseArgs refuses a name that only exists on Object.prototype (--constructor)', () => {
    expect(() => run.parseArgs(['replace', '--constructor'])).toThrow(/unknown option/);
  });

  it.each([
    ['http://127.0.0.1:8188', 'http://127.0.0.1:8188'],
    ['http://localhost:9000/ignored', 'http://localhost:9000'],
    ['http://[::1]:8188', 'http://[::1]:8188'],
  ])('localServer accepts %s', (given, origin) => {
    expect(run.localServer(given)).toBe(origin);
  });

  it.each(['https://127.0.0.1:8188', 'http://192.168.1.5:8188', 'http://example.com', 'http://user@127.0.0.1:8188', 'http://127.0.0.1.evil.com', 'not a url'])('localServer refuses %s', (given) => {
    expect(() => run.localServer(given)).toThrow(/--server/);
  });

  describe('licenceProblem', () => {
    const projectWith = (content: string | null): string => {
      const dir = tempDir();
      if (content !== null) {
        fs.mkdirSync(path.join(dir, 'media'));
        fs.writeFileSync(path.join(dir, 'media', 'project.json'), content);
      }
      return dir;
    };
    const accepted = (...entries: Obj[]): string => JSON.stringify({ triage: { image: { licenceAccepted: entries } } });
    it.each([
      ['no file', null],
      ['not JSON', '{'],
      ['no acceptance', JSON.stringify({ triage: { image: {} } })],
      ['an acceptance of another entry', accepted({ entry: 'image.other', licence: 'x', on: '2026-01-01' })],
      ['an acceptance without a licence', accepted({ entry: 'image.a.ideogram-46.comfy', on: '2026-01-01' })],
      ['an acceptance with no valid date', accepted({ entry: 'image.a.ideogram-46.comfy', licence: 'x', on: 'yesterday' })],
    ])('names the problem for %s', (_label, content) => {
      expect(run.licenceProblem(projectWith(content))).toContain(run.ENTRY);
    });
    it('is satisfied by a valid acceptance, also after a byte order mark', () => {
      const entry = { entry: run.ENTRY, licence: 'Ideogram 4.6 licence', on: '2026-01-01' };
      expect(run.licenceProblem(projectWith(accepted({ entry: 'image.other', licence: 'x', on: '2026-01-01' }, entry)))).toBeNull();
      expect(run.licenceProblem(projectWith(`\uFEFF${accepted(entry)}`))).toBeNull();
    });
  });

  describe('readPrompt', () => {
    it('lets plain words pass trimmed', () => {
      expect(run.readPrompt('  hello world ', true)).toEqual({ prompt: 'hello world', json: false });
    });
    it('keeps a valid caption as compact JSON', () => {
      expect(run.readPrompt('{ "instruction_caption": "x" }', true)).toEqual({ prompt: '{"instruction_caption":"x"}', json: true });
      expect(run.readPrompt('{"compositional_deconstruction": {"a": 1}}', false).json).toBe(true);
    });
    it.each([
      ['empty', '  ', true, /empty/],
      ['undefined', undefined, false, /empty/],
      ['cut JSON', '{"instruction_caption": "cut off', true, /does not parse/],
      ['a picture caption given to an edit', '{"compositional_deconstruction": {}}', true, /instruction_caption/],
      ['an edit caption given to a new picture', '{"instruction_caption": "x"}', false, /compositional_deconstruction/],
    ])('refuses %s', (_label, text, editing, message) => {
      expect(() => run.readPrompt(text, editing)).toThrow(message);
    });
  });

  it('withTrigger adds the trigger once, at the start or the end', () => {
    expect(run.withTrigger('a face', run.LORAS.skin)).toBe('a face skntxtr');
    expect(run.withTrigger('a face skntxtr', run.LORAS.skin)).toBe('a face skntxtr');
    expect(run.withTrigger('a cut-out', run.LORAS.blend)).toBe('Blend the object into the image seamlessly. a cut-out');
    expect(run.withTrigger('plain', undefined)).toBe('plain');
    expect(run.withTrigger('plain', run.LORAS.draft)).toBe('plain');
  });

  it('imageSize reads PNG and JPEG headers and refuses anything else', () => {
    expect(run.imageSize(flatPng(7, 3, () => 0))).toEqual({ width: 7, height: 3 });
    expect(run.imageSize(jpeg(640, 480))).toEqual({ width: 640, height: 480 });
    expect(() => run.imageSize(Buffer.from('GIF89a......................'))).toThrow(/PNG or JPEG/);
    expect(() => run.imageSize(Buffer.alloc(3))).toThrow(/PNG or JPEG/);
  });

  it.each([['832x1248', 832, 1248], ['256x256', 256, 256], ['1440x1440', 1440, 1440]])('parseSize accepts %s', (text, width, height) => {
    expect(run.parseSize(text)).toEqual({ width, height });
  });
  it.each(['832', '832x', '100x100', '833x1248', '224x1024', '1600x1600', 'axb'])('parseSize refuses %s', (text) => {
    expect(() => run.parseSize(text)).toThrow(/--size/);
  });
});

describe('run-ideogram: planRun', () => {
  // expected: [snapback, magic with plain words, steps with --draft or null when --draft is refused, LoRA key]
  const EXPECTED: Record<string, [boolean, boolean, number | null, string | undefined]> = {
    replace: [true, false, null, undefined],
    outfit: [true, false, 2, undefined],
    words: [true, false, null, undefined],
    frame: [true, false, null, undefined],
    skin: [false, false, null, 'skin'],
    light: [false, true, null, undefined],
    restyle: [false, false, 2, undefined],
    blend: [true, false, null, 'blend'],
    picture: [false, true, 2, undefined],
  };

  it('has a row for every function of the script', () => {
    expect(Object.keys(run.FUNCTIONS).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each(Object.entries(EXPECTED))('%s: steps, Snapback, Magic Prompt and defaults', (name, [snapback, magic, draftSteps, lora]) => {
    const argv = name === 'picture' ? ['--prompt', 'A red poster'] : EDIT;
    const plan = planFor(name, ...argv);
    expect(plan).toMatchObject({ name, editing: name !== 'picture', draft: false, steps: 12, snapback, magic, seed: 1, json: false });
    expect(plan.strength).toBe(lora ? run.LORAS[lora].strength : undefined);
    expect(plan.size).toEqual(name === 'picture' ? { width: 832, height: 1248 } : null);
    if (draftSteps === null) expect(() => planFor(name, ...argv, '--draft')).toThrow(/no --draft/);
    else expect(planFor(name, ...argv, '--draft')).toMatchObject({ draft: true, steps: draftSteps });
  });

  it('lets the caller change Snapback, Magic Prompt, seed and size', () => {
    expect(planFor('replace', ...EDIT, '--no-snapback').snapback).toBe(false);
    expect(planFor('light', ...EDIT, '--no-magic').magic).toBe(false);
    expect(planFor('replace', ...EDIT, '--magic').magic).toBe(true);
    expect(planFor('picture', '--prompt', 'x', '--seed', '7', '--size', '1024x1024')).toMatchObject({ seed: 7, size: { width: 1024, height: 1024 } });
    expect(planFor('skin', ...EDIT, '--strength', '0.5').strength).toBe(0.5);
  });

  it('sends a JSON caption without Magic Prompt, and refuses --magic with one', () => {
    const caption = '{"compositional_deconstruction": {}}';
    expect(planFor('picture', '--prompt', caption)).toMatchObject({ json: true, magic: false });
    expect(() => planFor('picture', '--prompt', caption, '--magic')).toThrow(/leave --magic out/);
    const edit = '{"instruction_caption": "x"}';
    expect(planFor('replace', '--image', 'a.png', '--prompt', edit)).toMatchObject({ json: true, magic: false });
  });

  it('adds notes for a prompt without "image 1" and for words that work against skin', () => {
    expect(planFor('replace', '--image', 'a.png', '--prompt', 'swap the cup').notes.join()).toMatch(/image 1/);
    expect(planFor('skin', '--image', 'a.png', '--prompt', 'image 1 with flawless skin').notes.join()).toMatch(/flawless/);
    expect(planFor('replace', ...EDIT).notes).toEqual([]);
  });

  it.each([
    ['an unknown function', 'nonsense', EDIT, /unknown function/],
    ['--draft on replace', 'replace', [...EDIT, '--draft'], /delivery work/],
    ['--snapback on skin', 'skin', [...EDIT, '--snapback'], /without Snapback/],
    ['--snapback on picture', 'picture', ['--prompt', 'x', '--snapback'], /without Snapback/],
    ['a strength above the range', 'skin', [...EDIT, '--strength', '0.9'], /0\.45 to 0\.8/],
    ['a strength below the range', 'blend', [...EDIT, '--strength', '0.5'], /0\.7 to 1\.4/],
    ['a strength that is no number', 'skin', [...EDIT, '--strength', 'high'], /--strength/],
    ['a strength on a function without a LoRA', 'replace', [...EDIT, '--strength', '1'], /no LoRA/],
    ['a missing --image', 'replace', ['--prompt', 'image 1'], /needs --image/],
    ['--image on picture', 'picture', ['--prompt', 'x', '--image', 'a.png'], /new picture from words/],
    ['--ref on picture', 'picture', ['--prompt', 'x', '--ref', 'a.png'], /new picture from words/],
    ['an empty prompt', 'replace', ['--image', 'a.png'], /prompt is empty/],
    ['a negative seed', 'picture', ['--prompt', 'x', '--seed', '-1'], /--seed/],
    ['a seed with a fraction', 'picture', ['--prompt', 'x', '--seed', '1.5'], /--seed/],
    ['a bad size', 'picture', ['--prompt', 'x', '--size', '100x100'], /--size/],
  ])('refuses %s', (_label, name, argv, message) => {
    expect(() => planFor(name, ...argv)).toThrow(message);
  });

  it('refuses an unnamed function', () => {
    expect(() => run.planRun(undefined, run.parseArgs([]).opts)).toThrow(/unknown function/);
  });
});

const LISTS: Record<string, Record<string, string[]>> = {
  UNETLoader: { unet_name: ['ideogram/ideogram_4.6_int8_convrot.safetensors'] },
  CLIPLoader: { clip_name: ['qwen3vl_8b_int8_convrot.safetensors'] },
  VAELoader: { vae_name: ['flux2-vae.safetensors'] },
  LoraLoader: { lora_name: ['qwen3vl_8b_ideogram_4.6_magic_prompt_lora_bf16.safetensors'] },
  LoraLoaderModelOnly: { lora_name: ['ID46dev_NB3_000001400.safetensors', 'IG46_FUSION_v0.1.safetensors', 'ideogram_4.6_dev_dmd2_2steps_linoyts_comfyui.safetensors'] },
};
const listsOf = (changes: Record<string, string[]> = {}) => (node: string, input: string): string[] => changes[`${node}.${input}`] ?? LISTS[node]?.[input] ?? [];

describe('run-ideogram: findFiles', () => {
  it('finds files in a subfolder, with either kind of slash, and optional LoRAs', () => {
    const found = run.findFiles(planFor('skin', ...EDIT), listsOf({ 'UNETLoader.unet_name': ['sub\\dir\\ideogram_4.6_int8_convrot.safetensors'], 'LoraLoaderModelOnly.lora_name': ['loras\\ID46dev_NB3_000001400.safetensors'] }));
    expect(found.files).toEqual({ diffusion: 'sub\\dir\\ideogram_4.6_int8_convrot.safetensors', encoder: 'qwen3vl_8b_int8_convrot.safetensors', vae: 'flux2-vae.safetensors' });
    expect(found.loras).toEqual([{ key: 'skin', name: 'loras\\ID46dev_NB3_000001400.safetensors', strength: 0.75 }]);
    expect(found.notes).toEqual([]);
  });

  it('asks for the magic file only when Magic Prompt is on', () => {
    expect(run.findFiles(planFor('light', ...EDIT), listsOf()).files.magic).toContain('magic_prompt');
    expect(() => run.findFiles(planFor('light', ...EDIT), listsOf({ 'LoraLoader.lora_name': [] }))).toThrow(/magic_prompt_lora/);
    expect(run.findFiles(planFor('replace', ...EDIT), listsOf({ 'LoraLoader.lora_name': [] })).files.magic).toBeUndefined();
  });

  it('names every missing base file', () => {
    expect(() => run.findFiles(planFor('replace', ...EDIT), listsOf({ 'UNETLoader.unet_name': [], 'VAELoader.vae_name': [] }))).toThrow(/ideogram_4\.6_int8_convrot\.safetensors, flux2-vae\.safetensors.*image\.a\.ideogram-46\.comfy/);
  });

  it('runs without an optional LoRA with a note, and refuses without a required one', () => {
    const none = { 'LoraLoaderModelOnly.lora_name': [] };
    const skin = run.findFiles(planFor('skin', ...EDIT), listsOf(none));
    expect(skin.loras).toEqual([]);
    expect(skin.notes.join()).toContain('ID46dev_NB3_000001400.safetensors');
    expect(() => run.findFiles(planFor('blend', ...EDIT), listsOf(none))).toThrow(/needs the LoRA IG46_FUSION_v0\.1\.safetensors/);
  });

  it('adds the draft LoRA after the function LoRA, and names the refit script when only the original is there', () => {
    expect(run.findFiles(planFor('restyle', ...EDIT, '--draft'), listsOf()).loras).toEqual([{ key: 'draft', name: 'ideogram_4.6_dev_dmd2_2steps_linoyts_comfyui.safetensors', strength: 1 }]);
    const original = { 'LoraLoaderModelOnly.lora_name': ['x/ideogram_4.6_dev_dmd2_2steps_linoyts.safetensors'] };
    expect(() => run.findFiles(planFor('restyle', ...EDIT, '--draft'), listsOf(original))).toThrow(/refit-ideogram-lora\.mjs as ideogram_4\.6_dev_dmd2_2steps_linoyts_comfyui\.safetensors/);
    expect(() => run.findFiles(planFor('restyle', ...EDIT, '--draft'), listsOf({ 'LoraLoaderModelOnly.lora_name': [] }))).toThrow(/--draft needs the LoRA/);
  });
});

describe('run-ideogram: buildGraph', () => {
  const graphFor = (name: string, argv: string[], uploads: string[], large: boolean[] = []) => {
    const plan = planFor(name, ...argv);
    return { plan, graph: run.buildGraph(plan, run.findFiles(plan, listsOf()), uploads, large) };
  };
  const types = (g: Record<string, { class_type: string }>): string[] => Object.values(g).map((n) => n.class_type);

  it('skin: the LoRA is in the model chain, the trigger in the text, and there is no Snapback', () => {
    const { graph } = graphFor('skin', EDIT, ['agents-universe/a.png [temp]']);
    expect(graph.lora0.inputs).toMatchObject({ model: ['unet', 0], lora_name: 'ID46dev_NB3_000001400.safetensors', strength_model: 0.75 });
    expect(graph.guider.inputs.model).toEqual(['lora0', 0]);
    expect(graph.encode.inputs.text).toBe('Change the cup in image 1 to a mug skntxtr');
    expect(types(graph)).not.toContain('Ideogram46Snapback');
    expect(graph.back.inputs['resize_type.match']).toEqual(['load0', 0]);
    expect(graph.final.inputs.images).toEqual(['back', 0]);
  });

  it('replace with a reference: both pictures reach ReferenceMultiLatent in order, and Snapback restores from the source', () => {
    const { graph } = graphFor('replace', [...EDIT, '--ref', 'b.png'], ['up/a.png [temp]', 'up/b.png [temp]']);
    expect(graph.load0.inputs.image).toBe('up/a.png [temp]');
    expect(graph.load1.inputs.image).toBe('up/b.png [temp]');
    expect(graph.reference.inputs['images.image0']).toEqual(['fit0', 0]);
    expect(graph.reference.inputs['images.image1']).toEqual(['fit1', 0]);
    expect(graph.fit0.inputs.input).toEqual(['load0', 0]);
    expect(graph.fit1.inputs.input).toEqual(['load1', 0]);
    expect(graph.snapback.inputs.reference).toEqual(['load0', 0]);
    expect(graph.snapback.inputs.image).toEqual(['decode', 0]);
    expect(graph.final.inputs.images).toEqual(['snapback', 0]);
    expect(graph.sample.inputs.latent_image).toEqual(['reference', 2]);
    expect(graph.size.inputs.image).toEqual(['fit0', 0]);
  });

  it('light: Magic Prompt holds the LoRA on the text encoder only, and the sampler gets the model without it', () => {
    const { graph } = graphFor('light', EDIT, ['up/a.png [temp]']);
    expect(graph.magicLora.inputs).toMatchObject({ model: ['unet', 0], clip: ['clip', 0], strength_model: 0, strength_clip: 1 });
    expect(graph.magic.inputs).toMatchObject({ clip: ['magicLora', 1], prompt: 'Change the cup in image 1 to a mug', 'images.image1': ['load0', 0] });
    expect(graph.encode.inputs.text).toEqual(['magic', 0]);
    expect(graph.guider.inputs.model).toEqual(['unet', 0]);
    expect(types(graph)).not.toContain('LoraLoaderModelOnly');
    expect(types(graph)).not.toContain('Ideogram46Snapback');
  });

  it('picture: an empty latent of the size, no loaded picture, and the draft LoRA with 2 steps', () => {
    const { graph } = graphFor('picture', ['--prompt', '{"compositional_deconstruction": {}}', '--size', '1024x768', '--draft'], []);
    expect(graph.latent).toMatchObject({ class_type: 'EmptyFlux2LatentImage', inputs: { width: 1024, height: 768, batch_size: 1 } });
    expect(graph.sample.inputs.latent_image).toEqual(['latent', 0]);
    expect(graph.sigmas.inputs).toMatchObject({ steps: 2, width: 1024, height: 768 });
    expect(graph.guider.inputs.model).toEqual(['lora0', 0]);
    expect(types(graph)).not.toContain('LoadImage');
    expect(types(graph)).not.toContain('PreviewAny');
    expect(graph.source).toBeUndefined();
  });

  it('a large picture is scaled down before it is fitted, and the reference scales to 1 megapixel', () => {
    const { graph } = graphFor('replace', [...EDIT, '--ref', 'b.png'], ['up/a.png', 'up/b.png'], [true, true]);
    expect(graph.smaller0.inputs).toMatchObject({ input: ['load0', 0], resize_type: 'scale total pixels', 'resize_type.megapixels': 2 });
    expect(graph.smaller1.inputs['resize_type.megapixels']).toBe(1);
    expect(graph.fit0.inputs.input).toEqual(['smaller0', 0]);
    expect(graph.fit1.inputs.input).toEqual(['smaller1', 0]);
    expect(graph.snapback.inputs.reference).toEqual(['smaller0', 0]);
  });
});

describe('run-ideogram: PNG reading and comparison', () => {
  it.each([
    [0, 3],
    [1, 3],
    [2, 3],
    [3, 3],
    [4, 3],
    [0, 4],
    [1, 4],
    [2, 4],
    [3, 4],
    [4, 4],
  ] as Array<[number, 3 | 4]>)('readPng undoes filter type %i with %i channels', (filter, channels) => {
    const { file, raw } = encodePng(9, 6, channels, (x, y, c) => x * 31 + y * 57 + c * 101 + ((x * y) % 7) * 13, [filter]);
    const png = run.readPng(file);
    expect(png).toMatchObject({ width: 9, height: 6, channels });
    expect(png.data.equals(raw)).toBe(true);
  });

  it('readPng reads a picture that uses all five filters in turn', () => {
    const { file, raw } = encodePng(11, 10, 3, (x, y, c) => (x * x + y * 17 + c * 59) % 251, [0, 1, 2, 3, 4]);
    expect(run.readPng(file).data.equals(raw)).toBe(true);
  });

  it('readPng refuses what it cannot compare', () => {
    const { file } = encodePng(4, 4, 3, () => 1);
    const sixteen = Buffer.from(file);
    sixteen[24] = 16;
    const interlaced = Buffer.from(file);
    interlaced[28] = 1;
    const grey = Buffer.from(file);
    grey[25] = 0;
    for (const bad of [sixteen, interlaced, grey]) expect(() => run.readPng(bad)).toThrow(/8-bit RGB or RGBA/);
  });

  const png = (value: (x: number, y: number) => number, width = 8, height = 8): Png => run.readPng(encodePng(width, height, 3, (x, y) => value(x, y)).file);

  it('compare reports an unchanged picture, a changed half with its box, and a different size', () => {
    const source = png(() => 100);
    expect(run.compare(source, png(() => 100))).toEqual({ unchangedPercent: 100, changedBoxPercent: null });
    expect(run.compare(source, png((x) => (x >= 4 ? 250 : 100)))).toEqual({ unchangedPercent: 50, changedBoxPercent: { left: 50, top: 0, right: 100, bottom: 100 } });
    expect(run.compare(source, png(() => 100, 8, 16))).toEqual({ sizeDiffers: '8x8 to 8x16' });
  });

  it('compare treats a small colour drift as unchanged and a medium one as neither unchanged nor visible', () => {
    const source = png(() => 100);
    const drift = run.readPng(encodePng(8, 8, 3, (_x, _y, c) => (c === 0 ? 101 : 100)).file);
    expect(run.compare(source, drift).unchangedPercent).toBe(100);
    expect(run.compare(source, png(() => 110))).toEqual({ unchangedPercent: 0, changedBoxPercent: null });
  });

  it.each([
    ['nothing to check', { snapback: true }, null, []],
    ['a changed size', { snapback: true }, { sizeDiffers: '8x8 to 8x16' }, [/size changed/]],
    ['a restored source with Snapback', { snapback: true }, { unchangedPercent: 99.5 }, [/Snapback put the source back/]],
    ['an unchanged picture without Snapback', { snapback: false }, { unchangedPercent: 99.5 }, [/did not change/]],
    ['too little of the source back with Snapback', { snapback: true }, { unchangedPercent: 20 }, [/less than a third/]],
    ['little of the source back without Snapback', { snapback: false }, { unchangedPercent: 20 }, []],
    ['a good edit', { snapback: true }, { unchangedPercent: 60 }, []],
  ])('checkResult: %s', (_label, plan, comparison, expected) => {
    const checks = run.checkResult(plan, comparison as Obj | null);
    expect(checks).toHaveLength(expected.length);
    expected.forEach((pattern, i) => expect(checks[i]).toMatch(pattern as RegExp));
  });
});

// ------------------------------------------------------------------------------------------------------ end to end, fake ComfyUI

interface Fake {
  url: string;
  prompts: Obj[];
  uploads: string[];
}
interface FakeOptions {
  busy?: boolean;
  error?: boolean;
  result: Buffer;
  source: Buffer;
}

async function startFake(options: FakeOptions): Promise<Fake> {
  const fake: Fake = { url: '', prompts: [], uploads: [] };
  const names = (list: string[]): Obj => ({ input: { required: { x: [list] } } });
  const lists: Record<string, [string, string[]]> = {
    UNETLoader: ['unet_name', ['ideogram_4.6_int8_convrot.safetensors']],
    CLIPLoader: ['clip_name', ['qwen3vl_8b_int8_convrot.safetensors']],
    VAELoader: ['vae_name', ['flux2-vae.safetensors']],
    LoraLoader: ['lora_name', []],
    LoraLoaderModelOnly: ['lora_name', []],
  };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const json = (value: unknown): void => void res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
      const node = /^\/object_info\/(\w+)$/.exec(url.pathname)?.[1];
      if (node && lists[node]) {
        const [input, list] = lists[node];
        json({ [node]: { input: { required: { [input]: names(list).input.required.x } } } });
      } else if (url.pathname === '/queue') json({ queue_running: options.busy ? [[1]] : [], queue_pending: [] });
      else if (url.pathname === '/upload/image') {
        fake.uploads.push(body.toString('latin1').match(/filename="([^"]+)"/)?.[1] ?? '');
        json({ name: `up${fake.uploads.length}.png`, subfolder: 'agents-universe', type: 'temp' });
      } else if (url.pathname === '/prompt') {
        fake.prompts.push(JSON.parse(body.toString('utf8')) as Obj);
        json({ prompt_id: 'p1' });
      } else if (url.pathname === '/history/p1') {
        const messages = options.error
          ? [['execution_start', { timestamp: 1000 }], ['execution_error', { node_type: 'VAEDecode', exception_message: 'boom' }]]
          : [['execution_start', { timestamp: 1000 }], ['execution_success', { timestamp: 3500 }]];
        const image = (filename: string): Obj => ({ images: [{ filename, subfolder: '', type: 'temp' }] });
        json({ p1: { status: { status_str: options.error ? 'error' : 'success', messages }, outputs: { final: image('result.png'), source: image('source.png') } } });
      } else if (url.pathname === '/view') res.writeHead(200, { 'Content-Type': 'image/png' }).end(url.searchParams.get('filename') === 'source.png' ? options.source : options.result);
      else if (url.pathname === '/system_stats') json({ system: { comfyui_version: '9.9.9' } });
      else res.writeHead(404).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  cleanups.push(() => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }));
  fake.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return fake;
}

describe('run-ideogram: main against a fake ComfyUI', () => {
  const SOURCE = flatPng(8, 8, () => 100);
  const HALF_CHANGED = flatPng(8, 8, (x) => (x >= 4 ? 250 : 100));

  const project = (): string => {
    const dir = tempDir();
    fs.mkdirSync(path.join(dir, 'media'));
    fs.writeFileSync(path.join(dir, 'media', 'project.json'), JSON.stringify({ triage: { image: { licenceAccepted: [{ entry: run.ENTRY, licence: 'Ideogram 4.6 licence', on: '2026-01-01' }] } } }));
    fs.writeFileSync(path.join(dir, 'source.png'), SOURCE);
    return dir;
  };
  const argvFor = (dir: string, server: string, out = 'media/assets/out.png', ...more: string[]): string[] => [
    'replace', '--prompt', 'Change the cup in image 1 to a mug', '--image', 'source.png', '--out', out, '--project', dir, '--server', server, '--wait', '0', ...more,
  ];

  it('a good replace run writes the picture and the record, and returns 0', async () => {
    const fake = await startFake({ result: HALF_CHANGED, source: SOURCE });
    const dir = project();
    const { lines, print } = capture();
    expect(await run.main(argvFor(dir, fake.url), print)).toBe(0);
    const out = path.join(dir, 'media', 'assets', 'out.png');
    expect(fs.readFileSync(out).equals(HALF_CHANGED)).toBe(true);
    const record = JSON.parse(fs.readFileSync(path.join(dir, 'media', 'assets', 'out.run.json'), 'utf8')) as Obj;
    expect(record).toMatchObject({ function: 'replace', steps: 12, seed: 1, snapback: true, magicPrompt: false, comfyui: '9.9.9', seconds: 2.5, width: 8, height: 8, inputImages: ['source.png'], checks: [], notes: [] });
    expect(record.comparison.unchangedPercent).toBe(50);
    expect(fake.uploads).toEqual(['source.png']);
    expect(fake.prompts).toHaveLength(1);
    const graph = fake.prompts[0].prompt as Record<string, { class_type: string; inputs: Obj }>;
    expect(graph.snapback.class_type).toBe('Ideogram46Snapback');
    expect(graph.load0.inputs.image).toBe('agents-universe/up1.png [temp]');
    expect(lines.join('\n')).toContain('"out": "media/assets/out.png"');
  });

  it('a result identical to the source returns 1 and the message names Snapback', async () => {
    const fake = await startFake({ result: SOURCE, source: SOURCE });
    const dir = project();
    const { lines, print } = capture();
    expect(await run.main(argvFor(dir, fake.url), print)).toBe(1);
    expect(lines.join('\n')).toMatch(/LOOK AGAIN:.*Snapback/);
    expect(fs.existsSync(path.join(dir, 'media', 'assets', 'out.png'))).toBe(true);
  });

  it('a busy queue with --wait 0 returns 4 and posts no prompt', async () => {
    const fake = await startFake({ busy: true, result: HALF_CHANGED, source: SOURCE });
    const dir = project();
    const { lines, print } = capture();
    expect(await run.main(argvFor(dir, fake.url), print)).toBe(4);
    expect(lines.join('\n')).toMatch(/^busy: /);
    expect(fake.prompts).toHaveLength(0);
    expect(fake.uploads).toHaveLength(0);
    expect(fs.existsSync(path.join(dir, 'media', 'assets'))).toBe(false);
  });

  it('an execution_error returns 3 and writes no file', async () => {
    const fake = await startFake({ error: true, result: HALF_CHANGED, source: SOURCE });
    const dir = project();
    const { lines, print } = capture();
    expect(await run.main(argvFor(dir, fake.url), print)).toBe(3);
    expect(lines.join('\n')).toMatch(/failed: VAEDecode: boom/);
    expect(fs.existsSync(path.join(dir, 'media', 'assets', 'out.png'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'media', 'assets', 'out.run.json'))).toBe(false);
  });

  it('an output path outside the project, or one that exists, returns 2 before anything is sent', async () => {
    const fake = await startFake({ result: HALF_CHANGED, source: SOURCE });
    const dir = project();
    expect(await run.main(argvFor(dir, fake.url, '../elsewhere.png'), capture().print)).toBe(2);
    expect(fs.existsSync(path.join(dir, '..', 'elsewhere.png'))).toBe(false);
    expect(await run.main(argvFor(dir, fake.url, 'out.jpg'), capture().print)).toBe(2);
    fs.writeFileSync(path.join(dir, 'taken.png'), 'old');
    const { lines, print } = capture();
    expect(await run.main(argvFor(dir, fake.url, 'taken.png'), print)).toBe(2);
    expect(lines.join('\n')).toMatch(/exists/);
    expect(fs.readFileSync(path.join(dir, 'taken.png'), 'utf8')).toBe('old');
    expect(fake.prompts).toHaveLength(0);
  });

  it('a project without an accepted licence, and a non-local server, return 2', async () => {
    const fake = await startFake({ result: HALF_CHANGED, source: SOURCE });
    const dir = project();
    fs.rmSync(path.join(dir, 'media', 'project.json'));
    expect(await run.main(argvFor(dir, fake.url), capture().print)).toBe(2);
    expect(await run.main(argvFor(project(), 'http://example.com:8188'), capture().print)).toBe(2);
    expect(fake.prompts).toHaveLength(0);
  });

  it('no server returns 3', async () => {
    const probe = http.createServer();
    await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
    const port = (probe.address() as AddressInfo).port;
    await new Promise<void>((resolve) => probe.close(() => resolve()));
    const { lines, print } = capture();
    expect(await run.main(argvFor(project(), `http://127.0.0.1:${port}`), print)).toBe(3);
    expect(lines.join('\n')).toMatch(/^failed: no ComfyUI answers/);
  });

  it('list prints every function and returns 0', async () => {
    const { lines, print } = capture();
    expect(await run.main(['list'], print)).toBe(0);
    for (const name of Object.keys(run.FUNCTIONS)) expect(lines.join('\n')).toContain(name);
  });
});
