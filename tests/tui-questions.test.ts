import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

const CANCEL = vi.hoisted(() => Symbol('cancel'));
const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(), autocomplete: vi.fn(), autocompleteMultiselect: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(() => ({ start: vi.fn(), stop: vi.fn() })),
}));

// Terminal prompts are the external boundary; registry and installation stay real.
vi.mock('@clack/prompts', () => prompts);

import { cli } from '../src/cli.js';
import { InstallEngine } from '../src/core/installer.js';
import { UninstallEngine } from '../src/core/uninstaller.js';

/** The questions of add, remove and update: one question, a cancel that changes nothing, and none without a terminal. */

interface Prompt {
  message: string;
  initialValue?: unknown;
  options: Array<{ value: string; label: string; hint?: string }>;
}

const originalCwd = process.cwd();
const KEYS = ['USERPROFILE', 'HOME', 'APPDATA'] as const;
const saved: Record<string, string | undefined> = {};
const tty = { stdin: Object.getOwnPropertyDescriptor(process.stdin, 'isTTY'), stdout: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY') };
let root: string;
let workspace: string;
let home: string;

const strip = (text: string): string => text.replace(/\x1B\[[0-9;]*m/g, '');
const asked = (index: number): Prompt => prompts.select.mock.calls[index]![0] as Prompt;
const printed = (mock: ReturnType<typeof vi.fn>): string => strip(mock.mock.calls.map(call => String(call[0])).join('\n'));
const role = (): string => path.join(workspace, '.claude/agents/orchestrator-engineering.md');

async function runCommand(...args: string[]): Promise<void> {
  cli.parse([process.execPath, 'agents', ...args], { run: false });
  await cli.runMatchedCommand();
}

function terminal(stdin: boolean): void {
  Object.defineProperty(process.stdin, 'isTTY', { configurable: true, value: stdin });
  Object.defineProperty(process.stdout, 'isTTY', { configurable: true, value: true });
}

function answers(...values: unknown[]): void {
  for (const value of values) prompts.select.mockResolvedValueOnce(value);
}

async function installed(): Promise<void> {
  await runCommand('add', 'software-engineering', '-y');
  vi.clearAllMocks();
}

async function expectCancelledWithNothingWritten(): Promise<void> {
  expect(printed(prompts.outro)).toContain('Cancelled. Nothing was changed.');
  expect(await fs.readdir(workspace)).toEqual([]);
  expect(await fs.readdir(home)).toEqual([]);
}

beforeEach(async () => {
  vi.clearAllMocks();
  prompts.select.mockReset().mockResolvedValue(CANCEL);
  prompts.confirm.mockReset().mockResolvedValue(CANCEL);
  prompts.text.mockReset().mockResolvedValue(CANCEL);
  prompts.autocomplete.mockReset().mockResolvedValue(CANCEL);
  prompts.autocompleteMultiselect.mockReset().mockResolvedValue(CANCEL);
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'tui-questions-'));
  workspace = path.join(root, 'ws');
  home = path.join(root, 'home');
  await fs.ensureDir(workspace);
  await fs.ensureDir(home);
  for (const key of KEYS) saved[key] = process.env[key];
  process.env.USERPROFILE = home;
  process.env.HOME = home;
  process.env.APPDATA = path.join(home, 'appdata');
  process.chdir(workspace);
  terminal(true);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(async () => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  for (const stream of ['stdin', 'stdout'] as const) {
    const before = tty[stream];
    if (before) Object.defineProperty(process[stream], 'isTTY', before);
    else Reflect.deleteProperty(process[stream], 'isTTY');
  }
  await fs.remove(root);
});

describe('add: a cancel at any question changes nothing', () => {
  it.each<[string, string[], unknown[]]>([
    ['the department', [], [CANCEL]],
    ['the Bundles', [], ['engineering']],
    ['the search', [], ['__search__']],
    ['one item', [], ['__item__']],
    ['under construction', [], ['contributor', CANCEL]],
    ['the one question', ['software-engineering'], [CANCEL]],
    ['the cancel answer', ['software-engineering'], ['cancel']],
    ['where', ['software-engineering'], ['settings', CANCEL]],
    ['the guard', ['software-engineering'], ['settings', 'project']],
  ])('%s', async (_name, args, values) => {
    const install = vi.spyOn(InstallEngine.prototype, 'install');
    answers(...values);

    await runCommand('add', ...args);

    // The number in the summary comes from a dry run.
    expect(install.mock.calls.filter(([, options]) => options?.dryRun !== true)).toEqual([]);
    await expectCancelledWithNothingWritten();
  });
});

describe('add: the questions', () => {
  it('asks for the department and the Bundles, then asks once', async () => {
    answers('engineering');
    prompts.autocompleteMultiselect.mockResolvedValueOnce(['software-engineering']);

    await runCommand('add');

    expect(prompts.intro.mock.calls.map(call => strip(String(call[0])))).toEqual(['Add Bundles']);
    expect(printed(prompts.log.message)).toContain('Claude Code (pilot)');
    expect(asked(0).message).toBe('Department');
    expect(asked(0).options[0]).toMatchObject({ value: '__search__', label: 'All departments', hint: 'type to search' });
    expect(asked(0).options.at(-1)).toMatchObject({ value: '__item__', label: 'One agent, Skill or workflow' });
    const labels = prompts.autocompleteMultiselect.mock.calls[0]![0].options.map((option: { label: string }) => strip(option.label)).join(' ');
    expect(labels).not.toMatch(/Essentials|[\u{1F300}-\u{1FAFF}]|\(software/u);
    expect(asked(1).message).toBe('Install this Bundle? Esc goes back.');
    expect(asked(1).options.map(option => option.value)).toEqual(['install', 'settings', 'cancel']);
    expect(prompts.select).toHaveBeenCalledTimes(2);
  });

  it('says what the guard blocks before the question, and Install turns it on', async () => {
    const install = vi.spyOn(InstallEngine.prototype, 'install');
    answers('install');

    await runCommand('add', 'software-engineering');

    const said = printed(prompts.log.message).replace(/\s+/g, ' ');
    expect(said).toContain('git push --force');
    expect(said).toContain('.claude/settings.json');
    const statement = prompts.log.message.mock.calls.findIndex(call => String(call[0]).includes('git push --force'));
    expect(prompts.log.message.mock.invocationCallOrder[statement]!).toBeLessThan(prompts.select.mock.invocationCallOrder[0]!);
    expect(install.mock.calls.at(-1)![1]!.sessionGuard).toBe('project');
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(printed(prompts.log.message)).toContain('Next step');
    expect(printed(prompts.outro)).toContain('✔ Software Engineering Team is installed.');
  });

  it('Change settings asks where and the guard, no method, and then the question again', async () => {
    const install = vi.spyOn(InstallEngine.prototype, 'install');
    answers('settings', 'global', 'install');
    prompts.confirm.mockResolvedValueOnce(false);

    await runCommand('add', 'software-engineering');

    expect(prompts.select.mock.calls.map(call => (call[0] as Prompt).message)).toEqual([
      'Install this Bundle?', 'Where? Esc goes back.', 'Install this Bundle?',
    ]);
    expect(install.mock.calls.at(-1)![1]).toMatchObject({ scope: 'global', sessionGuard: false, dryRun: false });
    expect(await fs.readdir(workspace)).toEqual([]);
  });

  it('asks about a whole department once, with the number of Bundles', async () => {
    answers('engineering');
    prompts.autocompleteMultiselect.mockResolvedValueOnce(['domain:engineering']);

    await runCommand('add');

    expect(asked(1).message).toMatch(/^Install these \d+ Bundles\? Esc goes back\.$/);
    expect(prompts.confirm).not.toHaveBeenCalled();
    await expectCancelledWithNothingWritten();
  });

  it('asks nothing in a dry run, nor when stdin is no terminal', async () => {
    await runCommand('add', 'software-engineering', '--dry-run');
    expect(prompts.select).not.toHaveBeenCalled();

    terminal(false);
    const install = vi.spyOn(InstallEngine.prototype, 'install');
    await runCommand('add', 'software-engineering', '-y');
    expect(prompts.select).not.toHaveBeenCalled();
    expect(install.mock.calls[0]![1]!.sessionGuard).toBeUndefined();
  });
});

describe('add --dry-run and the session guard', () => {
  const said = (): string => [printed(prompts.log.message), ...prompts.note.mock.calls.map(call => strip(String(call[0])))].join(' ').replace(/\s+/g, ' ');
  const files = ['.claude/settings.json', '.claude/hooks/agents-universe-session-guard.js'];

  it('names the two files that the question adds', async () => {
    await runCommand('add', 'software-engineering', '--dry-run');
    for (const file of files) expect(said()).toContain(file);
    expect(said()).toContain('-y');
    expect(await fs.readdir(workspace)).toEqual([]);
  });

  it('names them for the flag, also without a terminal', async () => {
    terminal(false);
    await runCommand('add', 'software-engineering', '--dry-run', '--session-guard');
    for (const file of files) expect(said()).toContain(file);
  });

  it.each([[['-y']], [['--no-session-guard']]])('is silent where no guard is added %j', async flags => {
    await runCommand('add', 'software-engineering', '--dry-run', ...flags);
    expect(said()).not.toContain(files[1]);
  });
});

describe('list and find', () => {
  it.each<[string, unknown[], unknown[], number]>([
    ['the search text', ['__search__'], [CANCEL], 1],
    ['the search results', ['__search__', CANCEL], ['engineering'], 2],
    ['under construction', ['contributor', 'agent-factory', 'install', CANCEL], [], 4],
    ['the prerequisites', ['organization', 'digital-agency', 'install', CANCEL], [], 4],
  ])('list: a cancel at %s ends the command', async (_name, choices, words, questions) => {
    const install = vi.spyOn(InstallEngine.prototype, 'install');
    answers(...choices);
    for (const word of words) prompts.text.mockResolvedValueOnce(word);

    await runCommand('list');

    expect(prompts.select).toHaveBeenCalledTimes(questions);
    expect(prompts.outro).toHaveBeenCalledTimes(1);
    expect(install).not.toHaveBeenCalled();
    expect(await fs.readdir(workspace)).toEqual([]);
  });

  it.each([['list', []], ['find', ['git-guardrails', '-i']]] as [string, string[]][])('%s asks nothing when stdin is no terminal', async (command, args) => {
    terminal(false);
    await runCommand(command, ...args);
    expect(prompts.select).not.toHaveBeenCalled();
  });

  it.each([
    ['list', [], ['engineering', 'software-engineering', 'install', 'force']],
    ['find', ['git-guardrails', '-i'], ['git-guardrails']],
  ] as [string, string[], string[]][])('%s: an install that fails ends with exit code 1', async (command, args, choices) => {
    vi.spyOn(InstallEngine.prototype, 'install').mockRejectedValue(new Error('no room'));
    answers(...choices);
    const before = process.exitCode;
    try {
      process.exitCode = undefined;
      await runCommand(command, ...args);
      expect(printed(prompts.outro)).toContain('Error: no room');
      expect(process.exitCode).toBe(1);
    } finally {
      process.exitCode = before;
    }
  });
});

describe('remove', () => {
  it.each<[string, () => Promise<string>]>([
    ['what is not installed', async () => 'product-design'],
    ['an edited file of the main library', async () => {
      await runCommand('add', 'universal-skills', '--canonical-store', '--copy', '-y');
      const skills = path.join(workspace, '.agents/skills');
      const folder = path.join(skills, (await fs.readdir(skills))[0]!);
      expect((await fs.lstat(folder)).isSymbolicLink()).toBe(false);
      await fs.appendFile(path.join(folder, 'SKILL.md'), '\nmine\n');
      return 'universal-skills';
    }],
  ])('%s: the error comes before any question', async (_name, prepare) => {
    const name = await prepare();
    const uninstall = vi.spyOn(UninstallEngine.prototype, 'uninstall');
    vi.spyOn(process, 'exit').mockImplementation(code => { throw new Error(`exit ${code}`); });

    await expect(runCommand('remove', name)).rejects.toThrow('exit 1');

    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(uninstall.mock.calls.every(call => call[1]?.dryRun === true)).toBe(true);
  });

  it('shows the plan and keeps everything on No', async () => {
    await installed();
    prompts.confirm.mockResolvedValueOnce(false);

    await runCommand('remove', 'software-engineering');

    expect(prompts.confirm.mock.calls[0]![0]).toMatchObject({ message: 'Remove Software Engineering Team from this project?', initialValue: false });
    expect(printed(prompts.log.message)).toMatch(/\d+ files will be deleted in this project\./);
    expect(printed(prompts.outro)).toContain('Cancelled. Nothing was changed.');
    expect(await fs.pathExists(role())).toBe(true);
  });

  it('names an edited file before the question and removes on Yes', async () => {
    await installed();
    await fs.appendFile(role(), '\nmy line\n');
    prompts.confirm.mockResolvedValueOnce(true);

    await runCommand('remove', 'software-engineering');

    expect(printed(prompts.log.message)).toContain('.claude/agents/orchestrator-engineering.md');
    expect(await fs.pathExists(role())).toBe(false);
  });

  it('lists the installs without pictures, and a cancel changes nothing', async () => {
    await installed();

    await runCommand('remove');

    expect(asked(0).options.map(option => option.label).join(' ')).not.toMatch(/[\u{1F300}-\u{1FAFF}⚡]/u);
    expect(printed(prompts.outro)).toContain('Cancelled. Nothing was changed.');
    expect(await fs.pathExists(role())).toBe(true);
  });

  it('asks nothing with -y', async () => {
    await installed();
    await runCommand('remove', 'software-engineering', '-y');
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(await fs.pathExists(role())).toBe(false);
  });
});

describe('update', () => {
  it('asks nothing when no edited file would be replaced', async () => {
    await installed();
    await runCommand('update', 'software-engineering');
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(printed(prompts.log.message)).toContain('Updated in this project');
  });

  it.each([
    ['No', false, true],
    ['Esc', CANCEL, true],
    ['Yes', true, false],
  ])('names an edited file first: %s', async (_name, answer, keeps) => {
    await installed();
    await fs.appendFile(role(), '\nmy line\n');
    prompts.confirm.mockResolvedValueOnce(answer);

    await runCommand('update', 'software-engineering');

    expect(prompts.confirm.mock.calls[0]![0]).toMatchObject({ message: 'Replace it with the shipped text?', initialValue: false });
    expect(printed(prompts.log.message)).toContain('.claude/agents/orchestrator-engineering.md');
    expect((await fs.readFile(role(), 'utf8')).includes('my line')).toBe(keeps);
    expect(await fs.pathExists(path.join(workspace, '.agents-universe-backup'))).toBe(!keeps);
  });

  it('asks nothing with -y', async () => {
    await installed();
    await fs.appendFile(role(), '\nmy line\n');
    await runCommand('update', 'software-engineering', '-y');
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(await fs.readFile(role(), 'utf8')).not.toContain('my line');
  });
});

describe('the lists on the real clack', () => {
  it('one question, its answers and nothing else: no line of key help', async () => {
    const real = await vi.importActual<typeof import('@clack/prompts')>('@clack/prompts');
    const { PassThrough } = await import('node:stream');
    const drawn = async (options: object): Promise<string> => {
      const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: () => undefined });
      const output = Object.assign(new PassThrough(), { isTTY: true, columns: 80, rows: 24 });
      let text = '';
      output.on('data', chunk => { text += String(chunk); });
      const answer = real.select({ message: 'Which?', options: [{ value: 'a', label: 'One' }, { value: 'b', label: 'Two' }], input, output, ...options } as never);
      input.write('\r');
      expect(await answer).toBe('a');
      return strip(text);
    };
    expect(await drawn({})).toContain('navigate');
    expect(await drawn({ showInstructions: false })).not.toContain('navigate');
  });

  it('every list of ours leaves it out', async () => {
    answers('engineering', 'settings', 'project');
    prompts.autocompleteMultiselect.mockResolvedValueOnce(['software-engineering']);
    await runCommand('add');
    expect(prompts.select.mock.calls.length).toBeGreaterThan(2);
    for (const [options] of prompts.select.mock.calls) expect(options).toMatchObject({ showInstructions: false });
  });
});
