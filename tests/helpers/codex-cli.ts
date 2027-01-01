import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach } from 'vitest';

const builtCli = path.resolve('dist/cli.js');

export interface Run { status: number | null; all: string }

/** The built program in a fresh project, with a home folder of its own. Screens are read as one line of words. */
export function useCli(): { dir: string; home: string; agents: (...args: string[]) => Run } {
  const box = {
    dir: '',
    home: '',
    agents: (...args: string[]): Run => {
      const res = spawnSync(process.execPath, [builtCli, ...args], {
        cwd: box.dir,
        encoding: 'utf8',
        timeout: 120_000,
        // The only program on this computer is a stand-in for Claude Code: no test may reach a real one.
        env: {
          ...process.env,
          ...Object.fromEntries(Object.keys(process.env).filter(key => key.toUpperCase() === 'PATH').map(key => [key, path.join(box.home, 'bin')])),
          PATH: path.join(box.home, 'bin'), CLAUDE_BIN_PATH: '', AGY_BIN_PATH: '',
          HOME: box.home, USERPROFILE: box.home, APPDATA: path.join(box.home, 'appdata'), CI: 'true', FORCE_COLOR: '0', NO_COLOR: '1',
        },
      });
      const all = `${res.stdout}${res.stderr}`.replace(/\x1B\[[0-9;?]*[a-zA-Z]/g, '').replace(/[\s│|]+/g, ' ');
      return { status: res.status, all };
    },
  };
  let temp = '';
  beforeEach(async () => {
    temp = await fs.mkdtemp(path.join(os.tmpdir(), 'au-codex-cli-'));
    box.dir = path.join(temp, 'project');
    box.home = path.join(temp, 'home');
    await fs.ensureDir(box.dir);
    const bin = path.join(box.home, 'bin');
    for (const name of ['claude', 'claude.cmd']) await fs.outputFile(path.join(bin, name), '', { mode: 0o755 });
    await fs.outputFile(path.join(bin, 'node_modules/@anthropic-ai/claude-code/cli.js'), "console.log('2.1.358 (Claude Code)');\n");
  });
  afterEach(async () => { await fs.remove(temp); });
  return box;
}

export const ADD_CODEX = ['add', 'software-engineering', '-t', 'codex', '--allow-tba-hosts', '-y'];
export const ADD_CLAUDE = ['add', 'software-engineering', '-t', 'claude', '-y'];
export const ADD_ANTIGRAVITY = ['add', 'software-engineering', '-t', 'agents', '--allow-tba-hosts', '-y'];
export const ROLE = '.codex/agents/code-reviewer.toml';
export const LEAD_FILE = '.agents/skills/software-engineering-lead/SKILL.md';
export const CODEX_RECORD = '.codex/.agents-universe/agents-universe.json';
