/** The native package is the default of the command layer for Claude Code (spec 3a). The engine alone still installs translated copies. */
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';

const builtCli = path.resolve('dist/cli.js');
const BUNDLE = 'software-engineering';
const SIDECAR = '.claude/.agents-universe/agents-universe.json';
const ROLE = '.claude/agents/code-reviewer.md';
let dir = '';
let home = '';

function run(...args: string[]): { status: number | null; output: string } {
  const res = spawnSync(process.execPath, [builtCli, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, CI: 'true' } });
  // eslint-disable-next-line no-control-regex
  return { status: res.status, output: `${res.stdout}\n${res.stderr}`.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/[│├╮╯╰╭─|+]/g, ' ').replace(/\s+/g, ' ') };
}
const lock = (rel = SIDECAR, base = dir): Promise<any> => fs.readJson(path.join(base, rel));
const role = (rel = ROLE): Promise<string> => fs.readFile(path.join(dir, rel), 'utf8');

/** An install of an earlier release: translated copies, and no recorded choice. */
async function oldInstall(bundle = BUNDLE): Promise<void> {
  await new InstallEngine(new RegistryResolver()).install(bundle, {
    scope: 'project', method: 'copy', hosts: ['agents'], fanout: ['claude'], storeShape: 'sidecar',
    targetDir: path.join(dir, '.claude/.agents-universe'),
  });
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'au-native-'));
  home = await fs.mkdtemp(path.join(os.tmpdir(), 'au-native-home-'));
});
afterEach(async () => {
  await fs.remove(dir);
  await fs.remove(home);
});

describe('a new install', () => {
  it('the engine alone still installs translated copies', async () => {
    await oldInstall();
    expect((await lock()).nativeLane).toBeUndefined();
  });

  it.each([['add', BUNDLE, '-y', '--copy'], ['init', '--copy']])('%s uses the native package and records it', async (...command) => {
    const res = run(...command);
    expect(res.status, res.output).toBe(0);
    expect((await lock()).nativeLane).toBe(true);
    const native = await role();
    await fs.remove(path.join(dir, '.claude'));
    expect(run(...command, '--no-native').status).toBe(0);
    expect((await lock()).nativeLane).toBe(false);
    expect(await role()).not.toBe(native);
  });

  it('a global add uses it too', async () => {
    expect(run('add', BUNDLE, '-y', '--copy', '-g').status).toBe(0);
    expect((await lock(SIDECAR, home)).nativeLane).toBe(true);
  });

  it('does not switch on the native lane of another harness in the same command', async () => {
    expect(run('add', BUNDLE, '-y', '--copy', '-t', 'claude,agents', '--allow-tba-hosts').status).toBe(0);
    const recorded = await lock('.agents/agents-universe.json');
    expect(recorded.nativeLane).toBe(true);
    expect(recorded.nativeLanes).toBeUndefined();
  });
});

describe('--no-native is a recorded choice', () => {
  it('a later add and update keep it', async () => {
    expect(run('add', BUNDLE, '-y', '--copy', '--no-native').status).toBe(0);
    const translated = await role();
    expect(run('add', 'universal-skills', '-y', '--copy').status).toBe(0);
    expect(run('update', '-y').status).toBe(0);
    expect((await lock()).nativeLane).toBe(false);
    expect(await role()).toBe(translated);
  });

  it('update --no-native switches the whole install back, and only when the whole install is named', async () => {
    expect(run('add', BUNDLE, '-y', '--copy').status).toBe(0);
    expect(run('add', 'universal-skills', '-y', '--copy').status).toBe(0);
    for (const command of [['update', BUNDLE, '--no-native', '-y'], ['add', 'qa-automation', '--no-native', '-y', '--copy']]) {
      const res = run(...command);
      expect(res.status).toBe(1);
      expect(res.output).toContain('agents update --no-native');
      expect((await lock()).nativeLane).toBe(true);
    }
    expect(run('update', '--no-native', '-y').status).toBe(0);
    expect((await lock()).nativeLane).toBe(false);
  });
});

describe('an existing install with no recorded choice', () => {
  it('add keeps translated copies and says that update moves it', async () => {
    await oldInstall();
    const res = run('add', 'universal-skills', '-y', '--copy');
    expect(res.status, res.output).toBe(0);
    expect(res.output).toContain('agents update');
    expect((await lock()).nativeLane).toBeUndefined();
  });

  it('update moves it, says so once, and a dry run writes nothing', async () => {
    await oldInstall();
    const translated = await role();
    const dry = run('update', '--dry-run', '-y');
    expect(dry.output).toContain('--no-native');
    expect(await role()).toBe(translated);

    const res = run('update', '-y');
    expect(res.status, res.output).toBe(0);
    expect(res.output).toContain('native package');
    expect(res.output).toContain('--no-native');
    expect((await lock()).nativeLane).toBe(true);
    expect(await role()).not.toBe(translated);
    expect(run('update', '-y').output).not.toContain('--no-native');
  });

  it('a file of the user in the way holds the whole install back, and nothing of it changes', async () => {
    await oldInstall();
    await oldInstall('universal-skills');
    const mine = path.join(dir, '.claude/hooks/agents-universe-guard.js');
    await fs.outputFile(mine, 'mine\n');
    const translated = await role();

    const res = run('update', '-y');
    expect(res.output).toContain('agents-universe-guard.js');
    expect((await lock()).nativeLane).toBeUndefined();
    expect(await role()).toBe(translated);
    expect(await fs.readFile(mine, 'utf8')).toBe('mine\n');
  });

  it('a role that the user edited is saved, and update says so', async () => {
    await oldInstall();
    await fs.appendFile(path.join(dir, ROLE), '\nmine\n');

    const res = run('update', '-y');
    expect(res.status, res.output).toBe(0);
    expect(res.output).toContain('.agents-universe-backup/');
    const [saved] = (await fs.readdir(path.join(dir, '.agents-universe-backup'))).filter(name => name !== '.gitignore');
    expect(await role(`.agents-universe-backup/${saved}/${ROLE}`)).toContain('mine');
  });

  it('a named bundle of two does not move it', async () => {
    await oldInstall();
    await oldInstall('universal-skills');
    expect(run('update', BUNDLE, '-y').status).toBe(0);
    expect((await lock()).nativeLane).toBeUndefined();
  });
});
