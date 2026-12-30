import type { LockfileAsset, LockfileManifest, ResolvedAssets } from './types.js';
import { assetOwners, mergeAssetOwners } from './types.js';

/**
 * ADR 0145: an agent, Skill or workflow that was added on its own is an owner in the lockfile, as a Bundle is. `installed.items` lists it by
 * its plain name, and `item:<name>` stands in the owner lists. The name is always the full one of the registry (`subagent-…`,
 * `workflow-…`), never the short form that was typed, so one owner names one item.
 */
const PREFIX = 'item:';
/** How an earlier release named the owner of an Antigravity file that came with a single item. */
const FORMER_OWNER = 'unbundled';

export const itemOwner = (name: string): string => `${PREFIX}${name}`;

/** The name of the single item an owner stands for; undefined for a Bundle or a department. */
export const itemOf = (owner: string): string | undefined => (owner.startsWith(PREFIX) ? owner.slice(PREFIX.length) : undefined);

/** An owner as a person reads it. */
export const ownerName = (owner: string): string => itemOf(owner) ?? owner;

/** The full name of the single item that was resolved. */
export function itemName(resolved: ResolvedAssets): string {
  return (resolved.agents[0] ?? resolved.skills[0] ?? resolved.workflows[0] ?? '').replace(/\.md$/, '');
}

/** Who owns what this resolution installs: the Bundle, the department, or the single item. */
export function ownerOf(resolved: ResolvedAssets): string {
  return resolved.targetBundle ?? itemOwner(itemName(resolved));
}

const isBundle = (owner: string): boolean => itemOf(owner) === undefined && !owner.startsWith('domain:');

/**
 * The owners of a library file after `owner` wrote it. An add-on Bundle has the files of its parent without owning them: only `bundle` in
 * the record names it. A department or a single item must not push that claim aside, in either order, or its removal would take the
 * file from the add-on.
 */
export function ownersAfter(existing: LockfileAsset | undefined, owner: string, declares: boolean): string[] {
  if (!isBundle(owner)) return mergeAssetOwners(existing, owner);
  const owners = existing?.owners ?? [];
  const joins = declares || (owners.length > 0 && !owners.some(isBundle));
  return joins ? [...new Set([...owners, owner])] : owners;
}

/** Whether anything is installed: a Bundle, a department or a single item. */
export function holdsNothing(lockfile: LockfileManifest): boolean {
  return lockfile.installed.bundles.length === 0 && !lockfile.installed.items?.length;
}

/** The single item a file of the library belongs to. */
function itemOfFile(key: string): string | undefined {
  const [folder, name] = key.replace(/^\.agents\//, '').split('/');
  if (!name) return undefined;
  if (folder === 'skills') return name;
  if (folder === 'agents' || folder === 'workflows') return name.replace(/\.md$/, '');
  return folder === 'rules' ? /^skill-(.+)-activation\.md$/.exec(name)?.[1] : undefined;
}

/**
 * Gives the single items of an earlier version their owner and their place in `installed.items`. That version recorded no owner at all for
 * them, while a file that a Bundle brought always names the Bundle. Only the object is changed; what writes the lockfile keeps it.
 */
export function adoptOldItems(lockfile: LockfileManifest): void {
  const adopted = new Map<string, string>();
  for (const [key, record] of Object.entries(lockfile.files ?? {})) {
    const name = itemOfFile(key);
    if (!name || !record.hash || assetOwners(record).length > 0) continue;
    record.owners = [itemOwner(name)];
    adopted.set(key.replace(/^\.agents\//, ''), name);
  }
  if (adopted.size === 0 && !Object.values(lockfile.projections ?? {}).some(record => record.owners?.includes(FORMER_OWNER))) return;

  const names = [...new Set(adopted.values())];
  const roles = new Set<string>();
  const own = Object.entries(lockfile.projections ?? {}).filter(([, record]) => (record.host === 'claude' || record.host === 'antigravity')
    && (record.owners ?? []).every(owner => owner === FORMER_OWNER));
  for (const [, record] of own) {
    // A copy without an owner can also be one that an add-on Bundle has from its parent: the library file tells.
    const canonical = record.canonical?.replace(/^\.agents\//, '');
    const name = canonical && (record.owners?.includes(FORMER_OWNER) ? itemOfFile(canonical) : adopted.get(canonical));
    if (!name) continue;
    record.owners = [itemOwner(name)];
    roles.add(name);
  }
  // A guard script has no source of its own: it stays as long as one of these items does.
  const holders = [...new Set([...names, ...roles])];
  for (const [, record] of own) if (!record.canonical) record.owners = holders.map(itemOwner);
  if (holders.length > 0) lockfile.installed.items = [...new Set([...(lockfile.installed.items ?? []), ...holders])];
}
