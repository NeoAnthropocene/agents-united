/**
 * ADR 0153 part 2: which workflows (Skills named `workflow-…`) belong to a Bundle, in the record and on the screens.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import fs from 'fs-extra';
import { InstallEngine } from '../src/core/installer.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { DoctorEngine } from '../src/core/doctor.js';
import { renderDoctor } from '../src/core/doctor-view.js';
import { renderInstallResult, type InstallResultInput } from '../src/core/install-view.js';
import { RegistryResolver } from '../src/core/registry.js';
import { bundleWorkflows, describedWorkflows, whenToUse, workflowLines } from '../src/core/bundle-workflows.js';
import type { InstallOptions, LockfileManifest } from '../src/core/types.js';

const WS = path.resolve(process.cwd(), 'scratch/test-bundle-workflows');
const SIDECAR = path.join(WS, '.claude', '.agents-universe');
const STORE = path.join(WS, '.agents');
const RECORD = path.join(SIDECAR, 'agents-universe.json');
const SLOW = { timeout: 240_000 };
const registry = new RegistryResolver();

/** The workflow Skills a Bundle names itself, in the order of bundles.json. */
const own = async (name: string): Promise<string[]> => ((await registry.getBundle(name))!.skills ?? []).filter(skill => skill.startsWith('workflow-'));

const add = (name: string, options: Partial<InstallOptions> = {}) =>
  new InstallEngine().install(name, { targetDir: SIDECAR, hosts: ['agents'], storeShape: 'sidecar', fanout: ['claude'], method: 'symlink', nativeLane: true, ...options });
const remove = (name: string) => new UninstallEngine().uninstall(name, { targetDir: SIDECAR });
const record = (file = RECORD): Promise<LockfileManifest> => fs.readJson(file);

describe('the workflows of a Bundle', () => {
  it('its own, and those of its parent Bundle that it does not name itself', async () => {
    const child = await bundleWorkflows(registry, 'design-systems-ops');
    expect(child.own).toEqual(await own('design-systems-ops'));
    expect(child.parent).toBe('product-design');
    expect(child.fromParent).toEqual((await own('product-design')).filter(name => !child.own.includes(name)));
    expect(await bundleWorkflows(registry, 'digital-agency')).toEqual({ own: await own('digital-agency'), fromParent: [] });
    expect(await bundleWorkflows(registry, 'no-such-team')).toEqual({ own: [], fromParent: [] });
  });

  it('a department brings the workflows of its Bundles', async () => {
    const all = await bundleWorkflows(registry, 'domain:engineering');
    expect(all.own).toContain('workflow-implement');
    expect(new Set(all.own).size).toBe(all.own.length);
  });
});

describe('the record', () => {
  beforeEach(async () => {
    await fs.remove(WS);
    await fs.ensureDir(WS);
  });
  afterEach(() => fs.remove(WS));

  it('names them per Bundle, at the top, before `installed`; a single item is not in the map', SLOW, async () => {
    await add('marketing-media-production');
    await add('universal-orchestration');
    await add('workflow-build');
    const lock = await record();
    const keys = Object.keys(lock);
    expect(keys[keys.indexOf('installed') - 1]).toBe('bundleWorkflows');
    const child = await bundleWorkflows(registry, 'marketing-media-production');
    expect(lock.bundleWorkflows).toEqual({ 'marketing-media-production': [...child.own, ...child.fromParent] });
    expect(lock.installed.items).toEqual(['workflow-build']);
    expect(lock.installed.skills).toContain(child.own[0]);
    expect('workflows' in lock.installed).toBe(false);
  });

  it('a remove takes the Bundle out of the map, and an empty map goes', SLOW, async () => {
    await add('digital-agency');
    await add('security-operations');
    expect(Object.keys((await record()).bundleWorkflows!)).toEqual(['digital-agency', 'security-operations']);
    await remove('digital-agency');
    expect(Object.keys((await record()).bundleWorkflows!)).toEqual(['security-operations']);
    await add('universal-orchestration');
    await remove('security-operations');
    expect((await record()).bundleWorkflows).toBeUndefined();
  });

  it('an older record without the map gets it with the next add, also for what was installed before', SLOW, async () => {
    await add('security-operations');
    const old = await record();
    delete old.bundleWorkflows;
    await fs.writeJson(RECORD, old);
    await add('digital-agency');
    expect((await record()).bundleWorkflows).toEqual({ 'security-operations': await own('security-operations'), 'digital-agency': await own('digital-agency') });
  });

  it('a main library has the same map', SLOW, async () => {
    await new InstallEngine().install('security-operations', { targetDir: STORE, hosts: ['agents'], method: 'copy' });
    const lock = await record(path.join(STORE, 'agents-universe.json'));
    expect(lock.bundleWorkflows).toEqual({ 'security-operations': await own('security-operations') });
  });
});

describe('the doctor screen', () => {
  beforeEach(async () => {
    await fs.remove(WS);
    await fs.ensureDir(WS);
  });
  afterEach(() => fs.remove(WS));

  const screen = async (width = 100): Promise<string> => {
    const report = await DoctorEngine.runDoctor(SIDECAR, undefined, { screen: true });
    return renderDoctor({ report, version: '0.0.0', width, color: false }).join('\n');
  };

  it('names all of them without the prefix, and how to start one', SLOW, async () => {
    await add('digital-agency');
    const out = await screen();
    expect(out).not.toContain('workflow skill');
    const block = out.slice(out.indexOf('  Workflows'), out.indexOf('In Claude Code type'));
    for (const name of await own('digital-agency')) expect(block).toContain(name.replace('workflow-', ''));
    expect(block).not.toContain('workflow-');
    expect(out).toContain(`In Claude Code type /workflow-<name>, for example /${(await own('digital-agency'))[0]}`.slice(0, 60));
    for (const line of out.split('\n')) expect(line.length).toBeLessThanOrEqual(100);
  });

  it('works them out from the package where the record has no map, per Bundle', SLOW, async () => {
    await add('security-operations');
    await add('digital-agency');
    const old = await record();
    delete old.bundleWorkflows;
    await fs.writeJson(RECORD, old);
    const out = await screen();
    expect(out).toMatch(/Workflows\s+security-operations: /);
    expect(out).toMatch(/\n\s+digital-agency: agency-/);
  });

  it('a Bundle without any has no such field', SLOW, async () => {
    await add('universal-orchestration');
    const out = await screen();
    expect(out).not.toContain('Workflows');
    expect(out).not.toContain('In Claude Code type');
  });
});

describe('the install result', () => {
  const input: InstallResultInput = {
    title: 'Digital Agency', name: 'digital-agency', kind: 'bundle', scope: 'project', team: [], skills: 12, workflows: [], files: [{ folder: '.claude/', count: 3 }],
    reload: [], mcpMissing: 0, dynamicWorkflows: [], notes: [], width: 100, color: false,
  };
  const names = ['one', 'two', 'three', 'four', 'five', 'six'].map(name => `workflow-${name}`);

  it('counts them, names four, and points to the doctor for the rest', () => {
    const out = renderInstallResult({ ...input, workflows: names }).lines.join('\n');
    expect(out).toMatch(/Skills\s+12\n/);
    expect(out).toMatch(/Workflows\s+6: one, two, three, four and 2 more: agents doctor/);
    expect(renderInstallResult({ ...input, workflows: names.slice(0, 4) }).lines.join('\n')).toMatch(/Workflows\s+4: one, two, three, four\n/);
  });

  it('has no field without workflows, and keeps the command whole on a narrow screen', () => {
    expect(renderInstallResult(input).lines.join('\n')).not.toContain('Workflows');
    expect(renderInstallResult({ ...input, workflows: names, width: 44 }).lines.some(line => line.includes('agents doctor'))).toBe(true);
  });
});

describe('the catalogue detail view', () => {
  const view = async (name: string, width: number): Promise<string[]> => workflowLines(await describedWorkflows(registry, name), width, false);

  it('takes when to use it from the description: its first clause', () => {
    expect(whenToUse('Use when a brief covers strategy through launch; trigger phrases: run it. Produces a map.')).toBe('Use when a brief covers strategy through launch');
    expect(whenToUse('Workflow for executing builds, e.g. of a CLI. Use when executing production builds.')).toBe('Workflow for executing builds, e.g. of a CLI');
  });

  it('a row for each, those of the parent under a line that names it, cut at a word', SLOW, async () => {
    const all = await bundleWorkflows(registry, 'marketing-media-production');
    const lines = await view('marketing-media-production', 60);
    expect(lines[0]).toBe(`├── 🔄 Workflows (${all.own.length + all.fromParent.length}):`);
    const parent = lines.findIndex(line => line.includes('from growth-marketing'));
    expect(parent).toBe(all.own.length + 1);
    for (const [index, name] of all.fromParent.entries()) expect(lines[parent + 1 + index]).toContain(`${name.replace('workflow-', '')} `);
    expect(lines).toHaveLength(all.own.length + all.fromParent.length + 2);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(60);
    expect(lines.slice(1).some(line => line.endsWith('…'))).toBe(true);
  });

  it('more than twelve: the names only, wrapped', SLOW, async () => {
    const all = await bundleWorkflows(registry, 'design-systems-ops');
    expect(all.own.length + all.fromParent.length).toBeGreaterThan(12);
    const lines = await view('design-systems-ops', 60);
    expect(lines.length).toBeLessThan(all.own.length + all.fromParent.length);
    expect(lines.join('\n')).not.toContain('Use when');
    expect(lines.join('\n')).toContain('from product-design');
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(60);
  });

  it('a Bundle without any gives no lines', SLOW, async () => {
    expect(await view('universal-orchestration', 60)).toEqual([]);
  });
});
