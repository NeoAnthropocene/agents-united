// The Skill role-session: a specialist works in its own session of the Claude desktop app. The script makes the folder,
// checks which role came up, and cleans up. Every case runs on a small git repository of its own.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

interface Deps { platform?: string; configDir?: string }
interface RoleSession { main(argv: string[], print?: (line: string) => void, deps?: Deps): number }

const SCRIPT = path.resolve('registry/skills/role-session/scripts/role-session.mjs');
const script = await import(/* @vite-ignore */ pathToFileURL(SCRIPT).href) as RoleSession;

let root: string;
let project: string;
let configDir: string;

const git = (cwd: string, ...args: string[]): string => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const write = (file: string, text: string): void => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const run = (argv: string[], deps: Deps = {}): { code: number; out: string; json: Record<string, unknown> } => {
  const lines: string[] = [];
  const code = script.main(argv, line => lines.push(line), { platform: 'win32', configDir, ...deps });
  const out = lines.join('\n');
  let json: Record<string, unknown> = {};
  try { json = JSON.parse(out) as Record<string, unknown>; } catch { /* a refusal is plain text */ }
  return { code, out, json };
};
const prepare = (...more: string[]) => run(['prepare', '--project', project, '--role', 'backend-architect', '--name', 'orders-api', ...more]);
const ROLE = [
  '---', 'name: backend-architect', 'model: sonnet', 'hooks:',
  '  PreToolUse: [{"matcher":"Bash","hooks":[{"type":"command","command":"node","args":["${CLAUDE_PROJECT_DIR}/.claude/hooks/agents-universe-guard.js"],"onFailure":"block"}]}]',
  '---', '', '# backend-architect', '',
].join('\n');
const commitAll = (message: string): void => { git(project, 'add', '-A'); git(project, 'commit', '-qm', message); };
const state = (): string => [git(project, 'worktree', 'list'), git(project, 'branch', '--list'), git(project, 'status', '--porcelain'), fs.readFileSync(path.join(project, '.git', 'info', 'exclude'), 'utf8')].join('\n--\n');
const EXCLUDE = '/.claude/settings.local.json';

beforeEach(() => {
  root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'role-session-')));
  project = path.join(root, 'shop');
  configDir = path.join(root, 'config');
  fs.mkdirSync(project);
  git(project, 'init', '-q', '-b', 'main');
  git(project, 'config', 'user.name', 'Test');
  git(project, 'config', 'user.email', 'test@example.invalid');
  git(project, 'config', 'core.autocrlf', 'false');
  write(path.join(project, '.gitignore'), '.env\nnode_modules/\n');
  write(path.join(project, '.claude/agents/backend-architect.md'), ROLE);
  write(path.join(project, '.claude/agents/orchestrator-engineering.md'), ROLE.replaceAll('backend-architect', 'orchestrator-engineering'));
  write(path.join(project, '.claude/hooks/agents-universe-guard.js'), '// guard\n');
  write(path.join(project, '.claude/settings.json'), '{"agent":"orchestrator-engineering"}\n');
  commitAll('start');
});
afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

describe('prepare', () => {
  it('makes a worktree on its own branch that comes up as the role', () => {
    const { code, json } = prepare();
    expect(code).toBe(0);
    const folder = String(json.folder);
    expect(folder).toBe(path.join(root, 'shop-sessions', 'orders-api'));
    expect(json).toMatchObject({ role: 'backend-architect', model: 'sonnet', branch: 'session/orders-api', uncommitted: 0 });
    expect(JSON.parse(fs.readFileSync(path.join(folder, '.claude/settings.local.json'), 'utf8'))).toEqual({ agent: 'backend-architect' });
    expect(git(folder, 'branch', '--show-current')).toBe('session/orders-api');
    expect(git(folder, 'status', '--porcelain')).toBe('');
    git(folder, 'add', '-A');
    expect(git(folder, 'diff', '--cached', '--name-only')).toBe('');
    expect(git(project, 'status', '--porcelain')).toBe('');
  });

  it('adds the exclude line once, and leaves the other lines alone', () => {
    const file = path.join(project, '.git/info/exclude');
    fs.writeFileSync(file, 'mine.txt');
    prepare();
    run(['prepare', '--project', project, '--role', 'backend-architect', '--name', 'second']);
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    expect(lines.filter(line => line === EXCLUDE)).toHaveLength(1);
    expect(lines[0]).toBe('mine.txt');
  });

  it('says how much uncommitted work the new session will not see', () => {
    write(path.join(project, 'draft.txt'), 'draft');
    expect(prepare().json.uncommitted).toBe(1);
  });

  it.each([
    ['another system', () => undefined, { platform: 'darwin' }, /Windows/],
    ['no repository', () => fs.rmSync(path.join(project, '.git'), { recursive: true, force: true }), {}, /git repository/],
    ['a role that is not there', () => { git(project, 'rm', '-q', '.claude/agents/backend-architect.md'); git(project, 'commit', '-qm', 'x'); }, {}, /backend-architect\.md.*commit/s],
    ['a guard that is not there', () => { git(project, 'rm', '-q', '.claude/hooks/agents-universe-guard.js'); git(project, 'commit', '-qm', 'x'); }, {}, /agents-universe-guard\.js/],
    ['a role without a guard', () => { write(path.join(project, '.claude/agents/backend-architect.md'), '---\nname: backend-architect\nmodel: sonnet\n---\n'); commitAll('x'); }, {}, /names no guard/],
    ['a private settings file in the commit', () => { write(path.join(project, EXCLUDE), '{}'); git(project, 'add', '-f', '.claude/settings.local.json'); git(project, 'commit', '-qm', 'x'); }, {}, /settings\.local\.json/],
    ['a branch that exists', () => { git(project, 'branch', 'session/orders-api'); }, {}, /branch/],
    ['a folder that exists', () => { fs.mkdirSync(path.join(root, 'shop-sessions/orders-api'), { recursive: true }); }, {}, /already exists/],
  ])('refuses and changes nothing: %s', (_name, arrange, deps, message) => {
    arrange();
    const before = fs.existsSync(path.join(project, '.git')) ? state() : '';
    const { code, out } = run(['prepare', '--project', project, '--role', 'backend-architect', '--name', 'orders-api'], deps as Deps);
    expect(code).toBe(1);
    expect(out).toMatch(message);
    if (before) expect(state()).toBe(before);
  });

  it('takes the role and the guard from the commit, not from files that are only on disk', () => {
    git(project, 'rm', '-rq', '--cached', '.claude');
    git(project, 'commit', '-qm', 'x');
    expect(prepare().out).toMatch(/not in the last commit/);
  });

  it.each([['--role', '../evil'], ['--role', 'orchestrator-engineering'], ['--name', '../../x'], ['--name', '-f'], ['--branch', '--force']])('refuses %s %s', (flag, value) => {
    const argv = ['prepare', '--project', project, '--role', 'backend-architect', '--name', 'orders-api'];
    const at = argv.indexOf(flag);
    if (at < 0) argv.push(flag, value); else argv[at + 1] = value;
    const before = state();
    expect(run(argv).code).toBe(1);
    expect(state()).toBe(before);
  });

  it('takes away what it made when a later step fails', () => {
    // A rule of the project that brings the private file back into view makes the last check fail.
    write(path.join(project, '.gitignore'), '!/.claude/settings.local.json\n');
    commitAll('x');
    const before = state();
    const { code, out } = prepare();
    expect(code).toBe(1);
    expect(out).toMatch(/would show up in git/);
    expect(state()).toBe(before);
    expect(fs.existsSync(path.join(root, 'shop-sessions'))).toBe(false);
  });

  it('stops at three sessions at a time', () => {
    for (const name of ['one', 'two', 'three']) expect(run(['prepare', '--project', project, '--role', 'backend-architect', '--name', name]).code).toBe(0);
    expect(prepare().out).toMatch(/three/i);
  });
});

describe('check', () => {
  const record = (folder: string, name: string, lines: unknown[]): string => {
    const file = path.join(configDir, 'projects', folder.replace(/[^a-zA-Z0-9]/g, '-'), `${name}.jsonl`);
    write(file, lines.map(line => JSON.stringify(line)).join('\n') + '\nnot json\n');
    return file;
  };
  const session = (folder: string, role: string, cwd = folder): unknown[] => [
    { type: 'agent-setting', agentSetting: role },
    { type: 'user', cwd, message: { content: 'SECRET WORDS' } },
    { type: 'assistant', cwd, message: { model: 'claude-sonnet-5-6', content: [{ type: 'text', text: 'SECRET WORDS' }] } },
  ];

  it('says yes for the role, with the model, and prints no text of the conversation', () => {
    const folder = String(prepare().json.folder);
    record(folder, 'a', session(folder, 'backend-architect'));
    const { code, out, json } = run(['check', folder]);
    expect(code).toBe(0);
    expect(json).toEqual({ match: 'yes', role: 'backend-architect', model: 'claude-sonnet-5-6' });
    expect(out).not.toContain('SECRET');
  });

  it('says no when it came up as a lead', () => {
    const folder = String(prepare().json.folder);
    record(folder, 'a', session(folder, 'orchestrator-engineering'));
    expect(run(['check', folder])).toMatchObject({ code: 1, json: { match: 'no', role: 'orchestrator-engineering' } });
  });

  it('reads the newest record only', () => {
    const folder = String(prepare().json.folder);
    const old = record(folder, 'a', session(folder, 'backend-architect'));
    const later = new Date(Date.now() + 60_000);
    fs.utimesSync(record(folder, 'b', session(folder, 'orchestrator-engineering')), later, later);
    expect(fs.existsSync(old)).toBe(true);
    expect(run(['check', folder]).json.match).toBe('no');
  });

  it('says unknown without a record, without a role in it, for another folder, and for a record older than the worktree', () => {
    const folder = String(prepare().json.folder);
    const unknown = { code: 2, json: { match: 'unknown' } };
    expect(run(['check', folder])).toMatchObject(unknown);
    record(folder, 'a', session(folder, 'backend-architect').slice(1));
    expect(run(['check', folder])).toMatchObject(unknown);
    record(folder, 'a', session(folder, 'backend-architect', path.join(root, 'elsewhere')));
    expect(run(['check', folder])).toMatchObject(unknown);
    const past = new Date(Date.now() - 3_600_000);
    fs.utimesSync(record(folder, 'a', session(folder, 'backend-architect')), past, past);
    expect(run(['check', folder])).toMatchObject(unknown);
  });

  it('refuses a folder that prepare did not make', () => {
    expect(run(['check', project])).toMatchObject({ code: 1 });
    expect(run(['check', project]).out).toMatch(/not made by/);
  });
});

describe('remove', () => {
  const made = (): string => String(prepare().json.folder);

  it('takes the worktree away and keeps the branch, its commits and the exclude line', () => {
    const folder = made();
    write(path.join(folder, 'work.txt'), 'work');
    git(folder, 'add', '-A');
    git(folder, 'commit', '-qm', 'work');
    const { code, out } = run(['remove', folder]);
    expect(code).toBe(0);
    expect(out).toContain('session/orders-api');
    expect(fs.existsSync(folder)).toBe(false);
    expect(fs.existsSync(path.dirname(folder))).toBe(false);
    expect(git(project, 'log', '-1', '--format=%s', 'session/orders-api')).toBe('work');
    expect(fs.readFileSync(path.join(project, '.git/info/exclude'), 'utf8')).toContain(EXCLUDE);
  });

  it.each([['new', 'new.txt'], ['changed', '.gitignore']])('keeps everything when a file is %s', (_name, file) => {
    const folder = made();
    write(path.join(folder, file), 'unsaved');
    const { code, out } = run(['remove', folder, '--ignored-ok']);
    expect(code).toBe(1);
    expect(out).toContain(file);
    expect(fs.readFileSync(path.join(folder, file), 'utf8')).toBe('unsaved');
  });

  it('names ignored files and waits for a second call', () => {
    const folder = made();
    write(path.join(folder, '.env'), 'TOKEN=secret-value');
    const first = run(['remove', folder]);
    expect(first.code).toBe(1);
    expect(first.out).toContain('.env');
    expect(first.out).not.toContain('secret-value');
    expect(fs.existsSync(path.join(folder, '.env'))).toBe(true);
    expect(run(['remove', folder, '--ignored-ok']).code).toBe(0);
    expect(fs.existsSync(folder)).toBe(false);
  });

  it('keeps commits that stand on no branch', () => {
    const folder = made();
    git(folder, 'checkout', '-q', '--detach');
    expect(run(['remove', folder])).toMatchObject({ code: 1 });
    expect(fs.existsSync(folder)).toBe(true);
  });

  it('refuses the project itself and a worktree that somebody else made', () => {
    const other = path.join(root, 'other');
    git(project, 'worktree', 'add', '-q', '-b', 'other', other);
    for (const folder of [project, other, path.join(root, 'nothing')]) expect(run(['remove', folder]).code).toBe(1);
    expect(fs.existsSync(other)).toBe(true);
  });
});

describe('the script as a program', () => {
  it('never passes a force flag to git', () => {
    expect(fs.readFileSync(SCRIPT, 'utf8')).not.toMatch(/['"](--force|-f|-D|-B)['"]/);
  });

  it('answers wrong use with its commands and exit code 1', () => {
    for (const argv of [[], ['prepare'], ['check'], ['destroy', project]]) {
      const { code, out } = run(argv);
      expect(code).toBe(1);
      expect(out).toMatch(/prepare|--role/);
    }
  });
});

describe('the leads and the Skill say the same', () => {
  const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
  const leads = fs.readdirSync(path.resolve('registry/hosts/claude/agents')).filter(name => name.startsWith('orchestrator-')).map(name => name.replace('.md', ''));
  const holders = ['orchestrator-digital-agency', 'orchestrator-engineering'];
  const skill = read('registry/skills/role-session/SKILL.md');

  const adr = read('docs/adr/0111-a-specialist-can-work-in-its-own-session.md');
  const ruleOf = (lead: string): string => read(`registry/hosts/claude/agents/${lead}.md`).split('\n').find(line => line.includes('`role-session`')) ?? '';
  const texts: [string, string][] = [...holders.map((lead): [string, string] => [lead, ruleOf(lead)]), ['the Skill', skill], ['ADR 0111', adr.slice(adr.indexOf('## Decision'), adr.indexOf('## Tried live'))]];

  it.each(texts)('%s: a subagent is the default, and only two reasons open a session', (_name, text) => {
    expect(text).toMatch(/subagent (?:is the default|by default)/i);
    expect(text).toMatch(/asks in their own words to open, follow or steer the specialist, or asks for a session/);
    expect(text).toMatch(/several pull requests, or work that should outlast (?:your|the lead's) session/);
    expect(text).not.toMatch(/may want to/);
  });

  it.each(texts)('%s: a small job gets one sentence for the subagent, and the user chooses', (_name, text) => {
    expect(text).toMatch(/job is small[^\n]*one sentence that a subagent is quicker[^\n]*(?:let the user choose|the user chooses)/);
  });

  it.each(texts)('%s: a branch of its own is no reason, and the lead reads what the session really did', (_name, text) => {
    expect(text).toMatch(/branch of its own is no reason[^\n]*worktree/i);
    expect(text).toMatch(/before (?:you review or report, read|the lead reviews or reports, it reads) the branch and the session's last report/i);
  });

  it('a difference from the brief counts as the wish of the user only when the report says so', () => {
    const step = /^7\. \*\*When it reports.*$/m.exec(skill)?.[0] ?? '';
    expect(step).toContain('look in the last report for who decided it');
    expect(step).toMatch(/does not say that the user did[^.]*open[^.]*ask the user/);
    expect(step).toContain('Do not undo it before the answer');
    expect(step).not.toContain("for the user's wish");
  });

  it('the ADR names the price and what nobody has measured', () => {
    const price = adr.slice(adr.indexOf('## Consequences'));
    for (const part of ['set-up', 'overview', 'clean-up']) expect(price).toContain(part);
    expect(price).toMatch(/Nobody has compared the quota use/);
  });

  it.each(holders)('%s names the other conditions and the way back to a subagent', lead => {
    const text = read(`registry/hosts/claude/agents/${lead}.md`);
    const rule = text.split('\n').filter(line => line.includes('`role-session`'));
    expect(rule).toHaveLength(1);
    for (const part of ['stands on its own', 'branch or a pull request', '`start_session`', 'Windows', 'git repository', 'the user says yes to that session', 'Without the session tools nothing changes']) expect(rule[0]).toContain(part);
  });

  it('no other lead offers it', () => {
    expect(leads.filter(lead => read(`registry/hosts/claude/agents/${lead}.md`).includes('role-session')).sort()).toEqual(holders);
  });

  it('ships with the bundles of both leads', () => {
    const catalog = JSON.parse(read('registry/bundles.json')) as { bundles?: unknown };
    const bundles = Object.values((catalog.bundles ?? catalog) as Record<string, { name: string; skills?: string[] }>);
    const having = bundles.filter(bundle => bundle.skills?.includes('role-session')).map(bundle => bundle.name).sort();
    expect(having).toEqual(['digital-agency', 'full', 'software-engineering']);
  });

  it.each(holders)('%s loads the Skill before it asks, because the Skill says how to ask', lead => {
    expect(read(`registry/hosts/claude/agents/${lead}.md`)).toContain('Load the Skill `role-session` before you ask, and follow it.');
  });

  it('asks once, as the end of a turn, so that the yes is a message of the user', () => {
    const step = (number: number): string => new RegExp(`^${number}\\. .*$`, 'm').exec(skill.slice(skill.indexOf('## Step-by-Step')))?.[0] ?? '';
    expect(step(1)).toContain('Finish every consultation first');
    expect(step(1)).toContain('end your turn with the question');
    expect(step(1)).toContain('not in a question box');
    expect(step(2)).toContain('Only after the yes');
    expect(skill).toMatch(/refuses because the turn was not started by the user[^\n]*one sentence[^\n]*ask once more/);
  });

  it('takes the current model of the family that the role file names, and carries no version of its own', () => {
    expect(skill).toContain('the newest model id of that family that your own session text lists');
    expect(skill).toContain('never an id from memory');
    expect(skill).not.toMatch(/claude-(?:opus|sonnet|haiku|fable)-|(?:Opus|Sonnet|Haiku|Fable) \d/);
  });

  it('the Skill holds the worker until its role is checked, and asks before every loss', () => {
    for (const part of ['wait for my go', 'use_worktree: false', '--ignored-ok', 'both parts of the second proof', 'A yes to the plan is not a yes to a session', 'Do not push, post, send or launch']) expect(skill).toContain(part);
  });
});

describe('the script and the Skill where the usual way is closed', () => {
  it('has no `#!` line: with Windows line endings it keeps this file from loading, and every caller starts it with node', () => {
    expect(fs.readFileSync(SCRIPT, 'utf8').startsWith('#!')).toBe(false);
  });

  it('names the terminal way for a place without the session tools: the same prepare, the same first lines, the same clean-up', () => {
    const skill = fs.readFileSync(path.resolve('registry/skills/role-session/SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
    const way = /## Without the session tools\n([\s\S]*?)\n## /.exec(skill)?.[1] ?? '';
    expect(way).toMatch(/step 2/);
    expect(way).toMatch(/types `claude`/);
    expect(way).toMatch(/You cannot message that session/);
    expect(way).toMatch(/Steps 7 and 8 stay the same/);
    expect(way).not.toContain('--agent');
  });
});
