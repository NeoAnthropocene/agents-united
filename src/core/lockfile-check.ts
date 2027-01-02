/**
 * A lockfile is a file of the project, so anyone who can write the project can write one. Every command that changes files checks what
 * the lockfile names before it uses it: a path stays inside the folder it is read from, a file of the user's that we merge into is the one
 * we would write, and a name is only a name.
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { ANTIGRAVITY_HOOKS_FILE } from './antigravity-hooks.js';
import { ANTIGRAVITY_MCP_FILE } from './antigravity-mcp.js';
import { runsGuardScript } from './codex-guard-command.js';
import { CODEX_GUARD_FILE } from './codex-guard-entry.js';
import { currentSpelling } from './former-name.js';
import { CODEX_STATE_DIR, LOCKFILE, codexStateDir, lockfilePathIn, workspaceRootOf } from './state-dir.js';
import { SESSION_GUARD_FILES, isForeignGuardFile } from './session-guard.js';

/** Where the permission preset is written, and nowhere else (Plan 024 S4). */
const PERMISSION_PRESET_FILE = '.claude/settings.local.json';

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * ADR 0156: is this what a Codex record holds? Valid JSON alone is none: `{}` and `[]` say nothing about an install, and the record of
 * another install, which a link can put here, does not say that it is Codex's.
 */
export const isCodexRecord = (lock: unknown): boolean => {
  const { nativeLanes, installed } = (lock ?? {}) as { nativeLanes?: { codex?: unknown }; installed?: unknown };
  return nativeLanes?.codex === true && isRecord(installed) && ['bundles', 'agents', 'skills'].every(field => Array.isArray(installed[field]));
};

export const UNREADABLE_CODEX = `The Codex record ${CODEX_STATE_DIR}/${LOCKFILE} cannot be read, so run: agents doctor`;

/** A Codex record is there and cannot be used. */
export async function codexRecordBroken(root: string): Promise<boolean> {
  const file = lockfilePathIn(codexStateDir(root));
  return await fs.pathExists(file) && !isCodexRecord(await fs.readJson(file).catch(() => null));
}

export async function assertCodexRecordUsable(root: string): Promise<void> {
  if (await codexRecordBroken(root)) throw new Error(`Nothing was changed. ${UNREADABLE_CODEX}`);
}

/**
 * A relative path with no step that leaves the folder it is read from. Backslashes separate too: Windows reads them so, and earlier
 * releases recorded a few keys with them there.
 */
export const isInside = (value: unknown): value is string =>
  typeof value === 'string' && !/\0|^[A-Za-z]:/.test(value) && value.split(/[\\/]/).every(part => part !== '' && !/^\.{1,2}[ .]*$/.test(part));

/** ADR 0156: a path that the Codex record may name: a role, a file of a shared Skill, or the guard script. */
export const isCodexProjectionPath = (rel: string): boolean =>
  isInside(rel) && (rel.startsWith('.codex/agents/') || rel.startsWith('.agents/skills/') || rel === CODEX_GUARD_FILE);

/**
 * The guard part of a Codex record. The group says which entry of the user's hooks.json a removal takes out, so a command of it
 * has to run our script: a record cannot point at a hook of the user's.
 */
export function isCodexGuardRecord(value: unknown): boolean {
  if (!isRecord(value) || typeof value.everySession !== 'boolean') return false;
  const { hooks, group } = value;
  if (!isRecord(hooks) || typeof hooks.piece !== 'string' || !Array.isArray(hooks.made)) return false;
  if (!hooks.made.every(entry => entry === 'file' || entry === 'hooks' || entry === 'PreToolUse')) return false;
  return isRecord(group) && Array.isArray(group.hooks)
    && group.hooks.some(hook => isRecord(hook) && typeof hook.command === 'string' && runsGuardScript(hook.command));
}

/** The current spelling of a recorded path: only the parts of it that carry our name. */
export const currentPath = (relPath: string): string =>
  relPath.split('/').map(part => (/^\.?agents-united([-.]|$)/.test(part) ? currentSpelling(part) : part)).join('/');

/** Is `to` the path `from` itself, with our name in it spelled anew at most? */
const spelledAnew = (from: string, to: string): boolean => {
  const before = from.split('/');
  const after = to.split('/');
  return before.length === after.length && after.every((part, index) => part === before[index] || part === currentPath(before[index]!));
};

/** Every entry of a lockfile that a command follows, checked for its shape and for where it leads. Throws, naming the entry. */
export async function assertLockfileUsable(lock: unknown, name: string, options: { replaceGuard?: boolean; stateDir?: string } = {}): Promise<void> {
  const refuse = (entry: string): never => {
    throw new Error(`${name} has an entry that cannot be used: ${entry}. Nothing was changed. Correct or remove that entry and run the command again.`);
  };
  const object = (value: unknown, entry: string): Record<string, unknown> => (isRecord(value) ? value : refuse(entry));
  const list = (value: unknown, entry: string): unknown[] => (Array.isArray(value) ? value : refuse(entry));
  const inside = (value: unknown, entry: string): string => (isInside(value) ? value : refuse(`${entry} "${String(value)}"`));
  const top = object(lock, 'the whole file');
  for (const field of ['files', 'projections']) {
    for (const [key, value] of Object.entries(top[field] === undefined ? {} : object(top[field], field))) {
      inside(key, field);
      const record = object(value, `${field} "${key}"`);
      if (record.canonical !== undefined) inside(record.canonical, 'canonical');
      if (record.projectedTo === undefined) continue;
      for (const entry of list(record.projectedTo, `projectedTo of "${key}"`)) inside(entry, 'projectedTo');
    }
  }
  if (top.codexGuard !== undefined && !isCodexGuardRecord(top.codexGuard)) refuse('codexGuard');
  // The installed names are resolved against the registry and become file names, so none of them may be a path.
  for (const [field, names] of Object.entries(top.installed === undefined ? {} : object(top.installed, 'installed'))) {
    for (const value of list(names, `installed.${field}`)) {
      if (!isInside(value) || /[\\/]/.test(value)) refuse(`installed.${field} "${String(value)}"`);
    }
  }
  if (top.sessionGuard !== undefined) {
    const guard = object(top.sessionGuard, 'sessionGuard');
    if (!guard.off) {
      // The two files of a workspace, or the user's own settings file by its absolute path; nothing else is ever recorded.
      const file = typeof guard.file === 'string' ? guard.file : refuse('sessionGuard.file');
      const ofWorkspace = file === SESSION_GUARD_FILES.project || file === SESSION_GUARD_FILES.local;
      if (!ofWorkspace && !path.isAbsolute(file)) refuse(`sessionGuard.file "${file}"`);
      if (!ofWorkspace && !options.replaceGuard && await isForeignGuardFile(file)) {
        // The command that is named must reach this install: the one in the home folder is addressed with --global.
        const global = options.stateDir !== undefined && path.relative(os.homedir(), workspaceRootOf(options.stateDir)) === '';
        const wayOut = global
          ? '`agents update --all --global --session-guard user` (or --no-session-guard)'
          : '`agents update --all --session-guard project` (or local, user, or --no-session-guard)';
        throw new Error(`${name} has an entry that cannot be used: sessionGuard.file "${file}", which is not this account's settings file. Nothing was changed. Run ${wayOut} to replace the record; that file is not touched.`);
      }
    }
  }
  // These files of the user's are merged into and may be deleted: each has one place.
  const fixed = (field: string, place: string): void => {
    const { file } = object(top[field], field);
    if (file !== place) refuse(`${field}.file "${String(file)}"`);
  };
  if (top.antigravityHooks !== undefined) fixed('antigravityHooks', ANTIGRAVITY_HOOKS_FILE);
  if (top.antigravityMcp !== undefined) fixed('antigravityMcp', ANTIGRAVITY_MCP_FILE);
  if (top.permissionPreset !== undefined && !object(top.permissionPreset, 'permissionPreset').off) fixed('permissionPreset', PERMISSION_PRESET_FILE);
  if (top.carryOver === undefined) return;
  for (const move of list(object(top.carryOver, 'carryOver').moves, 'carryOver.moves')) {
    const { from, to, was, is, link } = object(move, 'carryOver.moves');
    const source = inside(from, 'carryOver.moves from');
    const target = inside(to, 'carryOver.moves to');
    if (typeof was !== 'string' || typeof is !== 'string' || (link !== undefined && link !== true)) refuse(`carryOver.moves of "${source}"`);
    if (!spelledAnew(source, target)) refuse(`carryOver.moves from "${source}" to "${target}"`);
  }
}
