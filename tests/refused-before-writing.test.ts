import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { InstallEngine } from '../src/core/installer.js';
import { InTheWayError } from '../src/core/files-in-the-way.js';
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

  it('a folder in the place of a file of the state folder', async () => {
    await fs.ensureDir(path.join(state(), 'skills/git-guardrails/SKILL.md'));
    await refused(dryRun => add('software-engineering', { dryRun }), ['.claude/.agents-universe/skills/git-guardrails/SKILL.md']);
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

  it('names an edited copy of the state folder together with it', async () => {
    await add('software-engineering');
    await fs.appendFile(path.join(state(), 'skills/git-guardrails/SKILL.md'), 'edit');
    await fs.outputFile(at('.claude/agents/distributed-systems-architect.md'), 'mine');
    const error = await refused(dryRun => add('backend-distributed-systems', { dryRun }),
      ['.claude/.agents-universe/skills/git-guardrails/SKILL.md', '.claude/agents/distributed-systems-architect.md']);
    expect(error.message).toContain('has user modifications');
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

describe('the other harnesses', () => {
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
