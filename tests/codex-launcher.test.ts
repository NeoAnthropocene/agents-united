import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { note } from '@clack/prompts';
import { cli } from '../src/cli.js';
import {
  CODEX_START_OPTIONS, codexCommandTooLong, codexFirstMessage, codexOptionRefusal, codexPlanText, codexTooOld, launchCodex, readCodexVersion,
} from '../src/core/codex-launcher.js';
import { alive } from './helpers/alive.js';

/** The parts of `agents start --host codex` that need no built program. */

const LEAD = '$software-engineering-lead\n\n';
const NO_TASK = 'I have not named a task yet. Ask me what to work on, and run nothing before I answer.';

describe('the first message', () => {
  it.each([undefined, '', '   ', '\n\t '])('without a task (%j) asks to be asked', task => {
    expect(codexFirstMessage(task)).toBe(`${LEAD}${NO_TASK}`);
  });

  it.each([
    'first line\nsecond line\r\nthird', 'the "quoted" and \'single\' words', 'spend $HOME and $(x)', '100% of %PATH%',
    '- fix it', 'review', 'resume', '  kept as received  ',
  ])('holds the task %j exactly', task => {
    expect(codexFirstMessage(task)).toBe(`${LEAD}${task}`);
  });
});

describe('the plan of a dry run', () => {
  const plan = { executable: 'node', args: ['codex.js', codexFirstMessage('fix  the login and say why '.repeat(20))], cwd: '/work' };
  const argument = `Argument: ${JSON.stringify(plan.args.at(-1))}`;

  it.each([80, 40])('stands in a box that holds at %i columns', columns => {
    let drawn = '';
    note(codexPlanText(plan), 'Codex start (dry run)', { output: { columns, write: (text: string) => { drawn += text; return true; } } as unknown as NodeJS.WriteStream });
    const lines = drawn.replace(/\x1B\[[0-9;]*m/g, '').split('\n');
    expect(lines.length).toBeGreaterThan(8);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(columns);
  });

  it('with a width folds the argument and loses no character of it', () => {
    const lines = codexPlanText(plan, 60).split('\n').slice(2);
    expect(lines.length).toBeGreaterThan(5);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(60);
    expect(lines.join('')).toBe(argument);
    const unbroken = { ...plan, args: ['x'.repeat(200)] };
    expect(codexPlanText(unbroken, 60).split('\n').slice(2).join('')).toBe(`Argument: "${'x'.repeat(200)}"`);
  });

  it('without one leaves it in one line', () => {
    expect(codexPlanText(plan).split('\n')[2]).toBe(argument);
  });
});

describe('the version', () => {
  const answering = (stdout: string, exitCode = 0) => ({
    cwd: process.cwd(),
    watched: async () => ({ exitCode, stdout, stderr: 'codex-cli 9.9.9' }),
  });
  const program = { executable: 'codex', prefixArgs: [] };

  it.each([
    ['codex-cli 0.180.0\n', '0.180.0', false],
    ['wrapper 2.4.0\r\ncodex-cli 0.179.0\r\n', '0.179.0', true],
    ['codex-cli 0.180.0\nupdate: 9.9.9\ncodex-cli 0.180.0\n', '0.180.0', false],
    ['codex-cli 0.179.9\n', '0.179.9', true],
    ['codex-cli 0.9.0\n', '0.9.0', true],
    ['codex-cli 0.180.1\n', '0.180.1', false],
    ['codex-cli 1.0.0\n', '1.0.0', false],
    ['codex-cli 0.180.0-alpha.1\n', '0.180.0-alpha.1', true],
    ['codex-cli 0.181.0-alpha.1\n', '0.181.0-alpha.1', false],
  ])('%j reads as %s', async (said, version, old) => {
    expect(await readCodexVersion(program, answering(said))).toBe(version);
    expect(codexTooOld(version)).toBe(old);
  });

  it.each([
    ['', 0], ['codex-cli\n', 0], ['build 7\n', 0], ['codex-cli 0.180.0\n', 1],
    // Only a whole line of Codex counts, and one answer.
    ['other 2.4.0\n', 0], ['0.180.0\n', 0], ['my-codex-cli 0.180.0\n', 0], ['codex-cli 0.180.0 and more\n', 0],
    ['codex-cli 0.180.0\ncodex-cli 0.179.0\n', 0],
  ])('%j with exit %i cannot be read', async (said, exit) => {
    expect(await readCodexVersion(program, answering(said, exit))).toBeUndefined();
  });

  it('is asked for with nothing of the program to be left after the limit', async () => {
    let seen: unknown;
    await readCodexVersion(program, {
      cwd: process.cwd(), watched: async (_executable, _args, options) => { seen = options; return { exitCode: 0, stdout: '', stderr: '' }; },
    });
    expect(seen).toMatchObject({ killGroup: true });
  });

  describe('of a program that does not answer', () => {
    let dir = '';
    beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'au-silent-')); });
    afterEach(async () => { await fs.remove(dir); });

    it('is given up after the limit, and neither it nor a program that it started stays', async () => {
      const pids = path.join(dir, 'pids');
      const script = path.join(dir, 'codex.js');
      // As npm's codex.js does: the real program is a second one, with the same terminal.
      await fs.writeFile(script, [
        "const { spawn } = require('node:child_process');",
        "const inner = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' });",
        `require('node:fs').writeFileSync(${JSON.stringify(pids)}, process.pid + ' ' + inner.pid);`,
        'setInterval(() => {}, 1000);',
      ].join('\n'));
      expect(await readCodexVersion({ executable: process.execPath, prefixArgs: [script] }, { cwd: dir, timeoutMs: 3000 })).toBeUndefined();
      const started = (await fs.readFile(pids, 'utf8')).split(' ').map(Number);
      expect(started).toHaveLength(2);
      for (const pid of started) await expect.poll(() => alive(pid)).toBe(false);
    });
  });
});

describe('a task too long for the system', () => {
  it('counts the whole command line on Windows, quotes included', () => {
    expect(codexCommandTooLong('node.exe', ['codex.js', 'x'.repeat(31_000)], 'win32')).toBe(false);
    expect(codexCommandTooLong('node.exe', ['codex.js', 'x'.repeat(32_100)], 'win32')).toBe(true);
    expect(codexCommandTooLong('node.exe', ['codex.js', '" '.repeat(11_000)], 'win32')).toBe(true);
  });

  it('counts the bytes of one argument elsewhere', () => {
    expect(codexCommandTooLong('codex', ['x'.repeat(130_000)], 'linux')).toBe(false);
    expect(codexCommandTooLong('codex', ['x'.repeat(131_050)], 'linux')).toBe(true);
    expect(codexCommandTooLong('codex', ['é'.repeat(70_000)], 'linux')).toBe(true);
  });
});

describe('a program that cannot be started', () => {
  it('is said in our own sentence, which holds nothing of the task', async () => {
    const marker = 'zq7marker';
    const error = await launchCodex({ executable: path.join(os.tmpdir(), 'au-no-such-program'), args: [`${LEAD}${marker}`], cwd: process.cwd() })
      .then(() => undefined, (thrown: Error) => thrown);
    expect(error?.message).toBe('Codex could not be started (ENOENT).');
    expect(error?.cause).toBeUndefined();
    expect(`${error?.stack}${JSON.stringify({ ...error })}`).not.toContain(marker);
  });
});

describe('the options of start', () => {
  const registered = cli.commands.find(command => command.name === 'start')!.options.map(option => option.name);

  it('are each in exactly one list: works with Codex, or refused', () => {
    expect(registered.length).toBeGreaterThan(5);
    const listed = [...CODEX_START_OPTIONS.works, ...CODEX_START_OPTIONS.refused];
    expect([...listed].sort()).toEqual([...registered].sort());
    expect(new Set(listed).size).toBe(listed.length);
  });

  it('refuses -g once, though the parser hands it on under both of its names', () => {
    expect(codexOptionRefusal({ g: true, global: true })).toEqual([
      '-g does not work with Codex: its team is installed for one project only, not in your home folder.',
      'Run the command again without it.',
    ]);
  });

  it('refuses one that is in no list, and --no-teams like --teams', () => {
    expect(codexOptionRefusal({ '--': [], host: 'codex', dryRun: true })).toBeUndefined();
    expect(codexOptionRefusal({ someNewThing: true })?.join(' ')).toContain('--some-new-thing does not work with Codex.');
    expect(codexOptionRefusal({ teams: false })?.join(' ')).toContain('--no-teams does not work with Codex.');
    expect(codexOptionRefusal({ teams: true })?.join(' ')).toContain('--teams does not work with Codex.');
  });
});
