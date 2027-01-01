/**
 * Plan 023 Workstream B (ADR 0022, owner decisions D3–D4) — the STATE DIR abstraction.
 *
 * The whole install state machine (installer, doctor, updater, uninstaller, inventory, launchers)
 * is keyed on one directory holding the lockfile
 * `agents-universe.json`, with lockfile `files` keys relative to that directory and `projections`
 * keys relative to the workspace root. Two shapes exist:
 *
 *   - store   (`<root>/.agents/`)                — the canonical store, as before;
 *   - sidecar (`<root>/.claude/.agents-universe/`) — a hidden folder that holds only the lockfile, for
 *     a store-less Claude-only install (ADR 0022, ADR 0153). Claude Code never loads from this path.
 *
 * Only state-dir DISCOVERY and WORKSPACE-ROOT derivation differ between them (B0 inventory:
 * every root derivation was `dirname(stateDir)`, which `workspaceRootOf` generalizes).
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import type { InstallScope } from './types.js';
import { FORMER_LOCKFILE, FORMER_SIDECAR_DIR, FORMER_TEAMS_FOLDER } from './former-name.js';

/** The store-less sidecar, relative to the workspace root (POSIX form). */
export const SIDECAR_DIR = '.claude/.agents-universe';
const STORE_DIR = '.agents';
export const LOCKFILE = 'agents-universe.json';

/**
 * The lockfile a state dir holds: the one under the current name, else one written under the former name (ADR 0132), else the place
 * a new one goes. A command that writes moves a former install first (`carry-over.ts`), so it only ever writes the current name.
 */
export function lockfilePathIn(stateDir: string): string {
  const current = path.join(stateDir, LOCKFILE);
  if (fs.existsSync(current)) return current;
  const former = path.join(stateDir, FORMER_LOCKFILE);
  return fs.existsSync(former) ? former : current;
}

export type StoreShape = 'store' | 'sidecar';

/** True when `stateDir` is a sidecar (`…/.claude/.agents-universe`). */
export function isSidecarDir(stateDir: string): boolean {
  const resolved = path.resolve(stateDir);
  const name = path.basename(resolved);
  return (name === '.agents-universe' || name === path.basename(FORMER_SIDECAR_DIR)) && path.basename(path.dirname(resolved)) === '.claude';
}

/** ADR 0156 — where the native Codex package keeps its record, relative to the project. Project installs only. */
export const CODEX_STATE_DIR = '.codex/.agents-universe';
export const codexStateDir = (root: string): string => path.join(root, ...CODEX_STATE_DIR.split('/'));

/** True when `stateDir` holds the Codex record (`…/.codex/.agents-universe`). */
export function isCodexStateDir(stateDir: string): boolean {
  const resolved = path.resolve(stateDir);
  return path.basename(resolved) === '.agents-universe' && path.basename(path.dirname(resolved)) === '.codex';
}

/** The workspace (or, for global installs, home) root that projections are relative to. */
export function workspaceRootOf(stateDir: string): string {
  const resolved = path.resolve(stateDir);
  return isSidecarDir(resolved) || isCodexStateDir(resolved) ? path.dirname(path.dirname(resolved)) : path.dirname(resolved);
}

/** The state dir of a given shape under a root. */
export function stateDirFor(root: string, shape: StoreShape): string {
  return shape === 'sidecar' ? path.join(root, ...SIDECAR_DIR.split('/')) : path.join(root, STORE_DIR);
}

/**
 * Discover the state dir. Order: explicit override → an existing store (`.agents/` lockfile) → an
 * existing sidecar lockfile → the default for `preferShape` (store unless a caller asks for the
 * sidecar shape). An existing store always wins, so a workspace that has both (a half-finished
 * upgrade move) resolves to the store and the next install completes the move. An install under the current name wins over one
 * under the former name.
 */
export function resolveStateDir(
  scope: InstallScope = 'project',
  overrideDir?: string,
  opts: { cwd?: string; home?: string; preferShape?: StoreShape } = {},
): string {
  if (overrideDir) return path.resolve(overrideDir);
  const root = scope === 'global' ? opts.home ?? os.homedir() : opts.cwd ?? process.cwd();
  const store = stateDirFor(root, 'store');
  if (fs.existsSync(path.join(store, LOCKFILE))) return store;
  const sidecar = stateDirFor(root, 'sidecar');
  if (fs.existsSync(path.join(sidecar, LOCKFILE))) return sidecar;
  if (fs.existsSync(path.join(store, FORMER_LOCKFILE))) return store;
  const formerSidecar = path.join(root, ...FORMER_SIDECAR_DIR.split('/'));
  if (fs.existsSync(path.join(formerSidecar, FORMER_LOCKFILE))) return formerSidecar;
  return opts.preferShape === 'sidecar' ? sidecar : store;
}

/** The team manifest of a Bundle's package, relative to the workspace: the one under the current folder name, else under the former. */
export function teamManifestRel(workspace: string, bundle: string): string {
  const inPackage = (folder: string): string => `.agents/plugins/${bundle}/${folder}/${bundle}.yaml`;
  const current = inPackage('agents-universe/teams');
  const former = inPackage(FORMER_TEAMS_FOLDER);
  return !fs.existsSync(path.join(workspace, current)) && fs.existsSync(path.join(workspace, former)) ? former : current;
}

/** A lockfile under the former name that the install of `stateDir` leaves unused (ADR 0132), if the workspace has one. */
export function unusedFormerLockfile(stateDir: string): string | undefined {
  const root = workspaceRootOf(stateDir);
  if (lockfilePathIn(stateDir).endsWith(FORMER_LOCKFILE)) return undefined;
  return [path.join(root, STORE_DIR), path.join(root, ...FORMER_SIDECAR_DIR.split('/'))].map(dir => path.join(dir, FORMER_LOCKFILE)).find(file => fs.existsSync(file));
}
