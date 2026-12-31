/**
 * The files an update leaves alone because the user changed them: the one rule of `agents update`, also read by the doctor so that it
 * offers `--force` only where a plain update would not write.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'fs-extra';
import { carriesManagedMarker } from './former-name.js';
import { HostProjector } from './projector.js';
import { canBeRead } from './recorded-removal.js';
import { itemOwner } from './single-items.js';
import { isSidecarDir, workspaceRootOf } from './state-dir.js';
import { assetOwners, type LockfileManifest } from './types.js';

export interface HeldFile {
  path: string;
  /** A harness copy (`projectedTo`), not a file of the state folder. */
  projection: boolean;
}

const hashOf = async (file: string): Promise<string> => `sha256:${crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex')}`;

/**
 * Whether a copy is still ours: it carries the managed marker (AGENTS.md anywhere in its text), or, for a file that cannot carry one,
 * its bytes are the recorded ones (ADR 0017 amendment).
 */
export async function isManagedCopy(absPath: string, isAgentsMd: boolean, recordedHash?: string): Promise<boolean> {
  const content = await fs.readFile(absPath, 'utf8');
  if (isAgentsMd) return carriesManagedMarker(content);
  if (HostProjector.hasManagedMarker(content)) return true;
  return recordedHash ? (await hashOf(absPath)) === recordedHash : false;
}

/**
 * Whether a file is `name`'s: by its owners, since `bundle` names only who wrote it first and stays after that bundle is removed. A
 * record with no owner is a single item (`agents add <skill>`), which is found by its own folder or file name.
 */
function belongsTo(owners: readonly string[], relPath: string, name: string): boolean {
  if (owners.length > 0) return owners.includes(name) || owners.includes(itemOwner(name));
  return relPath.split('/').some(part => part === name || part === `${name}.md`);
}

/** The held files of one bundle of an install. What is left alone (`leaveHosts`) is not written, so an edit there holds nothing back. */
export async function heldFiles(
  lockfile: LockfileManifest,
  stateDir: string,
  bundle: string,
  opts: { copyMode: boolean; leaveHosts?: readonly string[] },
): Promise<HeldFile[]> {
  const held: HeldFile[] = [];
  const files = Object.entries(lockfile.files ?? {});
  // A symlink-mode install can still hold copies (the Antigravity native lane copies its skills): those are checked file by file.
  // A Claude-only install has no library of its own (ADR 0153): copies an earlier release left there hold nothing back.
  for (const [relPath, meta] of isSidecarDir(stateDir) ? [] : files) {
    if (!opts.copyMode && meta.method !== 'copy') continue;
    if (!belongsTo(assetOwners(meta), relPath, bundle)) continue;
    const full = path.join(stateDir, relPath);
    if (!await fs.pathExists(full)) continue;
    const current = await hashOf(full).catch(() => null);
    if (current && current !== meta.hash) held.push({ path: relPath, projection: false });
  }
  const root = workspaceRootOf(stateDir);
  for (const [relPath, meta] of files) {
    for (const projected of meta.projectedTo ?? []) {
      const owners = [...new Set([...assetOwners(meta), ...(lockfile.projections?.[projected]?.owners ?? [])])];
      if (!belongsTo(owners, relPath, bundle)) continue;
      if (opts.leaveHosts?.includes(lockfile.projections?.[projected]?.host ?? '')) continue;
      const full = path.join(root, projected);
      if (await canBeRead(full) && !await isManagedCopy(full, projected === 'AGENTS.md', lockfile.projections?.[projected]?.hash)) {
        held.push({ path: projected, projection: true });
      }
    }
  }
  return held;
}
