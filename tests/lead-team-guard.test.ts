import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorEngine } from '../src/core/doctor.js';
import { loadToolPolicy } from '../src/core/host-profile.js';
import { InstallEngine } from '../src/core/installer.js';
import { deniedToolsFor, KNOWN_BUILTIN_TOOLS, UNCATALOGUED_TOOLS } from '../src/core/known-tools.js';
import { inspectNativeAgent, nativeGuardProblem } from '../src/core/native-guard.js';
import { sessionTeamGuardScript, TEAM_GUARD_SCRIPT, teamGuardFileHooks } from '../src/core/team-guard.js';
import { UninstallEngine } from '../src/core/uninstaller.js';

/**
 * ADR 0112: a lead has no `tools` line; a deny list holds its built-ins and a team guard holds its agent types. This suite runs the
 * guard script as the host would, checks the known-tool list, and installs into temporary folders with a faked home directory.
 */

const SCRIPT_FILE = path.resolve('registry/hosts/claude/hooks/agents-universe-team-guard.js');
const run = (args: string[], input: unknown) =>
  spawnSync(process.execPath, args, { input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8' });
const call = (type?: unknown, extra: Record<string, unknown> = {}) => ({ tool_name: 'Agent', tool_input: type === undefined ? {} : { subagent_type: type }, ...extra });

describe('the known built-in tools', () => {
  it('are the tool catalogue plus the four the host gave a main agent that the catalogue does not list', () => {
    const catalogue = loadToolPolicy('registry', 'claude').catalog.map(entry => entry.name);
    expect(catalogue.filter(name => UNCATALOGUED_TOOLS.includes(name))).toEqual([]);
    expect([...KNOWN_BUILTIN_TOOLS].sort()).toEqual([...catalogue, ...UNCATALOGUED_TOOLS].sort());
    expect(new Set(KNOWN_BUILTIN_TOOLS).size).toBe(KNOWN_BUILTIN_TOOLS.length);
  });

  it('are denied unless held, and a specifier counts as its tool', () => {
    const denied = deniedToolsFor(['Agent(a, b)', 'Read', 'Artifact']);
    expect(denied).not.toContain('Agent');
    expect(denied).not.toContain('Read');
    expect(denied).toContain('ArtifactData');
    expect(denied).toContain('ArtifactComments');
    expect(denied).toHaveLength(KNOWN_BUILTIN_TOOLS.length - 3);
  });
});

describe.each([
  ['the script file', [SCRIPT_FILE]],
  ['the inline form', ['-e', TEAM_GUARD_SCRIPT]],
])('the team guard as %s', (_name, head) => {
  const fire = (input: unknown, types = ['backend-architect', 'web-fetch']) => run([...head, ...types], input);

  it('lets a type of the team pass', () => {
    for (const type of ['backend-architect', 'web-fetch']) expect(fire(call(type)).status, type).toBe(0);
  });

  it.each([
    ['another type', call('general-purpose')],
    ['no type', call()],
    ['a type that is not a string', call(7)],
    ['unreadable input', 'not json'],
    ['an empty input', ''],
    ['null', 'null'],
  ])('blocks %s', (_case, input) => {
    const result = fire(input);
    expect(result.status).toBe(2);
    expect(result.stderr.trim().split('\n')).toHaveLength(1);
  });

  it('says why in one line, and which types are allowed', () => {
    const { stderr } = fire(call('general-purpose'));
    expect(stderr).toContain("not in this lead's team");
    expect(stderr).toContain('could see every connected server');
    expect(stderr).toContain('Allowed types: backend-architect, web-fetch.');
  });

  it('allows nothing without a list', () => {
    expect(fire(call('backend-architect'), []).status).toBe(2);
  });
});

describe('the settings-level team guard', () => {
  const script = sessionTeamGuardScript({ 'orchestrator-x': ['backend-architect'], 'orchestrator-universal': [] });
  const fire = (input: unknown) => run(['-e', script], input);

  it('holds a lead to its team, by the hook input field agent_type', () => {
    expect(fire(call('backend-architect', { agent_type: 'orchestrator-x' })).status).toBe(0);
    expect(fire(call('general-purpose', { agent_type: 'orchestrator-x' })).status).toBe(2);
    expect(fire(call('backend-architect', { agent_type: 'orchestrator-universal' })).status).toBe(2);
  });

  it('passes every other agent and a session without a role, and blocks unreadable input', () => {
    expect(fire(call('general-purpose', { agent_type: 'code-reviewer' })).status).toBe(0);
    expect(fire(call('general-purpose', { agent_type: 'constructor' })).status).toBe(0);
    expect(fire(call('general-purpose')).status).toBe(0);
    expect(fire('not json').status).toBe(2);
  });
});

describe('what a role holds, as the checks read it', () => {
  const role = (frontmatter: string[]): string => ['---', 'name: probe', ...frontmatter, '---', ''].join('\n');
  const hooks = `hooks:\n  PreToolUse: ${JSON.stringify(teamGuardFileHooks(['backend-architect', 'web-fetch']).PreToolUse)}`;
  const denied = `disallowedTools: ${deniedToolsFor(['Agent', 'Read']).join(', ')}`;

  it('reads a lead from its deny list and team guard', () => {
    const facts = inspectNativeAgent(role([denied, hooks]));
    expect(facts.tools).toEqual(['Agent(backend-architect)', 'Read']);
    expect([facts.seesAllServers, facts.unbounded, facts.holdsWriter]).toEqual([true, false, false]);
    expect(facts.teamTypes).toEqual(['backend-architect', 'web-fetch']);
  });

  it('does not count a lead that denies a server as seeing every server', () => {
    expect(inspectNativeAgent(role([`${denied}, mcp__github`, hooks])).seesAllServers).toBe(false);
  });

  it.each([
    ['neither line', [] as string[]],
    ['a deny list without the team guard', ['disallowedTools: Write, Edit']],
    ['a team guard without a deny list', [hooks]],
  ])('never counts %s as safe', (_case, frontmatter) => {
    const facts = inspectNativeAgent(role(frontmatter));
    expect([facts.unbounded, facts.holdsWriter, facts.seesAllServers]).toEqual([true, true, false]);
    expect(nativeGuardProblem(facts)).toBeDefined();
  });
});

describe('install, update and removal', () => {
  const ROOT = path.join(os.tmpdir(), `agents-universe-team-guard-${process.pid}`);
  const HOME = path.join(ROOT, 'home');
  const PROJECT = path.join(ROOT, 'project');
  const SETTINGS = path.join(PROJECT, '.claude', 'settings.json');
  const HOOKS = path.join(PROJECT, '.claude', 'hooks');
  const ROLE_GUARD = path.join(HOOKS, 'agents-universe-team-guard.js');
  const SESSION_TEAM = path.join(HOOKS, 'agents-universe-session-team-guard.js');
  const install = (bundle: string, options: Record<string, unknown> = {}) =>
    new InstallEngine().install(bundle, { targetDir: path.join(PROJECT, '.agents'), method: 'copy', fanout: ['claude'], nativeLane: true, ...options } as never);
  const uninstall = (bundle: string) => new UninstallEngine().uninstall(bundle, { targetDir: path.join(PROJECT, '.agents'), yes: true } as never);
  const leads = async (): Promise<string[]> => Object.keys(JSON.parse(/^const LEADS=(.*);/.exec(await fs.readFile(SESSION_TEAM, 'utf8'))![1]!)).sort();
  const teamEntries = async (): Promise<unknown[]> =>
    ((await fs.readJson(SETTINGS)).hooks?.PreToolUse ?? []).filter((group: { matcher: string }) => group.matcher === 'Agent|Task');

  beforeEach(async () => {
    await fs.remove(ROOT);
    await fs.ensureDir(HOME);
    await fs.ensureDir(PROJECT);
    vi.spyOn(os, 'homedir').mockReturnValue(HOME);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.remove(ROOT);
  });

  it('a normal install ships the role guard and writes nothing into a settings file', async () => {
    await install('software-engineering');
    expect(await fs.pathExists(ROLE_GUARD)).toBe(true);
    expect(await fs.pathExists(SESSION_TEAM)).toBe(false);
    for (const file of [SETTINGS, path.join(PROJECT, '.claude', 'settings.local.json'), path.join(HOME, '.claude', 'settings.json')]) expect(await fs.pathExists(file), file).toBe(false);
    await uninstall('software-engineering');
    expect(await fs.pathExists(ROLE_GUARD)).toBe(false);
  });

  it('with the session guard it also holds each installed lead, follows the bundles and goes with the last one', async () => {
    await install('software-engineering', { sessionGuard: 'project' });
    expect(await leads()).toEqual(['orchestrator-engineering']);
    expect(await teamEntries()).toHaveLength(1);

    await install('security-operations');
    expect(await leads()).toEqual(['orchestrator-engineering', 'orchestrator-security']);
    expect(await teamEntries()).toHaveLength(1);
    const health = await DoctorEngine.runDoctor(path.join(PROJECT, '.agents'), 'claude');
    expect(health.warnings.filter(warning => warning.includes('team limit'))).toEqual([]);

    await uninstall('security-operations');
    expect(await leads()).toEqual(['orchestrator-engineering']);

    await uninstall('software-engineering');
    expect([await fs.pathExists(SESSION_TEAM), await fs.pathExists(SETTINGS)]).toEqual([false, false]);
  });

  it("keeps the user's own settings, leaves a hand-edited entry, and removes ours when turned off", async () => {
    await fs.outputJson(SETTINGS, { model: 'x' });
    await install('software-engineering', { sessionGuard: 'project' });
    await install('software-engineering', { sessionGuard: false });
    expect(await fs.readJson(SETTINGS)).toEqual({ model: 'x' });
    expect(await fs.pathExists(SESSION_TEAM)).toBe(false);

    await install('software-engineering', { sessionGuard: 'project' });
    const settings = await fs.readJson(SETTINGS);
    settings.hooks.PreToolUse.find((group: { matcher: string }) => group.matcher === 'Agent|Task').hooks[0].timeout = 5;
    await fs.writeJson(SETTINGS, settings);
    const health = await DoctorEngine.runDoctor(path.join(PROJECT, '.agents'), 'claude');
    expect(health.warnings.join('\n')).toContain('team limit in .claude/settings.json is modified');
    await install('software-engineering', { sessionGuard: false });
    expect(await teamEntries()).toHaveLength(1);
    expect(await fs.pathExists(SESSION_TEAM)).toBe(true);
  });

  it('a global install carries the team guard inline, with the same types', async () => {
    await new InstallEngine().install('software-engineering', { targetDir: path.join(HOME, '.agents'), method: 'copy', fanout: ['claude'], nativeLane: true, scope: 'global' } as never);
    const facts = inspectNativeAgent(await fs.readFile(path.join(HOME, '.claude', 'agents', 'orchestrator-engineering.md'), 'utf8'));
    const project = inspectNativeAgent(await fs.readFile(path.resolve('registry/hosts/claude/agents/orchestrator-engineering.md'), 'utf8'));
    expect(facts.guardFiles).toEqual([]);
    expect([facts.tools, facts.teamTypes, facts.seesAllServers]).toEqual([project.tools, project.teamTypes, true]);
  });
});
