/**
 * ADR 0072 - the repository's rules for a native Claude role, in one place. They used to exist only as test code (model posture, the
 * "Session task tracking" section, the generator's tools line, the canonical floor, invariant coverage), so a candidate could pass every
 * factory check and still fail the repository's tests. The repository's conformance tests and the factory's checks (factory-check,
 * contract-check) both call these functions. Pure: no I/O, no clock.
 */
import yaml from 'yaml';
import { ClaudeProjector } from './claude-projector.js';
import { connectorServerGrant, integrationOf, pluginServerGrant, withRoutes } from './claude-mcp-routes.js';
import { hostSections } from './host-sections.js';
import { checkPublishing, holdsPublishing } from './native-publishing.js';
import { connectorToolsOf, storeNeedsOf } from './page-types.js';
import { REQUESTS_EXEMPT_ROLES, checkRequests } from './native-requests.js';
import { validateDeclaredDeltas } from './semantic-core.js';
import type { DeclaredDelta, PageType, PageTypeKind, SemanticCore } from './types.js';

/** What kind of role a native file is: a specialist, a coordinator (it can delegate), or a worker of the agent factory. */
export type NativeKind = 'specialist' | 'coordinator' | 'factory-worker';

export interface NativePosture { model: string; effort: string; }

/**
 * Whether a native role is a lead (the coordinator kind: coordinator posture, coordinator wording of its generated blocks). A role whose core can
 * `delegate` is one. So is a lead that routes and holds no `delegate` class, the front door: its canonical agent is `type: orchestrator`, and
 * the repository's tests list it among the leads. A lead may still start no agent type; that is `delegates`, not this.
 */
export function isLeadRole(core: SemanticCore, canonicalText?: string): boolean {
  if (core.capabilities?.includes('delegate')) return true;
  return canonicalMeta(canonicalText)?.type === 'orchestrator';
}

/** The BOM, spelled without a literal character (an invisible character in a source file is easy to lose in an edit). */
const BOM = String.fromCharCode(0xfeff);

/** The frontmatter of a canonical agent as YAML (a BOM and CRLF line ends do not matter), or undefined when there is none or it does not parse. */
function canonicalMeta(canonicalText: string | undefined): Record<string, unknown> | undefined {
  if (canonicalText === undefined) return undefined;
  const text = lf(canonicalText);
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(text.startsWith(BOM) ? text.slice(1) : text)?.[1];
  if (frontmatter === undefined) return undefined;
  try {
    const meta = yaml.parse(frontmatter) as unknown;
    return typeof meta === 'object' && meta !== null && !Array.isArray(meta) ? meta as Record<string, unknown> : undefined;
  } catch { return undefined; }
}

/**
 * Whether a role is read-only (the `plan` permission posture of the Claude dialect). The canonical agent says `readOnly`, which the dialect maps to
 * `plan`, the same test `ClaudeProjector.serverToolsOf` applies; a native file already says the host's own value, `plan`, which the map does not know.
 * A read-only role takes pinned read-only tools and no whole server.
 */
export function isReadOnlyRole(canonicalText: string | undefined, nativePermissionMode?: unknown): boolean {
  const canonicalMode = canonicalMeta(canonicalText)?.permissionMode;
  const fromCanonical = typeof canonicalMode === 'string' && (ClaudeProjector.CLAUDE_DIALECT.permissionModeMap[canonicalMode] ?? 'default') === 'plan';
  return fromCanonical || nativePermissionMode === 'plan';
}

const normalize = (text: string): string => text.replace(/\s+/g, ' ').trim();
const lf = (text: string): string => text.replace(/\r\n/g, '\n');

/** The model and effort a native role of this kind must declare. */
export function nativePosture(kind: NativeKind): NativePosture {
  if (kind === 'factory-worker') return { model: 'inherit', effort: 'medium' };
  return {
    model: ClaudeProjector.CLAUDE_DIALECT.roleModelDefaults![kind],
    effort: ClaudeProjector.CLAUDE_DIALECT.roleEffortDefaults![kind],
  };
}

export function postureProblems(meta: Record<string, unknown>, kind: NativeKind): string[] {
  const p = nativePosture(kind);
  const model = typeof meta.model === 'string' ? meta.model : undefined;
  const effort = typeof meta.effort === 'string' ? meta.effort : undefined;
  if (model === p.model && effort === p.effort) return [];
  return [`Model posture ${model ?? '(none)'}/${effort ?? '(none)'} differs from the ${kind} posture ${p.model}/${p.effort}.`];
}

const SESSION_TRACKING_COMMON: ReadonlyArray<readonly [string, RegExp]> = [
  ['says the tools must be actually available', /actually available/i],
  ['names TodoWrite', /TodoWrite/],
  ['names the neither case', /neither/i],
  ['reopens a task as `in_progress` for a revision', /reopen[^\n]*`in_progress`[^\n]*revision/i],
  ['invalidates the dependent acceptance', /dependent[^\n]*acceptance[^\n]*invalid/i],
  ['links a fix task with the returned ID to its owner', /linked fix task[^\n]*returned ID[^\n]*owner/i],
  ['forbids unresolved fixes marked complete', /Do not leave unresolved fixes marked complete/i],
  ['reads back the changed outputs before closing', /Read back the changed outputs[^\n]*rechecks before closing/i],
  ['hands the task ID to the lead when it cannot update', /cannot update[^\n]*when delegated[^\n]*task ID[^\n]*lead/i],
  ['records the revision in the existing fallback', /otherwise record the revision and status in the existing fallback/i],
];
const SESSION_TRACKING_SPECIALIST: ReadonlyArray<readonly [string, RegExp]> = [
  ['names ordinary background subagents', /ordinary background subagents/i],
  ['names TaskGet', /TaskGet/],
  ['verifies blockers before `in_progress`', /verify blockers are completed before `in_progress`/i],
  ['tracks its own task without an assigned ID', /without an assigned ID, track your own/i],
  ['records `completed` only after evidence and readback', /record `completed` only after evidence and readback/i],
];
const SESSION_TRACKING_COORDINATOR: ReadonlyArray<readonly [string, RegExp]> = [
  ['takes the ID from the actual tool result', /take its ID from the actual tool result/i],
  ['keeps consultation ownership from authorizing a deliverable', /consultation ownership does not authorize a deliverable/i],
  ['names the already accepted map', /already accepted map/i],
];

/** The "## Session task tracking" section of an end-user role (the checks of tests/claude-session-task-policy.test.ts). */
export function sessionTrackingProblems(text: string, options: { coordinator: boolean }): string[] {
  const body = lf(text);
  const problems: string[] = [];
  if (!body.includes('## Session task tracking')) problems.push('Session task tracking: the "## Session task tracking" section is missing.');
  const wording = options.coordinator ? SESSION_TRACKING_COORDINATOR : SESSION_TRACKING_SPECIALIST;
  for (const [label, rule] of [...SESSION_TRACKING_COMMON, ...wording]) {
    if (!rule.test(body)) problems.push(`Session task tracking: the ${options.coordinator ? 'coordinator' : 'specialist'} wording does not ${label}.`);
  }
  return problems;
}

/**
 * ADR 0076 - the generated requests block. A specialist or lead carries the current block; the factory's fixed-job roles (named in
 * `REQUESTS_EXEMPT_ROLES`, or any `factory-worker` kind) carry none, and a marker in one of them is a problem. Never throws.
 */
export function requestsBlockProblems(text: string, role: { kind: NativeKind; name: string; tools: readonly string[]; seesAllServers?: boolean }): string[] {
  const body = lf(text);
  const marked = body.includes('agents-universe:requests:start') || body.includes('agents-universe:requests:end');
  if (role.kind === 'factory-worker' || REQUESTS_EXEMPT_ROLES.includes(role.name)) {
    return marked ? [`Native requests block: ${role.name} is exempt from the requests protocol and must carry no requests markers.`] : [];
  }
  try {
    return checkRequests(body, role.kind === 'coordinator' ? 'coordinator' : 'specialist', role.tools, role.seesAllServers);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

/**
 * ADR 0077 - the generated publishing block. A role whose tools hold `Artifact` carries the current block for its kind (specialist or lead);
 * a role without `Artifact` carries no publishing markers. Never throws.
 *
 * ADR 0078 - the page types of the role (`types`, from the table of the host; `catalogue` is the table's whole list of types) must agree with its tools line and
 * its block: a role with a page type holds `Artifact` and a holder of `Artifact` has a page type; the connector tool of a connector type is held exactly when the
 * list holds a connector type; a store type needs the tool search; the block is the text generated for the list. Every broken rule has its own message.
 */
export function publishingBlockProblems(
  text: string,
  role: { kind: NativeKind; name: string; tools: readonly string[]; types: readonly PageType[]; catalogue: readonly PageType[]; seesAllServers?: boolean },
): string[] {
  const problems: string[] = [];
  const holds = holdsPublishing(role.tools);
  const ids = role.types.map(type => type.id).join(', ');
  if (holds && role.types.length === 0) {
    if (role.catalogue.length === 0) problems.push(`Native page types: ${role.name} holds Artifact but the page type table of the host is missing; add registry/hosts/claude/page-types.json.`);
    else if (role.kind === 'coordinator') problems.push(`Native page types: ${role.name} holds Artifact but no role in its Agent roster holds a page type; add a role that holds one to the roster, or take Artifact off the tools line.`);
    else problems.push(`Native page types: ${role.name} holds Artifact but has no page type; add it to the holders of the page type table.`);
  } else if (!holds && role.types.length > 0) problems.push(`Native page types: ${role.name} has page types (${ids}) but its tools line holds no Artifact.`);
  // The tools that the page types need are checked for every role, so that a role without Artifact cannot hold the connector or miss the store tool unnoticed.
  const connectors = connectorToolsOf(role.types);
  const typesNeeding = (tool: string, kind: PageTypeKind): string => {
    const named = role.types.filter(type => type.filledBy === kind && type.needs.includes(tool));
    return `${kind === 'connector' ? 'connector' : 'store'} type${named.length === 1 ? '' : 's'} ${named.map(type => type.id).join(', ')}`;
  };
  const holdsTool = (tool: string): string | undefined => role.tools.find(held => held === tool || held.startsWith(`${tool}__`));
  for (const tool of connectors) {
    // ADR 0112: a lead without a `tools` line sees every connected server, the connector among them.
    if (!role.seesAllServers && !role.tools.includes(tool)) problems.push(`Native page types: ${role.name} holds the ${typesNeeding(tool, 'connector')} but its tools line lacks ${tool}.`);
  }
  for (const tool of connectorToolsOf(role.catalogue)) {
    const held = holdsTool(tool);
    if (!connectors.includes(tool) && held !== undefined) problems.push(`Native page types: ${role.name} holds the connector tool ${held} but no page type that needs ${tool}.`);
  }
  for (const tool of storeNeedsOf(role.types)) {
    if (!role.tools.includes(tool)) problems.push(`Native page types: ${role.name} holds the ${typesNeeding(tool, 'store')} but its tools line lacks ${tool}.`);
  }
  for (const tool of role.tools) {
    if (/(?:^|__)Artifact(?:Data|Comments)(?:\(|$)/.test(tool)) problems.push(`Native page types: ${role.name} holds ${tool}, which a native role never holds (no artifact store, no artifact comments).`);
  }
  if (holds && role.types.length === 0) return problems;
  try {
    problems.push(...checkPublishing(text, role.kind === 'coordinator' ? 'coordinator' : 'specialist', role.tools, role.types));
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  return problems;
}

/** The tools line the generator writes: the class tools sorted, then the server tools in the canonical agent's order. */
export function nativeToolOrder(classTools: readonly string[], serverTools: readonly string[]): string[] {
  return [...[...classTools].sort(), ...serverTools];
}

const DELEGATE_LIST = /^Agent\(([a-z0-9]+(?:-[a-z0-9]+)*(?:, [a-z0-9]+(?:-[a-z0-9]+)*)*)\)$/;

/**
 * The tools line a role must carry: `expected` (from `nativeToolOrder`), where a role that can delegate puts its one well-formed `Agent(a, b)`
 * allowlist (distinct kebab-case names, ", " between them) in the place of `Agent`. A role that cannot delegate, a malformed list or a second
 * `Agent` entry gets no stand-in, so the comparison refuses it. Which names the list holds is the lead's own roster rule, not checked here.
 */
export function nativeToolsWanted(expected: readonly string[], tools: readonly string[], options: { coordinator: boolean }): string[] {
  const delegates = tools.filter(tool => /^Agent(?:\(|$)/.test(tool));
  const names = delegates.length === 1 ? DELEGATE_LIST.exec(delegates[0]!)?.[1]?.split(', ') : undefined;
  if (!options.coordinator || names === undefined || new Set(names).size !== names.length) return [...expected];
  return expected.map(tool => (tool === 'Agent' ? delegates[0]! : tool));
}

/** The server tools a canonical agent's frontmatter yields, with the projector's own rule (shared code, not a copy). */
export function canonicalServerTools(canonicalText: string): string[] {
  return ClaudeProjector.serverToolsOfAgent(lf(canonicalText), 'canonical agent');
}

/** The "## Safety Guardrails" bullets of a canonical agent, whitespace-normalized. */
export function canonicalGuardrails(canonicalText: string): string[] {
  const section = /\n## Safety Guardrails\n([\s\S]*?)(?=\n---\n|\n## )/.exec(hostSections(lf(canonicalText), 'claude'))?.[1];
  if (section === undefined) return [];
  return section.split('\n').filter(line => line.startsWith('- ')).map(line => normalize(line.slice(2)));
}

/** The numbered "## Primary Directives" titles of a canonical agent ("1. Title"), whitespace-normalized. */
export function canonicalDirectives(canonicalText: string): string[] {
  const section = /\n## Primary Directives\n([\s\S]*?)(?=\n---\n|\n## )/.exec(hostSections(lf(canonicalText), 'claude'))?.[1];
  if (section === undefined) return [];
  return [...section.matchAll(/^(\d+)\. (.+)$/gm)].map(match => normalize(`${match[1]}. ${match[2]}`));
}

/** The core must carry every canonical guardrail in `safety` and every numbered directive in `scope_boundaries`. */
export function canonicalFloorProblems(core: SemanticCore, canonicalText: string): string[] {
  const problems: string[] = [];
  const safety = normalize(core.safety);
  for (const bullet of canonicalGuardrails(canonicalText)) {
    if (!safety.includes(bullet)) problems.push(`The core's safety drops the canonical guardrail: ${bullet}`);
  }
  const scope = normalize(core.scope_boundaries);
  for (const title of canonicalDirectives(canonicalText)) {
    if (!scope.includes(title)) problems.push(`The core's scope_boundaries drops the canonical directive: ${title}`);
  }
  return problems;
}

/** Every core invariant is bound by evidence in the native file or declared as a delta (ADR 0021 decision 6, ADR 0037). */
export function invariantCoverageProblems(core: SemanticCore, isBound: (invariant: string) => boolean, deltas: DeclaredDelta[]): string[] {
  const bound = core.invariants.filter(invariant => isBound(invariant));
  return validateDeclaredDeltas({ realization: { boundInvariants: bound, aboveFloorScope: [] }, core, deltas });
}

const DISPOSITIONS: ReadonlySet<string> = new Set(['mapped', 'approximated', 'degraded', 'unsupported']);
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Where a piece of evidence sits: the Contract Floor block, the agent's own body (outside every generated block), or elsewhere. */
export type EvidencePlace = 'floor' | 'body';

const GENERATED_BLOCK = /<!-- agents-universe:([a-z-]+):start[^>]*-->[\s\S]*?<!-- agents-universe:\1:end -->/g;

/** The place of the span [start, end) of an LF-normalized agent text, or undefined for the frontmatter, a non-floor generated block or a span across a block edge. */
export function evidencePlaceAt(agent: string, start: number, end: number): EvidencePlace | undefined {
  const frontmatter = /^---\n[\s\S]*?\n---\n/.exec(agent)?.[0].length ?? 0;
  if (start < frontmatter) return undefined;
  for (const block of agent.matchAll(GENERATED_BLOCK)) {
    const blockStart = block.index!, blockEnd = blockStart + block[0].length;
    if (start >= blockStart && end <= blockEnd) return block[1] === 'floor' ? 'floor' : undefined;
    if (start < blockEnd && end > blockStart) return undefined;
  }
  return 'body';
}

/**
 * True when the span [start, end) has the shape of a complete sentence or list item (or several whole ones): it starts at a line start (after
 * indentation and an optional list marker) or after a sentence end, and it ends at a line end or with a sentence end followed by white space.
 * A shape test, not grammar: an abbreviation such as "e.g. " counts as a sentence end, and a hard-wrapped continuation line counts as a line
 * start (ADR 0072, known limits). Native agents are written one paragraph or list item per line, where the shape test is exact.
 */
export function isCompleteUnit(agent: string, start: number, end: number): boolean {
  const lineStart = agent.lastIndexOf('\n', start - 1) + 1;
  const before = agent.slice(lineStart, start);
  const startsUnit = /^\s*(?:[-*]\s+|\d+\.\s+)?$/.test(before) || /[.!?][*`)"]*\s+$/.test(before);
  const lineEnd = agent.indexOf('\n', end) === -1 ? agent.length : agent.indexOf('\n', end);
  const after = agent.slice(end, lineEnd);
  const span = agent.slice(start, end).trimEnd();
  const endsUnit = /^\s*$/.test(after) || (/[.!?][*`)"]*$/.test(span) && /^\s/.test(after));
  return startsUnit && endsUnit;
}

/**
 * A candidate's coverage file: `{version:1, role, definition, invariants:[{invariant, evidence, in, sharedWith?} | {invariant, delta:{disposition, rationale}}]}`.
 * Every core invariant appears once; a delta has a disposition and a rationale. Evidence is verbatim agent text that declares its place
 * (`in`: `floor` for the Contract Floor block, `body` for the agent's own text outside every generated block), is found there as a complete
 * sentence or list item, and is shared with another entry (one contains the other) only when both entries name each other in `sharedWith`.
 * With `expected`, `role` and `definition` must name that role and definition. Presence and place are checked here; whether the evidence
 * states its invariant is the evaluator's judgment, not proven. Never throws.
 */
export function coverageFileProblems(core: SemanticCore, agentText: string, coverage: unknown, expected?: { role: string; definition: string }): string[] {
  if (!isRecord(coverage)) return ['Invariant coverage: the coverage file is not a JSON object.'];
  const problems: string[] = [];
  if (coverage.version !== 1) problems.push('Invariant coverage: the coverage file version must be 1.');
  if (expected !== undefined && coverage.role !== expected.role) problems.push(`Invariant coverage: the coverage file role must be "${expected.role}".`);
  if (expected !== undefined && coverage.definition !== expected.definition) problems.push(`Invariant coverage: the coverage file definition must be "${expected.definition}".`);
  if (!Array.isArray(coverage.invariants)) return [...problems, 'Invariant coverage: the coverage file has no invariants list.'];
  const agent = lf(agentText);
  const seen = new Map<string, number>();
  const evidenced: Array<{ name: string; evidence: string; sharedWith: string[] }> = [];
  coverage.invariants.forEach((entry: unknown, index: number) => {
    if (!isRecord(entry) || typeof entry.invariant !== 'string' || entry.invariant.trim() === '') {
      problems.push(`Invariant coverage: entry ${index + 1} names no invariant.`);
      return;
    }
    const name = entry.invariant;
    seen.set(name, (seen.get(name) ?? 0) + 1);
    if (!core.invariants.includes(name)) problems.push(`Invariant coverage: "${name}" is not an invariant of the core.`);
    const hasEvidence = entry.evidence !== undefined;
    const hasDelta = entry.delta !== undefined;
    if (hasEvidence === hasDelta) {
      problems.push(`Invariant coverage: "${name}" needs exactly one of evidence or delta.`);
    } else if (hasEvidence) {
      const place = entry.in;
      const shared = entry.sharedWith;
      if (typeof entry.evidence !== 'string' || entry.evidence.trim() === '') problems.push(`Invariant coverage: the evidence for "${name}" must be a non-empty string.`);
      else if (place !== 'floor' && place !== 'body') problems.push(`Invariant coverage: the evidence for "${name}" must declare its place, "in": "floor" or "body".`);
      else if (shared !== undefined && (!Array.isArray(shared) || shared.some(other => typeof other !== 'string'))) problems.push(`Invariant coverage: "sharedWith" of "${name}" must be a list of invariants.`);
      else {
        const evidence = lf(entry.evidence).trim();
        const spans: Array<[number, number]> = [];
        for (let at = agent.indexOf(evidence); at !== -1; at = agent.indexOf(evidence, at + 1)) spans.push([at, at + evidence.length]);
        const placed = spans.filter(([start, end]) => evidencePlaceAt(agent, start, end) === place);
        if (spans.length === 0) problems.push(`Invariant coverage: the evidence for "${name}" was not found in the agent.`);
        else if (placed.length === 0) problems.push(`Invariant coverage: the evidence for "${name}" is not in the agent's ${place === 'floor' ? 'Contract Floor' : 'own body (outside every generated block)'}.`);
        else if (!placed.some(([start, end]) => isCompleteUnit(agent, start, end))) problems.push(`Invariant coverage: the evidence for "${name}" is not a complete sentence or list item.`);
        else evidenced.push({ name, evidence, sharedWith: (shared as string[] | undefined) ?? [] });
      }
    } else if (!isRecord(entry.delta)) {
      problems.push(`Invariant coverage: the delta for "${name}" must be an object with a disposition and a rationale.`);
    } else {
      if (typeof entry.delta.disposition !== 'string' || !DISPOSITIONS.has(entry.delta.disposition)) problems.push(`Invariant coverage: the delta for "${name}" needs a disposition of mapped, approximated, degraded or unsupported.`);
      if (typeof entry.delta.rationale !== 'string' || entry.delta.rationale.trim() === '') problems.push(`Invariant coverage: the delta for "${name}" needs a rationale.`);
    }
  });
  // Shared evidence: one entry's evidence contains the other's. Both must name each other; a named share must be a real one.
  const overlaps = (a: string, b: string): boolean => a.includes(b) || b.includes(a);
  for (const [i, first] of evidenced.entries()) {
    for (const second of evidenced.slice(i + 1)) {
      if (!overlaps(first.evidence, second.evidence)) continue;
      if (!first.sharedWith.includes(second.name) || !second.sharedWith.includes(first.name)) {
        problems.push(`Invariant coverage: "${first.name}" and "${second.name}" share evidence; each must name the other in "sharedWith".`);
      }
    }
    for (const other of first.sharedWith) {
      const partner = evidenced.find(item => item.name === other);
      if (other === first.name) problems.push(`Invariant coverage: "${first.name}" names itself in "sharedWith".`);
      else if (partner === undefined || !overlaps(first.evidence, partner.evidence)) problems.push(`Invariant coverage: "${first.name}" names "${other}" in "sharedWith", but they do not share evidence.`);
    }
  }
  for (const invariant of core.invariants) {
    const count = seen.get(invariant) ?? 0;
    if (count === 0) problems.push(`Invariant coverage: the core invariant "${invariant}" is neither evidenced nor declared as a delta.`);
    else if (count > 1) problems.push(`Invariant coverage: the core invariant "${invariant}" appears more than once.`);
  }
  return problems;
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && new Set(a).size === a.length && a.every(entry => b.includes(entry));

/** An `mcp__` entry in the form the generator writes (`mcp__<server>` or `mcp__<server>__<tool>`), whichever route it came by. */
function manualForm(entry: string): string {
  const integration = integrationOf(entry);
  const manual = `mcp__${integration}`;
  for (const prefix of [manual, pluginServerGrant(integration), connectorServerGrant(integration)]) {
    if (prefix === undefined) continue;
    if (entry === prefix) return manual;
    if (entry.startsWith(`${prefix}__`)) return `${manual}${entry.slice(prefix.length)}`;
  }
  return entry;
}

/** The tools line writes the class tools first and the server entries after them (the generator's `nativeToolOrder`); the entries among themselves may come in any order. */
export function serverPlacementProblems(tools: readonly string[]): string[] {
  const first = tools.findIndex(tool => tool.startsWith('mcp__'));
  return first >= 0 && tools.slice(first).some(tool => !tool.startsWith('mcp__')) ? ['the server entries are not all after the other tools (the class tools come first)'] : [];
}

/**
 * How a role's `mcp__` entries are compared (the repository's own rules, as its tests apply them), without regard to the order of the entries:
 * - a canonical server is held whole or per tool, always with the names of its routes table (plugin and connector), nothing partial (ADR 0138);
 * - a per-tool entry is accepted when it is one of the server's pinned read-only tools (`ClaudeProjector.serverGrant(server, true)`), and any non-empty
 *   subset of them is a narrowing; the routes of the narrowing are held in the same way;
 * - `required` entries are held (the connector tools of the page types, ADR 0078), checked against everything the role holds;
 * - `allowed` entries (what a lead's roster holds) may be held, a server at a time and by the same rules: its entries in the generator's form, some of
 *   them, all with their routes. A read-only role takes from them only the pinned read-only per-tool entries, as `canonicalServerTools` does;
 * - anything else is a problem. `canonical` is what the generator yields for the canonical agent (`canonicalServerTools`).
 */
export function serverEntryProblems(
  held: readonly string[],
  canonical: readonly string[],
  options: { required?: readonly string[]; allowed?: readonly string[]; readOnly?: boolean } = {},
): string[] {
  const problems: string[] = [];
  const all = held.filter(entry => entry.startsWith('mcp__'));
  const repeated = [...new Set(all.filter((entry, index) => all.indexOf(entry) !== index))];
  if (repeated.length > 0) problems.push(`server entries are repeated: ${repeated.join(', ')}`);
  const entries = [...new Set(all)];
  // ADR 0138 point 5: a grant in the manual form comes with the plugin and connector forms of the same grant. Said first: it names what to add.
  for (const entry of entries.filter(entry => manualForm(entry) === entry)) {
    const missing = withRoutes([entry]).filter(other => !entries.includes(other));
    if (missing.length > 0) problems.push(`${entry} is held without its other names: ${missing.join(', ')}`);
  }
  const required = [...new Set(options.required ?? [])];
  const left = new Set(entries);
  const integrations = [...new Set(canonical.map(integrationOf))];
  for (const integration of integrations) {
    const generated = canonical.filter(entry => integrationOf(entry) === integration);
    const routed = withRoutes(generated);
    // A required entry that is not a form of this server (the connector of a page type) is judged below, not here.
    const members = entries.filter(entry => integrationOf(entry) === integration && (routed.includes(entry) || !required.includes(entry)));
    for (const member of members) left.delete(member);
    if (sameSet(members, generated) || sameSet(members, routed)) continue;
    // A narrowing: the pinned read-only tools of the server (or the per-tool entries the generator yields), some of them, routed all or none.
    const rest = generated[0]?.slice('mcp__'.length);
    const server = rest !== undefined && !rest.includes('__') ? rest : undefined;
    const pinned = generated.length === 1 && server !== undefined ? ClaudeProjector.serverGrant(server, true) : generated;
    const narrowed = members.filter(member => pinned.includes(member));
    if (narrowed.length > 0 && (sameSet(members, narrowed) || sameSet(members, withRoutes(narrowed)))) continue;
    problems.push(`${integration} is held as ${members.length === 0 ? 'nothing' : members.join(', ')}; expected ${generated.join(', ')}, with the names of its routes${pinned.length > 0 && pinned !== generated ? `, or some of its read-only tools (${pinned.join(', ')})` : ''}`);
  }
  for (const entry of required) {
    if (!entries.includes(entry)) problems.push(`${entry} is not held`);
    left.delete(entry);
  }
  // The entries a roster holds, a server at a time, by the same rules as a canonical server.
  const roster = new Map<string, string[]>();
  for (const entry of options.allowed ?? []) {
    const manual = manualForm(entry);
    const integration = integrationOf(entry);
    if (options.readOnly && !ClaudeProjector.serverGrant(integration, true).includes(manual)) continue;
    const forms = roster.get(integration) ?? [];
    if (!forms.includes(manual)) forms.push(manual);
    roster.set(integration, forms);
  }
  const unplaced = [...left];
  for (const integration of [...new Set(unplaced.map(integrationOf))]) {
    const members = unplaced.filter(entry => integrationOf(entry) === integration);
    const base = roster.get(integration) ?? [];
    const manual = members.filter(member => manualForm(member) === member);
    // The whole server or some of its tools, not both: a roster may hold either form, and the lead holds one of them.
    const mixed = manual.includes(`mcp__${integration}`) && manual.length > 1;
    if (!mixed && manual.length > 0 && manual.every(member => base.includes(member)) && (sameSet(members, manual) || sameSet(members, withRoutes(manual)))) {
      for (const member of members) left.delete(member);
    }
  }
  for (const entry of left) problems.push(`${entry} is held beyond the canonical servers of the role (or without its server, or with only some of its routes)`);
  return problems;
}
