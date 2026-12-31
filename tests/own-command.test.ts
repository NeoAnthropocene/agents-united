import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { asTyped, typedCommand } from '../src/core/own-command.js';
import { renderFirstScreen } from '../src/core/entry-view.js';
import { renderInstallResult, type InstallResultInput } from '../src/core/install-view.js';

/** The screens name the command as this person can type it. */

const NPX = 'npx agents-universe';

describe('typedCommand', () => {
  it.each<[string, NodeJS.ProcessEnv, string, string]>([
    ['an installed command', {}, '/usr/lib/node_modules/agents-universe/dist/cli.js', 'agents'],
    ['a package that npx fetched', {}, 'C:\\Users\\u\\AppData\\Local\\npm-cache\\_npx\\1a2b\\node_modules\\agents-universe\\dist\\cli.js', NPX],
    ['npx in a project', { npm_lifecycle_event: 'npx', npm_lifecycle_script: 'agents-universe' }, '/w/node_modules/agents-universe/dist/cli.js', NPX],
    ['npx of the short name', { npm_lifecycle_event: 'npx', npm_lifecycle_script: 'agents' }, '/w/dist/cli.js', NPX],
    ['npx of another program', { npm_lifecycle_event: 'npx', npm_lifecycle_script: 'vitest' }, '/w/dist/cli.js', 'agents'],
    ['npm run', { npm_lifecycle_event: 'test', npm_lifecycle_script: 'agents doctor' }, '/w/dist/cli.js', 'agents'],
  ])('%s', (_name, env, program, expected) => {
    expect(typedCommand(env, program)).toBe(expected);
  });

  it('changes commands and nothing else, once', () => {
    const text = 'Run agents update -g, `agents add x` or agents --help. 3 agents, sub-agents start, .claude/agents list.';
    const typed = `Run ${NPX} update -g, \`${NPX} add x\` or ${NPX} --help. 3 agents, sub-agents start, .claude/agents list.`;
    expect(asTyped(text, NPX)).toBe(typed);
    expect(asTyped(typed, NPX)).toBe(typed);
    expect(asTyped(text)).toBe(text);
  });
});

describe('the views', () => {
  const result: InstallResultInput = {
    title: 'Team', name: 'software-engineering', kind: 'bundle', scope: 'project', team: [], skills: 1,
    workflows: ['workflow-a', 'workflow-b', 'workflow-c', 'workflow-d', 'workflow-e'], files: [], guard: { state: 'off', reach: 'project' },
    start: `${NPX} start software-engineering`, reload: [], mcpMissing: 2, connect: true, dynamicWorkflows: ['review'], notes: [],
    width: 77, color: false, command: NPX,
  };

  it('the result of an install keeps each command whole and inside the width', () => {
    const lines = renderInstallResult(result).lines;
    const text = lines.join('\n');
    for (const command of [`${NPX} doctor`, `${NPX} update software-engineering --session-guard`, `${NPX} connect`, `${NPX} update --no-native`]) {
      expect(lines.some(line => line.includes(command)), command).toBe(true);
    }
    expect(text).not.toMatch(/(?<!npx )agents(?: |-universe )(add|update|doctor|connect)/);
    for (const line of lines) expect(line.length, line).toBeLessThanOrEqual(77);
  });

  it('the first screen lines its commands up', () => {
    const lines = renderFirstScreen({ version: '1.0.0', bundleCount: 3, project: [], home: [], width: 80, color: false, command: NPX });
    const rows = lines.filter(line => line.startsWith(`  ${NPX} `));
    expect(rows).toHaveLength(4);
    expect(new Set(rows.map(row => row.search(/(install a|look through|check what|all commands)/))).size).toBe(1);
    expect(lines).toContain(`Start here: ${NPX} add`);
  });
});

describe('the built program run through npx', () => {
  it('names npx on its screens', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'own-command-'));
    try {
      const home = path.join(root, 'home');
      await fs.ensureDir(home);
      // Windows names are not case sensitive: the ones of the runner go first.
      const own = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^npm_lifecycle_/i.test(key)));
      const run = (...args: string[]): string => {
        const res = spawnSync(process.execPath, [path.resolve('dist/cli.js'), ...args], {
          cwd: root, encoding: 'utf8',
          env: { ...own, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata'), NO_COLOR: '1', FORCE_COLOR: '0', npm_lifecycle_event: 'npx', npm_lifecycle_script: 'agents-universe' },
        });
        return (res.stdout + res.stderr).replace(/\x1B\[[0-9;?]*[a-zA-Z]/g, '');
      };
      expect(run()).toContain(`Start here: ${NPX} add`);
      expect(run('add', 'software-engineering')).toContain(`To go ahead, run: ${NPX} add software-engineering -y`);
      expect(run('add', 'software-engineering', '-y')).toContain(`${NPX} start software-engineering`);
      expect(run('doctor')).toContain(`${NPX} start software-engineering`);
      expect(run('instal')).toContain(`Did you mean: ${NPX} add`);
      expect(run('update', 'no-such-thing')).toContain(`${NPX} find no-such-thing`);
    } finally {
      await fs.remove(root);
    }
  });
});
