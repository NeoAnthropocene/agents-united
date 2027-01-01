import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';
import { ADD_ANTIGRAVITY, ADD_CLAUDE, ADD_CODEX, CODEX_RECORD, LEAD_FILE, ROLE, useCli } from './helpers/codex-cli.js';

/** ADR 0156 — `agents doctor` over a project with a Codex record. Run through the built program. */

const box = useCli();
const at = (rel: string): string => path.join(box.dir, rel);
const doctor = (...flags: string[]) => box.agents('doctor', '--no-repair', ...flags);
const ADD_AGAIN = 'agents add software-engineering -t codex --allow-tba-hosts';

describe('a healthy install', () => {
  it.each([
    ['alone', []],
    ['beside Claude Code', [ADD_CLAUDE]],
    ['beside Antigravity', [ADD_ANTIGRAVITY]],
  ])('%s ends healthy', (_name, before) => {
    for (const args of before) expect(box.agents(...args).status).toBe(0);
    expect(box.agents(...ADD_CODEX).status).toBe(0);
    const run = doctor();
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain('Codex TBA · installed here, kept working');
    expect(run.all).toContain('software-engineering');
    expect(run.all).not.toMatch(/No agents or bundles|Missing|Content drift|Corrupt|must be fixed/);
    expect(run.all).not.toContain('not checked Agent');
  });

  it('alone, it names the next step in Codex', () => {
    box.agents(...ADD_CODEX);
    const run = doctor();
    expect(run.all).toContain('✔ Everything that was checked is healthy.');
    expect(run.all).toContain('Run codex in this folder and name $software-engineering-lead in your first message.');
    expect(run.all).toMatch(/Installed files (\d+) of \1 unchanged/);
    expect(run.all).toContain('.codex/');
  });

  it('with --host codex it shows the install', () => {
    box.agents(...ADD_CODEX);
    const run = doctor('--host', 'codex');
    expect(run.status).toBe(0);
    expect(run.all).not.toContain('Nothing of it is installed here');
    expect(run.all).not.toContain('works differently');
  });

  it('a user\'s own files are never reported', async () => {
    box.agents(...ADD_CODEX);
    await fs.outputFile(at('.codex/agents/mine.toml'), 'name = "mine"\n');
    await fs.outputFile(at('.codex/config.toml'), 'model = "x"\n');
    await fs.outputFile(at('.agents/skills/mine/SKILL.md'), 'mine\n');
    const run = doctor();
    expect(run.status).toBe(0);
    expect(run.all).not.toContain('mine');
    expect(run.all).toContain('✔ Everything that was checked is healthy.');
  });

  it('a user\'s files alone are no install and no finding', async () => {
    await fs.outputFile(at('.codex/agents/mine.toml'), 'name = "mine"\n');
    const run = doctor();
    expect(run.all).toContain('No agents or bundles installed in this folder.');
    expect(run.all).not.toContain('mine');
  });
});

describe('what is wrong', () => {
  it('a missing file, with the command that repairs it', async () => {
    box.agents(...ADD_CODEX);
    await fs.remove(at(ROLE));
    const run = doctor();
    expect(run.all).toContain('1 installed file missing');
    expect(run.all).toContain(ROLE);
    expect(run.all).toContain('Repair: agents update software-engineering');
    expect(box.agents('update', 'software-engineering', '-y').status).toBe(0);
    expect(doctor().all).toContain('✔ Everything that was checked is healthy.');
  });

  it('an edited file, with the command that repairs it', async () => {
    box.agents(...ADD_CODEX);
    await fs.appendFile(at(LEAD_FILE), 'mine\n');
    const run = doctor();
    expect(run.all).toContain('1 installed file changed after installation');
    expect(run.all).toContain(LEAD_FILE);
    expect(run.all).toContain('Repair: agents update software-engineering -t codex --force');
    expect(box.agents('update', 'software-engineering', '-t', 'codex', '--force', '-y').status).toBe(0);
    expect(doctor().all).toContain('✔ Everything that was checked is healthy.');
  });

  it('beside Claude Code the repair of a Codex file does not force Claude Code', async () => {
    box.agents(...ADD_CLAUDE);
    box.agents(...ADD_CODEX);
    await fs.appendFile(at(ROLE), '# mine\n');
    const run = doctor();
    expect(run.all).toContain('Repair: agents update software-engineering -t codex --force');
  });

  it('a broken record is a problem, and the way out works', async () => {
    box.agents(...ADD_CODEX);
    await fs.writeFile(at(CODEX_RECORD), '{ broken');
    const run = doctor();
    expect(run.status).toBe(1);
    expect(run.all).toContain('Corrupt lockfile at');
    expect(run.all).toContain(`Repair: ${ADD_AGAIN}`);
    expect(run.all).not.toContain('No agents or bundles installed');
    await fs.remove(at(CODEX_RECORD));
    expect(box.agents(...ADD_CODEX).status).toBe(0);
    expect(doctor().status).toBe(0);
  });

  it('a missing record, with the command that repairs it', async () => {
    box.agents(...ADD_CODEX);
    await fs.remove(at(CODEX_RECORD));
    const run = doctor();
    expect(run.all).toContain(`No lockfile found at`);
    expect(run.all).toContain(`Repair: ${ADD_AGAIN}`);
    expect(run.all).not.toContain('No agents or bundles installed');
    expect(box.agents(...ADD_CODEX).status).toBe(0);
    expect(doctor().all).toContain('✔ Everything that was checked is healthy.');
  });
});
