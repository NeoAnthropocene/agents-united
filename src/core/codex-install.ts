/**
 * ADR 0156 — installing, updating and removing the native Codex package. Its record is `.codex/.agents-universe/agents-universe.json`
 * and lists every file as a projection from the project root. Each run is planned first and then written: a dry run and a real run come
 * from the same plan, and a run that fails puts back what stood there before it.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'fs-extra';
import { SAVED_FIRST, attachBackups, backupsCopies, backupsMark, backupsUndo, hasHash, isUnfinished, noteWrite, planningSaves, sameText, saveBeforeChange } from './backup.js';
import { assertStateDirUsable } from './carry-over.js';
import { CODEX_GUARD_FILE, CODEX_GUARD_SOURCE, CODEX_HOOKS_FILE } from './codex-guard-entry.js';
import {
  codexHooksHere, planCodexGuard, planCodexGuardRemoval, readCodexPlace,
  type CodexGuardDelete, type CodexGuardPlan, type CodexGuardWrite,
} from './codex-guard-install.js';
import { CODEX_GUARD_NOTES, CODEX_LINKED_WORKTREE, CODEX_STILL_NAMED, CODEX_TRUST_AGAIN, codexConfigNotes, codexGuardChangedText, codexGuardTrustText } from './codex-guard-view.js';
import { CODEX_BUNDLE, CODEX_LEFT_OUT, CodexProjector, hasCodexPackage, type CodexArtifact } from './codex-projector.js';
import { codexRoleName } from './codex-toml.js';
import { assertInside, isBelow, linkAtItem, linksFor, type Links } from './containment.js';
import { InTheWayError, InTheWayList } from './files-in-the-way.js';
import { ALLOW_TBA_FLAG, harnessFor, recordedHostIds } from './hosts.js';
import type { InstallResult } from './installer.js';
import { isHomeFolder } from './inventory.js';
import { assertCodexRecordUsable, isCodexProjectionPath, isInside } from './lockfile-check.js';
import { onlySkillFile } from './skill-folder.js';
import { assertStaysInside } from './preflight.js';
import { lockfileText, removeRecorded, whyKept, writeLockfileAt, writeOwnFile } from './recorded-removal.js';
import { RegistryResolver } from './registry.js';
import { NOT_PUT_BACK, SharedRecord, codexRecordAt, shippedSkills, skillOf, storeRecordAt, updateOtherRecord, SHARED_SKILLS } from './shared-skills.js';
import { CODEX_STATE_DIR, LOCKFILE, codexStateDir, lockfilePathIn, stateDirFor, workspaceRootOf } from './state-dir.js';
import { assetOwners, type AgentHost, type InstallOptions, type LockfileManifest, type LockfileProjection, type ProjectionInfo, type ResolvedAssets } from './types.js';

const RECORD = `${CODEX_STATE_DIR}/${LOCKFILE}`;
const ROLES = '.codex/agents';
const SCHEMA = 'https://github.com/NeoAnthropocene/agents-universe/schema/lockfile.v1.json';

const shaOf = (bytes: Buffer): string => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
const posix = (value: string): string => value.split(path.sep).join('/');
const readFile = (file: string): Promise<Buffer | undefined> => fs.readFile(file).catch((error: NodeJS.ErrnoException) => {
  if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined;
  throw error;
});

/** A role file of the user's under another name, whose `name` is one of ours. `--force` does not help: the file is not in our place. */
export class RoleNameTakenError extends Error {
  constructor(public readonly clashes: ReadonlyArray<{ path: string; name: string }>) {
    super([
      'Nothing was changed.',
      ...clashes.map(clash => `${clash.path} already has a role named "${clash.name}".`),
      'Codex knows a role by the name inside its file, so two files cannot both have it. Rename the role in that file or move the file, then run the command again.',
    ].join('\n'));
    this.name = 'RoleNameTakenError';
  }
}

/** One run's writes, as planned. Every path is from the project root, with `/`. */
interface CodexChanges {
  /** Links that stand where a real file of ours belongs: unlinked first, never written through. */
  links: string[];
  writes: CodexGuardWrite[];
  deletes: CodexGuardDelete[];
  /** A record without `lock` is deleted. */
  records: Array<{ rel: string; lock?: LockfileManifest }>;
  /** Removed at the end where they are empty. */
  folders: string[];
}

/**
 * The user's hooks.json is never written in place, where a full disk would leave half of it: a new file beside it, with its mode,
 * is renamed over it.
 */
async function writeBeside(file: string, content: Buffer): Promise<void> {
  const mode = (await fs.stat(file).catch(() => null))?.mode;
  const beside = `${file}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    await fs.writeFile(beside, content, { flag: 'wx' });
    if (mode !== undefined) await fs.chmod(beside, mode & 0o7777);
    await fs.rename(beside, file);
  } catch (error) {
    await fs.unlink(beside).catch(() => {});
    throw error;
  }
}

/** Written beside and renamed over: a full disk leaves the file as it was. */
const isWrittenBeside = (rel: string): boolean => rel === CODEX_HOOKS_FILE || rel === CODEX_GUARD_FILE;

type Found =
  | { kind: 'nothing' } | { kind: 'folder' }
  | { kind: 'file'; bytes: Buffer }
  | { kind: 'link'; target: string; type: 'file' | 'dir' | 'junction' };

async function lookAt(file: string): Promise<Found> {
  const place = await readCodexPlace(file);
  if (place.kind !== 'link') return place;
  const isDir = (await fs.stat(file).catch(() => null))?.isDirectory() ?? true;
  return { kind: 'link', target: await fs.readlink(file), type: !isDir ? 'file' : process.platform === 'win32' ? 'junction' : 'dir' };
}

const isAsBefore = (now: Found, before: Found): boolean => now.kind === before.kind
  && (now.kind !== 'file' || now.bytes.equals((before as Found & { kind: 'file' }).bytes))
  && (now.kind !== 'link' || now.target === (before as Found & { kind: 'link' }).target);

/** One change of the run: what stood there, and what the run leaves. */
interface Step {
  path: string;
  before: Found;
  /** The bytes that a write puts there; null for an unlink or a delete. */
  ours: Buffer | null;
  brokeOff: boolean;
}

/** Only what this run changed is put back, and only while it still holds what the run left there. */
class Journal {
  private readonly steps: Step[] = [];
  private readonly made = new Set<string>();
  public readonly removed: string[] = [];

  constructor(private readonly root: string) {}

  /** Runs one change of `rel`. `from`: what the plan saw there; a file that is another one by now is not touched. */
  public async change(rel: string, ours: Buffer | null, from: Buffer | null | undefined, work: () => Promise<unknown>): Promise<void> {
    const file = path.join(this.root, rel);
    // A link at the item is what an unlink or a delete takes; nothing behind it is touched.
    const at = await linkAtItem(this.root, file) ?? file;
    const before = await lookAt(at);
    await assertUnchanged(this.root, rel, from);
    for (let dir = path.dirname(at); isBelow(this.root, dir); dir = path.dirname(dir)) {
      if (!await fs.lstat(dir).catch(() => null)) this.made.add(dir);
    }
    const step: Step = { path: at, before, ours, brokeOff: false };
    this.steps.push(step);
    await work().catch((error: unknown) => {
      step.brokeOff = true;
      throw error;
    });
  }

  /** Puts everything back, last first. Returns what could not be restored, and why where the user changed it. */
  public async restore(): Promise<Array<{ rel: string; changed?: boolean }>> {
    const lost: Array<{ rel: string; changed?: boolean }> = [];
    const named = (file: string): string => posix(path.relative(this.root, file));
    const attempt = async (file: string, work: () => Promise<unknown>): Promise<void> => {
      await work().catch(() => lost.push({ rel: named(file) }));
    };
    const back = ({ path: at, before, ours, brokeOff }: Step): Promise<void> => attempt(at, async () => {
      const now = await lookAt(at);
      if (isAsBefore(now, before)) return;
      // A folder stands where a link was once our files are gone from it.
      const left = ours === null
        ? now.kind === 'nothing' || (before.kind === 'link' && now.kind === 'folder')
        : now.kind === 'file' && (now.bytes.equals(ours) || (brokeOff && isUnfinished(now.bytes, ours)));
      if (!left) {
        lost.push({ rel: named(at), changed: true });
        return;
      }
      if (before.kind === 'nothing') return fs.unlink(at);
      if (now.kind === 'folder') {
        if ((await fs.readdir(at)).length > 0) {
          lost.push({ rel: named(at), changed: true });
          return;
        }
        await fs.rmdir(at);
      }
      await fs.ensureDir(path.dirname(at));
      // A file here is the one this run wrote in the place of the link.
      if (before.kind === 'link' && now.kind === 'file') await fs.unlink(at);
      if (before.kind === 'link') await fs.symlink(before.target, at, before.type);
      else if (before.kind === 'file') await (isWrittenBeside(named(at)) ? writeBeside(at, before.bytes) : fs.writeFile(at, before.bytes));
    });
    const newestFirst = [...this.steps].reverse();
    for (const step of newestFirst) if (step.before.kind !== 'link') await back(step);
    for (const dir of [...this.made].sort((a, b) => b.length - a.length)) {
      await attempt(dir, async () => {
        if ((await fs.lstat(dir).catch(() => null))?.isDirectory() && (await fs.readdir(dir)).length === 0) await fs.rmdir(dir);
      });
    }
    for (const dir of this.removed) await attempt(dir, () => fs.ensureDir(dir));
    // Last: our files are out of the folders that stand in the place of links.
    for (const step of newestFirst) if (step.before.kind === 'link') await back(step);
    return lost;
  }
}

/** Removes `dir` when it is a real folder that holds nothing. */
async function removeEmpty(dir: string, journal: Journal): Promise<boolean> {
  if (!(await fs.lstat(dir).catch(() => null))?.isDirectory() || (await fs.readdir(dir)).length > 0) return false;
  await fs.rmdir(dir);
  journal.removed.push(dir);
  return true;
}

/** A record is a file of the project: a folder that it names is not removed through a link out of the project. */
async function assertFolders(links: Links, folders: readonly string[]): Promise<void> {
  for (const rel of folders) await assertInside(links, path.dirname(path.join(links.root, rel)));
}

/** A file that is not the one the run was planned from is not touched. */
async function assertUnchanged(root: string, rel: string, from: Buffer | null | undefined): Promise<void> {
  if (from === undefined) return;
  const now = await readCodexPlace(path.join(root, rel));
  if (from === null ? now.kind === 'nothing' : now.kind === 'file' && now.bytes.equals(from)) return;
  throw new Error(`Nothing was changed. ${rel} changed while the command ran. Run the command again.`);
}

/** Writes the plan, or nothing of it. */
async function apply(links: Links, changes: CodexChanges): Promise<void> {
  const { root } = links;
  const at = (rel: string): string => path.join(root, rel);
  const journal = new Journal(root);
  const mark = backupsMark();
  await assertFolders(links, changes.folders);
  try {
    for (const rel of changes.links) {
      await assertInside(links, path.dirname(at(rel)));
      await journal.change(rel, null, undefined, () => fs.unlink(at(rel)));
    }
    for (const { rel, content, from, keepsUsers } of changes.writes) {
      await journal.change(rel, content, from, async () => {
        if (!isWrittenBeside(rel)) return writeOwnFile(root, rel, content, links);
        // A link there was refused by the plan and by the check before.
        await assertInside(links, path.dirname(at(rel)));
        if (!keepsUsers) await saveBeforeChange(at(rel), content);
        await fs.ensureDir(path.dirname(at(rel)));
        await writeBeside(at(rel), content);
        noteWrite(at(rel));
      });
    }
    for (const { rel, hashes, from, keepsUsers } of changes.deletes) {
      await journal.change(rel, null, from, async () => {
        if (!keepsUsers) return removeRecorded(links, at(rel), rel, hashes);
        await assertInside(links, path.dirname(at(rel)));
        await fs.remove(at(rel));
      });
      // The folders inside a Skill that this leaves empty; the Skill's own folder goes only where `folders` names it.
      const skill = skillOf(rel);
      for (let dir = path.dirname(at(rel)); skill && isBelow(at(`${SHARED_SKILLS}${skill}`), dir); dir = path.dirname(dir)) {
        if (!await removeEmpty(dir, journal)) break;
      }
    }
    for (const { rel, lock } of changes.records) {
      await journal.change(rel, lock ? Buffer.from(lockfileText(lock)) : null, undefined, async () => {
        if (lock) return writeLockfileAt(at(rel), lock, links);
        await assertInside(links, path.dirname(at(rel)));
        await fs.remove(at(rel));
      });
    }
    for (const rel of [...changes.folders].sort((a, b) => b.length - a.length)) await removeEmpty(at(rel), journal);
  } catch (error) {
    const lost = await journal.restore();
    await backupsUndo(mark);
    if (lost.length === 0) throw error;
    // Something stays changed, so the words that nothing was are taken out.
    const message = (error instanceof Error ? error.message : String(error)).replace('Nothing was changed. ', '');
    const copies = backupsCopies(root, lost.map(entry => entry.rel));
    const kept = copies.length > 0 ? ` A copy of your version stays in: ${copies.join(', ')}.` : '';
    const listed = lost.map(({ rel, changed }) => (changed ? `${rel} (changed while the command ran, and left as it is)` : rel));
    throw new Error(`${message}\n${NOT_PUT_BACK}: ${listed.join(', ')}.${kept}`, { cause: error });
  }
}

/** The record as it is read: only entries in the two places the package writes to are followed. */
export async function codexRecord(root: string): Promise<SharedRecord> {
  const record = await codexRecordAt(root);
  if (!record.lock) return record;
  const lock: LockfileManifest = {
    ...record.lock,
    projections: Object.fromEntries(Object.entries(record.lock.projections ?? {}).filter(([rel]) => isCodexProjectionPath(rel))),
    ...(record.lock.createdFolders ? { createdFolders: record.lock.createdFolders.filter(dir => isInside(dir) && /^\.(codex|agents)(\/|$)/.test(dir)) } : {}),
  };
  return new SharedRecord('codex', root, record.file, lock);
}

/** The old row (`AGENTS.md` and translated roles) is refused while the native package is there. */
export async function assertNoNativeCodex(root: string): Promise<void> {
  if (!await fs.pathExists(lockfilePathIn(codexStateDir(root)))) return;
  throw new Error(`Nothing was changed. This project has the native Codex package, and a project holds either that or the Codex files of --no-native. Remove it first: agents remove ${CODEX_BUNDLE} -t codex`);
}

async function assertNoOldRow(root: string): Promise<void> {
  for (const shape of ['store', 'sidecar'] as const) {
    const lock: LockfileManifest | null = await fs.readJson(lockfilePathIn(stateDirFor(root, shape))).catch(() => null);
    const recorded = lock ? recordedHostIds(lock) : [];
    if (!recorded.includes('codex')) continue;
    // A record that other harnesses share is only removed as a whole.
    const target = recorded.length > 1 ? '' : ' -t codex';
    const commands = [...lock!.installed.bundles, ...lock!.installed.items ?? []].map(name => `agents remove ${name}${target}`);
    throw new Error(`Nothing was changed. This project has the Codex files of --no-native (AGENTS.md), and a project holds either those or the native package. Remove that install first: ${commands.join('; ')}`);
  }
}

/**
 * Why the native package is not installed beside another harness, and the commands to run one after the other. Where the package does
 * not exist (another Bundle, the home folder), Codex gets the earlier files.
 */
export function besideRefusal(names: string, beside: readonly string[], global: boolean, home = global, installed = false): string {
  const old = home || names !== CODEX_BUNDLE ? ' --no-native' : '';
  // The earlier files do not go beside the native package, so no command for Codex would run.
  const alone = installed && old !== '';
  const commands = [...(alone ? [] : ['codex']), ...beside].map(id => `agents add ${names} -t ${id}${harnessFor(id)?.status === 'tba' ? ` ${ALLOW_TBA_FLAG}` : ''}${id === 'codex' ? old : ''}${global ? ' -g' : ''}`);
  if (alone) return `This project has the native Codex package, which exists for ${CODEX_BUNDLE} only. Without codex it works. Run: ${commands.join(', then ')}`;
  return `The native Codex package is installed on its own. Run these one after the other: ${commands.join(', then ')}`;
}

function assertSupported(identifier: string, resolved: ResolvedAssets, options: InstallOptions, hosts: readonly AgentHost[], root: string): void {
  // An update passes the fan-out of another install along; only an install is asked for one.
  const beside = [...new Set([...hosts, ...(options.keepEdited ? [] : options.fanout ?? [])])].filter(host => host !== 'codex');
  const global = options.global === true || options.scope === 'global';
  if (beside.length > 0) throw new Error(`Nothing was changed. ${besideRefusal(identifier, beside, global, global || isHomeFolder(root))}`);
  if (global || isHomeFolder(root)) {
    throw new Error('Nothing was changed. The native Codex package is for one project, not for the home folder: run the command in a project folder without -g, or add --no-native for the files that Copilot, Aider and Zed read.');
  }
  if (!hasCodexPackage(resolved)) {
    throw new Error(`Nothing was changed. The native Codex package exists for the Bundle ${CODEX_BUNDLE} only, not for "${identifier}". Add --no-native for the files that Copilot, Aider and Zed read.`);
  }
}

/**
 * The user's role files under other names. One that has a role name of ours stops the command; one that cannot be read or understood is
 * left as it is and named.
 */
async function otherRoleFiles(root: string, ours: readonly CodexArtifact[]): Promise<ProjectionInfo[]> {
  const names = new Map(ours.map(role => [role.relPath, path.posix.basename(role.relPath, '.toml')]));
  const warnings: ProjectionInfo[] = [];
  const clashes: Array<{ path: string; name: string }> = [];
  const warn = (rel: string): void => {
    warnings.push({ host: 'codex', path: rel, warnings: [`${rel} could not be read as a role file, so its role name was not checked. It was left as it is.`] });
  };
  const identity = async (rel: string): Promise<string | undefined> => {
    const stat = await fs.stat(path.join(root, rel), { bigint: true }).catch(() => null);
    return stat ? `${stat.dev}:${stat.ino}` : undefined;
  };
  // The same file under another spelling (a file system that ignores case) is our place, which the check of what is in the way judges.
  const own = new Set((await Promise.all([...names.keys()].map(identity))).filter(Boolean));
  const walk = async (dir: string): Promise<void> => {
    const entries = await fs.readdir(path.join(root, dir), { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') warn(dir);
      return [];
    });
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const rel = `${dir}/${entry.name}`;
      const isToml = entry.name.toLowerCase().endsWith('.toml');
      if (entry.isDirectory()) {
        if (isToml) warn(rel);
        await walk(rel);
        continue;
      }
      if (!isToml || names.has(rel) || own.has(await identity(rel))) continue;
      const text = await fs.readFile(path.join(root, rel), 'utf8').catch(() => undefined);
      const name = text === undefined ? undefined : codexRoleName(text);
      if (name === undefined) warn(rel);
      else if ([...names.values()].includes(name)) clashes.push({ path: rel, name });
    }
  };
  await walk(ROLES);
  if (clashes.length > 0) throw new RoleNameTakenError(clashes);
  return warnings;
}

/** What one file of ours belongs to when it is left alone: its Skill, or itself. */
const itemOf = (rel: string): string => skillOf(rel) ?? rel;

/** Installs the native package, or brings it up to date. */
export async function installCodex(registry: RegistryResolver, identifier: string, resolved: ResolvedAssets, options: InstallOptions, hosts: readonly AgentHost[]): Promise<InstallResult> {
  const root = options.targetDir ? workspaceRootOf(options.targetDir) : process.cwd();
  assertSupported(identifier, resolved, options, hosts, root);
  await assertCodexRecordUsable(root);
  await assertNoOldRow(root);
  const stateDir = codexStateDir(root);
  for (const dir of [stateDir, stateDirFor(root, 'store')]) await assertStateDirUsable(dir);
  await assertStaysInside([[stateDir, 'project']], { followLinks: options.followLinks });
  await attachBackups(stateDir);

  const registryDir = registry.getRegistryDir();
  const artifacts = await CodexProjector.plan(registryDir, resolved);
  const record = await codexRecord(root);
  const store = await storeRecordAt(root);
  const recorded = record.lock?.projections ?? {};
  const force = options.force === true && options.keepEdited !== true;
  const warnings = await otherRoleFiles(root, artifacts.filter(artifact => artifact.kind === 'role'));

  const found = new InTheWayList(root);
  const held = new Map<string, string>();
  const links = new Set<string>();
  const writes: CodexChanges['writes'] = [];
  const deletes = new Map<string, string[]>();
  const planned = new Set([...artifacts.map(artifact => artifact.relPath), CODEX_GUARD_FILE]);
  const plannedSkills = new Set(artifacts.flatMap(artifact => skillOf(artifact.relPath) ?? []));

  for (const { relPath, content } of artifacts) {
    const file = path.join(root, relPath);
    if (!await found.fits(file)) continue;
    const link = await linkAtItem(root, file);
    if (link) {
      // The Antigravity install links its Skills into the package; Codex gets a real copy in the place of that link.
      const skill = skillOf(relPath);
      const ours = skill !== undefined && link === path.join(root, SHARED_SKILLS, skill)
        && (store.skills.has(skill) || record.skills.has(skill) || await sameFolder(link, path.join(registryDir, 'skills', skill)));
      if (!ours && !force) {
        found.add(link, 'foreign');
        continue;
      }
      links.add(posix(path.relative(root, link)));
      writes.push({ rel: relPath, content });
      continue;
    }
    const existing = await readFile(file);
    if (existing && sameText(existing, content)) continue;
    const known = !!recorded[relPath] || store.names(file);
    const skill = skillOf(relPath);
    const proven = skill !== undefined && relPath !== `${SHARED_SKILLS}${skill}/SKILL.md` && onlySkillFile([...store.hashes.keys()], `${SHARED_SKILLS}${skill}`);
    const ours = !existing || record.matches(file, existing) || store.matches(file, existing) || (!known && (proven || isUnfinished(existing, content)));
    if (ours) writes.push({ rel: relPath, content });
    else if (known && options.keepEdited) held.set(itemOf(relPath), relPath);
    else if (!force) found.add(file, known ? 'edited' : 'foreign');
    else writes.push({ rel: relPath, content });
  }

  const projections: Record<string, LockfileProjection> = {};
  // What an earlier version installed and this one no longer has.
  for (const [rel, entry] of Object.entries(recorded)) {
    if (planned.has(rel)) continue;
    const skill = skillOf(rel);
    // A whole Skill that left the package stays for the other record that names it.
    if (skill && !plannedSkills.has(skill) && store.hashes.has(rel)) continue;
    if (skill && held.has(skill)) {
      projections[rel] = entry;
      continue;
    }
    const file = path.join(root, rel);
    const existing = await linkAtItem(root, file) ? undefined : await readFile(file);
    if (!existing) continue;
    if (force || record.matches(file, existing) || store.matches(file, existing)) deletes.set(rel, [entry.hash]);
    else if (options.keepEdited) {
      projections[rel] = entry;
      held.set(rel, rel);
    } else found.add(file, 'edited');
  }
  const now = new Date().toISOString();
  const guard = await planGuard(root, registryDir, record.lock, options, found, now);
  if (!guard || found.files.length > 0) throw new InTheWayError(found.files);
  if (guard.held.includes(CODEX_GUARD_FILE)) held.set(CODEX_GUARD_FILE, CODEX_GUARD_FILE);

  for (const artifact of artifacts) {
    const { relPath: rel, content } = artifact;
    const entry = recorded[rel];
    if (held.has(itemOf(rel))) {
      if (entry) projections[rel] = entry;
      continue;
    }
    const hash = entry && hasHash(content, entry.hash) ? entry.hash : shaOf(content);
    projections[rel] = entry
      ? { ...entry, hash }
      : { host: 'codex', kind: artifact.kind === 'role' ? 'role' : 'skill', canonical: artifact.canonical, owners: [CODEX_BUNDLE], hash, installedAt: now, managedMarker: false };
  }
  if (guard.entry) projections[CODEX_GUARD_FILE] = guard.entry;
  const written = [...writes.filter(write => !held.has(itemOf(write.rel))), ...guard.writes];

  // The store's record of the same Skills follows.
  const shipped = new Map<string, Map<string, Buffer>>();
  for (const { relPath, content } of artifacts) {
    const skill = skillOf(relPath);
    if (!skill || held.has(skill)) continue;
    shipped.set(skill, (shipped.get(skill) ?? new Map()).set(relPath, content));
  }
  const other = await updateOtherRecord(root, store, shipped, record, now);
  for (const { rel, hashes } of other.drop) deletes.set(rel, hashes);

  const folders = new Set(record.lock?.createdFolders ?? []);
  const addFolders = async (rel: string, always: (dir: string) => boolean): Promise<void> => {
    for (let dir = path.posix.dirname(rel); dir !== '.'; dir = path.posix.dirname(dir)) {
      const replaced = [...links].some(link => dir === link || dir.startsWith(`${link}/`));
      if (always(dir) || replaced || !await fs.lstat(path.join(root, dir)).catch(() => null)) folders.add(dir);
    }
  };
  for (const { rel } of written) await addFolders(rel, () => false);
  await addFolders(RECORD, () => false);
  // A folder that the store install made for a shared Skill goes with whoever removes its last file.
  for (const rel of planned) {
    if (store.skills.has(skillOf(rel) ?? '')) await addFolders(rel, dir => dir.startsWith('.agents/'));
  }

  // The folder of a Skill that left the package goes with its files, where this install made it.
  const dropped = [...folders].filter(dir => {
    const skill = dir.startsWith(SHARED_SKILLS) ? dir.split('/')[2]! : undefined;
    return skill !== undefined && !plannedSkills.has(skill) && [...deletes.keys()].some(rel => skillOf(rel) === skill);
  });
  for (const dir of dropped) folders.delete(dir);

  const bundle = await registry.getBundle(CODEX_BUNDLE);
  const roles = resolved.agents.filter(file => file.startsWith('subagent-'));
  const skills = resolved.skills.filter(name => !CODEX_LEFT_OUT.has(name));
  const lock: LockfileManifest = {
    ...(record.lock ?? { $schema: SCHEMA, version: 1 }),
    scope: 'project',
    method: 'copy',
    fanout: ['codex'],
    nativeLanes: { codex: true },
    installed: { bundles: [CODEX_BUNDLE], agents: roles, skills },
    bundleVersions: { [CODEX_BUNDLE]: bundle?.version ?? '1.0.0' },
    files: {},
    projections: Object.fromEntries(Object.entries(projections).sort(([a], [b]) => (a < b ? -1 : 1))),
    createdFolders: [...folders].sort(),
    codexGuard: guard.guard,
  };
  const records: CodexChanges['records'] = [];
  if (other.lock) records.push({ rel: posix(path.relative(root, store.file)), lock: other.lock });
  if (JSON.stringify(lock) !== JSON.stringify(record.lock)) records.push({ rel: RECORD, lock });
  const changes: CodexChanges = { links: [...links], writes: written, deletes: [...deletes].map(([rel, hashes]) => ({ rel, hashes })), records, folders: dropped };

  // The check ahead of a real update is a dry run too: it saves nothing, or a run that fails later would leave its copies behind.
  if (options.dryRun) {
    if (planningSaves()) await listSaves(root, changes);
  } else await apply(linksFor(stateDir, 'project', options.followLinks), changes);

  const info: ProjectionInfo[] = artifacts.map(artifact => ({ host: 'codex', path: artifact.relPath, kind: artifact.kind === 'role' ? 'role' : 'skill', warnings: [] }));
  const here = await codexHooksHere(root);
  const moved = guard.userGroupsAfter ? [CODEX_TRUST_AGAIN] : [];
  const said = [...(here.linked ? [CODEX_LINKED_WORKTREE] : []), ...codexConfigNotes(here), ...guard.notes, ...moved];
  info.push({ host: 'codex', path: CODEX_GUARD_FILE, kind: 'hook', warnings: [] }, { host: 'codex', path: CODEX_HOOKS_FILE, kind: 'hook', warnings: said });
  // Where Codex takes no hooks from here, nothing asks the user to trust ours.
  const closing = options.dryRun || here.linked || here.off ? []
    : guard.definitionNew ? codexGuardTrustText(guard.everySession) : guard.scriptChanged ? codexGuardChangedText(guard.everySession) : [];
  for (const rel of held.values()) {
    const way = rel === CODEX_GUARD_FILE ? CODEX_GUARD_NOTES.scriptEdited : 'Use --force to overwrite.';
    info.push({ host: 'codex', path: rel, warnings: [`User modifications detected in ${rel}. ${way} ${SAVED_FIRST}`] });
  }
  return {
    installed: { targetBundle: CODEX_BUNDLE, agents: roles, skills, workflows: [], rules: [] },
    targetDirs: [stateDir],
    dryRun: options.dryRun === true,
    method: 'copy',
    projections: [...info, ...warnings],
    ...(options.dryRun ? { planned: [...planned, CODEX_HOOKS_FILE, RECORD], codexEverySession: guard.guard.everySession } : {}),
    ...(closing.length > 0 ? { closing } : {}),
    ...(guard.switchKept ? { codexSwitchKept: true } : {}),
  };
}

/** The guard part of the run; undefined where something is in the way of its two places, which `found` then names. */
async function planGuard(
  root: string, registryDir: string, lock: LockfileManifest | undefined, options: InstallOptions, found: InTheWayList, now: string,
): Promise<CodexGuardPlan | undefined> {
  const shipped = await readFile(path.join(registryDir, CODEX_GUARD_SOURCE));
  if (!shipped) throw new Error(`Nothing was changed. The registry has no ${CODEX_GUARD_SOURCE}.`);
  const [hooksFile, scriptFile] = [path.join(root, CODEX_HOOKS_FILE), path.join(root, CODEX_GUARD_FILE)];
  // Both are asked, so that both are named.
  const fits = [await found.fits(hooksFile), await found.fits(scriptFile)];
  if (!fits.every(Boolean)) return undefined;
  const plan = planCodexGuard({
    shipped,
    hooks: await readCodexPlace(hooksFile),
    script: await readCodexPlace(scriptFile),
    recorded: { entry: lock?.projections?.[CODEX_GUARD_FILE], guard: lock?.codexGuard },
    everySession: options.sessionGuard === 'project' ? true : options.sessionGuard === false ? false : undefined,
    force: options.force,
    keepEdited: options.keepEdited,
    now,
  });
  for (const { path: rel, kind } of plan.inTheWay) found.add(path.join(root, rel), kind);
  return plan;
}

async function sameFolder(link: string, folder: string): Promise<boolean> {
  const [there, ours] = await Promise.all([link, folder].map(dir => fs.realpath(dir).catch(() => undefined)));
  return there !== undefined && there === ours;
}

/** A dry run lists the copies that the real run would make. */
async function listSaves(root: string, changes: CodexChanges): Promise<void> {
  for (const { rel, content, keepsUsers } of changes.writes) if (!keepsUsers) await saveBeforeChange(path.join(root, rel), content);
  for (const { rel, keepsUsers } of changes.deletes) if (!keepsUsers) await saveBeforeChange(path.join(root, rel));
}

export interface CodexRemoval {
  /** Files that go, from the project root. */
  removed: string[];
  /** Files that stay for the store's record. */
  kept: string[];
  /** For the user, after the run. */
  notes: string[];
  run(dryRun: boolean): Promise<void>;
}

/**
 * The removal of `bundle` from the Codex record of `stateDir`, checked as a whole before anything is removed; undefined when the record
 * does not hold it. `leaving` is a Bundle that the same command takes out of the store.
 */
export async function planCodexRemoval(
  stateDir: string,
  bundle: string,
  options: { force?: boolean; followLinks?: boolean; leaving?: string },
): Promise<CodexRemoval | undefined> {
  const root = workspaceRootOf(stateDir);
  const record = await codexRecord(root);
  if (!record.lock?.installed.bundles.includes(bundle)) return undefined;
  const store = await storeRecordAt(root);
  // Older releases wrote the keys of the store with backslashes.
  const entries = new Map(Object.entries(store.lock?.files ?? {}).map(([key, value]) => [`.agents/${key.replace(/\\/g, '/')}`, value]));
  const named = (rel: string): boolean => {
    if (!store.hashes.has(rel)) return false;
    if (!options.leaving) return true;
    return assetOwners(entries.get(rel) ?? { hash: '', installedAt: '' }).some(owner => owner !== options.leaving);
  };
  const removed: string[] = [];
  const kept: string[] = [];
  const deletes: CodexChanges['deletes'] = [];
  for (const [rel, entry] of Object.entries(record.lock.projections ?? {})) {
    if (rel === CODEX_GUARD_FILE) continue;
    if (named(rel)) {
      kept.push(rel);
      continue;
    }
    const file = path.join(root, rel);
    if (!await linkAtItem(root, file)) {
      if (!await fs.lstat(file).catch(() => null)) continue;
      const reason = await whyKept(root, file, rel, [entry.hash]);
      if (reason) throw new Error(reason);
      const bytes = await fs.readFile(file);
      if (!options.force && !hasHash(bytes, entry.hash) && !store.matches(file, bytes)) {
        throw new Error(`Projection ${rel} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
      }
    }
    removed.push(rel);
    deletes.push({ rel, hashes: [entry.hash, store.hashes.get(rel) ?? ''] });
  }
  const guard = planCodexGuardRemoval({
    shipped: await readFile(path.join(new RegistryResolver().getRegistryDir(), CODEX_GUARD_SOURCE)),
    hooks: await readCodexPlace(path.join(root, CODEX_HOOKS_FILE)),
    script: await readCodexPlace(path.join(root, CODEX_GUARD_FILE)),
    recorded: { entry: record.lock.projections?.[CODEX_GUARD_FILE], guard: record.lock.codexGuard },
    force: options.force,
  });
  removed.push(...guard.deletes.map(entry => entry.rel));
  // The entry goes before the script it names.
  const changes: CodexChanges = { links: [], writes: guard.writes, deletes: [...guard.deletes, ...deletes], records: [{ rel: RECORD }], folders: record.lock.createdFolders ?? [] };
  return {
    removed,
    kept,
    notes: [...(guard.userGroupsAfter ? [CODEX_TRUST_AGAIN] : []), ...(guard.stillNamed ? [CODEX_STILL_NAMED] : [])],
    run: async dryRun => {
      const links = linksFor(stateDir, 'project', options.followLinks);
      if (!dryRun) return apply(links, changes);
      await assertFolders(links, changes.folders);
      // A dry run that only checks ahead of a real removal saves nothing.
      if (planningSaves()) await listSaves(root, changes);
    },
  };
}
