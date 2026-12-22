#!/usr/bin/env node
// Gives one specialist a folder of its own to work in as a separate session of the Claude desktop app.
//   prepare --project <dir> --role <role> --name <short-name> [--branch <branch>]
//   check   <folder>
//   remove  <folder> [--ignored-ok]
// The folder is a git worktree. Its private settings file names the role, so the session comes up as that specialist.
// Exit codes: 0 done, 1 refused or wrong role, 2 the role could not be read.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SETTINGS = '.claude/settings.local.json';
const EXCLUDE_LINE = `/${SETTINGS}`;
const MARK = 'agents-united-role-session.json';
const MOST_SESSIONS = 3;
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$/;
const USAGE = [
  'Commands:',
  '  prepare --project <dir> --role <role> --name <short-name> [--branch <branch>]',
  '  check <folder>',
  '  remove <folder> [--ignored-ok]',
].join('\n');

class Refusal extends Error {}
const refuse = message => { throw new Refusal(message); };

/** Git with a clean environment: a variable such as GIT_DIR from a hook must not point it at another repository. */
function git(cwd, ...args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|PREFIX)$/i.test(key)));
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, maxBuffer: 64 * 1024 * 1024 }).replace(/\r?\n$/, '');
}
const tryGit = (cwd, ...args) => { try { return git(cwd, ...args); } catch { return null; } };
const firstLine = error => String(error?.stderr || error?.message || error).trim().split(/\r?\n/)[0];

const real = folder => { try { return fs.realpathSync.native(path.resolve(folder)); } catch { return null; } };
const samePath = (a, b) => {
  const [x, y] = [a, b].map(item => path.normalize(item).replace(/[\\/]+$/, ''));
  return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y;
};

function readOptions(argv, valued, flags = []) {
  const found = { rest: [] };
  for (let at = 0; at < argv.length; at += 1) {
    const key = argv[at].replace(/^--/, '');
    if (argv[at].startsWith('--') && valued.includes(key)) found[key] = argv[at += 1];
    else if (argv[at].startsWith('--') && flags.includes(key)) found[key] = true;
    else if (argv[at].startsWith('-')) refuse(`Unknown option ${argv[at]}.\n${USAGE}`);
    else found.rest.push(argv[at]);
  }
  return found;
}

/** The marks of the sessions that prepare made in this repository and that still have their worktree. */
function openSessions(project) {
  const folder = path.join(path.resolve(project, git(project, 'rev-parse', '--git-common-dir')), 'worktrees');
  return fs.existsSync(folder) ? fs.readdirSync(folder).filter(name => fs.existsSync(path.join(folder, name, MARK))) : [];
}

function prepare(argv, print, deps) {
  const options = readOptions(argv, ['project', 'role', 'name', 'branch']);
  const { role, name } = options;
  if (!options.project || !role || !name) refuse(`prepare needs --project, --role and --name.\n${USAGE}`);
  if (deps.platform !== 'win32') refuse('This works on Windows only for now: on macOS and Linux nobody has tested yet which role comes up. Use a subagent.');
  if (!SLUG.test(role) || !SLUG.test(name)) refuse('The role and the name take small letters, digits and hyphens only.');
  if (role.startsWith('orchestrator-')) refuse('A lead does not run as a worker. Name a specialist.');
  const branch = options.branch ?? `session/${name}`;

  const project = real(options.project);
  const top = project && tryGit(project, 'rev-parse', '--show-toplevel');
  if (!top) refuse('The project is not a git repository, so there is no worktree to make. Use a subagent.');
  if (!samePath(real(top), project)) refuse('Name the top folder of the repository as --project.');
  if (tryGit(project, 'rev-parse', '--verify', '--quiet', 'HEAD^{commit}') === null) refuse('The repository has no commit yet. Use a subagent.');
  if (branch.startsWith('-') || tryGit(project, 'check-ref-format', '--branch', branch) === null) refuse(`"${branch}" is no valid branch name.`);
  if (tryGit(project, 'show-ref', '--verify', '--quiet', `refs/heads/${branch}`) !== null) refuse(`The branch ${branch} already exists. Choose another --name.`);

  // The new worktree holds what the last commit holds, so the commit is the place to look.
  const inCommit = file => tryGit(project, 'cat-file', '-e', `HEAD:${file}`) !== null;
  const roleFile = `.claude/agents/${role}.md`;
  const missing = file => refuse(`${file} is not in the last commit, so the new folder would not have it. Commit the .claude folder to use separate sessions, or use a subagent.`);
  if (!inCommit(roleFile)) missing(roleFile);
  const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(git(project, 'show', `HEAD:${roleFile}`))?.[1] ?? '';
  const hooks = [...new Set([...head.matchAll(/\$\{?CLAUDE_PROJECT_DIR\}?\/([\w./-]+)/g)].map(match => match[1]))];
  if (!hooks.length) refuse(`The role ${role} names no guard, so nothing would hold it back in a session of its own. Use a subagent.`);
  for (const hook of hooks) if (!inCommit(hook)) missing(hook);
  if (inCommit(SETTINGS)) refuse(`${SETTINGS} is in the last commit. It is a private file, and this script does not overwrite it. Use a subagent.`);

  if (openSessions(project).length >= MOST_SESSIONS) refuse('Three separate sessions are open in this project already. Finish and remove one first.');
  const folder = path.join(path.dirname(project), `${path.basename(project)}-sessions`, name);
  if (fs.existsSync(folder)) refuse(`The folder ${folder} already exists. Choose another --name.`);

  const uncommitted = git(project, 'status', '--porcelain').split('\n').filter(Boolean).length;
  const exclude = path.resolve(project, git(project, 'rev-parse', '--git-path', 'info/exclude'));
  const before = fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : null;
  const undo = [];
  try {
    const parent = path.dirname(folder);
    if (!fs.existsSync(parent)) { fs.mkdirSync(parent); undo.push(() => fs.rmdirSync(parent)); }
    git(project, 'worktree', 'add', '-q', '-b', branch, folder, 'HEAD');
    undo.push(() => git(project, 'branch', '-d', branch), () => git(project, 'worktree', 'remove', folder));
    if (!(before ?? '').split(/\r?\n/).includes(EXCLUDE_LINE)) {
      undo.push(() => { if (before === null) fs.rmSync(exclude); else fs.writeFileSync(exclude, before); });
      fs.mkdirSync(path.dirname(exclude), { recursive: true });
      fs.writeFileSync(exclude, `${before ?? ''}${before && !before.endsWith('\n') ? '\n' : ''}${EXCLUDE_LINE}\n`);
    }
    const settings = path.join(folder, SETTINGS);
    fs.writeFileSync(settings, `${JSON.stringify({ agent: role }, null, 2)}\n`, { flag: 'wx' });
    undo.push(() => fs.rmSync(settings));
    if (git(folder, 'status', '--porcelain', '--', SETTINGS)) refuse(`${SETTINGS} would show up in git: a rule of the project brings it back into view. Use a subagent.`);
    const model = /^model:\s*["']?([^\s"'#]+)/m.exec(head)?.[1] ?? null;
    fs.writeFileSync(path.join(git(folder, 'rev-parse', '--absolute-git-dir'), MARK), `${JSON.stringify({ role, branch, created: Date.now() })}\n`);
    print(JSON.stringify({ folder, role, model, branch, uncommitted }, null, 2));
    return 0;
  } catch (error) {
    const left = [];
    for (const step of undo.reverse()) { try { step(); } catch (problem) { left.push(firstLine(problem)); } }
    refuse(`${error instanceof Refusal ? error.message : `The folder could not be made: ${firstLine(error)}`}${left.length ? `\nNot everything could be cleaned up: ${left.join('; ')}` : '\nNothing was left behind.'}`);
  }
}

/** The worktree that prepare made, with its mark; every other folder is refused. */
function ours(given) {
  const folder = given && real(given);
  const top = folder && tryGit(folder, 'rev-parse', '--show-toplevel');
  const data = top && samePath(real(top), folder) && tryGit(folder, 'rev-parse', '--absolute-git-dir');
  if (!data || !fs.existsSync(path.join(data, MARK))) refuse('This folder was not made by "role-session.mjs prepare", so it is left alone.');
  return { folder, mark: JSON.parse(fs.readFileSync(path.join(data, MARK), 'utf8')) };
}

/** Reads the newest session record of this one folder. The format is not documented: when in doubt the answer is unknown. */
function check(argv, print, deps) {
  const [given] = readOptions(argv, []).rest;
  if (!given) refuse(`check needs a folder.\n${USAGE}`);
  const { folder, mark } = ours(given);
  const records = path.join(deps.configDir, 'projects', folder.replace(/[^a-zA-Z0-9]/g, '-'));
  let role = null;
  let model = null;
  let here = false;
  if (fs.existsSync(records)) {
    const newest = fs.readdirSync(records).filter(name => name.endsWith('.jsonl'))
      .map(name => ({ file: path.join(records, name), time: fs.statSync(path.join(records, name)).mtimeMs }))
      .sort((a, b) => b.time - a.time)[0];
    // Two seconds of room, because some file systems store times that coarsely.
    if (newest && newest.time >= mark.created - 2000) {
      for (const line of fs.readFileSync(newest.file, 'utf8').split('\n')) {
        let entry;
        try { entry = JSON.parse(line); } catch { continue; }
        if (typeof entry?.cwd === 'string' && samePath(entry.cwd, folder)) here = true;
        if (entry?.type === 'agent-setting' && typeof entry.agentSetting === 'string') role = entry.agentSetting;
        if (entry?.type === 'assistant' && /^claude-/.test(entry.message?.model ?? '')) model = entry.message.model;
      }
    }
  }
  const known = here && role !== null;
  const match = !known ? 'unknown' : role === mark.role ? 'yes' : 'no';
  print(JSON.stringify({ match, role: known ? role : null, model: known ? model : null }));
  return { yes: 0, no: 1, unknown: 2 }[match];
}

function remove(argv, print) {
  const options = readOptions(argv, [], ['ignored-ok']);
  if (!options.rest[0]) refuse(`remove needs a folder.\n${USAGE}`);
  const { folder } = ours(options.rest[0]);
  const branch = tryGit(folder, 'symbolic-ref', '--short', '--quiet', 'HEAD');
  if (!branch) refuse('The folder stands on no branch, so its commits could be lost. Put them on a branch first.');
  const entries = git(folder, 'status', '--porcelain', '--ignored', '-z').split('\0').filter(Boolean);
  const unsaved = entries.filter(entry => !entry.startsWith('!! '));
  if (unsaved.length) refuse(`Work is not committed yet, so nothing was removed:\n${unsaved.map(entry => `  ${entry}`).join('\n')}`);
  const ignored = entries.map(entry => entry.slice(3)).filter(file => file !== SETTINGS);
  if (ignored.length && !options['ignored-ok']) refuse(`These files are ignored by git and would be lost:\n${ignored.map(file => `  ${file}`).join('\n')}\nAsk the user. After a yes, call remove again with --ignored-ok.`);
  const project = path.dirname(path.resolve(folder, git(folder, 'rev-parse', '--git-common-dir')));
  try { git(project, 'worktree', 'remove', folder); } catch (error) { refuse(`Git did not remove the folder: ${firstLine(error)}\nIf the session is still open there, let the user archive it first.`); }
  try { fs.rmdirSync(path.dirname(folder)); } catch { /* other sessions still have their folder in it */ }
  print(`Removed ${folder}. The branch ${branch} and its commits stay.`);
  return 0;
}

export function main(argv, print = console.log, deps = {}) {
  const settled = { platform: process.platform, configDir: process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), ...deps };
  const command = { prepare, check, remove }[argv[0]];
  try {
    if (!command) refuse(USAGE);
    return command(argv.slice(1), print, settled);
  } catch (error) {
    print(error instanceof Refusal ? error.message : `Stopped: ${firstLine(error)}`);
    return 1;
  }
}

if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
