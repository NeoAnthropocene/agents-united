import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import { validateSources } from '../scripts/hostlib/library.ts';
import { validateHostProfile, validateToolPolicy } from '../src/core/host-profile.js';
import { assertClaudeFactoryLoader, assertClaudeFactoryRoleMechanics, factoryEntryBySkill, parseClaudeFactoryBinding } from '../src/core/claude-factory-declaration.js';
import { BOUND_FACTORY_SKILLS, parseClaudeSkillBinding } from '../src/core/claude-skill-binding.js';
import { assertClaudeContractTaskBinding } from '../src/core/claude-contract-binding.js';
import type { BundleDefinition, ResolvedAssets } from '../src/core/types.js';
import { StreamJsonEventSchema } from './e2e-evals/schemas.js';
import { deniedToolsForSpecialist } from '../src/core/known-tools.js';

/** What our schemas accept and refuse, and what a refusal names. Only our own words, field paths and key names are asserted. */

type Json = Record<string, any>;
const json = (file: string): Json => JSON.parse(fs.readFileSync(path.resolve('registry', file), 'utf8')) as Json;
/** A copy with `__proto__` as an own key of the object at `at`, as `JSON.parse` produces it. */
const withProtoKey = (value: Json, at: string[], under: string): Json => {
  const copy = structuredClone(value);
  let node: Json = copy;
  for (const key of at) node = node[key] as Json;
  Object.defineProperty(node, '__proto__', { value: JSON.parse(under) as unknown, enumerable: true, configurable: true, writable: true });
  return copy;
};
const message = (run: () => unknown): string => {
  try { run(); } catch (error) { return (error as Error).message; }
  throw new Error('expected a refusal');
};

const SOURCES: Json = {
  host: 'demo',
  label: 'Demo host',
  indexes: [{ url: 'https://docs.demo.test/llms.txt', role: 'primary', snapshot: 'llms.txt' }],
  changelog: { url: 'https://docs.demo.test/CHANGELOG.md', snapshot: 'changelog.md' },
  pages: { hook: [{ url: 'https://docs.demo.test/hooks.md', slug: 'hooks' }] },
  keywords: { hook: ['hooks'] },
  domains: ['docs.demo.test', 'api.github.com'],
};
const release = (pages: unknown): Json => ({ ...SOURCES, releases: [{ repo: 'a/b', tagPrefix: 'v', section: 's', snapshot: 'r.md', pages }] });

describe('host library sources', () => {
  it('does not require every artifact type in pages, keywords or bundled', () => {
    expect(validateSources(SOURCES).pages).toEqual(SOURCES.pages);
    expect(validateSources({ ...SOURCES, pages: {}, keywords: {}, bundled: {} }).bundled).toEqual({});
  });

  it.each(['pages', 'keywords', 'bundled'])('refuses an unknown artifact type in %s and names it', field => {
    const bad = { ...SOURCES, [field]: { bogus: [] } };
    const text = message(() => validateSources(bad));
    expect(text).toContain(field);
    expect(text).toContain('bogus');
    expect(text).toContain('orchestration'); // the accepted types are listed
  });

  it.each([
    ['an unknown top-level key', { ...SOURCES, surprise: 1 }, 'surprise'],
    ['an unknown release key', { ...SOURCES, releases: [{ repo: 'a/b', tagPrefix: 'v', section: 's', snapshot: 'r.md', surprise: 1 }] }, 'surprise'],
    ['a repo without owner', { ...SOURCES, releases: [{ repo: 'b', tagPrefix: 'v', section: 's', snapshot: 'r.md' }] }, 'releases.0.repo: repo must be owner/name'],
    ['a missing domain list', { ...SOURCES, domains: undefined }, 'domains'],
    ['fractional release pages', release(1.5), 'releases.0.pages'],
    ['huge release pages', release(1e20), 'releases.0.pages'],
    ['too many release pages', release(6), 'releases.0.pages'],
    ['infinite release pages', release(Infinity), 'releases.0.pages'],
    ['a string that is no URL', { ...SOURCES, changelog: { url: 'nope', snapshot: 'c.md' } }, 'changelog.url'],
  ])('refuses %s', (_name, bad, named) => {
    expect(message(() => validateSources(bad))).toContain(named);
  });

  it('keeps a URL as it was written, spaces included', () => {
    const url = ' https://docs.demo.test/CHANGELOG.md ';
    expect(validateSources({ ...SOURCES, changelog: { url, snapshot: 'c.md' } }).changelog.url).toBe(url);
  });

  it.each(['https:docs.demo.test/x.md', 'https:/docs.demo.test/x.md', 'HTTP://docs.demo.test'])('accepts the URL form %s', url => {
    expect(() => validateSources({ ...SOURCES, changelog: { url, snapshot: 'c.md' } })).not.toThrow();
  });

  it('refuses a __proto__ key at the top level', () => {
    expect(() => validateSources(withProtoKey(SOURCES, [], '1'))).toThrow(/__proto__/);
  });

  // zod 3 refused this key in a record; zod 4 drops it unread, so it never reaches the result.
  it('drops a __proto__ key of a record', () => {
    const { pages } = validateSources(withProtoKey(SOURCES, ['pages'], '1'));
    expect(Object.keys(pages)).toEqual(['hook']);
    expect(Object.getPrototypeOf(pages)).toBe(Object.prototype);
  });
});

describe('host profile and tool policy', () => {
  const profile = json('hosts/claude/profile.json');
  const policy = json('hosts/claude/tool-policy.json');
  const changed = (edit: (copy: Json) => void): Json => { const copy = structuredClone(profile); edit(copy); return copy; };

  it.each([
    ['an unknown key', changed(p => { p.surprise = 1; }), 'surprise'],
    ['an unknown nested key', changed(p => { p.artifacts.agent.surprise = 1; }), 'artifacts.agent'],
    ['a bad host', changed(p => { p.host = 'Bad Host'; }), 'host: host must be a lowercase slug'],
    ['an empty list', changed(p => { p.artifacts.mcp.scopes = []; }), 'artifacts.mcp.scopes must be non-empty'],
    ['a duplicate entry', changed(p => { p.artifacts.mcp.scopes = ['a', 'a']; }), 'duplicate entry "a"'],
    ['a duplicate beside an empty entry', changed(p => { p.artifacts.mcp.scopes = ['a', 'a', '']; }), 'artifacts.mcp.scopes'],
    ['a non-string layout entry', changed(p => { p.artifacts.plugin.layout = { a: 1 }; }), 'artifacts.plugin.layout.a'],
    ['an empty layout entry', changed(p => { p.artifacts.plugin.layout = { a: '' }; }), 'artifacts.plugin.layout.a'],
    ['a feature without a note', changed(p => { p.features = { x: { status: 's' } }; }), 'features.x.note'],
    ['a missing layout', changed(p => { delete p.artifacts.plugin.layout; }), 'artifacts.plugin.layout'],
  ])('refuses %s', (_name, bad, named) => {
    expect(message(() => validateHostProfile(bad))).toContain(named);
  });

  it('accepts empty records', () => {
    expect(() => validateHostProfile(changed(p => { p.features = {}; p.artifacts.plugin.layout = {}; }))).not.toThrow();
  });

  it.each([[[]], [['artifacts']]])('refuses a __proto__ key in the object at %j', at => {
    expect(() => validateHostProfile(withProtoKey(profile, at, '1'))).toThrow(/__proto__/);
  });

  it('names the field and the unknown key of a tool policy', () => {
    expect(message(() => validateToolPolicy({ ...policy, surprise: 1 }))).toContain('surprise');
    const bad = structuredClone(policy);
    bad.catalog[0].subagents = 'sometimes';
    expect(message(() => validateToolPolicy(bad))).toContain('catalog.0.subagents');
  });
});

describe('binding declarations', () => {
  const coordinate = factoryEntryBySkill('coordinate-artifact');
  const declaration = json(coordinate.file);

  it.each([
    ['a path that climbs out', (d: Json) => { d.requiredSupport[0] = '../x'; }, 'must be a contained relative path'],
    ['a repeated support path', (d: Json) => { d.requiredSupport.push(d.requiredSupport[0]); }, 'duplicate support paths'],
    ['a repeated role', (d: Json) => { d.roles.push(d.roles[0]); }, 'duplicate role destinations'],
    ['a repeated hook', (d: Json) => { d.hooks.push(d.hooks[0]); }, 'duplicate hook identifiers'],
    ['a fourth worker', (d: Json) => { d.requiredRoles.push('factory-sync'); }, 'requiredRoles'],
    ['a non-string path', (d: Json) => { d.requiredSupport[0] = 1; }, 'requiredSupport'],
    ['an unknown key', (d: Json) => { d.surprise = 1; }, 'surprise'],
  ])('refuses a factory declaration with %s', (_name, edit, named) => {
    const bad = structuredClone(declaration);
    edit(bad);
    expect(message(() => parseClaudeFactoryBinding(bad, coordinate))).toContain(named);
  });

  it('refuses a __proto__ key in a factory declaration', () => {
    expect(() => parseClaudeFactoryBinding(withProtoKey(declaration, ['surface'], '1'), coordinate)).toThrow(/__proto__/);
  });

  it('names the field and our own message in a task skill declaration', () => {
    const entry = BOUND_FACTORY_SKILLS[0]!;
    const bad = json(entry.file);
    bad.requiredSupport = ['references/../x'];
    const text = message(() => parseClaudeSkillBinding(entry, bad));
    expect(text).toContain('requiredSupport');
    expect(text).toContain('must be an installable, skill-relative support path');
  });

  it('names the field and our own message in a contract task declaration', () => {
    const registry = fs.mkdtempSync(path.join(os.tmpdir(), 'zod-contract-'));
    try {
      const rel = 'hosts/claude/agent-factory-contract.binding.json';
      const bad = json(rel);
      bad.references[0].source = '/abs';
      fs.mkdirSync(path.join(registry, 'hosts/claude'), { recursive: true });
      fs.writeFileSync(path.join(registry, rel), JSON.stringify(bad));
      const text = message(() => assertClaudeContractTaskBinding({ name: 'agent-factory' } as BundleDefinition, { skills: ['author-contract'] } as ResolvedAssets, registry, 'project', true));
      expect(text).toContain('references');
      expect(text).toContain('expected contained relative path');
    } finally {
      fs.rmSync(registry, { recursive: true, force: true });
    }
  });

  it('refuses a runbook preload whose metadata is a list', () => {
    const entry = factoryEntryBySkill('evaluate-artifact');
    const binding = parseClaudeFactoryBinding(json(entry.file), entry);
    const text = (metadata: unknown): string => `---\n${YAML.stringify({ name: entry.skill, description: 'd', 'user-invocable': false, metadata })}---\n`;
    expect(() => assertClaudeFactoryLoader(binding, entry, text({ any: 1 }))).not.toThrow();
    expect(() => assertClaudeFactoryLoader(binding, entry, text([]))).toThrow(/unsupported native mechanics/);
  });

  it('refuses a role without hooks at the guard check, not at the posture check', () => {
    const tools = 'Glob, Grep, ListMcpResourcesTool, Read, ReadMcpResourceTool, ReportFindings, SubagentHandback, ToolSearch';
    const text = `---\n${YAML.stringify({ name: 'factory-sync', description: 'd', model: 'inherit', effort: 'medium', background: false, disallowedTools: deniedToolsForSpecialist(tools.split(', ')).join(', '), skills: ['sync-host'] })}---\n`;
    expect(() => assertClaudeFactoryRoleMechanics(text, 'factory-sync', 'sync-host', false)).toThrow(/critical guard registration differs/);
  });
});

describe('stream event schema', () => {
  it('takes a number as a timestamp, any keys in tool_args and metadata, and fills a missing timestamp', () => {
    expect(StreamJsonEventSchema.parse({ type: 'message', timestamp: 1.5, tool_args: { a: [1] }, metadata: {} }).timestamp).toBe(1.5);
    expect(typeof StreamJsonEventSchema.parse({ type: 'message' }).timestamp).toBe('number');
    for (const bad of [{ timestamp: NaN }, { timestamp: Infinity }, { timestamp: -Infinity }, { timestamp: '1' }, { tool_args: [] }, { metadata: 'x' }]) {
      expect(StreamJsonEventSchema.safeParse({ type: 'message', ...bad }).success).toBe(false);
    }
  });
});
