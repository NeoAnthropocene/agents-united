import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { isolateHome } from './helpers/isolated-home.js';
import { CODEX_RECORD, STORE_RECORD, addAntigravity, addCodex, linkDir, remove, tree, update, useProject } from './helpers/codex-project.js';

/** ADR 0156 — an install, update or removal that fails in the middle takes everything back. */

isolateHome();
const project = useProject();

const at = (rel: string): string => path.join(project.dir, ...rel.split('/'));
const boom = new Error('the disk said no');

let temp = '';
let older = '';
beforeAll(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'au-older-'));
  older = path.join(temp, 'registry');
  await fs.copy(path.resolve('registry'), older);
  await fs.appendFile(path.join(older, 'skills/test-driven-development/SKILL.md'), '\nAn older line.\n');
  await fs.appendFile(path.join(older, 'hosts/codex/agents/code-reviewer.md'), '\nAn older rule.\n');
  await fs.outputFile(path.join(older, 'skills/test-driven-development/references/old-note.md'), 'dropped later\n');
}, 120_000);
afterAll(async () => { await fs.remove(temp); });

type Method = 'writeFile' | 'remove' | 'unlink';

/** Fails the `nth` call of an fs function (counted below the project, backups left out), once. Returns how often it was called. */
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

/** How often `method` is called by `work`, which is then undone by `reset`. */
async function count(method: Method, work: () => Promise<unknown>): Promise<number> {
  const calls = failAt(method, 0);
  await work();
  vi.mocked(fs[method]).mockRestore();
  return calls();
}

interface Case {
  arrange: () => Promise<unknown>;
  act: () => Promise<unknown>;
  method: Method;
}

const CASES: Array<[string, Case]> = [
  ['an install beside Antigravity links', { arrange: () => addAntigravity(project.dir, { method: 'symlink', nativeLane: false }, older), act: () => addCodex(), method: 'writeFile' }],
  ['an install with --force over the files of the user', {
    arrange: async () => {
      await fs.outputFile(at('.codex/agents/code-reviewer.toml'), 'mine');
      await fs.outputFile(at('.agents/skills/test-driven-development/SKILL.md'), 'mine');
    },
    act: () => addCodex({ force: true }),
    method: 'writeFile',
  }],
  ['an update beside Antigravity', {
    arrange: async () => { await addAntigravity(project.dir, { method: 'copy' }, older); await addCodex({}, older); },
    act: () => addCodex(),
    method: 'writeFile',
  }],
  ['a removal', { arrange: async () => { await addAntigravity(project.dir, { method: 'copy' }); await addCodex(); }, act: () => remove({ hosts: ['codex'] }), method: 'remove' }],
];

describe.each(CASES)('%s', (_label, { arrange, act, method }) => {
  it.each(['first', 'middle', 'last'] as const)('that fails at the %s write leaves the project as it was', async where => {
    // Counted on a first arrangement, which is then made again: an install holds links that a copy would not keep.
    await arrange();
    const total = await count(method, act);
    expect(total).toBeGreaterThan(0);
    await fs.emptyDir(project.dir);
    await arrange();
    const before = await tree(project.dir);

    failAt(method, where === 'first' ? 1 : where === 'last' ? total : Math.ceil(total / 2));
    await expect(act()).rejects.toBe(boom);
    vi.mocked(fs[method]).mockRestore();
    expect(await tree(project.dir)).toEqual(before);
  }, 180_000);
});

describe('other failures', () => {
  it('a folder in the place of a later file: everything else is taken back', async () => {
    const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    const blocked = at('.codex/agents/repo-index.toml');
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      await fs.ensureDir(blocked);
      return real(...args);
    }) as never);
    await expect(addCodex()).rejects.toThrow(/EISDIR|EPERM|EACCES/);
    vi.mocked(fs.writeFile).mockRestore();
    expect((await tree(project.dir)).filter(line => !line.startsWith('dir '))).toEqual([]);
    expect(await fs.pathExists(at('.agents'))).toBe(false);
  }, 60_000);

  it('a failure while the record of Antigravity is written takes the Codex record back too', async () => {
    await addAntigravity(project.dir, { method: 'symlink', nativeLane: false }, older);
    const before = await tree(project.dir);
    for (const record of [STORE_RECORD, CODEX_RECORD]) {
      const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
      let failed = false;
      vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
        if (!failed && path.resolve(String(args[0])) === at(record)) {
          failed = true;
          throw boom;
        }
        return real(...args);
      }) as never);
      await expect(addCodex()).rejects.toBe(boom);
      vi.mocked(fs.writeFile).mockRestore();
      expect(await tree(project.dir), record).toEqual(before);
    }
  }, 120_000);

  /** Lets `during` happen at the first write below the project, then fails that write. */
  async function failAfter(during: () => Promise<unknown>, act: () => Promise<unknown>): Promise<void> {
    const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    let done = false;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      if (done || String(args[0]).includes('.agents-universe-backup')) return real(...args);
      done = true;
      await during();
      throw boom;
    }) as never);
    await expect(act()).rejects.toBe(boom);
    vi.mocked(fs.writeFile).mockRestore();
  }

  const LATE = '.codex/agents/repo-index.toml';

  it('a file that appears at a path the run had not reached stays', async () => {
    await failAfter(() => fs.outputFile(at(LATE), 'foreign'), () => addCodex());
    expect(await fs.readFile(at(LATE), 'utf8')).toBe('foreign');
    expect((await tree(project.dir)).filter(line => !line.startsWith('dir '))).toHaveLength(1);
  }, 60_000);

  it('a file of the user that changes at a path the run had not reached stays changed', async () => {
    await fs.outputFile(at(LATE), 'mine');
    await failAfter(() => fs.outputFile(at(LATE), 'mine, and more'), () => addCodex({ force: true }));
    expect(await fs.readFile(at(LATE), 'utf8')).toBe('mine, and more');
  }, 60_000);

  it('a file of the user that changed before the run reached it comes back as it was then', async () => {
    await fs.outputFile(at(LATE), 'mine');
    const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    let changed = false;
    let wrote = false;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      const file = path.resolve(String(args[0]));
      if (file.includes('.agents-universe-backup')) return real(...args);
      if (!changed) {
        changed = true;
        await real(at(LATE), 'mine, and more');
      }
      // The record is written last, after every file of the package.
      if (file === at(CODEX_RECORD)) throw boom;
      wrote ||= file === at(LATE);
      return real(...args);
    }) as never);
    await expect(addCodex({ force: true })).rejects.toBe(boom);
    vi.mocked(fs.writeFile).mockRestore();
    expect(wrote).toBe(true);
    expect(await fs.readFile(at(LATE), 'utf8')).toBe('mine, and more');
  }, 60_000);

  it('a write that fails half way is restored', async () => {
    const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    await fs.outputFile(at(LATE), 'mine');
    let done = false;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      if (done || path.resolve(String(args[0])) !== at(LATE)) return real(...args);
      done = true;
      // The first bytes of what was to be written: only such a piece is known as ours.
      await real(args[0], (args[1] as string).slice(0, 20));
      throw boom;
    }) as never);
    await expect(addCodex({ force: true })).rejects.toBe(boom);
    vi.mocked(fs.writeFile).mockRestore();
    expect(await fs.readFile(at(LATE), 'utf8')).toBe('mine');
  }, 60_000);

  it('a link that could not be unlinked keeps what is behind it, also empty folders', async () => {
    // A folder inside a Skill that the install writes into.
    const deep = (await addCodex({ dryRun: true })).projections.map(entry => entry.path.split('/')).find(parts => parts[1] === 'skills' && parts.length > 4)!;
    const [, , skill, folder] = deep as [string, string, string, string];
    const mine = path.join(project.dir, 'mine');
    await fs.ensureDir(path.join(mine, folder));
    await fs.ensureDir(at('.agents/skills'));
    const link = at(`.agents/skills/${skill}`);
    await linkDir(mine, link);
    const before = await tree(project.dir);

    const unlink = fs.unlink.bind(fs) as (...args: unknown[]) => Promise<void>;
    vi.spyOn(fs, 'unlink').mockImplementation((async (...args: unknown[]) => {
      if (path.resolve(String(args[0])) === link) throw boom;
      return unlink(...args);
    }) as never);
    await expect(addCodex({ force: true })).rejects.toBe(boom);
    vi.mocked(fs.unlink).mockRestore();
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);

  it('names what could not be put back, and keeps its copy', async () => {
    await fs.outputFile(at('.codex/agents/backend-architect.toml'), 'mine');
    const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    let calls = 0;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      const file = path.resolve(String(args[0]));
      if (file === at('.codex/agents/backend-architect.toml') && ++calls > 1) throw boom;
      if (file === at(CODEX_RECORD)) throw boom;
      return real(...args);
    }) as never);
    await expect(addCodex({ force: true })).rejects.toThrow(/could not be put back.*\.codex\/agents\/backend-architect\.toml/s);
    vi.mocked(fs.writeFile).mockRestore();
    const runs = (await fs.readdir(at('.agents-universe-backup'))).filter(name => name !== '.gitignore');
    expect(await fs.readFile(at(`.agents-universe-backup/${runs[0]}/.codex/agents/backend-architect.toml`), 'utf8')).toBe('mine');
  }, 60_000);

  it('an update that fails is taken back, and the command sees the error', async () => {
    await addCodex({}, older);
    const before = await tree(project.dir);
    failAt('writeFile', 2);
    await expect(update(project.dir)).rejects.toThrow(boom.message);
    vi.mocked(fs.writeFile).mockRestore();
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);
});
