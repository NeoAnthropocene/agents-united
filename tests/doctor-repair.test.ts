import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

const CANCEL = Symbol('cancel');
const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(() => ({ start: vi.fn(), stop: spinnerStop })),
}));
const spinnerStop = vi.hoisted(() => vi.fn());
// The terminal is the external boundary; the registry, the install and its repair stay real.
vi.mock('@clack/prompts', () => prompts);

import { cli } from '../src/cli.js';
import { InstallEngine } from '../src/core/installer.js';
import { UpdateEngine } from '../src/core/updater.js';
import { BACK_CODE, MENU_ENV } from '../src/core/menu-sign.js';

/** The repair that `agents doctor` offers (ADR 0144, point 14). The only program on the PATH is a stand-in for Claude Code. */

const BUNDLE = 'software-engineering';
const MISSING = '.claude/skills/git-guardrails/SKILL.md';
const EDITED = '.claude/skills/handoff/SKILL.md';
const cwd = process.cwd();
const env = { ...process.env };
const tty = { stdin: Object.getOwnPropertyDescriptor(process.stdin, 'isTTY'), stdout: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY') };
let root = '';
let workspace = '';
let home = '';
let screen = '';

// eslint-disable-next-line no-control-regex
const strip = (text: string): string => text.replace(/\x1b\[[0-9;]*m/g, '');
const said = (...mocks: { mock: { calls: unknown[][] } }[]): string => strip(mocks.flatMap(mock => mock.mock.calls.flat()).join('\n'));
const at = (rel: string): string => path.join(workspace, rel);

function terminal(on: boolean): void {
  for (const stream of ['stdin', 'stdout'] as const) Object.defineProperty(process[stream], 'isTTY', { configurable: true, value: on });
}

async function doctor(...args: string[]): Promise<number | undefined> {
  vi.clearAllMocks();
  screen = '';
  process.exitCode = undefined;
  cli.parse([process.execPath, 'agents', 'doctor', ...args], { run: false });
  await cli.runMatchedCommand();
  const code = process.exitCode as number | undefined;
  process.exitCode = undefined;
  return code;
}

const install = (scope: 'project' | 'global' = 'project', name = BUNDLE) =>
  new InstallEngine().install(name, { targetDir: path.join(scope === 'global' ? home : workspace, '.claude/.agents-universe'), scope, method: 'copy', fanout: ['claude'], claudeNativeLane: true });

beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'doctor-repair-')));
  workspace = path.join(root, 'ws');
  home = path.join(root, 'home');
  const bin = path.join(home, 'bin');
  await fs.ensureDir(workspace);
  await fs.ensureDir(bin);
  for (const name of ['claude', 'claude.cmd']) await fs.writeFile(path.join(bin, name), '', { mode: 0o755 });
  await fs.outputFile(path.join(bin, 'node_modules/@anthropic-ai/claude-code/cli.js'), "console.log('2.1.358 (Claude Code)');\n");
  for (const key of Object.keys(process.env)) if (key.toUpperCase() === 'PATH' || ['CI', 'CLAUDE_BIN_PATH', 'CLAUDE_CONFIG_DIR'].includes(key)) delete process.env[key];
  Object.assign(process.env, { PATH: bin, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata') });
  process.chdir(workspace);
  terminal(true);
  prompts.confirm.mockReset().mockResolvedValue(CANCEL);
  vi.spyOn(console, 'log').mockImplementation((text: unknown) => { screen += `${strip(String(text))}\n`; });
});

afterEach(async () => {
  process.chdir(cwd);
  vi.restoreAllMocks();
  for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
  Object.assign(process.env, env);
  for (const stream of ['stdin', 'stdout'] as const) {
    const before = tty[stream];
    if (before) Object.defineProperty(process[stream], 'isTTY', before);
    else Reflect.deleteProperty(process[stream], 'isTTY');
  }
  process.exitCode = undefined;
  await fs.remove(root);
});

describe('agents doctor offers its repair', () => {
  it('Yes: runs the update that it named, checks again and says so', async () => {
    await install();
    await fs.remove(at(MISSING));
    prompts.confirm.mockResolvedValueOnce(true);
    expect(await doctor()).toBeUndefined();
    expect(prompts.confirm).toHaveBeenCalledTimes(1);
    expect(prompts.confirm.mock.calls[0]![0]).toEqual({ message: 'Run this repair now?', initialValue: false });
    expect(screen).toContain(`Repair: agents update ${BUNDLE} --fanout claude`);
    expect(screen).not.toContain('Next step');
    expect(await fs.pathExists(at(MISSING))).toBe(true);
    expect(said(spinnerStop)).toContain('Repaired: Software Engineering Team');
    expect(said(prompts.outro)).toMatch(/✔ Checked again: (\d+) of \1 installed files unchanged\./);
  });

  it('a department too', async () => {
    await install('project', 'domain:security');
    await fs.remove(at('.claude/skills/security-audit/SKILL.md'));
    prompts.confirm.mockResolvedValueOnce(true);
    expect(await doctor()).toBeUndefined();
    expect(screen).toContain('Repair: agents update domain:security --fanout claude');
    expect(await fs.pathExists(at('.claude/skills/security-audit/SKILL.md'))).toBe(true);
    expect(said(prompts.outro)).toContain('✔ Checked again');
  });

  it.each([['No', false], ['cancel', CANCEL]])('%s: nothing is changed', async (_name, answer) => {
    await install();
    await fs.remove(at(MISSING));
    prompts.confirm.mockResolvedValueOnce(answer);
    expect(await doctor()).toBeUndefined();
    expect(await fs.pathExists(at(MISSING))).toBe(false);
    expect(said(prompts.outro)).toBe('Nothing was changed.');
  });

  it.each([
    ['No', async () => false, BACK_CODE],
    ['Esc', async () => (process.stdin.emit('keypress', '', { name: 'escape' }), CANCEL), BACK_CODE],
    ['Ctrl+C', async () => (process.stdin.emit('keypress', '', { name: 'c', ctrl: true }), CANCEL), undefined],
  ])('under the menu, %s changes nothing and ends with the code for it', async (_name, answer, code) => {
    await install();
    await fs.remove(at(MISSING));
    process.env[MENU_ENV] = '1';
    prompts.confirm.mockImplementationOnce(answer);
    expect(await doctor()).toBe(code);
    expect(await fs.pathExists(at(MISSING))).toBe(false);
  });

  it('names an edited file that the repair replaces, and saves it first', async () => {
    await install();
    await fs.remove(at(MISSING));
    await fs.appendFile(at(EDITED), '\nMine.\n');
    // The marker line is still there, so the file is not held: the repair writes over the change.
    prompts.confirm.mockResolvedValueOnce(true);
    await doctor();
    expect(prompts.confirm).toHaveBeenCalledTimes(1);
    expect(said(prompts.log.message)).toContain('You edited this file. The repair replaces it. Your version is saved first:');
    expect(said(prompts.log.message)).toContain(EDITED);
    const saved = (await fs.readdir(at('.agents-universe-backup'), { recursive: true }) as string[]).filter(file => file.endsWith('SKILL.md'));
    expect(saved).toHaveLength(1);
    expect(await fs.readFile(at(EDITED), 'utf8')).not.toContain('Mine.');
  });

  it('a home install is repaired at home and a project install only in the project', async () => {
    await install();
    await install('global');
    await fs.remove(at(MISSING));
    await fs.remove(path.join(home, MISSING));
    prompts.confirm.mockResolvedValue(true);
    await doctor();
    expect(await fs.pathExists(at(MISSING))).toBe(true);
    expect(await fs.pathExists(path.join(home, MISSING))).toBe(false);
    process.chdir(home);
    await doctor();
    expect(await fs.pathExists(path.join(home, MISSING))).toBe(true);
  });

  it('a repair that meets a file of the user says so, changes nothing and ends with 1', async () => {
    await install();
    await fs.remove(at(MISSING));
    const lock = await fs.readJson(at('.claude/.agents-universe/agents-universe.json'));
    delete lock.projections[EDITED];
    for (const file of Object.values<{ projectedTo?: string[] }>(lock.files)) file.projectedTo = file.projectedTo?.filter(rel => rel !== EDITED);
    await fs.writeJson(at('.claude/.agents-universe/agents-universe.json'), lock);
    await fs.writeFile(at(EDITED), 'mine');
    expect(await doctor()).toBe(1);
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(said(prompts.log.message)).toContain(EDITED);
    expect(said(prompts.outro)).toBe('Error: nothing was changed.');
  });

  it('does not ask: healthy, --no-repair, CI, no terminal, a repair that needs --force', async () => {
    await install();
    await doctor();
    expect(prompts.confirm).not.toHaveBeenCalled();
    await fs.remove(at(MISSING));
    const update = vi.spyOn(UpdateEngine.prototype, 'update');
    await doctor('--no-repair');
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(screen).toContain('Run the repair above, then: agents doctor');
    process.env.CI = 'true';
    await doctor();
    delete process.env.CI;
    expect(prompts.confirm).not.toHaveBeenCalled();
    terminal(false);
    await doctor();
    terminal(true);
    expect(prompts.confirm).not.toHaveBeenCalled();
    await fs.writeFile(at(EDITED), 'mine, without the marker');
    await doctor();
    expect(screen).toContain('--force');
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});

describe('what an add that stopped left behind', () => {
  const LEFT = '.claude/.agents-universe';
  it('is named by doctor, taken over by the next add, and gone from the report then', async () => {
    await fs.outputFile(at(`${LEFT}/skills/git-guardrails/SKILL.md`), 'half');
    await fs.outputFile(at(`${LEFT}/agents/code-reviewer.md`), 'half');
    await doctor();
    const sentence = screen.replace(/\s+/g, ' ');
    expect(sentence).toContain('2 agents, Skills or rules in .claude/.agents-universe/ belong to no install');
    expect(sentence).not.toContain('Healthy');
    expect(prompts.confirm).not.toHaveBeenCalled();
    await install();
    await doctor();
    expect(screen).not.toContain('belong to no install');
  });

  it('is named beside an install too, without what a Skill wrote for itself', async () => {
    await install();
    const skill = (await fs.readJson(at(`${LEFT}/agents-universe.json`))).installed.skills[0] as string;
    await fs.outputFile(at(`${LEFT}/skills/${skill}/scripts/__pycache__/a.pyc`), 'x');
    await doctor();
    expect(screen).not.toContain('belong to no install');
    await fs.outputFile(at(`${LEFT}/rules/of-another.md`), 'half');
    await doctor();
    expect(screen.replace(/\s+/g, ' ')).toContain('1 agent, Skill or rule in .claude/.agents-universe/ belongs to no install');
  });
});
