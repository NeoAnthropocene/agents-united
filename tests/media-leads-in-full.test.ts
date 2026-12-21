import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BundlesManifest } from '../src/core/types.js';
import { splitTools } from '../src/core/native-guard.js';
import { domainTypes } from '../src/core/native-roster.js';
import { nativeText } from './helpers/native-roles.js';

/** ADR 0109: a lead in `full` can order music, voice, effects and video from the sound and motion designers. */
const manifest = JSON.parse(fs.readFileSync('registry/bundles.json', 'utf8')) as BundlesManifest;
const ROLES: Record<string, string> = {
  'subagent-motion-designer.md': 'agency-motion-designer',
  'subagent-sound-designer.md': 'agency-sound-designer',
};
const WORDING =
  'Order music, voice and effects from the sound designer and video from the motion designer when they are installed (`agency-sound-designer` and `agency-motion-designer` on Claude).';
const POINTER = 'which Bundle has it: `marketing-media-production` or `digital-agency` has motion and sound.';

describe('the media designers in the marketing domain (ADR 0109)', () => {
  const bundle = manifest.bundles['marketing-media-production'];

  it('has a small marketing add-on that holds exactly the two designers under their agency role names', () => {
    expect(bundle).toBeDefined();
    expect([bundle.tier, bundle.domain, bundle.orchestrator, bundle.parentBundle]).toEqual(['domain', 'marketing', 'orchestrator-marketing.md', 'growth-marketing']);
    expect(bundle.agents).toEqual(Object.keys(ROLES));
    expect(bundle.nativeRoles).toEqual(ROLES);
    expect(bundle.skills).toEqual(expect.arrayContaining(['workflow-creative-production', 'audiovisual-review', 'sound-design-direction', 'motion-design-direction']));
  });

  it('carries every Skill that the two designers name, in the Bundle or its parent, so no route ends at a missing Skill', () => {
    const catalog = fs.readdirSync('registry/skills').filter(name => fs.existsSync(path.join('registry/skills', name, 'SKILL.md')));
    const held = new Set([...(bundle.skills ?? []), ...(manifest.bundles['growth-marketing'].skills ?? [])]);
    for (const [file, role] of Object.entries(ROLES)) {
      const text = fs.readFileSync(path.join('registry/agents', file), 'utf8') + nativeText(role);
      const named = catalog.filter(name => text.includes(`\`${name}\``));
      expect(named.length, file).toBeGreaterThan(5);
      expect(named.filter(name => !held.has(name)), file).toEqual([]);
    }
  });

  it('gives `full` the same two native role names, so it installs the guarded copies the lead can spawn', () => {
    expect(manifest.bundles.full.nativeRoles).toEqual(ROLES);
  });

  it('lists both designers among the marketing lead\'s spawnable types, in the canonical map and the Claude file', () => {
    expect(domainTypes(manifest.bundles as never, 'growth-marketing').map(type => type.name)).toEqual(expect.arrayContaining(Object.values(ROLES)));
    const entry = splitTools(/^tools: (.*)$/m.exec(nativeText('orchestrator-marketing'))![1]!).find(tool => tool.startsWith('Agent('))!;
    for (const role of Object.values(ROLES)) expect(entry.slice('Agent('.length, -1).split(', ')).toContain(role);
  });

  it.each(['registry/agents/orchestrator-marketing.md', 'registry/hosts/claude/agents/orchestrator-marketing.md'])('%s orders media from the installed designers and points to the Bundles only for a missing craft', file => {
    const text = fs.readFileSync(path.resolve(file), 'utf8');
    expect(text).toContain(WORDING);
    expect(text).toContain(POINTER);
    expect(text).not.toContain('which Bundle has it: `digital-agency` has motion and sound');
  });
});
