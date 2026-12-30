import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import fs from 'fs-extra';
import YAML from 'yaml';
import { InstallEngine } from '../src/core/installer.js';

describe('InstallEngine fan-out (plan 007 M3)', () => {
  const testWorkspace = path.resolve(process.cwd(), 'scratch/test-fanout-workspace');
  const agentsDir = path.join(testWorkspace, '.agents');

  beforeEach(async () => {
    await fs.remove(testWorkspace);
    await fs.ensureDir(testWorkspace);
  });

  afterEach(async () => {
    await fs.remove(testWorkspace);
  });

  it('projects agents into selected runtimes with translated frontmatter', async () => {
    const installer = new InstallEngine();
    // Note: RegistryResolver independently resolves the registry dir, so pass the
    // real one. This suite relies on the project registry like installer.test.ts.
    const result = await installer.install('software-engineering', {
      targetDir: agentsDir,
      method: 'copy',
      fanout: ['claude', 'cursor'],
    });

    // Canonical store unchanged in format
    const orchestrator = path.join(agentsDir, 'agents', 'orchestrator-engineering.md');
    expect(await fs.pathExists(orchestrator)).toBe(true);

    // Claude projection present + translated
    const claudeProj = path.join(testWorkspace, '.claude', 'agents', 'orchestrator-engineering.md');
    expect(await fs.pathExists(claudeProj)).toBe(true);
    const claude = await fs.readFile(claudeProj, 'utf8');
    // Antigravity prose hooks are dropped; only the managed PreToolUse guard is wired (Plan 022 H5)
    const claudeFrontmatter = claude.match(/^---\n([\s\S]*?)\n---/)![1];
    expect(claudeFrontmatter).not.toContain('PreInvocation');
    // Plan 023 A0: exec-form handler (node + args); assert on the PARSED value, since YAML may fold it.
    const guardHandler = (YAML.parse(claudeFrontmatter) as { hooks: { PreToolUse: Array<{ hooks: Array<{ command: string; args: string[] }> }> } })
      .hooks.PreToolUse[0].hooks[0];
    expect(guardHandler.command).toBe('node');
    expect(guardHandler.args.join(' ')).toContain('Blocked by agents-universe guard');
    expect(claude).toContain('managed-by: agents-universe');
    expect(claude).toContain('Read');

    // Cursor projection present
    const cursorProj = path.join(testWorkspace, '.cursor', 'agents', 'orchestrator-engineering.md');
    expect(await fs.pathExists(cursorProj)).toBe(true);

    // Lockfile projectedTo recorded (forward slashes, workspace-root-relative)
    const lockfile = await fs.readJson(path.join(agentsDir, 'agents-universe.json'));
    const asset = lockfile.files[['agents', 'orchestrator-engineering.md'].join('/')];
    expect(asset).toBeDefined();
    expect(asset.projectedTo).toContain('.claude/agents/orchestrator-engineering.md');
    expect(asset.projectedTo).toContain('.cursor/agents/orchestrator-engineering.md');

    // result.projections surfaced to the CLI caller
    expect(result.projections.some(p => p.host === 'claude' && p.path === '.claude/agents/orchestrator-engineering.md')).toBe(true);
  });

  it('without fanout, behavior is byte-identical to today (no projectedTo, no extra dirs)', async () => {
    const installer = new InstallEngine();
    const result = await installer.install('software-engineering', {
      targetDir: agentsDir,
      method: 'copy',
      fanout: [],
    });

    expect(result.projections).toEqual([]);
    expect(await fs.pathExists(path.join(testWorkspace, '.claude'))).toBe(false);

    const lockfile = await fs.readJson(path.join(agentsDir, 'agents-universe.json'));
    for (const asset of Object.values(lockfile.files as Record<string, { projectedTo?: string[] }>)) {
      expect(asset.projectedTo).toBeUndefined();
    }
  });

  it('dry-run with fanout writes nothing anywhere', async () => {
    const installer = new InstallEngine();
    const result = await installer.install('software-engineering', {
      targetDir: agentsDir,
      method: 'copy',
      fanout: ['claude', 'cursor'],
      dryRun: true,
    });

    expect(result.dryRun).toBe(true);
    expect(await fs.pathExists(agentsDir)).toBe(false);
    expect(await fs.pathExists(path.join(testWorkspace, '.claude'))).toBe(false);
    expect(result.projections.length).toBeGreaterThan(0);
  });

  it('throws on a pre-existing user file at the projection destination without --force', async () => {
    const installer = new InstallEngine();
    const cursorDir = path.join(testWorkspace, '.cursor', 'agents');
    await fs.ensureDir(cursorDir);
    await fs.writeFile(path.join(cursorDir, 'orchestrator-engineering.md'), 'user file', 'utf8');

    await expect(
      installer.install('software-engineering', {
        targetDir: agentsDir,
        method: 'copy',
        fanout: ['cursor'],
      })
    ).rejects.toThrow(/--force/);

    // User file preserved
    expect((await fs.readFile(path.join(cursorDir, 'orchestrator-engineering.md'), 'utf8')).startsWith('user file')).toBe(true);
  });

  it('re-installing with fanout over our own managed projections does NOT require --force', async () => {
    const installer = new InstallEngine();
    await installer.install('software-engineering', {
      targetDir: agentsDir,
      method: 'copy',
      fanout: ['cursor'],
    });

    // Second install with fanout, NO force: the existing .cursor/ files are our own
    // managed projections (deterministic content), so they must be regenerated, not collided.
    const result = await installer.install('software-engineering', {
      targetDir: agentsDir,
      method: 'copy',
      fanout: ['cursor'],
    });

    expect(result.projections.some(p => p.host === 'cursor')).toBe(true);
    const proj = await fs.readFile(
      path.join(testWorkspace, '.cursor', 'agents', 'orchestrator-engineering.md'),
      'utf8'
    );
    expect(proj).toContain('managed-by: agents-universe');
  });

  it('throws on a pre-existing foreign AGENTS.md without --force, but regenerates a managed one', async () => {
    const installer = new InstallEngine();

    // Case 1: foreign AGENTS.md (no marker) → must throw
    await fs.writeFile(path.join(testWorkspace, 'AGENTS.md'), '# my own notes', 'utf8');
    await expect(
      installer.install('software-engineering', {
        targetDir: agentsDir,
        method: 'copy',
        fanout: ['codex'],
      })
    ).rejects.toThrow(/--force/);
    expect(await fs.readFile(path.join(testWorkspace, 'AGENTS.md'), 'utf8')).toContain('my own notes');

    // Case 2: a managed AGENTS.md from a prior fanout install → regenerated without force
    await fs.remove(path.join(testWorkspace, 'AGENTS.md'));
    await installer.install('software-engineering', {
      targetDir: agentsDir,
      method: 'copy',
      fanout: ['codex'],
      force: true,
    });
    const rerun = await installer.install('software-engineering', {
      targetDir: agentsDir,
      method: 'copy',
      fanout: ['codex'],
    });
    expect(rerun.projections.some(p => p.host === 'codex')).toBe(true);
  });

  it('codex fan-out generates a root AGENTS.md bridge and records it in projectedTo', async () => {
    const installer = new InstallEngine();
    const result = await installer.install('software-engineering', {
      targetDir: agentsDir,
      method: 'copy',
      fanout: ['codex'],
    });

    const bridgePath = path.join(testWorkspace, 'AGENTS.md');
    expect(await fs.pathExists(bridgePath)).toBe(true);
    const bridge = await fs.readFile(bridgePath, 'utf8');
    expect(bridge).toContain('managed-by: agents-universe');
    expect(bridge).toContain('orchestrator-engineering');

    const lockfile = await fs.readJson(path.join(agentsDir, 'agents-universe.json'));
    const asset = lockfile.files[['agents', 'orchestrator-engineering.md'].join('/')];
    expect(asset.projectedTo).toContain('AGENTS.md');

    expect(result.projections.some(p => p.host === 'codex' && p.path === 'AGENTS.md')).toBe(true);
  });
});