// Tries a changed Bundle in real Claude Code sessions and writes down what the records show. It gives no verdict.
// Usage: node live-try.mjs prepare --spec <spec.json> --out <new-folder> [--checkout <folder>] [--start <folder>]
//        node live-try.mjs run --plan <plan.json> --yes [--claude <file>]
//        node live-try.mjs report --plan <plan.json>
// Only `run --yes` starts a session.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const USAGE = 'usage: live-try.mjs prepare --spec <spec.json> --out <new-folder> [--checkout <folder>] [--start <folder>]'
  + ' | run --plan <plan.json> --yes [--claude <file>] | report --plan <plan.json>';
const MODES = ['default', 'acceptEdits', 'plan', 'dontAsk', 'auto'];
const SPEC_FIELDS = ['change', 'bundle', 'lead', 'requests', 'model', 'permissionMode', 'timeoutMinutes', 'maxTurns'];
// With `claude -p` each of these goes before the subscription login (code.claude.com/docs/en/authentication, "Authentication precedence").
const BILLING = ['CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY', 'CLAUDE_CODE_USE_MANTLE', 'CLAUDE_CODE_USE_ANTHROPIC_AWS',
  'CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_API_KEY', 'ANTHROPIC_PROFILE', 'ANTHROPIC_FEDERATION_RULE_ID'];
const DROPPED_ENV = ['CLAUDECODE', 'CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS'];

class Stop extends Error {}
const stop = (message) => { throw new Stop(message); };
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isWord = (value) => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:/[\]-]*$/.test(value);
// A bundle or a lead: it becomes an argument of the installer and of `claude`, so no path, no mark and no option.
const isName = (value) => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value);
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const twoDigits = (n) => String(n).padStart(2, '0');
const count = (n) => `${n} session${n === 1 ? '' : 's'}`;

function readJson(file, what) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch {
    return stop(`cannot read the ${what}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    return stop(`the ${what} is not JSON`);
  }
}

function options(args, names, flags = []) {
  const out = {};
  for (let i = 0; i < args.length; i += 1) {
    const name = args[i].replace(/^--/, '');
    if (args[i].startsWith('--') && flags.includes(name)) out[name] = true;
    else if (args[i].startsWith('--') && names.includes(name) && args[i + 1] !== undefined) out[name] = args[(i += 1)];
    else stop(USAGE);
  }
  return out;
}

// --- the home folder never shows in what is printed

function hideHome(text) {
  const homes = new Set([os.homedir()]);
  try { homes.add(fs.realpathSync.native(os.homedir())); } catch { /* the plain form is enough */ }
  const forms = new Set();
  for (const home of homes) {
    if (!home || path.parse(home).root === home) continue;
    const slashed = home.replaceAll('\\', '/');
    forms.add(home).add(slashed).add(home.replaceAll('\\', '\\\\'));
    const drive = /^([A-Za-z]):\/(.*)$/.exec(slashed);
    if (drive) forms.add(`/${drive[1]}/${drive[2]}`).add(`/mnt/${drive[1].toLowerCase()}/${drive[2]}`);
    forms.add(home.replace(/[^A-Za-z0-9]/g, '-')); // the folder name Claude Code makes from a path
  }
  const flags = process.platform === 'win32' ? 'giu' : 'gu';
  // Not inside a longer name: /home/al is no part of /home/alex, /home/al-old or /home/al.txt. In the folder name Claude Code makes, a dash goes on.
  const end = (form) => (/[\\/]/.test(form) ? '(?![\\p{L}\\p{N}_-]|\\.[\\p{L}\\p{N}])' : '(?![\\p{L}\\p{N}])');
  return [...forms].sort((a, b) => b.length - a.length)
    .reduce((out, form) => out.replace(new RegExp(`${form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${end(form)}`, flags), '~'), String(text));
}

const say = (text) => console.log(hideHome(text));

// Who pays: only the names of the variables, never a value.
function billing() {
  const names = BILLING.filter((name) => process.env[name]);
  return names.length ? [`set in this shell: ${names.join(', ')}. The sessions may be billed there and not to your Claude subscription.`] : [];
}

// --- plan

const onlyRequests = (value) => value.map((item) => ({ request: item?.request, seen: item?.seen, notSeen: item?.notSeen }));
const digest = (requests) => createHash('sha256').update(JSON.stringify(onlyRequests(requests))).digest('hex');

function checkSpec(spec) {
  if (!isObject(spec)) stop('the spec is not an object');
  for (const name of Object.keys(spec)) if (!SPEC_FIELDS.includes(name)) stop(`spec: unknown field ${name}`);
  const { change, bundle, lead, requests, model = null, permissionMode = 'acceptEdits', timeoutMinutes = 20, maxTurns = null } = spec;
  if (!isText(change)) stop('spec: change must say what was changed');
  if (!isName(bundle) || !isName(lead)) stop('spec: bundle and lead must each be a plain name: letters, digits, - and _');
  if (model !== null && !isWord(model)) stop('spec: model must be one name');
  if (!MODES.includes(permissionMode)) stop(`spec: permissionMode must be one of ${MODES.join(', ')}`);
  if (typeof timeoutMinutes !== 'number' || !(timeoutMinutes > 0 && timeoutMinutes <= 240)) stop('spec: timeoutMinutes must be above 0 and at most 240');
  if (maxTurns !== null && (!Number.isInteger(maxTurns) || maxTurns < 1)) stop('spec: maxTurns must be a positive number');
  if (!Array.isArray(requests) || requests.length < 1 || requests.length > 3) stop('spec: give 1 to 3 requests');
  const list = (value) => Array.isArray(value) && value.length > 0 && value.every(isText);
  requests.forEach((item, i) => {
    const turns = isObject(item) ? [item.request].flat() : [];
    if (turns.length === 0 || !turns.every(isText)) stop(`spec: request ${i + 1} needs "request", a text or a list of turns`);
    if (!list(item.seen) || !list(item.notSeen)) stop(`spec: request ${i + 1} needs "seen" and "notSeen", each a list of texts`);
  });
  return { change, bundle, lead, requests: onlyRequests(requests), model, permissionMode, timeoutMinutes, maxTurns };
}

// --- prepare

// `settings`: the try's own folders take the bytes as they are; a checkout keeps its own line-end setting, or a clean one looks changed on Windows.
function git(args, cwd, settings = ['-c', 'core.autocrlf=false']) {
  const env = { ...process.env };
  for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR']) delete env[name];
  const run = spawnSync('git', [...settings, '-c', 'core.quotepath=false', ...args], { cwd, env, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (run.status !== 0) stop(`git ${args.find((arg) => !arg.startsWith('-') && !arg.includes('='))} failed in ${cwd}`);
  return run.stdout;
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

function insideCheckout(folder) {
  for (let dir = folder; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return true;
    if (path.dirname(dir) === dir) return false;
  }
}

function install(checkout, bundle, status, project, home) {
  const args = [path.join(checkout, 'dist', 'cli.js'), 'add', bundle, '-t', 'claude', '--native', '--copy', '--session-guard', 'local', '-y',
    ...(status === 'under-construction' ? ['--allow-under-construction'] : [])];
  // The installer gets a home of its own, and nothing that points it back at the person's folders.
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  for (const [name, folder] of [['APPDATA', 'Roaming'], ['LOCALAPPDATA', 'Local']]) if (env[name]) env[name] = path.join(home, 'AppData', folder);
  delete env.CLAUDE_CONFIG_DIR;
  delete env.XDG_CONFIG_HOME;
  const run = spawnSync(process.execPath, args, { cwd: project, env, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 600_000 });
  if (run.status !== 0) stop(`the installer failed (exit ${run.status ?? 'none'})\n${run.stdout ?? ''}${run.stderr ?? ''}`.trimEnd());
}

function prepare(args) {
  const given = options(args, ['spec', 'out', 'checkout', 'start']);
  if (!given.spec || !given.out) stop(USAGE);
  const specFile = path.resolve(given.spec);
  const spec = checkSpec(readJson(specFile, 'spec'));
  const checkout = path.resolve(git(['rev-parse', '--show-toplevel'], path.resolve(given.checkout ?? '.')).trim());
  if (!fs.existsSync(path.join(checkout, 'dist', 'cli.js'))) stop('the checkout has no dist/cli.js; build it first (npm run build)');
  const entry = readJson(path.join(checkout, 'registry', 'bundles.json'), 'bundle list of the checkout').bundles?.[spec.bundle];
  if (!entry) stop(`the checkout has no Bundle ${spec.bundle}`);

  const out = realPath(path.resolve(given.out));
  if (insideCheckout(out)) stop('the folder for the try is inside a Git checkout; give one outside every checkout');
  if (fs.existsSync(out) && (!fs.statSync(out).isDirectory() || fs.readdirSync(out).length > 0)) stop('the folder for the try exists and is not empty');
  const start = given.start ? path.resolve(given.start) : null;
  if (start && !fs.statSync(start, { throwIfNoEntry: false })?.isDirectory()) stop('the folder with starting files is not there');

  const project = path.join(out, 'project');
  const home = path.join(out, 'home');
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(home);
  if (start) fs.cpSync(start, project, { recursive: true, filter: (from) => path.basename(from).toLowerCase() !== '.git' });
  git(['init', '-q'], project);
  install(checkout, spec.bundle, entry.status, project, home);
  const agents = path.join(project, '.claude', 'agents');
  if (!fs.existsSync(path.join(agents, `${spec.lead}.md`))) {
    const found = fs.existsSync(agents) ? fs.readdirSync(agents).map((name) => name.replace(/\.md$/, '')) : [];
    stop(`the install has no agent ${spec.lead}; it has: ${found.join(', ') || 'none'}`);
  }
  const as = ['-c', 'user.name=project', '-c', 'user.email=project@example.invalid', '-c', 'commit.gpgsign=false', '-c', `core.hooksPath=${home}/no-hooks`];
  git(['add', '-A'], project);
  git([...as, 'commit', '-q', '--allow-empty', '-m', 'project'], project);

  const plan = {
    version: 1,
    commit: git(['rev-parse', 'HEAD'], checkout).trim(),
    clean: git(['status', '--porcelain'], checkout, []).trim() === '',
    checkout,
    specFile,
    ...spec,
    sessions: spec.requests.length,
    sha256: digest(spec.requests),
  };
  const planFile = path.join(out, 'plan.json');
  fs.writeFileSync(planFile, json(plan));
  // The plan file is named as it is, so that it can be copied into the next command.
  console.log(`plan: ${planFile}`);
  say([
    `commit: ${plan.commit} (${plan.clean ? 'clean' : 'WITH UNCOMMITTED CHANGES'})`,
    `bundle: ${plan.bundle}, lead: ${plan.lead}, model: ${plan.model ?? 'the default of the account'}, permission mode: ${plan.permissionMode}`,
    `This try needs ${count(plan.sessions)}. They run on your own Claude account.`,
    ...billing(),
    'No session was started. After a yes: run --plan <plan file> --yes',
  ].join('\n'));
}

// --- run

// Reads a plan and refuses it when the requests or expectations are not the ones of `prepare`. A spec file that was changed later, for the
// next try, stops a run but not the report of this one.
function readPlan(planFile, forRun) {
  if (!planFile) stop(USAGE);
  const file = path.resolve(planFile);
  const plan = readJson(file, 'plan');
  if (plan?.version !== 1 || !Array.isArray(plan.requests)) stop('not a plan of this script');
  const changed = () => stop('the requests or expectations changed since prepare; make a new prepare, the old one stays');
  if (digest(plan.requests) !== plan.sha256) changed();
  if (fs.existsSync(plan.specFile)) {
    let spec = null;
    try { spec = readJson(plan.specFile, 'spec'); } catch (error) { if (forRun) throw error; }
    if (!Array.isArray(spec?.requests) || digest(spec.requests) !== plan.sha256) {
      if (forRun) changed();
      say('the spec file has changed since prepare; this report shows the plan as it was');
    }
  }
  const { change, bundle, lead, requests, model, permissionMode, timeoutMinutes, maxTurns } = plan;
  checkSpec({ change, bundle, lead, requests, model, permissionMode, timeoutMinutes, maxTurns });
  return { plan, folder: path.dirname(file) };
}

const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() === true;

// On Windows only an .exe starts without a shell; elsewhere the file needs the right to run.
function startable(file) {
  if (process.platform === 'win32') return /\.exe$/i.test(file);
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

// The program and the arguments before ours. Never a shell: it would read the arguments as commands.
function claudeCommand(given) {
  if (given) {
    const file = path.resolve(given);
    if (!isFile(file)) stop('--claude: there is no such file');
    if (!/\.[cm]?js$/i.test(file) && !startable(file)) stop('--claude: this file cannot be started without a shell; name the program itself (claude.exe on Windows) or the .js file of the package');
    return /\.[cm]?js$/i.test(file) ? [process.execPath, file] : [file];
  }
  const windows = process.platform === 'win32';
  const dirs = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
  for (const dir of [...dirs, path.join(os.homedir(), '.local', 'bin')]) {
    const file = path.join(dir, windows ? 'claude.exe' : 'claude');
    if (isFile(file)) return [file];
    // An npm install on Windows: the .cmd shim needs a shell, so its package entry is started instead.
    const pkg = path.join(dir, 'node_modules', '@anthropic-ai', 'claude-code');
    if (windows && isFile(path.join(dir, 'claude.cmd')) && isFile(path.join(pkg, 'package.json'))) {
      const { bin } = readJson(path.join(pkg, 'package.json'), 'package file of claude');
      const entry = path.join(pkg, typeof bin === 'string' ? bin : (bin?.claude ?? ''));
      if (isFile(entry)) return /\.[cm]?js$/i.test(entry) ? [process.execPath, entry] : [entry];
    }
  }
  return stop('claude was not found on PATH; give --claude <file>');
}

function killTree(child) {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    else process.kill(-child.pid, 'SIGKILL');
  } catch { /* it ended in the meantime */ }
  child.kill('SIGKILL');
}

// One turn: the request on stdin, the record and stderr straight into their files. `wx` never overwrites.
function turn([program, ...before], args, cwd, prompt, files, milliseconds) {
  const env = { ...process.env };
  for (const name of Object.keys(env)) if (DROPPED_ENV.includes(name.toUpperCase())) delete env[name];
  // `claude -p` stops a background worker 10 minutes after the last turn (seen on 2.1.358); 0 waits, and the try has its own time limit.
  env.CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS = '0';
  const out = fs.openSync(files.record, 'wx');
  const err = fs.openSync(files.stderr, 'wx');
  return new Promise((resolve) => {
    let timedOut = false;
    let timer;
    let child;
    // An interrupted run takes its session with it.
    const interrupted = () => { killTree(child); process.exit(130); };
    const done = (exitCode, error = null) => {
      clearTimeout(timer);
      process.off('SIGINT', interrupted).off('SIGTERM', interrupted);
      resolve({ exitCode, timedOut, error });
    };
    try {
      child = spawn(program, [...before, ...args], { cwd, env, stdio: ['pipe', out, err], windowsHide: true, detached: process.platform !== 'win32' });
      timer = setTimeout(() => { timedOut = true; killTree(child); }, Math.max(1, milliseconds));
      process.once('SIGINT', interrupted).once('SIGTERM', interrupted);
      child.on('error', () => done(null, 'the program could not start'));
      child.on('exit', (code) => done(code));
      child.stdin.on('error', () => {});
      child.stdin.end(prompt);
    } catch {
      done(null, 'the program could not start');
    } finally {
      fs.closeSync(out);
      fs.closeSync(err);
    }
  });
}

// The record as it came: one entry per readable line, with its line number.
function readRecord(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').flatMap((text, index) => {
    try {
      const value = JSON.parse(text);
      return isObject(value) ? [{ line: index + 1, value }] : [];
    } catch {
      return [];
    }
  });
}

// Why a turn did not end normally, or null.
function fault(ended, lines) {
  if (ended.error) return ended.error;
  if (ended.timedOut) return 'time limit';
  if (ended.exitCode !== 0) return `exit code ${ended.exitCode ?? 'none'}`;
  const result = lines.findLast(({ value }) => value.type === 'result')?.value;
  if (!result) return 'cut off: no result line';
  if (result.subtype !== 'success' || result.is_error === true) return `the result is an error: ${result.subtype ?? 'unknown'}`;
  return null;
}

async function session(plan, folder, index, program) {
  const dir = path.join(folder, 'runs', twoDigits(index + 1));
  const cwd = path.join(dir, 'project');
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  // Not recursive: the folder is the claim on this session, and the record of another run is never touched.
  try {
    fs.mkdirSync(dir);
  } catch (error) {
    if (error.code === 'EEXIST') return null;
    throw error;
  }
  const turns = [plan.requests[index].request].flat();
  const state = { turns: [], ended: null };
  const save = () => fs.writeFileSync(path.join(dir, 'session.json'), json(state));
  save();
  fs.cpSync(path.join(folder, 'project'), cwd, { recursive: true, verbatimSymlinks: true });
  const deadline = Date.now() + plan.timeoutMinutes * 60_000;
  let id = null;
  let failed = null;
  for (let i = 0; i < turns.length && !failed; i += 1) {
    if (i > 0 && !isWord(id)) {
      failed = `no session id in the record, turn ${i + 1} was not sent`;
      break;
    }
    const args = ['-p', '--agent', plan.lead, '--strict-mcp-config', '--permission-mode', plan.permissionMode,
      '--output-format', 'stream-json', '--verbose', ...(plan.model ? ['--model', plan.model] : []),
      ...(plan.maxTurns ? ['--max-turns', String(plan.maxTurns)] : []), ...(i > 0 ? ['--resume', id] : [])];
    const files = { record: path.join(dir, `turn-${i + 1}.jsonl`), stderr: path.join(dir, `turn-${i + 1}.stderr.txt`) };
    const ended = await turn(program, args, cwd, turns[i], files, deadline - Date.now());
    const lines = readRecord(files.record);
    id = lines.map(({ value }) => value.session_id).findLast(isText) ?? id;
    failed = fault(ended, lines);
    state.turns.push({ ...ended, fault: failed });
    save();
  }
  state.ended = failed ?? 'normally';
  save();
  return state.ended;
}

async function run(args) {
  const given = options(args, ['plan', 'claude'], ['yes']);
  const { plan, folder } = readPlan(given.plan, true);
  say([`This try has ${count(plan.requests.length)} on your own Claude account. The turns of one session count as one session.`, ...billing()].join('\n'));
  if (!given.yes) stop('nothing was started; after a yes to this number, run again with --yes');
  const open = plan.requests.map((_, i) => i).filter((i) => !fs.existsSync(path.join(folder, 'runs', twoDigits(i + 1))));
  if (open.length === 0) stop('every session already has a record; a second try is a new prepare, and this one stays');
  const skipped = plan.requests.length - open.length;
  if (skipped) say(`${skipped} of them already has a record and is not repeated.`);
  const program = claudeCommand(given.claude);
  for (const index of open) {
    say(`session ${index + 1} started`);
    const ended = await session(plan, folder, index, program);
    if (ended === null) {
      say(`session ${index + 1}: another run has it; its record stays as it is`);
      continue;
    }
    say(`session ${index + 1}: ${ended === 'normally' ? 'ended normally' : `did NOT end normally (${ended})`}`);
    if (ended !== 'normally') process.exitCode = 1;
  }
  say('next: report --plan <plan file>');
}

// --- report

const known = (value) => (value === undefined || value === null || value === '' ? 'unknown' : String(value));
const short = (value, max = 600) => {
  // The home folder goes first: a cut in the middle of it would leave a part of the name.
  const text = hideHome(typeof value === 'string' ? value : JSON.stringify(value) ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max)} [cut, ${text.length} characters]` : text;
};
const fence = (text) => {
  const ticks = '`'.repeat(Math.max(3, ...[...String(text).matchAll(/`+/g)].map((found) => found[0].length + 1)));
  return `${ticks}text\n${text}\n${ticks}`;
};

// What the record lines of all turns show.
function facts(records, cwd) {
  const out = { workers: [], skills: [], files: [], commands: [], errors: [], questions: [], other: [], hooks: [], answers: [] };
  const workerTypes = new Map();
  const calls = new Map();
  const shown = (file) => {
    if (!isText(file)) return 'unknown';
    const relative = path.relative(cwd, path.resolve(cwd, file));
    return relative.startsWith('..') || path.isAbsolute(relative) ? file : relative.replaceAll('\\', '/');
  };
  records.forEach((lines, turnIndex) => {
    for (const { line, value } of lines) {
      const at = `turn ${turnIndex + 1}, line ${line}`;
      if (value.type === 'system' && String(value.subtype).includes('hook')) out.hooks.push(`${at}: ${short(value)}`);
      if (value.type === 'result') {
        for (const denial of Array.isArray(value.permission_denials) ? value.permission_denials : []) {
          out.errors.push(`${at}: permission denied: ${short(denial)}`);
        }
        out.answers.push({ turn: turnIndex + 1, line, text: typeof value.result === 'string' ? value.result : 'unknown' });
      }
      const blocks = Array.isArray(value.message?.content) ? value.message.content.filter(isObject) : [];
      const parent = value.parent_tool_use_id;
      // The lead's lines hold null. A line without the key is not guessed.
      const by = parent === null ? 'lead' : parent === undefined ? 'unknown' : workerTypes.get(parent) ?? 'a worker of unknown type';
      for (const block of blocks) {
        if (block.type === 'tool_result' && block.is_error === true) {
          const call = calls.get(block.tool_use_id);
          const text = Array.isArray(block.content) ? block.content.map((part) => part?.text ?? '').join(' ') : block.content;
          out.errors.push(`${at}: ${call ? `${call.name} by ${call.by}` : 'a call of unknown name'} failed or was refused: ${short(text)}`);
          if (call?.entry) call.entry.text += ' (FAILED or refused, see below)';
        }
        if (block.type !== 'tool_use') continue;
        const input = isObject(block.input) ? block.input : {};
        const call = { name: known(block.name), by };
        calls.set(block.id, call);
        const add = (list, text) => { call.entry = { at, text }; list.push(call.entry); };
        const target = input.file_path ?? input.notebook_path;
        if (block.name === 'Agent' || block.name === 'Task') {
          const type = known(input.subagent_type);
          workerTypes.set(block.id, type);
          add(out.workers, `\`${type}\`, started by ${by}${isText(input.description) ? `: ${short(input.description, 120)}` : ''}`);
        } else if (block.name === 'Workflow') {
          add(out.workers, `Workflow \`${known(input.name ?? input.scriptPath)}\`, started by ${by}`);
        } else if (block.name === 'Skill') {
          add(out.skills, `Skill \`${known(input.skill)}\`, opened by ${by}`);
        } else if (block.name === 'Read' && /(^|[\\/])(SKILL\.md$|references[\\/])/.test(String(target))) {
          add(out.skills, `read \`${shown(target)}\`, by ${by}`);
        } else if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(block.name)) {
          add(out.files, `${block.name} \`${shown(target)}\`, by ${by}`);
        } else if (block.name === 'Bash' || block.name === 'PowerShell') {
          add(out.commands, `${block.name} by ${by}: ${short(input.command ?? 'unknown')}`);
        } else if (block.name === 'AskUserQuestion') {
          const asked = Array.isArray(input.questions) ? input.questions.map((q) => q?.question).filter(isText) : [];
          add(out.questions, `by ${by}: ${asked.join(' / ') || 'unknown'}`);
        } else {
          add(out.other, `${known(block.name)} by ${by}: ${short(input, 300)}`);
        }
      }
    }
  });
  return out;
}

// Every file below a folder without its .git, as a path with slashes.
function filesOf(root) {
  const all = [];
  const walk = (rel) => {
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      if (name === '.git') continue;
      if (entry.isDirectory()) walk(name);
      else all.push(name);
    }
  };
  walk('');
  return all;
}

const content = (file) => (fs.lstatSync(file).isSymbolicLink() ? Buffer.from(fs.readlinkSync(file)) : fs.readFileSync(file));

// What the session committed, on any branch. Git may be gone or broken after a session.
function commitsOf(cwd, prepared) {
  try {
    const base = git(['rev-parse', 'HEAD'], prepared).trim();
    const lines = git(['log', '--all', 'HEAD', '--format=%h %s', `^${base}`], cwd).split('\n').filter(Boolean);
    return [`Commits of the session: ${lines.length}`, ...lines.slice(0, 20).map((line) => `- ${line}`), ...(lines.length > 20 ? [`- and ${lines.length - 20} more`] : [])];
  } catch {
    return ['Commits of the session: unknown'];
  }
}

// The session's project against the prepared one, file by file. Git's own status would miss what the session committed or ignores.
function projectFiles(cwd, prepared) {
  if (!fs.existsSync(cwd) || !fs.existsSync(prepared)) return ['unknown: there is no project copy'];
  const [before, after] = [filesOf(prepared), filesOf(cwd)].map((names) => new Set(names));
  const changes = [
    ...[...after].filter((name) => !before.has(name)).map((name) => ({ kind: 'added', name })),
    ...[...after].filter((name) => before.has(name) && !content(path.join(cwd, name)).equals(content(path.join(prepared, name)))).map((name) => ({ kind: 'changed', name })),
    ...[...before].filter((name) => !after.has(name)).map((name) => ({ kind: 'removed', name })),
  ];
  const changed = new Set(changes.map(({ name }) => name));
  const installed = new Set([...after].filter((name) => name.startsWith('.claude/') && !changed.has(name)));
  return [
    'Against the prepared project:',
    ...(changes.length ? changes.map(({ kind, name }) => `- ${kind}: ${name}`) : ['- no change']),
    '',
    ...commitsOf(cwd, prepared),
    '',
    `Final file list (${installed.size} unchanged files under .claude/ are not listed):`,
    ...[...after].filter((name) => !installed.has(name)).sort().map((name) => `- ${name}`),
  ];
}

function sessionReport(plan, folder, index) {
  const dir = path.join(folder, 'runs', twoDigits(index + 1));
  const cwd = path.join(dir, 'project');
  const stateFile = path.join(dir, 'session.json');
  const state = fs.existsSync(stateFile) ? readJson(stateFile, 'session state') : null;
  const turns = [plan.requests[index].request].flat();
  const numbers = turns.map((_, i) => i + 1).filter((n) => fs.existsSync(path.join(dir, `turn-${n}.jsonl`)));
  const records = numbers.map((n) => readRecord(path.join(dir, `turn-${n}.jsonl`)));
  const init = records.flat().find(({ value }) => value.type === 'system' && value.subtype === 'init')?.value ?? {};
  const found = facts(records, cwd);
  const ended = !state ? 'NO (not run)' : state.ended === 'normally' ? 'yes' : `NO (${state.ended ?? 'interrupted: no end was recorded'})`;
  const listed = Array.isArray(init.agents) ? (init.agents.includes(plan.lead) ? 'yes' : 'no') : 'unknown';
  const servers = Array.isArray(init.mcp_servers) ? init.mcp_servers.map((server) => known(server?.name ?? server)).join(', ') || 'none' : 'unknown';
  const section = (title, entries) => ['', `## ${title}`, '',
    ...(entries.length ? entries.map((entry) => `- ${typeof entry === 'string' ? entry : `${entry.at}: ${entry.text}`}`) : ['None seen in the record.'])];
  const stderr = numbers.map((n) => path.join(dir, `turn-${n}.stderr.txt`)).filter((file) => fs.existsSync(file))
    .map((file) => fs.readFileSync(file, 'utf8').trim()).filter(Boolean).join('\n');
  return [
    `# Session ${index + 1} of ${plan.requests.length}`,
    '',
    'Facts from the record. No verdict.',
    '',
    `- Ended normally: ${ended}`,
    `- Exit codes: ${state?.turns.map((item) => known(item.exitCode)).join(', ') || 'unknown'}`,
    `- Turns sent: ${numbers.length} of ${turns.length} (one session)`,
    `- Model: ${known(init.model)}`,
    `- Claude Code version: ${known(init.claude_code_version)}`,
    `- Lead: started with \`--agent ${plan.lead}\`. In the agent list of the record, \`${plan.lead}\` is listed: ${listed}. Main agent named by the record: ${known(init.agent)}`,
    `- Connected servers: ${servers}`,
    `- Checkout: ${plan.commit} (${plan.clean ? 'clean' : 'with uncommitted changes'}), Bundle ${plan.bundle}, permission mode ${plan.permissionMode}`,
    '',
    '## Request',
    '',
    ...turns.map((text, i) => `Turn ${i + 1}:\n${fence(text)}`),
    ...section('Workers and workflows started', found.workers),
    ...section('Skills opened', found.skills),
    ...section('Files written or edited by a file tool', found.files),
    '',
    '## Files of the project at the end',
    '',
    ...projectFiles(cwd, path.join(folder, 'project')),
    ...section('Commands run', found.commands),
    ...section('Refusals and tool errors', [...found.errors, ...found.hooks]),
    ...section('Questions asked with the question tool', found.questions),
    ...section('Other tool calls', found.other),
    '',
    '## Final answer',
    '',
    ...(found.answers.length ? found.answers.map((answer) => `turn ${answer.turn}, line ${answer.line}:\n${fence(answer.text)}`) : ['unknown: no result line']),
    ...(stderr ? ['', '## Error output of the program', '', fence(stderr)] : []),
    '',
  ].join('\n');
}

function report(args) {
  const given = options(args, ['plan']);
  const { plan, folder } = readPlan(given.plan, false);
  const reports = path.join(folder, 'reports');
  fs.mkdirSync(reports, { recursive: true });
  const write = (name, text) => {
    fs.writeFileSync(path.join(reports, name), hideHome(text));
    say(path.join(reports, name));
  };
  write('expectations.md', [
    '# Expectations',
    '',
    `Written before the first session. Change tried: ${plan.change}`,
    ...plan.requests.flatMap((item, i) => [
      '', `## Session ${i + 1}`, '',
      ...[item.request].flat().map((text) => fence(text)),
      '', 'Must be seen:', ...item.seen.map((text) => `- ${text}`),
      '', 'Must not be seen:', ...item.notSeen.map((text) => `- ${text}`),
    ]),
    '',
  ].join('\n'));
  plan.requests.forEach((_, index) => write(`session-${twoDigits(index + 1)}.md`, sessionReport(plan, folder, index)));
}

async function main([command, ...args]) {
  if (command === 'prepare') return prepare(args);
  if (command === 'run') return run(args);
  if (command === 'report') return report(args);
  return stop(USAGE);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(hideHome(`live-try: ${error instanceof Stop ? error.message : `unexpected failure (${error.code ?? error.message})`}`));
  process.exitCode = 1;
}
