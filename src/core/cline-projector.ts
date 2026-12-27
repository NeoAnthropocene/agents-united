import yaml from 'yaml';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import {
  listNativePlugins,
  nativePluginSource,
  nativeRoleSource,
  nativeRuleSource,
  nativeSkillSource,
  nativeWorkflowSource,
  renderNativePlugin,
  renderNativeRole,
  renderNativeRule,
  renderNativeSkill,
  renderNativeWorkflow,
} from './native-package.js';
import type {
  AgentPluginManifest,
  BundleDefinition,
  ClineTeamManifest,
  InstallScope,
  PlanningLoopMode,
  ProjectionKind,
  ResolvedAssets,
} from './types.js';
import { hostSections } from './host-sections.js';
import { isRelativeTarget, rewriteMarkdownLinks } from './markdown-links.js';
import { isMaintainerOnlySkillPath } from './skill-folder.js';
import { companionPathRule, renderSkillFallback, skillActivationPaths } from './skill-fallback.js';

/**
 * What a workflow projection needs to name the supporting files of its skill (ADR 0016 decision 6 amendment). A workflow is one
 * markdown file with no folder of its own, so a relative link in it points nowhere; the install holds the same skill folder under
 * `.agents/skills/<name>/`, and that is the path the projection names.
 */
export interface WorkflowSkillFiles {
  /** The skill's folder name under `registry/skills/`. */
  skillName: string;
  /** The files an install carries for the skill, POSIX paths relative to the skill folder (the maintainer-only `evals/` is not among them). */
  files: readonly string[];
  /** The install scope. A project install is named from the project root; a global one by absolute path. */
  scope: InstallScope;
  /** The directory the install is rooted at (the home directory for a global install). Read only for the global scope; defaults to the home directory. */
  root?: string;
}

export interface PlannedClineArtifact {
  kind: ProjectionKind;
  canonical?: string;
  relPath: string; // posix root-relative path
  content?: string;
  sourceFilePath?: string; // for byte-for-byte binary/resource copy
  managedMarker: boolean;
  /** A native-only file with no canonical asset, still owned by the bundle that installs it (see `PlannedProjectionArtifact`). */
  ownedByBundle?: boolean;
}

export class ClineProjector {
  /**
   * Managed marker inserted after YAML frontmatter in every rendered artifact.
   */
  private static marker(canonicalRelPath: string): string {
    const normCanonical = canonicalRelPath.replace(/\\/g, '/');
    return `<!-- managed-by: agents-universe | profile: cline | canonical: ${normCanonical} | do not edit -->`;
  }

  private static runtimeNote = `## Cline runtime note\n\nUse the equivalent capabilities available in this Cline session. Canonical tool names describe\nintent and may differ from Cline's runtime tool names. For delegation, prefer the configured\nsubagent_* agent tools (projected under .cline/agents/), then session subagents; otherwise\ncomplete the role in the main session.`;

  /**
   * Strip the canonical `subagent-` prefix. Cline prefixes configured-agent tool
   * names with `subagent_` itself, so keeping the prefix would produce names like
   * `subagent_subagent_marketing_growth_strategist`.
   */
  static stripSubagentPrefix(name: string): string {
    return name.trim().replace(/^subagent-/, '');
  }

  /**
   * Slugify a workflow display name into a usable slash-command name
   * (e.g. "Digital Agency Full-Funnel Campaign Orchestration" -> "digital-agency-full-funnel-campaign-orchestration").
   */
  static slugifyWorkflowName(name: string): string {
    return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  }

  /**
   * Render a Cline Configured Agent definition (.cline/agents/<role>.yml) from
   * canonical agent markdown content. Cline 3.x consumes YAML files with
   * frontmatter (name, description) and treats the body as the agent system prompt.
   */
  static renderConfiguredAgent(canonicalContent: string, canonicalRelPath: string, defaultMaxIterations?: number): string {
    const match = canonicalContent.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!match) {
      throw new Error(`Canonical agent ${canonicalRelPath} is missing YAML frontmatter.`);
    }

    let parsed: Record<string, unknown> = {};
    try {
      parsed = (yaml.parse(match[1]) as Record<string, unknown>) || {};
    } catch {
      parsed = {};
    }

    const baseName = canonicalRelPath.replace(/\\/g, '/').split('/').pop() ?? '';
    const rawName = typeof parsed.name === 'string' && parsed.name.trim().length > 0
      ? parsed.name.trim()
      : baseName.replace(/\.md$/i, '');
    const cleanFrontmatter: Record<string, unknown> = {
      name: this.stripSubagentPrefix(rawName),
    };
    if (typeof parsed.description === 'string' && parsed.description.trim().length > 0) {
      cleanFrontmatter.description = parsed.description.trim();
    }
    // ADR 0014 — canonical frontmatter is the single source of truth; the bundle
    // Consultation Budget `maxIterations` is only a default when frontmatter omits it.
    if (typeof parsed.maxIterations === 'number') {
      cleanFrontmatter.maxIterations = parsed.maxIterations;
    } else if (typeof defaultMaxIterations === 'number') {
      cleanFrontmatter.maxIterations = defaultMaxIterations;
    }
    // Plan 026 Step 4 (ADR 0023 decision 4) — the canonical per-agent skills list projects
    // 1:1 into the Configured Agent's `skills:` field. Verified against cline/cline PR #9502
    // (merged 2026-02-24, shipped by 3.0.65): `SubagentRunner.run()` uses this list only to
    // FILTER `getAvailableSkills()` down to the named subset before it enters
    // `SystemPromptContext` — it scopes discovery, it does not preload full SKILL.md bodies —
    // so this is a `mapped` disposition (registry/translation-ledger.json), not a preload risk.
    if (Array.isArray(parsed.skills)) {
      const skills = parsed.skills.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
      if (skills.length > 0) {
        cleanFrontmatter.skills = skills;
      }
    }

    const frontmatterStr = yaml.stringify(cleanFrontmatter).trim();
    // ADR 0079: the sections of other hosts leave the body here, and a body that is not well formed is refused.
    const bodyStr = hostSections(match[2], 'cline').trim();

    return `---\n${frontmatterStr}\n---\n${this.marker(canonicalRelPath)}\n\n${this.runtimeNote}\n\n${bodyStr}\n`;
  }

  /**
   * Derive the slash-command slug for a workflow from its frontmatter name,
   * falling back to the canonical filename. Kept separate from the renderer so the
   * projection filename and the frontmatter `name` are guaranteed to match.
   */
  static workflowSlug(canonicalContent: string, canonicalRelPath: string): string {
    const match = canonicalContent.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    let humanName: string | undefined;
    if (match) {
      try {
        const parsed = (yaml.parse(match[1]) as Record<string, unknown>) || {};
        if (typeof parsed.name === 'string' && parsed.name.trim().length > 0) {
          humanName = parsed.name.trim();
        }
      } catch {
        // fall through to filename fallback
      }
    }
    const baseName = canonicalRelPath.replace(/\\/g, '/').split('/').pop() ?? '';
    return this.slugifyWorkflowName(humanName ?? baseName.replace(/\.md$/i, ''));
  }

  /**
   * Render a Cline workflow projection (.cline/workflows/<slug>.md). The frontmatter
   * `name` is slugified so the workflow surfaces as a usable /<slug> command; the
   * human-readable title stays in `description` and the untouched body.
   *
   * With `skillFiles`, a relative link in the body to a file the install carries next to `SKILL.md` is replaced by the backticked
   * path of that file (see {@link WorkflowSkillFiles}); without it, or with nothing to replace, the output is byte-identical.
   */
  static renderWorkflowProjection(canonicalContent: string, canonicalRelPath: string, skillFiles?: WorkflowSkillFiles): string {
    const slug = this.workflowSlug(canonicalContent, canonicalRelPath);
    const match = canonicalContent.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    let description: string | undefined;
    if (match) {
      try {
        const parsed = (yaml.parse(match[1]) as Record<string, unknown>) || {};
        if (typeof parsed.description === 'string' && parsed.description.trim().length > 0) {
          description = parsed.description.trim();
        }
      } catch {
        // description stays undefined
      }
    }

    const cleanFrontmatter: Record<string, unknown> = { name: slug };
    if (description) cleanFrontmatter.description = description;

    const frontmatterStr = yaml.stringify(cleanFrontmatter).trim();
    const trimmedBody = match ? match[2].trim() : canonicalContent.trim();
    const bodyStr = skillFiles ? this.nameSkillFiles(trimmedBody, skillFiles) : trimmedBody;

    return `---\n${frontmatterStr}\n---\n${this.marker(canonicalRelPath)}\n\n${bodyStr}\n`;
  }

  /**
   * Replace each relative link to a file the install carries with the backticked path of that file. A link to anything else (a URL, an
   * anchor, a file the install does not carry, `evals/`) stays as written. A link whose text only repeats its target becomes the path
   * alone; otherwise the text stays and the path follows it in parentheses.
   */
  private static nameSkillFiles(body: string, skill: WorkflowSkillFiles): string {
    const carried = new Set(skill.files);
    return rewriteMarkdownLinks(body, link => {
      if (!isRelativeTarget(link.target)) return undefined;
      const rel = path.posix.normalize(link.target.split('#')[0]);
      if (!carried.has(rel)) return undefined;
      const named = `\`${this.skillFilePath(skill, rel)}\``;
      const label = link.label.trim();
      return label === '' || label === link.target || label === rel ? named : `${label} (${named})`;
    });
  }

  /**
   * Where a skill's file sits in the install's canonical store. Cline reads a relative path against the working directory of its
   * process and does not expand `~` (observed in the source of CLI 3.0.68), so a global install, whose workflow file is read from any
   * project, is named by absolute path, with forward slashes (valid on every platform, and no backslash for a model to mangle).
   */
  private static skillFilePath(skill: WorkflowSkillFiles, rel: string): string {
    const local = `.agents/skills/${skill.skillName}/${rel}`;
    if (skill.scope !== 'global') return local;
    const root = (skill.root ?? os.homedir()).replace(/\\/g, '/').replace(/\/+$/, '');
    return `${root}/${local}`;
  }

  /** The files an install carries for a skill: every file of its folder but the maintainer-only ones, POSIX paths relative to the folder, sorted. */
  private static async listSkillFiles(skillDir: string): Promise<string[]> {
    const entries = await fs.readdir(skillDir, { recursive: true, withFileTypes: true });
    return entries
      .filter(entry => entry.isFile())
      .map(entry => path.relative(skillDir, path.join(entry.parentPath || skillDir, entry.name)).replace(/\\/g, '/'))
      .filter(rel => !isMaintainerOnlySkillPath(rel))
      .sort();
  }

  /**
   * Render a Cline SKILL.md preserving frontmatter and placing managed marker after delimiter.
   */
  static renderSkillMd(canonicalContent: string, canonicalRelPath: string): string {
    const effectiveContent = renderSkillFallback(canonicalContent, canonicalRelPath).content;
    const normCanonical = canonicalRelPath.replace(/\\/g, '/');
    const marker = `<!-- managed-by: agents-universe | profile: cline | canonical: ${normCanonical} | do not edit -->`;

    const match = effectiveContent.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!match) {
      return `${marker}\n\n${effectiveContent.trim()}`;
    }

    const rawYaml = match[1];
    const rawBody = match[2];

    let parsed: Record<string, unknown> = {};
    try {
      parsed = (yaml.parse(rawYaml) as Record<string, unknown>) || {};
    } catch {
      parsed = {};
    }

    const frontmatterStr = yaml.stringify(parsed).trim();
    const bodyStr = rawBody.trim();

    return `---\n${frontmatterStr}\n---\n${marker}\n\n${bodyStr}\n`;
  }

  /**
   * Render Team Manifest YAML matching ClineTeamManifest schema.
   * @param excludeAddons optional addon names to omit from `recommendedAddons`
   *   (used to stop advertising bundles already present in the workspace).
   */
  static renderTeamManifest(bundle: BundleDefinition, scope: InstallScope, excludeAddons: string[] = []): string {
    const coordinatorFile = bundle.orchestrator || `${bundle.name}.md`;
    const coordinatorName = coordinatorFile.replace(/\.md$/, '');
    const coordinatorCanonical = `agents/${coordinatorFile}`;

    const roles = (bundle.agents || []).map((agentFile) => ({
      name: agentFile.replace(/\.md$/, ''),
      canonicalPath: `agents/${agentFile}`,
    }));

    const sortedSkills = [...(bundle.skills || [])].sort();
    const rawWorkflows = bundle.workflows && bundle.workflows.length > 0
      ? bundle.workflows
      : (bundle.skills || []).filter(s => s.startsWith('workflow-'));
    const sortedWorkflows = [...rawWorkflows].sort();
    const recommendedAddons = (bundle.recommendedAddons || []).filter(a => !excludeAddons.includes(a));

    const manifest: ClineTeamManifest = {
      schemaVersion: 1,
      bundle: bundle.name,
      scope,
      coordinator: {
        name: coordinatorName,
        canonicalPath: coordinatorCanonical,
      },
      roles,
      skills: sortedSkills,
      workflows: sortedWorkflows,
      recommendedAddons,
      activation: {
        preferred: 'named-team',
        fallbacks: ['adaptive-session', 'single-orchestrator'],
      },
    };

    // ADR 0014/0015 — planning-loop bundles declare the loop config and persona map.
    // ADR 0015 defense-in-depth: omit budget/sidekicks from manifest YAML for
    // planner-orchestrator bundles (loader validation should already reject these).
    if (bundle.planningLoop?.enabled) {
      const mode = bundle.planningLoop.mode ?? 'subagent-first';
      manifest.planningLoop = {
        enabled: true,
        mode,
        // Only emit budget/sidekicks for subagent-first bundles
        ...(mode === 'subagent-first' && bundle.planningLoop.budget ? { budget: bundle.planningLoop.budget } : {}),
        ...(mode === 'subagent-first' && bundle.planningLoop.sidekicks ? { sidekicks: bundle.planningLoop.sidekicks } : {}),
      };
      if (bundle.personaAliases && Object.keys(bundle.personaAliases).length > 0) {
        manifest.personas = Object.entries(bundle.personaAliases).map(([persona, role]) => ({ persona, role }));
      }
    }

    return yaml.stringify(manifest);
  }

  /**
   * Render the coordinator rule file (.agents/plugins/<bundle>/rules/agents-universe-<bundle>.md).
   * @param excludeAddons optional addon names to omit from the "Recommended Addon
   *   Policy" list (used to stop advertising bundles already installed).
   */
  static renderCoordinatorRule(bundle: BundleDefinition, scope: InstallScope, excludeAddons: string[] = []): string {
    const marker = `<!-- managed-by: agents-universe | profile: cline | bundle: ${bundle.name} | do not edit -->`;
    const manifestRelPath = scope === 'global'
      ? `~/.agents/plugins/${bundle.name}/agents-universe/teams/${bundle.name}.yaml`
      : `.agents/plugins/${bundle.name}/agents-universe/teams/${bundle.name}.yaml`;

    const coordinatorFile = bundle.orchestrator || `${bundle.name}.md`;
    const coordinatorName = coordinatorFile.replace(/\.md$/, '');
    const coordinatorCanonical = `agents/${coordinatorFile}`;

    // Plan 016 post-gate fix — the roster must name the host projection as well as the canonical
    // definition. The Cline runtime discovers configured agents at `.cline/agents/<role>.yml` with the
    // `subagent-` prefix stripped (ADR 0013), so a canonical-only line sent the coordinator looking for a
    // file name that does not exist under that namespace. Mirrors the dual-path shape of the
    // "Installed Workflows & Workflow Skills" section directly below.
    const specialistLines = (bundle.agents || []).map((agentFile) => {
      const name = agentFile.replace(/\.md$/, '');
      const projected = this.stripSubagentPrefix(name);
      return `- **${name}**: \`.cline/agents/${projected}.yml\` | \`.agents/agents/${agentFile}\``;
    });

    const rawWorkflows = [
      ...((bundle.workflows || []).map(w => w.replace(/\.md$/i, ''))),
      ...((bundle.skills || []).filter(s => s.startsWith('workflow-'))),
    ];
    const uniqueWorkflows = Array.from(new Set(rawWorkflows)).sort();
    const workflowSection = uniqueWorkflows.length > 0
      ? `\n### Installed Workflows & Workflow Skills\n` +
        `Execute multi-step engineering procedures by consulting the corresponding workflow skill runbook (\`.agents/skills/<name>/SKILL.md\`) or triggering its slash command (\`/<name>\`):\n` +
        uniqueWorkflows.map(w => `- **${w}**: \`.cline/workflows/${w}.md\` | \`.agents/skills/${w}/SKILL.md\``).join('\n') +
        '\n'
      : '';

    const addons = (bundle.recommendedAddons || []).filter(a => !excludeAddons.includes(a));
    const addonSection = addons.length > 0
      ? `\n### Recommended Addon Policy\nWhen user tasks require capabilities from: ${addons.join(', ')}, explain the capability and request user confirmation to install via \`agents add <addon> -t cline -y\` before running the installation.`
      : '';

    // ADR 0014/0015 — planning-loop bundles replace the soft delegation hint with a
    // mandatory planning policy. Bundles without the flag render byte-identical
    // output to the legacy rule. Mode determines which planning policy is rendered.
    const planning = bundle.planningLoop?.enabled === true ? bundle.planningLoop : undefined;
    const mode: PlanningLoopMode = planning?.mode ?? 'subagent-first';
    const budget = planning?.budget;
    const delegationStep = planning
      ? (mode === 'subagent-first'
        ? '2. **Subagent-First Delegation Policy (ADR 0014)**: execute specialist work through the configured `subagent_*` agent tools (projected under `.cline/agents/`), assigning non-overlapping scopes. Complete specialist work in the main session ONLY if the subagent tools are genuinely absent from this runtime or the task is trivial (single-file read, one-line answer, formatting) — never as a convenience or speed choice.'
        : '2. **Planner-Orchestrator Delegation Policy (ADR 0015)**: execute specialist work through the configured `subagent_*` agent tools (projected under `.cline/agents/`), assigning non-overlapping scopes. Complete specialist work in the main session ONLY if the subagent tools are genuinely absent from this runtime or the task is trivial (single-file read, one-line answer, formatting) — never as a convenience or speed choice.')
      : '2. Delegate specialist tasks using the configured `subagent_*` agent tools (projected under `.cline/agents/`) when available, assigning non-overlapping scopes; fall back to Agent Teams (`team_spawn_teammate`) or session subagents as needed.';

    
    
    const planningSection = planning
      ? (mode === 'subagent-first'
        ? '\n\n## Subagent-First Planning Dialogue Loop (ADR 0014)' +
          'Run this loop BEFORE any substantive execution on a non-trivial task. Delegation-first is mandatory, not advisory.\n\n' +
          '### Phase 0 — User Alignment\n' +
          'If the user\'s brief is ambiguous, grill it Socratically with the user first: `/grill-me` (strategy / non-code) or `/grill-with-docs` (code & docs; writes ADRs and updates CONTEXT.md).\n\n' +
          '### Phase 0.5 — Sidekick Clarification\n' +
          'Spawn at most ' + (planning.sidekicks?.max ?? 2) + ' relevant specialists (spawnable `subagent_*` tools) INTO this planning conversation to resolve remaining ambiguity. Sidekicks advise you; you relay their questions to the user.\n\n' +
          '### Phase 1 — Specialist Council\n' +
          'Have every relevant specialist return a Scope-of-Work Statement (max ' + (budget?.summaryWordCap ?? 150) + ' words): (1) my scope, (2) inputs I need from peers, (3) my deliverable per my own workflows, (4) at most 2 open questions.\n\n' +
          '### Phase 2 — Delegation Map\n' +
          'Synthesize the council output into a task → specialist map and present it to the user BEFORE execution. Then delegate per the map.\n\n' +
          '### Consultation Budget (hard caps)\n' +
          '- Planning rounds (orchestrator ↔ council): max ' + (budget?.maxPlanningRounds ?? 2) + '\n' +
          '- Peer exchanges per specialist pair: max ' + (budget?.maxPeerExchangesPerPair ?? 2) + ' directed questions\n' +
          '- Scope-of-Work statement length: max ' + (budget?.summaryWordCap ?? 150) + ' words\n' +
          '- Specialist per-invocation iteration cap: maxIterations: ' + (budget?.maxIterations ?? 8) + ' (rendered into .cline/agents/*.yml)'
        : '\n\n## Planner-Orchestrator Policy (ADR 0015)' +
          'Plan yourself, delegate execution. This mode replaces the Subagent-First Planning Dialogue Loop for single-discipline domain bundles.\n\n' +
          '### Phase 0 — User Alignment\n' +
          'If the user\'s brief is ambiguous, grill it Socratically yourself: `/grill-me` (strategy / non-code) or `/grill-with-docs` (code & docs). Consult the bundle\'s skills directly whenever they help you plan — you have the same skill access as your specialists. During planning, specialists are consulted read-only only (the Planning Consultation Phase gate). A job with one result that one specialist can make alone takes the short path, which skips that consultation and the wait for a yes to the map, and nothing else; in doubt, consult. Do not spawn them to produce deliverables.\n\n' +
          '### Planning Aid Boundary\n' +
          'While planning you may consult skills and reason to give the user PROVISIONAL answers and estimates. A concrete deliverable — data analysis, code, assets, documents — is specialist work: defer it to the delegation map, never produce it yourself during planning.\n\n' +
          '### Phase 2 — Delegation Map\n' +
          'Compose the task → specialist map from your domain expertise, the skill runbooks and the read-only consultation output, and present it to the user BEFORE execution.\n\n' +
          '### Execution\n' +
          'Delegate every deliverable to the configured `subagent_*` agent tools (projected under `.cline/agents/`), assigning non-overlapping scopes. Complete specialist work in the main session ONLY if the subagent tools are genuinely absent from this runtime or the task is trivial (single-file read, one-line answer, formatting) — never as a convenience or speed choice.')
      : '';

    const personaSection = planning && bundle.personaAliases && Object.keys(bundle.personaAliases).length > 0
      ? `

### Persona → Spawnable Tool Map
| Persona | Role / Spawnable tool |
|---|---|
${Object.entries(bundle.personaAliases).map(([persona, role]) => {
  const target = role.startsWith('subagent-')
    ? `${role} → \`subagent_${this.stripSubagentPrefix(role).replace(/-/g, '_')}\``
    : `${role} (you, the coordinator)`;
  return `| ${persona} | ${target} |`;
}).join('\n')}`
      : '';

    return `# Agents Universe — ${bundle.name} Coordinator Rule
${marker}

> Installed bundle: **${bundle.name}** (${scope} scope)
> Team Manifest: \`${manifestRelPath}\`
> Coordinator role: \`${coordinatorName}\` (\`.agents/${coordinatorCanonical}\`)

## Activation Protocol
1. At session start, read the Team Manifest (\`${manifestRelPath}\`) and coordinator role prompt (\`.agents/${coordinatorCanonical}\`).
${delegationStep}
3. For lightweight read-only research, use session subagents.
4. Only specialist roles declared in the Team Manifest are active in this workspace.
${planningSection}${personaSection}
${specialistLines.length > 0 ? `\n### Installed Specialist Roles\n${specialistLines.join('\n')}` : ''}
${workflowSection}${addonSection}
`;
  }

  /**
   * Plan all compound artifacts for a bundle installation into Cline.
   * @param excludeAddons optional addon names forwarded to the coordinator rule and
   *   team manifest renderers so already-installed bundles are not advertised.
   * @param root the directory the install is rooted at (the project, or the home directory for a global install). Only the workflow
   *   projections read it, to name a skill's supporting files by absolute path in the global scope (see {@link WorkflowSkillFiles});
   *   a caller that uses only the rule and the team manifest may leave it out.
   */
  static async planCompoundProjection(
    bundle: BundleDefinition,
    scope: InstallScope,
    resolved: ResolvedAssets,
    registryDir: string,
    excludeAddons: string[] = [],
    nativeLane = false,
    root?: string
  ): Promise<PlannedClineArtifact[]> {
    const artifacts: PlannedClineArtifact[] = [];
    const baseDir = `.agents/plugins/${bundle.name}`;

    // Plan 032 Phase 8 / ADR 0026 decision 6 — the opt-in native lane. A role with a committed native agent is installed from it; the
    // orchestrator has none (ADR 0028 decision 6): a committed rule plus skill named after it stand in for both its agent and the
    // legacy coordinator rule; the guard plugin comes with any native role; a committed workflow replaces the same-named projection.
    // Whatever has no native file keeps the legacy projection (strangler).
    const coordinatorFile = bundle.orchestrator || `${bundle.name}.md`;
    const coordinatorRole = this.stripSubagentPrefix(coordinatorFile.replace(/\.md$/i, ''));
    const nativeRuleName = `agents-universe-${coordinatorRole}`;
    const orchestratorPack = nativeLane
      && nativeRuleSource(registryDir, 'cline', nativeRuleName) !== undefined
      && nativeSkillSource(registryDir, 'cline', coordinatorRole) !== undefined;

    // 0. Agent Plugin manifest (.agents/plugins/<bundle-name>/plugin.json)
    //    agent-plugins.org v1.0.0. Its presence hard-stops Cline's code-plugin
    //    scanner for this directory (isAgentPluginDirectory) and makes the package
    //    portable to other Agent Plugins-conforming clients.
    const agentPluginManifest: AgentPluginManifest = {
      $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
      name: bundle.name,
      version: bundle.version || '1.0.0',
      description: bundle.description || '',
    };
    artifacts.push({
      kind: 'plugin-manifest',
      relPath: `${baseDir}/plugin.json`.replace(/\\/g, '/'),
      content: JSON.stringify(agentPluginManifest, null, 2),
      managedMarker: false,
    });

    // 1. Configured agent roles (.cline/agents/<role>.yml) - Cline 3.x natively
    //    discovers these and exposes each as a spawnable subagent_<name> tool.
    for (const agentFile of resolved.agents) {
      const canonicalRel = `agents/${agentFile}`;
      const srcPath = path.join(registryDir, 'agents', agentFile);
      if (await fs.pathExists(srcPath)) {
        const content = await fs.readFile(srcPath, 'utf8');
        const roleName = this.stripSubagentPrefix(agentFile.replace(/\.md$/i, ''));
        if (orchestratorPack && roleName === coordinatorRole) continue; // the native rule and skill stand in for it
        const nativeRole = nativeLane ? nativeRoleSource(registryDir, 'cline', roleName) : undefined;
        const rendered = nativeRole !== undefined
          ? renderNativeRole(await fs.readFile(nativeRole, 'utf8'), canonicalRel, 'cline')
          : this.renderConfiguredAgent(
              content,
              canonicalRel,
              bundle.planningLoop?.enabled === true ? bundle.planningLoop.budget?.maxIterations : undefined, // ADR 0015: planner-orchestrator has no budget → undefined → key absent from .yml
            );
        artifacts.push({
          kind: 'role',
          canonical: canonicalRel,
          relPath: `.cline/agents/${roleName}.yml`.replace(/\\/g, '/'),
          content: rendered,
          managedMarker: true,
        });
      }
    }

    // 2. Skills (.agents/plugins/<bundle-name>/skills/<skill>/**) - kept inside the
    //    Agent Plugin package for cross-client portability (ADR 0013, decision 1).
    //    Cline discovers the canonical .agents/skills/ copies natively, so no
    //    additional Cline-side skill projection is emitted.
    for (const skillName of resolved.skills) {
      const skillSrcDir = path.join(registryDir, 'skills', skillName);
      if (await fs.pathExists(skillSrcDir)) {
        // `evals/` is for the maintainers, not the install: `listSkillFiles` leaves it out
        for (const entryRel of await this.listSkillFiles(skillSrcDir)) {
          const canonicalRel = `skills/${skillName}/${entryRel}`;
          const targetRel = `${baseDir}/skills/${skillName}/${entryRel}`.replace(/\\/g, '/');
          const fullSrcPath = path.join(skillSrcDir, entryRel);

          if (path.posix.basename(entryRel) === 'SKILL.md') {
            const content = await fs.readFile(fullSrcPath, 'utf8');
            const rendered = this.renderSkillMd(content, canonicalRel);
            artifacts.push({
              kind: 'skill',
              canonical: canonicalRel,
              relPath: targetRel,
              content: rendered,
              managedMarker: true,
            });
            if (entryRel === 'SKILL.md') {
              const activationPaths = skillActivationPaths(content);
              if (activationPaths && activationPaths.length > 0) {
                const companion = companionPathRule(skillName, activationPaths, 'cline');
                artifacts.push({
                  kind: 'rule',
                  canonical: canonicalRel,
                  relPath: companion.relPath,
                  content: companion.content,
                  managedMarker: true,
                });
              }
            }
          } else {
            // Auxiliary resource: byte-for-byte copy
            artifacts.push({
              kind: 'skill',
              canonical: canonicalRel,
              relPath: targetRel,
              sourceFilePath: fullSrcPath,
              managedMarker: false,
            });
          }
        }
      }
    }

    // 3. Workflows (.cline/workflows/<slug>.md) - natively surfaced as /<slug>
    //    slash commands by Cline 3.x.
    //    ADR 0016: Project workflow skills (name starting with workflow-) into .cline/workflows/
    //    retaining the workflow-* prefix so Cline users retain /workflow-* slash commands.
    //    The workflow file has no folder of its own, so the skill's supporting files are named by the path of the
    //    installed copy under `.agents/skills/<name>/` (ADR 0016 decision 6 amendment, WorkflowSkillFiles).
    const workflowSkillNames = resolved.skills.filter(s => s.startsWith('workflow-'));
    for (const skillName of workflowSkillNames) {
      const canonicalRel = `skills/${skillName}/SKILL.md`;
      const skillFilePath = path.join(registryDir, 'skills', skillName, 'SKILL.md');
      if (await fs.pathExists(skillFilePath)) {
        const content = await fs.readFile(skillFilePath, 'utf8');
        const slug = skillName;
        const nativeWorkflow = nativeLane ? nativeWorkflowSource(registryDir, 'cline', skillName) : undefined;
        const rendered = nativeWorkflow !== undefined
          ? renderNativeWorkflow(await fs.readFile(nativeWorkflow, 'utf8'), canonicalRel, 'cline')
          : this.renderWorkflowProjection(content, canonicalRel, {
              skillName,
              files: await this.listSkillFiles(path.join(registryDir, 'skills', skillName)),
              scope,
              root,
            });
        artifacts.push({
          kind: 'workflow',
          canonical: canonicalRel,
          relPath: `.cline/workflows/${slug}.md`.replace(/\\/g, '/'),
          content: rendered,
          managedMarker: true,
        });
      }
    }

    // Fallback for any legacy resolved.workflows entries
    for (const workflowFile of resolved.workflows || []) {
      const canonicalRel = `workflows/${workflowFile}`;
      const srcPath = path.join(registryDir, 'workflows', workflowFile);
      if (await fs.pathExists(srcPath)) {
        const content = await fs.readFile(srcPath, 'utf8');
        const slug = this.workflowSlug(content, canonicalRel);
        const rendered = this.renderWorkflowProjection(content, canonicalRel);
        artifacts.push({
          kind: 'workflow',
          canonical: canonicalRel,
          relPath: `.cline/workflows/${slug}.md`.replace(/\\/g, '/'),
          content: rendered,
          managedMarker: true,
        });
      }
    }

    // 4. Coordinator Rule (.cline/rules/agents-universe-<bundle>.md) - natively
    //    loaded as an always-active rule by Cline 3.x.
    if (orchestratorPack) {
      const ruleSource = nativeRuleSource(registryDir, 'cline', nativeRuleName)!;
      artifacts.push({
        kind: 'rule',
        relPath: `.cline/rules/${nativeRuleName}.md`,
        content: renderNativeRule(await fs.readFile(ruleSource, 'utf8'), `hosts/cline/rules/${nativeRuleName}.md`, 'cline'),
        managedMarker: true,
      });
      const skillSource = nativeSkillSource(registryDir, 'cline', coordinatorRole)!;
      artifacts.push({
        kind: 'skill',
        relPath: `.cline/skills/${coordinatorRole}/SKILL.md`,
        content: renderNativeSkill(await fs.readFile(skillSource, 'utf8'), `hosts/cline/skills/${coordinatorRole}/SKILL.md`, 'cline'),
        managedMarker: true,
        ownedByBundle: true,
      });
    } else {
      artifacts.push({
        kind: 'rule',
        relPath: `.cline/rules/agents-universe-${bundle.name}.md`.replace(/\\/g, '/'),
        content: this.renderCoordinatorRule(bundle, scope, excludeAddons),
        managedMarker: true,
      });
    }

    // The guard plugin (CLI-only) travels with any native role: it covers every agent that holds a shell or an editor.
    if (nativeLane && resolved.agents.some(agentFile => nativeRoleSource(registryDir, 'cline', this.stripSubagentPrefix(agentFile.replace(/\.md$/i, ''))) !== undefined)) {
      for (const name of listNativePlugins(registryDir, 'cline')) {
        artifacts.push({
          kind: 'plugin',
          relPath: `.cline/plugins/${name}.js`,
          content: renderNativePlugin(await fs.readFile(nativePluginSource(registryDir, 'cline', name)!, 'utf8'), `hosts/cline/plugins/${name}.js`, 'cline'),
          managedMarker: true,
          ownedByBundle: true,
        });
      }
    }

    // 5. Projected Domain Rules (.cline/rules/<rule-file>)
    //    Plan 015 Step 2 / §0/C6d + §0/C7. Cline has no per-agent rule scoping,
    //    so `.cline/rules/` is the only lane available: project ONLY the
    //    deduplicated, agent-referenced rule set (never the whole registry/rules
    //    tree), sorted for byte-stable lockfile hashes and `agents doctor`.
    //    Host entrypoint rules belong to their own hosts and are skipped.
    const hostEntrypointRules = new Set(['GEMINI.md', 'AGENTS.md', 'CLAUDE.md', 'CURSOR.md']);
    for (const ruleFile of [...(resolved.rules || [])].sort()) {
      if (hostEntrypointRules.has(ruleFile)) continue;
      const ruleSrcPath = path.join(registryDir, 'rules', ruleFile);
      if (await fs.pathExists(ruleSrcPath)) {
        const ruleFileContent = await fs.readFile(ruleSrcPath, 'utf8');
        // Rule modules carry no YAML frontmatter, so the managed marker is line 1.
        // HostProjector.hasManagedMarker() accepts that (its no-frontmatter path is
        // a plain includes('managed-by: agents-universe')).
        artifacts.push({
          kind: 'rule',
          canonical: `rules/${ruleFile}`,
          relPath: `.cline/rules/${ruleFile}`.replace(/\\/g, '/'),
          content: `${ClineProjector.marker(`rules/${ruleFile}`)}\n\n${ruleFileContent.trim()}\n`,
          managedMarker: true,
        });
      }
    }

    // 6. Team Manifest (.agents/plugins/<bundle-name>/agents-universe/teams/<bundle>.yaml)
    const manifestContent = this.renderTeamManifest(bundle, scope, excludeAddons);
    artifacts.push({
      kind: 'team-manifest',
      relPath: `${baseDir}/agents-universe/teams/${bundle.name}.yaml`.replace(/\\/g, '/'),
      content: manifestContent,
      managedMarker: false,
    });

    return artifacts;
  }
}
