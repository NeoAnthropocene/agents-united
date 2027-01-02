import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it, vi } from 'vitest';
import { BackupRun } from '../src/core/backup.js';
import { codexHealth } from '../src/core/codex-doctor.js';
import { CODEX_GUARD_COMMAND, CODEX_GUARD_HOOK, withEverySession } from '../src/core/codex-guard-entry.js';
import { planCodexRemoval } from '../src/core/codex-install.js';
import { codexStateDir } from '../src/core/state-dir.js';
import { isolateHome } from './helpers/isolated-home.js';
import {
  CODEX_RECORD, STORE_RECORD, addAntigravity, addCodex, readRecord, remove, tree, update, useProject,
} from './helpers/codex-project.js';
import { CODEX_GUARD_FILE, CODEX_HOOKS_FILE, USER_HOOKS, deadHooks, useOlderGuard } from './helpers/codex-guarded.js';
import { CODEX_TRUST_AGAIN } from '../src/core/codex-guard-view.js';

/** ADR 0156 — the last repairs of the installer side of the Codex guards. */

isolateHome();
const project = useProject();
const older = useOlderGuard();

const at = (rel: string): string => path.join(project.dir, ...rel.split('/'));
const text = (rel: string): Promise<string> => fs.readFile(at(rel), 'utf8');
const record = () => readRecord(project.dir, CODEX_RECORD);
const codexOnly = (options = {}) => remove({ hosts: ['codex'], ...options });
const boom = new Error('the disk said no');
// Read here: in a test the current folder is the project.
const SCRIPT = fs.readFileSync(path.resolve('registry/hosts/codex/hooks/agents-universe-guard.cjs'));
const shipped = (on: boolean): Buffer => withEverySession(SCRIPT, on);
const readHooks = async () => (await fs.readJson(at(CODEX_HOOKS_FILE))).hooks as Record<string, unknown[]>;
const writeHooks = (hooks: unknown): Promise<void> => fs.writeJson(at(CODEX_HOOKS_FILE), { hooks }, { spaces: 2 });
const mention = { hooks: [{ type: 'command', command: 'echo mine' }] };

describe('the group that the record names', () => {
  async function tamper(group: unknown): Promise<void> {
    const lock = await record();
    lock.codexGuard!.group = group as Record<string, unknown>;
    await fs.writeJson(at(CODEX_RECORD), lock, { spaces: 2 });
  }

  it.each([
    ['remove', () => codexOnly()],
    ['update', () => update(project.dir)],
  ])('has to run our script, or %s changes nothing', async (_label, act) => {
    const theirs = { hooks: [{ type: 'command', command: 'echo agents-universe-guard' }] };
    await addCodex();
    await writeHooks({ PreToolUse: [theirs] });
    await tamper(theirs);
    const before = await tree(project.dir);
    await expect(act()).rejects.toThrow(/codexGuard|cannot be used/);
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);

  // Our entry is edited, so that the shipped group is nowhere in the file and the recorded one is read.
  const edited = { ...CODEX_GUARD_HOOK.group, hooks: [{ type: 'command', command: CODEX_GUARD_COMMAND, timeout: 3 }] };
  const hooksFile = (...groups: unknown[]): string => `{"hooks":{"PreToolUse":[${groups.map(group => JSON.stringify(group)).join(',')}]}}\n`;

  it('does not make another group ours by a command that stands in it', async () => {
    await addCodex();
    await fs.writeFile(at(CODEX_HOOKS_FILE), hooksFile(mention, edited));
    await tamper({ ...edited, hooks: [...edited.hooks, ...mention.hooks] });
    await codexOnly({ force: true });
    expect(await text(CODEX_HOOKS_FILE)).toBe(hooksFile(mention));
  }, 60_000);

  it('cannot be a group of the user\'s, also where our own entry was edited', async () => {
    await addCodex();
    await fs.writeFile(at(CODEX_HOOKS_FILE), hooksFile(mention, edited));
    await tamper(mention);
    await expect(codexOnly({ force: true })).rejects.toThrow(/codexGuard|cannot be used/);
    expect(await text(CODEX_HOOKS_FILE)).toBe(hooksFile(mention, edited));
  }, 60_000);
});

describe('a hooks.json that holds nothing', () => {
  it.each(['', '\n', '  \r\n\t\n', '\uFEFF  \n'])('does not stop remove, and stays: %j', async mine => {
    await addCodex();
    await fs.writeFile(at(CODEX_HOOKS_FILE), mine);
    await codexOnly({ dryRun: true });
    await codexOnly();
    expect(await text(CODEX_HOOKS_FILE)).toBe(mine);
    expect(await fs.pathExists(at(CODEX_GUARD_FILE))).toBe(false);
  }, 60_000);
});

describe('a group of the user\'s that moves up', () => {
  const edited = { ...CODEX_GUARD_HOOK.group, hooks: [{ type: 'command', command: CODEX_GUARD_COMMAND, timeout: 3 }] };
  const noted = (result: { projections?: Array<{ path: string; warnings: string[] }> }): string[] =>
    result.projections!.filter(entry => entry.path === CODEX_HOOKS_FILE).flatMap(entry => entry.warnings);
  const moving: Array<[string, Record<string, unknown[]>]> = [
    ['after our edited group in PreToolUse', { PreToolUse: [edited, mention] }],
    ['after our group under Stop', { Stop: [CODEX_GUARD_HOOK.group, mention] }],
  ];

  it.each(moving)('%s: a forced update and a forced remove say so', async (_label, hooks) => {
    await addCodex();
    await writeHooks(hooks);
    expect(noted(await update(project.dir, { force: true }))).toContain(CODEX_TRUST_AGAIN);
    await writeHooks(hooks);
    expect((await codexOnly({ force: true })).codexNotes).toContain(CODEX_TRUST_AGAIN);
  }, 60_000);

  it('a plain remove says so for another event too', async () => {
    await addCodex();
    await writeHooks({ Stop: [CODEX_GUARD_HOOK.group, mention] });
    expect((await codexOnly()).codexNotes).toContain(CODEX_TRUST_AGAIN);
  }, 60_000);

  it('says nothing where none stands after ours', async () => {
    await addCodex();
    await writeHooks({ PreToolUse: [mention, edited], Stop: [mention] });
    expect(noted(await update(project.dir, { force: true }))).not.toContain(CODEX_TRUST_AGAIN);
    await writeHooks({ PreToolUse: [mention, edited], Stop: [mention] });
    expect((await codexOnly({ force: true })).codexNotes ?? []).not.toContain(CODEX_TRUST_AGAIN);
  }, 60_000);

  it('says nothing at a plain run that moves nothing', async () => {
    await addCodex();
    await writeHooks({ PreToolUse: [CODEX_GUARD_HOOK.group, mention] });
    expect(noted(await update(project.dir))).not.toContain(CODEX_TRUST_AGAIN);
    expect(noted(await addCodex())).not.toContain(CODEX_TRUST_AGAIN);
  }, 60_000);
});

describe('a rollback puts back only what the run left', () => {
  const MINE = '{"hooks":{"Stop":[]}}\n';

  /** `edit` lands right after the first look at `rel` once the run writes: between the journal and the check. */
  function editAfterFirstRead(rel: string, edit: string): void {
    const read = fs.readFile.bind(fs) as (...args: unknown[]) => Promise<unknown>;
    let done = false;
    vi.spyOn(fs, 'readFile').mockImplementation((async (...args: unknown[]) => {
      const bytes = await read(...args);
      if (!done && path.resolve(String(args[0])) === at(rel)) {
        done = true;
        await fs.writeFile(at(rel), edit);
      }
      return bytes;
    }) as never);
  }

  it.each([
    // With hooks of the user's the file stays and is written; without them it is deleted.
    ['a write of hooks.json', CODEX_HOOKS_FILE, USER_HOOKS],
    ['a delete of hooks.json', CODEX_HOOKS_FILE, undefined],
    ['a delete of the script', CODEX_GUARD_FILE, undefined],
  ])('%s: an edit that the check finds stays', async (_label, rel, theirs) => {
    if (theirs) await fs.outputFile(at(CODEX_HOOKS_FILE), theirs);
    await addCodex();
    const plan = (await planCodexRemoval(codexStateDir(project.dir), 'software-engineering', {}))!;
    editAfterFirstRead(rel, MINE);
    await expect(plan.run(false)).rejects.toThrow(`${rel} changed while the command ran`);
    vi.mocked(fs.readFile).mockRestore();
    expect(await text(rel)).toBe(MINE);
  }, 60_000);

  /** At the write of `trigger`, the user changes `rel`, and the write fails. */
  function userThenFailure(trigger: string, during: () => Promise<unknown>): void {
    const write = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    let done = false;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      if (!done && path.resolve(String(args[0])) === at(trigger)) {
        done = true;
        await during();
        throw boom;
      }
      return write(...args);
    }) as never);
  }

  const failed = async (act: () => Promise<unknown>): Promise<string> => {
    const error = await new BackupRun().run(act).then(() => undefined, (thrown: Error) => thrown);
    vi.restoreAllMocks();
    vi.spyOn(process, 'cwd').mockReturnValue(project.dir);
    return error!.message;
  };

  it.each(['.codex/agents/code-reviewer.toml', CODEX_GUARD_FILE, CODEX_HOOKS_FILE])('a write of %s that the user changed afterwards stays, and is named', async rel => {
    userThenFailure(CODEX_RECORD, () => fs.writeFile(at(rel), MINE));
    const message = await failed(() => addCodex());
    expect(await text(rel)).toBe(MINE);
    expect(message).toContain(`${rel} (changed while the command ran, and left as it is)`);
    expect(message).not.toContain('Nothing was changed');
  }, 60_000);

  it('a delete that the user filled again afterwards stays, and is named', async () => {
    await fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS);
    await addAntigravity(project.dir, { method: 'copy' });
    await addCodex({}, older.registry);
    const drop = fs.remove.bind(fs) as (file: string) => Promise<void>;
    vi.spyOn(fs, 'remove').mockImplementation((async (file: string) => {
      if (path.resolve(file) !== at(CODEX_RECORD)) return drop(file);
      await fs.outputFile(at(CODEX_GUARD_FILE), MINE);
      throw boom;
    }) as never);
    const message = await failed(() => codexOnly());
    expect(await text(CODEX_GUARD_FILE)).toBe(MINE);
    expect(message).toContain(`${CODEX_GUARD_FILE} (changed while the command ran, and left as it is)`);
  }, 120_000);

  it('a record that the user changed afterwards stays, and is named', async () => {
    // The store's Skills are of an earlier release, so the Codex install writes the store's record too.
    const registry = path.join(path.dirname(project.dir), 'older-skills');
    await fs.copy(path.join(older.registry), registry);
    for (const name of await fs.readdir(path.join(registry, 'skills'))) {
      const skill = path.join(registry, 'skills', name, 'SKILL.md');
      if (await fs.pathExists(skill)) await fs.appendFile(skill, '\nAn older line.\n');
    }
    await addAntigravity(project.dir, { method: 'copy' }, registry);
    const store = await text(STORE_RECORD);
    userThenFailure(CODEX_RECORD, async () => {
      expect(await text(STORE_RECORD)).not.toBe(store);
      await fs.writeFile(at(STORE_RECORD), MINE);
    });
    const message = await failed(() => addCodex());
    expect(await text(STORE_RECORD)).toBe(MINE);
    expect(message).toContain(`${STORE_RECORD} (changed while the command ran, and left as it is)`);
  }, 180_000);

  it('a record that was a link is a link again', async ctx => {
    await addCodex();
    const kept = at('kept/codex-record.json');
    await fs.move(at(CODEX_RECORD), kept);
    try {
      await fs.symlink(kept, at(CODEX_RECORD), 'file');
    } catch (error) {
      ctx.skip(`this account cannot create file links (${(error as NodeJS.ErrnoException).code})`);
    }
    const before = await tree(project.dir);
    const write = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    let done = false;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      await write(...args);
      if (done || path.resolve(String(args[0])) !== at(CODEX_RECORD)) return;
      done = true;
      throw boom;
    }) as never);
    const message = await failed(() => addCodex({ sessionGuard: 'project' }));
    expect(message).toContain(boom.message);
    expect(await tree(project.dir)).toEqual(before);
  }, 120_000);

  it('a replaced link whose folder the user filled is not forced back', async () => {
    await addAntigravity(project.dir, { method: 'symlink' });
    const skills = (await tree(project.dir)).filter(line => line.startsWith('link .agents/skills/')).map(line => line.split(' ')[1]!);
    expect(skills.length).toBeGreaterThan(0);
    userThenFailure(CODEX_RECORD, () => fs.outputFile(at(`${skills[0]}/mine.txt`), 'mine'));
    const message = await failed(() => addCodex());
    expect(await text(`${skills[0]}/mine.txt`)).toBe('mine');
    expect(message).toContain(`${skills[0]} (changed while the command ran, and left as it is)`);
  }, 120_000);
});

describe('the script is written beside and renamed over', () => {
  it('so a write that breaks off leaves the script whole', async () => {
    await addCodex({}, older.registry);
    const was = await text(CODEX_GUARD_FILE);
    const write = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      const name = path.basename(String(args[0]));
      if (!name.startsWith('agents-universe-guard.cjs') || String(args[0]).includes('.agents-universe-backup')) return write(...args);
      // The file itself is never opened for writing; a file beside it may break off.
      expect(name).not.toBe('agents-universe-guard.cjs');
      throw boom;
    }) as never);
    await expect(update(project.dir)).rejects.toThrow(boom.message);
    vi.mocked(fs.writeFile).mockRestore();
    expect(await text(CODEX_GUARD_FILE)).toBe(was);
  }, 120_000);
});

describe('a recorded script that was not written to its end', () => {
  const pieces: Array<[string, boolean, () => Buffer]> = [
    ['empty', true, () => Buffer.alloc(0)],
    ['a piece of the script with the switch on', true, () => shipped(true).subarray(0, 200)],
    ['a piece of the script with the switch off', false, () => shipped(false).subarray(0, 200)],
  ];
  const cut = async (on: boolean, piece: Buffer): Promise<void> => {
    await addCodex({ sessionGuard: on ? 'project' : false });
    await fs.writeFile(at(CODEX_GUARD_FILE), piece);
  };

  it.each(pieces)('%s: a plain update writes it again with the recorded switch', async (_label, on, piece) => {
    await cut(on, piece());
    const result = await update(project.dir);
    expect(result.skipped).toEqual([]);
    expect(await fs.readFile(at(CODEX_GUARD_FILE))).toEqual(shipped(on));
    expect((await record()).codexGuard!.everySession).toBe(on);
  }, 60_000);

  it.each(pieces)('%s: doctor names it with the plain update, and remove takes it', async (_label, on, piece) => {
    await cut(on, piece());
    const { findings } = (await codexHealth(project.dir))!;
    expect(findings.map(finding => finding.message)).toEqual(['The guard script was not written to its end. Run: agents update software-engineering']);
    await codexOnly();
    expect(await fs.pathExists(at(CODEX_GUARD_FILE))).toBe(false);
  }, 60_000);
});

describe('a command that still names the script after remove', () => {
  const NOTE = 'A command in .codex/hooks.json still names the guard script, which is gone. Codex can refuse tool calls here until you take that command out.';

  it.each([
    ['another event, forward slashes', 'PostToolUse', `cat ${CODEX_GUARD_FILE}`],
    ['backslashes', 'PreToolUse', 'cmd /c node .codex\\hooks\\agents-universe-guard.cjs'],
  ])('%s: one note', async (_label, event, command) => {
    await addCodex();
    const hooks = await readHooks();
    await writeHooks({ ...hooks, [event]: [{ hooks: [{ type: 'command', command }] }, ...(hooks[event] ?? [])] });
    const dry = await codexOnly({ dryRun: true });
    const done = await codexOnly();
    expect(dry.codexNotes).toContain(NOTE);
    expect(done.codexNotes!.filter(note => note === NOTE)).toHaveLength(1);
  }, 60_000);

  it('says nothing where none is left', async () => {
    await fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS);
    await addCodex();
    expect((await codexOnly()).codexNotes ?? []).not.toContain(NOTE);
  }, 60_000);
});

describe('--force leaves one group of ours, the shipped one, last in PreToolUse', () => {
  const edited = { ...CODEX_GUARD_HOOK.group, hooks: [{ type: 'command', command: CODEX_GUARD_COMMAND, timeout: 3 }] };
  const shippedGroup = CODEX_GUARD_HOOK.group;
  const states: Array<[string, Record<string, unknown[]>]> = [
    ['under another event', { PostToolUse: [shippedGroup], PreToolUse: [mention] }],
    ['edited', { PreToolUse: [edited, mention] }],
    ['doubled', { PreToolUse: [shippedGroup, mention, shippedGroup] }],
    ['edited under two events', { Stop: [edited], PreToolUse: [mention, edited] }],
  ];

  it.each(states)('%s: update', async (_label, hooks) => {
    await addCodex();
    await writeHooks(hooks);
    const mine = await text(CODEX_HOOKS_FILE);
    const backups = new BackupRun();
    await backups.run(() => update(project.dir, { force: true }));
    const after = await readHooks();
    expect(after.PreToolUse).toEqual([mention, shippedGroup]);
    expect(Object.entries(after).filter(([event]) => event !== 'PreToolUse').flatMap(([, groups]) => groups)).toEqual([]);
    expect(await text(backups.saved.find(entry => entry.file === CODEX_HOOKS_FILE)!.copy)).toBe(mine);
  }, 60_000);

  it.each(states)('%s: remove', async (_label, hooks) => {
    await addCodex();
    await writeHooks(hooks);
    await codexOnly({ force: true });
    expect(Object.values(await readHooks()).flat()).toEqual([mention]);
    expect(await deadHooks(project.dir)).toEqual([]);
  }, 60_000);
});

describe('a hooks.json without a group of ours', () => {
  it.each(['{}\n', '{"hooks":{"PreToolUse":[]}}\n'])('stays at remove, also where we had made the file: %j', async mine => {
    await addCodex();
    await fs.writeFile(at(CODEX_HOOKS_FILE), mine);
    await codexOnly();
    expect(await text(CODEX_HOOKS_FILE)).toBe(mine);
  }, 60_000);
});
