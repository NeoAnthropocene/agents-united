import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import path from 'node:path';
import fs from 'fs-extra';
import { InstallEngine } from '../src/core/installer.js';
import { DoctorEngine } from '../src/core/doctor.js';
import { RegistryResolver } from '../src/core/registry.js';
import { ClaudeProjector } from '../src/core/claude-projector.js';
import type { LockfileManifest } from '../src/core/types.js';
import { isolateHome } from './helpers/isolated-home.js';

isolateHome();

describe('DoctorEngine', () => {
  const tempDir = path.resolve(process.cwd(), 'scratch/test-workspace-doctor');
  let resolver: RegistryResolver;
  let installer: InstallEngine;

  beforeEach(async () => {
    // Every suite whose workspace lives under `scratch/` causes the projection lanes to write
    // SIBLING dirs at the `scratch/` root (e.g. `scratch/.agents/plugins/<bundle>/**` from the
    // Cline lane), so a concurrently running suite can be mid-write when this cleanup runs.
    // A bounded immediate re-attempt absorbs that race (note: passing retry options through to
    // `fs-extra`'s `remove` hangs in this environment, so the retry lives here instead).
    const removeWithRetry = async (target: string): Promise<void> => {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        try {
          await fs.remove(target);
          return;
        } catch {
          // Concurrent writer; try again immediately.
        }
      }
    };
    await removeWithRetry(tempDir);
    // The Cline lane additionally writes `.agents/plugins/**` and `.cline/**`, and every
    // lane has its own dir — leaving any behind makes the next install refuse to overwrite
    // an unmanaged projection, so all of them are cleaned for test isolation.
    const scratchRoot = path.dirname(tempDir);
    for (const sibling of ['.claude', '.cline', '.agents', '.opencode', '.cursor', '.gemini']) {
      await removeWithRetry(path.join(scratchRoot, sibling));
    }
    await fs.ensureDir(tempDir);
    resolver = new RegistryResolver(path.resolve(process.cwd(), 'registry'));
    installer = new InstallEngine(resolver);
  });

  afterEach(async () => {
    await fs.remove(tempDir);
  });

  it('should validate healthy installed workspace', async () => {
    await installer.install('software-engineering', { targetDir: tempDir });
    const report = await DoctorEngine.runDoctor(tempDir);
    expect(report.valid).toBe(true);
    expect(report.agentsCount).toBeGreaterThan(0);
    expect(report.issues.length).toBe(0);
  });

  it('reports a missing projection as a warning', async () => {
    await installer.install('software-engineering', {
      targetDir: tempDir,
      method: 'copy',
      fanout: ['claude'],
    });

    const projAbs = path.join(path.dirname(tempDir), '.claude', 'agents', 'orchestrator-engineering.md');
    expect(await fs.pathExists(projAbs)).toBe(true);
    await fs.remove(projAbs);

    const report = await DoctorEngine.runDoctor(tempDir);
    expect(report.warnings.some(w => w.includes('Missing projection'))).toBe(true);
  });

  it('reports a user-modified projection as a warning', async () => {
    await installer.install('software-engineering', {
      targetDir: tempDir,
      method: 'copy',
      fanout: ['claude'],
    });

    const projAbs = path.join(path.dirname(tempDir), '.claude', 'agents', 'orchestrator-engineering.md');
    const content = (await fs.readFile(projAbs, 'utf8')).replace(
      'managed-by: agents-universe',
      'managed-by: USER'
    );
    await fs.writeFile(projAbs, content, 'utf8');

    const report = await DoctorEngine.runDoctor(tempDir);
    expect(report.warnings.some(w => w.includes('user-modified projection'))).toBe(true);
  });

  it('should report uninitialized workspace cleanly when empty', async () => {
    const report = await DoctorEngine.runDoctor(tempDir);
    expect(report.valid).toBe(true);
    expect(report.isInitialized).toBe(false);
    expect(report.agentsCount).toBe(0);
    expect(report.skillsCount).toBe(0);
    expect(report.workflowsCount).toBe(0);
    expect(report.issues.length).toBe(0);
    expect(report.warnings.length).toBe(0);
    expect(report.targetDir).toBe(tempDir);
  });

  it('should report warning when agents directory exists without lockfile', async () => {
    await fs.ensureDir(path.join(tempDir, 'agents'));
    await fs.writeFile(
      path.join(tempDir, 'agents', 'orchestrator-engineering.md'),
      '---\nname: orchestrator-engineering\nmodel: inherit\ndescription: Test agent\n---\nBody'
    );

    const report = await DoctorEngine.runDoctor(tempDir);
    expect(report.valid).toBe(true);
    expect(report.warnings.some(w => w.includes('No lockfile found'))).toBe(true);
  });

  //  Plan 015 §4/4: rule propagation must not break projection/ownership health ──
  it('reports no projection or ownership warnings after a bundle install (Plan 015)', async () => {
    await installer.install('software-engineering', {
      targetDir: tempDir,
      method: 'copy',
      fanout: ['claude'],
    });

    const report = await DoctorEngine.runDoctor(tempDir);

    expect(report.valid).toBe(true);
    expect(report.issues).toEqual([]);
    expect(report.warnings.filter(w => w.includes('Missing projection'))).toEqual([]);
    expect(report.warnings.filter(w => w.includes('Missing Cline projection'))).toEqual([]);
    expect(report.warnings.filter(w => w.includes('user-modified projection'))).toEqual([]);
    expect(report.warnings.filter(w => w.includes('is not in installed.bundles'))).toEqual([]);
    expect(report.warnings.filter(w => w.includes('owns zero file records'))).toEqual([]);
  });

  it('resolves agent-referenced rules into the canonical store (Plan 015 Step 1)', async () => {
    await installer.install('software-engineering', { targetDir: tempDir, method: 'copy' });

    const rulesDir = path.join(tempDir, 'rules');
    expect(await fs.pathExists(path.join(rulesDir, 'GEMINI.md'))).toBe(true);
    expect(await fs.pathExists(path.join(rulesDir, 'git-guardrails.md'))).toBe(true);
    expect(await fs.pathExists(path.join(rulesDir, 'test-driven-development.md'))).toBe(true);

    const lockfile = await fs.readJson(path.join(tempDir, 'agents-universe.json'));
    expect(lockfile.files['rules/git-guardrails.md'].owners).toContain('software-engineering');
  });

  // ADR 0016 unified workflows into skills: `installed.workflows` is a deprecated
  // legacy field that stays empty on modern installs, which made doctor report
  // "Installed Workflows: 0" even though workflow skills were installed/projected.
  it('counts installed workflow skills instead of reporting the deprecated legacy field', async () => {
    await installer.install('software-engineering', { targetDir: tempDir, method: 'copy' });

    const lockfile = await fs.readJson(path.join(tempDir, 'agents-universe.json'));
    const expectedWorkflowSkills = (lockfile.installed.skills as string[])
      .filter(s => s.startsWith('workflow-')).length;

    expect(expectedWorkflowSkills).toBeGreaterThan(0);

    const report = await DoctorEngine.runDoctor(tempDir);
    expect(report.workflowsCount).toBe(expectedWorkflowSkills);
  });

  // ── Plan 015 §5.9/3: stale/renamed vs genuinely missing projections ──────────
  describe('stale vs missing projection classification (Plan 015 §5.9 item 3)', () => {
    const CANONICAL = 'agents/orchestrator-engineering.md';
    const LEGACY = '.claude/agents/orchestrator-engineering-legacy.md';
    const CURRENT = '.claude/agents/orchestrator-engineering.md';

    /** Materialise the `projections` record the cline lane would write for a path.
     *  The claude lane records `projectedTo` but leaves `manifest.projections`
     *  empty, so the superseding record has to be injected to model the registry. */
    const injectProjection = async (
      lockfilePath: string,
      projRelPath: string,
      owners: string[]
    ): Promise<void> => {
      const lockfile = await fs.readJson(lockfilePath) as LockfileManifest;
      lockfile.projections = lockfile.projections ?? {};
      lockfile.projections[projRelPath] = {
        host: 'claude',
        kind: 'role',
        canonical: CANONICAL,
        owners,
        hash: 'sha256:injected',
        installedAt: new Date(0).toISOString(),
        managedMarker: true,
      };
      await fs.writeJson(lockfilePath, lockfile);
    };

    it('reports a renamed projection as stale when a superseding projection exists', async () => {
      await installer.install('software-engineering', {
        targetDir: tempDir,
        method: 'copy',
        fanout: ['claude'],
      });

      const lockfilePath = path.join(tempDir, 'agents-universe.json');
      const lockfile = await fs.readJson(lockfilePath) as LockfileManifest;
      lockfile.files[CANONICAL].projectedTo = [
        ...(lockfile.files[CANONICAL].projectedTo ?? []),
        LEGACY,
      ];
      await fs.writeJson(lockfilePath, lockfile);
      await injectProjection(lockfilePath, CURRENT, ['software-engineering']);

      const report = await DoctorEngine.runDoctor(tempDir);
      const stale = report.warnings.filter(w => w.includes('Stale projection'));

      expect(stale).toHaveLength(1);
      expect(stale[0]).toContain(`Stale projection ${LEGACY}`);
      expect(stale[0]).toContain(`for canonical ${CANONICAL}`);
      expect(stale[0]).toContain(`(superseded by ${CURRENT}).`);
      expect(stale[0]).toContain(
        'Run: agents update software-engineering --fanout claude to reconcile.'
      );
      // The deleted-path message must NOT be emitted for a self-healing rename.
      expect(
        report.warnings.filter(w => w.includes('Missing projection') && w.includes(LEGACY))
      ).toEqual([]);
    });
    it('omits the reconcile command when the superseding projection has no owners', async () => {
      await installer.install('software-engineering', {
        targetDir: tempDir,
        method: 'copy',
        fanout: ['claude'],
      });

      const lockfilePath = path.join(tempDir, 'agents-universe.json');
      const lockfile = await fs.readJson(lockfilePath) as LockfileManifest;
      lockfile.files[CANONICAL].projectedTo = [
        ...(lockfile.files[CANONICAL].projectedTo ?? []),
        LEGACY,
      ];
      await fs.writeJson(lockfilePath, lockfile);
      await injectProjection(lockfilePath, CURRENT, []);

      const report = await DoctorEngine.runDoctor(tempDir);
      const stale = report.warnings.filter(w => w.includes('Stale projection'));

      expect(stale).toHaveLength(1);
      expect(stale[0]).toContain(`(superseded by ${CURRENT}).`);
      expect(stale[0]).not.toContain('Run: agents update');
    });

    it('still reports a deleted projection as missing, never as stale (regression)', async () => {
      await installer.install('software-engineering', {
        targetDir: tempDir,
        method: 'copy',
        fanout: ['claude'],
      });

      const projAbs = path.join(path.dirname(tempDir), '.claude', 'agents', 'orchestrator-engineering.md');
      expect(await fs.pathExists(projAbs)).toBe(true);
      await fs.remove(projAbs);

      const report = await DoctorEngine.runDoctor(tempDir);
      const missing = report.warnings.filter(
        w => w.includes('Missing projection') && w.includes(CURRENT)
      );

      expect(missing).toHaveLength(1);
      expect(missing[0]).toBe(
        `Missing projection ${CURRENT} for canonical ${CANONICAL}. Run: agents update software-engineering --fanout claude`
      );
      expect(report.warnings.some(w => w.includes('Stale projection'))).toBe(false);
    });

    // Verbatim Plan 015 §5.7 scenario: the ADR 0016 workflow-slug rename, on the
    // built-in cline lane that records `projections` natively (no injection).
    it('classifies a legacy ADR 0016 workflow slug as stale (built-in cline lane)', async () => {
      await installer.install('software-engineering', {
        targetDir: tempDir,
        method: 'copy',
        fanout: ['cline'],
      });

      const lockfilePath = path.join(tempDir, 'agents-universe.json');
      const lockfile = await fs.readJson(lockfilePath) as LockfileManifest;
      const wfCanonical = 'skills/workflow-implement/SKILL.md';
      const legacySlug = '.cline/workflows/implement-feature-or-fix.md';
      const currentSlug = '.cline/workflows/workflow-implement.md';

      expect(lockfile.files[wfCanonical].projectedTo).toContain(currentSlug);
      expect(lockfile.projections?.[currentSlug].canonical).toBe(wfCanonical);
      lockfile.files[wfCanonical].projectedTo = [
        ...(lockfile.files[wfCanonical].projectedTo ?? []),
        legacySlug,
      ];
      await fs.writeJson(lockfilePath, lockfile);

      const report = await DoctorEngine.runDoctor(tempDir);
      const stale = report.warnings.filter(w => w.includes('Stale projection'));

      expect(stale).toHaveLength(1);
      expect(stale[0]).toContain(`Stale projection ${legacySlug}`);
      expect(stale[0]).toContain(`for canonical ${wfCanonical}`);
      expect(stale[0]).toContain('(superseded by ');
      expect(stale[0]).toContain(
        'Run: agents remove software-engineering (Cline is no longer supported).'
      );
      expect(
        report.warnings.filter(w => w.includes('Missing projection') && w.includes(legacySlug))
      ).toEqual([]);
    });

    // The generative_ui -> generative-ui rename (Plan 016 Step 4) changed the projection FOLDER of a skill by the underscore normalisation, and
    // the canonical key changed with it: the legacy lockfile records the projection under `skills/generative_ui/SKILL.md`, the current one under
    // `skills/generative-ui/SKILL.md`. The doctor looks for a survivor of the SAME canonical, so it cannot see this rename: a deleted legacy
    // copy is reported as Missing, never as superseded. `agents update` owns that rename (UpdateEngine.migrateLegacyGenerativeUiProjections
    // removes the legacy records; tests/generative-ui-rename.test.ts). Here: the same shape on the native author-rule skill.
    it('reports a deleted legacy projection whose canonical key was renamed with its folder (the generative_ui shape) as missing, not superseded', async () => {
      await installer.install('agent-factory', { targetDir: tempDir, method: 'copy', hosts: ['claude'], nativeLane: true });

      const lockfilePath = path.join(tempDir, 'agents-universe.json');
      const lockfile = await fs.readJson(lockfilePath) as LockfileManifest;
      const canonical = 'skills/author-rule/SKILL.md';
      const legacyCanonical = 'skills/author_rule/SKILL.md';
      const current = '.claude/skills/author-rule/SKILL.md';
      const legacy = '.claude/skills/author_rule/SKILL.md';
      expect(lockfile.projections?.[current]?.canonical).toBe(canonical);
      lockfile.projections![legacy] = { ...lockfile.projections![current]!, canonical: legacyCanonical };
      lockfile.files[legacyCanonical] = { ...lockfile.files[canonical]!, projectedTo: [legacy] };
      await fs.writeJson(lockfilePath, lockfile);

      const report = await DoctorEngine.runDoctor(tempDir);
      const lines = [...report.issues, ...report.warnings].filter(line => line.includes(legacy));

      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatch(/^Missing .*projection /);
      expect(lines[0]).toContain(legacy);
      expect([...report.issues, ...report.warnings].some(line => line.includes('Stale projection'))).toBe(false);
    });

    // The missing path is judged by ITS OWN host's renderer. A survivor of the same canonical that belongs to another host says nothing about
    // whether the missing path is still current.
    it('asks the missing path\'s own host renderer, not the survivor\'s: a deleted current Claude copy stays missing though a Cline survivor exists', async () => {
      await installer.install('agent-factory', { targetDir: tempDir, method: 'copy', hosts: ['claude'], nativeLane: true });
      const scratchRoot = path.dirname(tempDir);
      const gone = '.claude/skills/author-skill/references/skill-attribution.md';
      const survivor = '.cline/rules/survivor-of-the-same-canonical.md';
      const lockfilePath = path.join(tempDir, 'agents-universe.json');
      const lockfile = await fs.readJson(lockfilePath) as LockfileManifest;
      const record = lockfile.projections![gone]!;
      expect(record.host).toBe('claude');
      await fs.outputFile(path.join(scratchRoot, survivor), 'survivor\n');
      lockfile.projections![survivor] = { ...record, host: 'cline' };
      await fs.writeJson(lockfilePath, lockfile);
      await fs.remove(path.join(scratchRoot, gone));

      const report = await DoctorEngine.runDoctor(tempDir);
      const hits = [...report.issues, ...report.warnings].filter(line => line.includes(gone));

      expect(hits).toHaveLength(1);
      expect(hits[0]).toMatch(/^Missing .*projection /);
      expect(hits[0]).not.toContain(survivor);
      expect([...report.issues, ...report.warnings].some(line => line.includes('Stale projection'))).toBe(false);
    });

    // When the missing path's renderer is unavailable (here: its record names no owner bundle, so nothing can be rendered), nothing is guessed.
    it('reports a missing path as missing when its own renderer is unavailable, though another projection of the canonical exists', async () => {
      await installer.install('agent-factory', { targetDir: tempDir, method: 'copy', hosts: ['claude'], nativeLane: true });
      const scratchRoot = path.dirname(tempDir);
      const gone = '.cline/rules/renamed-away.md';
      const survivor = '.claude/skills/author-skill/references/skill-attribution.md';
      const lockfilePath = path.join(tempDir, 'agents-universe.json');
      const lockfile = await fs.readJson(lockfilePath) as LockfileManifest;
      const record = lockfile.projections![survivor]!;
      expect(await fs.pathExists(path.join(scratchRoot, survivor))).toBe(true);
      lockfile.projections![gone] = { ...record, host: 'cline', owners: [] };
      await fs.writeJson(lockfilePath, lockfile);

      const report = await DoctorEngine.runDoctor(tempDir);
      const hits = [...report.issues, ...report.warnings].filter(line => line.includes(gone));

      expect(hits).toHaveLength(1);
      expect(hits[0]).toMatch(/^Missing .*projection /);
      expect([...report.issues, ...report.warnings].some(line => line.includes('Stale projection'))).toBe(false);
    });

    // ADR 0082: the attribution rule is projected under each bound factory Skill. Both copies are CURRENT; a deleted one is missing.
    it('classifies a deleted copy of a rule that two bound Skills carry as missing, never as superseded by the other copy', async () => {
      await installer.install('agent-factory', { targetDir: tempDir, method: 'copy', hosts: ['claude'], nativeLane: true });
      const skillsDir = path.join(path.dirname(tempDir), '.claude', 'skills');
      const gone = '.claude/skills/author-skill/references/skill-attribution.md';
      const kept = '.claude/skills/author-rule/references/skill-attribution.md';
      expect(await fs.pathExists(path.join(skillsDir, 'author-rule/references/skill-attribution.md'))).toBe(true);
      await fs.remove(path.join(skillsDir, 'author-skill/references/skill-attribution.md'));

      const report = await DoctorEngine.runDoctor(tempDir);
      const hits = [...report.issues, ...report.warnings].filter(line => line.includes(gone));

      expect(hits).toHaveLength(1);
      expect(hits[0]).toMatch(/^Missing .*projection /);
      expect(hits[0]).not.toContain(kept);
      expect([...report.issues, ...report.warnings].some(line => line.includes('Stale projection'))).toBe(false);
    });

    // When one owner's render fails, the paths that owner would have produced are unknown: the host did not render fully this run, so a
    // missing path of that host is Missing and is never called superseded because the owners that did render do not list it.
    it('reports a missing path as missing when its host failed to render for one owner, though another projection of the canonical exists', async () => {
      await installer.install('agent-factory', { targetDir: tempDir, method: 'copy', hosts: ['claude'], nativeLane: true });
      const skillsDir = path.join(path.dirname(tempDir), '.claude', 'skills');
      const gone = '.claude/skills/author-skill/references/skill-attribution.md';
      const kept = '.claude/skills/author-rule/references/skill-attribution.md';
      const lockfilePath = path.join(tempDir, 'agents-universe.json');
      const lockfile = await fs.readJson(lockfilePath) as LockfileManifest;
      // A second owner whose render succeeds and does not list the missing path; the factory's own render is the one that fails below.
      const record = lockfile.projections![gone]!;
      expect(record.host).toBe('claude');
      expect(record.owners).toContain('agent-factory');
      for (const projection of Object.values(lockfile.projections!)) {
        if (projection.host === 'claude' && !projection.owners.includes('software-engineering')) projection.owners = [...projection.owners, 'software-engineering'];
      }
      lockfile.installed!.bundles = [...lockfile.installed!.bundles, 'software-engineering'];
      await fs.writeJson(lockfilePath, lockfile);
      expect(await fs.pathExists(path.join(skillsDir, 'author-rule/references/skill-attribution.md'))).toBe(true);
      await fs.remove(path.join(skillsDir, 'author-skill/references/skill-attribution.md'));

      const original = ClaudeProjector.planCompoundProjection.bind(ClaudeProjector);
      const spy = vi.spyOn(ClaudeProjector, 'planCompoundProjection').mockImplementation(async (bundleDef, ...rest) => {
        if (bundleDef.name === 'agent-factory') throw new Error('the render of this owner fails');
        return original(bundleDef, ...rest);
      });
      try {
        const report = await DoctorEngine.runDoctor(tempDir);
        const hits = [...report.issues, ...report.warnings].filter(line => line.includes(gone));

        expect(spy.mock.calls.some(call => call[0].name === 'software-engineering')).toBe(true);
        expect(hits, hits.join(' | ')).toHaveLength(1);
        expect(hits[0]).toMatch(/^Missing .*projection /);
        expect(hits[0]).not.toContain(kept);
        expect([...report.issues, ...report.warnings].some(line => line.includes('Stale projection'))).toBe(false);
      } finally { spy.mockRestore(); }
    });

  });

  // ADR 0017 — renderer-backed projection freshness (drift + stale render).
  describe('renderer-backed projection freshness (ADR 0017)', () => {
    const clineRule = '.cline/rules/agents-universe-software-engineering.md';
    const bundleName = 'software-engineering';

    it('reports content drift when a managed projection was edited after installation', async () => {
      await installer.install(bundleName, { targetDir: tempDir, method: 'copy', fanout: ['cline'] });

      const projAbs = path.join(path.dirname(tempDir), clineRule);
      expect(await fs.pathExists(projAbs)).toBe(true);

      const original = await fs.readFile(projAbs, 'utf8');
      // Keep the managed marker intact: this is the blind spot the drift check closes.
      await fs.writeFile(projAbs, `${original}\n<!-- hand-edited, marker preserved -->\n`, 'utf8');

      const report = await DoctorEngine.runDoctor(tempDir);
      const drift = report.warnings.filter(w => w.includes('Content drift'));

      expect(drift).toHaveLength(1);
      expect(drift[0]).toContain(clineRule);
      expect(drift[0]).toContain('agents remove software-engineering');
      // Attribution: an edited file must not also be reported as an outdated render.
      expect(report.warnings.filter(w => w.includes('Outdated projection'))).toEqual([]);
    });

    it('reports an outdated projection when the recorded hash matches but the current render differs', async () => {
      await installer.install(bundleName, { targetDir: tempDir, method: 'copy', fanout: ['cline'] });

      const projAbs = path.join(path.dirname(tempDir), clineRule);
      const lockfilePath = path.join(tempDir, 'agents-universe.json');
      const { createHash } = await import('node:crypto');
      const sha256 = (value: string): string =>
        `sha256:${createHash('sha256').update(value).digest('hex')}`;

      // Model a projection produced by an OLDER renderer: the on-disk content differs
      // from the current render, while the recorded hash matches what is on disk — so
      // the drift check cannot see it either.
      const staleContent =
        '<!-- managed-by: agents-universe | profile: cline | canonical: rules/agents-universe-software-engineering.md | do not edit -->\n\n# Legacy coordinator rule\n';
      await fs.writeFile(projAbs, staleContent, 'utf8');

      const lockfile = await fs.readJson(lockfilePath) as LockfileManifest;
      lockfile.projections![clineRule].hash = sha256(staleContent);
      await fs.writeJson(lockfilePath, lockfile);

      const report = await DoctorEngine.runDoctor(tempDir);
      const outdated = report.warnings.filter(w => w.includes('Outdated projection'));

      expect(outdated).toHaveLength(1);
      expect(outdated[0]).toContain(clineRule);
      expect(outdated[0]).toContain('Run: agents remove software-engineering');
      expect(report.warnings.filter(w => w.includes('Content drift'))).toEqual([]);
      expect(report.warnings.filter(w => w.includes('Missing projection'))).toEqual([]);
    });

    it('reports no freshness warnings for a freshly projected workspace (no false positives)', async () => {
      await installer.install(bundleName, { targetDir: tempDir, method: 'copy', fanout: ['cline'] });

      const report = await DoctorEngine.runDoctor(tempDir);

      expect(report.valid).toBe(true);
      expect(report.warnings.filter(w => w.includes('Outdated projection'))).toEqual([]);
      expect(report.warnings.filter(w => w.includes('Content drift'))).toEqual([]);
    });

    it('skips the drift comparison for legacy projection records without a hash', async () => {
      await installer.install(bundleName, { targetDir: tempDir, method: 'copy', fanout: ['cline'] });

      const lockfilePath = path.join(tempDir, 'agents-universe.json');
      const lockfile = await fs.readJson(lockfilePath) as LockfileManifest;
      delete (lockfile.projections![clineRule] as { hash?: string }).hash;
      await fs.writeJson(lockfilePath, lockfile);

      const report = await DoctorEngine.runDoctor(tempDir);

      expect(report.warnings.filter(w => w.includes('Content drift'))).toEqual([]);
      expect(report.valid).toBe(true);
    });

    it('keeps compound-lane roles intact through a domain pseudo-bundle fanout (regression)', async () => {
      await installer.install(bundleName, { targetDir: tempDir, method: 'copy', fanout: ['cline'] });

      const roleAbs = path.join(path.dirname(tempDir), '.cline', 'agents', 'backend-architect.yml');
      const before = await fs.readFile(roleAbs, 'utf8');

      // `domain:engineering` cannot resolve to a bundle definition, so its Cline fanout
      // used to fall through to the generic lane and overwrite compound-owned roles with
      // a different renderer's output — leaving the recorded hash stale, so doctor then
      // reported permanent content drift after every `update --all`.
      await installer.install('domain:engineering', { targetDir: tempDir, method: 'copy', fanout: ['cline'] });

      expect(await fs.readFile(roleAbs, 'utf8')).toBe(before);

      const report = await DoctorEngine.runDoctor(tempDir);
      expect(report.warnings.filter(w => w.includes('Content drift'))).toEqual([]);
      expect(report.warnings.filter(w => w.includes('Outdated projection'))).toEqual([]);
    });
  });
});
