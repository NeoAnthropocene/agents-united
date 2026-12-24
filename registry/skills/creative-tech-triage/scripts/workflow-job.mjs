/**
 * The shared part of workflow-catalog.mjs and run-template.mjs (imported, never run alone): turns a workflow file of the
 * ComfyUI page into the job that ComfyUI's server takes, and says which of its model files the user has. No network, no files.
 */
export class Refusal extends Error {}

/** Drawn by the ComfyUI page itself, so the server does not list them. */
export const PAGE_NODES = new Set(['MarkdownNote', 'Note', 'Reroute', 'PrimitiveNode']);
const PRECISION = /(?:[-_.](?:fp(?:4|8|16|32)|bf16|int[48]|convrot|scaled|mixed|nvfp4|awq|w4a8|gptq|e4m3fn|e5m2|q\d(?:_k(?:_[sml])?)?|gguf))+(?=[-_.]|$)/gi;


const SIMPLE = new Set(['INT', 'FLOAT', 'STRING', 'BOOLEAN', 'COMBO', 'COLOR', 'BOUNDING_BOX', 'BOUNDING_BOXES', 'COLORS', 'CURVE', 'LOAD_3D', 'COMFY_DYNAMICCOMBO_V3']);
const AFTER = new Set(['fixed', 'increment', 'decrement', 'randomize']);
const UPLOAD = ['image_upload', 'video_upload', 'audio_upload', 'file_upload'];
export const MODEL_FILE = /\.(safetensors|gguf|ckpt|pth?|bin|onnx|sft)$/i;
/** They only show something on the page, so a job leaves them out when something else is saved. */
const VIEWER = /preview|compare|^CreateBoundingBoxes$/i;
/** A link is a list of two, so ComfyUI takes a value that is a list in this wrapper. */
const listed = value => (Array.isArray(value) ? { __value__: value } : value);
const MISSING = Symbol('missing');

export const baseName = file => file.split(/[\\/]/).at(-1);
export const stem = file => baseName(file).replace(/\.(safetensors|gguf|ckpt|pth?|bin|onnx)$/i, '').replace(PRECISION, '').toLowerCase();


// ------------------------------------------------------------------------------------------- from the page's format to a job

const linkOf = link => (Array.isArray(link) ? { id: link[0], from: link[1], slot: link[2], to: link[3] } : { id: link.id, from: link.origin_id, slot: link.origin_slot, to: link.target_id });
const specsOf = input => ['required', 'optional'].flatMap(kind => Object.entries(input?.[kind] ?? {}));
const isWidget = ([type, options]) => !options?.forceInput && (Array.isArray(type) || SIMPLE.has(type) || Boolean(options?.widgetType));
export const optionsOf = spec => (Array.isArray(spec?.[0]) ? spec[0] : spec?.[0] === 'COMBO' ? spec[1]?.options : undefined);
const sameType = (a = '*', b = '*') => a === '*' || b === '*' || String(a).split(',').some(type => String(b).split(',').includes(type));

const KINDS = { INT: 'number', FLOAT: 'number', BOOLEAN: 'boolean', STRING: 'string' };
const fits = ([type, options], value) => value === null || value === undefined || (KINDS[type] ? typeof value === KINDS[type] : type === 'COMFY_DYNAMICCOMBO_V3' ? options.options.some(option => option.key === value) : true);

/** The stored values of one node, by input name. Returns the specs too, because a choice can open more inputs, and the names whose value does not fit: then the order has changed. */
export function widgetsOf(node, definition) {
  const values = node.widgets_values ?? [];
  const named = {}, specs = {};
  if (!Array.isArray(values)) {
    for (const [name, spec] of specsOf(definition.input)) { specs[name] = spec; if (Object.hasOwn(values, name)) named[name] = values[name]; }
    return { named, specs, odd: [] };
  }
  let at = 0;
  const odd = [];
  const read = (input, prefix) => {
    for (const [name, spec] of specsOf(input)) {
      const key = prefix + name;
      specs[key] = spec;
      if (!isWidget(spec)) continue;
      if (at >= values.length) { // newer than the file: the page fills in the default too
        const value = spec[1]?.default ?? optionsOf(spec)?.[0] ?? (spec[0] === 'COMFY_DYNAMICCOMBO_V3' ? spec[1].options[0].key : undefined);
        if (value !== undefined) named[key] = value;
        continue;
      }
      named[key] = values[at++];
      if (!fits(spec, named[key])) odd.push(key);
      if (spec[0] === 'COMFY_DYNAMICCOMBO_V3') read(spec[1].options.find(option => option.key === named[key])?.inputs, `${key}.`);
      else if (AFTER.has(values[at]) && (spec[1]?.control_after_generate || ['seed', 'noise_seed'].includes(name))) at++;
      else if (UPLOAD.some(flag => spec[1]?.[flag]) && values[at] === 'image') at++;
    }
  };
  read(definition.input, '');
  // The file marks the inputs that hold a stored value. With values left over, one that this reading passed over has shifted all that follow.
  if (at < values.length) for (const { widget } of node.inputs ?? []) if (widget?.name in specs && !specs[widget.name][1]?.forceInput && !isWidget(specs[widget.name])) odd.push(widget.name);
  return { named, specs, odd };
}

/** The job that ComfyUI's server takes, with subgraphs opened (node "57" inside node "66" becomes "66:57"), and what can be set. */
export function toJob(workflow, nodes) {
  const graphs = new Map((workflow.definitions?.subgraphs ?? []).map(graph => [graph.id, graph]));
  const graph = {}, about = {}, problems = [];
  const scope = (source, prefix, parent, instance) => ({ source, prefix, parent, instance, byId: new Map(source.nodes.map(node => [node.id, node])), links: new Map((source.links ?? []).map(linkOf).map(link => [link.id, link])) });
  const off = node => node.mode === 2, skipped = node => node.mode === 4;

  /** What arrives over a link: [node, slot], { value }, MISSING, or undefined for "the node keeps its own value". */
  function arrives(at, linkId, depth = 0) {
    const link = at.links.get(linkId);
    if (!link || depth > 200) return MISSING;
    return leaves(at, link.from, link.slot, depth + 1);
  }
  function leaves(at, id, slot, depth) {
    if (at.parent && id === (at.source.inputNode?.id ?? -10)) {
      const port = at.source.inputs[slot];
      const outer = at.instance.inputs?.find(input => input.name === port.name);
      if (outer?.link != null) return arrives(at.parent, outer.link, depth);
      return Object.hasOwn(at.own, port.name) ? { value: at.own[port.name], port: port.label ?? port.name } : { value: stored(at, port), port: port.label ?? port.name };
    }
    const node = at.byId.get(id);
    if (!node || off(node)) return MISSING;
    if (node.type === 'Reroute') return node.inputs?.[0]?.link != null ? arrives(at, node.inputs[0].link, depth) : MISSING;
    if (node.type === 'PrimitiveNode') return { value: node.widgets_values?.[0] };
    if (skipped(node)) {
      const type = node.outputs?.[slot]?.type;
      const through = [node.inputs?.[slot], ...(node.inputs ?? [])].find(input => input?.link != null && sameType(input.type, type));
      return through ? arrives(at, through.link, depth) : MISSING;
    }
    if (graphs.has(node.type)) {
      const inner = open(at, node);
      const linkId = inner.source.outputs[slot]?.linkIds?.[0];
      return linkId == null ? MISSING : arrives(inner, linkId, depth);
    }
    return [at.prefix + id, slot];
  }
  /** An older file keeps the value of a subgraph's control inside, at the first node that the control leads to. */
  function stored(at, port) {
    for (const id of port.linkIds ?? []) {
      const target = at.byId.get(at.links.get(id)?.to);
      const name = target?.inputs?.find(input => input.link === id)?.widget?.name;
      if (name && nodes[target.type]) return widgetsOf(target, nodes[target.type]).named[name];
    }
    return undefined;
  }
  function open(at, node) {
    const inner = scope(graphs.get(node.type), `${at.prefix}${node.id}:`, at, node);
    inner.own = {};
    // Newer files keep the values of a subgraph's own controls on the node that uses it, in the order of its inputs.
    if (node.widgets_values?.length && !node.properties?.proxyWidgets) {
      const controls = inner.source.inputs.filter(port => (port.linkIds ?? []).some(id => {
        const link = inner.links.get(id);
        const target = link && inner.byId.get(link.to);
        return target?.inputs?.find(input => input.link === id)?.widget;
      }));
      if (controls.length === node.widgets_values.length) controls.forEach((port, i) => { inner.own[port.name] = node.widgets_values[i]; });
      else problems.push(`${at.prefix}${node.id}: ${node.widgets_values.length} stored values for ${controls.length} controls`);
    }
    return inner;
  }
  function walk(at) {
    for (const node of at.source.nodes) {
      if (off(node) || skipped(node) || PAGE_NODES.has(node.type)) continue;
      if (graphs.has(node.type)) { walk(open(at, node)); continue; }
      const key = at.prefix + node.id;
      const definition = nodes[node.type];
      if (!definition) { problems.push(`${key}: this ComfyUI has no node ${node.type}`); continue; }
      const { named, specs, odd } = widgetsOf(node, definition);
      if (odd.length) problems.push(`${key} ${node.type}: the stored value of ${odd.join(', ')} does not fit this ComfyUI`);
      const inputs = Object.fromEntries(Object.entries(named).map(([name, value]) => [name, listed(value)])), ports = {};
      for (const input of node.inputs ?? []) {
        if (input.link == null) continue;
        const value = arrives(at, input.link);
        if (Array.isArray(value)) inputs[input.name] = value;
        else if (value === MISSING) { if (!input.widget) delete inputs[input.name]; }
        else { ports[input.name] = value.port ?? null; if ('value' in value && value.value !== undefined) inputs[input.name] = listed(value.value); }
      }
      graph[key] = { class_type: node.type, inputs, _meta: { title: node.title ?? definition.display_name ?? node.type } };
      about[key] = { specs, ports, top: at.prefix === '', file: Object.keys(specs).find(name => UPLOAD.some(flag => specs[name][1]?.[flag])) ?? null };
    }
  }
  walk(scope(workflow, '', null, null));
  return { graph, about, problems };
}

/** Keeps what leads to a result: a loose node on the canvas, or the side of a switch that is not taken, needs no file and no check. */
export function prune(job, nodes) {
  for (const { class_type, inputs } of Object.values(job.graph)) {
    if (class_type !== 'ComfySwitchNode') continue;
    const on = Array.isArray(inputs.switch) ? job.graph[inputs.switch[0]]?.inputs.value : inputs.switch;
    const idle = on === true ? 'on_false' : on === false ? 'on_true' : null;
    if (Array.isArray(inputs[idle])) delete inputs[idle];
  }
  const keep = new Set();
  const visit = key => {
    if (keep.has(key) || !job.graph[key]) return;
    keep.add(key);
    for (const value of Object.values(job.graph[key].inputs)) if (Array.isArray(value) && value.length === 2 && typeof value[1] === 'number') visit(String(value[0]));
  };
  const ends = Object.keys(job.graph).filter(key => nodes[job.graph[key].class_type].output_node);
  const saves = ends.filter(key => !VIEWER.test(job.graph[key].class_type));
  const shows = ends.filter(key => !/compare/i.test(job.graph[key].class_type));
  for (const key of saves.length ? saves : shows.length ? shows : ends) visit(key);
  for (const key of Object.keys(job.graph)) if (!keep.has(key)) { delete job.graph[key]; delete job.about[key]; }
  return job;
}

/** The file itself, also from a subfolder, or the same model in another precision, the lightest first. */
function sameModel(options, file) {
  const light = name => ([/int8|int4/i, /fp8|nvfp4/i, /q\d/i].findIndex(pattern => pattern.test(name)) + 9) % 9;
  const models = options.filter(option => typeof option === 'string' && MODEL_FILE.test(option));
  return models.find(option => baseName(option) === baseName(file)) ?? models.filter(option => stem(option) === stem(file)).sort((a, b) => light(a) - light(b))[0];
}

/** Another model that does the same step, taken only when the user has it and not the one that is named. Its own licence is said with it. */
const STAND_INS = new Map([['birefnet.safetensors', { file: 'birefnet_v2_dis5k_bf16.safetensors', licence: 'DINOv3 License' }]]);

/** Every choice from a list must be in the user's list. Same file in a subfolder, or the same model in another precision, is taken. */
export function fitFiles(job) {
  const swapped = [], missing = [];
  for (const [key, node] of Object.entries(job.graph)) {
    for (const [name, value] of Object.entries(node.inputs)) {
      const options = optionsOf(job.about[key].specs[name]);
      if (!Array.isArray(options) || typeof value !== 'string' || name === job.about[key].file || options.includes(value)) continue;
      if (!MODEL_FILE.test(value)) { if (options.length) missing.push({ at: `${key}.${name}`, value }); continue; }
      const other = STAND_INS.get(baseName(value));
      const same = sameModel(options, value);
      const found = same ?? (other && options.find(option => typeof option === 'string' && baseName(option) === other.file));
      if (found) { node.inputs[name] = found; if (baseName(found) !== baseName(value)) swapped.push({ at: `${key}.${name}`, from: baseName(value), to: baseName(found), ...(same ? {} : { licence: other.licence }) }); }
      else missing.push({ at: `${key}.${name}`, value });
    }
  }
  return { swapped, missing };
}

export const fileInputs = job => Object.entries(job.about).filter(([, info]) => info.file).map(([key, info]) => ({ key, input: info.file, title: job.graph[key]._meta.title, now: job.graph[key].inputs[info.file] }));

/** Takes a file input out of the job ("--file 475=none"), where the node that uses it can do without. */
export function dropFile(job, key, nodes) {
  const uses = Object.values(job.graph).flatMap(node => Object.entries(node.inputs).filter(([, value]) => Array.isArray(value) && String(value[0]) === key).map(([name]) => ({ node, name })));
  const needed = uses.find(({ node, name }) => nodes[node.class_type].input?.required?.[name]);
  if (needed) throw new Refusal(`${needed.node.class_type} needs the file of ${key}`);
  for (const { node, name } of uses) delete node.inputs[name];
  delete job.graph[key];
  delete job.about[key];
}

/** What a job usually changes; model files, formats and sampler details only with `all`. */
const USUAL = /(^|[._])(text|prompt|value|seed|width|height|length|duration|seconds|megapixels|aspect_ratio|multiplier|longer_size|steps|strength|denoise|fps|frame_rate|batch_size|count|resolution|lyrics|tags|bpm|creativity)$/i;
export function controls(job, all = false) {
  return Object.entries(job.graph).flatMap(([key, node]) => Object.entries(node.inputs)
    .filter(([name, value]) => !Array.isArray(value) && name !== job.about[key].file && job.about[key].specs[name] && (all || ((job.about[key].top || Object.hasOwn(job.about[key].ports, name)) && USUAL.test(name))))
    .map(([name, value]) => ({ at: `${key}.${name}`, title: node._meta.title, port: job.about[key].ports[name] ?? null, value })));
}

/** The controls that hold a text of the template's maker: a run without a word of the user would make the maker's picture. */
export const sampleText = job => controls(job).filter(({ at, title, port, value }) => job.about[at.split('.')[0]].specs[at.slice(at.indexOf('.') + 1)][0] === 'STRING' && /\s/.test(String(value).trim()) && !/negative|system|template/i.test(`${title} ${port ?? ''} ${at}`)).map(({ at }) => at);

export function setValue(job, text) {
  const match = /^([\w:-]+?)\.([^=]+)=([\s\S]*)$/.exec(text);
  if (!match) throw new Refusal(`--set needs <node>.<input>=<value>, as "show" prints it: ${text.slice(0, 80)}`);
  const [, key, name, raw] = match;
  const spec = job.about[key]?.specs[name];
  if (!spec) throw new Refusal(`this workflow has no ${key}.${name}; run "show ... --all"`);
  if (name === job.about[key].file) throw new Refusal(`${key}.${name} takes a file: use --file ${key}=<path>`);
  const options = optionsOf(spec);
  let value = raw;
  if (spec[0] === 'INT' || spec[0] === 'FLOAT') {
    value = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(value) || (spec[0] === 'INT' && !Number.isInteger(value))) throw new Refusal(`${key}.${name} needs a number`);
    if (value < (spec[1]?.min ?? -Infinity) || value > (spec[1]?.max ?? Infinity)) throw new Refusal(`${key}.${name} must be between ${spec[1].min} and ${spec[1].max}`);
  } else if (spec[0] === 'BOOLEAN') {
    if (!['true', 'false'].includes(raw)) throw new Refusal(`${key}.${name} needs true or false`);
    value = raw === 'true';
  } else if (['BOUNDING_BOXES', 'COLORS'].includes(spec[0])) {
    try { value = JSON.parse(raw); } catch { value = null; }
    if (!Array.isArray(value)) throw new Refusal(`${key}.${name} takes a list in JSON`);
    value = listed(value);
  } else if (spec[0] === 'COMFY_DYNAMICCOMBO_V3') throw new Refusal(`${key}.${name} opens other inputs: change it on the ComfyUI page`);
  else if (Array.isArray(options)) {
    value = options.find(option => String(option) === raw) ?? (MODEL_FILE.test(raw) ? sameModel(options, raw) : undefined);
    if (value === undefined) throw new Refusal(`${key}.${name} takes one of: ${options.slice(0, 30).join(', ')}${options.length > 30 ? ', ...' : ''}`);
  }
  job.graph[key].inputs[name] = value;
  return { at: `${key}.${name}`, value };
}

/** Ready, or what is missing. `nodes` is the server's own list of node types (GET /object_info). */
/** With the settings of a tuned workflow of ours: a model that the user does not have is a missing file, anything else no longer fits. */
export function readiness(workflow, nodes, { set = [], without = [] } = {}) {
  const job = toJob(workflow, nodes);
  for (const text of set) {
    try { setValue(job, text); } catch (error) {
      const [, key, name, value] = /^([\d:]+)\.([^=]+)=([\s\S]*)$/.exec(text) ?? [];
      if (job.graph[key] && Object.hasOwn(job.graph[key].inputs, name) && MODEL_FILE.test(value)) job.graph[key].inputs[name] = value;
      else job.problems.push(error.message);
    }
  }
  prune(job, nodes);
  for (const key of without) if (job.about[key]?.file) dropFile(job, key, nodes);
  prune(job, nodes);
  const missingNodes = [...new Set(job.problems.map(problem => /has no node (.+)$/.exec(problem)?.[1]).filter(Boolean))];
  const { swapped, missing } = fitFiles(job);
  const links = new Map([workflow, ...(workflow.definitions?.subgraphs ?? [])].flatMap(graph => graph.nodes).flatMap(node => node.properties?.models ?? []).map(model => [model.name, model]));
  const missingFiles = [...new Map(missing.map(item => [item.value, { name: baseName(item.value), folder: links.get(baseName(item.value))?.directory ?? null, url: links.get(baseName(item.value))?.url ?? null }])).values()];
  const paidNodes = [...new Set(Object.values(job.graph).map(node => node.class_type).filter(type => nodes[type].api_node === true))];
  const state = missingNodes.length ? 'nodes missing' : job.problems.length ? 'does not fit this ComfyUI' : missingFiles.length ? 'files missing' : 'ready';
  return { state, missingNodes, missingFiles, paidNodes, otherPrecision: swapped.map(({ from, to, licence }) => ({ from, to, ...(licence ? { licence } : {}) })) };
}
