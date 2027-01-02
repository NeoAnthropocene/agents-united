import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';
import { InstallEngine } from '../src/core/installer.js';
import { isCodexStateDir, resolveStateDir, workspaceRootOf } from '../src/core/state-dir.js';
import { isolateHome } from './helpers/isolated-home.js';
import { BUNDLE, CODEX_RECORD, LEAD, ROLES, STORE_RECORD, addAntigravity, addCodex, readRecord, remove, tree, useProject } from './helpers/codex-project.js';

/** ADR 0156 — installing the native Codex package. */

isolateHome();
const project = useProject();

const filesOf = async (dir: string): Promise<string[]> => (await tree(dir)).filter(line => line.startsWith('file ')).map(line => line.split(' ')[1]!);

describe('the record folder', () => {
  it('is the third place of state, and changes no other answer', () => {
    const codex = path.join(project.dir, '.codex', '.agents-universe');
    expect(isCodexStateDir(codex)).toBe(true);
    expect(isCodexStateDir(path.join(project.dir, '.claude', '.agents-universe'))).toBe(false);
    expect(workspaceRootOf(codex)).toBe(project.dir);
    expect(resolveStateDir('project')).toBe(path.join(project.dir, '.agents'));
  });
});

describe('add -t codex', () => {
  it('writes the four roles, the lead, the files of 40 Skills and the record, and nothing else', async () => {
    const result = await addCodex();
    const files = await filesOf(project.dir);
    expect(result.targetDirs).toEqual([path.join(project.dir, '.codex', '.agents-universe')]);
    const guard = ['.codex/hooks.json', '.codex/hooks/agents-universe-guard.cjs'];
    expect(files.filter(file => file.startsWith('.codex/')).sort()).toEqual([CODEX_RECORD, ...ROLES.map(role => `.codex/agents/${role}.toml`), ...guard]);
    const skills = files.filter(file => file.startsWith('.agents/skills/'));
    expect(files).toHaveLength(skills.length + ROLES.length + 3);
    expect(new Set(skills.map(file => file.split('/')[2])).size).toBe(41);
    expect(skills).toContain(`.agents/skills/${LEAD}/SKILL.md`);
    expect(skills.some(file => file.includes('/evals/') || file.includes('/role-session/'))).toBe(false);
    for (const absent of ['AGENTS.md', '.agents/agents', '.agents/rules', '.agents/workflows', STORE_RECORD, '.claude']) {
      expect(await fs.pathExists(path.join(project.dir, absent)), absent).toBe(false);
    }
  }, 60_000);

  it('records every file with its hash and the folders it made', async () => {
    await addCodex();
    const record = await readRecord(project.dir, CODEX_RECORD);
    expect(record.fanout).toEqual(['codex']);
    expect(record.nativeLanes).toEqual({ codex: true });
    expect(record.method).toBe('copy');
    expect(record.scope).toBe('project');
    expect(record.files).toEqual({});
    expect(record.installed.bundles).toEqual([BUNDLE]);
    expect(record.installed.agents.sort()).toEqual(ROLES.map(role => `subagent-${role}.md`));
    expect(record.installed.skills).toHaveLength(40);
    expect(record.installed.skills).not.toContain('role-session');
    expect(record.bundleVersions?.[BUNDLE]).toMatch(/^\d/);
    const projections = Object.entries(record.projections!);
    // hooks.json is the user's file: only our one group is recorded, beside the projections.
    const ours = (await filesOf(project.dir)).filter(file => file !== CODEX_RECORD && file !== '.codex/hooks.json');
    expect(projections.map(([key]) => key).sort()).toEqual(ours.sort());
    for (const [, entry] of projections) {
      expect(entry.host).toBe('codex');
      expect(entry.owners).toEqual([BUNDLE]);
      expect(entry.hash).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(entry.canonical).toBeTruthy();
    }
    expect(record.createdFolders).toContain('.codex/agents');
    expect(record.createdFolders).toContain('.agents/skills');
  }, 60_000);

  it('lists in a dry run what the real run writes, and writes nothing', async () => {
    const dry = await addCodex({ dryRun: true });
    expect(await tree(project.dir)).toEqual([]);
    await addCodex();
    expect([...dry.planned!].sort()).toEqual((await filesOf(project.dir)).sort());
  }, 60_000);

  it('changes no byte the second time', async () => {
    await addCodex();
    const before = await tree(project.dir);
    await addCodex();
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);
});

describe('what is refused, with nothing written', () => {
  const refused = async (work: () => Promise<unknown>, message: RegExp): Promise<void> => {
    const before = await tree(project.dir);
    await expect(work()).rejects.toThrow(message);
    expect(await tree(project.dir)).toEqual(before);
  };
  const add = (identifier: string, options = {}) => new InstallEngine().install(identifier, { hosts: ['codex'], ...options });

  it.each([
    ['a global install', () => add(BUNDLE, { global: true }), /one project.*--no-native/s],
    ['another Bundle', () => add('deep-research'), /software-engineering only.*--no-native/s],
    ['a department', () => add('domain:engineering'), /software-engineering only.*--no-native/s],
    ['a single item', () => add('test-driven-development'),/software-engineering only.*--no-native/s],
    ['another harness beside it', () => new InstallEngine().install(BUNDLE, { hosts: ['agents', 'codex'] }), /on its own.*agents add software-engineering -t codex/s],
    ['a translated copy beside it', () => add(BUNDLE, { fanout: ['claude'] }), /on its own/],
  ])('%s', async (_label, work, message) => {
    await refused(work, message);
  });

  it('the native package over the old row, and the command to remove it', async () => {
    await addAntigravity(project.dir, { fanout: ['codex'] });
    await refused(() => addCodex(), /Nothing was changed.*AGENTS\.md.*agents remove software-engineering/s);
  }, 60_000);

  it('the old row over the native package', async () => {
    await addCodex();
    await refused(() => addAntigravity(project.dir, { fanout: ['codex'] }), /Nothing was changed.*native Codex package.*agents remove software-engineering -t codex/s);
    await refused(() => addAntigravity(project.dir, { fanout: ['codex'], dryRun: true }), /native Codex package/);
  }, 60_000);
});

describe('remove -t codex', () => {
  it('leaves an empty project as it was', async () => {
    await addCodex();
    const result = await remove({ hosts: ['codex'] });
    expect(result.removed).toContain('.codex/agents/code-reviewer.toml');
    expect(await tree(project.dir)).toEqual([]);
  }, 60_000);

  it('lists the same in a dry run and changes nothing', async () => {
    await addCodex();
    const before = await tree(project.dir);
    const dry = await remove({ hosts: ['codex'], dryRun: true });
    expect(await tree(project.dir)).toEqual(before);
    const real = await remove({ hosts: ['codex'] });
    expect(dry.removed.sort()).toEqual(real.removed.sort());
  }, 60_000);

  it('says that an item is there because of the Bundle', async () => {
    await addCodex();
    await expect(new (await import('../src/core/uninstaller.js')).UninstallEngine().uninstall('test-driven-development',{ hosts: ['codex'] })).rejects.toThrow(/belongs to software-engineering/);
  }, 60_000);
});
