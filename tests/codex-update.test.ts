import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { InventoryScanner } from '../src/core/inventory.js';
import { RegistryResolver } from '../src/core/registry.js';
import { isolateHome } from './helpers/isolated-home.js';
import { BUNDLE, CODEX_RECORD, STORE_RECORD, addAntigravity, addCodex, readRecord, tree, update, useProject } from './helpers/codex-project.js';

/** ADR 0156 — `update` of the native Codex package. */

isolateHome();
const project = useProject();

const at = (rel: string): string => path.join(project.dir, ...rel.split('/'));
const read = (rel: string): Promise<string> => fs.readFile(at(rel), 'utf8');
const ROLE = '.codex/agents/code-reviewer.toml';
const LEFT = '.agents/skills/zz-dropped/SKILL.md';

/** An older release: other role text and a Skill that the new one no longer has. */
let temp = '';
let older = '';
beforeAll(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'au-older-'));
  older = path.join(temp, 'registry');
  await fs.copy(path.resolve('registry'), older);
  await fs.appendFile(path.join(older, 'hosts/codex/agents/code-reviewer.md'), '\nAn older rule.\n');
  await fs.outputFile(path.join(older, 'skills/zz-dropped/SKILL.md'), '---\nname: zz-dropped\ndescription: Gone soon.\n---\n\nText.\n');
  const manifest = await fs.readJson(path.join(older, 'bundles.json'));
  const bundles = manifest.bundles ?? manifest;
  const bundle = (Array.isArray(bundles) ? bundles.find((b: { id?: string; name?: string }) => b.id === BUNDLE || b.name === BUNDLE) : bundles[BUNDLE]);
  bundle.skills = [...bundle.skills, 'zz-dropped'];
  bundle.version = '0.0.1';
  await fs.writeJson(path.join(older, 'bundles.json'), manifest, { spaces: 2 });
}, 120_000);
afterAll(async () => { await fs.remove(temp); });

describe('update', () => {
  it('finds a Codex record on its own', async () => {
    await addCodex({}, older);
    const inventory = await new InventoryScanner().scan({ cwd: project.dir, scope: 'project' });
    expect(inventory.records.map(record => [record.name, record.host, record.type])).toEqual([[BUNDLE, 'codex', 'bundle']]);
    expect(inventory.records[0]!.fileCount).toBeGreaterThan(40);
    expect(inventory.records[0]!.driftStatus).toBe('outdated');
  }, 60_000);

  it('writes the new text and takes out a Skill that was dropped', async () => {
    await addCodex({}, older);
    expect(await read(ROLE)).toContain('An older rule.');
    const result = await update(project.dir);
    expect(result.updated.map(record => record.host)).toEqual(['codex']);
    expect(await read(ROLE)).not.toContain('An older rule.');
    expect(await fs.pathExists(at('.agents/skills/zz-dropped'))).toBe(false);
    const record = await readRecord(project.dir, CODEX_RECORD);
    expect(record.projections![LEFT]).toBeUndefined();
    expect(record.installed.skills).not.toContain('zz-dropped');
    expect(record.bundleVersions![BUNDLE]).not.toBe('0.0.1');
  }, 60_000);

  it('writes the record once, inside the run, with the new version', async () => {
    await addCodex({}, older);
    const writes = vi.spyOn(fs, 'writeFile');
    await update(project.dir);
    const written = writes.mock.calls.filter(call => path.resolve(String(call[0])) === at(CODEX_RECORD));
    writes.mockRestore();
    expect(written).toHaveLength(1);
    const current = (await new RegistryResolver().getBundle(BUNDLE))!.version;
    expect((await readRecord(project.dir, CODEX_RECORD)).bundleVersions![BUNDLE]).toBe(current);
  }, 60_000);

  it('a dry run changes nothing', async () => {
    await addCodex({}, older);
    const before = await tree(project.dir);
    const result = await update(project.dir, { dryRun: true });
    expect(result.projections.map(entry => entry.path)).toContain(ROLE);
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);

  it('leaves an edited role and names it; --force saves it first', async () => {
    await addCodex({}, older);
    await fs.appendFile(at(ROLE), '# mine\n');
    const mine = await read(ROLE);
    const before = await tree(project.dir);
    const result = await update(project.dir);
    expect(result.updated).toEqual([]);
    expect(result.skipped.map(entry => entry.reason).join()).toContain(ROLE);
    expect(await tree(project.dir)).toEqual(before);
    await update(project.dir, { force: true });
    expect(await read(ROLE)).not.toContain('An older rule.');
    const runs = (await fs.readdir(at('.agents-universe-backup'))).filter(name => name !== '.gitignore');
    expect(await read(`.agents-universe-backup/${runs[0]}/${ROLE}`)).toBe(mine);
  }, 60_000);

  it('the old row stays the old row', async () => {
    await addAntigravity(project.dir, { fanout: ['codex'], method: 'copy' });
    await update(project.dir);
    expect(await fs.pathExists(at(CODEX_RECORD))).toBe(false);
    expect(await fs.pathExists(at('.codex'))).toBe(false);
    expect((await readRecord(project.dir, STORE_RECORD)).fanout).toContain('codex');
  }, 60_000);
});
