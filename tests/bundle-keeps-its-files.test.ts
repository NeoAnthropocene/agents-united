import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { InstallEngine } from '../src/core/installer.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import { DoctorEngine } from '../src/core/doctor.js';
import type { BundlesManifest, LockfileManifest } from '../src/core/types.js';

/** ADR 0145: an installed Bundle keeps every file its own install writes until it is removed itself, whoever else came or went. */

const manifest = fs.readJsonSync(path.resolve('registry/bundles.json')) as BundlesManifest;
const ADDONS = Object.values(manifest.bundles).filter(bundle => bundle.parentBundle && bundle.status !== 'under-construction')
  .map(bundle => [bundle.name, manifest.bundles[bundle.parentBundle!]!.name] as const);
let root: string;

const stateOf = (where: string): string => path.join(where, '.claude/.agents-universe');
const lockPath = (where: string): string => path.join(stateOf(where), 'agents-universe.json');
const lockOf = (where = root): Promise<LockfileManifest> => fs.readJson(lockPath(where));
const add = (name: string, where = root) =>
  new InstallEngine().install(name, { targetDir: stateOf(where), scope: 'project', method: 'copy', fanout: ['claude'], claudeNativeLane: true });
const remove = (name: string, dryRun = false) => new UninstallEngine().uninstall(name, { targetDir: stateOf(root), scope: 'project', dryRun });
const unwritten = async () => (await DoctorEngine.runDoctor(stateOf(root), undefined, { screen: true })).findings!.filter(finding => finding.kind === 'unwritten');

async function seen(where = root): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(file);
      else if (entry.name !== 'agents-universe.json') found[path.relative(where, file).split(path.sep).join('/')] = createHash('sha256').update(await fs.readFile(file)).digest('hex');
    }
  };
  await walk(path.join(where, '.claude'));
  return Object.fromEntries(Object.entries(found).sort(([a], [b]) => a.localeCompare(b)));
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'bundle-keeps-'));
});

afterEach(async () => {
  await fs.remove(root);
});

describe('a Bundle that has a parent Bundle', () => {
  it('there are 24 of them', () => {
    expect(ADDONS).toHaveLength(24);
  });

  it.each(ADDONS)('%s is whole after %s goes, in both orders, and leaves nothing behind', async (addon, parent) => {
    const alone = path.join(root, 'alone');
    await add(addon, alone);
    const own = await seen(alone);
    await fs.remove(alone);
    for (const order of [[addon, parent], [parent, addon]]) {
      for (const name of order) await add(name);
      const planned = await remove(parent, true);
      const done = await remove(parent);
      expect([...new Set(planned.removed)].sort()).toEqual([...new Set(done.removed)].sort());
      expect(await seen()).toEqual(own);
      const lock = await lockOf();
      expect(lock.installed.bundles).toEqual([addon]);
      for (const file of ['agents', 'skills'] as const) {
        const keys = new Set(Object.keys(lock.files).filter(key => key.startsWith(`${file}/`)).map(key => key.split('/')[1]));
        // `generative-ui` is listed, but Claude Code cannot run it, so it has no file (ADR 0153).
        expect(lock.installed[file].filter((name: string) => name !== 'generative-ui').sort()).toEqual([...keys].sort());
      }
      await remove(addon);
      expect(await seen()).toEqual({});
    }
  }, 240_000);

  it('is whole after another Bundle with the same parent goes', async () => {
    await add('qa-automation', path.join(root, 'alone'));
    const own = await seen(path.join(root, 'alone'));
    await add('devops-engineering');
    await add('qa-automation');
    await remove('devops-engineering');
    expect(await seen()).toEqual(own);
  }, 240_000);
});

describe('a Bundle that an earlier version took files from', () => {
  /** What the earlier version left after `remove` of the parent: neither the files nor their records. */
  async function loseInherited(addon: string): Promise<number> {
    const declared = manifest.bundles[addon]!;
    const lock = await lockOf();
    const keeps = (key: string): boolean => {
      const [folder, name] = key.split('/');
      return folder === 'rules' || [declared.orchestrator, ...(declared.agents ?? []), ...(declared.skills ?? [])].includes(name!);
    };
    let lost = 0;
    for (const [rel, record] of Object.entries(lock.projections!)) {
      if (!record.canonical || keeps(record.canonical)) continue;
      await fs.remove(path.join(root, rel));
      delete lock.projections![rel];
      lost++;
    }
    for (const key of Object.keys(lock.files)) {
      if (keeps(key)) continue;
      await fs.remove(path.join(stateOf(root), key));
      delete lock.files[key];
    }
    await fs.writeJson(lockPath(root), lock);
    return lost;
  }

  it('the doctor counts them, and a plain update brings them back', async () => {
    await add('devops-engineering');
    const whole = await seen();
    expect(await unwritten()).toEqual([]);
    const lost = await loseInherited('devops-engineering');
    expect(lost).toBeGreaterThan(100);
    const [finding, ...more] = await unwritten();
    expect(more).toEqual([]);
    expect(finding!.message).toContain(`${lost} files of devops-engineering are not installed for Claude Code`);
    expect(finding!.fix).toBe('agents update');
    await new UpdateEngine().update('__all__', { cwd: root, scope: 'project' });
    expect(await seen()).toEqual(whole);
    expect(await unwritten()).toEqual([]);
  }, 240_000);

  it('a file that the user deleted is a missing file, not one of these', async () => {
    await add('devops-engineering');
    await fs.remove(path.join(root, '.claude/skills/backend-api-design'));
    expect(await unwritten()).toEqual([]);
    const all = (await DoctorEngine.runDoctor(stateOf(root), undefined, { screen: true })).findings!;
    expect(all.some(finding => finding.kind === 'missing' && finding.item === '.claude/skills/backend-api-design/SKILL.md')).toBe(true);
  }, 120_000);
});
