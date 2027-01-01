import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { InTheWayError } from '../src/core/files-in-the-way.js';
import { heldFiles } from '../src/core/held-files.js';
import { RegistryResolver } from '../src/core/registry.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import { InstallEngine } from '../src/core/installer.js';
import { isolateHome } from './helpers/isolated-home.js';
import {
  BUNDLE, CODEX_RECORD, LEAD, STORE_RECORD, addAntigravity, addCodex, linkDir, readRecord, remove, tree, update, useProject,
} from './helpers/codex-project.js';

/** ADR 0156 — the findings of a review of the native Codex package. */

isolateHome();
const project = useProject();

const at = (rel: string): string => path.join(project.dir, ...rel.split('/'));
const read = (rel: string): Promise<string> => fs.readFile(at(rel), 'utf8');
const ROLE = '.codex/agents/code-reviewer.toml';
const SKILL = '.agents/skills/test-driven-development/SKILL.md';
const boom = new Error('the disk said no');

/** A release before this one: changed texts, also in a file of a Skill beside its SKILL.md. */
let temp = '';
let older = '';
let beside = '';
beforeAll(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'au-older-'));
  older = path.join(temp, 'registry');
  await fs.copy(path.resolve('registry'), older);
  await fs.appendFile(path.join(older, 'skills/test-driven-development/SKILL.md'), '\nAn older line.\n');
  await fs.appendFile(path.join(older, 'hosts/codex/agents/code-reviewer.md'), '\nAn older rule.\n');
  const { shippedFiles } = await import('../src/core/skill-folder.js');
  for (const skill of (await new RegistryResolver().resolve(BUNDLE)).skills) {
    const extra = (await shippedFiles(path.join(older, 'skills', skill))).find(file => file !== 'SKILL.md' && file.endsWith('.md'));
    if (!extra) continue;
    beside = `.agents/skills/${skill}/${extra.replace(/\\/g, '/')}`;
    await fs.appendFile(path.join(older, 'skills', skill, extra), '\nAn older line.\n');
    break;
  }
}, 120_000);
afterAll(async () => { await fs.remove(temp); });

/** Fails the first write or removal of `rel`, once. */
function failOn(method: 'writeFile' | 'remove', rel: string): void {
  const real = (fs[method] as (...args: unknown[]) => Promise<unknown>).bind(fs);
  let failed = false;
  vi.spyOn(fs, method).mockImplementation((async (...args: unknown[]) => {
    if (!failed && path.resolve(String(args[0])) === at(rel)) {
      failed = true;
      throw boom;
    }
    return real(...args);
  }) as never);
}

async function rewriteStore(change: (files: Record<string, unknown>) => Record<string, unknown>): Promise<void> {
  const lock = await readRecord(project.dir, STORE_RECORD);
  await fs.writeJson(at(STORE_RECORD), { ...lock, files: change(lock.files) });
}

const backslashes = (files: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(files).map(([key, value]) => [key.replace(/\//g, '\\'), value]));

const codexSkillFiles = async (): Promise<string[]> =>
  Object.keys((await readRecord(project.dir, CODEX_RECORD)).projections ?? {}).filter(rel => rel.startsWith('.agents/'));

describe('1: a link of the user at a file of ours', () => {
  it('comes back when a later write fails', async ctx => {
    await fs.outputFile(at('notes/role.toml'), 'name = "code-reviewer"\n');
    await fs.ensureDir(at('.codex/agents'));
    try {
      await fs.symlink(at('notes/role.toml'), at(ROLE), 'file');
    } catch (error) {
      ctx.skip(`this account cannot create file links (${(error as NodeJS.ErrnoException).code})`);
    }
    const before = await tree(project.dir);
    failOn('writeFile', CODEX_RECORD);
    await expect(addCodex({ force: true })).rejects.toBe(boom);
    vi.mocked(fs.writeFile).mockRestore();
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);
});

describe('2: a store record with backslashes', () => {
  it('remove -t agents leaves the Skills that the Codex record names', async () => {
    await addAntigravity(project.dir, { method: 'copy' });
    await addCodex();
    await rewriteStore(backslashes);
    await remove({ hosts: ['agents'] });
    for (const rel of await codexSkillFiles()) expect(await fs.pathExists(at(rel)), rel).toBe(true);
  }, 60_000);

  it('a dry run over both records lists what the real run does, beside another Bundle', async () => {
    await addAntigravity(project.dir, { method: 'copy' });
    await new InstallEngine().install('frontend-engineering', { targetDir: at('.agents'), method: 'copy', allowMissingPrereqs: true });
    await addCodex();
    await rewriteStore(backslashes);
    const dry = await remove({ hosts: ['agents', 'codex'], dryRun: true });
    const real = await remove({ hosts: ['agents', 'codex'] });
    const codex = (list: string[]): string[] => list.filter(file => file.startsWith('.agents/') || file.startsWith('.codex/')).sort();
    expect(codex(dry.removed)).toEqual(codex(real.removed));
    expect(codex(dry.kept)).toEqual(codex(real.kept));
  }, 120_000);
});

describe('3: an old record that names only SKILL.md', () => {
  it('proves the folder of the Skill ours', async () => {
    await addAntigravity(project.dir, { method: 'copy' }, older);
    await rewriteStore(files => Object.fromEntries(Object.entries(files).filter(([key]) => !key.startsWith('skills/') || key.endsWith('/SKILL.md'))));
    const mine = `${path.posix.dirname(SKILL)}/mine.txt`;
    await fs.outputFile(at(mine), 'mine');

    await addCodex();

    const store = await readRecord(project.dir, STORE_RECORD);
    const codex = await readRecord(project.dir, CODEX_RECORD);
    for (const rel of [SKILL, beside]) expect(await read(rel), rel).not.toContain('An older line.');
    // The lead's Skill is Codex's own: the store has none.
    for (const rel of (await codexSkillFiles()).filter(file => !file.includes(`/${LEAD}/`))) expect(store.files[rel.slice('.agents/'.length)], rel).toBeDefined();
    expect(codex.projections![beside]).toBeDefined();
    for (const [lock, folder] of [[store, '.agents'], [codex, '.codex/.agents-universe']] as const) {
      expect(await heldFiles(lock, at(folder), BUNDLE, { copyMode: true }), folder).toEqual([]);
    }
    expect(await read(mine)).toBe('mine');
    expect(store.files[mine.slice('.agents/'.length)]).toBeUndefined();
  }, 120_000);
});

describe('6: a recorded folder below a link out of the project', () => {
  it.each([
    ['remove', () => remove({ hosts: ['codex'] })],
    ['a dry run of remove', () => remove({ hosts: ['codex'], dryRun: true })],
    ['remove over both records', () => remove({ hosts: ['codex', 'agents'] })],
  ])('%s refuses before the first write', async (_name, act) => {
    await addAntigravity(project.dir, { method: 'copy' });
    await addCodex();
    const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'au-outside-'));
    await fs.ensureDir(path.join(outside, 'empty'));
    await linkDir(outside, at('.agents/linked'));
    const lock = await readRecord(project.dir, CODEX_RECORD);
    await fs.writeJson(at(CODEX_RECORD), { ...lock, createdFolders: [...lock.createdFolders ?? [], '.agents/linked/empty'] });
    const before = await tree(project.dir);
    try {
      await expect(act()).rejects.toThrow(/leads outside the workspace/);
      expect(await tree(project.dir)).toEqual(before);
      expect(await fs.pathExists(path.join(outside, 'empty'))).toBe(true);
    } finally {
      await fs.remove(outside);
    }
  }, 60_000);
});

describe('7: the order of the two records', () => {
  it.each([[['codex', 'agents']], [['agents', 'codex']]] as const)('%j: the Codex folder is last, and a dry run lists the same', async hosts => {
    await addAntigravity(project.dir, { method: 'copy' });
    await addCodex();
    const dry = await remove({ hosts: [...hosts], dryRun: true });
    const real = await remove({ hosts: [...hosts] });
    expect(path.basename(path.dirname(real.targetDirs.at(-1)!))).toBe('.codex');
    expect([...dry.removed].sort()).toEqual([...real.removed].sort());
    expect([...dry.kept].sort()).toEqual([...real.kept].sort());
  }, 60_000);
});

describe('8: a Codex record that is no record', () => {
  const BROKEN = ['{}', '[]', '{"version":1}', '{"installed":{}}', '{"installed":{"bundles":["software-engineering"]}}', 'not json'];
  const SENTENCE = /The Codex record \.codex\/\.agents-universe\/agents-universe\.json cannot be read, so run: agents doctor/;

  it.each(BROKEN)('%s: add, update and remove refuse and write nothing', async text => {
    await addCodex();
    await fs.writeFile(at(CODEX_RECORD), text);
    const before = await tree(project.dir);
    for (const [name, act] of [
      ['add', () => addCodex()],
      ['add --force', () => addCodex({ force: true })],
      ['update', () => update(project.dir)],
      ['update -t codex', () => update(project.dir, { target: 'codex' })],
      ['remove', () => remove()],
      ['remove -t codex', () => remove({ hosts: ['codex'] })],
    ] as const) {
      await expect(act(), name).rejects.toThrow(SENTENCE);
      expect(await tree(project.dir), name).toEqual(before);
    }
  }, 120_000);

  it.each(['{}', '[]', 'not json'])('%s beside Antigravity: nothing of the shared Skills is removed or written', async text => {
    await addAntigravity(project.dir, { method: 'copy' }, older);
    await addCodex({}, older);
    await fs.writeFile(at(CODEX_RECORD), text);
    const before = await tree(project.dir);
    for (const [name, act] of [
      ['add', () => addAntigravity(project.dir, { method: 'copy' })],
      ['update', () => update(project.dir)],
      ['remove -t agents', () => remove({ hosts: ['agents'] })],
    ] as const) {
      await expect(act(), name).rejects.toThrow(SENTENCE);
      expect(await tree(project.dir), name).toEqual(before);
    }
  }, 120_000);
});

describe('9: the second of two installs fails', () => {
  it('update says which is done, and running it again finishes', async () => {
    await addAntigravity(project.dir, { method: 'copy' }, older);
    await addCodex({}, older);
    const role = await read(ROLE);
    failOn('writeFile', ROLE);
    const error = await update(project.dir).catch((e: Error) => e) as Error;
    vi.mocked(fs.writeFile).mockRestore();
    expect(error.message).toContain(boom.message);
    expect(error.message).toMatch(/Already updated: the install in \.agents\/.*As before: the Codex install.*Run the same command again/s);
    expect(await read(ROLE)).toBe(role);
    await update(project.dir);
    expect(await read(ROLE)).not.toContain('An older rule.');
  }, 120_000);

  it.each([
    ['no harness', () => new UninstallEngine().uninstall(BUNDLE)],
    ['-t codex,agents', () => new UninstallEngine().uninstall(BUNDLE, { hosts: ['codex', 'agents'] })],
  ])('remove (%s) says which is done, and running it again finishes', async (_name, act) => {
    await addAntigravity(project.dir, { method: 'copy' });
    await addCodex();
    // The same error object is thrown by every test here, and the command adds its line to it.
    boom.message = 'the disk said no';
    failOn('remove', CODEX_RECORD);
    const error = await act().catch((e: Error) => e) as Error;
    vi.mocked(fs.remove).mockRestore();
    expect(error.message).toMatch(/Already removed: the install in \.agents\/.*As before: the Codex install.*Run the same command again/s);
    expect(await fs.pathExists(at(ROLE))).toBe(true);
    await act();
    expect(await fs.pathExists(at(ROLE))).toBe(false);
    expect(await fs.pathExists(at(CODEX_RECORD))).toBe(false);
    expect(await fs.pathExists(at(SKILL))).toBe(false);
  }, 120_000);

  it('remove names only a folder that held an install, and no Codex install as before that could not be put back', async () => {
    await addAntigravity(project.dir, { method: 'copy' });
    await addCodex();
    const act = (): Promise<unknown> => new UninstallEngine().uninstall(BUNDLE, { hosts: ['agents', 'claude', 'codex'] });
    boom.message = 'the disk said no';
    failOn('remove', CODEX_RECORD);
    const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<unknown>;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      if (path.resolve(String(args[0])) === at(ROLE)) throw new Error('nor this');
      return real(...args);
    }) as never);
    const error = await act().catch((e: Error) => e) as Error;
    vi.mocked(fs.remove).mockRestore();
    vi.mocked(fs.writeFile).mockRestore();
    expect(error.message).toContain(`These could not be put back: ${ROLE}`);
    expect(error.message).toContain('Already removed: the install in .agents/.');
    expect(error.message).not.toContain('.claude/');
    expect(error.message).not.toContain('As before');
  }, 120_000);
});

describe('10: a folder in .codex/agents that cannot be read', () => {
  it.each(['.codex/agents', '.codex/agents/private'])('%s is named', async folder => {
    await fs.ensureDir(at('.codex/agents/private'));
    const real = fs.readdir.bind(fs) as (...args: unknown[]) => Promise<unknown>;
    vi.spyOn(fs, 'readdir').mockImplementation((async (...args: unknown[]) => {
      if (path.resolve(String(args[0])) === at(folder)) throw Object.assign(new Error('denied'), { code: 'EACCES' });
      return real(...args);
    }) as never);
    const result = await addCodex();
    expect(result.projections.flatMap(entry => entry.warnings).join('\n')).toContain(`${folder} could not be read`);
  }, 60_000);

  it('a project without .codex/agents warns of nothing', async () => {
    expect((await addCodex()).projections.flatMap(entry => entry.warnings)).toEqual([]);
  }, 60_000);
});

describe('12: a folder of ours as a link out of the project', () => {
  it.each(['.codex', '.codex/agents', '.agents/skills'])('%s: update and remove refuse', async folder => {
    await addCodex({}, older);
    const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'au-outside-'));
    try {
      const moved = path.join(outside, 'moved');
      await fs.move(at(folder), moved);
      await linkDir(moved, at(folder));
      const before = [await tree(project.dir), await tree(outside)];
      for (const [name, act] of [
        ['update', () => new UpdateEngine().update('__all__', { cwd: project.dir, scope: 'project' })],
        ['remove', () => remove({ hosts: ['codex'] })],
        ['remove without a harness', () => remove()],
      ] as const) {
        await expect(act(), name).rejects.toThrow(/leads outside the workspace/);
        expect([await tree(project.dir), await tree(outside)], name).toEqual(before);
      }
    } finally {
      await fs.remove(outside);
    }
  }, 120_000);

  it('a folder of the user that differs from ours only in case', async () => {
    const theirs = `.agents/skills/${LEAD.toUpperCase()}/SKILL.md`;
    await fs.outputFile(at(theirs), 'mine\n');
    const caseBlind = await fs.pathExists(at(theirs.toLowerCase().replace('skill.md', 'SKILL.md')));
    const before = await tree(project.dir);
    if (caseBlind) {
      await expect(addCodex()).rejects.toThrow(InTheWayError);
      expect(await tree(project.dir)).toEqual(before);
    } else {
      await addCodex();
      await remove({ hosts: ['codex'] });
      expect(await tree(project.dir)).toEqual(before);
    }
  }, 60_000);
});

describe('13: what the lead tells the user to run', () => {
  it('agents update software-engineering writes a missing role file again', async () => {
    await addCodex();
    const role = await read(ROLE);
    await fs.remove(at(ROLE));
    await new UpdateEngine().update(BUNDLE, { cwd: project.dir });
    expect(await read(ROLE)).toBe(role);
  }, 60_000);
});
