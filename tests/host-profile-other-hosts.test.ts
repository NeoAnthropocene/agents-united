import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateHostProfile, validateToolPolicy } from '../src/core/host-profile.js';

const registry = path.resolve('registry');
const OBS = 'observations/2026-10-02-cli.md';

const CLAUDE_PROFILE = JSON.parse(fs.readFileSync(path.join(registry, 'hosts/claude/profile.json'), 'utf8')) as Record<string, any>;
const tool = (over: Record<string, unknown> = {}) => ({ name: 'read_files', class: 'read', subagents: 'available', backgroundSubagent: true, mutating: false, conditions: [], ...over });
const policy = (...catalog: unknown[]) => ({ host: 'demo', profile: 'demo@1.0.0', catalog });

describe('validators accept what a non-Claude host needs', () => {
  it('allows underscores in a tool name, and still rejects hyphens, spaces and a leading digit', () => {
    expect(validateToolPolicy(policy(tool({ name: 'search_codebase', class: 'search' }))).catalog[0].name).toBe('search_codebase');
    for (const name of ['read-files', 'read files', '1read', '']) expect(() => validateToolPolicy(policy(tool({ name }))), name).toThrow(/Tool policy invalid/);
  });

  it('accepts a condition sourced from an observations file, and still rejects any other path', () => {
    const condition = (source: string) => ({ kind: 'surface', detail: 'CLI only', source });
    expect(() => validateToolPolicy(policy(tool({ conditions: [condition(`${OBS}#agents`)] })))).not.toThrow();
    expect(() => validateToolPolicy(policy(tool({ conditions: [condition('pages/tools/all-tools.md#tools')] })))).not.toThrow();
    for (const source of ['docs/adr/0025.md', 'observations/../../etc/passwd', 'https://example.com/x.md', 'observations/x.txt']) {
      expect(() => validateToolPolicy(policy(tool({ conditions: [condition(source)] }))), source).toThrow(/Tool policy invalid/);
    }
  });

  it('accepts a profile with no legacy profile, no ignored agent keys and a changelog section to pin to', () => {
    const profile = structuredClone(CLAUDE_PROFILE);
    delete profile.legacyProfile;
    profile.artifacts.plugin.ignoredAgentKeys = [];
    profile.reviewedSection = 'CLI';
    const loaded = validateHostProfile(profile);
    expect(loaded.legacyProfile).toBeUndefined();
    expect(loaded.artifacts.plugin.ignoredAgentKeys).toEqual([]);
    expect(loaded.reviewedSection).toBe('CLI');
  });

  it('still rejects what is genuinely malformed: empty allowed keys, a duplicate ignored key, an empty section', () => {
    const bad = (mutate: (profile: Record<string, any>) => void) => {
      const profile = structuredClone(CLAUDE_PROFILE);
      mutate(profile);
      return () => validateHostProfile(profile);
    };
    expect(bad(p => (p.artifacts.agent.allowedKeys = []))).toThrow(/Host profile invalid/);
    expect(bad(p => (p.artifacts.plugin.ignoredAgentKeys = ['hooks', 'hooks']))).toThrow(/duplicate/);
    expect(bad(p => (p.reviewedSection = ''))).toThrow(/Host profile invalid/);
  });
});
