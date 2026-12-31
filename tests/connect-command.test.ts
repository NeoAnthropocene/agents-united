import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import type { ClaudeService } from '../src/core/claude-mcp-routes.js';
import type { ConnectStep, ServiceState } from '../src/core/connect.js';

const CANCEL = vi.hoisted(() => Symbol('cancel'));
const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(), autocomplete: vi.fn(), autocompleteMultiselect: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(() => ({ start: vi.fn(), stop: vi.fn(), error: vi.fn(), message: vi.fn() })),
}));
const core = vi.hoisted(() => ({
  connectable: vi.fn(), connectedServices: vi.fn(), translatedRoles: vi.fn(), pick: vi.fn(), planConnect: vi.fn(), ownCommand: vi.fn(), runConnect: vi.fn(), findClaude: vi.fn(),
}));

// The terminal and Claude Code are the external boundaries; the screens and the command are real.
vi.mock('@clack/prompts', () => prompts);
vi.mock('../src/core/connect.js', () => core);

import { cli } from '../src/cli.js';
import { BACK_CODE, MENU_ENV } from '../src/core/menu-sign.js';

/** The questions of `agents connect`: one list with nothing ticked, one question, and nothing run without them. */

const service = (id: string, title: string, changes: Partial<ClaudeService> = {}): ClaudeService => ({ id, title, what: 'w', route: 'plugin', access: 'sign-in', ...changes });
const context7 = service('context7', 'Context7');
const figma = service('figma', 'Figma');
const stitch = service('stitch', 'Stitch', { route: 'own', access: 'token' });
const STATES: ServiceState[] = [{ service: context7, needed: 'role' }, { service: figma, needed: 'optional' }, { service: stitch, needed: 'role' }];

const planOf = (services: readonly ClaudeService[]): ConnectStep[] => services.filter(one => one.route !== 'own')
  .map(one => ({ service: one, argv: ['plugin', 'install', `${one.id}@m`, '--scope', 'project', '--json'], command: `claude plugin install ${one.id}@m --scope project` }));

const originalCwd = process.cwd();
const env = { ...process.env };
const tty = { stdin: Object.getOwnPropertyDescriptor(process.stdin, 'isTTY'), stdout: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY') };
let root = '';

// eslint-disable-next-line no-control-regex
const strip = (text: string): string => text.replace(/\x1b\[[0-9;]*m/g, '');
const said = (mock: { mock: { calls: unknown[][] } }): string => strip(mock.mock.calls.flat().join('\n'));
const run = async (...args: string[]): Promise<void> => {
  cli.parse([process.execPath, 'agents', 'connect', ...args], { run: false });
  await cli.runMatchedCommand();
};
const terminal = (on: boolean): void => {
  for (const stream of ['stdin', 'stdout'] as const) Object.defineProperty(process[stream], 'isTTY', { configurable: true, value: on });
};
/** `stop` ends the process; here it ends the run. */
const exits = async (...args: string[]): Promise<number | undefined> => {
  const exit = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => { throw new Error(`exit ${code}`); }) as never);
  await expect(run(...args)).rejects.toThrow('exit 1');
  return exit.mock.calls[0]![0] as number;
};

beforeEach(async () => {
  vi.resetAllMocks();
  prompts.spinner.mockImplementation(() => ({ start: vi.fn(), stop: vi.fn(), error: vi.fn(), message: vi.fn() }));
  prompts.confirm.mockResolvedValue(CANCEL);
  prompts.multiselect.mockResolvedValue(CANCEL);
  core.connectable.mockResolvedValue(STATES);
  core.connectedServices.mockResolvedValue(new Map());
  core.translatedRoles.mockResolvedValue(false);
  core.pick.mockImplementation((names: string[], all: ServiceState[]) => ({
    chosen: [...new Set(names)].flatMap(name => all.filter(state => state.service.id === name)),
    unknown: names.filter(name => !all.some(state => state.service.id === name)),
  }));
  core.planConnect.mockImplementation(planOf);
  core.ownCommand.mockReturnValue('claude mcp add stitch --header "X-Goog-Api-Key: <your-key>"');
  core.findClaude.mockReturnValue({ found: true, executable: 'claude', prefixArgs: [] });
  core.runConnect.mockImplementation(async (steps: ConnectStep[]) => steps.map(step => ({ service: step.service, ok: true })));
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'connect-command-')));
  const home = path.join(root, 'home');
  await fs.ensureDir(path.join(root, 'ws'));
  await fs.ensureDir(home);
  Object.assign(process.env, { HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata') });
  delete process.env.CI;
  delete process.env.CLAUDE_CONFIG_DIR;
  process.chdir(path.join(root, 'ws'));
  terminal(true);
});

afterEach(async () => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
  Object.assign(process.env, env);
  for (const stream of ['stdin', 'stdout'] as const) {
    const before = tty[stream];
    if (before) Object.defineProperty(process[stream], 'isTTY', before);
    else Reflect.deleteProperty(process[stream], 'isTTY');
  }
  process.exitCode = undefined;
  await fs.remove(root);
});

const ran = (): string[] => core.runConnect.mock.calls.flatMap(call => (call[0] as ConnectStep[]).map(step => step.service.id));
const cancelled = (): void => {
  expect(said(prompts.outro)).toContain('Cancelled. Nothing was changed.');
  expect(core.runConnect).not.toHaveBeenCalled();
};

describe('the list and the question', () => {
  it('nothing is ticked, services with a key of your own are not in the list, and the connector line comes first', async () => {
    await run();
    const [question] = prompts.multiselect.mock.calls[0]!;
    expect(question.options.map((option: { value: string }) => option.value)).toEqual(['context7', 'figma']);
    expect(question.initialValues).toBeUndefined();
    expect(question.required).toBe(false);
    expect(said(prompts.log.message)).toContain('Already use one of these as a claude.ai connector?');
    cancelled();
  });

  it('gives the connector pages before the list', async () => {
    core.connectable.mockResolvedValue([{ service: { ...context7, connectorUrl: 'https://claude.ai/directory/context7' }, needed: 'role' }]);
    await run();
    expect(said(prompts.log.message)).toContain('  Context7  https://claude.ai/directory/context7');
  });

  it('says before the question that translated copies cannot use a plugin', async () => {
    core.translatedRoles.mockResolvedValue(true);
    await run('context7');
    expect(said(prompts.log.message).replace(/\s+/g, ' ')).toContain('agents update --native');
    expect(prompts.confirm).toHaveBeenCalledTimes(1);
  });

  it('ticked: the summary, one question with yes as the default, then only those are run', async () => {
    prompts.multiselect.mockResolvedValue(['figma']);
    prompts.confirm.mockResolvedValue(true);
    await run();
    expect(prompts.confirm.mock.calls).toEqual([[{ message: 'Set up 1 service in this project? Esc goes back.', initialValue: true }]]);
    expect(said(prompts.log.message)).toContain('claude plugin install figma@m --scope project');
    expect(said(prompts.log.message)).toContain('  agents connect stitch');
    expect(ran()).toEqual(['figma']);
    expect(said(prompts.outro)).toContain('✔ 1 service is added.');
    expect(process.exitCode ?? 0).toBe(0);
  });

  it.each([[CANCEL], [false]])('the question answered with %s changes nothing', async answer => {
    prompts.multiselect.mockResolvedValue(['figma']);
    prompts.confirm.mockResolvedValue(answer);
    await run();
    cancelled();
  });

  it('nothing ticked: nothing is asked or run', async () => {
    prompts.multiselect.mockResolvedValue([]);
    await run();
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(core.runConnect).not.toHaveBeenCalled();
    expect(said(prompts.outro)).toContain('Nothing was ticked. Nothing was changed.');
  });

  it('names typed: no list, the summary and the question', async () => {
    prompts.confirm.mockResolvedValue(true);
    await run('figma', 'figma');
    expect(prompts.multiselect).not.toHaveBeenCalled();
    expect(prompts.confirm).toHaveBeenCalledTimes(1);
    expect(ran()).toEqual(['figma']);
  });
});

describe('without a question', () => {
  it.each([['-y in a terminal', true, ['-y']], ['no terminal', false, []]])('names with %s run at once', async (_name, on, flags) => {
    terminal(on);
    await run('context7', ...flags);
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(ran()).toEqual(['context7']);
  });

  it.each([['no terminal', false, []], ['-y and no names', true, ['-y']]])('%s: the services with their state and command, nothing run, exit 0', async (_name, on, flags) => {
    terminal(on);
    core.connectable.mockResolvedValue([...STATES, { service: service('apify', 'Apify'), needed: 'role', connected: 'plugin' }]);
    await run(...flags);
    const out = said(prompts.log.message);
    expect(out).toContain('Apify: set up (plugin)');
    expect(out).toContain('claude plugin install figma@m --scope project');
    expect(out).toContain('X-Goog-Api-Key: <your-key>');
    expect(prompts.multiselect).not.toHaveBeenCalled();
    expect(core.runConnect).not.toHaveBeenCalled();
    expect(process.exitCode ?? 0).toBe(0);
  });

  it('--dry-run: the summary and nothing run', async () => {
    await run('context7', '--dry-run');
    expect(said(prompts.log.message)).toContain('claude plugin install context7@m');
    expect(said(prompts.outro)).toContain('[DRY RUN] Nothing was run.');
    expect(core.findClaude).not.toHaveBeenCalled();
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(core.runConnect).not.toHaveBeenCalled();
  });
});

describe('what cannot be done', () => {
  it('an unknown name: the closest one, the known names, exit 1, nothing run', async () => {
    expect(await exits('contex7', '-y')).toBe(1);
    const out = said(prompts.log.message).replace(/\s+/g, ' ');
    expect(out).toContain('"contex7" is not a service that agents connect knows. Did you mean: context7');
    expect(out).toContain('playwright');
    expect(core.runConnect).not.toHaveBeenCalled();
  });

  it('nothing installed for Claude Code and no names: says so, exit 1', async () => {
    core.connectable.mockResolvedValue(undefined);
    expect(await exits()).toBe(1);
    expect(said(prompts.outro)).toContain('Nothing is installed here for Claude Code yet. Run: agents add');
  });

  it('nothing installed and a name: it goes on', async () => {
    core.connectable.mockResolvedValue(undefined);
    core.pick.mockReturnValue({ chosen: [{ service: context7, needed: 'asked' }], unknown: [] });
    await run('context7', '-y');
    expect(ran()).toEqual(['context7']);
  });

  it('everything connected: says so, exit 0', async () => {
    core.connectable.mockResolvedValue([{ service: context7, needed: 'role', connected: 'plugin' }]);
    await run();
    expect(said(prompts.outro)).toContain('Everything is set up already.');
    expect(core.runConnect).not.toHaveBeenCalled();
    expect(process.exitCode ?? 0).toBe(0);
  });

  it('a service with a key of your own: its command is printed and never run', async () => {
    await run('stitch', '-y');
    expect(said(prompts.log.message)).toContain('X-Goog-Api-Key: <your-key>');
    expect(core.findClaude).not.toHaveBeenCalled();
    expect(core.runConnect).not.toHaveBeenCalled();
    expect(process.exitCode ?? 0).toBe(0);
  });

  it('Claude Code cannot be started: the reason and the commands, exit 1, no question', async () => {
    core.findClaude.mockReturnValue({ found: false, reason: 'Claude Code was not found.' });
    await run('context7');
    expect(said(prompts.log.message)).toContain('Claude Code was not found.');
    expect(said(prompts.log.message)).toContain('  claude plugin install context7@m --scope project');
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(core.runConnect).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });

  it('one failed: the other is added, the command repeats only the failed one, exit 1', async () => {
    core.runConnect.mockImplementation(async (steps: ConnectStep[]) => steps.map((step, index) => ({ service: step.service, ok: index === 0, message: index === 0 ? undefined : 'not found' })));
    await run('context7', 'figma', '-y');
    expect(said(prompts.log.message)).toContain('✖ Figma  not found');
    expect(said(prompts.log.message)).toContain('  agents connect figma');
    expect(said(prompts.outro)).toContain('✖ 1 of 2 services was not added.');
    expect(process.exitCode).toBe(1);
  });

  it('-g prints the command of your own for the home folder', async () => {
    await run('stitch', '-g', '-y');
    expect(core.ownCommand.mock.calls.map(call => call[1])).toEqual(['global']);
  });

  it('-g adds in the home folder', async () => {
    await run('context7', '-g', '-y');
    expect(core.connectable.mock.calls[0]![0]).toBe('global');
    expect(core.planConnect.mock.calls[0]![1]).toBe('global');
    expect(said(prompts.log.message)).toMatch(/Where +your home folder/);
  });

  it('is a command that typing errors are corrected to and that the help lists', () => {
    expect(cli.commands.map(command => command.name)).toContain('connect');
  });
});

describe('the way back in agents connect', () => {
  /** clack answers Esc and Ctrl+C with the same sign; the key before it tells them apart. */
  const pressed = (key: { name: string; ctrl?: boolean }) => async (): Promise<symbol> => {
    process.stdin.emit('keypress', '', key);
    return CANCEL;
  };
  const esc = pressed({ name: 'escape' });
  const ctrlC = pressed({ name: 'c', ctrl: true });

  it('Esc in the question shows the list again, with the ticks kept', async () => {
    prompts.multiselect.mockResolvedValueOnce(['figma']).mockImplementationOnce(ctrlC);
    prompts.confirm.mockImplementationOnce(esc);
    await run();
    expect(prompts.multiselect).toHaveBeenCalledTimes(2);
    expect(prompts.multiselect.mock.calls[1]![0].initialValues).toEqual(['figma']);
    expect(core.runConnect).not.toHaveBeenCalled();
  });

  it.each([
    ['Esc in the list', () => prompts.multiselect.mockImplementationOnce(esc), BACK_CODE],
    ['Ctrl+C in the list', () => prompts.multiselect.mockImplementationOnce(ctrlC), 0],
    ['Ctrl+C in the question', () => (prompts.multiselect.mockResolvedValueOnce(['figma']), prompts.confirm.mockImplementationOnce(ctrlC)), 0],
    ['No', () => (prompts.multiselect.mockResolvedValueOnce(['figma']), prompts.confirm.mockResolvedValueOnce(false)), BACK_CODE],
  ])('under the menu, %s ends with code %s', async (_name, answers, code) => {
    process.env[MENU_ENV] = '1';
    answers();
    await run();
    expect(process.exitCode ?? 0).toBe(code);
    expect(core.runConnect).not.toHaveBeenCalled();
  });

  it('named services: Esc in the question is one step out of the command', async () => {
    process.env[MENU_ENV] = '1';
    prompts.confirm.mockImplementationOnce(esc);
    await run('figma');
    expect(prompts.multiselect).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(BACK_CODE);
  });
});
