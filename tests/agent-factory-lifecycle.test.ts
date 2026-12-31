import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import fs from 'fs-extra';
import YAML from 'yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InstallEngine } from '../src/core/installer.js';
import { RegistryResolver } from '../src/core/registry.js';
import { DoctorEngine } from '../src/core/doctor.js';
import { UpdateEngine } from '../src/core/updater.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import type { InstallOptions, LockfileManifest } from '../src/core/types.js';

// Exact reviewed factory declaration, including the P7 coordinator and dormant router companions.
const factorySkills = ['author-bundle', 'author-contract', 'author-rule', 'author-skill', 'author-workflow', 'code-refactoring', 'coordinate-artifact', 'design-artifact-publishing', 'domain-modeling', 'evaluate-artifact', 'external-skill-catalog', 'git-guardrails', 'handoff', 'host-agent-router', 'live-try', 'realize-artifact', 'receiving-code-review', 'repo-doctor', 'requesting-code-review', 'security-audit', 'skill-host-eval', 'sync-host', 'technical-documentation', 'workflow-follow-pins'];

describe('shipped factory native lifecycle in fresh workspaces', () => {
  let root: string;
  let state: string;
  let skill: string;
  const options = (extra: InstallOptions = {}): InstallOptions => ({ targetDir: state, method: 'copy', fanout: ['claude'], nativeLane: true, ...extra });
  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'au-factory-native-'));
    state = path.join(root, '.claude/.agents-universe');
    skill = path.join(root, '.claude/skills/author-skill');
  });
  afterEach(async () => { await fs.remove(root); });
  it('loads the production source entry and every required resource with ordinary hashes and ownership', async () => {
    const registry = await fs.readJson(path.resolve('registry/bundles.json'));
    expect([...registry.bundles['agent-factory'].skills].sort()).toEqual(factorySkills);
    const result = await new InstallEngine().install('agent-factory', options());
    expect(result.installed.targetBundle).toBe('agent-factory');
    const entry = await fs.readFile(path.join(skill, 'SKILL.md'), 'utf8');
    const front = YAML.parse(/^---\n([\s\S]*?)\n---/.exec(entry)![1]!);
    expect(front).toMatchObject({ context: 'fork', agent: 'general-purpose', background: false });
    expect(entry).toContain('(references/skill-attribution.md)');
    const binding = await fs.readJson(path.resolve('registry/hosts/claude/agent-factory.binding.json'));
    const lock = await fs.readJson(path.join(state, 'agents-universe.json')) as LockfileManifest;
    for (const resource of ['SKILL.md', ...binding.requiredSupport, 'references/skill-attribution.md'] as string[]) {
      const rel = `.claude/skills/author-skill/${resource}`;
      const bytes = await fs.readFile(path.join(root, rel));
      expect(lock.projections?.[rel]?.owners, resource).toContain('agent-factory');
      expect(lock.projections?.[rel]?.hash, resource).toBe(`sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`);
    }
    expect(await fs.pathExists(path.join(root, '.claude/rules/skill-attribution.md'))).toBe(false);
    expect(await fs.pathExists(path.join(skill, 'evals'))).toBe(false);
    expect(await fs.pathExists(path.join(state, 'skills/author-skill/evals'))).toBe(false);
    const report = await DoctorEngine.runDoctor(state);
    expect(report.issues).toEqual([]);
    expect(report.warnings.filter(w => /projection|drift|Outdated|author-skill|skill-attribution/i.test(w))).toEqual([]);
  });
  it('update renews an author Skill entry of the earlier release, which a model could start, without calling it edited by hand', async () => {
    await new InstallEngine().install('agent-factory', options());
    const rel = '.claude/skills/author-skill/SKILL.md';
    const file = path.join(root, rel);
    const current = await fs.readFile(file, 'utf8');
    const former = current.replace(/^disable-model-invocation: true\r?\n/m, '');
    expect(former).not.toBe(current);
    await fs.writeFile(file, former);
    const lockFile = path.join(state, 'agents-universe.json');
    const lock = await fs.readJson(lockFile) as LockfileManifest;
    lock.projections![rel]!.hash = `sha256:${crypto.createHash('sha256').update(former).digest('hex')}`;
    await fs.writeJson(lockFile, lock);
    const result = await new UpdateEngine().update('agent-factory', { targetDir: state });
    expect(await fs.readFile(file, 'utf8')).toBe(current);
    expect(JSON.stringify(result)).not.toMatch(/edited by hand|user-modified|preserv[^"]*author-skill/i);
  });
  it('excludes maintainer evals even when an implicit store requests symlinks', async () => {
    const store = path.join(root, '.agents');
    await new InstallEngine().install('agent-factory', options({ targetDir: store, implicitStore: true, method: 'symlink' }));
    expect(await fs.pathExists(path.join(store, 'skills/author-skill/evals'))).toBe(false);
    expect(await fs.pathExists(path.join(skill, 'evals'))).toBe(false);
    expect(await fs.pathExists(path.join(store, 'skills/author-skill/assets/report.md'))).toBe(true);
  });
  it('doctor detects local entry/support drift and a missing attribution projection', async () => {
    await new InstallEngine().install('agent-factory', options());
    await fs.appendFile(path.join(skill, 'SKILL.md'), '\nLocal user edit.\n');
    await fs.appendFile(path.join(skill, 'references/job.md'), '\nLocal user note.\n');
    await fs.remove(path.join(skill, 'references/skill-attribution.md'));
    const report = await DoctorEngine.runDoctor(state);
    expect(report.warnings.join('\n')).toMatch(/Content drift .*author-skill\/SKILL.md/);
    expect(report.warnings.join('\n')).toMatch(/user-modified projection .*author-skill\/references\/job.md/);
    // The canonical attribution rule is projected under each bound Skill (author-skill and author-rule). The author-rule copy is a second
    // current projection, not a rename, so a deleted author-skill copy is still reported as missing, never as superseded by it.
    const lines = [...report.issues, ...report.warnings].join('\n');
    expect(lines).toMatch(/Missing .*projection .*author-skill\/references\/skill-attribution.md/i);
    expect(lines).not.toMatch(/Stale projection .*author-skill\/references\/skill-attribution.md/i);
  });
  it('update retains the recorded native choice and restores an absent attribution file', async () => {
    await new InstallEngine().install('agent-factory', options());
    await fs.remove(path.join(skill, 'references/skill-attribution.md'));
    const result = await new UpdateEngine().update('agent-factory', { targetDir: state });
    expect(result.updated.map(record => record.name)).toContain('agent-factory');
    const lock = await fs.readJson(path.join(state, 'agents-universe.json'));
    expect(lock.nativeLane).toBe(true);
    expect(await fs.pathExists(path.join(skill, 'references/skill-attribution.md'))).toBe(true);
    const entry = await fs.readFile(path.join(skill, 'SKILL.md'), 'utf8');
    expect(entry).toContain('agent: general-purpose');
  });
  it('direct skill and direct Claude API requests still use the complete owned native binding', async () => {
    await new InstallEngine().install('author-skill', { hosts: ['claude'], targetDir: path.join(root, '.claude'), method: 'copy', nativeLane: true });
    expect(await fs.pathExists(path.join(skill, 'references/skill-attribution.md'))).toBe(true);
    const entry = await fs.readFile(path.join(skill, 'SKILL.md'), 'utf8');
    expect(entry).toContain('agent: general-purpose');
    const lock = await fs.readJson(path.join(state, 'agents-universe.json'));
    expect(lock.installed.bundles).toContain('agent-factory');
    expect([...lock.installed.skills].sort()).toEqual(factorySkills);
    expect(await fs.pathExists(path.join(root, '.claude/agents/factory-realizer.md'))).toBe(true);
    expect(await fs.pathExists(path.join(root, '.claude/agents/factory-evaluator.md'))).toBe(true);
    expect(await fs.pathExists(path.join(root, '.claude/agents/orchestrator-agent-factory.md'))).toBe(true);
    expect(await fs.pathExists(path.join(root, '.claude/skills/realize-artifact'))).toBe(true);
    expect(await fs.pathExists(path.join(root, '.claude/skills/author-contract'))).toBe(true);
    expect(await fs.pathExists(path.join(root, '.agents'))).toBe(false);
  });
  it('direct bound entry installs the complete factory companions with ownership and removes them together', async () => {
    const result = await new InstallEngine().install('author-skill', options());
    expect(result.installed.targetBundle).toBe('agent-factory');
    expect([...result.installed.skills].sort()).toEqual(factorySkills);
    const lock = await fs.readJson(path.join(state, 'agents-universe.json')) as LockfileManifest;
    for (const name of factorySkills) {
      // Plan 053 PIN-2: in the native lane this Skill is installed as its native workflow, in place of the Skill folder.
      const rel = name === 'workflow-follow-pins' ? `.claude/workflows/${name}.js` : `.claude/skills/${name}/SKILL.md`;
      if (name === 'workflow-follow-pins') expect(await fs.pathExists(path.join(root, '.claude/skills', name)), name).toBe(false);
      expect(await fs.pathExists(path.join(root, rel)), name).toBe(true);
      expect(lock.projections?.[rel]?.owners, name).toEqual(['agent-factory']);
      expect(lock.projections?.[rel]?.hash, name).toBe(`sha256:${crypto.createHash('sha256').update(await fs.readFile(path.join(root, rel))).digest('hex')}`);
      expect((await fs.lstat(path.join(root, name === 'workflow-follow-pins' ? rel : `.claude/skills/${name}`))).isSymbolicLink(), name).toBe(false);
    }
    // Plan 052 step 1: the repo doctor arrives with its script, checks reference and report outline; its evals stay in the source.
    for (const rel of ['scripts/doctor.mjs', 'references/checks.md', 'assets/report.md']) {
      expect(await fs.pathExists(path.join(root, '.claude/skills/repo-doctor', rel)), rel).toBe(true);
    }
    expect(await fs.pathExists(path.join(root, '.claude/skills/repo-doctor/evals'))).toBe(false);
    // ADR 0128 and 0131: the scripts and references of the comparison Skill arrive; its evals stay in the source.
    for (const rel of ['scripts/verdict.mjs', 'scripts/blind-pack.mjs', 'scripts/compare-text.mjs', 'references/old-new-text.md', 'references/claude-code.md', 'references/run-count.md']) {
      expect(await fs.pathExists(path.join(root, '.claude/skills/skill-host-eval', rel)), rel).toBe(true);
    }
    expect(await fs.pathExists(path.join(root, '.claude/skills/skill-host-eval/evals'))).toBe(false);
    // ADR 0135: the live try arrives with its script and example; its evals stay in the source.
    for (const rel of ['scripts/live-try.mjs', 'references/example.md']) {
      expect(await fs.pathExists(path.join(root, '.claude/skills/live-try', rel)), rel).toBe(true);
    }
    expect(await fs.pathExists(path.join(root, '.claude/skills/live-try/evals'))).toBe(false);
    await new UninstallEngine().uninstall('agent-factory', { targetDir: state });
    for (const name of factorySkills) {
      expect(await fs.pathExists(path.join(root, '.claude/skills', name, 'SKILL.md')), name).toBe(false);
    }
    expect(await fs.pathExists(path.join(root, '.claude/workflows/workflow-follow-pins.js'))).toBe(false);
  });
  it.each([
    { fanout: ['codex'] }, { nativeLane: false }, { scope: 'global' as const },
  ])('direct bound entry cannot bypass delivery restrictions %j or write partial state', async extra => {
    await expect(new InstallEngine().install('author-skill', options(extra))).rejects.toThrow(/unavailable|native lane|workspace/i);
    expect(await fs.readdir(root)).toEqual([]);
  });
  it.each(['author-skill.md', 'author--skill'])('preserves normalized direct entry %s and its complete factory ownership', async identifier => {
    const result = await new InstallEngine().install(identifier, options());
    expect(result.installed.targetBundle).toBe('agent-factory');
    expect([...result.installed.skills].sort()).toEqual(factorySkills);
    const lock = await fs.readJson(path.join(state, 'agents-universe.json')) as LockfileManifest;
    expect(lock.projections?.['.claude/skills/host-agent-router/SKILL.md']?.owners).toEqual(['agent-factory']);
    expect(await fs.pathExists(path.join(skill, 'references/skill-attribution.md'))).toBe(true);
  });
  it.each(['author-skill.md', 'author--skill'])('rejects an unsupported target for normalized entry %s before writes', async identifier => {
    await expect(new InstallEngine().install(identifier, options({ fanout: ['codex'] }))).rejects.toThrow(/agent-factory.*unavailable/i);
    expect(await fs.readdir(root)).toEqual([]);
  });
  it('projects a direct Claude target alongside an explicitly implicit state host', async () => {
    await new InstallEngine().install('agent-factory', { hosts: ['agents', 'claude'], targetDir: state, implicitStore: true, method: 'copy', nativeLane: true });
    expect(await fs.pathExists(path.join(skill, 'SKILL.md'))).toBe(true);
    expect(await fs.pathExists(path.join(skill, 'references/skill-attribution.md'))).toBe(true);
    expect(await fs.pathExists(path.join(root, '.agents'))).toBe(false);
  });
  it('removal clears factory files while retaining ordinary bundle assets and their owners', { timeout: 120_000 }, async () => {
    await new InstallEngine().install('digital-agency', options());
    const shared = ['brand-identity', 'color-theory', 'brand-consistency-audit', 'stitch-design-taste', 'image-creation'];
    const before = new Map<string, Buffer>();
    for (const name of shared) before.set(name, await fs.readFile(path.join(root, '.claude/skills', name, 'SKILL.md')));
    await new InstallEngine().install('agent-factory', options());
    await new UninstallEngine().uninstall('agent-factory', { targetDir: state });
    expect(await fs.pathExists(path.join(skill, 'SKILL.md'))).toBe(false);
    expect(await fs.pathExists(path.join(skill, 'references/skill-attribution.md'))).toBe(false);
    const lock = await fs.readJson(path.join(state, 'agents-universe.json')) as LockfileManifest;
    expect(lock.installed.bundles).toContain('digital-agency');
    expect(lock.installed.bundles).not.toContain('agent-factory');
    expect(Object.keys(lock.projections ?? {}).filter(file => file.includes('/author-skill/'))).toEqual([]);
    for (const name of shared) {
      const rel = `.claude/skills/${name}/SKILL.md`;
      expect(await fs.readFile(path.join(root, rel))).toEqual(before.get(name));
      expect(lock.projections?.[rel]?.owners).toContain('digital-agency');
    }
    const full = await new RegistryResolver().resolve('full');
    expect(full.skills).not.toContain('author-skill');
    expect(full.skills).not.toContain('author-rule');
    expect(full.skills).not.toContain('author-workflow');
    expect(full.rules).not.toContain('skill-attribution.md');
    for (const name of shared) expect(full.skills).toContain(name);
  });
});
