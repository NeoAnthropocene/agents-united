import fs from 'node:fs';
import path from 'node:path';
import { withRoutes } from '../../src/core/claude-mcp-routes.js';
import { inspectNativeAgent } from '../../src/core/native-guard.js';
import { expectedWorkerHooks } from '../../src/core/handback-check.js';
import { rosterServerEntries } from '../../src/core/factory-check.js';
import { canonicalServerTools } from '../../src/core/native-repository-rules.js';
import { delegateNamesOf } from '../../src/core/page-types.js';
import { renderHooks } from '../../src/core/native-floor.js';

/**
 * A committed specialist in the `tools`-line form, which no committed role has (ADR 0155): the class tools, then its canonical agent's
 * servers by every route. factory-check still accepts a candidate in this form.
 */
export function toolsLineSpecialist(registry: string, role: string): string {
  const source = fs.readFileSync(path.join(registry, 'hosts/claude/agents', `${role}.md`), 'utf8').replace(/\r\n/g, '\n');
  const facts = inspectNativeAgent(source);
  if (facts.meta.tools !== undefined) return source;
  const canonical = [role, `subagent-${role}`].map(stem => path.join(registry, 'agents', `${stem}.md`)).find(file => fs.existsSync(file));
  const own = canonical ? canonicalServerTools(fs.readFileSync(canonical, 'utf8')) : [];
  return source.replace(/^disallowedTools: .*$/m, () => `tools: ${[...facts.tools, ...withRoutes(own)].join(', ')}`);
}

/** Rewrites the roster of a lead in a STAGED registry to the `tools`-line form, so that a lead's candidate has roster entries to hold. */
export function stageRosterToolsLines(registry: string, lead: string): void {
  if (path.resolve(registry) === path.resolve('registry')) throw new Error('stageRosterToolsLines writes: give it a staged copy');
  const facts = inspectNativeAgent(fs.readFileSync(path.join(registry, 'hosts/claude/agents', `${lead}.md`), 'utf8'));
  for (const name of delegateNamesOf(facts.tools)) {
    const file = path.join(registry, 'hosts/claude/agents', `${name}.md`);
    if (fs.existsSync(file)) fs.writeFileSync(file, toolsLineSpecialist(registry, name));
  }
}

/**
 * A committed lead rewritten in the `tools`-line form. No committed lead has it (ADR 0112), but factory-check still accepts a candidate
 * that does, so its rules for a lead's server entries are tested on this form: the lead's own canonical servers and those of its roster,
 * each with its routes, after the class tools, and no team guard.
 */
export function toolsLineLead(registry: string, role: string): string {
  const source = fs.readFileSync(path.join(registry, 'hosts/claude/agents', `${role}.md`), 'utf8').replace(/\r\n/g, '\n');
  const facts = inspectNativeAgent(source);
  if (!facts.seesAllServers) throw new Error(`${role} already has a tools line`);
  const canonical = path.join(registry, 'agents', `${role}.md`);
  const own = fs.existsSync(canonical) ? canonicalServerTools(fs.readFileSync(canonical, 'utf8')) : [];
  const delegates = facts.tools.some(tool => tool.startsWith('Agent('));
  const roster = delegates ? rosterServerEntries(registry, delegateNamesOf(facts.tools)) : [];
  // Every server under all its names (ADR 0138), before the next step, so that a route's per-tool entry is compared with the same route's whole server.
  const all = withRoutes([...own, ...roster]);
  // A server is held whole or per tool, never both.
  const servers = all.filter(entry => !all.some(whole => entry.startsWith(`${whole}__`)));
  const line = `tools: ${[...facts.tools, ...servers].join(', ')}`;
  const hooks = renderHooks(expectedWorkerHooks(role, facts.guard as Exclude<typeof facts.guard, 'none'>));
  return source
    .replace(/^disallowedTools: .*$/m, () => line)
    .replace(/(# agents-universe:hooks:start[^\n]*\n)[\s\S]*?(\n  # agents-universe:hooks:end)/, (_all, start: string, end: string) => `${start}${hooks}${end}`);
}
