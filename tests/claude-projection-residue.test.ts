import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ClaudeProjector } from '../src/core/claude-projector.js';
import { CANONICAL_RULE } from './helpers/consult-rule.js';

/**
 * Plan 019 / Step 1 — RED suite for the projection-residue purge (owner-approved 2026-09-25).
 *
 * (a) rendering every agent through ClaudeProjector leaves no forbidden residue pattern
 *     (/Nested Subagent Delegation/, /language_server/, /Host Routing/, /Cline & CLI/);
 * (b) every orchestrator carries EXACTLY ONE delegation-policy section
 *     (ADR 0014 Subagent-First XOR ADR 0015 Planner-Orchestrator — the one-policy rule that
 *     keeps Tier semantics unambiguous);
 * (c) every Tier-1 orchestrator carries the Planning Consultation Phase (Step 3);
 * (d) canonical-level: zero agent files contain both `ADR 0014` and `ADR 0015`;
 * (e) Finding F1 (Plan 019 Step 5 manual check, 2026-09-25): every Tier-1 orchestrator's
 *     Planning Consultation Phase carries the consult gate word for word (MUST consult ≥1
 *     relevant specialist before the delegation map; only the user's waiver or, for the seven
 *     department leads, the short path skips it, ADR 0015 amendment of 2026-12-22),
 *     host-neutral (no tool names — Plan 018), and the gate survives Claude rendering;
 * (f) the Tier-2 coordinator mirrors the gate in its Phase 0/0.5 alignment protocol.
 *
 * RED until Steps 2–3 land the purge and the phase; GREEN is the plan's done-criteria 2/3.
 */
const REGISTRY = path.resolve(process.cwd(), 'registry');
const AGENTS_DIR = path.join(REGISTRY, 'agents');

const FORBIDDEN_RESIDUE: readonly RegExp[] = [
  /Nested Subagent Delegation/,
  /language_server/,
  /Host Routing/,
  /Cline & CLI/,
];

function agentFiles(): string[] {
  return fs.readdirSync(AGENTS_DIR).filter(f => f.endsWith('.md')).sort();
}

function orchestratorFiles(): string[] {
  return agentFiles().filter(f => f.startsWith('orchestrator-'));
}

/** Tier-1 = orchestrators of `tier: domain` bundles (bundles.json). */
function tier1Orchestrators(): string[] {
  const manifest = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'bundles.json'), 'utf8')) as {
    bundles: Record<string, { tier?: string; orchestrator?: string }>;
  };
  const names = new Set<string>();
  for (const def of Object.values(manifest.bundles)) {
    if (def.tier === 'domain' && def.orchestrator) names.add(def.orchestrator);
  }
  return [...names].sort();
}

/** Finding F1 — the consult gate, word for word. The seven department leads have the short path; the universal lead has none and keeps the older gate. */
const UNIVERSAL_RULE =
  'MUST consult at least one relevant specialist during planning before emitting the delegation map, unless the user explicitly waives it';
const holdsGate = (file: string, line: string): boolean => (file === 'orchestrator-universal.md' ? line.includes(UNIVERSAL_RULE) : line.trim() === CANONICAL_RULE);
/** Words that open a way past the gate. In the seven department leads only the rule itself may use them. */
const WAY_PAST = /\bskip|\bwaive|small (?:job|task|change)|short path|\bunless\b|\bexcept\b|\btrivial\b|without consult/i;
/** What is wrong with the gate of one lead. Empty when it stands in its phase, names no host, and leaves exactly the agreed ways past it. */
function gateProblems(file: string, body: string): string[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const gate = lines.find(line => holdsGate(file, line));
  if (!gate) return [`${file}: missing the consult gate`];
  const found: string[] = [];
  if (HOST_NOUNS.test(gate)) found.push(`${file}: consult gate names a host/tool (${gate.match(HOST_NOUNS)?.[0]})`);
  const phase = (lines.join('\n').split(/^## /m).find(section => section.includes('Planning Consultation Phase')) ?? '').split('\n');
  if (!phase.includes(gate)) found.push(`${file}: consult gate lives outside the Planning Consultation Phase`);
  if (phase.some(line => /when the brief is ambiguous[^\n]*MUST consult/.test(line))) found.push(`${file}: consult gate is conditional`);
  if (file !== 'orchestrator-universal.md') {
    for (const line of phase) if (line !== gate && WAY_PAST.test(line)) found.push(`${file}: another way past the consult gate: ${line.slice(0, 120)}`);
  }
  return found;
}
/** Tool / host nouns that must not appear in the gate line (Plan 018 host neutrality). */
const HOST_NOUNS = /\bAgent\(|\bTask\(|SendMessage|TaskCreate|subagent_\w+|ask_question|ask_followup_question|\bCline\b|\bClaude\b|Antigravity/;

function renderAgent(file: string): string {
  const raw = fs.readFileSync(path.join(AGENTS_DIR, file), 'utf8');
  const nativeName = file.replace(/^subagent-/, '');
  return ClaudeProjector.renderRole(raw, `agents/${nativeName}`).content;
}

describe('Projection residue purge (Plan 019 done-criteria 2)', () => {
  it('(a) no rendered .claude artifact survives with a forbidden residue pattern', () => {
    const violations: string[] = [];
    for (const file of agentFiles()) {
      const rendered = renderAgent(file);
      for (const pattern of FORBIDDEN_RESIDUE) {
        if (pattern.test(rendered)) violations.push(`${file}: /${pattern.source}/ survives rendering`);
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('(b) every orchestrator carries exactly one delegation-policy section', () => {
    const violations: string[] = [];
    for (const file of orchestratorFiles()) {
      const body = fs.readFileSync(path.join(AGENTS_DIR, file), 'utf8');
      const policies = body.match(/^## .*(?:Delegation Policy|Planner-Orchestrator Policy).*$/gm) ?? [];
      if (policies.length !== 1) {
        violations.push(`${file}: ${policies.length} delegation-policy sections (${policies.join(' | ')})`);
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('(c) every Tier-1 orchestrator carries the Planning Consultation Phase', () => {
    const violations: string[] = [];
    for (const file of tier1Orchestrators()) {
      const body = fs.readFileSync(path.join(AGENTS_DIR, file), 'utf8');
      if (!/^## .*Planning Consultation.*$/m.test(body)) {
        violations.push(`${file}: missing the Planning Consultation Phase`);
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('(d) canonical: zero agent files contain both ADR 0014 and ADR 0015', () => {
    const violations: string[] = [];
    for (const file of agentFiles()) {
      const body = fs.readFileSync(path.join(AGENTS_DIR, file), 'utf8');
      if (body.includes('ADR 0014') && body.includes('ADR 0015')) {
        violations.push(`${file}: carries both ADR 0014 and ADR 0015 (contradictory dual policy)`);
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('(e) Finding F1: every Tier-1 orchestrator carries the host-neutral consult gate, word for word', () => {
    const violations = tier1Orchestrators().flatMap(file => [
      ...gateProblems(file, fs.readFileSync(path.join(AGENTS_DIR, file), 'utf8')),
      ...(renderAgent(file).split(/\r?\n/).some(line => holdsGate(file, line)) ? [] : [`${file}: consult gate lost in Claude rendering`]),
    ]);
    expect(violations, violations.join('\n')).toEqual([]);
  });

  it('(e) the gate says MUST, and has exactly two ways past it: the user\'s own words and the short path with both conditions', () => {
    expect(CANONICAL_RULE).toContain('you MUST consult at least one relevant specialist during planning before emitting the delegation map.');
    expect(CANONICAL_RULE).toContain('Only two things skip it: the user waives it in their own words, or the **short path** applies, for a job with one result that one specialist can make alone, with no choice left open that another specialist would have to judge.');
    expect(CANONICAL_RULE).toContain("The short path skips the consultation and the wait for a yes to the map, because the user's own request is the yes, and nothing else;");
    expect(CANONICAL_RULE).not.toMatch(/\bunless\b|\bexcept\b|small (?:job|task|change)|\btrivial\b/i);
  });

  it.each([
    ['a third way in the rule', (body: string) => body.replace('Only two things skip it:', 'Only three things skip it: the brief is clear,')],
    ['a loose short path', (body: string) => body.replace(/for a job with one result that one specialist can make alone, with no choice left open that another specialist would have to judge/, 'for small jobs')],
    ['one condition dropped', (body: string) => body.replace(', with no choice left open that another specialist would have to judge', '')],
    ['words added after the rule', (body: string) => body.replace(CANONICAL_RULE, `${CANONICAL_RULE} You may also skip it when time is short.`)],
    ['a way past it on the next line', (body: string) => body.replace(CANONICAL_RULE, `${CANONICAL_RULE}\n3. For small jobs no consultation is needed.`)],
    ['MUST turned into may', (body: string) => body.replace('you MUST consult', 'you may consult')],
  ])('(e) fails on %s', (_name, change) => {
    const body = fs.readFileSync(path.join(AGENTS_DIR, 'orchestrator-business.md'), 'utf8').replace(/\r\n/g, '\n');
    const changed = change(body);
    expect(changed).not.toBe(body);
    expect(gateProblems('orchestrator-business.md', body)).toEqual([]);
    expect(gateProblems('orchestrator-business.md', changed)).not.toEqual([]);
  });

  it('(f) Finding F1: the Tier-2 coordinator mirrors the consult gate in Phase 0/0.5', () => {
    const body = fs.readFileSync(path.join(AGENTS_DIR, 'orchestrator-digital-agency.md'), 'utf8');
    const phase05 = body.split(/^### /m).find(section => section.startsWith('Phase 0.5')) ?? '';
    expect(phase05).toMatch(/MUST consult at least one relevant specialist before emitting the Delegation Map, unless the user explicitly waives it/);
  });

  it('(g) Plan 024 S1: no orchestrator contradicts the consult gate (no planning-spawn ban, no solo-composed map)', () => {
    const violations: string[] = [];
    for (const file of orchestratorFiles()) {
      const body = fs.readFileSync(path.join(AGENTS_DIR, file), 'utf8');
      if (/not spawn specialists during planning/i.test(body)) violations.push(`${file}: bans specialist consults during planning`);
      if (/solo-composed/i.test(body)) violations.push(`${file}: delegation map is still "solo-composed"`);
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });
});
