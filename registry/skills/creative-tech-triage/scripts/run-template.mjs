/**
 * Run a ComfyUI workflow as it is: one of ours (references/workflows/*.json) or an official template of the user's ComfyUI.
 *
 *   node run-template.mjs show <workflow> [--all] [--server <url>]          what you can set, which files it takes, is it ready
 *   node run-template.mjs look <clip> [--out <name>] [--project <dir>]       size, length and sound of a clip, and six of its frames as one picture
 *   node run-template.mjs run <workflow> --out <new folder or name prefix in the project> [--file [<node>=]<path>]...
 *        [--file <node>=none]... [--set <node>.<input>=<value>]... [--seed <n>] [--licence "<licence on the model page>"] [--project <dir>]
 *        [--wait <seconds>] [--minutes <n>] [--sample-text] [--dry-run] [--server <url>]
 *   node run-template.mjs answer <workflow> --region no|yes|own-licence [--places <codes>] [--set <node>.<input>=<value>]... [--project <dir>]
 *
 * A model whose licence leaves out regions (references/workflows/licence-regions.json) is not run until the user has said
 * whether the work is made, used or shown there. "answer" writes that into media/project.json, only after the user's own words.
 * A name of our shelf ("enlarge-true-colour") is an official template with the settings that were tried here.
 * Beside a clip it puts a picture of six frames and says its size, its length and whether it has sound, for an agent without a player.
 * It keeps the nodes and settings of the workflow and changes only what you set. A model file that is not there is replaced by
 * the same model in another precision when the user has one; the record names it. It talks to ComfyUI on this computer only,
 * downloads and installs nothing, waits for other jobs and refuses paid nodes. Inputs go to ComfyUI's temp folder.
 * Exit codes: 0 done, 2 refused, 3 ComfyUI failed or does not answer, 4 ComfyUI is busy.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadCatalog, localServer } from './workflow-catalog.mjs';
import { graphStrings, licencesFor, loadRules, readTriage, recordAnswer, refusalText, stateOf } from './licence-regions.mjs';
import { Refusal, controls, dropFile, fileInputs, fitFiles, prune, sampleText, setValue, toJob } from './workflow-job.mjs';

const OURS = fileURLToPath(new URL('../references/workflows/', import.meta.url));
const WORDS = fileURLToPath(new URL('../../generative-media-prompting/references/local-scenarios.md', import.meta.url));
class ComfyError extends Error {}
class Busy extends Error {}

// --------------------------------------------------------------------------------------------------------------- the server

async function call(server, route, init) {
  let response;
  try { response = await fetch(server + route, { redirect: 'error', signal: AbortSignal.timeout(120_000), ...init }); } catch (error) {
    throw new ComfyError(`no ComfyUI answers at ${server} (${error.cause?.code ?? error.message}): ask the user to start it`);
  }
  return response;
}
async function callJson(server, route, init) {
  const response = await call(server, route, init);
  if (!response.ok) throw new ComfyError(`ComfyUI answered ${response.status} to ${route}: ${(await response.text()).slice(0, 900)}`);
  return response.json();
}
const pause = ms => new Promise(done => setTimeout(done, ms));

async function load(name, server) {
  if (!/^[\w.-]+$/.test(name)) throw new Refusal('name the workflow only, without a path');
  const tuned = loadCatalog().jobs.flatMap(job => job.ours ?? []).find(item => item.name === name);
  if (tuned) return { ...(await load(tuned.base, server)), name, shelf: 'ours', base: tuned.base, set: tuned.set, without: tuned.without, licence: tuned.licence };
  const plain = name.replace(/\.json$/, '');
  const own = path.join(OURS, `${plain}.json`);
  if (fs.existsSync(own) && !['jobs', 'standard', 'licence-regions'].includes(plain)) return { name: plain, shelf: 'ours', licence: loadCatalog().jobs.flatMap(job => job.ours ?? []).find(item => item.file === `${plain}.json`)?.licence, workflow: JSON.parse(fs.readFileSync(own, 'utf8')) };
  const response = await call(server, `/templates/${encodeURIComponent(plain)}.json`);
  if (!response.ok) throw new Refusal(`no workflow "${plain}": not one of ours, and this ComfyUI does not carry it (it may be newer than the install)`);
  const catalog = loadCatalog();
  const pinned = catalog.pinned.get(plain) ?? null;
  const known = catalog.templates.find(template => template.name === plain);
  return { name: plain, shelf: pinned ? 'pinned' : 'standard', entry: pinned?.entry ?? null, models: known?.models ?? [], workflow: await response.json() };
}

async function queueFree(server, seconds) {
  for (const until = Date.now() + seconds * 1000; ; await pause(2000)) {
    const queue = await callJson(server, '/queue');
    if (!queue.queue_running.length && !queue.queue_pending.length) return;
    if (Date.now() >= until) throw new Busy(`ComfyUI is working on another job (${queue.queue_running.length} running, ${queue.queue_pending.length} waiting): try again later or give --wait <seconds>`);
  }
}

async function upload(server, file) {
  const bytes = fs.readFileSync(file);
  const form = new FormData();
  form.append('type', 'temp');
  form.append('subfolder', 'agents-universe');
  form.append('overwrite', 'true');
  form.append('image', new Blob([bytes]), `${createHash('sha256').update(bytes).digest('hex').slice(0, 8)}${path.extname(file).toLowerCase()}`);
  const sent = await callJson(server, '/upload/image', { method: 'POST', body: form });
  return `${sent.subfolder}/${sent.name} [temp]`;
}

async function execute(server, graph, minutes) {
  const started = Date.now();
  const response = await call(server, '/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: graph }) });
  const answer = await response.json();
  const faults = Object.entries(answer.node_errors ?? {}).flatMap(([key, node]) => node.errors.map(error => `${key} ${node.class_type}: ${error.message}; ${error.details}`));
  if (!response.ok || faults.length) throw new ComfyError(`ComfyUI refused the workflow: ${answer.error?.message ?? ''} ${faults.slice(0, 6).join(' | ')}`.slice(0, 1500));
  for (const until = started + minutes * 60_000; Date.now() < until; await pause(500)) {
    const run = (await callJson(server, `/history/${answer.prompt_id}`))[answer.prompt_id];
    if (!run) continue;
    const failed = run.status.messages.find(([kind]) => kind === 'execution_error')?.[1];
    if (failed) throw new ComfyError(`${failed.node_id} ${failed.node_type}: ${String(failed.exception_message).slice(0, 700)}`);
    if (run.status.status_str === 'error') throw new ComfyError('ComfyUI stopped the run');
    if (run.status.completed) return { outputs: run.outputs, seconds: Math.round((Date.now() - started) / 100) / 10 };
  }
  throw new ComfyError(`no result after ${minutes} minutes; the job may still run in ComfyUI: the user can stop it there`);
}

// ---------------------------------------------------------------------------------------------------------- to look at a clip

/** Size, frames, length and sound of an MP4 or MOV file, read from its own boxes; null when it is another kind of file. */
export function clipFacts(bytes) {
  const boxes = (from, to) => {
    const found = [];
    for (let at = from; at + 8 <= to;) {
      let size = bytes.readUInt32BE(at), head = 8;
      if (size === 1 && at + 16 <= to) { size = Number(bytes.readBigUInt64BE(at + 8)); head = 16; }
      if (size === 0) size = to - at;
      if (size < head || at + size > to) return found;
      found.push({ type: bytes.toString('latin1', at + 4, at + 8), from: at + head, to: at + size });
      at += size;
    }
    return found;
  };
  const into = (box, ...types) => types.reduce((inner, type) => inner && boxes(inner.from, inner.to).find(item => item.type === type), box);
  const movie = into({ from: 0, to: bytes.length }, 'moov');
  if (!movie) return null;
  const tracks = boxes(movie.from, movie.to).filter(box => box.type === 'trak').map(box => {
    const media = into(box, 'mdia'), about = into(media, 'hdlr'), time = into(media, 'mdhd');
    return { box, time, sizes: into(media, 'minf', 'stbl', 'stsz'), kind: about ? bytes.toString('latin1', about.from + 8, about.from + 12) : '' };
  });
  const picture = tracks.find(track => track.kind === 'vide');
  const head = picture && into(picture.box, 'tkhd');
  if (!head || !picture.time || !picture.sizes) return null;
  const long = bytes[picture.time.from] === 1;
  const scale = bytes.readUInt32BE(picture.time.from + (long ? 20 : 12));
  const duration = long ? Number(bytes.readBigUInt64BE(picture.time.from + 24)) : bytes.readUInt32BE(picture.time.from + 16);
  return { width: bytes.readUInt32BE(head.to - 8) >>> 16, height: bytes.readUInt32BE(head.to - 4) >>> 16, frames: bytes.readUInt32BE(picture.sizes.from + 8), seconds: Math.round(duration / scale * 100) / 100, sound: tracks.some(track => track.kind === 'soun') };
}

/** ComfyUI itself opens the clip and lays six frames side by side: first, four between, last. */
async function lookAt(server, file, frames) {
  const graph = { load: { class_type: 'LoadVideo', inputs: { file: await upload(server, file) } }, parts: { class_type: 'GetVideoComponents', inputs: { video: ['load', 0] } } };
  const stitch = (image1, image2, direction) => ({ class_type: 'ImageStitch', inputs: { image1, image2, direction, match_image_size: true, spacing_width: 8, spacing_color: 'white' } });
  for (let i = 0; i < 6; i++) graph[`f${i}`] = { class_type: 'ImageFromBatch', inputs: { image: ['parts', 0], batch_index: Math.round(i * (frames - 1) / 5), length: 1 } };
  for (const [row, i] of [['a', 0], ['b', 3]]) { graph[`${row}1`] = stitch([`f${i}`, 0], [`f${i + 1}`, 0], 'right'); graph[row] = stitch([`${row}1`, 0], [`f${i + 2}`, 0], 'right'); }
  graph.all = stitch(['a', 0], ['b', 0], 'down');
  graph.small = { class_type: 'ImageScaleToTotalPixels', inputs: { image: ['all', 0], upscale_method: 'area', megapixels: 2, resolution_steps: 1 } };
  graph.show = { class_type: 'PreviewImage', inputs: { images: ['small', 0] } };
  const { outputs } = await execute(server, graph, 5);
  return Object.values(outputs).flatMap(output => Object.values(output).flat()).find(item => /\.png$/i.test(item?.filename ?? ''));
}

/** The rows of the scenario page that name this workflow: what the user said, the words that worked, what to look for. */
export function wordsThatWorked(name, page = WORDS) {
  if (!fs.existsSync(page)) return [];
  return fs.readFileSync(page, 'utf8').split(/\r?\n/).filter(line => line.startsWith('| ') && line.includes(`\`${name}\``)).flatMap(line => {
    const [said, , words, look] = line.slice(2, -2).split(' | ').map(cell => cell.trim());
    return look ? [`asked as: ${said}`, `words that worked: ${words}`, `look for: ${look}`] : [];
  });
}

// -------------------------------------------------------------------------------------------------------------- the command

const FLAGS = { all: true, 'dry-run': true, 'sample-text': true, out: false, file: false, set: false, seed: false, licence: false, project: false, wait: false, minutes: false, server: false, region: false, places: false };
export function parseRun(argv) {
  const opts = { file: [], set: [] }, words = [];
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { words.push(argv[i]); continue; }
    const key = argv[i].slice(2);
    if (!Object.hasOwn(FLAGS, key)) throw new Refusal(`unknown option ${argv[i]}`);
    if (FLAGS[key]) { opts[key] = true; continue; }
    if (argv[i + 1] === undefined) throw new Refusal(`${argv[i]} needs a value`);
    if (Array.isArray(opts[key])) opts[key].push(argv[++i]); else opts[key] = argv[++i];
  }
  if (words.length !== 2 || !['show', 'run', 'look', 'answer'].includes(words[0])) throw new Refusal('usage: run-template.mjs show <workflow> [--all] | look <clip> | answer <workflow> --region no|yes|own-licence | run <workflow> --out <name> [--file [<node>=]<path>] [--set <node>.<input>=<value>] [--seed <n>]');
  return { command: words[0], name: words[1], opts };
}

const number = (text, fallback, what) => {
  const value = Number(text ?? fallback);
  if (!Number.isFinite(value) || value < 0) throw new Refusal(`--${what} needs a number`);
  return value;
};
const short = value => { const text = JSON.stringify(value) ?? ''; return text.length > 160 ? `${text.slice(0, 160)}...` : text; };

async function fetchFile(server, item) {
  const response = await call(server, `/view?${new URLSearchParams({ filename: item.filename, subfolder: item.subfolder ?? '', type: item.type })}`);
  if (!response.ok) throw new ComfyError(`ComfyUI did not give back ${item.filename}`);
  return Buffer.from(await response.arrayBuffer());
}

/** Writes what the user answered about where the work is made, used or shown. */
function answerCommand(name, opts, rules, licences, print) {
  if (!licences.length) throw new Refusal(`${name} loads no model whose licence leaves out a region: there is nothing to record`);
  const { region } = opts;
  if (!['no', 'yes', 'own-licence'].includes(region)) throw new Refusal('--region needs no, yes or own-licence, as the user said it');
  const project = path.resolve(opts.project ?? '.');
  const triage = readTriage(project);
  const licence = licences.find(item => stateOf(rules, item, triage).state !== 'run') ?? licences[0];
  const places = opts.places?.split(',').map(code => code.trim().toLowerCase());
  if (places && (region !== 'yes' || places.some(code => !licence.excludesRegions.includes(code) || !rules.regions[code]))) throw new Refusal(`--places goes with --region yes and takes: ${licence.excludesRegions.join(',')}`);
  recordAnswer(project, { rules, licence, region, places, on: new Date().toISOString().slice(0, 10) });
  const after = stateOf(rules, licence, readTriage(project));
  print(`written to media/project.json for ${licence.name}: ${region}${places ? ` (${places.join(', ')})` : ''}`);
  print(after.state === 'run' ? `${licence.model} can be used in this project: run it again.` : after.state === 'ask' ? 'One part of the question is still open: run it again.' : refusalText(rules, licence, after, `run-template.mjs answer ${name}`));
  return 0;
}

/** A clip that the user gave: its facts, and six frames to open. */
async function lookCommand(clip, opts, server, print) {
  const project = path.resolve(opts.project ?? '.');
  const file = path.resolve(project, clip);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Refusal(`no such file: ${path.basename(file)}`);
  const facts = /\.(mp4|mov)$/i.test(file) ? clipFacts(fs.readFileSync(file)) : null;
  if (!facts) throw new Refusal('look reads an MP4 or MOV clip; open a picture yourself');
  const sheet = `${path.resolve(project, opts.out ?? clip.replace(/\.\w+$/, ''))}.look.png`;
  const named = path.relative(project, sheet).replaceAll('\\', '/');
  if (named.startsWith('..') || path.isAbsolute(named)) throw new Refusal('the picture must be inside the project folder: name it with --out');
  print(`${facts.width}x${facts.height}, ${facts.seconds} seconds, ${facts.frames} frames (${Math.round(facts.frames / facts.seconds * 10) / 10} a second), ${facts.sound ? 'with' : 'no'} sound`);
  await queueFree(server, number(opts.wait, 0, 'wait'));
  const picture = await fetchFile(server, await lookAt(server, file, facts.frames));
  fs.mkdirSync(path.dirname(sheet), { recursive: true });
  fs.writeFileSync(sheet, picture);
  print(`${named}: six frames, first to last, left to right, at ${[0, 1, 2, 3, 4, 5].map(i => Math.round(i * facts.seconds / 5 * 10) / 10).join(', ')} seconds. Open it.`);
  return 0;
}

async function act(argv, print) {
  const { command, name, opts } = parseRun(argv);
  const server = localServer(opts.server ?? 'http://127.0.0.1:8188');
  if (command === 'look') return lookCommand(name, opts, server, print);
  const nodes = await callJson(server, '/object_info');
  const source = await load(name, server);
  const job = toJob(source.workflow, nodes);
  let tuned = [];
  try { tuned = (source.set ?? []).map(text => setValue(job, text)); } catch (error) { throw new Refusal(`${source.name} no longer fits the template ${source.base} of this ComfyUI: ${error.message}`); }
  const changes = [...tuned, ...opts.set.map(text => setValue(job, text))];
  const none = [...(source.without ?? []), ...opts.file.flatMap(text => /^([\d:]+)=none$/.exec(text)?.[1] ?? [])];
  prune(job, nodes);
  for (const key of none) {
    if (!job.about[key]?.file) throw new Refusal(`${source.name} takes no file at ${key}`);
    dropFile(job, key, nodes);
  }
  prune(job, nodes); // after the settings: a switch decides which models and files are needed at all
  for (const { at } of changes) if (!job.graph[at.slice(0, at.indexOf('.'))]) throw new Refusal(`${at} has no effect: with these settings the workflow does not use that part`);
  const paid = [...new Set(Object.values(job.graph).map(node => node.class_type).filter(type => nodes[type].api_node))];
  const { swapped, missing } = fitFiles(job);
  const files = fileInputs(job);
  const texts = sampleText(job);
  const rules = loadRules();
  const licences = licencesFor(rules, graphStrings(job.graph));
  if (command === 'answer') return answerCommand(name, opts, rules, licences, print);
  const triage = licences.length ? readTriage(path.resolve(opts.project ?? '.')) : undefined;
  if (command === 'show') {
    print(`${source.name}: ${source.shelf}${source.base ? `, ${source.base} with ${source.set.join(', ')}` : ''}${source.entry ? `, entry ${source.entry}` : ''}`);
    if (source.licence && !licences.some(item => item.name === source.licence)) print(`  licence: ${source.licence}`);
    for (const licence of licences) {
      print(`  licence: ${licence.name} (${licence.url})`);
      print(`  ${licence.model}: the question where the work is ${licence.counts} ${stateOf(rules, licence, triage).state === 'ask' ? 'comes first: "run" prints it' : 'is answered'}`);
    }
    for (const problem of job.problems) print(`  PROBLEM ${problem}`);
    if (paid.length) print(`  PAID SERVICE nodes, this script does not run them: ${paid.join(', ')}`);
    for (const item of missing) print(`  MISSING ${item.at} ${item.value}`);
    for (const item of swapped) print(`  uses ${item.to} in place of ${item.from}${item.licence ? ` (${item.licence})` : ''}`);
    for (const item of files) print(`  --file ${item.key}=<path>    ${item.title}`);
    for (const item of controls(job, opts.all)) print(`  --set ${item.at}=${short(item.value)}    ${item.title}${item.port ? `, shown as "${item.port}"` : ''}`);
    for (const line of wordsThatWorked(source.name)) print(`  ${line}`);
    if (files.some(item => /clip|video/i.test(item.title))) print('  A clip goes in: "run-template.mjs look <clip>" shows its size, its length and six frames');
    if (!opts.all) print('  More settings, with the model files and formats: show ... --all');
    print(`  Then: run-template.mjs run ${source.name}${files.map(item => ` --file ${item.key}=<path>`).join('')}${texts.map(at => ` --set "${at}=<your words>"`).join('')} --seed 1 --out media/assets/<name>-a1${source.shelf === 'standard' ? ' --licence "<read on the model page>"' : ''}`);
    return 0;
  }
  // First of all, so that it is the first thing the agent hears: an answer that rules the model out, else the open question.
  const stops = licences.map(licence => ({ licence, ...stateOf(rules, licence, triage) })).filter(item => item.state !== 'run').sort((a, b) => Number(b.state === 'refused') - Number(a.state === 'refused'));
  if (stops.length) {
    const sets = opts.set.filter(text => licencesFor(rules, [text.slice(text.indexOf('=') + 1)]).length).map(text => ` --set "${text}"`).join('');
    const where = opts.project ? ` --project "${opts.project}"` : '';
    throw new Refusal(refusalText(rules, stops[0].licence, stops[0], `run-template.mjs answer ${name}`, `${sets}${where}`));
  }
  if (job.problems.length) throw new Refusal(`this ComfyUI cannot run it as it is: ${job.problems.slice(0, 5).join('; ')}`);
  if (paid.length) throw new Refusal(`it calls a paid service (${paid.join(', ')}): that is option B, and the user runs it`);
  if (source.shelf === 'standard' && source.models.some(model => model !== 'None') && !opts.licence?.trim()) throw new Refusal(`nobody here has checked the licence of ${source.models.join(', ')}: read it on the model page, see that this job is allowed, and give it with --licence "<name>"`);
  const sample = texts.filter(at => !changes.some(change => change.at === at));
  if (texts.length && sample.length === texts.length && !opts['sample-text']) throw new Refusal(`its text is still the sample of the template: give yours with ${sample.map(at => `--set "${at}=<text>"`).join(' or ')} (or --sample-text to keep it)`);
  if (opts.seed !== undefined) {
    const seed = number(opts.seed, 0, 'seed');
    for (const [key, node] of Object.entries(job.graph)) for (const input of ['seed', 'noise_seed']) if (typeof node.inputs[input] === 'number') { node.inputs[input] = seed; changes.push({ at: `${key}.${input}`, value: seed }); }
  }
  const left = fitFiles(job).missing;
  if (left.length) throw new Refusal(`not on this computer: ${left.map(item => `${item.value} (${item.at})`).join(', ')}. Ask through the lead, or take another workflow ("workflow-catalog.mjs find")`);
  const project = path.resolve(opts.project ?? '.');
  const given = new Map();
  for (const text of opts.file) {
    if (/^[\d:]+=none$/.test(text)) continue;
    const match = /^([\d:]+)=(.+)$/.exec(text);
    const key = match?.[1] ?? (files.length === 1 ? files[0].key : null);
    if (!files.some(item => item.key === key)) throw new Refusal(`say which input takes the file: ${files.map(item => `--file ${item.key}=<path> (${item.title})`).join(', ') || 'this workflow takes no file'}`);
    const file = path.resolve(project, match?.[2] ?? text);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Refusal(`no such file: ${path.basename(file)}`);
    given.set(key, file);
  }
  const without = files.filter(item => !given.has(item.key));
  if (without.length) throw new Refusal(`it needs ${without.map(item => `--file ${item.key}=<path> (${item.title})`).join(', ')}`);
  if (!opts.out) throw new Refusal('--out names the result inside the project, for example media/assets/hero-large');
  const out = path.resolve(project, opts.out.replace(/\.(png|jpe?g|webp|mp4|mov|webm|wav|flac|mp3|glb)$/i, '')); // the result brings its own ending
  const inside = path.relative(project, out).replaceAll('\\', '/');
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) throw new Refusal('--out must be inside the project folder');
  const record = `${out}.run.json`;
  if (fs.existsSync(record)) throw new Refusal(`${inside}.run.json exists: give the next try a new name`);
  const summary = { workflow: source.name, shelf: source.shelf, entry: source.entry ?? null, base: source.base ?? null, licence: opts.licence ?? source.licence ?? null, changes, sampleText: sample, otherPrecision: swapped, inputs: [...given].map(([key, file]) => ({ node: key, file: path.basename(file) })) };
  if (opts['dry-run']) { print(JSON.stringify(summary, null, 2)); return 0; }

  await queueFree(server, number(opts.wait, 0, 'wait'));
  for (const [key, file] of given) job.graph[key].inputs[job.about[key].file] = await upload(server, file);
  const { outputs, seconds } = await execute(server, job.graph, number(opts.minutes, 20, 'minutes'));
  const shown = Object.entries(outputs).flatMap(([key, output]) => Object.values(output).flat().filter(item => item?.filename && (item.type === 'output' || item.type === 'temp')).map(item => ({ key, ...item })));
  const saved = shown.filter(item => item.type === 'output'); // some nodes also hand back a preview of their own
  const made = saved.length ? saved : shown;
  if (!made.length) throw new ComfyError('the run ended without a saved file');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const written = [], clips = [];
  const named = file => path.relative(project, file).replaceAll('\\', '/');
  for (const [i, item] of made.entries()) {
    const bytes = await fetchFile(server, item);
    const target = `${out}${made.length > 1 ? `-${i + 1}` : ''}${path.extname(item.filename)}`;
    fs.writeFileSync(target, bytes, { flag: 'wx' });
    written.push(named(target));
    const facts = /\.(mp4|mov)$/i.test(target) ? clipFacts(bytes) : null;
    if (!facts) continue;
    const look = target.replace(/\.\w+$/, '.look.png');
    try { fs.writeFileSync(look, await fetchFile(server, await lookAt(server, target, facts.frames)), { flag: 'wx' }); clips.push({ file: named(target), ...facts, look: named(look) }); } catch (error) { clips.push({ file: named(target), ...facts, look: null, why: String(error.message).slice(0, 200) }); }
  }
  const version = (await callJson(server, '/system_stats')).system?.comfyui_version ?? 'unknown';
  fs.writeFileSync(record, `${JSON.stringify({ ...summary, files: written, ...(clips.length ? { clips } : {}), seconds, comfyui: version, job: job.graph }, null, 2)}\n`, { flag: 'wx' });
  print(JSON.stringify({ ...summary, files: written, ...(clips.length ? { clips } : {}), seconds, comfyui: version }, null, 2));
  if (clips.some(clip => clip.look)) print('The .look.png shows six frames of the clip, first to last: open it. A blurred or broken frame, often the last, means another seed. "sound": true says only that there is a track: it can be almost silent.');
  if (clips.length && source.name !== 'video_own_sound') {
    print('The movement is too small or runs past its place? Say how far it goes and where it ends, and compare three seeds. For an exact end take clip-to-a-place: it gets the last picture too.');
    print(`Your own sound on it, with no ffmpeg: run-template.mjs run video_own_sound --file 1=${clips[0].file} --file 2=<sound> --out <file without ending>`);
  }
  print('Now open the result and compare it with what was asked. Put the workflow name, the files and the licence in the provenance record.');
  return 0;
}

export async function main(argv, print = console.log) {
  try { return await act(argv, print); } catch (error) {
    if (error instanceof Busy) { print(`busy: ${error.message}`); return 4; }
    if (error instanceof ComfyError) { print(`failed: ${error.message}`); return 3; }
    if (!(error instanceof Refusal) && error.code !== 'EEXIST') throw error;
    print(`refused: ${error.code === 'EEXIST' ? 'a file with that name exists: give the next try a new name' : error.message}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) process.exitCode = await main(process.argv.slice(2));
