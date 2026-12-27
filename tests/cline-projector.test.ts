import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'yaml';
import { ClineProjector } from '../src/core/cline-projector.js';
import type { BundleDefinition, InstallScope, LockfileManifest } from '../src/core/types.js';

// ─ Plan 015 Step 2 / §0/C7: projected domain rules (.cline/rules/<rule-file>) ──
describe('Projected domain rules (Plan 015 Step 2)', () => {
  const bundle: BundleDefinition = {
    name: 'software-engineering',
    description: 'Software engineering bundle',
    orchestrator: 'orchestrator-engineering.md',
    agents: ['subagent-backend-architect.md'],
    skills: ['test-driven-development'],
  };

  const resolved = {
    targetBundle: 'software-engineering',
    agents: ['orchestrator-engineering.md', 'subagent-backend-architect.md'],
    skills: ['test-driven-development'],
    workflows: [],
    rules: ['GEMINI.md', 'git-guardrails.md', 'test-driven-development.md'],
  };

  const registryDir = path.resolve(process.cwd(), 'registry');

  it('projects agent-referenced rules into .cline/rules/ and skips host entrypoints', async () => {
    const artifacts = await ClineProjector.planCompoundProjection(bundle, 'project', resolved, registryDir);
    const rulePaths = artifacts.filter(a => a.relPath.startsWith('.cline/rules/')).map(a => a.relPath);

    expect(rulePaths).toContain('.cline/rules/git-guardrails.md');
    expect(rulePaths).toContain('.cline/rules/test-driven-development.md');
    expect(rulePaths).not.toContain('.cline/rules/GEMINI.md');
    expect(rulePaths).toContain('.cline/rules/agents-universe-software-engineering.md');
  });

  it('marks rule artifacts with kind "rule", canonical path, and a line-1 managed marker', async () => {
    const artifacts = await ClineProjector.planCompoundProjection(bundle, 'project', resolved, registryDir);
    const gitRule = artifacts.find(a => a.relPath === '.cline/rules/git-guardrails.md');

    expect(gitRule).toBeDefined();
    expect(gitRule!.kind).toBe('rule');
    expect(gitRule!.canonical).toBe('rules/git-guardrails.md');
    expect(gitRule!.managedMarker).toBe(true);
    expect(gitRule!.content!.split('\n')[0]).toBe(
      '<!-- managed-by: agents-universe | profile: cline | canonical: rules/git-guardrails.md | do not edit -->'
    );
    expect(gitRule!.content).toContain('# Persistent Rule: Git Guardrails & Safety Policy');
  });

  it('is deterministic and ignores a rule that is absent from registry/rules/', async () => {
    const withMissing = { ...resolved, rules: [...resolved.rules, 'not-a-real-rule.md'] };
    const first = await ClineProjector.planCompoundProjection(bundle, 'project', withMissing, registryDir);
    const second = await ClineProjector.planCompoundProjection(bundle, 'project', withMissing, registryDir);

    expect(first.map(a => a.relPath)).not.toContain('.cline/rules/not-a-real-rule.md');
    expect(second.map(a => `${a.relPath}:${a.content ?? ''}`)).toEqual(
      first.map(a => `${a.relPath}:${a.content ?? ''}`)
    );
  });
});

// ─ Plan 015 Step 6a / §0/C9: workflow-discoverability contract (catalog-wide) ──
describe('Workflow-discoverability contract (Plan 015 Step 6a)', () => {
  const registryDir = path.resolve(process.cwd(), 'registry');
  const manifest = JSON.parse(
    fs.readFileSync(path.join(registryDir, 'bundles.json'), 'utf8')
  ) as { bundles: Record<string, BundleDefinition> };

  const declaredWorkflows = (bundle: BundleDefinition): string[] => [
    ...(bundle.workflows || []).map(w => w.replace(/\.md$/i, '')),
    ...(bundle.skills || []).filter(s => s.startsWith('workflow-')),
  ];

  it('renders the workflow section iff the bundle declares workflow skills', () => {
    const bundles = Object.values(manifest.bundles);
    expect(bundles.length).toBeGreaterThan(0);

    for (const bundle of bundles) {
      const rule = ClineProjector.renderCoordinatorRule(bundle, 'project');
      if (declaredWorkflows(bundle).length > 0) {
        expect(rule, `${bundle.name} must advertise its workflow skills`).toContain(
          '### Installed Workflows & Workflow Skills'
        );
      } else {
        expect(rule, `${bundle.name} ships no workflows`).not.toContain(
          '### Installed Workflows & Workflow Skills'
        );
      }
    }
  });

  it('has no dangling workflow declarations (every declared workflow skill exists on disk)', () => {
    for (const bundle of Object.values(manifest.bundles)) {
      for (const name of declaredWorkflows(bundle)) {
        expect(
          fs.existsSync(path.join(registryDir, 'skills', name, 'SKILL.md')),
          `${bundle.name} declares missing workflow skill ${name}`
        ).toBe(true);
      }
    }
  });

  it('renders the coordinator rule deterministically', () => {
    const bundle = manifest.bundles['software-engineering'];
    expect(ClineProjector.renderCoordinatorRule(bundle, 'project')).toBe(
      ClineProjector.renderCoordinatorRule(bundle, 'project')
    );
  });
});

describe('Milestone 1: ClineProjector', () => {
  const sampleBundle: BundleDefinition = {
    name: 'software-engineering',
    description: 'Autonomous software engineering team',
    orchestrator: 'orchestrator-engineering.md',
    agents: [
      'subagent-backend-architect.md',
      'subagent-frontend-architect.md',
      'subagent-code-reviewer.md',
      'subagent-repo-index.md',
    ],
    skills: ['backend-api-design', 'architecture-design'],
    workflows: ['workflow-implement.md', 'workflow-review.md'],
    recommendedAddons: ['mobile-development', 'frontend-engineering'],
  };

  describe('Team Manifest generation', () => {
    it('generates deterministic Team Manifest YAML matching schema', () => {
      const manifestYaml = ClineProjector.renderTeamManifest(sampleBundle, 'project');
      const parsed = yaml.parse(manifestYaml);

      expect(parsed.schemaVersion).toBe(1);
      expect(parsed.bundle).toBe('software-engineering');
      expect(parsed.scope).toBe('project');
      expect(parsed.coordinator).toEqual({
        name: 'orchestrator-engineering',
        canonicalPath: 'agents/orchestrator-engineering.md',
      });
      expect(parsed.roles).toEqual([
        { name: 'subagent-backend-architect', canonicalPath: 'agents/subagent-backend-architect.md' },
        { name: 'subagent-frontend-architect', canonicalPath: 'agents/subagent-frontend-architect.md' },
        { name: 'subagent-code-reviewer', canonicalPath: 'agents/subagent-code-reviewer.md' },
        { name: 'subagent-repo-index', canonicalPath: 'agents/subagent-repo-index.md' },
      ]);
      // Deterministically sorted skills & workflows
      expect(parsed.skills).toEqual(['architecture-design', 'backend-api-design']);
      expect(parsed.workflows).toEqual(['workflow-implement.md', 'workflow-review.md']);
      expect(parsed.recommendedAddons).toEqual(['mobile-development', 'frontend-engineering']);
      expect(parsed.activation).toEqual({
        preferred: 'named-team',
        fallbacks: ['adaptive-session', 'single-orchestrator'],
      });
    });

    it('produces byte-identical repeat renders', () => {
      const render1 = ClineProjector.renderTeamManifest(sampleBundle, 'project');
      const render2 = ClineProjector.renderTeamManifest(sampleBundle, 'project');
      expect(render1).toBe(render2);
    });

    it('handles bundles with no recommended addons or no subagents gracefully', () => {
      const minimalBundle: BundleDefinition = {
        name: 'minimal-bundle',
        description: 'Minimal bundle',
        orchestrator: 'orchestrator-minimal.md',
      };
      const manifestYaml = ClineProjector.renderTeamManifest(minimalBundle, 'global');
      const parsed = yaml.parse(manifestYaml);

      expect(parsed.bundle).toBe('minimal-bundle');
      expect(parsed.scope).toBe('global');
      expect(parsed.roles).toEqual([]);
      expect(parsed.skills).toEqual([]);
      expect(parsed.workflows).toEqual([]);
      expect(parsed.recommendedAddons).toEqual([]);
    });
  });

  describe('Configured Agent (.yml) rendering', () => {
    it('emits Cline configured-agent YAML with name/description frontmatter, stripped Antigravity keys, marker, and runtime note', () => {
      const canonicalAgent = `---
name: backend-architect
description: Expert backend architect
tools:
  - Read
  - Edit
  - Bash
permissionMode: default
hooks:
  PreToolUse: check
version: 1.0.0
---
You are a specialized backend architect.
Always design clean APIs.
`;

      const rendered = ClineProjector.renderConfiguredAgent(
        canonicalAgent,
        'agents/subagent-backend-architect.md'
      );

      // Must have YAML frontmatter
      expect(rendered).toMatch(/^---\r?\n/);
      const parts = rendered.split(/---\r?\n/);
      const frontmatter = yaml.parse(parts[1]);

      expect(frontmatter.name).toBe('backend-architect');
      expect(frontmatter.description).toBe('Expert backend architect');
      expect(frontmatter.tools).toBeUndefined();
      expect(frontmatter.permissionMode).toBeUndefined();
      expect(frontmatter.hooks).toBeUndefined();
      expect(frontmatter.version).toBeUndefined();

      // Body contains managed marker and runtime note
      const body = parts.slice(2).join('---');
      expect(body).toContain('<!-- managed-by: agents-universe | profile: cline | canonical: agents/subagent-backend-architect.md | do not edit -->');
      expect(body).toContain('## Cline runtime note');
      expect(body).toContain('Always design clean APIs.');
    });

    it('projects the canonical per-agent skills list into the frontmatter skills field (Plan 026 Step 4)', () => {
      const canonicalAgent = `---
name: backend-architect
description: Expert backend architect
skills:
  - backend-api-design
  - database-design
version: 1.0.0
---
You are a specialized backend architect.
`;
      const rendered = ClineProjector.renderConfiguredAgent(
        canonicalAgent,
        'agents/subagent-backend-architect.md'
      );
      const parts = rendered.split(/---\r?\n/);
      const frontmatter = yaml.parse(parts[1]);
      expect(frontmatter.skills).toEqual(['backend-api-design', 'database-design']);
    });

    it('omits the skills field entirely when the canonical agent declares no skills', () => {
      const canonicalAgent = `---
name: backend-architect
description: Expert backend architect
---
No skills here.
`;
      const rendered = ClineProjector.renderConfiguredAgent(
        canonicalAgent,
        'agents/subagent-backend-architect.md'
      );
      const parts = rendered.split(/---\r?\n/);
      const frontmatter = yaml.parse(parts[1]);
      expect(frontmatter.skills).toBeUndefined();
    });

    it('strips the subagent- prefix from the frontmatter name (ADR 0013 decision 2)', () => {
      const canonicalAgent = `---
name: subagent-marketing-growth-strategist
description: Growth funnel architecture specialist
---
Build funnels.
`;
      const rendered = ClineProjector.renderConfiguredAgent(
        canonicalAgent,
        'agents/subagent-marketing-growth-strategist.md'
      );
      const parts = rendered.split(/---\r?\n/);
      const frontmatter = yaml.parse(parts[1]);
      expect(frontmatter.name).toBe('marketing-growth-strategist');
    });

    it('throws when canonical agent lacks frontmatter (configured agents require a name)', () => {
      expect(() =>
        ClineProjector.renderConfiguredAgent('No frontmatter here.', 'agents/broken.md')
      ).toThrow(/missing YAML frontmatter/i);
    });
  });

  describe('Workflow projection rendering', () => {
    it('slugifies the frontmatter name and keeps the human title in description', () => {
      const canonicalWorkflow = `---
name: "Digital Agency Full-Funnel Campaign Orchestration"
description: "End-to-end cross-functional campaign workflow."
bundle: "digital-agency"
---
# Workflow body
Execute phases.
`;
      const slug = ClineProjector.workflowSlug(
        canonicalWorkflow,
        'workflows/workflow-agency-full-campaign.md'
      );
      expect(slug).toBe('digital-agency-full-funnel-campaign-orchestration');

      const rendered = ClineProjector.renderWorkflowProjection(
        canonicalWorkflow,
        'workflows/workflow-agency-full-campaign.md'
      );
      const parts = rendered.split(/---\r?\n/);
      const frontmatter = yaml.parse(parts[1]);
      expect(frontmatter.name).toBe('digital-agency-full-funnel-campaign-orchestration');
      expect(frontmatter.description).toBe('End-to-end cross-functional campaign workflow.');
      expect(frontmatter.bundle).toBeUndefined();

      const body = parts.slice(2).join('---');
      expect(body).toContain('<!-- managed-by: agents-universe | profile: cline | canonical: workflows/workflow-agency-full-campaign.md | do not edit -->');
      expect(body).toContain('# Workflow body');
    });

    it('falls back to slugified filename when frontmatter name is missing', () => {
      const canonicalWorkflow = `---
description: "No name field here."
---
Body.
`;
      const slug = ClineProjector.workflowSlug(
        canonicalWorkflow,
        'workflows/workflow-review.md'
      );
      expect(slug).toBe('workflow-review');
    });

    it('slugifyWorkflowName collapses separators and trims dashes', () => {
      expect(ClineProjector.slugifyWorkflowName('  A  B -- C__D  ')).toBe('a-b-c-d');
      expect(ClineProjector.slugifyWorkflowName('--edge--case--')).toBe('edge-case');
    });
  });

  describe('Skill SKILL.md rendering', () => {
    it('preserves valid frontmatter and inserts managed marker after frontmatter', () => {
      const canonicalSkill = `---
name: backend-api-design
description: Guidelines for building REST/GraphQL APIs
version: 1.0.0
---
# Backend API Design Guide
Follow REST standards.
`;

      const rendered = ClineProjector.renderSkillMd(
        canonicalSkill,
        'skills/backend-api-design/SKILL.md'
      );

      expect(rendered).toMatch(/^---\r?\n/);
      const parts = rendered.split(/---\r?\n/);
      const frontmatter = yaml.parse(parts[1]);
      expect(frontmatter.name).toBe('backend-api-design');
      expect(frontmatter.description).toBe('Guidelines for building REST/GraphQL APIs');

      const body = parts.slice(2).join('---');
      expect(body).toContain('<!-- managed-by: agents-universe | profile: cline | canonical: skills/backend-api-design/SKILL.md | do not edit -->');
      expect(body).toContain('# Backend API Design Guide');
    });
  });

  describe('Planning Dialogue Loop rendering (Plan 012 / ADR 0014)', () => {
    const planningBundle: BundleDefinition = {
      name: 'digital-agency',
      description: 'Full-service digital product agency powered by the AstrolabsAI persona team',
      orchestrator: 'orchestrator-digital-agency.md',
      agents: [
        'subagent-marketing-growth-strategist.md',
        'subagent-marketing-content-strategist.md',
        'subagent-marketing-creative-designer.md',
        'subagent-marketing-conversion-specialist.md',
        'subagent-marketing-campaign-specialist.md',
      ],
      skills: ['handoff'],
      workflows: ['workflow-agency-full-campaign.md'],
      planningLoop: {
        enabled: true,
        budget: { maxPlanningRounds: 2, maxPeerExchangesPerPair: 2, summaryWordCap: 150, maxIterations: 8 },
        sidekicks: { max: 2 },
      },
      personaAliases: {
        'chris-director': 'orchestrator-digital-agency',
        'ava-manager': 'subagent-marketing-growth-strategist',
        'kaan-copy': 'subagent-marketing-conversion-specialist',
        'jamileh-design': 'subagent-marketing-creative-designer',
        'yavuz-content': 'subagent-marketing-content-strategist',
        'jale-social': 'subagent-marketing-campaign-specialist',
      },
    };

    it('renders the Subagent-First Delegation Policy and Planning Dialogue Loop for planning-loop bundles', () => {
      const rule = ClineProjector.renderCoordinatorRule(planningBundle, 'project');

      expect(rule).toContain('Subagent-First Delegation Policy');
      expect(rule).toContain('Planning Dialogue Loop');
      expect(rule).toContain('Phase 0 — User Alignment');
      expect(rule).toContain('/grill-me');
      expect(rule).toContain('/grill-with-docs');
      expect(rule).toContain('Phase 0.5 — Sidekick Clarification');
      expect(rule).toContain('Phase 1 — Specialist Council');
      expect(rule).toContain('Phase 2 — Delegation Map');
      // Consultation Budget numbers rendered from the bundle declaration
      expect(rule).toContain('max 2');
      expect(rule).toContain('150 words');
      expect(rule).toContain('maxIterations: 8');
      // Persona → spawnable tool map
      expect(rule).toContain('ava-manager');
      expect(rule).toContain('subagent_marketing_growth_strategist');
    });

    it('removes the soft self-execution escape hatch for planning-loop bundles', () => {
      const rule = ClineProjector.renderCoordinatorRule(planningBundle, 'project');
      expect(rule).not.toContain('when available');
    });

    it('keeps non-planning-loop bundle rules byte-identical (regression guarantee)', () => {
      const disabled = ClineProjector.renderCoordinatorRule(
        { ...sampleBundle, planningLoop: { enabled: false } },
        'project'
      );
      const absent = ClineProjector.renderCoordinatorRule(sampleBundle, 'project');
      expect(disabled).toBe(absent);
    });

    it('emits planningLoop and personas into the Team Manifest when enabled', () => {
      const parsed = yaml.parse(ClineProjector.renderTeamManifest(planningBundle, 'project')) as Record<string, any>;

      expect(parsed.planningLoop).toEqual({
        enabled: true,
        mode: 'subagent-first',
        budget: { maxPlanningRounds: 2, maxPeerExchangesPerPair: 2, summaryWordCap: 150, maxIterations: 8 },
        sidekicks: { max: 2 },
      });
      expect(parsed.personas).toEqual(
        expect.arrayContaining([
          { persona: 'ava-manager', role: 'subagent-marketing-growth-strategist' },
          { persona: 'chris-director', role: 'orchestrator-digital-agency' },
        ])
      );
      expect(parsed.personas).toHaveLength(6);
    });

    it('omits planningLoop and personas from the Team Manifest when not enabled', () => {
      const parsed = yaml.parse(ClineProjector.renderTeamManifest(sampleBundle, 'project')) as Record<string, any>;
      expect(parsed.planningLoop).toBeUndefined();
      expect(parsed.personas).toBeUndefined();
    });

    it('emits maxIterations in configured-agent .yml: bundle default applies, canonical frontmatter wins', () => {
      const canonicalAgent = `---
name: subagent-marketing-growth-strategist
description: Growth funnel architecture specialist
---
You are a growth strategist.
`;

      // No canonical maxIterations -> bundle budget default (8)
      const defaulted = ClineProjector.renderConfiguredAgent(
        canonicalAgent,
        'agents/subagent-marketing-growth-strategist.md',
        8
      );
      const defaultedFm = yaml.parse(defaulted.split(/---\r?\n/)[1]) as Record<string, any>;
      expect(defaultedFm.maxIterations).toBe(8);

      // Canonical frontmatter is the single source of truth when present
      const canonical = canonicalAgent.replace(
        'description: Growth funnel architecture specialist',
        'description: Growth funnel architecture specialist\nmaxIterations: 4'
      );
      const withCanonical = ClineProjector.renderConfiguredAgent(
        canonical,
        'agents/subagent-marketing-growth-strategist.md',
        8
      );
      const withCanonicalFm = yaml.parse(withCanonical.split(/---\r?\n/)[1]) as Record<string, any>;
      expect(withCanonicalFm.maxIterations).toBe(4);

      // No default provided -> key absent (backward compatible)
      const plain = ClineProjector.renderConfiguredAgent(canonicalAgent, 'agents/subagent-marketing-growth-strategist.md');
      const plainFm = yaml.parse(plain.split(/---\r?\n/)[1]) as Record<string, any>;
      expect(plainFm.maxIterations).toBeUndefined();
    });
  });
describe('Planner-Orchestrator rendering (Plan 013 / ADR 0015)', () => {
    const plannerOrchBundle: BundleDefinition = {
      name: 'software-engineering',
      description: 'Software engineering bundle',
      orchestrator: 'orchestrator-engineering.md',
      agents: ['subagent-backend-architect.md', 'subagent-frontend-engineer.md', 'subagent-qa-engineer.md'],
      skills: ['test-driven-development', 'backend-api-design'],
      workflows: ['workflow-implement.md'],
      planningLoop: { enabled: true, mode: 'planner-orchestrator' },
    };

    it('renders the Planner-Orchestrator Policy, Planning Aid Boundary, and delegation map', () => {
      const rule = ClineProjector.renderCoordinatorRule(plannerOrchBundle, 'project');

      expect(rule).toContain('Planner-Orchestrator Policy');
      expect(rule).toContain('Planner-Orchestrator Delegation Policy');
      expect(rule).toContain('Planning Aid Boundary');
      expect(rule).toContain('Phase 0 — User Alignment');
      expect(rule).toContain('A job with one result that one specialist can make alone takes the short path, which skips that consultation and the wait for a yes to the map, and nothing else; in doubt, consult.');
      expect(rule).toContain('/grill-me');
      expect(rule).toContain('/grill-with-docs');
      // Plan 024 S1: the map is composed from the read-only consult, never solo; no planning-spawn ban
      expect(rule).toContain('Phase 2 — Delegation Map');
      expect(rule).not.toContain('solo-composed');
      expect(rule).not.toMatch(/not spawn specialists during planning/i);
      expect(rule).toContain('consulted read-only');
      expect(rule).toContain('PROVISIONAL answers');
      expect(rule).toContain('defer it to the delegation map');
    });

    it('does NOT contain Sidekick, Specialist Council, Consultation Budget, or maxIterations', () => {
      const rule = ClineProjector.renderCoordinatorRule(plannerOrchBundle, 'project');

      expect(rule).not.toContain('Sidekick');
      expect(rule).not.toContain('Specialist Council');
      expect(rule).not.toContain('Consultation Budget');
      expect(rule).not.toContain('maxIterations');
    });

    it('removes the soft escape hatch ("when available") for planner-orchestrator bundles', () => {
      const rule = ClineProjector.renderCoordinatorRule(plannerOrchBundle, 'project');
      expect(rule).not.toContain('when available');
    });

    it('migration regression: mode absent === subagent-first (byte-identical)', () => {
      // A bundle with planningLoop enabled but no mode declared renders subagent-first
      const explicit: BundleDefinition = {
        ...plannerOrchBundle,
        planningLoop: { enabled: true, mode: 'subagent-first', budget: { maxPlanningRounds: 2, maxPeerExchangesPerPair: 2, summaryWordCap: 150, maxIterations: 8 }, sidekicks: { max: 2 } },
      };
      const implicit: BundleDefinition = {
        ...plannerOrchBundle,
        planningLoop: { enabled: true, budget: { maxPlanningRounds: 2, maxPeerExchangesPerPair: 2, summaryWordCap: 150, maxIterations: 8 }, sidekicks: { max: 2 } },
      };
      const explicitRule = ClineProjector.renderCoordinatorRule(explicit, 'project');
      const implicitRule = ClineProjector.renderCoordinatorRule(implicit, 'project');
      expect(explicitRule).toBe(implicitRule);
    });

    it('unflagged bundle rules stay byte-identical (regression guarantee)', () => {
      const current = ClineProjector.renderCoordinatorRule(sampleBundle, 'project');
      expect(current).toContain('when available');
      expect(current).not.toContain('Subagent-First');
      expect(current).not.toContain('Planner-Orchestrator');
    });

    it('manifest emits planningLoop with mode and no budget/sidekicks keys', () => {
      const manifest = yaml.parse(ClineProjector.renderTeamManifest(plannerOrchBundle, 'project')) as Record<string, any>;

      expect(manifest.planningLoop).toEqual({
        enabled: true,
        mode: 'planner-orchestrator',
      });
      expect(manifest.planningLoop.budget).toBeUndefined();
      expect(manifest.planningLoop.sidekicks).toBeUndefined();
    });

    it('configured-agent .yml for planner-orchestrator bundle has no maxIterations default', () => {
      const canonicalAgent = `---
name: subagent-backend-architect
description: Backend architect
---
You are a backend architect.
`;
      // planner-orchestrator bundle has no budget → defaultMaxIterations is undefined
      const rendered = ClineProjector.renderConfiguredAgent(
        canonicalAgent,
        'agents/subagent-backend-architect.md',
        undefined // planner-orchestrator has no budget
      );
      const fm = yaml.parse(rendered.split(/---\r?\n/)[1]) as Record<string, any>;
      expect(fm.maxIterations).toBeUndefined();
    });
  });

  describe('planCompoundProjection', () => {
    it('generates the ADR 0013 artifact set: plugin.json Agent Plugin manifest, .cline/agents/*.yml, .cline/rules/, .cline/workflows/, skills in package, team manifest', async () => {
      const resolved = {
        agents: ['subagent-backend-architect.md'],
        skills: ['backend-api-design'],
        workflows: ['workflow-implement.md'],
        rules: [],
      };
      const registryDir = 'registry';
      const artifacts = await ClineProjector.planCompoundProjection(
        sampleBundle,
        'project',
        resolved,
        registryDir
      );

      // Agent Plugin manifest (.agents/plugins/<bundle>/plugin.json, agent-plugins.org schema)
      const manifestArtifact = artifacts.find(a => a.kind === 'plugin-manifest');
      expect(manifestArtifact).toBeDefined();
      expect(manifestArtifact?.relPath).toBe('.agents/plugins/software-engineering/plugin.json');
      expect(manifestArtifact?.managedMarker).toBe(false);

      const parsedManifest = JSON.parse(manifestArtifact!.content!);
      expect(parsedManifest.$schema).toBe('https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
      expect(parsedManifest.name).toBe('software-engineering');
      expect(parsedManifest.version).toBe('1.0.0');
      expect(parsedManifest.description).toBe('Autonomous software engineering team');
      expect(parsedManifest.cline).toBeUndefined();

      // No legacy package.json projection
      expect(artifacts.find(a => a.relPath.endsWith('/package.json'))).toBeUndefined();

      // Configured agent role -> .cline/agents/backend-architect.yml (subagent- prefix stripped)
      const roleArtifact = artifacts.find(a => a.kind === 'role');
      expect(roleArtifact?.relPath).toBe('.cline/agents/backend-architect.yml');
      expect(roleArtifact?.canonical).toBe('agents/subagent-backend-architect.md');
      expect(roleArtifact?.managedMarker).toBe(true);

      // Skill artifact stays inside the Agent Plugin package (portability lane)
      const skillArtifact = artifacts.find(a => a.kind === 'skill');
      expect(skillArtifact?.relPath).toContain('.agents/plugins/software-engineering/skills/backend-api-design/');

      // Coordinator rule -> .cline/rules/
      const ruleArtifact = artifacts.find(a => a.kind === 'rule');
      expect(ruleArtifact?.relPath).toBe('.cline/rules/agents-universe-software-engineering.md');
      expect(ruleArtifact?.managedMarker).toBe(true);

      // Workflows -> .cline/workflows/<slug>.md (kind workflow, slugified)
      const workflowArtifacts = artifacts.filter(a => a.kind === 'workflow');
      for (const wf of workflowArtifacts) {
        expect(wf.relPath).toMatch(/^\.cline\/workflows\/[a-z0-9-]+\.md$/);
        expect(wf.managedMarker).toBe(true);
        const wfFrontmatter = yaml.parse(wf.content!.split(/---\r?\n/)[1]);
        expect(wfFrontmatter.name).toBeTruthy();
      }

      // Team manifest artifact target path (unchanged vendor-namespace location)
      const teamManifestArtifact = artifacts.find(a => a.kind === 'team-manifest');
      expect(teamManifestArtifact?.relPath).toBe('.agents/plugins/software-engineering/agents-universe/teams/software-engineering.yaml');
    });

    it('names the projected .cline/agents/*.yml path in the coordinator roster (Plan 016 post-gate)', async () => {
      const resolved = {
        agents: ['subagent-backend-architect.md'],
        skills: ['backend-api-design'],
        workflows: ['workflow-implement.md'],
        rules: [],
      };
      const artifacts = await ClineProjector.planCompoundProjection(
        sampleBundle,
        'project',
        resolved,
        'registry'
      );
      const rule = artifacts.find(a => a.relPath === '.cline/rules/agents-universe-software-engineering.md');
      expect(rule?.content).toBeDefined();
      const content = rule!.content!;

      expect(content).toContain('### Installed Specialist Roles');
      // Host projection first, canonical definition second — the same dual-path shape the
      // "Installed Workflows & Workflow Skills" section below it uses.
      const rosterLines = content.split('\n').filter(line => line.startsWith('- **subagent-'));
      expect(rosterLines.length).toBeGreaterThan(0);
      expect(rosterLines).toContain(
        '- **subagent-backend-architect**: `.cline/agents/backend-architect.yml` | `.agents/agents/subagent-backend-architect.md`'
      );
      for (const line of rosterLines) {
        expect(line).toMatch(
          /^- \*\*subagent-[a-z-]+\*\*: `\.cline\/agents\/[a-z-]+\.yml` \| `\.agents\/agents\/subagent-[a-z-]+\.md`$/
        );
      }
      // No line may point straight at the canonical path: under `.cline/agents/` that file name does not exist.
      expect(rosterLines.some(line => /^[^:]+: `\.agents\/agents\//.test(line))).toBe(false);
    });
  });

  describe('Backward compatibility of LockfileManifest without projections', () => {
    it('handles legacy lockfile manifest without projections field', () => {
      const legacyLockfile: LockfileManifest = {
        $schema: 'https://github.com/NeoAnthropocene/agents-universe/schema/lockfile.json',
        version: 1,
        installed: {
          bundles: ['software-engineering'],
          agents: ['orchestrator-engineering.md'],
          skills: [],
          workflows: [],
        },
        files: {
          'agents/orchestrator-engineering.md': {
            hash: 'abc123hash',
            bundle: 'software-engineering',
            installedAt: '2026-08-14T00:00:00.000Z',
            projectedTo: ['.cline/agents/orchestrator-engineering.md'],
          },
        },
      };

      expect(legacyLockfile.projections).toBeUndefined();
      expect(legacyLockfile.files['agents/orchestrator-engineering.md'].projectedTo).toBeDefined();
    });
  });
});
