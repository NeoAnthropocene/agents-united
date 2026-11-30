import fs from 'node:fs';
import path from 'node:path';
import yaml from 'yaml';
import { describe, expect, it } from 'vitest';

// Plan 053 CAT-2 & ADR 0086 decision 2: every declared Bundle carries `external-skill-catalog`.
// Dormancy check: inspects declarations and role/contract files only; model behaviour (staying
// dormant until a job asks for an outside Skill) is unverified until a pilot.
const registry = path.resolve('registry');
const catalogSkill = 'external-skill-catalog';

interface Bundle {
  skills?: string[];
}

const bundles = (JSON.parse(fs.readFileSync(path.join(registry, 'bundles.json'), 'utf8')) as {
  bundles: Record<string, Bundle>;
}).bundles;

function read(relative: string): string {
  return fs.readFileSync(path.join(registry, relative), 'utf8').replace(/\r\n/g, '\n');
}

function frontmatter(text: string): Record<string, unknown> {
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  return match ? ((yaml.parse(match[1]) ?? {}) as Record<string, unknown>) : {};
}

function filesBelow(relative: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(path.join(registry, relative), { withFileTypes: true })) {
    const child = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) out.push(...filesBelow(child));
    else if (/\.(md|ya?ml|json)$/.test(entry.name)) out.push(child);
  }
  return out;
}

const canonicalAgentFiles = filesBelow('agents');
// Host agents, Host rules and Host coordinator Skills are lead surfaces too (as in the Plan 050 test).
const hostAgentFiles = filesBelow('hosts').filter(file =>
  /^hosts\/[^/]+\/(?:agents|rules)\//.test(file) || /^hosts\/[^/]+\/skills\/orchestrator-[^/]+\/SKILL\.md$/.test(file));
const coreFiles = filesBelow('core');
const dormantSurfaceFiles = [...canonicalAgentFiles, ...hostAgentFiles, ...coreFiles].sort();

describe('Plan 053 CAT-2 — every declared Bundle carries the dormant external-skill-catalog', () => {
  it.each(Object.entries(bundles))('%s declares external-skill-catalog exactly once, including standalone addons', (_name, bundle) => {
    // Check the actual declaration: parent resolution must not hide a missing addon owner.
    expect((bundle.skills ?? []).filter(item => item === catalogSkill)).toHaveLength(1);
  });

  it('external-skill-catalog exists as an installable registry asset', () => {
    expect(fs.existsSync(path.join(registry, 'skills', catalogSkill, 'SKILL.md'))).toBe(true);
  });

  it('scans canonical agents, host agents and core contracts for dormancy', () => {
    expect(canonicalAgentFiles.length).toBeGreaterThan(0);
    // Each Host surface on its own, so a filter regression cannot hide one kind behind another.
    expect(hostAgentFiles.filter(file => /^hosts\/[^/]+\/agents\//.test(file)).length).toBeGreaterThan(0);
    expect(hostAgentFiles.filter(file => /^hosts\/[^/]+\/rules\//.test(file)).length).toBeGreaterThan(0);
    expect(hostAgentFiles.filter(file => /\/skills\/orchestrator-[^/]+\/SKILL\.md$/.test(file)).length).toBeGreaterThan(0);
    expect(coreFiles.length).toBeGreaterThan(0);
  });

  it('no agent under registry/agents/, registry/hosts/*/agents/ or registry/core/ declares or names external-skill-catalog', () => {
    for (const file of dormantSurfaceFiles) {
      const text = read(file);
      const declared = frontmatter(text).skills;
      const skills = Array.isArray(declared) ? declared.map(String) : typeof declared === 'string' ? [declared] : [];
      expect(skills, `${file} declares ${catalogSkill} in frontmatter`).not.toContain(catalogSkill);
      expect(text, `${file} names ${catalogSkill}`).not.toContain(catalogSkill);
    }
  });
});
