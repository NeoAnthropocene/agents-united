import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { underConstructionNotice } from '../src/cli.js';

/** `agents doctor` of the built CLI in temporary folders, with an empty home; and `-t claude` on an install the state folder records. */

const builtCli = path.resolve('dist/cli.js');
const originalCwd = process.cwd();
const BUNDLE = 'software-engineering';
let dir = '';
let home = '';

const strip = (text: string): string => text.replace(new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g'), '');

function run(cwd: string, ...args: string[]): { status: number | null; output: string } {
  const res = spawnSync(process.execPath, [builtCli, ...args], { cwd, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, CI: 'true' }, timeout: 120_000 });
  return { status: res.status, output: strip((res.stdout || '') + (res.stderr || '')) };
}
const here = (...args: string[]) => run(dir, ...args);
const has = (rel: string): Promise<boolean> => fs.pathExists(path.join(dir, rel));

/** An install the CLI no longer makes, made through the engine as a user of an earlier release has it. */
async function engineInstall(fanout: string[]): Promise<void> {
  process.chdir(dir);
  try {
    await new InstallEngine(new RegistryResolver()).install(BUNDLE, { scope: 'project', method: 'copy', hosts: ['agents'], fanout });
  } finally {
    process.chdir(originalCwd);
  }
}

beforeEach(async () => {
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-doctor-')));
  home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-doctor-home-')));
});

afterEach(async () => {
  process.chdir(originalCwd);
  await fs.remove(dir);
  await fs.remove(home);
});

describe('agents doctor', () => {
  it('a fresh install: what is installed, and the warnings that --host claude shows', () => {
    expect(here('add', BUNDLE, '-y').status).toBe(0);
    const plain = here('doctor');
    expect(plain.status, plain.output).toBe(0);
    expect(plain.output).toContain('software-engineering (5 agents');
    expect(plain.output).toContain('native package');
    expect(plain.output).toMatch(/(\d+) of \1 unchanged/);
    expect(plain.output).toContain('claude mcp add');
    expect(plain.output).toMatch(/things? needs? your attention/);
    expect(plain.output).not.toContain('healthy');
    expect(plain.output).not.toMatch(/projected|Declared Deltas|canonical store/);
    const asked = here('doctor', '--host', 'claude');
    const count = (text: string) => /(\d+) MCP servers? not set up/.exec(text)?.[1];
    expect(count(asked.output)).toBe(count(plain.output));
  });

  it('a deleted file is named with a command that restores it', async () => {
    here('add', BUNDLE, '-y');
    await fs.remove(path.join(dir, '.claude/agents/orchestrator-engineering.md'));
    const out = here('doctor').output;
    expect(out).toContain('1 installed file missing');
    const repair = /Repair: agents (update .*)/.exec(out)![1];
    expect(here(...repair.split(' ')).status).toBe(0);
    expect(await has('.claude/agents/orchestrator-engineering.md')).toBe(true);
  });

  it('a home install: run at home it reads as one; elsewhere it is mentioned', () => {
    expect(here('add', BUNDLE, '-g', '-y').status).toBe(0);
    const atHome = run(home, 'doctor').output;
    expect(atHome).toContain('home folder (');
    expect(atHome).toContain(`agents start ${BUNDLE} -g`);
    expect(atHome).toContain('--scope user');
    expect(atHome).not.toContain('--scope project');
    // A fresh home install is not called outdated: the freshness check renders it as a home install.
    expect(atHome).not.toContain('older than this release');
    expect(here('doctor').output).toMatch(/home folder has an install/);
  });

  it('an old Cline install: one warning with the remove command, exit 0', async () => {
    await engineInstall(['cline']);
    for (const args of [['doctor'], ['doctor', '--host', 'cline']]) {
      const res = here(...args);
      expect(res.status, res.output).toBe(0);
      expect(res.output.match(/Cline is no longer supported/g)).toHaveLength(1);
      expect(res.output).toContain(`agents remove ${BUNDLE}`);
      expect(res.output).not.toMatch(/Cline Runtime|cline_mcp|--fanout cline/);
    }
  });

  it('--host: an unknown id is an error; a TBA harness that is not installed is not audited', () => {
    const unknown = here('doctor', '--host', 'nonsense');
    expect(unknown.status).toBe(1);
    expect(unknown.output).toContain('unknown harness "nonsense"');
    expect(unknown.output).toContain('claude');
    expect(unknown.output).not.toMatch(/healthy|cline/i);
    const tba = here('doctor', '--host', 'codex');
    expect(tba.status).toBe(0);
    expect(tba.output).toContain('Codex is TBA');
    expect(tba.output).not.toContain('Checks');
  });
});

describe('-t claude on an install that the state folder records', () => {
  it.each([[[] as string[]], [['-g']]])('agents remove -t claude %j removes a normal install', async scope => {
    const root = scope.length ? home : dir;
    expect(here('add', BUNDLE, '-y', ...scope).status).toBe(0);
    const res = here('remove', BUNDLE, '-t', 'claude', '-y', ...scope);
    expect(res.status, res.output).toBe(0);
    expect(await fs.pathExists(path.join(root, '.claude/agents'))).toBe(false);
  });

  it('agents update -t claude finds it', () => {
    here('add', BUNDLE, '-y');
    const res = here('update', BUNDLE, '-t', 'claude', '-y');
    expect(res.status, res.output).toBe(0);
    expect(res.output).toContain('Successfully processed update');
  });

  it('refuses, and changes nothing, when the record also holds another harness', async () => {
    await engineInstall(['claude', 'cursor']);
    for (const command of ['remove', 'update']) {
      const res = here(command, BUNDLE, '-t', 'claude', '-y');
      expect(res.status, res.output).toBe(1);
      expect(res.output).toMatch(/cursor/i);
      expect(res.output).toContain(command === 'remove' ? `agents remove ${BUNDLE}` : 'agents update');
    }
    expect(await has('.claude/agents/orchestrator-engineering.md')).toBe(true);
    expect(await has('.cursor')).toBe(true);
    expect(here('remove', BUNDLE, '-t', 'claude,cursor,agents', '-y').status).toBe(0);
  });
});

describe('what start and the factory notice say', () => {
  it('names .agents/ in the opening prompt only when the install has it', () => {
    here('add', BUNDLE, '-y');
    const plan = here('start', BUNDLE, '--dry-run');
    expect(plan.output).toContain('.claude/agents/');
    expect(plan.output).not.toContain('.agents/');
  });

  it('the agent-factory notice needs no --native', async () => {
    const bundle = await new RegistryResolver().getBundle('agent-factory');
    const notice = underConstructionNotice(bundle!);
    expect(notice).toContain('agents add agent-factory -t claude --allow-under-construction');
    expect(notice).not.toContain('--native');
  });
});
