import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type * as ChildProcess from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

const CANCEL = vi.hoisted(() => Symbol('cancel'));
const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(), autocomplete: vi.fn(), autocompleteMultiselect: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(() => ({ start: vi.fn(), stop: vi.fn(), error: vi.fn(), message: vi.fn(), clear: vi.fn() })),
}));
const child = vi.hoisted(() => ({ spawn: vi.fn() }));
// The terminal and the second program are the external boundaries; the registry and the installs stay real.
vi.mock('@clack/prompts', () => prompts);
vi.mock('node:child_process', async original => ({ ...await original<typeof ChildProcess>(), spawn: child.spawn }));

import { cli } from '../src/cli.js';
import { InstallEngine } from '../src/core/installer.js';
import { BACK_CODE, MENU_ENV } from '../src/core/menu-sign.js';

/** Esc is one step back, Ctrl+C ends the command, and only under the menu a step out ends with the code for it (ADR 0152). */

interface Shown { message: string; options: { value: string; label: string }[]; initialValue?: unknown; initialValues?: unknown }

const originalCwd = process.cwd();
const env = { ...process.env };
const tty = { stdin: Object.getOwnPropertyDescriptor(process.stdin, 'isTTY'), stdout: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY') };
let root = '';
let workspace = '';

// eslint-disable-next-line no-control-regex
const strip = (text: string): string => text.replace(/\x1b\[[0-9;]*m/g, '');
const said = (mock: { mock: { calls: unknown[][] } }): string => strip(mock.mock.calls.flat().join('\n'));
const shown = (mock: ReturnType<typeof vi.fn>): Shown[] => mock.mock.calls.map(([question]) => question as Shown);
const messages = (mock: ReturnType<typeof vi.fn>): string[] => shown(mock).map(question => strip(question.message));

/** The key that clack read last is what tells Esc from Ctrl+C. */
const ESC = Symbol('esc');
function answers(mock: ReturnType<typeof vi.fn>, ...values: unknown[]): void {
  for (const value of values) {
    mock.mockImplementationOnce(async () => {
      if (value === ESC) process.stdin.emit('keypress', '\x1b', { name: 'escape' });
      else if (value === CANCEL) process.stdin.emit('keypress', '\x03', { name: 'c', ctrl: true });
      return value === ESC ? CANCEL : value;
    });
  }
}

async function run(...args: string[]): Promise<number> {
  cli.parse([process.execPath, 'agents', ...args], { run: false });
  await cli.runMatchedCommand();
  return Number(process.exitCode ?? 0);
}

const underMenu = (): void => { process.env[MENU_ENV] = '1'; };
/** A command that the catalogue starts ends with `code`. */
function childEndsWith(code: number): void {
  child.spawn.mockImplementation(() => {
    const started = new EventEmitter();
    setImmediate(() => started.emit('close', code));
    return started;
  });
}

beforeEach(async () => {
  vi.clearAllMocks();
  for (const ask of [prompts.select, prompts.multiselect, prompts.confirm, prompts.text, prompts.autocomplete, prompts.autocompleteMultiselect]) {
    ask.mockReset().mockResolvedValue(CANCEL);
  }
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'menu-way-back-')));
  workspace = path.join(root, 'ws');
  const home = path.join(root, 'home');
  await fs.ensureDir(workspace);
  await fs.ensureDir(home);
  Object.assign(process.env, { HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata') });
  delete process.env.CI;
  delete process.env.CLAUDE_CONFIG_DIR;
  delete process.env[MENU_ENV];
  process.chdir(workspace);
  process.exitCode = undefined;
  for (const stream of ['stdin', 'stdout'] as const) Object.defineProperty(process[stream], 'isTTY', { configurable: true, value: true });
  // A stand-in terminal has no raw mode; the program puts it back after a command.
  process.stdin.setRawMode ??= (() => process.stdin) as typeof process.stdin.setRawMode;
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(async () => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  process.exitCode = undefined;
  for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
  Object.assign(process.env, env);
  for (const stream of ['stdin', 'stdout'] as const) {
    const before = tty[stream];
    if (before) Object.defineProperty(process[stream], 'isTTY', before);
    else Reflect.deleteProperty(process[stream], 'isTTY');
  }
  await fs.remove(root);
});

const nothingWritten = async (): Promise<void> => expect(await fs.readdir(workspace)).toEqual([]);

describe('how a command ends without a change', () => {
  it.each<[string, unknown]>([['Esc', ESC], ['the Cancel row', 'cancel']])('%s: typed, with 0; under the menu, with the code for "back"', async (_name, answer) => {
    answers(prompts.select, answer);
    expect(await run('add', 'software-engineering')).toBe(0);
    expect(said(prompts.outro)).toContain('Cancelled. Nothing was changed.');

    underMenu();
    answers(prompts.select, answer);
    expect(await run('add', 'software-engineering')).toBe(BACK_CODE);
    await nothingWritten();
  });

  it('Ctrl+C ends as before, also under the menu', async () => {
    underMenu();
    answers(prompts.select, CANCEL);
    expect(await run('add', 'software-engineering')).toBe(0);
    expect(said(prompts.outro)).toContain('Cancelled. Nothing was changed.');
  });

  it('the sign of the menu does not reach a program that is started', async () => {
    underMenu();
    await run('add', 'software-engineering');
    expect(process.env[MENU_ENV]).toBeUndefined();
  });
});

describe('add', () => {
  it('Esc in the question after the picking goes back to the same list, with what was marked', async () => {
    answers(prompts.select, 'engineering', ESC, CANCEL);
    answers(prompts.autocompleteMultiselect, ['software-engineering'], ESC);

    await run('add');

    expect(messages(prompts.select)).toEqual(['Department', 'Install this Bundle? Esc goes back.', 'Department']);
    expect(shown(prompts.autocompleteMultiselect)[1]!.initialValues).toEqual(['software-engineering']);
    expect(shown(prompts.select)[2]!.initialValue).toBe('engineering');
    expect(said(prompts.outro)).toBe('Cancelled. Nothing was changed.');
    await nothingWritten();
  });

  it('under the menu the first question says that Esc goes back', async () => {
    underMenu();
    answers(prompts.select, ESC);
    expect(await run('add')).toBe(BACK_CODE);
    expect(messages(prompts.select)).toEqual(['Department Esc goes back.']);
  });

  it('Esc in "Where?" goes back to the question, with nothing changed', async () => {
    const install = vi.spyOn(InstallEngine.prototype, 'install');
    answers(prompts.select, 'settings', ESC, 'install');

    await run('add', 'software-engineering');

    expect(messages(prompts.select)).toEqual(['Install this Bundle?', 'Where? Esc goes back.', 'Install this Bundle?']);
    expect(install.mock.calls.at(-1)![1]).toMatchObject({ scope: 'project', dryRun: false });
  });

  it('Esc in the guard question goes to "Where?", with the choice kept', async () => {
    answers(prompts.select, 'settings', 'global', ESC, CANCEL);
    answers(prompts.confirm, ESC);

    await run('add', 'software-engineering');

    expect(messages(prompts.select)).toEqual(['Install this Bundle?', 'Where? Esc goes back.', 'Where? Esc goes back.', 'Install this Bundle?']);
    expect(shown(prompts.select)[2]!.initialValue).toBe('global');
    await nothingWritten();
  });

  it('where the method is asked: guard, then "Link or copy", then "Where?"', async () => {
    answers(prompts.select, 'settings', 'project', 'copy', ESC, ESC, ESC);
    answers(prompts.confirm, ESC);

    await run('add', 'software-engineering', '--canonical-store');

    expect(messages(prompts.select)).toEqual([
      'Install this Bundle?', 'Where? Esc goes back.', 'Link or copy the files? Esc goes back.',
      'Link or copy the files? Esc goes back.', 'Where? Esc goes back.', 'Install this Bundle?',
    ]);
    expect(shown(prompts.select)[3]!.initialValue).toBe('copy');
    await nothingWritten();
  });

  it('Esc in the under-construction question goes back to the departments, or ends a typed command', async () => {
    answers(prompts.select, 'contributor', ESC, CANCEL);
    await run('add');
    expect(messages(prompts.select)).toEqual([
      'Department', '"agent-factory" is currently under construction. How would you like to proceed? Esc goes back.', 'Department',
    ]);
    expect(shown(prompts.select)[2]!.initialValue).toBe('contributor');

    vi.mocked(prompts.select).mockClear();
    underMenu();
    answers(prompts.select, ESC);
    expect(await run('add', 'agent-factory')).toBe(BACK_CODE);
    expect(prompts.select).toHaveBeenCalledTimes(1);
    await nothingWritten();
  });
});

describe('remove', () => {
  const installed = async (): Promise<void> => {
    await run('add', 'software-engineering', '-y');
    vi.clearAllMocks();
  };

  it('Esc in the confirmation goes back to the list; Esc there ends', async () => {
    await installed();
    let chosen = '';
    prompts.select.mockImplementationOnce(async ({ options }: Shown) => (chosen = options[0]!.value));
    answers(prompts.confirm, ESC);
    answers(prompts.select, ESC);
    underMenu();

    expect(await run('remove')).toBe(BACK_CODE);

    expect(prompts.select).toHaveBeenCalledTimes(2);
    expect(shown(prompts.select)[1]!.initialValue).toBe(chosen);
    expect(messages(prompts.confirm)[0]).toContain('Esc goes back.');
  });

  it.each<[string, unknown, number]>([['Esc', ESC, BACK_CODE], ['No', false, BACK_CODE], ['Ctrl+C', CANCEL, 0]])('a typed name, %s in the confirmation', async (_name, answer, code) => {
    await installed();
    underMenu();
    answers(prompts.confirm, answer);
    expect(await run('remove', 'software-engineering')).toBe(code);
    expect(said(prompts.outro)).toContain('Cancelled. Nothing was changed.');
    expect(await fs.pathExists(path.join(workspace, '.claude/agents/orchestrator-engineering.md'))).toBe(true);
  });
});

describe('update', () => {
  const edited = async (): Promise<string> => {
    await run('add', 'software-engineering', '-y');
    const role = path.join(workspace, '.claude/agents/orchestrator-engineering.md');
    await fs.appendFile(role, '\nmy line\n');
    vi.clearAllMocks();
    return role;
  };

  it('Esc goes from the question to the packages, from them to the actions, from those out', async () => {
    const role = await edited();
    answers(prompts.select, '__selective__', ESC);
    answers(prompts.multiselect, ['software-engineering'], ESC);
    answers(prompts.confirm, ESC);
    underMenu();

    expect(await run('update')).toBe(BACK_CODE);

    const lists = shown(prompts.multiselect);
    expect(lists[1]!.initialValues).toEqual(['software-engineering']);
    expect(messages(prompts.multiselect)[0]).toContain('Esc goes back.');
    expect(shown(prompts.select)[1]!.initialValue).toBe('__selective__');
    expect(await fs.readFile(role, 'utf8')).toContain('my line');
  });

  it('a typed name: Esc and No at the question end it', async () => {
    await edited();
    for (const answer of [ESC, false]) {
      underMenu();
      answers(prompts.confirm, answer);
      expect(await run('update', 'software-engineering')).toBe(BACK_CODE);
    }
  });
});

describe('list', () => {
  const said_closed = (): void => expect(said(prompts.outro)).toContain('Catalog explorer closed.');

  it('Esc in the first list ends it; under the menu with "back"', async () => {
    answers(prompts.select, ESC);
    expect(await run('list')).toBe(0);
    said_closed();
    underMenu();
    answers(prompts.select, ESC);
    expect(await run('list')).toBe(BACK_CODE);
  });

  it('Esc goes from the detail view to the Bundles, and from them to the departments', async () => {
    answers(prompts.select, 'engineering', 'software-engineering', ESC, ESC, ESC);
    await run('list');
    const lists = shown(prompts.select);
    expect(lists[3]!.message).toContain('Select bundle to open');
    expect(lists[3]!.initialValue).toBe('software-engineering');
    expect(lists[4]!.message).toContain('Select Department Domain');
    expect(lists[4]!.initialValue).toBe('engineering');
    for (const message of messages(prompts.select).slice(1, 4)) expect(message).toContain('Esc goes back.');
  });

  it('Esc goes from the results to the search text, and from it to the departments', async () => {
    answers(prompts.select, '__search__', ESC, ESC);
    answers(prompts.text, 'engineering', ESC);
    await run('list');
    expect(prompts.text).toHaveBeenCalledTimes(2);
    expect(shown(prompts.text)[1]).toMatchObject({ initialValue: 'engineering' });
    expect(messages(prompts.text)[0]).toContain('Esc goes back.');
    expect(shown(prompts.select).at(-1)!.message).toContain('Select Department Domain');
  });

  it.each([
    ['under construction', ['contributor', 'agent-factory', 'install']],
    ['prerequisites', ['organization', 'digital-agency', 'install']],
  ])('Esc at the %s question goes back to the detail view', async (_name, path_) => {
    answers(prompts.select, ...path_, ESC, CANCEL);
    await run('list');
    const after = messages(prompts.select)[4]!;
    expect(after).toContain('Action for');
  });

  it.each([
    ['the detail view', ['engineering', 'software-engineering', CANCEL], 3],
    ['the Bundles', ['engineering', CANCEL], 2],
  ])('Ctrl+C in %s closes it', async (_name, choices, count) => {
    underMenu();
    answers(prompts.select, ...choices);
    expect(await run('list')).toBe(0);
    expect(prompts.select).toHaveBeenCalledTimes(count);
    said_closed();
  });

  it('"back" from the question of add returns to the list that it was chosen in', async () => {
    childEndsWith(BACK_CODE);
    answers(prompts.select, 'engineering', 'domain:engineering', CANCEL);
    expect(await run('list')).toBe(0);
    expect(shown(prompts.select)[2]!.message).toContain('Select bundle to open');
    expect(shown(prompts.select)[2]!.initialValue).toBe('domain:engineering');

    vi.mocked(prompts.select).mockClear();
    answers(prompts.select, 'full', CANCEL);
    await run('list');
    expect(shown(prompts.select)[1]!.message).toContain('Select Department Domain');
    expect(child.spawn.mock.calls[0]![2]!.env[MENU_ENV]).toBe('1');
  });
});

describe('find -i', () => {
  it('Esc ends it with "back" under the menu', async () => {
    underMenu();
    answers(prompts.select, ESC);
    expect(await run('find', 'git-guardrails', '-i')).toBe(BACK_CODE);
    await nothingWritten();
  });
});
