/**
 * The workflow index of the ComfyUI lane: from a job ("make this picture larger") to a workflow.
 *
 *   node workflow-catalog.mjs jobs                                   the jobs, in the user's words
 *   node workflow-catalog.mjs find <job or words> [--services] [--custom-nodes] [--limit <n>] [--server <url>] [--offline] [--json]
 *   node workflow-catalog.mjs check <template> [--server <url>]      are its nodes and model files on this computer?
 *   node workflow-catalog.mjs page [--check]                         writes references/workflows/index.md from the two data files
 *   node workflow-catalog.mjs build <index.json> --revision <sha> --read-on <YYYY-MM-DD>   maintainers: a new official list
 *
 * Three shelves, always in this order: ours (changed and tested here), pinned (an official template that a stack entry pins),
 * standard (the official list; nobody here has tried it). It reads the user's running ComfyUI on this computer only. It
 * downloads, installs and renders nothing. Exit codes: 0 ok, 1 the page differs or the template is not ready, 2 wrong call,
 * 3 ComfyUI does not answer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { licencesFor, loadRules } from './licence-regions.mjs';
import { Refusal, readiness } from './workflow-job.mjs';

const REFERENCES = fileURLToPath(new URL('../references/', import.meta.url));
const PACKS = path.join(REFERENCES, 'custom-nodes.json');
const FILES = { jobs: path.join(REFERENCES, 'workflows', 'jobs.json'), standard: path.join(REFERENCES, 'workflows', 'standard.json'), page: path.join(REFERENCES, 'workflows', 'index.md') };
const STACKS = ['image', 'video', 'sound', '3d'];
const DEFAULT_SERVER = 'http://127.0.0.1:8188';

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const lf = text => text.replace(/\r\n/g, '\n');

// ---------------------------------------------------------------------------------------------- which job does a template do

/** First match wins. `in` is the official category, `what` is matched against name, title, task and tags. */
const RULES = [
  ['audio', [['music-cover', /music cover|_cover/], ['split-audio', /separation|stem/], ['transcribe', /speech to text|transcri/], ['speech', /text[- ]to[- ]speech|tts|voice|dialog|speech/], ['sound-effect', /sound effect|sfx|foley|stable_audio/], ['music', /./]]],
  ['3d', [['material', /material|t2mat|i2mat/], ['texture-model', /textur/], ['splat', /splat/], ['body-to-3d', /sam3d_body|human mesh|rig/], ['scene-to-3d', /moge|panorama|geometry/], ['views-to-3d', /multi[_ -]?view|multi views|_mv/], ['text-to-3d', /text to (?:3d|model)|text[_-]to[_-]model/], ['image-to-3d', /./]]],
  ['llm', [['write-text', /./]]],
  ['video', [
    ['enlarge-video', /video upscale|video_enhance|upscaler/], ['smooth-video', /frame[ _]interpolation/], ['lip-sync', /lip[ -]?sync|infinitetalk|audio to video|audio-driven|liveportrait|talking/],
    ['replace-person-in-video', /character replac|character_replac/], ['move-like-this-video', /motion control|motion transfer|animate2|animate_2|animate, |scail|\bati\b|_ati|wanmove|pose to video/],
    ['video-maps', /depth map|depth estimation|pose map|pose detection|pose_to_map|normal map|lineart|segmentation/], ['cut-out-video', /remove background|matting/],
    ['extend-video', /outpaint|video extension|continuation/], ['steer-video', /controlnet|fun_control|fun control|canny|control video|ic-lora union|camera/], ['change-video', /video edit|video inpaint|inpaint|remove|restore|restyle|change_any|video to video|video_edit/],
    ['first-last-frame', /flf2v|fl2v|first[- ]last|key[- ]?frames/], ['references-to-video', /reference to video|ref2v|r2v|character reference|reference sheet|id lora/],
    ['image-to-video', /image[ _-]to[ _-]video|i2v|ti2v/], ['text-to-video', /./]]],
  ['image', [
    ['vector', /vector|svg/], ['enlarge-picture', /upscal|restoration|supir/], ['cut-out', /remove background|background_removal|remove_background/], ['split-layers', /layer decompos|layered/],
    ['select-part', /segment|face detection/], ['picture-maps', /pose map|pose detection|depth estimation: |surface normal|albedo|geometry estimation|lotus/], ['try-on', /try-?on/],
    ['relight', /relight|light migration|light_migration/], ['new-angle', /multiple.*angles|multiangle/], ['swap-person', /character swap|character replac/],
    ['extend-picture', /outpaint|extend/], ['repair-area', /inpaint|onereward/], ['panorama', /360/], ['use-a-style', /style reference|style transfer|redux|ipadapter|image_to_real|to realism/],
    ['change-picture', /image_edit_2509/], ['follow-a-layout', /controlnet|canny|depth|any control|any_control|layout|bboxes|blur|union_control/], ['basics', /node basics|stitch|batch|select prompt|color adjustment|conversion|switch|mask operations/],
    ['change-picture', /image edit|image[_ ]edit|kontext|editing|image-edit|glitch/], ['new-picture', /./]]],
];
const KIND = { 'Speech & Voice': 'audio', 'Music & SFX': 'audio', '3D & Textures': '3d', LLM: 'llm', Video: 'video', 'Video Tools': 'video' };

export function jobOf(template, category) {
  const what = [template.name, template.title, ...(template.tags ?? [])].join(' ').toLowerCase();
  let kind = KIND[category] ?? 'image';
  // The "applied" shelves mix media: the tags and what comes out decide.
  if (kind === 'image' && (template.tags ?? []).some(tag => /video|lip sync|flf2v|motion/i.test(tag))) kind = 'video';
  else if (kind === 'image' && (template.io?.outputs ?? []).some(output => output.mediaType === 'video')) kind = 'video';
  if (category === 'Vector') return 'vector';
  if (category === 'Node Basics') return 'basics';
  return RULES.find(([name]) => name === kind)[1].find(([, pattern]) => pattern.test(what))[0];
}

/** The official index.json, cut to what a choice needs. */
export function buildStandard(upstream, { revision, readOn }) {
  if (!/^[0-9a-f]{40}$/.test(revision ?? '')) throw new Refusal('--revision must be the 40-character commit of the official repository');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(readOn ?? '')) throw new Refusal('--read-on must be a date, YYYY-MM-DD');
  const templates = upstream.flatMap(group => group.templates.map(template => {
    const custom = template.requiresCustomNodes ?? [];
    return {
      name: template.name, title: template.title, job: jobOf(template, group.title), models: template.models ?? [],
      service: template.openSource === false || template.name.startsWith('api_'),
      ...(template.size ? { gb: Number((template.size / 1e9).toFixed(1)) } : {}),
      ...(custom.length ? { customNodes: custom } : {}), date: template.date, used: template.usage ?? 0,
    };
  }));
  return { source: { repo: 'Comfy-Org/workflow_templates', revision, readOn, licence: 'MIT for the workflow files. Each model has its own licence, and this list does not know it.' }, templates };
}

// ---------------------------------------------------------------------------------------------------------- the three shelves

export function loadCatalog(files = FILES) {
  const pinned = new Map();
  for (const modality of STACKS) {
    const stack = readJson(path.join(REFERENCES, 'stacks', `${modality}.json`));
    for (const entry of [...stack.entries, ...(stack.helpers ?? [])]) {
      for (const file of entry.workflow?.templates ?? []) {
        const name = path.posix.basename(file, '.json');
        const tried = entry.pilots?.at(-1)?.on ?? null;
        const known = pinned.get(name);
        if (!known || (!known.tried && tried)) pinned.set(name, { entry: entry.id, tried });
      }
    }
  }
  const { jobs } = readJson(files.jobs);
  return { jobs, ...readJson(files.standard), pinned, packs: readJson(PACKS).packs };
}

/** Words of the request against the job's own words; an exact job id wins. */
export function matchJobs(jobs, query) {
  const exact = jobs.filter(job => job.id === query);
  if (exact.length) return exact;
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 2);
  const scored = jobs.map(job => {
    const text = `${job.id} ${job.say} ${job.words ?? ''}`.toLowerCase().split(/[^a-z0-9]+/);
    return { job, score: words.filter(word => text.some(t => t === word || (word.length > 4 && t.startsWith(word.slice(0, -1))))).length };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score);
  return scored.filter(item => item.score === scored[0].score).map(item => item.job);
}

const newer = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.used - a.used);

/** Standard templates of one job: pinned ones first, then by how much people use them; paid and custom-node ones only on request. */
export function shelf(catalog, jobId, { services = false, customNodes = false } = {}) {
  const all = catalog.templates.filter(template => template.job === jobId);
  const shown = all.filter(template => (services || !template.service) && (customNodes || !template.customNodes));
  const rank = template => (catalog.pinned.has(template.name) ? 0 : 1);
  return {
    shown: shown.sort((a, b) => rank(a) - rank(b) || b.used - a.used || newer(a, b)),
    services: all.filter(template => template.service).length,
    customNodes: all.filter(template => !template.service && template.customNodes).length,
  };
}

// --------------------------------------------------------------------------------------------- the user's own running ComfyUI

export function localServer(text) {
  let url;
  try { url = new URL(text); } catch { throw new Refusal(`--server is not an address: ${text}`); }
  if (url.protocol !== 'http:' || url.username || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Refusal('--server must be ComfyUI on this computer, for example http://127.0.0.1:8188');
  return url.origin;
}

async function get(server, route) {
  const response = await fetch(`${server}/${route}`, { signal: AbortSignal.timeout(30000), redirect: 'error' });
  return response.ok ? response.json() : null;
}

/** What the running server has. Its node list holds the user's model files as the choices of the loaders. */
export async function connect(server) {
  let nodes;
  try { nodes = await get(server, 'object_info'); } catch { return null; }
  if (!nodes) return null;
  return {
    server,
    version: (await get(server, 'system_stats'))?.system?.comfyui_version ?? null,
    nodes,
    template: name => get(server, `templates/${encodeURIComponent(name)}.json`),
  };
}

const STATES = ['ready', 'ready with another precision', 'files missing', 'nodes missing', 'not in this ComfyUI'];
export async function checkTemplate(comfy, name, settings = {}) {
  const own = path.join(path.dirname(FILES.jobs), name);
  const workflow = settings.file ? readJson(own) : await comfy.template(name);
  return { name, ...(workflow ? readiness(workflow, comfy.nodes, settings) : { state: 'not in this ComfyUI', missingNodes: [], missingFiles: [], paidNodes: [], otherPrecision: [] }) };
}

// ------------------------------------------------------------------------------------------------------------------- the page

/** The one wording of ADR 0119. The page leaves out the code marks: a folder index reads each marked word as a file name. */
const NODE_PACK_RULE = "**A custom node pack for ComfyUI.** ComfyUI's own nodes come first. When a job still needs a pack, or the user asks for one, run `custom-node.mjs check <name or address>` of `creative-tech-triage` before anything is installed and give the user its words: our checked version, or the newer one after a security check. Follow `references/custom-nodes.md` of that Skill, install at one full commit and only after the user's yes (in a team, asked through the lead), and never with `install_node`.";
const GROUPS = [['image', 'Pictures'], ['video', 'Film'], ['sound', 'Sound'], ['3d', '3D'], ['other', 'Other']];

export function renderPage(catalog) {
  const out = [
    '<!-- Made from jobs.json, standard.json and the stacks: do not edit; run node scripts/workflow-catalog.mjs page -->',
    '# ComfyUI workflows: from the job to the workflow', '',
    'Read this before you build, search or load a ComfyUI workflow. Three shelves, in this order:', '',
    '1. **Ours**: changed or tuned here and tried on a real machine. Start here.',
    '2. **Pinned**: an official template that a stack entry pins, with checked files and a known licence. Choose it through the triage.',
    `3. **Standard**: the official templates of ComfyUI (${catalog.templates.length} on ${catalog.source.readOn}). Nobody here has tried them, and the licence of the model is **not** checked.`, '',
    '## Find it, look at it, run it', '',
    '```bash',
    'node ${CLAUDE_SKILL_DIR}/scripts/workflow-catalog.mjs find enlarge-picture',
    'node ${CLAUDE_SKILL_DIR}/scripts/run-template.mjs show utility_birefnet_v2_remove_background',
    'node ${CLAUDE_SKILL_DIR}/scripts/run-template.mjs run utility_birefnet_v2_remove_background --file jar.png --out media/assets/jar-cutout-a1',
    '```', '',
    '- **find** takes a job from the tables or the user\'s own words. It asks the ComfyUI that runs on this computer which workflows are **ready**, names each missing file, and uses the model that the user already has in another precision.',
    '- **look** (run-template.mjs look clip.mp4) says size, length and sound of a clip that the user gave, and puts six of its frames into one picture. No ffmpeg is needed.',
    '- **show** lists what you can set: the files it takes, the prompt, the size, the seed. For ours it adds the words that worked, and it ends with a command to copy. A list of boxes is set as JSON, and --file <node>=none leaves an optional picture out.',
    '- **run** runs ours and the official ones as they are, with only your changes (--file, --set, --seed), waits for other jobs, and writes the result with a record beside it. It refuses to run with the sample text of a template. Beside a clip it puts a picture of six frames, and the record says whether the clip has sound: open it, and take another seed when a frame is blurred or broken. So **never rebuild a workflow from memory**. When the Comfy MCP server is connected, its own tools do the same.', '',
    '## Rules', '',
    '- **Ours** comes in three forms: a file of this folder, a name in bold (an official template with our settings; run takes the name), or a script of another Skill, which holds its own settings.',
    '- **The words for ours**, what to look for and what went wrong: the page local-scenarios.md of the Skill generative-media-prompting (its ideogram-playbook.md for run-ideogram.mjs). Read it before you write the prompt.',
    '- **Read the line "Another film job?"** that find prints. A person and a product in one shot, copied moves, a longer shot: each is a job of its own with a workflow of its own, not "image to video" with a still made first. A film of several shots is the other way round: one start picture, and every shot cut from it.',
    '- **Little free memory on the graphics card is no reason to change the plan** while ComfyUI itself runs there: it empties its own models for the next job.',
    '- **A pinned one** goes through the triage first: its licence question, then its files.',
    '- **A standard one**: read the licence on the model page before the first run and give it to run (--licence). A personal-only licence rules out a client job.',
    '- **A missing file**: ask through the lead, with size and licence. Nothing is fetched before a yes.',
    '- **MiniMax H3 is not licensed in the EU, the UK, South Korea and the USA.** A user there can request a licence with the "MiniMax H3 License Request Form" (https://platform.minimax.io/h3-license); a request is not a granted licence, so the exclusion stands until MiniMax has said yes in writing, and the user fills the form in, never an agent. What counts is where the work is made, used and shown: before it runs an H3 model, run-template.mjs asks one Yes/No question about that, with the reason, once per project (the rule: [licence-regions.json](licence-regions.json)).',
    '- **A missing node** belongs to a newer ComfyUI or to a node pack. The update of ComfyUI is the user\'s own step.',
    `- ${NODE_PACK_RULE.replaceAll('`', '')}`,
    '- **A paid service** (find --services) sends the file away and costs credits. That is option B of the triage, never a silent choice, and run refuses it.',
    '- **Afterwards**: open the result, and put the workflow name, the files and the seed in the provenance record. Did other settings do better? Name the workflow and the settings in your report, so they can join the first shelf.', '',
  ];
  for (const [group, title] of GROUPS) {
    const jobs = catalog.jobs.filter(job => job.group === group);
    if (!jobs.length) continue;
    out.push(`## ${title}`, '', '| The user says something like | Job | Ours | Pinned | Standard, most used first |', '|---|---|---|---|---|');
    for (const job of jobs) {
      const { shown, services } = shelf(catalog, job.id);
      const pinned = shown.filter(template => catalog.pinned.has(template.name));
      const rest = shown.filter(template => !catalog.pinned.has(template.name));
      const ours = (job.ours ?? []).map(item => `${item.file ? `[${item.file}](${item.file})` : item.run ?? `**${item.name}**`}: ${item.what}`).join('<br>');
      const more = [rest.length > 3 ? `${rest.length - 3} more` : '', services ? `${services} paid` : ''].filter(Boolean).join(', ');
      out.push(`| ${job.say} | **${job.id}**${job.need ? `<br>triage: ${job.need}` : ''} | ${ours || '-'} | ${pinned.map(t => t.name).join('<br>') || '-'} | ${rest.slice(0, 3).map(t => t.name).join('<br>') || '-'}${more ? `<br>(${more})` : ''} |`);
    }
    out.push('');
  }
  out.push('## Where this comes from', '',
    `The standard shelf is the official template repository, https://github.com/${catalog.source.repo}, at commit ${catalog.source.revision}, read ${catalog.source.readOn}, kept in [standard.json](standard.json); the jobs and our own shelf are in [jobs.json](jobs.json). ${catalog.source.licence} Pictures of most of them: https://comfy.org/hub/workflows/ (the gallery). The user's own ComfyUI carries the templates of its version, which can be fewer. Jobs are ours, sorted by rules from the official names and tags, so a template can sit under a neighbouring job.`, '');
  return out.join('\n');
}

// ---------------------------------------------------------------------------------------------------------------- the command

const FLAGS = { services: true, 'custom-nodes': true, offline: true, json: true, check: true, limit: false, server: false, revision: false, 'read-on': false };
export function parseArgs(argv) {
  const opts = {}, words = [];
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { words.push(argv[i]); continue; }
    const key = argv[i].slice(2);
    if (!Object.hasOwn(FLAGS, key)) throw new Refusal(`unknown option ${argv[i]}`);
    if (!FLAGS[key] && (argv[i + 1] === undefined || argv[i + 1].startsWith('--'))) throw new Refusal(`${argv[i]} needs a value`);
    opts[key] = FLAGS[key] ? true : argv[++i];
  }
  return { command: words[0], words: words.slice(1), opts };
}

const missingText = result => [
  ...(result.missingNodes.length ? [`missing nodes: ${result.missingNodes.join(', ')}`] : []),
  ...result.missingFiles.map(file => `missing file: ${file.folder ? `${file.folder}/` : ''}${file.name}${file.url ? `, from ${file.url}` : ''}`),
  ...result.otherPrecision.map(file => `uses your ${file.to} in place of ${file.from}${file.licence ? ` (${file.licence})` : ''}`),
  ...(result.paidNodes.length ? [`paid service nodes: ${result.paidNodes.join(', ')}`] : []),
];

const KINDS = { image: 'picture', video: 'film' };

const strings = value => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);

/** A short mark on a workflow that the runner will not start before a question about regions is answered. */
function markOf(catalog, rules, { file, base, name }) {
  const models = catalog.templates.find(template => template.name === (base ?? name))?.models ?? [];
  const used = file ? licencesFor(rules, strings(readJson(path.join(path.dirname(FILES.jobs), file)))) : rules.licences.filter(licence => models.some(model => model.startsWith(licence.model)));
  return used.length ? `; asks where the work is ${used[0].counts} first` : '';
}

async function find(catalog, words, opts, print) {
  if (!words.length) throw new Refusal('say the job, for example: find enlarge-picture');
  const limit = Number(opts.limit ?? 6);
  if (!Number.isInteger(limit) || limit < 1) throw new Refusal('--limit must be a whole number');
  const jobs = matchJobs(catalog.jobs, words.join(' '));
  if (!jobs.length) { print(`No job matches "${words.join(' ')}". The jobs:`); for (const job of catalog.jobs) print(`  ${job.id}: ${job.say}`); return 2; }
  const comfy = opts.offline ? null : await connect(localServer(opts.server ?? DEFAULT_SERVER));
  const result = [];
  for (const job of jobs.slice(0, 3)) {
    const { shown, services, customNodes } = shelf(catalog, job.id, { services: opts.services, customNodes: opts['custom-nodes'] });
    const rows = [];
    for (const template of shown.slice(0, limit)) rows.push({ ...template, pinned: catalog.pinned.get(template.name) ?? null, check: comfy ? await checkTemplate(comfy, template.name) : null });
    const STATES = ['ready', 'files missing', 'does not fit this ComfyUI', 'nodes missing', 'not in this ComfyUI'];
    const order = row => (row.pinned ? 0 : 1) * 10 + Math.max(0, STATES.indexOf(row.check?.state ?? 'ready'));
    rows.sort((a, b) => order(a) - order(b));
    const ours = [];
    for (const item of job.ours ?? []) ours.push({ ...item, check: comfy && !item.run ? await checkTemplate(comfy, item.file ?? item.base, item) : null });
    const near = catalog.jobs.filter(other => other.group === job.group && other.ours?.length && !jobs.includes(other)).map(other => `${other.id} ${other.say}`);
    result.push({ job: job.id, group: job.group, kind: KINDS[job.group] ?? job.group, near, say: job.say, need: job.need ?? null, ours, templates: rows, total: shown.length, hidden: { services: opts.services ? 0 : services, customNodes: opts['custom-nodes'] ? 0 : customNodes } });
  }
  if (opts.json) { print(JSON.stringify({ comfyui: comfy?.version ?? null, result }, null, 2)); return 0; }
  const rules = loadRules();
  print(comfy ? `ComfyUI ${comfy.version} answers.` : 'ComfyUI was not asked or does not answer: "ready" is not known.');
  if (!opts.services) print('Everything below would run on this computer: no upload, no credits, also when the model carries the name of a company.');
  for (const item of result) {
    print(`\n${item.job}: ${item.say}${item.need ? ` (triage need: ${item.need})` : ''}`);
    if (item.near.length) print(`  Another ${item.kind} job? ${item.near.join('; ')}`);
    for (const ours of item.ours) {
      print(`  OURS      ${ours.run ?? `run-template.mjs run ${ours.name ?? ours.file.replace(/\.json$/, '')}`}: ${ours.what} (${ours.licence ? `licence ${ours.licence}; ` : ''}tried ${ours.tried})${ours.run ? '' : markOf(catalog, rules, ours)}`);
      if (ours.check) { print(`            ${ours.check.state}`); for (const line of missingText(ours.check)) print(`            ${line}`); }
      for (const id of ours.check?.missingNodes.length ? ours.packs ?? [] : []) {
        const name = catalog.packs.find(pack => pack.id === id)?.name ?? id;
        print(`            needs the node pack ${name}: custom-node.mjs check ${name}`);
      }
    }
    for (const row of item.templates) {
      if (item.group === '3d' && row.models.some(model => /hunyuan3d/i.test(model))) { print(`  DEFERRED  ${row.name}: ${row.title}; deferred (ADR 0089), ask the 3D designer`); continue; }
      print(`  ${row.pinned ? 'PINNED  ' : 'STANDARD'}  ${row.name}: ${row.title}; ${row.models.join(', ') || 'no model'}${row.gb ? `; files ${row.gb} GB` : ''}${row.pinned ? `; entry ${row.pinned.entry}${row.pinned.tried ? `, tried ${row.pinned.tried}` : ''}` : '; not tried here, licence not checked'}${row.service ? '; PAID SERVICE' : markOf(catalog, rules, row)}`);
      if (row.check) { print(`            ${row.check.state}`); for (const line of missingText(row.check)) print(`            ${line}`); }
    }
    const hidden = [item.total > item.templates.length ? `${item.total - item.templates.length} more (--limit)` : '', item.hidden.customNodes ? `${item.hidden.customNodes} need third-party nodes (--custom-nodes)` : '', item.hidden.services ? `${item.hidden.services} use a paid service (--services)` : ''].filter(Boolean);
    if (hidden.length) print(`  Not shown: ${hidden.join('; ')}.`);
  }
  return 0;
}

export async function main(argv, print = console.log) {
  try {
    const { command, words, opts } = parseArgs(argv);
    if (command === 'build') {
      const standard = buildStandard(readJson(words[0] ?? ''), { revision: opts.revision, readOn: opts['read-on'] });
      const { templates, ...head } = standard;
      fs.writeFileSync(FILES.standard, `${JSON.stringify(head).slice(0, -1)},"templates":[\n${templates.map(t => JSON.stringify(t)).join(',\n')}\n]}\n`);
      print(`${templates.length} templates written to ${path.basename(FILES.standard)}; now run: page`);
      return 0;
    }
    const catalog = loadCatalog();
    if (command === 'jobs') { for (const job of catalog.jobs) print(`${job.id}: ${job.say}`); return 0; }
    if (command === 'find') return await find(catalog, words, opts, print);
    if (command === 'check') {
      if (words.length !== 1) throw new Refusal('check needs one template name');
      const comfy = await connect(localServer(opts.server ?? DEFAULT_SERVER));
      if (!comfy) { print('ComfyUI does not answer. The user starts it; this script does not.'); return 3; }
      const result = await checkTemplate(comfy, words[0].replace(/\.json$/, ''));
      print(opts.json ? JSON.stringify(result, null, 2) : [`${result.name}: ${result.state} (ComfyUI ${comfy.version})`, ...missingText(result)].join('\n  '));
      return result.state === 'ready' ? 0 : 1;
    }
    if (command === 'page') {
      const page = renderPage(catalog);
      const same = fs.existsSync(FILES.page) && lf(fs.readFileSync(FILES.page, 'utf8')) === page;
      if (opts.check) { print(same ? 'the page is current' : 'the page differs: run page'); return same ? 0 : 1; }
      fs.writeFileSync(FILES.page, page);
      print(`page written: ${path.basename(FILES.page)}`);
      return 0;
    }
    throw new Refusal('usage: workflow-catalog.mjs jobs | find <job or words> | check <template> | page [--check] | build <index.json> --revision <sha> --read-on <date>');
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    print(`Refused: ${error.message}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) process.exitCode = await main(process.argv.slice(2));
