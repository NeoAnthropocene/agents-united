import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import fs from 'fs-extra';

const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  isCancel: (value: unknown) => typeof value === 'symbol',
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(),
  spinner: vi.fn(() => ({ start: vi.fn(), stop: vi.fn() })),
}));

// Terminal prompts are the external boundary of the wizard tests; the command line tests run the built CLI.
vi.mock('@clack/prompts', () => prompts);

import { cli } from '../src/cli.js';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { HARNESS_LINEUP, HOST_REGISTRY } from '../src/core/hosts.js';
import { recordCline } from './helpers/cline-install.js';

const builtCli = path.resolve('dist/cli.js');
const originalCwd = process.cwd();
const BUNDLE = 'software-engineering';
let dir = '';
let home = '';

const strip = (text: string): string => text.replace(new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g'), '');

function run(...args: string[]): { status: number | null; output: string } {
  const res = spawnSync(process.execPath, [builtCli, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, CI: 'true' } });
  return { status: res.status, output: strip((res.stdout || '') + (res.stderr || '')) };
}

/** An install the CLI no longer makes, made through the engine as a user of an earlier release has it. */
async function engineInstall(targets: { hosts: Array<'agents' | 'gemini'>; fanout?: string[]; implicitStore?: boolean }): Promise<void> {
  await new InstallEngine(new RegistryResolver()).install(BUNDLE, { scope: 'project', method: 'copy', targetDir: undefined, ...targets });
}

async function engineInstallHere(targets: Parameters<typeof engineInstall>[0]): Promise<void> {
  process.chdir(dir);
  try {
    await engineInstall(targets);
  } finally {
    process.chdir(originalCwd);
  }
}

const read = (rel: string): Promise<any> => fs.readJson(path.join(dir, rel));
const has = (rel: string): Promise<boolean> => fs.pathExists(path.join(dir, rel));
const tree = async (): Promise<string[]> => (await fs.readdir(dir)).sort();

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'au-lineup-'));
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'au-lineup-home-'));
});

afterEach(async () => {
  process.chdir(originalCwd);
  await fs.remove(dir);
  await fs.remove(home);
});

describe('the line-up', () => {
  it('names Claude Code as the pilot and the others as TBA in order', () => {
    expect(HARNESS_LINEUP.map(h => [h.name, h.status, h.order])).toEqual([
      ['Claude Code', 'pilot', undefined], ['Codex', 'tba', 1], ['Antigravity', 'tba', 2], ['OpenCode', 'tba', 3],
      ['Grok', 'tba', 4], ['DeepSeek', 'tba', undefined], ['Kimi', 'tba', undefined],
    ]);
    // Cursor and Grok are one harness: the id and the folder stay `cursor`, the row is Grok's.
    expect(HARNESS_LINEUP.find(h => h.name === 'Grok')!.ids).toEqual(['cursor']);
    expect(HOST_REGISTRY.cursor.label).toBe('Grok, formerly Cursor (📁 .cursor/)');
    expect(HOST_REGISTRY.cursor.projectDir).toBe('.cursor');
    expect(HOST_REGISTRY.cline.status).toBe('retired');
    expect(HOST_REGISTRY.claude.status).toBe('pilot');
  });
});

describe('a TBA or retired harness is refused', () => {
  const tba = ['codex', 'agents', 'gemini', 'opencode', 'cursor', 'grok', 'deepseek', 'kimi', 'antigravity'];

  it.each(tba)('add -t %s writes nothing and exits 1', async id => {
    const res = run('add', BUNDLE, '-t', id, '-y');
    expect(res.status).toBe(1);
    expect(res.output).toContain('TBA');
    expect(res.output).toContain('-t claude');
    expect(await tree()).toEqual([]);
  });

  it.each([['add', BUNDLE], ['update']])('%s --fanout codex', async (...command) => {
    const res = run(...command, '--fanout', 'codex', '-y');
    expect(res.status).toBe(1);
    expect(res.output).toContain('Codex is TBA');
    expect(res.output).toContain('number 1');
    expect(await tree()).toEqual([]);
  });

  it('init -t codex writes nothing', async () => {
    const res = run('init', '-t', 'codex');
    expect(res.status).toBe(1);
    expect(res.output).toContain('Codex is TBA');
    expect(await tree()).toEqual([]);
  });

  it.each([['-t', 'cline'], ['--fanout', 'cline']])('add %s %s says it is no longer supported, with or without the switch', async (flag, id) => {
    for (const extra of [[], ['--allow-tba-hosts']]) {
      const res = run('add', BUNDLE, flag, id, '-y', ...extra);
      expect(res.status).toBe(1);
      expect(res.output).toContain('Cline is no longer supported');
      expect(res.output).toContain(`agents remove ${BUNDLE}`);
      expect(res.output).not.toMatch(/shut ?down/i);
      expect(await tree()).toEqual([]);
    }
  });

  it('--allow-tba-hosts lets a TBA harness with code through, not one without', async () => {
    expect(run('add', BUNDLE, '-t', 'agents', '--allow-tba-hosts', '-y', '--copy').status).toBe(0);
    expect(await has('.agents/agents-universe.json')).toBe(true);
    for (const [id, name] of [['deepseek', 'DeepSeek'], ['kimi', 'Kimi']] as const) {
      const res = run('add', BUNDLE, '-t', id, '--allow-tba-hosts', '-y');
      expect(res.status).toBe(1);
      expect(res.output).toContain(name);
      expect(res.output).toContain('no code');
    }
  });

  it.each(['cursor', 'grok'])('add -t %s is refused as Grok, with the former name once', async id => {
    const res = run('add', BUNDLE, '-t', id, '-y');
    expect(res.status).toBe(1);
    expect(res.output.match(/Grok \(formerly Cursor\)/g)).toHaveLength(1);
    expect(res.output).toContain('number 4');
    expect(await tree()).toEqual([]);
  });

  // Without -t the default target, Claude Code, comes with a fan-out.
  it.each([['-t', ['cursor']], ['--fanout', ['claude', 'cursor']]])('%s grok with the switch installs into .cursor/ and records cursor', async (flag, recorded) => {
    expect(run('add', BUNDLE, flag, 'grok', '--allow-tba-hosts', '-y', '--copy').status).toBe(0);
    expect(await has('.cursor/agents/orchestrator-engineering.md')).toBe(true);
    expect([...(await read('.agents/agents-universe.json')).fanout].sort()).toEqual(recorded);
  });

  it('grok names the row also for doctor --host, update -t and remove -t', async () => {
    const announced = run('doctor', '--host', 'grok');
    expect(announced.status).toBe(0);
    expect(announced.output).toContain('Grok (formerly Cursor) is TBA');
    await engineInstallHere({ hosts: ['agents'], fanout: ['cursor'], implicitStore: true });
    const installed = run('doctor', '--host', 'grok');
    expect(installed.status, installed.output).toBe(0);
    expect(installed.output).toMatch(/For\s+Grok \(formerly Cursor\)/);
    expect(installed.output.match(/formerly Cursor/g)).toHaveLength(1);
    expect(installed.output).toMatch(/- Grok\s+TBA · installed here/);
    expect(run('update', BUNDLE, '-t', 'grok', '-y').status).toBe(0);
    expect(run('remove', BUNDLE, '-t', 'grok', '-y').status).toBe(0);
    expect(await has('.cursor/agents/orchestrator-engineering.md')).toBe(false);
  });

  it.each(['add', 'update'])('--start on %s is refused before anything is written', async command => {
    const res = run(command, BUNDLE, '-y', '--start');
    expect(res.status).toBe(1);
    expect(res.output).toContain(`agents start ${BUNDLE}`);
    expect(await tree()).toEqual([]);
  });
});

describe('unknown harness ids', () => {
  it.each([['add', BUNDLE, '-y'], ['init'], ['remove', BUNDLE, '-y']])('%s with only an unknown id is an error', async (...command) => {
    const res = run(...command, '-t', 'nope');
    expect(res.status).toBe(1);
    expect(res.output).toContain('nope');
    expect(await tree()).toEqual([]);
  });

  it('update --fanout with only an unknown id is an error', async () => {
    const res = run('update', '--fanout', 'nope', '-y');
    expect(res.status).toBe(1);
    expect(res.output).toContain('nope');
  });

  it('warns and goes on when a valid one is left', async () => {
    const res = run('add', BUNDLE, '-t', 'claude,nope', '-y', '--copy');
    expect(res.status).toBe(0);
    expect(res.output).toContain('nope');
    expect(await has('.claude/agents')).toBe(true);
  });
});

describe('the default is Claude Code', () => {
  it.each([['add', BUNDLE, '-y'], ['init']])('%s installs for Claude only, then update and remove find it without a flag', async (...command) => {
    const added = run(...command);
    expect(added.status).toBe(0);
    expect(await has('.claude/agents')).toBe(true);
    expect(await has('.agents')).toBe(false);
    expect((await read('.claude/.agents-universe/agents-universe.json')).fanout).toEqual(['claude']);

    const updated = run('update', '-y');
    expect(updated.status).toBe(0);
    expect(updated.output).toContain('Successfully processed update');
    expect(await has('.agents')).toBe(false);

    const removed = run('remove', BUNDLE, '-y');
    expect(removed.status).toBe(0);
    expect(await has('.claude/agents')).toBe(false);
  });

  it('a second default add on a Claude install is the normal case', async () => {
    expect(run('add', BUNDLE, '-y', '--copy').status).toBe(0);
    expect(run('add', 'universal-skills', '-y', '--copy').status).toBe(0);
    expect(await has('.agents')).toBe(false);
  });

  it('does not start a second install beside one for TBA harnesses only', async () => {
    await engineInstallHere({ hosts: ['agents'] });
    const before = await read('.agents/agents-universe.json');
    for (const command of [['add', 'universal-skills', '-y'], ['init']]) {
      const res = run(...command);
      expect(res.status).toBe(1);
      expect(res.output).toContain('Antigravity');
      expect(res.output).toContain('-t claude');
      expect(res.output).toContain('-t agents --allow-tba-hosts');
    }
    expect(await read('.agents/agents-universe.json')).toEqual(before);
    expect(await has('.claude')).toBe(false);
    expect(run('add', 'universal-skills', '-y', '--copy', '-t', 'claude').status).toBe(0);
    expect(run('add', 'universal-skills', '-y', '--copy').status).toBe(0);
  });

  it('a removed install does not count', async () => {
    await engineInstallHere({ hosts: ['agents'] });
    expect(run('remove', BUNDLE, '-y').status).toBe(0);
    expect(run('add', BUNDLE, '-y', '--copy').status).toBe(0);
  });
});

describe('existing installs of other harnesses', () => {
  it('update, remove and start keep working for Antigravity without a switch', async () => {
    await engineInstallHere({ hosts: ['agents'] });
    expect(run('update', '-y').status).toBe(0);
    const start = run('start', BUNDLE, '--dry-run');
    expect(start.output).toContain('antigravity');
    expect(run('remove', BUNDLE, '-y').status).toBe(0);
    expect(await has('.agents/agents/orchestrator-engineering.md')).toBe(false);
  });

  it('update leaves the Cline copies as they are and refreshes the other harnesses', async () => {
    await recordCline(dir, 'mixed');
    // The record is cut down: a first update brings the whole team.
    expect(run('update', '-y').status).toBe(0);
    const cline = path.join(dir, '.cline/agents');
    const file = path.join(cline, (await fs.readdir(cline))[0]!);
    await fs.appendFile(file, '\n# edited\n');
    const claude = path.join(dir, '.claude/agents');
    await fs.remove(path.join(claude, (await fs.readdir(claude))[0]!));
    const count = (await fs.readdir(claude)).length;
    const clineFiles = await fs.readdir(cline);

    for (const extra of [['--dry-run'], [], ['--fanout', 'claude']]) {
      const res = run('update', '-y', ...extra);
      expect(res.status).toBe(0);
      expect(res.output).toContain('Cline is no longer supported');
      expect(res.output).toContain(`agents remove ${BUNDLE}`);
      expect(res.output).not.toContain('.cline/agents/');
    }
    expect((await fs.readdir(claude)).length).toBe(count + 1);
    expect(await fs.readFile(file, 'utf8')).toContain('# edited');
    expect(await fs.readdir(cline)).toEqual(clineFiles);
    expect((await read('.agents/agents-universe.json')).fanout).toContain('cline');
  });

  it('a default add beside a Cline-only install is refused with both ways out', async () => {
    await recordCline(dir, 'only');
    const before = await read('.agents/agents-universe.json');
    for (const command of [['add', 'universal-skills', '-y'], ['init']]) {
      const res = run(...command);
      expect(res.status).toBe(1);
      expect(res.output).toContain('Cline is no longer supported');
      expect(res.output).toContain('-t claude');
      expect(res.output).toContain(`agents remove ${BUNDLE}`);
    }
    expect(await read('.agents/agents-universe.json')).toEqual(before);
    expect(await has('.claude')).toBe(false);
  });

  it('an add beside a Cline install keeps its record', async () => {
    await recordCline(dir, 'only');
    expect(run('add', 'universal-skills', '-y', '--copy', '-t', 'claude').status).toBe(0);
    const lock = await read('.agents/agents-universe.json');
    expect([...lock.fanout].sort()).toEqual(['claude', 'cline']);
    expect(lock.implicitStore).toBe(true);
  });

  it('start refuses for Cline, remove takes it away completely', async () => {
    await recordCline(dir, 'only');
    for (const extra of [[], ['--host', 'cline']]) {
      const res = run('start', BUNDLE, '--dry-run', ...extra);
      expect(res.status).toBe(1);
      expect(res.output).toContain('Cline is no longer supported');
      expect(res.output).toContain(`agents remove ${BUNDLE}`);
    }
    expect(run('remove', BUNDLE, '-y').status).toBe(0);
    expect(await has('.cline')).toBe(false);
  });
});

describe('help texts', () => {
  it.each(['add', 'init', 'update', 'remove', 'start', 'doctor'])('%s --help names no Cline and no TBA harness', command => {
    const help = run(command, '--help').output;
    expect(help).not.toMatch(/cline|antigravity|opencode|codex|cursor|gemini|grok|kimi/i);
    expect(help).not.toMatch(/--(start|headless|team)\s/);
  });

  it('start picks Claude Code for a Claude install and for none', async () => {
    expect(run('start', BUNDLE, '--dry-run').output).not.toMatch(/cline/i);
    expect(run('add', BUNDLE, '-y', '--copy').status).toBe(0);
    const res = run('start', BUNDLE, '--dry-run');
    expect(res.output).toContain('Claude');
    expect(res.output).not.toMatch(/cline/i);
  });
});

describe('the wizard', () => {
  const stdoutTty = Object.getOwnPropertyDescriptor(process.stdout, 'isTTY');
  const stdinTty = Object.getOwnPropertyDescriptor(process.stdin, 'isTTY');
  const savedHome = process.env.HOME;

  beforeEach(async () => {
    vi.clearAllMocks();
    process.env.HOME = home;
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    Object.defineProperty(process.stdout, 'isTTY', { configurable: true, value: true });
    Object.defineProperty(process.stdin, 'isTTY', { configurable: true, value: true });
    await fs.ensureDir(path.join(dir, '.cline'));
    process.chdir(dir);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.HOME = savedHome;
    if (stdoutTty) Object.defineProperty(process.stdout, 'isTTY', stdoutTty);
    else Reflect.deleteProperty(process.stdout, 'isTTY');
    if (stdinTty) Object.defineProperty(process.stdin, 'isTTY', stdinTty);
    else Reflect.deleteProperty(process.stdin, 'isTTY');
  });

  it('shows the line-up, asks for no harness and starts with the department', async () => {
    prompts.select.mockResolvedValue(Symbol('cancel'));
    cli.parse([process.execPath, 'agents', 'add'], { run: false });
    await cli.runMatchedCommand();

    expect(prompts.multiselect).not.toHaveBeenCalled();
    const said = prompts.log.message.mock.calls.map(call => strip(String(call[0]))).join('\n');
    expect(said).toContain('Claude Code (pilot)');
    expect(said).toContain('Codex → Antigravity → OpenCode → Grok');
    expect(said).not.toMatch(/cline/i);
    const messages = prompts.select.mock.calls.map(call => (call[0] as { message: string }).message);
    expect(messages).toEqual(['Department']);
  });
});
