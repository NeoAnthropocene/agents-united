import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(), autocomplete: vi.fn(), autocompleteMultiselect: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(),
}));

// The terminal is the external boundary; the command and what it writes are real.
vi.mock('@clack/prompts', () => prompts);

import { cli } from '../src/cli.js';
import { InstallEngine } from '../src/core/installer.js';
import type { InstallOptions } from '../src/core/types.js';

/** ADR 0156 — the question about the session guard for the Codex package, and what the install is handed. */

const originalCwd = process.cwd();
const env = { ...process.env };
const tty = { stdin: Object.getOwnPropertyDescriptor(process.stdin, 'isTTY'), stdout: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY') };
let temp = '';
let asked: Array<InstallOptions['sessionGuard']> = [];

beforeEach(async () => {
  vi.resetAllMocks();
  prompts.spinner.mockImplementation(() => ({ start: vi.fn(), stop: vi.fn(), error: vi.fn(), message: vi.fn() }));
  temp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-guard-menu-')));
  const dir = path.join(temp, 'project');
  await fs.ensureDir(dir);
  await fs.ensureDir(path.join(temp, 'home'));
  Object.assign(process.env, { HOME: path.join(temp, 'home'), USERPROFILE: path.join(temp, 'home') });
  delete process.env.CI;
  process.chdir(dir);
  for (const stream of ['stdin', 'stdout'] as const) Object.defineProperty(process[stream], 'isTTY', { configurable: true, value: true });
  asked = [];
  const real = InstallEngine.prototype.install;
  vi.spyOn(InstallEngine.prototype, 'install').mockImplementation(function (this: InstallEngine, identifier, options) {
    if (!options?.dryRun) asked.push(options?.sessionGuard);
    return real.call(this, identifier, options);
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  process.exitCode = 0;
  for (const key of ['HOME', 'USERPROFILE', 'CI']) {
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
  for (const stream of ['stdin', 'stdout'] as const) {
    if (tty[stream]) Object.defineProperty(process[stream], 'isTTY', tty[stream]!);
    else delete (process[stream] as { isTTY?: boolean }).isTTY;
  }
  await fs.remove(temp);
});

const add = async (...flags: string[]): Promise<void> => {
  cli.parse([process.execPath, 'agents', 'add', 'software-engineering', '-t', 'codex', '--allow-tba-hosts', ...flags], { run: false });
  await cli.runMatchedCommand();
};

// eslint-disable-next-line no-control-regex
const shown = (): string => prompts.log.message.mock.calls.flat().join('\n').replace(/\x1b\[[0-9;]*m/g, '');

describe('add for Codex', () => {
  it('in a terminal has the guard preselected on', async () => {
    prompts.select.mockResolvedValue('install');
    await add();
    expect(shown()).toMatch(/Guard\s+on: destructive commands/);
    expect(asked).toEqual(['project']);
  }, 120_000);

  it('asks the question of the Claude install, and takes a no', async () => {
    prompts.select.mockResolvedValueOnce('settings').mockResolvedValue('install');
    prompts.confirm.mockResolvedValue(false);
    await add();
    expect(prompts.confirm.mock.calls[0]![0]).toMatchObject({ initialValue: true });
    expect(String((prompts.confirm.mock.calls[0]![0] as { message: string }).message)).toContain('Add the session guard?');
    // Codex has no home-folder install, so nothing else is asked.
    expect(prompts.select.mock.calls.every(call => !String((call[0] as { message: string }).message).includes('Where?'))).toBe(true);
    expect(shown()).toMatch(/Guard\s+off: our specialists/);
    expect(asked).toEqual([false]);
  }, 120_000);

  it('where hooks are switched off, says nothing that sounds as if the guard holds', async () => {
    await fs.outputFile('.codex/config.toml', '[features]\nhooks = false\n');
    prompts.select.mockResolvedValue('install');
    await add();
    expect(shown()).toMatch(/Guard\s+on: but Codex takes no hooks of ours here/);
    expect(shown()).not.toMatch(/\bheld\b|\bhold|Review hooks/);
  }, 120_000);

  it.each([
    ['hooks are switched off', () => fs.outputFile('.codex/config.toml', '[features]\nhooks = false\n')],
    ['this is a linked worktree', () => fs.outputFile('.git', 'gitdir: /somewhere/main/.git/worktrees/side\n')],
  ])('a second add where %s says what "stays on" leaves out', async (_label, arrange) => {
    await add('--session-guard', '-y');
    await arrange();
    prompts.select.mockResolvedValue('install');
    await add();
    expect(shown()).toMatch(/Guard\s+stays on, but Codex takes no hooks of ours here/);
  }, 120_000);

  it('a repair that doctor runs says what the guards still need', async () => {
    await add('-y');
    await fs.remove('.codex/hooks.json');
    prompts.log.message.mockClear();
    prompts.confirm.mockResolvedValue(true);
    cli.parse([process.execPath, 'agents', 'doctor'], { run: false });
    await cli.runMatchedCommand();
    expect(shown().replace(/\s+/g, ' ')).toContain('The guards run only after you trust them');
  }, 120_000);

  it('--dry-run without a flag says what the question and -y would take', async () => {
    const said = 'The install question preselects the guard on; with -y it is off.';
    await add('--dry-run');
    expect(shown().replace(/\s+/g, ' ')).toContain(said);
    for (const flag of ['--session-guard', '--no-session-guard']) {
      prompts.log.message.mockClear();
      await add('--dry-run', flag);
      expect(shown().replace(/\s+/g, ' ')).not.toContain(said);
    }
  }, 120_000);

  it('--dry-run over a script that keeps the guard on does not say that -y leaves it off', async () => {
    const shipped = await fs.readFile(path.join(originalCwd, 'registry/hosts/codex/hooks/agents-universe-guard.cjs'), 'utf8');
    await fs.outputFile('.codex/hooks/agents-universe-guard.cjs', shipped.replace('const everySession=false;', 'const everySession=true;'));
    await add('--dry-run');
    expect(shown()).toMatch(/Guard\s+on: destructive commands/);
    expect(shown().replace(/\s+/g, ' ')).not.toContain('with -y it is off');
  }, 120_000);

  it('with -y alone asks nothing and hands nothing on', async () => {
    await add('-y');
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(asked).toEqual([undefined]);
  }, 120_000);

  it.each([[['--session-guard'], 'project'], [['--no-session-guard'], false]] as const)('with %j hands on %j', async (flags, value) => {
    await add(...flags, '-y');
    expect(asked).toEqual([value]);
  }, 120_000);
});
