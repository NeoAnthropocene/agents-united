/**
 * Removing what a lockfile records, and writing our own files. The record says where, and it is not proof: a link is only unlinked, a
 * folder is never removed (what we record is always a file), and behind a link that leads out of the workspace only a file whose content
 * shows it is ours goes. A write never goes through a link at our item: a project can hold one, and it may lead anywhere.
 */
import crypto from 'node:crypto';
import { noteWrite, saveBeforeChange, hasHash } from './backup.js';
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import fs from 'fs-extra';
import { assertInside, isBelow, itemStart, linkAtItem, type Links } from './containment.js';
export { linkAtItem } from './containment.js';
import { carriesManagedMarker } from './former-name.js';
import { HostProjector } from './projector.js';
import type { LockfileManifest } from './types.js';

/** Does the content show the file is ours: our managed marker, or one of the recorded hashes? */
export async function isProvenOurs(file: string, label: string, hashes: ReadonlyArray<string | undefined>): Promise<boolean> {
  const bytes = await fs.readFile(file).catch(() => undefined);
  if (!bytes) return false;
  const text = bytes.toString('utf8');
  if (label === 'AGENTS.md' ? carriesManagedMarker(text) : HostProjector.hasManagedMarker(text)) return true;
  return hashes.some(hash => !!hash && hasHash(bytes, hash));
}

/** An ordinary file with no link at it or above it below `base`: what is recorded as a link and is this, is not the link we made. */
export async function isPlainFile(base: string, relPath: string): Promise<boolean> {
  let current = base;
  let stat: fs.Stats | null = null;
  for (const part of relPath.split(/[\\/]/)) {
    current = path.join(current, part);
    stat = await fs.lstat(current).catch(() => null);
    if (!stat || stat.isSymbolicLink()) return false;
  }
  return stat?.isFile() === true;
}

/**
 * Why `file` may not be removed, not even with `--force`; `undefined` when it may (or nothing is there, or it is a link). `root` is the
 * workspace the lockfile belongs to.
 */
export async function whyKept(root: string, file: string, label: string, hashes: ReadonlyArray<string | undefined>): Promise<string | undefined> {
  if (await linkAtItem(root, file)) return undefined;
  const stat = await fs.lstat(file).catch(() => null);
  if (!stat) return undefined;
  if (stat.isDirectory()) {
    return `${label} has user modifications: a folder is there, and only a file was installed. A folder is never removed; move or delete it by hand and run the command again.`;
  }
  const realRoot = await realpath(root);
  const realFolder = await realpath(path.dirname(file));
  if (realFolder === realRoot || isBelow(realRoot, realFolder) || await isProvenOurs(file, label, hashes)) return undefined;
  return `${label} leads outside the workspace through a link and its content does not show that it is ours, so it is not removed, not even with --force. Delete it by hand and run the command again.`;
}

/** Remove one recorded item. A link at it is only unlinked, whatever is followed: its target is never removed. Throws, with the reason, when it has to stay. */
export async function removeRecorded(links: Links, file: string, label: string, hashes: ReadonlyArray<string | undefined>): Promise<void> {
  const { root } = links;
  const link = await linkAtItem(root, file);
  // A link above the item that leads out of the workspace stops the removal, unless it is followed.
  await assertInside(links, path.dirname(link ?? file));
  if (link) {
    await fs.unlink(link);
    return;
  }
  const stat = await fs.lstat(file).catch(() => null);
  if (!stat) return;
  const reason = await whyKept(root, file, label, hashes);
  if (reason) throw new Error(reason);
  await saveBeforeChange(file);
  await fs.remove(file);
}

/**
 * Is there something to read at this path? Not `pathExists`: on Windows that says yes for a link that leads nowhere.
 */
export const canBeRead = async (file: string): Promise<boolean> => (await fs.stat(file).catch(() => null)) !== null;

/**
 * Unlink what is a link at our item, and return its full path. The item is the file, or for a path with `skills/<name>/` in it the
 * Skill's folder with everything below it. A link above the item that leads out of the workspace is followed only when the user says so.
 */
export async function unlinkAtItem(base: string, relPath: string, links: Links): Promise<string> {
  const parts = relPath.split(/[\\/]/);
  const start = itemStart(parts);
  await assertInside(links, path.join(base, ...parts.slice(0, start - 1)));
  for (let length = start; length <= parts.length; length += 1) {
    const item = path.join(base, ...parts.slice(0, length));
    if ((await fs.lstat(item).catch(() => null))?.isSymbolicLink()) await fs.unlink(item);
  }
  return path.join(base, ...parts);
}

/**
 * Write a whole file that is ours. Not for a file of the user's that we only merge entries into: people link those on purpose. An edited
 * file is saved first.
 */
export async function writeOwnFile(base: string, relPath: string, content: string | Buffer, links: Links): Promise<void> {
  const file = await unlinkAtItem(base, relPath, links);
  await saveBeforeChange(file, content);
  await fs.ensureDir(path.dirname(file));
  await fs.writeFile(file, content, 'utf8');
  noteWrite(file);
}

/**
 * Write our own state (a lockfile, the team guard's record) or a guard script, which is only written where its text shows it is ours:
 * nothing of the user's is in them, so nothing is saved.
 */
export async function writeStateFile(base: string, relPath: string, content: string, links: Links): Promise<void> {
  const file = await unlinkAtItem(base, relPath, links);
  await fs.ensureDir(path.dirname(file));
  await fs.writeFile(file, content, 'utf8');
}

/** `bundleWorkflows` stands before the long lists of `installed`, where a reader of the file finds it. */
function inReadingOrder(lock: LockfileManifest): object {
  const { bundleWorkflows, ...rest } = lock;
  if (!bundleWorkflows) return lock;
  const entries: [string, unknown][] = Object.entries(rest);
  entries.splice(entries.findIndex(([key]) => key === 'installed'), 0, ['bundleWorkflows', bundleWorkflows]);
  return Object.fromEntries(entries);
}

/** The record as it is written: an empty `installed.workflows`, the field of an earlier design, is left out. */
export function writeLockfileAt(file: string, lock: LockfileManifest, links: Links): Promise<void> {
  return writeStateFile(path.dirname(file), path.basename(file), lockfileText(lock), links);
}

/** The bytes that `writeLockfileAt` writes. */
export function lockfileText(lock: LockfileManifest): string {
  if (lock.installed?.workflows?.length === 0) delete lock.installed.workflows;
  return `${JSON.stringify(inReadingOrder(lock), null, 2)}\n`;
}

/** The empty folders a removed projection leaves behind (`.claude/agents/`, then `.claude/`), never the root or anything above it. */
export async function removeEmptyProjectionDirs(root: string, relPath: string): Promise<void> {
  let dir = path.dirname(path.join(root, relPath));
  while (isBelow(path.resolve(root), path.resolve(dir))) {
    try {
      if ((await fs.readdir(dir)).length > 0) break;
      await fs.rmdir(dir);
    } catch {
      break;
    }
    dir = path.dirname(dir);
  }
}
