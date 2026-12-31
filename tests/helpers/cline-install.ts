/**
 * Installs that hold Cline copies. The CLI and the engines no longer make one, so the fixtures under `tests/fixtures/cline-install/` were
 * written by the last version that did (`software-engineering`, copy method, implicit `.agents/` store), cut down to two agents, the
 * Skills `handoff`, `workflow-build` and `workflow-implement`, and the rules.
 *
 * - `only`: Cline with its native package. `workflow-implement` is a native Cline workflow, so it is not in `.agents/skills/`.
 * - `translated`: Cline without a native package.
 * - `mixed`: Claude Code and Cline, both native.
 */
import path from 'node:path';
import fs from 'fs-extra';
import { emptyInstall, type Install } from './former-name.js';

export type ClineKind = 'only' | 'translated' | 'mixed';
export const CLINE_BUNDLE = 'software-engineering';

/** Writes one fixture into `base`, a workspace folder or, for a global install, a made-up home folder. */
export async function recordCline(base: string, kind: ClineKind, options: { global?: boolean } = {}): Promise<void> {
  await fs.copy(path.resolve('tests/fixtures/cline-install', kind, 'ws'), base);
  if (!options.global) return;
  const lockFile = path.join(base, '.agents', 'agents-universe.json');
  await fs.writeJson(lockFile, { ...await fs.readJson(lockFile), scope: 'global' }, { spaces: 2 });
}

/** A copy of one fixture under `root`. A global one lives in the made-up home folder. */
export async function clineInstall(root: string, kind: ClineKind, options: { global?: boolean } = {}): Promise<Install> {
  const install = await emptyInstall(root, options.global ? 'global' : 'cline');
  await recordCline(install.base, kind, options);
  return install;
}
