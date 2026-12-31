/**
 * run-ideogram: one Ideogram 4.6 function on the user's running ComfyUI, with the settings of references/ideogram-playbook.md.
 * Node 20+, built-ins only. It starts, installs and downloads nothing, and talks only to this computer.
 *
 *   node run-ideogram.mjs list
 *   node run-ideogram.mjs <function> --prompt <text> --out <new.png> [--image <png|jpg>] [--ref <png|jpg>]... [--project <dir>]
 *        [--prompt-file <file>] [--seed <n>] [--draft] [--size <w>x<h>] [--strength <n>] [--magic | --no-magic]
 *        [--snapback | --no-snapback] [--wait <seconds>] [--server http://127.0.0.1:8188] [--dry-run]
 *
 * The graph uses only the nodes and values of the two pinned Comfy-Org templates of the stack entry, plus LoraLoaderModelOnly.
 * Beside the picture it writes <out>.run.json: what was sent, the times, and how much of the source came back unchanged.
 *
 * Exit codes: 0 made, 1 made but a check says look again, 2 refused (nothing ran), 3 ComfyUI failed or is not there, 4 ComfyUI is busy.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

export const ENTRY = 'image.a.ideogram-46.comfy';
export const BASE_FILES = {
  diffusion: ['UNETLoader', 'unet_name', 'ideogram_4.6_int8_convrot.safetensors'],
  encoder: ['CLIPLoader', 'clip_name', 'qwen3vl_8b_int8_convrot.safetensors'],
  vae: ['VAELoader', 'vae_name', 'flux2-vae.safetensors'],
  magic: ['LoraLoader', 'lora_name', 'qwen3vl_8b_ideogram_4.6_magic_prompt_lora_bf16.safetensors'],
};
/** Optional LoRAs: the user brings them. `trigger` is put into the prompt when it is missing. */
export const LORAS = {
  skin: { file: 'ID46dev_NB3_000001400.safetensors', strength: 0.75, range: [0.45, 0.8], trigger: 'skntxtr', where: 'end' },
  blend: { file: 'IG46_FUSION_v0.1.safetensors', strength: 1, range: [0.7, 1.4], trigger: 'Blend the object into the image seamlessly', where: 'start' },
  draft: { file: 'ideogram_4.6_dev_dmd2_2steps_linoyts_comfyui.safetensors', strength: 1, range: [1, 1], original: 'ideogram_4.6_dev_dmd2_2steps_linoyts.safetensors' },
};
const STEPS = 12;
const DRAFT_STEPS = 2;
/** The playbook as data. `lora: optional` runs without the file, `required` refuses without it. */
export const FUNCTIONS = {
  replace: { ask: 'put another object or product in the place of one in the picture', images: 1, snapback: true, magic: false, draft: false },
  outfit: { ask: 'other clothes on the same person, quick variations', images: 1, snapback: true, magic: false, draft: true },
  words: { ask: 'other words or a new colour in a finished design', images: 1, snapback: true, magic: false, draft: false },
  frame: { ask: 'an end frame: the same person a moment later', images: 1, snapback: true, magic: false, draft: false },
  skin: { ask: 'plastic or over-smoothed skin made natural', images: 1, snapback: false, magic: false, draft: false, lora: 'skin', loraUse: 'optional' },
  light: { ask: 'another light, weather or time of day for the whole picture', images: 1, snapback: false, magic: true, draft: false },
  restyle: { ask: 'the same picture in another technique', images: 1, snapback: false, magic: false, draft: true },
  blend: { ask: 'a pasted cut-out made part of the photo', images: 1, snapback: true, magic: false, draft: false, lora: 'blend', loraUse: 'required' },
  picture: { ask: 'a new picture or poster from words or a JSON caption', images: 0, snapback: false, magic: null, draft: true },
};
const EDIT_MAX_PIXELS = 2_100_000;
const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

export class Refusal extends Error {}
class ComfyError extends Error {}
class Busy extends Error {}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

export function parseArgs(argv) {
  const flags = { draft: false, 'dry-run': false, magic: undefined, snapback: undefined };
  const opts = { ref: [], wait: '300', server: 'http://127.0.0.1:8188', project: '.', ...flags };
  const valued = new Set(['prompt', 'prompt-file', 'out', 'image', 'ref', 'project', 'seed', 'size', 'strength', 'wait', 'server']);
  const [name, ...rest] = argv;
  for (let i = 0; i < rest.length; i += 1) {
    const key = rest[i].replace(/^--/, '');
    if (!rest[i].startsWith('--')) throw new Refusal(`unexpected "${rest[i]}": put the prompt in quotes after --prompt`);
    if (key === 'no-magic') opts.magic = false;
    else if (key === 'no-snapback') opts.snapback = false;
    else if (Object.hasOwn(flags, key)) opts[key] = true;
    else if (valued.has(key)) {
      const value = rest[(i += 1)];
      if (value === undefined) throw new Refusal(`--${key} needs a value`);
      if (key === 'ref') opts.ref.push(value);
      else opts[key] = value;
    } else throw new Refusal(`unknown option --${key}`);
  }
  return { name, opts };
}

/** Only this computer: a picture never leaves it through this script. */
export function localServer(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new Refusal(`--server is not an address: ${text}`);
  }
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username) throw new Refusal('--server must be a ComfyUI on this computer (http://127.0.0.1:<port>)');
  return url.origin;
}

/** The licence of the base model is accepted by the user and recorded by the lead; this script only reads the record. */
export function licenceProblem(projectDir) {
  const file = path.join(projectDir, 'media', 'project.json');
  let accepted;
  try {
    accepted = readJson(file)?.triage?.image?.licenceAccepted;
  } catch {
    accepted = null;
  }
  const ok = Array.isArray(accepted) && accepted.some((a) => a?.entry === ENTRY && a.licence && !Number.isNaN(Date.parse(a.on)));
  return ok ? null : `media/project.json holds no accepted licence for ${ENTRY}: the lead shows the user the licence (creative-tech-triage, references/asking.md) and records the answer under triage.image.licenceAccepted`;
}

/** Plain words pass as they are. JSON must parse and be the caption the job needs: the model renders a cut one without a word. */
export function readPrompt(text, editing) {
  const prompt = (text ?? '').trim();
  if (!prompt) throw new Refusal('the prompt is empty: give --prompt or --prompt-file');
  if (!/^[[{]/.test(prompt)) return { prompt, json: false };
  let caption;
  try {
    caption = JSON.parse(prompt);
  } catch (error) {
    throw new Refusal(`the JSON caption does not parse (${error.message})`);
  }
  if (editing && !caption.instruction_caption) throw new Refusal('a JSON caption for an edit has one key, "instruction_caption"');
  if (!editing && !caption.compositional_deconstruction) throw new Refusal('a JSON caption for a new picture needs "compositional_deconstruction"');
  return { prompt: JSON.stringify(caption), json: true };
}

export function withTrigger(prompt, lora) {
  if (!lora?.trigger || prompt.includes(lora.trigger)) return prompt;
  return lora.where === 'start' ? `${lora.trigger}. ${prompt}` : `${prompt} ${lora.trigger}`;
}

/** Width and height of a PNG or JPEG, from its own header. */
export function imageSize(file) {
  if (file.length > 24 && file.readUInt32BE(0) === 0x89504e47) return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
  if (file.length > 4 && file.readUInt16BE(0) === 0xffd8) {
    for (let at = 2; at + 9 < file.length && file[at] === 0xff; at += 2 + file.readUInt16BE(at + 2)) {
      const marker = file[at + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: file.readUInt16BE(at + 7), height: file.readUInt16BE(at + 5) };
    }
  }
  throw new Refusal('the picture is not a readable PNG or JPEG');
}

export function parseSize(text) {
  const m = /^(\d+)x(\d+)$/.exec(text);
  const [width, height] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
  if (!m || width % 32 || height % 32 || Math.min(width, height) < 256 || width * height > EDIT_MAX_PIXELS) throw new Refusal('--size is <width>x<height>, multiples of 32, sides from 256, at most 2 megapixels, for example 832x1248');
  return { width, height };
}

/** Everything that does not depend on the server: the function's settings with the caller's choices on top. */
export function planRun(name, opts) {
  const fn = FUNCTIONS[name];
  if (!fn) throw new Refusal(`unknown function "${name ?? ''}": one of ${Object.keys(FUNCTIONS).join(', ')}`);
  const editing = fn.images > 0;
  if (editing && !opts.image) throw new Refusal(`${name} needs --image, the picture to change`);
  if (!editing && (opts.image || opts.ref.length)) throw new Refusal('picture makes a new picture from words; use an edit function for --image or --ref');
  const draft = Boolean(opts.draft);
  if (draft && !fn.draft) throw new Refusal(`${name} is delivery work: no --draft (two steps moved the whole picture in our test)`);
  if (opts.snapback && !fn.snapback) throw new Refusal(`${name} runs without Snapback: it compares blurred colours, so it would put most of the source back`);
  const { prompt: given, json } = readPrompt(opts['prompt-file'] ? readFileSync(opts['prompt-file'], 'utf8').replace(/^\uFEFF/, '') : opts.prompt, editing);
  const magic = opts.magic ?? (json ? false : fn.magic ?? true);
  if (json && magic) throw new Refusal('a JSON caption goes to the model as written: leave --magic out');
  const seed = Number(opts.seed ?? 1);
  if (!Number.isSafeInteger(seed) || seed < 0) throw new Refusal('--seed is a whole number from 0');
  const notes = [];
  if (editing && !/image 1/i.test(given)) notes.push('the prompt does not say "image 1": name the picture you change, and what stays the same');
  if (name === 'skin' && /smooth|flawless|perfect|airbrush|softbox/i.test(given)) notes.push('words such as smooth, flawless or softbox work against natural skin: leave them out');
  const strength = opts.strength === undefined ? LORAS[fn.lora]?.strength : Number(opts.strength);
  if (opts.strength !== undefined) {
    const range = LORAS[fn.lora]?.range;
    if (!range) throw new Refusal(`${name} has no LoRA: leave --strength out`);
    if (!(strength >= range[0] && strength <= range[1])) throw new Refusal(`--strength for ${name} is ${range[0]} to ${range[1]}`);
  }
  return {
    name, editing, draft, magic, seed, strength, notes, json,
    prompt: given,
    steps: draft ? DRAFT_STEPS : STEPS,
    snapback: editing && (opts.snapback ?? fn.snapback),
    size: editing ? null : parseSize(opts.size ?? '832x1248'),
  };
}

const fileName = (p) => p.split(/[\\/]/).pop();

/** Find the files in ComfyUI's own lists, in whatever subfolder the user keeps them. `lists(node, input)` returns the names. */
export function findFiles(plan, lists) {
  const find = (node, input, file) => lists(node, input).find((n) => fileName(n) === file);
  const files = {};
  const missing = [];
  for (const [key, [node, input, file]] of Object.entries(BASE_FILES)) {
    if (key === 'magic' && !plan.magic) continue;
    files[key] = find(node, input, file);
    if (!files[key]) missing.push(file);
  }
  if (missing.length) throw new Refusal(`ComfyUI does not list ${missing.join(', ')}: fetch the entry ${ENTRY} with creative-tech-triage first`);
  const notes = [];
  const loras = [];
  const lora = (key) => find('LoraLoaderModelOnly', 'lora_name', LORAS[key].file);
  const { lora: own, loraUse } = FUNCTIONS[plan.name];
  if (own) {
    const name = lora(own);
    if (name) loras.push({ key: own, name, strength: plan.strength });
    else if (loraUse === 'required') throw new Refusal(`${plan.name} needs the LoRA ${LORAS[own].file}, which the user brings (references/ideogram-playbook.md)`);
    else notes.push(`the optional LoRA ${LORAS[own].file} is not there: ran on the base model alone`);
  }
  if (plan.draft) {
    const name = lora('draft');
    const { file, original, strength } = LORAS.draft;
    if (!name && find('LoraLoaderModelOnly', 'lora_name', original)) throw new Refusal(`only ${original} is there, and ComfyUI loads none of its keys: re-lay it once with scripts/refit-ideogram-lora.mjs as ${file}`);
    if (!name) throw new Refusal(`--draft needs the LoRA ${file} (references/ideogram-playbook.md): leave --draft out, 12 steps take seconds`);
    loras.push({ key: 'draft', name, strength });
  }
  return { files, loras, notes };
}

/** The API graph. `uploads` are ComfyUI's names of the pictures, `large[i]` says that picture i is above the edit size. */
export function buildGraph(plan, { files, loras }, uploads, large = []) {
  const g = {};
  const node = (id, type, inputs) => {
    g[id] = { class_type: type, inputs };
    return [id, 0];
  };
  let model = node('unet', 'UNETLoader', { unet_name: files.diffusion, weight_dtype: 'default' });
  const clip = node('clip', 'CLIPLoader', { clip_name: files.encoder, type: 'ideogram4', device: 'default' });
  const vae = node('vae', 'VAELoader', { vae_name: files.vae });
  loras.forEach((l, i) => {
    model = node(`lora${i}`, 'LoraLoaderModelOnly', { model, lora_name: l.name, strength_model: l.strength });
  });
  const resize = (id, input, type, more) => node(id, 'ResizeImageMaskNode', { input, resize_type: type, ...more, scale_method: 'lanczos' });
  const sources = uploads.map((image, i) => {
    const loaded = node(`load${i}`, 'LoadImage', { image });
    return large[i] ? resize(`smaller${i}`, loaded, 'scale total pixels', { 'resize_type.megapixels': i ? 1 : 2 }) : loaded;
  });
  const fitted = sources.map((s, i) => resize(`fit${i}`, s, 'stretch to multiple', { 'resize_type.multiple': 32 }));
  let width = plan.size?.width;
  let height = plan.size?.height;
  if (plan.editing) {
    node('size', 'GetImageSize', { image: fitted[0] });
    [width, height] = [['size', 0], ['size', 1]];
  }
  const first = loras.map((l) => LORAS[l.key]).find((l) => l.trigger);
  let text = plan.json ? plan.prompt : withTrigger(plan.prompt, first);
  if (plan.magic) {
    node('magicLora', 'LoraLoader', { model: ['unet', 0], clip, lora_name: files.magic, strength_model: 0, strength_clip: 1 });
    const pictures = Object.fromEntries(sources.map((s, i) => [`images.image${i + 1}`, s]));
    text = node('magic', 'Ideogram46MagicPrompt', { clip: ['magicLora', 1], prompt: text, seed: 42, max_length: 8192, temperature: 0.7, top_k: 20, top_p: 0.8, width, height, ...pictures });
    node('caption', 'PreviewAny', { source: text });
  }
  let positive = node('encode', 'CLIPTextEncode', { clip, text });
  let latent;
  if (plan.editing) {
    const pictures = Object.fromEntries(fitted.map((s, i) => [`images.image${i}`, s]));
    positive = node('reference', 'ReferenceMultiLatent', { positive, vae, resolution: 'keep resolution', ...pictures });
    latent = ['reference', 2];
  } else latent = node('latent', 'EmptyFlux2LatentImage', { width, height, batch_size: 1 });
  const samples = node('sample', 'SamplerCustomAdvanced', {
    noise: node('noise', 'RandomNoise', { noise_seed: plan.seed }),
    guider: node('guider', 'BasicGuider', { model, conditioning: positive }),
    sampler: node('sampler', 'KSamplerSelect', { sampler_name: 'euler' }),
    sigmas: node('sigmas', 'Ideogram4Scheduler', { steps: plan.steps, width, height, mu: 1.25, std: 2.25, alpha: 0.25 }),
    latent_image: latent,
  });
  let image = node('decode', 'VAEDecode', { samples, vae });
  if (plan.snapback) image = node('snapback', 'Ideogram46Snapback', { image, reference: sources[0], change_threshold: 15, blur: 8, feather: 60, shade_match: true });
  else if (plan.editing) image = resize('back', image, 'match size', { 'resize_type.match': sources[0], 'resize_type.crop': 'disabled' });
  node('final', 'PreviewImage', { images: image });
  if (plan.editing) node('source', 'PreviewImage', { images: sources[0] });
  return g;
}

/** Pixels of an 8-bit RGB or RGBA PNG without interlace, the kind ComfyUI writes. */
export function readPng(file) {
  const { width, height } = imageSize(file);
  const channels = { 2: 3, 6: 4 }[file[25]];
  if (file[24] !== 8 || !channels || file[28]) throw new Refusal('only 8-bit RGB or RGBA PNG without interlace can be compared');
  const parts = [];
  for (let at = 8; at + 8 <= file.length; ) {
    const length = file.readUInt32BE(at);
    if (file.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(file.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const line = width * channels;
  const out = Buffer.alloc(line * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (line + 1)];
    for (let x = 0; x < line; x += 1) {
      const a = x < channels ? 0 : out[y * line + x - channels];
      const b = y ? out[(y - 1) * line + x] : 0;
      const c = y && x >= channels ? out[(y - 1) * line + x - channels] : 0;
      const near = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
      const paeth = near[0] <= near[1] && near[0] <= near[2] ? a : near[1] <= near[2] ? b : c;
      out[y * line + x] = raw[y * (line + 1) + 1 + x] + [0, a, b, (a + b) >> 1, paeth][filter];
    }
  }
  return { width, height, channels, data: out };
}

/** How much came back as it was, and the box (percent of the picture) that holds the visible change. */
export function compare(source, result) {
  if (source.width !== result.width || source.height !== result.height) return { sizeDiffers: `${source.width}x${source.height} to ${result.width}x${result.height}` };
  const { width, height } = source;
  let same = 0;
  const box = { left: width, top: height, right: -1, bottom: -1 };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      let d = 0;
      for (let c = 0; c < 3; c += 1) d += Math.abs(source.data[i * source.channels + c] - result.data[i * result.channels + c]);
      if (d < 3) same += 1;
      else if (d > 45) {
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
        box.top = Math.min(box.top, y);
        box.bottom = Math.max(box.bottom, y);
      }
    }
  }
  const pct = (v, of) => Math.round((100 * v) / of);
  return {
    unchangedPercent: Math.round((1000 * same) / (width * height)) / 10,
    changedBoxPercent: box.right < 0 ? null : { left: pct(box.left, width), top: pct(box.top, height), right: pct(box.right + 1, width), bottom: pct(box.bottom + 1, height) },
  };
}

/** What the numbers can tell. Looking at the picture stays the caller's work. */
export function checkResult(plan, comparison) {
  if (!comparison) return [];
  if (comparison.sizeDiffers) return [`the size changed: ${comparison.sizeDiffers}`];
  if (comparison.unchangedPercent > 99) return [plan.snapback ? 'the edit is not in the picture: Snapback put the source back, or the model ignored the request. Run again with --no-snapback and the same seed' : 'the picture did not change: name the target and the change more exactly, or take another seed'];
  // `words` may recolour the whole ground, so a low figure says nothing there.
  if (plan.snapback && plan.name !== 'words' && comparison.unchangedPercent < 35) return ['less than a third of the source came back: the whole picture may have moved. Compare the outlines, and take another seed'];
  return [];
}

async function call(server, route, init) {
  let response;
  try {
    response = await fetch(server + route, { redirect: 'error', signal: AbortSignal.timeout(60_000), ...init });
  } catch (error) {
    throw new ComfyError(`no ComfyUI answers at ${server} (${error.cause?.code ?? error.message}): ask the user to start it`);
  }
  if (!response.ok) throw new ComfyError(`ComfyUI answered ${response.status} to ${route}: ${(await response.text()).slice(0, 600)}`);
  return response;
}
const callJson = async (...a) => (await call(...a)).json();
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function waitForQueue(server, seconds) {
  for (const until = Date.now() + seconds * 1000; ; await pause(2000)) {
    const q = await callJson(server, '/queue');
    if (!q.queue_running.length && !q.queue_pending.length) return;
    if (Date.now() >= until) throw new Busy(`ComfyUI is working on another job (${q.queue_running.length} running, ${q.queue_pending.length} waiting): try again later`);
  }
}

async function upload(server, file) {
  const form = new FormData();
  form.append('type', 'temp');
  form.append('subfolder', 'agents-universe');
  form.append('overwrite', 'true');
  form.append('image', new Blob([readFileSync(file)], { type: IMAGE_TYPES[path.extname(file).toLowerCase()] }), path.basename(file));
  const r = await callJson(server, '/upload/image', { method: 'POST', body: form });
  return `${r.subfolder}/${r.name} [temp]`;
}

async function execute(server, graph, limitMs = 15 * 60_000) {
  const { prompt_id: id } = await callJson(server, '/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: graph }) });
  for (const until = Date.now() + limitMs; Date.now() < until; await pause(400)) {
    const run = (await callJson(server, `/history/${id}`))[id];
    if (!run) continue;
    const times = Object.fromEntries(run.status.messages.map(([name, data]) => [name, data]));
    if (times.execution_error) {
      const { node_type: at, exception_message: what } = times.execution_error;
      throw new ComfyError(`${at}: ${String(what).slice(0, 600)}${at === 'Ideogram46MagicPrompt' ? ' (Magic Prompt wrote a broken caption: run again without it, with plain words or your own JSON caption)' : ''}`);
    }
    if (run.status.status_str === 'error') throw new ComfyError('ComfyUI stopped the run');
    if (times.execution_success) return { outputs: run.outputs, seconds: Math.round((times.execution_success.timestamp - times.execution_start.timestamp) / 100) / 10 };
  }
  throw new ComfyError(`no result after ${limitMs / 60_000} minutes`);
}

async function download(server, outputs, node) {
  const { filename, subfolder, type } = outputs[node].images[0];
  return Buffer.from(await (await call(server, `/view?${new URLSearchParams({ filename, subfolder, type })}`)).arrayBuffer());
}

const listText = () => Object.entries(FUNCTIONS)
  .map(([name, f]) => `${name.padEnd(8)} ${f.ask} (Snapback ${f.snapback ? 'on' : 'off'}${f.magic ? ', Magic Prompt on' : ''}${f.lora ? `, ${f.loraUse} LoRA` : ''}${f.draft ? ', --draft allowed' : ''})`)
  .join('\n');

async function run(argv, print) {
  const { name, opts } = parseArgs(argv);
  if (name === 'list') {
    print(listText());
    return 0;
  }
  const plan = planRun(name, opts);
  const server = localServer(opts.server);
  const project = path.resolve(opts.project);
  const problem = licenceProblem(project);
  if (problem) throw new Refusal(problem);
  if (!opts.out) throw new Refusal('--out names the new picture, for example media/assets/hero-edit-a1.png');
  const out = path.resolve(project, opts.out);
  const inside = path.relative(project, out);
  if (inside.startsWith('..') || path.isAbsolute(inside) || path.extname(out).toLowerCase() !== '.png') throw new Refusal('--out is a .png inside the project folder');
  const record = out.replace(/\.png$/i, '.run.json');
  if (existsSync(out) || existsSync(record)) throw new Refusal(`${inside} exists: never write over a picture, give the next attempt a new name`);
  const pictures = plan.editing ? [opts.image, ...opts.ref].map((p) => path.resolve(project, p)) : [];
  const large = pictures.map((p, i) => {
    if (!existsSync(p)) throw new Refusal(`picture ${i + 1} is not there`);
    if (!IMAGE_TYPES[path.extname(p).toLowerCase()]) throw new Refusal(`picture ${i + 1} must be a PNG or JPEG`);
    const { width, height } = imageSize(readFileSync(p));
    return width * height > EDIT_MAX_PIXELS;
  });
  const lists = new Map();
  for (const node of ['UNETLoader', 'CLIPLoader', 'VAELoader', 'LoraLoader', 'LoraLoaderModelOnly']) {
    const info = (await callJson(server, `/object_info/${node}`))[node]?.input?.required ?? {};
    lists.set(node, (input) => {
      const value = info[input];
      const options = Array.isArray(value?.[0]) ? value[0] : value?.[1]?.options;
      return Array.isArray(options) ? options : [];
    });
  }
  const found = findFiles(plan, (node, input) => lists.get(node)(input));
  const notes = [...plan.notes, ...found.notes];
  if (large[0]) notes.push('the picture is above 2 megapixels: it was edited, and comes back, at 2');
  const settings = { function: name, steps: plan.steps, seed: plan.seed, snapback: plan.snapback, magicPrompt: plan.magic, loras: found.loras.map(({ name: file, strength }) => ({ file: fileName(file), strength })) };
  if (opts['dry-run']) {
    print(JSON.stringify({ ...settings, notes }, null, 2));
    return 0;
  }
  await waitForQueue(server, Number(opts.wait) || 0);
  const uploads = [];
  for (const p of pictures) uploads.push(await upload(server, p));
  const graph = buildGraph(plan, found, uploads, large);
  const { outputs, seconds } = await execute(server, graph);
  const png = await download(server, outputs, 'final');
  const comparison = plan.editing ? compare(readPng(await download(server, outputs, 'source')), readPng(png)) : null;
  const checks = checkResult(plan, comparison);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, png, { flag: 'wx' });
  const system = (await callJson(server, '/system_stats')).system ?? {};
  const result = {
    ...settings, comfyui: system.comfyui_version ?? 'unknown', seconds, ...imageSize(png),
    prompt: plan.magic ? graph.magic.inputs.prompt : graph.encode.inputs.text,
    ...(plan.magic ? { caption: outputs.caption?.text?.[0] ?? null } : {}),
    inputImages: pictures.map((p) => path.basename(p)), comparison, checks, notes,
  };
  writeFileSync(record, `${JSON.stringify(result, null, 2)}\n`, { flag: 'wx' });
  const { prompt, caption, ...short } = result;
  print(JSON.stringify({ out: inside.replaceAll('\\', '/'), ...short }, null, 2));
  print(checks.length ? `LOOK AGAIN: ${checks.join('; ')}` : 'Now open the picture and compare it with the source: the numbers cannot see a lost reflection, a doubled object or a changed face.');
  return checks.length ? 1 : 0;
}

export async function main(argv, print = console.log) {
  try {
    return await run(argv, print);
  } catch (error) {
    if (error instanceof Busy) return print(`busy: ${error.message}`), 4;
    if (error instanceof ComfyError) return print(`failed: ${error.message}`), 3;
    if (!(error instanceof Refusal) && !['ENOENT', 'EEXIST', 'EISDIR', 'EACCES'].includes(error.code)) throw error;
    print(`refused: ${error instanceof Refusal ? error.message : `${error.code} while reading or writing a file`}`);
    return 2;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
