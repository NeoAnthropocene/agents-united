import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { InstallEngine } from '../src/core/installer.js';
import { InTheWayError } from '../src/core/files-in-the-way.js';
import { libraryText } from '../src/core/sidecar.js';
import { UpdateEngine } from '../src/core/updater.js';
import type { InstallOptions, LockfileManifest } from '../src/core/types.js';

/** What stands in the way of an install is found before the first write: nothing is left behind, and a dry run says the same (ADR 0144, point 7). */

const GUARDRAILS = '.claude/skills/git-guardrails/SKILL.md';
const REVIEWER = '.claude/agents/code-reviewer.md';
let root: string;

const state = (): string => path.join(root, '.claude', '.agents-universe');
const at = (rel: string): string => path.join(root, rel);
const add = (name: string, options: InstallOptions = {}) =>
  new InstallEngine().install(name, { targetDir: state(), method: 'copy', fanout: ['claude'], claudeNativeLane: true, ...options });
const update = (options: { force?: boolean; dryRun?: boolean } = {}) => new UpdateEngine().update('__all__', { cwd: root, scope: 'project', ...options });
const lockOf = (): Promise<LockfileManifest> => fs.readJson(path.join(state(), 'agents-universe.json'));

/** The copies an earlier release kept beside the record of a Claude-only install (ADR 0153). */
async function oldCopies(): Promise<void> {
  for (const key of Object.keys((await lockOf()).files)) await fs.outputFile(path.join(state(), key), (await libraryText(path.resolve('registry'), key))!);
}

/** Every file and folder below `dir`, a file with the hash of its bytes. */
async function tree(dir = root): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  for (const entry of await fs.readdir(dir, { recursive: true }) as string[]) {
    const file = path.join(dir, entry);
    found[entry.split(path.sep).join('/')] = (await fs.stat(file)).isDirectory() ? 'folder' : createHash('sha256').update(await fs.readFile(file)).digest('hex');
  }
  return found;
}

/** Refused with these files, in a dry run and for real, and nothing on the disk is different afterwards. */
async function refused(work: (dryRun: boolean) => Promise<unknown>, files: string[]): Promise<InTheWayError> {
  const before = await tree();
  let last: unknown;
  for (const dryRun of [true, false]) {
    last = await work(dryRun).then(() => undefined, (error: unknown) => error);
    expect(last, dryRun ? 'dry run' : 'real run').toBeInstanceOf(InTheWayError);
    expect((last as InTheWayError).files.map(file => file.path).sort()).toEqual([...files].sort());
    expect(await tree()).toEqual(before);
  }
  return last as InTheWayError;
}

beforeEach(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), 'in-the-way-')); });
afterEach(async () => { await fs.remove(root); });

describe('add, with a file of the user in the way', () => {
  it.each(['software-engineering', 'domain:engineering', 'git-guardrails'])('%s: refused, nothing written', async name => {
    await fs.outputFile(at(GUARDRAILS), 'mine');
    const error = await refused(dryRun => add(name, { dryRun }), [GUARDRAILS]);
    expect(error.message).toContain('Nothing was changed.');
    expect(error.message).toContain('is not managed by agents-universe');
  });

  it('names them all at once', async () => {
    await fs.outputFile(at(GUARDRAILS), 'mine');
    await fs.outputFile(at(REVIEWER), 'mine too');
    const error = await refused(dryRun => add('software-engineering', { dryRun }), [GUARDRAILS, REVIEWER]);
    expect(error.message).toContain('2 files are in the way');
  });

  it('shows the first five and the number of the others', async () => {
    const planned = (await add('software-engineering', { dryRun: true })).projections.filter(projection => projection.path.startsWith('.claude/skills/')).slice(0, 8);
    for (const { path: file } of planned) await fs.outputFile(at(file), 'mine');
    const error = await refused(dryRun => add('software-engineering', { dryRun }), planned.map(({ path: file }) => file));
    expect(error.lines.filter(line => line.startsWith('  .claude/'))).toHaveLength(5);
    expect(error.message).toContain('and 3 more');
  });

  it('a folder where a file belongs, also with --force', async () => {
    await fs.ensureDir(at(REVIEWER));
    for (const force of [false, true]) {
      const error = await refused(dryRun => add('software-engineering', { dryRun, force }), [REVIEWER]);
      expect(error.message).toContain('This folder is in the way');
      expect(error.message).not.toContain('--force');
    }
  });

  it('what the user keeps in the state folder, where no file is written any more, is no obstacle and stays', async () => {
    const mine = path.join(state(), 'skills/git-guardrails/SKILL.md/notes.txt');
    await fs.outputFile(mine, 'mine');
    await expect(add('software-engineering')).resolves.toMatchObject({ dryRun: false });
    expect(await fs.readFile(mine, 'utf8')).toBe('mine');
  });

  it('a file where a folder belongs, named once', async () => {
    await fs.outputFile(at('.claude/skills/git-guardrails'), 'mine');
    await refused(dryRun => add('software-engineering', { dryRun }), ['.claude/skills/git-guardrails']);
  });

  it('leaves the install that is there as it was', async () => {
    await add('mobile-development');
    await fs.outputFile(at('.claude/agents/distributed-systems-architect.md'), 'mine');
    await refused(dryRun => add('backend-distributed-systems', { dryRun }), ['.claude/agents/distributed-systems-architect.md']);
  });

  it('an edited copy that an earlier release kept is not named: it is saved and taken out', async () => {
    await add('software-engineering');
    await oldCopies();
    await fs.appendFile(path.join(state(), 'skills/git-guardrails/SKILL.md'), 'edit');
    await fs.outputFile(at('.claude/agents/distributed-systems-architect.md'), 'mine');
    await refused(dryRun => add('backend-distributed-systems', { dryRun }), ['.claude/agents/distributed-systems-architect.md']);
  });

  it('goes on when the file already holds what would be written', async () => {
    await add('git-guardrails');
    const text = await fs.readFile(at(GUARDRAILS));
    await fs.emptyDir(root);
    await fs.outputFile(at(GUARDRAILS), text);
    await expect(add('software-engineering')).resolves.toMatchObject({ dryRun: false });
  });

  it('--force saves the file and replaces it', async () => {
    await fs.outputFile(at(GUARDRAILS), 'mine');
    await add('software-engineering', { force: true });
    expect(await fs.readFile(at(GUARDRAILS), 'utf8')).toContain('managed-by: agents-universe');
    const mine = createHash('sha256').update('mine').digest('hex');
    expect(Object.values(await tree(at('.agents-universe-backup')))).toContain(mine);
  });
});

describe('the main library', () => {
  const store = (name: string, options: InstallOptions = {}) => add(name, { targetDir: at('.agents'), canonicalStore: true, implicitStore: true, ...options });

  it.each([
    ['a Skill', 'git-guardrails', '.agents/skills/git-guardrails/SKILL.md'],
    ['a file beside it', 'git-guardrails', '.agents/skills/git-guardrails/LICENSE'],
    ['an agent', 'software-engineering', '.agents/agents/subagent-code-reviewer.md'],
    ['a rule', 'software-engineering', '.agents/rules/git-guardrails.md'],
  ])('%s of the user is refused like one in .claude/, and --force saves it', async (_what, name, file) => {
    await fs.outputFile(at(file), 'mine');
    const error = await refused(dryRun => store(name, { dryRun }), [file]);
    expect(error.message).toContain('is not managed by agents-universe');
    await store(name, { force: true });
    expect(await fs.readFile(at(file), 'utf8')).not.toBe('mine');
    expect(Object.values(await tree(at('.agents-universe-backup')))).toContain(createHash('sha256').update('mine').digest('hex'));
  });

  it('an update stops for a file of the user where a new item belongs', async () => {
    await store('software-engineering');
    const file = '.agents/skills/git-guardrails/SKILL.md';
    const lock = await fs.readJson(at('.agents/agents-universe.json')) as LockfileManifest;
    for (const key of Object.keys(lock.files)) if (key.startsWith('skills/git-guardrails/') || key === 'rules/git-guardrails.md') delete lock.files[key];
    await fs.writeJson(at('.agents/agents-universe.json'), lock);
    await fs.outputFile(at(file), 'mine');
    await fs.outputFile(at('.agents/rules/git-guardrails.md'), 'mine too');
    await refused(dryRun => update({ dryRun }), [file, '.agents/rules/git-guardrails.md']);
  });

  it('an edited rule is refused like an edited agent or Skill', async () => {
    await store('software-engineering');
    const file = '.agents/rules/git-guardrails.md';
    await fs.appendFile(at(file), 'An edit.');
    const error = await refused(dryRun => store('software-engineering', { dryRun }), [file]);
    expect(error.message).toContain('has user modifications');
  });

  it('what a stopped run of an earlier version left in the private folder is saved and taken over', async () => {
    await fs.outputFile(path.join(state(), 'skills/git-guardrails/SKILL.md'), 'an earlier text');
    await expect(add('git-guardrails')).resolves.toMatchObject({ dryRun: false });
    expect(Object.values(await tree(at('.agents-universe-backup')))).toContain(createHash('sha256').update('an earlier text').digest('hex'));
  });

  it.each([false, true])('our own text with other line endings is ours, with a record: %s', async recorded => {
    await store('software-engineering');
    const crlf = async (dir: string): Promise<void> => {
      for (const entry of await fs.readdir(dir, { recursive: true }) as string[]) {
        const file = path.join(dir, entry);
        if (entry.endsWith('.md')) await fs.writeFile(file, (await fs.readFile(file, 'utf8')).replace(/\r?\n/g, '\r\n'));
      }
    };
    await crlf(at('.agents'));
    await crlf(at('.claude'));
    if (!recorded) await fs.remove(at('.agents/agents-universe.json'));
    await expect(store('software-engineering')).resolves.toMatchObject({ dryRun: false });
    expect(Object.keys(await tree()).filter(file => file.startsWith('.agents-universe-backup'))).toEqual([]);
  });
});

describe('the state folder is about to move into .agents/', () => {
  const SKILL = '.claude/.agents-universe/skills/git-guardrails/SKILL.md';
  const intoStore = (options: InstallOptions = {}) =>
    add('software-engineering', { targetDir: at('.agents'), storeShape: 'store', implicitStore: true, ...options });

  it.each<[string, string]>([
    ['a Skill', SKILL],
    ['a file beside it', '.claude/.agents-universe/skills/git-guardrails/LICENSE'],
    ['an agent', '.claude/.agents-universe/agents/subagent-code-reviewer.md'],
    ['a rule', '.claude/.agents-universe/rules/git-guardrails.md'],
  ])('%s that the user edited is saved, and the move goes on', async (_what, file) => {
    for (const method of ['copy', 'symlink'] as const) {
      await fs.emptyDir(root);
      await add('software-engineering');
      await oldCopies();
      await fs.appendFile(at(file), 'edit');
      const mine = (await tree())[file];
      await intoStore({ method });
      expect(await fs.pathExists(state())).toBe(false);
      expect(Object.values(await tree(at('.agents-universe-backup')))).toContain(mine);
    }
  });

  it('--force moves it, with the edit saved', async () => {
    await add('software-engineering');
    await oldCopies();
    await fs.appendFile(at(SKILL), 'edit');
    const mine = (await tree())[SKILL];
    await intoStore({ force: true });
    expect(await fs.readFile(at('.agents/skills/git-guardrails/SKILL.md'), 'utf8')).not.toContain('edit\n');
    expect(Object.values(await tree(at('.agents-universe-backup')))).toContain(mine);
  });

  it('what else stands in the old folder is no obstacle, and stays there', async () => {
    await add('software-engineering');
    await fs.outputFile(at(`${SKILL}/notes.txt`), 'mine');
    await fs.outputFile(at('.claude/.agents-universe/skills/code-refactoring'), 'mine too');
    await intoStore();
    expect(await fs.readFile(at(`${SKILL}/notes.txt`), 'utf8')).toBe('mine');
    expect(await fs.readFile(at('.claude/.agents-universe/skills/code-refactoring'), 'utf8')).toBe('mine too');
    expect(await fs.pathExists(path.join(state(), 'agents-universe.json'))).toBe(false);
  });

  it('a file of the user at the new place is not called an edit', async () => {
    await add('software-engineering');
    await fs.outputFile(at('.agents/skills/git-guardrails/SKILL.md'), 'mine');
    const error = await refused(dryRun => intoStore({ dryRun }), ['.agents/skills/git-guardrails/SKILL.md']);
    expect(error.message).toContain('is not managed by agents-universe');
  });

  it('moves when nothing is edited, and leaves no private folder', async () => {
    await add('software-engineering');
    await intoStore();
    expect(await fs.pathExists(state())).toBe(false);
    expect(await fs.pathExists(at('.agents/agents-universe.json'))).toBe(true);
  });
});

describe('older installs', () => {
  const store = (name: string, options: InstallOptions = {}) => add(name, { targetDir: at('.agents'), canonicalStore: true, implicitStore: true, ...options });

  it.each(['workflow-test.md', 'test.md'])('.agents/workflows/%s of the user is not taken for an old workflow of ours', async name => {
    await fs.outputFile(at(`.agents/workflows/${name}`), 'mine');
    await refused(dryRun => store('software-engineering', { dryRun }), [`.agents/workflows/${name}`]);
  });

  it.each(['update', 'add'])('a support file without a record in a recorded Skill does not stop %s', async command => {
    await store('git-guardrails');
    const lockFile = at('.agents/agents-universe.json');
    const lock: LockfileManifest = await fs.readJson(lockFile);
    // Those versions recorded the SKILL.md alone.
    for (const key of Object.keys(lock.files)) if (key.startsWith('skills/') && !key.endsWith('/SKILL.md')) delete lock.files[key];
    await fs.writeJson(lockFile, lock);
    await fs.outputFile(at('.agents/skills/git-guardrails/LICENSE'), 'the text of an earlier version');
    await expect(command === 'add' ? store('git-guardrails') : update()).resolves.toBeDefined();
  });
});

describe('a folder and a file in the place of each other', () => {
  it('what stands where an earlier release kept a copy does not stop an update or an add, and stays', async () => {
    await add('software-engineering');
    const folder = '.claude/.agents-universe/rules/git-guardrails.md';
    const file = '.claude/.agents-universe/skills/mcp-setup/references';
    await fs.outputFile(at(`${folder}/notes.txt`), 'mine');
    await fs.outputFile(at(file), 'mine');
    await update();
    await add('digital-agency');
    expect(await fs.readFile(at(`${folder}/notes.txt`), 'utf8')).toBe('mine');
    expect(await fs.readFile(at(file), 'utf8')).toBe('mine');
  });

  // Every place that an install writes, one after another: refused before the first write, or no obstacle at all.
  it.each<[string, () => InstallOptions]>([
    ['for Claude Code', () => ({ sessionGuard: 'project', permissionPreset: 'verify' })],
    ['with the main library', () => ({ targetDir: at('.agents'), canonicalStore: true, implicitStore: true, pluginLane: true })],
    ['for native Antigravity', () => ({ targetDir: at('.agents'), fanout: [], nativeLane: true })],
  ])('nothing is left half done, %s', async (_name, options) => {
    await add('git-guardrails', options());
    const places = Object.entries(await tree()).sort(([a], [b]) => a.localeCompare(b));
    expect(places.length).toBeGreaterThan(8);
    for (const [place, what] of places) {
      await fs.emptyDir(root);
      if (what === 'folder') await fs.outputFile(at(place), 'mine');
      else await fs.outputFile(at(`${place}/notes.txt`), 'mine');
      const before = await tree();
      const error = await add('git-guardrails', options()).then(() => undefined, (failure: Error) => failure);
      if (error) expect(await tree(), `${place}: ${error.message}`).toEqual(before);
      const mine = await fs.readFile(at(what === 'folder' ? place : `${place}/notes.txt`), 'utf8').catch(() => 'gone');
      expect(mine, place).toBe('mine');
    }
  }, 120_000);
});

describe('the check and the write', () => {
  it.each<[string, string, () => InstallOptions]>([
    ['software-engineering', 'for Claude Code', () => ({})],
    ['domain:marketing', 'for Claude Code', () => ({})],
    ['git-guardrails', 'for Claude Code', () => ({})],
    ['software-engineering', 'translated copies', () => ({ claudeNativeLane: false })],
    ['full', 'with the main library', () => ({ targetDir: at('.agents'), canonicalStore: true, implicitStore: true, pluginLane: true })],
    ['full', 'for native Antigravity', () => ({ targetDir: at('.agents'), fanout: [], nativeLane: true })],
    ['software-engineering', 'for Antigravity and Codex', () => ({ targetDir: at('.agents'), fanout: ['codex'] })],
  ])('%s, %s: the check knows every file that is written', async (name, _how, options) => {
    await add(name, options());
    const written = Object.entries(await tree()).filter(([, what]) => what !== 'folder').map(([file]) => file);
    const { planned } = await add(name, { dryRun: true, ...options() });
    // Our record, and the settings that are merged and never replaced, have checks of their own.
    const merged = ['agents-universe.json', 'hooks.json', 'mcp_config.json'];
    expect(written.filter(file => !merged.includes(path.basename(file))).sort()).toEqual([...planned!].sort());
  }, 120_000);
});

describe('the other harnesses', () => {
  it('a companion rule of Antigravity', async () => {
    const library = { targetDir: at('.agents'), fanout: [] };
    await add('terraform-style-guide', library);
    const rule = Object.keys(await tree()).find(file => file.startsWith('.agents/rules/skill-'))!;
    await fs.emptyDir(root);
    await fs.outputFile(at(rule), 'mine');
    await refused(dryRun => add('terraform-style-guide', { dryRun, ...library }), [rule]);
  });

  it('a change to native Antigravity, with a role file of the user', async () => {
    await add('software-engineering', { targetDir: at('.agents'), fanout: [] });
    await fs.outputFile(at('.agents/agents/code-reviewer.md'), 'mine');
    await refused(dryRun => add('software-engineering', { dryRun, targetDir: at('.agents'), fanout: [], nativeLane: true }), ['.agents/agents/code-reviewer.md']);
  });

  it('AGENTS.md of the user, for Codex', async () => {
    await fs.outputFile(at('AGENTS.md'), 'mine');
    await refused(dryRun => add('software-engineering', { dryRun, targetDir: at('.agents'), fanout: ['codex'] }), ['AGENTS.md']);
  });

  it('a role and a rule at native paths of Antigravity', async () => {
    const files = ['.agents/agents/code-reviewer.md', '.agents/rules/git-guardrails.md'];
    for (const file of files) await fs.outputFile(at(file), 'mine');
    await refused(dryRun => add('software-engineering', { dryRun, targetDir: at('.agents'), fanout: [], nativeLane: true }), files);
  });
});

describe('native Antigravity beside Claude Code', () => {
  it('a file of the user in the place of a library agent that a native file replaced', async () => {
    const both = (options: InstallOptions = {}) => add('software-engineering', { targetDir: at('.agents'), fanout: ['claude'], storeShape: 'store', nativeLane: true, ...options });
    await both();
    const lock: LockfileManifest = await fs.readJson(at('.agents/agents-universe.json'));
    const [key] = Object.entries(lock.files).find(([name, record]) => name.startsWith('agents/') && !record.hash && !lock.projections?.[`.agents/${name}`])!;
    await fs.outputFile(at(`.agents/${key}`), 'mine');
    await refused(dryRun => both({ dryRun }), [`.agents/${key}`]);
    await refused(dryRun => update({ dryRun }), [`.agents/${key}`]);
  });
});

describe('update, with a file that no record names', () => {
  const orphan = async (rel: string): Promise<void> => {
    const lock = await lockOf();
    delete lock.projections![rel];
    await fs.writeJson(path.join(state(), 'agents-universe.json'), lock);
    await fs.outputFile(at(rel), 'mine');
  };

  it('refuses before the first Bundle is written', async () => {
    await add('software-engineering');
    await add('product-design');
    await fs.remove(at(REVIEWER));
    await orphan(GUARDRAILS);
    await refused(dryRun => update({ dryRun }), [GUARDRAILS]);
  });

  it('names the files of every Bundle at once', async () => {
    await add('software-engineering');
    await add('product-design');
    const files = ['.claude/agents/code-reviewer.md', '.claude/agents/design-critic.md'];
    const own = Object.entries((await lockOf()).projections!).filter(([file, record]) => file.startsWith('.claude/agents/') && record.owners.length === 1);
    files[1] = own.find(([, record]) => record.owners[0] === 'product-design')![0];
    for (const file of files) await orphan(file);
    await refused(dryRun => update({ dryRun }), files);
  });

  it('--force saves it and goes on', async () => {
    await add('software-engineering');
    await orphan(GUARDRAILS);
    await update({ force: true });
    expect(await fs.readFile(at(GUARDRAILS), 'utf8')).toContain('managed-by: agents-universe');
  });

  it('an edit in a file we recorded does not stop it', async () => {
    await add('software-engineering');
    await fs.appendFile(at(GUARDRAILS), '\nAn edit.\n');
    await expect(update()).resolves.toMatchObject({ dryRun: false });
  });
});

describe('the command', () => {
  const CLI = path.resolve('dist/cli.js');
  const run = (args: string[], cwd: string, home: string) => {
    const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData'), NO_COLOR: '1' };
    delete env.CLAUDE_CONFIG_DIR;
    return spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8' });
  };

  it.each([['the project', []], ['the home folder', ['-g']]])('add in %s: exit code 1, the file and what to do', async (_where, flag) => {
    const home = at('home');
    const project = at('project');
    await fs.ensureDir(project);
    await fs.ensureDir(home);
    await fs.outputFile(path.join(flag.length > 0 ? home : project, GUARDRAILS), 'mine');
    const before = await tree();
    for (const extra of [['--dry-run'], ['-y']]) {
      const result = run(['add', 'software-engineering', ...flag, ...extra], project, home);
      expect(result.status, result.stdout + result.stderr).toBe(1);
      expect(result.stdout).toContain(`  ${flag.length > 0 ? '~/' : ''}${GUARDRAILS}`);
      expect(result.stdout).toContain('Move or rename it');
      expect(result.stdout).toContain('Error: nothing was changed.');
      expect(await tree()).toEqual(before);
    }
  });
});
