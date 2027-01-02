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
const OURS = 'The rules against destructive commands hold for our four specialists and for a session with our lead';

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

describe('an update beside an edit', () => {
  const FORCE = 'agents update software-engineering -t codex --force';
  const NOT_SWITCHED = 'The Codex guard switch was not changed.';

  it.each([['--session-guard'], ['--no-session-guard'], []])('of the script keeps it, repairs the entry and says so (%s)', async (...flags) => {
    const on = flags[0] === '--no-session-guard';
    run(...ADD_CODEX, ...(on ? ['--session-guard'] : []));
    await fs.appendFile(at(CODEX_GUARD_FILE), '// mine\n');
    const script = await text(CODEX_GUARD_FILE);
    await fs.writeJson(at(CODEX_HOOKS_FILE), { hooks: {} });

    const done = box.agents('update', ...flags, '-y');
    const said = done.all;
    expect(done.status, said).toBe(flags.length > 0 ? 1 : 0);
    expect(said).not.toContain('No installed package');
    expect(said).toContain('The guard script has user modifications and was left as it is');
    expect(said).toContain(FORCE.replace('agents ', ''));
    if (flags.length > 0) expect(said).toContain(NOT_SWITCHED);
    expect(await text(CODEX_GUARD_FILE)).toBe(script);
    expect(await text(CODEX_HOOKS_FILE)).toContain('agents-universe-guard');
    expect((await fs.readJson(at(CODEX_RECORD))).codexGuard.everySession).toBe(on);
    expect(script.split('\n')[0]).toBe(`const everySession=${on};`);
    // With nothing left to repair it says the same of the script.
    const again = box.agents('update', ...flags, '-y');
    expect(again.status, again.all).toBe(flags.length > 0 ? 1 : 0);
    expect(again.all).not.toContain('No installed package');
    expect(again.all).toContain('was left as it is');
  }, 300_000);

  it('of the script is no failure where the typed switch is the one the script has', () => {
    run(...ADD_CODEX);
    fs.appendFileSync(at(CODEX_GUARD_FILE), '// mine\n');
    expect(run('update', '--no-session-guard', '-y')).not.toContain(NOT_SWITCHED);
  }, 180_000);

  it('of the first line of the script fails a typed switch', async () => {
    run(...ADD_CODEX);
    await fs.writeFile(at(CODEX_GUARD_FILE), `// mine\n${await text(CODEX_GUARD_FILE)}`);
    const done = box.agents('update', '--no-session-guard', '-y');
    expect(done.status, done.all).toBe(1);
    expect(done.all).toContain(NOT_SWITCHED);
  }, 180_000);

  it.each([
    ['the script', CODEX_GUARD_FILE, '// mine\n'],
    ['a role', '.codex/agents/code-reviewer.toml', '# mine\n'],
  ])('of %s, with Claude Code in the project, switches Claude Code and fails for Codex', async (_label, file, edit) => {
    run(...ADD_CODEX);
    run(...ADD_CLAUDE);
    await fs.appendFile(at(file), edit);
    const done = box.agents('update', '--session-guard', '-y');
    expect(done.status, done.all).toBe(1);
    expect(done.all).toContain(NOT_SWITCHED);
    expect((await fs.readJson(at(CODEX_RECORD))).codexGuard.everySession).toBe(false);
    expect((await fs.readJson(at('.claude/.agents-universe/agents-universe.json'))).sessionGuard).toBeDefined();
  }, 300_000);

  it('of the entry keeps it, switches the script and names the way on', async () => {
    run(...ADD_CODEX);
    await fs.writeFile(at(CODEX_HOOKS_FILE), (await text(CODEX_HOOKS_FILE)).replace('"timeout": 30', '"timeout": 600'));
    const hooks = await text(CODEX_HOOKS_FILE);
    const said = run('update', '--session-guard', '-y');
    expect(said).toContain('our guard entry was changed by hand');
    expect(said).toContain(FORCE.replace('agents ', ''));
    expect(said).toContain(EVERY);
    expect(await text(CODEX_HOOKS_FILE)).toBe(hooks);
    expect((await text(CODEX_GUARD_FILE)).split('\n')[0]).toBe('const everySession=true;');
    expect((await fs.readJson(at(CODEX_RECORD))).codexGuard.everySession).toBe(true);
  }, 300_000);

  it.each([['--session-guard'], ['--no-session-guard']])('of a role names the Codex install it skipped, and why (%s)', async flag => {
    run(...ADD_CODEX);
    await fs.appendFile(at('.codex/agents/code-reviewer.toml'), '# mine\n');
    const before = await tree(box.dir);
    const done = box.agents('update', flag, '-y');
    expect(done.status, done.all).toBe(1);
    expect(done.all).not.toContain('No installed package');
    expect(done.all).toContain('.codex/agents/code-reviewer.toml');
    expect(done.all).toContain(NOT_SWITCHED);
    expect(await tree(box.dir)).toEqual(before);
  }, 300_000);
});

describe('what a command says before it does something', () => {
  it('add --dry-run shows the guard line', () => {
    expect(run(...ADD_CODEX, '--dry-run')).toContain('Guard off: our specialists and our lead are held all the same');
    expect(run(...ADD_CODEX, '--dry-run', '--session-guard')).toContain('Guard on: destructive commands are held');
  }, 180_000);

  it('says that -g does not reach the Codex package', () => {
    run(...ADD_CODEX);
    const done = box.agents('update', '-g', '--session-guard', '-y');
    expect(done.status, done.all).toBe(1);
    expect(done.all).toContain('Error: nothing was changed. The Codex package is in a project, so -g does not reach it. Run the command in the project without -g.');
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
