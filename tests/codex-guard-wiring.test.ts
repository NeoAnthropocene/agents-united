import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import { describe, expect, it, vi } from 'vitest';
import { BackupRun } from '../src/core/backup.js';
import { codexHealth } from '../src/core/codex-doctor.js';
import { planCodexRemoval } from '../src/core/codex-install.js';
import { codexStateDir } from '../src/core/state-dir.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import { RegistryResolver } from '../src/core/registry.js';
import { isolateHome } from './helpers/isolated-home.js';
import { CODEX_RECORD, ROLES, addAntigravity, addClaude, addCodex, linkDir, readRecord, recordedFiles, remove, tree, update, useProject } from './helpers/codex-project.js';
import { CODEX_GUARD_FILE, CODEX_GUARD_MARKER, CODEX_HOOKS_FILE, USER_HOOKS, deadHooks, useOlderGuard } from './helpers/codex-guarded.js';

/** ADR 0156 — the guards as part of `add`, `update`, `remove` and `doctor` of the Codex package. */

isolateHome();
const project = useProject();
const older = useOlderGuard();

const at = (rel: string): string => path.join(project.dir, ...rel.split('/'));
const text = (rel: string): Promise<string> => fs.readFile(at(rel), 'utf8');
const record = () => readRecord(project.dir, CODEX_RECORD);
const firstLine = async (): Promise<string> => (await text(CODEX_GUARD_FILE)).split('\n')[0]!;
const files = async (dir = project.dir): Promise<string[]> => (await tree(dir)).filter(line => line.startsWith('file '));
const editScript = (): Promise<void> => fs.appendFile(at(CODEX_GUARD_FILE), '// mine\n');
const editEntry = async (): Promise<void> => fs.writeFile(at(CODEX_HOOKS_FILE), (await text(CODEX_HOOKS_FILE)).replace('"timeout": 30', '"timeout": 600'));
/** Every removal of these tests is also checked for a handler that is left without its script. */
const codexOnly = async (options = {}) => {
  const result = await remove({ hosts: ['codex'], ...options });
  expect(await deadHooks(project.dir)).toEqual([]);
  return result;
};

/** Runs a command the way the CLI does: with the list of the files that were saved first. */
async function saving<T>(work: () => Promise<T>): Promise<{ result: T; saved: string[]; copies: string[] }> {
  const backups = new BackupRun();
  const result = await backups.run(work);
  return { result, saved: backups.saved.map(entry => entry.file), copies: backups.saved.map(entry => entry.copy) };
}

const warnings = (result: { projections: Array<{ warnings: string[] }> }): string => result.projections.flatMap(entry => entry.warnings).join('\n');

describe('add', () => {
  it('writes the script and our group, and records both', async () => {
    const result = await addCodex();
    expect(await firstLine()).toBe('const everySession=false;');
    const hooks = await fs.readJson(at(CODEX_HOOKS_FILE));
    expect(hooks.hooks.PreToolUse).toHaveLength(1);
    expect(JSON.stringify(hooks)).toContain(CODEX_GUARD_MARKER);
    const lock = await record();
    expect(lock.projections![CODEX_GUARD_FILE]).toMatchObject({ kind: 'hook', canonical: 'hosts/codex/hooks/agents-universe-guard.cjs' });
    expect(lock.codexGuard).toMatchObject({ everySession: false });
    expect(lock.createdFolders).toContain('.codex/hooks');
    expect(result.projections.map(entry => entry.path)).toEqual(expect.arrayContaining([CODEX_GUARD_FILE, CODEX_HOOKS_FILE]));
    expect(result.closing!.join('\n')).toContain('Review hooks');
    expect(result.closing!.join('\n')).not.toMatch(/\b(active|works)\b/);
  }, 60_000);

  it('keeps every byte of the entries of the user', async () => {
    await fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS);
    const { saved } = await saving(() => addCodex());
    const after = await text(CODEX_HOOKS_FILE);
    for (const line of ['{ "matcher": "Bash",   "hooks": [ { "type": "command", "command": "echo mine" } ] }', '"Stop": [{"hooks":[{"type":"command","command":"echo done"}]}]']) {
      expect(after).toContain(line);
    }
    expect(after).toContain(CODEX_GUARD_MARKER);
    // Nothing of the user's is lost, so there is nothing to save.
    expect(saved).toEqual([]);
    await codexOnly();
    expect(await text(CODEX_HOOKS_FILE)).toBe(USER_HOOKS);
  }, 60_000);

  const blocked: Array<[string, () => Promise<unknown>, RegExp]> = [
    ['hooks.json that is not JSON', () => fs.outputFile(at(CODEX_HOOKS_FILE), '{ nope'), /hooks\.json/],
    ['hooks.json with a doubled key', () => fs.outputFile(at(CODEX_HOOKS_FILE), '{"hooks":{},"hooks":{}}'), /hooks\.json/],
    ['a folder in the place of hooks.json', () => fs.ensureDir(at(CODEX_HOOKS_FILE)), /hooks\.json/],
    ['a link in the place of hooks.json', async () => { await fs.ensureDir(at('elsewhere')); await fs.ensureDir(at('.codex')); await linkDir(at('elsewhere'), at(CODEX_HOOKS_FILE)); }, /hooks\.json is a link/],
    ['a folder in the place of the script', () => fs.ensureDir(at(CODEX_GUARD_FILE)), /agents-universe-guard\.cjs/],
    ['a link in the place of the script', async () => { await fs.ensureDir(at('elsewhere')); await fs.ensureDir(at('.codex/hooks')); await linkDir(at('elsewhere'), at(CODEX_GUARD_FILE)); }, /agents-universe-guard\.cjs is a link/],
    ['a file in the place of the hooks folder', () => fs.outputFile(at('.codex/hooks'), 'x'), /\.codex\/hooks/],
    ['a script of the user with our name', () => fs.outputFile(at(CODEX_GUARD_FILE), 'mine\n'), /agents-universe-guard\.cjs/],
  ];

  it.each(blocked)('%s stops before anything is written', async (_label, arrange, message) => {
    await arrange();
    const before = await tree(project.dir);
    await expect(addCodex()).rejects.toThrow(message);
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);
});

describe('remove', () => {
  it('takes the file we made and the folders we made', async () => {
    await addCodex();
    await codexOnly();
    expect(await tree(project.dir)).toEqual([]);
  }, 60_000);

  it('keeps a hooks folder that the user had', async () => {
    await fs.ensureDir(at('.codex/hooks'));
    await addCodex();
    await codexOnly();
    expect(await tree(project.dir)).toEqual(['dir .codex', 'dir .codex/hooks']);
  }, 60_000);

  it('keeps a hooks.json that we made and that now holds an entry of the user', async () => {
    await addCodex();
    const data = await fs.readJson(at(CODEX_HOOKS_FILE));
    data.hooks.Stop = [{ hooks: [{ type: 'command', command: 'echo done' }] }];
    await fs.writeJson(at(CODEX_HOOKS_FILE), data, { spaces: 2 });
    await codexOnly();
    expect(await text(CODEX_HOOKS_FILE)).toContain('echo done');
    expect(await text(CODEX_HOOKS_FILE)).not.toContain(CODEX_GUARD_MARKER);
  }, 60_000);

  it.each([['made by us', false], ['of the user', true]])('does not touch a hooks.json (%s) that changed since the plan', async (_label, own) => {
    if (own) await fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS);
    await addCodex();
    const plan = (await planCodexRemoval(codexStateDir(project.dir), 'software-engineering', {}))!;
    await fs.appendFile(at(CODEX_HOOKS_FILE), '\n\n');
    const before = await tree(project.dir);
    await expect(plan.run(false)).rejects.toThrow(/changed while the command ran/);
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);

  it('says that hooks after ours may need trust again', async () => {
    await addCodex();
    const data = await fs.readJson(at(CODEX_HOOKS_FILE));
    data.hooks.PreToolUse.push({ hooks: [{ type: 'command', command: 'echo later' }] });
    await fs.writeJson(at(CODEX_HOOKS_FILE), data, { spaces: 2 });
    const result = await codexOnly();
    expect(result.codexNotes!.join('\n')).toContain('trust again');
    expect(result.notes).toEqual([]);
  }, 60_000);
});

describe('what the user edited', () => {
  it('a script: add stops, update leaves it and says so, --force saves it first', async () => {
    await addCodex();
    await editScript();
    const mine = await text(CODEX_GUARD_FILE);
    const before = await tree(project.dir);
    await expect(addCodex()).rejects.toThrow(/user modifications/);
    const plain = await update(project.dir);
    expect(plain.skipped).toEqual([]);
    expect(warnings(plain as never)).toContain(`User modifications detected in ${CODEX_GUARD_FILE}. The guard script has user modifications and was left`);
    await expect(codexOnly()).rejects.toThrow(/agents-universe-guard\.cjs has user modifications/);
    expect(await tree(project.dir)).toEqual(before);

    const forced = await saving(() => update(project.dir, { force: true }));
    expect(forced.saved).toContain(CODEX_GUARD_FILE);
    expect(await text(forced.copies[forced.saved.indexOf(CODEX_GUARD_FILE)]!)).toBe(mine);
    expect(await text(CODEX_GUARD_FILE)).not.toContain('// mine');
  }, 120_000);

  it('a script: remove --force saves it first', async () => {
    await addCodex();
    await editScript();
    const removed = await saving(() => codexOnly({ force: true }));
    expect(removed.saved).toContain(CODEX_GUARD_FILE);
    expect(await fs.pathExists(at(CODEX_GUARD_FILE))).toBe(false);
  }, 60_000);

  it('an entry: add and update leave it and say so, --force saves the file first', async () => {
    await fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS);
    await addCodex();
    await editEntry();
    const mine = await text(CODEX_HOOKS_FILE);
    expect(warnings(await addCodex())).toContain('our guard entry was changed by hand');
    expect(warnings(await update(project.dir) as never)).toContain('our guard entry was changed by hand');
    await expect(codexOnly()).rejects.toThrow(/user modifications in our guard entry/);
    expect(await text(CODEX_HOOKS_FILE)).toBe(mine);

    const forced = await saving(() => update(project.dir, { force: true }));
    expect(forced.saved).toEqual([CODEX_HOOKS_FILE]);
    expect(await text(forced.copies[0]!)).toBe(mine);
    expect(await text(CODEX_HOOKS_FILE)).toContain('"timeout": 30');
    expect(await text(CODEX_HOOKS_FILE)).toContain('echo mine');
  }, 120_000);

  it('an entry: remove --force saves the file first and keeps the entries of the user', async () => {
    await fs.outputFile(at(CODEX_HOOKS_FILE), USER_HOOKS);
    await addCodex();
    await editEntry();
    const removed = await saving(() => codexOnly({ force: true }));
    expect(removed.saved).toEqual([CODEX_HOOKS_FILE]);
    expect(await text(CODEX_HOOKS_FILE)).toBe(USER_HOOKS);
  }, 60_000);
});

describe('update', () => {
  it.each([[true, 'true'], [false, 'false']])('keeps the saved choice (%s)', async (on, word) => {
    await addCodex({ sessionGuard: on ? 'project' : false }, older.registry);
    const hooks = await text(CODEX_HOOKS_FILE);
    const result = await update(project.dir);
    expect(await firstLine()).toBe(`const everySession=${word};`);
    expect(await text(CODEX_HOOKS_FILE)).toBe(hooks);
    expect((await record()).codexGuard!.everySession).toBe(on);
    // A new version of the script: Codex is not asked again.
    expect(result.closing!.join('\n')).toContain('does not ask you again');
    expect(result.closing!.join('\n')).not.toContain('Review hooks');
  }, 120_000);

  it('a switch changes the script and not one byte of hooks.json', async () => {
    await addCodex();
    const hooks = await text(CODEX_HOOKS_FILE);
    for (const on of [true, false]) {
      const result = await update(project.dir, { sessionGuard: on });
      expect(await firstLine()).toBe(`const everySession=${on};`);
      expect(await text(CODEX_HOOKS_FILE)).toBe(hooks);
      expect((await record()).codexGuard!.everySession).toBe(on);
      expect(result.closing!.join('\n')).toContain('does not ask you again');
      expect(result.closing!.join('\n')).not.toContain('Review hooks');
    }
  }, 120_000);
});

describe('an install without the guards', () => {
  /** What a release before the guards left: the same install, with the guard taken out of the files and of the record. */
  async function before(): Promise<void> {
    await addCodex();
    const lock = await record();
    delete lock.codexGuard;
    delete lock.projections![CODEX_GUARD_FILE];
    lock.createdFolders = lock.createdFolders!.filter(dir => dir !== '.codex/hooks');
    await fs.writeJson(at(CODEX_RECORD), lock, { spaces: 2 });
    await fs.remove(at('.codex/hooks'));
    await fs.remove(at(CODEX_HOOKS_FILE));
  }

  it.each(['__all__', 'software-engineering'])('gets them from update %s, with roles and Skills untouched', async name => {
    await before();
    const health = await codexHealth(project.dir);
    expect(health!.findings).toEqual([]);
    expect(health!.guard!.join('\n')).toContain('not installed. Run: agents update software-engineering');
    const kept = (await files()).filter(line => !line.includes(CODEX_RECORD));

    const result = await new UpdateEngine(new RegistryResolver()).update(name, { cwd: project.dir, scope: 'project' });

    expect(result.skipped).toEqual([]);
    expect(await firstLine()).toBe('const everySession=false;');
    expect(await text(CODEX_HOOKS_FILE)).toContain(CODEX_GUARD_MARKER);
    expect(await files()).toEqual(expect.arrayContaining(kept));
    expect(result.closing!.join('\n')).toContain('Review hooks');
    for (const role of ROLES) expect(await fs.pathExists(at(`.codex/agents/${role}.toml`))).toBe(true);
  }, 120_000);
});

describe('doctor', () => {
  const states: Array<[string, () => Promise<unknown>, RegExp]> = [
    ['script missing', () => fs.remove(at(CODEX_GUARD_FILE)), /script is missing/],
    ['script changed', editScript, /script was changed/],
    ['a folder in the place of the script', async () => { await fs.remove(at(CODEX_GUARD_FILE)); await fs.ensureDir(at(CODEX_GUARD_FILE)); }, /folder stands/],
    ['entry missing', () => fs.remove(at(CODEX_HOOKS_FILE)), /entry is missing/],
    ['entry changed', editEntry, /changed by hand/],
    ['entry elsewhere', async () => {
      const data = await fs.readJson(at(CODEX_HOOKS_FILE));
      await fs.writeJson(at(CODEX_HOOKS_FILE), { hooks: { PostToolUse: data.hooks.PreToolUse } });
    }, /another event/],
    ['doubled', async () => {
      const data = await fs.readJson(at(CODEX_HOOKS_FILE));
      data.hooks.PreToolUse.push(data.hooks.PreToolUse[0]);
      await fs.writeJson(at(CODEX_HOOKS_FILE), data);
    }, /more than once/],
    ['unreadable', () => fs.writeFile(at(CODEX_HOOKS_FILE), '{ nope'), /cannot be read/],
  ];

  it('with hooks switched off, does not say that a missing script refuses calls', async () => {
    await fs.outputFile(at('.codex/config.toml'), '[features]\nhooks = false\n');
    await addCodex();
    await fs.remove(at(CODEX_GUARD_FILE));
    const [finding] = (await codexHealth(project.dir))!.findings;
    expect(finding!.message).toMatch(/script is missing/);
    expect(finding!.message).not.toMatch(/refuses/);
    expect(finding!.fix).toBe('agents update software-engineering');
  }, 60_000);

  it('says that the guards are there and that it cannot see the trust, with no finding', async () => {
    await addCodex();
    const health = (await codexHealth(project.dir))!;
    expect(health.findings).toEqual([]);
    expect(health.guard!.join('\n')).toMatch(/installed and unchanged.*cannot see/);
    expect(health.files!.ok).toBe(health.files!.total);
  }, 60_000);

  it.each(states)('%s is a finding, once', async (_label, damage, message) => {
    await addCodex();
    await damage();
    const health = (await codexHealth(project.dir))!;
    expect(health.findings).toHaveLength(1);
    expect(health.findings[0]!.message).toMatch(message);
    expect((health.guard ?? []).join('\n')).not.toContain('installed and unchanged');
  }, 60_000);

  it.each([
    ['[features]\nhooks = false\n', /switches hooks off/],
    ['[[hooks.PreToolUse]]\nmatcher = "x"\n', /holds hooks too/],
  ])('names what the config of the project does (%j), with no finding', async (config, line) => {
    await fs.outputFile(at('.codex/config.toml'), config);
    const added = await addCodex();
    const health = (await codexHealth(project.dir))!;
    expect(health.findings).toEqual([]);
    expect(health.guard!.join('\n')).toMatch(line);
    expect(warnings(added)).toMatch(line);
    if (config.includes('false')) {
      // No line may sound as if the guard holds.
      expect([...health.guard!, ...added.closing ?? []].join('\n')).not.toMatch(/hold|Review hooks/);
    }
  }, 60_000);
});

describe('a dry run', () => {
  it('lists what the real run writes and deletes, and writes nothing', async () => {
    const planned = await addCodex({ dryRun: true });
    expect(await tree(project.dir)).toEqual([]);
    expect(planned.planned).toEqual(expect.arrayContaining([CODEX_GUARD_FILE, CODEX_HOOKS_FILE]));
    expect(planned.closing).toBeUndefined();
    await addCodex();
    const before = await tree(project.dir);
    const switched = await update(project.dir, { dryRun: true, sessionGuard: true });
    expect(switched.projections.map(entry => entry.path)).toContain(CODEX_GUARD_FILE);
    const removal = await codexOnly({ dryRun: true });
    expect(removal.removed).toEqual(expect.arrayContaining([CODEX_GUARD_FILE, CODEX_HOOKS_FILE]));
    expect(await tree(project.dir)).toEqual(before);
    const real = await codexOnly();
    expect(real.removed.sort()).toEqual(removal.removed.sort());
  }, 120_000);
});

describe('beside another harness', () => {
  const others: Array<[string, () => Promise<unknown>, string, string]> = [
    ['Claude Code', () => addClaude(project.dir), '.claude', 'claude'],
    ['Antigravity', () => addAntigravity(project.dir, { method: 'copy' }), '.agents', 'agents'],
  ];

  it.each(others)('%s: each update and removal leaves the other alone', async (_label, add, folder, host) => {
    const entries = async (): Promise<string[]> => (await tree(project.dir)).filter(line => !line.startsWith('dir '));
    /** What the other harness has: its folder, without the saved copies. */
    const theirs = async (): Promise<string[]> => (await entries()).filter(line => line.split(' ')[1]!.startsWith(`${folder}/`));
    await add();
    const alone = await theirs();
    await addCodex();
    const together = await theirs();
    /** The folder of Codex and every file that its record names. */
    const named = new Set([...Object.keys((await record()).projections ?? {}), CODEX_HOOKS_FILE]);
    const mine = async (): Promise<string[]> => (await entries()).filter(line => {
      const file = line.split(' ')[1]!;
      return file.startsWith('.codex/') || named.has(file);
    });
    const codex = await mine();

    await update(project.dir);
    expect(await mine()).toEqual(codex);
    expect(await theirs()).toEqual(together);
    await codexOnly();
    expect(await theirs()).toEqual(alone);
    await addCodex();
    const again = await mine();
    await new UninstallEngine().uninstall('software-engineering', { hosts: [host as never] });
    expect(await mine()).toEqual(again);
  }, 180_000);
});

describe('the record and the files', () => {
  it.each([['without hooks of the user', false], ['with hooks of the user', true]])('agree in a folder with a space (%s)', async (_label, own) => {
    const dir = path.join(path.dirname(project.dir), 'my project');
    await fs.ensureDir(dir);
    vi.mocked(process.cwd).mockReturnValue(dir);
    if (own) await fs.outputFile(path.join(dir, CODEX_HOOKS_FILE), USER_HOOKS);
    const before = await tree(dir);
    await addCodex();
    const made = (await files(dir)).map(line => line.slice(5, line.lastIndexOf(' '))).filter(file => file !== CODEX_RECORD && file !== CODEX_HOOKS_FILE);
    const recorded = await recordedFiles(dir);
    expect(made.sort()).toEqual(recorded);
    // The recorded files, and the file of our entry where we made it. A file of the user only loses our entry.
    const { removed } = await codexOnly();
    expect([...removed].sort()).toEqual(own ? recorded : [...recorded, CODEX_HOOKS_FILE].sort());
    expect(await tree(dir)).toEqual(before);
  }, 60_000);
});

describe('Git worktrees', () => {
  const git = (cwd: string, ...args: string[]): void => {
    const done = spawnSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], { cwd, encoding: 'utf8' });
    expect(done.stderr + done.stdout, args.join(' ')).toBeDefined();
    expect(done.status, done.stderr).toBe(0);
  };
  const LINKED = 'This is a linked Git worktree. Codex takes its hooks from the main checkout, so install the team there for the guards.';

  async function checkout(): Promise<{ linked: string }> {
    git(project.dir, 'init', '-q');
    git(project.dir, 'commit', '-q', '--allow-empty', '-m', 'first');
    const linked = path.join(path.dirname(project.dir), 'side tree');
    git(project.dir, 'worktree', 'add', '-q', '-b', 'side', linked);
    return { linked };
  }

  it('an install in a linked worktree says that Codex takes its hooks elsewhere', async () => {
    const { linked } = await checkout();
    vi.mocked(process.cwd).mockReturnValue(linked);
    const added = await addCodex();
    expect(warnings(added)).toContain(LINKED);
    expect((added.closing ?? []).join('\n')).not.toMatch(/Review hooks/);
    const health = (await codexHealth(linked))!;
    expect(health.guard).toContain(LINKED);
    expect(health.guard!.join('\n')).not.toMatch(/hold/);
    expect(health.findings).toEqual([]);
  }, 60_000);

  it('an install in the main checkout says nothing of it', async () => {
    await checkout();
    expect(warnings(await addCodex())).not.toContain('linked Git worktree');
  }, 60_000);
});
