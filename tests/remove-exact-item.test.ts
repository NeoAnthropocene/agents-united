import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import fs from 'fs-extra';
import { InstallEngine } from '../src/core/installer.js';
import { UninstallEngine } from '../src/core/uninstaller.js';

/** `agents remove <item>` takes that item only, never one whose name or files contain the same letters. */

let root: string;
let store: string;

const install = (name: string) => new InstallEngine().install(name, { targetDir: store, method: 'copy' });
const remove = (name: string, dryRun = false) => new UninstallEngine().uninstall(name, { targetDir: store, dryRun });
const has = (rel: string): Promise<boolean> => fs.pathExists(path.join(store, rel));
const recorded = async (): Promise<string[]> => Object.keys((await fs.readJson(path.join(store, 'agents-universe.json'))).files).sort();

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'remove-exact-'));
  store = path.join(root, '.agents');
});

afterEach(async () => {
  await fs.remove(root);
});

describe('remove of a single item', () => {
  it.each([
    ['test', 'skills/workflow-test/', ['test-driven-development', 'react-best-practices']],
    ['handoff', 'skills/handoff/', ['design-handoff-spec']],
    ['workflow-spec', 'skills/workflow-spec/', ['workflow-spec-panel']],
    ['orchestrator-design', 'agents/orchestrator-design.md', ['design-handoff-spec', 'subagent-design-ops-lead']],
  ])('%s leaves every other item whole', async (name, prefix, others) => {
    for (const other of others) await install(other);
    const before = await recorded();
    await install(name);
    const own = (await recorded()).filter(file => file.startsWith(prefix));
    expect(own.length).toBeGreaterThan(0);

    expect((await remove(name, true)).removed.sort()).toEqual(own);
    expect((await remove(name)).removed.sort()).toEqual(own);

    expect(await recorded()).toEqual(before);
    for (const file of before) expect(await has(file), file).toBe(true);
    for (const file of own) expect(await has(file), file).toBe(false);
  });

  it('is an error when only an item with a longer name is there', async () => {
    await install('design-handoff-spec');
    const before = await recorded();
    await expect(remove('handoff')).rejects.toThrow('No installed assets found matching "handoff"');
    expect(await recorded()).toEqual(before);
  });

  it('still finds a workflow that an earlier release kept as a workflow file', async () => {
    await install('handoff');
    const lockPath = path.join(store, 'agents-universe.json');
    const lock = await fs.readJson(lockPath);
    await fs.outputFile(path.join(store, 'workflows/workflow-test.md'), 'old');
    // An earlier release wrote no owner for a single item.
    lock.files['workflows/workflow-test.md'] = { method: 'copy', hash: `sha256:${createHash('sha256').update('old').digest('hex')}` };
    await fs.writeJson(lockPath, lock);
    expect((await remove('test', true)).removed).toEqual(['workflows/workflow-test.md']);
  });
});
