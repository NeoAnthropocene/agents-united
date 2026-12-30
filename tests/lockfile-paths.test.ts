/**
 * A lockfile is a file of the project, so anyone who can write the project can write one. What must hold: no command writes or deletes
 * outside the workspace because a lockfile says so, a lockfile that cannot be used leaves everything as it was, and nothing the user
 * made is removed without proof that it is ours. Every test works in its own temporary folder; "outside" is a second folder in it.
 */
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InstallEngine } from '../src/core/installer.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import { DoctorEngine } from '../src/core/doctor.js';
import { InventoryScanner } from '../src/core/inventory.js';
import { removeEmptyProjectionDirs } from '../src/core/recorded-removal.js';
import { assertStaysInside } from '../src/core/preflight.js';
import { HOST_REGISTRY } from '../src/core/hosts.js';
import type { LockfileManifest } from '../src/core/types.js';

const BUNDLE = 'software-engineering';
const ITEM = 'code-refactoring';
const REFUSED = /Nothing was changed/;
const THEIRS = 'mine\n';
/** Named after the item, so that an item removal reaches it too. */
const OUTSIDE = `${ITEM}-victim.txt`;
const sha = (text: string | Buffer): string => `sha256:${crypto.createHash('sha256').update(text).digest('hex')}`;

let tmp: string;
let ws: string;
let out: string;
let store: string;
let victim: string;

const inWs = (rel: string): string => path.join(ws, ...rel.split('/'));
const lockPath = (dir = store): string => path.join(dir, 'agents-universe.json');
const readLock = (dir = store): Promise<LockfileManifest> => fs.readJson(lockPath(dir));

async function change(edit: (lock: any) => void, dir = store): Promise<void> {
  const lock = await readLock(dir);
  edit(lock);
  await fs.writeJson(lockPath(dir), lock, { spaces: 2 });
}

/** Every file and link below the temporary folder; a link is noted and not followed. */
async function snapshot(): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      const name = path.relative(tmp, file).split(path.sep).join('/');
      if (entry.isSymbolicLink()) files[name] = '-> link';
      else if (entry.isDirectory()) await walk(file);
      else files[name] = sha(await fs.readFile(file));
    }
  };
  await walk(tmp);
  return files;
}

const install = (extra: Record<string, unknown> = {}): Promise<unknown> =>
  new InstallEngine().install(BUNDLE, { targetDir: store, method: 'copy', fanout: ['claude'], ...extra });
const remove = (identifier = BUNDLE, extra: Record<string, unknown> = {}): Promise<unknown> =>
  new UninstallEngine().uninstall(identifier, { targetDir: store, ...extra });
const update = (extra: Record<string, unknown> = {}): Promise<unknown> =>
  new UpdateEngine().update('__all__', { targetDir: store, scope: 'project', hosts: ['agents'], cwd: ws, ...extra });

beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-lockfile-paths-')));
  ws = path.join(tmp, 'proj');
  out = path.join(tmp, 'outside');
  store = path.join(ws, '.agents');
  victim = path.join(out, OUTSIDE);
  await fs.outputFile(victim, THEIRS);
  await fs.ensureDir(ws);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(tmp);
});

/** A record that would be taken for the user's unchanged file: the hash is the victim's own. */
const record = (): Record<string, unknown> => ({ hash: sha(THEIRS), method: 'copy', bundle: BUNDLE, owners: [BUNDLE], installedAt: 'x' });
const projection = (): Record<string, unknown> => ({ host: 'claude', kind: 'role', owners: [BUNDLE], hash: sha(THEIRS), installedAt: 'x', managedMarker: false });

/** The ways an entry can point out of the workspace; `up` is the way from the folder the entry is read from to the temporary folder. */
const BAD: Array<[string, (up: string) => string]> = [
  ['a path that climbs out', up => `${up}outside/${OUTSIDE}`],
  ['a path with backslashes', up => `${up}outside/${OUTSIDE}`.replace(/\//g, '\\')],
  ['an absolute path', () => victim],
  ['a drive letter', () => `C:${OUTSIDE}`],
  ['a sibling with the same prefix', up => `${up}proj-other/${OUTSIDE}`],
];

const PLACES: Array<[string, (lock: any, bad: (up: string) => string) => void]> = [
  ['a file key', (lock, bad) => { lock.files[bad('../../')] = record(); }],
  ['a projection key', (lock, bad) => { lock.projections = { ...lock.projections, [bad('../')]: projection() }; }],
  ['a projectedTo entry', (lock, bad) => { lock.files['agents/gone.md'] = { ...record(), projectedTo: [bad('../')] }; }],
];

const COMMANDS: Array<[string, () => Promise<unknown>]> = [
  ['remove', () => remove()],
  ['remove of one item', () => remove(ITEM)],
  ['remove of a retired bundle', async () => {
    await change(lock => {
      lock.installed.bundles = ['retired-bundle'];
      for (const entry of [...Object.values<any>(lock.files), ...Object.values<any>(lock.projections ?? {})]) {
        entry.owners = ['retired-bundle'];
        entry.bundle = 'retired-bundle';
      }
    });
    return remove('retired-bundle');
  }],
  ['remove --force', () => remove(BUNDLE, { force: true })],
  ['remove dry run', () => remove(BUNDLE, { dryRun: true })],
  ['add', () => install()],
  ['add dry run', () => install({ dryRun: true })],
  ['update', () => update()],
  ['update --force', () => update({ force: true })],
  ['update dry run', () => update({ dryRun: true })],
  ['the session guard choice', () => new InstallEngine().applySessionGuardChoice(store, 'project', false)],
];

describe.each(COMMANDS)('%s with a lockfile that names a path outside', (_name, run) => {
  it.each(PLACES)('through %s changes nothing', async (_place, plant) => {
    await install();
    await fs.outputFile(path.join(tmp, 'proj-other', OUTSIDE), THEIRS);
    for (const [, bad] of BAD) {
      const before = await readLock();
      await change(lock => plant(lock, bad));
      const state = await snapshot();
      await expect(run()).rejects.toThrow(REFUSED);
      expect(await snapshot()).toEqual(_name === 'remove of a retired bundle' ? { ...state, 'proj/.agents/agents-universe.json': sha(await fs.readFile(lockPath())) } : state);
      if (_name === 'remove of a retired bundle') expect((await readLock()).installed.bundles).toEqual(['retired-bundle']);
      await expect(fs.readFile(victim, 'utf8')).resolves.toBe(THEIRS);
      await fs.writeJson(lockPath(), before, { spaces: 2 });
    }
  });
});

describe('the other entries that reach a path', () => {
  it.each<[string, (lock: any) => void]>([
    ['the Antigravity hooks file', lock => { lock.antigravityHooks = { file: '../outside/victim.txt', entryHash: 'x', createdFile: true }; }],
    ['another Antigravity hooks file inside', lock => { lock.antigravityHooks = { file: 'package.json', entryHash: 'x', createdFile: true }; }],
    ['the Antigravity MCP file', lock => { lock.antigravityMcp = { file: '../outside/victim.txt', servers: {}, createdFile: true }; }],
    ['the permission preset file', lock => { lock.permissionPreset = { tier: 'verify', file: victim, entries: [], createdFile: true }; }],
    ['the session guard file', lock => { lock.sessionGuard = { file: '../outside/.claude/settings.json', handlerHash: 'x', createdFile: true }; }],
    ['an installed skill name', lock => { lock.installed.skills.push('../../../outside'); }],
    ['an installed agent name', lock => { lock.installed.agents.push('..\\..\\outside\\victim.md'); }],
    ['an installed bundle name', lock => { lock.installed.bundles.push('../outside'); }],
    ['a canonical entry', lock => { lock.projections['.claude/agents/gone.md'] = { ...projection(), canonical: '../outside/victim.txt' }; }],
  ])('%s is refused by remove, add and update', async (_case, plant) => {
    await install();
    await change(plant);
    const state = await snapshot();
    for (const run of [() => remove(BUNDLE, { force: true }), () => install(), () => update()]) {
      await expect(run()).rejects.toThrow(REFUSED);
      expect(await snapshot()).toEqual(state);
    }
  });
});

describe('two installs of one workspace, the second with a bad entry', () => {
  async function two(): Promise<void> {
    vi.spyOn(process, 'cwd').mockReturnValue(ws);
    await new InstallEngine().install(BUNDLE, { targetDir: store, method: 'copy' });
    await new InstallEngine().install(BUNDLE, { targetDir: inWs('.claude'), hosts: ['claude'], method: 'copy' });
    await change(lock => { lock.files['../../outside/victim.txt'] = record(); }, inWs('.claude'));
  }

  it('remove changes neither', async () => {
    await two();
    const state = await snapshot();
    await expect(new UninstallEngine().uninstall(BUNDLE, { hosts: ['agents', 'claude'] })).rejects.toThrow(REFUSED);
    expect(await snapshot()).toEqual(state);
  });

  it('update changes neither', async () => {
    await two();
    const state = await snapshot();
    await expect(new UpdateEngine().update('__all__', { scope: 'project', cwd: ws })).rejects.toThrow(REFUSED);
    expect(await snapshot()).toEqual(state);
  });
});

describe('a recorded item that is not a plain file of ours', () => {
  it.each<[string, Record<string, unknown>]>([['', {}], [' with --force', { force: true }]])('a folder is never removed%s', async (_case, options) => {
    await install();
    await fs.outputFile(inWs('.agents/kept/mine.txt'), THEIRS);
    for (const [key, plant] of [
      ['kept', (lock: any) => { lock.files.kept = record(); }],
      ['.agents/kept', (lock: any) => { lock.projections['.agents/kept'] = projection(); }],
      ['symlink', (lock: any) => { lock.files.kept = { ...record(), method: 'symlink' }; }],
    ] as const) {
      const before = await readLock();
      await change(plant);
      await expect(remove(BUNDLE, options), key).rejects.toThrow(/by hand/);
      await expect(fs.readFile(inWs('.agents/kept/mine.txt'), 'utf8')).resolves.toBe(THEIRS);
      await fs.writeJson(lockPath(), before, { spaces: 2 });
    }
  });

  it('a file recorded as a link that is the user\'s own file is kept without --force', async () => {
    await install();
    await fs.outputFile(inWs('.agents/kept/mine.txt'), 'something else\n');
    await change(lock => { lock.files['kept/mine.txt'] = { ...record(), method: 'symlink' }; });
    await expect(remove()).rejects.toThrow('kept/mine.txt');
    await expect(fs.pathExists(inWs('.agents/kept/mine.txt'))).resolves.toBe(true);
    await remove(BUNDLE, { force: true });
    await expect(fs.pathExists(inWs('.agents/kept/mine.txt'))).resolves.toBe(false);
  });

  describe.each<[string, () => Promise<unknown>]>([['remove', () => remove(BUNDLE, { followLinks: true })], ['remove --force', () => remove(BUNDLE, { force: true, followLinks: true })]])('%s --follow-links behind a link that leads outside', (_name, run) => {
    it.each<[string, (lock: any) => void]>([
      ['a file record', lock => { lock.files[`linked/${OUTSIDE}`] = { ...record(), hash: sha('other') }; }],
      ['a file record saying symlink', lock => { lock.files[`linked/${OUTSIDE}`] = { ...record(), hash: sha('other'), method: 'symlink' }; }],
      ['a projection', lock => { lock.projections[`.agents/linked/${OUTSIDE}`] = { ...projection(), hash: sha('other') }; }],
    ])('keeps a foreign file named by %s', async (_case, plant) => {
      await install();
      await fs.symlink(out, inWs('.agents/linked'), 'junction');
      await change(plant);
      await expect(run()).rejects.toThrow(/linked/);
      await expect(fs.readFile(victim, 'utf8')).resolves.toBe(THEIRS);
    });
  });

  it('unlinks a linked skill folder and leaves what it leads to, whatever the record says', async () => {
    await install();
    const source = path.join(tmp, 'source');
    await fs.outputFile(path.join(source, 'SKILL.md'), THEIRS);
    await fs.symlink(source, inWs('.agents/skills/linked-skill'), 'junction');
    await change(lock => { lock.files['skills/linked-skill/SKILL.md'] = { ...record(), hash: sha('an earlier text'), method: 'symlink' }; });
    await remove();
    await expect(fs.pathExists(inWs('.agents/skills/linked-skill'))).resolves.toBe(false);
    await expect(fs.readFile(path.join(source, 'SKILL.md'), 'utf8')).resolves.toBe(THEIRS);
  });

  it('only unlinks a file that is a link', async context => {
    await install();
    await fs.ensureDir(inWs('.agents/kept'));
    // Windows refuses a file link to an account without the right to make one.
    const made = await fs.symlink(victim, inWs('.agents/kept/link.txt'), 'file').then(() => true, () => false);
    if (!made) return context.skip();
    await change(lock => { lock.files['kept/link.txt'] = { ...record(), method: 'symlink' }; });
    await remove();
    await expect(fs.lstat(inWs('.agents/kept/link.txt')).then(() => true, () => false)).resolves.toBe(false);
    await expect(fs.readFile(victim, 'utf8')).resolves.toBe(THEIRS);
  });

  it('removes our unmodified files through a linked host folder, with --follow-links', async () => {
    const elsewhere = path.join(tmp, 'elsewhere');
    await fs.ensureDir(elsewhere);
    await fs.symlink(elsewhere, inWs('.claude'), 'junction');
    await install({ followLinks: true });
    const roles = await fs.readdir(path.join(elsewhere, 'agents'));
    expect(roles.length).toBeGreaterThan(0);
    await remove(BUNDLE, { followLinks: true });
    await expect(fs.pathExists(path.join(elsewhere, 'agents', roles[0]!))).resolves.toBe(false);
  });
});

describe('a superseded projection on add and update', () => {
  const OLD = '.claude/agents/old-role.md';
  const plant = (rel: string, hash: string) => (lock: any): void => {
    lock.projections[rel] = { host: 'claude', kind: 'role', owners: [BUNDLE], hash, installedAt: 'x', managedMarker: true };
  };

  it.each<[string, () => Promise<any>]>([['add', () => install()], ['update', () => update()]])('%s keeps an edited one, drops its record and warns', async (_name, run) => {
    await install();
    await fs.outputFile(inWs(OLD), 'edited by me\n');
    await change(plant(OLD, sha('as installed\n')));
    const result = await run();
    await expect(fs.readFile(inWs(OLD), 'utf8')).resolves.toBe('edited by me\n');
    expect((await readLock()).projections?.[OLD]).toBeUndefined();
    expect(result.projections.find((p: any) => p.path === OLD)?.warnings.join(' ')).toMatch(/left in place/);
  });

  it('removes an unmodified one', async () => {
    await install();
    await fs.outputFile(inWs(OLD), 'as installed\n');
    await change(plant(OLD, sha('as installed\n')));
    await install();
    await expect(fs.pathExists(inWs(OLD))).resolves.toBe(false);
  });

  it.each<[string, () => Promise<any>]>([['add', () => install({ followLinks: true })], ['update', () => update({ followLinks: true })]])('%s --follow-links keeps a folder and a foreign file behind a link', async (_name, run) => {
    await install();
    await fs.outputFile(inWs('.claude/kept/mine.txt'), THEIRS);
    await fs.symlink(out, inWs('.claude/linked'), 'junction');
    await change(lock => { plant('.claude/kept', sha(THEIRS))(lock); plant(`.claude/linked/${OUTSIDE}`, sha('other'))(lock); });
    await run();
    await expect(fs.readFile(inWs('.claude/kept/mine.txt'), 'utf8')).resolves.toBe(THEIRS);
    await expect(fs.readFile(victim, 'utf8')).resolves.toBe(THEIRS);
  });
});

describe('the folders a removal empties', () => {
  it('are pruned below the root only, not in a sibling that shares its first letters', async () => {
    const sibling = path.join(tmp, 'proj-other', 'empty');
    await fs.ensureDir(sibling);
    await fs.ensureDir(inWs('a/b'));
    await removeEmptyProjectionDirs(ws, '../proj-other/empty/gone.md');
    await removeEmptyProjectionDirs(ws, 'a/b/gone.md');
    await expect(fs.pathExists(sibling)).resolves.toBe(true);
    await expect(fs.pathExists(inWs('a'))).resolves.toBe(false);
    await expect(fs.pathExists(ws)).resolves.toBe(true);
  });
});

describe('the commands that only read', () => {
  it('doctor names the entry and reads nothing outside', async () => {
    await install();
    await change(lock => { lock.projections['../outside/victim.txt'] = { ...projection(), managedMarker: true }; lock.files['agents/x.md'] = null; });
    const read = vi.spyOn(fs, 'readFile');
    const report = await DoctorEngine.runDoctor(store);
    expect(report.issues.join('\n')).toMatch(/cannot be used.*remove.*update/s);
    expect(read.mock.calls.map(call => String(call[0])).filter(file => file.includes('victim'))).toEqual([]);
  });

  it('the inventory does not fail', async () => {
    await install();
    await change(lock => { lock.files['../outside/victim.txt'] = null; });
    await expect(new InventoryScanner().scan({ targetDir: store, scope: 'project', cwd: ws })).resolves.toBeDefined();
  });
});

/** A file link to `target`; false where the OS refuses it (Windows, for an account without the right to make one). */
const fileLink = (target: string, link: string): Promise<boolean> => fs.symlink(target, link, 'file').then(() => true, () => false);
const isOwnFile = async (file: string): Promise<boolean> => (await fs.lstat(file)).isFile();
/** What the outside folder holds, to see that nothing was written or added there. */
const outsideNow = async (): Promise<Record<string, string>> => Object.fromEntries(Object.entries(await snapshot()).filter(([name]) => name.startsWith('outside/')));

describe.each<[string, () => Promise<unknown>]>([['add', () => install()], ['update', () => update()]])('%s with a link where one of our files belongs', (_name, run) => {
  const ROLE = '.claude/agents/backend-architect.md';

  async function skillName(): Promise<string> {
    return (await fs.readdir(inWs('.claude/skills'))).find(name => fs.existsSync(inWs(`.claude/skills/${name}/SKILL.md`)))!;
  }

  /** Moves the file outside, changed below its marker, and links to it from where it was. */
  async function movedOut(rel: string): Promise<boolean> {
    const there = path.join(out, path.basename(rel));
    await fs.outputFile(there, `${await fs.readFile(inWs(rel), 'utf8')}\ntheirs\n`);
    await fs.remove(inWs(rel));
    return fileLink(there, inWs(rel));
  }

  it('at an agent file writes our file in its place', async context => {
    await install();
    if (!await movedOut(ROLE)) return context.skip();
    const before = await outsideNow();
    await run();
    expect(await outsideNow()).toEqual(before);
    expect(await isOwnFile(inWs(ROLE))).toBe(true);
  });

  it('that leads nowhere creates nothing outside', async context => {
    await install();
    await fs.remove(inWs(ROLE));
    if (!await fileLink(path.join(out, 'new.md'), inWs(ROLE))) return context.skip();
    const before = await outsideNow();
    await run();
    expect(await outsideNow()).toEqual(before);
    expect(await isOwnFile(inWs(ROLE))).toBe(true);
  });

  it.each([false, true])("at a Skill's folder writes our folder in its place (leads nowhere: %s)", async dangling => {
    await install();
    const name = await skillName();
    const folder = inWs(`.claude/skills/${name}`);
    const there = path.join(out, 'skill');
    if (!dangling) {
      await fs.copy(folder, there);
      await fs.appendFile(path.join(there, 'SKILL.md'), '\ntheirs\n');
    }
    await fs.remove(folder);
    await fs.symlink(there, folder, 'junction');
    const before = await outsideNow();
    await run();
    expect(await outsideNow()).toEqual(before);
    expect((await fs.lstat(folder)).isDirectory()).toBe(true);
    expect(await isOwnFile(path.join(folder, 'SKILL.md'))).toBe(true);
  });

  it.each(['.claude/skills', '.agents/skills'])("at a folder inside a Skill of %s puts our folder in its place", async kind => {
    await install();
    const folders = (await fs.readdir(inWs(kind))).flatMap(name => fs.readdirSync(inWs(`${kind}/${name}`), { withFileTypes: true })
      .filter(entry => entry.isDirectory()).map(entry => `${kind}/${name}/${entry.name}`));
    expect(folders.length).toBeGreaterThan(0);
    const inner = inWs(folders[0]!);
    await fs.outputFile(path.join(out, 'inner', 'theirs.md'), THEIRS);
    await fs.remove(inner);
    await fs.symlink(path.join(out, 'inner'), inner, 'junction');
    const before = await outsideNow();
    await expect(run()).resolves.toBeDefined();
    expect(await outsideNow()).toEqual(before);
    expect((await fs.lstat(inner)).isDirectory()).toBe(true);
  });

  it.for([false, true])('at the guard script writes our script in its place (leads nowhere: %s)', async (dangling, context) => {
    await install({ sessionGuard: 'project', nativeLane: true });
    for (const script of ['agents-universe-session-guard.js', 'agents-universe-session-team-guard.js']) {
      const rel = `.claude/hooks/${script}`;
      const there = path.join(out, script);
      await fs.remove(inWs(rel));
      if (!dangling) {
        await fs.outputFile(there, 'an earlier script\n');
        if (script === 'agents-universe-session-guard.js') await change(lock => { lock.sessionGuard.scriptHash = sha('an earlier script\n'); });
      }
      if (!await fileLink(there, inWs(rel))) return context.skip();
    }
    const before = await outsideNow();
    await run();
    expect(await outsideNow()).toEqual(before);
    expect(await isOwnFile(inWs('.claude/hooks/agents-universe-session-guard.js'))).toBe(true);
    // A team script that holds another text is left alone, as a file edited by hand is.
    if (dangling) expect(await isOwnFile(inWs('.claude/hooks/agents-universe-session-team-guard.js'))).toBe(true);
  });

  it('at the lockfile writes our lockfile in its place', async context => {
    await install();
    const there = path.join(out, 'other.json');
    await fs.move(lockPath(), there);
    if (!await fileLink(there, lockPath())) return context.skip();
    const before = await outsideNow();
    await run();
    expect(await outsideNow()).toEqual(before);
    expect(await isOwnFile(lockPath())).toBe(true);
  });
});

describe('a link to a file that is not ours, without --force', () => {
  it('is refused as before, and nothing changes', async context => {
    const role = '.claude/agents/backend-architect.md';
    await fs.outputFile(path.join(out, 'theirs.md'), THEIRS);
    await fs.ensureDir(path.dirname(inWs(role)));
    if (!await fileLink(path.join(out, 'theirs.md'), inWs(role))) return context.skip();
    await expect(install()).rejects.toThrow('is not managed by agents-universe');
    await expect(fs.readFile(path.join(out, 'theirs.md'), 'utf8')).resolves.toBe(THEIRS);
    expect((await fs.lstat(inWs(role))).isSymbolicLink()).toBe(true);
  });
});

describe('the record of a workflow that was turned into a Skill', () => {
  const OLD = '---\ndescription: deploy\n---\nSteps.\n';
  const NEW = 'skills/workflow-deploy/SKILL.md';

  async function legacy(recorded: string): Promise<void> {
    await install({ fanout: [] });
    await fs.outputFile(inWs('.agents/workflows/deploy.md'), OLD);
    await change(lock => { lock.files['workflows/deploy.md'] = { ...record(), hash: sha(recorded), method: 'symlink' }; });
    await new InstallEngine().migrateLegacyWorkspaceWorkflows(store);
  }

  it('says what was written, so a removal needs no --force', async () => {
    await legacy(OLD);
    const entry = (await readLock()).files[NEW]!;
    expect(entry.method).toBe('copy');
    expect(entry.hash).toBe(sha(await fs.readFile(inWs(`.agents/${NEW}`))));
    await remove();
    await expect(fs.pathExists(inWs(`.agents/${NEW}`))).resolves.toBe(false);
  });

  it('stays protected when the old file was edited', async () => {
    await legacy('as it was installed\n');
    await expect(remove()).rejects.toThrow(NEW);
    await expect(fs.pathExists(inWs(`.agents/${NEW}`))).resolves.toBe(true);
  });

  it('is not written through a link that leads nowhere', async context => {
    await install({ fanout: [] });
    await fs.outputFile(inWs('.agents/workflows/deploy.md'), OLD);
    await fs.ensureDir(inWs('.agents/skills/workflow-deploy'));
    if (!await fileLink(path.join(out, 'new.md'), inWs(`.agents/${NEW}`))) return context.skip();
    const before = await outsideNow();
    await new InstallEngine().migrateLegacyWorkspaceWorkflows(store);
    expect(await outsideNow()).toEqual(before);
    expect(await isOwnFile(inWs(`.agents/${NEW}`))).toBe(true);
  });
});

/** Moves a folder of the workspace outside and links to it from where it was; an absent one starts empty. */
async function linkOutside(rel: string): Promise<string> {
  const there = path.join(out, 'moved');
  if (await fs.pathExists(inWs(rel))) await fs.move(inWs(rel), there);
  else await fs.ensureDir(there);
  await fs.ensureDir(path.dirname(inWs(rel)));
  await fs.symlink(there, inWs(rel), 'junction');
  return there;
}

const CHANGING: Array<[string, (extra?: Record<string, unknown>) => Promise<unknown>]> = [
  ['add', extra => install(extra)],
  ['add dry run', extra => install({ dryRun: true, ...extra })],
  ['update', extra => update(extra)],
  ['remove', extra => remove(BUNDLE, extra)],
  ['remove dry run', extra => remove(BUNDLE, { dryRun: true, ...extra })],
  ['the session guard choice', extra => new InstallEngine().applySessionGuardChoice(store, 'project', 'project', extra)],
];
const FOLDERS = ['.agents', '.agents/workflows', '.agents/skills', '.claude/agents', '.claude', '.claude/hooks'];

describe.each(CHANGING)('%s in a project scope', (_name, run) => {
  it.each(FOLDERS)('stops before any change when %s is a link that leads outside', async folder => {
    await install({ sessionGuard: 'project' });
    const there = await linkOutside(folder);
    const state = await snapshot();
    const error = await run().then(() => '', (reason: Error) => reason.message);
    expect(error).toContain(`${folder} is a link`);
    expect(error).toContain(there);
    expect(error).toContain('--follow-links');
    // A menu has no flag, so the message also names a command that takes it.
    expect(error).toContain('agents add <name> --follow-links');
    expect(await snapshot()).toEqual(state);
  });

  it.each(FOLDERS)('goes through %s with --follow-links', async folder => {
    await install({ sessionGuard: 'project' });
    await linkOutside(folder);
    await expect(run({ followLinks: true })).resolves.toBeDefined();
  });

  it('stops when such a link leads nowhere', async () => {
    await install();
    await fs.remove(inWs('.claude/agents'));
    await fs.symlink(path.join(out, 'gone'), inWs('.claude/agents'), 'junction');
    const state = await snapshot();
    await expect(run()).rejects.toThrow('--follow-links');
    expect(await snapshot()).toEqual(state);
  });

  it.each<[string, (lock: any) => void]>([
    ['a file record with the right hash', lock => { lock.files[`linked/${OUTSIDE}`] = record(); }],
    ['a projection with the right hash', lock => { lock.projections[`.agents/linked/${OUTSIDE}`] = projection(); }],
  ])('stops at a folder link of any name that %s uses', async (_case, plant) => {
    await install();
    await fs.symlink(out, inWs('.agents/linked'), 'junction');
    await change(plant);
    const state = await snapshot();
    await expect(run()).rejects.toThrow('.agents/linked is a link');
    expect(await snapshot()).toEqual(state);
  });

  it('stops at a planted list of moves that goes through a link', async () => {
    await install();
    await fs.outputFile(path.join(out, 'agents-united.txt'), THEIRS);
    await fs.symlink(out, inWs('.claude/linked'), 'junction');
    await change(lock => { lock.carryOver = { moves: [{ from: '.claude/linked/agents-united.txt', to: '.claude/linked/agents-universe.txt', was: sha(THEIRS), is: sha(THEIRS) }] }; });
    const state = await snapshot();
    await expect(run()).rejects.toThrow('.claude/linked is a link');
    expect(await snapshot()).toEqual(state);
  });

  it('stops at a linked settings file that holds a recorded preset', async context => {
    await install({ permissionPreset: 'verify' });
    const settings = inWs('.claude/settings.local.json');
    const there = path.join(out, 'settings.local.json');
    await fs.move(settings, there);
    if (!await fileLink(there, settings)) return context.skip();
    const state = await snapshot();
    await expect(run()).rejects.toThrow('.claude/settings.local.json is a link');
    expect(await snapshot()).toEqual(state);
    await expect(run({ followLinks: true })).resolves.toBeDefined();
  });

  it('needs no flag for a link that stays inside the workspace', async () => {
    await install();
    await fs.move(inWs('.claude/agents'), inWs('shared/agents'));
    await fs.symlink(inWs('shared/agents'), inWs('.claude/agents'), 'junction');
    await expect(run()).resolves.toBeDefined();
  });
});

it('a workspace that is itself reached through a link needs no flag', async () => {
  const link = path.join(tmp, 'ws-link');
  await fs.symlink(ws, link, 'junction');
  const targetDir = path.join(link, '.agents');
  await install({ targetDir });
  await install({ targetDir });
  await remove(BUNDLE, { targetDir });
  await expect(fs.pathExists(inWs('.claude/agents/backend-architect.md'))).resolves.toBe(false);
});

it('the global scope follows linked host folders as before', async () => {
  vi.spyOn(os, 'homedir').mockReturnValue(ws);
  await install({ scope: 'global' });
  const there = await linkOutside('.claude/agents');
  await install({ scope: 'global' });
  await remove(BUNDLE, { scope: 'global' });
  await expect(fs.pathExists(path.join(there, 'backend-architect.md'))).resolves.toBe(false);
});

it('init takes --follow-links, and stops without it', async () => {
  const home = path.join(tmp, 'home');
  await fs.ensureDir(home);
  await fs.ensureDir(store);
  const there = await linkOutside('.agents/skills');
  const init = (...more: string[]) => spawnSync(process.execPath, [path.resolve('dist/cli.js'), 'init', '-t', 'agents', '--allow-tba-hosts', '--copy', ...more], {
    cwd: ws, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, CI: 'true' }, timeout: 60_000,
  });
  const state = await snapshot();
  const refused = init();
  expect(refused.status, refused.stdout + refused.stderr).toBe(1);
  expect(refused.stdout).toContain('--follow-links');
  expect(await snapshot()).toEqual(state);
  const followed = init('--follow-links');
  expect(followed.status, followed.stdout + followed.stderr).toBe(0);
  expect((await fs.readdir(there)).length).toBeGreaterThan(0);
});

const inside = (): { root: string; follow: boolean } => ({ root: ws, follow: false });

describe('the sidecar that moves into the store', () => {
  async function sidecar(): Promise<void> {
    await fs.outputJson(inWs('.claude/.agents-universe/agents-universe.json'), { files: {} });
    await fs.outputFile(inWs('.claude/.agents-universe/agents/a.md'), 'from the sidecar\n');
    await fs.outputFile(inWs('.claude/.agents-universe/skills/s/SKILL.md'), 'from the sidecar\n');
  }
  const move = (): Promise<void> => (InstallEngine as any).upgradeSidecarToStore(store, inside());

  it.each(['agents/a.md', 'skills/s/SKILL.md'])('never overwrites %s that is not ours, and moves nothing', async rel => {
    await sidecar();
    await fs.outputFile(inWs(`.agents/${rel}`), THEIRS);
    const state = await snapshot();
    await expect(move()).rejects.toThrow(rel);
    expect(await snapshot()).toEqual(state);
  });

  it('keeps what else is in the store', async () => {
    await sidecar();
    await fs.outputFile(inWs('.agents/agents/mine.md'), THEIRS);
    await move();
    await expect(fs.readFile(inWs('.agents/agents/mine.md'), 'utf8')).resolves.toBe(THEIRS);
    await expect(fs.readFile(inWs('.agents/agents/a.md'), 'utf8')).resolves.toBe('from the sidecar\n');
    await expect(fs.pathExists(inWs('.claude/.agents-universe'))).resolves.toBe(false);
  });
});

describe('the workflow migration and what it may delete', () => {
  const migrate = (): Promise<number> => new InstallEngine().migrateLegacyWorkspaceWorkflows(store);
  const OLD = '.agents/workflows/deploy.md';

  it('keeps an edited old file and its record when the Skill is already there', async () => {
    await install({ fanout: [] });
    await fs.outputFile(inWs(OLD), 'edited\n');
    await fs.outputFile(inWs('.agents/skills/workflow-deploy/SKILL.md'), 'the Skill\n');
    await change(lock => { lock.files['workflows/deploy.md'] = { ...record(), hash: sha('as installed\n') }; });
    await migrate();
    await expect(fs.readFile(inWs(OLD), 'utf8')).resolves.toBe('edited\n');
    expect((await readLock()).files['workflows/deploy.md']).toBeDefined();
  });

  it('removes an unedited old file when the Skill is already there', async () => {
    await install({ fanout: [] });
    await fs.outputFile(inWs(OLD), 'as installed\n');
    await fs.outputFile(inWs('.agents/skills/workflow-deploy/SKILL.md'), 'the Skill\n');
    await change(lock => { lock.files['workflows/deploy.md'] = { ...record(), hash: sha('as installed\n') }; });
    await migrate();
    await expect(fs.pathExists(inWs(OLD))).resolves.toBe(false);
  });

  it('leaves a folder named like a workflow with its content', async () => {
    await install({ fanout: [] });
    await fs.outputFile(inWs(`${OLD}/mine.txt`), THEIRS);
    await migrate();
    await expect(fs.readFile(inWs(`${OLD}/mine.txt`), 'utf8')).resolves.toBe(THEIRS);
  });
});

describe('a Skill folder a native workflow replaces', () => {
  const drop = async (lock: any, force = false): Promise<void> =>
    (new InstallEngine() as any).dropShadowedSkills(store, lock, new Set(['x']), force, [], inside());
  const lockOf = (method: string): any => ({ installed: { skills: ['x'] }, files: { 'skills/x/SKILL.md': { hash: sha('ours\n'), method } } });

  it.each<[string, string, string, string]>([
    ['a file that is not recorded', 'copy', 'ours\n', 'mine.md'],
    ['an edited file recorded as a link', 'symlink', 'edited\n', ''],
  ])('stays with %s, and goes with --force', async (_case, method, content, extra) => {
    await fs.outputFile(inWs('.agents/skills/x/SKILL.md'), content);
    if (extra) await fs.outputFile(inWs(`.agents/skills/x/${extra}`), THEIRS);
    await drop(lockOf(method));
    await expect(fs.pathExists(inWs('.agents/skills/x/SKILL.md'))).resolves.toBe(true);
    await drop(lockOf(method), true);
    await expect(fs.pathExists(inWs('.agents/skills/x'))).resolves.toBe(false);
  });
});

describe('a session guard record that names another account\'s settings file', () => {
  const foreign = (): string => path.join(out, '.claude', 'settings.json');
  async function moved(): Promise<void> {
    await install({ sessionGuard: 'project' });
    await fs.outputFile(foreign(), '{}\n');
    await change(lock => { lock.sessionGuard.file = foreign(); });
  }

  it('is refused, and the refusal names the way out', async () => {
    await moved();
    await expect(remove()).rejects.toThrow(/--no-session-guard/);
    await expect(install()).rejects.toThrow(/--session-guard/);
  });

  it.each<[string, () => Promise<any>]>([
    ['add --session-guard local', () => install({ sessionGuard: 'local' })],
    ['add --no-session-guard', () => install({ sessionGuard: false })],
    ['update --session-guard local', () => update({ sessionGuard: 'local' })],
    ['update --no-session-guard', () => update({ sessionGuard: false })],
  ])('%s replaces the record, says so and leaves the other file', async (name, run) => {
    await moved();
    const result = await run();
    const said = [...(result.sessionGuardNotes ?? []), ...result.projections.flatMap((p: any) => p.warnings ?? [])].join('\n');
    expect(said).toContain(foreign());
    expect(said).toMatch(/not touched/);
    await expect(fs.readFile(foreign(), 'utf8')).resolves.toBe('{}\n');
    const guard = (await readLock()).sessionGuard;
    expect(guard).toEqual(name.includes('--no-') ? { off: true } : expect.objectContaining({ file: '.claude/settings.local.json' }));
  });
});

describe('--force of the user and the force of an update', () => {
  const OLD = '.claude/agents/old-role.md';
  async function superseded(): Promise<void> {
    await install();
    await fs.outputFile(inWs(OLD), 'edited by me\n');
    await change(lock => { lock.projections[OLD] = { host: 'claude', kind: 'role', owners: [BUNDLE], hash: sha('as installed\n'), installedAt: 'x', managedMarker: true }; });
  }

  it.each<[string, () => Promise<unknown>]>([['add --force', () => install({ force: true })], ['update --force', () => update({ force: true })]])('%s removes an edited superseded file', async (_name, run) => {
    await superseded();
    await run();
    await expect(fs.pathExists(inWs(OLD))).resolves.toBe(false);
  });
});

/** A second outside folder, linked at `rel`. */
async function linkTo(rel: string, name: string): Promise<string> {
  const there = path.join(out, name);
  await fs.ensureDir(there);
  await fs.ensureDir(path.dirname(inWs(rel)));
  await fs.symlink(there, inWs(rel), 'junction');
  return there;
}

describe('a link deeper in the store than the folders a host uses, with a sidecar to move', () => {
  async function sidecar(hash?: string): Promise<void> {
    await fs.outputJson(inWs('.claude/.agents-universe/agents-universe.json'), {
      version: '1.0.0', scope: 'project', installed: { bundles: [], skills: [], agents: [], rules: [], workflows: [] },
      files: hash ? { 'x/file.txt': { ...record(), hash } } : {},
    });
    await fs.outputFile(inWs('.claude/.agents-universe/x/file.txt'), 'from the sidecar\n');
    await fs.ensureDir(store);
  }

  it.each<[string, () => Promise<unknown>]>([['add', () => install()], ['add dry run', () => install({ dryRun: true })]])('%s stops before anything is changed', async (_name, run) => {
    await sidecar();
    await linkTo('.agents/x', 'deep');
    const state = await snapshot();
    await expect(run()).rejects.toThrow('.agents/x is a link');
    expect(await snapshot()).toEqual(state);
  });

  it('the move itself checks every source and target', async () => {
    await sidecar();
    await linkTo('.agents/x', 'deep');
    const state = await snapshot();
    await expect((InstallEngine as any).upgradeSidecarToStore(store, inside())).rejects.toThrow('.agents/x is a link');
    expect(await snapshot()).toEqual(state);
  });

  it('a recorded hash is no proof for overwriting behind a link, also when links are followed', async () => {
    await sidecar(sha(THEIRS));
    const there = await linkTo('.agents/x', 'deep');
    await fs.outputFile(path.join(there, 'file.txt'), THEIRS);
    const state = await snapshot();
    await expect((InstallEngine as any).upgradeSidecarToStore(store, { root: ws, follow: true })).rejects.toThrow('x/file.txt');
    expect(await snapshot()).toEqual(state);
  });
});

it('the refusal names every link that leads outside, each with where it leads', async () => {
  await install();
  await fs.remove(inWs('.claude/agents'));
  const first = await linkTo('.claude/agents', 'one');
  const second = await linkTo('.agents/linked', 'two');
  await change(lock => { lock.files[`linked/${OUTSIDE}`] = record(); });
  const error = await remove().then(() => '', (reason: Error) => reason.message);
  for (const part of ['.claude/agents is a link', first, '.agents/linked is a link', second]) expect(error).toContain(part);
});

it('every subfolder the host registry names is looked at', async () => {
  const named = Object.values(HOST_REGISTRY).filter(host => host.projectDir !== '.')
    .flatMap(host => Object.entries(host).filter(([key, value]) => key.endsWith('Subdir') && value !== undefined).map(([, value]) => `${host.projectDir}/${value}`));
  expect(named).toContain('.opencode/agent');
  for (const rel of named) {
    await fs.remove(ws);
    await fs.ensureDir(ws);
    await linkTo(rel, 'hosted');
    await expect(assertStaysInside([[store, 'project']], {}), rel).rejects.toThrow(`${rel} is a link`);
  }
});

describe('an update and a Skill folder the user added to', () => {
  const FOLDER = `.agents/skills/${ITEM}`;
  const KEY = `skills/${ITEM}/SKILL.md`;
  const EXTRAS = ['__pycache__/x.pyc', 'notes.md'];
  const shipped = (): Promise<string> => fs.readFile(path.resolve('registry', 'skills', ITEM, 'SKILL.md'), 'utf8');
  const text = (rel: string): Promise<string> => fs.readFile(inWs(`${FOLDER}/${rel}`), 'utf8');
  const addExtras = async (): Promise<void> => {
    for (const rel of EXTRAS) await fs.outputFile(inWs(`${FOLDER}/${rel}`), THEIRS);
  };
  /** As an earlier version left it, unedited: an older SKILL.md and a file that today's version no longer has. */
  async function earlier(): Promise<void> {
    await fs.outputFile(inWs(`${FOLDER}/SKILL.md`), 'the earlier text\n');
    await fs.outputFile(inWs(`${FOLDER}/old.md`), 'retired\n');
    await change(lock => {
      lock.files[KEY].hash = sha('the earlier text\n');
      lock.files[`skills/${ITEM}/old.md`] = { ...lock.files[KEY], hash: sha('retired\n') };
    });
  }
  const said = (result: any): string => [...result.skipped.map((s: any) => s.reason), ...result.projections.flatMap((p: any) => p.warnings ?? [])].join('\n');
  const left = async (): Promise<string[]> => (await fs.readdir(inWs(FOLDER), { recursive: true, withFileTypes: true }))
    .filter(entry => !entry.isDirectory()).map(entry => path.relative(inWs(FOLDER), path.join(entry.parentPath, entry.name)).split(path.sep).join('/')).sort();

  it.each<[string, boolean]>([['in the workspace', false], ['behind a followed link', true]])('brings the new version %s and leaves the extra files alone', async (_case, linked) => {
    await install();
    if (linked) await linkOutside('.agents/skills');
    await earlier();
    await addExtras();
    const result: any = await update({ followLinks: linked });
    await expect(text('SKILL.md')).resolves.toBe(await shipped());
    for (const rel of EXTRAS) await expect(text(rel)).resolves.toBe(THEIRS);
    await expect(fs.pathExists(inWs(`${FOLDER}/old.md`))).resolves.toBe(false);
    expect(said(result)).not.toMatch(/User modifications/);
    expect(Object.keys((await readLock()).files).filter(key => key.startsWith(`skills/${ITEM}/`))).toEqual([KEY]);
    await remove(BUNDLE, { followLinks: linked });
    await expect(left()).resolves.toEqual(EXTRAS);
  });

  it('makes a copy where a link is wanted and extra files keep the folder, and records it as one', async () => {
    await install({ method: 'symlink' });
    await fs.unlink(inWs(FOLDER));
    await fs.copy(path.resolve('registry', 'skills', ITEM), inWs(FOLDER));
    await addExtras();
    await update();
    expect((await fs.lstat(inWs(FOLDER))).isSymbolicLink()).toBe(false);
    for (const rel of EXTRAS) await expect(text(rel)).resolves.toBe(THEIRS);
    expect((await readLock()).files[KEY]!.method).toBe('copy');
  });

  it('keeps the folder when a recorded file was edited', async () => {
    await install();
    await earlier();
    await fs.outputFile(inWs(`${FOLDER}/old.md`), THEIRS);
    const result = await update();
    await expect(text('old.md')).resolves.toBe(THEIRS);
    await expect(text('SKILL.md')).resolves.toBe('the earlier text\n');
    expect(said(result)).toMatch(/User modifications/);
  });

  it('keeps the folder when a file of the user\'s stands where the new version brings its own', async () => {
    await install();
    await earlier();
    await change(lock => { delete lock.files[KEY]; });
    const result = await update();
    await expect(text('SKILL.md')).resolves.toBe('the earlier text\n');
    await expect(text('old.md')).resolves.toBe('retired\n');
    expect(said(result)).toMatch(/User modifications detected in skills/);
  });

  it('replaces the whole folder with --force', async () => {
    await install();
    await earlier();
    await addExtras();
    await update({ force: true });
    await expect(left()).resolves.toEqual(['SKILL.md']);
  });
});

describe('a link at our item, when links are followed', () => {
  const REL = '.claude/skills/mine/SKILL.md';

  it.each<[string, Record<string, unknown>]>([['', {}], [' with --force', { force: true }]])('is only unlinked by a removal%s', async (_case, extra) => {
    await install();
    const there = await linkTo('.claude/skills/mine', 'skill');
    await fs.outputFile(path.join(there, 'SKILL.md'), 'edited\n');
    await change(lock => { lock.projections[REL] = projection(); });
    await remove(BUNDLE, { followLinks: true, ...extra });
    await expect(fs.readFile(path.join(there, 'SKILL.md'), 'utf8')).resolves.toBe('edited\n');
    await expect(fs.lstat(inWs('.claude/skills/mine')).catch(() => null)).resolves.toBeNull();
  });

  it('keeps the target even when its content is what was installed', async () => {
    await install();
    const there = await linkTo('.claude/skills/mine', 'skill');
    await fs.outputFile(path.join(there, 'SKILL.md'), THEIRS);
    await change(lock => { lock.projections[REL] = projection(); });
    await remove(BUNDLE, { followLinks: true });
    await expect(fs.readFile(path.join(there, 'SKILL.md'), 'utf8')).resolves.toBe(THEIRS);
  });
});

it.each<[string, (lock: any) => void]>([
  ['a file', lock => { lock.files.kept = record(); }],
  ['a projection', lock => { lock.projections['.agents/kept'] = projection(); }],
])('a removal that has to refuse %s changes nothing', async (_case, plant) => {
  await install();
  await fs.outputFile(inWs('.agents/kept/mine.txt'), THEIRS);
  await change(plant);
  const state = await snapshot();
  await expect(remove()).rejects.toThrow(/by hand/);
  expect(await snapshot()).toEqual(state);
});

it('remove takes out of the permission list only entries of the recorded tier', async () => {
  await install({ permissionPreset: 'verify' });
  const file = inWs('.claude/settings.local.json');
  const settings = await fs.readJson(file);
  settings.permissions.allow.push('Bash(my-own *)');
  await fs.writeJson(file, settings);
  await change(lock => { lock.permissionPreset.entries.push('Bash(my-own *)'); lock.permissionPreset.createdFile = true; });
  await remove();
  expect((await fs.readJson(file)).permissions.allow).toEqual(['Bash(my-own *)']);
});

describe('a foreign guard record in the global scope', () => {
  async function moved(): Promise<void> {
    vi.spyOn(os, 'homedir').mockReturnValue(ws);
    await install({ scope: 'global', sessionGuard: 'user' });
    await change(lock => { lock.sessionGuard.file = path.join(out, '.claude', 'settings.json'); });
  }

  it('is refused with a command that names --global', async () => {
    await moved();
    await expect(remove(BUNDLE, { scope: 'global' })).rejects.toThrow('--global');
  });

  it('is not said to be replaced when it was not', async () => {
    await moved();
    const result: any = await install({ scope: 'global', sessionGuard: 'project' });
    expect((await readLock()).sessionGuard).toEqual(expect.objectContaining({ file: path.join(out, '.claude', 'settings.json') }));
    expect(result.projections.flatMap((p: any) => p.warnings ?? []).join('\n')).not.toMatch(/was replaced/);
  });
});
