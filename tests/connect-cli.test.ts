import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';

/** `agents connect` as a whole, with a stand-in for Claude Code that records what it was asked. No real `claude` and no network. */

const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
let root = '';
let workspace = '';
let home = '';
let env: NodeJS.ProcessEnv = {};

const FAKE = `const fs = require('fs');
const args = process.argv.slice(2);
if (args[0] === '--version') { console.log('2.1.358 (Claude Code)'); process.exit(0); }
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify(args) + '\\n');
const fail = process.env.FAKE_FAIL && args.some(arg => arg.includes(process.env.FAKE_FAIL));
if (args[0] === 'plugin') {
  // As Claude Code does: the switch in the settings and the record under the config folder.
  if (!fail) {
    const path = require('path');
    const config = process.env.CLAUDE_CONFIG_DIR;
    const user = args.includes('user');
    const edit = (file, change) => {
      let value = {};
      try { value = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
      change(value);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(value));
    };
    edit(path.join(user ? config : path.join(process.cwd(), '.claude'), 'settings.json'), value => { (value.enabledPlugins ||= {})[args[2]] = true; });
    edit(path.join(config, 'plugins', 'installed_plugins.json'), value => {
      ((value.plugins ||= {})[args[2]] ||= []).push(user ? { scope: 'user' } : { scope: 'project', projectPath: process.cwd() });
    });
  }
  console.log(JSON.stringify(fail ? { command: 'install', outcome: 'failed', message: 'Plugin not found in marketplace', failureCode: 'not_found' } : { command: 'install', outcome: 'ok' }));
}
process.exit(fail ? 1 : 0);
`;

beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'connect-cli-')));
  workspace = path.join(root, 'ws');
  home = path.join(root, 'home');
  const bin = path.join(home, 'bin');
  const script = path.join(bin, 'node_modules/@anthropic-ai/claude-code/cli.js');
  await fs.ensureDir(workspace);
  await fs.outputFile(script, FAKE);
  // The shape of an npm install: Windows finds the script beside the shim, elsewhere the program runs it.
  await fs.outputFile(path.join(bin, 'claude'), `#!${process.execPath}\nrequire(${JSON.stringify(script)});\n`, { mode: 0o755 });
  await fs.outputFile(path.join(bin, 'claude.cmd'), '', { mode: 0o755 });
  env = { ...process.env };
  for (const key of Object.keys(env)) if (['PATH', 'CLAUDE_BIN_PATH', 'CI'].includes(key.toUpperCase())) delete env[key];
  Object.assign(env, {
    PATH: bin, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'appdata'), CLAUDE_CONFIG_DIR: path.join(home, '.claude'),
    FAKE_LOG: path.join(root, 'calls.jsonl'),
  });
});

afterEach(async () => {
  await fs.remove(root);
});

function agents(args: string[], extra: NodeJS.ProcessEnv = {}): { status: number | null; output: string } {
  const result = spawnSync(process.execPath, [cliPath, ...args], { cwd: workspace, env: { ...env, ...extra }, encoding: 'utf8' });
  // eslint-disable-next-line no-control-regex
  return { status: result.status, output: `${result.stdout}${result.stderr}`.replace(/\x1b\[[0-9;]*m/g, '') };
}

const calls = async (): Promise<string[][]> => (await fs.readFile(env.FAKE_LOG!, 'utf8').catch(() => '')).split('\n').filter(Boolean).map(line => JSON.parse(line));

describe('agents connect', () => {
  it('names typed: each plugin is installed for this project, and nothing else is run', async () => {
    const { status, output } = agents(['connect', 'context7', 'figma', '-y']);
    expect(status, output).toBe(0);
    const ran = await calls();
    expect(ran.map(args => args.slice(0, 3))).toEqual([
      ['plugin', 'install', 'context7@claude-plugins-official'],
      ['plugin', 'install', 'figma@claude-plugins-official'],
    ]);
    for (const args of ran) expect(args.join(' ')).toContain('--scope project');
    expect(output).toContain('Added in this project');
    expect(output).toContain('/reload-plugins --force');
    expect(output).toContain('Sign in: type /mcp, then pick Context7 and Figma');
  });

  it('a plugin that stays switched off is not called added: exit 1, and no sign-in or reload', async () => {
    await fs.outputJson(path.join(workspace, '.claude/settings.local.json'), { enabledPlugins: { 'context7@claude-plugins-official': false } });
    const { status, output } = agents(['connect', 'context7', '-y']);
    expect(status, output).toBe(1);
    expect(output.replace(/[\s│]+/g, ' ')).toContain('Installed, but switched off in .claude/settings.local.json. Switch it on there.');
    expect(output).not.toMatch(/Sign in:|reload-plugins/);
  });

  it('a local server at the pinned version, for the home folder', async () => {
    const { status, output } = agents(['connect', 'playwright', '-g', '-y']);
    expect(status, output).toBe(0);
    const [args] = await calls();
    expect(args!.slice(0, 4)).toEqual(['mcp', 'add', '--scope', 'user']);
    expect(args!.at(-1)).toMatch(/@playwright\/mcp@\d+\.\d+\.\d+/);
    expect(output).toContain('Start Claude Code again');
  });

  it('one failure does not stop the next, and the command to repeat names only the failed one', async () => {
    const { status, output } = agents(['connect', 'figma', 'context7', '-y'], { FAKE_FAIL: 'figma' });
    expect(status, output).toBe(1);
    expect(await calls()).toHaveLength(2);
    expect(output).toContain('Plugin not found in marketplace');
    expect(output).toMatch(/agents connect figma\b/);
    expect(output).toContain('1 of 2 services was not added.');
  });

  it('--dry-run shows the commands and runs none', async () => {
    const { status, output } = agents(['connect', 'context7', '--dry-run']);
    expect(status, output).toBe(0);
    expect(output).toContain('claude plugin install context7@claude-plugins-official --scope project');
    expect(await calls()).toEqual([]);
  });

  it('without a terminal and without names: the services of the install, and nothing changed', async () => {
    expect(agents(['add', 'software-engineering', '-y']).status).toBe(0);
    const { status, output } = agents(['connect']);
    expect(status, output).toBe(0);
    expect(output).toContain('not set up here');
    expect(output).toContain('Context7');
    expect(await calls()).toEqual([]);
  });

  it('a plugin that is switched on and installed counts as set up', async () => {
    await fs.outputJson(path.join(workspace, '.claude/settings.json'), { enabledPlugins: { 'context7@claude-plugins-official': true } });
    await fs.outputJson(path.join(home, '.claude/plugins/installed_plugins.json'), {
      version: 2, plugins: { 'context7@claude-plugins-official': [{ scope: 'project', projectPath: workspace }] },
    });
    const { status, output } = agents(['connect', 'context7', '-y']);
    expect(status, output).toBe(0);
    expect(output).toContain('Set up already: Context7 (plugin)');
    expect(await calls()).toEqual([]);
  });

  it('nothing installed and no names: exit 1; an unknown name: exit 1; neither runs anything', async () => {
    const nothing = agents(['connect']);
    expect(nothing.status, nothing.output).toBe(1);
    expect(nothing.output).toContain('Nothing is installed here for Claude Code yet. Run: agents add');
    const unknown = agents(['connect', 'contex7', '-y']);
    expect(unknown.status, unknown.output).toBe(1);
    expect(unknown.output).toContain('"contex7" is not a service that agents connect knows.');
    expect(await calls()).toEqual([]);
  });

  it('without Claude Code on the computer: the commands to type, exit 1', async () => {
    const { status, output } = agents(['connect', 'context7', '-y'], { PATH: path.join(root, 'nothing here') });
    expect(status, output).toBe(1);
    expect(output).toContain('claude plugin install context7@claude-plugins-official --scope project');
    expect(await calls()).toEqual([]);
  });

  it('is named in the help and by a typing error', () => {
    expect(agents(['--help']).output).toContain('connect [...services]');
    expect(agents(['conect']).output).toContain('Did you mean: agents connect');
  });
});
