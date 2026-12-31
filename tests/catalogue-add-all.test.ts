import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type * as ChildProcess from 'node:child_process';

const CANCEL = Symbol('cancel');
const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(), autocomplete: vi.fn(), autocompleteMultiselect: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(() => ({ start: vi.fn(), stop: vi.fn(), error: vi.fn() })),
}));
const child = vi.hoisted(() => ({ spawn: vi.fn() }));
// The terminal and the second program are the external boundaries; the registry stays real.
vi.mock('@clack/prompts', () => prompts);
vi.mock('node:child_process', async original => ({ ...await original<typeof ChildProcess>(), spawn: child.spawn }));

import { cli } from '../src/cli.js';
import { RegistryResolver } from '../src/core/registry.js';

/** Whole departments and the `full` Bundle, from the catalogue and from the first question of `agents add`. */

interface Shown { message: string; options: { value: string; label: string; hint?: string }[]; initialValue?: string }

const tty = { stdin: Object.getOwnPropertyDescriptor(process.stdin, 'isTTY'), stdout: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY') };
const asked = (call: number): Shown => prompts.select.mock.calls[call]![0] as Shown;
const EVERYTHING = 'Add everything (the full Bundle)';

async function run(command: string, answers: unknown[], code = 0): Promise<number> {
  for (const answer of answers) prompts.select.mockResolvedValueOnce(answer);
  child.spawn.mockImplementation(() => {
    const started = new EventEmitter();
    setImmediate(() => started.emit('close', code));
    return started;
  });
  cli.parse([process.execPath, 'agents', command], { run: false });
  await cli.runMatchedCommand();
  return Number(process.exitCode ?? 0);
}

/** The arguments of the commands that were started. */
const started = (): string[][] => child.spawn.mock.calls.map(([, args]) => (args as string[]).slice((args as string[]).indexOf(process.argv[1]!) + 1));

beforeEach(() => {
  vi.clearAllMocks();
  prompts.select.mockReset().mockResolvedValue(CANCEL);
  process.exitCode = undefined;
  for (const stream of ['stdin', 'stdout'] as const) Object.defineProperty(process[stream], 'isTTY', { configurable: true, value: true });
  // A stand-in terminal has no raw mode; the program puts it back after a command.
  process.stdin.setRawMode ??= (() => process.stdin) as typeof process.stdin.setRawMode;
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  for (const stream of ['stdin', 'stdout'] as const) {
    const before = tty[stream];
    if (before) Object.defineProperty(process[stream], 'isTTY', before);
    else Reflect.deleteProperty(process[stream], 'isTTY');
  }
});

describe('the catalogue, inside a department', () => {
  it('offers all Bundles first, and Enter still opens the first Bundle', async () => {
    await run('list', ['engineering']);
    const { options, initialValue } = asked(1);
    const bundles = options.filter(option => !option.value.startsWith('domain:') && !option.value.startsWith('__'));
    expect(options[0]).toMatchObject({ value: 'domain:engineering', label: `Add all ${bundles.length} Bundles of this department` });
    expect(initialValue).toBe(bundles[0]!.value);
  });

  it.each(['universal', 'organization', 'contributor'])('has no such row in %s', async domain => {
    await run('list', [domain]);
    expect(asked(1).options.filter(option => option.value.startsWith('domain:'))).toEqual([]);
  });

  it('runs the ordinary add command and leaves', async () => {
    expect(await run('list', ['engineering', 'domain:engineering'])).toBe(0);
    expect(started()).toEqual([['add', 'domain:engineering']]);
    expect(prompts.outro).toHaveBeenCalledTimes(1);
    expect(prompts.select).toHaveBeenCalledTimes(2);
  });

  it.each([[1, 1], [130, 130]])('add ends with %i: the catalogue ends with %i', async (code, own) => {
    expect(await run('list', ['engineering', 'domain:engineering'], code)).toBe(own);
  });
});

describe('everything at once', () => {
  it('is a row before the search in the catalogue and before the single items in add, in the same words', async () => {
    await run('list', []);
    await run('add', []);
    const [inList, inAdd] = [asked(0).options, asked(1).options];
    const row = inList.find(option => option.label === EVERYTHING)!;
    expect(inList[inList.indexOf(row) + 1]!.value).toBe('__search__');
    expect(inAdd.at(-2)).toEqual(row);
    const full = await new RegistryResolver().resolve('full');
    expect(row.hint).toBe(`${full.agents.length} agents, ${full.skills.length} Skills; most projects need one Bundle`);
  });

  it('runs the ordinary add command from the catalogue', async () => {
    await run('list', ['full']);
    expect(started()).toEqual([['add', 'full']]);
  });
});
