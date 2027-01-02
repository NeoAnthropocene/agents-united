import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';
import { ADD_CLAUDE, ADD_CODEX, CODEX_RECORD, useCli } from './helpers/codex-cli.js';
import { tree } from './helpers/codex-project.js';
import { CODEX_GUARD_FILE, CODEX_HOOKS_FILE } from './helpers/codex-guarded.js';
import { inProcess, shell } from './helpers/codex-guard.js';

/** ADR 0156 — the Codex guards through the built program: the switch, the screens, `doctor` and the ways back. */

const box = useCli();
const at = (rel: string): string => path.join(box.dir, ...rel.split('/'));
const text = (rel: string): Promise<string> => fs.readFile(at(rel), 'utf8');
const run = (...args: string[]): string => {
  const done = box.agents(...args);
  expect(done.status, done.all).toBe(0);
  return done.all;
};

const EVERY = 'holds in every Codex session in this project';
const OURS = 'They hold for our four specialists and for a session with our lead';

/** The record, the script's first line and what `doctor` says tell the same, and the installed script does it. */
async function agrees(on: boolean): Promise<void> {
  expect((await fs.readJson(at(CODEX_RECORD))).codexGuard.everySession).toBe(on);
  expect((await text(CODEX_GUARD_FILE)).split('\n')[0]).toBe(`const everySession=${on};`);
  const doctor = run('doctor');
  expect(doctor).toContain(on ? EVERY : OURS);
  expect(doctor).not.toContain(on ? OURS : EVERY);
  const transcript = path.join(box.home, 'session.jsonl');
  await fs.outputFile(transcript, '{"type":"message","content":"hello"}\n');
  expect(inProcess(shell('git push --force', { transcript }), at(CODEX_GUARD_FILE)).decision).toBe(on ? 'deny' : 'pass');
}

describe('the switch', () => {
  it('is off with -y alone, and update turns it both ways and keeps it', async () => {
    const added = run(...ADD_CODEX);
    expect(added).toContain(OURS);
    expect(added).toContain('Review hooks');
    expect(added).toContain('Do not choose "Trust all"');
    await agrees(false);
    const hooks = await text(CODEX_HOOKS_FILE);

    for (const [flag, on] of [['--session-guard', true], ['--no-session-guard', false]] as const) {
      const switched = run('update', 'software-engineering', flag, '-y');
      expect(switched).toContain(on ? EVERY : OURS);
      expect(switched).toContain('does not ask you again');
      expect(switched).not.toContain('Review hooks');
      await agrees(on);
      const plain = run('update', 'software-engineering', '-y');
      expect(plain).not.toContain(on ? OURS : EVERY);
      await agrees(on);
      expect(await text(CODEX_HOOKS_FILE)).toBe(hooks);
    }
  }, 300_000);

  it('is on with --session-guard', async () => {
    const added = run(...ADD_CODEX, '--session-guard');
    expect(added).toContain(EVERY);
    expect(added).not.toContain(OURS);
    await agrees(true);
  }, 120_000);

  it('with local goes to Claude Code only, and says so', async () => {
    run(...ADD_CODEX);
    run(...ADD_CLAUDE);
    const script = await text(CODEX_GUARD_FILE);
    const said = run('update', '--session-guard', 'local', '-y');
    expect(said).toMatch(/Codex/);
    expect(await text(CODEX_GUARD_FILE)).toBe(script);
    expect(await fs.pathExists(at('.claude/settings.local.json'))).toBe(true);
  }, 300_000);
});

describe('the way back', () => {
  it('update brings back a missing script, and --force a changed one', async () => {
    run(...ADD_CODEX);
    const shipped = await text(CODEX_GUARD_FILE);

    await fs.remove(at(CODEX_GUARD_FILE));
    expect(run('doctor')).toContain('The guard script is missing');
    run('update', 'software-engineering', '-y');
    expect(await text(CODEX_GUARD_FILE)).toBe(shipped);

    await fs.appendFile(at(CODEX_GUARD_FILE), '// mine\n');
    // Named, with the way on; nothing of it is written over.
    const plain = run('update', 'software-engineering', '-y');
    expect(plain).toContain(CODEX_GUARD_FILE);
    expect(plain).toContain('--force');
    expect(await text(CODEX_GUARD_FILE)).toBe(`${shipped}// mine\n`);
    expect(run('doctor')).toContain('The guard script was changed');
    const forced = run('update', 'software-engineering', '-t', 'codex', '--force', '-y');
    expect(forced).toContain('.agents-universe-backup');
    expect(await text(CODEX_GUARD_FILE)).toBe(shipped);
  }, 300_000);

  it('says what to do with a folder in the place of the script', async () => {
    run(...ADD_CODEX);
    await fs.remove(at(CODEX_GUARD_FILE));
    await fs.ensureDir(at(CODEX_GUARD_FILE));
    expect(run('doctor')).toContain('A folder stands where the guard script belongs');
    const before = await tree(box.dir);
    for (const args of [['update', 'software-engineering', '-y'], ['update', 'software-engineering', '-t', 'codex', '--force', '-y']]) {
      const done = box.agents(...args);
      expect(done.status, done.all).not.toBe(0);
      expect(done.all).toContain('agents-universe-guard.cjs');
      expect(done.all).toContain('Move or rename it');
    }
    expect(await tree(box.dir)).toEqual(before);
  }, 300_000);

  it('adds a lost entry again without a question about edited files', async () => {
    run(...ADD_CODEX);
    await fs.writeJson(at(CODEX_HOOKS_FILE), { hooks: {} });
    // Without -y a question would stop this run, which has no one to answer it.
    const said = run('update', 'software-engineering');
    expect(said).toContain('was added again');
    expect(await fs.pathExists(at('.agents-universe-backup'))).toBe(false);
  }, 180_000);
});

describe('an install without the guards', () => {
  it('is not called damaged, and a plain update adds them', async () => {
    run(...ADD_CODEX);
    const lock = await fs.readJson(at(CODEX_RECORD));
    delete lock.codexGuard;
    delete lock.projections[CODEX_GUARD_FILE];
    await fs.writeJson(at(CODEX_RECORD), lock, { spaces: 2 });
    await fs.remove(at('.codex/hooks'));
    await fs.remove(at(CODEX_HOOKS_FILE));

    const doctor = run('doctor');
    expect(doctor).toContain('The Codex guards are not installed');
    expect(doctor).toContain('Everything that was checked is healthy');
    expect(run('update', '-y')).toContain('Review hooks');
    await agrees(false);
  }, 300_000);
});
