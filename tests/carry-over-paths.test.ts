/**
 * A lockfile is a file of the project, so anyone who can write the project can write one (ADR 0132). Every path the carry-over takes from
 * one has to stay inside the workspace; a lockfile that names anything else is refused before anything is changed.
 */
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { carryOver } from '../src/core/carry-over.js';
import { cli, emptyInstall, type Install } from './helpers/former-name.js';

const ROOT = path.join(os.tmpdir(), `agents-universe-carry-over-paths-${process.pid}`);
/** Content that carries the former name, so that a move would have something to rewrite. */
const THEIRS = 'mine: agents-united\n';

const sha = (text: string): string => `sha256:${crypto.createHash('sha256').update(text).digest('hex')}`;
const lockfile = (extra: Record<string, unknown>): Record<string, unknown> => ({
  $schema: 'x', version: 1, scope: 'project', installed: { bundles: ['universal-orchestration'], agents: [], skills: [], workflows: [] }, files: {}, fanout: [], ...extra,
});

/** Every file and link below the test folder; a link is noted with its target and not followed. */
async function snapshot(folder: string = ROOT): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      const name = path.relative(folder, file).split(path.sep).join('/');
      if (entry.isSymbolicLink()) out[name] = '-> link';
      else if (entry.isDirectory()) await walk(file);
      else out[name] = await fs.readFile(file, 'utf8');
    }
  };
  await walk(folder);
  return out;
}

let install: Install;
let victim: string;
const inWs = (rel: string): string => path.join(install.ws, ...rel.split('/'));
const put = async (rel: string, text: string): Promise<void> => fs.outputFile(inWs(rel), text);
const writeNew = async (extra: Record<string, unknown>): Promise<void> => put('.agents/agents-universe.json', JSON.stringify(lockfile(extra)));
const writeFormer = async (extra: Record<string, unknown>): Promise<void> => put('.agents/agents-united.json', JSON.stringify(lockfile(extra)));
const run = async (): Promise<boolean> => carryOver(inWs('.agents'));

beforeEach(async () => {
  await fs.remove(ROOT);
  install = await emptyInstall(ROOT, 'agy');
  victim = path.join(install.home, 'victim.txt');
  await fs.writeFile(victim, THEIRS);
  await put('payload', 'EVIL agents-united');
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(ROOT);
});

async function refused(named: string | RegExp): Promise<void> {
  const before = await snapshot();
  await expect(run()).rejects.toThrow(named);
  expect(await snapshot()).toEqual(before);
}

const move = (from: string, to: string): Record<string, unknown> => ({ from, to, was: sha('EVIL agents-united'), is: sha('EVIL agents-universe') });

describe('a move list that reaches outside', () => {
  it('is refused by remove, which leaves the file outside the project alone', async () => {
    await writeNew({ carryOver: { moves: [move('payload', '../home/victim.txt')] } });
    const before = await snapshot();

    const removal = cli(install, ['remove', 'universal-orchestration', '-y']);

    expect(removal.status).not.toBe(0);
    expect(removal.text).toContain('../home/victim.txt');
    expect(await snapshot()).toEqual(before);
  });

  it.each([
    ['climbs out', 'payload', '../home/victim.txt'],
    ['climbs out from further in', 'payload', 'a/../../home/victim.txt'],
    ['is absolute', 'payload', '/home/victim.txt'],
    ['names a drive', 'payload', 'C:victim.txt'],
    ['uses backslashes', 'payload', '..\\home\\victim.txt'],
    ['hides the dots behind a space', 'payload', '.. /home/victim.txt'],
    ['starts outside', '../home/victim.txt', '../home/victim.txt'],
    ['is not the same path spelled anew', 'payload', 'other-file'],
    ['renames into something else', 'agents-united/payload', 'agents-universe/other-file'],
  ])('one that %s is refused', async (_case, from, to) => {
    await writeNew({ carryOver: { moves: [move(from, to)] } });
    await refused(from === 'payload' ? to : from);
  });

  it.each([
    ['is not an object', true],
    ['has no list', { moves: 'payload' }],
    ['holds nothing in a place', { moves: [null] }],
    ['holds a number for a path', { moves: [{ from: 1, to: 'x', was: '', is: '' }] }],
    ['lacks a hash', { moves: [{ from: 'payload', to: 'payload' }] }],
  ])('a damaged one that %s is reported, not crashed on', async (_case, carried) => {
    await writeNew({ carryOver: carried });
    await refused(/carryOver.*Nothing was changed/s);
  });
});

describe('a former lockfile that reaches outside', () => {
  const record = { hash: sha(THEIRS), method: 'copy' };

  it.each<[string, Record<string, unknown>, string]>([
    ['a file key', { files: { '../../home/victim.txt': record } }, '../../home/victim.txt'],
    ['a projection key', { projections: { '../home/victim.txt': record } }, '../home/victim.txt'],
    ['a projectedTo entry', { files: { 'agents/x.md': { ...record, projectedTo: ['../home/victim.txt'] } } }, '../home/victim.txt'],
    ['a backslash key that climbs out', { files: { 'agents\\..\\..\\home\\victim.txt': record } }, 'victim.txt'],
    ['a network path', { files: { '\\\\host\\share\\victim.txt': record } }, 'victim.txt'],
    ['a canonical entry', { projections: { '.claude/agents/x.md': { ...record, canonical: '../../home/victim.txt' } } }, '../../home/victim.txt'],
    ['a session guard file that climbs out', { sessionGuard: { file: '../home/.claude/settings.json' } }, '../home/.claude/settings.json'],
    ['a session guard file that is no settings file', { sessionGuard: { file: 'payload' } }, 'payload'],
    ['an Antigravity hooks file that climbs out', { antigravityHooks: { file: '../home/hooks.json' } }, '../home/hooks.json'],
  ])('through %s is refused', async (_case, extra, named) => {
    await writeFormer(extra);
    await refused(named);
  });

  it('through a session guard file elsewhere on the computer is refused', async () => {
    const elsewhere = path.join(install.root, 'elsewhere', '.claude', 'settings.json');
    await fs.outputFile(elsewhere, '{}');
    await writeFormer({ sessionGuard: { file: elsewhere } });
    await refused('settings.json');
  });

  it('accepts the settings file of the user as a session guard file', async () => {
    vi.spyOn(os, 'homedir').mockReturnValue(install.home);
    await writeFormer({ sessionGuard: { file: path.join(install.home, '.claude', 'settings.json') } });
    await expect(run()).resolves.toBe(true);
  });

  // Releases before the rename wrote such a key on Windows for an asset with no store copy (`-t agents,codex --native`).
  it('accepts a key that a Windows install recorded with backslashes', async () => {
    await writeFormer({ files: { 'agents\\x.md': { hash: '', projectedTo: ['AGENTS.md'] } } });
    await expect(run()).resolves.toBe(true);
    await expect(fs.pathExists(inWs('.agents/agents-universe.json'))).resolves.toBe(true);
  });

  it.each<[string, Record<string, unknown>]>([
    ['files is a list', { files: ['payload'] }],
    ['a record is nothing', { files: { 'agents/x.md': null } }],
    ['projectedTo is a word', { files: { 'agents/x.md': { projectedTo: 'payload' } } }],
    ['the session guard names no file', { sessionGuard: {} }],
    ['the Antigravity hook names no file', { antigravityHooks: {} }],
  ])('that is damaged (%s) is reported, not crashed on', async (_case, extra) => {
    await writeFormer(extra);
    await refused(/Nothing was changed/);
  });
});

describe('a link the installer would not make', () => {
  const sidecar = '.claude/.agents-united';
  const record = { hash: sha(THEIRS), method: 'copy' };

  it.each([false, true])('under the new name is refused (stopped move: %s)', async (stopped) => {
    const outside = path.join(install.root, 'outside');
    await fs.ensureDir(outside);
    await put(`${sidecar}/payload.md`, THEIRS);
    await fs.ensureDir(inWs('.claude'));
    await fs.symlink(outside, inWs('.claude/.agents-universe'), 'junction');
    const moves = [{ from: `${sidecar}/payload.md`, to: '.claude/.agents-universe/payload.md', was: sha(THEIRS), is: sha('mine: agents-universe\n') }];
    if (stopped) await writeNew({ carryOver: { moves } });
    else await put(`${sidecar}/agents-united.json`, JSON.stringify(lockfile({ files: { 'payload.md': record } })));

    const before = await snapshot();
    await expect(carryOver(inWs(stopped ? '.agents' : sidecar))).rejects.toThrow('.claude/.agents-universe');
    expect(await snapshot()).toEqual(before);
  });

  it('left where a file is written first is replaced, not written through', async () => {
    await put('.agents/agents/x.md', THEIRS);
    await writeFormer({ files: { 'agents/x.md': record } });
    await fs.symlink(victim, inWs('.agents/agents-universe.json.tmp'), 'file');
    await fs.symlink(victim, inWs('.agents/agents/x.md.tmp'), 'file');

    await expect(run()).resolves.toBe(true);

    await expect(fs.readFile(victim, 'utf8')).resolves.toBe(THEIRS);
    await expect(fs.readFile(inWs('.agents/agents/x.md'), 'utf8')).resolves.toBe('mine: agents-universe\n');
  });
});

describe('a folder of the user\'s own choosing', () => {
  it('that carries the former name keeps it, and the install inside moves', async () => {
    await put('agents-united-kit/agents/x.md', THEIRS);
    await put('agents-united-kit/agents-united.json', JSON.stringify(lockfile({ files: { 'agents/x.md': { hash: sha(THEIRS), method: 'copy' } } })));

    await expect(carryOver(inWs('agents-united-kit'))).resolves.toBe(true);

    await expect(fs.readFile(inWs('agents-united-kit/agents/x.md'), 'utf8')).resolves.toBe('mine: agents-universe\n');
    await expect(fs.pathExists(inWs('agents-united-kit/agents-universe.json'))).resolves.toBe(true);
    await expect(fs.pathExists(inWs('agents-united-kit/agents-united.json'))).resolves.toBe(false);
  });
});
