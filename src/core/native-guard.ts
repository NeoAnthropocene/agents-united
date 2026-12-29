/**
 * Plan 032 Phase 7 — what an installed native Claude agent says about itself that matters to its user: the tools it holds
 * and the PreToolUse guard it carries. `agents doctor` uses it to warn when a role that can run a shell or write files
 * has lost its guard (a safety property); the maintainers' conformance tests use it for the rest. Pure: text in, facts out.
 */
import yaml from 'yaml';
import { EARLIER_GUARD_SCRIPTS, GUARD_SCRIPT, NATIVE_GUARD_FILES, type NativeGuardKind } from './guard.js';
import { READ_ONLY_GUARD_SCRIPT } from './readonly-guard.js';
import { KNOWN_BUILTIN_TOOLS } from './known-tools.js';
import { FORMER_TEAM_GUARD_MATCHER, FORMER_TEAM_GUARD_SCRIPT, isWorkflowToken, TEAM_GUARD_MATCHER, TEAM_GUARD_SCRIPT, WEB_FETCH_TYPE } from './team-guard.js';

export type NativeGuard = 'read-only' | 'destructive' | 'none';

/** Tools that run a command or change a file. Any role holding one needs a guard. */
export const WRITER_TOOLS: readonly string[] = ['Bash', 'PowerShell', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit'];

export interface NativeAgentFacts {
  meta: Record<string, unknown>;
  tools: string[];
  guard: NativeGuard;
  /** The guard script files the hooks name (empty for the inline form): each one must exist, or the host lets the call through. */
  guardFiles: NativeGuardKind[];
  holdsWriter: boolean;
  /**
   * ADR 0112: a lead. No `tools` line; `disallowedTools` and the team guard say what it holds, so `tools` here is every known built-in
   * that is not denied, with `Agent(<team>)`. It sees every connected server, so `tools` names none.
   */
  seesAllServers: boolean;
  /** The types the team guard lets the role start, `web-fetch` included; absent without a team guard. */
  teamTypes?: string[];
  /** ADR 0136: the workflow tokens of the team guard, and whether the guard is the former one, which holds no `Workflow` call. Absent without a team guard. */
  teamWorkflows?: string[];
  teamGuardFormer?: boolean;
  /** No `tools` line and no lead form: the host gives the role every tool. */
  unbounded: boolean;
}

const FRONTMATTER = /^---\n([\s\S]*?)\n---/;

/** Cline tools that run a command or change a file (canonical names). A configured agent holding one needs the guard plugin. */
export const CLINE_WRITER_TOOLS: readonly string[] = ['run_commands', 'editor', 'apply_patch'];

/**
 * Plan 032 Phase 8 — what an installed native Cline agent says about itself: the `tools:` list of its frontmatter (the host
 * enforces it), and whether it holds a tool that runs a command or writes a file. Pure: text in, facts out.
 */
export function inspectClineNativeAgent(text: string): { tools: string[]; holdsWriter: boolean } {
  let tools: string[] = [];
  try {
    const parsed = yaml.parse(FRONTMATTER.exec(text.replace(/\r\n/g, '\n'))?.[1] ?? '') as { tools?: unknown } | null;
    if (Array.isArray(parsed?.tools)) tools = parsed.tools.filter((tool): tool is string => typeof tool === 'string');
  } catch {
    // unreadable frontmatter yields no tools
  }
  return { tools, holdsWriter: tools.some(tool => CLINE_WRITER_TOOLS.includes(tool)) };
}

/** Antigravity tools that run a command or change a file (the shell and editing classes of its catalog). A native agent holding one needs the guard hook. */
export const ANTIGRAVITY_WRITER_TOOLS: readonly string[] = ['run_command', 'write_to_file', 'replace_file_content', 'multi_replace_file_content'];

/**
 * Plan 032 Phase 8 — what an installed native Antigravity agent says about itself: the `tools:` list of its frontmatter (the host
 * enforces it, observed on agy 1.2.15), and whether it holds a tool that runs a command or writes a file. Pure: text in, facts out.
 */
export function inspectAntigravityNativeAgent(text: string): { tools: string[]; holdsWriter: boolean } {
  let tools: string[] = [];
  try {
    const parsed = yaml.parse(FRONTMATTER.exec(text.replace(/\r\n/g, '\n'))?.[1] ?? '') as { tools?: unknown } | null;
    if (Array.isArray(parsed?.tools)) tools = parsed.tools.filter((tool): tool is string => typeof tool === 'string');
  } catch {
    // unreadable frontmatter yields no tools
  }
  return { tools, holdsWriter: tools.some(tool => ANTIGRAVITY_WRITER_TOOLS.includes(tool)) };
}

/** Splits a `tools` value on top-level commas, so `Agent(a, b), Read` is two entries and an allowlist stays whole. */
export function splitTools(value: unknown): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of String(value ?? '')) {
    if (char === '(') depth++;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === ',' && depth === 0) {
      out.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  out.push(current.trim());
  return out.filter(Boolean);
}

type HookGroups = { PreToolUse?: Array<{ matcher?: unknown; hooks?: Array<{ command?: unknown; args?: unknown[]; onFailure?: unknown }> }> } | undefined;

/** The guard a role's hooks carry, and the script files they name (project scope: the guard exists only while the file does). */
function guardOf(hooks: unknown): { guard: NativeGuard; files: NativeGuardKind[] } {
  const scripts: string[] = [];
  const references: string[] = [];
  const groups = (hooks as HookGroups)?.PreToolUse;
  for (const group of Array.isArray(groups) ? groups : []) {
    for (const hook of group.hooks ?? []) {
      if (hook.args?.[0] === '-e' && typeof hook.args[1] === 'string') scripts.push(hook.args[1]);
      // One script file and nothing else; the team guard alone takes arguments after its file.
      const first = hook.args?.[0];
      if (typeof first === 'string' && (hook.args?.length === 1 || first === NATIVE_GUARD_FILES.team.reference)) references.push(first);
    }
  }
  const files = (Object.keys(NATIVE_GUARD_FILES) as NativeGuardKind[]).filter(kind => references.includes(NATIVE_GUARD_FILES[kind].reference));
  if (scripts.includes(READ_ONLY_GUARD_SCRIPT) || files.includes('read-only')) return { guard: 'read-only', files };
  // An inline copy installed before the script last changed is one of our exact earlier scripts. Carrying the ownership marker is not enough:
  // a script that only contains that text (a comment around `process.exit(0)`) guards nothing.
  if (scripts.some(script => script === GUARD_SCRIPT || EARLIER_GUARD_SCRIPTS.includes(script)) || files.includes('destructive')) return { guard: 'destructive', files };
  return { guard: 'none', files };
}

/** What the team guard of a role allows, in either form, or undefined when no group of ours, present or former, holds every `Agent` call to a list. */
function teamGuardOf(hooks: unknown): { types: string[]; workflows: string[]; former: boolean } | undefined {
  const groups = (hooks as HookGroups)?.PreToolUse;
  for (const group of Array.isArray(groups) ? groups : []) {
    const former = group.matcher === FORMER_TEAM_GUARD_MATCHER;
    if (!former && group.matcher !== TEAM_GUARD_MATCHER) continue;
    for (const hook of group.hooks ?? []) {
      if (hook.command !== 'node' || hook.onFailure !== 'block' || !Array.isArray(hook.args)) continue;
      const rest = hook.args[0] === NATIVE_GUARD_FILES.team.reference ? hook.args.slice(1)
        : hook.args[0] === '-e' && hook.args[1] === (former ? FORMER_TEAM_GUARD_SCRIPT : TEAM_GUARD_SCRIPT) ? hook.args.slice(2) : undefined;
      if (!rest?.every((entry): entry is string => typeof entry === 'string')) continue;
      return { types: rest.filter(entry => !isWorkflowToken(entry)), workflows: rest.filter(isWorkflowToken), former };
    }
  }
  return undefined;
}

/** `disallowedTools` as entries, whether the file writes one string or a list. */
const deniedEntries = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : splitTools(value));

/** The built-ins a lead holds: the known ones it does not deny. `Agent` stands with its team, without the page reader. */
function leadTools(denied: ReadonlySet<string>, types: readonly string[]): string[] {
  const team = types.filter(type => type !== WEB_FETCH_TYPE);
  return KNOWN_BUILTIN_TOOLS.filter(tool => !denied.has(tool) && (tool !== 'Agent' || team.length > 0))
    .map(tool => (tool === 'Agent' ? `Agent(${team.join(', ')})` : tool))
    .sort();
}

/** Reads the frontmatter of a native agent file; unreadable frontmatter yields no tools and no guard. */
export function inspectNativeAgent(text: string): NativeAgentFacts {
  const source = text.replace(/\r\n/g, '\n');
  let meta: Record<string, unknown> = {};
  try {
    const parsed = yaml.parse(FRONTMATTER.exec(source)?.[1] ?? '');
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) meta = parsed as Record<string, unknown>;
  } catch {
    meta = {};
  }
  const { guard, files } = guardOf(meta.hooks);
  const team = teamGuardOf(meta.hooks);
  const teamTypes = team?.types;
  const lead = !('tools' in meta) && meta.disallowedTools !== undefined && teamTypes !== undefined;
  const denied = lead ? deniedEntries(meta.disallowedTools) : [];
  const tools = lead ? leadTools(new Set(denied.map(entry => entry.split('(')[0]!)), teamTypes) : splitTools(meta.tools);
  const unbounded = !('tools' in meta) && !lead;
  return {
    meta,
    tools,
    guard,
    guardFiles: files,
    holdsWriter: unbounded || tools.some(tool => WRITER_TOOLS.includes(tool)),
    seesAllServers: lead && !denied.some(entry => entry.startsWith('mcp__')),
    ...(team !== undefined ? { teamTypes: team.types, teamWorkflows: team.workflows, teamGuardFormer: team.former } : {}),
    unbounded,
  };
}

/** A user-facing problem with the guard of an installed native agent, or `undefined` when it is as it should be. */
export function nativeGuardProblem(facts: NativeAgentFacts): string | undefined {
  if (facts.holdsWriter && facts.guard === 'none') return 'holds a shell or file writer but carries no guard';
  if (facts.unbounded) return 'has no `tools` line and no team limit, so it holds every tool';
  if (!facts.holdsWriter && facts.guard !== 'read-only') return 'is a read-only role but lacks the read-only guard';
  return undefined;
}
