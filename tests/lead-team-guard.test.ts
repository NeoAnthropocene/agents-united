import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorEngine } from '../src/core/doctor.js';
import { loadToolPolicy } from '../src/core/host-profile.js';
import { InstallEngine } from '../src/core/installer.js';
import { deniedToolsFor, KNOWN_BUILTIN_TOOLS, UNCATALOGUED_TOOLS } from '../src/core/known-tools.js';
import { inspectNativeAgent, nativeGuardProblem } from '../src/core/native-guard.js';
import { RegistryResolver } from '../src/core/registry.js';
import { inspectSessionTeamGuard, installedLeadTeams, mapOf, syncSessionTeamGuard } from '../src/core/session-team-guard.js';
import {
  FORMER_TEAM_GUARD_MATCHER, FORMER_TEAM_GUARD_SCRIPT, formerSessionTeamGuardScript, LEAD_WORKFLOWS, sessionTeamGuardScript,
  TEAM_GUARD_MATCHER, TEAM_GUARD_SCRIPT, teamGuardFileHooks, teamGuardInlineHooks,
} from '../src/core/team-guard.js';
import { lockfilePathIn } from '../src/core/state-dir.js';
import type { LockfileManifest } from '../src/core/types.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import { extractMetaLiteral } from './helpers/workflow-lint.js';
import { isolateHome } from './helpers/isolated-home.js';

/**
 * ADR 0112: a lead has no `tools` line; a deny list holds its built-ins and a team guard holds its agent types. This suite runs the
 * guard script as the host would, checks the known-tool list, and installs into temporary folders with a faked home directory.
 */

isolateHome();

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

/** ADR 0136: the tool `Workflow` starts workers too, without an `Agent` hook. */
const workflow = (input: unknown, extra: Record<string, unknown> = {}) => ({ tool_name: 'Workflow', tool_input: input, ...extra });
const tokensOf = (lead: string): readonly string[] => LEAD_WORKFLOWS[lead] ?? [];
const teamOfLead = (lead: string): string[] => inspectNativeAgent(fs.readFileSync(path.resolve('registry/hosts/claude/agents', `${lead}.md`), 'utf8')).teamTypes!;
const HOLDERS = ['orchestrator-agent-factory', 'orchestrator-engineering', 'orchestrator-security'];
/** `workflow:<name>[:<arg>=<v1>|<v2>]`, read here by the test's own hand. */
const parsedToken = (token: string): { name: string; key?: string; values: string[] } => {
  const [, name, rule] = token.split(':');
  const [key, values] = rule === undefined ? [undefined, ''] : rule.split('=');
  return { name: name!, key, values: rule === undefined ? [] : values!.split('|') };
};
/** Every call of a listed workflow that the guard must let pass: one per allowed argument value, an empty value meaning "left out". */
const allowedCalls = (lead: string): Array<{ name: string; args?: Record<string, string> }> => tokensOf(lead).flatMap(token => {
  const { name, key, values } = parsedToken(token);
  if (key === undefined) return [{ name }];
  return values.map(value => (value === '' ? { name } : { name, args: { [key]: value } }));
});

type Fire = (lead: string, input: Record<string, unknown>) => ReturnType<typeof run>;
const ROLE_FORMS: Array<[string, Fire]> = [
  ['the script file of a role', (lead, input) => run([SCRIPT_FILE, ...teamOfLead(lead), ...tokensOf(lead)], input)],
  ['the inline script of a role', (lead, input) => run(['-e', TEAM_GUARD_SCRIPT, ...teamOfLead(lead), ...tokensOf(lead)], input)],
  ['the settings-level script', (lead, input) => run(['-e', sessionTeamGuardScript(Object.fromEntries(
    [...HOLDERS, 'orchestrator-research'].map(name => [name, [...teamOfLead(name), ...tokensOf(name)]])))], { ...input, agent_type: lead })],
];

describe('the workflows of a lead', () => {
  it('are listed for the three leads that hold Workflow', () => {
    expect(Object.keys(LEAD_WORKFLOWS).sort()).toEqual(HOLDERS);
  });

  describe.each(ROLE_FORMS)('held by %s', (_name, fire) => {
    it.each(HOLDERS)('lets %s start every listed workflow, resumed or not', lead => {
      for (const input of allowedCalls(lead)) {
        for (const extra of [{}, { resumeFromRunId: 'wf_1' }]) {
          const result = fire(lead, workflow({ ...input, ...extra }));
          expect([result.status, result.stderr], JSON.stringify({ ...input, ...extra })).toEqual([0, '']);
        }
      }
    });

    const refusals: Array<[string, string, unknown]> = [
      ['an inline script', 'orchestrator-engineering', { script: 'export const meta = {}' }],
      ['a scriptPath', 'orchestrator-engineering', { scriptPath: '/tmp/x.js' }],
      ['a name beside a script', 'orchestrator-engineering', { name: 'workflow-review', script: 'x' }],
      ['a name beside a scriptPath', 'orchestrator-engineering', { name: 'workflow-review', scriptPath: 'x.js' }],
      ['a name beside an empty script', 'orchestrator-engineering', { name: 'workflow-review', script: '' }],
      ['an unknown name', 'orchestrator-engineering', { name: 'deep-research' }],
      ['the name of another lead', 'orchestrator-security', { name: 'workflow-implement' }],
      ['a name of the object prototype', 'orchestrator-engineering', { name: 'constructor' }],
      ['a whole token as the name', 'orchestrator-agent-factory', { name: 'workflow:workflow-follow-pins' }],
      ['no name', 'orchestrator-engineering', {}],
      ['a name that is not a string', 'orchestrator-engineering', { name: ['workflow-review'] }],
      ['a resume without a name', 'orchestrator-engineering', { resumeFromRunId: 'wf_1' }],
      ['no tool_input', 'orchestrator-engineering', undefined],
      ['a tool_input that is a string', 'orchestrator-engineering', 'workflow-review'],
      ['args as a string where an argument picks the worker', 'orchestrator-engineering', { name: 'workflow-test', args: '{"specialist":"backend"}' }],
      ['args as an array there', 'orchestrator-engineering', { name: 'workflow-test', args: [] }],
      ['args as null there', 'orchestrator-engineering', { name: 'workflow-test', args: null }],
      ['the wrong specialist of the engineering lead', 'orchestrator-engineering', { name: 'workflow-test', args: { specialist: 'security' } }],
      ['an empty specialist', 'orchestrator-engineering', { name: 'workflow-test', args: { specialist: '' } }],
      ['a specialist that is not a string', 'orchestrator-engineering', { name: 'workflow-test', args: { specialist: ['backend'] } }],
      ['the wrong specialist of the security lead', 'orchestrator-security', { name: 'workflow-test', args: { specialist: 'backend' } }],
      ['the security lead without its specialist', 'orchestrator-security', { name: 'workflow-test' }],
      ['the security lead with other args only', 'orchestrator-security', { name: 'workflow-test', args: {} }],
      ['any workflow of a lead with none', 'orchestrator-research', { name: 'workflow-review' }],
    ];
    it.each(refusals)('refuses %s', (_case, lead, input) => {
      const result = fire(lead, workflow(input));
      expect(result.status, result.stderr).toBe(2);
      const lines = result.stderr.trim().split('\n');
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatch(/^Blocked by agents-universe team guard: /);
      expect(lines[0]).toContain('Allowed workflows: ');
      expect(lines[0]).toContain('could see every connected server');
      expect(lines[0]).toContain('with Agent instead');
    });

    it('says in words what it allows, and cuts what it quotes', () => {
      expect(fire('orchestrator-security', workflow({ name: 'x'.repeat(500) })).stderr).toContain('Allowed workflows: workflow-test with args.specialist "security".');
      expect(fire('orchestrator-research', workflow({ name: 'x' })).stderr).toContain('Allowed workflows: none.');
      const engineering = fire('orchestrator-engineering', workflow({ name: 'x'.repeat(500) })).stderr;
      expect(engineering).toContain('workflow-implement, workflow-review, workflow-test with args.specialist "backend" or "frontend", or left out.');
      expect(engineering).toContain(`"${'x'.repeat(80)}"`);
      expect(engineering).not.toContain('x'.repeat(81));
    });

    it('never takes a token for an agent type, and never lists one', () => {
      const result = fire('orchestrator-agent-factory', call(tokensOf('orchestrator-agent-factory')[0]));
      expect(result.status).toBe(2);
      expect(result.stderr).not.toContain('workflow:workflow-follow-pins,');
      expect(result.stderr.split('Allowed types: ')[1]).not.toContain('workflow:');
    });
  });

  it('passes a Workflow call of another agent and of a session without a role at settings level', () => {
    const script = sessionTeamGuardScript({ 'orchestrator-x': ['backend-architect'] });
    for (const extra of [{}, { agent_type: 'code-reviewer' }]) expect(run(['-e', script], workflow({ script: 'x' }, extra)).status).toBe(0);
    expect(run(['-e', script], workflow({ script: 'x' }, { agent_type: 'orchestrator-x' })).status).toBe(2);
  });

  it('matches Agent, Task and Workflow', () => {
    const matches = (matcher: string, tool: string): boolean => new RegExp(`^(?:${matcher})$`).test(tool);
    for (const tool of ['Agent', 'Task', 'Workflow']) expect(matches(TEAM_GUARD_MATCHER, tool), tool).toBe(true);
    expect(FORMER_TEAM_GUARD_MATCHER).toBe('Agent|Task');
  });

  const LEAD_FILES = fs.readdirSync(path.resolve('registry/hosts/claude/agents')).filter(file => /^orchestrator-.*\.md$/.test(file)).map(file => file.slice(0, -3));

  it('has a role file for each lead with a list', () => {
    expect(LEAD_FILES).toEqual(expect.arrayContaining(Object.keys(LEAD_WORKFLOWS)));
  });

  it.each(LEAD_FILES)('%s holds Workflow exactly when it has a list, and then its guard matches it and carries the list', lead => {
    const facts = inspectNativeAgent(fs.readFileSync(path.resolve('registry/hosts/claude/agents', `${lead}.md`), 'utf8'));
    const listed = Object.prototype.hasOwnProperty.call(LEAD_WORKFLOWS, lead);
    expect(facts.tools.includes('Workflow')).toBe(listed);
    expect(String(facts.meta.disallowedTools).split(', ').includes('Workflow')).toBe(!listed);
    expect((facts.meta.hooks as { PreToolUse: Array<{ matcher: string }> }).PreToolUse.map(group => group.matcher)).toContain(TEAM_GUARD_MATCHER);
    expect([facts.teamTypes !== undefined, facts.teamWorkflows, facts.teamGuardFormer]).toEqual([true, [...tokensOf(lead)], false]);
    expect(facts.teamTypes!.filter(type => type.includes(':'))).toEqual([]);
  });

  it('names only shipped workflows that a Bundle installs beside the lead', async () => {
    const registry = new RegistryResolver();
    const bundles = (await fs.readJson(path.resolve('registry/bundles.json'))).bundles as Record<string, unknown>;
    const resolved = [];
    for (const name of Object.keys(bundles)) {
      try { resolved.push(await registry.resolve(name)); } catch { /* an empty contributor shell */ }
    }
    for (const lead of HOLDERS) {
      for (const token of tokensOf(lead)) {
        const { name } = parsedToken(token);
        expect(await fs.pathExists(path.resolve('registry/hosts/claude/workflows', `${name}.js`)), name).toBe(true);
        // The factory lead comes with its Skill `coordinate-artifact`, not through the agent list of its Bundle.
        const installsLead = (bundle: { agents: string[]; skills: string[] }): boolean => (lead === 'orchestrator-agent-factory'
          ? bundle.skills.includes('coordinate-artifact')
          : bundle.agents.some(agent => agent.replace(/^subagent-|\.md$/g, '') === lead));
        const together = resolved.some(bundle => installsLead(bundle) && [...bundle.skills, ...bundle.workflows].includes(name));
        expect(together, `${lead} and ${name}`).toBe(true);
      }
    }
  });

  it('agrees with the contract of the factory lead', async () => {
    const contract = await fs.readJson(path.resolve('registry/core/orchestrator-agent-factory.contract.json'));
    expect(tokensOf('orchestrator-agent-factory').map(token => parsedToken(token).name)).toEqual(contract.workflows);
  });
});

/** Every worker type a shipped workflow can start, seen by running it with a fake `agent()`. */
describe('what a listed workflow starts', () => {
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => (...values: unknown[]) => Promise<unknown>;
  const startedBy = async (name: string, args: unknown, answer: (label: string) => unknown): Promise<string[]> => {
    const source = fs.readFileSync(path.resolve('registry/hosts/claude/workflows', `${name}.js`), 'utf8').replace(/\r\n/g, '\n');
    const script = new AsyncFunction('agent', 'pipeline', 'parallel', 'phase', 'log', 'args', 'budget', 'workflow', source.slice(extractMetaLiteral(source)!.end));
    const types: string[] = [];
    const agent = async (_prompt: string, opts: { agentType?: string; label?: string } = {}): Promise<unknown> => {
      types.push(String(opts.agentType));
      return answer(String(opts.label)) ?? null;
    };
    const parallel = (thunks: Array<() => Promise<unknown>>) => Promise.all(thunks.map(thunk => Promise.resolve().then(thunk).catch(() => null)));
    await script(agent, async () => [], parallel, () => undefined, () => undefined, args, { total: null }, async () => null);
    return types;
  };

  const failing = { suites: [{ name: 'tests', command: 'npm test', passed: false, total: 1, failed: 1, failures: [{ test: 't', file: 'a.test.ts', message: 'm' }] }], coverage: { measured: false, percent: 0, lowFiles: [] }, problem: '' };
  const finding = { severity: 'high', title: 't', file: 'a.ts', line: 1, evidence: 'e', fix: 'f' };
  const pins = fs.readJsonSync(path.resolve('tests/fixtures/workflow-follow-pins/tested-pins.json'));
  const pin = pins.entries.find((item: { id: string }) => item.id === 'mcp-image');
  const detected = {
    today: '', problem: '', folder: 'C:\\Temp\\pins', counts: { checked: 1, unchanged: 0, routine: 0, notRead: 0 }, notRead: [],
    records: [{ id: pin.id, kind: pin.kind, name: pin.name, status: pin.status, pinned: pin.pin.version, pinField: 'version', latest: '99.0.0', latestPublishedAt: '2026-10-01T00:00:00Z',
      newer: true, securityFix: false, source: pin.source, policy: pin.policy, usedBy: pin.usedBy, read: { url: 'https://registry.example/r', version: '1', at: '2026-11-29T08:00:00Z' } }],
  };
  /** Per workflow: the answers that lead it into every stage, and the stages that must have started. */
  const DRIVES: Record<string, { args: Record<string, unknown>; answer: (label: string) => unknown; stages: number }> = {
    'workflow-test': { args: {}, stages: 3, answer: label => (label === 'run' || label.startsWith('verify') ? failing : label.startsWith('fix') ? { fixed: true, filesChanged: ['a.test.ts'] } : null) },
    'workflow-implement': {
      args: { size: 'large', tasks: [{ spec: 'one' }, { spec: 'two', specialist: 'frontend' }] }, stages: 6,
      answer: label => (/^(implement|fix) /.test(label) ? { status: 'done', summary: 's', filesChanged: ['src/a.ts'], red: '1 failed', typecheckPassed: true, testsPassed: true, concerns: [], blocker: '' }
        : label === 'checks' ? { typecheckPassed: true, testsPassed: true, output: '' }
          : label.startsWith('review') ? { specCompliant: false, issues: [{ severity: 'HIGH', file: 'src/a.ts', line: 1, title: 't', detail: 'd' }] } : { specCompliant: true, issues: [] }),
    },
    'workflow-review': { args: { files: ['src/a.ts'], size: 'large' }, stages: 2, answer: () => ({ findings: [finding], verdicts: [] }) },
    'workflow-follow-pins': {
      args: { today: '2026-11-29' }, stages: 4,
      answer: label => ({ detect: detected, evidence: { results: [{ id: pin.id, regression: [], removedFlags: [], changedPaths: [], evidence: ['CI green'] }] },
        security: { results: [{ id: pin.id, findings: [], checks: ['licence unchanged'] }] }, prepare: { filesChanged: [], testsUpdated: [], pageRegenerated: true, problem: '' } } as Record<string, unknown>)[label],
    },
  };

  const cases = Object.keys(LEAD_WORKFLOWS).flatMap(lead => allowedCalls(lead).map(input => [lead, input.name, JSON.stringify(input.args ?? {}), input.args] as const));

  it.each(cases)('%s: %s with %s starts only types of the team, at every size', async (lead, name, _shown, args) => {
    const drive = DRIVES[name]!;
    const types = await startedBy(name, { ...drive.args, ...args }, drive.answer);
    expect(types.length).toBeGreaterThanOrEqual(drive.stages);
    for (const size of ['small', 'medium', 'large']) {
      const more = await startedBy(name, { ...drive.args, ...args, size }, drive.answer);
      expect(more.length, size).toBeGreaterThan(0);
      types.push(...more);
    }
    expect([...new Set(types)].filter(type => !teamOfLead(lead).includes(type))).toEqual([]);
  });

  // A nested workflow fires no hook of its own, so the guard could not hold it to the list.
  it.each(fs.readdirSync(path.resolve('registry/hosts/claude/workflows')).filter(file => file.endsWith('.js')))('%s starts no other workflow', file => {
    const code = fs.readFileSync(path.resolve('registry/hosts/claude/workflows', file), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/\bworkflow\s*\(/);
  });
});

/** The guard of the release before `Workflow`: its bytes, and how an install of it is taken over. */
describe('the former team guard', () => {
  const sha = (text: string): string => crypto.createHash('sha256').update(text).digest('hex');
  // Taken from what `git show origin/dev:src/core/team-guard.ts` renders, not from the present code.
  it('is rendered byte for byte', () => {
    expect(sha(FORMER_TEAM_GUARD_SCRIPT)).toBe('9b06d9df9a404897d7cd3905be54c5dd906efb6ee18a395f5ba3221a59b20d8f');
    expect(sha(formerSessionTeamGuardScript({ 'orchestrator-x': ['backend-architect'], 'orchestrator-universal': [] }))).toBe('395178409ba6ca690ca4234befab4ee8d170ff35de164843146ee9717e2436d5');
  });

  const frontmatter = (hooks: unknown): string => ['---', 'name: probe', 'disallowedTools: Write', `hooks: ${JSON.stringify(hooks)}`, '---', ''].join('\n');
  const types = ['backend-architect', 'web-fetch'];
  const former = (args: string[], matcher = FORMER_TEAM_GUARD_MATCHER) => ({ PreToolUse: [{ matcher, hooks: [{ type: 'command', command: 'node', args, onFailure: 'block' }] }] });

  it.each([
    ['the file form', teamGuardFileHooks(types).PreToolUse[0]!.hooks[0]!.args],
    ['the inline form', ['-e', FORMER_TEAM_GUARD_SCRIPT, ...types]],
  ])('still reads %s of a role as a lead with its team', (_form, args) => {
    const facts = inspectNativeAgent(frontmatter(former(args)));
    expect([facts.teamTypes, facts.teamWorkflows, facts.teamGuardFormer, facts.unbounded]).toEqual([types, [], true, false]);
  });

  it.each([
    ['another matcher', former(['-e', FORMER_TEAM_GUARD_SCRIPT, ...types], 'Agent')],
    ['the former script under the present matcher', former(['-e', FORMER_TEAM_GUARD_SCRIPT, ...types], TEAM_GUARD_MATCHER)],
    ['the present script under the former matcher', former(['-e', TEAM_GUARD_SCRIPT, ...types])],
    ['an edited script', former(['-e', `${FORMER_TEAM_GUARD_SCRIPT} `, ...types])],
  ])('does not read %s as a team limit', (_case, hooks) => {
    expect(inspectNativeAgent(frontmatter(hooks)).teamTypes).toBeUndefined();
  });

  it('reads the tokens of the present inline form apart from the types', () => {
    const facts = inspectNativeAgent(frontmatter(teamGuardInlineHooks([...types, 'workflow:workflow-review'])));
    expect([facts.teamTypes, facts.teamWorkflows]).toEqual([types, ['workflow:workflow-review']]);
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
    ((await fs.readJson(SETTINGS)).hooks?.PreToolUse ?? []).filter((group: { matcher: string }) => group.matcher === TEAM_GUARD_MATCHER);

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
    settings.hooks.PreToolUse.find((group: { matcher: string }) => group.matcher === TEAM_GUARD_MATCHER).hooks[0].timeout = 5;
    await fs.writeJson(SETTINGS, settings);
    const health = await DoctorEngine.runDoctor(path.join(PROJECT, '.agents'), 'claude');
    expect(health.warnings.join('\n')).toContain('team limit in .claude/settings.json is modified');
    await install('software-engineering', { sessionGuard: false });
    expect(await teamEntries()).toHaveLength(1);
    expect(await fs.pathExists(SESSION_TEAM)).toBe(true);
  });

  const NEW_SCRIPT = (teams: Record<string, readonly string[]>): string => `${sessionTeamGuardScript(teams as Record<string, string[]>)}\n`;
  const OLD_SCRIPT = (teams: Record<string, readonly string[]>): string => `${formerSessionTeamGuardScript(teams as Record<string, string[]>)}\n`;
  const ENGINEERING = 'orchestrator-engineering';
  const SECURITY = 'orchestrator-security';
  const withoutTokens = (teams: Record<string, readonly string[]>) => Object.fromEntries(Object.entries(teams).map(([lead, list]) => [lead, list.filter(item => !item.startsWith('workflow:'))]));
  const lockfileFile = lockfilePathIn(path.join(PROJECT, '.agents'));
  const recorded = async (): Promise<LockfileManifest> => fs.readJson(lockfileFile);

  /** Put an installed file into the former release's bytes, with the hash that release recorded for them. */
  const age = async (rel: string, change: (text: string) => string): Promise<void> => {
    const file = path.join(PROJECT, rel);
    const before = await fs.readFile(file, 'utf8');
    const after = change(before);
    expect(after, rel).not.toBe(before);
    await fs.writeFile(file, after);
    const lockfile = await recorded();
    expect(lockfile.projections![rel], rel).toBeDefined();
    lockfile.projections![rel]!.hash = `sha256:${crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex')}`;
    await fs.writeJson(lockfileFile, lockfile, { spaces: 2 });
  };
  const ROLE_REL = `.claude/agents/${ENGINEERING}.md`;
  const GUARD_REL = '.claude/hooks/agents-universe-team-guard.js';
  const formerRole = (text: string): string => text.replace('"matcher":"Agent|Task|Workflow"', '"matcher":"Agent|Task"').replace(/,"workflow:[^"]*"/g, '');
  const formerFile = (text: string): string => text.replace(TEAM_GUARD_SCRIPT, () => FORMER_TEAM_GUARD_SCRIPT);
  /** The install as the former release left it: role, role script, settings script and settings entry. */
  const formerInstall = async (): Promise<void> => {
    await install('software-engineering', { sessionGuard: 'project' });
    await age(ROLE_REL, formerRole);
    await age(GUARD_REL, formerFile);
    const teams = mapOf(await fs.readFile(SESSION_TEAM, 'utf8'))!;
    await fs.writeFile(SESSION_TEAM, OLD_SCRIPT(withoutTokens(teams)));
    const settings = await fs.readJson(SETTINGS);
    settings.hooks.PreToolUse.find((group: { matcher: string }) => group.matcher === TEAM_GUARD_MATCHER).matcher = FORMER_TEAM_GUARD_MATCHER;
    await fs.writeJson(SETTINGS, settings, { spaces: 2 });
  };
  const teamGroups = async (): Promise<Array<{ matcher: string; hooks: Array<{ args: string[] }> }>> =>
    (await fs.readJson(SETTINGS)).hooks.PreToolUse.filter((group: { hooks: Array<{ args?: string[] }> }) => group.hooks.some(hook => hook.args?.[0]?.endsWith('session-team-guard.js')));
  const doctorText = async (): Promise<string> => (await DoctorEngine.runDoctor(path.join(PROJECT, '.agents'), 'claude')).warnings.join('\n');

  it('a former install is not called edited, and the doctor says what it does not hold', async () => {
    await formerInstall();
    const text = await doctorText();
    expect(text).not.toMatch(/user-modified|modified|edited by hand|unbounded|no team limit/i);
    expect(text).toContain('team limit in .claude/settings.json is outdated');
    expect(text).toContain('not Workflow');
  });

  it.each([
    ['install', () => install('software-engineering')],
    ['update', () => { vi.spyOn(process, 'cwd').mockReturnValue(PROJECT); return new UpdateEngine().update('__all__', { scope: 'project', cwd: PROJECT } as never); }],
  ])('%s replaces the former guard everywhere', async (_how, act) => {
    await formerInstall();
    await act();
    expect(await fs.readFile(path.join(PROJECT, ROLE_REL), 'utf8')).toContain('"matcher":"Agent|Task|Workflow"');
    expect(await fs.readFile(ROLE_GUARD, 'utf8')).toContain(TEAM_GUARD_SCRIPT);
    expect((await teamGroups()).map(group => group.matcher)).toEqual([TEAM_GUARD_MATCHER]);
    expect(mapOf(await fs.readFile(SESSION_TEAM, 'utf8'))![ENGINEERING]).toEqual(expect.arrayContaining([...LEAD_WORKFLOWS[ENGINEERING]!]));
    expect(await doctorText()).not.toContain('team limit');
  });

  it('removal takes a former install out', async () => {
    await formerInstall();
    await uninstall('software-engineering');
    for (const file of [SETTINGS, SESSION_TEAM, ROLE_GUARD, path.join(PROJECT, ROLE_REL)]) expect(await fs.pathExists(file), file).toBe(false);
  });

  it("moves our entry alone out of a former group that also holds the user's hook", async () => {
    await formerInstall();
    const mine = { type: 'command', command: 'node', args: ['mine.js'] };
    const settings = await fs.readJson(SETTINGS);
    settings.hooks.PreToolUse.find((group: { matcher: string }) => group.matcher === FORMER_TEAM_GUARD_MATCHER).hooks.push(mine);
    await fs.writeJson(SETTINGS, settings, { spaces: 2 });
    expect(await syncSessionTeamGuard(SETTINGS, await installedLeadTeams(PROJECT, await recorded()), PROJECT)).toBeUndefined();
    const groups = (await fs.readJson(SETTINGS)).hooks.PreToolUse as Array<{ matcher: string; hooks: Array<{ args: string[] }> }>;
    expect(groups.find(group => group.matcher === FORMER_TEAM_GUARD_MATCHER)!.hooks).toEqual([mine]);
    expect((await teamGroups()).map(group => [group.matcher, group.hooks.length])).toEqual([[TEAM_GUARD_MATCHER, 1]]);
  });

  it.each([
    ['one character more in the script', async () => fs.appendFile(SESSION_TEAM, ' ')],
    ['a changed handler', async () => { const s = await fs.readJson(SETTINGS); s.hooks.PreToolUse.find((g: { matcher: string }) => g.matcher === FORMER_TEAM_GUARD_MATCHER).hooks[0].timeout = 5; await fs.writeJson(SETTINGS, s); }],
    ['another matcher', async () => { const s = await fs.readJson(SETTINGS); s.hooks.PreToolUse.find((g: { matcher: string }) => g.matcher === FORMER_TEAM_GUARD_MATCHER).matcher = 'Agent'; await fs.writeJson(SETTINGS, s); }],
  ])('leaves a former install with %s and reports it', async (_case, edit) => {
    await formerInstall();
    await edit();
    const teams = await installedLeadTeams(PROJECT, await recorded());
    expect(await inspectSessionTeamGuard(SETTINGS, teams)).toBe('modified');
    const settings = await fs.readJson(SETTINGS);
    expect(await syncSessionTeamGuard(SETTINGS, teams, PROJECT)).toContain('edited by hand');
    expect(await fs.readJson(SETTINGS)).toEqual(settings);
  });

  describe('in the shared user file', () => {
    const USER = path.join(HOME, '.claude', 'settings.json');
    const USER_SCRIPT = path.join(HOME, '.claude', 'hooks', 'agents-universe-session-team-guard.js');
    const A = { [ENGINEERING]: ['backend-architect', ...LEAD_WORKFLOWS[ENGINEERING]!] };
    const OLD_B = { [SECURITY]: ['security-engineer'] };
    const NEW_B = { [SECURITY]: ['security-engineer', ...LEAD_WORKFLOWS[SECURITY]!] };
    const USER_OWNERS = path.join(HOME, '.claude', 'hooks', 'agents-universe-session-team-guard.owners.json');
    /** Another install's folder; the shared file tells installs apart by it. */
    const OTHER = path.join(ROOT, 'other');
    const carried = async () => mapOf(await fs.readFile(USER_SCRIPT, 'utf8'));
    /** As the former release left it: no record of who uses which lead. */
    const formerOfB = async (): Promise<void> => {
      await syncSessionTeamGuard(USER, OLD_B, OTHER);
      await fs.remove(USER_OWNERS);
      await fs.writeFile(USER_SCRIPT, OLD_SCRIPT(OLD_B));
      const settings = await fs.readJson(USER);
      settings.hooks.PreToolUse[0].matcher = FORMER_TEAM_GUARD_MATCHER;
      await fs.writeJson(USER, settings, { spaces: 2 });
    };

    it("a new install keeps the former install's lead, with that lead's workflows", async () => {
      await formerOfB();
      expect(await inspectSessionTeamGuard(USER, A)).toBe('outdated');
      expect(await syncSessionTeamGuard(USER, A, PROJECT)).toBeUndefined();
      expect(await carried()).toEqual({ ...A, ...NEW_B });
      expect((await fs.readJson(USER)).hooks.PreToolUse.map((group: { matcher: string }) => group.matcher)).toEqual([TEAM_GUARD_MATCHER]);
      expect(await fs.readFile(USER_SCRIPT, 'utf8')).toBe(NEW_SCRIPT({ ...A, ...NEW_B }));
    });

    it('an install whose role is still former writes its lead with the workflows beside a new one', async () => {
      await syncSessionTeamGuard(USER, A, OTHER);
      await install('security-operations');
      const rel = `.claude/agents/${SECURITY}.md`;
      await age(rel, formerRole);
      const teams = await installedLeadTeams(PROJECT, await recorded());
      expect(teams[SECURITY]).toEqual(expect.arrayContaining([...LEAD_WORKFLOWS[SECURITY]!]));
      await syncSessionTeamGuard(USER, teams, PROJECT);
      expect(Object.keys((await carried())!).sort()).toEqual([ENGINEERING, SECURITY]);
    });

    it('a removal keeps the former lead of unknown owner and upgrades its entry and script', async () => {
      await formerOfB();
      await syncSessionTeamGuard(USER, {}, PROJECT);
      expect(await fs.readFile(USER_SCRIPT, 'utf8')).toBe(NEW_SCRIPT(NEW_B));
      expect((await fs.readJson(USER)).hooks.PreToolUse.map((group: { matcher: string }) => group.matcher)).toEqual([TEAM_GUARD_MATCHER]);
    });
  });

  it('a global install carries the team guard inline, with the same types', async () => {
    await new InstallEngine().install('software-engineering', { targetDir: path.join(HOME, '.agents'), method: 'copy', fanout: ['claude'], nativeLane: true, scope: 'global' } as never);
    const facts = inspectNativeAgent(await fs.readFile(path.join(HOME, '.claude', 'agents', 'orchestrator-engineering.md'), 'utf8'));
    const project = inspectNativeAgent(await fs.readFile(path.resolve('registry/hosts/claude/agents/orchestrator-engineering.md'), 'utf8'));
    expect(facts.guardFiles).toEqual([]);
    expect([facts.tools, facts.teamTypes, facts.teamWorkflows, facts.seesAllServers]).toEqual([project.tools, project.teamTypes, project.teamWorkflows, true]);
  });
});

/** The script of the user settings file is one for every install; each install may only give up what it owns itself. */
describe('the team guard of the user settings file, shared by two installs', { timeout: 60_000 }, () => {
  const ROOT = path.join(os.tmpdir(), `agents-universe-shared-guard-${process.pid}`);
  const HOME = path.join(ROOT, 'home');
  const A = path.join(ROOT, 'a');
  const B = path.join(ROOT, 'b');
  const USER = path.join(HOME, '.claude', 'settings.json');
  const HOOKS = path.join(HOME, '.claude', 'hooks');
  const SCRIPT = path.join(HOOKS, 'agents-universe-session-team-guard.js');
  const OWNERS = path.join(HOOKS, 'agents-universe-session-team-guard.owners.json');
  const ENGINEERING = 'orchestrator-engineering';
  const SECURITY = 'orchestrator-security';

  const install = (project: string, bundle: string, options: Record<string, unknown> = {}) =>
    new InstallEngine().install(bundle, { targetDir: path.join(project, '.agents'), method: 'copy', fanout: ['claude'], nativeLane: true, sessionGuard: 'user', ...options } as never);
  const uninstall = (project: string, bundle: string, options: Record<string, unknown> = {}) =>
    new UninstallEngine().uninstall(bundle, { targetDir: path.join(project, '.agents'), yes: true, ...options } as never);
  const choose = (project: string, choice: 'project' | false) => new InstallEngine().applySessionGuardChoice(path.join(project, '.agents'), 'project', choice);

  const leads = async (): Promise<string[]> => Object.keys(mapOf(await fs.readFile(SCRIPT, 'utf8'))!).sort();
  const teamMatchers = async (): Promise<string[]> => ((await fs.readJson(USER)).hooks?.PreToolUse ?? [])
    .filter((group: { hooks: Array<{ args?: string[] }> }) => group.hooks.some(hook => hook.args?.[0]?.endsWith('session-team-guard.js')))
    .map((group: { matcher: string }) => group.matcher);
  /** Run the installed script as the host would: the lead starts a type outside its team. */
  const refused = (lead: string): number | null => run([SCRIPT], call('general-purpose', { agent_type: lead })).status;
  const guards = async (expected: string[]): Promise<void> => {
    expect(await leads()).toEqual(expected);
    expect(await teamMatchers()).toEqual([TEAM_GUARD_MATCHER]);
    for (const lead of expected) expect(refused(lead), lead).toBe(2);
  };
  const nothingLeft = async (): Promise<void> => {
    for (const file of [SCRIPT, OWNERS, HOOKS, USER]) expect(await fs.pathExists(file), file).toBe(false);
  };
  /** As an earlier version leaves it: the script and the entry, and no record of who uses which lead. */
  const byEarlierVersion = async (): Promise<void> => { await fs.remove(OWNERS); };

  beforeEach(async () => {
    await fs.remove(ROOT);
    for (const dir of [HOME, A, B]) await fs.ensureDir(dir);
    vi.spyOn(os, 'homedir').mockReturnValue(HOME);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.remove(ROOT);
  });

  it('removing the last bundle of one install keeps the lead of the other', async () => {
    await install(B, 'software-engineering');
    await install(A, 'security-operations');
    await guards([ENGINEERING, SECURITY]);
    await uninstall(A, 'security-operations');
    await guards([ENGINEERING]);
  });

  it('removing the last lead of one install while a leadless bundle stays keeps the lead of the other', async () => {
    await install(B, 'software-engineering');
    await install(A, 'universal-skills');
    await install(A, 'security-operations');
    await uninstall(A, 'security-operations');
    await guards([ENGINEERING]);
  });

  it('installing a leadless bundle keeps the lead of the other install', async () => {
    await install(B, 'software-engineering');
    await install(A, 'universal-skills');
    await guards([ENGINEERING]);
  });

  it('removing a lead that is not the last one takes its key out', async () => {
    await install(A, 'software-engineering');
    await install(A, 'security-operations');
    await uninstall(A, 'security-operations');
    await guards([ENGINEERING]);
  });

  it('a lead of both installs stays until the second one leaves, and then nothing of ours is left', async () => {
    await install(B, 'software-engineering');
    await install(A, 'software-engineering');
    const { notes } = await uninstall(A, 'software-engineering');
    await guards([ENGINEERING]);
    expect(notes.join('\n')).toContain(`stays in ${USER} for ${ENGINEERING}: other installs use it`);
    await uninstall(B, 'software-engineering');
    for (const file of [SCRIPT, OWNERS, HOOKS]) expect(await fs.pathExists(file), file).toBe(false);
    expect((await fs.readJson(USER)).hooks).toBeUndefined();
  });

  it('a first install and its removal leave nothing', async () => {
    await install(A, 'software-engineering');
    expect(await fs.pathExists(OWNERS)).toBe(true);
    const { notes } = await uninstall(A, 'software-engineering');
    await nothingLeft();
    expect(notes.join('\n')).not.toContain('team limit');
  });

  it('records each install under its workspace folder', async () => {
    await install(B, 'software-engineering');
    await install(A, 'security-operations');
    const owners = await fs.readJson(OWNERS) as { version: number; installs: Record<string, string[]>; unknown: string[] };
    expect([owners.version, owners.unknown]).toEqual([1, []]);
    expect(Object.values(owners.installs).sort()).toEqual([[ENGINEERING], [SECURITY]]);
  });

  it('stays one install when its state moves from the sidecar into the store', async () => {
    const sidecar = path.join(A, '.claude', '.agents-universe');
    await install(A, 'software-engineering', { targetDir: sidecar });
    await install(A, 'security-operations', { storeShape: 'store' });
    expect(await fs.pathExists(sidecar)).toBe(false);
    await uninstall(A, 'security-operations');
    await uninstall(A, 'software-engineering');
    await nothingLeft();
  });

  it.runIf(process.platform === 'win32')('takes another letter case of the folder for the same install', async () => {
    await install(A, 'software-engineering');
    await uninstall(A.toUpperCase(), 'software-engineering');
    await nothingLeft();
  });

  it('a dry run writes nothing', async () => {
    await install(B, 'software-engineering');
    await install(A, 'security-operations');
    const before = await Promise.all([SCRIPT, OWNERS, USER].map(file => fs.readFile(file, 'utf8')));
    await uninstall(A, 'security-operations', { dryRun: true });
    await install(A, 'universal-skills', { dryRun: true });
    expect(await Promise.all([SCRIPT, OWNERS, USER].map(file => fs.readFile(file, 'utf8')))).toEqual(before);
  });

  it('turning the guard off in one install keeps the lead of the other', async () => {
    await install(B, 'software-engineering');
    await install(A, 'security-operations');
    const { notes } = await choose(A, false);
    await guards([ENGINEERING]);
    expect(notes.join('\n')).toContain(`stays in ${USER} for ${ENGINEERING}: other installs use it`);
  });

  it('moving the guard to the project file keeps the lead of the other install in the user file', async () => {
    await install(B, 'software-engineering');
    await install(A, 'security-operations');
    await choose(A, 'project');
    await guards([ENGINEERING]);
    expect(Object.keys(mapOf(await fs.readFile(path.join(A, '.claude', 'hooks', 'agents-universe-session-team-guard.js'), 'utf8'))!)).toEqual([SECURITY]);
  });

  it.each([
    ['another lead', 'security-operations', [ENGINEERING]],
    ['the same lead', 'software-engineering', [ENGINEERING]],
  ])('never removes a lead of unknown owner by itself: an install with %s', async (_case, bundle, stays) => {
    await install(B, 'software-engineering');
    await byEarlierVersion();
    await install(A, bundle);
    const { notes } = await uninstall(A, bundle);
    await guards(stays);
    const text = notes.join('\n');
    expect(text).toContain(`still holds ${ENGINEERING}: agents-universe cannot tell which installs use it (for example, an earlier version wrote it, the owners file was deleted, or it was installed while the script was edited by hand)`);
    for (const part of [USER, SCRIPT, OWNERS]) expect(text).toContain(part);
  });

  it('keeps every lead when the install of an earlier version leaves, and says so', async () => {
    await install(A, 'software-engineering');
    await byEarlierVersion();
    const { notes } = await uninstall(A, 'software-engineering');
    await guards([ENGINEERING]);
    expect(notes.join('\n')).toContain(`still holds ${ENGINEERING}`);
  });

  it.each([
    ['not JSON', 'not json'],
    ['another shape', '{"version":1,"installs":[]}'],
    ['a later version', '{"version":2,"installs":{},"unknown":[]}'],
  ])('keeps every lead with an owners file that is %s, and leaves that file', async (_case, text) => {
    await install(B, 'software-engineering');
    await install(A, 'security-operations');
    await fs.writeFile(OWNERS, text);
    const { notes } = await uninstall(A, 'security-operations');
    await guards([ENGINEERING, SECURITY]);
    expect(await fs.readFile(OWNERS, 'utf8')).toBe(text);
    expect(notes.join('\n')).toContain(`keeps every lead: ${OWNERS} cannot be read`);
  });

  it('keeps the entry when the script was edited by hand and another install may use it', async () => {
    await install(B, 'software-engineering');
    await install(A, 'security-operations');
    await fs.appendFile(SCRIPT, '//mine\n');
    const edited = await fs.readFile(SCRIPT, 'utf8');
    const { notes } = await uninstall(A, 'security-operations');
    expect(await teamMatchers()).toEqual([TEAM_GUARD_MATCHER]);
    expect(await fs.readFile(SCRIPT, 'utf8')).toBe(edited);
    expect(notes.join('\n')).toContain(`${SCRIPT} was edited by hand, so agents-universe cannot tell which leads it holds`);
  });

  it.each([
    ['the script cannot be written', SCRIPT],
    ['the owners file cannot be written', OWNERS],
  ])('a removal recovers on the next run when %s', async (_case, blocked) => {
    await install(B, 'software-engineering');
    await install(A, 'software-engineering');
    await install(A, 'security-operations');
    const write = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    const spy = vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      if (args[0] === blocked) throw new Error('EACCES: blocked by the test');
      return write(...args);
    }) as never);
    await expect(uninstall(A, 'security-operations')).rejects.toThrow('blocked by the test');
    spy.mockRestore();
    // Whichever write failed, the other install's lead is still held.
    expect(refused(ENGINEERING)).toBe(2);
    expect(await teamMatchers()).toEqual([TEAM_GUARD_MATCHER]);
    await uninstall(A, 'security-operations');
    await guards([ENGINEERING]);
    expect((await fs.readJson(OWNERS) as { unknown: string[] }).unknown).toEqual([]);
  });

  it('an install whose entry is refused as edited by hand is recorded, and nobody loses a lead', async () => {
    await install(B, 'software-engineering');
    const clean = await fs.readJson(USER);
    const edited = structuredClone(clean);
    edited.hooks.PreToolUse.find((group: { matcher: string }) => group.matcher === TEAM_GUARD_MATCHER).hooks[0].timeout = 5;
    await fs.writeJson(USER, edited);
    await install(A, 'security-operations');
    expect(await leads()).toEqual([ENGINEERING, SECURITY]);
    expect(Object.values((await fs.readJson(OWNERS) as { installs: Record<string, string[]> }).installs).sort()).toEqual([[ENGINEERING], [SECURITY]]);
    const settings = await fs.readJson(USER);
    settings.hooks.PreToolUse.find((group: { matcher: string }) => group.matcher === TEAM_GUARD_MATCHER).hooks[0] = clean.hooks.PreToolUse.find((group: { matcher: string }) => group.matcher === TEAM_GUARD_MATCHER).hooks[0];
    await fs.writeJson(USER, settings);
    await uninstall(A, 'security-operations');
    await guards([ENGINEERING]);
  });

  interface Owners { installs: Record<string, string[]>; unknown: string[] }
  const owners = async (): Promise<Owners> => fs.readJson(OWNERS);
  const recordedLeads = async (): Promise<string[][]> => Object.values((await owners()).installs).sort();
  const editScript = async (): Promise<string> => {
    await fs.appendFile(SCRIPT, '//mine\n');
    return fs.readFile(SCRIPT, 'utf8');
  };
  const editEntry = async (): Promise<void> => {
    const settings = await fs.readJson(USER);
    settings.hooks.PreToolUse.find((group: { matcher: string }) => group.matcher === TEAM_GUARD_MATCHER).hooks[0].timeout = 5;
    await fs.writeJson(USER, settings);
  };
  /** Make the user settings file unreadable as JSON; the returned function puts it back. */
  const breakSettings = async (): Promise<() => Promise<void>> => {
    const before = await fs.readFile(USER, 'utf8');
    await fs.writeFile(USER, '{ // not json\n');
    return () => fs.writeFile(USER, before);
  };
  const installNotes = async (project: string, bundle: string, options: Record<string, unknown> = {}): Promise<string> =>
    ((await install(project, bundle, options)) as { projections?: Array<{ warnings?: string[] }> }).projections?.flatMap(projection => projection.warnings ?? []).join('\n') ?? '';
  const removalNotes = async (project: string, bundle: string): Promise<string> => (await uninstall(project, bundle)).notes.join('\n');
  const EDITED_SCRIPT = `${SCRIPT} was edited by hand, so agents-universe cannot tell which leads it holds`;
  const MISSING_SCRIPT = `runs ${SCRIPT}, which is missing, so Claude Code may refuse every Agent, Task and Workflow call`;

  describe('with a script that is not ours', () => {
    it('keeps the entry when only an unknown lead may be left in it', async () => {
      await install(B, 'software-engineering');
      await byEarlierVersion();
      await install(A, 'security-operations');
      const edited = await editScript();
      const notes = await removalNotes(A, 'security-operations');
      expect(await teamMatchers()).toEqual([TEAM_GUARD_MATCHER]);
      expect(await fs.readFile(SCRIPT, 'utf8')).toBe(edited);
      expect(await owners()).toMatchObject({ installs: {}, unknown: [ENGINEERING] });
      expect(notes).toContain(EDITED_SCRIPT);
    });

    it('keeps the entry also for the only recorded install', async () => {
      await install(A, 'software-engineering');
      const edited = await editScript();
      const notes = await removalNotes(A, 'software-engineering');
      expect(await teamMatchers()).toEqual([TEAM_GUARD_MATCHER]);
      expect(await fs.readFile(SCRIPT, 'utf8')).toBe(edited);
      expect((await owners()).installs).toEqual({});
      expect(notes).toContain(EDITED_SCRIPT);
    });
  });

  describe('with a missing script', () => {
    it.each([
      ['another install records a lead', async () => undefined],
      ['only an unknown lead is left', async () => byEarlierVersion()],
      ['the owners file cannot be read', async () => { await fs.writeFile(OWNERS, 'not json'); }],
    ])('keeps the entry and says what that does when %s', async (_case, prepare) => {
      await install(B, 'software-engineering');
      await prepare();
      await install(A, 'security-operations');
      await fs.remove(SCRIPT);
      const notes = await removalNotes(A, 'security-operations');
      expect(await teamMatchers()).toEqual([TEAM_GUARD_MATCHER]);
      expect(notes).toContain(MISSING_SCRIPT);
      expect(notes).toContain('agents update --all --session-guard user');
      expect(notes).toContain(`delete that entry from ${USER} and then ${OWNERS} by hand`);
    });

    it('says nothing of an entry that is not there', async () => {
      await install(B, 'software-engineering');
      await install(A, 'security-operations');
      await fs.remove(SCRIPT);
      await fs.writeJson(USER, {});
      expect(await removalNotes(A, 'security-operations')).not.toContain('which is missing');
    });

    it.each([
      ['a recorded lead', async () => undefined],
      ['an unknown lead', async () => { await byEarlierVersion(); await install(B, 'universal-skills'); }],
    ])('writing it again names %s it cannot rebuild, keeps the name, and the next sync of its install restores it', async (_case, prepare) => {
      await install(B, 'software-engineering');
      await prepare();
      const before = await owners();
      await fs.remove(SCRIPT);
      const notes = await installNotes(A, 'security-operations');
      expect(await leads()).toEqual([SECURITY]);
      expect(notes).toContain(`does not hold ${ENGINEERING}, which ${OWNERS} records`);
      expect((await owners()).unknown).toEqual(before.unknown);
      expect((await recordedLeads()).flat()).toEqual(expect.arrayContaining(Object.values(before.installs).flat()));
      await install(B, 'software-engineering');
      await guards([ENGINEERING, SECURITY]);
    });

    it('a recorded lead that an existing script does not hold is named too', async () => {
      await install(B, 'software-engineering');
      await install(A, 'security-operations');
      const teams = mapOf(await fs.readFile(SCRIPT, 'utf8'))!;
      await fs.writeFile(SCRIPT, `${sessionTeamGuardScript({ [SECURITY]: teams[SECURITY]! })}\n`);
      expect(await installNotes(A, 'security-operations')).toContain(`does not hold ${ENGINEERING}, which ${OWNERS} records`);
    });

    it('a name that no script holds does not keep the guard alive', async () => {
      await install(B, 'software-engineering');
      await byEarlierVersion();
      await install(B, 'universal-skills');
      await fs.remove(SCRIPT);
      await install(A, 'security-operations');
      await uninstall(A, 'security-operations');
      for (const file of [SCRIPT, OWNERS, HOOKS]) expect(await fs.pathExists(file), file).toBe(false);
    });
  });

  it('with a missing script and an owners file that cannot be read, a sync says only what the script now holds', async () => {
    await install(B, 'software-engineering');
    await install(A, 'security-operations');
    await install(A, 'software-engineering');
    await fs.writeFile(OWNERS, 'not json');
    await fs.remove(SCRIPT);
    const notes = await removalNotes(A, 'security-operations');
    expect(notes).toContain('holds only the leads of this install');
    expect(notes).not.toContain('keeps every lead');
  });

  it('the by-hand route for a name no install uses clears its warning and touches nothing else', async () => {
    await install(B, 'software-engineering');
    await fs.remove(SCRIPT);
    const notes = await installNotes(A, 'security-operations');
    expect(notes).toContain(`If no install uses it, take its name out of ${OWNERS} by hand, from "unknown" and from each list under "installs", and change nothing else.`);
    const record = await owners();
    for (const key of Object.keys(record.installs)) record.installs[key] = record.installs[key]!.filter(lead => lead !== ENGINEERING);
    record.unknown = record.unknown.filter(lead => lead !== ENGINEERING);
    await fs.writeJson(OWNERS, record);
    expect(await installNotes(A, 'security-operations')).not.toContain('does not hold');
    await guards([SECURITY]);
  });

  /** ADR 0068 takes the session guard out of the shared file with the last bundle of an install; the team limit of the others stays. */
  describe('when another install took the session guard out of the shared file', () => {
    const RESEARCH = 'orchestrator-research';
    const sessionGuardThere = async (): Promise<boolean> => JSON.stringify(await fs.readJson(USER).catch(() => ({}))).includes('agents-universe-session-guard.js');
    const record = async (project: string): Promise<unknown> => (await fs.readJson(lockfilePathIn(path.join(project, '.agents'))) as LockfileManifest).sessionGuard;
    /** `install` without the flag: what a plain `agents add` does. */
    const plain = (project: string, bundle: string) => installNotes(project, bundle, { sessionGuard: undefined });
    const update = async (project: string): Promise<void> => {
      vi.spyOn(process, 'cwd').mockReturnValue(project);
      await new UpdateEngine().update('__all__', { scope: 'project', cwd: project } as never);
    };
    const takeOut = async (): Promise<void> => {
      await install(A, 'universal-skills');
      await uninstall(A, 'universal-skills');
      expect(await sessionGuardThere()).toBe(false);
    };

    it('a plain add still records the new lead and holds it, and leaves the session guard absent', async () => {
      await install(B, 'software-engineering');
      await takeOut();
      const before = await record(B);
      const notes = await plain(B, 'deep-research');
      await guards([ENGINEERING, RESEARCH]);
      expect(await recordedLeads()).toEqual([[ENGINEERING, RESEARCH]]);
      expect(await sessionGuardThere()).toBe(false);
      expect(await record(B)).toEqual(before);
      expect(notes).toContain('Session guard not restored');
      await uninstall(B, 'deep-research');
      await guards([ENGINEERING]);
    });

    it('a plain update does the same', async () => {
      await install(B, 'software-engineering');
      await takeOut();
      await plain(B, 'deep-research');
      // As the fault left it: the lead installed, and neither in the script nor in the record.
      const teams = mapOf(await fs.readFile(SCRIPT, 'utf8'))!;
      await fs.writeFile(SCRIPT, `${sessionTeamGuardScript({ [ENGINEERING]: teams[ENGINEERING]! })}\n`);
      const value = await owners();
      for (const key of Object.keys(value.installs)) value.installs[key] = [ENGINEERING];
      await fs.writeJson(OWNERS, value);
      await update(B);
      await guards([ENGINEERING, RESEARCH]);
      expect(await recordedLeads()).toEqual([[ENGINEERING, RESEARCH]]);
      expect(await sessionGuardThere()).toBe(false);
    });

    it('a lead that both installs have stays when the other one leaves', async () => {
      await install(A, 'software-engineering');
      await install(B, 'universal-skills');
      await install(path.join(ROOT, 'c'), 'universal-skills');
      await uninstall(path.join(ROOT, 'c'), 'universal-skills');
      await plain(B, 'software-engineering');
      expect(await recordedLeads()).toEqual([[ENGINEERING], [ENGINEERING]]);
      await uninstall(A, 'software-engineering');
      await guards([ENGINEERING]);
    });

    it('writes nothing when no team guard is there', async () => {
      await install(B, 'universal-skills');
      await takeOut();
      const before = await fs.readFile(USER, 'utf8').catch(() => undefined);
      await plain(B, 'deep-research');
      await update(B);
      expect(await fs.readFile(USER, 'utf8').catch(() => undefined)).toBe(before);
      for (const file of [SCRIPT, OWNERS]) expect(await fs.pathExists(file), file).toBe(false);
    });
  });

  describe('when a sync is refused', () => {
    it('invalid settings: the caller is recorded, so the other install leaving does not take the shared lead', async () => {
      await install(B, 'software-engineering');
      const restore = await breakSettings();
      await install(A, 'software-engineering');
      await restore();
      expect(await recordedLeads()).toEqual([[ENGINEERING], [ENGINEERING]]);
      await uninstall(B, 'software-engineering');
      await guards([ENGINEERING]);
    });

    it('invalid settings: an unknown lead stays unknown', async () => {
      await install(B, 'software-engineering');
      await byEarlierVersion();
      const restore = await breakSettings();
      await install(A, 'software-engineering');
      await restore();
      expect(await owners()).toMatchObject({ unknown: [ENGINEERING] });
      expect(await recordedLeads()).toEqual([[ENGINEERING]]);
    });

    it('an edited script: the caller is recorded, and a lead that nobody had recorded counts as unknown', async () => {
      await install(B, 'software-engineering');
      const clean = await fs.readFile(SCRIPT, 'utf8');
      await editScript();
      await install(A, 'software-engineering');
      await install(A, 'security-operations');
      expect(await recordedLeads()).toEqual([[ENGINEERING], [ENGINEERING, SECURITY]]);
      expect((await owners()).unknown).toEqual([SECURITY]);
      await fs.writeFile(SCRIPT, clean);
      await uninstall(B, 'software-engineering');
      await guards([ENGINEERING]);
    });
  });

  it('a team guard that cannot be changed does not block the removal of the session guard', async () => {
    await install(B, 'software-engineering');
    await install(A, 'security-operations');
    const write = fs.writeFile.bind(fs) as (...args: unknown[]) => Promise<void>;
    vi.spyOn(fs, 'writeFile').mockImplementation((async (...args: unknown[]) => {
      if (args[0] === OWNERS) throw new Error('EPERM: blocked by the test');
      return write(...args);
    }) as never);
    const notes = await removalNotes(A, 'security-operations');
    expect(notes).toMatch(/was not taken out completely \(EPERM: blocked by the test\)/);
    expect(await leads()).toEqual([ENGINEERING]);
    expect(await fs.readFile(USER, 'utf8')).not.toContain('agents-universe-session-guard.js');
    expect(refused(ENGINEERING)).toBe(2);
  });

  describe('a removal that leaves the guard', () => {
    it.each([
      ['there is no team guard', false],
      ['the guard is the other install\'s only', true],
    ])('an install that had no lead says nothing of invalid settings when %s', async (_case, guarded) => {
      if (guarded) await install(B, 'software-engineering');
      else await fs.outputJson(USER, {});
      await breakSettings();
      expect(await installNotes(A, 'universal-skills')).not.toContain('was not taken out');
    });

    it('because its entry was edited: drops the record and says so', async () => {
      await install(A, 'software-engineering');
      await editEntry();
      const notes = await removalNotes(A, 'software-engineering');
      expect(await teamMatchers()).toEqual([TEAM_GUARD_MATCHER]);
      expect(await leads()).toEqual([ENGINEERING]);
      expect((await owners()).installs).toEqual({});
      expect(notes).toContain(`stays in ${USER}: its entry was edited by hand`);
    });

    it.each([
      ['the last owner', false],
      ['one of two', true],
    ])('because the settings file is not valid JSON, as %s: says so', async (_case, shared) => {
      if (shared) await install(B, 'software-engineering');
      await install(A, 'security-operations');
      await breakSettings();
      const notes = await removalNotes(A, 'security-operations');
      expect(notes).toContain(`was not taken out of ${USER}: it is not valid JSON or cannot be read`);
      expect((await recordedLeads()).flat()).toContain(SECURITY);
    });
  });
});
