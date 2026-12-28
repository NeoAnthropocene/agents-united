/**
 * ADR 0112 — the leads' team limit at settings level, installed only together with the session guard (`--session-guard`). A role file's
 * hooks do not run in a headless run and settings hooks do, so one handler on `Agent` holds a map of lead name to types and picks the
 * lead by the hook input field `agent_type`; every other call passes. The script is a file beside the settings file, like the session
 * guard's, and the same ownership rule holds: ours is exactly the text this module renders for the map it carries; a file or entry that
 * was edited by hand is left and reported. The former script and matcher (ADR 0136) are ours too: a sync replaces them.
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import type { FailClosedHandler } from './guard.js';
import { inspectNativeAgent } from './native-guard.js';
import { readSettingsFile, removeOwnedSessionGuard, variantOfFile, writeSettingsFile } from './session-guard.js';
import { formerSessionTeamGuardScript, FORMER_TEAM_GUARD_MATCHER, leadWorkflows, sessionTeamGuardScript, TEAM_GUARD_MATCHER, type LeadTeams } from './team-guard.js';
import type { LockfileManifest } from './types.js';

export const SESSION_TEAM_GUARD_NAME = 'agents-universe-session-team-guard.js';

export type SessionTeamGuardState = 'wired' | 'missing' | 'outdated' | 'modified' | 'skipped-invalid';

export function sessionTeamGuardPath(settingsFile: string): string {
  return path.join(path.dirname(settingsFile), 'hooks', SESSION_TEAM_GUARD_NAME);
}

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

/** Take our entry and our script out again. An entry or script edited by hand stays, and so does a script the other settings file runs. */
export async function removeSessionTeamGuard(settingsFile: string): Promise<{ left: boolean }> {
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

/**
 * Write the team limit for `teams` into a settings file, or take it out when no lead is installed. Returns a warning when something was
 * edited by hand or cannot be read, so the limit could not be written.
 */
export async function syncSessionTeamGuard(settingsFile: string, teams: LeadTeams): Promise<string | undefined> {
  if (Object.keys(teams).length === 0) {
    await removeSessionTeamGuard(settingsFile);
    return undefined;
  }
  const target = sessionTeamGuardPath(settingsFile);
  const text = await fs.readFile(target, 'utf8').catch(() => undefined);
  const script = text === undefined ? { teams: {}, former: false } : scriptOf(text);
  const refused = (what: string): string => `The leads' team limit was not written to ${settingsFile}: ${what}. Without it a headless run has no team limit.`;
  if (script === undefined) return refused(`${target} was edited by hand`);
  // A former map holds no tokens: each lead another install wrote gets its list, so that its saved workflows keep working until that install is updated.
  const carried: LeadTeams = script.former ? Object.fromEntries(Object.entries(script.teams).map(([lead, types]) => [lead, [...types, ...leadWorkflows(lead)]])) : script.teams;
  const parsed = await readSettingsFile(settingsFile);
  if (parsed === 'invalid') return refused('it is not valid JSON or cannot be read');
  // The user settings file is shared by every install: the leads another install wrote there stay.
  const wanted = content(variantOfFile(settingsFile) === 'user' ? { ...carried, ...teams } : teams);
  if (text === undefined || normalize(text) !== wanted) {
    await fs.ensureDir(path.dirname(target));
    await fs.writeFile(target, wanted, 'utf8');
  }
  const base = parsed === 'absent' ? { indent: 2, eol: '\n', trailingNewline: true, bom: false } : parsed;
  const settings = parsed === 'absent' ? {} as Extract<typeof parsed, object>['settings'] : parsed.settings;
  const pre: unknown[] = ((settings.hooks ??= {}).PreToolUse ??= []);
  const ours = pre.flatMap(group => hooksOf(group).filter(namesScript).map(handler => ({ group, handler, form: formOf(group, handler, settingsFile) })));
  if (ours.some(entry => entry.form === 'edited')) return refused('its entry for the team guard was edited by hand');
  let changed = false;
  for (const { group, handler, form } of ours) {
    if (form !== 'former') continue;
    const own = group as { matcher: string; hooks: unknown[] };
    // A hook of the user in the same group keeps the matcher it was given; only ours moves.
    if (own.hooks.every(namesScript)) own.matcher = TEAM_GUARD_MATCHER;
    else {
      own.hooks = own.hooks.filter(other => other !== handler);
      pre.push({ matcher: TEAM_GUARD_MATCHER, hooks: [handler] });
    }
    changed = true;
  }
  if (ours.length === 0) {
    pre.push({ matcher: TEAM_GUARD_MATCHER, hooks: [sessionTeamGuardHandler(settingsFile)] });
    changed = true;
  }
  if (changed) await writeSettingsFile(settingsFile, base, settings);
  return undefined;
}

/** The way out: the team limit and then the session guard itself, so that a settings file agents-universe created can still be deleted. */
export async function removeSessionGuards(file: string, options: Parameters<typeof removeOwnedSessionGuard>[1]): ReturnType<typeof removeOwnedSessionGuard> {
  await removeSessionTeamGuard(file);
  return removeOwnedSessionGuard(file, options);
}
