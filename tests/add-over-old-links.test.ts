/**
 * With the method `symlink` an install links into the registry of the program that made it. A program at another path must be able to
 * add over those links, and must leave a link that the user made alone without --force. Each registry is a small one in a temporary folder.
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorEngine } from '../src/core/doctor.js';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { UpdateEngine } from '../src/core/updater.js';
import type { LockfileManifest } from '../src/core/types.js';
import { isolateHome } from './helpers/isolated-home.js';

isolateHome();

const SKILL = 'skills/shared-skill';
const AGENT = 'agents/shared-agent.md';
/** The native role of this agent has another file name: `agents/helper.md`. */
const PREFIXED = 'agents/subagent-helper.md';
const LINKED = [SKILL, AGENT, 'rules/shared-rule.md'];
const REFUSED = /is a link that is not managed by agents-universe.*--force.*from a menu or `agents init`, run `agents add <name> --force` with the same -t.*Nothing was changed/s;

let tmp: string;
let ws: string;
let store: string;

async function registry(name: string, version = '1.0.0'): Promise<string> {
  const dir = path.join(tmp, name);
  const bundle = (id: string, agents: string[], skills: string[]) => ({
    name: id, domain: 'engineering', tier: 'domain', description: id, version,
    agents, skills, workflows: [], rules: ['shared-rule.md'],
  });
  await fs.outputJson(path.join(dir, 'bundles.json'), {
    version: 1,
    bundles: {
      first: bundle('first', ['shared-agent.md', 'subagent-helper.md'], ['shared-skill']),
      second: bundle('second', ['shared-agent.md', 'subagent-helper.md'], ['shared-skill']),
      'no-skills': bundle('no-skills', ['shared-agent.md'], []),
    },
  });
  await fs.outputFile(path.join(dir, AGENT), `---\nname: shared-agent\ndescription: shared\n---\n${name}\n`);
  await fs.outputFile(path.join(dir, PREFIXED), `---\nname: helper\ndescription: helper\n---\n${name}\n`);
  await fs.outputFile(path.join(dir, 'hosts', 'antigravity', 'agents', 'helper.md'), `---\nname: helper\ndescription: helper\n---\n${name}\n`);
  await fs.outputFile(path.join(dir, SKILL, 'SKILL.md'), `---\nname: shared-skill\ndescription: shared\n---\n${name}\n`);
  await fs.outputFile(path.join(dir, SKILL, 'references', 'more.md'), `${name}\n`);
  await fs.outputFile(path.join(dir, 'rules', 'shared-rule.md'), `${name}\n`);
  await fs.outputFile(path.join(dir, 'rules', 'GEMINI.md'), `${name}\n`);
  // The native Antigravity package replaces this agent and this rule in the store.
  await fs.outputFile(path.join(dir, 'hosts', 'antigravity', 'agents', 'shared-agent.md'), `---\nname: shared-agent\ndescription: shared\n---\n${name}\n`);
  await fs.outputFile(path.join(dir, 'hosts', 'antigravity', 'rules', 'shared-rule.md'), `---\ntrigger: always_on\n---\n${name}\n`);
  await fs.copy(path.resolve('registry', 'hosts', 'antigravity', 'mcp'), path.join(dir, 'hosts', 'antigravity', 'mcp'));
  return dir;
}

const add = (from: string, bundle: string, extra: Record<string, unknown> = {}) =>
  new InstallEngine(new RegistryResolver(from)).install(bundle, { targetDir: store, method: 'symlink', ...extra });

const at = (rel: string, dir = store): string => path.join(dir, ...rel.split('/'));
const lock = (dir = store): Promise<LockfileManifest> => fs.readJson(path.join(dir, 'agents-universe.json'));

async function expectLinkTo(from: string, rel: string, dir = store): Promise<void> {
  expect((await fs.lstat(at(rel, dir))).isSymbolicLink(), rel).toBe(true);
  expect(await fs.realpath(at(rel, dir)), rel).toBe(await fs.realpath(at(rel, from)));
}

/** Every file with its text and every link with its target. */
async function snapshot(dir = tmp): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const child = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) found[child] = `-> ${await fs.readlink(child)}`;
    else if (entry.isDirectory()) Object.assign(found, { [child]: '/' }, await snapshot(child));
    else found[child] = await fs.readFile(child, 'utf8');
  }
  return found;
}

beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-old-links-')));
  ws = path.join(tmp, 'proj');
  store = path.join(ws, '.agents');
  await fs.ensureDir(ws);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(tmp);
});

describe('add over the links of another registry', () => {
  it.each<[string, boolean]>([['that is still there', false], ['that was deleted', true]])('replaces our links to a registry %s', async (_case, deleted) => {
    const a = await registry('a');
    const b = await registry('b');
    await add(a, 'first');
    const old = await snapshot(a);
    if (deleted) await fs.remove(a);

    await add(b, 'second');

    for (const rel of LINKED) await expectLinkTo(b, rel);
    if (!deleted) expect(await snapshot(a)).toEqual(old);
    const files = (await lock()).files;
    for (const key of [`${SKILL}/SKILL.md`, `${SKILL}/references/more.md`, AGENT, 'rules/shared-rule.md']) {
      expect(files[key]?.method, key).toBe('symlink');
    }
    expect((await lock()).installed.bundles).toEqual(['first', 'second']);
    expect((await DoctorEngine.runDoctor(store)).issues.filter(issue => /missing|gone|cannot be read/i.test(issue))).toEqual([]);
  });

  it('keeps a single-file item a link: it does not turn into a copy', async () => {
    await add(await registry('a'), 'first');
    const b = await registry('b');
    await add(b, 'no-skills');
    await expectLinkTo(b, AGENT);
    expect((await lock()).files[AGENT]?.method).toBe('symlink');
  });

  it('does so in the folder of another harness too', async () => {
    const dir = path.join(ws, '.cursor');
    await add(await registry('a'), 'first', { targetDir: dir, hosts: ['cursor'] });
    const b = await registry('b');
    await add(b, 'second', { targetDir: dir, hosts: ['cursor'] });
    await expectLinkTo(b, SKILL, dir);
    await expectLinkTo(b, AGENT, dir);
  });

  it('does so when the store is reached through a link', async () => {
    await fs.ensureDir(path.join(ws, 'kept'));
    await fs.symlink(path.join(ws, 'kept'), store, 'junction');
    await add(await registry('a'), 'first');
    const b = await registry('b');
    await add(b, 'second');
    await expectLinkTo(b, SKILL);
  });

  it('is followed by an update that works', async () => {
    await add(await registry('a'), 'first');
    await add(await registry('b'), 'second');
    const c = await registry('c', '2.0.0');
    await new UpdateEngine(new RegistryResolver(c)).update('__all__', { targetDir: store, scope: 'project', hosts: ['agents'], cwd: ws });
    for (const rel of LINKED) await expectLinkTo(c, rel);
  });

  it('replaces a link to the other registry also when both hold the same file on disk, as pnpm keeps it', async () => {
    const a = await registry('a');
    const b = await registry('b');
    await fs.remove(at(AGENT, b));
    await fs.link(at(AGENT, a), at(AGENT, b));
    await add(a, 'first');

    await add(b, 'second');

    await expectLinkTo(b, AGENT);
  });

  it('keeps a healthy link where the system refuses links, and records it as one', async () => {
    const a = await registry('a');
    await add(a, 'first');
    vi.spyOn(fs, 'ensureSymlink').mockRejectedValue(Object.assign(new Error('EPERM'), { code: 'EPERM' }));

    await add(a, 'second');

    for (const rel of LINKED) await expectLinkTo(a, rel);
    expect((await lock()).files[AGENT]?.method).toBe('symlink');
  });

  it('removes our dangling link where a native file replaces it, so that the lane can be turned off again', async () => {
    const a = await registry('a');
    await add(a, 'first');
    await fs.remove(a);
    const b = await registry('b');

    await add(b, 'second', { nativeLane: true });
    await expect(fs.lstat(at(PREFIXED))).rejects.toThrow();

    await add(b, 'second', { nativeLane: false });
    await expectLinkTo(b, PREFIXED);
  });

  it('copies in place of our link where the system refuses links, and leaves the old registry', async () => {
    const a = await registry('a');
    await add(a, 'first');
    const old = await snapshot(a);
    const b = await registry('b');
    vi.spyOn(fs, 'ensureSymlink').mockRejectedValue(Object.assign(new Error('EPERM'), { code: 'EPERM' }));

    await add(b, 'second');

    for (const rel of LINKED) expect((await fs.lstat(at(rel))).isSymbolicLink(), rel).toBe(false);
    expect(await fs.readFile(at(`${SKILL}/SKILL.md`), 'utf8')).toContain('\nb\n');
    expect(await fs.readFile(at(AGENT), 'utf8')).toContain('\nb\n');
    expect(await snapshot(a)).toEqual(old);
    expect((await lock()).files[AGENT]?.method).toBe('copy');
  });

  it('replaces a link that stands where the record says we put a copy (ADR 0140, point 5)', async () => {
    const a = await registry('a');
    await add(a, 'first', { method: 'copy' });
    await fs.remove(at(SKILL));
    await fs.symlink(at(SKILL, a), at(SKILL), 'junction');
    const b = await registry('b');
    await add(b, 'second');
    await expectLinkTo(b, SKILL);
  });
});

describe('add over a link that we have no record of', () => {
  async function theirs(rel: string, dangling = false): Promise<string> {
    const there = path.join(tmp, 'theirs', path.basename(rel));
    const folder = rel === SKILL;
    if (!dangling) await fs.outputFile(folder ? path.join(there, 'SKILL.md') : there, 'mine\n');
    await fs.ensureDir(path.dirname(at(rel)));
    await fs.symlink(there, at(rel), folder ? 'junction' : 'file');
    return there;
  }

  it.each<[string, string, boolean]>([
    ['a Skill folder', SKILL, false], ['an agent file', AGENT, false], ['a Skill folder that leads nowhere', SKILL, true],
  ])('is refused at %s before anything is written, in a dry run too', async (_case, rel, dangling) => {
    const a = await registry('a');
    await theirs(rel, dangling);
    const before = await snapshot();
    for (const extra of [{}, { dryRun: true }]) {
      const error = await add(a, 'first', extra).then(() => '', (e: Error) => e.message);
      expect(error).toMatch(REFUSED);
      expect(error).toContain(`.agents/${rel}`);
      expect(await snapshot()).toEqual(before);
    }
  });

  it.each([SKILL, AGENT])('is replaced with --force at %s, and what it leads to stays', async rel => {
    const a = await registry('a');
    await theirs(rel);
    const before = await snapshot(path.join(tmp, 'theirs'));
    await add(a, 'first', { force: true });
    await expectLinkTo(a, rel);
    expect(await snapshot(path.join(tmp, 'theirs'))).toEqual(before);
  });

  it('is accepted when it already leads where we would link', async () => {
    const a = await registry('a');
    await add(a, 'first');
    await fs.remove(path.join(store, 'agents-universe.json'));
    await add(a, 'first');
    for (const rel of LINKED) await expectLinkTo(a, rel);
    expect((await lock()).files[AGENT]?.method).toBe('symlink');
  });

  it('is left alone at the rule that the native lane does not write, on the first add and after', async () => {
    const a = await registry('a');
    const rule = 'rules/GEMINI.md';
    const there = await theirs(rule);
    await add(a, 'first', { nativeLane: true });
    await add(a, 'second');
    expect(await fs.readlink(at(rule))).toBe(there);
    expect(await fs.readFile(there, 'utf8')).toBe('mine\n');
  });

  it('does not stop an update, which replaces it as before', async () => {
    const a = await registry('a');
    await add(a, 'first');
    await fs.remove(at(SKILL));
    await theirs(SKILL);
    await fs.outputJson(path.join(store, 'agents-universe.json'), await lock().then(found => {
      for (const key of Object.keys(found.files)) if (key.startsWith(`${SKILL}/`)) delete found.files[key];
      return found;
    }));
    const before = await snapshot(path.join(tmp, 'theirs'));
    const c = await registry('c', '2.0.0');
    await new UpdateEngine(new RegistryResolver(c)).update('__all__', { targetDir: store, scope: 'project', hosts: ['agents'], cwd: ws });
    await expectLinkTo(c, SKILL);
    expect(await snapshot(path.join(tmp, 'theirs'))).toEqual(before);
  });
});
