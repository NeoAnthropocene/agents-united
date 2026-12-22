import yaml from 'yaml';
import { managedGuardHooks, nativeGuardHooks, NATIVE_GUARD_FILES, type NativeGuardKind } from './guard.js';
import { readOnlyGuardHooks } from './readonly-guard.js';
import { syncHooks } from './native-floor.js';
import { inspectNativeAgent } from './native-guard.js';
import path from 'node:path';
import fs from 'fs-extra';
import type {
  BundleDefinition,
  ClaudePluginManifest,

  InstallScope,
  LedgerDisposition,
  ProjectionKind,
  ResolvedAssets,
  SkillFrontmatter,
  TranslationLedgerEntry,
} from './types.js';
import type { ClaudeDialect } from './types.js';
import { RESIDUE_PATTERNS_BY_HOST } from './residue-patterns.js';
import { CLAUDE_FIELD_POLICY, validateProjectionOverlays } from './overlays.js';
import { nativeHookSource, nativeRoleSource, nativeSkillSource, nativeWorkflowSource, renderNativeHook, renderNativeRole, renderNativeSkill, renderNativeWorkflow } from './native-package.js';
import { isMaintainerOnlySkillPath } from './skill-folder.js';
import { assertClaudeSkillBindings } from './claude-skill-binding.js';
import { assertClaudeContractTaskBinding, assertClaudeContractTaskDelivery, planClaudeContractTaskArtifacts } from './claude-contract-binding.js';
import { assertClaudeFactoryDelivery, planClaudeFactoryArtifacts } from './claude-factory-binding.js';
import { unsupportedSkillNames } from './host-profile.js';
import { hostSections } from './host-sections.js';
import { validateSkillKeys } from './skill-keys.js';

/** Result of rendering one canonical asset into the Claude dialect. */
export interface ClaudeRenderResult {
  content: string;
  ledger: TranslationLedgerEntry[];
}

/** A planned Claude projection artifact (workspace-root-relative POSIX path). */
export interface PlannedClaudeArtifact {
  kind: ProjectionKind;
  canonical?: string;
  relPath: string;
  content?: string;
  sourceFilePath?: string;
  /** ADR 0018 decision 12 — distribution-only artifact: tracked, but never a `projectedTo` target. */
  distributionOnly?: boolean;

  managedMarker: boolean;
  /** A native-only file with no canonical asset, still owned by the bundle that installs it (see `PlannedProjectionArtifact`). */
  ownedByBundle?: boolean;
}

/** Canonical frontmatter keys that map 1:1 into a Claude field (no loss, no ledger row). */
const INLINE_KEYS = new Set([
  'name',
  'description',
  'model',
  'permissionMode',
  'effort',
  'tools',
  'maxIterations',
  'projections',
]);

/**
 * ADR 0018 decision 9 — every canonical feature that cannot survive verbatim carries exactly one
 * disposition. A drop with no entry here is a hard error, never a silent warning.
 */
const FEATURE_LEDGER: Record<string, { disposition: LedgerDisposition; rationale: string }> = {
  version: { disposition: 'mapped', rationale: 'Authoring metadata for the canonical store; no Claude field needed.' },
  type: { disposition: 'mapped', rationale: 'Canonical role discriminator; Claude distinguishes roles by file location.' },
  mainAgent: { disposition: 'mapped', rationale: 'Canonical masthead flag; Claude decides main-thread status at launch (--agent).' },
  subagent: { disposition: 'mapped', rationale: 'Canonical masthead flag; every file under .claude/agents/ is a subagent.' },
  inheritCustomizations: { disposition: 'mapped', rationale: 'Claude loads CLAUDE.md and project memory unless omitClaudeMd is set (flag-gated).' },
  commandExecutionPolicy: { disposition: 'unsupported', rationale: 'Antigravity shell policy has no Claude frontmatter equivalent; Bash permissions cover it.' },
  hooks: { disposition: 'unsupported', rationale: 'Antigravity hook schema (PreInvocation/PostInvocation matchers) differs from Claude hook events; canonical prose hooks are not translated and stay advisory. The one enforced hook is the managed PreToolUse guard every role carries (Plan 022 H5).' },
  rules: { disposition: 'mapped', rationale: 'Agent-referenced rules project into the lean .claude/rules/ lane.' },
  effort: { disposition: 'mapped', rationale: 'Reasoning effort passes through to the Claude effort field.' },
  invoke_subagent: { disposition: 'mapped', rationale: 'Delegation maps to the Claude Agent tool (allowlist on coordinators).' },
  send_message: { disposition: 'approximated', rationale: 'Maps to the Claude SendMessage tool; cross-session reach differs from Antigravity messaging.' },
  manage_task: { disposition: 'approximated', rationale: 'Maps to the Claude task tools (TaskCreate/TaskUpdate), but the live tools reference says they are "provided by default only on the models listed under Task tool availability, and on other models when you opt in" — so the grant can resolve to nothing depending on the model.' },
  schedule: { disposition: 'approximated', rationale: 'Maps to Cron tools, but Antigravity reactive liveness timers are event-driven rather than cron-scheduled.' },
  define_subagent: { disposition: 'approximated', rationale: 'Claude agents are pre-defined: runtime subagent definition is unavailable, so the prompt delegates via the Agent tool.' },
  manage_subagents: { disposition: 'approximated', rationale: 'Claude manages subagent lifecycle itself; the roster is static and the prompt delegates via the Agent tool.' },
  ask_question: { disposition: 'approximated', rationale: 'Claude exposes AskUserQuestion only in the main conversation (excluded from subagents by default).' },
  generate_image: { disposition: 'unsupported', rationale: 'Claude Code exposes no image-generation tool; asset creation must happen outside the agent run.' },
  skills: { disposition: 'degraded', rationale: 'Claude subagents discover project skills and can invoke them; the canonical preload list is not injected to avoid paying its token cost on every spawn.' },
  mcpServers: { disposition: 'mapped', rationale: 'Plan 029 A2 — a canonical `mcpServers:` entry projects into the Claude subagent `mcpServers:` field as a server NAME reference (`- name: <server>`), and the matching grant lands in `tools:` (`mcp__<server>`, its one pinned tool where the server is pinned (ADR 0079: `image-gen` is granted as `mcp__image-gen__generate_image`), or pinned read-only tool names for a read-only role). Credentials, `env` blocks and inline server definitions are never projected (Risk R4).' },
};

const SKILL_FEATURE_LEDGER: typeof FEATURE_LEDGER = {
  'invocation': { disposition: 'mapped', rationale: 'user-only emits disable-model-invocation: true; model-only emits user-invocable: false (ADR 0087).' },
  'activation.paths': { disposition: 'mapped', rationale: 'Projects to the Claude skill paths list (automatic activation only on matching files; ADR 0087).' },
  'tools.allow': { disposition: 'mapped', rationale: 'Each bundled .mjs script becomes one allowed-tools Bash(node ${CLAUDE_SKILL_DIR}/scripts/<path> *) pre-approval for the invoking turn; it pre-approves and does not restrict (ADR 0087).' },
  'arguments': { disposition: 'mapped', rationale: 'Ordered positional names for Claude $name substitution (ADR 0087).' },
  'argumentHint': { disposition: 'mapped', rationale: 'Projects to argument-hint, the autocomplete hint (ADR 0087).' },
  'run': { disposition: 'mapped', rationale: 'run: isolated projects to context: fork, a fresh subagent context; agent and background are left at their defaults (ADR 0087).' },
  'liveContext': { disposition: 'mapped', rationale: 'Each command becomes a generated !`command` line in the projected body only; a non-zero exit aborts the invocation, no || true is added (ADR 0087).' },
  'disable-slash-command': { disposition: 'mapped', rationale: 'Hidden from the / palette while staying model-invocable (Claude polarity: user-invocable, never disable-model-invocation).' },
};

const NESTED_SKILL_FEATURES = new Map([
  ['activation', 'activation.paths'],
  ['tools', 'tools.allow'],
]);

const MARKER_PROFILE = 'claude';
/**
 * The marker string `HostProjector.hasManagedMarker()` greps for. Kept as one constant because
 * the JSON plugin manifest (which cannot carry the HTML-comment form) must contain exactly this
 * substring to be recognised as ours by both `applyCompoundLane` and `agents doctor`.
 */
export const MARKER_PREFIX = 'managed-by: agents-united';

const HOST = 'claude';
export const ENTRYPOINT_RULES: ReadonlySet<string> = new Set(['CLAUDE.md', 'CLAUDE.local.md', 'GEMINI.md', 'AGENTS.md', 'CURSOR.md']);

/**
 * ADR 0018 decision 3 — a coordinator is the delegation hub, so its projected tool set is the
 * translated canonical list unioned with this baseline. Specialists keep exactly their declared
 * (translated) tools plus `Agent`, so a read-mostly specialist is never silently granted write tools.
 */
const COORDINATOR_BASELINE_TOOLS = ['Read', 'Write', 'Edit', 'Bash', 'Grep', 'Glob'];

/** Plan 022 H3 — tools a `plan` (read-only) role never holds on this host. */
const READ_ONLY_EXCLUDED_TOOLS: ReadonlySet<string> = new Set(['Write', 'Edit', 'NotebookEdit', 'Bash']);

/**
 * Plan 029 A2 — the canonical key naming the MCP servers a role may reach. A YAML sequence of
 * `- name: <server>` mapping objects; the renderer emits those names into the Claude frontmatter
 * and the matching grant into `tools:`.
 */
const MCP_SERVERS_KEY = 'mcpServers';

/**
 * Plan 029 A2 / Risk R1 (owner decision: Option B) — what a READ-ONLY (`plan`) role receives for
 * each server it declares. A bare `mcp__<server>` grant resolves to EVERY tool that server
 * exposes — write tools included — and `READ_ONLY_EXCLUDED_TOOLS` only strips the built-ins, so a
 * read-only role never takes a server-level grant. It takes these exact read-only tool names
 * instead. A server absent from this table gets NO grant at all (fail closed): the role keeps the
 * `mcpServers:` name reference and the grant is withheld deliberately — a posture, not a
 * translation loss — so nothing is dropped silently.
 */
const READ_ONLY_MCP_TOOL_GRANTS: Record<string, readonly string[]> = {
  // Only GitHub tools whose names are read-only verbs (`search_*`, `get_*`, `list_*`, `*_read`).
  github: [
    'mcp__github__search_code',
    'mcp__github__get_file_contents',
    'mcp__github__list_pull_requests',
    'mcp__github__pull_request_read',
  ],
  // Context7 is documentation lookup only, so its published tools are read-only by construction.
  // Plan 029 Step 3 pin correction: `get-library-docs` is Context7's DEPRECATED tool name; the
  // current surface is `resolve-library-id` + `query-docs` (verified against the live MCP server).
  context7: ['mcp__context7__resolve-library-id', 'mcp__context7__query-docs'],
};

/**
 * ADR 0079 - what a WRITABLE role receives for a server that is granted as its pinned tools and not as the whole server. A bare `mcp__<server>` grant resolves to every tool the
 * server exposes now and in any later version, so a server whose one tool is all the role needs is pinned to that tool. `image-gen` (the `mcp-image` package, one tool today, ADR 0049
 * decision 4) is granted as `mcp__image-gen__generate_image`; the server stays a name-only entry in the canonical agent and in the `mcpServers:` field. A server absent from this table is
 * granted whole, as before. A read-only role never uses this table: it takes `READ_ONLY_MCP_TOOL_GRANTS` and gets nothing of a server that has no read-only pin.
 */
const WRITABLE_MCP_TOOL_PINS: Record<string, readonly string[]> = {
  'image-gen': ['mcp__image-gen__generate_image'],
};

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

const RUNTIME_NOTE = `## Claude runtime note

Delegation runs through the Agent tool: the coordinator spawns the specialists named in its own tools
allowlist; specialists hold no Agent tool and never spawn peers (the coordinator relays and wakes them).
Outside Agent Teams (\`--teams\`), specialists cannot message each other by name: only the coordinator holds
their agent IDs, so relay mode is the default and team mode exists only when the brief says so.
Canonical tool names in this prompt were rewritten to their
Claude equivalents; a fenced code block may still show the original spelling because code is preserved
byte-for-byte. A subagent does not hand results to a peer: its final report is returned to the
conversation that spawned it, and on Claude Code v2.1.271+ in auto mode the runtime delivers it through the
SubagentHandback tool.

Enforced guard: a PreToolUse hook in this file's frontmatter blocks \`git push --force\`, \`.env\` writes and
\`vercel --prod\` (exit 2, with the reason); ask the user to run those steps themselves.
All other lifecycle hooks described in this prompt are advisory: this host does not fire them.`;

/** Plan 022 H5 / Plan 023 A0 — the managed PreToolUse guard (single source: guard.ts). */
const MANAGED_HOOKS = managedGuardHooks();

export class ClaudeProjector {
  /** Pure data (Plan 017 lifts this object into a shared HostDialectSpec). */
  public static readonly CLAUDE_DIALECT: ClaudeDialect = {
    id: 'claude',
    nameRegex: /^[a-z0-9]+(-[a-z0-9]+)*$/,
    toolVocabulary: {
      view_file: 'Read',
      read_file: 'Read',
      replace_file_content: 'Edit',
      apply_diff: 'Edit',
      multi_replace_file_content: 'Edit',
      write_to_file: 'Write',
      run_command: 'Bash',
      grep_search: 'Grep',
      search_file_content: 'Grep',
      list_dir: 'Glob',
      find_by_name: 'Glob',
      web_search: 'WebSearch',
      search_web: 'WebSearch',
      read_url_content: 'WebFetch',
      invoke_subagent: 'Agent',
      define_subagent: 'Agent',
      manage_subagents: 'Agent',
      send_message: 'SendMessage',
      manage_task: 'TaskCreate',
      schedule: 'CronCreate',
      ask_question: 'AskUserQuestion',
      // The runtime's own hand-off channel for subagents (Claude Code v2.1.271+, auto mode): it delivers
      // a subagent's final report to whichever conversation receives that subagent's result. It has no
      // Antigravity-dialect equivalent, so the lane grants it to specialists directly (see renderRole);
      // the token exists so a canonical agent could also name it explicitly.
      subagent_handback: 'SubagentHandback',
    },
    bodyToolVocabulary: {
      view_file: 'Read',
      read_file: 'Read',
      write_to_file: 'Write',
      replace_file_content: 'Edit',
      apply_diff: 'Edit',
      multi_replace_file_content: 'Edit',
      run_command: 'Bash',
      grep_search: 'Grep',
      find_by_name: 'Glob',
      list_dir: 'Glob',
      search_web: 'WebSearch',
      read_url_content: 'WebFetch',
      invoke_subagent: 'Agent',
      define_subagent: 'the Agent tool',
      manage_subagents: 'the Agent tool',
      // ADR 0018 decision 8 requires canonical tool names in prose to be rewritten, not just the
      // frontmatter vocabulary: a specialist reading "reach a peer with `send_message`" would otherwise
      // look for a tool that does not exist on this host. Whole-word and code-fence-aware like the rest.
      send_message: 'SendMessage',
      manage_task: 'TaskCreate',
      ask_question: 'AskUserQuestion',
      generate_image: 'image generation (unsupported on this host)',
      // `schedule` is deliberately absent: it is an ordinary English word, so rewriting it in prose
      // would corrupt sentences. Its loss is recorded once at frontmatter level instead.
    },
    commandVocabulary: {
      team_command: 'Agent Teams (opt-in: agents start <bundle> --host claude --teams)',
      deep_planning_command: '/workflow-grill',
      interview_command: '/grill-me',
    },
    permissionModeMap: {
      acceptEdits: 'acceptEdits',
      readOnly: 'plan',
      requestReview: 'default',
      strict: 'default',
    },
    modelMap: { pro: 'sonnet', flash: 'haiku' },
    // ADR 0018 decision 7, amended 2026-09-22 by the product owner. The canonical catalog declares
    // `model: inherit` on all 59 agents, which made `inherit` the de-facto value and left every
    // projection inheriting the *session* model instead of a chosen posture. The intended posture is
    // explicit — coordinators reason on Opus at high effort, specialists run on Sonnet at medium
    // effort — so `inherit` now resolves to a role default rather than being omitted. Both fields are
    // documented subagent frontmatter: `model` accepts sonnet|opus|haiku|fable|<full id>|inherit, and
    // `effort` (low|medium|high|xhigh|max) overrides the session effort level. Caveats recorded rather
    // than coded around: Opus is unavailable on some plans, so a workspace may need a different anchor;
    // and `xhigh`/`max` exist only on newer models. Both are one-constant changes here.
    roleModelDefaults: { coordinator: 'opus', specialist: 'sonnet' },
    roleEffortDefaults: { coordinator: 'medium', specialist: 'medium' },
    bodySectionOverrides: [
      {
        // Plan 019 escape hatch (2026-09-25): the old anchor — "Subagent Delegation & Host
        // Routing" — was residue (it described OTHER runtimes: Antigravity's language_server.exe
        // limitation and Cline's subagent_* tools) and the G1 purge deleted it. Its Claude-side
        // rendering survives as this per-host overlay, keyed on the neutral "Delegation
        // Mechanics" stub in canonical; hosts without an overlay render the stub itself.
        heading: /^#{2,3}\s*.*Delegation Mechanics/m,
        replacement: [
          '### ⚡ Subagent Delegation & Agent Routing (Claude Code)',
          '',
          '- **Delegation tool**: spawn specialists with the `Agent` tool. Your `tools` allowlist names exactly the specialist types you may call (the projected definitions in `.claude/agents/`, with the `subagent-` prefix stripped); calling any other type fails, so send work only to those names. There are no `TypeName`/`Role`/`Prompt` fields — `Agent` takes the specialist type and one self-contained prompt, so put the role, the scope boundaries and the acceptance criteria inside that prompt.',
          '- **Parallel work**: spawn independent specialists in one turn — each runs in its own context window and returns its result to you (delivered by `SubagentHandback` on Claude Code v2.1.271+ in auto mode). You are the single synthesis and relay point: name who reported what, and never let one specialist wait on another.',
          '- **Your allowlist is the whole domain team, not only what is installed.** A listed type whose definition is not in this workspace yet will fail to spawn: say so, recommend installing it (`agents add <addon>`), and handle that slice yourself if the user declines. Never delegate to a type outside your allowlist.',
          '- **Agent Teams (opt-in, `--teams`)**: the lead can spawn *teammates* instead of subagents and message them directly with `SendMessage`. The scaffold is experimental — one team per session, a fixed lead, no nested teams — so never make it load-bearing.',
        ].join('\n'),
      },
    ],
    budgets: { skillDescriptionChars: 1536, agentDescriptionTokens: 15000 },
    maxRuleLines: 200,
  };

  /**
   * Plan 032 Phase 7 — the installed bytes of a role's committed native agent (`registry/hosts/claude/agents/<role>.md`
   * behind the managed marker), or `undefined` when the role has none and keeps the legacy projection.
   *
   * The committed file names its guard as a script file under `.claude/hooks/` (`NATIVE_GUARD_FILES`). A GLOBAL install cannot name
   * one portably, so it passes `guardForm: 'inline'` and the role carries the same guard as `node -e <script>`. The managed marker
   * hashes the committed source either way, so freshness is judged the same in both scopes.
   */
  public static nativeRoleContent(registryDir: string, roleName: string, canonicalRel: string, guardForm: 'file' | 'inline' = 'file'): string | undefined {
    const source = nativeRoleSource(registryDir, 'claude', roleName);
    if (source === undefined) return undefined;
    const text = fs.readFileSync(source, 'utf8');
    const rendered = renderNativeRole(text, canonicalRel);
    if (guardForm === 'file') return rendered;
    const { guard } = inspectNativeAgent(rendered);
    if (guard === 'none') return rendered;
    return syncHooks(rendered, guard === 'read-only' ? readOnlyGuardHooks() : nativeGuardHooks());
  }

  /** The guard script files the given native roles name (project scope), read from their committed files, in a stable order. */
  public static nativeGuardKinds(registryDir: string, roleNames: string[]): NativeGuardKind[] {
    const kinds = new Set<NativeGuardKind>();
    for (const roleName of roleNames) {
      const source = nativeRoleSource(registryDir, 'claude', roleName);
      if (source !== undefined) for (const kind of inspectNativeAgent(fs.readFileSync(source, 'utf8')).guardFiles) kinds.add(kind);
    }
    return (Object.keys(NATIVE_GUARD_FILES) as NativeGuardKind[]).filter(kind => kinds.has(kind));
  }

  /**
   * The guard scripts as tracked projections (`registry/hosts/claude/hooks/<name>.js` to `.claude/hooks/<name>.js`): code the host runs,
   * copied unchanged with the marker as a trailing comment. A script belongs to the bundle that installs a role naming it, and is
   * refcounted like the roles are.
   */
  public static nativeGuardArtifacts(registryDir: string, kinds: NativeGuardKind[]): PlannedClaudeArtifact[] {
    const artifacts: PlannedClaudeArtifact[] = [];
    for (const kind of kinds) {
      const { name, rel } = NATIVE_GUARD_FILES[kind];
      const source = nativeHookSource(registryDir, 'claude', name);
      if (source === undefined) continue;
      artifacts.push({
        kind: 'hook',
        relPath: rel,
        content: renderNativeHook(fs.readFileSync(source, 'utf8'), `hosts/claude/hooks/${name}.js`, 'claude'),
        managedMarker: true,
        ownedByBundle: true,
      });
    }
    return artifacts;
  }

  /** The installed bytes of a committed native workflow (`registry/hosts/claude/workflows/<name>.js`), or `undefined` when there is none. */
  public static nativeWorkflowContent(registryDir: string, name: string, canonicalRel: string): string | undefined {
    const source = nativeWorkflowSource(registryDir, 'claude', name);
    return source === undefined ? undefined : renderNativeWorkflow(fs.readFileSync(source, 'utf8'), canonicalRel);
  }

  /** `subagent-backend-architect` -> `backend-architect` (Step 0 proved zero collisions). */
  public static stripSubagentPrefix(name: string): string {
    return name.trim().replace(/^subagent-/, '');
  }

  /** Uniform managed-projection marker; always the first line of the projected body. */
  private static marker(canonicalRelPath: string): string {
    const norm = canonicalRelPath.replace(/\\/g, '/');
    return `<!-- managed-by: agents-united | profile: ${MARKER_PROFILE} | canonical: ${norm} | do not edit -->`;
  }

  /** `generative_ui` -> `generative-ui`: every dialect requires lowercase-hyphen names. */
  public static normalizeSkillName(name: string): string {
    return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  }

  private static parse(
    canonicalContent: string,
    canonicalRelPath: string
  ): { meta: Record<string, unknown>; body: string } {
    const match = canonicalContent.match(FRONTMATTER_REGEX);
    if (!match) {
      throw new Error(`Cannot project ${canonicalRelPath}: no YAML frontmatter found.`);
    }
    let parsed: unknown;
    try {
      parsed = yaml.parse(match[1]);
    } catch (cause) {
      const err = cause instanceof Error ? cause : new Error(String(cause));
      throw new Error(`Cannot project ${canonicalRelPath}: invalid YAML frontmatter (${err.message}).`);
    }
    const meta =
      parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    return { meta, body: match[2].replace(/^\r?\n/, '') };
  }

  /** The tools one declared server grants: for a writable role its pinned tools (ADR 0079) or else the server itself; for a read-only role its pinned read-only tools (none when unpinned). */
  public static serverGrant(server: string, readOnly: boolean): readonly string[] {
    return readOnly ? READ_ONLY_MCP_TOOL_GRANTS[server] ?? [] : WRITABLE_MCP_TOOL_PINS[server] ?? [`mcp__${server}`];
  }

  /** The server tools a canonical agent's frontmatter yields, in declaration order: one rule for the projector and the repository checks (ADR 0072). */
  public static serverToolsOf(meta: Record<string, unknown>, canonicalRelPath: string): string[] {
    const readOnly = typeof meta.permissionMode === 'string' && (ClaudeProjector.CLAUDE_DIALECT.permissionModeMap[meta.permissionMode] ?? 'default') === 'plan';
    const tools: string[] = [];
    for (const server of ClaudeProjector.declaredMcpServers(meta, canonicalRelPath)) {
      for (const grant of ClaudeProjector.serverGrant(server, readOnly)) if (!tools.includes(grant)) tools.push(grant);
    }
    return tools;
  }

  /** `serverToolsOf` for a canonical agent's text. */
  public static serverToolsOfAgent(canonicalContent: string, canonicalRelPath: string): string[] {
    return ClaudeProjector.serverToolsOf(ClaudeProjector.parse(canonicalContent, canonicalRelPath).meta, canonicalRelPath);
  }

  /**
   * Plan 029 A2 / Risk R4 — the servers a canonical role declares, by NAME only.
   *
   * The canonical dialect is a sequence of `- name: <server>` mapping objects (a projected-style
   * plain string is accepted too). Anything else is a fail-fast error: an inline server definition
   * (`command`, `args`, `env`, `headers`, `url`, …) would put a credential-shaped block into a
   * projected artifact — exactly what Risk R4 forbids — so it never reaches the output and is
   * never silently dropped either (ADR 0018 decision 9).
   */
  private static declaredMcpServers(
    meta: Record<string, unknown>,
    canonicalRelPath: string
  ): string[] {
    const raw = meta[MCP_SERVERS_KEY];
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw)) {
      throw new Error(
        `Cannot project ${canonicalRelPath}: ${MCP_SERVERS_KEY} must be a sequence of ` +
          '"- name: <server>" entries (server names only; an inline server definition is never projected).'
      );
    }
    const names: string[] = [];
    raw.forEach((entry, index) => {
      if (typeof entry === 'string' && entry.trim().length > 0) {
        if (!names.includes(entry.trim())) names.push(entry.trim());
        return;
      }
      if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) {
        const record = entry as Record<string, unknown>;
        const keys = Object.keys(record);
        const name = record.name;
        if (typeof name === 'string' && name.trim().length > 0 && keys.every(key => key === 'name')) {
          if (!names.includes(name.trim())) names.push(name.trim());
          return;
        }
        throw new Error(
          `Cannot project ${canonicalRelPath}: ${MCP_SERVERS_KEY} entry #${index + 1} carries ` +
            `[${keys.join(', ')}] — servers are referenced by NAME only, never by an inline server ` +
            'definition (Risk R4: no credential may reach a projected artifact).'
        );
      }
      throw new Error(
        `Cannot project ${canonicalRelPath}: ${MCP_SERVERS_KEY} entry #${index + 1} is not a server ` +
          'name reference (expected "- name: <server>").'
      );
    });
    return names;
  }

  private static ledgerEntry(feature: string, overrides?: typeof FEATURE_LEDGER): TranslationLedgerEntry | undefined {
    const known = overrides?.[feature] ?? FEATURE_LEDGER[feature];
    if (!known) return undefined;
    return { feature, host: HOST, disposition: known.disposition, rationale: known.rationale };
  }

  /** Guard: an unmapped feature must never be dropped without a recorded disposition. */
  private static requireDisposition(
    feature: string,
    canonicalRelPath: string,
    overrides?: typeof FEATURE_LEDGER,
  ): TranslationLedgerEntry {
    const entry = ClaudeProjector.ledgerEntry(feature, overrides);
    if (!entry) {
      throw new Error(
        `No translation-ledger disposition recorded for feature "${feature}" in ${canonicalRelPath}. ` +
          'Add it to FEATURE_LEDGER so translation loss is never silent (ADR 0018 decision 9).'
      );
    }
    return entry;
  }

  /**
   * Replace one canonical body section, matched by its heading, with a host-native rendering.
   *
   * Deterministic: the section runs from the matched heading to the next heading of the same or a higher
   * level (an `h3` stops at the next `h1`/`h2`), and trailing blank lines and the `---` separator are left
   * with the following section so the document structure is unchanged. A heading that is absent is a no-op.
   */
  private static replaceSection(body: string, heading: RegExp, replacement: string): string {
    const lines = body.split('\n');
    const start = lines.findIndex(line => heading.test(line));
    if (start < 0) return body;

    let end = lines.length;
    for (let i = start + 1; i < lines.length; i += 1) {
      if (/^#{1,2}\s/.test(lines[i])) {
        end = i;
        break;
      }
    }
    while (end > start + 1 && (lines[end - 1].trim() === '' || lines[end - 1].trim() === '---')) end -= 1;

    return [...lines.slice(0, start), ...replacement.split('\n'), ...lines.slice(end)].join('\n');
  }

  /**
   * Deterministically rewrite canonical tool names in prompt prose (whole-word, case-sensitive,
   * fenced code blocks byte-preserved) and report a disposition for every rewrite that loses fidelity.
   */
  /** Command tokens are ledger citizens (Plan 020 note 7) — rewritten and dispositioned. */
  private static readonly COMMAND_LEDGER: Record<string, { disposition: LedgerDisposition; rationale: string }> = {
    team_command: { disposition: 'mapped', rationale: 'Rewritten to the host team entrypoint (Agent Teams opt-in).' },
    deep_planning_command: { disposition: 'mapped', rationale: 'Rewritten to the host deep-planning command.' },
    interview_command: { disposition: 'mapped', rationale: 'Rewritten to the host interview command.' },
  };

  /**
   * Plan 019 safety net: residue-headed sections never survive into a projection body.
   * When `dropped` is given, the heading line of each removed section is pushed onto it (the removal itself is unchanged).
   */
  private static dropResidueSections(body: string, dropped?: string[]): string {
    let out = body;
    for (const pattern of RESIDUE_PATTERNS_BY_HOST.claude) {
      out = out.replace(
        new RegExp(`(^|\\n)#{1,6}[^\\n]*${pattern.source}[^\\n]*\\n[\\s\\S]*?(?=\\n#{1,6} |$)`, 'g'),
        (section: string, lead: string) => {
          dropped?.push(section.slice(lead.length).split('\n')[0].trimEnd());
          return lead;
        }
      );
    }
    return out;
  }

  /** The residue phrases the safety net replaces in prose, and what each becomes. */
  private static readonly RESIDUE_PHRASE_SCRUBS: ReadonlyArray<readonly [RegExp, string]> = [
    [/Cline & CLI/g, 'other hosts'],
    [/language_server(\.exe)?/g, 'the runtime'],
    [/Nested Subagent Delegation/g, 'peer delegation'],
    [/Host Routing/g, 'host delegation'],
  ];

  /**
   * Plan 019 safety net: residual residue phrases in prose are neutralized deterministically.
   * When `scrubbed` is given, each phrase that was replaced is pushed onto it once (the replacement itself is unchanged).
   */
  private static scrubResiduePhrases(body: string, scrubbed?: string[]): string {
    let out = body;
    for (const [phrase, replacement] of ClaudeProjector.RESIDUE_PHRASE_SCRUBS) {
      for (const hit of out.match(phrase) ?? []) {
        if (scrubbed && !scrubbed.includes(hit)) scrubbed.push(hit);
      }
      out = out.replace(phrase, replacement);
    }
    return out;
  }

  /**
   * What `rewriteBody` removes or replaces beyond the ordinary tool and command vocabulary pass: the residue-headed
   * sections it drops, the residue phrases it replaces and the headed sections its overrides replace.
   * Pure and read-only; it runs the same three steps in the same order as `rewriteBody`, so the two cannot disagree.
   */
  public static bodyRewriteLosses(body: string): { droppedSections: string[]; scrubbedPhrases: string[]; overriddenSections: string[] } {
    const droppedSections: string[] = [];
    const scrubbedPhrases: string[] = [];
    const overriddenSections: string[] = [];
    let text = ClaudeProjector.dropResidueSections(body, droppedSections);
    text = ClaudeProjector.scrubResiduePhrases(text, scrubbedPhrases);
    for (const override of ClaudeProjector.CLAUDE_DIALECT.bodySectionOverrides) {
      const line = text.split('\n').find(candidate => override.heading.test(candidate));
      if (line !== undefined) overriddenSections.push(line.trimEnd());
      text = ClaudeProjector.replaceSection(text, override.heading, override.replacement);
    }
    return { droppedSections, scrubbedPhrases, overriddenSections };
  }

  /** Whole-word canonical tokens surviving OUTSIDE code fences after the rewrite pass. */
  private static survivingBodyTokens(body: string): string[] {
    const vocab: Record<string, string> = {
      ...ClaudeProjector.CLAUDE_DIALECT.toolVocabulary,
      ...ClaudeProjector.CLAUDE_DIALECT.commandVocabulary,
    };
    const prose = body
      .split(/(```[\s\S]*?```)/g)
      .filter((_, index) => index % 2 === 0)
      .join('\n');
    return Object.keys(vocab).filter(token =>
      new RegExp(`(^|[^A-Za-z0-9_])${token}(?=[^A-Za-z0-9_]|$)`).test(prose)
    );
  }

  public static rewriteBody(body: string): { body: string; ledger: TranslationLedgerEntry[] } {
    const ledger = new Map<string, TranslationLedgerEntry>();
    // Plan 019 residue safety net (canonical is purge-clean since the G1 group): residue
    // sections are dropped and residual phrases neutralized so no synthetic or legacy body
    // can leak foreign-host residue into a projection.
    body = ClaudeProjector.dropResidueSections(body);
    body = ClaudeProjector.scrubResiduePhrases(body);
    // ADR 0018 decision 8: sections that describe another host's routing are re-rendered first, so the
    // vocabulary pass below only ever rewrites host-neutral prose.
    for (const override of ClaudeProjector.CLAUDE_DIALECT.bodySectionOverrides) {
      body = ClaudeProjector.replaceSection(body, override.heading, override.replacement);
    }
    // Note 7: command tokens join the tool tokens in the prose rewrite and carry dispositions.
    const vocab: Record<string, string> = {
      ...ClaudeProjector.CLAUDE_DIALECT.bodyToolVocabulary,
      ...ClaudeProjector.CLAUDE_DIALECT.commandVocabulary,
    };
    const tokens = Object.keys(vocab).sort((a, b) => b.length - a.length);
    const parts = body.split(/(```[\s\S]*?```)/g);

    const rewritten = parts.map((part, index) => {
      if (index % 2 === 1) return part; // fenced code block, preserved byte-for-byte
      let text = part;
      for (const token of tokens) {
        const re = new RegExp(`(^|[^A-Za-z0-9_])${token}(?=[^A-Za-z0-9_]|$)`, 'g');
        if (!text.match(re)) continue;
        const command = ClaudeProjector.COMMAND_LEDGER[token];
        const entry: TranslationLedgerEntry | undefined = command
          ? { feature: token, host: HOST, disposition: command.disposition, rationale: command.rationale }
          : ClaudeProjector.ledgerEntry(token);
        if (entry) ledger.set(token, entry);
        text = text.replace(re, `$1${vocab[token]}`);
      }
      return text;
    });

    return { body: rewritten.join(''), ledger: [...ledger.values()] };
  }

  /** Render `.claude/agents/<role>.md` from a canonical agent definition. */
  public static renderRole(
    canonicalContent: string,
    canonicalRelPath: string,
    opts: { allowlist?: string[]; maxTurns?: number } = {}
  ): ClaudeRenderResult {
    const parsed = ClaudeProjector.parse(canonicalContent, canonicalRelPath);
    const meta = parsed.meta;
    // ADR 0079: the sections of other hosts leave the body here, and a body that is not well formed is refused.
    const body = hostSections(parsed.body, 'claude');
    const ledger = new Map<string, TranslationLedgerEntry>();

    // 1. Every canonical key either maps inline or carries a recorded disposition.
    for (const key of Object.keys(meta)) {
      if (INLINE_KEYS.has(key)) continue;
      const entry = ClaudeProjector.requireDisposition(key, canonicalRelPath);
      ledger.set(entry.feature, entry);
    }

    const rawName =
      typeof meta.name === 'string' && meta.name.trim().length > 0
        ? meta.name.trim()
        : path.basename(canonicalRelPath).replace(/\.md$/i, '');
    const out: Record<string, unknown> = { name: ClaudeProjector.stripSubagentPrefix(rawName) };

    if (typeof meta.description === 'string' && meta.description.trim().length > 0) {
      out.description = meta.description.trim();
    }

    // 2. Delegation first (ADR 0018 decision 3), then the translated vocabulary.
    // Coordinator-ness comes from the canonical role, not only from a caller-supplied allowlist: a
    // bundle-less fanout (`domain:*`, addons) has no bundle definition to derive specialists from, and
    // without this a projected orchestrator silently took the specialist posture (sonnet, bare `Agent`,
    // hand-back tool) — the operator saw `orchestrator-engineering.md` on Sonnet while
    // `orchestrator-digital-agency.md` was on Opus. `type: orchestrator` / `mainAgent: true` is the
    // catalog's own discriminator (9 orchestrators, 50 subagents).
    const isCoordinator = !!(opts.allowlist && opts.allowlist.length > 0)
      || meta.type === 'orchestrator'
      || meta.mainAgent === true;
    const tools: string[] = [];
    if (isCoordinator) {
      tools.push(opts.allowlist && opts.allowlist.length > 0 ? `Agent(${opts.allowlist.join(', ')})` : 'Agent');
    }
    for (const raw of Array.isArray(meta.tools) ? meta.tools : []) {
      if (typeof raw !== 'string') continue;
      const entry = ClaudeProjector.ledgerEntry(raw);
      if (entry) ledger.set(entry.feature, entry);
      const mapped = ClaudeProjector.CLAUDE_DIALECT.toolVocabulary[raw];
      if (!mapped) {
        ClaudeProjector.requireDisposition(raw, canonicalRelPath);
        continue;
      }
      if (!tools.includes(mapped)) tools.push(mapped);
    }

    // ADR 0018 decision 3: when the coordinator has an allowlist, `Agent(<specialists>)` IS the
    // delegation grant. Adding a bare `Agent` next to it is contradictory — the docs treat `Agent`
    // without parentheses as "allow spawning any subagent without restrictions" — so the allowlist
    // would be silently widened. Keep the allowlist as the single source of the bound.
    if (opts.allowlist && opts.allowlist.length > 0) {
      const withoutBareAgent = tools.filter(t => t !== 'Agent');
      tools.length = 0;
      tools.push(...withoutBareAgent);
    }

    // Plan 022 H2 (gate 5): specialists hold NO Agent tool. Inside a subagent definition the
    // runtime ignores an `Agent(type, …)` list, so any Agent entry is an unbounded nested-spawn
    // grant; omitting it is the only bound (Claude Code sub-agents reference, 2026-09-25). A
    // canonical `invoke_subagent`-family token on a specialist is therefore dropped here.
    if (!isCoordinator) {
      const withoutAgent = tools.filter(t => t !== 'Agent' && !t.startsWith('Agent('));
      tools.length = 0;
      tools.push(...withoutAgent);
    }

    // 3. Posture: permissionMode, model tier, effort, and the consultation budget.
    if (isCoordinator) {
      for (const base of COORDINATOR_BASELINE_TOOLS) {
        if (!tools.includes(base)) tools.push(base);
      }
    } else if (!tools.includes('SubagentHandback')) {
      // `SubagentHandback` is the runtime's own hand-off channel for subagents — it "delivers a
      // subagent's final report to whichever conversation receives that subagent's result" (Claude Code
      // v2.1.271+, auto mode). Granting it makes the documented Tier-1 hand-off explicit instead of
      // implicit; where the runtime does not provide it the entry simply does not resolve, and Claude
      // Code only refuses to launch an agent when NOTHING in its tools list resolves.
      tools.push('SubagentHandback');
    }
    const permission =
      typeof meta.permissionMode === 'string'
        ? ClaudeProjector.CLAUDE_DIALECT.permissionModeMap[meta.permissionMode] ?? 'default'
        : undefined;
    if (permission === 'plan') {
      // Plan 022 H3 (gate 6): a read-only role holds no mutating capability at all — command
      // execution included, since a shell can write files regardless of the permission mode.
      const restricted = tools.filter(t => !READ_ONLY_EXCLUDED_TOOLS.has(t));
      tools.length = 0;
      tools.push(...restricted);
    }
    // Plan 029 A2 — the servers a canonical role declares reach the projection in both halves: the
    // `mcpServers:` name references (the documented "a name that references a server you already
    // configured" form) and the matching grant in `tools:`. A name reference alone does not survive
    // an explicit `tools:` allowlist, which is why every declared server also gets its grant — the
    // server-level `mcp__<server>` for a writable role (its one pinned tool where the server is pinned, ADR 0079), pinned read-only tool names for a `plan`
    // role (Risk R1, owner Option B). Servers are referenced BY NAME ONLY (Risk R4).
    const declaredServers = ClaudeProjector.declaredMcpServers(meta, canonicalRelPath);
    for (const server of declaredServers) {
      const grants = ClaudeProjector.serverGrant(server, permission === 'plan');
      for (const grant of grants) {
        if (!tools.includes(grant)) tools.push(grant);
      }
    }
    out.tools = tools;
    if (declaredServers.length > 0) {
      out.mcpServers = declaredServers.map(server => ({ name: server }));
    }
    if (permission) out.permissionMode = permission;

    // `inherit` is the catalog's marker for "no opinion" — all 59 agents declare `model: inherit` — so it
    // resolves to the role posture instead of being dropped: coordinators opus, specialists sonnet
    // (ADR 0018 d7 as amended 2026-09-22). An explicitly declared tier or effort always wins, so per-agent
    // authoring survives (eight specialists declare `effort: high` today and keep it).
    const declaredModel = typeof meta.model === 'string' ? meta.model : undefined;
    const mappedModel = declaredModel && declaredModel !== 'inherit'
      ? ClaudeProjector.CLAUDE_DIALECT.modelMap[declaredModel] ?? declaredModel
      : undefined;
    out.model = mappedModel ?? (isCoordinator
      ? ClaudeProjector.CLAUDE_DIALECT.roleModelDefaults.coordinator
      : ClaudeProjector.CLAUDE_DIALECT.roleModelDefaults.specialist);
    const declaredEffort = typeof meta.effort === 'string' ? meta.effort : undefined;
    out.effort = declaredEffort ?? (isCoordinator
      ? ClaudeProjector.CLAUDE_DIALECT.roleEffortDefaults.coordinator
      : ClaudeProjector.CLAUDE_DIALECT.roleEffortDefaults.specialist);
    if (typeof opts.maxTurns === 'number') out.maxTurns = opts.maxTurns;
    // Plan 022 H5: the managed guard (never the canonical prose hooks — those stay advisory, H7).
    out.hooks = MANAGED_HOOKS;

    // 4. Prose is part of the interface. A surviving canonical body token outside code
    //    fences without a ledger disposition is a render-time error (decision 4) — never a
    //    silent survivor.
    const rewritten = ClaudeProjector.rewriteBody(body);
    for (const entry of rewritten.ledger) ledger.set(entry.feature, entry);
    for (const token of ClaudeProjector.survivingBodyTokens(rewritten.body)) {
      ClaudeProjector.requireDisposition(token, canonicalRelPath);
    }

    // Plan 017 decision 3 (render application): declarative overlays win over dialect
    // defaults and canonical-derived values; invalid overlays fail fast (never silent).
    if (meta.projections !== undefined && meta.projections !== null) {
      validateProjectionOverlays(meta.projections, { id: HOST, fields: CLAUDE_FIELD_POLICY });
      const overlay = (meta.projections as Record<string, Record<string, unknown>>)[HOST];
      if (overlay) Object.assign(out, overlay);
    }

    const yamlStr = yaml.stringify(out).replace(/\r\n/g, '\n').trimEnd();
    const content = `---\n${yamlStr}\n---\n${ClaudeProjector.marker(canonicalRelPath)}\n\n${RUNTIME_NOTE}\n\n${rewritten.body.trim()}\n`;
    return { content, ledger: [...ledger.values()] };
  }

  /** Render `.claude/skills/<name>/SKILL.md` from a canonical skill. */
  public static renderSkill(canonicalContent: string, canonicalRelPath: string): ClaudeRenderResult {
    const { meta, body } = ClaudeProjector.parse(canonicalContent, canonicalRelPath);
    const errors = validateSkillKeys(meta);
    if (errors.length > 0) {
      throw new Error(`Cannot project ${canonicalRelPath}: invalid Skill frontmatter\n- ${errors.join('\n- ')}`);
    }
    const keys = meta as Partial<SkillFrontmatter>;
    const ledger = new Map<string, TranslationLedgerEntry>();

    const rawName =
      typeof meta.name === 'string' && meta.name.trim().length > 0
        ? meta.name.trim()
        : path.basename(path.dirname(canonicalRelPath));
    const normalized = ClaudeProjector.normalizeSkillName(rawName);
    if (normalized !== rawName) {
      ledger.set(`skill-name:${rawName}`, {
        feature: `skill-name:${rawName}`,
        host: HOST,
        disposition: 'mapped',
        rationale: `Skill name normalized to the dialect rule (${rawName} -> ${normalized}); body references follow the artifact name.`,
      });
    }

    const out: Record<string, unknown> = { name: normalized };
    if (typeof meta.description === 'string' && meta.description.trim().length > 0) {
      out.description = meta.description.trim();
    }
    const aliasEnabled = keys['disable-slash-command'] === true || keys.disableSlashCommand === true;
    if (keys.invocation === 'user-only') out['disable-model-invocation'] = true;
    else if (keys.invocation === 'model-only' || aliasEnabled) out['user-invocable'] = false;
    if (aliasEnabled) {
      const entry = ClaudeProjector.requireDisposition('disable-slash-command', canonicalRelPath, SKILL_FEATURE_LEDGER);
      ledger.set(entry.feature, entry);
    }
    const metadata = meta.metadata;
    if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
      const allowed = ['author', 'version', 'icon', 'source', 'license'];
      const kept: Record<string, unknown> = {};
      for (const key of allowed) {
        const value = (metadata as Record<string, unknown>)[key];
        if (value !== undefined) kept[key] = value;
      }
      for (const key of Object.keys(metadata as Record<string, unknown>)) {
        if (allowed.includes(key)) continue;
        ledger.set(`metadata:${key}`, {
          feature: `metadata:${key}`,
          host: HOST,
          disposition: 'mapped',
          rationale: 'Non-standard skill metadata; stripped because the projection carries only the Agent Skills contract.',
        });
      }
      if (Object.keys(kept).length > 0) out.metadata = kept;
    }
    if (typeof meta.license === 'string') out.license = meta.license;
    if (keys.activation) out.paths = keys.activation.paths;
    if (keys.tools) {
      out['allowed-tools'] = keys.tools.allow.map(({ script }) => `Bash(node \${CLAUDE_SKILL_DIR}/${script} *)`);
    }
    if (keys.arguments) out.arguments = keys.arguments;
    if (keys.argumentHint) out['argument-hint'] = keys.argumentHint;
    if (keys.run === 'isolated') out.context = 'fork';

    // Any other canonical skill key needs a recorded disposition (never a silent drop).
    const HANDLED_SKILL_KEYS = new Set([
      'name',
      'description',
      'metadata',
      'license',
      'disable-slash-command',
      'disableSlashCommand',
    ]);
    for (const key of Object.keys(meta)) {
      if (HANDLED_SKILL_KEYS.has(key)) continue;
      const entry = ClaudeProjector.requireDisposition(NESTED_SKILL_FEATURES.get(key) ?? key, canonicalRelPath, SKILL_FEATURE_LEDGER);
      ledger.set(entry.feature, entry);
    }

    let rewrittenBody = body;
    if (normalized !== rawName) {
      const re = new RegExp(`(^|[^A-Za-z0-9_-])${rawName}(?![A-Za-z0-9_-])`, 'gi');
      rewrittenBody = rewrittenBody.replace(re, `$1${normalized}`);
    }
    const rewritten = ClaudeProjector.rewriteBody(rewrittenBody);
    for (const entry of rewritten.ledger) ledger.set(entry.feature, entry);

    const liveContext = keys.liveContext
      ? ['## Live context', '', ...keys.liveContext.map(command => '!`' + command + '`'), '', ''].join('\n')
      : '';
    const yamlStr = yaml.stringify(out).replace(/\r\n/g, '\n').trimEnd();
    const content = `---\n${yamlStr}\n---\n${ClaudeProjector.marker(canonicalRelPath)}\n\n${liveContext}${rewritten.body.trim()}\n`;
    return { content, ledger: [...ledger.values()] };
  }

  /**
   * Render `.claude/rules/<rule>.md`. Rules load unconditionally in every Claude session, so this
   * lane is deliberately lean: optional `paths:` scoping plus a hard adherence budget (ADR 0018).
   *
   * The `paths:` block is the ONLY frontmatter field this lane emits, so it is emitted only when a
   * rule is actually scoped. The live doc is explicit — "Rules without a `paths` field are loaded
   * unconditionally and apply to all files" — which makes frontmatter optional; an unscoped rule is
   * therefore rendered marker-first with no frontmatter block at all, matching the Cline lane's shape
   * instead of emitting a stray empty `--- {} ---`.
   */
  public static renderRule(
    canonicalContent: string,
    canonicalRelPath: string,
    opts: { paths?: string[] } = {}
  ): ClaudeRenderResult {
    const lineCount = canonicalContent.split(/\r?\n/).length;
    if (lineCount > ClaudeProjector.CLAUDE_DIALECT.maxRuleLines) {
      throw new Error(
        `Rule ${canonicalRelPath} has ${lineCount} lines, exceeding the ${ClaudeProjector.CLAUDE_DIALECT.maxRuleLines}-line adherence budget (ADR 0018 decision 5).`
      );
    }
    const frontmatter: Record<string, unknown> = {};
    if (opts.paths && opts.paths.length > 0) frontmatter.paths = opts.paths;
    const head = Object.keys(frontmatter).length > 0
      ? `---\n${yaml.stringify(frontmatter).replace(/\r\n/g, '\n').trimEnd()}\n---\n`
      : '';
    const rewritten = ClaudeProjector.rewriteBody(canonicalContent.trim());
    const content = `${head}${ClaudeProjector.marker(canonicalRelPath)}\n\n${rewritten.body}\n`;
    return { content, ledger: rewritten.ledger };
  }

  /**
   * The specialist roster a coordinator may delegate to: the whole **domain** team, not only the slice
   * this bundle declares or what happens to be installed.
   *
   * `software-engineering` declares 4 specialists, but the `engineering` domain has 15 — so an essentials
   * install used to leave the domain lead able to call 4 of its 15 people, with the list growing only when
   * the operator happened to install more *and* re-project. `bundles.json` already groups every bundle under
   * a `domain`, so the roster is the union of that domain's declared agents minus the coordinator itself.
   * The allowlist is then stable (independent of install state) and complete (it never silently hides a
   * teammate). The cost is that a listed type may not be installed yet — the delegation section turns that
   * into an install recommendation rather than a dead end.
   *
   * Sorted for determinism: repeated projections must be byte-identical, because `agents doctor` diffs them.
   */
  private static resolveDomainRoster(
    bundle: BundleDefinition,
    coordinatorFile: string,
    registryDir: string
  ): string[] {
    const names = new Set<string>();
    try {
      const raw = fs.readFileSync(path.join(registryDir, 'bundles.json'), 'utf8');
      const bundles = (JSON.parse(raw).bundles ?? {}) as Record<string, BundleDefinition>;
      for (const candidate of Object.values(bundles)) {
        if (!bundle.domain || candidate.domain !== bundle.domain) continue;
        for (const agentFile of candidate.agents || []) {
          if (agentFile === coordinatorFile) continue;
          names.add(ClaudeProjector.stripSubagentPrefix(agentFile.replace(/\.md$/i, '')));
        }
      }
    } catch {
      // No registry to read: fall back to the bundle's own declared roster (the caller's).
    }
    return [...names].sort();
  }

  /**
   * Plan the full Claude compound projection for one bundle: roles (with a coordinator allowlist of
   * its whole domain team), skills (normalized names plus auxiliary files copied byte-for-byte), and
   * the lean deduplicated rule set. It emits **no** team-manifest duplicate and **no** workflows lane,
   * because Claude workflows are JavaScript orchestration scripts rather than markdown (ADR 0018 d14).
   */
  public static async planCompoundProjection(
    bundle: BundleDefinition,
    scope: InstallScope,
    resolved: ResolvedAssets,
    registryDir: string,
    _excludeAddons?: string[],
    nativeLane = false
  ): Promise<PlannedClaudeArtifact[]> {
    const contractBinding = assertClaudeContractTaskBinding(bundle, resolved, registryDir, scope, nativeLane);
    const skillBindings = assertClaudeSkillBindings(bundle, resolved, registryDir, scope, nativeLane);
    // A global install writes its roles into `~/.claude/agents`, where `${CLAUDE_PROJECT_DIR}` cannot name a script, so the native
    // roles keep the inline guard there and no script file is planned (see `nativeRoleContent`).
    const guardForm = scope === 'global' ? 'inline' : 'file';
    const nativeRoleNames: string[] = [];
    const artifacts: PlannedClaudeArtifact[] = [];
    artifacts.push(...planClaudeContractTaskArtifacts(contractBinding, registryDir));
    const factoryArtifacts = await planClaudeFactoryArtifacts(bundle, resolved, registryDir, scope, nativeLane);
    artifacts.push(...factoryArtifacts);
    nativeRoleNames.push(...factoryArtifacts.filter(item => item.kind === 'role').map(item => path.posix.basename(item.relPath, '.md')));
    const coordinatorFile = bundle.orchestrator || `${bundle.name}.md`;
    // A coordinator delegates to its domain team, not just this bundle's declared slice of it.
    const domainRoster = ClaudeProjector.resolveDomainRoster(bundle, coordinatorFile, registryDir);
    const specialistNames = domainRoster.length > 0
      ? domainRoster
      : (bundle.agents || []).map(f => ClaudeProjector.stripSubagentPrefix(f.replace(/\.md$/i, '')));
    const maxTurns = bundle.planningLoop?.budget?.maxIterations;

    // 1. Roles.
    for (const agentFile of resolved.agents || []) {
      const canonicalRel = `agents/${agentFile}`;
      const src = path.join(registryDir, 'agents', agentFile);
      if (!(await fs.pathExists(src))) continue;
      const content = await fs.readFile(src, 'utf8');
      const isCoordinator = coordinatorFile === agentFile;
      const roleName = ClaudeProjector.stripSubagentPrefix(agentFile.replace(/\.md$/i, ''));
      // ADR 0036 — a bundle-scoped native role name: this bundle installs its own native copy under another name.
      const nativeName = bundle.nativeRoles?.[agentFile] ?? roleName;
      const native = nativeLane ? ClaudeProjector.nativeRoleContent(registryDir, nativeName, canonicalRel, guardForm) : undefined;
      if (native !== undefined) nativeRoleNames.push(nativeName);
      // A bundle-scoped native copy is not the projection of the canonical agent for every owner of it: other bundles keep theirs. So it
      // is owned by this bundle alone and records no canonical pointer (like a native-only file); its marker still names the canonical.
      const scoped = native !== undefined && nativeName !== roleName;
      const rendered = native ?? ClaudeProjector.renderRole(content, canonicalRel, {
        allowlist: isCoordinator ? specialistNames : undefined,
        maxTurns: isCoordinator ? maxTurns : undefined,
      }).content;
      artifacts.push({
        kind: 'role',
        canonical: scoped ? undefined : canonicalRel,
        relPath: `.claude/agents/${native !== undefined ? nativeName : roleName}.md`,
        content: rendered,
        managedMarker: true,
        ...(scoped ? { ownedByBundle: true } : {}),
      });
    }
    // The guard scripts the native roles name travel with them (project scope only).
    if (guardForm === 'file') artifacts.push(...ClaudeProjector.nativeGuardArtifacts(registryDir, ClaudeProjector.nativeGuardKinds(registryDir, nativeRoleNames)));

    // 2. Skills, plus every auxiliary resource copied byte-for-byte.
    // Plan 036 S1b — a skill the Claude profile lists as unsupported (written for another host) is not projected; the canonical store keeps it.
    // The doctor plans with this method too, so it never expects the projection, and `applyCompoundLane` prunes a copy an earlier release made.
    const unsupported = unsupportedSkillNames(registryDir, 'claude');
    for (const skillName of resolved.skills || []) {
      if (unsupported.has(skillName)) continue;
      const skillDir = path.join(registryDir, 'skills', skillName);
      const skillFile = path.join(skillDir, 'SKILL.md');
      if (!(await fs.pathExists(skillFile))) continue;
      const canonicalRel = `skills/${skillName}/SKILL.md`;
      const normalized = ClaudeProjector.normalizeSkillName(skillName);
      // Plan 032 Phase 7 — with the native lane on, a committed host workflow stands in for the skill of the same name
      // (both own the slash command `/<name>`), so neither the skill nor its resources are projected.
      const nativeWorkflow = nativeLane ? ClaudeProjector.nativeWorkflowContent(registryDir, skillName, canonicalRel) : undefined;
      if (nativeWorkflow !== undefined) {
        artifacts.push({
          kind: 'workflow',
          canonical: canonicalRel,
          relPath: `.claude/workflows/${skillName}.js`,
          content: nativeWorkflow,
          managedMarker: true,
        });
        continue;
      }
      const nativeSkill = nativeLane ? nativeSkillSource(registryDir, 'claude', skillName) : undefined;
      artifacts.push({
        kind: 'skill',
        canonical: canonicalRel,
        relPath: `.claude/skills/${normalized}/SKILL.md`,
        content: nativeSkill
          ? renderNativeSkill(await fs.readFile(nativeSkill, 'utf8'), canonicalRel, 'claude')
          : ClaudeProjector.renderSkill(await fs.readFile(skillFile, 'utf8'), canonicalRel).content,
        managedMarker: true,
      });
      // Recursive: `references/`, `scripts/` (and deeper, e.g. `scripts/lib/`) must reach Claude
      // Code too, matching the Cline lane and the canonical `.agents/` store.
      const resourceRels = (await ClaudeProjector.listSkillResources(skillDir))
        .filter(rel => rel !== 'SKILL.md');
      for (const rel of resourceRels) {
        artifacts.push({
          kind: 'skill',
          canonical: `skills/${skillName}/${rel}`,
          relPath: `.claude/skills/${normalized}/${rel}`,
          sourceFilePath: path.join(skillDir, ...rel.split('/')),
          managedMarker: false,
        });
      }
    }

    // 3. Rules: deduplicated, agent-referenced only, host entrypoints skipped, budget-guarded.
    for (const ruleFile of [...new Set(resolved.rules || [])].sort()) {
      if (ENTRYPOINT_RULES.has(ruleFile)) continue;
      const src = path.join(registryDir, 'rules', ruleFile);
      if (!(await fs.pathExists(src))) continue;
      const canonicalRel = `rules/${ruleFile}`;
      const content = await fs.readFile(src, 'utf8');
      // A bound rule is installed under every bound Skill that consults it, and never in `.claude/rules/`.
      const boundTargets = [...new Set(skillBindings.filter(binding => binding.rule.source === canonicalRel).map(binding => binding.rule.installed))];
      // The required on-demand rule must never disappear behind the ordinary rule budget.
      if (boundTargets.length === 0 && content.split(/\r?\n/).length > ClaudeProjector.CLAUDE_DIALECT.maxRuleLines) continue;
      for (const relPath of boundTargets.length > 0 ? boundTargets : [`.claude/rules/${ruleFile}`]) {
        artifacts.push({
          kind: 'rule',
          canonical: canonicalRel,
          relPath,
          content: ClaudeProjector.renderRule(content, canonicalRel).content,
          managedMarker: true,
        });
      }
    }

    assertClaudeContractTaskDelivery(contractBinding, registryDir, artifacts);
    assertClaudeFactoryDelivery(resolved, registryDir, artifacts);
    return artifacts;
  }

  /**
   * Every installable file under a skill folder (not the maintainer-only `evals/`), as sorted POSIX-style paths relative to it
   * (deterministic across platforms, so projection plans and lockfile keys never differ).
   */
  private static async listSkillResources(skillDir: string, prefix = ''): Promise<string[]> {
    const out: string[] = [];
    for (const entry of await fs.readdir(path.join(skillDir, ...prefix.split('/').filter(Boolean)), { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (isMaintainerOnlySkillPath(rel)) continue;
      if (entry.isDirectory()) out.push(...await ClaudeProjector.listSkillResources(skillDir, rel));
      else if (entry.isFile()) out.push(rel);
    }
    return out.sort((a, b) => a.localeCompare(b));
  }

  /** Claude plugin package name rule; every bundle in `registry/bundles.json` satisfies it today. */
  private static readonly PLUGIN_NAME_REGEX = /^[a-z0-9][a-z0-9-]*$/;

  /**
   * Render the Claude plugin manifest (`.claude-plugin/plugin.json`).
   *
   * Deterministic: fixed field order, two-space indent, trailing newline, and no data read
   * from the environment (a `package.json` lookup would make the bytes differ between a
   * project and a global install and would trip doctor's recorded-hash drift check).
   */
  private static renderPluginManifest(bundle: BundleDefinition, canonicalRelPath: string): string {
    if (!ClaudeProjector.PLUGIN_NAME_REGEX.test(bundle.name)) {
      throw new Error(
        `Cannot project ${canonicalRelPath}: bundle name "${bundle.name}" is not a valid Claude plugin ` +
        `name (must match ^[a-z0-9][a-z0-9-]*$).`
      );
    }

    // JSON cannot carry the `<!-- managed-by: agents-united ... -->` comment the markdown
    // renderers use, yet BOTH `InstallEngine.applyCompoundLane` (regeneration of our own
    // artifact) and `agents doctor` (drift/marker integrity) classify an artifact by that
    // marker *string* (`HostProjector.hasManagedMarker`). The manifest is declared
    // `managedMarker: true` — a machine-generated file we own and must be able to
    // regenerate and drift-check — so the marker travels inside `description`, the only
    // free-text field of the seven. Without it the second flagged install would refuse
    // with "not managed by agents-united" and doctor would report a false
    // "user-modified projection" on every run.
    const markerText = `${MARKER_PREFIX} | profile: ${MARKER_PROFILE} | do not edit`;
    const description = bundle.description
      ? `${bundle.description} [${markerText}]`
      : markerText;

    const manifest: ClaudePluginManifest = {
      author: '',
      description,
      homepage: '',
      license: '',
      name: bundle.name,
      repository: '',
      version: bundle.version || '1.0.0',
    };

    return JSON.stringify(manifest, null, 2) + '\n';
  }

  /**
   * ADR 0018 decision 12 / Plan 016 decision 13 — the opt-in Claude **plugin lane**.
   *
   * Plans the `claude --plugin-dir` consumable package *inside* the organization package:
   * `.agents/plugins/<bundle>/.claude-plugin/plugin.json` plus an `agents/` subdirectory that
   * mirrors the `.claude/agents/` projection name-for-name and byte-for-byte (same `renderRole`
   * call, same coordinator allowlist, same `maxTurns`).
   *
   * **Distribution-only, never the behavioural source.** Claude has no project-local plugin
   * auto-discovery, plugin agents are namespaced (`plugin:agent`) and a plugin
   * `permissionMode` is ignored — so the `.claude/agents/` projection produced by
   * `planCompoundProjection` stays the single behavioural source. This package exists purely
   * so the same folder can be zipped and consumed elsewhere via `--plugin-dir`.
   *
   * Additive and caller-gated (`InstallOptions.pluginLane`): when the flag is off this method
   * is never called and the install plan is byte-identical to before.
   */
  public static async planPluginLane(
    bundle: BundleDefinition,
    resolved: ResolvedAssets,
    registryDir: string,
    nativeLane = false
  ): Promise<PlannedClaudeArtifact[]> {
    if (resolved.skills.includes('author-contract')) throw new Error('Claude author-contract plugin distribution is unavailable; use the workspace native lane.');
    if (resolved.skills.includes('author-bundle')) throw new Error('Claude author-bundle plugin distribution is unavailable; use the workspace native lane.');
    if (['realize-artifact', 'evaluate-artifact', 'sync-host', 'coordinate-artifact'].some(skill => resolved.skills.includes(skill))) throw new Error('Claude factory worker plugin distribution is unavailable; use the workspace native lane.');
    const artifacts: PlannedClaudeArtifact[] = [];
    const baseDir = `.agents/plugins/${bundle.name}`;

    // 1. Manifest — the discriminator `claude --plugin-dir` reads.
    artifacts.push({
      kind: 'plugin-manifest',
      relPath: `${baseDir}/.claude-plugin/plugin.json`,
      content: ClaudeProjector.renderPluginManifest(bundle, `${baseDir}/.claude-plugin/plugin.json`),
      managedMarker: true,
      distributionOnly: true,
    });

    // 2. Roles — mirror of the project projection. Same allowlist/maxTurns treatment as
    //    `planCompoundProjection` so the package's `agents/` subdir cannot diverge from
    //    `.claude/agents/` (the byte-identity is asserted in tests/claude-plugin-lane.test.ts).
    const coordinatorFile = bundle.orchestrator || `${bundle.name}.md`;
    const domainRoster = ClaudeProjector.resolveDomainRoster(bundle, coordinatorFile, registryDir);
    const specialistNames = domainRoster.length > 0
      ? domainRoster
      : (bundle.agents || []).map(f => ClaudeProjector.stripSubagentPrefix(f.replace(/\.md$/i, '')));
    const maxTurns = bundle.planningLoop?.budget?.maxIterations;

    for (const agentFile of resolved.agents || []) {
      const canonicalRel = `agents/${agentFile}`;
      const src = path.join(registryDir, 'agents', agentFile);
      if (!(await fs.pathExists(src))) continue;
      const isCoordinator = coordinatorFile === agentFile;
      const roleName = ClaudeProjector.stripSubagentPrefix(agentFile.replace(/\.md$/i, ''));
      const nativeName = bundle.nativeRoles?.[agentFile] ?? roleName;
      const native = nativeLane ? ClaudeProjector.nativeRoleContent(registryDir, nativeName, canonicalRel) : undefined;
      const rendered = native ?? ClaudeProjector.renderRole(await fs.readFile(src, 'utf8'), canonicalRel, {
        allowlist: isCoordinator ? specialistNames : undefined,
        maxTurns: isCoordinator ? maxTurns : undefined,
      }).content;
      artifacts.push({
        kind: 'role',
        canonical: canonicalRel,
        relPath: `${baseDir}/agents/${native !== undefined ? nativeName : roleName}.md`,
        content: rendered,
        managedMarker: true,
        distributionOnly: true,
      });
    }

    return artifacts;
  }

}
