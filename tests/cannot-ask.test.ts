import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

/** A command that asks before it writes in a terminal writes nothing where it cannot ask, unless -y is given. */

const cliPath = path.resolve(process.cwd(), 'dist/cli.js');
let root: string;
let workspace: string;
let home: string;

function agents(args: string[], extra: Record<string, string> = {}): { status: number | null; all: string } {
  const res = spawnSync(process.execPath, [cliPath, ...args], {
    cwd: workspace,
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata'), FORCE_COLOR: '0', NO_COLOR: '1', ...extra },
  });
  return { status: res.status, all: (res.stdout + res.stderr).replace(/\x1B\[[0-9;?]*[a-zA-Z]/g, '') };
}

const lead = (): string => path.join(workspace, '.claude/agents/orchestrator-engineering.md');
const lineWith = (all: string, text: string): string => all.split('\n').find(line => line.includes(text)) ?? '';

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'cannot-ask-'));
  workspace = path.join(root, 'ws');
  home = path.join(root, 'home');
  await fs.ensureDir(workspace);
  await fs.ensureDir(home);
});

afterEach(async () => {
  await fs.remove(root);
});

describe('add where nobody can be asked', () => {
  it.each([[{}], [{ CI: '1' }]])('writes nothing and names the command with -y %j', async env => {
    const res = agents(['add', 'software-engineering', '--copy'], env);
    expect(res.status, res.all).toBe(1);
    expect(lineWith(res.all, 'Error: nothing was changed')).toContain('add software-engineering --copy -y');
    expect(await fs.readdir(workspace)).toEqual([]);
  });

  it('still says first that a name is unknown', () => {
    const res = agents(['add', 'no-such-bundle']);
    expect(res.status, res.all).toBe(1);
    expect(res.all).not.toContain('-y');
  });

  it('allows --dry-run', () => {
    const res = agents(['add', 'software-engineering', '--dry-run']);
    expect(res.status, res.all).toBe(0);
    expect(res.all).toContain('[DRY RUN]');
  });
});

describe('remove where nobody can be asked', () => {
  it('deletes nothing and names the command with -y', async () => {
    expect(agents(['add', 'software-engineering', '-y']).status).toBe(0);
    const res = agents(['remove', 'software-engineering']);
    expect(res.status, res.all).toBe(1);
    expect(lineWith(res.all, 'Error: nothing was changed')).toContain('remove software-engineering -y');
    expect(await fs.pathExists(lead())).toBe(true);
    expect(agents(['remove', 'software-engineering', '--dry-run']).status).toBe(0);
  });

  it('refuses a name that is not installed in its own words', () => {
    const res = agents(['remove', 'software-engineering']);
    expect(res.status, res.all).toBe(1);
    expect(res.all).not.toContain('remove software-engineering -y');
  });
});

describe('update where nobody can be asked', () => {
  beforeEach(() => {
    expect(agents(['add', 'software-engineering', '-y']).status).toBe(0);
  });

  it('runs a named update that would not replace an edit', () => {
    const res = agents(['update', 'software-engineering']);
    expect(res.status, res.all).toBe(0);
  });

  it('replaces no edited file without -y', async () => {
    await fs.appendFile(lead(), 'my own line\n');
    const res = agents(['update', 'software-engineering']);
    expect(res.status, res.all).toBe(1);
    expect(lineWith(res.all, 'Error: nothing was changed')).toContain('update software-engineering -y');
    expect(await fs.readFile(lead(), 'utf8')).toContain('my own line');
    expect(agents(['update', 'software-engineering', '-y']).status).toBe(0);
    expect(await fs.readFile(lead(), 'utf8')).not.toContain('my own line');
  });

  it('without a name it would ask what to update, so it needs -y or --all', () => {
    const res = agents(['update']);
    expect(res.status, res.all).toBe(1);
    expect(lineWith(res.all, 'Error: nothing was changed')).toContain('update -y');
    expect(agents(['update', '--all']).status).toBe(0);
  });
});
