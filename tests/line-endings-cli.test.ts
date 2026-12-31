import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import crypto from 'node:crypto';
import { hasHash, sameText } from '../src/core/backup.js';

/** A Git checkout on Windows changes line endings. That alone is no edit: nothing is reported, saved or refused. */

const cli = path.resolve('dist/cli.js');
let root: string;
let workspace: string;
let home: string;

function agents(...args: string[]): { status: number | null; all: string } {
  const res = spawnSync(process.execPath, [cli, ...args], {
    cwd: workspace,
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata'), FORCE_COLOR: '0', NO_COLOR: '1' },
  });
  return { status: res.status, all: `${res.stdout}${res.stderr}`.replace(/\x1B\[[0-9;?]*[a-zA-Z]/g, '').replace(/[\s│|]+/g, ' ') };
}

/** Every file of the install but the record of it, with CRLF line endings. */
async function toCrlf(dir: string): Promise<void> {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await toCrlf(full);
    else if (entry.isFile() && entry.name !== 'agents-universe.json') {
      await fs.writeFile(full, (await fs.readFile(full, 'utf8')).replace(/\r?\n/g, '\r\n'));
    }
  }
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'line-endings-'));
  workspace = path.join(root, 'ws');
  home = path.join(root, 'home');
  await fs.ensureDir(workspace);
  await fs.ensureDir(home);
});

afterEach(async () => {
  await fs.remove(root);
});

describe.each([
  ['for Claude Code alone', [] as string[]],
  ['with the .agents/ library', ['--canonical-store', '--copy']],
  ['with translated copies', ['--no-native']],
])('line endings changed in an install %s', (_name, flags) => {
  const backups = (): string => path.join(workspace, '.agents-universe-backup');

  beforeEach(async () => {
    const added = agents('add', 'software-engineering', '-y', '--session-guard', ...flags);
    expect(added.status, added.all).toBe(0);
    await toCrlf(workspace);
  });

  it('doctor calls no file changed', () => {
    const res = agents('doctor', '--no-repair');
    expect(res.status, res.all).toBe(0);
    expect(res.all).not.toMatch(/changed after installation|edited by hand|older than this release|Content drift|user-modified/i);
    expect(res.all).not.toMatch(/\d+ of \d+ unchanged.*\d+ installed file/);
  });

  it('update writes without saving or skipping anything', async () => {
    const res = agents('update', '--all');
    expect(res.status, res.all).toBe(0);
    expect(res.all).not.toMatch(/Skipped|modifications|edited/i);
    expect(await fs.pathExists(backups())).toBe(false);
  });

  it('remove takes everything without refusing or saving', async () => {
    const res = agents('remove', 'software-engineering', '-y');
    expect(res.status, res.all).toBe(0);
    expect(await fs.pathExists(backups())).toBe(false);
    expect(await fs.pathExists(path.join(workspace, '.claude/agents'))).toBe(false);
  });
});

describe('the comparison itself', () => {
  const bytes = (text: string): Buffer => Buffer.from(text, 'latin1');
  const hashOf = (text: string): string => `sha256:${crypto.createHash('sha256').update(bytes(text)).digest('hex')}`;

  it('takes CRLF for LF, and nothing else for it', () => {
    expect(hasHash(bytes('a\r\nb\r\n'), hashOf('a\nb\n'))).toBe(true);
    expect(hasHash(bytes('a\rb\n'), hashOf('a\nb\n'))).toBe(false);
    expect(hasHash(bytes('a\rb\n'), hashOf('ab\n'))).toBe(false);
  });

  it('compares a binary file byte by byte', () => {
    expect(hasHash(bytes('\0a\r\n'), hashOf('\0a\n'))).toBe(false);
    expect(sameText(bytes('\0a\r\n'), bytes('\0a\n'))).toBe(false);
    expect(hasHash(bytes('\0a\r\n'), hashOf('\0a\r\n'))).toBe(true);
  });
});
