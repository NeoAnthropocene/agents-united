import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { inspectNativeAgent } from '../src/core/native-guard.js';
import { nativeText, NATIVE_ROLES } from './helpers/native-roles.js';

/**
 * ADR 0112: a worker that a saved workflow starts does not pass the lead's team guard, so a start without a type would give a general worker
 * that sees every connected server. Each start in a workflow that a lead can run therefore names a type, and each type a workflow can name
 * is in the team of a lead whose Bundle ships it. The runs in `native-workflow-*.test.ts` check the types that come out.
 */
const DIR = 'registry/hosts/claude/workflows';
const bundles = Object.values((JSON.parse(fs.readFileSync('registry/bundles.json', 'utf8')) as { bundles: Record<string, unknown> }).bundles).map(bundle => JSON.stringify(bundle));
const leadsOf = (workflow: string): string[] => NATIVE_ROLES.filter(entry => entry.coordinator).map(entry => entry.role)
  .filter(role => inspectNativeAgent(nativeText(role)).tools.includes('Workflow') && bundles.some(bundle => bundle.includes(`"${workflow}"`) && bundle.includes(`"${role}.md"`)));

/** The calls that start a worker: `agent(...)` and the `spawn(...)` around it, each with its whole argument list. */
const startsIn = (source: string): string[] => [...source.matchAll(/(?<!function )\b(?:agent|spawn)\(/g)].map(match => {
  let end = match.index + match[0].length;
  for (let depth = 1; depth > 0 && end < source.length; end++) depth += source[end] === '(' ? 1 : source[end] === ')' ? -1 : 0;
  return source.slice(match.index, end);
}).filter(call => call !== 'agent(prompt, options)');

const workflows = fs.readdirSync(DIR).filter(file => file.endsWith('.js')).map(file => file.slice(0, -3));

describe('every worker that a workflow of a lead starts has a type', () => {
  it('covers the three workflows of the engineering lead and the one of the security lead', () => {
    expect(workflows.filter(name => leadsOf(name).includes('orchestrator-engineering')).sort()).toEqual(['workflow-implement', 'workflow-review', 'workflow-test']);
    expect(leadsOf('workflow-test')).toContain('orchestrator-security');
    // The maintainer starts this one from a plain session; its lead holds no Workflow tool.
    expect(leadsOf('workflow-follow-pins')).toEqual([]);
  });

  it.each(workflows.filter(name => leadsOf(name).length > 0))('%s names a type in each start', name => {
    const starts = startsIn(fs.readFileSync(path.join(DIR, `${name}.js`), 'utf8'));
    expect(starts.length).toBeGreaterThan(1);
    expect(starts.filter(call => !/\bagentType\b/.test(call)).map(call => call.slice(0, 80))).toEqual([]);
  });
});
