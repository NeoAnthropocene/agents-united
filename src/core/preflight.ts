/**
 * The check a command runs before it changes anything: no place it may write to or remove from leads out of the workspace
 * (containment.ts). It is a module of its own because it reads the lockfile, and the modules that write use containment.ts.
 */
import path from 'node:path';
import fs from 'fs-extra';
import { readStateLockfile } from './carry-over.js';
import { linksFor, linksOut, refusal, type LinkOut } from './containment.js';
import { HOST_REGISTRY } from './hosts.js';
import { CODEX_STATE_DIR, SIDECAR_DIR, isCodexStateDir, isSidecarDir, stateDirFor } from './state-dir.js';
import { FORMER_SIDECAR_DIR } from './former-name.js';
import type { InstallScope, LockfileManifest } from './types.js';

/** The folders of a host folder, and of a state dir, that a command writes into. */
const KINDS = ['agents', 'skills', 'workflows', 'rules', 'commands', 'hooks', 'plugins'];
/** Files of the user's that entries are merged into: a link at one of them is followed, so it counts like a folder link. */
const SETTINGS = ['.claude/settings.json', '.claude/settings.local.json', '.agents/hooks.json', '.agents/mcp_config.json'];

const CODEX_PLACES = ['.codex', '.codex/agents', CODEX_STATE_DIR, '.agents', '.agents/skills'];

const HOSTS = Object.values(HOST_REGISTRY).filter(host => host.projectDir !== '.');
const HOST_DIRS = [...new Set(HOSTS.map(host => host.projectDir))];
/** Each host's own subfolders, whatever it calls them: every field of the registry that ends in `Subdir`. */
const HOST_SUBDIRS = HOSTS.flatMap(host => Object.entries(host)
  .filter((entry): entry is [string, string] => entry[0].endsWith('Subdir') && typeof entry[1] === 'string')
  .map(([, folder]) => `${host.projectDir}/${folder}`));

/** The folders a sidecar's move into the store would take from and put into; empty when there is nothing to move. */
async function sidecarPlaces(stateDir: string, root: string): Promise<string[]> {
  if (isSidecarDir(stateDir) || isCodexStateDir(stateDir)) return [];
  const sidecar = stateDirFor(root, 'sidecar');
  if (!(await fs.pathExists(path.join(sidecar, 'agents-universe.json')))) return [];
  if (await fs.pathExists(path.join(stateDir, 'agents-universe.json'))) return [];
  const places: string[] = [];
  const walk = async (rel: string): Promise<void> => {
    for (const entry of await fs.readdir(path.join(sidecar, rel), { withFileTypes: true })) {
      const child = path.join(rel, entry.name);
      const to = path.join(stateDir, child);
      places.push(path.dirname(path.join(sidecar, child)), path.dirname(to));
      const there = await fs.lstat(to).catch(() => null);
      // What is not there is moved whole, and a link at a Skill's folder is replaced: neither is walked into.
      if (entry.isDirectory() && there && !(there.isSymbolicLink() && path.basename(path.dirname(to)) === 'skills')) await walk(child);
    }
  };
  await walk('');
  // The library is written from the package (ADR 0153): the record names where.
  const record: LockfileManifest | null = await fs.readJson(path.join(sidecar, 'agents-universe.json')).catch(() => null);
  for (const key of Object.keys(record?.files ?? {})) places.push(folderOf(stateDir, key));
  return places;
}

/** Every folder of a package of ours; a link to a file there, and a Skill's own folder, are items and are replaced, never followed. */
async function packageFolders(dir: string): Promise<string[]> {
  const found: string[] = [dir];
  if (!(await fs.lstat(dir).catch(() => null))?.isDirectory()) return found;
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const child = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await packageFolders(child));
    else if (entry.isSymbolicLink() && path.basename(dir) !== 'skills' && !(await fs.stat(child).catch(() => null))?.isFile()) found.push(child);
  }
  return found;
}

/** The folder a recorded file is in, down to `skills` for a file of a Skill: what is below that is the item. */
function folderOf(base: string, relPath: string): string {
  const parts = relPath.split(/[\\/]/);
  const skill = parts.findIndex((part, index) => part === 'skills' && index + 2 < parts.length);
  return path.resolve(base, ...parts.slice(0, skill < 0 ? -1 : skill + 1));
}

/** Every place the lockfile of `stateDir` names. */
function recordedPlaces(stateDir: string, root: string, lock: LockfileManifest): string[] {
  const places: string[] = [];
  for (const key of Object.keys(lock.files ?? {})) places.push(folderOf(stateDir, key));
  const fromRoot = [
    ...Object.keys(lock.projections ?? {}),
    ...Object.values(lock.files ?? {}).flatMap(record => record?.projectedTo ?? []),
    ...(lock.carryOver?.moves ?? []).flatMap(move => [move.from, move.to]),
  ];
  for (const rel of fromRoot) places.push(folderOf(root, rel));
  const guard = lock.sessionGuard && !('off' in lock.sessionGuard) ? lock.sessionGuard.file : undefined;
  const preset = lock.permissionPreset && !('off' in lock.permissionPreset) ? lock.permissionPreset.file : undefined;
  for (const file of [guard, preset, lock.antigravityHooks?.file, lock.antigravityMcp?.file]) {
    if (file !== undefined) places.push(path.resolve(root, file));
  }
  return places;
}

/**
 * Run before a command changes anything, and for a dry run: every place in the workspace that the hosts use, every place the
 * lockfiles name, and every place a sidecar's move would touch, stays inside the workspace. Only these are looked at: a host folder
 * can hold worktrees with their `node_modules`.
 */
export async function assertStaysInside(targets: Iterable<readonly [string, InstallScope]>, options: { followLinks?: boolean; replaceGuard?: boolean }): Promise<void> {
  const found = new Map<string, LinkOut>();
  let base = '';
  for (const [stateDir, scope] of targets) {
    const links = linksFor(stateDir, scope, options.followLinks);
    if (links.follow) continue;
    const { root } = links;
    base = root;
    const dir = path.resolve(stateDir);
    const look = async (places: readonly string[]): Promise<void> => {
      for (const place of places) {
        for (const out of await linksOut(root, place)) if (!found.has(out.link)) found.set(out.link, out);
      }
    };
    // The Codex package writes into these only, so a link of the user's anywhere else is none of its business.
    const codex = isCodexStateDir(dir);
    const tops = codex ? [] : [...HOST_DIRS.map(name => path.join(root, name)), path.join(root, ...SIDECAR_DIR.split('/')), path.join(root, ...FORMER_SIDECAR_DIR.split('/')), dir];
    const places: string[] = [];
    for (const top of tops) {
      places.push(top, ...KINDS.map(kind => path.join(top, kind)), ...await packageFolders(path.join(top, 'plugins')));
    }
    places.push(...(codex ? CODEX_PLACES : [...HOST_SUBDIRS, ...SETTINGS]).map(file => path.join(root, ...file.split('/'))));
    // The folders first, so a link is named where it stands.
    await look(places);
    const lock = await readStateLockfile(dir, { replaceGuard: options.replaceGuard });
    if (lock) await look(recordedPlaces(dir, root, lock));
    await look(await sidecarPlaces(dir, root));
  }
  if (found.size > 0) throw new Error(`${refusal(base, [...found.values()])} Nothing was changed.`);
}
