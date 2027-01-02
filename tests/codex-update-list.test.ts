import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(), autocomplete: vi.fn(), autocompleteMultiselect: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(),
}));
const spun = { start: vi.fn(), stop: vi.fn(), error: vi.fn(), message: vi.fn() };

// The terminal is the external boundary; the command and what it writes are real.
vi.mock('@clack/prompts', () => prompts);

import { cli } from '../src/cli.js';
import { InstallEngine } from '../src/core/installer.js';
import { InventoryScanner } from '../src/core/inventory.js';
import { RegistryResolver } from '../src/core/registry.js';
import { recordedHostIds } from '../src/core/hosts.js';
import { BUNDLE, CODEX_RECORD, SIDECAR_RECORD, STORE_RECORD, addCodex, readRecord } from './helpers/codex-project.js';

/** ADR 0156 — a row picked in the list of `agents update` updates the install of that row, and no other of the same name. */

const originalCwd = process.cwd();
const env = { ...process.env };
const tty = { stdin: Object.getOwnPropertyDescriptor(process.stdin, 'isTTY'), stdout: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY') };
let temp = '';
let dir = '';
let home = '';
let older = '';
let olderTemp = '';

beforeAll(async () => {
  olderTemp = await fs.mkdtemp(path.join(os.tmpdir(), 'au-older-'));
  older = path.join(olderTemp, 'registry');
  await fs.copy(path.resolve(originalCwd, 'registry'), older);
  const bundles = await fs.readJson(path.join(older, 'bundles.json'));
  for (const bundle of Object.values(bundles.bundles ?? bundles) as Array<Record<string, unknown>>) {
    if (bundle?.id === BUNDLE || bundle?.name === BUNDLE) bundle.version = '0.0.1';
  }
  await fs.writeJson(path.join(older, 'bundles.json'), bundles, { spaces: 2 });
}, 120_000);
afterAll(async () => { await fs.remove(olderTemp); });

beforeEach(async () => {
  vi.resetAllMocks();
  prompts.spinner.mockImplementation(() => spun);
  prompts.confirm.mockResolvedValue(true);
  prompts.select.mockResolvedValue('__selective__');
  temp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-pick-')));
  dir = path.join(temp, 'project');
  home = path.join(temp, 'home');
  await fs.ensureDir(dir);
  await fs.ensureDir(home);
  Object.assign(process.env, { HOME: home, USERPROFILE: home });
  delete process.env.CI;
  process.chdir(dir);
  for (const stream of ['stdin', 'stdout'] as const) Object.defineProperty(process[stream], 'isTTY', { configurable: true, value: true });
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

interface Row { value: string; label: string }

const run = async (...args: string[]): Promise<void> => {
  cli.parse([process.execPath, 'agents', ...args], { run: false });
  await cli.runMatchedCommand();
};

/** Picks the one row whose label matches. */
const pick = (label: RegExp): void => {
  prompts.multiselect.mockImplementation(async ({ options }: { options: Row[] }) => {
    const rows = options.filter(option => label.test(option.label));
    expect(rows).toHaveLength(1);
    return [rows[0]!.value];
  });
};

/** Picks the row, stops the update as Ctrl+C does while the spinner turns, and returns the command that is said. */
const stoppedCommand = async (label: RegExp): Promise<string | undefined> => {
  pick(label);
  // clack ends the program with 0, and the listener of the command says what to run.
  spun.start.mockImplementation((message: string) => {
    if (message !== 'Updating packages...') return;
    queueMicrotask(() => {
      (process.listeners('exit').at(-1) as (code: number) => void)(0);
      process.exitCode = 0;
    });
  });
  await run('update');
  prompts.outro.mockClear();
  // eslint-disable-next-line no-control-regex
  const said = prompts.log.message.mock.calls.flat().join('\n').replace(/\x1b\[[0-9;]*m/g, '');
  return /^ {2}(\S.*update software-engineering.*)$/m.exec(said.slice(said.indexOf('To finish, run:')))?.[1];
};

const old = (): InstallEngine => new InstallEngine(new RegistryResolver(older));
const versionIn = async (root: string, record: string): Promise<string | undefined> => (await readRecord(root, record)).bundleVersions?.[BUNDLE];

const claudeAndCodex = async (): Promise<void> => {
  await old().install(BUNDLE, { targetDir: path.join(dir, '.claude', '.agents-universe'), hosts: ['agents'], fanout: ['claude'], method: 'copy', nativeLane: true });
  await addCodex({}, older);
};
const projectAndHome = async (): Promise<void> => {
  await old().install(BUNDLE, { targetDir: path.join(dir, '.claude', '.agents-universe'), hosts: ['agents'], fanout: ['claude'], method: 'copy', nativeLane: true });
  await old().install(BUNDLE, { scope: 'global', hosts: ['agents'], fanout: ['claude'], method: 'copy', nativeLane: true });
};

/** One record for Claude Code and Antigravity: a command that names only one of the two is refused. */
const sharedAndCodex = async (): Promise<void> => {
  await old().install(BUNDLE, { targetDir: path.join(dir, '.agents'), hosts: ['agents'], fanout: ['claude'], method: 'copy', nativeLane: true });
  await addCodex({}, older);
};

describe('a row whose record two harnesses share, with Codex beside it', () => {
  it('gives a command that names the library, which is not refused', async () => {
    await sharedAndCodex();
    const lock = await readRecord(dir, STORE_RECORD);
    expect(recordedHostIds(lock).sort()).toEqual(['agents', 'claude']);
    const command = await stoppedCommand(/\.\/\.agents(?!-)/);
    expect(command?.split(' update ')[1]).toBe('software-engineering --target agents');
    const other = await fs.readFile(path.join(dir, CODEX_RECORD), 'utf8');
    await run(...command!.split(' ').slice(1), '-y');
    expect(prompts.outro.mock.calls.flat().join(' ')).toContain('Successfully processed update for 1 package');
    expect(await fs.readFile(path.join(dir, CODEX_RECORD), 'utf8')).toBe(other);
  }, 120_000);
});

/** A global install records in the store of the home folder. */
const ROWS = {
  codex: { arrange: claudeAndCodex, label: /\.codex/, picked: () => [dir, CODEX_RECORD], other: () => [dir, SIDECAR_RECORD], flags: ['--target', 'codex'] },
  claude: { arrange: claudeAndCodex, label: /\.claude/, picked: () => [dir, SIDECAR_RECORD], other: () => [dir, CODEX_RECORD], flags: ['--target', 'claude'] },
  home: { arrange: projectAndHome, label: /\[global:/, picked: () => [home, STORE_RECORD], other: () => [dir, SIDECAR_RECORD], flags: ['-g'] },
  project: { arrange: projectAndHome, label: /\[project:/, picked: () => [dir, SIDECAR_RECORD], other: () => [home, STORE_RECORD], flags: [] as string[] },
} as const;

describe.each(Object.keys(ROWS) as Array<keyof typeof ROWS>)('picking the %s row', name => {
  const row = ROWS[name];

  it('updates that install and no other', async () => {
    await row.arrange();
    const [root, record] = row.picked() as [string, string];
    const [otherRoot, otherRecord] = row.other() as [string, string];
    const other = await fs.readFile(path.join(otherRoot, otherRecord), 'utf8');
    pick(row.label);
    await run('update');
    expect(await versionIn(root, record)).not.toBe('0.0.1');
    expect(await versionIn(otherRoot, otherRecord)).toBe('0.0.1');
    expect(await fs.readFile(path.join(otherRoot, otherRecord), 'utf8')).toBe(other);
  }, 120_000);
});

describe.each(['codex', 'claude', 'home'] as const)('the command that finishes a stopped update of the %s row', name => {
  const row = ROWS[name];

  it('is one that reaches that install', async () => {
    await row.arrange();
    pick(row.label);
    // Ctrl+C while the spinner turns: clack ends the program with 0, and the listener of the command says what to run.
    spun.start.mockImplementation((message: string) => {
      if (message !== 'Updating packages...') return;
      queueMicrotask(() => {
        (process.listeners('exit').at(-1) as (code: number) => void)(0);
        process.exitCode = 0;
      });
    });
    await run('update');
    // eslint-disable-next-line no-control-regex
    const said = prompts.log.message.mock.calls.flat().join('\n').replace(/\x1b\[[0-9;]*m/g, '');
    const command = /^ {2}(\S.*update software-engineering.*)$/m.exec(said.slice(said.indexOf('To finish, run:')))?.[1];
    expect(command?.split(' update ')[1]).toBe(['software-engineering', ...row.flags].join(' '));

    // Typed as it stands, with -y: it is not refused, and the other install stays as it is.
    const [otherRoot, otherRecord] = row.other() as [string, string];
    const other = await fs.readFile(path.join(otherRoot, otherRecord), 'utf8');
    prompts.outro.mockClear();
    await run('update', 'software-engineering', ...row.flags, '-y');
    expect(prompts.outro.mock.calls.flat().join(' ')).toContain('Successfully processed update for 1 package');
    expect(await fs.readFile(path.join(otherRoot, otherRecord), 'utf8')).toBe(other);
  }, 120_000);
});

describe('session guard with the Codex row picked', () => {
  it.each([
    [['--session-guard'], false],
    [['--session-guard', 'local'], true],
  ])('%j reports the update, with a line about Codex only where Codex cannot take it', async (flags, left) => {
    await claudeAndCodex();
    pick(/\.codex/);
    await run('update', ...flags);
    // eslint-disable-next-line no-control-regex
    const said = [...prompts.log.warn.mock.calls, ...prompts.note.mock.calls, ...prompts.outro.mock.calls].flat().join('\n').replace(/\x1b\[[0-9;]*m/g, '');
    expect(said.includes('The Codex guard switch was left as it is')).toBe(left);
    expect(said).not.toMatch(/belongs to Claude Code|No installed package was found|team, in headless runs/);
    expect(process.exitCode ?? 0).toBe(0);
    expect(await versionIn(dir, CODEX_RECORD)).not.toBe('0.0.1');
  }, 120_000);
});

describe('the ids of the rows', () => {
  it('differ for every install, also a record in the project folder itself', async () => {
    await claudeAndCodex();
    await fs.copy(path.join(dir, CODEX_RECORD), path.join(dir, 'agents-universe.json'));
    const ids = (await new InventoryScanner().scan({ cwd: dir })).records.map(record => record.id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(ids.length);
  }, 60_000);
});
