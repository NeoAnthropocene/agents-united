import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it, vi } from 'vitest';
import { isolateHome } from './helpers/isolated-home.js';
import { addCodex, remove, tree, update, useProject } from './helpers/codex-project.js';
import { CODEX_GUARD_FILE, CODEX_HOOKS_FILE, USER_HOOKS, useOlderGuard } from './helpers/codex-guarded.js';

/** ADR 0156 — with the guards, a failure at any step of an install, update or removal still takes everything back. */

isolateHome();
const project = useProject();
const older = useOlderGuard();

const at = (rel: string): string => path.join(project.dir, ...rel.split('/'));
const boom = new Error('the disk said no');
const METHODS = ['writeFile', 'remove', 'unlink'] as const;
type Method = (typeof METHODS)[number];

/** Fails the `nth` call of an fs function (counted below the project, backups left out). Returns how often it was called. */
function failAt(method: Method, nth: number): () => number {
  const real = (fs[method] as (...args: unknown[]) => Promise<unknown>).bind(fs);
  let calls = 0;
  vi.spyOn(fs, method).mockImplementation((async (...args: unknown[]) => {
    const file = String(args[0]);
    if (file.startsWith(project.dir) && !file.includes('.agents-universe-backup') && ++calls === nth) throw boom;
    return real(...args);
  }) as never);
  return () => calls;
}

const edit = async (): Promise<void> => {
  await fs.appendFile(at(CODEX_GUARD_FILE), '// mine\n');
  await fs.writeFile(at(CODEX_HOOKS_FILE), (await fs.readFile(at(CODEX_HOOKS_FILE), 'utf8')).replace('"timeout": 30', '"timeout": 600'));
};
const userHooks = (): Promise<void> => fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS);

const CASES: Array<[string, { arrange: () => Promise<unknown>; act: () => Promise<unknown> }]> = [
  ['add', { arrange: async () => {}, act: () => addCodex() }],
  ['add over hooks of the user', { arrange: userHooks, act: () => addCodex() }],
  ['an update that renews the script and the entry', {
    arrange: async () => { await userHooks(); await addCodex({}, older.registry); await fs.writeFile(at(CODEX_HOOKS_FILE), USER_HOOKS); },
    act: () => update(project.dir),
  }],
  ['an update with --force over edits', { arrange: async () => { await userHooks(); await addCodex(); await edit(); }, act: () => update(project.dir, { force: true }) }],
  ['a removal', { arrange: () => addCodex(), act: () => remove({ hosts: ['codex'] }) }],
  ['a removal beside hooks of the user', { arrange: async () => { await userHooks(); await addCodex(); }, act: () => remove({ hosts: ['codex'] }) }],
  ['a removal with --force over edits', { arrange: async () => { await userHooks(); await addCodex(); await edit(); }, act: () => remove({ hosts: ['codex'], force: true }) }],
];

describe.each(CASES)('%s', (_label, { arrange, act }) => {
  it.each(METHODS)('that fails at any %s leaves the project as it was', async method => {
    await arrange();
    const calls = failAt(method, 0);
    await act();
    vi.mocked(fs[method]).mockRestore();
    const total = calls();

    for (let nth = 1; nth <= total; nth += 1) {
      await fs.emptyDir(project.dir);
      await arrange();
      const before = await tree(project.dir);
      failAt(method, nth);
      await expect(act(), `${method} ${nth} of ${total}`).rejects.toThrow(boom.message);
      vi.mocked(fs[method]).mockRestore();
      expect(await tree(project.dir), `${method} ${nth} of ${total}`).toEqual(before);
    }
  }, 900_000);
});
