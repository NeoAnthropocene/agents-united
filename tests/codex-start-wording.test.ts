import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(), autocomplete: vi.fn(), autocompleteMultiselect: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(() => ({ start: vi.fn(), stop: vi.fn(), error: vi.fn() })),
}));
// The terminal is the external boundary.
vi.mock('@clack/prompts', () => prompts);

import { runHome } from '../src/cli.js';
import { ADD_ANTIGRAVITY, ADD_CLAUDE, ADD_CODEX, useHarnesses } from './helpers/fake-harness.js';

/** One command for the Codex team, wherever a screen names how to start it. */

const box = useHarnesses();
const COMMAND = 'agents start software-engineering --host codex';

/** The rows of the first list of the home menu, run in the project of the sandbox. */
async function menuRows(): Promise<{ label: string; value: string[] }[]> {
  const cwd = process.cwd();
  const env = { ...process.env };
  try {
    process.chdir(box.dir);
    Object.assign(process.env, { HOME: box.home, USERPROFILE: box.home, PATH: path.join(box.bin), CLAUDE_BIN_PATH: '', AGY_BIN_PATH: '' });
    prompts.select.mockReset();
    prompts.select.mockResolvedValue(Symbol('cancel'));
    await runHome(async () => 0);
    return prompts.select.mock.calls[0]![0].options;
  } finally {
    process.chdir(cwd);
    process.env = env;
  }
}

const starts = async (): Promise<string[]> => (await menuRows()).filter(row => /^Start /.test(row.label)).map(row => row.value.join(' '));

describe('with the Codex team alone', () => {
  it('the closing of add names the command', () => {
    const run = box.agents(ADD_CODEX);
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain(COMMAND);
    expect(run.all).not.toContain('in your first message');
  });

  it('agents in a script and doctor name the same', () => {
    box.agents(ADD_CODEX);
    expect(box.agents([]).all).toContain(`Start it: ${COMMAND}`);
    const doctor = box.agents(['doctor', '--no-repair']);
    expect(doctor.all).toContain(COMMAND);
    expect(doctor.all).not.toContain('in your first message');
  });

  it('the home menu has the Start the team row, with the same arguments', async () => {
    box.agents(ADD_CODEX);
    const rows = await menuRows();
    expect(rows[0]).toMatchObject({ label: 'Start the team', value: COMMAND.split(' ').slice(1) });
  });

  it('start without a Bundle names it too', () => {
    box.agents(ADD_CODEX);
    expect(box.agents(['start']).all).toContain(`Run: ${COMMAND}`);
  });
});

describe('with another harness beside it', () => {
  it.each([['Claude Code', ADD_CLAUDE], ['Antigravity', ADD_ANTIGRAVITY]])('%s: the menu row and the first screen start what they started', async (_name, add) => {
    expect(box.agents(add).status).toBe(0);
    expect(box.agents(ADD_CODEX).status).toBe(0);
    expect(await starts()).toEqual(['start software-engineering']);
    const first = box.agents([]);
    expect(first.all).toContain('Start it: agents start software-engineering');
    expect(first.all).not.toContain('--host codex');
    expect(box.agents(['doctor', '--no-repair']).all).toContain(COMMAND);
  });
});
