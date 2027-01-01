/**
 * ADR 0156 — two records can name one Skill in `.agents/skills`: the store's (`.agents/agents-universe.json`, keys from `.agents/`)
 * and Codex's (`.codex/.agents-universe/`, keys from the project). What one of them recorded is ours for the other too, and whoever
 * writes such a Skill brings the other record up to date. The Codex writer takes the changes into its own plan; for the store's writer
 * `followInCodexRecord` makes them.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'fs-extra';
import { hasHash, sameText } from './backup.js';
import type { Links } from './containment.js';
import { removeRecorded, writeLockfileAt } from './recorded-removal.js';
import { librarySkillBytes, librarySkillFallback, shippedFiles } from './skill-folder.js';
import { codexStateDir, isSidecarDir, lockfilePathIn, stateDirFor, workspaceRootOf } from './state-dir.js';
import { assetOwners, type LockfileManifest } from './types.js';

export const SHARED_SKILLS = '.agents/skills/';

const posix = (value: string): string => value.replace(/\\/g, '/');
const shaOf = (bytes: Buffer): string => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;

/** The Skill a path from the project root is in, when it is a file of a shared Skill. */
export const skillOf = (rel: string): string | undefined => (rel.startsWith(SHARED_SKILLS) && rel.split('/').length > 3 ? rel.split('/')[2] : undefined);

/** One record's view of its files and the shared Skills among them. Empty when there is no such record. */
export class SharedRecord {
  /** Path from the project root → recorded hash, for every file of the record. */
  readonly hashes = new Map<string, string>();
  readonly skills = new Set<string>();

  constructor(
    readonly kind: 'store' | 'codex',
    private readonly root: string,
    readonly file: string,
    readonly lock?: LockfileManifest,
  ) {
    const entries: Array<[string, { hash?: string }]> = kind === 'codex'
      ? Object.entries(lock?.projections ?? {})
      : Object.entries(lock?.files ?? {}).map(([key, value]) => [`.agents/${posix(key)}`, value]);
    for (const [rel, value] of entries) {
      const skill = skillOf(rel);
      if (skill !== undefined) this.skills.add(skill);
      this.hashes.set(rel, value.hash ?? '');
    }
  }

  public names(file: string): boolean {
    return this.hashes.has(this.rel(file));
  }

  /** Does this record hold the hash of these bytes for this file? */
  public matches(file: string, bytes: Buffer): boolean {
    const hash = this.hashes.get(this.rel(file));
    return !!hash && hasHash(bytes, hash);
  }

  private rel(file: string): string {
    return posix(path.relative(this.root, file));
  }
}

async function read(kind: 'store' | 'codex', root: string, dir: string): Promise<SharedRecord> {
  const file = lockfilePathIn(dir);
  const lock: LockfileManifest | undefined = await fs.readJson(file).catch(() => undefined);
  return new SharedRecord(kind, root, file, lock);
}

export const codexRecordAt = (root: string): Promise<SharedRecord> => read('codex', root, codexStateDir(root));
/** A record that is there and cannot be read is not an absent one: it may name the Skills that a Codex run would delete. */
export async function storeRecordAt(root: string): Promise<SharedRecord> {
  const record = await read('store', root, stateDirFor(root, 'store'));
  if (record.lock || !await fs.pathExists(record.file)) return record;
  throw new Error(`Nothing was changed. The record ${posix(path.relative(root, record.file))} cannot be read. Correct it, then run the command again.`);
}

/** In the error of a Codex run that could not be taken back as a whole. */
export const NOT_PUT_BACK = 'These could not be put back';

/**
 * Over two installs only the part that failed is taken back, so the error says where each stands. `done` are the state folders that
 * were changed, before the Codex one failed.
 */
export function halfDone(error: unknown, verb: 'updated' | 'removed', done: readonly string[]): unknown {
  if (done.length === 0 || !(error instanceof Error)) return error;
  const named = [...new Set(done.map(dir => `the install in ${path.basename(isSidecarDir(dir) ? path.dirname(dir) : dir)}/`))].join(' and ');
  const shared = verb === 'updated' ? ', apart from the Skills that both use' : '';
  const codex = error.message.includes(NOT_PUT_BACK) ? '' : ` As before: the Codex install${shared}.`;
  error.message += `\nAlready ${verb}: ${named}.${codex} Run the same command again to finish.`;
  return error;
}

/** For a `.agents/` store the Codex record beside it; for any other state folder an empty one. */
export function codexBeside(stateDir: string): Promise<SharedRecord> {
  const root = workspaceRootOf(stateDir);
  if (path.resolve(stateDir) === stateDirFor(root, 'store')) return codexRecordAt(root);
  return Promise.resolve(new SharedRecord('codex', root, ''));
}

/** What the package ships for these Skills, by path from the project root. */
export async function shippedSkills(registryDir: string, names: Iterable<string>): Promise<Map<string, Map<string, Buffer>>> {
  const found = new Map<string, Map<string, Buffer>>();
  for (const name of new Set(names)) {
    const folder = path.join(registryDir, 'skills', name);
    if (!await fs.pathExists(folder)) continue;
    const { content } = await librarySkillFallback(path.join(folder, 'SKILL.md'), name);
    const files = new Map<string, Buffer>();
    for (const within of await shippedFiles(folder)) files.set(`${SHARED_SKILLS}${name}/${posix(within)}`, await librarySkillBytes(folder, within, content));
    found.set(name, files);
  }
  return found;
}

/** Of these, the Skills whose files on disk all hold what the package ships: one that holds work of the user's is left out. */
export async function writtenAsShipped(root: string, shipped: Map<string, Map<string, Buffer>>): Promise<Map<string, Map<string, Buffer>>> {
  const found = new Map<string, Map<string, Buffer>>();
  for (const [name, files] of shipped) {
    let same = true;
    for (const [rel, content] of files) {
      const bytes = await fs.readFile(path.join(root, rel)).catch(() => undefined);
      same &&= !!bytes && sameText(bytes, content);
    }
    if (same) found.set(name, files);
  }
  return found;
}

/**
 * After the store's writer wrote `skills` into `targetDir`: the Codex record that names them too gets the same hashes, files and
 * removals. `lockfile` is the store's record, not yet written, and loses the entries of what is dropped.
 */
export async function followInCodexRecord(targetDir: string, skills: readonly string[], registryDir: string, lockfile: LockfileManifest, links: Links, now: string): Promise<void> {
  const codex = await codexBeside(targetDir);
  if (!codex.lock) return;
  const root = workspaceRootOf(targetDir);
  const shipped = await writtenAsShipped(root, await shippedSkills(registryDir, skills.filter(name => codex.skills.has(name))));
  const update = await updateOtherRecord(root, codex, shipped, new SharedRecord('store', root, lockfilePathIn(targetDir), lockfile), now);
  for (const { rel, hashes } of update.drop) {
    await removeRecorded(links, path.join(root, rel), rel, hashes);
    for (const key of Object.keys(lockfile.files)) if (`.agents/${posix(key)}` === rel) delete lockfile.files[key];
  }
  if (update.lock) await writeLockfileAt(codex.file, update.lock, links);
}

export interface SharedUpdate {
  /** The other record as it is to be written; absent when nothing in it changes. */
  lock?: LockfileManifest;
  /** Files the new version no longer has, which are unedited and go. */
  drop: Array<{ rel: string; hashes: string[] }>;
}

/**
 * Brings `other` up to date for the Skills that were written (`shipped`): hash and method of each file, new files with the owners of
 * the Skill's other files, and dropped files out. `writer` is the record of whoever wrote, whose hashes count as ours too.
 */
export async function updateOtherRecord(root: string, other: SharedRecord, shipped: Map<string, Map<string, Buffer>>, writer: SharedRecord, now: string): Promise<SharedUpdate> {
  const update: SharedUpdate = { drop: [] };
  if (!other.lock) return update;
  const lock: LockfileManifest = structuredClone(other.lock);
  const codex = other.kind === 'codex';
  const table = (codex ? lock.projections ??= {} : lock.files) as Record<string, { hash: string; owners?: string[]; bundle?: string; method?: string; installedAt: string }>;
  /** Path from the root → the key of the record, which older releases wrote with backslashes. */
  const keys = new Map(Object.keys(table).map(key => [codex ? posix(key) : `.agents/${posix(key)}`, key]));

  for (const [name, files] of shipped) {
    if (!other.skills.has(name)) continue;
    const prefix = `${SHARED_SKILLS}${name}/`;
    const sibling = table[keys.get(`${prefix}SKILL.md`) ?? [...keys].find(([rel]) => rel.startsWith(prefix))![1]]!;
    for (const [rel, key] of keys) {
      if (!rel.startsWith(prefix) || files.has(rel)) continue;
      const file = path.join(root, rel);
      const bytes = await fs.readFile(file).catch(() => undefined);
      if (bytes) {
        if (!other.matches(file, bytes) && !writer.matches(file, bytes)) continue;
        update.drop.push({ rel, hashes: [other.hashes.get(rel), writer.hashes.get(rel)].filter((hash): hash is string => !!hash) });
      }
      delete table[key];
    }
    for (const [rel, content] of files) {
      const key = keys.get(rel) ?? (codex ? rel : rel.slice('.agents/'.length));
      const entry = table[key];
      const hash = entry?.hash && hasHash(content, entry.hash) ? entry.hash : shaOf(content);
      if (codex) {
        table[key] = { ...(entry ?? { host: 'codex', kind: 'skill', canonical: rel.slice('.agents/'.length), owners: [...sibling.owners ?? []], installedAt: now, managedMarker: false }), hash };
      } else {
        table[key] = { ...(entry ?? { bundle: sibling.bundle, owners: [...assetOwners(sibling)], installedAt: now }), hash, method: 'copy' };
      }
    }
  }
  if (JSON.stringify(lock) !== JSON.stringify(other.lock)) update.lock = lock;
  return update;
}
