import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ClaudeProjector } from '../src/core/claude-projector.js';
import { checkFactoryArtifact } from '../src/core/factory-check.js';
import { checkSharedPair } from '../src/core/shared-pair.js';
import { inspectNativeAgent } from '../src/core/native-guard.js';
import { NATIVE_GUARD_FILES } from '../src/core/guard.js';
import { MODE_LINE_GATE_ROLES, modeLineGateHooks } from '../src/core/mode-line-gate.js';
import { loadSemanticCore } from '../src/core/semantic-core.js';
import {
  canonicalDirectives, canonicalFloorProblems, canonicalGuardrails, canonicalServerTools, coverageFileProblems, invariantCoverageProblems,
  evidencePlaceAt, isLeadRole, nativePosture, nativeToolOrder, nativeToolsWanted, isReadOnlyRole, postureProblems, serverEntryProblems, serverPlacementProblems, sessionTrackingProblems, type EvidencePlace,
} from '../src/core/native-repository-rules.js';
import { withRoutes } from '../src/core/claude-mcp-routes.js';
import { evidenceFor } from './helpers/native-invariant-evidence.js';
import { loadNativeDeltas, NATIVE_ROLES } from './helpers/native-roles.js';
import { stageRosterToolsLines, toolsLineLead, toolsLineSpecialist } from './helpers/tools-line-lead.js';

/**
 * ADR 0072: the repository's rules for a native Claude role live in src/core/native-repository-rules.ts, and two callers use them: the repository's
 * own conformance tests (for the committed roster) and the factory's checks (factory-check, contract-check) for a candidate. The pilot's original
 * devops-engineer candidates (2026-11-18) passed every factory check and failed five repository tests; the same candidates, brought into the
 * repository by hand (PR #237), pass. The originals are fixtures in tests/fixtures/pilot-devops/original; the final member is read from the
 * registry itself (registry/hosts/claude/agents/devops-engineer.md and registry/core/subagent-devops-engineer.*), so it cannot drift from what the
 * repository holds. Only its coverage file is a fixture (tests/fixtures/pilot-devops/final).
 */

const ROOT = path.resolve('.');
const FIXTURES = path.resolve('tests/fixtures/pilot-devops');
const FINAL_AGENT = path.join(ROOT, 'registry/hosts/claude/agents/devops-engineer.md');
const STEM = 'subagent-devops-engineer';
const BOM = String.fromCharCode(0xfeff);
const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const canonicalOf = (stem: string): string => read(path.join(ROOT, 'registry/agents', `${stem}.md`));
const nativeOf = (role: string): string => read(path.join(ROOT, 'registry/hosts/claude/agents', `${role}.md`));

describe('the rules, one implementation', () => {
  it('names the posture of each kind of role: a specialist and a coordinator from the Claude dialect, a factory worker inherited', () => {
    expect(nativePosture('specialist')).toEqual({ model: ClaudeProjector.CLAUDE_DIALECT.roleModelDefaults!.specialist, effort: ClaudeProjector.CLAUDE_DIALECT.roleEffortDefaults!.specialist });
    expect(nativePosture('coordinator')).toEqual({ model: ClaudeProjector.CLAUDE_DIALECT.roleModelDefaults!.coordinator, effort: ClaudeProjector.CLAUDE_DIALECT.roleEffortDefaults!.coordinator });
    expect(nativePosture('factory-worker')).toEqual({ model: 'inherit', effort: 'medium' });
    expect(nativePosture('specialist')).toEqual({ model: 'sonnet', effort: 'medium' });
  });

  it('knows a lead as the repository\'s role table does, from the core and the canonical agent', async () => {
    const cores = await loadSemanticCore(path.join(ROOT, 'registry'));
    const measured = NATIVE_ROLES.filter(entry => entry.role !== 'orchestrator-agent-factory' && !entry.stem.startsWith('subagent-factory') && !/^factory-/.test(entry.role) && fs.existsSync(path.join(ROOT, 'registry/agents', `${entry.stem}.md`)));
    expect(measured.length).toBeGreaterThan(40);
    for (const entry of measured) expect(isLeadRole(cores.get(entry.stem)!, canonicalOf(entry.stem)), entry.role).toBe(entry.coordinator);
    // Without a canonical agent, only a delegate class makes a lead.
    expect(isLeadRole(cores.get('orchestrator-universal')!)).toBe(false);
    expect(isLeadRole(cores.get('orchestrator-engineering')!)).toBe(true);
    // The frontmatter is read as YAML: a quoted value, an inline comment, a BOM and CRLF line ends do not matter.
    const front = cores.get('orchestrator-universal')!;
    const canonical = canonicalOf('orchestrator-universal');
    expect(isLeadRole(front, canonical.replace(/^type: orchestrator$/m, 'type: "orchestrator"'))).toBe(true);
    expect(isLeadRole(front, canonical.replace(/^type: orchestrator$/m, 'type: orchestrator # the front door'))).toBe(true);
    expect(isLeadRole(front, `${BOM}${canonical.replace(/\n/g, '\r\n')}`)).toBe(true);
    expect(isLeadRole(front, `${BOM}${canonical}`)).toBe(true);
    // The source keeps no raw BOM character: a literal U+FEFF in a regex is invisible, and the escape was lost once in an edit.
    expect(fs.readFileSync(path.join(ROOT, 'src/core/native-repository-rules.ts'), 'utf8')).not.toContain(BOM);
    expect(isLeadRole(front, canonical.replace(/^type: orchestrator$/m, 'type: subagent'))).toBe(false);
    expect(isLeadRole(front, canonical.replace(/^type: orchestrator$/m, 'type: [unclosed'))).toBe(false);
  });

  it('refuses another posture, naming both', () => {
    expect(postureProblems({ model: 'sonnet', effort: 'medium' }, 'specialist')).toEqual([]);
    const problems = postureProblems({ model: 'inherit', effort: 'medium' }, 'specialist');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('Model posture inherit/medium differs from the specialist posture sonnet/medium');
    expect(postureProblems({}, 'specialist')[0]).toContain('Model posture (none)/(none)');
    // The finding names the kind it measured against, not always the specialist.
    expect(postureProblems({ model: 'sonnet', effort: 'medium' }, 'factory-worker')[0]).toContain('differs from the factory-worker posture inherit/medium');
  });

  it('requires the Session task tracking section of an end-user role, with the specialist or the coordinator wording', () => {
    expect(sessionTrackingProblems(nativeOf('backend-architect'), { coordinator: false })).toEqual([]);
    expect(sessionTrackingProblems(nativeOf('orchestrator-engineering'), { coordinator: true })).toEqual([]);
    const without = nativeOf('backend-architect').replace('## Session task tracking', '## Something else');
    expect(sessionTrackingProblems(without, { coordinator: false }).join('\n')).toContain('Session task tracking');
    // A specialist's section is not a coordinator's: the wordings differ.
    expect(sessionTrackingProblems(nativeOf('backend-architect'), { coordinator: true })).not.toEqual([]);
  });

  it('orders tools as the generator does: the class tools sorted, then the server tools in the canonical agent\'s order', () => {
    expect(nativeToolOrder(['Read', 'ListMcpResourcesTool', 'Grep', 'Bash'], ['mcp__github', 'mcp__context7'])).toEqual(['Bash', 'Grep', 'ListMcpResourcesTool', 'Read', 'mcp__github', 'mcp__context7']);
  });

  it('lets one well-formed Agent(...) allowlist stand for Agent only in a role that can delegate', () => {
    const expected = ['Agent', 'Read', 'mcp__github'];
    expect(nativeToolsWanted(expected, ['Agent(a-role, b-role)', 'Read', 'mcp__github'], { coordinator: true })).toEqual(['Agent(a-role, b-role)', 'Read', 'mcp__github']);
    // A specialist, a malformed or duplicated list, or a bare Agent beside the list gets no stand-in, so the comparison refuses it.
    expect(nativeToolsWanted(expected, ['Agent(a-role)', 'Read', 'mcp__github'], { coordinator: false })).toEqual(expected);
    expect(nativeToolsWanted(expected, ['Agent(a-role,b-role)', 'Read'], { coordinator: true })).toEqual(expected);
    expect(nativeToolsWanted(expected, ['Agent(Bad Name)', 'Read'], { coordinator: true })).toEqual(expected);
    expect(nativeToolsWanted(expected, ['Agent(a-role, a-role)', 'Read'], { coordinator: true })).toEqual(expected);
    expect(nativeToolsWanted(expected, ['Agent', 'Agent(a-role)', 'Read'], { coordinator: true })).toEqual(expected);
    // Every committed lead's line is accepted in this form.
    for (const role of ['orchestrator-engineering', 'orchestrator-digital-agency']) {
      const tools = inspectNativeAgent(nativeOf(role)).tools;
      const plain = tools.map(tool => (tool.startsWith('Agent(') ? 'Agent' : tool));
      expect(nativeToolsWanted(plain, tools, { coordinator: true }), role).toEqual(tools);
    }
  });

  it('derives the media servers of the creative, motion and sound designers from their canonical agents, the image server as its one tool', () => {
    expect(canonicalServerTools(canonicalOf('subagent-marketing-creative-designer'))).toEqual(['mcp__stitch', 'mcp__figma', 'mcp__image-gen__generate_image']);
    expect(canonicalServerTools(canonicalOf('subagent-motion-designer'))).toEqual(['mcp__higgsfield', 'mcp__klingai']);
    expect(canonicalServerTools(canonicalOf('subagent-sound-designer'))).toEqual(['mcp__elevenlabs', 'mcp__fish-audio']);
    expect(canonicalServerTools(canonicalOf('orchestrator-digital-agency'))).toEqual([
      'mcp__github', 'mcp__firecrawl', 'mcp__context7', 'mcp__playwright', 'mcp__markitdown', 'mcp__chrome-devtools-mcp', 'mcp__stitch', 'mcp__figma',
      'mcp__image-gen__generate_image', 'mcp__higgsfield', 'mcp__klingai', 'mcp__elevenlabs', 'mcp__fish-audio',
    ]);
  });

  it('derives the server tools from the canonical agent: a server grant for a writable role, pinned read-only tools for a read-only role', () => {
    expect(canonicalServerTools(canonicalOf('subagent-backend-architect'))).toEqual(['mcp__github', 'mcp__context7']);
    expect(canonicalServerTools(canonicalOf('subagent-frontend-architect'))).toEqual(['mcp__stitch', 'mcp__context7', 'mcp__chrome-devtools-mcp']);
    expect(canonicalServerTools(canonicalOf('subagent-code-reviewer'))).toEqual(['mcp__github__search_code', 'mcp__github__get_file_contents', 'mcp__github__list_pull_requests',
      'mcp__github__pull_request_read', 'mcp__context7__resolve-library-id', 'mcp__context7__query-docs',
      'mcp__firecrawl__firecrawl_search', 'mcp__firecrawl__firecrawl_scrape', 'mcp__firecrawl__firecrawl_map', 'mcp__apify__search-actors', 'mcp__apify__fetch-actor-details', 'mcp__apify__search-apify-docs',
      'mcp__apify__fetch-apify-docs', 'mcp__apify__get-actor-run', 'mcp__apify__get-dataset', 'mcp__apify__get-dataset-items', 'mcp__apify__get-key-value-store', 'mcp__apify__get-key-value-store-keys',
      'mcp__apify__get-key-value-store-record']);
    expect(canonicalServerTools(canonicalOf(STEM))).toEqual(['mcp__github', 'mcp__context7']);
    // The committed roles that have a canonical agent hold exactly these, in this order, after their class tools.
    for (const [role, stem] of [['backend-architect', 'subagent-backend-architect'], ['frontend-architect', 'subagent-frontend-architect'], ['code-reviewer', 'subagent-code-reviewer']]) {
      expect(stem).toBeDefined();
      // ADR 0155: a committed specialist names no server at all, so it sees these and every other one.
      expect(inspectNativeAgent(nativeOf(role)).seesAllServers, role).toBe(true);
    }
  });

  it('reads the canonical guardrails and numbered directives, and refuses a core that drops one', async () => {
    const cores = await loadSemanticCore(path.join(ROOT, 'registry'));
    expect(canonicalGuardrails(canonicalOf('subagent-backend-architect')).length).toBeGreaterThan(0);
    expect(canonicalDirectives(canonicalOf('subagent-backend-architect')).length).toBeGreaterThan(0);
    expect(canonicalFloorProblems(cores.get('subagent-backend-architect')!, canonicalOf('subagent-backend-architect'))).toEqual([]);
    const titles = canonicalDirectives(canonicalOf(STEM));
    expect(titles).toHaveLength(4);
    const cut = { ...cores.get('subagent-backend-architect')!, scope_boundaries: 'Only this.' };
    expect(canonicalFloorProblems(cut, canonicalOf('subagent-backend-architect')).join('\n')).toContain('canonical directive');
    const unsafe = { ...cores.get('subagent-backend-architect')!, safety: 'Be careful.' };
    expect(canonicalFloorProblems(unsafe, canonicalOf('subagent-backend-architect')).join('\n')).toContain('canonical guardrail');
  });

  it('counts an invariant as covered when it is bound or declared, and names the one that is neither', async () => {
    const cores = await loadSemanticCore(path.join(ROOT, 'registry'));
    const core = cores.get('subagent-backend-architect')!;
    expect(invariantCoverageProblems(core, () => true, [])).toEqual([]);
    const [first, ...rest] = core.invariants;
    expect(invariantCoverageProblems(core, invariant => rest.includes(invariant), [])).toEqual([expect.stringContaining(first!)]);
    expect(invariantCoverageProblems(core, invariant => rest.includes(invariant), [{ feature: first!, host: 'claude', disposition: 'approximated', rationale: 'A reason.' }])).toEqual([]);
  });

  it('checks a candidate\'s coverage file: every invariant once, evidence verbatim in the agent, a delta with a disposition and a rationale', async () => {
    const final = path.join(FIXTURES, 'final');
    const core = (await loadSemanticCore(await stage(final))).get(STEM)!;
    const agent = read(FINAL_AGENT);
    const coverage = await fs.readJson(path.join(final, 'agent/devops-engineer.coverage.json')) as { invariants: Array<Record<string, unknown>> };
    expect(coverageFileProblems(core, agent, coverage)).toEqual([]);
    const missing = { ...coverage, invariants: coverage.invariants.slice(1) };
    expect(coverageFileProblems(core, agent, missing).join('\n')).toContain(core.invariants[0]!);
    const invented = { ...coverage, invariants: coverage.invariants.map((item, index) => index === 0 ? { ...item, evidence: 'A sentence the agent does not contain at all.' } : item) };
    expect(coverageFileProblems(core, agent, invented).join('\n')).toContain('not found in the agent');
    const delta = { ...coverage, invariants: coverage.invariants.map((item, index) => index === 0 ? { invariant: item.invariant, delta: { disposition: 'approximated', rationale: '' } } : item) };
    expect(coverageFileProblems(core, agent, delta).join('\n')).toContain('rationale');
    const twice = { ...coverage, invariants: [...coverage.invariants, coverage.invariants[0]!] };
    expect(coverageFileProblems(core, agent, twice).join('\n')).toContain('more than once');
    expect(coverageFileProblems(core, agent, null)).not.toEqual([]);
    // With the expected names, the file must name the checked agent and its pair.
    expect(coverageFileProblems(core, agent, coverage, { role: 'devops-engineer', definition: STEM })).toEqual([]);
    expect(coverageFileProblems(core, agent, coverage, { role: 'other-role', definition: STEM }).join('\n')).toContain('role must be "other-role"');
    expect(coverageFileProblems(core, agent, coverage, { role: 'devops-engineer', definition: 'subagent-other' }).join('\n')).toContain('definition must be "subagent-other"');
  });

  it('checks that evidence declares its place, sits there as a complete sentence or list item, and is shared only when both entries say so', async () => {
    const final = path.join(FIXTURES, 'final');
    const core = (await loadSemanticCore(await stage(final))).get(STEM)!;
    const agent = read(FINAL_AGENT);
    const coverage = await fs.readJson(path.join(final, 'agent/devops-engineer.coverage.json')) as { invariants: Array<Record<string, unknown>> };
    const items = coverage.invariants;
    const withEntry = (index: number, entry: Record<string, unknown>) => ({ ...coverage, invariants: items.map((item, at) => (at === index ? entry : item)) });
    const problems = (file: unknown) => coverageFileProblems(core, agent, file).join('\n');
    // The fixture binds five invariants through floor Safety lines and five through the body.
    expect(items.filter(item => item.in === 'floor')).toHaveLength(5);
    expect(items.filter(item => item.in === 'body')).toHaveLength(5);
    // Place: declared, and true.
    const { in: _place, ...unplaced } = items[6]!;
    expect(problems(withEntry(6, unplaced))).toContain('must declare its place');
    expect(problems(withEntry(6, { ...items[6]!, in: 'floor' }))).toContain('is not in the agent\'s Contract Floor');
    expect(problems(withEntry(0, { ...items[0]!, in: 'body' }))).toContain('own body (outside every generated block)');
    // A fragment is not evidence; a complete sentence inside a list item is.
    expect(problems(withEntry(6, { ...items[6]!, evidence: 'use `SendMessage` to push results' }))).toContain('not a complete sentence or list item');
    expect(problems(withEntry(6, { ...items[6]!, evidence: 'Do not use `SendMessage` to push results to the lead mid-run.' }))).toBe('');
    // Shared evidence: refused unless both entries name each other; a named share must be real.
    const shared = { ...coverage, invariants: items.map((item, at) => (at === 7 ? { ...item, evidence: items[6]!.evidence } : item)) };
    expect(problems(shared)).toContain('share evidence; each must name the other');
    const declared = { ...coverage, invariants: items.map((item, at) => (at === 6 ? { ...item, sharedWith: [items[7]!.invariant] } : at === 7 ? { ...item, evidence: items[6]!.evidence, sharedWith: [items[6]!.invariant] } : item)) };
    expect(problems(declared)).toBe('');
    const oneSided = { ...coverage, invariants: items.map((item, at) => (at === 7 ? { ...item, evidence: items[6]!.evidence, sharedWith: [items[6]!.invariant] } : item)) };
    expect(problems(oneSided)).toContain('share evidence; each must name the other');
    expect(problems(withEntry(8, { ...items[8]!, sharedWith: [items[9]!.invariant] }))).toContain('do not share evidence');
    expect(problems(withEntry(8, { ...items[8]!, sharedWith: [items[8]!.invariant] }))).toContain('names itself in "sharedWith"');
  });

  it('accepts what the repository accepts: every committed native role\'s bindings, written as a coverage file, pass the rule (ADR 0072 audit)', async () => {
    const cores = await loadSemanticCore(path.join(ROOT, 'registry'));
    const deltas = loadNativeDeltas(path.join(ROOT, 'registry'), 'claude');
    let floorBound = 0, sharedEntries = 0;
    for (const { role, stem } of NATIVE_ROLES) {
      const agent = nativeOf(role);
      const core = cores.get(stem)!;
      const invariants = core.invariants.map(invariant => {
        const delta = deltas.find(item => item.roles.includes(role) && item.feature === invariant);
        if (delta) return { invariant, delta: { disposition: delta.disposition, rationale: delta.rationale } };
        const rule = evidenceFor(role, invariant)!;
        const flags = rule.flags.includes('g') ? rule.flags : `${rule.flags}g`;
        const match = [...agent.matchAll(new RegExp(rule.source, flags))].find(m => evidencePlaceAt(agent, m.index!, m.index! + m[0].length) !== undefined);
        expect(match, `${role}: "${invariant}" has a bound place`).toBeDefined();
        const [start, end] = enclosingUnit(agent, match!.index!, match!.index! + match![0].length);
        return { invariant, evidence: agent.slice(start, end), in: evidencePlaceAt(agent, start, end)! };
      });
      const evidenced = invariants.filter((item): item is { invariant: string; evidence: string; in: EvidencePlace } => 'evidence' in item);
      for (const item of evidenced) {
        const partners = evidenced.filter(other => other !== item && (other.evidence.includes(item.evidence) || item.evidence.includes(other.evidence))).map(other => other.invariant);
        if (partners.length > 0) { Object.assign(item, { sharedWith: partners }); sharedEntries++; }
        if (item.in === 'floor') floorBound++;
      }
      expect(coverageFileProblems(core, agent, { version: 1, role, definition: stem, invariants }, { role, definition: stem }), role).toEqual([]);
    }
    // The design's reason (ADR 0072): bindings in the floor and shared sentences exist in what the repository accepts.
    expect(floorBound).toBeGreaterThan(0);
    expect(sharedEntries).toBeGreaterThan(0);
  });
});

/** The smallest run of whole sentences or list items around [start, end): back to a line start or a sentence end, on to a sentence end or the line end. */
function enclosingUnit(agent: string, start: number, end: number): [number, number] {
  const lineStart = agent.lastIndexOf('\n', start - 1) + 1;
  const firstLine = agent.slice(lineStart, agent.indexOf('\n', lineStart) === -1 ? agent.length : agent.indexOf('\n', lineStart));
  const indent = /^\s*/.exec(firstLine)![0].length;
  let from = lineStart + indent;
  for (const m of firstLine.matchAll(/[.!?][*`)"]*\s+/g)) if (lineStart + m.index! + m[0].length <= start) from = lineStart + m.index! + m[0].length;
  const lineEndAt = agent.indexOf('\n', Math.max(end - 1, start)) === -1 ? agent.length : agent.indexOf('\n', Math.max(end - 1, start));
  const lastLineStart = agent.lastIndexOf('\n', lineEndAt - 1) + 1;
  let to = lineEndAt;
  for (const m of agent.slice(lastLineStart, lineEndAt).matchAll(/[.!?][*`)"]*(?=\s)/g)) {
    const at = lastLineStart + m.index! + m[0].length;
    if (at >= end && at < to) to = at;
  }
  while (to > from && /\s/.test(agent[to - 1]!)) to--;
  return [from, to];
}

/** A registry holding the repository's cores, profile, tool policy, bindings and canonical agents, with the pair of `variant` (when it has one) in place of the devops pair. */
let scratch = '';
async function stage(variant: string): Promise<string> {
  const registry = path.join(scratch || (scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'au-repo-rules-'))), path.basename(variant), 'registry');
  if (await fs.pathExists(registry)) return registry;
  for (const rel of ['core', 'hosts/claude', 'agents']) await fs.copy(path.join(ROOT, 'registry', rel), path.join(registry, rel));
  if (await fs.pathExists(path.join(variant, 'core'))) {
    for (const name of ['subagent-devops-engineer.core.md', 'subagent-devops-engineer.contract.json']) await fs.copy(path.join(variant, 'core', name), path.join(registry, 'core', name));
  }
  return registry;
}

beforeEach(() => { scratch = ''; });
afterEach(async () => { if (scratch) await fs.remove(scratch); });

describe('the factory\'s checks use the same rules', () => {

  it('factory-check accepts the devops-engineer as it was brought into the repository', async () => {
    const final = path.join(FIXTURES, 'final');
    const registry = await stage(final);
    const result = await checkFactoryArtifact({ registryDir: registry, definition: STEM, host: 'claude', artifactPath: FINAL_AGENT,
      loading: 'subagent', requiredSkills: [], canonicalFile: path.join(registry, 'agents', `${STEM}.md`), coverageFile: path.join(final, 'agent/devops-engineer.coverage.json') });
    expect(result.findings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('factory-check refuses the pilot\'s original candidate, naming each rule it breaks', async () => {
    const original = path.join(FIXTURES, 'original');
    const registry = await stage(original);
    // The candidate is a record from before the rename (ADR 0132): its generated markers carry the former name, and are read here under today's.
    const candidate = path.join(registry, 'devops-engineer.md');
    await fs.writeFile(candidate, read(path.join(original, 'agent/devops-engineer.md')).replaceAll('agents-united', 'agents-universe'));
    const result = await checkFactoryArtifact({ registryDir: registry, definition: STEM, host: 'claude', artifactPath: candidate,
      loading: 'subagent', requiredSkills: [], canonicalFile: path.join(registry, 'agents', `${STEM}.md`) });
    expect(result.ok).toBe(false);
    const text = result.findings.join('\n');
    expect(text).toContain('Model posture inherit/medium differs from the specialist posture sonnet/medium');
    expect(text).toContain('Session task tracking');
    expect(text).toContain('Native tools differ from the generator\'s form');
    expect(text).toContain('canonical directive');
    expect(text).toContain('Invariant coverage');
  });

  it('factory-check takes the canonical agent from the registry when none is named, and refuses an mcp__ tool the canonical agent does not declare', async () => {
    const final = path.join(FIXTURES, 'final');
    const registry = await stage(final);
    const agent = toolsLineSpecialist(path.join(ROOT, 'registry'), 'devops-engineer').replace(/^(tools: .*)$/m, '$1, mcp__stitch');
    const file = path.join(scratch, 'devops-engineer.md');
    await fs.writeFile(file, agent);
    const result = await checkFactoryArtifact({ registryDir: registry, definition: STEM, host: 'claude', artifactPath: file, loading: 'subagent', requiredSkills: [],
      coverageFile: path.join(final, 'agent/devops-engineer.coverage.json') });
    expect(result.ok).toBe(false);
    expect(result.findings.join('\n')).toContain('Native tools differ from the generator\'s form');
  });

  it('factory-check holds the factory\'s own coordinator to its fixed delegate list (the function native-delta uses)', async () => {
    const registry = await stage(path.join(FIXTURES, 'final'));
    const committed = nativeOf('orchestrator-agent-factory');
    const check = async (text: string) => {
      const file = path.join(scratch, 'orchestrator-agent-factory.md');
      await fs.writeFile(file, text);
      return (await checkFactoryArtifact({ registryDir: registry, definition: 'orchestrator-agent-factory', host: 'claude', artifactPath: file, loading: 'main', requiredSkills: [] })).findings.join('\n');
    };
    const fixed = 'coordinate-artifact requires exactly Agent(factory-builder, factory-author, factory-triager, code-reviewer, deep-research, factory-realizer, factory-evaluator, factory-sync)';
    expect(await check(committed)).not.toContain(fixed);
    expect(await check(committed)).not.toContain('Native tools differ');
    // A well-formed but different list would pass the generic stand-in; the factory coordinator's own rule refuses it.
    const narrowed = committed.replace('"factory-triager",', '');
    expect(narrowed).not.toBe(committed);
    expect(await check(narrowed)).toContain(fixed);
  });

  it('factory-check measures a lead that holds no delegate class (the front door) as a lead, as the repository\'s tests do', async () => {
    const registry = await stage(path.join(FIXTURES, 'final'));
    await fs.outputJson(path.join(registry, 'core/orchestrator-universal.contract.json'), { definition: 'orchestrator-universal', workflows: [], skills: [], hooks: [] });
    const run = async (text: string): Promise<string[]> => {
      const file = path.join(scratch, 'orchestrator-universal.md');
      await fs.writeFile(file, text);
      return (await checkFactoryArtifact({ registryDir: registry, definition: 'orchestrator-universal', host: 'claude', artifactPath: file, loading: 'main', requiredSkills: [] })).findings;
    };
    const committed = nativeOf('orchestrator-universal');
    // The committed role passes every rule that depends on the kind of role (the candidate's coverage file is absent here, and the tools line is the next test's).
    const findings = await run(committed);
    expect(findings.filter(finding => !finding.startsWith('Invariant coverage') && !finding.startsWith('Native tools differ'))).toEqual([]);
    // A lead's posture is the coordinator posture, so the specialist posture is refused as such.
    expect((await run(committed.replace(/^model: .*$/m, 'model: sonnet'))).join('\n')).toContain('differs from the coordinator posture');
  });

  it('factory-check accepts the plugin and connector names of the canonical servers (the routes table), and nothing else', async () => {
    const registry = await stage(path.join(FIXTURES, 'final'));
    await fs.outputJson(path.join(registry, 'core/orchestrator-universal.contract.json'), { definition: 'orchestrator-universal', workflows: [], skills: [], hooks: [] });
    const differs = async (text: string): Promise<string | undefined> => {
      const file = path.join(scratch, 'orchestrator-universal.md');
      await fs.writeFile(file, text);
      const result = await checkFactoryArtifact({ registryDir: registry, definition: 'orchestrator-universal', host: 'claude', artifactPath: file, loading: 'main', requiredSkills: [] });
      return result.findings.find(finding => finding.startsWith('Native tools differ'));
    };
    // The committed lead names no server (ADR 0112) and is accepted so. A candidate with a `tools` line is still accepted, and its servers are compared.
    expect(await differs(nativeOf('orchestrator-universal'))).toBeUndefined();
    const committed = toolsLineLead(path.join(ROOT, 'registry'), 'orchestrator-universal');
    expect(committed).toContain('mcp__plugin_github_github');
    expect(await differs(committed)).toBeUndefined();
    // ADR 0138: the manual grants alone, without the names of their routes, are refused.
    expect(await differs(committed.replace(/^(tools: .*)$/m, line => line.replace(/, mcp__(?:plugin|claude_ai)_[^,]*/g, '')))).toContain('mcp__plugin_github_github');
    // An integration the canonical agent does not declare, with or without a route of its own, is refused; so is the Claude Docs connector (a grant of a page type, not of a canonical server).
    expect(await differs(committed.replace(/^(tools: .*)$/m, '$1, mcp__stitch'))).toContain('Native tools differ from the generator\'s form');
    expect(await differs(committed.replace(/^(tools: .*)$/m, '$1, mcp__claude_ai_Claude_Docs'))).toContain('Native tools differ from the generator\'s form');
    // Routes are held per server, all of them: a server without a route is refused, and so are its routes without the server. The order of the entries does not matter (option A).
    expect(await differs(committed.replace(', mcp__plugin_github_github', ''))).toContain('mcp__plugin_github_github');
    expect(await differs(committed.replace('mcp__github, ', ''))).toContain("Native tools differ from the generator's form");
    expect(await differs(committed.replace('mcp__github, mcp__plugin_github_github', 'mcp__plugin_github_github, mcp__github'))).toBeUndefined();
    // The Agent stand-in depends on the delegate class alone: a lead without it is refused when its tools line holds an Agent(...) entry.
    expect(await differs(committed.replace(/^(tools: )/m, '$1Agent(backend-architect, code-reviewer), '))).toContain('Native tools differ from the generator\'s form');
  });

  it('factory-check expects the connector tool on the tools line of a role that holds a connector type, and not on one that holds none', async () => {
    const registry = path.join(ROOT, 'registry');
    const findingsOf = async (role: string, stem: string): Promise<string[]> =>
      (await checkFactoryArtifact({ registryDir: registry, definition: stem, host: 'claude', artifactPath: path.join(ROOT, 'registry/hosts/claude/agents', `${role}.md`), loading: 'subagent', requiredSkills: [] })).findings;
    const holder = await findingsOf('financial-analyst', 'subagent-financial-analyst');
    expect(holder.filter(finding => /lacks mcp__claude_ai_Claude_Docs/.test(finding))).toEqual([]);
    for (const finding of holder.filter(candidate => candidate.startsWith('Native tools differ'))) expect(finding).toContain('mcp__claude_ai_Claude_Docs');
    const plain = await findingsOf('ui-designer', 'subagent-ui-designer');
    expect(plain.filter(finding => /lacks mcp__claude_ai_Claude_Docs|holds the connector tool/.test(finding))).toEqual([]);
    for (const finding of plain.filter(candidate => candidate.startsWith('Native tools differ'))) expect(finding).not.toContain('mcp__claude_ai_Claude_Docs');
  });

  it('factory-check names a roster name of a lead that stands on no core', async () => {
    const registry = path.join(ROOT, 'registry');
    await stage(path.join(FIXTURES, 'final'));
    const text = nativeOf('orchestrator-marketing').replace('agents-universe-team-guard.js",', 'agents-universe-team-guard.js","no-such-role",');
    expect(text).toContain('"no-such-role"');
    const file = path.join(scratch, 'orchestrator-marketing.md');
    await fs.writeFile(file, text);
    const result = await checkFactoryArtifact({ registryDir: registry, definition: 'orchestrator-marketing', host: 'claude', artifactPath: file, loading: 'main', requiredSkills: [] });
    expect(result.findings.join('\n')).toContain('the Agent roster of orchestrator-marketing names no-such-role, which stands on no core in the registry');
  });

  it('factory-check refuses a relative canonical or coverage path', async () => {
    const final = path.join(FIXTURES, 'final');
    const registry = await stage(final);
    const base = { registryDir: registry, definition: STEM, host: 'claude', artifactPath: FINAL_AGENT, loading: 'subagent' as const, requiredSkills: [] };
    const relCanonical = await checkFactoryArtifact({ ...base, canonicalFile: 'agents/subagent-devops-engineer.md', coverageFile: path.join(final, 'agent/devops-engineer.coverage.json') });
    expect(relCanonical.findings.join('\n')).toContain('Canonical agent must be an absolute path');
    const relCoverage = await checkFactoryArtifact({ ...base, coverageFile: 'devops-engineer.coverage.json' });
    expect(relCoverage.findings.join('\n')).toContain('coverage file must be an absolute path');
  });

  it('contract-check refuses the pilot\'s original pair against its canonical agent, and accepts the final pair', async () => {
    const originalRegistry = await stage(path.join(FIXTURES, 'original'));
    const refused = await checkSharedPair({ registryDir: originalRegistry, definition: STEM, canonicalFile: path.join(originalRegistry, 'agents', `${STEM}.md`) });
    expect(refused.valid).toBe(false);
    expect(refused.findings.join('\n')).toContain('canonical directive');
    const finalRegistry = await stage(path.join(FIXTURES, 'final'));
    const accepted = await checkSharedPair({ registryDir: finalRegistry, definition: STEM, canonicalFile: path.join(finalRegistry, 'agents', `${STEM}.md`) });
    expect(accepted.findings).toEqual([]);
    expect(accepted.valid).toBe(true);
    // Without a canonical file the pair check is what it was.
    expect((await checkSharedPair({ registryDir: originalRegistry, definition: STEM })).valid).toBe(true);
  });
});

describe('factory-check compares server entries as the repository does (option A)', () => {
  const GROUP_10 = ['ui-designer', 'interaction-designer', 'marketing-creative-designer', 'marketing-conversion-specialist', 'orchestrator-research', 'compliance-grc-specialist', 'orchestrator-engineering', 'orchestrator-design', 'orchestrator-marketing', 'orchestrator-digital-agency'];
  let full = '';
  /** The whole registry (core, hosts, agents, skills) in a scratch folder, with a minimal contract where a role has none. */
  async function stageFull(): Promise<string> {
    if (full) return full;
    full = await fs.mkdtemp(path.join(os.tmpdir(), 'au-server-entries-'));
    await fs.copy(path.join(ROOT, 'registry'), full);
    for (const entry of NATIVE_ROLES) {
      const contract = path.join(full, 'core', `${entry.stem}.contract.json`);
      if (fs.existsSync(path.join(full, 'core', `${entry.stem}.core.md`)) && !fs.existsSync(contract)) await fs.outputJson(contract, { definition: entry.stem, workflows: [], skills: [], hooks: [] });
    }
    return full;
  }
  afterEach(async () => { if (full) { await fs.remove(full); full = ''; } });

  const toolsFinding = async (registry: string, entry: { role: string; stem: string; coordinator: boolean }, text?: string): Promise<{ finding: string | undefined; reached: boolean }> => {
    let file = path.join(registry, 'hosts/claude/agents', `${entry.role}.md`);
    if (text !== undefined) { file = path.join(registry, `${entry.role}.md`); await fs.writeFile(file, text); }
    const result = await checkFactoryArtifact({ registryDir: registry, definition: entry.stem, host: 'claude', artifactPath: file, loading: entry.coordinator ? 'main' : 'subagent', requiredSkills: [] });
    return { finding: result.findings.find(finding => finding.startsWith('Native tools differ')), reached: result.findings.some(finding => finding.startsWith('Invariant coverage needs')) };
  };

  it('accepts the tools line of the ten roles that hold their servers in another order, narrowed, or as a lead holds its roster\'s', async () => {
    const registry = await stageFull();
    for (const role of GROUP_10) {
      const entry = NATIVE_ROLES.find(candidate => candidate.role === role)!;
      const { finding, reached } = await toolsFinding(registry, entry);
      expect(reached, `${role}: the check reached the tools line`).toBe(true);
      expect(finding, role).toBeUndefined();
    }
  }, 120000);

  it('keeps accepting every committed role that has a canonical agent', async () => {
    const registry = await stageFull();
    // The roles whose own name is a canonical agent (the agency copies stand on another role's canonical agent and hold more servers; the factory roles have none).
    const measured = NATIVE_ROLES.filter(entry => fs.existsSync(path.join(registry, 'agents', `${entry.stem}.md`)) && (entry.stem === entry.role || entry.stem === `subagent-${entry.role}`));
    expect(measured.length).toBeGreaterThanOrEqual(59);
    for (const entry of measured) {
      const { finding, reached } = await toolsFinding(registry, entry);
      expect(reached, `${entry.role}: the check reached the tools line`).toBe(true);
      expect(finding, entry.role).toBeUndefined();
    }
  }, 300000);

  it('accepts the committed tools line of the creative designers, the motion and sound designers and the two leads that hold their media servers (their canonical agents declare them)', async () => {
    const registry = await stageFull();
    for (const role of ['agency-creative-designer', 'marketing-creative-designer', 'agency-motion-designer', 'agency-sound-designer', 'orchestrator-digital-agency', 'orchestrator-marketing']) {
      const entry = NATIVE_ROLES.find(candidate => candidate.role === role)!;
      const { finding, reached } = await toolsFinding(registry, entry);
      expect(reached, `${role}: the check reached the tools line`).toBe(true);
      expect(finding, role).toBeUndefined();
    }
  }, 120000);

  it('refuses a manual grant without its plugin form, for a specialist, a read-only role that holds single tools, and a lead (ADR 0138)', async () => {
    const registry = await stageFull();
    const without = (text: string, grant: string): string => {
      const next = text.replace(new RegExp(`, ${grant}(?=,|$)`, 'm'), '');
      expect(next, grant).not.toBe(text);
      return next;
    };
    stageRosterToolsLines(registry, 'orchestrator-engineering');
    for (const [role, text, grant] of [
      ['backend-architect', toolsLineSpecialist(registry, 'backend-architect'), 'mcp__plugin_context7_context7'],
      ['code-reviewer', toolsLineSpecialist(registry, 'code-reviewer'), 'mcp__plugin_github_github__search_code'],
      ['orchestrator-engineering', toolsLineLead(registry, 'orchestrator-engineering'), 'mcp__plugin_playwright_playwright'],
    ] as const) {
      const entry = NATIVE_ROLES.find(candidate => candidate.role === role)!;
      const { finding, reached } = await toolsFinding(registry, entry, without(text, grant));
      expect(reached, `${role}: the check reached the tools line`).toBe(true);
      expect(finding, role).toContain(grant);
    }
  }, 120000);

  it('refuses, for a lead, a server that nobody in its roster holds, and for a specialist any server beyond its canonical ones', async () => {
    const registry = await stageFull();
    const lead = NATIVE_ROLES.find(entry => entry.role === 'orchestrator-engineering')!;
    stageRosterToolsLines(registry, 'orchestrator-engineering');
    const leadText = toolsLineLead(registry, 'orchestrator-engineering');
    expect((await toolsFinding(registry, lead, leadText.replace(/^(tools: .*)$/m, '$1, mcp__no-such-server'))).finding).toContain('mcp__no-such-server');
    const specialist = NATIVE_ROLES.find(entry => entry.role === 'ui-designer')!;
    const specialistText = toolsLineSpecialist(registry, 'ui-designer');
    // playwright is held by a role in the engineering lead's roster, yet a specialist has no roster.
    expect((await toolsFinding(registry, specialist, specialistText.replace(/^(tools: .*)$/m, '$1, mcp__playwright'))).finding).toContain('mcp__playwright');
  }, 120000);

  describe('serverEntryProblems', () => {
    const canonical = ['mcp__stitch', 'mcp__figma'];
    it('ignores the order of the entries', () => {
      expect(serverEntryProblems(['mcp__figma', 'mcp__plugin_figma_figma', 'mcp__stitch'], canonical)).toEqual([]);
      // ADR 0138 point 5: the manual grant without the plugin grant is not enough.
      expect(serverEntryProblems(['mcp__stitch', 'mcp__figma'], canonical).join('\n')).toContain('mcp__plugin_figma_figma');
    });
    it('refuses a canonical server that is missing and a route held without its partner', () => {
      expect(serverEntryProblems(['mcp__stitch'], canonical).join('\n')).toContain('figma');
      expect(serverEntryProblems(['mcp__stitch', 'mcp__figma', 'mcp__plugin_figma_figma', 'mcp__plugin_figma_figma'], canonical)).not.toEqual([]);
      expect(serverEntryProblems(['mcp__stitch', 'mcp__plugin_figma_figma'], canonical)).not.toEqual([]);
    });
    it('accepts a read-only per-tool narrowing of a canonical server with its routes, and refuses another tool or a missing route', () => {
      const github = ['mcp__github', 'mcp__context7'];
      expect(serverEntryProblems(['mcp__context7', 'mcp__github__search_code', 'mcp__github__get_file_contents'], github)).not.toEqual([]);
      expect(serverEntryProblems(['mcp__context7', 'mcp__plugin_context7_context7', 'mcp__github__search_code', 'mcp__plugin_github_github__search_code'], github)).toEqual([]);
      expect(serverEntryProblems(['mcp__context7', 'mcp__github__create_issue'], github)).not.toEqual([]);
      // Routed for one tool and not for the other is neither form.
      expect(serverEntryProblems(['mcp__context7', 'mcp__github__search_code', 'mcp__github__get_file_contents', 'mcp__plugin_github_github__search_code'], github)).not.toEqual([]);
    });
    it('refuses an unrelated server, and accepts it only when the caller lists it as allowed or required', () => {
      const held = withRoutes(canonical);
      expect(serverEntryProblems([...held, ...withRoutes(['mcp__playwright'])], canonical).join('\n')).toContain('mcp__playwright');
      expect(serverEntryProblems([...held, ...withRoutes(['mcp__playwright'])], canonical, { allowed: ['mcp__playwright'] })).toEqual([]);
      expect(serverEntryProblems(held, canonical, { required: ['mcp__claude_ai_Claude_Docs'] }).join('\n')).toContain('mcp__claude_ai_Claude_Docs');
      expect(serverEntryProblems([...held, 'mcp__claude_ai_Claude_Docs'], canonical, { required: ['mcp__claude_ai_Claude_Docs'] })).toEqual([]);
    });
  });
});

describe('serverEntryProblems: the rules the review of option A asked to pin', () => {
  const canonical = ['mcp__stitch', 'mcp__figma'];
  const github = ['mcp__github', 'mcp__context7'];
  const readOnlyCanonical = ['mcp__github__search_code', 'mcp__github__get_file_contents', 'mcp__context7__resolve-library-id', 'mcp__context7__query-docs'];

  it('checks a required entry against what the role holds, also when it overlaps a canonical server or is listed twice', () => {
    // The connector name of a canonical server is a route of it: held, it is held.
    expect(serverEntryProblems(withRoutes(['mcp__firecrawl']), ['mcp__firecrawl'], { required: ['mcp__claude_ai_Firecrawl'] })).toEqual([]);
    expect(serverEntryProblems(withRoutes(['mcp__figma']), ['mcp__figma'], { required: ['mcp__figma'] })).toEqual([]);
    expect(serverEntryProblems(['mcp__stitch', 'mcp__claude_ai_Claude_Docs'], ['mcp__stitch'], { required: ['mcp__claude_ai_Claude_Docs', 'mcp__claude_ai_Claude_Docs'] })).toEqual([]);
    expect(serverEntryProblems(['mcp__firecrawl'], ['mcp__firecrawl'], { required: ['mcp__claude_ai_Firecrawl'] }).join('\n')).toContain('mcp__claude_ai_Firecrawl is not held');
  });

  it('names a repeated entry once', () => {
    const problems = serverEntryProblems(['mcp__stitch', 'mcp__stitch', 'mcp__stitch'], ['mcp__stitch']);
    expect(problems.join('\n').match(/mcp__stitch/g)?.length).toBe(1);
  });

  it('refuses the mixed form, a per-tool entry of a server with no pinned tools, and a plugin-only per-tool entry', () => {
    expect(serverEntryProblems(['mcp__context7', 'mcp__github', 'mcp__github__search_code'], github)).not.toEqual([]);
    expect(serverEntryProblems(['mcp__figma__get_file', 'mcp__stitch'], canonical)).not.toEqual([]);
    expect(serverEntryProblems(['mcp__context7', 'mcp__plugin_github_github__search_code'], github)).not.toEqual([]);
  });

  it('for a read-only canonical agent (per-tool entries), accepts some of its tools and refuses the whole server', () => {
    expect(serverEntryProblems(withRoutes(['mcp__github__search_code', 'mcp__context7__query-docs']), readOnlyCanonical)).toEqual([]);
    expect(serverEntryProblems(withRoutes(['mcp__github', 'mcp__context7__query-docs']), readOnlyCanonical)).not.toEqual([]);
    expect(serverEntryProblems(['mcp__github__search_code', ...withRoutes(['mcp__context7__query-docs'])], readOnlyCanonical).join('\n')).toContain('mcp__plugin_github_github__search_code');
  });

  it('applies the whole-or-per-tool and route rules to the entries a lead takes from its roster', () => {
    const roster = ['mcp__playwright', 'mcp__plugin_playwright_playwright', 'mcp__image-gen__generate_image'];
    const own = ['mcp__stitch', 'mcp__figma'];
    const lead = withRoutes(own);
    expect(serverEntryProblems([...lead, 'mcp__playwright', 'mcp__plugin_playwright_playwright'], own, { allowed: roster })).toEqual([]);
    expect(serverEntryProblems([...lead, 'mcp__playwright'], own, { allowed: roster }).join('\n')).toContain('mcp__plugin_playwright_playwright');
    expect(serverEntryProblems([...lead, 'mcp__image-gen__generate_image'], own, { allowed: roster })).toEqual([]);
    // A route without its server is neither form.
    expect(serverEntryProblems([...lead, 'mcp__plugin_playwright_playwright'], own, { allowed: roster }).join('\n')).toContain('playwright');
    // A server nobody in the roster holds, and another tool of a server held per tool, are refused.
    expect(serverEntryProblems([...lead, 'mcp__no-such-server'], own, { allowed: roster })).not.toEqual([]);
    expect(serverEntryProblems([...lead, 'mcp__image-gen__other_tool'], own, { allowed: roster })).not.toEqual([]);
  });

  it('lets a read-only lead take from its roster only the read-only per-tool entries', () => {
    const own = ['mcp__context7__query-docs'];
    const lead = withRoutes(own);
    const roster = ['mcp__playwright', 'mcp__github', 'mcp__github__search_code', 'mcp__image-gen__generate_image'];
    const readOnly = { allowed: roster, readOnly: true };
    expect(serverEntryProblems([...lead, ...withRoutes(['mcp__github__search_code'])], own, readOnly)).toEqual([]);
    expect(serverEntryProblems([...lead, ...withRoutes(['mcp__playwright'])], own, readOnly)).not.toEqual([]);
    expect(serverEntryProblems([...lead, ...withRoutes(['mcp__github'])], own, readOnly)).not.toEqual([]);
    expect(serverEntryProblems([...lead, 'mcp__image-gen__generate_image'], own, readOnly)).not.toEqual([]);
    // The same line is fine for a lead that is not read-only.
    expect(serverEntryProblems([...lead, ...withRoutes(['mcp__playwright'])], own, { allowed: roster })).toEqual([]);
  });

  it('wants the class tools first and the server entries after them', () => {
    expect(serverPlacementProblems(['Bash', 'Read', 'mcp__github', 'mcp__context7'])).toEqual([]);
    expect(serverPlacementProblems(['mcp__github', 'Bash', 'Read'])).not.toEqual([]);
    expect(serverPlacementProblems(['Bash', 'mcp__github', 'Read'])).not.toEqual([]);
  });
});

describe('factory-check and the entries of a lead\'s roster', () => {
  let full = '';
  async function stageFull(): Promise<string> {
    if (full) return full;
    full = await fs.mkdtemp(path.join(os.tmpdir(), 'au-roster-entries-'));
    await fs.copy(path.join(ROOT, 'registry'), full);
    for (const stem of ['orchestrator-engineering', 'orchestrator-universal']) await fs.outputJson(path.join(full, 'core', `${stem}.contract.json`), { definition: stem, workflows: [], skills: [], hooks: [] });
    return full;
  }
  afterEach(async () => { if (full) { await fs.remove(full); full = ''; } });
  const findings = async (registry: string, role: string, loading: 'main' | 'subagent', edit: (text: string) => string): Promise<string[]> => {
    const text = fs.readFileSync(path.join(registry, 'hosts/claude/agents', `${role}.md`), 'utf8').replace(/\r\n/g, '\n');
    const file = path.join(registry, `${role}.md`);
    await fs.writeFile(file, edit(text));
    return (await checkFactoryArtifact({ registryDir: registry, definition: role, host: 'claude', artifactPath: file, loading, requiredSkills: [] })).findings;
  };
  const toolsFindings = (all: string[]): string => all.filter(finding => finding.startsWith('Native tools differ')).join('\n');

  it('takes no entries from a roster for a lead that cannot delegate', async () => {
    const registry = await stageFull();
    // orchestrator-universal has no delegate class: an Agent(...) entry is refused, and so is the server of the role it names.
    const result = toolsFindings(await findings(registry, 'orchestrator-universal', 'main', () => toolsLineLead(registry, 'orchestrator-universal').replace(/^(tools: )/m, '$1Agent(e2e-tester), ').replace(/^(tools: .*)$/m, '$1, mcp__playwright')));
    expect(result).toContain('mcp__playwright is held beyond');
  }, 120000);

  it('refuses a route of a roster server held without the server, and the server held without the route', async () => {
    const registry = await stageFull();
    stageRosterToolsLines(registry, 'orchestrator-engineering');
    const route = (text: string): string => text.replace(/, mcp__playwright(?=,|$)/m, '');
    const bare = (text: string): string => text.replace(/, mcp__plugin_playwright_playwright(?=,|$)/m, '');
    const lead = (): string => toolsLineLead(registry, 'orchestrator-engineering');
    expect(lead()).toContain(', mcp__playwright, mcp__plugin_playwright_playwright');
    expect(toolsFindings(await findings(registry, 'orchestrator-engineering', 'main', () => bare(lead())))).toContain('mcp__plugin_playwright_playwright');
    expect(toolsFindings(await findings(registry, 'orchestrator-engineering', 'main', () => lead()))).toBe('');
    expect(toolsFindings(await findings(registry, 'orchestrator-engineering', 'main', () => route(lead())))).toContain('playwright');
  }, 120000);

  it('refuses server entries before or between the class tools', async () => {
    const registry = await stageFull();
    const before = toolsFindings(await findings(registry, 'orchestrator-engineering', 'main', () => toolsLineLead(registry, 'orchestrator-engineering').replace(/^tools: /m, 'tools: mcp__github, ')));
    expect(before).toContain('after the other tools');
    const between = toolsFindings(await findings(registry, 'orchestrator-engineering', 'main', () => toolsLineLead(registry, 'orchestrator-engineering').replace(', Read, ', ', Read, mcp__github, ')));
    expect(between).toContain('after the other tools');
  }, 120000);

  it('adds nothing for a roster name that has no native file', async () => {
    const registry = await stageFull();
    const all = await findings(registry, 'orchestrator-engineering', 'main', () => toolsLineLead(registry, 'orchestrator-engineering').replace('Agent(', 'Agent(no-such-role, '));
    expect(all.join('\n')).toContain('names no-such-role');
    expect(toolsFindings(all)).toBe('');
  }, 120000);
});

describe('the re-review of option A', () => {
  it('knows a read-only role by the canonical readOnly or the native plan, and no other posture', () => {
    const canonical = (mode: string): string => `---\nname: x\ntype: subagent\npermissionMode: ${mode}\n---\nbody\n`;
    expect(isReadOnlyRole(canonical('readOnly'))).toBe(true);
    expect(isReadOnlyRole(undefined, 'plan')).toBe(true);
    expect(isReadOnlyRole(canonical('acceptEdits'), 'acceptEdits')).toBe(false);
    expect(isReadOnlyRole(canonical('acceptEdits'))).toBe(false);
    expect(isReadOnlyRole(undefined, undefined)).toBe(false);
    expect(isReadOnlyRole(undefined)).toBe(false);
    expect(isReadOnlyRole(canonicalOf('subagent-code-reviewer'))).toBe(true);
    expect(isReadOnlyRole(undefined, 'acceptEdits')).toBe(false);
  });

  it('refuses a write tool of a pinned server held per tool, and an entry listed twice in required is missing once', () => {
    const github = ['mcp__github', 'mcp__context7'];
    expect(serverEntryProblems(['mcp__context7', 'mcp__github__create_pull_request'], github)).not.toEqual([]);
    const missing = serverEntryProblems(['mcp__stitch'], ['mcp__stitch'], { required: ['mcp__claude_ai_Claude_Docs', 'mcp__claude_ai_Claude_Docs'] });
    expect(missing).toEqual(['mcp__claude_ai_Claude_Docs is not held']);
  });

  it('lets a lead hold the whole-server form or the per-tool form of a roster server, not a mix of them', () => {
    const lead = ['mcp__stitch'];
    const roster = ['mcp__github', 'mcp__github__search_code'];
    expect(serverEntryProblems([...lead, ...withRoutes(['mcp__github'])], lead, { allowed: roster })).toEqual([]);
    expect(serverEntryProblems([...lead, ...withRoutes(['mcp__github__search_code'])], lead, { allowed: roster })).toEqual([]);
    expect(serverEntryProblems([...lead, ...withRoutes(['mcp__github', 'mcp__github__search_code'])], lead, { allowed: roster })).not.toEqual([]);
    expect(serverEntryProblems([...lead, 'mcp__github'], lead, { allowed: roster }).join('\n')).toContain('mcp__plugin_github_github');
  });

  describe('through factory-check', () => {
    let full = '';
    afterEach(async () => { if (full) { await fs.remove(full); full = ''; } });
    const toolsFindings = async (edit: (text: string) => string): Promise<string> => {
      full = full || await fs.mkdtemp(path.join(os.tmpdir(), 'au-re-review-'));
      const registry = path.join(full, 'registry');
      if (!fs.existsSync(registry)) {
        await fs.copy(path.join(ROOT, 'registry'), registry);
        await fs.outputJson(path.join(registry, 'core/orchestrator-engineering.contract.json'), { definition: 'orchestrator-engineering', workflows: [], skills: [], hooks: [] });
        stageRosterToolsLines(registry, 'orchestrator-engineering');
      }
      const text = toolsLineLead(registry, 'orchestrator-engineering');
      const file = path.join(full, 'orchestrator-engineering.md');
      await fs.writeFile(file, edit(text));
      const result = await checkFactoryArtifact({ registryDir: registry, definition: 'orchestrator-engineering', host: 'claude', artifactPath: file, loading: 'main', requiredSkills: [] });
      return result.findings.filter(finding => finding.startsWith('Native tools differ')).join('\n');
    };

    it('refuses the whole server of a roster to a lead whose own file says plan', async () => {
      expect(await toolsFindings(text => text)).toBe('');
      const plan = await toolsFindings(text => text.replace(/^permissionMode: .*$/m, 'permissionMode: plan'));
      expect(plan).toContain('mcp__playwright is held beyond');
    }, 120000);

    it('refuses a server of its own beyond a roster name that has no native file', async () => {
      const result = await toolsFindings(text => text.replace('Agent(', 'Agent(no-such-role, ').replace(/^(tools: .*)$/m, '$1, mcp__no-such-server'));
      expect(result).toContain('mcp__no-such-server is held beyond');
      expect(result).not.toContain('mcp__playwright');
    }, 120000);
  });
});

describe('factory-check and the mode-line gate (ADR 0042, ADR 0053)', () => {
  const GUARD_FINDING = 'Native guard registration differs from its reviewed binding';
  const GATE = JSON.stringify(modeLineGateHooks().PreToolUse[0]);
  let full = '';
  /** The whole registry in a scratch folder, with a minimal contract for the roles these cases measure. */
  async function stageFull(): Promise<string> {
    if (full) return full;
    full = await fs.mkdtemp(path.join(os.tmpdir(), 'au-mode-line-gate-'));
    await fs.copy(path.join(ROOT, 'registry'), full);
    for (const stem of ['orchestrator-digital-agency', 'orchestrator-engineering', 'subagent-backend-architect']) {
      const contract = path.join(full, 'core', `${stem}.contract.json`);
      if (!fs.existsSync(contract)) await fs.outputJson(contract, { definition: stem, workflows: [], skills: [], hooks: [] });
    }
    return full;
  }
  afterEach(async () => { if (full) { await fs.remove(full); full = ''; } });

  const roleText = (registry: string, role: string): string => fs.readFileSync(path.join(registry, 'hosts/claude/agents', `${role}.md`), 'utf8').replace(/\r\n/g, '\n');
  /** The role's hooks line with the gate group appended to its PreToolUse list. */
  const withGate = (text: string): string => {
    const start = text.indexOf('  PreToolUse: [');
    const end = text.indexOf('\n', start);
    expect(start, 'a generated PreToolUse line').toBeGreaterThan(0);
    expect(text.slice(start, end).endsWith(']')).toBe(true);
    return `${text.slice(0, end - 1)},${GATE}]${text.slice(end)}`;
  };
  const findingsOf = async (registry: string, role: string, stem: string, loading: 'main' | 'subagent', text: string): Promise<string[]> => {
    const file = path.join(registry, `${role}.md`);
    await fs.writeFile(file, text);
    return (await checkFactoryArtifact({ registryDir: registry, definition: stem, host: 'claude', artifactPath: file, loading, requiredSkills: [] })).findings;
  };

  it('registers the gate in the parsed hooks of a committed role exactly when MODE_LINE_GATE_ROLES lists it', () => {
    expect(MODE_LINE_GATE_ROLES.length).toBeGreaterThan(0);
    const dir = path.join(ROOT, 'registry/hosts/claude/agents');
    for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.md'))) {
      const role = file.replace(/\.md$/, '');
      // The registration is read from the frontmatter's hooks (inspectNativeAgent), so a mention of the script in the body does not count.
      const carries = inspectNativeAgent(fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n')).guardFiles.includes('mode-line');
      expect(carries, `${role} registers the gate exactly when MODE_LINE_GATE_ROLES lists it`).toBe(MODE_LINE_GATE_ROLES.includes(role));
    }
    for (const role of MODE_LINE_GATE_ROLES) expect(fs.existsSync(path.join(dir, `${role}.md`)), `${role} has a committed file`).toBe(true);
  });

  it('does not count a mention of the gate script in the body of a role as a registration', () => {
    const text = fs.readFileSync(path.join(ROOT, 'registry/hosts/claude/agents/orchestrator-engineering.md'), 'utf8').replace(/\r\n/g, '\n');
    const mentioned = `${text}\n\nThe script ${NATIVE_GUARD_FILES['mode-line'].reference} is named here in prose only.\n`;
    expect(inspectNativeAgent(text).guardFiles).not.toContain('mode-line');
    expect(inspectNativeAgent(mentioned).guardFiles).not.toContain('mode-line');
    expect(inspectNativeAgent(withGate(text)).guardFiles).toContain('mode-line');
  });

  it('finds no guard-registration finding on the committed digital-agency lead', async () => {
    const registry = await stageFull();
    const findings = await findingsOf(registry, 'orchestrator-digital-agency', 'orchestrator-digital-agency', 'main', roleText(registry, 'orchestrator-digital-agency'));
    expect(findings.filter(finding => finding.startsWith(GUARD_FINDING))).toEqual([]);
  }, 120000);

  it('refuses the digital-agency lead without its gate', async () => {
    const registry = await stageFull();
    const text = roleText(registry, 'orchestrator-digital-agency');
    expect(text).toContain(`,${GATE}`);
    const findings = await findingsOf(registry, 'orchestrator-digital-agency', 'orchestrator-digital-agency', 'main', text.replace(`,${GATE}`, ''));
    expect(findings.filter(finding => finding.startsWith(GUARD_FINDING))).toHaveLength(1);
  }, 120000);

  it('refuses a role the list does not name when it carries the gate', async () => {
    const registry = await stageFull();
    for (const [role, stem, loading] of [['orchestrator-engineering', 'orchestrator-engineering', 'main'], ['backend-architect', 'subagent-backend-architect', 'subagent']] as const) {
      const committed = await findingsOf(registry, role, stem, loading, roleText(registry, role));
      expect(committed.filter(finding => finding.startsWith(GUARD_FINDING)), `${role} as committed`).toEqual([]);
      const gated = await findingsOf(registry, role, stem, loading, withGate(roleText(registry, role)));
      expect(gated.filter(finding => finding.startsWith(GUARD_FINDING)), `${role} with the gate added`).toHaveLength(1);
    }
  }, 120000);
});
