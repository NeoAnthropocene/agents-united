/**
 * A carry-over that stops halfway (ADR 0132): every write it makes is failed once, in turn. At each stop the settings and role files
 * only name guard scripts that exist, and the next run ends where an uninterrupted one does.
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { carryOver } from '../src/core/carry-over.js';
import { formerInstall, formerLeft, tree, type Install, type Kind } from './helpers/former-name.js';

const ROOT = path.join(os.tmpdir(), `agents-universe-carry-over-stopped-${process.pid}`);
const STATE: Record<Kind, string> = { claude: 'ws/.claude/.agents-united', cline: 'ws/.agents', agy: 'ws/.agents', global: 'home/.claude/.agents-united' };
const WRITES = ['writeFile', 'rename', 'remove'] as const;

beforeEach(async () => fs.remove(ROOT));
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(ROOT);
});

async function prepare(kind: Kind): Promise<{ install: Install; stateDir: string }> {
  const install = await formerInstall(path.join(ROOT, kind), kind);
  vi.spyOn(os, 'homedir').mockReturnValue(install.home);
  return { install, stateDir: path.join(install.root, STATE[kind]) };
}

/** Fail the `stopAt`th write; returns how many writes were asked for. */
function failAt(stopAt: number): () => number {
  let count = 0;
  for (const name of WRITES) {
    const real = (fs[name] as (...args: unknown[]) => Promise<unknown>).bind(fs);
    vi.spyOn(fs, name).mockImplementation((async (...args: unknown[]) => {
      count += 1;
      if (count === stopAt) throw new Error('stopped here');
      return real(...args);
    }) as never);
  }
  return () => count;
}

/** Every script a settings, role or hooks file runs from the hooks folders is there. */
async function guardsInPlace(install: Install): Promise<void> {
  for (const [file, text] of await tree(install.root)) {
    if (!/(settings(\.local)?|\.agents\/hooks)\.json$|agents\/[\w-]+\.md$/.test(file)) continue;
    const base = file.startsWith('home/') ? install.home : install.ws;
    const named = file.endsWith('.agents/hooks.json')
      ? [...text.matchAll(/hooks\/([\w-]+\.js)/g)].map((match) => `.agents/hooks/${match[1]}`)
      : [...text.replace(/\\\\/g, '/').matchAll(/\.claude\/hooks\/[\w-]+\.js/g)].map((match) => match[0]);
    for (const script of named) expect(await fs.pathExists(path.join(base, script)), `${file} runs ${script}`).toBe(true);
  }
}

const withoutDates = (files: Map<string, string>): Map<string, string> => new Map([...files].map(([file, text]) => [file, text.replace(/"\d{4}-\d\d-\d\dT[\d:.]+Z"/g, '""')]));

describe.each(['claude', 'cline', 'agy', 'global'] as Kind[])('a carry-over of a %s install stopped halfway', (kind) => {
  it('keeps every guard and is finished by the next run', async () => {
    const whole = await prepare(kind);
    const count = failAt(0);
    await carryOver(whole.stateDir);
    const writes = count();
    vi.restoreAllMocks();
    const wanted = withoutDates(await tree(whole.install.root));
    expect(await formerLeft(whole.install.root)).toEqual([]);

    for (let stopAt = 1; stopAt <= writes; stopAt += 1) {
      const { install, stateDir } = await prepare(kind);
      failAt(stopAt);
      await expect(carryOver(stateDir)).rejects.toThrow('stopped here');
      vi.restoreAllMocks();
      vi.spyOn(os, 'homedir').mockReturnValue(install.home);
      await guardsInPlace(install);
      await carryOver(stateDir);
      expect(withoutDates(await tree(install.root)), `stopped at write ${stopAt} of ${writes}`).toEqual(wanted);
    }
  }, 120000);
});
