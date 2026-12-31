import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

/** A Bundle or item that is recorded, but that the release at hand no longer has. */

let base: string;
let pkg: string;
let cli: string;
let manifestFile: string;
let shipped: string;
let workspace: string;
let home: string;

interface Run { status: number | null; all: string }

function agents(...args: string[]): Run {
  const res = spawnSync(process.execPath, [cli, ...args], {
    cwd: workspace,
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata'), FORCE_COLOR: '0', NO_COLOR: '1' },
  });
  // Screens wrap and draw a bar at the side: the words are compared as one line.
  const all = `${res.stdout}${res.stderr}`.replace(/\x1B\[[0-9;?]*[a-zA-Z]/g, '').replace(/[\s│|]+/g, ' ');
  return { status: res.status, all };
}

const SOLO = 'made-up-solo';
const TEAM = 'made-up-team';
const SHARED = 'git-guardrails';
const hint = (name: string): string => `This release no longer has ${name}. Its files stay as they are. To remove it: agents remove ${name}`;

/** The release without the made-up Bundle and item, or with them. */
async function release(withThem: boolean): Promise<void> {
  const manifest = JSON.parse(shipped);
  const soloDir = path.join(pkg, 'registry/skills', SOLO);
  await fs.remove(soloDir);
  if (withThem) {
    manifest.bundles[TEAM] = {
      name: TEAM, tier: 'domain', domain: 'engineering', description: 'Made up', version: '1.0.0',
      skills: [SHARED, 'made-up-own'],
    };
    await fs.outputFile(path.join(soloDir, 'SKILL.md'), `---\nname: ${SOLO}\ndescription: Made up\n---\n\n# Solo\n`);
  }
  await fs.writeJson(manifestFile, manifest);
}

beforeAll(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'gone-pkg-'));
  pkg = path.join(base, 'pkg');
  for (const part of ['dist', 'registry', 'package.json']) await fs.copy(path.resolve(part), path.join(pkg, part));
  await fs.symlink(path.resolve('node_modules'), path.join(pkg, 'node_modules'), 'junction');
  await fs.outputFile(path.join(pkg, 'registry/skills/made-up-own/SKILL.md'), '---\nname: made-up-own\ndescription: Made up\n---\n\n# Own\n');
  cli = path.join(pkg, 'dist/cli.js');
  manifestFile = path.join(pkg, 'registry/bundles.json');
  shipped = await fs.readFile(manifestFile, 'utf8');
}, 120_000);

afterAll(async () => {
  await fs.unlink(path.join(pkg, 'node_modules'));
  await fs.remove(base);
});

describe.each([
  ['for Claude Code alone', [] as string[], '.claude/.agents-universe'],
  ['with the .agents/ library', ['--canonical-store'], '.agents'],
])('an install %s', (_name, flags, stateDir) => {
  const skill = (name: string): string => path.join(workspace, '.claude/skills', name, 'SKILL.md');
  const lockFile = (): string => path.join(workspace, stateDir, 'agents-universe.json');
  const lock = () => fs.readJson(lockFile());
  const ownersOf = async (name: string): Promise<string[]> => (await lock()).files[`skills/${name}/SKILL.md`].owners;

  beforeEach(async () => {
    const root = await fs.mkdtemp(path.join(base, 'run-'));
    workspace = path.join(root, 'ws');
    home = path.join(root, 'home');
    await fs.ensureDir(workspace);
    await fs.ensureDir(home);
    await release(true);
    for (const name of [TEAM, 'software-engineering', SOLO]) {
      const added = agents('add', name, '-y', ...flags);
      expect(added.status, added.all).toBe(0);
    }
    await release(false);
  });

  afterEach(async () => {
    await fs.remove(path.dirname(workspace));
  });

  it('update goes on with the others and says what to do about the missing ones', async () => {
    const record = await lock();
    record.bundleVersions['software-engineering'] = '0.0.1';
    await fs.writeJson(lockFile(), record);
    const own = await fs.readFile(skill('made-up-own'), 'utf8');

    const res = agents('update', '--all');

    expect(res.status, res.all).toBe(0);
    expect(res.all).toContain(hint(TEAM));
    expect(res.all).toContain(hint(SOLO));
    expect(res.all).toContain('processed update for 1 package!');
    expect((await lock()).bundleVersions['software-engineering']).not.toBe('0.0.1');
    expect(await fs.readFile(skill('made-up-own'), 'utf8')).toBe(own);
    expect(await ownersOf(SHARED)).toEqual(expect.arrayContaining([TEAM, 'software-engineering']));
    expect((await lock()).installed.items).toEqual([SOLO]);
  });

  it('update of a missing one by name writes nothing', async () => {
    const before = await fs.readFile(lockFile(), 'utf8');
    for (const name of [TEAM, SOLO]) {
      const res = agents('update', name);
      expect(res.status, res.all).toBe(1);
      expect(res.all).toContain(hint(name));
    }
    expect(await fs.readFile(lockFile(), 'utf8')).toBe(before);
  });

  it('a switch of method is refused while one is missing', async () => {
    const before = await fs.readFile(lockFile(), 'utf8');
    const res = agents('update', '--no-native');
    expect(res.status, res.all).toBe(1);
    expect(res.all).toContain('this release no longer has');
    expect(res.all).toContain('Remove it first: agents remove');
    expect(await fs.readFile(lockFile(), 'utf8')).toBe(before);
  });

  it('doctor names each with the command', () => {
    const res = agents('doctor');
    expect(res.all).toContain(hint(TEAM));
    expect(res.all).toContain(hint(SOLO));
    expect(res.all).not.toContain('owns zero file records');
    expect(res.all).not.toContain(`agents update ${TEAM}`);
    expect(res.all).not.toContain(`agents update ${SOLO}`);
    expect(res.all).toContain('agents start software-engineering');
  });

  it('remove takes what it alone owns and keeps what is shared, also for the last one', async () => {
    let res = agents('remove', TEAM, '-y');
    expect(res.status, res.all).toBe(0);
    expect(await fs.pathExists(skill('made-up-own'))).toBe(false);
    expect(await fs.pathExists(skill(SHARED))).toBe(true);
    expect((await lock()).installed.bundles).toEqual(['software-engineering']);

    res = agents('remove', 'software-engineering', '-y');
    expect(res.status, res.all).toBe(0);
    res = agents('remove', SOLO, '-y');
    expect(res.status, res.all).toBe(0);
    expect(await fs.pathExists(skill(SOLO))).toBe(false);
    expect(await fs.pathExists(skill(SHARED))).toBe(false);
    expect(await fs.pathExists(lockFile())).toBe(stateDir === '.agents');
  });

  it('remove of a missing one that is the last refuses an edited file, then saves it with --force', async () => {
    expect(agents('remove', 'software-engineering', '-y').status).toBe(0);
    expect(agents('remove', SOLO, '-y').status).toBe(0);
    await fs.appendFile(skill('made-up-own'), 'mine\n');

    let res = agents('remove', TEAM, '-y');
    expect(res.status, res.all).toBe(1);
    expect(res.all).toContain('user modifications');
    res = agents('remove', TEAM, '-y', '--force');
    expect(res.status, res.all).toBe(0);
    expect(await fs.pathExists(skill('made-up-own'))).toBe(false);
    expect(await fs.pathExists(path.join(workspace, '.agents-universe-backup'))).toBe(true);
  });
});
