import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { underConstructionNotice } from '../src/cli.js';

/** `agents doctor` of the built CLI in temporary folders, with an empty home; and `-t claude` on an install the state folder records. */

const builtCli = path.resolve('dist/cli.js');
const originalCwd = process.cwd();
const BUNDLE = 'software-engineering';
let dir = '';
let home = '';

const strip = (text: string): string => text.replace(new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g'), '');

function runIn(cwd: string, extra: NodeJS.ProcessEnv, ...args: string[]): { status: number | null; output: string } {
  const env = { ...process.env, HOME: home, USERPROFILE: home, CI: 'true', ...extra };
  const res = spawnSync(process.execPath, [builtCli, ...args], { cwd, encoding: 'utf8', env, timeout: 120_000 });
  return { status: res.status, output: strip((res.stdout || '') + (res.stderr || '')) };
}
const run = (cwd: string, ...args: string[]) => runIn(cwd, {}, ...args);
const here = (...args: string[]) => run(dir, ...args);
const has = (rel: string): Promise<boolean> => fs.pathExists(path.join(dir, rel));

/** The environment of a computer whose only program is a stand-in for Claude Code, in the shape of its npm install; or of one without it. */
async function computer(claude: 'with Claude Code' | 'without Claude Code'): Promise<NodeJS.ProcessEnv> {
  const bin = path.join(home, 'bin');
  await fs.ensureDir(bin);
  if (claude === 'with Claude Code') {
    for (const name of ['claude', 'claude.cmd']) await fs.writeFile(path.join(bin, name), '', { mode: 0o755 });
    await fs.outputFile(path.join(bin, 'node_modules/@anthropic-ai/claude-code/cli.js'), "console.log('2.1.358 (Claude Code)');\n");
  }
  // Windows may spell the variable "Path": both spellings are set, so the real one cannot win.
  return { ...Object.fromEntries(Object.keys(process.env).filter(key => key.toUpperCase() === 'PATH').map(key => [key, bin])), PATH: bin, CLAUDE_BIN_PATH: '' };
}

/** An install the CLI no longer makes, made through the engine as a user of an earlier release has it. */
async function engineInstall(fanout: string[]): Promise<void> {
  process.chdir(dir);
  try {
    await new InstallEngine(new RegistryResolver()).install(BUNDLE, { scope: 'project', method: 'copy', hosts: ['agents'], fanout });
  } finally {
    process.chdir(originalCwd);
  }
}

beforeEach(async () => {
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-doctor-')));
  home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-doctor-home-')));
});

afterEach(async () => {
  process.chdir(originalCwd);
  await fs.remove(dir);
  await fs.remove(home);
});

describe('agents doctor', () => {
  it('a fresh install: healthy, one row for the MCP servers, and --host claude shows the commands', async () => {
    const env = await computer('with Claude Code');
    expect(here('add', BUNDLE, '-y').status).toBe(0);
    const plain = runIn(dir, env, 'doctor');
    expect(plain.status, plain.output).toBe(0);
    expect(plain.output).toContain('software-engineering (5 agents');
    expect(plain.output).toContain('native package');
    expect(plain.output).toMatch(/(\d+) of \1 unchanged/);
    expect(plain.output).not.toContain('claude mcp add');
    expect(plain.output).toContain('See them: agents doctor --host claude');
    expect(plain.output).toContain('Everything that was checked is healthy.');
    expect(plain.output).not.toMatch(/projected|Declared Deltas|canonical store/);
    const asked = runIn(dir, env, 'doctor', '--host', 'claude');
    expect(asked.status, asked.output).toBe(0);
    expect(asked.output).toContain('claude mcp add');
    expect(asked.output).toMatch(/things? needs? your attention/);
    const [, set, declared] = /MCP servers\s+(\d+) of (\d+) set up, optional/.exec(plain.output)!;
    expect(Number(/(\d+) MCP servers? not set up/.exec(asked.output)![1])).toBe(Number(declared) - Number(set));
  });

  it('without Claude Code on the computer: that is the one thing to look at, and the MCP servers stay optional', async () => {
    expect(here('add', BUNDLE, '-y').status).toBe(0);
    const { status, output } = runIn(dir, await computer('without Claude Code'), 'doctor');
    expect(status, output).toBe(0);
    expect(output).toContain('not found on this computer');
    expect(output).toMatch(/MCP servers\s+\d+ of \d+ set up, optional/);
    expect(output).toContain('1 thing needs your attention.');
    expect(output).not.toContain('Everything that was checked is healthy.');
  });

  it('a deleted file is named with a command that restores it', async () => {
    here('add', BUNDLE, '-y');
    await fs.remove(path.join(dir, '.claude/agents/orchestrator-engineering.md'));
    const out = here('doctor').output;
    expect(out).toContain('1 installed file missing');
    const repair = /Repair: agents (update .*)/.exec(out)![1];
    expect(here(...repair.split(' ')).status).toBe(0);
    expect(await has('.claude/agents/orchestrator-engineering.md')).toBe(true);
  });

  it('a home install: run at home it reads as one; elsewhere it is mentioned', () => {
    expect(here('add', BUNDLE, '-g', '-y').status).toBe(0);
    const atHome = run(home, 'doctor').output;
    expect(atHome).toMatch(/home folder\s+\(/);
    expect(atHome).toContain(`agents start ${BUNDLE} -g`);
    const commands = run(home, 'doctor', '--host', 'claude').output;
    expect(commands).toContain('--scope user');
    expect(commands).not.toContain('--scope project');
    // A fresh home install is not called outdated: the freshness check renders it as a home install.
    expect(atHome).not.toContain('older than this release');
    expect(here('doctor').output).toMatch(/home folder has an install/);
  });

  it('--host: an unknown id is an error; a TBA harness that is not installed is not audited', () => {
    const unknown = here('doctor', '--host', 'nonsense');
    expect(unknown.status).toBe(1);
    expect(unknown.output).toContain('unknown harness "nonsense"');
    expect(unknown.output).toContain('claude');
    expect(unknown.output).not.toMatch(/healthy|cline/i);
    const tba = here('doctor', '--host', 'codex');
    expect(tba.status).toBe(0);
    expect(tba.output).toContain('Codex is TBA');
    expect(tba.output).not.toContain('Checks');
  });
});

describe('-t claude on an install that the state folder records', () => {
  it.each([[[] as string[]], [['-g']]])('agents remove -t claude %j removes a normal install', async scope => {
    const root = scope.length ? home : dir;
    expect(here('add', BUNDLE, '-y', ...scope).status).toBe(0);
    const res = here('remove', BUNDLE, '-t', 'claude', '-y', ...scope);
    expect(res.status, res.output).toBe(0);
    expect(await fs.pathExists(path.join(root, '.claude/agents'))).toBe(false);
  });

  it('agents update -t claude finds it', () => {
    here('add', BUNDLE, '-y');
    const res = here('update', BUNDLE, '-t', 'claude', '-y');
    expect(res.status, res.output).toBe(0);
    expect(res.output).toContain('Successfully processed update');
  });

  it('refuses, and changes nothing, when the record also holds another harness', async () => {
    await engineInstall(['claude', 'cursor']);
    for (const command of ['remove', 'update']) {
      const res = here(command, BUNDLE, '-t', 'claude', '-y');
      expect(res.status, res.output).toBe(1);
      expect(res.output).toMatch(/cursor/i);
      expect(res.output).toContain(command === 'remove' ? `agents remove ${BUNDLE}` : 'agents update');
    }
    expect(await has('.claude/agents/orchestrator-engineering.md')).toBe(true);
    expect(await has('.cursor')).toBe(true);
    expect(here('remove', BUNDLE, '-t', 'claude,cursor,agents', '-y').status).toBe(0);
  });

  it('refuses to remove a single skill or agent with -t claude from a shared record', async () => {
    await engineInstall(['claude', 'cursor']);
    const lock = await fs.readJson(path.join(dir, '.agents/agents-universe.json'));
    for (const item of [lock.installed.skills[0], lock.installed.agents[0].replace(/\.md$/, '')]) {
      const res = here('remove', item, '-t', 'claude', '-y');
      expect(res.status, res.output).toBe(1);
      expect(res.output).toContain('Nothing was removed');
    }
    expect(await fs.readJson(path.join(dir, '.agents/agents-universe.json'))).toEqual(lock);
  });
});

describe('-t claude with the .agents/ library (--canonical-store, --plugin)', () => {
  const lockfile = () => fs.readJson(path.join(dir, '.agents/agents-universe.json'));

  it.each(['--canonical-store', '--plugin'])('%s is an install for Claude Code alone', async flag => {
    const added = here('add', BUNDLE, '-t', 'claude', flag, '-y');
    expect(added.status, added.output).toBe(0);
    const doctor = here('doctor').output;
    expect(doctor).toMatch(/For\s+Claude Code\n/);
    expect(doctor).toContain('main library .agents/');
    expect(doctor).not.toContain('Antigravity  ');
    expect(doctor).not.toContain('installed here');
    expect(doctor.match(/MCP servers\s+\d+ of \d+ set up/g)).toHaveLength(1);
    expect(doctor).not.toContain('MCP (');
    expect(here('doctor', '--host', 'claude').output.match(/MCP servers? not set up for/g)).toHaveLength(1);
    expect(here('start', BUNDLE, '--dry-run').output).toContain('.claude/agents/');
    // A second bundle and an update keep it that way.
    expect(here('add', 'universal-skills', '-y').status).toBe(0);
    expect(here('update', BUNDLE, '-t', 'claude', '-y').status).toBe(0);
    expect(here('doctor').output).not.toContain('installed here');
    const removed = here('remove', BUNDLE, '-t', 'claude', '-y');
    expect(removed.status, removed.output).toBe(0);
  });

  it('-t agents,claude stays an install for both', () => {
    expect(here('add', BUNDLE, '-t', 'agents,claude', '--allow-tba-hosts', '-y').status).toBe(0);
    expect(here('doctor').output).toMatch(/For\s+(Claude Code, Antigravity|Antigravity, Claude Code)/);
  });

  it('a library added to an Antigravity install does not take Antigravity out of the record', () => {
    expect(here('add', BUNDLE, '-t', 'agents', '--allow-tba-hosts', '-y').status).toBe(0);
    expect(here('add', BUNDLE, '-t', 'claude', '--canonical-store', '-y').status).toBe(0);
    expect(here('doctor').output).toContain('Antigravity');
    expect(here('doctor').output).toMatch(/installed here/);
  });

  it('an old record without the choice keeps its meaning', async () => {
    here('add', BUNDLE, '-t', 'claude', '--canonical-store', '-y');
    const lock = await lockfile();
    delete lock.implicitStore;
    await fs.writeJson(path.join(dir, '.agents/agents-universe.json'), lock);
    expect(here('update', '--all').status).toBe(0);
    expect((await lockfile()).implicitStore).toBeUndefined();
    expect(here('doctor').output).toMatch(/installed here/);
  });

  it('--host cline with nothing of Cline recorded: says so, audits nothing, exit 0', () => {
    here('add', BUNDLE, '-y');
    const res = here('doctor', '--host', 'cline');
    expect(res.status, res.output).toBe(0);
    expect(res.output).toContain('Cline is no longer supported');
    expect(res.output).toContain('Nothing of it is installed here');
    expect(res.output).not.toMatch(/executable|Checks|agents remove/);
  });

  it('agent-factory: the roles are counted once and the lead is named', () => {
    const added = here('add', 'agent-factory', '-t', 'claude', '--allow-under-construction', '--copy', '-y');
    expect(added.status, added.output).toBe(0);
    const out = here('doctor').output;
    const roles = /in place in the (\d+) roles/.exec(out)![1];
    expect(out).toContain(`(${roles} agents`);
    expect(out).toMatch(/Team lead\s+orchestrator-agent-factory/);
    expect(out).not.toMatch(/\b2 (files|agents)\b/);
  });

  it('a change of method is refused in part with the command for the whole install, with -g at home', () => {
    for (const bundle of [BUNDLE, 'universal-skills']) expect(here('add', bundle, '-g', '-y').status).toBe(0);
    const refused = here('add', BUNDLE, '-g', '--no-native', '-y');
    expect(refused.status).toBe(1);
    expect(refused.output).toContain('agents update --no-native -g');
    const partly = here('update', BUNDLE, '-g', '--no-native', '-y');
    expect(partly.status).toBe(1);
    expect(partly.output).toContain('agents update --no-native -g');
    expect(here('update', '--no-native', '-g').status).toBe(0);
  });
});

describe('what start and the factory notice say', () => {
  it('names .agents/ in the opening prompt only when the install has it', () => {
    here('add', BUNDLE, '-y');
    const plan = here('start', BUNDLE, '--dry-run');
    expect(plan.output).toContain('.claude/agents/');
    expect(plan.output).not.toContain('.agents/');
  });

  it.each([
    ['a native install with a library', ['--canonical-store'], false],
    ['translated copies with a library', ['--canonical-store', '--no-native'], true],
    ['translated copies without one', ['--no-native'], false],
  ] as [string, string[], boolean][])('%s: whether the opening prompt names .agents/ as the source', (_name, flags, named) => {
    expect(here('add', BUNDLE, '-t', 'claude', ...flags, '-y').status).toBe(0);
    const plan = here('start', BUNDLE, '--dry-run').output;
    expect(/source of truth stays the canonical store/.test(plan)).toBe(named);
  });

  it('the differences from the shared base roles: asked for on a native install, shown on a translated one', () => {
    here('add', BUNDLE, '-y');
    expect(here('doctor').output).not.toMatch(/works differently|compares with/);
    expect(here('doctor', '--host', 'claude').output).toContain('How Claude Code compares with the shared base roles');
    here('update', '--all', '--no-native');
    expect(here('doctor').output).toContain('Where Claude Code works differently');
  });

  it('the agent-factory notice needs no --native', async () => {
    const bundle = await new RegistryResolver().getBundle('agent-factory');
    const notice = underConstructionNotice(bundle!);
    expect(notice).toContain('agents add agent-factory -t claude --allow-under-construction');
    expect(notice).not.toContain('--native');
  });
});

describe('a note that goes to a pipe', () => {
  it('keeps a long line whole, so a command in it can be copied', () => {
    here('add', BUNDLE, '-y');
    const plan = here('start', BUNDLE, '--dry-run').output;
    expect(plan.split('\n').find(line => line.includes('--add-dir='))).toContain(dir);
    expect(plan.split('\n').some(line => line.length > 300)).toBe(true);
  });
});
