/**
 * An install made under the former name moves to the current one before a command changes it (ADR 0132).
 *
 * What moves: the files the lockfile records, the lockfile itself, the session guard's two script files, our entries in the settings
 * files and our key in `.agents/hooks.json`. The content gets the current spelling and nothing else changes, so no registry is needed
 * and a Bundle that is no longer published moves too. `add` and `update` then write what they always write.
 *
 * Two rules keep it safe. A file that was changed by hand and would have to be rewritten stops the whole move before anything is
 * written, unless `--force` is given. And the new lockfile is written first, with the list of moves in it, so a run that stops is
 * finished by the next one: every new file is written before any old one is deleted, and a guard is never named before it is there.
 *
 * A lockfile is a file of the project, so anyone who can write the project can write one: what it names is checked before it is used.
 * A link above an item is the user's own arrangement (a host folder, or a folder in it, kept elsewhere) and is followed, as the
 * installer follows it; one that leads out of the workspace only with `--follow-links` (`containment.ts`). A link at an item (a file, or a Skill's folder) is what the installer makes itself: it is never read through.
 */
import crypto from 'node:crypto';
import { SAVED_FIRST, backupsCarry, backupsMoved, saveBeforeChange, hasHash } from './backup.js';
import path from 'node:path';
import fs from 'fs-extra';
import { FORMER_ANTIGRAVITY_HOOK_NAME, FORMER_LOCKFILE, FORMER_NAME, FORMER_SESSION_GUARD_SCRIPT_NAME, FORMER_SESSION_TEAM_GUARD_NAME, FORMER_SIDECAR_DIR, currentSpelling } from './former-name.js';
import { ANTIGRAVITY_HOOK_NAME, hookEntryHash, readHooksFile, writeHooksFile } from './antigravity-hooks.js';
import {
  SESSION_GUARD_SCRIPT_NAME, hashHandler, hashSessionGuardScript, isKnownSessionScript, readSettingsFile, sessionGuardHandler, isForeignGuardFile, sessionGuardScriptContent, variantOfFile, writeSettingsFile,
} from './session-guard.js';
import { assertInside, type Links } from './containment.js';
import { SESSION_TEAM_GUARD_NAME, mapOf, sessionTeamGuardHandler } from './session-team-guard.js';
import { assertLockfileUsable, currentPath } from './lockfile-check.js';
import { LOCKFILE, SIDECAR_DIR, workspaceRootOf } from './state-dir.js';
import type { CarryOverMove, LockfileManifest } from './types.js';

const SCHEMA = 'https://github.com/NeoAnthropocene/agents-universe/schema/lockfile.v1.json';

/** The same folder under the current name (only the sidecar's own name changes). */
export function currentStateDir(stateDir: string): string {
  const resolved = path.resolve(stateDir);
  return path.basename(resolved) === path.basename(FORMER_SIDECAR_DIR) ? path.join(path.dirname(resolved), path.basename(SIDECAR_DIR)) : resolved;
}

const formerStateDir = (stateDir: string): string =>
  path.basename(stateDir) === path.basename(SIDECAR_DIR) ? path.join(path.dirname(stateDir), path.basename(FORMER_SIDECAR_DIR)) : stateDir;

const sha = (bytes: Buffer): string => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;

/** The bytes with the current spelling; bytes that are not UTF-8 text stay as they are. */
function convert(bytes: Buffer): Buffer {
  const text = bytes.toString('utf8');
  return Buffer.from(text, 'utf8').equals(bytes) ? Buffer.from(currentSpelling(text), 'utf8') : bytes;
}

const read = async (file: string): Promise<Buffer | undefined> => {
  try {
    return await fs.readFile(file);
  } catch {
    return undefined;
  }
};

const exists = async (file: string): Promise<boolean> => (await fs.lstat(file).catch(() => null)) !== null;

/** Write beside and rename over, so a stopped write never leaves half a file. What is already beside is removed, not written into. */
async function writeWhole(file: string, bytes: Buffer | string): Promise<void> {
  await fs.ensureDir(path.dirname(file));
  await fs.rm(`${file}.tmp`, { force: true });
  await fs.writeFile(`${file}.tmp`, bytes, { flag: 'wx' });
  await fs.rename(`${file}.tmp`, file);
}

const writeLockfile = (file: string, lock: LockfileManifest): Promise<void> => writeWhole(file, `${JSON.stringify(lock, null, 2)}\n`);

const isLink = async (file: string): Promise<boolean> => (await fs.lstat(file).catch(() => null))?.isSymbolicLink() === true;

/** Does the link lead into a registry of ours, or the package that ships one? */
async function leadsIntoRegistry(link: string): Promise<boolean> {
  const real = await fs.realpath(link).catch(() => undefined);
  if (!real) return false;
  if (new RegExp(`[\\\\/]node_modules[\\\\/](?:agents-universe|${FORMER_NAME})([\\\\/]|$)`).test(real)) return true;
  for (let folder = real; folder !== path.dirname(folder); folder = path.dirname(folder)) {
    if (await fs.pathExists(path.join(folder, 'bundles.json')) && await fs.pathExists(path.join(folder, 'skills'))) return true;
  }
  return false;
}

/**
 * The link on a recorded path that is moved and never read through: one at the item (a file, or a Skill's folder) or inside it, or
 * one above it that leads into a registry. Any other link above the item is the user's own arrangement.
 */
async function linkOn(root: string, relPath: string): Promise<string | undefined> {
  const parts = relPath.split('/');
  const skills = parts.indexOf('skills');
  const item = skills >= 0 && skills + 2 <= parts.length ? skills + 2 : parts.length;
  for (let length = 1; length <= parts.length; length += 1) {
    const prefix = parts.slice(0, length).join('/');
    if (!(await isLink(path.join(root, prefix)))) continue;
    if (length >= item || await leadsIntoRegistry(path.join(root, prefix))) return prefix;
  }
  return undefined;
}

/**
 * Where a new path parts from the old one it goes into a folder under our name. The installer makes no folder link there, so one
 * that is there is not the user's arrangement and nothing is written through it.
 */
async function checkDestinations(root: string, moves: ReadonlyArray<{ from: string; to: string }>): Promise<void> {
  for (const { from, to } of moves) {
    const before = from.split('/');
    const after = to.split('/');
    const parted = after.findIndex((part, index) => part !== before[index]);
    for (let length = parted + 1; parted >= 0 && length < after.length; length += 1) {
      const prefix = after.slice(0, length).join('/');
      if (await isLink(path.join(root, prefix))) {
        throw new Error(`${prefix} is a link, so ${to} cannot be written there. Nothing was changed. Remove the link and run the command again.`);
      }
    }
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

const namesScript = (handler: unknown, name: string): handler is Record<string, unknown> & { args: string[] } =>
  isRecord(handler) && Array.isArray(handler.args) && typeof handler.args[0] === 'string' && handler.args[0].replace(/\\/g, '/').endsWith(`/.claude/hooks/${name}`);

const GUARD_SCRIPTS = [
  { former: FORMER_SESSION_GUARD_SCRIPT_NAME, current: SESSION_GUARD_SCRIPT_NAME },
  { former: FORMER_SESSION_TEAM_GUARD_NAME, current: SESSION_TEAM_GUARD_NAME },
] as const;

/** The settings files that may hold our guard entries: the recorded one, and for a project guard both files of the workspace. */
function settingsFiles(root: string, lock: LockfileManifest): string[] {
  const recorded = lock.sessionGuard;
  if (!recorded || 'off' in recorded) return [];
  const file = path.resolve(root, recorded.file);
  if (variantOfFile(file) === 'user') return [file];
  return [...new Set([file, path.join(root, '.claude', 'settings.json'), path.join(root, '.claude', 'settings.local.json')])];
}

/** The entry with the script's current file name; the folder in front of it is the user's and stays. */
const renamedHandler = (handler: Record<string, unknown> & { args: string[] }, former: string, current: string): Record<string, unknown> => ({
  ...handler,
  args: [handler.args[0]!.slice(0, -former.length) + current, ...handler.args.slice(1)],
});

/** The script a former script file becomes: today's session script for one of ours, else its own text with the current spelling. */
function renewedScript(settingsFile: string, name: string, text: string): string {
  if (name === SESSION_GUARD_SCRIPT_NAME && isKnownSessionScript(text)) return sessionGuardScriptContent(variantOfFile(settingsFile) === 'user' ? 'user' : 'project');
  return currentSpelling(text);
}

/** Check the session guard before anything is written, and bring its record to what the move will leave. */
async function planGuards(root: string, lock: LockfileManifest, edited: string[], force: boolean): Promise<void> {
  const recorded = lock.sessionGuard && !('off' in lock.sessionGuard) ? lock.sessionGuard : undefined;
  if (!recorded) return;
  const shown = (file: string): string => path.relative(root, file).split(path.sep).join('/');
  for (const file of settingsFiles(root, lock)) {
    const raw = (await read(file))?.toString('utf8');
    if (raw !== undefined && GUARD_SCRIPTS.some(script => raw.includes(script.former))) {
      const parsed = await readSettingsFile(file);
      if (parsed === 'absent' || parsed === 'invalid') throw new Error(`${shown(file)} runs a guard under the former name and is not valid JSON, so nothing was changed. Fix the file and run the command again.`);
      for (const group of parsed.settings.hooks?.PreToolUse ?? []) {
        for (const handler of isRecord(group) && Array.isArray(group.hooks) ? group.hooks : []) {
          for (const script of GUARD_SCRIPTS) {
            if (!namesScript(handler, script.former)) continue;
            const renamed = renamedHandler(handler, script.former, script.current);
            const session = script.current === SESSION_GUARD_SCRIPT_NAME;
            const expected = session ? sessionGuardHandler(variantOfFile(file) === 'user' ? 'user' : 'project') : sessionTeamGuardHandler(file);
            const isRecorded = session && hashHandler(handler) === recorded.handlerHash;
            if (!isRecorded && JSON.stringify(renamed) !== JSON.stringify(expected)) edited.push(`${shown(file)} (its hook entry that runs ${script.former})`);
            if (isRecorded) recorded.handlerHash = hashHandler(renamed);
          }
        }
      }
    }
    for (const script of GUARD_SCRIPTS) {
      const formerFile = path.join(path.dirname(file), 'hooks', script.former);
      const text = (await read(formerFile))?.toString('utf8');
      if (text === undefined) continue;
      const session = script.current === SESSION_GUARD_SCRIPT_NAME;
      const isRecorded = session && hashSessionGuardScript(text) === recorded.scriptHash;
      const ours = session ? isKnownSessionScript(text) || isRecorded : mapOf(currentSpelling(text)) !== undefined;
      if (!ours && !edited.includes(shown(formerFile))) edited.push(shown(formerFile));
      if (isRecorded) recorded.scriptHash = hashSessionGuardScript(renewedScript(file, script.current, text));
      const target = path.join(path.dirname(file), 'hooks', script.current);
      const there = (await read(target))?.toString('utf8');
      if (there !== undefined && there !== renewedScript(file, script.current, text) && !force) edited.push(`${shown(target)} (a file is already there)`);
    }
  }
}

/** Our guard scripts under their current names, then the entries that run them, and only then the old script files go. */
async function moveGuards(root: string, lock: LockfileManifest): Promise<void> {
  const files = settingsFiles(root, lock);
  for (const file of files) {
    for (const script of GUARD_SCRIPTS) {
      const hooks = path.join(path.dirname(file), 'hooks');
      const text = (await read(path.join(hooks, script.former)))?.toString('utf8');
      if (text !== undefined && !(await exists(path.join(hooks, script.current)))) {
        await writeWhole(path.join(hooks, script.current), renewedScript(file, script.current, text));
      }
    }
  }
  for (const file of files) {
    const parsed = await readSettingsFile(file);
    if (parsed === 'absent' || parsed === 'invalid') continue;
    let changed = false;
    for (const group of parsed.settings.hooks?.PreToolUse ?? []) {
      if (!isRecord(group) || !Array.isArray(group.hooks)) continue;
      group.hooks = group.hooks.map(handler => {
        const script = GUARD_SCRIPTS.find(candidate => namesScript(handler, candidate.former));
        if (!script) return handler;
        changed = true;
        return renamedHandler(handler as Record<string, unknown> & { args: string[] }, script.former, script.current);
      });
    }
    if (changed) await writeSettingsFile(file, parsed, parsed.settings);
  }
  for (const file of files) {
    for (const script of GUARD_SCRIPTS) {
      const hooks = path.join(path.dirname(file), 'hooks');
      const formerFile = path.join(hooks, script.former);
      const text = (await read(formerFile))?.toString('utf8');
      if (text === undefined || (await read(path.join(hooks, script.current)))?.toString('utf8') !== renewedScript(file, script.current, text)) continue;
      // A settings file beside it that still names it, readable or not, keeps it.
      const names = await Promise.all(['settings.json', 'settings.local.json'].map(async name => (await read(path.join(path.dirname(file), name)))?.toString('utf8').includes(script.former)));
      if (names.includes(true)) continue;
      // A script of the user's own making (moved with --force) is saved before its former file goes.
      const ours = script.current === SESSION_GUARD_SCRIPT_NAME ? isKnownSessionScript(text) : mapOf(currentSpelling(text)) !== undefined;
      if (!ours) await saveBeforeChange(formerFile);
      await fs.remove(formerFile);
    }
  }
}

/** Our key of `.agents/hooks.json`, checked and then renamed where it stands. */
async function planAntigravityHook(root: string, lock: LockfileManifest, edited: string[]): Promise<void> {
  const recorded = lock.antigravityHooks;
  if (!recorded) return;
  const file = path.join(root, recorded.file);
  const parsed = await readHooksFile(file);
  if (parsed === 'invalid') {
    if ((await read(file))?.toString('utf8').includes(FORMER_ANTIGRAVITY_HOOK_NAME)) {
      throw new Error(`${recorded.file} holds our hook under the former name and is not valid JSON, so nothing was changed. Fix the file and run the command again.`);
    }
    return;
  }
  if (parsed === 'absent' || !(FORMER_ANTIGRAVITY_HOOK_NAME in parsed.hooks)) return;
  const entry = parsed.hooks[FORMER_ANTIGRAVITY_HOOK_NAME];
  if (hookEntryHash(entry) !== recorded.entryHash) edited.push(`${recorded.file} (its "${FORMER_ANTIGRAVITY_HOOK_NAME}" hook)`);
  else recorded.entryHash = hookEntryHash(JSON.parse(currentSpelling(JSON.stringify(entry))));
}

async function moveAntigravityHook(root: string, lock: LockfileManifest): Promise<void> {
  if (!lock.antigravityHooks) return;
  const file = path.join(root, lock.antigravityHooks.file);
  const parsed = await readHooksFile(file);
  if (parsed === 'absent' || parsed === 'invalid' || !(FORMER_ANTIGRAVITY_HOOK_NAME in parsed.hooks) || ANTIGRAVITY_HOOK_NAME in parsed.hooks) return;
  const renamed = Object.fromEntries(Object.entries(parsed.hooks).map(([name, value]) =>
    name === FORMER_ANTIGRAVITY_HOOK_NAME ? [ANTIGRAVITY_HOOK_NAME, JSON.parse(currentSpelling(JSON.stringify(value)))] : [name, value]));
  await writeHooksFile(file, parsed, renamed);
}

/** The lockfile under the current name, with the moves that lead there. Throws, with nothing written, when a file was changed by hand. */
async function plan(formerDir: string, stateDir: string, former: LockfileManifest, force: boolean): Promise<LockfileManifest> {
  const root = workspaceRootOf(stateDir);
  const inRoot = (dir: string, key: string): string => path.relative(root, path.join(dir, key)).split(path.sep).join('/');
  const lock: LockfileManifest = structuredClone(former);
  lock.$schema = SCHEMA;

  /** Every recorded path once, with the hashes recorded for it (a file can be a canonical record and a projection at once). */
  const items = new Map<string, { to: string; recorded: Array<{ hash?: string; method?: string }> }>();
  const note = (from: string, to: string, record: { hash?: string; method?: string }): void => {
    const item = items.get(from) ?? { to, recorded: [] };
    item.recorded.push(record);
    items.set(from, item);
  };
  const projected = (list?: string[]): string[] | undefined => list?.map(currentPath);
  // The record that is noted is the one the new lockfile holds, so that its hash can follow the bytes.
  lock.files = Object.fromEntries(Object.entries(lock.files ?? {}).map(([key, record]) => {
    const kept = record.projectedTo ? { ...record, projectedTo: projected(record.projectedTo)! } : record;
    note(inRoot(formerDir, key), inRoot(stateDir, currentPath(key)), kept);
    return [currentPath(key), kept];
  }));
  if (lock.projections) {
    lock.projections = Object.fromEntries(Object.entries(lock.projections).map(([key, record]) => {
      const kept = record.canonical ? { ...record, canonical: currentPath(record.canonical) } : record;
      note(key, currentPath(key), kept);
      return [currentPath(key), kept];
    }));
  }

  const edited: string[] = [];
  const moves = new Map<string, CarryOverMove>();
  for (const [from, { to, recorded }] of items) {
    const link = await linkOn(root, from);
    if (link !== undefined) {
      if (currentPath(link) !== link) moves.set(link, { from: link, to: currentPath(link), was: '', is: '', link: true });
      continue;
    }
    const bytes = await read(path.join(root, from));
    if (!bytes) continue;
    const was = sha(bytes);
    const is = sha(convert(bytes));
    if (to === from && is === was) continue;
    const hashes = recorded.filter(record => record.hash && record.method !== 'symlink').map(record => record.hash);
    if (hashes.length > 0 && !hashes.some(hash => hasHash(bytes, hash!))) edited.push(from);
    else for (const record of recorded) if (record.hash && hasHash(bytes, record.hash)) record.hash = is;
    if (to !== from) {
      const there = await read(path.join(root, to));
      if (there && sha(there) !== is && !force) edited.push(`${to} (a file is already there)`);
    }
    moves.set(from, { from, to, was, is });
  }

  await planGuards(root, lock, edited, force);
  await planAntigravityHook(root, lock, edited);
  if (edited.length > 0 && !force) {
    throw new Error(
      `This install was made as agents-united and cannot be moved to agents-universe: these were changed by hand:\n${edited.map(file => `  - ${file}`).join('\n')}\n` +
        'Nothing was changed. Put them back as they were installed (or move your copy elsewhere) and run the command again. ' +
        `--force goes ahead and treats them as it treats any edited file (add and update can replace them, remove deletes them). ${SAVED_FIRST}`,
    );
  }
  lock.carryOver = { moves: [...moves.values()] };
  return lock;
}

/** Folders the move emptied, from the deepest up. */
async function removeEmptied(root: string, relPaths: string[]): Promise<void> {
  for (const relPath of relPaths) {
    let folder = path.dirname(path.join(root, relPath));
    // A link is the user's: it stays, even when what it leads to is empty.
    while (folder !== root && folder.startsWith(root) && !(await isLink(folder))) {
      const entries = await fs.readdir(folder).catch(() => undefined);
      if (entries && entries.length > 0) break;
      if (entries) await fs.rmdir(folder).catch(() => undefined);
      folder = path.dirname(folder);
    }
  }
}

/** The former sidecar was ours alone: folders in it that hold no file go, whether or not a record named something in them. */
async function removeEmptyTree(folder: string): Promise<void> {
  if (await isLink(folder)) return;
  const entries = await fs.readdir(folder, { withFileTypes: true }).catch(() => undefined);
  if (!entries) return;
  for (const entry of entries) if (entry.isDirectory()) await removeEmptyTree(path.join(folder, entry.name));
  await fs.rmdir(folder).catch(() => undefined); // fails, and so keeps the folder, when something is left in it
}

async function apply(root: string, lock: LockfileManifest): Promise<void> {
  const moves = lock.carryOver!.moves;
  // New files first: what is rewritten in place (a role file) may name one of them.
  for (const move of [...moves.filter(item => item.to !== item.from), ...moves.filter(item => item.to === item.from)]) {
    const from = path.join(root, move.from);
    const to = path.join(root, move.to);
    if (move.link) {
      if (!(await exists(to)) && (await isLink(from))) {
        await fs.ensureDir(path.dirname(to));
        await fs.rename(from, to);
        backupsMoved(from, to);
      }
      continue;
    }
    const there = await read(to);
    const bytes = await read(from);
    const unchanged = bytes !== undefined && sha(bytes) === move.was;
    // A text of the user's is saved before it is written or its former file removed, also when a stopped move is finished.
    if (unchanged) await backupsCarry(from, to, convert(bytes));
    // Already there, or the source changed or gone since the plan was made: nothing is written.
    if ((there && sha(there) === move.is) || !unchanged) continue;
    await writeWhole(to, convert(bytes));
  }
  await moveGuards(root, lock);
  await moveAntigravityHook(root, lock);
  for (const move of moves) {
    if (move.to === move.from || move.link) continue;
    const bytes = await read(path.join(root, move.from));
    if (bytes && sha(bytes) === move.was) await fs.remove(path.join(root, move.from));
  }
}

/** The lockfile a command would read for `stateDir`, checked; `undefined` when there is none or it is not JSON. */
export async function readStateLockfile(stateDir: string, options: { replaceGuard?: boolean } = {}): Promise<LockfileManifest | undefined> {
  const dir = currentStateDir(stateDir);
  let file = path.join(dir, LOCKFILE);
  if (!(await fs.pathExists(file))) file = path.join(formerStateDir(dir), FORMER_LOCKFILE);
  let lock: unknown;
  try {
    lock = await fs.readJson(file);
  } catch {
    return undefined;
  }
  await assertLockfileUsable(lock, path.relative(workspaceRootOf(dir), file).split(path.sep).join('/'), { ...options, stateDir: dir });
  return lock as LockfileManifest;
}

/**
 * Check the lockfile a command would read for `stateDir` (the former one when no current one is there) before the command changes
 * anything. One that is absent or is not JSON is left to the command, as before.
 */
export async function assertStateDirUsable(stateDir: string, options: { replaceGuard?: boolean } = {}): Promise<void> {
  await readStateLockfile(stateDir, options);
}

/**
 * A dry run's list of the edited files that a move would save: of the move that --force starts, or of one that stopped and is to be
 * finished. Without --force an edit stops a move before it starts.
 */
export async function planCarryOverSaves(stateDir: string, force: boolean): Promise<void> {
  const dir = currentStateDir(stateDir);
  const formerDir = formerStateDir(dir);
  const formerLockFile = path.join(formerDir, FORMER_LOCKFILE);
  const root = workspaceRootOf(dir);
  let lock: LockfileManifest | null = await fs.readJson(path.join(dir, LOCKFILE)).catch(() => null);
  if (!lock?.carryOver) {
    if (!force || await fs.pathExists(path.join(dir, LOCKFILE)) || !(await fs.pathExists(formerLockFile))) return;
    lock = await plan(formerDir, dir, await fs.readJson(formerLockFile), true);
  }
  for (const move of lock.carryOver!.moves) {
    const from = path.join(root, move.from);
    const bytes = move.link ? undefined : await read(from);
    if (bytes && sha(bytes) === move.was) await backupsCarry(from, path.join(root, move.to), convert(bytes));
  }
}

/**
 * Move the install of `stateDir` to the current name, or finish a move that stopped. False when there is nothing to move: no install
 * under the former name, or one under the current name beside it, which counts while the old one is left as it is.
 */
export async function carryOver(stateDir: string, options: { force?: boolean; links?: Links; replaceGuard?: boolean } = {}): Promise<boolean> {
  const dir = currentStateDir(stateDir);
  const formerDir = formerStateDir(dir);
  const lockFile = path.join(dir, LOCKFILE);
  const formerLockFile = path.join(formerDir, FORMER_LOCKFILE);
  const root = workspaceRootOf(dir);
  const shown = (file: string): string => path.relative(root, file).split(path.sep).join('/');
  const stopped = await fs.pathExists(lockFile);
  if (!stopped && !(await fs.pathExists(formerLockFile))) return false;
  const source = stopped ? lockFile : formerLockFile;
  let lock: LockfileManifest = await fs.readJson(source);
  if (stopped && !lock?.carryOver) return false;
  await assertLockfileUsable(lock, shown(source), { replaceGuard: options.replaceGuard });
  // The guard is not moved for a record that is about to be replaced: the file it names is not touched.
  if (options.replaceGuard && lock.sessionGuard && !('off' in lock.sessionGuard) && await isForeignGuardFile(lock.sessionGuard.file) && !stopped) delete lock.sessionGuard;
  if (!stopped) lock = await plan(formerDir, dir, lock, options.force === true);
  const moves = [{ from: shown(formerLockFile), to: shown(lockFile) }, ...lock.carryOver!.moves];
  if (options.links) {
    for (const { from, to } of moves) for (const rel of [from, to]) await assertInside(options.links, path.join(root, path.dirname(rel)));
  }
  await checkDestinations(root, moves);
  if (!stopped) await writeLockfile(lockFile, lock);
  await apply(root, lock);
  const moved = lock.carryOver!.moves.filter(move => move.to !== move.from).map(move => move.from);
  await fs.remove(formerLockFile);
  await removeEmptied(root, [...moved, shown(formerLockFile), `.claude/hooks/${FORMER_SESSION_GUARD_SCRIPT_NAME}`]);
  if (formerDir !== dir) await removeEmptyTree(formerDir);
  delete lock.carryOver;
  await writeLockfile(lockFile, lock);
  return true;
}
