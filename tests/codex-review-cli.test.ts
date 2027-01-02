import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';
import { ADD_CLAUDE, ADD_CODEX, CODEX_RECORD, useCli } from './helpers/codex-cli.js';
import { SIDECAR_RECORD, STORE_RECORD, readRecord, tree } from './helpers/codex-project.js';

/** ADR 0156 — the findings of a review of the native Codex package, through the built program. */

const box = useCli();
const at = (rel: string): string => path.join(box.dir, rel);

/** What Claude Code reads: every file below .claude/ but our own record. */
const claudeFiles = async (): Promise<string[]> => (await tree(box.dir)).filter(line => /^file \.claude\/(?!\.agents-universe)/.test(line));
const claudeMethod = async (): Promise<boolean | undefined> =>
  (await readRecord(box.dir, await fs.pathExists(at(STORE_RECORD)) ? STORE_RECORD : SIDECAR_RECORD)).nativeLane;

describe('4: --no-native beside Claude Code chooses the earlier Codex files only', () => {
  it.each(['software-engineering', 'frontend-engineering'])('add %s -t codex --no-native', async bundle => {
    expect(box.agents(...ADD_CLAUDE).status).toBe(0);
    const before = await claudeFiles();
    const run = box.agents('add', bundle, '-t', 'codex', '--allow-tba-hosts', '--no-native', '-y', '--allow-missing-prereqs');
    expect(run.status, run.all).toBe(0);
    expect(await fs.pathExists(at('AGENTS.md'))).toBe(true);
    expect(await fs.pathExists(at(CODEX_RECORD))).toBe(false);
    expect(await claudeMethod()).toBe(true);
    if (bundle === 'software-engineering') expect(await claudeFiles()).toEqual(before);
    else expect(await claudeFiles()).toEqual(expect.arrayContaining(before));
  }, 180_000);

  it('init takes the same road', async () => {
    expect(box.agents(...ADD_CLAUDE).status).toBe(0);
    const before = await claudeFiles();
    const run = box.agents('init', '-t', 'codex', '--allow-tba-hosts', '--no-native');
    expect(run.status, run.all).toBe(0);
    expect(await claudeMethod()).toBe(true);
    expect(await claudeFiles()).toEqual(before);
  }, 180_000);

  it('another harness that is typed with codex follows the switch', async () => {
    expect(box.agents('add', 'software-engineering', '-t', 'agents', '--allow-tba-hosts', '--native', '-y').status).toBe(0);
    expect((await readRecord(box.dir, STORE_RECORD)).nativeLanes?.antigravity).toBe(true);
    const run = box.agents('add', 'software-engineering', '-t', 'agents,codex', '--allow-tba-hosts', '--no-native', '-y');
    expect(run.status, run.all).toBe(0);
    expect((await readRecord(box.dir, STORE_RECORD)).nativeLanes?.antigravity).toBeUndefined();
  }, 180_000);
});

describe('5: the commands that a refusal prints run', () => {
  it.each([
    ['another Bundle', 'frontend-engineering', [] as string[]],
    ['the home folder', 'software-engineering', ['-g']],
    ['this Bundle', 'software-engineering', []],
  ])('%s', async (_name, bundle, flags) => {
    const refused = box.agents('add', bundle, '-t', 'claude,codex', '--allow-tba-hosts', '-y', ...flags);
    expect(refused.status).toBe(1);
    const printed = /one after the other: (agents add .+?), then (agents add .+?-t claude(?: -g)?)/.exec(refused.all);
    expect(printed, refused.all).not.toBeNull();
    for (const command of printed!.slice(1)) {
      expect(command.endsWith(' -g'), command).toBe(flags.includes('-g'));
      const run = box.agents(...command.split(' ').slice(1), '-y', '--allow-missing-prereqs');
      expect(run.status, `${command}\n${run.all}`).toBe(0);
    }
  }, 180_000);
});

describe('5b: another Bundle where the native Codex package is', () => {
  it('only the command that runs is printed', async () => {
    expect(box.agents(...ADD_CODEX).status).toBe(0);
    const refused = box.agents('add', 'frontend-engineering', '-t', 'claude,codex', '--allow-tba-hosts', '-y');
    expect(refused.status).toBe(1);
    expect(refused.all).not.toContain('--no-native');
    const command = /Run: (agents add .+? -t claude)/.exec(refused.all)?.[1];
    expect(command, refused.all).toBeDefined();
    const run = box.agents(...command!.split(' ').slice(1), '-y', '--allow-missing-prereqs');
    expect(run.status, run.all).toBe(0);
  }, 180_000);
});

describe('8: a Codex record that is no record', () => {
  it('an install in the home folder is still updated', async () => {
    expect(box.agents('add', 'software-engineering', '-t', 'agents', '--allow-tba-hosts', '-g', '-y').status).toBe(0);
    await fs.outputFile(at(CODEX_RECORD), '{}');
    const run = box.agents('update', '--all', '-y');
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain('cannot be read');
    expect(run.all).toContain('Successfully processed update');
  }, 180_000);

  const EMPTY = /nothing installed|Nothing is installed here|No agents or bundles installed|No installed packages found|Start here|Set up a team|add a Bundle \(/i;
  const SENTENCE = 'The Codex record .codex/.agents-universe/agents-universe.json cannot be read, so run: agents doctor';
  const ROWS = ['{}', '[]', '{"installed":{}}'];

  it.each(ROWS)('%s: no command crashes or says that nothing is installed', async text => {
    expect(box.agents(...ADD_CODEX).status).toBe(0);
    await fs.writeFile(at(CODEX_RECORD), text);
    const before = await tree(box.dir);
    for (const args of [[], ['remove', 'software-engineering', '-y'], ['remove', '-y'], ['update', '-y'], ['update', '--all'], ['start', 'software-engineering'], ['connect'], ADD_CODEX, ['list']]) {
      const run = box.agents(...args);
      // `start` is the Codex start, which refuses with doctor's sentence and repair.
      expect(run.all, `${args.join(' ')}: ${run.all}`).toContain(args[0] === 'start' ? 'Corrupt lockfile at' : SENTENCE);
      expect(run.all, args.join(' ')).not.toMatch(EMPTY);
      expect(run.all, args.join(' ')).not.toContain('TypeError');
    }
    const doctor = box.agents('doctor');
    expect(doctor.all).toContain('Corrupt lockfile');
    expect(doctor.all).not.toMatch(EMPTY);
    expect(await tree(box.dir)).toEqual(before);
  }, 300_000);

  it('beside Claude Code, update and remove do their work and say that they passed it over', async () => {
    expect(box.agents(...ADD_CLAUDE).status).toBe(0);
    await fs.outputFile(at(CODEX_RECORD), '{');
    for (const args of [['update', '--all', '-y'], ['remove', 'software-engineering', '-y']]) {
      const run = box.agents(...args);
      expect(run.status, run.all).toBe(0);
      expect(run.all, args.join(' ')).toContain(SENTENCE);
    }
    expect(await claudeFiles()).toEqual([]);
    expect(await fs.readFile(at(CODEX_RECORD), 'utf8')).toBe('{');
  }, 180_000);
});

describe('11: the name of the harness of a native Codex record', () => {
  it('is Codex', async () => {
    expect(box.agents(...ADD_CODEX).status).toBe(0);
    for (const args of [[...ADD_CODEX, '--dry-run'], ['update', '--all', '--dry-run'], ['doctor'], ['add', 'frontend-engineering', '-y'], ['update', '--all', '-y'], ['remove', 'software-engineering', '--dry-run']]) {
      const run = box.agents(...args);
      expect(run.all, args.join(' ')).toContain('Codex');
      expect(run.all, args.join(' ')).not.toContain('Copilot, Aider');
    }
  }, 180_000);
});
