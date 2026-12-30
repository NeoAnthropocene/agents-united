/**
 * No command loses text that a user edited in a managed file: before such a file is written over or deleted, a copy of it is saved under
 * `.agents-universe-backup/<run>/` in the workspace (or, for a home install, in the home folder). The save comes first: when it fails,
 * the file is neither written nor deleted and the command stops.
 *
 * A file is edited when its bytes differ from a hash recorded for it, other than by line endings alone. The hashes are read before the
 * first write of a command. A file is looked at once in a run: after that it holds what this run wrote, so a later write neither saves it
 * again nor takes our own text for an edit.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import { constants } from 'node:fs';
import { access, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { isBelow, linkAtItem } from './containment.js';
import { FORMER_LOCKFILE, FORMER_SESSION_GUARD_SCRIPT_NAME, FORMER_SIDECAR_DIR } from './former-name.js';
import { LOCKFILE, stateDirFor, workspaceRootOf } from './state-dir.js';
import type { LockfileManifest } from './types.js';

export const BACKUP_DIR = '.agents-universe-backup';

/** Said wherever a command offers `--force`. */
export const SAVED_FIRST = `Your version is saved under ${BACKUP_DIR}/ first.`;

/** A save that could not be made, or a backup folder that cannot be used. The command stops. */
export class BackupError extends Error {
  public override readonly name = 'BackupError';
}

export interface SavedFile {
  /** The workspace or home folder both paths are in. */
  root: string;
  /** The file, from the root, with `/`. */
  file: string;
  /** Its copy, from the root, with `/`. In a dry run nothing is there. */
  copy: string;
}

const fold = (file: string): string => (process.platform === 'win32' ? path.resolve(file).toLowerCase() : path.resolve(file));
const posix = (file: string): string => file.split(path.sep).join('/');
const sha = (bytes: Buffer): string => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
const withLf = (bytes: Buffer): Buffer => Buffer.from(bytes.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** The saves of one command. */
export class BackupRun {
  /** Set by the first engine the command calls. */
  public dryRun: boolean | undefined;
  /** True while a dry run plans something that the real run would leave as it is. */
  public paused = false;
  public readonly saved: SavedFile[] = [];
  private readonly started = new Date().toISOString().replace(/\.\d+Z$/, 'Z').replace(/:/g, '-');
  private readonly roots = new Set<string>();
  private readonly hashes = new Map<string, Set<string>>();
  private readonly handled = new Set<string>();
  private readonly folders = new Map<string, string>();

  /** Run `work` with this run: every save it makes is listed in `saved`, also when it throws. */
  public run<T>(work: () => Promise<T>): Promise<T> {
    return storage.run(this, work);
  }

  /** Before the first write below the root of `stateDir`: the backup folder must be usable, and the recorded hashes are read. */
  public async attach(stateDir: string): Promise<void> {
    const root = workspaceRootOf(stateDir);
    if (!this.roots.has(root)) await assertBackupFolder(root);
    this.roots.add(root);
    const dirs = [path.resolve(stateDir), stateDirFor(root, 'store'), stateDirFor(root, 'sidecar'), path.join(root, ...FORMER_SIDECAR_DIR.split('/'))];
    for (const dir of new Set(dirs)) {
      for (const name of [LOCKFILE, FORMER_LOCKFILE]) {
        const lock: LockfileManifest | null = await fs.readJson(path.join(dir, name)).catch(() => null);
        if (lock) this.record(root, dir, lock);
      }
    }
  }

  private record(root: string, stateDir: string, lock: LockfileManifest): void {
    const note = (base: string, rel: string, hash: unknown): void => {
      if (typeof hash !== 'string' || hash === '') return;
      const key = fold(path.join(base, ...rel.split(/[\\/]/)));
      this.hashes.set(key, (this.hashes.get(key) ?? new Set()).add(hash));
    };
    for (const [rel, record] of Object.entries(lock.files ?? {})) note(stateDir, rel, record?.hash);
    for (const [rel, record] of Object.entries(lock.projections ?? {})) note(root, rel, record?.hash);
    for (const [rel, hash] of Object.entries(lock.writtenHashes ?? {})) note(root, rel, hash);
    const guard = lock.sessionGuard && !('off' in lock.sessionGuard) ? lock.sessionGuard : undefined;
    if (guard) note(path.dirname(path.resolve(root, guard.file)), `hooks/${FORMER_SESSION_GUARD_SCRIPT_NAME}`, guard.scriptHash);
  }

  /** What was recorded and looked at below `from` now holds for `to`: an install that moves takes its records along. */
  public moved(from: string, to: string): void {
    const source = fold(from);
    const target = fold(to);
    const below = (key: string): string | undefined => (key === source || key.startsWith(`${source}${path.sep}`) ? target + key.slice(source.length) : undefined);
    for (const [key, hashes] of [...this.hashes]) {
      const next = below(key);
      if (next !== undefined) this.hashes.set(next, hashes);
    }
    for (const key of [...this.handled]) {
      const next = below(key);
      if (next !== undefined) this.handled.add(next);
    }
  }

  /** This file now holds what the run wrote. */
  public wrote(file: string): void {
    this.handled.add(fold(file));
  }

  /** The root a file is saved under: the closest one this run works in, else the home folder (a guard in the user settings). */
  private rootOf(file: string): string {
    const holds = [...this.roots, path.resolve(os.homedir())].filter(root => isBelow(root, file));
    const root = holds.sort((a, b) => b.length - a.length)[0];
    if (root === undefined) throw new BackupError(`Could not save ${file}: it is in no folder of this command. It was not changed.`);
    return root;
  }

  /**
   * Call before `file` is written over with `next`, or deleted (no `next`). Saves it when it holds an edit. A link is never read through,
   * and a file whose text is already `next` needs no copy.
   */
  public async save(file: string, next?: Buffer): Promise<void> {
    const absolute = path.resolve(file);
    const key = fold(absolute);
    if (this.handled.has(key)) return;
    const stat = await fs.lstat(absolute).catch(() => null);
    if (!stat) {
      this.handled.add(key);
      return;
    }
    if (!stat.isFile()) return;
    const root = this.rootOf(absolute);
    if (await linkAtItem(root, absolute)) return;
    const shown = posix(path.relative(root, absolute));
    let bytes: Buffer;
    try {
      bytes = await fs.readFile(absolute);
    } catch (error) {
      throw new BackupError(`Could not save your version of ${shown}: ${reasonOf(error)}. It was not changed.`);
    }
    const recorded = this.hashes.get(key);
    const unedited = (next !== undefined && withLf(bytes).equals(withLf(next))) || recorded?.has(sha(bytes)) === true || recorded?.has(sha(withLf(bytes))) === true;
    if (!unedited) await this.copy(root, shown, bytes);
    this.handled.add(key);
  }

  private async copy(root: string, shown: string, bytes: Buffer): Promise<void> {
    let copy = `${BACKUP_DIR}/${this.folders.get(root) ?? this.started}/${shown}`;
    if (!this.dryRun) {
      try {
        copy = `${BACKUP_DIR}/${await this.folderFor(root)}/${shown}`;
        const target = path.join(root, ...copy.split('/'));
        await fs.ensureDir(path.dirname(target));
        await fs.writeFile(target, bytes, { flag: 'wx' });
      } catch (error) {
        throw new BackupError(`Could not save your version of ${shown} to ${copy}: ${reasonOf(error)}. ${shown} was not changed.`);
      }
    }
    this.saved.push({ root, file: shown, copy });
  }

  /** The folder of this run below the root, made at the first save: two runs of the same second get two folders. */
  private async folderFor(root: string): Promise<string> {
    const made = this.folders.get(root);
    if (made !== undefined) return made;
    await assertBackupFolder(root);
    const base = path.join(root, BACKUP_DIR);
    await fs.ensureDir(base);
    await fs.writeFile(path.join(base, '.gitignore'), '*\n', { flag: 'wx' }).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
    });
    for (let number = 1; ; number += 1) {
      const name = number === 1 ? this.started : `${this.started}-${number}`;
      try {
        await fs.mkdir(path.join(base, name));
        this.folders.set(root, name);
        return name;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      }
    }
  }
}

/** The backup folder is a folder that can be written and is inside the root, also when the user follows their own links. */
async function assertBackupFolder(root: string): Promise<void> {
  const folder = path.join(root, BACKUP_DIR);
  const stat = await fs.lstat(folder).catch(() => null);
  if (!stat) return;
  const refuse = (why: string): never => {
    throw new BackupError(`${folder} ${why}. Edited files are saved there before they are replaced or deleted, so nothing was changed. Move it away and run the command again.`);
  };
  if (stat.isSymbolicLink()) {
    const real = await realpath(folder).catch(() => undefined);
    const base = await realpath(root);
    if (real === undefined || !(real === base || isBelow(base, real))) refuse('is a link that leads outside the folder of this install, or nowhere');
  }
  if (!(await fs.stat(folder).catch(() => null))?.isDirectory()) refuse('is not a folder');
  await access(folder, constants.W_OK | constants.X_OK).catch(() => refuse('cannot be written'));
}

const storage = new AsyncLocalStorage<BackupRun>();

/** An engine's entry: the run of the command that called it, or one of its own. */
export function withBackups<T>(dryRun: boolean | undefined, work: () => Promise<T>): Promise<T> {
  const run = storage.getStore() ?? new BackupRun();
  run.dryRun ??= dryRun === true;
  return storage.run(run, work);
}

export const attachBackups = async (stateDir: string): Promise<void> => storage.getStore()?.attach(stateDir);

/** True in a dry run: what would be saved is listed, with the same calls that save it. */
export const planningSaves = (): boolean => storage.getStore()?.dryRun === true && storage.getStore()?.paused !== true;

/** Plan nothing for what the real run would leave as it is. */
export async function withoutPlanning<T>(skip: boolean, work: () => Promise<T>): Promise<T> {
  const run = storage.getStore();
  if (!run || !skip) return work();
  const before = run.paused;
  run.paused = true;
  try {
    return await work();
  } finally {
    run.paused = before;
  }
}

/** Before `file` is written over with `next`, or deleted. */
export const saveBeforeChange = async (file: string, next?: Buffer | string): Promise<void> =>
  storage.getStore()?.save(file, typeof next === 'string' ? Buffer.from(next, 'utf8') : next);

/**
 * Before a file or a whole folder is replaced by `from`, or deleted. `removing`: everything in it goes, so also what `from` does not
 * bring. Links are not followed.
 */
export async function saveTreeBeforeChange(
  target: string,
  opts: { from?: string; removing?: boolean; filter?: (source: string) => boolean; skip?: (file: string) => boolean } = {},
): Promise<void> {
  if (!storage.getStore()) return;
  const { from, removing, filter, skip } = opts;
  const stat = await fs.lstat(target).catch(() => null);
  if (!stat || stat.isSymbolicLink()) return;
  const brought = from !== undefined && (!filter || filter(from)) ? await fs.stat(from).catch(() => null) : null;
  if (stat.isDirectory()) {
    for (const entry of await fs.readdir(target)) {
      await saveTreeBeforeChange(path.join(target, entry), { ...opts, from: brought?.isDirectory() ? path.join(from!, entry) : undefined });
    }
    return;
  }
  if (skip?.(target)) return;
  if (brought?.isFile()) await saveBeforeChange(target, await fs.readFile(from!));
  else if (removing) await saveBeforeChange(target);
}

export const backupsMoved = (from: string, to: string): void => storage.getStore()?.moved(from, to);
export const backupsWrote = (file: string): void => storage.getStore()?.wrote(file);
