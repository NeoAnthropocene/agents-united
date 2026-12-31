import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { RegistryResolver } from '../src/core/registry.js';

/** The screens of the built CLI without a terminal: no questions, short answers, no stack trace. */

const cliPath = path.resolve(process.cwd(), 'dist/cli.js');
let root: string;
let workspace: string;
let home: string;

function agents(...args: string[]): { status: number | null; stdout: string; stderr: string; all: string } {
  return agentsOf(cliPath, ...args);
}

function agentsOf(cli: string, ...args: string[]): { status: number | null; stdout: string; stderr: string; all: string } {
  const res = spawnSync(process.execPath, [cli, ...args], {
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

  it('names a single item too', () => {
    agents('add', 'git-guardrails', '-y');
    expect(agents().stdout).toMatch(/This project\s+git-guardrails/);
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

describe('the help', () => {
  it('lists the commands of a user first and the checks last', () => {
    const help = agents('--help').stdout;
    const names = help.slice(help.indexOf('Commands:'), help.indexOf('For more info')).split('\n').slice(1)
      .map(line => /^  (\S+)/.exec(line)?.[1]).filter((name): name is string => !!name);
    expect(names.slice(0, 9)).toEqual(['add', 'list', 'update', 'remove', 'start', 'doctor', 'connect', 'init', 'find']);
    expect(names.slice(9).length).toBeGreaterThan(0);
    expect(names.slice(9).every(name => name.endsWith('-check'))).toBe(true);
  });
});

describe('the mode of add', () => {
  const MODES = 'operational, limited-operational or brainstorming';

  it('the help names all three', () => {
    expect(agents('add', '--help').stdout).toContain('operational | limited-operational | brainstorming');
  });

  it.each([[['--mode', 'nonsense', '-y']], [['--mode', 'nonsense', '--dry-run']]])('%j is refused before anything is written', async flags => {
    const res = agents('add', 'software-engineering', ...flags);
    expect(res.status, res.all).toBe(1);
    expect(res.all).toContain(`Error: nothing was changed. --mode takes ${MODES} (got "nonsense").`);
    expect(await fs.readdir(workspace)).toEqual([]);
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

describe('a department and a single item reach Claude Code', () => {
  it.each([
    ['git-guardrails', '.claude/skills/git-guardrails/SKILL.md', 'git-guardrails'],
    ['backend-architect', '.claude/agents/backend-architect.md', 'subagent-backend-architect'],
    ['domain:design', '.claude/skills/design-handoff-spec/SKILL.md', 'Design'],
  ])('%s: the result is a success and the file is there', async (name, file, title) => {
    const res = agents('add', name, '-y');
    expect(res.status, res.all).toBe(0);
    expect(res.stdout).toMatch(new RegExp(`✔ [^✔]*${title}[^✔]* is installed\\.`));
    expect(res.all).not.toContain('is installed without');
    expect(await fs.pathExists(path.join(workspace, file))).toBe(true);
  });

  it('a Skill that Claude Code does not support says so instead', () => {
    const res = agents('add', 'generative-ui', '-y');
    expect(res.status, res.all).toBe(0);
    const words = res.all.replace(/[\s│]+/g, ' ');
    expect(words).toContain('⚠ generative-ui is installed, but Claude Code does not support it.');
    expect(words).not.toContain('/reload-skills');
  });

  it('says which Bundle a department leaves out, and why', async () => {
    // The real registry has no such Bundle that people see: a copy of the package shows the template, so it stands for one.
    const pkg = path.join(root, 'package');
    for (const part of ['dist', 'registry', 'package.json']) await fs.copy(path.resolve(part), path.join(pkg, part));
    await fs.symlink(path.resolve('node_modules'), path.join(pkg, 'node_modules'), 'junction');
    const bundles = path.join(pkg, 'registry/bundles.json');
    const manifest = await fs.readJson(bundles);
    delete manifest.bundles['mock-organization-under-construction'].internal;
    await fs.writeJson(bundles, manifest);
    try {
      // A visible organization Bundle under construction keeps its badge in the catalogue.
      expect(agentsOf(path.join(pkg, 'dist/cli.js'), 'list').stdout).toContain('[Under Construction]');
      const res = agentsOf(path.join(pkg, 'dist/cli.js'), 'add', 'domain:organization', '-y');
      expect(res.status, res.all).toBe(0);
      expect(res.all.replace(/[\s│]+/g, ' ')).toContain('Left out: mock-organization-under-construction, which is under construction.');
    } finally {
      await fs.unlink(path.join(pkg, 'node_modules'));
    }
  });

  it('works for the home folder as for a project', async () => {
    expect(agents('add', 'git-guardrails', '-y', '-g').status).toBe(0);
    const file = path.join(home, '.claude/skills/git-guardrails/SKILL.md');
    expect(await fs.pathExists(file)).toBe(true);
    expect(agents('update', 'git-guardrails', '-g').status).toBe(0);
    expect(agents('remove', 'git-guardrails', '-g', '-y').status).toBe(0);
    expect(await fs.pathExists(file)).toBe(false);
  });
});

describe('a name that is spelled in another way', () => {
  it.each([['add', 'Git-Guardrails', 'git-guardrails'], ['add', 'git-guardrails/', 'git-guardrails'], ['add', 'Backend-Architect', 'subagent-backend-architect'],
    ['add', 'Software-Engineering', 'software-engineering'], ['remove', 'Git-Guardrails', 'git-guardrails'], ['update', 'GIT-GUARDRAILS\\', 'git-guardrails'], ['start', 'Software-Engineering/', 'software-engineering']])('%s %s suggests %s', async (command, typed, name) => {
    const res = agents(command, typed, ...(command === 'start' || command === 'update' ? [] : ['-y']));
    expect(res.status, res.all).toBe(1);
    expect(res.stdout).toContain(`Did you mean: ${name}`);
    expect(await fs.readdir(workspace)).toEqual([]);
  });
});

describe('a department that nobody knows', () => {
  it.each([['domain:software-engineering', 'domain:engineering'], ['domain:Engineerin', 'domain:engineering'], ['domain:zzzzzz', undefined]])('%s suggests %s and names all', async (typed, name) => {
    const res = agents('add', typed, '-y');
    expect(res.status, res.all).toBe(1);
    if (name) expect(res.stdout).toContain(`Did you mean: ${name}`);
    else expect(res.stdout).not.toContain('Did you mean');
    const words = res.stdout.replace(/[\s│]+/g, ' ');
    expect(words).toContain('Departments: domain:universal, domain:engineering, domain:architecture,');
    expect(words).not.toContain('domain:contributor');
    expect(await fs.readdir(workspace)).toEqual([]);
  });

  it('every department that is named can be added', async () => {
    const named = agents('add', 'domain:zzzzzz', '-y').stdout.replace(/[\s│]+/g, ' ').match(/Departments: ([^└]+)/)![1]!.trim().split(', ');
    expect(named.length).toBeGreaterThan(5);
    const registry = new RegistryResolver();
    for (const name of named) expect((await registry.resolve(name)).targetBundle).toBe(name);
  });
});

describe('a single item and the Bundle that brings it', () => {
  it.each([[['--dry-run']], [['-y']]])('remove names the Bundle and changes nothing %j', async flags => {
    agents('add', 'software-engineering', '-y');
    const res = agents('remove', 'backend-architect', ...flags);
    expect(res.status, res.all).toBe(1);
    expect(res.stdout).toContain('subagent-backend-architect is part of Software Engineering Team');
    expect(res.stdout).toContain('agents remove software-engineering');
    expect(res.stdout.trimEnd().split('\n').at(-1)).toMatch(/^└ {2}Error: nothing was changed\.$/);
    expect(await fs.pathExists(path.join(workspace, '.claude/agents/backend-architect.md'))).toBe(true);
  });

  it('add does not mix the native package and translated copies', () => {
    agents('add', 'git-guardrails', '-y');
    const res = agents('add', 'handoff', '--no-native', '-y');
    expect(res.status, res.all).toBe(1);
    expect(res.all).toContain('would leave this install mixed');
    expect(agents('add', 'git-guardrails', '--no-native', '-y').status).toBe(0);
  });

  it('update works for an item that was also added on its own', () => {
    agents('add', 'software-engineering', '-y');
    agents('add', 'git-guardrails', '-y');
    const res = agents('update', 'git-guardrails');
    expect(res.status, res.all).toBe(0);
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
  it.each([['git-guardrails'], ['universal-skills']])('%s: no start in the result, the first screen or doctor, and start refuses', name => {
    const added = agents('add', name, '-y');
    expect(added.status, added.all).toBe(0);
    for (const res of [added, agents(), agents('doctor')]) expect(res.all).not.toContain(`agents start ${name}`);
    for (const flags of [['--dry-run'], []]) {
      const res = agents('start', name, '--host', 'claude', ...flags);
      expect(res.status, res.all).toBe(1);
      if (flags.length > 0 && name === 'universal-skills') expect(res.all.replace(/[\s│└]+/g, ' ')).toMatch(/has no lead .*agents add /);
    }
  });

  it.each([['engineering', 'orchestrator-engineering'], ['design', 'orchestrator-design'], ['architecture', 'orchestrator-system-architecture']])('domain:%s opens %s, and the screens say so', (name, lead) => {
    const added = agents('add', `domain:${name}`, '-y');
    expect(added.stdout).toContain(`agents start domain:${name}`);
    expect(added.stdout).toMatch(new RegExp(`Lead +${lead}`));
    for (const res of [agents(), agents('doctor')]) expect(res.all).toContain(`agents start domain:${name}`);
    const start = agents('start', `domain:${name}`, '--dry-run');
    expect(start.status, start.all).toBe(0);
    expect(start.stdout).toContain(`Opens ${lead}, the lead of this department.`);
    expect(start.stdout).toContain(`--agent ${lead}`);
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

describe('-t for a harness that is not offered yet', () => {
  const REFUSAL = 'Codex is TBA: it is not available yet';

  it.each<[string, string[]]>([
    ['update', ['update', '-t', 'codex']],
    ['update by name', ['update', 'software-engineering', '-t', 'codex']],
    ['remove', ['remove', '-t', 'codex']],
  ])('%s is answered as add answers it where nothing of it is installed', (_name, args) => {
    expect(agents('add', 'software-engineering', '-y').status).toBe(0);
    const added = agents('add', 'software-engineering', '-t', 'codex');
    const res = agents(...args);
    expect(added.status).toBe(1);
    expect(res.status, res.all).toBe(1);
    expect(res.all).toContain(REFUSAL);
    expect(res.all).not.toContain('No installed packages found');
  });
});

describe('doctor and a settings file that is not valid JSON', () => {
  it('names the file in one warning, not again for the team limit', async () => {
    expect(agents('add', 'software-engineering', '-y', '--session-guard').status).toBe(0);
    await fs.writeFile(path.join(workspace, '.claude/settings.json'), '{ // mine');
    const res = agents('doctor').all.replace(/\s+/g, ' ');
    expect(res).toContain('Session guard not wired: .claude/settings.json is not valid JSON');
    expect(res).not.toContain("leads' team limit in");
    // Not the number of all warnings: a computer without Claude Code has one more.
    expect(res.split('settings.json is not valid JSON')).toHaveLength(2);
  });
});
