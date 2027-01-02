import path from 'node:path';
import { spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import { describe, expect, it, vi } from 'vitest';
import { isolateHome } from './helpers/isolated-home.js';
import { addCodex, useProject } from './helpers/codex-project.js';
import { CODEX_HOOKS_FILE } from './helpers/codex-guarded.js';
import { answerOf, shell as bash } from './helpers/codex-guard.js';
import { runLine, shells } from './helpers/shells.js';

/** ADR 0156 — the command line of `.codex/hooks.json`, as `add` wrote it, run where a Codex session can stand. */

isolateHome();
const project = useProject();

const git = (cwd: string, ...args: string[]): void => {
  const done = spawnSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], { cwd, encoding: 'utf8' });
  expect(done.status, done.stderr).toBe(0);
};

/** Installs with the guard for every session into a folder with a space, which has a linked worktree. */
async function installed(): Promise<{ line: string; places: Array<[string, string]> }> {
  const main = path.join(path.dirname(project.dir), 'my project');
  await fs.ensureDir(main);
  git(main, 'init', '-q');
  git(main, 'commit', '-q', '--allow-empty', '-m', 'first');
  const linked = path.join(path.dirname(project.dir), 'side tree');
  git(main, 'worktree', 'add', '-q', '-b', 'side', linked);
  vi.mocked(process.cwd).mockReturnValue(main);
  await addCodex({ sessionGuard: 'project' });
  const hooks = await fs.readJson(path.join(main, CODEX_HOOKS_FILE));
  const places: Array<[string, string]> = [['a subfolder of the project', path.join(main, 'sub dir')], ['a subfolder of the worktree', path.join(linked, 'sub dir', 'deep')]];
  for (const [, dir] of places) await fs.ensureDir(dir);
  return { line: hooks.hooks.PreToolUse[0].hooks[0].command, places };
}

describe('the installed command line', () => {
  for (const [name, shell] of shells) {
    it.skipIf(!shell)(`refuses and passes, in ${name}`, async () => {
      const { line, places } = await installed();
      for (const [where, cwd] of places) {
        const refused = await runLine(shell!, line, cwd, JSON.stringify(bash('git push --force')));
        expect(answerOf(refused.stdout, refused.stderr, refused.status ?? -1), where).toMatchObject({ decision: 'deny', stderr: '' });
        const passed = await runLine(shell!, line, cwd, JSON.stringify(bash('git status')));
        expect({ where, ...passed }).toEqual({ where, status: 0, stdout: '', stderr: '' });
      }
    }, 120_000);
  }
});
