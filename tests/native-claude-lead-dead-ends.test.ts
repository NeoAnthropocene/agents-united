import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FLOOR_END, FLOOR_START } from '../src/core/native-floor.js';
import { inspectNativeAgent } from '../src/core/native-guard.js';
import type { BundleDefinition } from '../src/core/types.js';
import { bundles } from './helpers/native-coordinator.js';
import { NATIVE_AGENTS_DIR, nativeText } from './helpers/native-roles.js';
import { ROUTE_RULE } from '../src/core/native-start-block.js';

const catalog: Record<string, BundleDefinition> = bundles();
const entries = Object.values(catalog);
const skills = new Set(fs.readdirSync('registry/skills').filter(name => fs.existsSync(`registry/skills/${name}/SKILL.md`)));
const roles = fs.readdirSync(NATIVE_AGENTS_DIR).filter(file => file.endsWith('.md')).map(file => file.slice(0, -3));
const leads = roles.filter(role => role.startsWith('orchestrator-'));
const tools = new Map(roles.map(role => [role, inspectNativeAgent(nativeText(role)).tools]));

function workers(lead: string): string[] {
  const agent = tools.get(lead)?.find(tool => tool.startsWith('Agent('));
  return agent ? agent.slice('Agent('.length, -1).split(',').map(role => role.trim()) : [];
}

function ships(bundle: BundleDefinition, role: string): boolean {
  return !!bundle.agents?.some(file => (bundle.nativeRoles?.[file] ?? file.replace(/^subagent-/, '').replace(/\.md$/, '')) === role);
}

function authored(text: string): string {
  return text.replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/<!-- agents-universe:([\w-]+):start[\s\S]*?<!-- agents-universe:\1:end -->/g, '');
}

describe.each(leads)('%s', lead => {
  const text = nativeText(lead);
  const roster = workers(lead);

  it('starts a real Bundle and names its own Bundle on the main-agent line', () => {
    for (const line of text.split('\n')) {
      const main = line.includes('Start it as the main agent');
      if (main && line.includes('agents start')) expect(line).toMatch(/agents start [a-z][\w-]*/);
      for (const [, name] of line.matchAll(/\bagents start[ \t]+([^\s`),.]+)/g)) {
        // Universal shows templates as well as concrete start commands in its Atlas.
        if (!main && lead === 'orchestrator-universal' && /^<(?:essentials-)?bundle>$/.test(name)) continue;
        expect(Object.hasOwn(catalog, name), line).toBe(true);
        if (main) expect(catalog[name].orchestrator, line).toBe(`${lead}.md`);
      }
    }
  });

  it('hands a role outside its list to a Bundle that ships it and a lead that can start it', () => {
    for (const line of authored(text).split('\n')) {
      for (const [, role] of line.matchAll(/`([\w-]+)`/g)) {
        if (!roles.includes(role) || leads.includes(role) || roster.includes(role)) continue;
        const installs = [...line.matchAll(/agents add ([\w-]+)/g)].map(match => match[1]);
        const callers = [...line.matchAll(/\borchestrator-[\w-]+/g)].map(match => match[0]);
        expect(installs.length + callers.length, line).toBeGreaterThan(0);
        const reachable = entries.some(bundle => {
          const caller = bundle.orchestrator?.replace(/\.md$/, '');
          return caller && caller !== lead && workers(caller).includes(role) && ships(bundle, role)
            && (!installs.length || installs.includes(bundle.name)) && (!callers.length || callers.includes(caller));
        });
        expect(reachable, line).toBe(true);
      }
    }
  });

  it('ships floor Skills itself and directs other Skill loads to an available source', () => {
    // The factory has a native-only coordinator. The full collection and mock fixture are not lead defaults.
    const own = entries.filter(bundle => {
      if (bundle.parentBundle || bundle.name === 'full') return false;
      if (!bundle.orchestrator) return `orchestrator-${bundle.name}` === lead;
      return bundle.status !== 'under-construction' && bundle.orchestrator === `${lead}.md`;
    });
    expect(own.length).toBeGreaterThan(0);
    const floor = text.split(FLOOR_START)[1]!.split(FLOOR_END)[0]!;
    for (const bundle of own) {
      for (const name of new Set(floor.match(/[\w-]+/g))) {
        if (skills.has(name)) expect(bundle.skills, name).toContain(name);
      }
      const available = new Set(entries.filter(b => b === bundle || b.parentBundle === bundle.name).flatMap(b => b.skills ?? []));
      // The route step is conditional ("when a Skill asks it already"): it names a Skill without telling the lead to load it.
      for (const line of text.replace(floor, '').replace(ROUTE_RULE, '').split('\n')) {
        // Slash commands, backticked names, plain load instructions and Skill tool arguments.
        const loads = /(?:`\/?|\/|\b(?:load|use|run|skill:?) ["`]?)([a-z][\w-]*)\b|\b([\w-]+) skill\b/gi;
        for (const [, command, plain] of line.matchAll(loads)) {
          const name = command ?? plain;
          if (!skills.has(name) || available.has(name) || /\bwhen installed\b/i.test(line)) continue;
          const providers = entries.filter(b => b.skills?.includes(name));
          const words = new Set(line.match(/[\w-]+/g));
          expect(providers.some(b => words.has(b.name)), `${name} in ${line}`).toBe(true);
        }
      }
    }
  });

  it('acknowledges workers that can call hosted media servers', () => {
    const media = /^mcp__(?:higgsfield|klingai|elevenlabs|fish-audio)(?:__|$)/;
    if (roster.some(role => tools.get(role)?.some(tool => media.test(tool)))) {
      expect(text).not.toMatch(/no role of this department calls them/i);
    }
  });
});

it.each(roles)('%s receives work only from leads that can start it', role => {
  for (const [, source] of nativeText(role).matchAll(/\b(?:receiv(?:e|es|ing)\b[^.\n]*?\bfrom|your lead is)\b([^.\n]*)/gi)) {
    for (const lead of source.match(/orchestrator-[\w-]+/g) ?? []) {
      expect(workers(lead), lead).toContain(role);
    }
  }
});

it.each([
  ['Market sizing', 'market-intelligence-analyst'],
  ['unit economics', 'financial-analyst'],
  ['pricing', 'financial-analyst'],
])('research recommends a Bundle with the analyst for %s', (job, role) => {
  const row = nativeText('orchestrator-research').split('\n').find(line => line.startsWith('|') && line.includes(job));
  const bundle = /agents add ([\w-]+)/.exec(row ?? '')?.[1];
  expect(entries.filter(b => ships(b, role)).map(b => b.name)).toContain(bundle);
  expect(row).toContain(`| \`${bundle}\` |`);
});

it('security describes the repair roles missing from its own domain', () => {
  const security = entries.filter(b => b.domain === catalog['security-operations'].domain);
  for (const role of ['backend-architect', 'frontend-architect']) {
    expect(security.filter(b => ships(b, role))).toEqual([]);
  }
  expect(nativeText('orchestrator-security')).toMatch(/starts `backend-architect`, which no security Bundle installs/);
});

it('business distinguishes executive review, technical review, work effort and market sizing', () => {
  const rows = authored(nativeText('orchestrator-business')).split('\n').filter(line => line.startsWith('|'));
  const row = (name: string): string => rows.find(line => line.includes(name)) ?? '';
  expect(row('/workflow-business-panel')).toMatch(/executive panel/i);
  expect(row('/workflow-business-panel')).not.toContain('/workflow-spec-panel');
  expect(row('/workflow-spec-panel')).toMatch(/technical specification/i);
  expect(row('/workflow-estimate')).toMatch(/effort/i);
  expect(row('/workflow-estimate')).not.toMatch(/sizing/i);
  expect(row('Market sizing')).toContain('`market-intelligence-analyst`');
});
