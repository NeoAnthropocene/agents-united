import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BackupRun } from '../src/core/backup.js';
import { codexHealth } from '../src/core/codex-doctor.js';
import { withEverySession } from '../src/core/codex-guard-entry.js';
import { isolateHome } from './helpers/isolated-home.js';
import { CODEX_RECORD, addCodex, linkDir, readRecord, remove, tree, update, useProject } from './helpers/codex-project.js';
import { CODEX_GUARD_FILE, CODEX_HOOKS_FILE, USER_HOOKS } from './helpers/codex-guarded.js';

/** ADR 0156 — what a review of the branch found in the wiring of the Codex guards. */

isolateHome();
const project = useProject();

const at = (rel: string): string => path.join(project.dir, ...rel.split('/'));
const text = (rel: string): Promise<string> => fs.readFile(at(rel), 'utf8');
const record = () => readRecord(project.dir, CODEX_RECORD);
const codexOnly = (options = {}) => remove({ hosts: ['codex'], ...options });
const boom = new Error('the disk is full');

let shipped: Buffer;
beforeAll(async () => { shipped = await fs.readFile(path.resolve('registry/hosts/codex/hooks/agents-universe-guard.cjs')); });

describe('a script that no record names and that is the shipped one', () => {
  it.each([true, false])('is ours, and without a flag keeps its switch (%s)', async on => {
    await fs.outputFile(at(CODEX_GUARD_FILE), withEverySession(shipped, on));
    await addCodex();
    expect((await text(CODEX_GUARD_FILE)).split('\n')[0]).toBe(`const everySession=${on};`);
    expect((await record()).codexGuard!.everySession).toBe(on);
    expect((await record()).projections![CODEX_GUARD_FILE]).toBeDefined();
  }, 60_000);

  it.each([[true, false], [false, 'project']] as const)('takes the typed answer (script %s, answer %j)', async (on, sessionGuard) => {
    await fs.outputFile(at(CODEX_GUARD_FILE), withEverySession(shipped, on));
    await addCodex({ sessionGuard });
    expect((await text(CODEX_GUARD_FILE)).split('\n')[0]).toBe(`const everySession=${!on};`);
  }, 60_000);
});

describe('hooks.json is written beside and renamed over', () => {
  /** Every write of a hooks.json, or of a file made for it, breaks off half way, as on a full disk. */
  function fullDisk(): void {
    const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      if (!path.basename(String(args[0])).includes('hooks.json') || String(args[0]).includes('.agents-universe-backup')) return real(...args);
      await real(args[0], String(args[1]).slice(0, 7));
      throw boom;
    }) as never);
  }

  it('so a full disk leaves the file of the user whole, and nothing beside it', async () => {
    await fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS);
    const before = await tree(project.dir);
    fullDisk();
    await expect(addCodex()).rejects.toThrow(boom.message);
    vi.mocked(fs.writeFile).mockRestore();
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);

  it('keeps the mode of the file', async () => {
    await fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS);
    await fs.chmod(at(CODEX_HOOKS_FILE), 0o640);
    const mode = (await fs.stat(at(CODEX_HOOKS_FILE))).mode;
    const chmod = vi.spyOn(fs, 'chmod');
    await addCodex();
    expect((await fs.stat(at(CODEX_HOOKS_FILE))).mode).toBe(mode);
    expect(chmod.mock.calls.map(call => call[1])).toContain(mode & 0o7777);
  }, 60_000);

  it('promises no copy where there is none', async () => {
    await fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS);
    const write = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    let broken = false;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      // The record is written last; from then on the disk takes no hooks.json back either.
      if (path.resolve(String(args[0])) === at(CODEX_RECORD)) broken = true;
      if (broken) throw boom;
      return write(...args);
    }) as never);
    const error = await new BackupRun().run(() => addCodex()).then(() => undefined, (failed: Error) => failed);
    vi.mocked(fs.writeFile).mockRestore();
    expect(error!.message).toContain(`could not be put back: ${CODEX_HOOKS_FILE}`);
    expect(error!.message).not.toMatch(/copy/i);
    // What stays is whole: the entries of the user and ours.
    expect(JSON.parse(await text(CODEX_HOOKS_FILE)).hooks.Stop).toHaveLength(1);
  }, 60_000);
});

describe('what only names our script is of the user', () => {
  const MENTIONS = `${JSON.stringify({
    hooks: {
      PreToolUse: [{ hooks: [{ type: 'command', command: `cat ${CODEX_GUARD_FILE}` }] }],
      PostToolUse: [{ hooks: [{ type: 'command', command: 'echo agents-universe-guard' }] }],
    },
  }, null, 2)}\n`;

  it('add puts our group beside it, doctor finds nothing, remove gives the file back', async () => {
    await fs.outputFile(at(CODEX_HOOKS_FILE), MENTIONS);
    await addCodex();
    expect(JSON.parse(await text(CODEX_HOOKS_FILE)).hooks.PreToolUse).toHaveLength(2);
    expect((await codexHealth(project.dir))!.findings).toEqual([]);
    await codexOnly();
    expect(await text(CODEX_HOOKS_FILE)).toBe(MENTIONS);
  }, 60_000);
});

describe('a hooks.json that we made', () => {
  it('still goes with remove after our entry was added to it again', async () => {
    await addCodex();
    await fs.writeFile(at(CODEX_HOOKS_FILE), '{}\n');
    await update(project.dir);
    await codexOnly();
    expect(await tree(project.dir)).toEqual([]);
  }, 60_000);
});

describe('a link in the place of the script', () => {
  it('is said by doctor with its own way on, never --force', async () => {
    await addCodex();
    await fs.remove(at(CODEX_GUARD_FILE));
    await fs.ensureDir(at('elsewhere'));
    await linkDir(at('elsewhere'), at(CODEX_GUARD_FILE));
    const { findings } = (await codexHealth(project.dir))!;
    expect(findings.map(finding => finding.message)).toEqual([
      'The guard script is a link. Put a file in its place or remove it, then run: agents update software-engineering',
    ]);
    expect(findings[0]!.fix).toBeUndefined();
  }, 60_000);
});

describe('a change between the plan and the write', () => {
  /** Runs `during` at the first write below the project, which is a role: the guard comes after the roles and Skills. */
  function atFirstWrite(during: () => Promise<unknown>): void {
    const real = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    let done = false;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      if (!done && String(args[0]).startsWith(project.dir) && !String(args[0]).includes('.agents-universe-backup')) {
        done = true;
        await during();
      }
      return real(...args);
    }) as never);
  }

  let temp = '';
  let older = '';
  beforeAll(async () => {
    temp = await fs.mkdtemp(path.join(os.tmpdir(), 'au-older-both-'));
    older = path.join(temp, 'registry');
    await fs.copy(path.resolve('registry'), older);
    await fs.appendFile(path.join(older, 'hosts/codex/hooks/agents-universe-guard.cjs'), '\n// an earlier release\n');
    await fs.appendFile(path.join(older, 'hosts/codex/agents/code-reviewer.md'), '\nAn older rule.\n');
  }, 120_000);
  afterAll(async () => { await fs.remove(temp); });

  const cases: Array<[string, () => Promise<unknown>, () => Promise<unknown>, string]> = [
    ['add, hooks.json', () => fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS), () => addCodex(), CODEX_HOOKS_FILE],
    ['add, the script', async () => {}, () => addCodex(), CODEX_GUARD_FILE],
    ['update, hooks.json', async () => { await addCodex({}, older); await fs.writeFile(at(CODEX_HOOKS_FILE), USER_HOOKS); }, () => update(project.dir), CODEX_HOOKS_FILE],
    ['update, the script', () => addCodex({}, older), () => update(project.dir), CODEX_GUARD_FILE],
  ];

  it.each(cases)('%s: nothing is written over', async (_label, arrange, act, rel) => {
    await arrange();
    const before = await tree(project.dir);
    const mine = '{"hooks":{}}\n';
    atFirstWrite(() => fs.outputFile(at(rel), mine));
    await expect(act()).rejects.toThrow(`${rel} changed while the command ran`);
    vi.mocked(fs.writeFile).mockRestore();
    expect(await text(rel)).toBe(mine);
    const others = (all: string[]): string[] => all.filter(line => line.startsWith('file ') && !line.startsWith(`file ${rel} `));
    expect(others(await tree(project.dir))).toEqual(others(before));
  }, 120_000);
});

describe('a folder link out of the project', () => {
  let outside = '';
  beforeAll(async () => { outside = await fs.mkdtemp(path.join(os.tmpdir(), 'au-outside-')); });
  afterAll(async () => { await fs.remove(outside); });

  const folders = ['.codex', '.codex/hooks'];

  it.each(folders)('%s: add is refused, and nothing outside changes', async folder => {
    await fs.emptyDir(outside);
    await fs.outputFile(path.join(outside, 'kept.txt'), 'kept');
    await fs.ensureDir(path.dirname(at(folder)));
    await linkDir(outside, at(folder));
    const before = [await tree(project.dir), await tree(outside)];
    await expect(addCodex()).rejects.toThrow(/outside/);
    expect([await tree(project.dir), await tree(outside)]).toEqual(before);
  }, 60_000);

  it.each(folders)('%s: update and remove of an install are refused, and nothing outside changes', async folder => {
    await addCodex();
    await fs.emptyDir(outside);
    await fs.copy(at(folder), outside);
    await fs.remove(at(folder));
    await linkDir(outside, at(folder));
    const before = [await tree(project.dir), await tree(outside)];
    for (const act of [() => update(project.dir, { sessionGuard: true }), () => codexOnly()]) {
      await expect(act()).rejects.toThrow(/outside/);
      expect([await tree(project.dir), await tree(outside)]).toEqual(before);
    }
  }, 120_000);
});
