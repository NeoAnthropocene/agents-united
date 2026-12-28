import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'fs-extra';
import YAML from 'yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InstallEngine } from '../src/core/installer.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { RegistryResolver } from '../src/core/registry.js';
import { readClaudeFactoryMain } from '../src/core/claude-factory-start.js';
import {
  FACTORY_LEAD_TEAM, FACTORY_LEAD_TOOLS, FACTORY_SHARED_ROLES, FACTORY_TEAM_ROLES,
} from '../src/core/claude-factory-declaration.js';
import { deniedToolsFor } from '../src/core/known-tools.js';
import { loadToolPolicy, resolveGrant } from '../src/core/host-profile.js';
import { inspectNativeAgent } from '../src/core/native-guard.js';
import { loadSemanticCore } from '../src/core/semantic-core.js';
import type { LockfileManifest } from '../src/core/types.js';
import { cleanFactoryEnv, coordinatorTree, prepareFactoryCoordinator } from './helpers/factory-coordinator.js';

// ADR 0135, slice 1: the team of the agent factory.
const LEAD = 'orchestrator-agent-factory';
const NEW_ROLES = ['factory-builder', 'factory-author', 'factory-triager'] as const;
const TEAM = ['factory-builder', 'factory-author', 'factory-triager', 'code-reviewer', 'deep-research', 'factory-realizer', 'factory-evaluator', 'factory-sync'];
const WRITERS = ['Bash', 'PowerShell', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit'];
const NEVER = ['Agent', 'Skill', 'WebFetch', 'WebSearch', 'ListMcpResourcesTool', 'ReadMcpResourceTool'];
const roleFile = (name: string): string => `.claude/agents/${name}.md`;
const TEAM_GUARD = '.claude/hooks/agents-universe-team-guard.js';
const frontmatter = (text: string): Record<string, unknown> => YAML.parse(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)![1]!) as Record<string, unknown>;

describe('the table of the factory team', () => {
  it('has the three new roles with their guard, classes and tools, and the lead team in order', () => {
    expect(FACTORY_TEAM_ROLES.map(row => [row.role, row.definition, row.guard])).toEqual([
      ['factory-builder', 'subagent-factory-builder', 'destructive'],
      ['factory-author', 'subagent-factory-author', 'destructive'],
      ['factory-triager', 'subagent-factory-triager', 'read-only'],
    ]);
    for (const row of FACTORY_TEAM_ROLES) {
      expect([...row.capabilities].sort()).toEqual(row.role === 'factory-triager' ? ['handback', 'read', 'report', 'search'] : ['edit', 'handback', 'read', 'report', 'search', 'shell']);
    }
    expect(FACTORY_LEAD_TEAM).toEqual(TEAM);
    expect(FACTORY_SHARED_ROLES).toEqual(['code-reviewer', 'deep-research']);
  });

  it('gives every new role its class grant without the two server-resource tools, and nothing that reaches a server, the web, a Skill or a worker', () => {
    const policy = loadToolPolicy('registry', 'claude');
    for (const row of FACTORY_TEAM_ROLES) {
      const grant = resolveGrant(policy, [...row.capabilities], { subagent: true, background: false }).tools;
      expect([...row.tools].sort(), row.role).toEqual(grant.filter(tool => !['ListMcpResourcesTool', 'ReadMcpResourceTool'].includes(tool)).sort());
      for (const tool of row.tools) expect(NEVER.includes(tool) || tool.startsWith('mcp__'), `${row.role} ${tool}`).toBe(false);
    }
    const triager = FACTORY_TEAM_ROLES.find(row => row.role === 'factory-triager')!;
    for (const tool of triager.tools) expect(WRITERS, tool).not.toContain(tool);
  });

  it('pins the lead tools to the grant of the lead core', async () => {
    const core = (await loadSemanticCore('registry')).get(LEAD)!;
    const grant = resolveGrant(loadToolPolicy('registry', 'claude'), core.capabilities!, { subagent: false, background: false }).tools;
    expect([...FACTORY_LEAD_TOOLS].sort()).toEqual([...grant].sort());
  });

  it.each(NEW_ROLES)('%s stands in the registry with exactly the tools of the table and no mechanics of its own', name => {
    const row = FACTORY_TEAM_ROLES.find(item => item.role === name)!;
    const text = fs.readFileSync(path.resolve('registry/hosts/claude/agents', `${name}.md`), 'utf8');
    const meta = frontmatter(text);
    expect(Object.keys(meta).sort()).toEqual(['description', 'effort', 'hooks', 'model', 'name', 'tools']);
    expect([meta.model, meta.effort]).toEqual(['sonnet', 'medium']);
    expect(inspectNativeAgent(text).tools.sort()).toEqual([...row.tools].sort());
    expect(inspectNativeAgent(text).guard).toBe(row.guard);
  });
});

describe('the factory team through a real install', () => {
  let fixture: Awaited<ReturnType<typeof prepareFactoryCoordinator>>;
  beforeEach(async () => { fixture = await prepareFactoryCoordinator(); });
  afterEach(async () => { await fs.remove(fixture.root); });

  const install = (bundle = 'agent-factory') => new InstallEngine(new RegistryResolver(fixture.registry)).install(bundle, fixture.options);
  const lockFile = () => path.join(fixture.state, 'agents-universe.json');
  const lockOf = async () => await fs.readJson(lockFile()) as LockfileManifest;
  const refreshHash = async (rel: string) => {
    const lock = await lockOf();
    lock.projections![rel]!.hash = `sha256:${crypto.createHash('sha256').update(await fs.readFile(fixture.installed(rel))).digest('hex')}`;
    await fs.writeJson(lockFile(), lock);
  };

  it('installs the lead without a tools line, its team guard, the three new roles and the two shared roles', async () => {
    await install();
    const lead = await fs.readFile(fixture.installed(roleFile(LEAD)), 'utf8');
    const meta = frontmatter(lead);
    expect(meta.tools).toBeUndefined();
    expect([meta.model, meta.effort, meta.background]).toEqual(['opus', 'medium', false]);
    expect(String(meta.disallowedTools).split(', ')).toEqual(deniedToolsFor(FACTORY_LEAD_TOOLS));
    expect(inspectNativeAgent(lead).teamTypes).toEqual([...TEAM, 'web-fetch']);
    const lock = await lockOf();
    for (const rel of [...[LEAD, ...NEW_ROLES, 'factory-realizer', 'factory-evaluator', 'factory-sync', ...FACTORY_SHARED_ROLES].map(roleFile), TEAM_GUARD]) {
      expect(await fs.pathExists(fixture.installed(rel)), rel).toBe(true);
      expect(lock.projections?.[rel]?.owners, rel).toContain('agent-factory');
    }
    const receipt = await fs.readJson(fixture.installed('.claude/skills/coordinate-artifact/assets/claude-binding.json'));
    expect(receipt.roles.map((role: { name: string }) => role.name)).toEqual([LEAD, ...NEW_ROLES]);
    expect(receipt.requiredRoles).toEqual(['factory-realizer', 'factory-evaluator', 'factory-sync']);
    const checked = readClaudeFactoryMain(fixture.workspace).checked.map(item => item.path);
    expect(checked).toEqual(expect.arrayContaining([...[LEAD, ...NEW_ROLES, ...FACTORY_SHARED_ROLES].map(roleFile), TEAM_GUARD]));
  });

  const source = (name: string) => fixture.source(`hosts/claude/agents/${name}.md`);
  const edit = async (file: string, change: (text: string) => string) => {
    const text = await fs.readFile(file, 'utf8');
    const next = change(text);
    expect(next, 'the mutation must change the file').not.toBe(text);
    await fs.writeFile(file, next);
  };
  const leadArgs = (from: string, to: string) => (text: string) => text.replace(from, to);
  const BINDING_REFUSALS: ReadonlyArray<readonly [string, string, (text: string) => string]> = [
    ['a missing team role', LEAD, leadArgs('"factory-triager",', '')],
    ['an additional team role', LEAD, leadArgs('"factory-sync",', '"factory-sync","general-purpose",')],
    ['a renamed team role', LEAD, leadArgs('"code-reviewer",', '"code-review",')],
    ['a missing team guard', LEAD, text => text.replace(/,\{"matcher":"Agent\|Task\|Workflow".*?\]\}\]/, ']')],
    ['a narrower deny list', LEAD, text => text.replace(/^(disallowedTools:.*?), Workflow\b|^(disallowedTools:.*?), [A-Za-z]+$/m, '$1$2')],
    ['a server in the deny list', LEAD, text => text.replace(/^disallowedTools: /m, 'disallowedTools: mcp__github, ')],
    ['a tools line on the lead', LEAD, text => text.replace(/^disallowedTools:/m, 'tools: Read\ndisallowedTools:')],
    ['a wider tools line on the builder', 'factory-builder', text => text.replace(/^tools: /m, 'tools: WebFetch, ')],
    ['a server-resource tool on the triager', 'factory-triager', text => text.replace(/^tools: /m, 'tools: ListMcpResourcesTool, ')],
    ['another model for the author', 'factory-author', text => text.replace('model: sonnet', 'model: opus')],
    ['a Skill preload on the author', 'factory-author', text => text.replace('hooks:', 'skills:\n  - author-skill\nhooks:')],
    ['a missing guard on the triager', 'factory-triager', text => text.replace('hooks:', 'not-hooks:')],
  ];

  it.each(BINDING_REFUSALS)('refuses %s at binding, before any workspace write', async (_label, name, change) => {
    await edit(source(name), change);
    const before = await coordinatorTree(fixture.workspace);
    await expect(install()).rejects.toThrow(/Claude factory/);
    expect(await coordinatorTree(fixture.workspace)).toEqual(before);
  });

  it.each(BINDING_REFUSALS)('refuses %s at start, with a refreshed lock hash', async (_label, name, change) => {
    await install();
    await edit(fixture.installed(roleFile(name)), change);
    await refreshHash(roleFile(name));
    expect(() => readClaudeFactoryMain(fixture.workspace)).toThrow(/Claude factory/);
  });

  it.each(FACTORY_SHARED_ROLES)('refuses an edited shared role %s at start', async name => {
    await install();
    await fs.appendFile(fixture.installed(roleFile(name)), '\nchanged\n');
    expect(() => readClaudeFactoryMain(fixture.workspace)).toThrow(/edited required file/);
  });

  it.each([...FACTORY_SHARED_ROLES.map(roleFile), roleFile('factory-builder'), TEAM_GUARD])('refuses %s when it is missing or unowned', async rel => {
    await install();
    const lock = await lockOf();
    const saved = lock.projections![rel]!.owners;
    lock.projections![rel]!.owners = ['software-engineering'];
    await fs.writeJson(lockFile(), lock);
    expect(() => readClaudeFactoryMain(fixture.workspace)).toThrow(/unowned/);
    lock.projections![rel]!.owners = saved;
    await fs.writeJson(lockFile(), lock);
    expect(() => readClaudeFactoryMain(fixture.workspace)).not.toThrow();
    await fs.remove(fixture.installed(rel));
    expect(() => readClaudeFactoryMain(fixture.workspace)).toThrow(/missing|ENOENT/);
  });

  it.each(FACTORY_SHARED_ROLES)('stops before any write when the user has an own, unmanaged %s file, and installs once it is moved away', async name => {
    const file = fixture.installed(roleFile(name));
    await fs.outputFile(file, '---\nname: mine\n---\nmy own role\n');
    const before = await coordinatorTree(fixture.workspace);
    await expect(install()).rejects.toThrow(/unmanaged delivery collision/);
    expect(await coordinatorTree(fixture.workspace)).toEqual(before);
    await fs.remove(file);
    await install();
    expect(() => readClaudeFactoryMain(fixture.workspace)).not.toThrow();
  });

  it.each([
    ['a missing guard on the reviewer', 'code-reviewer', (text: string) => text.replace(/^hooks:/m, 'not-hooks:')],
    ['a shell on the reviewer', 'code-reviewer', (text: string) => text.replace(/^tools: /m, 'tools: Bash, ')],
    ['an editor on the reviewer', 'code-reviewer', (text: string) => text.replace(/^tools: /m, 'tools: Write, ')],
    ['an open permission mode on the reviewer', 'code-reviewer', (text: string) => text.replace(/^permissionMode: plan/m, 'permissionMode: bypassPermissions')],
    ['a missing guard on the researcher', 'deep-research', (text: string) => text.replace(/^hooks:/m, 'not-hooks:')],
    ['a shell on the researcher', 'deep-research', (text: string) => text.replace(/^tools: /m, 'tools: Bash, ')],
  ] as const)('refuses %s at start, with a refreshed lock hash', async (_label, name, change) => {
    await install();
    await edit(fixture.installed(roleFile(name)), change);
    await refreshHash(roleFile(name));
    expect(() => readClaudeFactoryMain(fixture.workspace)).toThrow(/critical shared role/);
  });

  it('refuses a changed team guard script even with a refreshed lock hash', async () => {
    await install();
    await edit(fixture.installed(TEAM_GUARD), text => `process.exit(0);\n${text}`);
    await refreshHash(TEAM_GUARD);
    expect(() => readClaudeFactoryMain(fixture.workspace)).toThrow(/critical guard bytes differ/);
  });

  const dryRun = async () => {
    const runtime = path.join(fixture.root, 'runtime');
    if (!await fs.pathExists(runtime)) {
      await fs.copy(path.resolve('dist'), path.join(runtime, 'dist'));
      await fs.symlink(path.resolve('node_modules'), path.join(runtime, 'node_modules'), 'junction');
    }
    return spawnSync(process.execPath, [path.join(runtime, 'dist/cli.js'), 'start', 'agent-factory', '--host', 'claude', '--dry-run'], {
      cwd: fixture.workspace, encoding: 'utf8', timeout: 30000, env: cleanFactoryEnv({ CLAUDE_BIN_PATH: process.execPath, PATH: '', CI: 'true' }),
    });
  };

  it.each([
    ['software-engineering', 'agent-factory', 'code-reviewer'],
    ['software-engineering', 'software-engineering', 'code-reviewer'],
    ['deep-research', 'agent-factory', 'deep-research'],
    ['deep-research', 'deep-research', 'deep-research'],
  ] as const)('keeps the shared role with %s installed after %s is removed, and the factory still starts while it is installed', async (other, removed, shared) => {
    await install('agent-factory');
    await install(other);
    const rel = roleFile(shared);
    expect((await lockOf()).projections?.[rel]?.owners?.sort()).toEqual(['agent-factory', other].sort());
    expect((await dryRun()).status).toBe(0);
    await new UninstallEngine(new RegistryResolver(fixture.registry)).uninstall(removed, { targetDir: fixture.state });
    expect(await fs.pathExists(fixture.installed(rel))).toBe(true);
    expect((await lockOf()).projections?.[rel]?.owners).toEqual([removed === 'agent-factory' ? other : 'agent-factory']);
    if (removed !== 'agent-factory') {
      const result = await dryRun();
      expect(result.status, result.stdout + result.stderr).toBe(0);
      expect(result.stdout).toContain(LEAD);
    }
  });
});
