/**
 * The findings of the independent review of the host line-up, each through the built CLI in temporary folders with an empty home.
 * Where a finding is about a printed command, the test runs the printed command and checks what it did.
 */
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
// The interactive picker is the one command run inside the test; every other runs the built CLI.
vi.mock('@clack/prompts', () => prompts);

import { cli } from '../src/cli.js';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { UpdateEngine } from '../src/core/updater.js';
import { mcpAddAdvice } from '../src/core/mcp-add-commands.js';
import { heldFiles } from '../src/core/held-files.js';
import { cli as runner, formerInstall, tree as treeOf } from './helpers/former-name.js';

const builtCli = path.resolve('dist/cli.js');
const originalCwd = process.cwd();import { recordCline } from './helpers/cline-install.js';

const BUNDLE = 'software-engineering';
const SECOND = 'qa-automation';
const SIDECAR = '.claude/.agents-universe/agents-universe.json';
const STORE = '.agents/agents-universe.json';
let dir = '';
let home = '';

const strip = (text: string): string => text.replace(new RegExp(String.fromCharCode(27) + '\\[[0-9;?]*[A-Za-z]', 'g'), '');
/** The words of the output, without the frames and line breaks of the notes. */
const words = (text: string): string => text.replace(/[│├╮╯╰╭─|]|\+-+/g, ' ').replace(/\+(?=\s)/g, ' ').replace(/\s+/g, ' ');

function run(cwd: string, ...args: string[]): { status: number | null; output: string; words: string } {
  const res = spawnSync(process.execPath, [builtCli, ...args], { cwd, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, CI: 'true' }, timeout: 120_000 });
  const output = strip(`${res.stdout ?? ''}${res.stderr ?? ''}`);
  return { status: res.status, output, words: words(output) };
}
const here = (...args: string[]) => run(dir, ...args);
const ok = (...args: string[]) => {
  const res = here(...args);
  expect(res.status, `agents ${args.join(' ')}\n${res.output}`).toBe(0);
  return res;
};
/** Runs a command exactly as it was printed. */
// Typed by a person who says yes; without a terminal that is -y.
const printed = (command: string) => {
  const args = command.trim().replace(/^agents /, '').split(/\s+/);
  return ok(...args, ...(['add', 'remove', 'update'].includes(args[0]!) ? ['-y'] : []));
};
const at = (rel: string): string => path.join(dir, rel);
const has = (rel: string): Promise<boolean> => fs.pathExists(at(rel));
const read = (rel: string): Promise<string> => fs.readFile(at(rel), 'utf8');
const lock = (rel = SIDECAR): Promise<any> => fs.readJson(at(rel));

async function engine(bundle: string, options: Record<string, unknown>): Promise<void> {
  process.chdir(dir);
  try {
    await new InstallEngine(new RegistryResolver()).install(bundle, { scope: 'project', method: 'copy', hosts: ['agents'], ...options } as never);
  } finally {
    process.chdir(originalCwd);
  }
}
/** Claude Code as an earlier release left it: translated copies, no recorded choice. */
const oldInstall = (bundle = BUNDLE) => engine(bundle, { fanout: ['claude'], storeShape: 'sidecar', targetDir: at('.claude/.agents-universe') });

/** Takes the managed marker out of a copy, as a user who makes the file their own does. */
async function makeOwn(rel: string): Promise<void> {
  const text = await read(rel);
  await fs.writeFile(at(rel), `${text.split('\n').filter(line => !line.includes('managed-by')).join('\n')}\nMY OWN LINE\n`);
}

const snapshot = async (): Promise<Record<string, string>> => {
  const out: Record<string, string> = {};
  const walk = async (folder: string): Promise<void> => {
    for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) await walk(file);
      else out[path.relative(dir, file)] = await fs.readFile(file, 'utf8');
    }
  };
  await walk(dir);
  return out;
};

beforeEach(async () => {
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-review-')));
  home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-review-home-')));
});
afterEach(async () => {
  process.chdir(originalCwd);
  await fs.remove(dir);
  await fs.remove(home);
});

describe('1: the advice for Cline removes first, and says what a removal takes', () => {
  const EVERY = `That removes ${BUNDLE} for every harness of the same install.`;

  it('add beside a Cline-only install: the printed commands work in the printed order', async () => {
    await recordCline(dir, 'only');
    const refused = here('add', BUNDLE, '-y');
    expect(refused.status).toBe(1);
    const commands = [...refused.output.matchAll(/^.*?(agents (?:add|remove) [\w -]+?)\s*$/gm)].map(match => match[1]);
    expect(commands.map(command => command.split(' ')[1])).toEqual(['remove', 'add']);
    expect(refused.words).toContain('every harness of that install');
    printed(`${commands[0]} -y`);
    printed(`${commands[1]} -y`);
    expect(await has('.cline')).toBe(false);
    expect(await has('.claude/agents/orchestrator-engineering.md')).toBe(true);
  });

  it('the refusal of -t cline and of start says it too', async () => {
    await recordCline(dir, 'only');
    for (const args of [['add', BUNDLE, '-t', 'cline', '-y'], ['start', BUNDLE, '--dry-run']]) expect(here(...args).words).toContain(EVERY);
  });

  it('update and the doctor name the command that puts the bundle back', async () => {
    await recordCline(dir, 'mixed');
    const update = ok('update', '-y');
    expect(update.words).toContain(EVERY);
    const back = /Then put it back with: (agents add [\w -]+-t claude)/.exec(update.words)![1];
    expect(ok('doctor').words).toContain(`Then: ${back}`);
    printed(`agents remove ${BUNDLE} -y`);
    expect(await has('.claude/agents/orchestrator-engineering.md')).toBe(false);
    printed(`${back} -y`);
    expect(await has('.claude/agents/orchestrator-engineering.md')).toBe(true);
    expect(ok('doctor').output).not.toContain('Cline');
  });
});

describe('2 and 3: an install for a TBA harness', () => {
  it('the doctor prints a repair command that runs', async () => {
    ok('add', BUNDLE, '-t', 'cursor', '--allow-tba-hosts', '-y', '--copy');
    const file = '.cursor/agents/orchestrator-engineering.md';
    expect(await has(file)).toBe(true);
    await fs.remove(at(file));
    const repair = /Repair: (agents .*)$/m.exec(ok('doctor').output)![1];
    expect(repair).not.toContain('--fanout');
    printed(repair);
    expect(await has(file)).toBe(true);
  });

  it.each([['add', 'universal-skills', '-t', 'claude', '-y', '--copy'], ['update', BUNDLE, '--fanout', 'claude', '-y']])(
    '%s %s keeps the recorded harness, and a later update still writes it', async (...command) => {
      ok('add', BUNDLE, '-t', 'cursor', '--allow-tba-hosts', '-y', '--copy');
      ok(...command);
      expect([...(await lock(STORE)).fanout].sort()).toEqual(['claude', 'cursor']);
      const file = '.cursor/agents/orchestrator-engineering.md';
      await fs.remove(at(file));
      ok('update', '-y');
      expect(await has(file)).toBe(true);
      expect(await has('.claude/agents/orchestrator-engineering.md')).toBe(true);
    });
});

describe('4: a switch of method is all or nothing', () => {
  const HELD = '.claude/agents/orchestrator-engineering.md';

  async function two(): Promise<void> {
    ok('add', BUNDLE, '-y', '--copy');
    ok('add', SECOND, '-y', '--copy');
  }

  it.each([[[] as string[], 'Nothing was changed'], [['--dry-run'], 'Nothing would be changed (dry run)']])('a held file refuses it %j', async (extra, said) => {
    await two();
    await makeOwn(HELD);
    const before = await snapshot();
    const res = here('update', '--no-native', '-y', ...extra);
    expect(res.status, res.output).toBe(1);
    expect(res.words).toContain(said);
    expect(res.output).toContain(HELD);
    const command = /with: (agents update --no-native --force)/.exec(res.words)![1];
    expect(await snapshot()).toEqual(before);
    if (extra.length === 0) {
      printed(command);
      expect((await lock()).nativeLane).toBe(false);
      expect(await read(HELD)).not.toContain('MY OWN LINE');
    }
  });

  it.each([['--native', ['--no-native'], true], ['--no-native', [], false], ['the automatic move', null, undefined]] as [string, string[] | null, boolean | undefined][])(
    '%s: a failure on the second bundle leaves no claim for files that are not there, and a rerun repairs it', async (name, setUp, flag) => {
      if (setUp === null) {
        await oldInstall();
        await oldInstall(SECOND);
      } else {
        ok('add', BUNDLE, '-y', '--copy', ...setUp);
        ok('add', SECOND, '-y', '--copy', ...setUp);
      }
      process.chdir(dir);
      const installer = new InstallEngine(new RegistryResolver());
      const real = installer.install.bind(installer);
      let writes = 0;
      vi.spyOn(installer, 'install').mockImplementation(async (bundle: string, options: any = {}) => {
        if (!options.dryRun && ++writes === 2) throw new Error('the disk is full');
        return real(bundle, options);
      });
      const updater = new UpdateEngine(undefined, undefined, installer);
      await expect(updater.update('__all__', { scope: 'project', claudeNativeLane: flag, moveToNative: true })).rejects.toThrow('the disk is full');
      expect(writes, name).toBe(2);
      expect((await lock()).nativeLane).not.toBe(true);
      process.chdir(originalCwd);
      ok('update', '-y', ...(flag === undefined ? [] : [flag ? '--native' : '--no-native']));
      expect((await lock()).nativeLane).toBe(flag ?? true);
      expect((ok('doctor').output.match(/installed files? (changed|older|missing)/g) ?? [])).toEqual([]);
    });
});

describe('5: a move to the native package says what add says', () => {
  it.each([[[] as string[]], [['--native']]])('update %j: dynamic workflows and the Agent Team', async extra => {
    await oldInstall('digital-agency');
    await oldInstall();
    const res = ok('update', '-y', ...extra);
    expect(res.words).toContain('Dynamic workflows');
    expect(res.words).toContain('Agent Team');
  });
});

describe('6: the agent-factory stays refused with the .agents/ library', () => {
  it.each(['--canonical-store', '--plugin'])('%s writes nothing', async flag => {
    const res = here('add', 'agent-factory', '-t', 'claude', flag, '--allow-under-construction', '--copy', '-y');
    expect(res.status, res.output).toBe(1);
    expect(res.words).toMatch(/unavailable/);
    if (flag === '--canonical-store') expect(res.words).toContain('Leave out --canonical-store.');
    expect(await fs.readdir(dir)).toEqual([]);
  });
});

describe('7: the doctor offers --force only for what an update holds', () => {
  const ROLE = '.claude/agents/orchestrator-engineering.md';
  const repairs = (output: string): string[] => [...output.matchAll(/Repair: (agents .*)$/gm)].map(match => match[1].trim());

  it.each([['a missing file', async () => fs.remove(at(ROLE))], ['an edited file that keeps its marker', async () => fs.appendFile(at(ROLE), '\nedit\n')]])(
    '%s: a plain update repairs it', async (_name, damage) => {
      ok('add', BUNDLE, '-y', '--copy');
      const shipped = await read(ROLE);
      await damage();
      const out = ok('doctor').output;
      expect(out).not.toContain('--force');
      for (const command of repairs(out)) printed(command);
      expect(await read(ROLE)).toBe(shipped);
    });

  // A guard script is written again by a plain update also without its marker: nothing holds it.
  it('a guard script without its marker: a plain update repairs it', async () => {
    ok('add', BUNDLE, '-y', '--copy');
    const hook = '.claude/hooks/agents-universe-guard.js';
    const shipped = await read(hook);
    await makeOwn(hook);
    const out = ok('doctor').output;
    expect(out).not.toContain('--force');
    for (const command of repairs(out)) printed(command);
    expect(await read(hook)).toBe(shipped);
  });

  it('a held file: --force, and the files that it writes over', async () => {
    ok('add', BUNDLE, '-y', '--copy');
    const shipped = await read(ROLE);
    await makeOwn(ROLE);
    await fs.remove(at('.claude/agents/backend-architect.md'));
    const out = ok('doctor').output;
    expect(words(out)).toContain('--force writes the shipped text over:');
    expect(out).toContain(`      ${ROLE}`);
    expect(repairs(out).every(command => command.includes('--force'))).toBe(true);
    printed(repairs(out)[0]);
    expect(await read(ROLE)).toBe(shipped);
    expect(await has('.claude/agents/backend-architect.md')).toBe(true);
  });

  it('says where a command without -g reaches a second install at home', async () => {
    const sentence = 'Without -g this command also reaches the install in your home folder.';
    ok('add', BUNDLE, '-g', '-y', '--copy');
    ok('add', BUNDLE, '-y', '--copy');
    ok('add', SECOND, '-y', '--copy');
    // The sentence stands on its own line, so the command before it can be copied as it is.
    expect(here('update', BUNDLE, '--no-native', '-y').output).toMatch(/agents update --no-native\n\W*Without -g/);
    await makeOwn(ROLE);
    expect(ok('doctor').words).toContain(sentence);
    expect(run(home, 'doctor').words).not.toContain(sentence);
  });
});

describe('8: the next step of an install that holds Cline and .agents/', () => {
  it('prints a start command that runs', async () => {
    await engine(BUNDLE, { fanout: ['cline'] });
    const command = /^ {2}(agents start .*)$/m.exec(ok('doctor').output)![1];
    printed(`${command} --dry-run`);
  });
});

describe('9: every server the registry names', () => {
  const servers = async (): Promise<string[]> => {
    const names = new Set<string>();
    for (const file of await fs.readdir('registry/agents')) {
      const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(await fs.readFile(path.join('registry/agents', file), 'utf8'))?.[1] ?? '';
      for (const match of head.matchAll(/^ {2}- (?:name: )?([\w-]+)$/gm)) names.add(match[1]);
    }
    for (const bundle of Object.values((await fs.readJson('registry/bundles.json')).bundles) as any[]) {
      for (const list of [bundle.prerequisites?.requiredMcps, bundle.prerequisites?.optionalMcps]) {
        for (const entry of list ?? []) names.add(typeof entry === 'string' ? entry : entry.name);
      }
    }
    names.add('image-gen');
    return [...names];
  };

  it('has a Claude Code command that starts with the CLI name, and no sentence in it', async () => {
    const all = await servers();
    expect(all.length).toBeGreaterThan(8);
    for (const server of all) {
      expect(mcpAddAdvice('claude', server, dir).command, server).toMatch(/^claude (mcp add|plugin install) /);
      for (const host of ['antigravity', 'cursor']) {
        const command = mcpAddAdvice(host, server, dir).command;
        if (command !== undefined) expect(command, `${host} ${server}`).toMatch(/^(claude|agy|cline) mcp add /);
      }
    }
    expect(mcpAddAdvice('claude', 'image-gen', dir).condition).toContain('project folder');
  });
});

describe('10: remove -t claude on a shared record', () => {
  // `sys-arch` is no part of any installed name, so only resolving the alias can find its bundle.
  it('takes an alias for its bundle', async () => {
    await engine('system-architecture', { fanout: ['claude', 'cursor'] });
    const before = await snapshot();
    const alias = here('remove', 'sys-arch', '-t', 'claude', '-y');
    expect(alias.status, alias.output).toBe(1);
    expect(alias.words).toContain('Nothing was removed');
    expect(await snapshot()).toEqual(before);
  });

  it('takes no part of a name for a name', async () => {
    await engine(BUNDLE, { fanout: ['claude', 'cursor'] });
    const before = await snapshot();
    const part = here('remove', 'tdd', '-t', 'claude', '-y');
    if (part.status === 0) expect(part.words).not.toContain('deleted');
    expect(await snapshot()).toEqual(before);
  });

  it('the interactive picker meets the same refusal', async () => {
    await engine(BUNDLE, { fanout: ['claude', 'cursor'] });
    const before = await snapshot();
    const tty = Object.getOwnPropertyDescriptor(process.stdout, 'isTTY');
    const stdin = Object.getOwnPropertyDescriptor(process.stdin, 'isTTY');
    const savedHome = process.env.HOME;
    process.env.HOME = home;
    Object.defineProperty(process.stdout, 'isTTY', { configurable: true, value: true });
    Object.defineProperty(process.stdin, 'isTTY', { configurable: true, value: true });
    vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    prompts.outro.mockClear();
    prompts.select.mockImplementation(async (input: any) => input.options[0].value);
    process.chdir(dir);
    try {
      cli.parse([process.execPath, 'agents', 'remove', '-t', 'claude'], { run: false });
      await cli.runMatchedCommand();
    } finally {
      process.env.HOME = savedHome;
      if (tty) Object.defineProperty(process.stdout, 'isTTY', tty);
      else Reflect.deleteProperty(process.stdout, 'isTTY');
      if (stdin) Object.defineProperty(process.stdin, 'isTTY', stdin);
      else Reflect.deleteProperty(process.stdin, 'isTTY');
      vi.restoreAllMocks();
    }
    expect(prompts.outro.mock.calls.map(call => strip(String(call[0]))).join('\n')).toContain('Nothing was removed');
    expect(await snapshot()).toEqual(before);
  });
});

describe('11: a role that a bundle names differently counts once', () => {
  it('the agents and the roles of digital-agency agree', () => {
    ok('add', 'digital-agency', '-y', '--copy', '--allow-missing-prereqs');
    const out = words(ok('doctor').output);
    expect(out).toContain(`(${/in place in the (\d+) roles/.exec(out)![1]} agents`);
  });
});

describe('12 and 13: beside a translated Claude Code install', () => {
  it('add -t agents does not install the new bundle natively for Claude Code', async () => {
    await oldInstall();
    ok('add', SECOND, '-t', 'agents', '--allow-tba-hosts', '-y', '--copy');
    expect((await lock(STORE)).nativeLane).toBeUndefined();
    expect(await read('.claude/agents/e2e-tester.md')).not.toContain('profile: claude-native');
  });

  it('add agent-factory names the way, and the way works', async () => {
    ok('add', BUNDLE, '-y', '--copy', '--no-native');
    const args = ['add', 'agent-factory', '-t', 'claude', '--allow-under-construction', '--copy', '-y'];
    const refused = here(...args);
    expect(refused.status).toBe(1);
    printed(/Switch it first with: (agents update --native)/.exec(refused.words)![1]);
    ok(...args);
  });
});

describe('14: small things of the doctor', () => {
  it.each(['codex', 'cline'])('--host %s with a lockfile that cannot be read lists it and exits 1', async host => {
    await fs.outputFile(at(SIDECAR), '{ not json');
    const res = here('doctor', '--host', host);
    expect(res.status, res.output).toBe(1);
    expect(res.output).toContain('Corrupt lockfile');
  });

  it('the command named for a cut list is one that lists it', async () => {
    // A bundle with more copies than the list shows.
    ok('add', 'full', '-t', 'cursor', '--allow-tba-hosts', '-y', '--copy', '--allow-missing-prereqs');
    const copies = Object.values((await lock(STORE)).files).flatMap((file: any) => (file.projectedTo ?? []) as string[]);
    const gone = [...new Set(copies)].slice(0, 7);
    expect(gone).toHaveLength(7);
    for (const file of gone) await fs.remove(at(file));
    const command = /\((agents doctor --host \w+) lists all\)/.exec(words(ok('doctor').output))![1];
    expect(command).toBe('agents doctor --host cursor');
    const listed = printed(command).output;
    for (const file of gone) expect(listed).toContain(file);
  });

  it('the Cline warning says that its files are no longer checked', async () => {
    await recordCline(dir, 'only');
    expect(ok('doctor').words).toContain('its files and guards are no longer checked');
  });
});

// Second look at the round above. The numbers are those of its findings.

/** A Skill both bundles ship. Its record still names the bundle that wrote it first. */
const SHARED = '.claude/skills/architecture-design/SKILL.md';
const SHARED_STATE = '.claude/.agents-universe/skills/architecture-design/SKILL.md';

async function sharedAfterRemoval(): Promise<void> {
  ok('add', BUNDLE, '-y', '--copy');
  ok('add', SECOND, '-y', '--copy');
  ok('remove', BUNDLE, '-y');
  const record = (await lock()).files['skills/architecture-design/SKILL.md'];
  expect([record.bundle, record.owners]).toEqual([BUNDLE, [SECOND]]);
}

describe('R1: a file counts for the bundles that own it', () => {
  it.each([['--no-native'], ['--force-free plain']])('%s after the first owner was removed: the edited copy is kept', async method => {
    await sharedAfterRemoval();
    await makeOwn(SHARED);
    const res = method === '--no-native' ? here('update', '--no-native', '-y') : here('update', '-y');
    expect(await read(SHARED), res.output).toContain('MY OWN LINE');
    expect(res.status, res.output).toBe(method === '--no-native' ? 1 : 0);
    expect(res.output).toContain(SHARED);
  });

  it('an edited copy that an earlier release left in the state folder is saved, and does not hold the update back', async () => {
    await sharedAfterRemoval();
    await fs.outputFile(at(SHARED_STATE), 'MY OWN LINE\n');
    const res = ok('update', '--no-native', '-y');
    expect(res.output).toContain(SHARED_STATE);
    expect(await has(SHARED_STATE)).toBe(false);
    const [run] = (await fs.readdir(at('.agents-universe-backup'))).filter(name => name !== '.gitignore');
    expect(await read(`.agents-universe-backup/${run}/${SHARED_STATE}`)).toBe('MY OWN LINE\n');
  });

  it('a file that two installed bundles share holds each of them', async () => {
    ok('add', BUNDLE, '-y', '--copy');
    ok('add', SECOND, '-y', '--copy');
    await makeOwn(SHARED);
    for (const bundle of [BUNDLE, SECOND]) expect(ok('update', bundle, '-y').words).toContain('Skipped Packages');
    expect(await read(SHARED)).toContain('MY OWN LINE');
  });

  it('a name inside a path holds back no other bundle, and a single item is still held by its own name', async () => {
    const state = at('state/.agents');
    await fs.outputFile(path.join(state, 'skills/qa-automation-notes/SKILL.md'), 'changed');
    await fs.outputFile(path.join(state, 'skills/diagnosing-bugs/SKILL.md'), 'changed');
    const manifest = { files: {
      'skills/qa-automation-notes/SKILL.md': { hash: 'sha256:0', method: 'copy', owners: ['software-engineering'] },
      'skills/diagnosing-bugs/SKILL.md': { hash: 'sha256:0', method: 'copy', owners: [] },
    } } as never;
    expect(await heldFiles(manifest, state, 'qa-automation', { copyMode: true })).toEqual([]);
    expect((await heldFiles(manifest, state, 'diagnosing-bugs', { copyMode: true })).map(file => file.path)).toEqual(['skills/diagnosing-bugs/SKILL.md']);
  });
});

describe('R2: the doctor names a bundle that is installed', () => {
  it('offers --force, names the file, and the command writes it', async () => {
    await sharedAfterRemoval();
    const shipped = await read(SHARED);
    await makeOwn(SHARED);
    const out = ok('doctor').output;
    expect(out).not.toContain(`agents update ${BUNDLE}`);
    expect(words(out)).toContain('--force writes the shipped text over:');
    expect(out).toContain(`      ${SHARED}`);
    printed(`agents update ${SECOND} --force`);
    expect(out).toContain(`Repair: agents update ${SECOND} --force`);
    expect(await read(SHARED)).toBe(shipped);
  });
});

describe('R3: a refused switch writes nothing, also not the session guard', () => {
  const HELD = '.claude/agents/orchestrator-engineering.md';

  it.each([
    ['a held file', ['--no-native', '--no-session-guard']],
    ['a held file', ['--no-native', '--session-guard', 'local']],
    ['one bundle of two', [BUNDLE, '--no-native', '--no-session-guard']],
  ])('%s: update %j', async (what, args) => {
    ok('add', BUNDLE, '-y', '--copy', '--session-guard');
    ok('add', SECOND, '-y', '--copy');
    if (what === 'a held file') await makeOwn(HELD);
    const before = await snapshot();
    const res = here('update', ...args, '-y');
    expect(res.status, res.output).toBe(1);
    expect(res.words).toContain('switches the whole install');
    expect(res.words).not.toContain('changed before the failure');
    expect(await snapshot()).toEqual(before);
  });

  it('an install under the former name is not moved by a switch that is refused', async () => {
    const install = await formerInstall(at('old'), 'claude');
    const role = path.join(install.ws, '.claude/agents/orchestrator-universal.md');
    const text = await fs.readFile(role, 'utf8');
    await fs.writeFile(role, `${text.split('\n').filter(line => !line.includes('managed-by')).join('\n')}\nMY OWN LINE\n`);
    const before = await treeOf(install.root);
    const res = runner(install, ['update', '--no-native', '-y']);
    expect(res.status, res.text).toBe(1);
    expect(res.text).toContain('switches the whole install');
    expect(await treeOf(install.root)).toEqual(before);
  });
});

describe('R4: a method flag never switches a part of a recorded install, whatever the target', () => {
  it.each([
    ['add beside native', [] as string[], ['add', SECOND, '-t', 'cursor', '--allow-tba-hosts', '--no-native', '-y', '--copy']],
    ['init beside native', [], ['init', '--bundle', SECOND, '-t', 'cursor', '--allow-tba-hosts', '--no-native', '--copy']],
    ['add beside translated', ['--no-native'], ['add', SECOND, '-t', 'agents', '--allow-tba-hosts', '--native', '-y', '--copy']],
  ])('%s is refused', async (_name, first, command) => {
    ok('add', BUNDLE, '-y', '--copy', ...first);
    const before = await snapshot();
    const res = here(...command);
    expect(res.status, res.output).toBe(1);
    expect(res.words).toContain('would leave this install mixed');
    expect(await snapshot()).toEqual(before);
  });
});

describe('R5: an edit that holds nothing back', () => {
  it('the doctor says that the repair writes over it', async () => {
    ok('add', BUNDLE, '-y', '--copy');
    await makeOwn('.claude/hooks/agents-universe-guard.js');
    const out = words(ok('doctor').output);
    expect(out).toContain('the repair writes the shipped text over your change');
    expect(out).not.toContain('counts as yours');
  });
});

describe('R6: a switch that fails inside the first reinstall', () => {
  it('claims no native package for files that are gone', async () => {
    ok('add', BUNDLE, '-y', '--copy');
    process.chdir(dir);
    const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    let failed = false;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (file: unknown, ...rest: unknown[]) => {
      if (String(file).endsWith(path.join('.claude', 'agents', 'orchestrator-engineering.md'))) {
        failed = true;
        throw new Error('the disk is full');
      }
      return real(file, ...rest);
    }) as never);
    await expect(new UpdateEngine().update('__all__', { scope: 'project', claudeNativeLane: false })).rejects.toThrow('the disk is full');
    vi.restoreAllMocks();
    process.chdir(originalCwd);
    expect(failed).toBe(true);
    expect((await lock()).nativeLane).toBe(false);
    ok('update', '-y');
    expect((await lock()).nativeLane).toBe(false);
    expect(await read('.claude/agents/orchestrator-engineering.md')).not.toContain('profile: claude-native');
  });
});

describe('R7: Cline copies of one bundle here and at home', () => {
  it('names both removals, and both work', async () => {
    await recordCline(dir, 'only');
    await recordCline(home, 'only', { global: true });
    const update = ok('update', '-y');
    const commands = [...update.output.matchAll(/Remove that install with: (agents remove [\w -]+?)\s*[|│]?$/gm)].map(match => match[1]);
    expect([...commands].sort()).toEqual([`agents remove ${BUNDLE}`, `agents remove ${BUNDLE} -g`]);
    for (const command of commands) printed(`${command} -y`);
    expect(await has('.cline/agents')).toBe(false);
    expect(await fs.pathExists(path.join(home, '.cline/agents'))).toBe(false);
  });
});
