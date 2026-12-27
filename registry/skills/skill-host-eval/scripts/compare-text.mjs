// Compares an old and a new version of instruction texts by running the same tasks under both in `claude`.
// Usage: node compare-text.mjs <plan.json> <new-output-folder> [--yes] [--claude <file>]
//        node compare-text.mjs grade <output-folder> <grades.txt>
// Without --yes nothing is started or created. Prints and result.json never hold a price or cost field.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const USAGE = 'usage: compare-text.mjs <plan.json> <new-output-folder> [--yes] [--claude <file>] | grade <output-folder> <grades.txt>';
const TOOLS = ['Read', 'Glob', 'Grep', 'Skill'];
const PLAN_FIELDS = ['repo', 'old', 'new', 'texts', 'model', 'effort', 'tools', 'runs', 'cases'];
const PLAN_OPTIONAL = ['agent', 'timeoutSeconds', 'maxSessions'];
const AT_ONCE = 3;
// With `claude -p` each of these goes before the subscription login (code.claude.com/docs/en/authentication, "Authentication precedence").
const BILLING = ['CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY', 'CLAUDE_CODE_USE_MANTLE', 'CLAUDE_CODE_USE_ANTHROPIC_AWS',
  'CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_API_KEY', 'ANTHROPIC_PROFILE', 'ANTHROPIC_FEDERATION_RULE_ID'];

class Stop extends Error {}
const stop = (message) => { throw new Stop(message); };
const oneLine = (value) => String(value).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ');
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const temp = (prefix) => fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

function readFile(file, message) {
  try {
    return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch {
    return stop(message);
  }
}

function checkFields(value, needed, optional, where) {
  if (!isObject(value)) stop(`${where} is not an object`);
  for (const name of needed) if (!(name in value)) stop(`${where}: missing field ${name}`);
  for (const name of Object.keys(value)) if (![...needed, ...optional].includes(name)) stop(`${where}: unknown field ${oneLine(name)}`);
}

// A relative path inside its root, with forward slashes.
function relativePath(value, field) {
  if (!isText(value) || /^([\\/]|[A-Za-z]:)/.test(value)) stop(`${field} must be a relative path`);
  const parts = value.split(/[\\/]/).filter((part) => part !== '' && part !== '.');
  if (parts.length === 0 || parts.includes('..')) stop(`${field} must be a relative path without ..`);
  return parts.join('/');
}

// --- git

function git(args, cwd, allowed = [0]) {
  const env = { ...process.env };
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR', 'GIT_EXTERNAL_DIFF']) delete env[name];
  const run = spawnSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.quotepath=false', ...args], { cwd, env, maxBuffer: 1 << 28 });
  if (!allowed.includes(run.status)) stop(`git ${args.find((arg) => !arg.startsWith('-'))} failed`);
  return run.stdout;
}

const entries = (buffer) => buffer.toString('utf8').split('\0').filter(Boolean);

function commitOf(repo, name) {
  if (!isText(name)) stop('old and new must be commits (new may be "checkout")');
  const found = git(['rev-parse', '--verify', '--quiet', '--end-of-options', `${name}^{commit}`], repo, [0, 1, 128]).toString().trim();
  return found || stop(`unknown commit ${oneLine(name)}`);
}

// CRLF to LF for working-tree files; a file with a NUL byte is binary and stays as it is.
const lineEnds = (bytes) => (bytes.includes(0) ? bytes : Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1'));

const unixEnds = (files) => new Map([...files].map(([file, bytes]) => [file, lineEnds(bytes)]));

// The files at `from`: path below the repository -> bytes. commit null means the working tree.
function filesAt(repo, commit, from) {
  const files = new Map();
  if (commit) {
    for (const entry of entries(git(['--literal-pathspecs', 'ls-tree', '-r', '-z', '--full-tree', commit, '--', from], repo))) {
      const [mode, , sha] = entry.slice(0, entry.indexOf('\t')).split(' ');
      const file = entry.slice(entry.indexOf('\t') + 1);
      if (mode === '120000') stop(`symbolic link in a text: ${oneLine(file)}`);
      if (mode === '160000') stop(`submodule in a text: ${oneLine(file)}`);
      files.set(file, git(['cat-file', 'blob', sha], repo));
    }
    return files;
  }
  for (const file of entries(git(['--literal-pathspecs', 'ls-files', '-co', '--exclude-standard', '-z', '--', from], repo))) {
    const full = path.join(repo, file);
    const stat = fs.lstatSync(full, { throwIfNoEntry: false });
    if (!stat) continue;
    if (!stat.isFile()) stop(`symbolic link or folder in a text: ${oneLine(file)}`);
    files.set(file, lineEnds(fs.readFileSync(full)));
  }
  return files;
}

// --- folders

// Every file below a folder, as sorted relative paths with `/`. Refuses symbolic links.
function walk(root, visit = () => {}, rel = '') {
  const out = [];
  for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    visit(entry, name);
    if (entry.isDirectory()) out.push(...walk(root, visit, name));
    else out.push(name);
  }
  return out.sort();
}

function writeInto(root, name, bytes) {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}

// The real path, also for a path whose end does not exist yet.
function realPath(file) {
  try {
    return fs.realpathSync.native(file);
  } catch {
    const parent = path.dirname(file);
    return parent === file ? file : path.join(realPath(parent), path.basename(file));
  }
}

function inside(child, parent) {
  const rel = path.relative(realPath(parent), realPath(child));
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

// A settings file can name programs that Claude Code starts, whatever tools the session has.
const isSettings = (file) => /^\.claude\/settings[^/]*\.json$/i.test(file);

// --- plan

function readPlan(planFile, out) {
  const source = readFile(planFile, 'cannot read the plan file');
  let plan;
  try {
    plan = JSON.parse(source);
  } catch {
    stop('the plan file is not JSON');
  }
  checkFields(plan, PLAN_FIELDS, PLAN_OPTIONAL, 'plan');
  const { runs, tools, texts, cases, timeoutSeconds = 600, maxSessions = 24, agent = null } = plan;
  const word = (value) => isText(value) && /^[^-\s]\S*$/.test(value);
  if (!word(plan.model) || !word(plan.effort) || (agent !== null && !word(agent))) stop('model, effort and agent must each be one word');
  if (!Array.isArray(tools) || tools.length === 0 || !tools.every((tool) => TOOLS.includes(tool))) stop(`tools must be a list from ${TOOLS.join(', ')}`);
  if (!Number.isInteger(runs) || runs < 1 || runs > 50) stop('runs must be 1 to 50');
  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 30 || timeoutSeconds > 3600) stop('timeoutSeconds must be 30 to 3600');
  if (!Number.isInteger(maxSessions) || maxSessions < 1) stop('maxSessions must be a positive number');
  if (!Array.isArray(texts) || texts.length === 0) stop('texts must be a list');
  if (!Array.isArray(cases) || cases.length === 0) stop('cases must be a list');
  if (cases.length * 2 * runs > maxSessions) stop(`${cases.length * 2 * runs} sessions are more than maxSessions ${maxSessions}`);

  const base = path.dirname(path.resolve(planFile));
  const at = (value, field) => (isText(value) ? path.resolve(base, value) : stop(`${field} must be a path`));
  const repoPath = at(plan.repo, 'repo');
  if (!fs.statSync(repoPath, { throwIfNoEntry: false })?.isDirectory()) stop('repo is not a folder');
  const repo = path.resolve(git(['rev-parse', '--show-toplevel'], repoPath).toString().trim());

  const pairs = texts.map((text) => {
    checkFields(text, ['from', 'to'], [], 'text');
    const to = relativePath(text.to, 'to');
    if (to.toLowerCase().split('/').includes('.git')) stop('to must not lie in .git');
    if (isSettings(to)) stop('to must not be a settings file');
    return { from: relativePath(text.from, 'from'), to };
  });
  const tos = pairs.map((pair) => `${pair.to.toLowerCase()}/`);
  if (tos.some((to, i) => tos.some((other, j) => i !== j && to.startsWith(other)))) stop('a target is repeated or nested in another');

  const names = new Set();
  const tasks = cases.map((item) => {
    checkFields(item, ['name', 'project', 'prompt', 'criteria'], [], 'case');
    const { name, prompt, criteria } = item;
    if (typeof name !== 'string' || !/^[a-z0-9-]+$/.test(name) || names.has(name)) stop('a case name is not [a-z0-9-]+ or is repeated');
    names.add(name);
    if (!isText(prompt) || !isText(criteria)) stop(`case ${name}: prompt and criteria must be text`);
    const project = at(item.project, 'project');
    if (!fs.statSync(project, { throwIfNoEntry: false })?.isDirectory()) stop(`case ${name}: no project folder`);
    const dirs = new Set();
    const files = walk(project, (entry, file) => {
      if (entry.name.toLowerCase() === '.git') stop(`case ${name}: the project holds .git`);
      if (entry.isSymbolicLink()) stop(`case ${name}: symbolic link in the project`);
      if (entry.isDirectory()) dirs.add(file.toLowerCase());
    });
    if (files.some(isSettings)) stop(`case ${name}: the project holds a settings file`);
    const store = ['.agents-universe', '.agents-united'].find((folder) => files.some((file) => file.split('/').includes(folder))); // the second: made before the rename
    if (store) stop(`case ${name}: the project holds the store of an install (${store}), remove that folder`);
    return { name, prompt, criteria, project, files, dirs };
  });

  if (fs.existsSync(out)) stop('the output folder already exists');
  if (!fs.statSync(path.dirname(path.resolve(out)), { throwIfNoEntry: false })?.isDirectory()) stop('the parent of the output folder is missing');
  if ([repo, ...tasks.map((task) => task.project)].some((folder) => inside(path.resolve(out), folder))) stop('the output folder is inside the repository or a project');

  return { source, repo, pairs, tasks, runs, tools, agent, model: plan.model, effort: plan.effort, timeoutSeconds, old: plan.old, new: plan.new };
}

// Both versions of the texts: by target for the runs, by source path for the diff.
function buildArms(plan) {
  const oldCommit = commitOf(plan.repo, plan.old);
  const checkout = plan.new === 'checkout';
  const newCommit = commitOf(plan.repo, checkout ? 'HEAD' : plan.new);
  const arms = { old: new Map(), new: new Map() };
  const sources = { old: new Map(), new: new Map() };
  const same = (a, b) => a.size === b.size && [...a].every(([file, bytes]) => b.get(file)?.equals(bytes));
  let dirty = false;
  for (const { from, to } of plan.pairs) {
    const found = { old: checkout ? unixEnds(filesAt(plan.repo, oldCommit, from)) : filesAt(plan.repo, oldCommit, from), new: filesAt(plan.repo, checkout ? null : newCommit, from) };
    if (found.old.size === 0 && found.new.size === 0) stop(`from is in neither version: ${oneLine(from)}`);
    if (checkout) {
      dirty ||= !same(unixEnds(filesAt(plan.repo, newCommit, from)), found.new);
    }
    for (const arm of ['old', 'new']) {
      for (const [file, bytes] of found[arm]) {
        arms[arm].set(file === from ? to : `${to}/${file.slice(from.length + 1)}`, bytes);
        sources[arm].set(file, bytes);
      }
    }
  }
  const targets = [...new Set([...arms.old.keys(), ...arms.new.keys()])].sort();
  for (const task of plan.tasks) {
    const files = new Set(task.files.map((file) => file.toLowerCase()));
    const known = new Set(targets.map((target) => target.toLowerCase()));
    for (const target of known) {
      const parts = target.split('/');
      const blocked = parts.slice(1).some((_, i) => {
        const above = parts.slice(0, i + 1).join('/');
        return files.has(above) && !known.has(above);
      });
      if (blocked || task.dirs.has(target)) stop(`case ${task.name}: a folder and a file collide at ${oneLine(target)}`);
    }
  }
  // Everything else in the two copies comes from the same project; oneRun checks that it stayed the same.
  const differs = targets.filter((target) => {
    const a = arms.old.get(target);
    const b = arms.new.get(target);
    return !a || !b || !a.equals(b);
  });
  // A second copy of either version would show one side's text to both sides.
  const texts = new Set(differs.flatMap((target) => [arms.old.get(target), arms.new.get(target)])
    .filter((bytes) => bytes?.length > 0).map((bytes) => lineEnds(bytes).toString('latin1')));
  for (const task of plan.tasks) {
    for (const file of task.files.filter((name) => !targets.includes(name))) {
      if (texts.has(lineEnds(fs.readFileSync(path.join(task.project, file))).toString('latin1'))) stop(`case ${task.name}: the project holds another copy of a text under test: ${oneLine(file)}`);
    }
  }
  const newLabel = checkout && dirty ? `${newCommit} plus uncommitted changes in the texts` : newCommit;
  return { arms, sources, targets, differs, oldCommit, newCommit: checkout ? null : newCommit, newLabel };
}

function textDiff(sources) {
  const folder = temp('diff-');
  try {
    for (const arm of ['old', 'new']) {
      fs.mkdirSync(path.join(folder, arm));
      for (const [file, bytes] of sources[arm]) writeInto(path.join(folder, arm), file, bytes);
    }
    return git(['diff', '--no-index', '--no-prefix', '--no-color', '--no-ext-diff', '--no-textconv', 'old', 'new'], folder, [0, 1]).toString('utf8');
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

function summary(plan, built, diff) {
  const billing = BILLING.filter((name) => process.env[name]);
  const commits = [built.oldCommit, ...(built.newCommit ? [built.newCommit] : [])];
  const others = entries(git(['diff', '--name-only', '-z', ...commits, '--'], plan.repo))
    .filter((file) => !plan.pairs.some(({ from }) => file === from || file.startsWith(`${from}/`)));
  return [
    `old: ${built.oldCommit}`,
    `new: ${built.newLabel}`,
    ...(built.differs.length === 0 ? ['the texts are identical: this is a control'] : [diff.trimEnd()]),
    `changed between the two versions but not part of this comparison: ${others.length} files`,
    ...others.slice(0, 20).map((file) => `  ${oneLine(file)}`),
    `agent: ${plan.agent ?? 'none'}`,
    `model: ${plan.model}`,
    `effort: ${plan.effort}`,
    `tools: ${plan.tools.join(', ')}`,
    `runs per arm: ${plan.runs}`,
    `cases: ${plan.tasks.map((task) => task.name).join(', ')}`,
    `sessions: ${plan.tasks.length * 2 * plan.runs} (plus one if the blind reader is a session).${billing.length ? '' : ' They use your own Claude account.'}`,
    ...(billing.length ? [`set in this shell: ${billing.join(', ')}. The sessions may be billed there and not to your Claude subscription.`] : []),
  ].join('\n');
}

// --- one run

function prepare(folder, task, built, arm) {
  for (const file of task.files) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.copyFileSync(path.join(task.project, file), path.join(folder, file));
  }
  for (const target of built.targets) fs.rmSync(path.join(folder, target), { force: true });
  for (const [target, bytes] of built.arms[arm]) writeInto(folder, target, bytes);
  const hooks = temp('hooks-');
  try {
    const as = ['-c', 'user.name=project', '-c', 'user.email=project@example.invalid', '-c', 'commit.gpgsign=false', '-c', `core.hooksPath=${hooks}`];
    git(['init', '-q'], folder);
    git([...as, 'add', '-A', '-f'], folder);
    git([...as, 'commit', '-q', '--allow-empty', '-m', 'project'], folder);
  } finally {
    fs.rmSync(hooks, { recursive: true, force: true });
  }
}

function snapshot(folder) {
  const files = new Map();
  const add = (rel) => {
    for (const entry of fs.readdirSync(path.join(folder, rel), { withFileTypes: true })) {
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      if (name === '.git') continue;
      if (entry.isDirectory()) add(name);
      else files.set(name, entry.isFile() ? fs.readFileSync(path.join(folder, name)) : Buffer.from('link'));
    }
  };
  add('');
  return files;
}

// One digest over every file that is not under test. It must be the same in all runs of a task.
function restDigest(files, targets) {
  const hash = createHash('sha256');
  for (const name of [...files.keys()].filter((file) => !targets.includes(file)).sort()) {
    hash.update(`${name}\0${createHash('sha256').update(files.get(name)).digest('hex')}\n`);
  }
  return hash.digest('hex');
}

// Starts the program without a shell, the trace going straight to its file. Resolves to an error text or null.
function start(program, args, cwd, prompt, tracePath, seconds) {
  const script = /\.[cm]?js$/i.test(program);
  const env = { ...process.env };
  for (const name of Object.keys(env)) if (['CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS', 'CLAUDE_CODE_EFFORT_LEVEL'].includes(name.toUpperCase())) delete env[name];
  const trace = fs.openSync(tracePath, 'w');
  return new Promise((resolve) => {
    let timedOut = false;
    let timer;
    const done = (error) => {
      clearTimeout(timer);
      resolve(error);
    };
    try {
      const child = spawn(script ? process.execPath : program, script ? [program, ...args] : args, { cwd, env, stdio: ['pipe', trace, 'ignore'] });
      timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, seconds * 1000);
      child.on('error', () => done('the program could not start'));
      child.on('exit', (code) => done(timedOut ? 'timed out' : code === 0 ? null : `exit code ${code ?? 'none'}`));
      child.stdin.on('error', () => {});
      child.stdin.end(prompt);
    } catch {
      done('the program could not start');
    } finally {
      fs.closeSync(trace);
    }
  });
}

// What the trace shows: an error, and the differing targets the run opened.
function readTrace(tracePath, folder, plan, differs, seen) {
  const lines = fs.readFileSync(tracePath, 'utf8').split('\n').flatMap((line) => {
    try {
      const value = JSON.parse(line);
      return isObject(value) ? [value] : [];
    } catch {
      return [];
    }
  });
  const init = lines.find((line) => line.type === 'system' && line.subtype === 'init');
  const result = lines.findLast((line) => line.type === 'result');
  const blocks = lines.flatMap((line) => (Array.isArray(line.message?.content) ? line.message.content.filter(isObject) : []));
  const refused = new Set(blocks.filter((block) => block.type === 'tool_result' && block.is_error === true).map((block) => block.tool_use_id));
  const fold = (file) => (process.platform === 'win32' ? file.toLowerCase() : file);
  const opened = new Set();
  for (const { type, name, input, id } of blocks) {
    if (type !== 'tool_use' || refused.has(id)) continue;
    for (const target of differs) {
      const read = name === 'Read' && typeof input?.file_path === 'string'
        && fold(path.resolve(folder, input.file_path)) === fold(path.resolve(folder, target));
      const skill = name === 'Skill' && typeof input?.skill === 'string' && path.posix.basename(target) === 'SKILL.md'
        && path.posix.basename(path.posix.dirname(target)) === input.skill.split(':').pop();
      if (read || skill) opened.add(target);
    }
  }

  let error = null;
  if (!result) error = 'no result line';
  else if (result.is_error === true || result.subtype !== 'success') error = 'the result is an error';
  else if (!isText(result.result)) error = 'no answer';
  else if (!init) error = 'no init line';
  else if (!Array.isArray(init.mcp_servers) || init.mcp_servers.length > 0) error = 'an MCP server is listed';
  else if (!Array.isArray(init.tools) || !init.tools.every((tool) => plan.tools.includes(tool))) error = 'a tool outside the plan is listed';
  if (init) {
    seen.model ??= init.model;
    seen.version ??= init.claude_code_version;
    if (!error && (init.model !== seen.model || init.claude_code_version !== seen.version)) error = 'the model or the Claude Code version differs from the first run';
  }
  return { error, openedTexts: differs.filter((target) => opened.has(target)), tools: Array.isArray(init?.tools) ? init.tools.map(oneLine).sort() : [] };
}

async function oneRun(job, plan, built, program, traces, seen) {
  const { task, arm } = job;
  const tracePath = path.join(traces, `${task.name}-${randomBytes(4).toString('hex')}.jsonl`);
  const run = { error: null, tracePath, changedFiles: [], openedTexts: [] };
  let folder;
  try {
    folder = temp('project-');
    prepare(folder, task, built, arm);
    const before = snapshot(folder);
    const digest = restDigest(before, built.targets);
    seen.projects[task.name] ??= digest;
    if (seen.projects[task.name] !== digest) {
      run.error = 'the project is not the same as in the first run of this task';
      return run;
    }
    const args = ['-p', ...(plan.agent ? ['--agent', plan.agent] : []), '--model', plan.model, '--effort', plan.effort,
      '--strict-mcp-config', '--setting-sources', 'project', '--settings', '{"disableAllHooks":true,"disableSkillShellExecution":true}',
      '--tools', plan.tools.join(','), '--permission-mode', 'dontAsk', '--no-session-persistence', '--output-format', 'stream-json', '--verbose'];
    const failed = await start(program, args, folder, task.prompt, tracePath, plan.timeoutSeconds);
    const read = readTrace(tracePath, folder, plan, built.differs, seen);
    const after = snapshot(folder);
    run.error = failed ?? read.error;
    run.openedTexts = read.openedTexts;
    run.tools = read.tools;
    run.changedFiles = [...new Set([...before.keys(), ...after.keys()])]
      .filter((file) => !before.has(file) || !after.has(file) || !before.get(file).equals(after.get(file))).sort();
  } catch {
    run.error = 'the run could not be prepared or read';
  } finally {
    if (folder) {
      try {
        fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        console.log(`could not remove a run folder: ${folder}`);
      }
    }
  }
  return run;
}

async function compare(planFile, out, yes, program) {
  const plan = readPlan(planFile, out);
  const built = buildArms(plan);
  const diff = textDiff(built.sources);
  console.log(summary(plan, built, diff));
  if (!yes) return console.log('Nothing was started. Run again with --yes to start.');

  const outFolder = path.resolve(out);
  const traces = path.join(outFolder, 'traces');
  try {
    fs.mkdirSync(outFolder);
    fs.mkdirSync(traces);
    fs.writeFileSync(path.join(outFolder, 'plan.json'), plan.source);
    fs.writeFileSync(path.join(outFolder, 'texts.diff'), diff);
  } catch {
    stop('cannot create the output folder');
  }
  const always = ['CLAUDE.md', '.claude/CLAUDE.md', ...(plan.agent ? [`.claude/agents/${plan.agent}.md`] : [])].map((file) => file.toLowerCase());
  // Loaded at the start on every side that has the file. A rule with `paths:` waits for a matching file.
  const waits = (bytes) => bytes !== undefined && /^paths:/m.test(/^---\r?\n([\s\S]*?)\r?\n---/.exec(bytes.toString('utf8'))?.[1] ?? '');
  const loadedAtStart = built.differs.filter((target) => always.includes(target.toLowerCase())
    || (target.toLowerCase().startsWith('.claude/rules/') && !waits(built.arms.old.get(target)) && !waits(built.arms.new.get(target))));
  const has = (arm) => built.differs.filter((target) => built.arms[arm].has(target));
  const result = {
    comparison: 'old-new', old: built.oldCommit, new: built.newLabel, identical: built.differs.length === 0, claudeVersion: null,
    model: plan.model, effort: plan.effort, agent: plan.agent, tools: plan.tools, partial: true,
    differs: built.differs, loadedAtStart, sides: { new: has('new'), old: has('old') },
    cases: plan.tasks.map((task) => ({
      name: task.name, promptMarkdown: task.prompt, criteria: task.criteria,
      arms: { with: Array.from({ length: plan.runs }, () => ({ error: 'not run' })), without: Array.from({ length: plan.runs }, () => ({ error: 'not run' })) },
    })),
  };
  const save = () => fs.writeFileSync(path.join(outFolder, 'result.json'), json(result));
  save();

  // `with` is the new text and `without` the old one, as blind-pack.mjs and verdict.mjs read it.
  const jobs = plan.tasks.flatMap((task, index) => Array.from({ length: plan.runs }, (_, run) => {
    const pair = [{ task, index, run, arm: 'new', key: 'with' }, { task, index, run, arm: 'old', key: 'without' }];
    return randomInt(2) ? pair : pair.reverse();
  }).flat());
  const seen = { projects: {} };
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const run = await oneRun(job, plan, built, program, traces, seen);
      result.cases[job.index].arms[job.key][job.run] = run;
      result.claudeVersion = seen.version ?? null;
      save();
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  result.partial = false;
  save();
  for (const { name, arms } of result.cases) {
    const runs = [...arms.with, ...arms.without];
    const failed = runs.filter((run) => run.error !== null).length;
    const changed = [...new Set(runs.flatMap((run) => run.changedFiles ?? []))].sort().map(oneLine);
    console.log(`case ${name}: ${runs.length - failed} finished, ${failed} failed, changed files: ${changed.join(', ') || 'none'}`);
  }
  console.log('next: blind-pack.mjs');
}

// --- grade

function grade(out, gradesFile) {
  const resultPath = path.join(out, 'result.json');
  let result;
  let key;
  try {
    result = JSON.parse(readFile(resultPath, 'cannot read result.json'));
    key = JSON.parse(readFile(path.join(out, 'blind', 'label-key.json'), 'cannot read blind/label-key.json'));
  } catch (error) {
    stop(error instanceof Stop ? error.message : 'result.json or label-key.json is not JSON');
  }
  if (result?.comparison !== 'old-new') stop('not a result of this script');
  const runs = result.cases.flatMap((item) => [...item.arms.with, ...item.arms.without]);
  if (runs.some((run) => typeof run.passed === 'boolean')) stop('the result is already graded');

  const grades = new Map();
  for (const line of readFile(gradesFile, 'cannot read the grades file').split('\n')) {
    const plain = line.trim().replace(/^[-*]\s+/, '').replace(/`|\*\*/g, '').replace(/^\*|\*$/g, '').trim();
    const match = /^([a-z0-9-]+-[A-Z]+): (PASS|FAIL)$/.exec(plain);
    if (!match) continue;
    const [, label, mark] = match;
    if (!Object.hasOwn(key, label)) stop(`unknown label ${label}`);
    if (grades.has(label)) stop(`more than one grade line for ${label}`);
    grades.set(label, mark === 'PASS');
  }
  for (const [label, { arm, run }] of Object.entries(key)) {
    if (!grades.has(label)) stop(`no grade line for ${label}`);
    const target = result.cases.find((item) => item.name === label.slice(0, label.lastIndexOf('-')))?.arms[arm]?.[run - 1];
    if (!target) stop(`no run for ${label}`);
    target.passed = grades.get(label);
  }
  fs.writeFileSync(resultPath, json(result));
  console.log(`graded ${grades.size} answers`);
}

async function main(args) {
  if (args[0] === 'grade') return args.length === 3 ? grade(args[1], args[2]) : stop(USAGE);
  const rest = [];
  let yes = false;
  let program = 'claude';
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--yes') yes = true;
    else if (args[i] === '--claude' && args[i + 1]) program = path.resolve(args[(i += 1)]);
    else if (args[i].startsWith('--')) stop(USAGE);
    else rest.push(args[i]);
  }
  if (rest.length !== 2) stop(USAGE);
  return compare(rest[0], rest[1], yes, program);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(`compare-text: ${error instanceof Stop ? error.message : `unexpected failure (${error.code ?? 'unknown'})`}`);
  process.exitCode = 1;
}
