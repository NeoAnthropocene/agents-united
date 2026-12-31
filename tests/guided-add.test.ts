import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

const CANCEL = Symbol('cancel');
const spin = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn(), error: vi.fn() }));
const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(), autocomplete: vi.fn(), autocompleteMultiselect: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(() => spin),
}));
// The terminal is the external boundary; the registry and the install stay real.
vi.mock('@clack/prompts', () => prompts);

import { cli } from '../src/cli.js';
import { bundleRows, matchesBundle, type BundleChoice } from '../src/core/choice-view.js';
import { InstallEngine } from '../src/core/installer.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import { RegistryResolver } from '../src/core/registry.js';
import type { LockfileManifest } from '../src/core/types.js';

/** `agents add` with a search, several Bundles, a summary and one question (ADR 0146). */

const SE = 'software-engineering';
const MOBILE = 'mobile-development';
const BACKEND = 'backend-distributed-systems';
const cwd = process.cwd();
const env = { ...process.env };
const tty = { stdin: Object.getOwnPropertyDescriptor(process.stdin, 'isTTY'), stdout: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY') };
let root = '';
let workspace = '';

interface Shown { message: string; options: { value: string; label: string; hint?: string }[]; filter?: (query: string, option: { value: string }) => boolean; required?: boolean }

// eslint-disable-next-line no-control-regex
const strip = (text: string): string => text.replace(/\x1b\[[0-9;]*m/g, '');
const said = (mock: { mock: { calls: unknown[][] } }): string => strip(mock.mock.calls.flat().join('\n'));
const messages = (): string => said(prompts.log.message);
const at = (rel: string): string => path.join(workspace, rel);
const lock = (): Promise<LockfileManifest> => fs.readJson(at('.claude/.agents-universe/agents-universe.json'));

function terminal(on: boolean): void {
  for (const stream of ['stdin', 'stdout'] as const) Object.defineProperty(process[stream], 'isTTY', { configurable: true, value: on });
}

class Exit extends Error { constructor(public readonly code: unknown) { super(`exit ${String(code)}`); } }

/** Runs a command; the exit code that it asked for, 0 for none. */
async function run(...args: string[]): Promise<number> {
  vi.clearAllMocks();
  process.exitCode = undefined;
  cli.parse([process.execPath, 'agents', ...args], { run: false });
  try {
    await cli.runMatchedCommand();
    return Number(process.exitCode ?? 0);
  } catch (error) {
    if (error instanceof Exit) return Number(error.code);
    throw error;
  } finally {
    process.exitCode = undefined;
  }
}

const files = async (dir = '.claude'): Promise<string[]> => {
  const found = await fs.readdir(at(dir), { recursive: true }).catch(() => []) as string[];
  const out: string[] = [];
  for (const entry of found) if ((await fs.stat(at(path.join(dir, entry)))).isFile()) out.push(entry.split(path.sep).join('/'));
  return out.filter(file => !file.startsWith('.agents-universe/')).sort();
};

/** The same files with a hash of what they hold. */
const contents = async (): Promise<Record<string, string>> =>
  Object.fromEntries(await Promise.all((await files()).map(async file => [file, createHash('sha256').update(await fs.readFile(at(`.claude/${file}`))).digest('hex')] as const)));

beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'guided-add-')));
  workspace = path.join(root, 'ws');
  await fs.ensureDir(workspace);
  Object.assign(process.env, { HOME: path.join(root, 'home'), USERPROFILE: path.join(root, 'home'), APPDATA: path.join(root, 'home/appdata') });
  delete process.env.CLAUDE_CONFIG_DIR;
  await fs.ensureDir(path.join(root, 'home'));
  process.chdir(workspace);
  terminal(true);
  for (const mock of [prompts.select, prompts.confirm, prompts.autocomplete, prompts.autocompleteMultiselect]) mock.mockReset().mockResolvedValue(CANCEL);
  vi.spyOn(process, 'exit').mockImplementation((code?: unknown) => { throw new Exit(code ?? 0); });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(async () => {
  process.chdir(cwd);
  vi.restoreAllMocks();
  for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
  Object.assign(process.env, env);
  for (const stream of ['stdin', 'stdout'] as const) {
    const before = tty[stream];
    if (before) Object.defineProperty(process[stream], 'isTTY', before);
    else Reflect.deleteProperty(process[stream], 'isTTY');
  }
  await fs.remove(root);
});

/** Opens the search list of all departments and gives what it shows. */
async function searchList(): Promise<Shown> {
  prompts.select.mockResolvedValueOnce('__search__');
  await run('add');
  return prompts.autocompleteMultiselect.mock.calls[0]![0] as Shown;
}

describe('the search list', () => {
  it('holds every Bundle that can be installed, each with a title and a department, and can go without a mark to nowhere', async () => {
    const list = await searchList();
    expect(list.message).toBe('Which Bundles? Mark with Tab. Esc goes back.');
    expect(list.required).toBe(true);
    const installable = (await new RegistryResolver().listBundles()).filter(bundle => bundle.status !== 'under-construction').map(bundle => bundle.name);
    expect(list.options.map(option => option.value).sort()).toEqual(installable.sort());
    expect(installable).toContain(SE);
    for (const option of list.options) expect(strip(option.label), option.value).not.toContain(option.value);
    // Only a department can be taken whole.
    expect(list.options.filter(option => option.value.startsWith('domain:'))).toEqual([]);
    expect(strip(list.options.find(option => option.value === SE)!.label)).toMatch(/^Software Engineering Team +Engineering$/);
  });

  it.each([
    ['backend', [BACKEND, SE], []],
    ['MOBILE', [MOBILE], [BACKEND]],
    ['paid ads', ['performance-paid-acquisition'], [SE]],
    ['react native', [MOBILE], [BACKEND]],
    ['marketing', ['growth-marketing', 'seo-content-marketing'], [SE]],
    ['appsec', ['secops-application-security'], [SE]],
    ['zzz', [], [SE, MOBILE]],
  ])('"%s"', async (query, hits, misses) => {
    const list = await searchList();
    const found = list.options.filter(option => list.filter!(query, option)).map(option => option.value);
    expect(found).toEqual(expect.arrayContaining(hits));
    for (const miss of misses) expect(found).not.toContain(miss);
    if (hits.length === 0) expect(found).toEqual([]);
  });

  it('leaves the department out where the terminal is narrow, and nothing is wider than the line', () => {
    const rows: BundleChoice[] = [{ name: 'a', title: 'A long name of a team for tests', department: 'Engineering', text: '' }];
    expect(bundleRows(rows, 80)[0]!.label).toContain('Engineering');
    // Mark, title, gap and department take 46 columns.
    expect(bundleRows(rows, 46)[0]!.label).toContain('Engineering');
    expect(bundleRows(rows, 45)[0]!.label).toBe('A long name of a team for tests');
    expect(matchesBundle('', rows[0]!)).toBe(true);
    const coloured = bundleRows([rows[0]!, { ...rows[0]!, title: 'Team \u001b[32m[New]\u001b[39m' }], 80).map(row => strip(row.label).indexOf('Engineering'));
    expect(coloured[1]).toBe(coloured[0]);
  });
});

describe('the choice', () => {
  it('a department shows its own Bundles, all of them as one row, and the base one before the others', async () => {
    prompts.select.mockResolvedValueOnce('engineering');
    await run('add');
    const list = prompts.autocompleteMultiselect.mock.calls[0]![0] as Shown;
    expect(strip(list.options[0]!.label)).toMatch(/^All \d+ Bundles of this department$/);
    expect(list.options[1]!.value).toBe(SE);
    expect(list.options.map(option => option.value)).not.toContain('growth-marketing');
    expect(said(prompts.outro)).toContain('Cancelled. Nothing was changed.');
  });

  it('the whole department and a Bundle of it that is marked too are both recorded, as when they are typed', async () => {
    prompts.select.mockResolvedValueOnce('security').mockResolvedValueOnce('install');
    prompts.autocompleteMultiselect.mockResolvedValueOnce(['secops-application-security', 'domain:security']);
    expect(await run('add')).toBe(0);
    const asked = (prompts.select.mock.calls[1]![0] as Shown).message;
    const marked = (await lock()).installed;
    const installed = await contents();
    await fs.emptyDir(workspace);
    expect(await run('add', 'domain:security', 'secops-application-security', '-y', '--session-guard')).toBe(0);
    const typed = (await lock()).installed;
    expect([marked.bundles, marked.items]).toEqual([typed.bundles, typed.items]);
    expect([...marked.bundles, ...marked.items ?? []]).toEqual(expect.arrayContaining(['secops-application-security', 'domain:security']));
    expect(installed).toEqual(await contents());
    const members = await new RegistryResolver().membersOf('security');
    expect(asked).toBe(`Install these ${members.length} Bundles? Esc goes back.`);
  });

  it.each([
    ['Bundles', 'marketing', () => prompts.autocompleteMultiselect],
    ['single items', '__item__', () => prompts.autocomplete],
  ])('Esc in the list of %s goes back to the departments, Ctrl+C leaves', async (_what, wrong, list) => {
    const press = (name: string) => async () => {
      process.stdin.emit('keypress', undefined, { name });
      return CANCEL;
    };
    prompts.select.mockResolvedValueOnce(wrong).mockResolvedValueOnce('engineering');
    list().mockImplementationOnce(press('escape'));
    if (wrong === '__item__') prompts.autocompleteMultiselect.mockImplementationOnce(press('c'));
    else list().mockImplementationOnce(press('c'));
    expect(await run('add')).toBe(0);
    expect(prompts.select.mock.calls.map(([question]) => (question as Shown).message)).toEqual(['Department', 'Department']);
    expect(said(prompts.outro)).toBe('Cancelled. Nothing was changed.');
    expect(process.stdin.listenerCount('keypress')).toBe(0);
  });

  it('one agent, Skill or workflow has a list of its own', async () => {
    prompts.select.mockResolvedValueOnce('__item__').mockResolvedValueOnce('install');
    prompts.autocomplete.mockResolvedValueOnce('git-guardrails');
    expect(await run('add')).toBe(0);
    const list = prompts.autocomplete.mock.calls[0]![0] as Shown;
    const labels = list.options.map(option => option.label);
    expect(labels).toContain('[Skill] git-guardrails');
    expect(new Set(list.options.map(option => option.value)).size).toBe(list.options.length);
    expect((prompts.select.mock.calls[1]![0] as Shown).message).toBe('Install it? Esc goes back.');
    expect(await files()).toContain('skills/git-guardrails/SKILL.md');
  });
});

describe('several Bundles', () => {
  it('the summary stands before one question, its number is the number of files, and both are recorded', async () => {
    prompts.select.mockResolvedValueOnce('__search__').mockResolvedValueOnce('install');
    prompts.autocompleteMultiselect.mockResolvedValueOnce([MOBILE, SE]);
    expect(await run('add')).toBe(0);
    expect(said(prompts.intro)).toBe('Add Bundles');
    expect(prompts.select).toHaveBeenCalledTimes(2);
    expect((prompts.select.mock.calls[1]![0] as Shown).message).toBe('Install these 2 Bundles? Esc goes back.');
    const plan = strip(String(prompts.log.message.mock.calls.find(call => String(call[0]).includes('Where'))![0]));
    expect(plan).toMatch(/Bundles +Software Engineering Team\n +Mobile Development Team\n/);
    expect(plan).toContain('git push --force');
    const planned = Number(/this project, (\d+) files in \.claude\//.exec(plan)![1]);
    // Settings and the scripts of the guard are the guard line, not part of the number.
    expect((await files()).filter(file => file !== 'settings.json' && !file.startsWith('hooks/agents-universe-session-')).length).toBe(planned);
    expect((await lock()).installed.bundles.sort()).toEqual([MOBILE, SE]);
    const result = strip(String(prompts.log.message.mock.calls.at(-1)![0]));
    expect(result).toContain('Software Engineering Team, Mobile Development Team');
    expect(result).toMatch(new RegExp(`Files +${planned} in \\.claude/`));
    expect(result).toContain('orchestrator-engineering, for both');
    expect(result.match(/agents start /g)).toHaveLength(1);
    expect(said(prompts.outro)).toBe('✔ 2 Bundles are installed.');
  });

  it('names in either order give the same files, and removing one keeps the other whole', async () => {
    expect(await run('add', MOBILE, SE, '-y')).toBe(0);
    const first = await files();
    await fs.emptyDir(workspace);
    expect(await run('add', SE, MOBILE, SE, '-y')).toBe(0);
    expect(await files()).toEqual(first);
  });

  it.each([[MOBILE, SE], [SE, MOBILE]])('removing %s keeps %s as if it had been installed alone', async (gone, kept) => {
    expect(await run('add', SE, MOBILE, '-y')).toBe(0);
    await run('remove', gone, '-y');
    const left = await contents();
    expect((await lock()).installed.bundles).toEqual([kept]);
    await fs.emptyDir(workspace);
    await run('add', kept, '-y');
    expect(left).toEqual(await contents());
  });

  it('works without a terminal and in a dry run', async () => {
    terminal(false);
    expect(await run('add', SE, MOBILE, '--dry-run')).toBe(0);
    expect(said(prompts.outro)).toMatch(/\[DRY RUN\] Would install \d+ agents/);
    expect(await fs.readdir(workspace)).toEqual([]);
    expect(await run('add', SE, MOBILE, '-y')).toBe(0);
    expect((await lock()).installed.bundles).toHaveLength(2);
    expect(prompts.select).not.toHaveBeenCalled();
  });

  it('different leads: a start line for each', async () => {
    expect(await run('add', SE, 'product-design', '-y')).toBe(0);
    expect(messages()).toContain(`agents start ${SE}`);
    expect(messages()).toContain('agents start product-design');
  });

  it('No and Ctrl+C at the question change nothing', async () => {
    for (const answer of ['cancel', CANCEL]) {
      prompts.select.mockResolvedValueOnce(answer);
      expect(await run('add', SE, MOBILE)).toBe(0);
      expect(said(prompts.outro)).toBe('Cancelled. Nothing was changed.');
    }
    expect(await fs.readdir(workspace)).toEqual([]);
  });

  it.each([[true], [false]])('one is refused: none is installed (terminal %s)', async asked => {
    terminal(asked);
    await fs.outputFile(at('.claude/agents/distributed-systems-architect.md'), 'mine');
    expect(await run('add', SE, BACKEND)).toBe(1);
    expect(prompts.select).not.toHaveBeenCalled();
    expect(said(spin.stop)).toContain('Backend & Distributed Systems Team cannot be installed');
    expect(messages()).toContain('.claude/agents/distributed-systems-architect.md');
    expect(said(prompts.outro)).toBe('Error: nothing was changed.');
    expect(await files('.')).toEqual(['.claude/agents/distributed-systems-architect.md']);
  });

  it('an empty name counts as no name', async () => {
    terminal(false);
    expect(await run('add', '')).toBe(1);
    expect(said(prompts.outro)).toContain('Name the Bundle to install');
    expect(await run('add', SE, '', '--dry-run')).toBe(0);
    expect(await files()).toEqual([]);
  });

  it('a name that nobody knows: none is installed, and a near one is offered', async () => {
    expect(await run('add', SE, 'mobile-developmnt', '-y')).toBe(1);
    expect(messages()).toContain(`Did you mean: ${MOBILE}`);
    expect(await fs.readdir(workspace)).toEqual([]);
  });

  it('one fails while writing: the first stays, the third is not started, and the printed command finishes', async () => {
    const real = InstallEngine.prototype.install;
    vi.spyOn(InstallEngine.prototype, 'install').mockImplementation(async function (this: InstallEngine, name, options) {
      if (name === BACKEND && !options?.dryRun) throw new Error('EACCES: permission denied, .claude/agents/data-engineer.md');
      return real.call(this, name, options);
    });
    expect(await run('add', SE, BACKEND, MOBILE, '--copy', '-y')).toBe(1);
    expect(said(spin.error)).toBe('Stopped at the second of 3 Bundles');
    expect(messages()).toMatch(/✔ Software Engineering Team +installed\n✖ Backend & Distributed Systems Team +failed\n- Mobile Development Team +not started/);
    expect(messages()).toContain('EACCES: permission denied');
    expect(said(prompts.outro)).toBe('Error: 1 of 3 Bundles is installed.');
    expect((await lock()).installed.bundles).toEqual([SE]);
    const command = /^agents (add .*)$/m.exec(messages())![1]!;
    expect(command).toBe(`add ${BACKEND} ${MOBILE} -y`);
    vi.mocked(InstallEngine.prototype.install).mockRestore();
    expect(await run(...command.split(' '))).toBe(0);
    expect((await lock()).installed.bundles).toHaveLength(3);
  });
});

describe('what the flags and the questions say together', () => {
  const stopAt = (failing: string) => {
    const real = InstallEngine.prototype.install;
    vi.spyOn(InstallEngine.prototype, 'install').mockImplementation(async function (this: InstallEngine, name, options) {
      if (name === failing && !options?.dryRun) throw new Error('EACCES: permission denied');
      return real.call(this, name, options);
    });
  };

  it('the finishing command has the place that was chosen, not the one that was typed', async () => {
    stopAt(BACKEND);
    prompts.select.mockResolvedValueOnce('settings').mockResolvedValueOnce('project').mockResolvedValueOnce('install');
    prompts.confirm.mockResolvedValueOnce(true);
    expect(await run('add', SE, BACKEND, '-g')).toBe(1);
    expect(messages()).toMatch(new RegExp(`^agents add ${BACKEND}$`, 'm'));
  });

  it.each([[false, ' --no-session-guard'], [true, '']])('the session guard answered with %s: the finishing command says "%s"', async (answer, rest) => {
    stopAt(BACKEND);
    prompts.select.mockResolvedValueOnce('settings').mockResolvedValueOnce('project').mockResolvedValueOnce('install');
    prompts.confirm.mockResolvedValueOnce(answer);
    expect(await run('add', SE, BACKEND)).toBe(1);
    expect(messages()).toMatch(new RegExp(`^agents add ${BACKEND}${rest}$`, 'm'));
  });

  it('a draft that was allowed in a question is allowed in the finishing command', async () => {
    stopAt('agent-factory');
    prompts.select.mockResolvedValueOnce('allow').mockResolvedValueOnce('install');
    expect(await run('add', SE, 'agent-factory')).toBe(1);
    expect(messages().replace(/\s+/g, ' ')).toContain('agents add agent-factory --allow-under-construction');
  });

  it('the finishing command of an update names the packages that were picked', async () => {
    await run('add', SE, MOBILE, '-y');
    const lines: string[] = [];
    const real = UpdateEngine.prototype.update;
    const before = process.listeners('exit');
    vi.spyOn(UpdateEngine.prototype, 'update').mockImplementation(async function (this: UpdateEngine, names, options) {
      if (!options?.dryRun) {
        prompts.log.message.mockClear();
        for (const listener of process.listeners('exit').filter(entry => !before.includes(entry))) listener.call(process, 0);
        process.exitCode = undefined;
        lines.push(messages());
      }
      return real.call(this, names, options);
    });
    prompts.select.mockResolvedValueOnce('__selective__');
    prompts.multiselect.mockResolvedValueOnce([MOBILE]);
    await run('update');
    prompts.select.mockResolvedValueOnce('__resync_all__');
    await run('update');
    expect(lines.map(text => text.split('To finish, run:\n')[1])).toEqual([`  agents update ${MOBILE}`, '  agents update --all']);
  });

  it.each([
    [['-gf'], '--force'],
    [['-gs', '--global=true'], ''],
    [['-g', '--no-session-guard', '--permission-preset=build', '--mode', 'brainstorming'], '--no-session-guard --permission-preset build --mode brainstorming'],
  ])('%j: the finishing command is written anew', async (typed, rest) => {
    stopAt(BACKEND);
    prompts.select.mockResolvedValueOnce('settings').mockResolvedValueOnce('project').mockResolvedValueOnce('install');
    prompts.confirm.mockResolvedValue(true);
    expect(await run('add', SE, BACKEND, ...typed)).toBe(1);
    expect(messages().replace(/\s+/g, ' ')).toContain(`agents add ${BACKEND}${rest ? ` ${rest}` : ''}`);
    expect(messages()).not.toMatch(/ (-g\w*|--global\S*|-s)( |$)/m);
  });

  it.each<[string, string[], string]>([
    ['add', ['add', SE, MOBILE, '-y', '--no-session-guard'], `agents add ${SE} ${MOBILE} --no-session-guard -y`],
    ['remove', ['remove', SE, '-y'], `agents remove ${SE} -y`],
    ['update', ['update', SE, '-y', '--force'], `agents update ${SE} -y --force`],
    ['init', ['init', '-b', MOBILE], `agents init --bundle ${MOBILE}`],
    ['add, in a dry run', ['add', SE, '--dry-run'], ''],
  ])('%s: Ctrl+C under the spinner is exit code 130 with a sentence, and a finished run leaves nothing behind for it', async (_what, args, command) => {
    if (['remove', 'update'].includes(args[0]!)) await run('add', SE, '-y');
    const before = process.listeners('exit');
    const codes: unknown[] = [];
    let words = '';
    // What clack does on Ctrl+C under a spinner is process.exit(0): the listeners of that moment answer it.
    const stop = (): void => {
      if (codes.length > 0) return;
      const mine = process.listeners('exit').filter(entry => !before.includes(entry));
      if (mine.length === 0) return;
      for (const listener of mine) listener.call(process, 0);
      codes.push(process.exitCode);
      process.exitCode = undefined;
      words = `${messages()}\n${said(prompts.outro)}`;
    };
    const [engine, method] = args[0] === 'remove' ? [UninstallEngine.prototype, 'uninstall'] as const : args[0] === 'update' ? [UpdateEngine.prototype, 'update'] as const : [InstallEngine.prototype, 'install'] as const;
    const real = (engine as unknown as Record<string, (...all: unknown[]) => unknown>)[method]!;
    vi.spyOn(engine as unknown as Record<string, (...all: unknown[]) => unknown>, method).mockImplementation(function (this: unknown, ...all) {
      stop();
      return real.apply(this, all);
    });
    expect(await run(...args)).toBe(0);
    expect(codes).toEqual([130]);
    if (command) expect(words).toContain(`To finish, run:\n  ${command}\n`);
    expect(words).toContain(command ? 'Stopped before the end.' : 'Stopped. Nothing was changed.');
    expect(process.listeners('exit')).toEqual(before);
  });

  it('a Skill that Claude Code cannot run is said and not counted among several names', async () => {
    expect(await run('add', 'generative-ui', 'git-guardrails', '-y')).toBe(0);
    expect(messages().replace(/\s+/g, ' ')).toContain('Claude Code has no way to run generative-ui, so no copy was written for it.');
    expect(said(prompts.outro)).toBe('⚠ 1 of 2 items is installed for Claude Code.');
    expect(messages()).toMatch(/Skills +1\b/);
  });

  it.each([['add', 1], ['remove', 1], ['update', 0]])('%s asks nothing where CI is set, and ends with %i', async (command, code) => {
    if (command !== 'add') await run('add', SE, '-y');
    process.env.CI = 'true';
    vi.clearAllMocks();
    expect(await run(command, SE)).toBe(code);
    for (const question of [prompts.select, prompts.confirm]) expect(question).not.toHaveBeenCalled();
    // `add` wrote nothing, `remove` deleted nothing, and an update that replaces no edit ran.
    expect((await files()).length > 0).toBe(command !== 'add');
  });

  it('a guard that a home install cannot have is not promised', async () => {
    prompts.select.mockResolvedValueOnce('cancel');
    await run('add', SE, '-g', '--session-guard', 'local');
    expect(messages()).toMatch(/Guard +off/);
  });

  it.each([['-y'], []])('-g --session-guard turns the guard on in the settings of the home folder %j', async (...yes) => {
    if (yes.length === 0) prompts.select.mockResolvedValueOnce('install');
    expect(await run('add', SE, '-g', '--session-guard', ...yes)).toBe(0);
    expect(messages()).toMatch(/Guard +on: blocks/);
    const settings = path.join(os.homedir(), '.claude/settings.json');
    expect(await fs.readFile(settings, 'utf8')).toContain('session-guard');
    expect((await fs.readJson(path.join(os.homedir(), '.claude/.agents-universe/agents-universe.json'))).sessionGuard.file).toBe(settings);
    // The settings file is the user's: it is not counted, and no part of its full path is a folder of ours.
    prompts.log.message.mockClear();
    expect(await run('update', '-g', '--session-guard', '-y')).toBe(0);
    expect(messages()).toMatch(/^Files +\d+ in \.claude\/$/m);
  });

  it.each(['local', 'project'])('-g --session-guard %s is not possible, and the result says what is', async where => {
    expect(await run('add', SE, '-g', '--session-guard', where, '-y')).toBe(0);
    const words = messages().replace(/\s+/g, ' ');
    expect(words).toContain(`agents update ${SE} --session-guard -g`);
    expect(words).toContain(`--session-guard ${where} was not used: an install in your home folder has its guard only in your user settings file.`);
    expect(await fs.pathExists(path.join(os.homedir(), '.claude/settings.json'))).toBe(false);
    prompts.log.message.mockClear();
    await run('add', SE, '-g', '--session-guard', where, '--dry-run');
    expect(messages()).not.toContain('You asked for it');
  });

  it('keeps the warning of every install', async () => {
    await run('add', SE, '-y', '--session-guard');
    expect(await run('add', MOBILE, 'product-design', '-y', '--session-guard', 'local', '--permission-preset')).toBe(0);
    expect(messages().replace(/\s+/g, ' ')).toContain('Session guard moved from');
    expect((await lock()).sessionGuard).toMatchObject({ file: '.claude/settings.local.json' });
  });

  it('a department counts as its Bundles, and an item is not a Bundle', async () => {
    expect(await run('add', 'domain:security', 'git-guardrails', '-y')).toBe(0);
    const item = said(prompts.outro);
    expect(item).toMatch(/^✔ \d+ items are installed\.$/);
    await fs.emptyDir(workspace);
    prompts.select.mockResolvedValueOnce('install');
    expect(await run('add', 'domain:security', SE)).toBe(0);
    const [, asked] = /Install these (\d+) Bundles\?/.exec((prompts.select.mock.calls[0]![0] as Shown).message)!;
    expect(said(prompts.outro)).toBe(`✔ ${asked} Bundles are installed.`);
  });

  it('a dry run names the files in the way of every name', async () => {
    for (const file of ['.claude/agents/distributed-systems-architect.md', '.claude/agents/ios-architect.md']) await fs.outputFile(at(file), 'mine');
    expect(await run('add', BACKEND, MOBILE, '--dry-run')).toBe(1);
    expect(messages()).toContain('distributed-systems-architect.md');
    expect(messages()).toContain('ios-architect.md');
  });

  it('counts the main library as the result does', async () => {
    prompts.select.mockResolvedValueOnce('install');
    expect(await run('add', SE, '--canonical-store', '--copy', '--no-session-guard')).toBe(0);
    const plan = /this project, (\d+) files in \.agents\/, (\d+) files in \.claude\//.exec(messages().replace(/\s+/g, ' '));
    const result = /Files (\d+) in \.claude\/, (\d+) in \.agents\//.exec(messages().replace(/\s+/g, ' '));
    expect([plan?.[1], plan?.[2]]).toEqual([result?.[2], result?.[1]]);
    expect(plan).not.toBeNull();
  });

  it('a run that stops in the middle of a file is finished by the printed command', async () => {
    const broken = path.join('.claude', 'agents', 'distributed-systems-architect.md');
    const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    const spy = vi.spyOn(fs, 'writeFile').mockImplementation((async (file: string, content: string, ...rest: unknown[]) => {
      if (!String(file).endsWith(broken)) return real(file, content, ...rest);
      await real(file, content.slice(0, 200), ...rest);
      throw new Error('ENOSPC: no space left on device');
    }) as never);
    expect(await run('add', SE, BACKEND, '-y')).toBe(1);
    expect((await fs.stat(at(broken))).size).toBe(200);
    expect((await lock()).installed.bundles).toEqual([SE]);
    const command = /^agents (add .*)$/m.exec(messages())![1]!;
    spy.mockRestore();
    expect(await run(...command.split(' ')), messages()).toBe(0);
    expect((await lock()).installed.bundles).toContain(BACKEND);
    const finished = await contents();
    await fs.emptyDir(workspace);
    await run('add', SE, BACKEND, '-y');
    expect(finished).toEqual(await contents());
  });
});

describe('one Bundle', () => {
  it('has the same summary, with the guard of the answer', async () => {
    prompts.select.mockResolvedValueOnce('settings').mockResolvedValueOnce('global').mockResolvedValueOnce('cancel');
    prompts.confirm.mockResolvedValueOnce(false);
    await run('add', SE);
    const plans = prompts.log.message.mock.calls.map(call => strip(String(call[0])));
    expect(plans[0]).toMatch(/Bundle +Software Engineering Team\nWhere +this project, \d+ files in \.claude\/\nGuard +on: blocks git push --force/);
    expect(plans[1]).toMatch(/Where +your home folder, \d+ files in \.claude\/\nGuard +off/);
    expect((prompts.select.mock.calls[0]![0] as Shown).message).toBe('Install this Bundle?');
  });

  it('a recorded guard is not asked for again and is said to stay', async () => {
    await run('add', SE, '-y', '--session-guard');
    await run('add', MOBILE);
    expect(messages()).toMatch(/Guard +stays on/);
  });
});
