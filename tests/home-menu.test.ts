import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

const CANCEL = Symbol('cancel');
const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(), autocomplete: vi.fn(), autocompleteMultiselect: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(() => ({ start: vi.fn(), stop: vi.fn(), error: vi.fn() })),
}));
// The terminal is the external boundary; the registry, the doctor and the install stay real.
vi.mock('@clack/prompts', () => prompts);

import { cli, runAgain, runHome } from '../src/cli.js';
import { ClaudeLauncher } from '../src/core/claude-launcher.js';
import { AntigravityCapabilityProbe } from '../src/core/antigravity-capabilities.js';
import { AntigravityLauncher } from '../src/core/antigravity-launcher.js';
import { InventoryScanner } from '../src/core/inventory.js';
import { BACK_CODE, MENU_ENV } from '../src/core/menu-sign.js';
import { InstallEngine } from '../src/core/installer.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import { homeMenu, renderHome, updateMenu, type HomeInput } from '../src/core/home-view.js';

/** Plain `agents` in a terminal: the state, one menu, and each choice as its command (ADR 0147). */

const SE = 'software-engineering';
const cwd = process.cwd();
const env = { ...process.env };
let root = '';
let workspace = '';
let home = '';

// eslint-disable-next-line no-control-regex
const strip = (text: string): string => text.replace(/\x1b\[[0-9;]*m/g, '');
const said = (mock: { mock: { calls: unknown[][] } }): string => strip(mock.mock.calls.flat().join('\n'));

const input = (changes: Partial<HomeInput> = {}): HomeInput => ({
  project: [], home: [], harness: 'Claude Code 2.1.358 found', starts: [], bundleCount: 36, departmentCount: 9,
  mcp: false, repair: false, added: false, inHome: false, width: 80, color: false, ...changes,
});
const installed = input({ project: ['Software Engineering Team'], health: { ok: true, text: '207 of 207 files unchanged' }, starts: [{ title: 'Software Engineering Team', args: ['start', SE] }], mcp: true });
const commands = (state: HomeInput): string[] => homeMenu(state).options.map(option => option.value.map(word => word).join(' '));

describe('the state', () => {
  it('with nothing installed', () => {
    expect(renderHome(input())).toEqual(['This project   nothing installed yet', 'Harness        Claude Code 2.1.358 found']);
  });

  it('with an install, its health, and one in the home folder', () => {
    expect(renderHome({ ...installed, home: ['Product Design Team'] })).toEqual([
      'This project   Software Engineering Team', 'Home folder    Product Design Team',
      'Harness        Claude Code 2.1.358 found', 'Health         ✔ 207 of 207 files unchanged',
    ]);
    expect(renderHome({ ...installed, health: { ok: false, text: '206 of 207 files unchanged' } }).at(-1)).toBe('Health         ⚠ 206 of 207 files unchanged');
  });

  it('stays inside a narrow terminal', () => {
    for (const line of renderHome({ ...installed, project: ['Software Engineering Team', 'Product Design Team', 'Backend & Distributed Systems Team'], width: 44 })) expect(line.length).toBeLessThanOrEqual(44);
  });
});

describe('the menu', () => {
  it('nothing installed: setting up a team is first and chosen', () => {
    const menu = homeMenu(input());
    expect(menu.message).toBe('What do you want to do?');
    expect(menu.options.map(option => option.label)).toEqual([
      'Set up a team: add a Bundle (36 in 9 departments)', 'Look through the catalogue', 'Check this project', 'Help and all commands', 'Leave',
    ]);
    expect(commands(input())).toEqual(['add', 'list', 'doctor', '--help', '']);
    expect(menu.initialValue).toEqual(['add']);
  });

  it('with an install: start is first, and the question after an add is "What next?"', () => {
    expect(commands(installed)).toEqual([`start ${SE}`, 'add', 'connect', 'doctor', 'update-or-remove', 'list', '--help', '']);
    expect(homeMenu(installed).options.map(option => option.label)).toContain('Start the team');
    expect(homeMenu({ ...installed, added: true }).message).toBe('What next?');
  });

  it('services that are not set up: one row that runs connect, in the home folder where the install is only there', () => {
    expect(homeMenu(installed).options).toContainEqual({ value: ['connect'], label: 'Connect services (optional MCP servers)' });
    expect(commands({ ...installed, mcpHome: true })).toContain('connect -g');
    expect(commands({ ...installed, mcp: false })).not.toContain('connect');
  });

  it('something to repair: that row is chosen', () => {
    expect(homeMenu({ ...installed, repair: true }).initialValue).toEqual(['doctor']);
  });

  it('several teams: the row asks which', () => {
    const starts = [...installed.starts, { title: 'Product Design Team', args: ['start', 'product-design', '-g'] }];
    const [first] = homeMenu({ ...installed, starts }).options;
    expect(first).toEqual({ value: ['which-team'], label: 'Start a team' });
  });

  it('in the home folder itself, an add goes there', () => {
    expect(commands(input({ inHome: true }))[0]).toBe('add -g');
  });

  it('never answers a question of a command', () => {
    const states = [input(), installed, { ...installed, repair: true, added: true }, input({ inHome: true, home: ['X'] })];
    for (const word of [...states.flatMap(commands), ...updateMenu().map(option => option.value.join(' '))].flatMap(command => command.split(' '))) {
      expect(['-y', '--yes', '-f', '--force', '--all', '-a']).not.toContain(word);
    }
  });
});

describe('plain agents in a terminal', () => {
  const ran: string[][] = [];
  const run = (...codes: (number | null)[]) => async (args: readonly string[]): Promise<number | null> => {
    ran.push([...args]);
    return codes.length > 0 ? codes.shift()! : 0;
  };
  /** A question that is answered with Esc: clack answers it and Ctrl+C with the same sign, the key tells them apart. */
  const esc = (): void => {
    prompts.select.mockImplementationOnce(async () => {
      process.stdin.emit('keypress', '\x1b', { name: 'escape' });
      return CANCEL;
    });
  };
  const questions = (): string[] => prompts.select.mock.calls.map(([question]) => question.message as string);
  /** What the user picks in each menu, by the label of the row. */
  const pick = (...labels: (string | symbol)[]): void => {
    for (const label of labels) {
      prompts.select.mockImplementationOnce(async ({ options }: { options: { value: unknown; label: string }[] }) => {
        if (typeof label === 'symbol') return label;
        const row = options.find(option => strip(option.label).startsWith(label));
        if (!row) throw new Error(`no row "${label}" in ${options.map(option => option.label).join(' | ')}`);
        return row.value;
      });
    }
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    prompts.select.mockReset();
    ran.length = 0;
    root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'home-menu-')));
    workspace = path.join(root, 'ws');
    home = path.join(root, 'home');
    const bin = path.join(home, 'bin');
    await fs.ensureDir(workspace);
    for (const name of ['claude', 'claude.cmd']) await fs.outputFile(path.join(bin, name), '', { mode: 0o755 });
    await fs.outputFile(path.join(bin, 'node_modules/@anthropic-ai/claude-code/cli.js'), "console.log('2.1.358 (Claude Code)');\n");
    for (const key of Object.keys(process.env)) if (key.toUpperCase() === 'PATH' || ['CLAUDE_BIN_PATH', 'CLAUDE_CONFIG_DIR'].includes(key)) delete process.env[key];
    Object.assign(process.env, { PATH: bin, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata') });
    process.chdir(workspace);
  });

  afterEach(async () => {
    process.chdir(cwd);
    for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
    Object.assign(process.env, env);
    process.exitCode = undefined;
    await fs.remove(root);
  });

  const add = (name = SE, base = workspace) =>
    new InstallEngine().install(name, { targetDir: path.join(base, '.claude/.agents-universe'), method: 'copy', fanout: ['claude'], claudeNativeLane: true });

  it('Leave and Ctrl+C end it with nothing run and exit code 0', async () => {
    for (const answer of ['Leave', CANCEL]) {
      pick(answer);
      await runHome(run());
      expect(process.exitCode ?? 0).toBe(0);
    }
    expect(ran).toEqual([]);
    expect(await fs.readdir(workspace)).toEqual([]);
  });

  it('names the command, runs it and comes back; after an add the question is "What next?"', async () => {
    pick('Set up a team', 'Leave');
    await runHome(async args => {
      ran.push([...args]);
      await add();
      return 0;
    });
    expect(ran).toEqual([['add']]);
    expect(said(prompts.outro)).toContain('Same as: agents add');
    expect(prompts.select.mock.calls.map(([question]) => question.message)).toEqual(['What do you want to do?', 'What next?']);
    expect(said(prompts.log.message)).toMatch(/This project +Software Engineering Team/);
    expect(said(prompts.log.message)).toMatch(/Health +✔ (\d+) of \1 files unchanged/);
  });

  it('comes back after an error, a cancelled question and a stopped command, and still leaves with 0', async () => {
    pick('Set up a team', 'Set up a team', 'Check this project', 'Leave');
    await runHome(run(1, 0, null));
    expect(ran).toEqual([['add'], ['add'], ['doctor']]);
    expect(prompts.select).toHaveBeenCalledTimes(4);
    expect(prompts.select.mock.calls.every(([question]) => question.message === 'What do you want to do?')).toBe(true);
    expect(said(prompts.log.message).match(/The last command ended with an error\./g)).toHaveLength(1);
    expect(said(prompts.log.message).replace(/\s+/g, ' ')).toContain('The last command was stopped. If it was writing, run it again to finish.');
    expect(process.exitCode ?? 0).toBe(0);
  });

  it('starts the team of the project, and asks which where there are several', async () => {
    await add();
    pick('Start the team', 'Leave');
    await runHome(run());
    await add('product-design', home);
    pick('Start a team', 'Product Design Team', 'Start a team', 'Back', 'Leave');
    await runHome(run());
    expect(ran).toEqual([['start', SE], ['start', 'product-design', '-g']]);
  });

  it('update and remove are one list deeper', async () => {
    await add();
    pick('Update or remove', 'Back', 'Update or remove', 'Update', 'Update or remove', 'Remove', 'Update or remove', CANCEL, 'Leave');
    await runHome(run());
    expect(ran).toEqual([['update'], ['remove']]);
  });

  it('Esc in the first list leaves with 0', async () => {
    esc();
    await runHome(run());
    expect(ran).toEqual([]);
    expect(said(prompts.outro)).toContain('To come back: agents');
    expect(process.exitCode ?? 0).toBe(0);
  });

  it.each(['Esc', 'Ctrl+C'])('%s in a second list goes back to the first one, on the row that opened it', async key => {
    await add();
    await add('product-design', home);
    for (const row of ['Start a team', 'Update or remove']) {
      vi.mocked(prompts.select).mockClear();
      pick(row);
      if (key === 'Esc') esc();
      else pick(CANCEL);
      pick('Leave');
      await runHome(run());
      expect(questions()).toEqual(['What do you want to do?', `${row === 'Start a team' ? 'Which team?' : 'Update or remove?'} Esc goes back.`, 'What do you want to do?']);
      expect(prompts.select.mock.calls[2]![0].initialValue).toEqual(prompts.select.mock.calls[2]![0].options.find((option: { label: string }) => option.label === row)!.value);
    }
    expect(ran).toEqual([]);
  });

  it('"back" from a command of a second list opens that list again, and says nothing', async () => {
    await add();
    pick('Update or remove', 'Remove', 'Back', 'Leave');
    await runHome(run(BACK_CODE));
    expect(ran).toEqual([['remove']]);
    expect(questions()).toEqual(['What do you want to do?', 'Update or remove? Esc goes back.', 'Update or remove? Esc goes back.', 'What do you want to do?']);
    expect(prompts.select.mock.calls[2]![0].initialValue).toEqual(['remove']);
    expect(said(prompts.log.message)).not.toContain('The last command');
  });

  it('"back" from a command of the first list shows the menu again, on the same row', async () => {
    pick('Look through the catalogue', 'Leave');
    await runHome(run(BACK_CODE));
    expect(prompts.select.mock.calls[1]![0].initialValue).toEqual(['list']);
    expect(said(prompts.log.message)).not.toContain('The last command');
    expect(process.exitCode ?? 0).toBe(0);
  });

  it('says once per screen what the two keys do', async () => {
    pick('Leave');
    await runHome(run());
    expect(said(prompts.log.message)).toContain('Esc goes back. Ctrl+C ends a command and returns here.');
  });

  it('a missing file is said, and the repair is the chosen row', async () => {
    await add();
    await fs.remove(path.join(workspace, '.claude/skills/git-guardrails/SKILL.md'));
    pick('Leave');
    await runHome(run());
    expect(said(prompts.log.message)).toMatch(/Health +⚠ \d+ of \d+ files unchanged/);
    expect(prompts.select.mock.calls[0]![0].initialValue).toEqual(['doctor']);
  });

  it('a record that cannot be read: the words of doctor, and doctor first', async () => {
    await fs.outputFile(path.join(workspace, '.claude/.agents-universe/agents-universe.json'), '{');
    pick('Check and repair', 'Leave');
    await runHome(run(1));
    expect(ran).toEqual([['doctor']]);
    expect(said(prompts.log.message)).toMatch(/This project +the record cannot be read/);
    expect(said(prompts.log.message)).toMatch(/Health +⚠ Corrupt lockfile at\s+\.claude\/\.agents-universe\/agents-universe\.json: [^/]*$/m);
    const [question] = prompts.select.mock.calls[0]!;
    expect(question.options[0].value).toEqual(['doctor']);
    expect(question.initialValue).toEqual(['doctor']);
  });

  it('a record of the home folder that cannot be read does not close the menu', async () => {
    await fs.outputFile(path.join(home, '.claude/.agents-universe/agents-universe.json'), '{');
    pick('Leave');
    await runHome(run());
    expect(said(prompts.log.message)).toMatch(/Home folder +~\/\.claude\/\.agents-universe\/agents-universe\.json\s+cannot be read/);
    const rows = prompts.select.mock.calls[0]![0].options.map((option: { label: string }) => option.label);
    expect(rows[0]).toBe('Check the home folder');
    expect(rows).not.toContain('Update or remove');
  });

  it('the check of a broken record at home runs in the home folder', async () => {
    await fs.outputFile(path.join(home, '.claude/.agents-universe/agents-universe.json'), '{');
    await add();
    pick('Check the home folder', 'Leave');
    const where: (string | undefined)[] = [];
    await runHome(async (args, folder) => {
      ran.push([...args]);
      where.push(folder);
      return 1;
    });
    expect([ran, where]).toEqual([[['doctor']], [home]]);
    expect(said(prompts.outro)).toContain('Same as, in your home folder: agents doctor');
    expect(prompts.select.mock.calls[0]![0].options.map((option: { label: string }) => option.label)).toContain('Update or remove');
  });

  it.each(['global', 'project'] as const)('in the home folder an install with the scope %s is listed once', async scope => {
    await add('product-design', home);
    const file = path.join(home, '.claude/.agents-universe/agents-universe.json');
    await fs.writeJson(file, { ...await fs.readJson(file), scope });
    process.chdir(home);
    const { records, scannedLocations } = await new InventoryScanner().scan();
    expect(records.map(record => [record.name, record.scope])).toEqual([['product-design', scope]]);
    expect(scannedLocations!.map(location => location.scope)).toEqual([scope]);
    process.chdir(workspace);
    expect((await new InventoryScanner().scan()).records).toHaveLength(1);
  });

  it('in the home folder the guard switch reaches the install there without -g, in a project it does not', async () => {
    await new InstallEngine().install('product-design', { scope: 'global', hosts: ['agents'], fanout: ['claude'], storeShape: 'sidecar', sessionGuard: 'user' });
    const record = async () => (await fs.readJson(path.join(home, '.claude/.agents-universe/agents-universe.json'))).sessionGuard;
    const settings = path.join(home, '.claude/settings.json');
    const set = async (sessionGuard: false | true | 'project') => (await new UpdateEngine().update('__all__', { sessionGuard })).sessionGuardNotes!.join('\n');
    expect(await set(false)).toContain('Left as it was');
    process.chdir(home);
    expect(await set(false)).toContain('Changed:');
    expect(await record()).toEqual({ off: true });
    expect(await fs.readFile(settings, 'utf8').catch(() => '')).not.toContain('session-guard');
    for (const where of [true, 'project'] as const) {
      expect(await set(where)).toContain('Changed:');
      // The project's settings file is the user's here.
      expect(await fs.realpath((await record()).file)).toBe(await fs.realpath(settings));
      expect(await fs.readFile(settings, 'utf8')).toContain('session-guard');
      await set(false);
    }
  });

  it('in the home folder update and remove reach the install there without -g', async () => {
    await new InstallEngine().install('product-design', { scope: 'global', hosts: ['agents'], fanout: ['claude'], storeShape: 'sidecar' });
    process.chdir(home);
    const updated = await new UpdateEngine().update('product-design', { claudeNativeLane: false });
    expect(updated.updated.map(entry => entry.scope)).toEqual(['global']);
    expect((await fs.readJson(path.join(home, '.claude/.agents-universe/agents-universe.json'))).scope).toBe('global');
    await new UninstallEngine().uninstall('product-design', { scope: 'project' });
    expect((await new InventoryScanner().scan()).records).toEqual([]);
  });

  it('an install in the home folder only', async () => {
    await add('product-design', home);
    pick('Start the team', 'Leave');
    await runHome(run());
    expect(ran).toEqual([['start', 'product-design', '-g']]);
    expect(said(prompts.log.message)).toMatch(/This project +nothing installed yet/);
    expect(said(prompts.log.message)).toMatch(/Home folder +Product Design/);
  });

  // Only Windows opens a folder under another letter case.
  it.each(process.platform === 'win32' ? ['as it is', 'in other letter case'] : ['as it is'])('the home folder itself, %s, is named once', async spelled => {
    await add('product-design', home);
    process.chdir(spelled === 'as it is' ? home : home.toUpperCase());
    pick('Add another Bundle', 'Leave');
    await runHome(run());
    expect(ran).toEqual([['add', '-g']]);
    expect(said(prompts.log.message)).not.toContain('This project');
  });

  it('a single item without a Bundle has nothing to start', async () => {
    await add('git-guardrails');
    pick('Leave');
    await runHome(run());
    expect(said(prompts.log.message)).toMatch(/This project +git-guardrails/);
    expect(prompts.select.mock.calls[0]![0].options[0].label).toBe('Add another Bundle');
  });

  it('an install for a TBA harness only', async () => {
    await new InstallEngine().install(SE, { targetDir: path.join(workspace, '.agents'), method: 'copy', fanout: [], nativeLane: true });
    pick('Leave');
    await runHome(run());
    expect(said(prompts.log.message)).toMatch(/Harness +.*Antigravity \(TBA\) installed here/);
  });

  it('after a start the state is fresh and the question is the ordinary one', async () => {
    await add();
    pick('Start the team', 'Leave');
    await runHome(async () => {
      await add('product-design');
      return 0;
    });
    expect(prompts.select.mock.calls[1]![0].message).toBe('What do you want to do?');
    expect(said(prompts.log.message)).toContain('Product Design');
  });

  it('a command that cannot be started is said in one sentence', async () => {
    pick('Set up a team', 'Leave');
    await runHome(async () => { throw new Error('spawn ENOENT'); });
    expect(said(prompts.log.message)).toContain('This command could not be started: spawn ENOENT');
    expect(process.exitCode ?? 0).toBe(0);
  });
});

describe('a command as a program of its own', () => {
  const program = process.argv[1]!;
  const node = process.execPath;
  let folder = '';

  beforeEach(async () => {
    folder = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'home menu ')));
    process.argv[1] = path.join(folder, 'the program', 'cli.mjs');
    await fs.outputFile(process.argv[1], `import fs from 'node:fs';
fs.writeFileSync('ran.json', JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), home: process.env.HOME_MENU_TEST, menu: process.env.AGENTS_UNIVERSE_MENU }));
process.exit(Number(process.argv[2]));
`);
    await fs.ensureDir(path.join(folder, 'my project'));
    process.env.HOME_MENU_TEST = 'kept';
  });

  afterEach(async () => {
    process.argv[1] = program;
    process.execPath = node;
    delete process.env.HOME_MENU_TEST;
    await fs.remove(folder);
  });

  it.each<[number, number | null]>([[0, 0], [1, 1], [130, null], ...(process.platform === 'win32' ? [[0xC000013A, null] as [number, null]] : [])])('exit code %s is answered as %s', async (code, answer) => {
    const project = path.join(folder, 'my project');
    expect(await runAgain([String(code), 'a b', '--x="y"'], project)).toBe(answer);
    expect(await fs.readJson(path.join(project, 'ran.json'))).toEqual({ args: [String(code), 'a b', '--x="y"'], cwd: project, home: 'kept', menu: '1' });
    expect(process.env[MENU_ENV]).toBeUndefined();
  });

  it('a program that cannot start is an error, and nothing listens any longer after several commands', async () => {
    const before = process.listenerCount('SIGINT');
    for (const code of ['0', '1', '130']) await runAgain([code], folder);
    process.execPath = path.join(folder, 'no such node');
    await expect(runAgain(['0'], folder)).rejects.toThrow('ENOENT');
    expect(process.listenerCount('SIGINT')).toBe(before);
  });
});

describe('the keyboard', () => {
  const stdin = process.stdin as unknown as { isTTY?: boolean; setRawMode?: (mode: boolean) => unknown };
  const before = { tty: Object.getOwnPropertyDescriptor(process.stdin, 'isTTY'), stdout: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY'), raw: stdin.setRawMode };
  let modes: boolean[] = [];

  beforeEach(async () => {
    vi.clearAllMocks();
    prompts.select.mockReset().mockResolvedValue(CANCEL);
    modes = [];
    for (const stream of [process.stdin, process.stdout]) Object.defineProperty(stream, 'isTTY', { configurable: true, value: true });
    stdin.setRawMode = mode => modes.push(mode);
    root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'menu-keyboard-')));
    home = path.join(root, 'home');
    workspace = path.join(root, 'ws');
    await fs.ensureDir(workspace);
    const bin = path.join(home, 'bin');
    for (const name of ['claude', 'claude.cmd']) await fs.outputFile(path.join(bin, name), '', { mode: 0o755 });
    await fs.outputFile(path.join(bin, 'node_modules/@anthropic-ai/claude-code/cli.js'), "console.log('2.1.358 (Claude Code)');\n");
    for (const key of Object.keys(process.env)) if (key.toUpperCase() === 'PATH' || ['CLAUDE_BIN_PATH', 'CLAUDE_CONFIG_DIR', 'CI'].includes(key)) delete process.env[key];
    Object.assign(process.env, { PATH: bin, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata') });
    process.chdir(workspace);
  });

  afterEach(async () => {
    process.chdir(cwd);
    vi.restoreAllMocks();
    for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
    Object.assign(process.env, env);
    process.exitCode = undefined;
    stdin.setRawMode = before.raw;
    for (const [stream, descriptor] of [[process.stdin, before.tty], [process.stdout, before.stdout]] as const) {
      if (descriptor) Object.defineProperty(stream, 'isTTY', descriptor);
      else Reflect.deleteProperty(stream, 'isTTY');
    }
    await fs.remove(root);
  });

  it('is held while the menu stands, also after a question switched it off, and given back on leaving', async () => {
    prompts.select.mockImplementationOnce(async () => {
      stdin.setRawMode!(false);
      expect(modes.at(-1)).toBe(true);
      return [];
    });
    await runHome(async () => 0);
    expect(modes.slice(-2)).toEqual([true, false]);
  });

  it('is given back before the harness of `start` is started', async () => {
    const launched: boolean[][] = [];
    vi.spyOn(ClaudeLauncher.prototype, 'launch').mockImplementation(async () => { launched.push(modes.slice(-2)); });
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await new InstallEngine().install(SE, { targetDir: path.join(workspace, '.claude/.agents-universe'), method: 'copy', fanout: ['claude'], claudeNativeLane: true });
    process.env[MENU_ENV] = '1';
    cli.parse([process.execPath, 'agents', 'start', SE], { run: false });
    await cli.runMatchedCommand();
    expect(launched).toEqual([[true, false]]);
  });

  it('is given back before the harness of `start --host antigravity` is started', async () => {
    const launched: boolean[][] = [];
    await fs.outputFile(path.join(workspace, '.agents/agents/orchestrator-engineering.md'), '');
    vi.spyOn(AntigravityLauncher.prototype, 'resolveInstallation').mockResolvedValue({ workspace, scope: 'project' } as never);
    vi.spyOn(AntigravityCapabilityProbe.prototype, 'probe').mockResolvedValue({ installed: true, promptInteractive: true } as never);
    vi.spyOn(AntigravityLauncher.prototype, 'planActivation').mockReturnValue({ argv: [], executable: 'agy', workspace, scope: 'project' } as never);
    vi.spyOn(AntigravityLauncher.prototype, 'launch').mockImplementation(async () => { launched.push(modes.slice(-2)); });
    process.env[MENU_ENV] = '1';
    cli.parse([process.execPath, 'agents', 'start', SE, '--host', 'antigravity'], { run: false });
    await cli.runMatchedCommand();
    expect(launched).toEqual([[true, false]]);
  });
});
