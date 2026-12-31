import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { DoctorEngine } from '../src/core/doctor.js';
import { mcpEntryHash } from '../src/core/antigravity-mcp.js';
import { itemName } from '../src/core/single-items.js';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import type { LockfileManifest } from '../src/core/types.js';

/** ADR 0145: a department and a single item reach Claude Code as a Bundle does, and keep their files until the last owner goes. */

const registry = new RegistryResolver();
const DEPARTMENTS = ['engineering', 'architecture', 'design', 'marketing', 'security', 'research', 'business'];
let root: string;

type Lane = { native?: boolean; force?: boolean };
const stateOf = (where: string): string => path.join(where, '.claude', '.agents-universe');
const add = (name: string, where = root, { native = true, force }: Lane = {}) =>
  new InstallEngine().install(name, { targetDir: stateOf(where), method: 'copy', fanout: ['claude'], claudeNativeLane: native, force });
const remove = (name: string, options: { dryRun?: boolean; force?: boolean } = {}) =>
  new UninstallEngine().uninstall(name, { targetDir: stateOf(root), ...options });
const update = (name: string | '__all__' = '__all__') => new UpdateEngine().update(name, { cwd: root, scope: 'project' });
const lockOf = (where = root): Promise<LockfileManifest> => fs.readJson(path.join(stateOf(where), 'agents-universe.json'));
const writeLock = (lock: LockfileManifest): Promise<void> => fs.writeJson(path.join(stateOf(root), 'agents-universe.json'), lock);
const has = (rel: string): Promise<boolean> => fs.pathExists(path.join(root, rel));
const read = (rel: string, where = root): Promise<string> => fs.readFile(path.join(where, rel), 'utf8');

/** What the doctor finds in the install: without the MCP servers that nobody has set up here, and without the Claude Code of this computer. */
const findings = async (where = root) => (await DoctorEngine.runDoctor(stateOf(where), undefined, { screen: true })).findings!.filter(finding => finding.kind !== 'mcp' && !/^Claude Code (executable|\d|version)/.test(finding.message));

/** Every file Claude Code can see, with the hash of its bytes. */
async function seen(where = root): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const file = path.join(dir, entry.name);
      if (entry.name === '.agents-universe') continue;
      if (entry.isDirectory()) await walk(file);
      else found[path.relative(where, file).split(path.sep).join('/')] = createHash('sha256').update(await fs.readFile(file)).digest('hex');
    }
  };
  await walk(path.join(where, '.claude'));
  return Object.fromEntries(Object.entries(found).sort(([a], [b]) => a.localeCompare(b)));
}

/** The install as an earlier version left it: only the roles and their guard scripts reached Claude Code, and an item had no owner. */
async function asEarlier(name: string): Promise<void> {
  const lock = await lockOf();
  const item = !name.startsWith('domain:');
  for (const [rel, record] of Object.entries(lock.projections ?? {})) {
    if (record.kind !== 'role' && record.kind !== 'hook') {
      await fs.remove(path.join(root, rel));
      delete lock.projections![rel];
      continue;
    }
    if (record.canonical) record.canonical = `.agents/${record.canonical}`;
    if (item) record.owners = [];
  }
  for (const record of Object.values(lock.files)) {
    record.projectedTo = record.projectedTo?.filter(rel => lock.projections![rel]);
    if (!record.projectedTo?.length) delete record.projectedTo;
    if (item) record.owners = [];
  }
  delete lock.installed.items;
  await writeLock(lock);
  for (const dir of ['skills', 'workflows', 'rules']) await fs.remove(path.join(root, '.claude', dir));
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'departments-items-'));
});

afterEach(async () => {
  await fs.remove(root);
});

describe('a name is recorded as the registry writes it', () => {
  it.each(['Git-Guardrails', 'GIT-GUARDRAILS', 'git-guardrails/', 'git-guardrails\\', './git-guardrails', 'Backend-Architect', 'subagent-Backend-Architect', 'Test',
    '../skills/git-guardrails', '../agents/subagent-backend-architect', 'Software-Engineering', '.', '', 'README.md'])('%j is not a name', async typed => {
    await expect(registry.resolve(typed)).rejects.toThrow(/not found in registry/);
    await add('git-guardrails');
    const before = await lockOf();
    await expect(add(typed)).rejects.toThrow(/not found in registry/);
    expect(await lockOf()).toEqual(before);
    await expect(remove(typed)).rejects.toThrow();
    expect(await has('.claude/skills/git-guardrails/SKILL.md')).toBe(true);
  });

  it('the exact and the short names still work', async () => {
    for (const [typed, name] of [['git-guardrails', 'git-guardrails'], ['test', 'workflow-test'], ['backend-architect', 'subagent-backend-architect'],
      ['subagent-backend-architect.md', 'subagent-backend-architect'], ['domain:Design', undefined]] as const) {
      expect(name ? itemName(await registry.resolve(typed)) : (await registry.resolve(typed)).targetBundle, typed).toBe(name ?? 'domain:design');
    }
  });
});

describe('an MCP server that an earlier version wired for a single agent', () => {
  it.each([['item:subagent-backend-architect', 0], ['software-engineering', 1]])('%s: goes with its last owner', async (_, bundles) => {
    if (bundles) await add('software-engineering');
    await add('backend-architect');
    const file = path.join(root, '.agents/mcp_config.json');
    const entry = { command: 'npx', args: ['-y', 'example'] };
    await fs.outputJson(file, { mcpServers: { example: entry, own: { command: 'mine' } } });
    const lock = await lockOf();
    for (const record of [...Object.values(lock.files), ...Object.values(lock.projections!)]) record.owners = record.owners?.filter(owner => !owner.startsWith('item:'));
    delete lock.installed.items;
    if (!bundles) for (const record of Object.values(lock.files)) delete record.bundle;
    lock.antigravityMcp = { file: '.agents/mcp_config.json', createdFile: false, createdKey: false, servers: { example: { entryHash: mcpEntryHash(entry), owners: ['unbundled'] } } };
    await writeLock(lock);
    await remove(bundles ? 'software-engineering' : 'backend-architect');
    expect(Object.keys((await fs.readJson(file)).mcpServers)).toEqual(['own']);
  });
});

describe('an item that the registry no longer has', () => {
  it('is still removed by its name, and the other item stays', async () => {
    await add('git-guardrails');
    await add('handoff');
    const renamed = JSON.parse(JSON.stringify(await lockOf()).replaceAll('git-guardrails', 'gone-skill')) as LockfileManifest;
    await writeLock(renamed);
    for (const dir of [path.join(root, '.claude/skills'), path.join(stateOf(root), 'skills')]) {
      if (await fs.pathExists(path.join(dir, 'git-guardrails'))) await fs.move(path.join(dir, 'git-guardrails'), path.join(dir, 'gone-skill'));
    }
    await remove('gone-skill');
    expect(await has('.claude/skills/gone-skill')).toBe(false);
    expect(await has('.claude/skills/handoff/SKILL.md')).toBe(true);
    expect((await lockOf()).installed.items).toEqual(['handoff']);
  });
});

describe('an add-on Bundle keeps what it takes from its parent Bundle', () => {
  const ADDON = 'devops-engineering';
  it.each([
    ['item after', [ADDON, 'backend-api-design'], 'backend-api-design'],
    ['item before', ['backend-api-design', ADDON], 'backend-api-design'],
    ['department after', [ADDON, 'domain:engineering'], 'domain:engineering'],
    ['department before', ['domain:engineering', ADDON], 'domain:engineering'],
  ])('%s: removing it leaves the add-on whole', async (_, names, gone) => {
    const alone = path.join(root, 'alone');
    await add(ADDON, alone);
    for (const name of names) await add(name);
    await remove(gone);
    const left = await seen();
    for (const [file, hash] of Object.entries(await seen(alone))) expect(left[file], file).toBe(hash);
    expect(Object.keys((await lockOf()).files)).toEqual(expect.arrayContaining(Object.keys((await lockOf(alone)).files)));
    await remove(ADDON);
    expect(await seen()).toEqual({});
  }, 240_000);

  it('an old single item beside it does not turn its files into items', async () => {
    await add(ADDON);
    const before = await seen();
    await add('generative-media-prompting');
    const lock = await lockOf();
    for (const [key, record] of Object.entries(lock.files)) if (key.startsWith('skills/generative-media-prompting/')) { record.owners = []; delete record.bundle; }
    delete lock.installed.items;
    await writeLock(lock);
    await update();
    expect((await lockOf()).installed.items).toEqual(['generative-media-prompting']);
    await remove('generative-media-prompting');
    expect(await seen()).toEqual(before);
    await remove(ADDON);
    expect(await seen()).toEqual({});
  }, 240_000);
});

describe('a department', () => {
  it.each(DEPARTMENTS.flatMap(name => [[name, true], [name, false]] as const))('%s has the files of its Bundles one by one (native: %s)', async (name, native) => {
    const single = path.join(root, 'single');
    const whole = path.join(root, 'whole');
    for (const bundle of await registry.getBundlesByDomain(name)) await add(bundle.name, single, { native });
    await add(`domain:${name}`, whole, { native });
    expect(await seen(whole)).toEqual(await seen(single));
    expect(Object.keys((await lockOf(whole)).files).sort()).toEqual(Object.keys((await lockOf(single)).files).sort());
  }, 240_000);

  it('leaves out a Bundle that is under construction, and says so', async () => {
    // The real registry has no such Bundle that people see: the template, made visible, stands for one.
    const fixture = path.join(root, 'registry');
    await fs.copy(registry.getRegistryDir(), fixture);
    const manifest = await fs.readJson(path.join(fixture, 'bundles.json'));
    delete manifest.bundles['mock-organization-under-construction'].internal;
    await fs.writeJson(path.join(fixture, 'bundles.json'), manifest);
    const visible = new RegistryResolver(fixture);
    const resolved = await visible.resolve('domain:organization');
    expect(resolved.leftOut).toEqual(['mock-organization-under-construction']);
    expect(resolved.agents).not.toContain('orchestrator-universal.md');
    expect((await visible.resolve('domain:design')).leftOut).toBeUndefined();
  });

  it('shares files with a Bundle until the last of the two goes', async () => {
    await add('product-design');
    const bundle = await seen();
    await add('domain:design');
    const whole = await seen();
    await remove('product-design');
    expect(await seen()).toEqual(whole);
    await add('product-design');
    await remove('domain:design');
    expect(await seen()).toEqual(bundle);
    await remove('product-design');
    expect(await seen()).toEqual({});
  }, 120_000);
});

describe('a single item', () => {
  it.each([
    ['git-guardrails', 'software-engineering', '.claude/skills/git-guardrails/SKILL.md'],
    ['test', 'software-engineering', '.claude/workflows/workflow-test.js', '.claude/skills/workflow-test/SKILL.md'],
    ['subagent-backend-architect', 'software-engineering', '.claude/agents/backend-architect.md'],
    ['orchestrator-design', 'product-design', '.claude/agents/orchestrator-design.md'],
    ['subagent-motion-designer', 'marketing-media-production', '.claude/agents/agency-motion-designer.md', '.claude/agents/motion-designer.md'],
  ])('%s has the form it has in %s', async (item, bundle, file, translated = file) => {
    for (const native of [true, false]) {
      const alone = path.join(root, `alone-${native}`);
      const inside = path.join(root, `inside-${native}`);
      await add(item, alone, { native });
      await add(bundle, inside, { native });
      const own = await seen(alone);
      const all = await seen(inside);
      expect(Object.keys(own)).toContain(native ? file : translated);
      expect(Object.keys(all)).toContain(native ? file : translated);
      for (const [rel, hash] of Object.entries(own)) expect(all[rel], rel).toBe(hash);
      expect(await findings(alone)).toEqual([]);
    }
  }, 120_000);

  it('is recorded by its plain name, with an owner of its own', async () => {
    await add('git-guardrails');
    await add('test');
    const lock = await lockOf();
    expect(lock.installed.items).toEqual(['git-guardrails', 'workflow-test']);
    expect(lock.installed.bundles).toEqual([]);
    expect(lock.files['skills/git-guardrails/SKILL.md'].owners).toEqual(['item:git-guardrails']);
    expect(lock.projections!['.claude/skills/git-guardrails/SKILL.md'].owners).toEqual(['item:git-guardrails']);
  });

  it.each([['the item first', ['git-guardrails', 'product-design']], ['the Bundle first', ['product-design', 'git-guardrails']]])('stays until the last owner goes: %s', async (_, order) => {
    for (const name of order) await add(name);
    const both = await seen();
    await remove('git-guardrails');
    expect(await seen()).toEqual(both);
    expect((await lockOf()).installed.items ?? []).toEqual([]);

    await add('git-guardrails');
    await remove('product-design');
    expect(Object.keys(await seen()).every(file => file.startsWith('.claude/skills/git-guardrails/'))).toBe(true);
    const lock = await lockOf();
    expect(lock.installed).toMatchObject({ bundles: [], items: ['git-guardrails'], skills: ['git-guardrails'], agents: [] });
    expect(await findings()).toEqual([]);

    await remove('git-guardrails');
    expect(await seen()).toEqual({});
    expect(await fs.pathExists(stateOf(root))).toBe(false);
  }, 120_000);

  it('is not taken out of a Bundle, also in a dry run', async () => {
    await add('product-design');
    const before = await seen();
    const lock = await lockOf();
    for (const dryRun of [true, false]) await expect(remove('git-guardrails', { dryRun })).rejects.toMatchObject({ name: 'HeldByBundleError', bundles: ['product-design'] });
    expect(await seen()).toEqual(before);
    expect(await lockOf()).toEqual(lock);
  });

  it('takes the guard scripts along only with the last role that needs them', async () => {
    await add('subagent-backend-architect');
    await add('subagent-frontend-architect');
    const hooks = Object.keys(await seen()).filter(file => file.startsWith('.claude/hooks/'));
    expect(hooks.length).toBeGreaterThan(0);
    await remove('subagent-backend-architect');
    for (const hook of hooks) expect(await has(hook), hook).toBe(true);
    await remove('subagent-frontend-architect');
    expect(await seen()).toEqual({});
  });

  it('refuses a folder of the user, and saves an edited file before --force replaces it', async () => {
    await fs.outputFile(path.join(root, '.claude/skills/git-guardrails/SKILL.md'), 'mine');
    await expect(add('git-guardrails')).rejects.toThrow('is not managed by agents-universe');
    expect(await read('.claude/skills/git-guardrails/SKILL.md')).toBe('mine');
    await add('git-guardrails', root, { force: true });
    expect(await read('.claude/skills/git-guardrails/SKILL.md')).toContain('managed-by: agents-universe');
    const saved = path.join(root, '.agents-universe-backup');
    const texts: string[] = [];
    for (const entry of await fs.readdir(saved, { recursive: true }) as string[]) {
      const file = path.join(saved, entry);
      if ((await fs.stat(file)).isFile()) texts.push(await fs.readFile(file, 'utf8'));
    }
    expect(texts).toContain('mine');
  });
});

describe('an install that an earlier version left incomplete', () => {
  it.each(['domain:design', 'git-guardrails', 'test', 'subagent-backend-architect'])('%s: the doctor names the fault, and a plain update repairs it', async name => {
    await add(name);
    const whole = await seen();
    await asEarlier(name);
    const role = name === 'subagent-backend-architect';
    const found = (await findings()).filter(finding => finding.kind === 'unwritten');
    const shown = name === 'test' ? 'workflow-test' : name;
    expect(found.map(({ item, fix }) => ({ item, fix }))).toEqual(role ? [] : [{ item: shown, fix: 'agents update' }]);

    await update();
    expect(await seen()).toEqual(whole);
    const lock = await lockOf();
    if (!name.startsWith('domain:')) expect(lock.installed.items).toEqual([shown]);
    expect(await findings()).toEqual([]);
  }, 120_000);

  it.each(['git-guardrails', 'test', 'subagent-backend-architect'])('%s can be removed before any update', async name => {
    await add(name);
    await asEarlier(name);
    await remove(name);
    expect(await seen()).toEqual({});
  });

  it('gives each old item its own owner, and keeps the others', async () => {
    await add('git-guardrails');
    await add('handoff');
    await asEarlier('handoff');
    await remove('handoff');
    const lock = await lockOf();
    expect(lock.installed.items).toEqual(['git-guardrails']);
    expect(Object.keys(lock.files).every(file => file.startsWith('skills/git-guardrails/'))).toBe(true);
  });

  it('writes the two Marketing roles under the name that the Bundles use, and takes the old ones out', async () => {
    await add('domain:marketing');
    const whole = await seen();
    const lock = await lockOf();
    const old = '.claude/agents/motion-designer.md';
    const text = await read('.claude/agents/agency-motion-designer.md');
    await fs.writeFile(path.join(root, old), text);
    lock.projections![old] = { ...lock.projections!['.claude/agents/agency-motion-designer.md'], canonical: '.agents/agents/subagent-motion-designer.md' };
    lock.files['agents/subagent-motion-designer.md'].projectedTo = [old];
    await writeLock(lock);
    await update();
    expect(await seen()).toEqual(whole);
    expect(await findings()).toEqual([]);
  }, 120_000);

  it('names no fault for a file that was written and that the user took out', async () => {
    await add('git-guardrails');
    await fs.remove(path.join(root, '.claude/skills/git-guardrails'));
    expect((await findings()).filter(finding => finding.kind === 'unwritten')).toEqual([]);
  });

  it('takes files without a record as its own when the text is ours', async () => {
    await add('git-guardrails');
    const whole = await seen();
    await fs.remove(stateOf(root));
    await add('git-guardrails');
    expect(await seen()).toEqual(whole);
    await fs.remove(stateOf(root));
    await add('product-design');
    await update();
    expect((await lockOf()).projections!['.claude/skills/git-guardrails/LICENSE'].owners).toEqual(['product-design']);
  }, 120_000);
});

describe('names of single items', () => {
  const canonical = async (name: string) => { const { agents, skills } = await registry.resolve(name); return [...agents, ...skills]; };

  it('finds an agent by its short name, and an exact name first', async () => {
    expect(await canonical('backend-architect')).toEqual(['subagent-backend-architect.md']);
    expect(await canonical('subagent-backend-architect')).toEqual(['subagent-backend-architect.md']);
    // An agent and a Bundle: the Bundle has the exact name.
    expect((await registry.resolve('deep-research')).targetBundle).toBe('deep-research');
    expect(await canonical('subagent-deep-research')).toEqual(['subagent-deep-research.md']);
  });

  it('is an error that names both when a short name fits two items', async () => {
    const dir = path.join(root, 'registry');
    await fs.outputJson(path.join(dir, 'bundles.json'), { version: '1.0.0', bundles: {} });
    await fs.outputFile(path.join(dir, 'agents/subagent-release.md'), '---\nname: release\n---\n');
    await fs.outputFile(path.join(dir, 'skills/workflow-release/SKILL.md'), '---\nname: workflow-release\n---\n');
    const own = new RegistryResolver(dir);
    await expect(own.resolve('release')).rejects.toThrow('"release" fits two items: subagent-release and workflow-release. Use one of these names.');
    expect((await own.resolve('workflow-release')).skills).toEqual(['workflow-release']);
  });

  it('no agent and Skill of the registry share a full name, so an owner names one item', async () => {
    const { agents, skills } = await registry.find('');
    const names = new Set(agents.map(file => file.replace(/\.md$/, '')));
    expect(skills.filter(skill => names.has(skill))).toEqual([]);
  });

  it('an old workflow that shares its short name with a Bundle is recorded apart from it', async () => {
    await add('workflow-research');
    const lock = await lockOf();
    expect(lock.installed).toMatchObject({ bundles: [], items: ['workflow-research'] });
    await expect(remove('research')).rejects.toThrow('No installed assets found');
    expect(await lockOf()).toEqual(lock);
  });
});
