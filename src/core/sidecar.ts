/**
 * ADR 0153: an install for Claude Code alone keeps only its record in `.claude/.agents-universe/`. Claude Code reads its own files under
 * `.claude/`, so no copy of the library stands beside the record. The record still names the library files behind what was written, with
 * the hash of their text: that is what says which Bundle or item owns what. Earlier releases wrote the copies too; they are taken out here.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'fs-extra';
import { isUnfinished, planningSaves, sameText, saveBeforeChange } from './backup.js';
import { hasHostSections, hostSections } from './host-sections.js';
import type { RegistryResolver } from './registry.js';
import { isMaintainerOnlySkillPath } from './skill-folder.js';
import { LOCKFILE } from './state-dir.js';
import type { LockfileManifest, PlannedProjectionArtifact, ResolvedAssets } from './types.js';

/** The folders earlier releases filled with copies. */
const COPY_FOLDERS = ['agents', 'skills', 'rules', 'workflows'] as const;

export interface LibraryFile {
  /** Its key in the record, as the library would hold it. */
  key: string;
  /** What a Bundle declares to own it. */
  asset: string;
  hash: string;
}

const posix = (key: string): string => key.replace(/\\/g, '/');

/** The text the library holds for `key`: an agent with host sections is written rendered (ADR 0079). Undefined when the package has none. */
export async function libraryText(registryDir: string, key: string): Promise<Buffer | undefined> {
  const bytes = await fs.readFile(path.join(registryDir, ...key.split('/'))).catch(() => undefined);
  if (!bytes || !key.startsWith('agents/')) return bytes;
  const text = bytes.toString('utf8');
  return hasHostSections(text) ? Buffer.from(hostSections(text, 'antigravity'), 'utf8') : bytes;
}

/** The library files behind what Claude Code gets: what is written nowhere (a host entrypoint, a Skill it cannot run) is left out. */
export async function claudeLibrary(registryDir: string, resolved: ResolvedAssets, artifacts: readonly PlannedProjectionArtifact[]): Promise<LibraryFile[]> {
  const assets = new Map<string, string>(resolved.agents.map(file => [`agents/${file}`, `agents/${file}`]));
  for (const { canonical } of artifacts) {
    const [folder, name, ...within] = canonical?.split('/') ?? [];
    if (folder === 'skills' && resolved.skills.includes(name!) && !isMaintainerOnlySkillPath(within.join('/'))) assets.set(canonical!, `skills/${name}/SKILL.md`);
    else if (folder === 'rules' && resolved.rules.includes(name!)) assets.set(canonical!, canonical!);
  }
  const files: LibraryFile[] = [];
  for (const [key, asset] of assets) {
    const text = await libraryText(registryDir, key);
    if (text) files.push({ key, asset, hash: `sha256:${crypto.createHash('sha256').update(text).digest('hex')}` });
  }
  return files;
}

/**
 * Takes the copies of an earlier release out of the folder. A recorded one goes, saved first where it differs from what was recorded and
 * from what the package ships. One without a record goes only where it holds the shipped text, whole or cut short by a run that stopped.
 * Anything else is not ours and stays, and a link is never followed. A dry run only lists the saves.
 */
export async function takeOutCopies(stateDir: string, recorded: Iterable<string>, registryDir: string, dryRun: boolean): Promise<void> {
  if (dryRun && !planningSaves()) return;
  const known = new Set([...recorded].map(posix));
  const visit = async (key: string): Promise<void> => {
    const full = path.join(stateDir, ...key.split('/'));
    const stat = await fs.lstat(full).catch(() => null);
    if (stat?.isDirectory()) {
      for (const entry of await fs.readdir(full)) await visit(`${key}/${entry}`);
      if (!dryRun && (await fs.readdir(full)).length === 0) await fs.rmdir(full);
      return;
    }
    if (!stat?.isFile()) return;
    const text = await libraryText(registryDir, key);
    if (!known.has(key)) {
      const bytes = await fs.readFile(full);
      if (!text || !(sameText(bytes, text) || (bytes.length > 0 && isUnfinished(bytes, text)))) return;
    }
    await saveBeforeChange(full, text);
    if (!dryRun) await fs.unlink(full);
  };
  for (const folder of COPY_FOLDERS) await visit(folder);
}

/** Removes `dir` and the folders below it that hold nothing; true when it is gone. A link is not entered. */
async function removeEmptyFolders(dir: string): Promise<boolean> {
  if (!(await fs.lstat(dir).catch(() => null))?.isDirectory()) return false;
  for (const entry of await fs.readdir(dir)) await removeEmptyFolders(path.join(dir, entry));
  if ((await fs.readdir(dir)).length > 0) return false;
  await fs.rmdir(dir);
  return true;
}

/** The record goes, and with it the folder, and `.claude/`, where nothing else is left in them. */
export async function removeSidecarRecord(stateDir: string): Promise<void> {
  await fs.remove(path.join(stateDir, LOCKFILE));
  if (!await removeEmptyFolders(stateDir)) return;
  const claudeDir = path.dirname(stateDir);
  // A `.claude` that is a link is the user's own, and `rmdir` on one fails outside Windows.
  if (!(await fs.lstat(claudeDir).catch(() => null))?.isDirectory()) return;
  if ((await fs.readdir(claudeDir)).length === 0) await fs.rmdir(claudeDir);
}

/** The installed Bundles that bring an item: for one that is written nowhere, the record has no file that would name them. */
export async function installedBringers(registry: RegistryResolver, lockfile: Partial<LockfileManifest>, item: ResolvedAssets): Promise<string[]> {
  const found: string[] = [];
  for (const name of lockfile.installed?.bundles ?? []) {
    const bundle = await registry.resolve(name).catch(() => undefined);
    if (bundle && (item.agents.some(file => bundle.agents.includes(file)) || item.skills.some(skill => bundle.skills.includes(skill)))) found.push(name);
  }
  return found;
}
