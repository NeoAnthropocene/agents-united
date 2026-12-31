/**
 * ADR 0153: an install for Claude Code alone writes the Claude files and its record, nothing else. The copies an earlier release kept beside
 * the record are taken out, an edited one saved first, and the move into `.agents/` writes that library fresh from the package.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'fs-extra';
import { InstallEngine } from '../src/core/installer.js';
import { UninstallEngine, HeldByBundleError } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import { DoctorEngine } from '../src/core/doctor.js';
import { RegistryResolver } from '../src/core/registry.js';
import { BackupRun } from '../src/core/backup.js';
import { hasHostSections, hostSections } from '../src/core/host-sections.js';
import type { InstallOptions, LockfileManifest } from '../src/core/types.js';

const WS = path.resolve(process.cwd(), 'scratch/test-record-only');
const SIDECAR = path.join(WS, '.claude', '.agents-universe');
const STORE = path.join(WS, '.agents');
const RECORD = path.join(SIDECAR, 'agents-universe.json');
const REGISTRY = new RegistryResolver().getRegistryDir();
/** product-design and growth-marketing both bring `generative-ui` and share rules. */
const FIRST = 'product-design';
const SECOND = 'growth-marketing';
const SLOW = { timeout: 240_000 };

const add = (name: string, options: Partial<InstallOptions> = {}, dir = SIDECAR) =>
  new InstallEngine().install(name, { targetDir: dir, hosts: ['agents'], storeShape: 'sidecar', fanout: ['claude'], method: 'symlink', nativeLane: true, ...options });
/** What `add --canonical-store` passes on an install that has the sidecar. */
const move = (name: string, options: Partial<InstallOptions> = {}) =>
  new InstallEngine().install(name, { targetDir: STORE, hosts: ['agents'], storeShape: 'store', fanout: ['claude'], method: 'symlink', ...options });
const remove = (name: string, dryRun = false) => new UninstallEngine().uninstall(name, { targetDir: SIDECAR, dryRun });
const update = (name: string) => new UpdateEngine().update(name, { scope: 'project', targetDir: SIDECAR, hosts: ['agents'], cwd: WS });
const record = (file = RECORD): Promise<LockfileManifest> => fs.readJson(file);
const sha = (bytes: Buffer | string): string => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;

/** Every file and link below `dir`, from it, with `/`. */
async function filesBelow(dir: string, base = dir): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const child = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await filesBelow(child, base));
    else found.push(path.relative(base, child).split(path.sep).join('/'));
  }
  return found.sort();
}

/** The bytes an earlier release wrote beside the record for one of its keys. */
async function shipped(key: string): Promise<Buffer> {
  const bytes = await fs.readFile(path.join(REGISTRY, ...key.split('/')));
  const text = bytes.toString('utf8');
  return key.startsWith('agents/') && hasHostSections(text) ? Buffer.from(hostSections(text, 'antigravity'), 'utf8') : bytes;
}

/** Makes the install look as an earlier release left it: copies beside the record, also of the files that are written nowhere. */
async function asEarlierRelease(separator = '/'): Promise<string[]> {
  const lock = await record();
  for (const key of ['rules/GEMINI.md', 'skills/generative-ui/SKILL.md']) {
    lock.files[key] = { hash: sha(await shipped(key)), bundle: FIRST, owners: [FIRST], method: 'copy', installedAt: new Date().toISOString() };
  }
  const keys = Object.keys(lock.files).sort();
  for (const key of keys) await fs.outputFile(path.join(SIDECAR, ...key.split('/')), await shipped(key));
  lock.files = Object.fromEntries(Object.entries(lock.files).map(([key, value]) => [key.split('/').join(separator), value]));
  lock.installed.workflows = [];
  await fs.writeJson(RECORD, lock, { spaces: 2 });
  return keys;
}

/** A command's run, so that the saves it makes can be read. */
async function withSaves<T>(work: () => Promise<T>): Promise<{ result: T; saved: string[] }> {
  const run = new BackupRun();
  const result = await run.run(work);
  return { result, saved: run.saved.map(entry => entry.file).sort() };
}

beforeEach(async () => {
  await fs.remove(WS);
  await fs.ensureDir(WS);
});
afterEach(async () => {
  await fs.remove(WS);
});

describe('an install for Claude Code alone keeps only its record', () => {
  it('writes the record and nothing else into .claude/.agents-universe/, and records nothing that is written nowhere', SLOW, async () => {
    await add(FIRST);
    await add(SECOND);
    expect(await fs.readdir(SIDECAR)).toEqual(['agents-universe.json']);
    const lock = await record();
    const written = new Set(Object.values(lock.projections ?? {}).map(entry => entry.canonical));
    expect(Object.keys(lock.files).filter(key => !key.startsWith('agents/') && !written.has(key))).toEqual([]);
    expect(Object.keys(lock.files)).not.toContain('rules/GEMINI.md');
    expect(Object.keys(lock.files).filter(key => key.startsWith('skills/generative-ui/'))).toEqual([]);
    for (const agent of lock.installed.agents) expect(lock.files[`agents/${agent}`]?.hash).toBe(sha(await shipped(`agents/${agent}`)));
    expect('workflows' in lock.installed).toBe(false);
    expect(lock.installed.skills).toContain('generative-ui');
  });

  it('does the same in the home folder', SLOW, async () => {
    const home = path.join(WS, 'home', '.claude', '.agents-universe');
    await add(FIRST, { scope: 'global' }, home);
    expect(await fs.readdir(home)).toEqual(['agents-universe.json']);
  });

  it('removes one of two Bundles: shared files stay, and each file is reported once', SLOW, async () => {
    await add(FIRST);
    await add(SECOND);
    const planned = await remove(FIRST, true);
    const result = await remove(FIRST);
    for (const paths of [result.removed, result.kept]) {
      expect(new Set(paths).size).toBe(paths.length);
      expect(paths.filter(file => !file.startsWith('.claude/'))).toEqual([]);
    }
    expect(planned.removed.sort()).toEqual(result.removed.sort());
    expect(planned.kept.sort()).toEqual(result.kept.sort());
    expect(result.retainedOwners).toContain(SECOND);
    expect(await fs.readdir(SIDECAR)).toEqual(['agents-universe.json']);
    const lock = await record();
    for (const file of Object.keys(lock.projections ?? {})) expect(await fs.pathExists(path.join(WS, file)), file).toBe(true);
    await remove(SECOND);
    expect(await fs.pathExists(path.join(WS, '.claude'))).toBe(false);
  });

  it('adds and removes a Skill that Claude Code cannot run, and says which Bundle holds it', SLOW, async () => {
    await add('generative-ui');
    expect(await fs.readdir(SIDECAR)).toEqual(['agents-universe.json']);
    expect((await record()).installed.items).toEqual(['generative-ui']);
    await remove('generative-ui');
    expect(await fs.pathExists(RECORD)).toBe(false);
    await add(FIRST);
    await expect(remove('generative-ui')).rejects.toBeInstanceOf(HeldByBundleError);
  });

  it('keeps the Skill that was added on its own listed when a Bundle goes', SLOW, async () => {
    await add('generative-ui');
    await add('software-engineering');
    await remove('software-engineering');
    const lock = await record();
    expect(lock.installed.items).toEqual(['generative-ui']);
    expect(lock.installed.skills).toContain('generative-ui');
  });
});

describe('the copies an earlier release kept are taken out', () => {
  const steps: [string, () => Promise<unknown>][] = [
    ['add', () => add(SECOND)],
    ['add of what is there', () => add(FIRST)],
    ['update', () => update(FIRST)],
    ['remove', () => remove(SECOND)],
  ];

  it.each(steps)('%s', SLOW, async (_step, run) => {
    await add(FIRST);
    await add(SECOND);
    const keys = await asEarlierRelease();
    const edited = keys.find(key => key.startsWith('skills/') && key.endsWith('/SKILL.md'))!;
    await fs.appendFile(path.join(SIDECAR, edited), '\nmine\n');
    await fs.outputFile(path.join(SIDECAR, 'skills', 'my-notes', 'note.md'), 'mine too\n');
    const { saved } = await withSaves(run);
    expect(await filesBelow(SIDECAR)).toEqual(['agents-universe.json', 'skills/my-notes/note.md']);
    expect(saved).toEqual([`.claude/.agents-universe/${edited}`]);
    expect(await fs.pathExists(path.join(SIDECAR, 'rules'))).toBe(false);
    expect('workflows' in (await record()).installed).toBe(false);
  });

  it('deletes nothing in a dry run, and lists what would be saved', SLOW, async () => {
    await add(FIRST);
    const keys = await asEarlierRelease();
    await fs.appendFile(path.join(SIDECAR, keys[0]!), '\nmine\n');
    const before = await filesBelow(SIDECAR);
    const runs: (() => Promise<unknown>)[] = [() => add(SECOND, { dryRun: true }), () => remove(FIRST, true)];
    for (const run of runs) {
      const { saved } = await withSaves(run);
      expect(saved).toEqual([`.claude/.agents-universe/${keys[0]}`]);
      expect(await filesBelow(SIDECAR)).toEqual(before);
    }
  });

  it('finishes a run that stopped halfway, also with Windows separators in the record', SLOW, async () => {
    await add(FIRST);
    const keys = await asEarlierRelease(path.sep);
    for (const key of keys.slice(0, keys.length / 2)) await fs.remove(path.join(SIDECAR, key));
    const { saved } = await withSaves(() => add(FIRST));
    expect(saved).toEqual([]);
    expect(await filesBelow(SIDECAR)).toEqual(['agents-universe.json']);
  });

  it('never follows a link of the user’s', SLOW, async () => {
    await add(FIRST);
    const keys = await asEarlierRelease();
    const skill = keys.find(key => key.startsWith('skills/') && key.endsWith('/SKILL.md'))!;
    const folder = path.join(SIDECAR, path.dirname(skill));
    const theirs = path.join(WS, 'theirs');
    await fs.move(folder, theirs);
    await fs.symlink(theirs, folder, process.platform === 'win32' ? 'junction' : 'dir');
    const before = await filesBelow(theirs);
    await add(FIRST);
    expect(await filesBelow(theirs)).toEqual(before);
    expect((await fs.lstat(folder)).isSymbolicLink()).toBe(true);
  });

  it('keeps a file that is not ours when the last Bundle goes', SLOW, async () => {
    await add(FIRST);
    await asEarlierRelease();
    await fs.outputFile(path.join(SIDECAR, 'agents', 'mine.md'), 'mine\n');
    await remove(FIRST);
    expect(await filesBelow(SIDECAR)).toEqual(['agents/mine.md']);
  });

  it('is not held back by an edited copy: the update runs and saves it', SLOW, async () => {
    await add(FIRST);
    const keys = await asEarlierRelease();
    await fs.appendFile(path.join(SIDECAR, keys[0]!), '\nmine\n');
    const { result, saved } = await withSaves(() => update(FIRST));
    expect(result.skipped).toEqual([]);
    expect(saved).toEqual([`.claude/.agents-universe/${keys[0]}`]);
  });
});

describe('the move into the .agents/ library', () => {
  const resolved = async (name: string) => new RegistryResolver().resolve(name);

  /** The library files of one Bundle, as `.agents/` holds them. */
  async function libraryOf(name: string): Promise<string[]> {
    const assets = await resolved(name);
    return [...assets.agents.map(file => `agents/${file}`), ...assets.skills.map(skill => `skills/${skill}/SKILL.md`)];
  }

  async function linked(key: string): Promise<boolean> {
    let current = STORE;
    for (const part of key.split('/')) if ((await fs.lstat(current = path.join(current, part))).isSymbolicLink()) return true;
    return false;
  }

  it('writes it for every recorded Bundle and item, as copies, not only for the one named', SLOW, async () => {
    await add(FIRST);
    await add(SECOND);
    await add('generative-ui');
    await move(FIRST);
    expect(await fs.pathExists(SIDECAR)).toBe(false);
    for (const key of [...await libraryOf(FIRST), ...await libraryOf(SECOND), 'rules/GEMINI.md', 'skills/generative-ui/SKILL.md']) {
      expect(await fs.pathExists(path.join(STORE, key)), key).toBe(true);
      expect(await linked(key), key).toBe(false);
    }
    const lock = await record(path.join(STORE, 'agents-universe.json'));
    expect('storeShape' in lock).toBe(false);
    expect(lock.installed.bundles.sort()).toEqual([FIRST, SECOND].sort());
    for (const key of Object.keys(lock.files)) expect(await fs.pathExists(path.join(STORE, key)), key).toBe(true);
  });

  it('links a Bundle that is new, and everything when links are asked for', SLOW, async () => {
    await add(FIRST);
    await move('software-engineering');
    const [own] = await libraryOf(FIRST);
    const added = (await libraryOf('software-engineering')).find(key => key.includes('/test-driven-development/'))!;
    expect(await linked(own!)).toBe(false);
    expect(await linked(added)).toBe(true);
    await fs.remove(WS);
    await add(FIRST);
    await move(FIRST, { symlink: true });
    expect(await linked(own!)).toBe(true);
  });

  it('refuses before the first write when something foreign is in the way of a recorded Bundle', SLOW, async () => {
    await add(FIRST);
    await add(SECOND);
    await asEarlierRelease();
    const other = (await libraryOf(SECOND)).find(key => key.startsWith('skills/'))!;
    await fs.outputFile(path.join(STORE, other), 'theirs\n');
    const before = await filesBelow(WS);
    const text = await fs.readFile(RECORD, 'utf8');
    await expect(move(FIRST, { force: true })).rejects.toThrow(`.agents/${other} is already there and is not ours`);
    expect(await filesBelow(WS)).toEqual(before);
    expect(await fs.readFile(RECORD, 'utf8')).toBe(text);
  });

  it('refuses before the first write when the package no longer has a recorded Bundle', SLOW, async () => {
    await add(FIRST);
    const lock = await record();
    lock.installed.bundles.push('gone-team');
    await fs.writeJson(RECORD, lock, { spaces: 2 });
    const before = await filesBelow(WS);
    await expect(move(FIRST)).rejects.toThrow('gone-team');
    expect(await filesBelow(WS)).toEqual(before);
  });

  it('saves an edited old copy, leaves a file that is not ours, and finishes a move that stopped', SLOW, async () => {
    await add(FIRST);
    await add(SECOND);
    const keys = await asEarlierRelease();
    await fs.appendFile(path.join(SIDECAR, keys[0]!), '\nmine\n');
    await fs.outputFile(path.join(SIDECAR, 'note.md'), 'mine\n');
    // A move that stopped after part of the library was written: the record is still in the old place.
    const [done] = await libraryOf(SECOND);
    await fs.outputFile(path.join(STORE, done!), await shipped(done!));
    const { saved } = await withSaves(() => move(FIRST));
    expect(saved).toEqual([`.claude/.agents-universe/${keys[0]}`]);
    expect(await filesBelow(SIDECAR)).toEqual(['note.md']);
    expect((await record(path.join(STORE, 'agents-universe.json'))).installed.bundles).toHaveLength(2);
  });

  it('plans it in a dry run without writing', SLOW, async () => {
    await add(FIRST);
    await add(SECOND);
    const before = await filesBelow(WS);
    const result = await move(FIRST, { dryRun: true });
    expect(await filesBelow(WS)).toEqual(before);
    const other = (await libraryOf(SECOND)).find(key => key.startsWith('skills/'))!;
    expect(result.planned).toContain(`.agents/${other}`);
  });
});

describe('the doctor on an install that keeps only its record', () => {
  it('counts the files Claude Code uses, notices a missing one, and still knows the MCP servers', SLOW, async () => {
    await add('digital-agency');
    const lock = await record();
    const total = Object.keys(lock.projections ?? {}).length;
    const whole = await DoctorEngine.runDoctor(SIDECAR, undefined, { screen: true });
    expect(whole.overview?.files).toMatchObject({ total, ok: total });
    expect(whole.overview?.mcp[0]?.declared).toBeGreaterThan(0);
    const agent = Object.keys(lock.projections ?? {}).find(file => file.startsWith('.claude/agents/'))!;
    await fs.remove(path.join(WS, agent));
    const broken = await DoctorEngine.runDoctor(SIDECAR, undefined, { screen: true });
    expect(broken.overview?.files).toMatchObject({ total, ok: total - 1 });
    expect(broken.warnings.join('\n')).toContain(agent);
  });
});
