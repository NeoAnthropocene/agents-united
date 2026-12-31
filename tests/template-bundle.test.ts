import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { underConstructionNotice } from '../src/cli.js';
import { bundleDefinitionProblems } from '../src/core/bundle-check.js';
import { RegistryResolver } from '../src/core/registry.js';
import type { BundlesManifest } from '../src/core/types.js';

/**
 * `mock-organization-under-construction` is the worked example for contributors who build an organization Bundle. It is `internal`:
 * people never see it in a list, and by its exact name it still installs with --allow-under-construction. It and the JSON template of
 * `author-bundle` have every field that `digital-agency` uses, so they cannot grow old unseen.
 */

const TEMPLATE = 'mock-organization-under-construction';
const CLI = path.resolve('dist/cli.js');
const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
const bundles = (JSON.parse(read('registry/bundles.json')) as BundlesManifest).bundles;
const run = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, CI: '1' } });

/** Maps with free keys (a role, a persona) count as one field; every other object is walked. */
const FREE_KEYS = new Set(['personaAliases', 'nativeRoles']);
function fields(value: unknown, at = ''): string[] {
  if (Array.isArray(value)) return [...new Set(value.flatMap(item => (item && typeof item === 'object' ? fields(item, `${at}[]`) : [])))];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const name = at ? `${at}.${key}` : key;
    return [name, ...(FREE_KEYS.has(key) ? [] : fields(child, name))];
  });
}

describe('the template for organization Bundles', () => {
  const agency = fields(bundles['digital-agency']);
  const example = bundles[TEMPLATE]!;

  it('is the only internal Bundle', () => {
    expect(Object.values(bundles).filter(bundle => bundle.internal).map(bundle => bundle.name)).toEqual([TEMPLATE]);
  });

  it('has every field that digital-agency uses, and each has a value', () => {
    expect(agency.length).toBeGreaterThan(20);
    expect(agency.filter(field => !fields(example).includes(field))).toEqual([]);
    for (const mode of Object.values(example.modes ?? {})) expect(mode).not.toBe('');
    const mcps = example.prerequisites?.requiredMcps ?? [];
    expect(mcps.some(mcp => mcp.optional)).toBe(true);
    expect(mcps.some(mcp => !mcp.optional)).toBe(true);
    expect(Object.keys(example.personaAliases ?? {})).toHaveLength(1);
    expect(Object.keys(example.nativeRoles ?? {})).toHaveLength(1);
  });

  it('the JSON template of author-bundle has the same fields', () => {
    const template = JSON.parse(read('registry/skills/author-bundle/assets/organization-bundle.template.json')) as BundlesManifest;
    const [entry] = Object.values(template.bundles);
    expect(agency.filter(field => !fields(entry).includes(field))).toEqual([]);
  });

  it('bundle-check refuses `internal` in a proposal: a real Bundle is not internal', () => {
    expect(bundleDefinitionProblems(TEMPLATE, example, false)).toEqual([]);
    expect(bundleDefinitionProblems(TEMPLATE, example, true).join('\n')).toContain('a real Bundle is not internal');
    expect(bundleDefinitionProblems(TEMPLATE, { ...example, internal: 'yes' }, false)).toEqual([`bundles.${TEMPLATE}.internal must be a boolean.`]);
  });

  it('is named as the worked example by author-bundle and the page for contributors', () => {
    expect(read('registry/skills/author-bundle/references/bundle-shape.md')).toContain(`\`${TEMPLATE}\``);
    expect(read('docs/organization-bundles.md')).toContain(`\`${TEMPLATE}\``);
  });
});

describe('people do not see it', () => {
  it.each([['list'], ['list', '--json'], ['find', 'mock'], ['find', 'mock', '--json'], ['find', '-c', 'organization'], ['add', 'domain:organization', '--dry-run', '-y']])('agents %s %s %s', (...args) => {
    const result = run(...args.filter(Boolean));
    const all = `${result.stdout}${result.stderr}`;
    expect(all.length).toBeGreaterThan(0);
    expect(all).not.toContain(TEMPLATE);
    expect(all).not.toContain('mock-tba');
  });

  it('agent-factory stays in the list, marked under construction', () => {
    expect(run('list').stdout).toMatch(/agent-factory.*Under Construction/);
  });

  it('the resolver lists it nowhere, and still has it by name and by alias', async () => {
    const resolver = new RegistryResolver();
    const names = (list: readonly { name: string }[]): string[] => list.map(bundle => bundle.name);
    expect(names(await resolver.listBundles())).not.toContain(TEMPLATE);
    expect(names(await resolver.getBundlesByDomain('organization'))).toEqual(['digital-agency']);
    expect(names((await resolver.find('mock')).bundles)).toEqual([]);
    expect((await resolver.find('mock-tba')).bundles).toEqual([]);
    expect((await resolver.loadBundles()).bundles[TEMPLATE]).toBeDefined();
    expect((await resolver.getBundle(TEMPLATE))?.name).toBe(TEMPLATE);
    expect((await resolver.getBundle('mock-tba'))?.name).toBe(TEMPLATE);
    expect((await resolver.resolve('mock-tba')).agents).toContain('subagent-code-reviewer.md');
    expect((await resolver.resolve('domain:organization')).leftOut).toBeUndefined();
  });

  it('the gate calls it a template, not a team that is being built', async () => {
    const notice = underConstructionNotice((await new RegistryResolver().getBundle(TEMPLATE))!);
    expect(notice).toContain('template for contributors');
    expect(notice).not.toContain('Planned Capabilities');
    const refused = run('add', TEMPLATE, '-y', '--dry-run');
    expect(`${refused.stdout}${refused.stderr}`).toContain('currently under construction');
  });

  it('by its exact name it needs the switch, and with it the dry run works', () => {
    expect(run('add', TEMPLATE, '-y', '--dry-run').status).toBe(1);
    expect(run('add', TEMPLATE, '--allow-under-construction', '--mode', 'brainstorming', '-y', '--dry-run').status).toBe(0);
  });
});
