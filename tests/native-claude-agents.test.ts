import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import yaml from 'yaml';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { READ_ONLY_MCP_TOOL_GRANTS } from '../src/core/read-only-mcp-tools.js';
import { GUARD_SCRIPT, NATIVE_GUARD_FILES } from '../src/core/guard.js';
import { deniedToolsFor, deniedToolsForSpecialist, OPEN_SERVER_ROLES } from '../src/core/known-tools.js';
import { TEAM_GUARD_SCRIPT, leadWorkflows, startableTypes } from '../src/core/team-guard.js';
import { HANDBACK_CHECK_REFERENCE, HANDBACK_CHECK_ROLE, expectedWorkerHooks } from '../src/core/handback-check.js';
import { checkFloor, checkHooks, syncFloor, syncHooks } from '../src/core/native-floor.js';
import { loadToolPolicy, resolveGrant } from '../src/core/host-profile.js';
import { inspectNativeAgent, splitTools } from '../src/core/native-guard.js';
import { NATIVE_ROLES } from './helpers/native-roles.js';
import { syncRoster } from '../src/core/native-roster.js';
import { PUBLISHING_START, holdsPublishing, syncPublishing } from '../src/core/native-publishing.js';
import { connectorToolsOf, loadPageTypes, roleStemResolver, typesOfRole } from '../src/core/page-types.js';
import { START_BLOCK_LEADS, syncStartBlock } from '../src/core/native-start-block.js';
import { syncWorkersBlock, WORKERS_BLOCK_LEADS } from '../src/core/native-workers-block.js';
import { REQUESTS_EXEMPT_ROLES, REQUESTS_START, syncRequests } from '../src/core/native-requests.js';
import { MODE_LINE_GATE_SCRIPT } from '../src/core/mode-line-gate.js';
import { READ_ONLY_GUARD_SCRIPT } from '../src/core/readonly-guard.js';
import { loadSemanticCore } from '../src/core/semantic-core.js';
import { FACTORY_LEAD_TEAM, SERVER_RESOURCE_TOOLS } from '../src/core/claude-factory-declaration.js';
import type { SemanticCore } from '../src/core/types.js';
import { attempt, preToolUseGroups } from './helpers/claude-host-hooks.js';
import { allowlist, rosterTypes, teamOf } from './helpers/native-coordinator.js';
import { nativeToolOrder, publishingBlockProblems, requestsBlockProblems } from '../src/core/native-repository-rules.js';
import { withRoutes } from '../src/core/claude-mcp-routes.js';
import { HOLDER_STEMS } from './helpers/artifact-holders.js';

/**
 * Plan 032 PR E — the native Claude agents (milestone 1: code-reviewer; milestone 2: backend-architect,
 * frontend-architect, repo-index; milestone 3: the orchestrator, a main-thread agent). Each file is authored; its Contract Floor block and guard hooks are generated
 * (regenerate with `UPDATE_NATIVE=1 npx vitest run tests/native-claude-agents.test.ts`). Tools must equal the
 * class-derived grant plus the role's declared server tools, and the embedded guard must really block. A lead (ADR 0112) has no `tools` line:
 * its `disallowedTools` names every known built-in outside that grant, and its team guard holds the list of agent types. A media-making
 * specialist of `OPEN_SERVER_ROLES` (ADR 0155) has no `tools` line either: the same deny list, plus `Task`, and no team guard.
 */

interface RoleSpec {
  name: string;
  stem: string;
  guard: 'read-only' | 'destructive';
  permissionMode?: 'plan' | 'acceptEdits';
  skills: string[];
  /** Explicit server tools (read-only roles) or whole servers (roles that may write, as the legacy lane grants). Empty for a lead: it sees every server (ADR 0112). */
  serverTools: string[];
  mutating: boolean;
  /** Tools the role must hold on top of what its classes happen to give: the point of each is in the comment. */
  mustHold: string[];
  /** A coordinator: runs as the main thread (`claude --agent`), so its ceiling includes what a subagent never gets, and it carries the domain map. */
  mainThread?: boolean;
  /** The bundle whose domain map a coordinator carries (default: the Tier-1 engineering bundle). */
  coordinatorBundle?: string;
  /** A lead whose team is a fixed list instead of a bundle's domain map (ADR 0135: the factory lead); it carries no roster block. */
  team?: readonly string[];
  /** Tools of the class grant this role does not hold (ADR 0135: the server-resource tools of the factory's development roles). */
  without?: readonly string[];
  /** What the role searches and works with, when its classes differ from a Tier-1 engineer's (no `LSP` without code intelligence, no `Bash` without a shell). */
  searchTools?: string[];
  workTools?: string[];
  model: string;
  effort: string;
}

/** The single read-only tools of the servers the read-only roles declare: never a whole server. */
const readTools = (...servers: string[]): string[] => servers.flatMap(server => [...READ_ONLY_MCP_TOOL_GRANTS[server]!]);
const MCP_READ_TOOLS = readTools('github', 'context7', 'firecrawl', 'apify');

/** A role that does the work it is delegated needs the shells, editors, monitors, worktrees and task tools, and MCP discovery. */
const WRITER_MUST_HOLD = ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'EnterWorktree', 'ExitWorktree', 'TodoWrite', 'ToolSearch'];

const BASE_ROLES: RoleSpec[] = [
  // ADR 0135: the factory lead and its development roles.
  { name: 'orchestrator-agent-factory', stem: 'orchestrator-agent-factory', guard: 'destructive', skills: ['coordinate-artifact'], serverTools: [], mutating: true, mustHold: ['Agent', 'AskUserQuestion', 'Skill', 'SendMessage', 'WebSearch', 'Workflow', 'Bash', 'Edit', 'Write', 'ToolSearch'], mainThread: true, team: FACTORY_LEAD_TEAM, model: 'opus', effort: 'medium' },
  { name: 'factory-builder', stem: 'subagent-factory-builder', guard: 'destructive', skills: [], serverTools: [], mutating: true, without: SERVER_RESOURCE_TOOLS, mustHold: ['Glob', 'Grep', 'Read', 'ReportFindings', 'SubagentHandback', 'Bash', 'Edit', 'Write'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'factory-author', stem: 'subagent-factory-author', guard: 'destructive', skills: [], serverTools: [], mutating: true, without: SERVER_RESOURCE_TOOLS, mustHold: ['Glob', 'Grep', 'Read', 'ReportFindings', 'SubagentHandback', 'Bash', 'Edit', 'Write'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'factory-triager', stem: 'subagent-factory-triager', guard: 'read-only', skills: [], serverTools: [], mutating: false, without: SERVER_RESOURCE_TOOLS, mustHold: ['Glob', 'Grep', 'Read', 'ReportFindings', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'factory-evaluator', stem: 'subagent-factory-evaluator', guard: 'read-only', skills: ['evaluate-artifact'], serverTools: [], mutating: false, mustHold: ['Glob', 'Grep', 'Read', 'ListMcpResourcesTool', 'ReadMcpResourceTool', 'ReportFindings', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'inherit', effort: 'medium' },
  { name: 'factory-realizer', stem: 'subagent-realize-for-host', guard: 'destructive', skills: ['realize-artifact'], serverTools: [], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'Skill', 'ReportFindings', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'inherit', effort: 'medium' },
  { name: 'factory-sync', stem: 'subagent-host-update-sync', guard: 'read-only', skills: ['sync-host'], serverTools: [], mutating: false, mustHold: ['Glob', 'Grep', 'Read', 'ListMcpResourcesTool', 'ReadMcpResourceTool', 'ReportFindings', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'inherit', effort: 'medium' },
  { name: 'code-reviewer', stem: 'subagent-code-reviewer', guard: 'read-only', permissionMode: 'plan', skills: ['security-audit'], serverTools: MCP_READ_TOOLS, mutating: false, mustHold: ['Glob', 'Grep', 'LSP', 'ReportFindings', 'ToolSearch'], model: 'sonnet', effort: 'medium' },
  { name: 'repo-index', stem: 'subagent-repo-index', guard: 'read-only', permissionMode: 'plan', skills: [], serverTools: MCP_READ_TOOLS, mutating: false, mustHold: ['Glob', 'Grep', 'LSP', 'ToolSearch'], model: 'sonnet', effort: 'medium' },
  { name: 'backend-architect', stem: 'subagent-backend-architect', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: WRITER_MUST_HOLD, model: 'sonnet', effort: 'medium' },
  { name: 'frontend-architect', stem: 'subagent-frontend-architect', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__stitch', 'mcp__context7', 'mcp__chrome-devtools-mcp'], mutating: true, mustHold: WRITER_MUST_HOLD, model: 'sonnet', effort: 'medium' },
  { name: 'accessibility-lead', stem: 'subagent-accessibility-lead', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__chrome-devtools-mcp', 'mcp__context7'], mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TaskCreate', 'TaskUpdate', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  { name: 'distributed-systems-architect', stem: 'subagent-distributed-systems-architect', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'data-engineer', stem: 'subagent-data-engineer', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'devops-engineer', stem: 'subagent-devops-engineer', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'security-engineer', stem: 'subagent-security-engineer', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'cloud-security-architect', stem: 'subagent-cloud-security-architect', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'appsec-penetration-tester', stem: 'subagent-appsec-penetration-tester', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  // The product-design specialists (Tier 1): editors and no shell, like the agency specialists; the design servers with their plugin routes.
  { name: 'design-ops-lead', stem: 'subagent-design-ops-lead', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__figma', 'mcp__stitch']), mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  { name: 'design-researcher', stem: 'subagent-design-researcher', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__firecrawl']), mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  { name: 'design-systems-architect', stem: 'subagent-design-systems-architect', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__figma', 'mcp__stitch']), mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  { name: 'designer-toolkit-expert', stem: 'subagent-designer-toolkit-expert', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__figma', 'mcp__stitch']), mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  { name: 'interaction-designer', stem: 'subagent-interaction-designer', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__figma', 'mcp__stitch']), mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  { name: 'prototype-tester', stem: 'subagent-prototype-tester', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__chrome-devtools-mcp', 'mcp__playwright']), mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  { name: 'ui-designer', stem: 'subagent-ui-designer', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__figma', 'mcp__stitch']), mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  { name: 'ux-strategist', stem: 'subagent-ux-strategist', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__figma']), mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  // The design lead (Tier 1, a domain lead): the engineering lead's cut minus the code-intelligence, workflow and report classes (no code, no saved workflow, no reviewer findings).
  // It has no image tool and no mode-line gate: product-design is a domain bundle (ADR 0053 covers organization leads).
  { name: 'ml-platform-engineer', stem: 'subagent-ml-platform-engineer', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'ai-model-architect', stem: 'subagent-ai-model-architect', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  {
    name: 'orchestrator-design',
    stem: 'orchestrator-design',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: [],
    mutating: true,
    mustHold: [...WRITER_MUST_HOLD, 'Agent', 'AskUserQuestion', 'CronCreate', 'SendMessage', 'Skill'],
    mainThread: true,
    coordinatorBundle: 'product-design',
    searchTools: ['Glob', 'Grep', 'Read'],
    model: 'opus',
    effort: 'medium',
  },
  // The system architect holds editors and no shell (its canonical tools are view, write, replace, grep, find, list): it writes ADRs, C4 diagrams and specs.
  { name: 'system-architect', stem: 'subagent-system-architect', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  // The research specialists: one writes reports and reads the web (no shell), the other only reads and asks (no tool to put a question to the user: the host never gives it to a subagent).
  { name: 'deep-research', stem: 'subagent-deep-research', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__firecrawl', 'mcp__context7']), mutating: true, mustHold: ['Edit', 'Write', 'WebFetch', 'WebSearch', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'TodoWrite'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  { name: 'socratic-mentor', stem: 'subagent-socratic-mentor', guard: 'read-only', skills: [], serverTools: [...readTools('context7'), ...readTools('context7').map(tool => tool.replace('mcp__context7__', 'mcp__plugin_context7_context7__')), ...readTools('firecrawl', 'apify')], mutating: false, mustHold: ['Glob', 'Grep', 'Read', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'TodoWrite'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'business-panel-experts', stem: 'subagent-business-panel-experts', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__markitdown']), mutating: true, mustHold: ['Edit', 'Write', 'WebFetch', 'WebSearch', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'TodoWrite'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  // The SysOps and SRE lead holds editors and no shell (its canonical tools are view, write, replace, grep, find, list, plus task and timer tools): it writes runbooks, alert rules, dashboards and post-mortems. Timers (CronCreate) are not granted to a specialist.
  { name: 'sysops-sre-lead', stem: 'subagent-sysops-sre-lead', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], workTools: ['Edit', 'Write'], model: 'sonnet', effort: 'medium' },
  // The cloud infrastructure architect holds a shell, as its canonical run_command and as devops-engineer does (same canonical tool set): it writes Terraform and Bicep, topology documents and ADRs and runs the platform's validators. Timers (CronCreate) are not granted to a specialist. Canonical effort is `high`; every native specialist is pinned to sonnet/medium (native-ceiling), so `high` is not carried.
  { name: 'cloud-infrastructure-architect', stem: 'subagent-cloud-infrastructure-architect', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  // The database administrator holds a shell, as its canonical run_command and as devops-engineer does (same canonical tool set): it writes migrations, pooler and engine configuration and runbooks and runs them against isolated test databases. Timers (CronCreate) are not granted to a specialist. Its canonical servers are context7 only (no github). Canonical effort is `high`; every native specialist is pinned to sonnet/medium (native-ceiling), so `high` is not carried.
  { name: 'database-administrator', stem: 'subagent-database-administrator', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  // The FinOps cost engineer holds a shell, as its canonical run_command and as devops-engineer does (same canonical tool set): it reads cost and infrastructure files, writes cost reports, alert and budget configuration and ADRs, and runs read-only billing queries only when its brief authorises them. Timers (CronCreate) are not granted to a specialist. Its canonical servers are context7 only (no github). Canonical effort is `medium`, as carried.
  { name: 'finops-cost-engineer', stem: 'subagent-finops-cost-engineer', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  // The two analytics specialists run commands (statistics and tabulation scripts), so they hold a shell and are guarded as writers; the statistician also watches long runs, the literature analyst reads the web only through its server.
  { name: 'statistical-analyst', stem: 'subagent-statistical-analyst', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__markitdown']), mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'Monitor', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'TodoWrite'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'literature-patent-analyst', stem: 'subagent-literature-patent-analyst', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__firecrawl', 'mcp__markitdown']), mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'TodoWrite'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'market-intelligence-analyst', stem: 'subagent-market-intelligence-analyst', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__firecrawl', 'mcp__markitdown']), mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'legal-contract-analyst', stem: 'subagent-legal-contract-analyst', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__markitdown']), mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'operations-strategist', stem: 'subagent-operations-strategist', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__github']), mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'financial-analyst', stem: 'subagent-financial-analyst', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: withRoutes(['mcp__markitdown']), mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'e2e-tester', stem: 'subagent-e2e-tester', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__playwright', 'mcp__chrome-devtools-mcp', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'qa-automation-lead', stem: 'subagent-qa-automation-lead', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__playwright', 'mcp__chrome-devtools-mcp', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TaskCreate', 'TaskUpdate', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'ios-architect', stem: 'subagent-ios-architect', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'android-architect', stem: 'subagent-android-architect', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  { name: 'cross-platform-specialist', stem: 'subagent-cross-platform-specialist', guard: 'destructive', permissionMode: 'acceptEdits', skills: [], serverTools: ['mcp__github', 'mcp__context7'], mutating: true, mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'TodoWrite', 'ToolSearch', 'Skill', 'SendMessage', 'SubagentHandback'], searchTools: ['Glob', 'Grep', 'Read'], model: 'sonnet', effort: 'medium' },
  {
    name: 'orchestrator-engineering',
    stem: 'orchestrator-engineering',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: [],
    mutating: true,
    // Delegation and orchestration: the roster allowlist, dynamic workflows, the user, schedules, watchers and worktrees.
    mustHold: [...WRITER_MUST_HOLD, 'Agent', 'Workflow', 'AskUserQuestion', 'CronCreate', 'SendMessage', 'Skill'],
    mainThread: true,
    // Maintainer decision, plan 032 close-out (after the first real Claude session): the native coordinator is pinned opus / medium.
    model: 'opus',
    effort: 'medium',
  },
  // The security lead (Tier 1, domain bundle): a main-thread coordinator of the security domain. Same ceiling as the engineering lead except
  // that it holds no web tool (its canonical agent has none; Firecrawl is its web route) and no `ReportFindings` (the reviewer's). It holds
  // `Workflow` because the projector replaces the Skill workflow-test with the native workflow of that name whenever a Bundle lists it
  // (secops-application-security does), and the registry check requires the lead of such a Bundle to hold the tool.
  {
    name: 'orchestrator-security',
    stem: 'orchestrator-security',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: [],
    mutating: true,
    mustHold: [...WRITER_MUST_HOLD, 'Agent', 'Workflow', 'AskUserQuestion', 'CronCreate', 'SendMessage', 'Skill'],
    mainThread: true,
    coordinatorBundle: 'security-operations',
    model: 'opus',
    effort: 'medium',
  },
  {
    name: 'orchestrator-system-architecture',
    stem: 'orchestrator-system-architecture',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: [],
    mutating: true,
    // The engineering lead's list minus `Workflow`: the lead's plan does not depend on saved workflows. No Bundle of the architecture domain installs the native workflows (workflow-review,
    // workflow-implement, workflow-test); `full` lists the lead and does install them, and the lead still fans out with parallel `Agent` calls. So it holds no `Workflow` tool (its core declares no `workflow` capability).
    mustHold: [...WRITER_MUST_HOLD, 'Agent', 'AskUserQuestion', 'CronCreate', 'SendMessage', 'Skill'],
    mainThread: true,
    coordinatorBundle: 'system-architecture',
    // The same pin as the engineering coordinator (plan 032 close-out): opus / medium, not the canonical `inherit` / high.
    model: 'opus',
    effort: 'medium',
  },
  {
    name: 'orchestrator-business',
    stem: 'orchestrator-business',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: [],
    mutating: true,
    // The engineering lead's list minus `Workflow` (no bundle of the business domain installs a saved workflow), `LSP` (the lead writes no code), `ReportFindings` (no reviewer in the department) and the worktree tools (the work is documents).
    mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Agent', 'AskUserQuestion', 'CronCreate', 'SendMessage', 'Skill'],
    mainThread: true,
    coordinatorBundle: 'business-strategy',
    searchTools: ['Glob', 'Grep', 'Read'],
    // The same pin as the engineering coordinator (plan 032 close-out): opus / medium, not the canonical `inherit` / high.
    model: 'opus',
    effort: 'medium',
  },
  // Tier 1, the growth-marketing bundle (growth-marketing): five second native files on the cores the digital agency already uses (as `frontend-architect` beside `agency-frontend-architect`),
  // and a lead cut like the engineering lead's minus saved workflows, code intelligence, structured findings and worktrees. These roles run no shell (their cores grant none), so like the
  // Tier 2 teammates they hold the editors and the web; their servers are their canonical set with the routes, and the creative designer holds the image tool as the one tool of the optional `image-gen` server, as the agency copy does (ADR 0079).
  ...[
    { name: 'marketing-growth-strategist', stem: 'subagent-marketing-growth-strategist', serverTools: withRoutes(['mcp__firecrawl']) },
    { name: 'marketing-creative-designer', stem: 'subagent-marketing-creative-designer', serverTools: withRoutes(['mcp__figma', 'mcp__stitch', 'mcp__image-gen__generate_image']) },
    { name: 'marketing-conversion-specialist', stem: 'subagent-marketing-conversion-specialist', serverTools: withRoutes(['mcp__chrome-devtools-mcp', 'mcp__playwright']) },
    { name: 'marketing-content-strategist', stem: 'subagent-marketing-content-strategist', serverTools: withRoutes(['mcp__firecrawl', 'mcp__markitdown']) },
    { name: 'marketing-campaign-specialist', stem: 'subagent-marketing-campaign-specialist', serverTools: withRoutes(['mcp__context7']) },
  ].map(
    (spec): RoleSpec => ({
      ...spec,
      guard: 'destructive',
      permissionMode: 'acceptEdits',
      skills: [],
      mutating: true,
      mustHold: ['Edit', 'Write', 'WebFetch', 'WebSearch', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch'],
      searchTools: ['Glob', 'Grep', 'Read'],
      workTools: ['Edit', 'Write'],
      model: 'sonnet',
      effort: 'medium',
    })
  ),
  // The performance-paid-acquisition add-on's specialist: the first native file on a core of its own (no Tier 2 copy stands on it). Its core grants no shell and no web; it does grant task-tracking, so it holds the task tools,
  // the editors, the messaging and skill classes and the context7 server with the routes; it holds no image server.
  {
    name: 'paid-acquisition-specialist',
    stem: 'subagent-paid-acquisition-specialist',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: withRoutes(['mcp__context7']),
    mutating: true,
    mustHold: ['Edit', 'Write', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'TaskCreate', 'TaskUpdate'],
    searchTools: ['Glob', 'Grep', 'Read'],
    workTools: ['Edit', 'Write'],
    model: 'sonnet',
    effort: 'medium',
  },
  // The product-led-growth add-on's strategist: the first native file on a core of its own (no Tier 2 copy stands on it). Its core grants the task tools through task-tracking but no shell and no web, so it holds
  // the editors, the task tools, the messaging and skill classes and the context7 server with the routes; it holds no image server.
  {
    name: 'plg-strategist',
    stem: 'subagent-plg-strategist',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: withRoutes(['mcp__context7']),
    mutating: true,
    mustHold: ['Edit', 'Write', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'TaskCreate', 'TaskUpdate'],
    searchTools: ['Glob', 'Grep', 'Read'],
    workTools: ['Edit', 'Write'],
    model: 'sonnet',
    effort: 'medium',
  },
  // The lifecycle-email-marketing add-on's specialist: a native file on a core of its own (no Tier 2 copy stands on it). Its core grants the task tools through task-tracking but no shell and no web, so it holds
  // the editors, the task tools, the messaging and skill classes and the markitdown server (which has no routes); it holds no image server.
  {
    name: 'lifecycle-email-specialist',
    stem: 'subagent-lifecycle-email-specialist',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: withRoutes(['mcp__markitdown']),
    mutating: true,
    mustHold: ['Edit', 'Write', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'TaskCreate', 'TaskUpdate'],
    searchTools: ['Glob', 'Grep', 'Read'],
    workTools: ['Edit', 'Write'],
    model: 'sonnet',
    effort: 'medium',
  },
  // The growth-marketing bundle's SEO specialist: a second native file on the core of 'agency-seo-specialist'. Unlike the five marketing roles it holds a shell (its core grants the shell class: crawls,
  // header traces and Lighthouse), so it is guarded as a writer like the Tier 2 SEO specialist. Its servers are its canonical set with the routes; it holds no image server.
  {
    name: 'seo-specialist',
    stem: 'subagent-seo-specialist',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: withRoutes(['mcp__firecrawl', 'mcp__chrome-devtools-mcp']),
    mutating: true,
    mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'WebFetch', 'WebSearch', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch'],
    searchTools: ['Glob', 'Grep', 'Read'],
    model: 'sonnet',
    effort: 'medium',
  },
  {
    name: 'orchestrator-marketing',
    stem: 'orchestrator-marketing',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: [],
    mutating: true,
    // Delegation and orchestration: the roster allowlist, the user, schedules, watchers and the shared task list; no saved workflows (the bundle has none), no worktrees, no code intelligence, no structured findings.
    mustHold: ['Agent', 'AskUserQuestion', 'Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'CronCreate', 'SendMessage', 'Skill', 'TaskCreate', 'TaskList', 'TaskUpdate'],
    mainThread: true,
    coordinatorBundle: 'growth-marketing',
    searchTools: ['Glob', 'Grep', 'Read'],
    model: 'opus',
    effort: 'medium',
  },
  {
    name: 'orchestrator-research',
    stem: 'orchestrator-research',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: [],
    mutating: true,
    // The engineering lead's list minus `Workflow`, `EnterWorktree`, `ExitWorktree` and `LSP` (see the header of tests/native-claude-orchestrator-research.test.ts for the four decided leave-outs).
    mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'Agent', 'AskUserQuestion', 'CronCreate', 'SendMessage', 'Skill', 'WebSearch', 'WebFetch'],
    mainThread: true,
    coordinatorBundle: 'deep-research',
    searchTools: ['Glob', 'Grep', 'Read'],
    // The same pin as the other coordinators (plan 032 close-out): opus / medium, not the canonical `inherit` / high.
    model: 'opus',
    effort: 'medium',
  },
  // The Prime Orchestrator (universal-orchestration, a domain bundle with no specialist): a main-thread front door that routes and holds no `Agent` tool, so it has no allowlist and no roster (the harness syncs a roster
  // only for a role that holds `Agent`). Its core declares none of `delegate`, `web`, `workflow`, `artifacts`, `code-intel`, `worktree`, `report`, `handback` or `plan`.
  {
    name: 'orchestrator-universal',
    stem: 'orchestrator-universal',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: [],
    mutating: true,
    mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'Monitor', 'TodoWrite', 'ToolSearch', 'AskUserQuestion', 'CronCreate', 'SendMessage', 'Skill'],
    mainThread: true,
    coordinatorBundle: 'universal-orchestration',
    searchTools: ['Glob', 'Grep', 'Read'],
    // The same pin as the other coordinators (plan 032 close-out): opus / medium, not the canonical `inherit` / high.
    model: 'opus',
    effort: 'medium',
  },
  // Tier 2 (plan 032 follow-up 2, ADR 0036): the digital-agency team. Teammates are specialists with editors and no shell, so no `Bash`,
  // `LSP` or worktree; they carry the destructive-command guard in their own frontmatter (it guards them as subagents and the lead's
  // main thread; for an in-process teammate only a settings-level guard applies, see the Tier-2 suite).
  ...[
    { name: 'agency-growth-strategist', stem: 'subagent-marketing-growth-strategist', serverTools: withRoutes(['mcp__firecrawl']) },
    // Plan 036 S19 (ADR 0049): the image route is the one tool of the optional `image-gen` server, not the server (least privilege; the server has one tool today and may gain others).
    { name: 'agency-creative-designer', stem: 'subagent-marketing-creative-designer', serverTools: withRoutes(['mcp__figma', 'mcp__stitch', 'mcp__image-gen__generate_image']) },
    { name: 'agency-conversion-specialist', stem: 'subagent-marketing-conversion-specialist', serverTools: withRoutes(['mcp__chrome-devtools-mcp', 'mcp__playwright']) },
  ].map(
    (spec): RoleSpec => ({
      ...spec,
      guard: 'destructive',
      permissionMode: 'acceptEdits',
      skills: [],
      mutating: true,
      mustHold: ['Edit', 'Write', 'WebFetch', 'WebSearch', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch'],
      searchTools: ['Glob', 'Grep', 'Read'],
      workTools: ['Edit', 'Write'],
      model: 'sonnet',
      effort: 'medium',
    })
  ),
  // Tier 2, the rest of the roster (ADR 0039). The three with editors and no shell are cut like the pilots; the four that run commands (SEO audits,
  // test runs, compliance evidence, the build) hold a shell, so they are also guarded as writers, and the two that watch long runs hold `Monitor`.
  ...[
    { name: 'agency-content-strategist', stem: 'subagent-marketing-content-strategist', serverTools: withRoutes(['mcp__firecrawl', 'mcp__markitdown']) },
    { name: 'agency-campaign-specialist', stem: 'subagent-marketing-campaign-specialist', serverTools: withRoutes(['mcp__context7']) },
  ].map(
    (spec): RoleSpec => ({
      ...spec,
      guard: 'destructive',
      permissionMode: 'acceptEdits',
      skills: [],
      mutating: true,
      mustHold: ['Edit', 'Write', 'WebFetch', 'WebSearch', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch'],
      searchTools: ['Glob', 'Grep', 'Read'],
      workTools: ['Edit', 'Write'],
      model: 'sonnet',
      effort: 'medium',
    })
  ),
  ...[
    { name: 'agency-seo-specialist', stem: 'subagent-seo-specialist', serverTools: withRoutes(['mcp__firecrawl', 'mcp__chrome-devtools-mcp']), extra: ['WebFetch', 'WebSearch'] },
    { name: 'agency-qa-automation-lead', stem: 'subagent-qa-automation-lead', serverTools: withRoutes(['mcp__playwright', 'mcp__chrome-devtools-mcp', 'mcp__context7']), extra: ['Monitor', 'TaskCreate', 'TaskUpdate'] },
    { name: 'agency-compliance-grc-specialist', stem: 'subagent-compliance-grc-specialist', serverTools: withRoutes(['mcp__markitdown', 'mcp__context7', 'mcp__github__search_code', 'mcp__github__get_file_contents', 'mcp__github__list_pull_requests', 'mcp__github__pull_request_read']), extra: ['WebFetch', 'WebSearch'] },
    // The security copy of the same core (the plain type of the secops-compliance-grc bundle): the same classes and servers, so the same tools.
    { name: 'compliance-grc-specialist', stem: 'subagent-compliance-grc-specialist', serverTools: withRoutes(['mcp__markitdown', 'mcp__context7', 'mcp__github__search_code', 'mcp__github__get_file_contents', 'mcp__github__list_pull_requests', 'mcp__github__pull_request_read']), extra: ['WebFetch', 'WebSearch'] },
    { name: 'agency-frontend-architect', stem: 'subagent-frontend-architect', serverTools: withRoutes(['mcp__stitch', 'mcp__context7', 'mcp__chrome-devtools-mcp']), extra: ['LSP', 'Monitor', 'EnterWorktree', 'ExitWorktree', 'TodoWrite'] },
  ].map(
    ({ extra, ...spec }): RoleSpec => ({
      ...spec,
      guard: 'destructive',
      permissionMode: 'acceptEdits',
      skills: [],
      mutating: true,
      mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', ...extra],
      // Only the frontend architect has code intelligence; the other three search with `Glob` and `Grep` and have no `LSP`.
      searchTools: extra.includes('LSP') ? ['Glob', 'Grep', 'LSP', 'Read'] : ['Glob', 'Grep', 'Read'],
      model: 'sonnet',
      effort: 'medium',
    })
  ),
  {
    name: 'agency-motion-designer', stem: 'subagent-motion-designer', guard: 'destructive', permissionMode: 'acceptEdits', skills: [],
    serverTools: [], mutating: true,
    mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'Monitor', 'TaskGet', 'TaskUpdate'],
    searchTools: ['Glob', 'Grep', 'Read'],
    model: 'sonnet', effort: 'medium',
  },
  {
    name: 'agency-3d-designer', stem: 'subagent-3d-designer', guard: 'destructive', permissionMode: 'acceptEdits', skills: [],
    serverTools: [], mutating: true,
    mustHold: ['Artifact', 'Bash', 'PowerShell', 'Edit', 'Write', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'Monitor', 'TaskGet', 'TaskUpdate'],
    searchTools: ['Glob', 'Grep', 'Read'],
    model: 'sonnet', effort: 'medium',
  },
  {
    name: 'agency-sound-designer', stem: 'subagent-sound-designer', guard: 'destructive', permissionMode: 'acceptEdits', skills: [],
    serverTools: [], mutating: true,
    mustHold: ['Bash', 'PowerShell', 'Edit', 'Write', 'Skill', 'SendMessage', 'SubagentHandback', 'ToolSearch', 'Monitor', 'TaskGet', 'TaskUpdate'],
    searchTools: ['Glob', 'Grep', 'Read'],
    model: 'sonnet', effort: 'medium',
  },
  {
    name: 'orchestrator-digital-agency',
    stem: 'orchestrator-digital-agency',
    guard: 'destructive',
    permissionMode: 'acceptEdits',
    skills: [],
    serverTools: [],
    mutating: true,
    // The lead of an Agent Team: the roster allowlist, the user, the shared task list, schedules and watchers; no workflows (the bundle has none).
    mustHold: ['Agent', 'AskUserQuestion', 'SendMessage', 'Skill', 'TaskCreate', 'TaskList', 'TaskUpdate', 'Bash', 'Edit', 'Write', 'CronCreate', 'Monitor', 'PushNotification', 'ToolSearch'],
    mainThread: true,
    coordinatorBundle: 'digital-agency',
    searchTools: ['Glob', 'Grep', 'Read'],
    model: 'opus',
    effort: 'medium',
  },
];

/** ADR 0078: the page types of a role, from the committed table: a specialist's own list, a lead's union over the roles of its `Agent(...)` allowlist. */
const PAGE_TYPES = loadPageTypes('registry', 'claude');
const pageTypesOf = (stem: string, coordinator: boolean, tools: readonly string[]) => typesOfRole(PAGE_TYPES, { stem, coordinator, tools }, roleStemResolver('registry'));

/**
 * ADR 0078: a role holds the Claude Docs connector (the whole server, one plain entry) exactly when its page types include a connector type. The entry is added here from the table, after the
 * servers each role declares, so it is not typed 24 times; `tests/native-claude-artifact-grant.test.ts` derives the same set again and pins its size.
 */
const ROLES: RoleSpec[] = BASE_ROLES.map(role => {
  // Only a holder of the class `artifacts` has page types: a lead that spawns publishers without holding Artifact (the universal lead holds no `Agent` list) has none.
  // A lead names no server: it sees the connector with all the others (ADR 0112).
  const types = !role.mainThread && HOLDER_STEMS.includes(role.stem) ? pageTypesOf(role.stem, false, []) : [];
  // ADR 0138 point 5: every server a role names is named under its plugin and connector forms as well.
  // A media-making specialist names no server either (ADR 0155).
  return { ...role, serverTools: OPEN_SERVER_ROLES.includes(role.name) ? [] : withRoutes([...role.serverTools, ...connectorToolsOf(types)]) };
});

const WRITERS = ['Bash', 'PowerShell', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit'];
const fileOf = (role: RoleSpec): string => path.resolve('registry/hosts/claude/agents', `${role.name}.md`);
const ceilingOf = (role: RoleSpec): string[] =>
  resolveGrant(loadToolPolicy('registry', 'claude'), cores.get(role.stem)!.capabilities ?? [], { subagent: !role.mainThread, background: false }).tools
    .filter(tool => !role.without?.includes(tool));

/** ADR 0112: the types a lead's team guard allows, from the same team list as its `Agent(...)` entry, plus the page reader when it holds `WebFetch`. */
const teamTypesOf = (role: RoleSpec): string[] | undefined =>
  role.mainThread ? startableTypes(ceilingOf(role).includes('Agent') ? [...(role.team ?? teamOf(role.coordinatorBundle))] : [], ceilingOf(role).includes('WebFetch')) : undefined;

/** The held tools as the generator means them: the ceiling, a lead's `Agent` with its team, then the server tools. */
const generatedTools = (role: RoleSpec): string[] =>
  nativeToolOrder(ceilingOf(role).map(tool => (role.mainThread && tool === 'Agent' ? (role.team ? `Agent(${role.team.join(', ')})` : allowlist(role.coordinatorBundle)) : tool)), role.serverTools);

/** ADR 0155: a media-making specialist. No `tools` line, so it sees every connected server; its deny list keeps its built-in tools. */
const isOpen = (role: RoleSpec): boolean => OPEN_SERVER_ROLES.includes(role.name);
/** A role with a deny list in place of a `tools` line. */
const hasDenyList = (role: RoleSpec): boolean => role.mainThread === true || isOpen(role);
const deniedOf = (role: RoleSpec): string[] => (isOpen(role) ? deniedToolsForSpecialist(ceilingOf(role)) : deniedToolsFor(ceilingOf(role)));

/** The one frontmatter line that says what a role holds: a deny list (a lead, a media-making specialist), another role's tools. */
const grantLine = (role: RoleSpec): string =>
  hasDenyList(role) ? `disallowedTools: ${deniedOf(role).join(', ')}` : `tools: ${generatedTools(role).join(', ')}`;

/** The hooks of a role as generated: its guard, for the factory evaluator also its hand-back entry (ADR 0070), for a lead its team guard (ADR 0112), and for a role of `MODE_LINE_GATE_ROLES` also the gate on its first message (ADR 0042); `expectedWorkerHooks` is the one place that says so. */
const guardGroups = (role: RoleSpec): Record<string, unknown> => {
  return { ...expectedWorkerHooks(role.name, role.guard, teamTypesOf(role)) };
};

/** A project directory holding the committed guard scripts where the agents' `${CLAUDE_PROJECT_DIR}/.claude/hooks/...` points. */
const guardProject = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-universe-guard-project-'));
afterAll(() => fs.rmSync(guardProject, { recursive: true, force: true }));
const guardScripts = path.resolve('registry/hosts/claude/hooks');
/** The guard scripts are the inline guards of `src/core`, written out as files (one author), by the same regeneration as the hooks block. */
const SCRIPT_FILES: Array<[string, string]> = [
  ['agents-universe-guard.js', GUARD_SCRIPT],
  ['agents-universe-readonly-guard.js', READ_ONLY_GUARD_SCRIPT],
  ['agents-universe-mode-line-gate.js', MODE_LINE_GATE_SCRIPT],
  ['agents-universe-team-guard.js', TEAM_GUARD_SCRIPT],
];

let cores: Map<string, SemanticCore>;
beforeAll(async () => {
  cores = await loadSemanticCore('registry');
  if (process.env.UPDATE_NATIVE === '1') {
    fs.mkdirSync(guardScripts, { recursive: true });
    for (const [file, script] of SCRIPT_FILES) fs.writeFileSync(path.join(guardScripts, file), `${script}\n`);
    // Specialists first: the coordinator's map is built from their committed files.
    for (const role of [...ROLES].sort((a, b) => Number(a.mainThread ?? false) - Number(b.mainThread ?? false))) {
      if (!fs.existsSync(fileOf(role))) continue;
      const tools = generatedTools(role);
      let synced = syncHooks(syncFloor(fs.readFileSync(fileOf(role), 'utf8'), cores.get(role.stem)!), guardGroups(role)).replace(/^(?:tools|disallowedTools): .*(?:\n[ \t]+\S.*)*$/m, grantLine(role));
      // ADR 0076: the requests block, after the tools line is set (a specialist's open types are computed from it); the factory's fixed-job roles carry none.
      if (!REQUESTS_EXEMPT_ROLES.includes(role.name)) synced = syncRequests(synced, role.mainThread ? 'coordinator' : 'specialist', tools);
      // ADR 0077: the publishing block directly after the requests block, only for a role whose tools hold `Artifact` (a role without it carries none).
      synced = syncPublishing(synced, role.mainThread ? 'coordinator' : 'specialist', tools, pageTypesOf(role.stem, role.mainThread ?? false, tools));
      // A roster block belongs to a lead that spawns the roster: only a main-thread role that holds `Agent` carries one.
      if (role.mainThread && !role.team && ceilingOf(role).includes('Agent')) synced = syncRoster(synced, rosterTypes(role.coordinatorBundle), { webFetch: ceilingOf(role).includes('WebFetch') });
      // ADR 0015, amendment of 2026-12-22: the start block of a department lead.
      if (START_BLOCK_LEADS.includes(role.name)) synced = syncStartBlock(synced);
      // The same amendment: the workers block of every lead that starts a team, directly before its requests block.
      if (WORKERS_BLOCK_LEADS.includes(role.name)) synced = syncWorkersBlock(synced);
      fs.writeFileSync(fileOf(role), synced);
    }
    // A committed specialist that is not in ROLES above (its floor and hooks are kept by its own suite) still gets the requests block, from its own tools line.
    for (const { role, coordinator, stem } of NATIVE_ROLES) {
      const file = path.resolve('registry/hosts/claude/agents', `${role}.md`);
      if (ROLES.some(spec => spec.name === role) || REQUESTS_EXEMPT_ROLES.includes(role) || !fs.existsSync(file)) continue;
      const text = fs.readFileSync(file, 'utf8');
      const synced = syncRequests(text, coordinator ? 'coordinator' : 'specialist', inspectNativeAgent(text).tools);
      const ownTools = inspectNativeAgent(text).tools;
      fs.writeFileSync(file, syncPublishing(synced, coordinator ? 'coordinator' : 'specialist', ownTools, pageTypesOf(stem, coordinator, ownTools)));
    }
  }
  // A project directory where the agents' `${CLAUDE_PROJECT_DIR}/.claude/hooks/...` points: the committed scripts, as installed.
  for (const [file] of SCRIPT_FILES) {
    fs.mkdirSync(path.join(guardProject, '.claude/hooks'), { recursive: true });
    fs.copyFileSync(path.join(guardScripts, file), path.join(guardProject, '.claude/hooks', file));
  }
});

describe.each(ROLES)('native Claude $name', role => {
  const read = (): string => fs.readFileSync(fileOf(role), 'utf8').replace(/\r\n/g, '\n');
  const frontmatter = (): Record<string, any> => yaml.parse(/^---\n([\s\S]*?)\n---\n/.exec(read())![1]);
  /** What the role holds: its `tools` line, or for a lead what its deny list and team guard leave (ADR 0112). */
  const declared = (): string[] => inspectNativeAgent(read()).tools;
  /** Tool names with an `Agent(...)` allowlist reduced to `Agent`. */
  const declaredNames = (): string[] => declared().map(tool => tool.split('(')[0]);

  it('honors the Contract Floor from the Semantic Core, exactly as generated', () => {
    expect(checkFloor(read(), cores.get(role.stem)!)).toEqual([]);
  });

  it('carries the requests block of ADR 0076, exactly as generated, unless it is a fixed-job factory role', () => {
    const exempt = REQUESTS_EXEMPT_ROLES.includes(role.name);
    expect(requestsBlockProblems(read(), { kind: role.mainThread ? 'coordinator' : 'specialist', name: role.name, tools: declared() })).toEqual([]);
    expect(read().includes(REQUESTS_START)).toBe(!exempt);
  });

  it('carries the publishing block of ADR 0077, exactly as generated, exactly when its tools line holds Artifact', () => {
    expect(publishingBlockProblems(read(), { kind: role.mainThread ? 'coordinator' : 'specialist', name: role.name, tools: declared(), types: pageTypesOf(role.stem, role.mainThread ?? false, declared()), catalogue: PAGE_TYPES.types, seesAllServers: inspectNativeAgent(read()).seesAllServers })).toEqual([]);
    expect(read().includes(PUBLISHING_START)).toBe(holdsPublishing(declared()));
  });

  it('carries its guard, exactly as generated, and the embedded guard really blocks', () => {
    expect(checkHooks(read(), guardGroups(role))).toEqual([]);
    const groups = preToolUseGroups(read()).map(group => ({ matcher: group.matcher ?? '', hooks: group.hooks as Array<{ command: string; args: string[] }> }));
    // The host's own rules: which hooks match the call, `${CLAUDE_PROJECT_DIR}` substituted, no shell, exit 2 blocks.
    // Fired as a subagent of the role (it carries an `agent_id`), which is the case the guards were written for; the lead's mode-line gate leaves such calls
    // alone and has its own tests (tests/claude-mode-line-gate.test.ts).
    const fire = (tool_name: string, tool_input: object): number => (attempt(read(), guardProject, { tool: tool_name, input: tool_input as Record<string, unknown> }, { agentType: role.name }).blocked ? 2 : 0);
    // Every entry is `node <one script>`: a guard script under .claude/hooks, or (the factory evaluator only) the hand-back script of its Skill.
    for (const group of groups) for (const hook of group.hooks) {
      const handback = role.name === HANDBACK_CHECK_ROLE && hook.args[0] === HANDBACK_CHECK_REFERENCE;
      // Only the team guard of a lead takes arguments after its script: the types it allows and its workflow tokens.
      const team = hook.args[0] === NATIVE_GUARD_FILES.team.reference;
      expect([hook.command, team ? hook.args.slice(1) : hook.args.length - 1, handback || hook.args[0].startsWith('${CLAUDE_PROJECT_DIR}/.claude/hooks/agents-universe-')]).toEqual(['node', team ? [...teamTypesOf(role)!, ...leadWorkflows(role.name)] : 0, true]);
    }
    const covered = (tool: string): boolean => groups.some(group => new RegExp(`^(?:${group.matcher})$`).test(tool));
    if (role.guard === 'read-only') {
      expect(groups).toHaveLength(role.name === HANDBACK_CHECK_ROLE ? 2 : 1);
      expect(role.mainThread ?? false).toBe(false);
      expect(fire('Write', { file_path: 'C:\\repo\\src\\a.ts' })).toBe(2);
      expect(fire('Bash', { command: 'git push --force' })).toBe(2);
      expect(fire('mcp__github__create_pull_request', {})).toBe(2);
      expect(fire('Grep', { pattern: 'x' })).toBe(0);
      expect(fire('mcp__github__get_file_contents', {})).toBe(0);
    } else {
      expect(fire('Bash', { command: 'git push --force origin main' })).toBe(2);
      expect(fire('PowerShell', { command: 'git push -f origin main' })).toBe(2);
      expect(fire('Write', { file_path: 'C:\\repo\\.env' })).toBe(2);
      expect(fire('Write', { file_path: 'C:\\repo\\.env.example' })).toBe(0);
      expect(fire('Bash', { command: 'git push --force-with-lease' })).toBe(0);
    }
    // Every shell and file writer the role holds sits behind a guard matcher.
    for (const tool of WRITERS.filter(tool => declared().includes(tool))) expect(covered(tool), `${tool} must be guarded`).toBe(true);
  });

  it('holds its whole capability-class ceiling plus its server tools, and the tools its work needs', () => {
    // The widest resolution (foreground): a tool a background subagent does not keep is simply absent there, so the same
    // definition is right for both. Narrowing a role is done by narrowing its classes in the Semantic Core, not per tool.
    // A coordinator is resolved as the main thread (it launches workflows and asks the user); a specialist as a subagent.
    expect(declaredNames()).toEqual(expect.arrayContaining(role.mustHold));
    expect(declaredNames().filter(tool => !tool.startsWith('mcp__')).sort()).toEqual([...ceilingOf(role)].sort());
    expect(declared().filter(tool => tool.startsWith('mcp__')).sort()).toEqual([...role.serverTools].sort());
    // The committed line is the generator's line, character for character (ADR 0072).
    expect(read().split('\n---\n')[0]!.split('\n')).toContain(grantLine(role));
  });

  it('has a tools line, or a deny list that leaves exactly its grant and every server: a lead with its team guard (ADR 0112), a media specialist that cannot start anyone (ADR 0155)', () => {
    const facts = inspectNativeAgent(read());
    expect([frontmatter().tools === undefined, facts.seesAllServers, facts.unbounded]).toEqual([hasDenyList(role), hasDenyList(role), false]);
    expect(facts.teamTypes).toEqual(teamTypesOf(role));
    if (!hasDenyList(role)) return expect(frontmatter().disallowedTools).toBeUndefined();
    const denied = splitTools(frontmatter().disallowedTools);
    expect(denied).toEqual(deniedOf(role));
    if (isOpen(role)) expect(denied).toEqual(expect.arrayContaining(['Agent', 'Task', 'Workflow']));
    // No server is blocked, no wildcard, no specifier (a specifier would remove the whole tool).
    expect(denied.filter(tool => !/^[A-Za-z]+$/.test(tool) || tool.startsWith('mcp__'))).toEqual([]);
  });

  it('has Glob and Grep, and no delegation, workflow or scheduling tool', () => {
    expect(declaredNames()).toEqual(expect.arrayContaining(role.searchTools ?? ['Glob', 'Grep', 'LSP', 'Read']));
    for (const forbidden of role.mainThread ? [] : ['Agent', 'Workflow', 'CronCreate']) expect(declaredNames(), forbidden).not.toContain(forbidden);
    if (!role.mutating) for (const writer of WRITERS) expect(declaredNames(), writer).not.toContain(writer);
    else expect(declaredNames()).toEqual(expect.arrayContaining(role.workTools ?? ['Bash', 'Edit', 'Write']));
  });

  it('keeps the frontmatter small and the description short enough for delegation routing', () => {
    const meta = frontmatter();
    expect(meta.name).toBe(role.name);
    expect(String(meta.description).length).toBeLessThanOrEqual(300);
    expect(meta.permissionMode).toBe(role.permissionMode);
    expect([meta.model, meta.effort]).toEqual([role.model, role.effort]);
    expect(meta.skills ?? []).toEqual(role.skills);
    for (const skill of role.skills) expect(fs.existsSync(path.resolve('registry/skills', skill, 'SKILL.md')), skill).toBe(true);
  });

  // The generated requests block (ADR 0076) stays in the scan. A specialist's block names no tool. A lead's block names `Workflow` in two conditional sentences only: the saved-workflow
  // row ("when `Workflow` is among your tools") and the note on what the host withholds from a lead that runs as a subagent. Six leads lack the tool, so for a lead those two mentions are exempt;
  // every other tool the block names, and any other mention of `Workflow` in it, must be in the grant.
  const WORKFLOW_SENTENCES: RegExp[] = [/when `Workflow` is among your tools/g, /withholds `AskUserQuestion`, `Workflow` and `ScheduleWakeup`/g];
  const REQUESTS_BLOCK = /<!-- agents-universe:requests:start[^>]*-->[\s\S]*?<!-- agents-universe:requests:end -->/;
  const PUBLISHING_BLOCK = /<!-- agents-universe:publishing:start[^>]*-->[\s\S]*?<!-- agents-universe:publishing:end -->/;
  /** The tool names a text puts in backticks that the role's grant does not hold; `exemptWorkflowSentences` blanks the token in the two sentences above. */
  const ungranted = (text: string, exemptWorkflowSentences: boolean): string[] => {
    const catalog = new Set(loadToolPolicy('registry', 'claude').catalog.map(entry => entry.name));
    const held = new Set(declaredNames());
    // A lead sees every connected server (ADR 0112), so no server tool it names is outside its grant.
    const allServers = inspectNativeAgent(read()).seesAllServers;
    const scanned = exemptWorkflowSentences ? WORKFLOW_SENTENCES.reduce((acc, sentence) => acc.replace(sentence, found => found.replace('`Workflow`', 'Workflow')), text) : text;
    return [...scanned.matchAll(/`([A-Za-z_][\w-]*)`/g)].map(match => match[1]).filter(token => (catalog.has(token) || (token.startsWith('mcp__') && !allServers))
      && !(held.has(token) || [...held].some(tool => tool.startsWith('mcp__') && token.startsWith(`${tool}__`))));
  };

  it('flags a `Workflow` mention in a lead\'s requests block that is not one of the two conditional sentences', () => {
    if (!role.mainThread || declaredNames().includes('Workflow')) return;
    const block = REQUESTS_BLOCK.exec(read().split('<!-- agents-universe:floor:end -->')[1])?.[0];
    if (block === undefined) return;
    expect(ungranted(block, true)).toEqual([]);
    const planted = block.replace('<!-- agents-universe:requests:end -->', '- Always start with `Workflow`.\n<!-- agents-universe:requests:end -->');
    expect(ungranted(planted, true)).toEqual(['Workflow']);
  });

  it('names no tool outside its grant, and only skills that exist, in the authored guidance', () => {
    // The generated publishing block (ADR 0077) is checked by its own suite: it names the bundled skills design and slides, which only a role that lists them can invoke.
    const authored = read().split('<!-- agents-universe:floor:end -->')[1];
    const withoutPublishing = authored.replace(PUBLISHING_BLOCK, '');
    const body = withoutPublishing.replace(REQUESTS_BLOCK, '');
    const block = REQUESTS_BLOCK.exec(withoutPublishing)?.[0] ?? '';
    expect(ungranted(body, false)).toEqual([]);
    expect(ungranted(block, role.mainThread === true)).toEqual([]);
    // Only a table whose second column is headed "Skill" names skills; other tables (bundles, say) are not checked here.
    let inSkillTable = false;
    for (const line of body.split('\n')) {
      if (/^\|[^|]*\|\s*Skill\s*\|/.test(line)) inSkillTable = true;
      else if (!line.startsWith('|')) inSkillTable = false;
      const row = inSkillTable ? /^\|[^|\n]*\|\s*`([a-z0-9-]+)`\s*\|/.exec(line) : null;
      if (row) expect(fs.existsSync(path.resolve('registry/skills', row[1], 'SKILL.md')), `skill ${row[1]}`).toBe(true);
    }
  });
});

describe('the roster block of a main-thread role follows its Agent tool', () => {
  const leads = ROLES.filter(role => role.mainThread);
  const markers = (text: string, edge: 'start' | 'end'): number => text.split(`<!-- agents-universe:roster:${edge}`).length - 1;

  it('finds main-thread roles that hold Agent, so that no test below passes on an empty list', () => {
    expect(leads.filter(role => ceilingOf(role).includes('Agent')).length).toBeGreaterThan(0);
  });

  it.each(leads)('$name carries exactly one pair of roster markers when it holds Agent, and none when it does not', role => {
    const text = fs.readFileSync(fileOf(role), 'utf8').replace(/\r\n/g, '\n');
    const holdsAgent = inspectNativeAgent(text).tools.some(tool => tool.split('(')[0] === 'Agent');
    expect(holdsAgent).toBe(ceilingOf(role).includes('Agent'));
    // ADR 0135: the factory lead has a fixed team in its text and no generated roster block.
    expect([markers(text, 'start'), markers(text, 'end')]).toEqual(holdsAgent && !role.team ? [1, 1] : [0, 0]);
  });
});
