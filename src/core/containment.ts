/**
 * In a project scope a command only writes, moves and deletes inside the real workspace folder. A project can hold a folder link that
 * leads anywhere, so such a link stops the command, unless the user says on the command line that it is theirs (`--follow-links`). The
 * answer is never read from a file of the project. In the global scope the root is the user's own home, and links there are followed.
 */
import { readlink, realpath } from 'node:fs/promises';
import path from 'node:path';
import fs from 'fs-extra';
import { workspaceRootOf } from './state-dir.js';
import type { InstallScope } from './types.js';

/** What a write or a removal is held to: the workspace it belongs to, and whether the user's own links out of it are followed. */
export interface Links {
  root: string;
  follow: boolean;
}

/** For a caller that has checked the folder itself. */
export const CHECKED_BY_CALLER: Links = { root: '', follow: true };

export interface LinkOut {
  link: string;
  leadsTo: string;
}

export const linksFor = (stateDir: string, scope: InstallScope, followLinks: boolean | undefined): Links =>
  ({ root: workspaceRootOf(stateDir), follow: scope === 'global' || followLinks === true });

/** Is `target` below `folder`? Compared by whole path parts, so a sibling that shares the first letters is not. */
export function isBelow(folder: string, target: string): boolean {
  const rel = path.relative(folder, target);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/**
 * Every link from `root` down to `target` (itself included) that leads outside the root or nowhere. A target that is not written
 * below the root (the user's own settings file) is not governed here.
 */
export async function linksOut(root: string, target: string): Promise<LinkOut[]> {
  const base = path.resolve(root);
  if (!isBelow(base, path.resolve(target))) return [];
  const realBase = await realpath(base).catch(() => undefined);
  if (realBase === undefined) return [];
  const found: LinkOut[] = [];
  let current = base;
  for (const part of path.relative(base, path.resolve(target)).split(path.sep)) {
    current = path.join(current, part);
    const stat = await fs.lstat(current).catch(() => null);
    if (!stat) break;
    if (!stat.isSymbolicLink()) continue;
    const real = await realpath(current).catch(() => undefined);
    if (real !== undefined && (path.relative(realBase, real) === '' || isBelow(realBase, real))) continue;
    found.push({ link: current, leadsTo: real ?? await readlink(current) });
  }
  return found;
}

const shown = (root: string, file: string): string => path.relative(root, file).split(path.sep).join('/');

/** One message for all of them, so the user can judge each before letting the command follow them. */
export const refusal = (root: string, found: readonly LinkOut[]): string => {
  const named = found.map(({ link, leadsTo }) => `${shown(path.resolve(root), link)} is a link that leads outside the workspace, to ${leadsTo}.`).join(' ');
  return `${named} If you made ${found.length > 1 ? 'these links' : 'this link'} yourself, run the command again with --follow-links (from a menu, run \`agents add <name> --follow-links\`).`;
};

/** Throws when `target`, or a folder on the way to it, is a link out of the workspace. */
export async function assertInside(links: Links, target: string): Promise<void> {
  if (links.follow) return;
  const found = await linksOut(links.root, target);
  if (found.length > 0) throw new Error(refusal(links.root, found));
}

/** Where the item of a path starts: the file, or the Skill's folder when the path has `skills/<name>/` in it. */
export function itemStart(parts: string[]): number {
  const skill = parts.findIndex((part, index) => part === 'skills' && index + 2 < parts.length);
  return skill < 0 ? parts.length : skill + 2;
}

/** The link at our item, when there is one: at the Skill's folder, inside it, or at the file itself. */
export async function linkAtItem(root: string, file: string): Promise<string | undefined> {
  const parts = path.relative(root, file).split(path.sep);
  for (let length = itemStart(parts); length <= parts.length; length += 1) {
    const item = path.join(root, ...parts.slice(0, length));
    if ((await fs.lstat(item).catch(() => null))?.isSymbolicLink()) return item;
  }
  return undefined;
}
