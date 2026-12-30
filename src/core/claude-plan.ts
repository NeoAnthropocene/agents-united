import { ClaudeProjector } from './claude-projector.js';
import type { RegistryResolver } from './registry.js';
import { itemOf, itemOwner } from './single-items.js';
import type { BundleDefinition, InstallScope, PlannedProjectionArtifact, ResolvedAssets } from './types.js';

export interface ClaudePlanOptions {
  scope: InstallScope;
  registryDir: string;
  /** Also the package for `claude --plugin-dir` (ADR 0018 decision 12): written and tracked, never read by a session. */
  pluginLane?: boolean;
  nativeLane?: boolean;
}

export interface ClaudePlan {
  artifacts: PlannedProjectionArtifact[];
  /** The library files that the owner of this plan declares itself. What it only inherits from a parent Bundle stays the parent's. */
  declared: Set<string>;
}

/**
 * Everything one install writes for Claude Code (ADR 0145). The installer, its dry run, the list of saves and the doctor all plan here:
 * - a Bundle by its own definition;
 * - a department as its Bundles one by one, so it has the same files;
 * - a single item by the definition of a Bundle that brings it, narrowed to the item, so it has the same form.
 */
export async function planClaude(registry: RegistryResolver, resolved: ResolvedAssets, options: ClaudePlanOptions): Promise<ClaudePlan> {
  const bundle = resolved.targetBundle ? await registry.getBundle(resolved.targetBundle) : undefined;
  if (bundle) return { artifacts: await planOne(bundle, resolved, options, options.pluginLane === true), declared: declaredBy(bundle) };

  const byPath = new Map<string, PlannedProjectionArtifact>();
  if (resolved.targetBundle?.startsWith('domain:')) {
    for (const member of await registry.membersOf(resolved.targetBundle.slice('domain:'.length))) {
      const own = await registry.resolve(member.name);
      for (const artifact of await planOne(member, own, options, options.pluginLane === true)) byPath.set(artifact.relPath, artifact);
    }
  } else {
    for (const artifact of await planOne(await homeOf(registry, resolved), resolved, options, false)) byPath.set(artifact.relPath, artifact);
  }
  const artifacts = [...byPath.values()];
  return { artifacts, declared: new Set(artifacts.flatMap(artifact => artifact.canonical ?? [])) };
}

/** The plan of an install that a lockfile names: a Bundle, `domain:<name>` or `item:<name>`. */
export async function planClaudeFor(registry: RegistryResolver, name: string, options: ClaudePlanOptions): Promise<ClaudePlan> {
  return planClaude(registry, await registry.resolve(itemOf(name) ?? name), options);
}

async function planOne(bundle: BundleDefinition, resolved: ResolvedAssets, options: ClaudePlanOptions, pluginLane: boolean): Promise<PlannedProjectionArtifact[]> {
  const native = options.nativeLane === true;
  const artifacts: PlannedProjectionArtifact[] = await ClaudeProjector.planCompoundProjection(bundle, options.scope, resolved, options.registryDir, undefined, native);
  if (pluginLane) artifacts.push(...await ClaudeProjector.planPluginLane(bundle, resolved, options.registryDir, native));
  return artifacts;
}

function declaredBy(bundle: BundleDefinition): Set<string> {
  return new Set([
    ...(bundle.orchestrator ? [`agents/${bundle.orchestrator}`] : []),
    ...(bundle.agents ?? []).map(file => `agents/${file}`),
    ...(bundle.skills ?? []).map(name => `skills/${name}/SKILL.md`),
    ...(bundle.workflows ?? []).map(file => `workflows/${file}`),
  ]);
}

/**
 * The Bundle whose form a single item takes. A lead takes the team and the budget of the Bundle it leads. Another agent takes its own name
 * where a Bundle brings it under that name, and otherwise the name its Bundles give it.
 */
async function homeOf(registry: RegistryResolver, resolved: ResolvedAssets): Promise<BundleDefinition> {
  const [agent] = resolved.agents;
  const holds = (bundle: BundleDefinition): boolean => (agent
    ? bundle.orchestrator === agent || !!bundle.agents?.includes(agent)
    : resolved.skills.some(name => bundle.skills?.includes(name)) || resolved.workflows.some(file => bundle.workflows?.includes(file)));
  const homes = (await registry.listBundles()).filter(bundle => bundle.status !== 'under-construction' && bundle.domain !== 'contributor' && holds(bundle));
  const home = homes.find(bundle => agent && bundle.orchestrator === agent)
    ?? homes.find(bundle => !agent || !bundle.nativeRoles?.[agent])
    ?? homes[0];
  return home ?? { name: itemOwner(agent ?? resolved.skills[0] ?? ''), description: '', agents: [], skills: [] };
}
