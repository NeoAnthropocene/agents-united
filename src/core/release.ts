/**
 * A Bundle or item that an install records but this release no longer has. It is never updated; its files and its owner entries stay until
 * `agents remove` takes them out. One answer and one wording for update and doctor.
 */
import { NotInRegistryError, type RegistryResolver } from './registry.js';
import { assetOwners, type InstallScope, type LockfileManifest } from './types.js';
import { itemOwner } from './single-items.js';

/** A Bundle is asked as a Bundle: its name may also be the short name of an item. */
export async function inRelease(registry: RegistryResolver, name: string, bundle: boolean): Promise<boolean> {
  if (bundle && !name.startsWith('domain:')) return !!await registry.getBundle(name);
  return registry.resolve(name).then(() => true, error => !(error instanceof NotInRegistryError));
}

/** The names of an install, Bundles and single items, that this release no longer has. */
export async function missingFromRelease(registry: RegistryResolver, lockfile: Partial<LockfileManifest>): Promise<string[]> {
  const recorded = [
    ...(lockfile.installed?.bundles ?? []).map(name => ({ name, bundle: true })),
    ...(lockfile.installed?.items ?? []).map(name => ({ name, bundle: false })),
  ];
  const missing: string[] = [];
  for (const { name, bundle } of recorded) if (!await inRelease(registry, name, bundle)) missing.push(name);
  return missing;
}

export function notInReleaseMessage(name: string, scope: InstallScope): string {
  return `This release no longer has ${name}. Its files stay as they are. To remove it: agents remove ${name}${scope === 'global' ? ' -g' : ''}`;
}

/**
 * Writes down every claim the missing ones have before the others are installed: an owner that only the `bundle` field names, and the
 * owners of a library file on its copies, would else be lost. Returns whether something changed.
 */
export function keepOwnership(lockfile: LockfileManifest, missing: readonly string[]): boolean {
  const gone = new Set(missing.flatMap(name => [name, itemOwner(name)]));
  let changed = false;
  const keep = (record: { owners?: string[] }, claims: readonly string[]): void => {
    const lost = claims.filter(owner => gone.has(owner) && !record.owners?.includes(owner));
    if (lost.length === 0) return;
    record.owners = [...new Set([...(record.owners ?? []), ...claims])];
    changed = true;
  };
  for (const record of Object.values(lockfile.files ?? {})) keep(record, assetOwners(record));
  for (const record of Object.values(lockfile.projections ?? {})) {
    const canonical = record.canonical?.replace(/^\.agents\//, '') ?? '';
    keep(record, [...(record.owners ?? []), ...assetOwners(lockfile.files?.[canonical])]);
  }
  return changed;
}
