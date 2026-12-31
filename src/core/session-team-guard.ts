/**
 * ADR 0112 — the leads' team limit at settings level, installed only together with the session guard (`--session-guard`). A role file's
 * hooks do not run in a headless run and settings hooks do, so one handler on `Agent` holds a map of lead name to types and picks the
 * lead by the hook input field `agent_type`; every other call passes. The script is a file beside the settings file, like the session
 * guard's, and the same ownership rule holds: ours is exactly the text this module renders for the map it carries; a file or entry that
 * was edited by hand is left and reported. The former script and matcher (ADR 0136) are ours too: a sync replaces them.
 *
 * The user settings file and its script are shared by every install, so a JSON file beside the script records which install uses which
 * lead. An install gives up only its own leads, and a lead leaves the map when no install uses it. A lead that nobody is recorded for
 * (an earlier version wrote it) has an unknown owner and is never removed by itself. A script that is missing or not ours hides the
 * map: the entry then stays, and the names in the owners file stay with it.
 */
import { realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { CHECKED_BY_CALLER } from './containment.js';
import { writeStateFile } from './recorded-removal.js';
import type { FailClosedHandler } from './guard.js';
import { inspectNativeAgent } from './native-guard.js';
import { readSettingsFile, removeOwnedSessionGuard, sessionGuardRestoreCommand, variantOfFile, writeSettingsFile } from './session-guard.js';
import { formerSessionTeamGuardScript, FORMER_TEAM_GUARD_MATCHER, leadWorkflows, sessionTeamGuardScript, TEAM_GUARD_MATCHER, type LeadTeams } from './team-guard.js';
import type { LockfileManifest } from './types.js';

export const SESSION_TEAM_GUARD_NAME = 'agents-universe-session-team-guard.js';
const OWNERS_NAME = 'agents-universe-session-team-guard.owners.json';

export type SessionTeamGuardState = 'wired' | 'missing' | 'outdated' | 'modified' | 'skipped-invalid';

export function sessionTeamGuardPath(settingsFile: string): string {
  return path.join(path.dirname(settingsFile), 'hooks', SESSION_TEAM_GUARD_NAME);
}

/** Who uses which lead of the shared user script: each install by its workspace folder, and the leads of unknown owner. */
interface TeamGuardOwners {
  version: 1;
  installs: Record<string, string[]>;
  unknown: string[];
}
/** What the owners file says; `unreadable` also stands for a form this version does not write, and such a file is left as it is. */
type OwnersRecord = TeamGuardOwners | 'absent' | 'unreadable';

const ownersPath = (settingsFile: string): string => path.join(path.dirname(settingsFile), 'hooks', OWNERS_NAME);

/** The handler of a settings file: the project placeholder, or the absolute path in the user file (which has no placeholder for the home folder). */
export function sessionTeamGuardHandler(settingsFile: string): FailClosedHandler {
  const reference = variantOfFile(settingsFile) === 'user' ? sessionTeamGuardPath(path.join(os.homedir(), '.claude', 'settings.json')) : `\${CLAUDE_PROJECT_DIR}/.claude/hooks/${SESSION_TEAM_GUARD_NAME}`;
  return { type: 'command', command: 'node', args: [reference], onFailure: 'block' };
}

/** The installed Claude leads and what each may start, read from the role files the lockfile records. A former role names no workflows, so it gets its list by name. */
export async function installedLeadTeams(workspaceRoot: string, lockfile: LockfileManifest): Promise<LeadTeams> {
  const teams: LeadTeams = {};
  for (const [relPath, projection] of Object.entries(lockfile.projections ?? {})) {
    if (projection.host !== 'claude' || projection.kind !== 'role') continue;
    const text = await fs.readFile(path.join(workspaceRoot, relPath), 'utf8').catch(() => undefined);
    if (text === undefined) continue;
    const facts = inspectNativeAgent(text);
    const name = facts.meta.name;
    if (facts.teamTypes !== undefined && typeof name === 'string') teams[name] = [...facts.teamTypes, ...(facts.teamGuardFormer ? leadWorkflows(name) : facts.teamWorkflows!)];
  }
  return teams;
}

const content = (teams: LeadTeams): string => `${sessionTeamGuardScript(teams)}\n`;
const normalize = (text: string): string => text.replace(/\r\n/g, '\n');

/** A script of ours, present or former, or undefined when the text is not exactly one of ours. */
function scriptOf(text: string): { teams: LeadTeams; former: boolean } | undefined {
  const first = /^const LEADS=(.*);\n/.exec(normalize(text));
  if (!first) return undefined;
  try {
    const teams = JSON.parse(first[1]!) as LeadTeams;
    if (normalize(text) === content(teams)) return { teams, former: false };
    return normalize(text) === `${formerSessionTeamGuardScript(teams)}\n` ? { teams, former: true } : undefined;
  } catch {
    return undefined;
  }
}

/** The map a script of ours carries, or undefined when the text is not exactly one of ours. */
export const mapOf = (text: string): LeadTeams | undefined => scriptOf(text)?.teams;

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const hooksOf = (group: unknown): unknown[] => (isRecord(group) && Array.isArray(group.hooks) ? group.hooks : []);
/** An entry that runs our team script, whatever else it says. */
const namesScript = (handler: unknown): boolean =>
  isRecord(handler) && Array.isArray(handler.args) && typeof handler.args[0] === 'string' && handler.args[0].replace(/\\/g, '/').endsWith(`/.claude/hooks/${SESSION_TEAM_GUARD_NAME}`);
/** What an entry that runs our script is: ours as written now or by the former release, or changed by hand. */
function formOf(group: unknown, handler: unknown, settingsFile: string): 'current' | 'former' | 'edited' {
  if (!isRecord(group) || JSON.stringify(handler) !== JSON.stringify(sessionTeamGuardHandler(settingsFile))) return 'edited';
  return group.matcher === TEAM_GUARD_MATCHER ? 'current' : group.matcher === FORMER_TEAM_GUARD_MATCHER ? 'former' : 'edited';
}

/** Does an entry of this settings file run our team script, whatever else it says? */
export async function hasSessionTeamGuardEntry(settingsFile: string): Promise<boolean> {
  const parsed = await readSettingsFile(settingsFile);
  return parsed !== 'absent' && parsed !== 'invalid' && ourEntries(parsed.settings.hooks?.PreToolUse ?? [], settingsFile).length > 0;
}

/** Is the team limit for `teams` in this settings file? */
export async function inspectSessionTeamGuard(settingsFile: string, teams: LeadTeams): Promise<SessionTeamGuardState> {
  const parsed = await readSettingsFile(settingsFile);
  if (parsed === 'invalid') return 'skipped-invalid';
  if (parsed === 'absent') return 'missing';
  const ours = (parsed.settings.hooks?.PreToolUse ?? []).flatMap(group => hooksOf(group).filter(namesScript).map(handler => ({ group, handler })));
  if (ours.length === 0) return 'missing';
  const forms = ours.map(entry => formOf(entry.group, entry.handler, settingsFile));
  if (forms.includes('edited')) return 'modified';
  const text = await fs.readFile(sessionTeamGuardPath(settingsFile), 'utf8').catch(() => undefined);
  if (text === undefined) return 'missing';
  const script = scriptOf(text);
  if (script === undefined) return 'modified';
  if (script.former || forms.includes('former')) return 'outdated';
  const carried = script.teams;
  // The user file is shared, so it may hold the leads of other installs beside ours.
  const holds = Object.entries(teams).every(([lead, types]) => JSON.stringify(carried[lead]) === JSON.stringify(types));
  return holds && (variantOfFile(settingsFile) === 'user' || Object.keys(carried).length === Object.keys(teams).length) ? 'wired' : 'outdated';
}

const isLeadList = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string');

async function readOwners(file: string): Promise<OwnersRecord> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'absent' : 'unreadable';
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.installs) || !Object.values(parsed.installs).every(isLeadList) || !isLeadList(parsed.unknown)) return 'unreadable';
  return parsed as unknown as TeamGuardOwners;
}

async function writeOwners(file: string, owners: TeamGuardOwners): Promise<void> {
  const text = `${JSON.stringify(owners, null, 2)}\n`;
  if ((await fs.readFile(file, 'utf8').catch(() => undefined)) === text) return;
  await writeStateFile(path.dirname(file), path.basename(file), text, CHECKED_BY_CALLER);
}

/** One name for one install: the real path of its workspace folder, without regard to letter case on Windows. */
async function installKey(workspaceRoot: string): Promise<string> {
  const resolved = await realpath(workspaceRoot).catch(() => path.resolve(workspaceRoot));
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * Record that `install` now uses `mine`: the new record, the leads of `carried` somebody still uses, and what the install had before. An
 * unknown name stays also when the script does not hold it: it keeps nothing alive, and the owners file goes with the last lead.
 */
function account(carried: LeadTeams, owners: TeamGuardOwners | 'absent', install: string, mine: readonly string[]): { next: TeamGuardOwners; kept: LeadTeams; previous: string[] } {
  const before: TeamGuardOwners = owners === 'absent' ? { version: 1, installs: {}, unknown: [] } : owners;
  const owned = new Set(Object.values(before.installs).flat());
  const unknown = [...new Set([...before.unknown, ...Object.keys(carried).filter(lead => !owned.has(lead))])].sort();
  const installs = { ...before.installs };
  const previous = installs[install] ?? [];
  if (mine.length > 0) installs[install] = [...mine].sort();
  else delete installs[install];
  const used = new Set([...unknown, ...Object.values(installs).flat()]);
  return { next: { version: 1, installs, unknown }, kept: Object.fromEntries(Object.entries(carried).filter(([lead]) => used.has(lead))), previous };
}

/** A former map holds no tokens: each lead gets its list, so that its saved workflows keep working until its install is updated. */
const currentTeams = (script: { teams: LeadTeams; former: boolean }): LeadTeams =>
  script.former ? Object.fromEntries(Object.entries(script.teams).map(([lead, types]) => [lead, [...types, ...leadWorkflows(lead)]])) : script.teams;

const byHand = (settingsFile: string, files: string): string =>
  `To remove the limit by hand, when no install needs it: delete the hook entry that runs ${SESSION_TEAM_GUARD_NAME} from ${settingsFile}, then delete ${files}. This takes out the limit of every lead; an install that still needs it writes it again with '${sessionGuardRestoreCommand('project')}' (with --global for the global install).`;
const bothFiles = (settingsFile: string): string => `${sessionTeamGuardPath(settingsFile)} and ${ownersPath(settingsFile)}`;

const updateToRestore = `'${sessionGuardRestoreCommand('project')}' (with --global for the global install)`;
const editedScriptNote = (settingsFile: string): string =>
  `The leads' team limit stays in ${settingsFile}: ${sessionTeamGuardPath(settingsFile)} was edited by hand, so agents-universe cannot tell which leads it holds or who uses them, and leaves it and its entry. ${byHand(settingsFile, bothFiles(settingsFile))}`;
const missingScriptNote = (settingsFile: string): string =>
  `The entry of the leads' team limit in ${settingsFile} runs ${sessionTeamGuardPath(settingsFile)}, which is missing, so Claude Code may refuse every Agent, Task and Workflow call. An install that uses the limit writes the script again with ${updateToRestore}; if no install needs it, delete that entry from ${settingsFile} and then ${ownersPath(settingsFile)} by hand.`;
const editedEntryNote = (settingsFile: string): string =>
  `The leads' team limit stays in ${settingsFile}: its entry was edited by hand, so agents-universe leaves it and its script. ${byHand(settingsFile, bothFiles(settingsFile))}`;
const invalidSettingsNote = (settingsFile: string): string =>
  `The leads' team limit was not taken out of ${settingsFile}: it is not valid JSON or cannot be read, so agents-universe left it and the team guard as they are. ${byHand(settingsFile, bothFiles(settingsFile))}`;

/** Recorded and unknown leads that the script does not hold: their lists of types cannot be rebuilt from a name. */
function lackingNote(settingsFile: string, owners: TeamGuardOwners, map: LeadTeams): string | undefined {
  const lacking = [...new Set([...Object.values(owners.installs).flat(), ...owners.unknown])].filter(lead => !Object.hasOwn(map, lead)).sort();
  if (lacking.length === 0) return undefined;
  const [them, their] = lacking.length === 1 ? ['it', 'its list'] : ['them', 'their lists'];
  return `The leads' team limit in ${settingsFile} does not hold ${lacking.join(', ')}, which ${ownersPath(settingsFile)} records: agents-universe cannot rebuild ${their} of types. An install that uses ${them} writes ${them} again with ${updateToRestore}. If no install uses ${them}, take ${their === 'its list' ? 'its name' : 'their names'} out of ${ownersPath(settingsFile)} by hand, from "unknown" and from each list under "installs", and change nothing else.`;
}

const unreadableNote = (settingsFile: string): string =>
  `The leads' team limit in ${settingsFile} keeps every lead: ${ownersPath(settingsFile)} cannot be read or is not in the form agents-universe writes, so it cannot tell which install uses which lead. ${byHand(settingsFile, bothFiles(settingsFile))}`;

/** Say which leads stay in the shared file after an install gave them up, and why. */
function keptNote(settingsFile: string, others: string[], unknown: string[]): string | undefined {
  const notes: string[] = [];
  if (others.length > 0) notes.push(`The leads' team limit stays in ${settingsFile} for ${others.join(', ')}: other installs use ${others.length === 1 ? 'it' : 'them'}.`);
  if (unknown.length > 0) {
    const them = unknown.length === 1 ? 'it' : 'them';
    notes.push(`The leads' team limit in ${settingsFile} still holds ${unknown.join(', ')}: agents-universe cannot tell which installs use ${them} (for example, an earlier version wrote it, the owners file was deleted, or it was installed while the script was edited by hand), so it never removes ${them} by itself. ${byHand(settingsFile, bothFiles(settingsFile))}`);
  }
  return notes.length > 0 ? notes.join(' ') : undefined;
}

/** A former entry of ours gets today's matcher. A hook of the user in the same group keeps the matcher it was given; only ours moves. */
function upgradeMatchers(pre: unknown[], ours: Array<{ group: unknown; handler: unknown; form: ReturnType<typeof formOf> }>): boolean {
  let changed = false;
  for (const { group, handler, form } of ours) {
    if (form !== 'former') continue;
    const own = group as { matcher: string; hooks: unknown[] };
    if (own.hooks.every(namesScript)) own.matcher = TEAM_GUARD_MATCHER;
    else {
      own.hooks = own.hooks.filter(other => other !== handler);
      pre.push({ matcher: TEAM_GUARD_MATCHER, hooks: [handler] });
    }
    changed = true;
  }
  return changed;
}

const ourEntries = (pre: unknown[], settingsFile: string) => pre.flatMap(group => hooksOf(group).filter(namesScript).map(handler => ({ group, handler, form: formOf(group, handler, settingsFile) })));

/**
 * `install` uses no lead of the user file any more: take its record out, and from the script the leads nobody else uses. The entry, the
 * script and the owners file go when no lead is left. `leaving` is an install that takes the guard out altogether, and hears what stays;
 * otherwise only the leads it gave up (`released`, or recorded before) are worth a note, and only when their owner is unknown.
 */
async function releaseSharedTeamGuard(settingsFile: string, install: string, leaving: boolean, released: readonly string[]): Promise<{ left: boolean; note?: string }> {
  const target = sessionTeamGuardPath(settingsFile);
  const ownersFile = ownersPath(settingsFile);
  const text = await fs.readFile(target, 'utf8').catch(() => undefined);
  const script = text === undefined ? undefined : scriptOf(text);
  const owners = await readOwners(ownersFile);
  const key = await installKey(install);
  const withoutMe = (from: TeamGuardOwners): TeamGuardOwners => ({ ...from, installs: Object.fromEntries(Object.entries(from.installs).filter(([other]) => other !== key)) });

  /** The guard stays although this install is done with it: why, or nothing when the settings file holds no entry of ours. */
  const stays = async (why: (file: string) => string): Promise<string | undefined> => {
    const parsed = await readSettingsFile(settingsFile);
    // Nothing to report where no team guard was ever written.
    if (parsed === 'invalid') return text === undefined && owners === 'absent' ? undefined : invalidSettingsNote(settingsFile);
    return parsed === 'absent' || ourEntries(parsed.settings.hooks?.PreToolUse ?? [], settingsFile).length === 0 ? undefined : why(settingsFile);
  };

  /** Take everything out. When the entry or the settings file cannot be changed, say so; an edited entry also ends this install's record. */
  const strip = async (left: TeamGuardOwners | undefined, why: (file: string) => string): Promise<{ left: boolean; note?: string }> => {
    const result = await stripSessionTeamGuard(settingsFile);
    if (!result.left) {
      if (owners !== 'unreadable') {
        await fs.remove(ownersFile);
        await fs.rmdir(path.dirname(ownersFile)).catch(() => undefined);
      }
      return result;
    }
    if (left && (await readSettingsFile(settingsFile)) !== 'invalid') await writeOwners(ownersFile, left);
    return { left: true, note: await stays(why) };
  };

  if (script === undefined) {
    // Without a script of ours the map is not known. A script that is there is never taken out of the shared file; a missing one only
    // when no other install is recorded and no lead is of unknown owner.
    const record = typeof owners === 'object' ? withoutMe(owners) : undefined;
    const others = record !== undefined && (Object.values(record.installs).some(leads => leads.length > 0) || record.unknown.length > 0);
    if (text === undefined && !others && owners !== 'unreadable') return strip(record, missingScriptNote);
    if (record) await writeOwners(ownersFile, record);
    const note = await stays(text === undefined ? missingScriptNote : editedScriptNote);
    return { left: note !== undefined, note };
  }

  const carried = currentTeams(script);
  const record = owners === 'unreadable' ? undefined : account(carried, owners, key, []);
  const kept = record ? record.kept : carried;
  if (Object.keys(kept).length === 0) return strip(record?.next, editedEntryNote);

  const parsed = await readSettingsFile(settingsFile);
  // An install that had no lead here had nothing to take out.
  if (parsed === 'invalid') return { left: true, ...(leaving || released.length > 0 || (record?.previous.length ?? 0) > 0 ? { note: invalidSettingsNote(settingsFile) } : {}) };
  const wanted = content(kept);
  if (normalize(text!) !== wanted) await writeStateFile(path.dirname(target), path.basename(target), wanted, CHECKED_BY_CALLER);
  // Script first: should either write fail, the record still names this install's leads and the next run takes them out.
  if (record) await writeOwners(ownersFile, record.next);
  if (parsed !== 'absent') {
    const pre: unknown[] = parsed.settings.hooks?.PreToolUse ?? [];
    const ours = ourEntries(pre, settingsFile);
    if (!ours.some(entry => entry.form === 'edited') && upgradeMatchers(pre, ours)) await writeSettingsFile(settingsFile, parsed, parsed.settings);
  }

  if (!record) return { left: false, ...(leaving || released.length > 0 ? { note: unreadableNote(settingsFile) } : {}) };
  const names = Object.keys(kept).sort();
  const given = [...released, ...record.previous];
  const unknown = names.filter(lead => record.next.unknown.includes(lead) && (leaving || given.includes(lead)));
  const others = leaving ? names.filter(lead => !record.next.unknown.includes(lead)) : [];
  return { left: false, note: keptNote(settingsFile, others, unknown) };
}

/** Take our entry and our script out again. An entry or script edited by hand stays, and so does a script the other settings file runs. */
async function stripSessionTeamGuard(settingsFile: string): Promise<{ left: boolean }> {
  const parsed = await readSettingsFile(settingsFile);
  let left = false;
  if (parsed === 'invalid') return { left: true };
  if (parsed !== 'absent') {
    const { settings } = parsed;
    const before = settings.hooks?.PreToolUse ?? [];
    let removed = false;
    const kept = before.flatMap(group => {
      const hooks = hooksOf(group);
      const rest = hooks.filter(handler => {
        if (!namesScript(handler)) return true;
        if (formOf(group, handler, settingsFile) === 'edited') { left = true; return true; }
        removed = true;
        return false;
      });
      if (rest.length === hooks.length) return [group];
      return rest.length > 0 ? [{ ...(group as object), hooks: rest }] : [];
    });
    if (removed) {
      if (kept.length > 0) settings.hooks!.PreToolUse = kept;
      else {
        delete settings.hooks!.PreToolUse;
        if (Object.keys(settings.hooks!).length === 0) delete settings.hooks;
      }
      await writeSettingsFile(settingsFile, parsed, settings);
    }
  }
  if (left) return { left };
  // Project and local settings share one script.
  if (variantOfFile(settingsFile) !== 'user') {
    for (const name of ['settings.json', 'settings.local.json']) {
      const other = path.join(path.dirname(settingsFile), name);
      if (path.resolve(other) === path.resolve(settingsFile)) continue;
      const sibling = await readSettingsFile(other);
      if (sibling === 'absent') continue;
      if (sibling === 'invalid' || (sibling.settings.hooks?.PreToolUse ?? []).some(group => hooksOf(group).some(namesScript))) return { left };
    }
  }
  const target = sessionTeamGuardPath(settingsFile);
  const text = await fs.readFile(target, 'utf8').catch(() => undefined);
  if (text !== undefined && mapOf(text) !== undefined) {
    await fs.remove(target);
    await fs.rmdir(path.dirname(target)).catch(() => undefined);
  }
  return { left };
}

/** The install at `install` (its workspace folder) takes the team limit out of a settings file; in the shared user file only its part. */
export async function removeSessionTeamGuard(settingsFile: string, install: string): Promise<{ left: boolean; note?: string }> {
  return variantOfFile(settingsFile) === 'user' ? releaseSharedTeamGuard(settingsFile, install, true, []) : stripSessionTeamGuard(settingsFile);
}

/**
 * A refused sync still says who uses what, so that another install that leaves does not take a shared lead. Nothing is given up here.
 * `carried` is the map of the script, or undefined when the script is not ours: a lead nobody had recorded may then already be in it for
 * another install, so it counts as unknown too.
 */
async function recordRefused(settingsFile: string, install: string, leads: readonly string[], carried: LeadTeams | undefined): Promise<void> {
  const ownersFile = ownersPath(settingsFile);
  const owners = await readOwners(ownersFile);
  if (owners === 'unreadable') return;
  const key = await installKey(install);
  const before: TeamGuardOwners = owners === 'absent' ? { version: 1, installs: {}, unknown: [] } : owners;
  const mine = [...new Set([...(before.installs[key] ?? []), ...leads])].sort();
  if (carried) return writeOwners(ownersFile, account(carried, owners, key, mine).next);
  const owned = new Set(Object.values(before.installs).flat());
  const unknown = [...new Set([...before.unknown, ...leads.filter(lead => !owned.has(lead))])].sort();
  await writeOwners(ownersFile, { version: 1, installs: { ...before.installs, [key]: mine }, unknown });
}

/**
 * Write the team limit for the `teams` of the install at `install` into a settings file, or take it out when it has no lead. `released`
 * names leads the running command took away. Returns a warning when something was edited by hand or cannot be read, so the limit could
 * not be written, or a note when a lead the install gave up stays in the shared user file.
 */
export async function syncSessionTeamGuard(settingsFile: string, teams: LeadTeams, install: string, released: readonly string[] = []): Promise<string | undefined> {
  const user = variantOfFile(settingsFile) === 'user';
  const gone = released.filter(lead => !Object.hasOwn(teams, lead));
  if (Object.keys(teams).length === 0) {
    if (user) return (await releaseSharedTeamGuard(settingsFile, install, false, gone)).note;
    await stripSessionTeamGuard(settingsFile);
    return undefined;
  }
  const target = sessionTeamGuardPath(settingsFile);
  const text = await fs.readFile(target, 'utf8').catch(() => undefined);
  const script = text === undefined ? { teams: {}, former: false } : scriptOf(text);
  const refused = (what: string): string => `The leads' team limit was not written to ${settingsFile}: ${what}. Without it a headless run has no team limit.`;
  if (script === undefined) {
    if (user) await recordRefused(settingsFile, install, Object.keys(teams), undefined);
    return refused(`${target} was edited by hand`);
  }
  const carried = currentTeams(script);
  const parsed = await readSettingsFile(settingsFile);
  if (parsed === 'invalid') {
    if (user) await recordRefused(settingsFile, install, Object.keys(teams), carried);
    return refused('it is not valid JSON or cannot be read');
  }
  // The user settings file is shared by every install: the leads another install uses there stay.
  let map = teams;
  let note: string | undefined;
  let lacking: string | undefined;
  let settleOwners: (() => Promise<void>) | undefined;
  if (user) {
    const ownersFile = ownersPath(settingsFile);
    const owners = await readOwners(ownersFile);
    if (owners === 'unreadable') {
      map = { ...carried, ...teams };
      // With the script gone there is nothing to keep: say only what the new one holds.
      if (gone.length > 0 && text !== undefined) note = unreadableNote(settingsFile);
      if (text === undefined) lacking = `The leads' team limit in ${settingsFile} holds only the leads of this install: ${target} was missing and ${ownersFile} cannot be read. Every other install that uses the limit must run ${updateToRestore}.`;
    } else {
      const key = await installKey(install);
      const record = account(carried, owners, key, Object.keys(teams));
      // Until the script is written the record names the old leads beside the new, so a failed write leaves none without an owner.
      const held = [...new Set([...record.previous, ...Object.keys(teams)])].sort();
      await writeOwners(ownersFile, { ...record.next, installs: { ...record.next.installs, [key]: held } });
      settleOwners = () => writeOwners(ownersFile, record.next);
      map = { ...record.kept, ...teams };
      note = keptNote(settingsFile, [], record.next.unknown.filter(lead => Object.hasOwn(map, lead) && !Object.hasOwn(teams, lead) && (gone.includes(lead) || record.previous.includes(lead))));
      lacking = lackingNote(settingsFile, record.next, map);
    }
  }
  const wanted = content(map);
  if (text === undefined || normalize(text) !== wanted) {
    await writeStateFile(path.dirname(target), path.basename(target), wanted, CHECKED_BY_CALLER);
  }
  await settleOwners?.();
  const base = parsed === 'absent' ? { indent: 2, eol: '\n', trailingNewline: true, bom: false } : parsed;
  const settings = parsed === 'absent' ? {} as Extract<typeof parsed, object>['settings'] : parsed.settings;
  const pre: unknown[] = ((settings.hooks ??= {}).PreToolUse ??= []);
  const ours = ourEntries(pre, settingsFile);
  const notes = (...more: string[]): string | undefined => [...more, note, lacking].filter(Boolean).join(' ') || undefined;
  if (ours.some(entry => entry.form === 'edited')) return notes(refused('its entry for the team guard was edited by hand'));
  let changed = upgradeMatchers(pre, ours);
  if (ours.length === 0) {
    pre.push({ matcher: TEAM_GUARD_MATCHER, hooks: [sessionTeamGuardHandler(settingsFile)] });
    changed = true;
  }
  if (changed) await writeSettingsFile(settingsFile, base, settings);
  return notes();
}

/** The way out: the team limit and then the session guard itself, so that a settings file agents-universe created can still be deleted. */
export async function removeSessionGuards(file: string, install: string, options: Parameters<typeof removeOwnedSessionGuard>[1]): Promise<Awaited<ReturnType<typeof removeOwnedSessionGuard>> & { teamNote?: string }> {
  // A team limit that cannot be changed must not keep the session guard in place: that one may be what blocks the person.
  const note = await removeSessionTeamGuard(file, install).then(result => result.note, (error: unknown) =>
    `The part of this install in the leads' team limit of ${file} was not taken out completely (${error instanceof Error ? error.message : String(error)}), so its record may still name this install. ${byHand(file, bothFiles(file))}`);
  return { ...await removeOwnedSessionGuard(file, options), teamNote: note };
}
