/**
 * Installs made under the former name, for the carry-over tests (ADR 0132). The fixtures under `tests/fixtures/former-name/` were
 * written by the release before the rename (`add universal-orchestration --copy`), cut down to one Skill; `__HOME__` stands for the
 * made-up home folder of a global install.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'fs-extra';
import { InstallEngine } from '../../src/core/installer.js';
import { RegistryResolver } from '../../src/core/registry.js';
import { UpdateEngine } from '../../src/core/updater.js';

export const BUNDLE = 'universal-orchestration';
export const FORMER = /agents[-_]united|Agents United/i;

export type Kind = 'claude' | 'cline' | 'agy' | 'global';
/** The options the old installs were made with, for a fresh install under the new name. */
export const ADD_ARGS: Record<Kind, string[]> = {
  claude: ['-t', 'claude', '--native', '--session-guard'],
  cline: ['-t', 'cline', '--native'],
  agy: ['-t', 'agents', '--allow-tba-hosts', '--native'],
  global: ['-t', 'claude', '--native', '--session-guard', 'user', '-g'],
};

export interface Install {
  root: string;
  ws: string;
  home: string;
  /** Where the install lives: the home folder for a global one. */
  base: string;
  /** The extra flag a command needs to address this install. */
  scope: string[];
}

const place = (root: string, kind: Kind): Install => {
  const ws = path.join(root, 'ws');
  const home = path.join(root, 'home');
  return { root, ws, home, base: kind === 'global' ? home : ws, scope: kind === 'global' ? ['-g'] : [] };
};

export async function emptyInstall(root: string, kind: Kind): Promise<Install> {
  const install = place(root, kind);
  await fs.remove(root);
  await fs.ensureDir(install.ws);
  await fs.ensureDir(install.home);
  return install;
}

export async function formerInstall(root: string, kind: Kind): Promise<Install> {
  const install = await emptyInstall(root, kind);
  await fs.copy(path.resolve('tests/fixtures/former-name', kind), root);
  if (kind === 'global') await placeHome(install);
  return install;
}

/** A global install records absolute paths: write the made-up home into them, and the hash of the entry as it then reads. */
async function placeHome({ home }: Install): Promise<void> {
  const claude = path.join(home, '.claude');
  const settingsFile = path.join(claude, 'settings.json');
  const settings = await fs.readJson(settingsFile);
  let sessionHandler: object | undefined;
  for (const group of settings.hooks.PreToolUse) {
    for (const handler of group.hooks) {
      handler.args[0] = path.join(home, ...handler.args[0].replace('__HOME__/', '').split('/'));
      if (handler.args[0].endsWith('-session-guard.js')) sessionHandler = handler;
    }
  }
  await fs.writeFile(settingsFile, `${JSON.stringify(settings, null, 2)}\n`);
  const lockFile = path.join(claude, '.agents-united', 'agents-united.json');
  const lock = await fs.readJson(lockFile);
  lock.sessionGuard.file = settingsFile;
  lock.sessionGuard.handlerHash = crypto.createHash('sha256').update(JSON.stringify(sessionHandler)).digest('hex').slice(0, 16);
  await fs.writeFile(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
}

export function cli(install: Install, args: string[], cwd: string = install.ws): { status: number | null; text: string } {
  const env: Record<string, string | undefined> = { ...process.env, HOME: install.home, USERPROFILE: install.home };
  delete env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS;
  const result = spawnSync(process.execPath, [path.resolve('dist/cli.js'), ...args], { cwd, encoding: 'utf8', env: env as NodeJS.ProcessEnv, timeout: 120000 });
  // eslint-disable-next-line no-control-regex
  return { status: result.status, text: `${result.stdout}\n${result.stderr}`.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '') };
}

/** The CLI no longer makes a Cline install, so that kind is made by the engine, as `add -t cline --native` made it. */
export async function add(install: Install, kind: Kind, bundle: string = BUNDLE, more: string[] = []): Promise<{ status: number | null; text: string }> {
  if (kind !== 'cline') return cli(install, ['add', bundle, '-y', '--copy', '--allow-missing-prereqs', ...ADD_ARGS[kind], ...more]);
  await new InstallEngine(new RegistryResolver()).install(bundle, {
    scope: 'project', method: 'copy', hosts: ['agents'], fanout: ['cline'], nativeLane: true, implicitStore: true,
    mode: 'operational', allowMissingPrereqs: true, targetDir: path.join(install.ws, '.agents'), followLinks: more.includes('--follow-links'),
  });
  return { status: 0, text: '' };
}

/**
 * `agents update` now leaves the Cline copies of an install as they are and says so. The engine can still write them, so this finishes
 * the update for the comparisons with a fresh install.
 */
export async function finishClineUpdate(install: Install, followLinks = false): Promise<void> {
  await new UpdateEngine().update('__all__', { targetDir: path.join(install.ws, '.agents'), scope: 'project', followLinks });
}

/** Every file below `dir` as `relative path -> bytes`. */
export async function tree(dir: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const walk = async (folder: string): Promise<void> => {
    for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) await walk(file);
      else out.set(path.relative(dir, file).split(path.sep).join('/'), await fs.readFile(file, 'utf8'));
    }
  };
  if (await fs.pathExists(dir)) await walk(dir);
  return out;
}

export const paths = async (dir: string): Promise<string[]> => [...(await tree(dir)).keys()].sort();

/** A Skill that reads what an earlier version wrote names the former place in its own text: a file as the catalog ships it is not a leftover. */
async function asShipped(file: string, text: string): Promise<boolean> {
  const inSkill = /(?:^|\/)skills\/(.+)$/.exec(file)?.[1];
  if (!inSkill) return false;
  const shipped = await fs.readFile(path.resolve('registry/skills', inSkill), 'utf8').catch(() => undefined);
  // A host's copy can differ from the catalog's file elsewhere (frontmatter, marker), so only the lines that carry the name count.
  const theirs = new Set(shipped?.split(/\r?\n/));
  return text.split(/\r?\n/).filter(line => FORMER.test(line)).every(line => theirs.has(line));
}

/** The files that still carry the former name, in their path or their text. */
export async function formerLeft(dir: string): Promise<string[]> {
  const left: string[] = [];
  for (const [file, text] of await tree(dir)) {
    if (FORMER.test(file) || (FORMER.test(text) && !(await asShipped(file, text)))) left.push(file);
  }
  return left;
}
