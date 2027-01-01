import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { heldFiles } from '../src/core/held-files.js';
import { hasHash } from '../src/core/backup.js';
import { isolateHome } from './helpers/isolated-home.js';
import {
  BUNDLE, CODEX_RECORD, LEAD, STORE_RECORD, addAntigravity, addCodex, readRecord, recordedFiles, remove, tree, update, useProject,
} from './helpers/codex-project.js';

/** ADR 0156 — the two records that name one Skill in `.agents/skills`: Antigravity's and Codex's. */

isolateHome();
const project = useProject();

const at = (rel: string): string => path.join(project.dir, ...rel.split('/'));
const read = (rel: string): Promise<string> => fs.readFile(at(rel), 'utf8');
const SHARED = '.agents/skills/test-driven-development/SKILL.md';

/** An older release of the package: changed text, a file the new one dropped, and one the new one added. */
let temp = '';
let older = '';
let added = '';
const DROPPED = '.agents/skills/test-driven-development/references/old-note.md';
beforeAll(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'au-older-'));
  older = path.join(temp, 'registry');
  await fs.copy(path.resolve('registry'), older);
  await fs.appendFile(path.join(older, 'skills/test-driven-development/SKILL.md'), '\nAn older line.\n');
  await fs.outputFile(path.join(older, 'skills/test-driven-development/references/old-note.md'), 'dropped later\n');
  const lock = await fs.readJson(path.join(older, 'bundles.json'));
  for (const bundle of Object.values(lock.bundles ?? lock) as Array<Record<string, any>>) if (bundle?.id === BUNDLE || bundle?.name === BUNDLE) bundle.version = '0.0.1';
  await fs.writeJson(path.join(older, 'bundles.json'), lock, { spaces: 2 });
  // A file that only the new release ships.
  const { shippedFiles } = await import('../src/core/skill-folder.js');
  for (const skill of (await fs.readdir(path.join(older, 'skills'))).sort()) {
    const extra = (await shippedFiles(path.join(older, 'skills', skill))).find(file => file !== 'SKILL.md' && !file.includes('old-note'));
    const resolved = (await new (await import('../src/core/registry.js')).RegistryResolver().resolve(BUNDLE)).skills;
    if (!extra || !resolved.includes(skill) || skill === 'test-driven-development') continue;
    added = `.agents/skills/${skill}/${extra.replace(/\\/g, '/')}`;
    await fs.remove(path.join(older, 'skills', skill, extra));
    break;
  }
}, 120_000);
afterAll(async () => { await fs.remove(temp); });

/** Every recorded file opens, neither record calls one edited, and a Skill that Codex's record names is a real copy. */
async function assertSound(): Promise<void> {
  for (const rel of await recordedFiles(project.dir)) expect((await fs.stat(at(rel)).catch(() => null))?.isFile(), rel).toBe(true);
  for (const [record, folder] of [[STORE_RECORD, '.agents'], [CODEX_RECORD, '.codex/.agents-universe']] as const) {
    if (!await fs.pathExists(at(record))) continue;
    const lock = await readRecord(project.dir, record);
    expect(await heldFiles(lock, at(folder), BUNDLE, { copyMode: lock.method === 'copy' }), record).toEqual([]);
    for (const [key, entry] of Object.entries(lock.projections ?? {})) {
      if (entry.host === 'codex') expect(hasHash(await fs.readFile(at(key)), entry.hash), key).toBe(true);
    }
    if (record !== STORE_RECORD || !await fs.pathExists(at(CODEX_RECORD))) continue;
    const codex = await readRecord(project.dir, CODEX_RECORD);
    for (const [key, entry] of Object.entries(lock.files)) {
      if (!codex.projections![`.agents/${key}`]) continue;
      expect(entry.method, key).toBe('copy');
      expect(hasHash(await fs.readFile(at(`.agents/${key}`)), entry.hash), key).toBe(true);
    }
  }
  if (await fs.pathExists(at(CODEX_RECORD))) {
    for (const name of [...(await readRecord(project.dir, CODEX_RECORD)).installed.skills, LEAD]) {
      expect((await fs.lstat(at(`.agents/skills/${name}`))).isSymbolicLink(), name).toBe(false);
    }
  }
}

const skillFiles = async (): Promise<string[]> => (await tree(project.dir)).filter(line => line.startsWith('file .agents/skills/'));

const LANES = [
  ['native lane, copies', { nativeLane: true, method: 'copy' }],
  ['native lane, links', { nativeLane: true, method: 'symlink' }],
  ['no native lane, copies', { nativeLane: false, method: 'copy' }],
  ['no native lane, links', { nativeLane: false, method: 'symlink' }],
] as const;

describe.each(LANES)('Antigravity with the %s', (_label, options) => {
  const both = {
    'Antigravity first': async () => { await addAntigravity(project.dir, options); await addCodex(); },
    'Codex first': async () => { await addCodex(); await addAntigravity(project.dir, options); },
  };

  it.each(Object.keys(both) as Array<keyof typeof both>)('installed with %s: both records are sound, and removing either leaves the other whole', async order => {
    await both[order]();
    await assertSound();
    await update(project.dir);
    await assertSound();

    const installed = await tree(project.dir);
    await remove({ hosts: ['codex'] });
    await assertSound();
    expect(await fs.pathExists(at(CODEX_RECORD))).toBe(false);
    expect(await fs.pathExists(at(`.agents/skills/${LEAD}`))).toBe(false);
    expect(await fs.pathExists(at(SHARED))).toBe(true);
    expect(installed.length).toBeGreaterThan(0);

    await addCodex();
    await assertSound();
    await remove({ hosts: ['agents'] });
    await assertSound();
    expect(await fs.pathExists(at(SHARED))).toBe(true);
    await remove({ hosts: ['codex'] });
    expect(await skillFiles()).toEqual([]);
    expect(await fs.pathExists(at('.agents/skills'))).toBe(false);
    expect(await fs.pathExists(at('.codex'))).toBe(false);
  }, 240_000);
});

describe.each(LANES)('an older Antigravity or Codex beside a newer one, %s', (_label, options) => {
  const ended = async (): Promise<void> => {
    expect(await read(SHARED)).not.toContain('An older line.');
    expect(await fs.pathExists(at(DROPPED))).toBe(false);
    expect(await fs.pathExists(at(added))).toBe(true);
    await assertSound();
    await remove({ hosts: ['agents'] });
    await assertSound();
    await remove({ hosts: ['codex'] });
    expect(await skillFiles()).toEqual([]);
  };

  it('the test has a file that only the new release ships', () => {
    expect(added).not.toBe('');
  });

  it('old Antigravity, then Codex', async () => {
    await addAntigravity(project.dir, options, older);
    await addCodex();
    await ended();
  }, 240_000);

  it('old Codex, then Antigravity', async () => {
    await addCodex({}, older);
    await addAntigravity(project.dir, options);
    await ended();
  }, 240_000);

  it('old both, then an update of both', async () => {
    await addAntigravity(project.dir, options, older);
    await addCodex({}, older);
    await update(project.dir);
    await ended();
  }, 240_000);

  it.each(['agents', 'codex'] as const)('old both, then an update of %s alone', async target => {
    await addCodex({}, older);
    await addAntigravity(project.dir, options, older);
    await update(project.dir, { target });
    await ended();
  }, 240_000);
});

describe('a user edit in a shared Skill', () => {
  const edit = async (): Promise<string> => {
    await fs.appendFile(at(SHARED), '\nmine\n');
    return read(SHARED);
  };
  const OPTIONS = { nativeLane: true, method: 'copy' } as const;

  it.each([
    ['Antigravity then Codex', async () => { await addAntigravity(project.dir, OPTIONS); await edit(); }, () => addCodex()],
    ['Codex then Antigravity', async () => { await addCodex(); await edit(); }, () => addAntigravity(project.dir, OPTIONS)],
    ['a second add of Codex', async () => { await addAntigravity(project.dir, OPTIONS); await addCodex(); await edit(); }, () => addCodex()],
  ])('stops an add and is named: %s', async (_label, arrange, act) => {
    await arrange();
    const before = await tree(project.dir);
    await expect(act()).rejects.toThrow('.agents/skills/test-driven-development/SKILL.md');
    expect(await tree(project.dir)).toEqual(before);
  }, 120_000);

  it('is left by an update, which says so and does not touch the other record', async () => {
    await addAntigravity(project.dir, OPTIONS, older);
    await addCodex({}, older);
    const mine = await edit();
    const result = await update(project.dir);
    expect(await read(SHARED)).toBe(mine);
    expect(result.skipped.map(entry => entry.reason).join('\n')).toContain('test-driven-development/SKILL.md');
    const only = await update(project.dir, { target: 'codex' });
    expect(only.skipped).toHaveLength(1);
    expect(await read(SHARED)).toBe(mine);
  }, 120_000);

  it('is saved first with --force, and both records follow', async () => {
    await addAntigravity(project.dir, OPTIONS);
    await addCodex();
    const mine = await edit();
    await addCodex({ force: true });
    await assertSound();
    const runs = await fs.readdir(at('.agents-universe-backup'));
    const saved = await Promise.all(runs.filter(run => run !== '.gitignore').map(run => fs.readFile(at(`.agents-universe-backup/${run}/${SHARED}`), 'utf8')));
    expect(saved).toContain(mine);
  }, 120_000);

  it('stays after the first remove, and stops the last one without --force', async () => {
    await addAntigravity(project.dir, OPTIONS);
    await addCodex();
    const mine = await edit();
    await remove({ hosts: ['codex'] });
    expect(await read(SHARED)).toBe(mine);
    await expect(remove({ hosts: ['agents'] })).rejects.toThrow(/user modifications/);
    await remove({ hosts: ['agents'], force: true });
    expect(await fs.pathExists(at(SHARED))).toBe(false);
  }, 120_000);

  it('stays after Antigravity is removed first, and stops Codex without --force', async () => {
    await addCodex();
    await addAntigravity(project.dir, OPTIONS);
    const mine = await edit();
    await remove({ hosts: ['agents'] });
    expect(await read(SHARED)).toBe(mine);
    const before = await tree(project.dir);
    await expect(remove({ hosts: ['codex'] })).rejects.toThrow(/user modifications/);
    expect(await tree(project.dir)).toEqual(before);
    await remove({ hosts: ['codex'], force: true });
    expect(await fs.pathExists(at(SHARED))).toBe(false);
  }, 120_000);
});
