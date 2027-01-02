import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';
import { ADD_ANTIGRAVITY, ADD_CLAUDE, ADD_CODEX, CODEX_RECORD, LEAD_FILE, ROLE, useCli } from './helpers/codex-cli.js';
import { tree } from './helpers/codex-project.js';

/** ADR 0156 — every command treats a project with a Codex record correctly. Run through the built program. */

const box = useCli();
const at = (rel: string): string => path.join(box.dir, rel);
const has = (rel: string): Promise<boolean> => fs.pathExists(at(rel));

/** A sentence that treats the folder as if nothing were installed, or offers a first install. */
const EMPTY = /nothing installed|Nothing is installed here|No agents or bundles installed|No installed packages found|Start here|Set up a team|add a Bundle \(/i;

describe('add', () => {
  it('installs the native package and says how to begin', async () => {
    const run = box.agents(...ADD_CODEX);
    expect(run.status).toBe(0);
    expect(run.all).toContain('Software Engineering Team is installed.');
    expect(run.all).toContain('software-engineering-lead');
    expect(run.all).toContain('agents start software-engineering --host codex');
    expect(run.all).not.toMatch(/main library|Main library|MCP server/);
    expect(await has(CODEX_RECORD)).toBe(true);
    expect(await has(ROLE)).toBe(true);
    expect(await has('AGENTS.md')).toBe(false);
    expect(await has('.agents/agents-universe.json')).toBe(false);
  });

  it('a dry run writes nothing', async () => {
    const run = box.agents(...ADD_CODEX, '--dry-run');
    expect(run.status).toBe(0);
    expect(run.all).toContain(ROLE);
    expect(await tree(box.dir)).toEqual([]);
  });

  it('shows the warnings of the engine', async () => {
    await fs.outputFile(at('.codex/agents/mine.toml'), 'not = [toml');
    const run = box.agents(...ADD_CODEX);
    expect(run.status).toBe(0);
    expect(run.all).toContain('.codex/agents/mine.toml could not be read as a role file');
  });

  it('--no-native is the old row, and a plain add stays on it', async () => {
    const first = box.agents(...ADD_CODEX, '--no-native');
    expect(first.status).toBe(0);
    expect(await has('AGENTS.md')).toBe(true);
    expect(await has(CODEX_RECORD)).toBe(false);
    const again = box.agents(...ADD_CODEX);
    expect(again.status).toBe(0);
    expect(await has(CODEX_RECORD)).toBe(false);
  });

  it('--no-native over the native package is refused', async () => {
    box.agents(...ADD_CODEX);
    const before = await tree(box.dir);
    const run = box.agents(...ADD_CODEX, '--no-native');
    expect(run.status).toBe(1);
    expect(run.all).toContain('agents remove software-engineering -t codex');
    expect(await tree(box.dir)).toEqual(before);
  });

  it.each([
    ['-t', ['-t', 'claude,codex']],
    ['--fanout', ['--fanout', 'codex']],
    ['-t with --fanout', ['-t', 'agents', '--fanout', 'codex']],
  ])('codex beside another harness by %s is refused before anything', async (_name, flags) => {
    const run = box.agents('add', 'software-engineering', ...flags, '--allow-tba-hosts', '-y');
    expect(run.status).toBe(1);
    expect(run.all).toContain('installed on its own');
    expect(run.all).toContain('agents add software-engineering -t codex --allow-tba-hosts');
    expect(run.all).not.toContain('Added .agents/');
    expect(await tree(box.dir)).toEqual([]);
  });

  it.each([
    [['add', 'frontend', '-t', 'codex'], 'exists for the Bundle software-engineering only'],
    [['add', 'software-engineering', '-t', 'codex', '-g'], 'for one project'],
  ])('%j is refused and names --no-native', async (args, said) => {
    const run = box.agents(...args, '--allow-tba-hosts', '-y');
    expect(run.status).toBe(1);
    expect(run.all).toContain(said);
    expect(run.all).toContain('--no-native');
    expect(await tree(box.dir)).toEqual([]);
    expect((await tree(box.home)).filter(line => !/^(dir|file) bin\b/.test(line))).toEqual([]);
  });

  it('without the TBA switch codex is refused as before', async () => {
    const run = box.agents('add', 'software-engineering', '-t', 'codex', '-y');
    expect(run.status).toBe(1);
    expect(run.all).toContain('Codex is TBA');
    expect(await tree(box.dir)).toEqual([]);
  });

  it.each([
    ['--permission-preset', ['--permission-preset']],
    ['--permission-preset', ['--permission-preset', 'build']],
    ['--plugin', ['--plugin']],
  ])('%s %j belongs to Claude Code and is refused before anything', async (option, flags) => {
    const run = box.agents(...ADD_CODEX, ...flags);
    expect(run.status).toBe(1);
    expect(run.all).toContain(`Error: nothing was changed. ${option} belongs to Claude Code`);
    expect(await tree(box.dir)).toEqual([]);
  });

  it.each(['local', 'user'])('--session-guard %s is refused in one sentence before anything', async where => {
    const run = box.agents(...ADD_CODEX, '--session-guard', where);
    expect(run.status).toBe(1);
    expect(run.all).toContain('Error: nothing was changed. The places local and user exist for Claude Code only; for Codex write --session-guard.');
    expect(await tree(box.dir)).toEqual([]);
  });

  it.each([[['--session-guard']], [['--session-guard', 'project']]])('%j is accepted', async flags => {
    const run = box.agents(...ADD_CODEX, ...flags);
    expect(run.status, run.all).toBe(0);
    expect(await has(CODEX_RECORD)).toBe(true);
  });

  it.each(['--no-plugin', '--no-session-guard', '--no-permission-preset'])('%s is harmless and stays accepted', async flag => {
    const run = box.agents(...ADD_CODEX, flag);
    expect(run.status, run.all).toBe(0);
    expect(await has(CODEX_RECORD)).toBe(true);
  });

  it('with --no-native these options are as before', async () => {
    const run = box.agents(...ADD_CODEX, '--no-native', '--plugin', '--session-guard');
    expect(run.status, run.all).toBe(0);
    expect(run.all).not.toContain('belongs to Claude Code');
  });

  it.each(['--session-guard', '--permission-preset', '--plugin'])('init does not take %s at all', async flag => {
    const run = box.agents('init', '-t', 'codex', '--allow-tba-hosts', flag);
    expect(run.status).not.toBe(0);
    expect(await tree(box.dir)).toEqual([]);
  });

  it('init takes the same road', async () => {
    const run = box.agents('init', '-t', 'codex', '--allow-tba-hosts');
    expect(run.status).toBe(0);
    expect(run.all).toContain('agents start software-engineering --host codex');
    expect(await has(CODEX_RECORD)).toBe(true);
    expect(await has('AGENTS.md')).toBe(false);
  });

  it('init refuses codex beside another harness', async () => {
    const run = box.agents('init', '-t', 'claude,codex', '--allow-tba-hosts');
    expect(run.status).toBe(1);
    expect(run.all).toContain('installed on its own');
    expect(await tree(box.dir)).toEqual([]);
  });

  it('with no -t a Codex-only project is not given a second install unasked', async () => {
    box.agents(...ADD_CODEX);
    const before = await tree(box.dir);
    const run = box.agents('add', 'software-engineering', '-y');
    expect(run.status).toBe(1);
    expect(run.all).toContain('for Codex only, which is TBA');
    expect(await tree(box.dir)).toEqual(before);
  });
});

describe('a project with only a Codex record', () => {
  it('no command that --help lists crashes or says nothing is installed', () => {
    box.agents(...ADD_CODEX);
    const help = box.agents('--help');
    const commands = [...new Set([...help.all.matchAll(/\$ agents-universe ([a-z-]+) --help|^\s*([a-z-]+)(?= )/gm)].map(m => m[1] ?? m[2]).filter(Boolean))];
    expect(commands).toEqual(expect.arrayContaining(['add', 'list', 'update', 'remove', 'start', 'doctor', 'connect', 'init', 'find']));
    const calls: Record<string, string[]> = {
      add: ['add', 'software-engineering', '-y'],
      list: ['list'],
      update: ['update', '-y'],
      remove: ['remove'],
      start: ['start', 'software-engineering'],
      doctor: ['doctor', '--no-repair'],
      connect: ['connect'],
      init: ['init'],
      find: ['find', 'review'],
    };
    const runs = commands.filter(command => !command.endsWith('-check')).map(command => {
      const run = box.agents(...calls[command]!);
      return { command, run };
    });
    for (const { command, run } of [...runs, { command: '(none)', run: box.agents() }]) {
      expect(run.status, `${command}: ${run.all}`).toBeLessThan(2);
      expect(run.all, command).not.toMatch(/\bat .+:\d+:\d+|TypeError|ReferenceError/);
      expect(run.all, command).not.toMatch(EMPTY);
    }
  });

  it('plain agents names the team and how to begin', () => {
    box.agents(...ADD_CODEX);
    const run = box.agents();
    expect(run.all).toContain('This project Software Engineering');
    expect(run.all).toContain('Start it: agents start software-engineering --host codex');
  });

  // No Codex is on this computer's PATH: the checks of the install pass, and the search for the program says so.
  it.each([[[]], [['--host', 'codex']], [['--dry-run']]])('start %j opens the Codex lane', flags => {
    box.agents(...ADD_CODEX);
    const run = box.agents('start', 'software-engineering', ...flags);
    expect(run.status).toBe(1);
    expect(run.all).toContain('Codex was not found on PATH.');
    expect(run.all).not.toContain('not installed in');
  });

  it('start --host claude starts no Codex', () => {
    box.agents(...ADD_CODEX);
    const run = box.agents('start', 'software-engineering', '--host', 'claude');
    expect(run.status).toBe(1);
    expect(run.all).not.toContain('Codex was not found');
  });

  it('connect names the command for Codex', () => {
    box.agents(...ADD_CODEX);
    const run = box.agents('connect');
    expect(run.status).toBe(1);
    expect(run.all).toContain('The team here is for Codex. Run: agents connect --host codex');
    expect(run.all).not.toContain('Nothing is installed');
  });

  it.each([[['figma']], [['figma', 'context7', '-y']], [['figma', '--dry-run']]])('connect %j names the command for Codex with the typed names', async args => {
    box.agents(...ADD_CODEX);
    const before = await tree(box.dir);
    const run = box.agents('connect', ...args);
    expect(run.status).toBe(1);
    expect(run.all).toContain(`The team here is for Codex. Run: agents connect --host codex ${args.filter(arg => !arg.startsWith('-')).join(' ')}`);
    expect(await tree(box.dir)).toEqual(before);
  });

  it('connect with --host claude and names goes to Claude Code', () => {
    box.agents(...ADD_CODEX);
    const run = box.agents('connect', 'figma', '--host', 'claude', '--dry-run');
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain('[DRY RUN] Nothing was run.');
    expect(run.all).not.toContain('The team here is for Codex');
  });

  it('update takes the record, and says for which harness', async () => {
    box.agents(...ADD_CODEX);
    await fs.remove(at(ROLE));
    const run = box.agents('update', '-y');
    expect(run.status).toBe(0);
    expect(run.all).toContain('Software Engineering Team (Codex)');
    expect(await has(ROLE)).toBe(true);
  });

  it('update names the file that the user edited', async () => {
    box.agents(...ADD_CODEX);
    await fs.appendFile(at(ROLE), '# mine\n');
    const run = box.agents('update', '-y');
    expect(run.all).toContain(`User modifications detected in projection ${ROLE}`);
    const forced = box.agents('update', '-y', '--force');
    expect(forced.status).toBe(0);
    expect(forced.all).toContain('.agents-universe-backup');
    expect(await fs.readFile(at(ROLE), 'utf8')).not.toContain('# mine');
  });

  it('update -t claude does not say that nothing is installed', () => {
    box.agents(...ADD_CODEX);
    const run = box.agents('update', '-t', 'claude', '-y');
    expect(run.all).toContain('The install here is for Codex');
    expect(run.all).not.toMatch(EMPTY);
  });

  it('update --fanout claude says how to add Claude Code instead', async () => {
    box.agents(...ADD_CODEX);
    const before = await tree(box.dir);
    const run = box.agents('update', '--fanout', 'claude', '--force', '-y');
    expect(run.status).toBe(1);
    expect(run.all).toContain('agents add software-engineering -t claude');
    expect(await tree(box.dir)).toEqual(before);
  });

  it.each(['--session-guard', '--no-session-guard'])('update %s reaches the Codex install', flag => {
    box.agents(...ADD_CODEX);
    const run = box.agents('update', flag, '-y');
    expect(run.status, run.all).toBe(0);
    expect(run.all).not.toMatch(/belongs to Claude Code|No installed package|team, in headless runs/);
  });

  it.each([[['--session-guard', 'local']], [['-t', 'codex', '--session-guard', 'user']]])('update %j with Codex alone is refused in one sentence', async flags => {
    box.agents(...ADD_CODEX);
    const before = await tree(box.dir);
    const run = box.agents('update', ...flags, '-y');
    expect(run.status).toBe(1);
    expect(run.all).toContain('Error: nothing was changed. The places local and user exist for Claude Code only; for Codex write --session-guard.');
    expect(await tree(box.dir)).toEqual(before);
  });

  it('update --session-guard local beside Claude Code goes to Claude Code and says that Codex was left', async () => {
    box.agents(...ADD_CLAUDE);
    box.agents(...ADD_CODEX);
    const run = box.agents('update', '--session-guard', 'local', '-y');
    expect(run.status, run.all).toBe(0);
    expect(run.all.replace(/[\s│]+/g, ' ')).toContain('The Codex guard switch was left as it is: local and user are places of Claude Code.');
    expect(await has('.claude/settings.local.json')).toBe(true);
  });

  it('remove without -t takes it out and says for which harness', async () => {
    box.agents(...ADD_CODEX);
    const run = box.agents('remove', 'software-engineering', '-y');
    expect(run.status).toBe(0);
    expect(run.all).toContain('for Codex');
    expect(await tree(box.dir)).toEqual([]);
  });

  it('remove of an edited file needs --force, which saves it', async () => {
    box.agents(...ADD_CODEX);
    await fs.appendFile(at(ROLE), '# mine\n');
    const refused = box.agents('remove', 'software-engineering', '-y');
    expect(refused.status).toBe(1);
    expect(refused.all).toContain('--force');
    const run = box.agents('remove', 'software-engineering', '-y', '--force');
    expect(run.status).toBe(0);
    expect(run.all).toContain('.agents-universe-backup');
  });

  it('remove of a Skill of the package names the Bundle', () => {
    box.agents(...ADD_CODEX);
    const run = box.agents('remove', 'git-guardrails', '-y');
    expect(run.status).toBe(1);
    expect(run.all).toContain('git-guardrails is part of Software Engineering');
    expect(run.all).toContain('agents remove software-engineering');
  });

  it('remove -t claude does not say that nothing is installed', () => {
    box.agents(...ADD_CODEX);
    const run = box.agents('remove', 'software-engineering', '-t', 'claude', '-y');
    expect(run.status).toBe(1);
    expect(run.all).not.toMatch(EMPTY);
  });
});

describe('Claude Code and Codex side by side', () => {
  const both = (): void => {
    box.agents(...ADD_CLAUDE);
    box.agents(...ADD_CODEX);
  };

  it('update without -t treats both and says so', async () => {
    both();
    const run = box.agents('update', '-y');
    expect(run.status).toBe(0);
    expect(run.all).toContain('Software Engineering Team (Claude Code)');
    expect(run.all).toContain('Software Engineering Team (Codex)');
  });

  it.each([['codex', '(Codex)', '(Claude Code)'], ['claude', undefined, '(Codex)']])('update -t %s takes only that one', (target, said, not) => {
    both();
    const run = box.agents('update', '-t', target, '-y');
    expect(run.status).toBe(0);
    if (said) expect(run.all).toContain(said);
    expect(run.all).not.toContain(not);
    expect(run.all).toContain('update for 1 package');
  });

  it('update --fanout claude --force does not stumble over the Codex record', () => {
    both();
    const run = box.agents('update', '--fanout', 'claude', '--force', '-y');
    expect(run.status, run.all).toBe(0);
  });

  it('remove without -t takes both', async () => {
    both();
    const run = box.agents('remove', 'software-engineering', '-y');
    expect(run.status).toBe(0);
    expect(run.all).toContain('for Claude Code and Codex');
    expect(await has(CODEX_RECORD)).toBe(false);
    expect(await has('.claude/agents')).toBe(false);
    expect(await has(LEAD_FILE)).toBe(false);
  });

  it.each([['codex', 'Codex'], ['claude', 'Claude Code']])('remove -t %s takes only that one', async (target, name) => {
    both();
    const run = box.agents('remove', 'software-engineering', '-t', target, '-y');
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain(`for ${name}`);
    expect(await has(CODEX_RECORD)).toBe(target !== 'codex');
    expect(await has('.claude/.agents-universe/agents-universe.json')).toBe(target !== 'claude');
  });

  it('connect with names goes to Claude Code as before', () => {
    both();
    const run = box.agents('connect', 'figma', '--dry-run');
    expect(run.status, run.all).toBe(0);
    expect(run.all).not.toContain('The team here is for Codex');
  });

  it('start works for Claude Code as before', () => {
    both();
    const run = box.agents('start', 'software-engineering', '--dry-run');
    expect(run.all).toContain('Claude Activation Plan');
    expect(run.all).not.toContain('Codex');
  });

  it('start --host codex is Codex', () => {
    both();
    const run = box.agents('start', 'software-engineering', '--host', 'codex');
    expect(run.status).toBe(1);
    expect(run.all).toContain('Codex was not found on PATH.');
  });
});

describe('Antigravity and Codex side by side', () => {
  it('remove without -t takes both, and no file is counted as kept and deleted', async () => {
    box.agents(...ADD_ANTIGRAVITY);
    box.agents(...ADD_CODEX);
    const dry = box.agents('remove', 'software-engineering', '--dry-run', '-y');
    expect(dry.all).toMatch(/Would delete \d+ and keep 0/);
    const run = box.agents('remove', 'software-engineering', '-y');
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain('for Antigravity and Codex');
    expect(run.all).toMatch(/0 kept/);
    expect(await has(LEAD_FILE)).toBe(false);
  });

  it('remove -t codex keeps what the other one names, and says why', async () => {
    box.agents(...ADD_ANTIGRAVITY);
    box.agents(...ADD_CODEX);
    const run = box.agents('remove', 'software-engineering', '-t', 'codex', '-y');
    expect(run.status, run.all).toBe(0);
    expect(run.all).toContain('still used by the other install here');
    expect(run.all).not.toContain('still owned by: ');
    expect(await has(CODEX_RECORD)).toBe(false);
  });
});

describe('a Codex record that cannot be read', () => {
  const SENTENCE = `The Codex record ${CODEX_RECORD} cannot be read, so run: agents doctor`;
  const breakRecord = (): Promise<void> => fs.outputFile(at(CODEX_RECORD), '{ broken');

  it.each([
    [[], 0],
    [['list'], 0],
    [['update', '-y'], 1],
    [['update', 'software-engineering', '-y'], 1],
    [['remove'], 1],
    [['remove', 'software-engineering', '-y'], 1],
    [['start', 'software-engineering', '--host', 'claude'], 1],
    [['connect'], 1],
    [['connect', 'figma', '--dry-run'], 1],
    [['connect', '--host', 'claude'], 1],
  ])('%j says so, names doctor and writes nothing', async (args, status) => {
    await breakRecord();
    const before = await tree(box.dir);
    const run = box.agents(...args);
    expect(run.all).toContain(SENTENCE);
    expect(run.status, run.all).toBe(status);
    expect(run.all).not.toMatch(EMPTY);
    expect(await tree(box.dir)).toEqual(before);
  });

  it('list --json stays JSON', async () => {
    await breakRecord();
    expect(box.agents('list', '--json').all).not.toContain('cannot be read');
  });

  it('with another install the commands answer as before, and update says that it passes this one over', async () => {
    box.agents(...ADD_CLAUDE);
    await breakRecord();
    for (const args of [[], ['list'], ['connect', '--dry-run']]) {
      const run = box.agents(...args);
      expect(run.all, args.join(' ')).not.toContain('cannot be read');
    }
    const update = box.agents('update', '--dry-run', '-y');
    expect(update.all).toContain(SENTENCE);
    expect(/Would update 1 packages in (.*)/.exec(update.all)?.[1]).not.toContain('.codex');
  });
});

describe('an Antigravity record that cannot be read', () => {
  it.each([
    ['remove', 'software-engineering', '-t', 'codex', '-y'],
    ['remove', 'software-engineering', '-t', 'codex', '--dry-run'],
    ['remove', 'software-engineering', '-y'],
    ['remove', 'software-engineering', '--dry-run'],
    ['update', '-t', 'codex', '-y'],
    ['update', '-y'],
  ])('%s %s %s %s stops, names the file and changes nothing', async (...args) => {
    box.agents(...ADD_ANTIGRAVITY);
    box.agents(...ADD_CODEX);
    await fs.writeFile(at('.agents/agents-universe.json'), '<<<<<<< ours\n');
    const before = await tree(box.dir);
    const run = box.agents(...args);
    expect(run.all).toContain('.agents/agents-universe.json cannot be read');
    expect(run.status).toBe(1);
    expect(await tree(box.dir)).toEqual(before);
  });
});

describe('without a Codex record', () => {
  it('start --host codex names the install, and connect says what it said before', () => {
    expect(box.agents('connect').all).toContain('Nothing is installed here for Claude Code yet. Run: agents add');
    box.agents(...ADD_CLAUDE);
    const run = box.agents('start', 'software-engineering', '--host', 'codex');
    expect(run.all).toContain('Install it: agents add software-engineering -t codex --allow-tba-hosts');
    expect(run.status).toBe(1);
  });
});
