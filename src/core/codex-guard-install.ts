/**
 * ADR 0156 — what an install, update, removal or `doctor` of the Codex package does with the guard. Only plans: nothing is written.
 * The script is one of our files and is judged as the others are; in `.codex/hooks.json`, the user's file, only our one group is ours.
 */
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'fs-extra';
import { isDeepStrictEqual } from 'node:util';
import { SAVED_FIRST, hasHash, isUnfinished, sameText } from './backup.js';
import {
  CODEX_GUARD_FILE, CODEX_GUARD_HOOK, CODEX_GUARD_MARKER, CODEX_GUARD_SOURCE, CODEX_HOOKS_FILE, everySessionOf, withEverySession,
} from './codex-guard-entry.js';
import { runsGuardScript } from './codex-guard-command.js';
import { CODEX_GUARD_NOTES as NOTES } from './codex-guard-view.js';
import {
  CodexHooksError, addCodexHook, inspectCodexHooks, removeCodexHook, type OurCodexHook,
} from './codex-hooks-file.js';
import { CODEX_BUNDLE } from './codex-projector.js';
import type { InTheWay } from './files-in-the-way.js';
import { isCodexGuardRecord } from './lockfile-check.js';
import type { CodexGuardRecord, CodexGuardState, CodexHooksRecord, CodexPlace, LockfileProjection } from './types.js';

export interface CodexGuardRecorded {
  /** The script's entry in `projections`. */
  entry?: LockfileProjection;
  guard?: CodexGuardRecord;
}

export interface CodexGuardInput {
  /** The registry's script. */
  shipped: Buffer;
  hooks: CodexPlace;
  script: CodexPlace;
  recorded: CodexGuardRecorded;
  /** The asked switch; undefined keeps the recorded one, else off. */
  everySession?: boolean;
  /** The two modes of `installCodex`, as the options give them. */
  force?: boolean;
  keepEdited?: boolean;
  now: string;
}

/** `from`: what stood there when the run was planned. `keepsUsers`: nothing of the user's is lost, so no copy is due. */
export interface CodexGuardWrite { rel: string; content: Buffer; from?: Buffer | null; keepsUsers?: boolean }
export interface CodexGuardDelete { rel: string; hashes: string[]; from?: Buffer; keepsUsers?: boolean }

export interface CodexGuardPlan {
  /** In the order to write: the script, then the entry. */
  writes: CodexGuardWrite[];
  deletes: CodexGuardDelete[];
  /** For the command's one answer about files in the way; nothing of the plan is written then. */
  inTheWay: InTheWay[];
  /** Left because the user changed them. */
  held: string[];
  entry?: LockfileProjection;
  guard: CodexGuardRecord;
  notes: string[];
  everySession: boolean;
  /** Another switch was asked for than the script that stays has. */
  switchKept: boolean;
  /** The hook definition is new to the user, so the trust text is due. */
  definitionNew: boolean;
  /** A script that was there got another text; with the same definition Codex does not ask again. */
  scriptChanged: boolean;
  /** Our group was cut out, and a group of the user's that stood after it moved up. */
  userGroupsAfter?: boolean;
}

export interface CodexGuardRemoval {
  writes: CodexGuardWrite[];
  /** In the order to delete: the entry's file, then the script. */
  deletes: CodexGuardDelete[];
  userGroupsAfter: boolean;
  /** A command that stays in hooks.json names the script that goes. */
  stillNamed: boolean;
}

const stopped = (what: string): Error => new Error(`Nothing was changed. ${what}`);
const shaOf = (bytes: Buffer): string => `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
const linked = (rel: string): Error => stopped(`${rel} is a link, and the guard is not written or removed through a link. Put a file in its place or remove it, then run the command again.`);
/** The words of `whyKept` for a folder where a file of ours was. */
const folderThere = (rel: string): Error => new Error(`${rel} has user modifications: a folder is there, and only a file was installed. A folder is never removed; move or delete it by hand and run the command again.`);

/** The text of the user's hooks.json. A file that cannot be written back as it was read stops the command. */
function hooksText(place: CodexPlace): string | undefined {
  if (place.kind === 'link') throw linked(CODEX_HOOKS_FILE);
  if (place.kind !== 'file') return undefined;
  const text = place.bytes.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(place.bytes)) throw stopped(`${CODEX_HOOKS_FILE}: It is not UTF-8 text. Correct it, then run the command again.`);
  return text;
}

/** Runs work on the user's hooks.json; what that file cannot take names the file. */
function onHooksFile<T>(work: () => T): T {
  try {
    return work();
  } catch (error) {
    if (!(error instanceof CodexHooksError)) throw error;
    throw stopped(`${CODEX_HOOKS_FILE}: ${error.message} Correct it, then run the command again.`);
  }
}

function checked(recorded: CodexGuardRecorded): CodexGuardRecorded {
  if (recorded.guard !== undefined && !isCodexGuardRecord(recorded.guard)) {
    throw stopped('The guard part of the Codex record cannot be used. Run: agents doctor');
  }
  return recorded;
}

const ours = (group: Record<string, unknown>): OurCodexHook => ({ group, marker: CODEX_GUARD_MARKER, owns: runsGuardScript });
const SHIPPED_HOOK = ours(CODEX_GUARD_HOOK.group);

/**
 * How often `PreToolUse` of this hooks.json holds our group exactly as we install it. 0 where an edited one is in the file, and
 * where it cannot be read or parsed.
 */
export async function codexGuardEntries(file: string): Promise<number> {
  try {
    const text = await fs.readFile(file, 'utf8');
    return inspectCodexHooks(text, SHIPPED_HOOK).edited === 0 ? inPreToolUse(text, SHIPPED_HOOK) : 0;
  } catch {
    return 0;
  }
}

/** The recorded group where the file holds it, else the shipped one. */
function groupIn(text: string, guard: CodexGuardRecord | undefined): OurCodexHook {
  if (!guard || inspectCodexHooks(text, SHIPPED_HOOK).exact > 0) return SHIPPED_HOOK;
  return ours(guard.group);
}

/** How often `PreToolUse` holds the group. Read only after `inspectCodexHooks` accepted the text. */
function inPreToolUse(text: string, hook: OurCodexHook): number {
  const data = JSON.parse(text.replace(/^\uFEFF/, '') || '{}') as { hooks?: { PreToolUse?: unknown } };
  const groups = data.hooks?.PreToolUse;
  return Array.isArray(groups) ? groups.filter(group => isDeepStrictEqual(group, hook.group)).length : 0;
}

interface EntryPlan {
  /** The file's new text; undefined leaves it. */
  text?: string;
  record: CodexHooksRecord;
  group: Record<string, unknown>;
  held: boolean;
  definitionNew: boolean;
  notes: string[];
  /** A text of the user's is written over. */
  lost?: boolean;
  userGroupsAfter?: boolean;
}

function planEntry(text: string | undefined, guard: CodexGuardRecord | undefined, force: boolean): EntryPlan {
  const current = SHIPPED_HOOK;
  const record: CodexHooksRecord = guard?.hooks ?? { piece: '', made: [] };
  const keep = { record, group: guard?.group ?? current.group, held: false, definitionNew: false, notes: [] as string[] };
  // A file that we made and that is gone or blank is still ours to take away; what the user wrote there is not.
  const add = (from: string | undefined, notes: string[], before: CodexHooksRecord['made'] = from?.trim() ? [] : record.made.filter(part => part === 'file')): EntryPlan => {
    const added = addCodexHook(from, current);
    const made = [...new Set([...before, ...added.record!.made])];
    return { text: added.text, record: { piece: added.record!.piece, made }, group: current.group, held: false, definitionNew: true, notes };
  };
  if (text === undefined) return add(undefined, guard ? [NOTES.entryWasMissing] : []);
  const known = groupIn(text, guard);
  if (inspectCodexHooks(text, known).state === 'absent') return add(text, guard ? [NOTES.entryWasMissing] : []);

  /** Our group, cut out and added last again; with `all`, every group of ours. */
  const renew = (hook: OurCodexHook, all = false): EntryPlan => {
    const removed = removeCodexHook(text, record, hook, all);
    const added = add(record.made.includes('file') && removed.nothingLeft ? undefined : removed.text, [], record.made);
    return { ...added, userGroupsAfter: removed.userGroupsAfter };
  };
  const seen = inspectCodexHooks(text, known).state;
  const inPlace = seen === 'exact' || (seen === 'moved' && inPreToolUse(text, known) > 0);
  // --force makes one shipped group of whatever is ours and not in place; the file is saved first.
  if (force && !inPlace) return { ...renew(known, true), lost: true };
  if (seen === 'exact' || seen === 'moved') {
    // An entry of an earlier version, as it was recorded.
    if (known !== current) return renew(known);
    return inPlace
      ? { ...keep, group: current.group, record: isDeepStrictEqual(guard?.group, current.group) ? record : { piece: '', made: record.made } }
      : { ...keep, notes: [NOTES.entryElsewhere] };
  }
  if (seen === 'doubled') return { ...keep, held: inspectCodexHooks(text, current).edited > 0, notes: [NOTES.entryDoubled] };
  return { ...keep, held: true, notes: [NOTES.entryEdited] };
}

export function planCodexGuard(input: CodexGuardInput): CodexGuardPlan {
  const { script, shipped, now } = input;
  const { entry, guard } = checked(input.recorded);
  const force = input.force === true && input.keepEdited !== true;
  // A script that no record names and that is the shipped one, with either switch, is ours: what is left of an install.
  const found = !entry && script.kind === 'file' ? everySessionOf(script.bytes) : undefined;
  const leftOver = found !== undefined && script.kind === 'file' && sameText(script.bytes, withEverySession(shipped, found));
  const wanted = input.everySession ?? guard?.everySession ?? (leftOver ? found! : false);
  const content = withEverySession(shipped, wanted);
  const unfinished = script.kind === 'file' && isUnfinishedScript(script.bytes, shipped);
  const inTheWay: InTheWay[] = [];
  const held: string[] = [];
  const notes: string[] = [];
  const writes: CodexGuardWrite[] = [];

  if (script.kind === 'link') throw linked(CODEX_GUARD_FILE);
  const text = hooksText(input.hooks);

  let write = false;
  if (script.kind === 'folder') inTheWay.push({ path: CODEX_GUARD_FILE, kind: 'folder' });
  else if (script.kind === 'nothing') {
    write = true;
    if (entry) notes.push(NOTES.scriptWasMissing);
  } else if (!sameText(script.bytes, content)) {
    const unchanged = unfinished || (entry ? hasHash(script.bytes, entry.hash) : leftOver);
    if (unchanged) write = true;
    else if (entry && input.keepEdited) held.push(CODEX_GUARD_FILE);
    else if (!force) inTheWay.push({ path: CODEX_GUARD_FILE, kind: entry ? 'edited' : 'foreign' });
    else write = true;
  }
  if (write) writes.push({ rel: CODEX_GUARD_FILE, content, from: script.kind === 'file' ? script.bytes : null });

  const kept = held.length > 0;
  // A script that stays says itself which switch it has, so the record says the same.
  const everySession = kept ? (script.kind === 'file' ? everySessionOf(script.bytes) : undefined) ?? guard?.everySession ?? false : wanted;
  const switchKept = kept && input.everySession !== undefined && input.everySession !== (script.kind === 'file' ? everySessionOf(script.bytes) : undefined);
  if (switchKept) notes.push(NOTES.switchNotChanged);

  let planned: EntryPlan = { record: { piece: '', made: [] }, group: SHIPPED_HOOK.group, held: false, definitionNew: false, notes: [] };
  if (input.hooks.kind === 'folder') inTheWay.push({ path: CODEX_HOOKS_FILE, kind: 'folder' });
  else planned = onHooksFile(() => planEntry(text, guard, force));
  if (planned.text !== undefined && planned.text !== text) {
    const from = input.hooks.kind === 'file' ? input.hooks.bytes : null;
    writes.push({ rel: CODEX_HOOKS_FILE, content: Buffer.from(planned.text, 'utf8'), from, keepsUsers: !planned.lost });
  }
  if (planned.held) held.push(CODEX_HOOKS_FILE);

  const hash = entry && hasHash(content, entry.hash) ? entry.hash : shaOf(content);
  return {
    writes,
    deletes: [],
    inTheWay,
    held,
    entry: kept ? entry : entry
      ? { ...entry, hash }
      : { host: 'codex', kind: 'hook', canonical: CODEX_GUARD_SOURCE, owners: [CODEX_BUNDLE], hash, installedAt: now, managedMarker: false },
    guard: { hooks: planned.record, group: planned.group, everySession },
    notes: [...notes, ...planned.notes],
    everySession,
    switchKept,
    definitionNew: planned.definitionNew,
    scriptChanged: write && script.kind === 'file',
    userGroupsAfter: planned.userGroupsAfter,
  };
}

/** Without the CR of each line end, also of one that was cut after its CR. */
const withoutCr = (bytes: Buffer): Buffer => Buffer.from(bytes.toString('latin1').replace(/\r(?=\n|$)/g, ''), 'latin1');

/** A script of ours that was not written to its end, with either switch and any line endings; also an empty one. */
const isUnfinishedScript = (script: Buffer, shipped: Buffer): boolean =>
  [true, false].some(on => isUnfinished(withoutCr(script), withoutCr(withEverySession(shipped, on))));

/** A hook command, on any platform, that still names the script's file. */
function namesScript(text: string): boolean {
  let found = false;
  // `trim` takes a byte order mark too.
  JSON.parse(text.trim() || '{}', (key, value: unknown) => {
    found ||= key.startsWith('command') && typeof value === 'string' && value.includes(path.posix.basename(CODEX_GUARD_FILE));
    return value;
  });
  return found;
}

export function planCodexGuardRemoval(
  input: { hooks: CodexPlace; script: CodexPlace; recorded: CodexGuardRecorded; force?: boolean; shipped?: Buffer },
): CodexGuardRemoval {
  const { script, force, shipped } = input;
  const { entry, guard } = checked(input.recorded);
  const plan: CodexGuardRemoval = { writes: [], deletes: [], userGroupsAfter: false, stillNamed: false };
  if (!entry && !guard) return plan;

  if (input.hooks.kind === 'folder') throw folderThere(CODEX_HOOKS_FILE);
  const text = hooksText(input.hooks);
  if (input.hooks.kind === 'file' && text !== undefined) {
    const was = input.hooks.bytes;
    onHooksFile(() => {
      const record = guard?.hooks ?? { piece: '', made: [] };
      const known = groupIn(text, guard);
      const keepsUsers = inspectCodexHooks(text, known).edited === 0;
      if (!keepsUsers && !force) throw new Error(`${CODEX_HOOKS_FILE} has user modifications in our guard entry. Use --force to remove. ${SAVED_FIRST}`);
      const removed = removeCodexHook(text, record, known, force);
      plan.userGroupsAfter = removed.userGroupsAfter;
      // Without a group of ours the file is not ours to touch, also where we once made it.
      const gone = removed.removed > 0 && removed.nothingLeft && record.made.includes('file');
      plan.stillNamed = !gone && namesScript(removed.removed > 0 ? removed.text : text);
      if (gone) plan.deletes.push({ rel: CODEX_HOOKS_FILE, hashes: [], from: was, keepsUsers });
      else if (removed.removed > 0) plan.writes.push({ rel: CODEX_HOOKS_FILE, content: Buffer.from(removed.text, 'utf8'), from: was, keepsUsers });
    });
  }

  if (!entry) return plan;
  if (script.kind === 'link') throw linked(CODEX_GUARD_FILE);
  if (script.kind === 'folder') throw folderThere(CODEX_GUARD_FILE);
  if (script.kind === 'file') {
    const unfinished = shipped !== undefined && isUnfinishedScript(script.bytes, shipped);
    if (!force && !unfinished && !hasHash(script.bytes, entry.hash)) throw new Error(`Projection ${CODEX_GUARD_FILE} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
    plan.deletes.push({ rel: CODEX_GUARD_FILE, hashes: [entry.hash, ...(unfinished ? [shaOf(script.bytes)] : [])], from: script.bytes });
  }
  return plan;
}

export function inspectCodexGuard(
  input: { hooks: CodexPlace; script: CodexPlace; recorded: CodexGuardRecorded; shipped?: Buffer },
): { states: CodexGuardState[]; everySession: boolean } {
  const { script, hooks, shipped } = input;
  const { entry, guard } = input.recorded;
  const first = script.kind === 'file' ? everySessionOf(script.bytes) : undefined;
  const everySession = first ?? guard?.everySession ?? false;
  if (!entry && !guard) return { states: ['not-installed'], everySession };
  const states: CodexGuardState[] = [];
  if (script.kind === 'nothing') states.push('script-missing');
  else if (script.kind === 'folder') states.push('script-blocked');
  else if (script.kind === 'link') states.push('script-link');
  else if (script.kind !== 'file' || !entry || !hasHash(script.bytes, entry.hash)) {
    states.push(entry && script.kind === 'file' && shipped && isUnfinishedScript(script.bytes, shipped) ? 'script-unfinished' : 'script-changed');
  }

  try {
    const text = hooks.kind === 'folder' ? undefined : hooksText(hooks);
    if (hooks.kind === 'folder') states.push('unreadable');
    else if (text === undefined) states.push('entry-missing');
    else {
      const known = groupIn(text, guard);
      const { state, edited } = inspectCodexHooks(text, known);
      if (state === 'absent') states.push('entry-missing');
      else if (edited > 0) states.push('entry-edited');
      else if (state === 'doubled') states.push('entry-doubled');
      else if (!inPreToolUse(text, known)) states.push('entry-elsewhere');
    }
  } catch {
    states.push('unreadable');
  }
  return { states: states.length > 0 ? states : ['healthy'], everySession };
}

/** What stands at a path of the guard. */
export async function readCodexPlace(file: string): Promise<CodexPlace> {
  const gone = (error: NodeJS.ErrnoException): undefined => {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined;
    throw error;
  };
  const stat = await fs.lstat(file).catch(gone);
  if (!stat) return { kind: 'nothing' };
  if (stat.isSymbolicLink()) return { kind: 'link' };
  if (stat.isDirectory()) return { kind: 'folder' };
  return { kind: 'file', bytes: await fs.readFile(file) };
}

/**
 * The folder whose script the hook's command runs, for a `root` that holds one (`w` in `codex-guard-entry.ts`): in a checkout the
 * highest folder with a script up to the Git top, elsewhere `root` itself.
 */
export async function codexScriptFolder(root: string): Promise<string> {
  let top = path.resolve(root);
  for (let dir = top; ; dir = path.dirname(dir)) {
    if (await fs.pathExists(path.join(dir, CODEX_GUARD_FILE))) top = dir;
    if (await fs.pathExists(path.join(dir, '.git'))) return top;
    if (path.dirname(dir) === dir) return path.resolve(root);
  }
}

/** The top of the linked worktree that holds `root`, and what its `gitdir:` line names. Read from the files, without git. */
async function linkedWorktree(root: string): Promise<{ top: string; gitdir: string } | undefined> {
  for (let dir = path.resolve(root); ; dir = path.dirname(dir)) {
    const git = path.join(dir, '.git');
    const stat = await fs.stat(git).catch(() => null);
    if (stat) {
      const text = stat.isFile() ? await fs.readFile(git, 'utf8').catch(() => '') : '';
      const gitdir = /^gitdir:(.*[\\/]worktrees[\\/][^\\/\r\n]+[\\/]?)\s*$/m.exec(text)?.[1]?.trim();
      return gitdir ? { top: dir, gitdir } : undefined;
    }
    if (path.dirname(dir) === dir) return undefined;
  }
}

/** Is `root` in a linked worktree? Codex takes the hooks of such a folder from the main checkout. */
export const isLinkedWorktree = async (root: string): Promise<boolean> => await linkedWorktree(root) !== undefined;

/**
 * The `.codex/hooks.json` that Codex reads for `root`: in a linked worktree that of the same folder in the main checkout.
 * Undefined where that checkout cannot be found.
 */
export async function codexHooksFileOf(root: string): Promise<string | undefined> {
  const linked = await linkedWorktree(root);
  if (!linked) return path.resolve(root, CODEX_HOOKS_FILE);
  // `<main>/.git/worktrees/<name>`, as it is or from the worktree's top.
  const common = path.resolve(linked.top, linked.gitdir, '..', '..');
  if (path.basename(common) !== '.git') return undefined;
  return path.join(path.dirname(common), path.relative(linked.top, path.resolve(root)), CODEX_HOOKS_FILE);
}

/** What in this project keeps Codex from taking our hooks. */
export async function codexHooksHere(root: string): Promise<{ linked: boolean; holds: boolean; off: boolean }> {
  const config = await fs.readFile(path.join(root, '.codex', 'config.toml'), 'utf8').catch(() => '');
  return { linked: await isLinkedWorktree(root), ...codexConfigHooks(config) };
}

/** The text without comments and without what multi-line strings hold, so that a line starts with what TOML reads there. */
function tomlLines(text: string): string[] {
  const parts = /("""(?:\\[\s\S]|(?!""")[\s\S])*"""|'''[\s\S]*?''')|("(?:\\.|[^"\\\n])*"|'[^'\n]*')|(#[^\n]*)/g;
  return text.replace(parts, (all: string, long: string | undefined, short: string | undefined, _comment: unknown, at: number) => {
    if (long) return '""';
    if (short === undefined) return '';
    // A quoted key is read as the bare one; what any other string holds is not looked at.
    return /^[ \t]*[.=\]]/.test(text.slice(at + all.length)) && /^.[\w-]+.$/.test(short) ? short.slice(1, -1) : '""';
  }).split(/\r?\n/);
}

/** The members of the inline table that `text` begins with, cut at its own commas; undefined where this line does not close it. */
function inlineMembers(text: string): string[] | undefined {
  const members: string[] = [];
  for (let at = 0, from = 1, depth = 0; at < text.length; at++) {
    if (text[at] === '{' || text[at] === '[') depth += 1;
    else if (text[at] === '}' || text[at] === ']') {
      depth -= 1;
      if (depth === 0) return /^\s*$/.test(text.slice(at + 1)) ? [...members, text.slice(from, at)] : undefined;
    } else if (text[at] === ',' && depth === 1) {
      members.push(text.slice(from, at));
      from = at + 1;
    }
  }
  return undefined;
}

/**
 * Whether the text of a project's `.codex/config.toml` holds hooks of its own, and whether it switches hooks off. Only these two
 * answers leave this function.
 */
export function codexConfigHooks(text: string): { holds: boolean; off: boolean } {
  let table = '';
  let holds = false;
  /** For each place that sets `features.hooks`: is it exactly `false`? */
  const set: boolean[] = [];
  /** A key and value as they stand in `features`. */
  const feature = (member: string): void => {
    if (/^\s*hooks\s*[.=]/.test(member)) set.push(/^\s*hooks\s*=\s*false\s*$/.test(member));
  };
  for (const line of tomlLines(text.replace(/^\uFEFF/, ''))) {
    const header = /^\s*\[\[?\s*([^\]=]+?)\s*\]\]?\s*$/.exec(line)?.[1];
    if (header !== undefined) {
      table = header.split('.').map(part => part.trim().replace(/^["']|["']$/g, '')).join('.');
      holds ||= table === 'hooks' || table.startsWith('hooks.');
      // A table of that name: `hooks` is no switch then.
      if (table === 'features.hooks' || table.startsWith('features.hooks.')) set.push(false);
      continue;
    }
    if (table === '') {
      holds ||= /^\s*hooks\s*(\.|=\s*\{)/.test(line);
      const dotted = /^\s*features\s*\.(.*)$/.exec(line)?.[1];
      if (dotted !== undefined) feature(dotted);
      const inline = /^\s*features\s*=\s*(\{.*)$/.exec(line)?.[1];
      if (inline === undefined) continue;
      const members = inlineMembers(inline);
      if (members) members.forEach(feature);
      else set.push(false);
    } else if (table === 'features') feature(line);
  }
  // Two places that say different things, or a value that is not clear: not off.
  return { holds, off: set.length > 0 && set.every(Boolean) };
}
