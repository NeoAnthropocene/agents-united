import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

/** The screens of the built CLI without a terminal: no questions, short answers, no stack trace. */

const cliPath = path.resolve(process.cwd(), 'dist/cli.js');
let root: string;
let workspace: string;
let home: string;

function agents(...args: string[]): { status: number | null; stdout: string; stderr: string; all: string } {
  const res = spawnSync(process.execPath, [cliPath, ...args], {
    cwd: workspace,
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata'), FORCE_COLOR: '0', NO_COLOR: '1' },
  });
  const clean = (text: string): string => text.replace(/\x1B\[[0-9;?]*[a-zA-Z]/g, '');
  const stdout = clean(res.stdout);
  const stderr = clean(res.stderr);
  return { status: res.status, stdout, stderr, all: stdout + stderr };
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'tui-screens-'));
  workspace = path.join(root, 'ws');
  home = path.join(root, 'home');
  await fs.ensureDir(workspace);
  await fs.ensureDir(home);
});

afterEach(async () => {
  await fs.remove(root);
});

describe('agents alone', () => {
  it('shows the first screen in an empty folder and writes nothing', async () => {
    const res = agents();
    expect(res.status, res.all).toBe(0);
    expect(res.stdout).toMatch(/This project\s+nothing installed yet/);
    expect(res.stdout).toContain('Start here: agents add');
    expect(await fs.readdir(workspace)).toEqual([]);
  });

  it('names the installed Bundle and how to start it', () => {
    expect(agents('add', 'software-engineering', '-y').status).toBe(0);
    const res = agents();
    expect(res.stdout).toMatch(/This project\s+Software Engineering Team/);
    expect(res.stdout).toContain('Start it: agents start software-engineering');
  });
});

describe('a mistyped command or option', () => {
  it.each<[string[], string[]]>([
    [['instal'], ['Unknown command: instal', 'Did you mean: agents add', 'All commands: agents --help']],
    [['--nope'], ['Unknown option --nope.', 'See the options: agents --help']],
    [['add', '--nope'], ['Unknown option --nope.', 'See the options: agents add --help']],
    [['start'], ['agents start needs the name of a Bundle.', 'Nothing here can be started yet. Run: agents add']],
    [['add', '--target'], ['--target needs a value.', 'See the options: agents add --help']],
  ])('%j is answered on stderr with exit 1', (args, lines) => {
    const res = agents(...args);
    expect(res.status, res.all).toBe(1);
    for (const line of lines) expect(res.stderr).toContain(line);
    expect(res.all).not.toMatch(/CACError|\n\s+at /);
  });

  it('add without a name and without a terminal names the command', async () => {
    const res = agents('add');
    expect(res.status, res.all).toBe(1);
    expect(res.all).toContain('agents add software-engineering');
    expect(res.all).toContain('agents list');
    expect(res.all).not.toContain('ERR_TTY_INIT_FAILED');
    expect(await fs.readdir(workspace)).toEqual([]);
  });

  it.each([[[] as string[]], [['-y']]])('remove without a name %j is an error with the command', flags => {
    const res = agents('remove', ...flags);
    expect(res.status, res.all).toBe(1);
    expect(res.all).toContain('agents remove software-engineering');
  });
});

describe('the result of add and init', () => {
  it.each([[['add', 'software-engineering', '-y']], [['init']]])('%j says what is there and what comes next', args => {
    const res = agents(...args);
    expect(res.status, res.all).toBe(0);
    for (const text of ['Installed in this project', 'Software Engineering Team', 'Next step', 'agents start software-engineering',
      '✔ Software Engineering Team is installed.']) expect(res.stdout).toContain(text);
    expect(res.stdout).toMatch(/Files\s+\d+ in \.claude\//);
    expect(res.stdout).not.toContain('Installation Success');
    expect(res.stdout).not.toContain('Installed Files');
  });

  it('prints the real name of a Bundle that was typed as an alias', () => {
    const res = agents('add', 'engineering', '-y');
    expect(res.status, res.all).toBe(0);
    expect(res.stdout).toContain('agents start software-engineering');
    expect(res.stdout).not.toContain('agents start engineering');
    expect(agents('update', 'engineering', '-y').status).toBe(0);
    expect(agents('remove', 'engineering', '-y').stdout).toContain('Removed "software-engineering"');
  });
});

describe('Skills that Claude Code cannot see', () => {
  // Without a Bundle definition the installer writes Skills to the install record only.
  it.each([
    ['a single Skill', 'git-guardrails', /the Skill of this install/, /agents add software-engineering/],
    ['a whole department', 'domain:engineering', /the \d+ Skills of this install/, /one by one, for example: agents add software-engineering/],
  ])('%s: the result says so instead of a success', async (_what, name, sentence, way) => {
    const res = agents('add', name, '-y');
    expect(res.status, res.all).toBe(0);
    const words = res.all.replace(/[\s│]+/g, ' ');
    expect(await fs.pathExists(path.join(workspace, '.claude', 'skills'))).toBe(false);
    expect(words).toMatch(sentence);
    expect(words).toMatch(way);
    expect(words).not.toMatch(/✔ [^✔]* is installed\./);
    expect(words).not.toContain('/reload-skills');
    expect(words).not.toMatch(/Skills \d+/);
  });
});

describe('remove of what is not installed', () => {
  it.each([[['--dry-run']], [[] as string[]], [['-y']]])('is an error and lists what is there %j', flags => {
    agents('add', 'universal-skills', '-y');
    const res = agents('remove', 'product-design', ...flags);
    expect(res.status, res.all).toBe(1);
    expect(res.stdout).toContain('product-design is not installed in this project.');
    expect(res.stdout).toContain('Installed here: universal-skills');
    expect(res.stdout).not.toMatch(/Would delete|agents add/);
  });

  it.each([['your home folder', ['-g'], [] as string[], 'agents remove universal-skills -g'], ['this project', [], ['-g'], 'agents remove universal-skills']])(
    'names the way when it is only installed in %s', (place, there, here, way) => {
      expect(agents('add', 'universal-skills', '-y', ...there).status).toBe(0);
      const res = agents('remove', 'universal-skills', '--dry-run', ...here);
      expect(res.status, res.all).toBe(1);
      expect(res.stdout).toMatch(new RegExp(`It is installed in ${place}: ${way}\\s*$`, 'm'));
    });
});

describe('remove of an edited file of the main library', () => {
  it('a dry run refuses as the real run does, and says what --force does', async () => {
    agents('add', 'universal-skills', '--canonical-store', '--copy', '-y');
    const skills = path.join(workspace, '.agents/skills');
    const file = path.join(skills, (await fs.readdir(skills))[0]!, 'SKILL.md');
    expect((await fs.lstat(path.dirname(file))).isSymbolicLink()).toBe(false);
    await fs.appendFile(file, '\nmine\n');

    const dry = agents('remove', 'universal-skills', '--dry-run');
    expect(dry.status, dry.all).toBe(1);
    expect(dry.stdout).toContain('has user modifications. Use --force');
    expect(dry.stdout).not.toContain('Would delete');
    const real = agents('remove', 'universal-skills');
    expect(real.status, real.all).toBe(1);
    expect(real.stdout).toContain('has user modifications. Use --force');
    expect(agents('remove', 'universal-skills', '--dry-run', '--force').stdout).toMatch(/Would delete [1-9]/);
  });
});

describe('the start command is printed only where it works', () => {
  it.each([['domain:design'], ['universal-skills']])('%s: no start in the result, the first screen or doctor, and start refuses', name => {
    const added = agents('add', name, '-y');
    expect(added.status, added.all).toBe(0);
    for (const res of [added, agents(), agents('doctor')]) expect(res.all).not.toContain(`agents start ${name}`);
    for (const flags of [['--dry-run'], []]) {
      const res = agents('start', name, '--host', 'claude', ...flags);
      expect(res.status, res.all).toBe(1);
      if (flags.length > 0) expect(res.all.replace(/[\s│└]+/g, ' ')).toMatch(/has no lead .*agents add /);
    }
  });

  it('a department whose lead is there keeps it, and its dry run is good', () => {
    expect(agents('add', 'domain:engineering', '-y').stdout).toContain('agents start domain:engineering');
    expect(agents('start', 'domain:engineering', '--dry-run').status).toBe(0);
  });
});

describe('update of an item inside an installed Bundle', () => {
  it.each([['git-guardrails', []], ['orchestrator-engineering', []], ['git-guardrails', ['-g']]] as [string, string[]][])('%s %j: names the Bundle and the command', (name, flags) => {
    agents('add', 'software-engineering', '-y', ...flags);
    const res = agents('update', name, ...flags);
    expect(res.status, res.all).toBe(1);
    expect(res.stdout).toContain(`${name} is part of Software Engineering Team`);
    expect(res.stdout).toContain(`agents update software-engineering${flags.length > 0 ? ' -g' : ''}`);
    expect(res.stdout).not.toContain('up to date');
  });
});

describe('update and start with a name that is not there', () => {
  it.each([['update'], ['start'], ['remove']])('%s: the lines stand in the frame, which is closed', command => {
    const res = agents(command, 'foo');
    expect(res.status).toBe(1);
    expect(res.stdout).toContain('│  "foo" is not a Bundle, agent, Skill or workflow.');
    expect(res.stdout).toContain('│  Look for it: agents find foo');
    expect(res.stdout.trimEnd().split('\n').at(-1)).toMatch(/^└ {2}Error: nothing was (changed|started)\.$/);
  });

  it.each([[[] as string[]], [['-y']]])('update of an unknown name %j', flags => {
    const res = agents('update', 'foo', ...flags);
    expect(res.status, res.all).toBe(1);
    expect(res.stdout).toContain('"foo" is not a Bundle, agent, Skill or workflow.');
    expect(res.stdout).not.toContain('up to date');
  });

  it('update of a Bundle that is not installed, beside one that is', () => {
    agents('add', 'software-engineering', '-y');
    const res = agents('update', 'product-design', '-y');
    expect(res.status, res.all).toBe(1);
    expect(res.stdout).toContain('product-design is not installed in this project.');
    expect(res.stdout).toContain('Install it: agents add product-design');
    expect(res.stdout).toContain('Installed here: software-engineering');
  });

  it('a mistyped short name leads to the real name of its Bundle', () => {
    const res = agents('start', 'desing', '--dry-run');
    expect(res.status).toBe(1);
    expect(res.all).toContain('Did you mean: product-design');
  });

  it('start of an unknown name', () => {
    const res = agents('start', 'software-enginering', '--dry-run');
    expect(res.status, res.all).toBe(1);
    expect(res.stdout).toContain('Did you mean: software-engineering');
  });
});
