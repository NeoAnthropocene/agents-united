import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { DoctorEngine } from '../src/core/doctor.js';
import { CLINE_BUNDLE, clineInstall, type ClineKind } from './helpers/cline-install.js';
import { cli, emptyInstall, type Install } from './helpers/former-name.js';

/** `agents doctor` on a recorded Cline install: one warning, the exit code of the rest, and no Cline program started. */

const originalCwd = process.cwd();
const ENV_KEYS = ['HOME', 'USERPROFILE', 'PATH', 'CLINE_BIN_PATH', 'CLAUDE_BIN_PATH'] as const;
let env: Record<string, string | undefined> = {};
let root = '';
let started = '';

const SENTENCE = /Cline is no longer supported/g;
const NOTHING_CLINE = /Cline Runtime|cline_mcp|cline mcp|cline executable|\.cline\/|--fanout cline|--host cline/i;

/** A program that only notes that it ran. */
async function fake(file: string, mark: string, out: string): Promise<string> {
  await fs.ensureDir(path.dirname(file));
  await fs.writeFile(file, `#!/bin/sh\necho ran >> "${mark}"\necho "${out}"\n`, { mode: 0o755 });
  return file;
}

beforeEach(async () => {
  env = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]));
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-doctor-cline-')));
  const bin = path.join(root, 'bin');
  started = path.join(root, 'cline-started');
  process.env.CLINE_BIN_PATH = await fake(path.join(bin, 'cline'), started, '3.0.68');
  process.env.CLAUDE_BIN_PATH = await fake(path.join(bin, 'claude'), path.join(root, 'claude-started'), '2.1.300 (Claude Code)');
  process.env.PATH = `${bin}${path.delimiter}${process.env.PATH}`;
});

afterEach(async () => {
  process.chdir(originalCwd);
  for (const key of ENV_KEYS) {
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
  await fs.remove(root);
});

const install = (kind: ClineKind): Promise<Install> => clineInstall(path.join(root, 'install'), kind);

async function screen(at: Install, host?: string) {
  process.env.HOME = process.env.USERPROFILE = at.home;
  process.chdir(at.ws);
  try {
    return await DoctorEngine.runDoctor(undefined, host, { screen: true });
  } finally {
    process.chdir(originalCwd);
  }
}

describe.each(['only', 'translated', 'mixed'] as const)('a recorded Cline install: %s', kind => {
  it.each([[[] as string[]], [['--host', 'cline']]])('doctor %j says it once, with the remove command, and exits 0', async args => {
    const res = cli(await install(kind), ['doctor', ...args]);
    expect(res.status, res.text).toBe(0);
    expect(res.text.match(SENTENCE), res.text).toHaveLength(1);
    expect(res.text).toContain(`Remove it: agents remove ${CLINE_BUNDLE}`);
    expect(res.text).not.toMatch(NOTHING_CLINE);
    expect(await fs.pathExists(started)).toBe(false);
  });

  it.each([undefined, 'cline'])('the report (screen, host %s) holds one warning, no issue and no audit of Cline', async host => {
    const report = await screen(await install(kind), host);
    expect(report.valid, report.issues.join('\n')).toBe(true);
    expect(report.warnings.filter(warning => /cline/i.test(warning))).toHaveLength(1);
    // Without Claude Code there is nothing else to say: every recorded file that the store holds is there.
    if (kind !== 'mixed') expect(report.warnings).toHaveLength(1);
    expect(report.overview!.files!.ok).toBe(report.overview!.files!.total);
    expect(report.overview!.audited).not.toContain('cline');
    expect(report.overview!.mcp.map(entry => entry.host)).not.toContain('cline');
    expect(report.declaredDeltas?.map(delta => delta.host) ?? []).not.toContain('cline');
    expect(JSON.stringify(report)).not.toContain('clineCapability');
    expect(await fs.pathExists(started)).toBe(false);
  });

  it('the engine without the screen audits and probes nothing of Cline', async () => {
    const at = await install(kind);
    process.env.HOME = process.env.USERPROFILE = at.home;
    process.chdir(at.ws);
    const report = await DoctorEngine.runDoctor(path.join(at.ws, '.agents'), 'cline');
    expect(report.warnings.filter(warning => /cline/i.test(warning))).toEqual([]);
    expect(report.declaredDeltas).toBeUndefined();
    expect(await fs.pathExists(started)).toBe(false);
  });

  it('Cline files that are gone or edited are not reported', async () => {
    const at = await install(kind);
    const before = await screen(at);
    const folder = path.join(at.ws, '.cline');
    await fs.appendFile(path.join(folder, 'rules', 'test-driven-development.md'), '\nedited\n');
    await fs.remove(path.join(folder, 'agents'));
    await fs.remove(path.join(folder, 'plugins'));
    const after = await screen(at);
    expect(after.warnings).toEqual(before.warnings);
    expect(after.issues).toEqual(before.issues);
  });
});

describe('Claude Code beside a recorded Cline install', () => {
  /** The same install as it would be recorded without Cline. */
  async function withoutCline(at: Install): Promise<void> {
    const file = path.join(at.ws, '.agents', 'agents-universe.json');
    const lock = await fs.readJson(file);
    lock.fanout = lock.fanout?.filter((host: string) => host !== 'cline');
    delete lock.nativeLanes?.cline;
    const clines = Object.entries<{ host: string }>(lock.projections).filter(([, projection]) => projection.host === 'cline').map(([relPath]) => relPath);
    for (const relPath of clines) {
      delete lock.projections[relPath];
      await fs.remove(path.join(at.ws, relPath));
    }
    for (const record of Object.values<{ projectedTo?: string[] }>(lock.files)) {
      record.projectedTo &&= record.projectedTo.filter(relPath => !clines.includes(relPath) && !relPath.startsWith('.cline/'));
    }
    await fs.writeJson(file, lock, { spaces: 2 });
    await fs.remove(path.join(at.ws, '.cline'));
  }

  it('keeps every one of its own checks and findings', async () => {
    const at = await install('mixed');
    await fs.remove(path.join(at.ws, '.claude', 'agents', 'code-reviewer.md'));
    const mixed = await screen(at);
    await withoutCline(at);
    const claude = await screen(at);
    expect(claude.warnings.join('\n')).toContain('.claude/agents/code-reviewer.md');
    expect(mixed.warnings.filter(warning => !/cline/i.test(warning))).toEqual(claude.warnings);
    expect(mixed.issues).toEqual(claude.issues);
    expect(mixed.overview!.audited).toEqual(claude.overview!.audited);
    expect(mixed.overview!.files).toEqual(claude.overview!.files);
    expect(mixed.overview!.roleGuards).toEqual(claude.overview!.roleGuards);
    expect(mixed.overview!.mcp).toEqual(claude.overview!.mcp);
  });
});

describe('nothing installed', () => {
  it.each([
    [[] as string[], 0],
    [['--host', 'cline'], 1],
  ])('doctor %j exits 0 and says %i sentence about Cline', async (args, times) => {
    const res = cli(await emptyInstall(path.join(root, 'install'), 'claude'), ['doctor', ...args]);
    expect(res.status, res.text).toBe(0);
    expect(res.text.match(SENTENCE)?.length ?? 0).toBe(times);
    expect(res.text).not.toMatch(NOTHING_CLINE);
    expect(await fs.pathExists(started)).toBe(false);
  });
});
