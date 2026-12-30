/**
 * A retired harness (`RETIRED_HOSTS`): no engine writes a file of its, an update leaves its copies and records as they are, and a
 * removal takes them out from the lockfile records alone.
 */
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DoctorEngine } from '../src/core/doctor.js';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import type { LockfileManifest } from '../src/core/types.js';
import { CLINE_BUNDLE, clineInstall, type ClineKind } from './helpers/cline-install.js';
import { emptyInstall, paths, tree, type Install } from './helpers/former-name.js';

const ROOT = path.join(os.tmpdir(), `agents-universe-retired-host-${process.pid}`);
const KINDS: ClineKind[] = ['only', 'translated', 'mixed'];
const savedHome = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };

beforeEach(async () => fs.remove(ROOT));
afterEach(async () => {
  Object.assign(process.env, savedHome);
  await fs.remove(ROOT);
});

const storeOf = (install: Install): string => path.join(install.base, '.agents');
const lockOf = (install: Install): Promise<LockfileManifest> => fs.readJson(path.join(storeOf(install), 'agents-universe.json'));
const clineFiles = async (install: Install): Promise<Map<string, string>> =>
  new Map([
    ...[...await tree(path.join(install.base, '.cline'))],
    ...[...await tree(path.join(storeOf(install), 'plugins'))].map(([file, text]): [string, string] => [`plugins/${file}`, text]),
  ]);
const clineRecords = async (install: Install): Promise<object> => {
  const lock = await lockOf(install);
  return {
    fanout: lock.fanout?.includes('cline'),
    native: lock.nativeLanes?.cline,
    projections: Object.fromEntries(Object.entries(lock.projections ?? {}).filter(([, record]) => record.host === 'cline')),
  };
};
const directories = async (dir: string): Promise<string[]> => {
  const out: string[] = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    out.push(entry.name, ...(await directories(path.join(dir, entry.name))).map(sub => `${entry.name}/${sub}`));
  }
  return out;
};
const update = (install: Install, more: object = {}) =>
  new UpdateEngine().update('__all__', { targetDir: storeOf(install), scope: 'project', ...more });

describe('a direct engine call that asks for a retired harness', () => {
  it.each([
    ['as a copy target', { hosts: ['agents'], fanout: ['cline', 'claude'] }],
    ['as an install folder', { hosts: ['agents', 'cline'], fanout: ['claude'] }],
  ] as const)('writes and records nothing of its %s', async (_name, asked) => {
    const install = await emptyInstall(ROOT, 'claude');
    await new InstallEngine(new RegistryResolver()).install(CLINE_BUNDLE, {
      scope: 'project', method: 'copy', hosts: [...asked.hosts], fanout: [...asked.fanout], nativeLane: true, implicitStore: true,
      allowMissingPrereqs: true, targetDir: path.join(install.ws, '.agents'),
    });
    expect(await fs.pathExists(path.join(install.ws, '.cline'))).toBe(false);
    expect(await fs.pathExists(path.join(install.ws, '.agents/plugins'))).toBe(false);
    const lock = await lockOf(install);
    expect(lock.fanout).toEqual(['claude']);
    expect(lock.hosts).toEqual(['agents']);
    expect(lock.nativeLanes?.cline).toBeUndefined();
    expect(Object.values(lock.projections ?? {}).filter(record => record.host === 'cline')).toEqual([]);
  });
});

describe.each(KINDS)('a recorded %s install with Cline copies', (kind) => {
  it.each([
    ['an update', {}],
    ['a forced update', { force: true }],
    ['an update to translated copies', { claudeNativeLane: false, force: true }],
    ['a dry run', { dryRun: true }],
  ])('keeps the copies and their records through %s', async (_name, options) => {
    const install = await clineInstall(ROOT, kind);
    const files = await clineFiles(install);
    const records = await clineRecords(install);
    await update(install, options);
    expect(await clineFiles(install)).toEqual(files);
    expect(await clineRecords(install)).toEqual(records);
  });

  it.each([['in the project', false], ['in the home folder', true]])('is removed completely from its records, %s', async (_name, global) => {
    const install = await clineInstall(ROOT, kind, { global });
    if (global) Object.assign(process.env, { HOME: install.home, USERPROFILE: install.home });
    await new UninstallEngine().uninstall(CLINE_BUNDLE, global ? { global: true } : { targetDir: storeOf(install) });
    const left = (await paths(install.base)).filter(file => !file.endsWith('agents-universe.json'));
    expect(left).toEqual([]);
    for (const folder of ['.cline', '.claude/agents', '.claude/skills', '.agents/plugins', '.agents/skills', '.agents/agents']) {
      expect(await directories(install.base), folder).not.toContain(folder);
    }
  });

  it('saves an edited Cline copy before it removes it', async () => {
    const install = await clineInstall(ROOT, kind);
    const edited = '.cline/agents/code-reviewer.yml';
    await fs.appendFile(path.join(install.ws, edited), '\n# mine\n');
    await new UninstallEngine().uninstall(CLINE_BUNDLE, { targetDir: storeOf(install) });
    expect(await fs.pathExists(path.join(install.ws, edited))).toBe(false);
    const saved = await tree(path.join(install.ws, '.agents-universe-backup'));
    expect([...saved].find(([file]) => file.endsWith(edited))?.[1]).toContain('# mine');
  });
});

describe('the Skill that a recorded native Cline workflow replaces', () => {
  it.each(['only', 'mixed'] as ClineKind[])('stays out of the implicit store of a %s install on update', async (kind) => {
    const install = await clineInstall(ROOT, kind);
    await update(install);
    expect(await fs.pathExists(path.join(storeOf(install), 'skills/workflow-implement'))).toBe(false);
    expect((await lockOf(install)).installed.skills).not.toContain('workflow-implement');
    expect(await fs.pathExists(path.join(storeOf(install), 'skills/workflow-git/SKILL.md'))).toBe(true);
  });

  it('is in the store of an install whose Cline workflow was not native', async () => {
    const install = await clineInstall(ROOT, 'translated');
    await update(install);
    expect(await fs.pathExists(path.join(storeOf(install), 'skills/workflow-implement/SKILL.md'))).toBe(true);
  });
});

describe('a Cline copy of a file that a later release no longer ships', () => {
  const COPY = '.agents/plugins/software-engineering/skills/handoff/NOTICE.md';
  const SOURCE = 'skills/handoff/NOTICE.md';
  const nothingLeft = async (install: Install): Promise<void> => {
    expect((await paths(install.base)).filter(file => !file.endsWith('agents-universe.json'))).toEqual([]);
    expect(await directories(install.base)).not.toContain('.agents/plugins');
    expect(Object.keys((await lockOf(install)).projections ?? {})).toEqual([]);
  };
  /** The registry as that release has it: without the file. */
  const cutDown = async (): Promise<RegistryResolver> => {
    const registry = path.join(ROOT, 'registry');
    await fs.copy(path.resolve('registry'), registry);
    await fs.remove(path.join(registry, SOURCE));
    return new RegistryResolver(registry);
  };

  it.each(KINDS)('is kept by an update of a %s install, and removed with the bundle', async (kind) => {
    const install = await clineInstall(ROOT + '/install', kind);
    const copy = await fs.readFile(path.join(install.base, COPY), 'utf8');
    const registry = await cutDown();
    await new UpdateEngine(registry).update('__all__', { targetDir: storeOf(install), scope: 'project' });
    const lock = await lockOf(install);
    expect(lock.files[SOURCE]).toBeUndefined();
    expect(lock.projections?.[COPY]?.host).toBe('cline');
    expect(await fs.readFile(path.join(install.base, COPY), 'utf8')).toBe(copy);

    await new UninstallEngine(registry).uninstall(CLINE_BUNDLE, { targetDir: storeOf(install) });
    await nothingLeft(install);
  });

  /** As such an update leaves the record: the store's file and its record are gone, the copy and its record stay. */
  async function dropped(): Promise<Install> {
    const install = await clineInstall(ROOT + '/install', 'only');
    const lock = await lockOf(install);
    delete lock.files[SOURCE];
    await fs.writeJson(path.join(storeOf(install), 'agents-universe.json'), lock);
    await fs.remove(path.join(storeOf(install), SOURCE));
    return install;
  }

  it('is not removed over an edit without force, and with force is saved first', async () => {
    const install = await dropped();
    await fs.appendFile(path.join(install.base, COPY), '\n# mine\n');
    const remove = (force: boolean) => new UninstallEngine().uninstall(CLINE_BUNDLE, { targetDir: storeOf(install), force });
    await expect(remove(false)).rejects.toThrow(COPY);
    await remove(true);
    const saved = await tree(path.join(install.ws, '.agents-universe-backup'));
    expect([...saved].find(([file]) => file.endsWith(COPY))?.[1]).toContain('# mine');
  });

  it('stays while another bundle is removed, and a shared Skill keeps only the other package', async () => {
    const install = await clineInstall(ROOT + '/install', 'only');
    const other = 'frontend-engineering';
    const theirs = COPY.replace(CLINE_BUNDLE, other);
    const lock = await lockOf(install);
    lock.installed.bundles.push(other);
    lock.files[SOURCE]!.owners!.push(other);
    lock.projections![theirs] = { ...lock.projections![COPY]! };
    await fs.writeJson(path.join(storeOf(install), 'agents-universe.json'), lock);
    await fs.copy(path.join(install.base, COPY), path.join(install.base, theirs));
    const remove = (bundle: string) => new UninstallEngine().uninstall(bundle, { targetDir: storeOf(install) });

    await remove(other);
    expect(await fs.pathExists(path.join(install.base, theirs))).toBe(false);
    expect(await fs.pathExists(path.join(install.base, COPY))).toBe(true);
    await remove(CLINE_BUNDLE);
    await nothingLeft(install);
  });
});

describe('after the removal of the bundle that had the Cline copies', () => {
  const remove = (install: Install, bundle: string) => new UninstallEngine().uninstall(bundle, { targetDir: storeOf(install) });
  const save = (install: Install, lock: LockfileManifest) => fs.writeJson(path.join(storeOf(install), 'agents-universe.json'), lock);
  const clineLeft = async (install: Install): Promise<string[]> =>
    (await paths(install.base)).filter(file => file.startsWith('.cline/') || file.startsWith('.agents/plugins/'));
  const expectNoCline = async (install: Install): Promise<void> => {
    expect(await clineLeft(install)).toEqual([]);
    const lock = await lockOf(install);
    expect(lock.fanout ?? []).not.toContain('cline');
    expect(lock.nativeLanes?.cline).toBeUndefined();
    expect(Object.values(lock.projections ?? {}).filter(record => record.host === 'cline')).toEqual([]);
  };

  it.each(KINDS)('the doctor has no missing file to report for a %s install', async (kind) => {
    const install = await clineInstall(ROOT, kind);
    await remove(install, CLINE_BUNDLE);
    expect(Object.keys((await lockOf(install)).files)).toEqual([]);
    const report = await DoctorEngine.runDoctor(storeOf(install));
    expect([...report.issues, ...report.warnings].join('\n')).not.toMatch(/missing/i);
  });

  it.each([
    ['', false],
    [', also when an earlier release had named that bundle as an owner', true],
  ])('a bundle added later for Claude Code keeps none of them%s', async (_name, stamped) => {
    const install = await clineInstall(ROOT, 'only');
    const later = 'universal-orchestration';
    const records = await clineRecords(install);
    await new InstallEngine(new RegistryResolver()).install(later, {
      scope: 'project', method: 'copy', hosts: ['agents'], fanout: ['claude'], allowMissingPrereqs: true, targetDir: storeOf(install),
    });
    if (stamped) {
      const lock = await lockOf(install);
      for (const [file, record] of Object.entries(lock.projections!)) if (file.startsWith('.cline/rules/')) record.owners.push(later);
      await save(install, lock);
    }
    await remove(install, CLINE_BUNDLE);
    await expectNoCline(install);
    const lock = await lockOf(install);
    expect(lock.fanout).toEqual(['claude']);
    expect(lock.installed.bundles).toEqual([later]);
    expect(await fs.pathExists(path.join(install.base, '.claude/rules/git-guardrails.md'))).toBe(true);
  });

  it('keeps what a second Cline bundle shares, takes the rule and team manifest of the first, and nothing stays after the second', async () => {
    const install = await clineInstall(ROOT, 'only');
    const other = 'frontend-engineering';
    const shared = '.cline/rules/git-guardrails.md';
    const ownRule = '.cline/rules/agents-universe-orchestrator-engineering.md';
    const manifest = `.agents/plugins/${CLINE_BUNDLE}/agents-universe/teams/${CLINE_BUNDLE}.yaml`;
    const theirs = `.agents/plugins/${other}/plugin.json`;
    const lock = await lockOf(install);
    lock.installed.bundles.push(other);
    lock.projections![shared]!.owners.push(other);
    lock.files['rules/git-guardrails.md']!.owners!.push(other);
    lock.projections![theirs] = { ...lock.projections![`.agents/plugins/${CLINE_BUNDLE}/plugin.json`]!, owners: [other] };
    await save(install, lock);
    await fs.outputFile(path.join(install.base, theirs), await fs.readFile(path.join(install.base, `.agents/plugins/${CLINE_BUNDLE}/plugin.json`), 'utf8'));

    await remove(install, CLINE_BUNDLE);
    for (const file of [shared, theirs]) expect(await fs.pathExists(path.join(install.base, file)), file).toBe(true);
    for (const file of [ownRule, manifest]) expect(await fs.pathExists(path.join(install.base, file)), file).toBe(false);
    expect((await lockOf(install)).projections![shared]!.owners).toEqual([other]);
    expect((await lockOf(install)).fanout).toContain('cline');

    await remove(install, other);
    await expectNoCline(install);
  });
});

describe('a domain that was added for another harness, and one that had Cline copies', () => {
  const DOMAIN = 'domain:engineering';
  const remove = (install: Install, bundle: string) => new UninstallEngine().uninstall(bundle, { targetDir: storeOf(install) });
  const clineCopies = async (install: Install): Promise<string[]> =>
    (await paths(install.base)).filter(file => file.startsWith('.cline/') || file.startsWith('.agents/plugins/'));

  it('added for Claude Code, it keeps no Cline copy of the removed bundle', async () => {
    const install = await clineInstall(ROOT, 'only');
    await new InstallEngine(new RegistryResolver()).install(DOMAIN, {
      scope: 'project', method: 'copy', hosts: ['agents'], fanout: ['claude'], allowMissingPrereqs: true, targetDir: storeOf(install),
    });
    await remove(install, CLINE_BUNDLE);
    expect(await clineCopies(install)).toEqual([]);
    expect((await lockOf(install)).fanout).toEqual(['claude']);
  });

  it('keeps the copies its record names it for, and loses them with its own removal', async () => {
    const install = await clineInstall(ROOT, 'only');
    const shared = '.cline/rules/git-guardrails.md';
    const lock = await lockOf(install);
    lock.installed.bundles.push(DOMAIN);
    lock.projections![shared]!.owners.push(DOMAIN);
    lock.files['rules/git-guardrails.md']!.owners!.push(DOMAIN);
    await fs.writeJson(path.join(storeOf(install), 'agents-universe.json'), lock);

    await remove(install, CLINE_BUNDLE);
    // The domain had Cline copies and contains the bundle, so it keeps them (ADR 0019).
    expect(await clineCopies(install)).toContain(shared);
    expect((await lockOf(install)).fanout).toContain('cline');
    await remove(install, DOMAIN);
    expect(await clineCopies(install)).toEqual([]);
    expect((await lockOf(install)).fanout).not.toContain('cline');
  });
});

describe('a Cline copy of an agent that was added on its own', () => {
  const AGENT = 'subagent-data-engineer';
  const STORE = `agents/${AGENT}.md`;
  const COPY = '.cline/agents/data-engineer.yml';
  const TEXT = '---\nname: data-engineer\n---\n<!-- managed-by: agents-universe | profile: cline -->\nBody\n';
  const remove = (install: Install, identifier: string) => new UninstallEngine().uninstall(identifier, { targetDir: storeOf(install) });
  const sha = (text: string) => `sha256:${crypto.createHash('sha256').update(text).digest('hex')}`;

  /** The records an earlier release wrote for `agents add <agent>`: no bundle and no owner. */
  async function withAgent(install: Install): Promise<void> {
    const lock = await lockOf(install);
    lock.installed.agents.push(`${AGENT}.md`);
    lock.files[STORE] = { hash: sha('store'), owners: [], method: 'copy', installedAt: '2026-12-30T00:00:00.000Z', projectedTo: [COPY] };
    lock.projections = {
      ...lock.projections,
      [COPY]: { host: 'cline', kind: 'role', canonical: `.agents/${STORE}`, owners: [], hash: sha(TEXT), installedAt: '2026-12-30T00:00:00.000Z', managedMarker: true },
    };
    await fs.writeJson(path.join(storeOf(install), 'agents-universe.json'), lock);
    await fs.outputFile(path.join(storeOf(install), STORE), 'store');
    await fs.outputFile(path.join(install.base, COPY), TEXT);
  }

  it('stays when a bundle that never had it is removed, and goes with its own removal', async () => {
    const install = await clineInstall(ROOT, 'only');
    await withAgent(install);
    await remove(install, CLINE_BUNDLE);
    expect(await fs.pathExists(path.join(install.base, COPY))).toBe(true);
    expect((await lockOf(install)).fanout).toContain('cline');

    await remove(install, AGENT);
    expect(await fs.pathExists(path.join(install.base, '.cline'))).toBe(false);
    const lock = await lockOf(install);
    expect(lock.projections?.[COPY]).toBeUndefined();
    expect(lock.files[STORE]).toBeUndefined();
    expect(lock.installed.agents).toEqual([]);
    expect(lock.fanout).not.toContain('cline');
    expect(lock.nativeLanes?.cline).toBeUndefined();
    const report = await DoctorEngine.runDoctor(storeOf(install));
    expect([...report.issues, ...report.warnings].join('\n')).not.toMatch(/missing|cline/i);
  });

  it('is saved first when it was edited', async () => {
    const install = await clineInstall(ROOT, 'only');
    await withAgent(install);
    await fs.appendFile(path.join(install.base, COPY), '# mine\n');
    await remove(install, AGENT);
    expect(await fs.pathExists(path.join(install.base, COPY))).toBe(false);
    const saved = await tree(path.join(install.ws, '.agents-universe-backup'));
    expect([...saved].find(([file]) => file.endsWith(COPY))?.[1]).toContain('# mine');
  });
});
