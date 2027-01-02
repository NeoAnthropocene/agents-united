import path from 'node:path';
import { SAVED_FIRST, attachBackups, backupsAlsoRecorded, backupsWrote, forgetWrite, hasHash, hasWritten, isUnfinished, noteWrite, planningSaves, sameText, saveBeforeChange, saveTreeBeforeChange, withBackups, fileHasHash } from './backup.js';
import crypto from 'node:crypto';
import fs from 'fs-extra';
import { RegistryResolver } from './registry.js';
import { planClaude } from './claude-plan.js';
import { adoptOldItems, itemName, itemOf, itemOwner, ownerOf } from './single-items.js';
import { claudeLibrary, removeSidecarRecord, takeOutCopies, type LibraryFile } from './sidecar.js';
import { recordBundleWorkflows } from './bundle-workflows.js';
import { assertBundleHostAvailability, normalizeAvailabilityHost } from './bundle-host-availability.js';
import { assertClaudeSkillBindings, isBoundFactorySkill } from './claude-skill-binding.js';
import { assertClaudeContractTaskTargets } from './claude-contract-binding.js';
import { assertClaudeFactoryTargets } from './claude-factory-binding.js';
import { AgentHostAdapter } from './adapter.js';
import { isKnownHost, HOST_REGISTRY, resolveHostProjectDir, splitHostList, RETIRED_HOSTS } from './hosts.js';
import { HostProjector } from './projector.js';
import type { IndexableAsset } from './projector.js';
import { AntigravityProjector } from './antigravity-projector.js';
import type { AntigravityNativePlan } from './antigravity-projector.js';
import { ANTIGRAVITY_LEGACY_ENTRYPOINT_RULE } from './antigravity-projector.js';
import { ANTIGRAVITY_GUARD_SCRIPT, ANTIGRAVITY_HOOKS_FILE, ANTIGRAVITY_HOOK_NAME, loadGuardHookEntry, mergeAntigravityHook, removeAntigravityHook } from './antigravity-hooks.js';
import { ANTIGRAVITY_MCP_FILE, describeMcpOutcomes, loadMcpCatalog, readMcpServerNames, syncAntigravityMcp, type McpEntry } from './antigravity-mcp.js';
import { McpLocationRegistry } from './mcp-locations.js';
import { declaredServerNames } from './mcp-declarations.js';
import { hasHostSections, hostSections } from './host-sections.js';
import { ClaudeProjector } from './claude-projector.js';
import { isMaintainerOnlySkillPath, librarySkillBytes, librarySkillFallback, onlySkillFile, shippedFiles } from './skill-folder.js';
import { assertCodexRecordUsable } from './lockfile-check.js';
import { antigravityCompanionMarker, companionPathRule, renderSkillFallback } from './skill-fallback.js';
import { codexStateDir, isSidecarDir, lockfilePathIn, resolveStateDir, stateDirFor, workspaceRootOf } from './state-dir.js';
import { assertNoNativeCodex, installCodex } from './codex-install.js';
import { codexBeside, codexRecordAt, followInCodexRecord } from './shared-skills.js';
import { assertStateDirUsable, carryOver, currentStateDir, planCarryOverSaves } from './carry-over.js';
import { assertInside, linksFor, linksOut, type Links } from './containment.js';
import { assertStaysInside } from './preflight.js';
import { canBeRead, isPlainFile, isProvenOurs, linkAtItem, removeEmptyProjectionDirs, removeRecorded, unlinkAtItem, whyKept, writeLockfileAt, writeOwnFile, writeStateFile } from './recorded-removal.js';
import { InTheWayError, InTheWayList, type InTheWay } from './files-in-the-way.js';
import { FORMER_SIDECAR_DIR, currentSpelling } from './former-name.js';
import { displaySessionGuardPath, sessionGuardScriptUsedBy, inspectSessionGuard, inspectSessionGuardScript, mergeSessionGuard, sameSessionGuardFile, undoSessionGuardScript, sameSessionGuardPath, sessionGuardEntriesKind, resolveSessionGuardFile, sessionGuardRestoreCommand, isForeignGuardFile, sessionGuardScriptLeftNote, sessionGuardScriptPath, variantOfRecordedFile, sessionGuardSnippet } from './session-guard.js';
import { hasSessionTeamGuardEntry, installedLeadTeams, removeSessionGuards, syncSessionTeamGuard } from './session-team-guard.js';
import { mergePermissionPreset, SUPPORTED_PERMISSION_PRESET_HOSTS } from './permission-preset.js';
import YAML from 'yaml';
import type { BundleDefinition, InstallOptions, LockfileManifest, ResolvedAssets, InstallScope, InstallMethod, AgentHost, PlannedProjectionArtifact, ProjectionInfo, SessionGuardChoiceResult, SessionGuardStep } from './types.js';
import { assetOwners } from './types.js';

/** Does the link at `link` lead to `source` itself? By device and file number, so the spelling of the link's text does not matter. */
async function leadsTo(link: string, source: string): Promise<boolean> {
  const [there, ours] = await Promise.all([link, source].map(file => fs.stat(file, { bigint: true }).catch(() => null)));
  return !!there && !!ours && there.dev === ours.dev && there.ino === ours.ino;
}

/** What one run writes, and where: the same for the check before the first write, a dry run and its list of saves. */
interface DeliveryPlan {
  stateDir: string;
  targetDirs: string[];
  scope: InstallScope;
  options: InstallOptions;
  resolved: ResolvedAssets;
  registryDir: string;
  method: InstallMethod;
  fanout: string[];
  pluginLane: boolean;
  nativeLanes: Partial<Record<AgentHost, boolean>>;
  antigravity: boolean;
  move?: Move;
}

/** A Claude-only install that this run moves into a `.agents/` library (ADR 0022). */
interface Move {
  /** Its folder, as it stands before the run. */
  sidecar: string;
  record: LockfileManifest;
  /** How it recorded its files, read before this run writes anything into `record`. */
  method: InstallMethod;
  /** Every recorded Bundle and single item beside the one the command names: the library is written for them too (ADR 0153). */
  others: ResolvedAssets[];
  /** The library files of `others`, for the plan of a dry run. */
  files: string[];
  /** The keys of library files that something foreign stands in the place of. */
  foreign: string[];
}

/** What the library files of one Bundle, department or item are written from. */
interface LibraryCopy {
  targetDir: string;
  lockfile: LockfileManifest;
  resolved: ResolvedAssets;
  registryDir: string;
  options: InstallOptions;
  links: Links;
  now: string;
  projections: ProjectionInfo[];
  implicitStore: boolean;
  /** What the owner declares itself, see `declaredAssets`. */
  declared: Set<string>;
  owner: string;
  method: InstallMethod;
  nativePlan?: AntigravityNativePlan;
}

export interface InstallResult {
  installed: ResolvedAssets;
  targetDirs: string[];
  dryRun: boolean;
  method: InstallMethod;
  projections: ProjectionInfo[];
  /** Of a dry run: every file that the real run writes, from the workspace (or home) folder. Settings that are merged are not in it. */
  planned?: string[];
  /** Of a dry run for Codex: the switch that the real run writes. It may be one that a script without a record holds. */
  codexEverySession?: boolean;
  /** The asked switch is not the one that the Codex script has: the user changed the script, and it was left. */
  codexSwitchKept?: boolean;
  /** Lines the user reads last: what the Codex guards still need from them. */
  closing?: string[];
}

/** One file that an install writes. */
type PlannedFile =
  /** In the main library or the state folder. `key` is its record, `item` the file or Skill folder that an install by links links as a whole. */
  | { kind: 'library'; file: string; targetDir: string; key: string; item: string; companion?: boolean; next: () => Promise<Buffer> }
  /** A copy for a harness, from a projector's plan. */
  | { kind: 'projection'; file: string; artifact: PlannedProjectionArtifact }
  /** A role copy or the AGENTS.md of a harness without such a plan. */
  | { kind: 'copy'; file: string };

const hasCompanionMarker = (text: Buffer, skillName: string): boolean =>
  text.toString('utf8').split(/\r?\n/).some(line => currentSpelling(line) === antigravityCompanionMarker(skillName));

export class InstallEngine {
  private registry: RegistryResolver;

  constructor(registry?: RegistryResolver) {
    this.registry = registry || new RegistryResolver();
  }

  private async calculateHash(filePath: string): Promise<string> {
    const buffer = await fs.readFile(filePath);
    return 'sha256:' + crypto.createHash('sha256').update(buffer).digest('hex');
  }

  private async readLockfile(lockfilePath: string): Promise<LockfileManifest> {
    if (await fs.pathExists(lockfilePath)) {
      try {
        return await fs.readJson(lockfilePath);
      } catch {
        // Fallback to empty manifest on corrupt file
      }
    }

    return {
      $schema: 'https://github.com/NeoAnthropocene/agents-universe/schema/lockfile.v1.json',
      version: 1,
      installed: {
        bundles: [],
        agents: [],
        skills: [],
        workflows: [],
      },
      files: {},
    };
  }

  private parseHosts(options: InstallOptions): AgentHost[] {
    if (options.hosts && options.hosts.length > 0) {
      return options.hosts;
    }

    if (options.target) {
      const raw = Array.isArray(options.target) ? options.target.join(',') : options.target;
      const parsed = raw.split(',').map(s => s.trim().toLowerCase()) as AgentHost[];
      const valid: AgentHost[] = [];
      for (const h of parsed) {
        if (isKnownHost(h)) {
          valid.push(h);
        }
      }
      if (valid.length > 0) return valid;
    }

    return ['agents'];
  }

  private parseMethod(options: InstallOptions): InstallMethod {
    if (options.copy) return 'copy';
    if (options.symlink || options.method === 'symlink') return 'symlink';
    return options.method || 'symlink';
  }

  private static userForce(options: InstallOptions): boolean {
    return options.force === true && options.keepEdited !== true;
  }

  private parseScope(options: InstallOptions): InstallScope {
    if (options.global) return 'global';
    return options.scope || 'project';
  }

  /** `filter` decides, for a copy only, which source paths are copied (a link is the whole source folder and cannot leave anything out). */
  private async deployFile(src: string, dest: string, method: InstallMethod, links: Links, force?: boolean, filter?: (srcPath: string) => boolean): Promise<'symlink' | 'copy'> {
    await assertInside(links, path.dirname(dest));
    await fs.ensureDir(path.dirname(dest));

    // What is there is saved first where it holds an edit: with `force` all of it goes, otherwise what the source brings is written over.
    await saveTreeBeforeChange(dest, { from: src, removing: force, filter });

    if (await fs.pathExists(dest) || await fs.pathExists(dest).catch(() => false)) {
      if (force) {
        await fs.remove(dest);
      }
    }

    // A link at our item is never written through: it may lead into another program's registry, or nowhere. One that already leads
    // to the source is kept (a system that refuses links could not make it again); any other is only unlinked.
    // (`assertLinksAreOurs` has already refused a link of the user's.)
    if ((await fs.lstat(dest).catch(() => null))?.isSymbolicLink()) {
      // By path, not by file number: pnpm keeps an unchanged file of two versions as one file under two paths.
      const [there, ours] = await Promise.all([dest, src].map(file => fs.realpath(file).catch(() => null)));
      if (method === 'symlink' && !force && there && there === ours) return 'symlink';
      await fs.unlink(dest);
    }

    if (method === 'symlink') {
      try {
        const stat = await fs.stat(src);
        const type = stat.isDirectory() ? (process.platform === 'win32' ? 'junction' : 'dir') : 'file';
        await fs.ensureSymlink(src, dest, type);
        return 'symlink';
      } catch {
        // Fallback to copy if OS restricts symlinks
        await fs.copy(src, dest, { overwrite: true, filter });
        await this.noteCopied(src, dest, filter);
        return 'copy';
      }
    }

    // Nor through a link inside a Skill's folder: the folder is our item.
    await this.unlinkLinksBelow(dest, src);
    await fs.copy(src, dest, { overwrite: true, filter });
    await this.noteCopied(src, dest, filter);
    return 'copy';
  }

  /**
   * A link at an item of the store that the lockfile has no record of is the user's, and stops the install before its first write.
   * A recorded one is ours, or stands in the place of our item (ADR 0140, point 5); one that already leads to the registry is what we
   * would write.
   */
  private async assertLinksAreOurs(
    stateDir: string,
    targetDirs: string[],
    resolved: ResolvedAssets,
    registryDir: string,
    options: InstallOptions,
  ): Promise<void> {
    const found: string[] = [];
    for (const targetDir of targetDirs) {
      if (isSidecarDir(targetDir)) continue;
      const subPaths = AgentHostAdapter.getSubPaths(targetDir);
      const lockfile = await this.readDeliveryLockfile(targetDir);
      const recorded = Object.keys(lockfile.files).map(key => this.toPosix(key));
      // What the Antigravity native lane replaces is not written to the store.
      const native = targetDir === stateDir && InstallEngine.effectiveNativeLane(options, lockfile, 'antigravity') && !InstallEngine.effectiveImplicitStore(options, lockfile)
        ? await AntigravityProjector.plan(resolved, registryDir) : undefined;
      // Nor is the legacy entrypoint rule, once a native rule is installed.
      const omitted = native && (native.coveredRules.size > 0 || InstallEngine.hasAntigravityRule(lockfile)) ? ANTIGRAVITY_LEGACY_ENTRYPOINT_RULE : undefined;
      const items = [
        ...resolved.agents.filter(file => !native?.coveredAgents.has(file)).map(file => ['agents', file, subPaths.agentsDir] as const),
        ...resolved.skills.map(name => ['skills', name, subPaths.skillsDir] as const),
        ...resolved.workflows.map(file => ['workflows', file, subPaths.workflowsDir] as const),
        ...resolved.rules.filter(file => !native?.coveredRules.has(file) && file !== omitted).map(file => ['rules', file, subPaths.rulesDir] as const),
      ];
      for (const [kind, name, dir] of items) {
        const dest = path.join(dir, name);
        if (!(await fs.lstat(dest).catch(() => null))?.isSymbolicLink()) continue;
        const key = this.toPosix(path.relative(targetDir, dest));
        if (recorded.some(record => record === key || (kind === 'skills' && record.startsWith(`${key}/`)))) continue;
        const src = path.join(registryDir, kind, name);
        // With no source nothing is written there.
        if (!(await fs.pathExists(src)) || await leadsTo(dest, src)) continue;
        found.push(this.toPosix(path.relative(workspaceRootOf(targetDir), dest)));
      }
    }
    if (found.length === 0) return;
    const named = found.map(file => `${file} is a link that is not managed by agents-universe.`).join(' ');
    const them = found.length > 1 ? 'them' : 'it';
    throw new Error(`${named} To replace ${them}, run the command again with --force (from a menu or \`agents init\`, run \`agents add <name> --force\` with the same -t). What a link leads to is not touched. Nothing was changed.`);
  }

  /** Is a native Antigravity rule installed, by any bundle? The legacy entrypoint rule is then left out of the store (ADR 0031 addendum). */
  private static hasAntigravityRule(lockfile: LockfileManifest): boolean {
    return Object.values(lockfile.projections ?? {}).some(proj => proj.host === 'antigravity' && proj.kind === 'rule');
  }

  /** Every file a copy of `src` wrote below `dest`. */
  private async noteCopied(src: string, dest: string, filter?: (srcPath: string) => boolean): Promise<void> {
    if (filter && !filter(src)) return;
    if (!(await fs.stat(src)).isDirectory()) return noteWrite(dest);
    for (const entry of await fs.readdir(src)) await this.noteCopied(path.join(src, entry), path.join(dest, entry), filter);
  }

  /** Unlinks the links below `dir` that stand where `src` has something to write. Any other link there is the user's and is not written through. */
  private async unlinkLinksBelow(dir: string, src: string): Promise<void> {
    if (!(await fs.lstat(dir).catch(() => null))?.isDirectory()) return;
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const child = path.join(dir, entry.name);
      const shipped = path.join(src, entry.name);
      if (!(await fs.pathExists(shipped))) continue;
      if (entry.isSymbolicLink()) await fs.unlink(child);
      else if (entry.isDirectory()) await this.unlinkLinksBelow(child, shipped);
    }
  }

  /**
   * Preflights Antigravity companion path rule writes and stale cleanups before a Skill folder is deployed,
   * so any ownership collision or user-modification conflict leaves the Skill and lockfile untouched.
   */
  private async planAntigravityCompanion(
    targetDir: string,
    skillName: string,
    activationPaths: string[] | undefined,
    lockfile: LockfileManifest,
  ): Promise<
    | { action: 'none' }
    | { action: 'write'; companion: { relPath: string; content: string }; dest: string }
    | { action: 'remove'; relPath: string; dest: string }
    | { action: 'drop-record'; relPath: string }
  > {
    if (isSidecarDir(targetDir)) return { action: 'none' };

    if (activationPaths && activationPaths.length > 0) {
      const companion = companionPathRule(skillName, activationPaths);
      const dest = path.join(targetDir, companion.relPath);
      return { action: 'write', companion, dest };
    }

    const staleRel = companionPathRule(skillName, []).relPath;
    const staleRecord = lockfile.files[staleRel];
    if (!staleRecord) return { action: 'none' };
    const staleDest = path.join(targetDir, staleRel);
    const stat = await fs.lstat(staleDest).catch(() => null);
    if (!stat) return { action: 'drop-record', relPath: staleRel };
    if (!stat.isFile()) return { action: 'none' };
    const raw = await fs.readFile(staleDest);
    if (!hasCompanionMarker(raw, skillName)) return { action: 'none' };
    return { action: 'remove', relPath: staleRel, dest: staleDest };
  }

  /**
   * Computes the canonical `.agents/` target dir and the workspace root that contains
   * it. Projections are recorded relative to this root (e.g. '.claude/agents/x.md').
   */
  private static projectionRoot(scope: InstallScope, targetDir?: string): { agentsTarget: string; root: string } {
    const agentsTarget = AgentHostAdapter.resolveHostDir(scope, 'agents', targetDir);
    return { agentsTarget, root: workspaceRootOf(agentsTarget) };
  }
  /** A path in the form of the lockfile records: a slash for either separator, so a record found on one platform matches on the other. */
  private toPosix(p: string): string {
    return p.replace(/[\\/]/g, '/');
  }

  private canonicalRelAgent(agentFile: string): string {
    return `.agents/agents/${agentFile}`;
  }

  private lockRel(subdir: string, file: string): string {
    return path.join(subdir, file);
  }

  private destForProjection(host: string, root: string, file: string): string {
    const def = HOST_REGISTRY[host];
    const base = resolveHostProjectDir(host, root);
    if (def.agentsSubdir) return path.join(base, def.agentsSubdir, file);
    return base; // agentsmd hosts (codex) use the root AGENTS.md bridge, handled separately
  }

  private recordProjectedTo(lockfile: LockfileManifest, relKey: string, projPath: string): void {
    const normProj = this.toPosix(projPath);
    const posixKey = relKey.replace(/\\/g, '/');
    const sysKey = relKey.replace(/\//g, path.sep);
    const targetKey = lockfile.files[posixKey] ? posixKey : (lockfile.files[sysKey] ? sysKey : relKey);
    if (!lockfile.files[targetKey]) {
      lockfile.files[targetKey] = { hash: '', installedAt: new Date().toISOString() };
    }
    const asset = lockfile.files[targetKey];
    asset.projectedTo = asset.projectedTo || [];
    if (!asset.projectedTo.includes(normProj)) {
      asset.projectedTo.push(normProj);
    }
  }

  private removeProjectedTo(lockfile: LockfileManifest, canonicalRelPath: string, projectedRelPath: string): void {
    const normProj = this.toPosix(projectedRelPath);
    const posixKey = canonicalRelPath.replace(/\\/g, '/');
    const sysKey = canonicalRelPath.replace(/\//g, path.sep);
    const targetKey = lockfile.files[posixKey] ? posixKey : (lockfile.files[sysKey] ? sysKey : canonicalRelPath);
    const asset = lockfile.files[targetKey];
    if (asset && asset.projectedTo) {
      asset.projectedTo = asset.projectedTo.filter(p => p !== normProj);
      if (asset.projectedTo.length === 0) {
        delete asset.projectedTo;
      }
    }
  }

  /**
   * Plan 015c / §5.7 — host-scoped projection namespaces.
   *
   * A re-projection run is authoritative only for the paths it produces inside
   * its own host namespace.
   */
  private static projectionNamespacePrefixes(host: string): string[] {
    switch (host) {
      case 'claude':
        return ['.claude/'];
      case 'cursor':
        return ['.cursor/'];
      case 'gemini':
        return ['.gemini/'];
      case 'opencode':
        return ['.opencode/'];
      case 'codex':
        return ['AGENTS.md'];
      default:
        return [];
    }
  }

  /**
   * Plan 015c / §5.7 — reconcile `projectedTo` instead of only appending.
   *
   * `recordProjectedTo()` appends and is never told when a projection *path*
   * changes (e.g. the ADR 0016 workflow slug rename from
   * `implement-feature-or-fix.md` to `workflow-implement.md`). The obsolete-projection cleanup
   * iterates `lockfile.projections`, which no longer contains the legacy path, so
   * the stale pointer in `files[canonical].projectedTo` survived forever and
   * `agents doctor` warned "Missing projection ... Re-run: agents add ... --fanout"
   * — a remediation that provably cannot clear it.
   *
   * For every canonical this run actually produced projections for, drop the
   * entries inside this run's namespace that the current plan did not produce.
   * Entries for other hosts and for other bundles survive untouched.
   */
  private reconcileProjectedTo(
    lockfile: LockfileManifest,
    host: string,
    producedByCanonical: Map<string, string[]>
  ): void {
    const prefixes = InstallEngine.projectionNamespacePrefixes(host);
    if (prefixes.length === 0 || producedByCanonical.size === 0) return;

    for (const [canonical, producedPaths] of producedByCanonical) {
      const posixKey = canonical.replace(/\\/g, '/');
      const sysKey = canonical.replace(/\//g, path.sep);
      const targetKey = lockfile.files[posixKey] ? posixKey : (lockfile.files[sysKey] ? sysKey : null);
      if (!targetKey) continue;

      const asset = lockfile.files[targetKey];
      if (!asset.projectedTo || asset.projectedTo.length === 0) continue;

      const produced = new Set(producedPaths.map(p => this.toPosix(p)));
      const kept = asset.projectedTo.filter(
        p => !(prefixes.some(prefix => p.startsWith(prefix)) && !produced.has(p))
      );

      if (kept.length === asset.projectedTo.length) continue;
      if (kept.length === 0) {
        delete asset.projectedTo;
      } else {
        asset.projectedTo = kept;
      }
    }
  }

  /**
   * ADR 0018 — the shared compound-lane body used by Claude Code and the
   * Antigravity native lane.
   *
   * The host-specific plan (the projector call) stays at the call site; this body
   * is purely mechanical: prune superseded projections, deploy artifacts, record
   * refcounted projection entries, reconcile `projectedTo`, surface `projections`.
   */
  private async applyCompoundLane(
    host: AgentHost | 'antigravity',
    bundleName: string,
    artifacts: PlannedProjectionArtifact[],
    context: {
      root: string;
      lockfile: LockfileManifest;
      declared: Set<string>;
      projections: ProjectionInfo[];
      now: string;
      force?: boolean;
      /** `--force` the user gave; an update's own `force` is not it. */
      userForce: boolean;
      links: Links;
    }
  ): Promise<void> {
    const { root, lockfile, declared, projections, now, force, userForce, links } = context;
    const newPaths = new Set(artifacts.map(a => a.relPath));

    // Clean up legacy or obsolete projections previously owned by this bundle.
    // This is the load-bearing migration for renames: the ADR 0016 workflow slug
    // rename, and (ADR 0018 decision 2) the `subagent-` prefix strip that moves
    // `.claude/agents/subagent-<role>.md` to `.claude/agents/<role>.md`.
    if (lockfile.projections) {
      for (const [projRelPath, proj] of Object.entries(lockfile.projections)) {
        if (proj.host === host && !newPaths.has(projRelPath) && proj.owners.includes(bundleName)) {
          proj.owners = proj.owners.filter(o => o !== bundleName);
          if (proj.owners.length === 0) {
            const absProjection = path.join(root, projRelPath);
            if (await fs.pathExists(absProjection)) {
              if ((userForce || await isProvenOurs(absProjection, projRelPath, [proj.hash])) && !(await whyKept(root, absProjection, projRelPath, [proj.hash]))) {
                await removeRecorded(links, absProjection, projRelPath, [proj.hash]);
                await removeEmptyProjectionDirs(root, projRelPath);
              } else {
                projections.push({ host, path: projRelPath, warnings: [`${projRelPath} is no longer part of ${bundleName}, but it was changed or is not ours, so it is left in place and no longer tracked; delete it by hand.`] });
              }
            }
            delete lockfile.projections[projRelPath];
          }
          if (proj.canonical) {
            // An earlier version spelled the library file of a department or a single item with `.agents/` in front.
            this.removeProjectedTo(lockfile, proj.canonical.replace(/^\.agents\//, ''), projRelPath);
          }
        }
      }
    }

    for (const artifact of artifacts) {
      const dest = path.join(root, artifact.relPath);
      if (artifact.content !== undefined) {
        await writeOwnFile(root, artifact.relPath, artifact.content, links);
      } else if (artifact.sourceFilePath) {
        await unlinkAtItem(root, artifact.relPath, links);
        await saveBeforeChange(dest, await fs.readFile(artifact.sourceFilePath));
        await fs.ensureDir(path.dirname(dest));
        await fs.copy(artifact.sourceFilePath, dest, { overwrite: true });
        noteWrite(dest);
      }

      const deployedHash = await this.calculateHash(dest);
      lockfile.projections = lockfile.projections || {};
      const existingProj = lockfile.projections[artifact.relPath];
      const declares = artifact.kind === 'rule' || artifact.kind === 'team-manifest'
        || artifact.kind === 'plugin-manifest'
        || artifact.ownedByBundle === true
        || (artifact.canonical ? declared.has(artifact.canonical) : false);
      // A projection of a shared canonical is shared. Seed its owners from the canonical's owners,
      // or the creating bundle becomes sole owner and removing it deletes projections another owner
      // still needs (reported: `remove software-engineering` wiped the domain's `.claude/skills/*`
      // and `.claude/rules/*`, leaving "Missing projection" storms in doctor). Bundle-scoped lanes
      // (`.agents/plugins/<bundle>/`) stay owned by the shipping bundle alone (A6: each bundle
      // packages its own skills — an addon ships its OWN mirror, so the parent's package is not
      // needed by it); their SURVIVAL is governed separately by the Universal Coverage Rule
      // (ADR 0019) in the uninstaller, which is what keeps the package under a standing domain.
      const bundleScoped = artifact.relPath.startsWith('.agents/plugins/');
      const canonicalOwners = !bundleScoped && artifact.canonical
        ? (lockfile.files[artifact.canonical]?.owners ?? [])
        : [];
      const priorOwners = existingProj?.owners ?? [];
      const owners = Array.from(new Set([
        ...priorOwners,
        ...canonicalOwners,
        ...(declares ? [bundleName] : []),
      ]));

      lockfile.projections[artifact.relPath] = {
        host,
        kind: artifact.kind,
        canonical: artifact.canonical,
        owners,
        hash: deployedHash,
        installedAt: existingProj?.installedAt ?? now,
        managedMarker: artifact.managedMarker,
      };

      projections.push({ host, path: artifact.relPath, kind: artifact.kind, warnings: [] });

      // ADR 0018 decision 12 — a distribution-only artifact (the opt-in Claude plugin lane) is
      // deployed and tracked in `lockfile.projections` so doctor can see presence and drift, but
      // it is deliberately NOT a `projectedTo` target. `projectionNamespacePrefixes('claude')` is
      // `['.claude/']` on purpose: `.agents/plugins/<bundle>/` is outside that namespace.
      if (artifact.canonical && !artifact.distributionOnly) {
        this.recordProjectedTo(lockfile, artifact.canonical, artifact.relPath);
      }
    }

    // Plan 015c / §5.7 — authoritative reconcile pass. `recordProjectedTo` above
    // only appends, so a canonical whose projection path changed (e.g. the ADR 0016
    // workflow slug rename) kept a dangling pointer forever and `agents doctor`
    // warned about a file that can never come back. Derive the produced set from
    // this run's plan and drop this namespace's stale pointers for the canonicals
    // we just re-projected.
    const producedByCanonical = new Map<string, string[]>();
    for (const artifact of artifacts) {
      // Distribution-only artifacts are excluded here as well: they exist to be *packaged*,
      // not to serve a canonical asset, so they must not widen the produced set of this
      // namespace (which would keep a stale `.claude/**` pointer alive).
      if (!artifact.canonical || artifact.distributionOnly) continue;
      const producedPaths = producedByCanonical.get(artifact.canonical);
      if (producedPaths) {
        producedPaths.push(artifact.relPath);
      } else {
        producedByCanonical.set(artifact.canonical, [artifact.relPath]);
      }
    }
    this.reconcileProjectedTo(lockfile, host, producedByCanonical);
  }

  /**
   * Plan 016 / ADR 0018 decision 12 — resolve the effective plugin-lane opt-in.
   *
   * An explicit `InstallOptions.pluginLane` always wins (the CLI passes `true` for `--plugin` and
   * `false` for `--no-plugin`); an unset flag inherits the recorded choice so that `agents update`
   * — which re-runs the installer without the flag — cannot silently prune an opted-in package.
   */
  private static effectivePluginLane(
    options: InstallOptions,
    lockfile?: LockfileManifest | null
  ): boolean {
    if (typeof options.pluginLane === 'boolean') return options.pluginLane;
    return lockfile?.pluginLane === true;
  }

  /**
   * Plan 032 Phase 7 — resolve the effective native-lane opt-in. Same stickiness as the plugin lane: an explicit
   * `InstallOptions.nativeLane` wins (`--native` / `--no-native`), an unset flag inherits the recorded choice, so
   * `agents update` cannot silently swap the native agents back for legacy projections. For Claude Code a `false` is recorded too, and
   * `claudeNativeDefault` answers only where nothing is recorded.
   */
  private static effectiveNativeLane(options: InstallOptions, lockfile?: LockfileManifest | null, host: 'claude' | 'antigravity' = 'claude'): boolean {
    if (host === 'claude' && typeof options.claudeNativeLane === 'boolean') return options.claudeNativeLane;
    if (typeof options.nativeLane === 'boolean') return options.nativeLane;
    // ADR 0026 decision 6 — the choice is recorded per host: Claude in the long-standing `nativeLane`, the others in `nativeLanes`.
    if (host === 'claude') return lockfile?.nativeLane ?? options.claudeNativeDefault === true;
    return lockfile?.nativeLanes?.[host] === true;
  }

  /**
   * Plan 032 close-out — whether the `.agents/` store exists only because another host needed it (for example the Claude plugin lane) and Antigravity was
   * not asked for. An explicit option wins and is recorded; an unset one inherits the recorded choice, so `agents update` keeps it. A store that
   * already carries the Antigravity lane is an Antigravity library whatever the option says, so a later implicit install cannot take it away.
   */
  private static effectiveImplicitStore(options: InstallOptions, lockfile?: LockfileManifest | null): boolean {
    const antigravityRecorded = lockfile?.nativeLanes?.antigravity === true
      || Object.values(lockfile?.projections ?? {}).some(proj => proj.host === 'antigravity');
    if (antigravityRecorded) return false;
    if (typeof options.implicitStore === 'boolean') return options.implicitStore;
    return lockfile?.implicitStore === true;
  }

  /**
   * Skills that a recorded native workflow of a retired harness replaces: both would answer `/<name>`, so an implicit store that
   * left the Skill out keeps it out.
   */
  private static replacedByRecordedWorkflow(lockfile: LockfileManifest): Set<string> {
    if (lockfile.nativeLanes?.cline !== true) return new Set();
    const installed = new Set(lockfile.installed.skills);
    return new Set(Object.keys(lockfile.projections ?? {})
      .map(relPath => /^\.cline\/workflows\/(.+)\.md$/.exec(relPath)?.[1])
      .filter((name): name is string => name !== undefined && !installed.has(name)));
  }

  /**
   * What an update finds in a Skill's real folder, before it writes the new version there. `held` is the first file that is the
   * user's work: a recorded file they edited, a file of theirs where the new version brings its own, or, in a folder we have no
   * record of, anything that is not ours. `extras` says that files or links of theirs stay beside ours; `retired` names our
   * unedited files that the new version no longer has.
   */
  private async reviewSkillFolder(storeDir: string, dest: string, src: string, lockfile: LockfileManifest): Promise<{ held?: string; extras: boolean; retired: string[] }> {
    const prefix = `${this.toPosix(path.relative(storeDir, dest))}/`;
    const recorded = Object.keys(lockfile.files).some(key => key.startsWith(prefix));
    const found: { held?: string; extras: boolean; retired: string[] } = { extras: false, retired: [] };
    const codex = await codexBeside(storeDir);
    const walk = async (dir: string): Promise<void> => {
      for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        if (found.held !== undefined) return;
        const file = path.join(dir, entry.name);
        const relPath = this.toPosix(path.relative(storeDir, file));
        const within = path.relative(dest, file);
        const shipped = path.join(src, within);
        const brought = isMaintainerOnlySkillPath(within) ? null : await fs.stat(shipped).catch(() => null);
        if (entry.isSymbolicLink()) {
          // Where the new version has something, the link is replaced by it.
          if (!brought) found.extras = true;
          continue;
        }
        if (entry.isDirectory()) {
          if (brought && !brought.isDirectory()) found.held = relPath;
          else await walk(file);
          continue;
        }
        const bytes = await fs.readFile(file);
        let ours = brought?.isFile() === true && sameText(bytes, await fs.readFile(shipped));
        // A SKILL.md is written with the text a harness without the fields reads, which a run that stopped may have left unrecorded.
        if (!ours && within === 'SKILL.md' && brought?.isFile() === true) {
          const rendered = renderSkillFallback(await fs.readFile(shipped, 'utf8'), this.toPosix(path.relative(storeDir, file)));
          ours = sameText(bytes, Buffer.from(rendered.content, 'utf8'));
        }
        // What the Codex record holds for this file was written by us.
        ours ||= codex.matches(file, bytes);
        const record = lockfile.files[relPath];
        if (record) {
          if (!ours && record.hash && !hasHash(bytes, record.hash)) found.held = relPath;
          else if (!brought) found.retired.push(relPath);
        } else if (!ours && (brought || !recorded)) {
          found.held = relPath;
        } else if (!brought) {
          found.extras = true;
        }
      }
    };
    await walk(dest);
    return found;
  }

  /**
   * Plan 032 Phase 8 / ADR 0031 — the Antigravity native lane, applied to the canonical store BEFORE the store copy loops. With the lane on,
   * the native agents and rules are installed as tracked projections and the store copies they replace are cleared (refusing to drop one
   * the user edited, unless `--force`); with it off, the stale projections are pruned so the store loops can write the legacy copies back.
   * Returns the plan so the loops can skip what a native file replaces.
   */
  private async applyAntigravityNative(args: {
    enabled: boolean;
    storeDir: string;
    root: string;
    lockfile: LockfileManifest;
    resolved: ResolvedAssets;
    registryDir: string;
    bundleName: string;
    declared: Set<string>;
    /** The registry agent files this bundle declares (its own roster, not the inherited superset): the source of its MCP servers. */
    declaredAgentFiles: string[];
    options: InstallOptions;
    projections: ProjectionInfo[];
    now: string;
    links: Links;
  }): Promise<AntigravityNativePlan | undefined> {
    const { enabled, storeDir, root, lockfile, resolved, registryDir, bundleName, declared, declaredAgentFiles, options, projections, now, links } = args;
    const plan: AntigravityNativePlan = enabled
      ? await AntigravityProjector.plan(resolved, registryDir)
      : { artifacts: [], coveredAgents: new Set(), coveredRules: new Set(), replacedBy: new Map(), omittedRules: new Set() };

    // Clear the store copy each native file replaces, remembering who owned it so the projection inherits the owners.
    const inheritedOwners = new Map<string, string[]>();
    for (const [storeKey, nativeRel] of plan.replacedBy) {
      const record = lockfile.files[storeKey];
      if (!record) continue;
      const dest = path.join(storeDir, storeKey);
      // Not `pathExists`: our link whose registry is gone must go with its record.
      if (await fs.lstat(dest).catch(() => null)) {
        await removeRecorded(args.links, dest, storeKey, [record.hash]);
      }
      inheritedOwners.set(nativeRel, record.owners ?? []);
      delete lockfile.files[storeKey];
    }
    if (plan.coveredAgents.size > 0) lockfile.installed.agents = lockfile.installed.agents.filter(file => !plan.coveredAgents.has(file));

    await this.applyCompoundLane('antigravity', bundleName, plan.artifacts, { root, lockfile, declared, projections, now, force: options.force, userForce: InstallEngine.userForce(options), links });

    // ADR 0031 addendum — while any native rule is installed (any bundle), the legacy entrypoint rule is left out of the store: agy reads it as well,
    // so the same policy would reach the agent twice. It is judged on the lockfile, so a second bundle cannot bring it back.
    if (enabled && InstallEngine.hasAntigravityRule(lockfile)) {
      plan.omittedRules.add(ANTIGRAVITY_LEGACY_ENTRYPOINT_RULE);
      await this.dropLegacyEntrypointRule(storeDir, lockfile, options.force, projections, links);
    }

    for (const [nativeRel, owners] of inheritedOwners) {
      const projection = lockfile.projections?.[nativeRel];
      if (projection) projection.owners = Array.from(new Set([...projection.owners, ...owners]));
    }
    await this.syncAntigravityGuardHook(root, lockfile, registryDir, projections, links);
    await this.syncAntigravityMcpServers({ links, enabled, root, lockfile, registryDir, bundleName, declaredAgentFiles, projections });
    return enabled ? plan : undefined;
  }

  /**
   * Clears the legacy entrypoint rule a store install left, when it is ours: a link is unlinked (never the registry), an unmodified copy removed. A copy
   * the user edited is left in place and no longer tracked (so uninstall never removes it), and the install says so; `--force` removes it as for any
   * native replacement. A file the lockfile does not record is the user's and is not touched.
   */
  private async dropLegacyEntrypointRule(storeDir: string, lockfile: LockfileManifest, force: boolean | undefined, projections: ProjectionInfo[], links: Links): Promise<void> {
    const storeKey = `rules/${ANTIGRAVITY_LEGACY_ENTRYPOINT_RULE}`;
    const record = lockfile.files[storeKey];
    if (!record) return;
    const dest = path.join(storeDir, storeKey);
    const stat = await fs.lstat(dest).catch(() => null);
    if (stat?.isSymbolicLink()) {
      await assertInside(links, path.dirname(dest));
      await fs.unlink(dest);
    } else if (stat) {
      if (!force && record.method !== 'symlink' && record.hash && !await fileHasHash(dest, record.hash).catch(() => true)) {
        delete lockfile.files[storeKey];
        projections.push({
          host: 'antigravity',
          path: `.agents/${storeKey}`,
          warnings: [`${ANTIGRAVITY_LEGACY_ENTRYPOINT_RULE} was edited, so it is left in place and no longer tracked. agy reads it as well as the native rules, so the same policy reaches the agent twice; delete it by hand if you do not want both.`],
        });
        return;
      }
      await removeRecorded(links, dest, storeKey, [record.hash]);
    }
    delete lockfile.files[storeKey];
  }

  /** The registry agent files a bundle declares itself (its orchestrator and roster), out of what it resolves to; all of them for an unbundled install. */
  private async declaredAgentFilesOf(resolved: ResolvedAssets): Promise<string[]> {
    const bundle = resolved.targetBundle ? await this.registry.getBundle(resolved.targetBundle) : undefined;
    if (!bundle) return resolved.agents;
    const roster = new Set<string>([...(bundle.orchestrator ? [bundle.orchestrator] : []), ...(bundle.agents ?? [])]);
    return resolved.agents.filter(agentFile => roster.has(agentFile));
  }

  /** Whether the bundle declares an MCP server the Antigravity package ships an entry for (a dry run lists the file when it does). */
  private async declaresPackagedMcpServer(registryDir: string, resolved: ResolvedAssets): Promise<boolean> {
    const catalog = loadMcpCatalog(registryDir);
    const names = await declaredServerNames(path.join(registryDir, 'agents'), await this.declaredAgentFilesOf(resolved));
    return names.some(name => catalog[name] !== undefined);
  }

  /**
   * ADR 0032 — merge the MCP servers this bundle's agents declare into the user-owned `.agents/mcp_config.json`, while the lane is on
   * (it is the lane's sticky per-host choice; with the lane off every server of ours is removed). A server is ours only while the
   * lockfile records it, a name the user already has (in this file, or for one not recorded yet in their global file) stays theirs, and
   * the entries carry no secret (a server that needs one is not written: the install prints its entry and the variable it needs).
   */
  private async syncAntigravityMcpServers(args: {
    links: Links;
    enabled: boolean;
    root: string;
    lockfile: LockfileManifest;
    registryDir: string;
    bundleName: string;
    declaredAgentFiles: string[];
    projections: ProjectionInfo[];
  }): Promise<void> {
    const { enabled, root, lockfile, registryDir, bundleName, declaredAgentFiles, projections } = args;
    const recorded = lockfile.antigravityMcp;
    const catalog = loadMcpCatalog(registryDir);
    // ADR 0032 addendum 2 — a server that needs a credential is not written (agy started a `disabled: true` one once): the install prints its entry.
    const needsCredential = (name: string): boolean => (catalog[name]?.requiresEnv.length ?? 0) > 0;
    const desired: Record<string, McpEntry> = {};
    const withheld: string[] = [];
    const notes: string[] = [];
    // ADR 0138, point 1a: a server the user set up globally is used as it is. Which of two entries of one name agy takes is not documented, so none is added beside it.
    const globalFile = McpLocationRegistry.getPrimaryWritePath('gemini', root);
    const globalNames = enabled ? await readMcpServerNames(globalFile) : undefined;
    // The entry of that name may carry the switch; it is not read, so the line only says that it may be off.
    const theirs = (name: string): string => `MCP server "${name}" is not written: ${globalFile} already has a server of that name (it may be switched off there), so yours is used.`;
    const unchecked: string[] = [];
    if (enabled) {
      for (const name of await declaredServerNames(path.join(registryDir, 'agents'), declaredAgentFiles)) {
        if (!catalog[name]) continue;
        if (needsCredential(name)) withheld.push(name);
        else if (!recorded?.servers[name] && globalNames === 'unreadable') unchecked.push(`"${name}"`);
        else if (!recorded?.servers[name] && globalNames !== 'unreadable' && globalNames?.has(name)) notes.push(theirs(name));
        else desired[name] = catalog[name].entry;
      }
    }
    const report = (result: Parameters<typeof describeMcpOutcomes>[0]): void => {
      if (unchecked.length > 0) {
        notes.push(`MCP server(s) ${unchecked.join(', ')} not written: ${globalFile} could not be read as strict JSON, so its server names could not be checked. ` +
          'Repair it (no comments or trailing commas, saved as UTF-8), then run agents update.');
      }
      const warnings = [...describeMcpOutcomes(result, catalog, desired, ANTIGRAVITY_MCP_FILE, withheld), ...notes];
      projections.push({ host: 'antigravity', path: ANTIGRAVITY_MCP_FILE, warnings });
    };
    if (!recorded && Object.keys(desired).length === 0) {
      if (withheld.length > 0 || notes.length > 0 || unchecked.length > 0) report(undefined);
      return;
    }

    const file = path.join(root, ANTIGRAVITY_MCP_FILE);
    await assertInside(args.links, file);
    const result = await syncAntigravityMcp(file, { desired, bundle: bundleName, record: recorded, dropAll: !enabled, withheld: Object.keys(catalog).filter(needsCredential), userHas: globalNames });
    for (const [name, outcome] of Object.entries(result.servers)) {
      if (outcome === 'handed-back') notes.push(theirs(name));
      else if (outcome === 'unchecked') unchecked.push(`"${name}"`);
    }
    if (result.record) lockfile.antigravityMcp = result.record;
    else delete lockfile.antigravityMcp;
    if (enabled) report(result);
  }

  /**
   * ADR 0031 addendum — keep the guard's key in the user-owned `.agents/hooks.json` in step with the guard script: the key is there
   * exactly while the script is a recorded projection (so it follows the lane, the refcounted owners, and `--no-native`). The file is
   * only merged, never overwritten; one that cannot be parsed, or a key the user edited, is left alone and reported.
   */
  private async syncAntigravityGuardHook(root: string, lockfile: LockfileManifest, registryDir: string, projections: ProjectionInfo[], links: Links): Promise<void> {
    const file = path.join(root, ANTIGRAVITY_HOOKS_FILE);
    const recorded = lockfile.antigravityHooks;
    if (lockfile.projections?.[ANTIGRAVITY_GUARD_SCRIPT] === undefined) {
      if (recorded) {
        await assertInside(links, file);
        await removeAntigravityHook(file, { createdFile: recorded.createdFile });
        delete lockfile.antigravityHooks;
      }
      return;
    }
    const entry = loadGuardHookEntry(registryDir);
    const existedBefore = await fs.pathExists(file);
    await assertInside(links, file);
    const result = await mergeAntigravityHook(file, entry, { replaceHash: recorded?.entryHash });
    lockfile.antigravityHooks = {
      file: ANTIGRAVITY_HOOKS_FILE,
      entryHash: result.status === 'modified' && recorded ? recorded.entryHash : result.entryHash,
      createdFile: recorded ? recorded.createdFile : !existedBefore,
    };
    const warnings: string[] = [];
    if (result.status === 'skipped-invalid') {
      warnings.push(`Antigravity guard hook not registered: ${ANTIGRAVITY_HOOKS_FILE} is not valid JSON (comments or trailing commas?). It was left untouched — add this entry to it by hand:\n${JSON.stringify({ [ANTIGRAVITY_HOOK_NAME]: entry }, null, 2)}`);
    } else if (result.status === 'modified') {
      warnings.push(`The "${ANTIGRAVITY_HOOK_NAME}" hook in ${ANTIGRAVITY_HOOKS_FILE} was edited by hand; left as-is.`);
    }
    projections.push({ host: 'antigravity', path: ANTIGRAVITY_HOOKS_FILE, kind: 'hook', warnings });
  }

  /**
   * Plan 023 B (ADR 0022, D4) — resolve the state dir for this install. An explicit `targetDir`
   * is a location hint; a requested (or implied) store shape always lands in `.agents/`, and a
   * sidecar is used only when nothing needs the store: any non-Claude fan-out or the plugin lane
   * (both write under `.agents/plugins/`) forces the store (strangler-safe, ADR 0022 decision 4).
   */
  private static resolveInstallStateDir(scope: InstallScope, options: InstallOptions, fanoutHosts: string[]): string {
    const discovered = resolveStateDir(scope, options.targetDir, { preferShape: options.storeShape ?? 'store' });
    const needsStore = options.storeShape === 'store'
      || fanoutHosts.some(h => h !== 'claude')
      || options.pluginLane === true;
    if (needsStore && isSidecarDir(discovered)) return stateDirFor(workspaceRootOf(discovered), 'store');
    return discovered;
  }

  /**
   * What a move into the library takes along, decided before the first write (ADR 0022, ADR 0153); undefined when this run moves nothing.
   * The library is written from the package, so every recorded Bundle has to be in this release, and nothing foreign may be in its place.
   */
  private async planMove(plan: DeliveryPlan): Promise<Move | undefined> {
    const { stateDir, targetDirs, scope, resolved } = plan;
    if (isSidecarDir(stateDir) || !targetDirs.includes(stateDir) || await fs.pathExists(lockfilePathIn(stateDir))) return undefined;
    const root = workspaceRootOf(stateDir);
    const places = [stateDirFor(root, 'sidecar'), path.join(root, ...FORMER_SIDECAR_DIR.split('/'))];
    const sidecar = places.find(dir => fs.existsSync(lockfilePathIn(dir)));
    if (!sidecar) return undefined;
    const record = await this.readLockfile(lockfilePathIn(sidecar));
    adoptOldItems(record);
    const owners = new Set([...record.installed.bundles, ...(record.installed.items ?? []).map(itemOwner)]);
    owners.delete(ownerOf(resolved));
    const others: ResolvedAssets[] = [];
    for (const name of [...owners].map(owner => itemOf(owner) ?? owner)) {
      others.push(await this.registry.resolve(name).catch(() => {
        throw new Error(`Nothing was moved. The install in .claude/.agents-universe/ records "${name}", which this release does not have, so its files cannot be written into .agents/. Remove it (agents remove ${name}${scope === 'global' ? ' -g' : ''}) and run the command again.`);
      }));
    }
    const files: string[] = [];
    const foreign = new Set<string>();
    for (const assets of [resolved, ...others]) {
      const planned = await this.plannedFiles({ ...plan, resolved: assets, fanout: [], antigravity: plan.antigravity && assets === resolved });
      for (const file of planned) {
        if (file.kind !== 'library' || file.targetDir !== stateDir) continue;
        if (!await this.isFreeForMove(root, file.file, file.key, await file.next(), record.files[file.key]?.hash)) foreign.add(file.key);
        if (assets !== resolved) files.push(file.file);
      }
    }
    return { sidecar, record, method: record.method ?? 'copy', others, files, foreign: [...foreign] };
  }

  /** May the move write here? Nothing is there, it is what would be written (or the start of it), or its marker or recorded hash shows it is ours. */
  private async isFreeForMove(root: string, file: string, key: string, next: Buffer, hash: string | undefined): Promise<boolean> {
    // A link at our item is only unlinked, never written through.
    if (await linkAtItem(root, file)) return true;
    const existing = await fs.readFile(file).catch(() => null);
    // A folder in the place of a file is named by the check of what fits, with everything else in the way.
    if (existing === null || sameText(existing, next) || (existing.length > 0 && isUnfinished(existing, next))) return true;
    if ((await codexRecordAt(root)).matches(file, existing)) return true;
    // Behind a link out of the workspace neither a hash nor a marker is proof: what is there may be anyone's.
    if ((await linksOut(root, path.dirname(file))).length > 0) return false;
    return (!!hash && hasHash(existing, hash)) || isProvenOurs(file, key, [hash]);
  }

  /** A link or a copy for one owner in a move: as asked, else as recorded for what was installed before. */
  private static moveMethod(move: Move, owner: string, options: InstallOptions, method: InstallMethod): InstallMethod {
    const asked: InstallMethod | undefined = options.copy ? 'copy' : options.symlink ? 'symlink' : undefined;
    const recorded = move.record.installed.bundles.includes(owner) || (move.record.installed.items ?? []).some(name => itemOwner(name) === owner);
    return asked ?? (recorded ? move.method : method);
  }

  /**
   * Plan 023 A (owner D1–D2) — the plain-session guard. Runs only when the Claude lane runs.
   * An explicit `options.sessionGuard` wins and is recorded; otherwise the recorded decision is
   * re-applied (sticky yes re-merges idempotently, sticky no writes nothing); never decided ⇒
   * nothing is written (the CLI asks). `project`/`local` are workspace files and are ignored for
   * global installs; `user` (home settings) is honoured only when requested explicitly.
   */
  private async applySessionGuard(
    scope: InstallScope,
    workspaceRoot: string,
    lockfile: LockfileManifest,
    options: InstallOptions,
    projections: ProjectionInfo[],
  ): Promise<SessionGuardStep> {
    const links: Links = { root: workspaceRoot, follow: scope === 'global' || options.followLinks === true };
    let recorded = lockfile.sessionGuard;
    // A record of another account's settings file (a moved home folder, a shared lockfile) is replaced only when the user says what
    // the guard is to be; the file it names is left as it is.
    let foreign: string | undefined;
    if (options.sessionGuard !== undefined && recorded && !('off' in recorded) && await isForeignGuardFile(recorded.file)) {
      foreign = recorded.file;
      recorded = undefined;
    }
    const sayReplaced = (): void => {
      if (foreign !== undefined) projections.push({ host: 'claude', path: foreign, warnings: [`The session guard record named ${foreign}, which is not this account's settings file. The record was replaced; that file was not touched.`] });
    };
    let variant: 'project' | 'local' | 'user' | false | undefined = options.sessionGuard;
    if (variant === undefined && recorded) {
      variant = 'off' in recorded ? false : variantOfRecordedFile(recorded.file);
    }
    if (variant === undefined) return { warnings: [] };
    if (variant === false) {
      // Off means off: the entries a recorded guard left in its settings file go too (only ours and not hand-edited; an edited one is
      // left and reported). Idempotent: a second run finds nothing.
      const warnings: string[] = [];
      let removed = false;
      let file: string | undefined;
      if (recorded && !('off' in recorded)) {
        file = path.isAbsolute(recorded.file) ? recorded.file : path.join(workspaceRoot, recorded.file);
        await this.assertGuardInside(links, file);
        const outcome = await removeSessionGuards(file, workspaceRoot, { createdFile: recorded.createdFile, recordedHash: recorded.handlerHash, recordedScriptHash: recorded.scriptHash });
        removed = outcome.status === 'removed' || outcome.status === 'deleted-file';
        if (outcome.status === 'skipped-invalid') {
          warnings.push(`Session guard not removed: ${recorded.file} is not valid JSON (comments or trailing commas?), so agents-universe left it untouched. Remove the agents-universe guard entries from it by hand.`);
        } else if (outcome.left > 0) {
          warnings.push(`Session guard in ${recorded.file} was edited by hand, so ${outcome.left} entr${outcome.left === 1 ? 'y was' : 'ies were'} left in place; remove ${outcome.left === 1 ? 'it' : 'them'} by hand.`);
        }
        const scriptNote = sessionGuardScriptLeftNote(file, outcome, abs => displaySessionGuardPath(abs, workspaceRoot));
        if (scriptNote) warnings.push(scriptNote);
        if (outcome.teamNote) warnings.push(outcome.teamNote);
        if (removed || warnings.length > 0) projections.push({ host: 'claude', path: recorded.file, warnings });
      }
      lockfile.sessionGuard = { off: true };
      sayReplaced();
      return { choice: 'off', file, userFile: recorded !== undefined && !('off' in recorded) && path.isAbsolute(recorded.file), removed, warnings };
    }
    if (scope === 'global' && variant !== 'user') return { warnings: [] };

    const file = resolveSessionGuardFile(variant, workspaceRoot);
    const recordedFile = variant === 'user' ? file : this.toPosix(path.relative(workspaceRoot, file));
    // The same file when the paths differ only in slash style or (on Windows) letter case: that is not a move. Nor is it when they differ
    // lexically but name one physical file (an 8.3 short name, a junction or symlink, /var and /private/var): stripping "the earlier file"
    // would then strip the file that was just written. The record is simply re-pointed to the current path.
    const earlierRecordedFile = recorded && !('off' in recorded) ? (path.isAbsolute(recorded.file) ? recorded.file : path.join(workspaceRoot, recorded.file)) : undefined;
    const sameLexically = recorded && !('off' in recorded) && sameSessionGuardPath(recorded.file, recordedFile, workspaceRoot);
    const samePhysically = !sameLexically && earlierRecordedFile !== undefined && (await sameSessionGuardFile(earlierRecordedFile, file));
    const sameFileRecord = recorded && !('off' in recorded) && (sameLexically || samePhysically) ? recorded : undefined;
    // The user settings file is shared by every install, and a way out (`agents update --no-session-guard` from another install) may have
    // removed the guard on purpose. A plain update or install therefore never re-creates a guard that is entirely absent from it; an
    // explicit `--session-guard` does, and a guard that is present but outdated is renewed. Project and local files belong to one project
    // and are restored as before.
    if (variant === 'user' && options.sessionGuard === undefined && sameFileRecord) {
      const state = await inspectSessionGuard(file, sameFileRecord.handlerHash);
      if (state === 'missing' || state === 'absent') {
        const warnings = [`Session guard not restored in ${file}: it is absent from the user settings file, which every install shares, and a plain update does not re-create it there (a way out may have removed it on purpose). To restore it, run: ${sessionGuardRestoreCommand(scope)}`];
        // Another install's team guard may still be there (ADR 0137). It is kept current: what this install uses is recorded in it.
        if (await hasSessionTeamGuardEntry(file)) {
          const teamWarning = await syncSessionTeamGuard(file, await installedLeadTeams(workspaceRoot, lockfile), workspaceRoot);
          if (teamWarning) warnings.push(teamWarning);
        }
        projections.push({ host: 'claude', path: recordedFile, warnings });
        return { warnings };
      }
    }
    // The record holds one place. When the guard moves to another place, the entries written to the earlier file would be left untracked
    // (and `--no-session-guard` could not find them), so the careful removal runs on the earlier file. It runs AFTER the target took the
    // guard: the target is written first, and only when its merge says our current entries and our script are there is the earlier file
    // stripped and the lockfile recorded on the target. Any other outcome leaves the earlier file, its script and the record as they were.
    const warnings: string[] = [];
    const moving = recorded !== undefined && !('off' in recorded) && sameFileRecord === undefined;
    const earlierRecord = moving ? (recorded as Extract<typeof recorded, { file: string }>) : undefined;
    const earlierFile = earlierRecord === undefined ? undefined : path.isAbsolute(earlierRecord.file) ? earlierRecord.file : path.join(workspaceRoot, earlierRecord.file);
    // One recorded script hash for the check and the write: the earlier record's when the earlier and the target share a script file.
    const scriptHash = earlierRecord !== undefined && earlierFile !== undefined
      ? (sameSessionGuardPath(sessionGuardScriptPath(earlierFile), sessionGuardScriptPath(file)) ? earlierRecord.scriptHash : undefined)
      : sameFileRecord?.scriptHash;
    const existedBefore = await fs.pathExists(file);
    const scriptTarget = sessionGuardScriptPath(file);
    const scriptExistedBefore = await fs.pathExists(scriptTarget);
    // The target's bytes before the merge, so a refused move can leave it exactly as it was (a group the merge added is taken out with them).
    const targetBefore: Buffer | undefined = moving && existedBefore ? await fs.readFile(file).catch(() => undefined) : undefined;
    // The same for the script: a merge may renew an earlier text of ours in it, and a refused move puts that back.
    const scriptBefore: Buffer | undefined = moving && scriptExistedBefore ? await fs.readFile(scriptTarget).catch(() => undefined) : undefined;
    const rerunMove = `agents update --all${scope === 'global' ? ' --global' : ''} --session-guard ${variant}`;
    const refuseMove = async (why: string, fix: string): Promise<SessionGuardStep> => {
      let notRestored: string | undefined;
      try {
        if (!existedBefore) await fs.remove(file);
        else if (targetBefore !== undefined) {
          const now = await fs.readFile(file).catch(() => undefined);
          if (now === undefined || !now.equals(targetBefore)) await fs.writeFile(file, targetBefore);
        }
      } catch (error) {
        // Say so: the target may hold what the merge wrote. The earlier file is untouched either way.
        notRestored = error instanceof Error ? error.message : String(error);
      }
      try {
        // The merge may have renewed an earlier text of ours in the script: put it back as it was.
        if (scriptBefore !== undefined) {
          const now = await fs.readFile(scriptTarget).catch(() => undefined);
          if (now === undefined || !now.equals(scriptBefore)) await writeStateFile(path.dirname(scriptTarget), path.basename(scriptTarget), scriptBefore.toString('utf8'), links);
        }
      } catch (error) {
        notRestored ??= `the script file ${this.sessionGuardScriptLabel(recordedFile, workspaceRoot)}: ${error instanceof Error ? error.message : String(error)}`;
      }
      // The merge may have written a script file into a place that had none; take it back (only if it is ours and no entry runs it). Not
      // when the target could not be put back: its entries may still name that script. A failure is a sentence, never a raw error.
      let scriptUndoError: string | undefined;
      if (!scriptExistedBefore && notRestored === undefined) {
        try {
          await undoSessionGuardScript(file, scriptHash);
        } catch (error) {
          scriptUndoError = error instanceof Error ? error.message : String(error);
        }
      }
      // When the entries of another settings file (the earlier one) run that same script and it was missing, it stays: say so, so that
      // "nothing changed" stays true.
      const recreated = !scriptExistedBefore && notRestored === undefined && scriptUndoError === undefined && (await fs.pathExists(scriptTarget));
      // Name the file that really runs the script: the target's sibling, which is the earlier file only in a move between project and local.
      const user = recreated ? await sessionGuardScriptUsedBy(file).catch(() => undefined) : undefined;
      const userLabel = user === undefined ? undefined : displaySessionGuardPath(user.file, workspaceRoot);
      const runBy = user === undefined || userLabel === undefined
        ? 'which other hook entries run'
        : user.unreadable ? `which ${userLabel} may run (it could not be read)` : `which the entries in ${userLabel} run`;
      const scriptLabel = this.sessionGuardScriptLabel(recordedFile, workspaceRoot);
      const outcome = notRestored !== undefined
        ? `The guard stays in ${earlierRecord?.file}, but ${recordedFile} could not be restored to its earlier content (${notRestored}); check it by hand.`
        : scriptUndoError !== undefined
          ? `The guard stays in ${earlierRecord?.file}; the script file ${scriptLabel} that was written there could not be removed (${scriptUndoError}); delete it by hand.`
          : recreated
            ? `The guard stays in ${earlierRecord?.file}; the only change is that the script file ${scriptLabel}, ${runBy}, was missing and was re-created.`
            : `Nothing was changed: the guard stays in ${earlierRecord?.file}.`;
      const refused = [`Session guard not moved to ${recordedFile}: ${why} ${outcome} ${fix} then run ${rerunMove}.`];
      projections.push({ host: 'claude', path: recordedFile, warnings: refused });
      return { choice: 'on', file, userFile: variant === 'user', merge: 'move-refused', ...(recreated ? { script: 'created' as const } : {}), ...(notRestored !== undefined ? { notRestored: true } : {}), warnings: refused };
    };
    await this.assertGuardInside(links, file);
    if (moving && earlierFile !== undefined) await this.assertGuardInside(links, earlierFile);
    let result: Awaited<ReturnType<typeof mergeSessionGuard>>;
    try {
      result = await mergeSessionGuard(file, { replaceHash: sameFileRecord?.handlerHash, recordedScriptHash: scriptHash });
    } catch (error) {
      if (!moving) throw error;
      return refuseMove(`writing there failed (${error instanceof Error ? error.message : String(error)}).`, 'Make the file writable,');
    }
    // The earlier file did not exist, so the first comparison could not tell: now that the merge has created the target, ask again. If the two
    // names are one file, nothing is stripped; the record is only re-pointed.
    const nowSame = moving && earlierFile !== undefined && (result.status === 'created' || result.status === 'merged' || result.status === 'unchanged') && (await sameSessionGuardFile(earlierFile, file));
    if (moving && !nowSame && earlierRecord !== undefined && earlierFile !== undefined) {
      if (result.status === 'script-edited') {
        return refuseMove(`the script file ${this.sessionGuardScriptLabel(recordedFile, workspaceRoot)} there was edited by hand or cannot be read as a file, and the entries would run it.`, 'Delete or restore that file,');
      }
      if (result.status === 'skipped-invalid') {
        return refuseMove(`${recordedFile} is not valid JSON or cannot be read (comments or trailing commas? a folder?), so no entries could be written there.`, 'Fix or remove that file,');
      }
      // The merge status is not proof that the target guards: it also says `merged` when it added one missing group beside a group of ours
      // that was edited by hand. Both matcher groups must be ours and current, and the script ours, before the earlier file is touched.
      const wired = (result.status === 'created' || result.status === 'merged' || result.status === 'unchanged')
        && (await inspectSessionGuard(file)) === 'wired'
        && (await inspectSessionGuardScript(file)) === 'present';
      if (!wired) {
        return refuseMove(`${recordedFile} holds hook entries of ours that were edited by hand, so the current entries could not be written there.`, 'Remove or restore those entries,');
      }
      let moved: Awaited<ReturnType<typeof removeSessionGuards>> | undefined;
      try {
        moved = await removeSessionGuards(earlierFile, workspaceRoot, { createdFile: earlierRecord.createdFile, recordedHash: earlierRecord.handlerHash, recordedScriptHash: earlierRecord.scriptHash });
      } catch (error) {
        // The target already holds the guard, so the record goes to the target; the earlier file still holds entries of ours.
        warnings.push(`Session guard moved to ${file}, but our entries in ${earlierFile} could not be removed (${error instanceof Error ? error.message : String(error)}). Make that file writable and remove by hand the hook entries in it that run agents-universe-session-guard.js; until then it holds a second copy of the guard.`);
      }
      if (moved !== undefined) {
        // The target now holds the entries that run a shared script: that is not news.
        const targetHoldsIt = moved.script === 'kept-shared' && moved.scriptSharedWith !== undefined && sameSessionGuardPath(moved.scriptSharedWith, file);
        const scriptNote = targetHoldsIt ? undefined : sessionGuardScriptLeftNote(earlierFile, moved, abs => displaySessionGuardPath(abs, workspaceRoot));
        if (scriptNote) warnings.push(scriptNote);
        if (moved.teamNote) warnings.push(moved.teamNote);
        if (moved.status === 'removed' || moved.status === 'deleted-file') {
          warnings.push(`Session guard moved from ${earlierFile} to ${file}: our entries were removed from ${earlierFile}.`);
        } else if (moved.status === 'skipped-invalid') {
          warnings.push(`Session guard moved to ${file}, but ${earlierFile} is not valid JSON, so agents-universe left it untouched. Remove the agents-universe guard entries from it by hand.`);
        }
        if (moved.left > 0) {
          warnings.push(`Session guard moved to ${file}, but ${moved.left} edited entr${moved.left === 1 ? 'y' : 'ies'} in ${earlierFile} ${moved.left === 1 ? 'was' : 'were'} left in place; remove ${moved.left === 1 ? 'it' : 'them'} by hand.`);
        }
      }
    }
    lockfile.sessionGuard = {
      file: recordedFile,
      handlerHash: result.handlerHash,
      createdFile: sameFileRecord ? sameFileRecord.createdFile : nowSame && earlierRecord !== undefined ? (existedBefore ? earlierRecord.createdFile : true) : !existedBefore,
      scriptHash: result.script.hash,
    };
    sayReplaced();
    if (result.status === 'skipped-invalid') {
      warnings.push(`Session guard not written: ${recordedFile} is not valid JSON (comments or trailing commas?). It was left untouched — paste this into it by hand (the script file ${this.sessionGuardScriptLabel(recordedFile, workspaceRoot)} it names was written):\n${sessionGuardSnippet(variant)}`);
    } else if (result.status === 'modified') {
      warnings.push(`Session guard in ${recordedFile} was edited by hand; left as-is (run with --force after removing it to restore).`);
    }
    if (result.status === 'script-edited') {
      const kind = await sessionGuardEntriesKind(file, sameFileRecord?.handlerHash);
      const what = kind === 'none'
        ? `nothing guards plain Claude sessions through ${recordedFile}`
        : kind === 'inline'
          ? 'the inline entry of ours already there keeps guarding as before'
          : kind === 'edited-inline'
            ? 'an entry of ours already there was edited by hand and what it allows is not known'
            : kind === 'file'
              ? 'the entries there run that file, so what they allow is up to it'
              : '';
      // A plain update never re-creates a guard that is absent from the shared user file: name the command that does.
      const rerun = variant === 'user' && kind === 'none' ? sessionGuardRestoreCommand(scope) : 'agents update';
      warnings.push(`Session guard not written or renewed in ${recordedFile}: the script file ${this.sessionGuardScriptLabel(recordedFile, workspaceRoot)} was edited by hand or cannot be read as a file, and the entries would run it, so ${recordedFile} was left as it is${what ? ` (${what})` : ''}. Delete or restore that file, then run ${rerun}.`);
    }
    // ADR 0112: with the session guard goes the leads' team limit, which holds in a headless run too.
    const teamWarning = await syncSessionTeamGuard(file, await installedLeadTeams(workspaceRoot, lockfile), workspaceRoot);
    if (teamWarning) warnings.push(teamWarning);
    projections.push({ host: 'claude', path: recordedFile, warnings });
    return { choice: 'on', file, userFile: variant === 'user', merge: result.status, script: result.script.status, warnings };
  }

  /** The session guard's script file as the user reads it: workspace-relative for a project or local settings file, absolute for the user file. */
  /** The settings file is merged into, and our scripts are written in the folder beside it. */
  private async assertGuardInside(links: Links, settingsFile: string): Promise<void> {
    await assertInside(links, settingsFile);
    await assertInside(links, path.dirname(sessionGuardScriptPath(settingsFile)));
  }

  private sessionGuardScriptLabel(recordedFile: string, workspaceRoot: string): string {
    if (path.isAbsolute(recordedFile)) return sessionGuardScriptPath(recordedFile);
    return this.toPosix(path.relative(workspaceRoot, sessionGuardScriptPath(path.join(workspaceRoot, recordedFile))));
  }

  /**
   * `agents update --session-guard` / `--no-session-guard`: apply the settings-level guard choice to one install's lockfile on its own, without
   * a re-install. It must work when the re-install is skipped (user-modified files), because it is the way out of a guard that blocks. A
   * guard in a file that cannot be changed (invalid JSON) or was edited by hand is reported, never forced. Returns whether the lockfile or
   * its settings file changed, and the notes to show: one line that starts `Changed:` or `Left as it was:` naming the lockfile, then the warnings.
   * A lockfile that records no session guard and has no Claude lane gets nothing, not even a recorded "off": a later Claude install must not
   * honour a "no" the user never gave.
   */
  public async applySessionGuardChoice(
    targetDir: string,
    scope: InstallScope,
    choice: 'project' | 'local' | 'user' | false | true,
    { followLinks }: { followLinks?: boolean } = {},
  ): Promise<SessionGuardChoiceResult> {
    await assertStateDirUsable(targetDir, { replaceGuard: true });
    await assertStaysInside([[targetDir, scope]], { followLinks, replaceGuard: true });
    const links = linksFor(targetDir, scope, followLinks);
    const lockfilePath = path.join(targetDir, 'agents-universe.json');
    const label = `${lockfilePath} (${scope} scope)`;
    if (!await fs.pathExists(lockfilePath)) return { changed: false, notes: [`Left as it was: ${label}: there is no lockfile there.`] };
    const lockfile: LockfileManifest = await fs.readJson(lockfilePath);
    const recorded = lockfile.sessionGuard;
    const hasGuardRecord = recorded !== undefined && !('off' in recorded);
    const hasClaudeLane = (lockfile.fanout ?? []).includes('claude');
    // A bare `--session-guard` turns the guard on where it was, and in the project's settings file when it never was.
    const variant: 'project' | 'local' | 'user' | false =
      choice === true ? (hasGuardRecord ? variantOfRecordedFile(recorded.file) : scope === 'global' ? 'user' : 'project') : choice;
    if (variant === false && !hasGuardRecord && !hasClaudeLane) {
      return { changed: false, notes: [`Left as it was: ${label}: it records no session guard and has no Claude lane, so there is nothing to turn off.`] };
    }
    if (variant !== false && !hasClaudeLane) {
      return { changed: false, notes: [`Left as it was: ${label}: the session guard is part of the Claude lane, and this install does not project into Claude (add it with --fanout claude).`] };
    }
    const before = JSON.stringify(lockfile.sessionGuard);
    const options: InstallOptions = { sessionGuard: variant, followLinks };
    const projections: ProjectionInfo[] = [];
    const step = await this.applySessionGuard(scope, workspaceRootOf(targetDir), lockfile, options, projections);
    await writeLockfileAt(lockfilePath, lockfile, links);

    const warnings = projections.flatMap(projection => projection.warnings ?? []);
    if (step.choice === undefined) {
      return { changed: false, notes: [`Left as it was: ${label}: a global install can hold the session guard only in the user settings file (--session-guard user).`, ...warnings] };
    }
    const shared = step.file !== undefined && step.userFile === true
      ? ` ${step.file} is the user settings file, shared by every install: another install that records the guard there will show it as missing, and its plain update does not re-create it. To put it back on purpose, run ${sessionGuardRestoreCommand('project')} (with --global for the global install).`
      : '';
    if (step.choice === 'off') {
      const what = step.file === undefined
        ? 'recorded the session guard as off; it recorded no guard, so no settings file was touched.'
        : step.removed
          ? `recorded the session guard as off and removed our entries from ${step.file}.${shared}`
          : `recorded the session guard as off; ${step.file} held no entries of ours that could be removed.`;
      return { changed: true, notes: [`Changed: ${label}: ${what}`, ...warnings] };
    }
    const recordChanged = JSON.stringify(lockfile.sessionGuard) !== before;
    if (step.merge === 'move-refused') {
      // A refused move that re-created the script the earlier entries run did change something: say so.
      const repaired = step.script === 'created';
      const stays = `the session guard was not moved to ${step.file}; it stays in ${hasGuardRecord ? recorded.file : 'its earlier file'}`;
      // A target that could not be put back may differ from what it was: not "Left as it was".
      if (step.notRestored === true) return { changed: true, notes: [`Changed: ${label}: ${stays}, but ${step.file} could not be restored to its earlier content (details below).`, ...warnings] };
      return { changed: repaired, notes: [`${repaired ? 'Changed' : 'Left as it was'}: ${label}: ${stays}.`, ...warnings] };
    }
    if (step.merge === 'skipped-invalid') {
      // No entry was written: the guard is not on in that file, whatever the record says. The script file may have been (it is what the pasted entry names).
      const scriptCreated = step.script === 'created' || step.script === 'renewed';
      const scriptWritten = scriptCreated && step.file !== undefined ? ` Its script file ${displaySessionGuardPath(sessionGuardScriptPath(step.file), workspaceRootOf(targetDir))} was ${step.script === 'created' ? 'written' : 'renewed'}.` : '';
      return {
        changed: recordChanged || scriptCreated,
        notes: [
          recordChanged
            ? `Changed: ${label}: recorded the choice for ${step.file}, but the session guard is not on in ${step.file}: that file is not valid JSON or cannot be read, so no entry was written.${scriptWritten} Paste the snippet below into it by hand.`
            : `${step.script === 'created' || step.script === 'renewed' ? 'Changed' : 'Left as it was'}: ${label}: the session guard is not on in ${step.file}: that file is not valid JSON or cannot be read, so no entry was written.${scriptWritten} Paste the snippet below into it by hand.`,
          ...warnings,
        ],
      };
    }
    if (step.merge === 'script-edited') {
      // Nothing was wired: the script file at that path is not ours. Say so, and do not claim the guard is on.
      return {
        changed: recordChanged,
        notes: [recordChanged ? `Changed: ${label}: recorded the choice for ${step.file}, but the session guard was not written.` : `Left as it was: ${label}: the session guard was not written or renewed in ${step.file}.`, ...warnings],
      };
    }
    const entriesChanged = step.merge === 'created' || step.merge === 'merged';
    const scriptRepaired = step.script === 'created' || step.script === 'renewed';
    const changed = recordChanged || entriesChanged || scriptRepaired;
    const scriptLabel = step.file === undefined ? '' : displaySessionGuardPath(sessionGuardScriptPath(step.file), workspaceRootOf(targetDir));
    const repair = scriptRepaired ? ` Its script file ${scriptLabel} was ${step.script === 'created' ? 're-created' : 'renewed'}.` : '';
    return {
      changed,
      notes: [
        changed
          ? `Changed: ${label}: the session guard is on in ${step.file}.${repair}`
          : `Left as it was: ${label}: the session guard was already on in ${step.file}.`,
        ...warnings,
      ],
    };
  }

  /**
   * Plan 024 S4 (owner decisions E2/E4) — the opt-in command-permission preset. Written ONLY to
   * `.claude/settings.local.json`, never the shared `.claude/settings.json`, regardless of what
   * `sessionGuard` variant is also requested. Off by default, never implied by `-y`. Applies to
   * every fan-out host that has a verified renderer (Claude only today); any other requested host
   * gets an honest "not supported yet" warning instead of a guessed file.
   */
  private async applyPermissionPreset(
    scope: InstallScope,
    workspaceRoot: string,
    lockfile: LockfileManifest,
    options: InstallOptions,
    fanoutHosts: string[],
    projections: ProjectionInfo[],
  ): Promise<void> {
    const recorded = lockfile.permissionPreset;
    const tier = options.permissionPreset ?? (recorded && !('off' in recorded) ? recorded.tier : undefined);
    if (tier === undefined) return;
    if (tier === false) {
      lockfile.permissionPreset = { off: true };
      return;
    }
    if (scope === 'global') return; // Plan 024 S4: workspace-local only, never a global default.

    const unsupported = fanoutHosts.filter(h => h !== 'claude' && !SUPPORTED_PERMISSION_PRESET_HOSTS.includes(h));
    for (const host of unsupported) {
      projections.push({ host, path: '', warnings: [`Permission preset not supported for ${host} yet — no file written for it. Claude still received it if selected.`] });
    }
    if (!fanoutHosts.includes('claude')) return;

    const file = path.join(workspaceRoot, '.claude', 'settings.local.json');
    const recordedFile = this.toPosix(path.relative(workspaceRoot, file));
    const existedBefore = await fs.pathExists(file);
    await assertInside({ root: workspaceRoot, follow: options.followLinks === true }, file);
    const result = await mergePermissionPreset(file, tier);
    const warnings: string[] = [];
    if (result.status === 'skipped-invalid') {
      warnings.push(`Permission preset not written: ${recordedFile} is not valid JSON (comments or trailing commas?). Left untouched.`);
    } else {
      lockfile.permissionPreset = {
        tier,
        file: recordedFile,
        entries: result.entries,
        createdFile: recorded && !('off' in recorded) ? recorded.createdFile : !existedBefore,
      };
    }
    projections.push({ host: 'claude', path: recordedFile, warnings });
  }

  // ADR 0016: Silent auto-migration of legacy .agents/workflows/*.md into
  // .agents/skills/workflow-<name>/SKILL.md, synchronizing lockfiles and pruning empty dirs.
  public async migrateLegacyWorkspaceWorkflows(targetDir: string, lockfile?: LockfileManifest, links: Links = { root: workspaceRootOf(targetDir), follow: false }): Promise<number> {
    const subPaths = AgentHostAdapter.getSubPaths(targetDir);
    let migratedCount = 0;

    let targetLockfile: LockfileManifest | undefined = lockfile;
    let lockfileLoadedFromDisk = false;

    if (!targetLockfile && (await fs.pathExists(subPaths.lockfile))) {
      try {
        targetLockfile = await fs.readJson(subPaths.lockfile);
        lockfileLoadedFromDisk = true;
      } catch {}
    }

    if (await fs.pathExists(subPaths.workflowsDir)) {
      await assertInside(links, subPaths.workflowsDir);
      await assertInside(links, subPaths.skillsDir);
      const entries = await fs.readdir(subPaths.workflowsDir).catch(() => []);
      for (const entry of entries) {
        if (entry.endsWith('.md')) {
          const legacyPath = path.join(subPaths.workflowsDir, entry);
          // Only a plain file is a workflow of an earlier release: a folder or a link so named is the user's.
          if (!(await fs.lstat(legacyPath)).isFile()) continue;
          let skillName = entry.replace(/\.md$/, '').replace(/--/g, '-');
          if (!skillName.startsWith('workflow-')) {
            skillName = `workflow-${skillName}`;
          }
          const targetSkillDir = path.join(subPaths.skillsDir, skillName);
          const targetSkillFile = path.join(targetSkillDir, 'SKILL.md');

          let written = false;
          const recorded = targetLockfile?.files?.[this.toPosix(path.relative(targetDir, legacyPath))]?.hash;
          const unedited = !!recorded && await fileHasHash(legacyPath, recorded).catch(() => false);
          if (!(await canBeRead(targetSkillFile))) {
            written = true;
            const legacyContent = await fs.readFile(legacyPath, 'utf8');
            let skillContent = legacyContent;
            const fmMatch = legacyContent.match(/^---\r?\n([\s\S]+?)\r?\n---/);
            if (fmMatch) {
              try {
                const meta = YAML.parse(fmMatch[1]) || {};
                meta.name = skillName;
                if (!meta.metadata) {
                  meta.metadata = {
                    author: 'Agents Universe',
                    version: '1.0.0',
                    icon: '🔄',
                  };
                }
                const rest = legacyContent.replace(/^---\r?\n[\s\S]+?\r?\n---/, '');
                skillContent = `---\n${YAML.stringify(meta).trim()}\n---${rest}`;
              } catch {}
            }
            await writeOwnFile(targetDir, path.relative(targetDir, targetSkillFile), skillContent, links);
            if (!unedited) forgetWrite(targetSkillFile);
          }
          // The Skill was already there, so this text has no other copy: it goes only when it is what we installed.
          if (!written && !unedited) continue;
          await saveBeforeChange(legacyPath);
          await fs.remove(legacyPath).catch(() => {});
          migratedCount++;

          if (targetLockfile) {
            const legacyRel = this.toPosix(path.relative(targetDir, legacyPath));
            const newRel = this.toPosix(path.relative(targetDir, targetSkillFile));
            if (targetLockfile.files && targetLockfile.files[legacyRel]) {
              const record = targetLockfile.files[legacyRel];
              // What was written here is a copy of ours: the record says so, or a removal would take it for the user's file.
              if (written) targetLockfile.files[newRel] = unedited ? { ...record, method: 'copy', hash: await this.calculateHash(targetSkillFile) } : record;
              delete targetLockfile.files[legacyRel];
            }
            if (targetLockfile.installed && targetLockfile.installed.skills) {
              if (!targetLockfile.installed.skills.includes(skillName)) {
                targetLockfile.installed.skills.push(skillName);
              }
            }
          }
        }
      }
      const remaining = await fs.readdir(subPaths.workflowsDir).catch(() => []);
      if (remaining.length === 0) {
        await fs.remove(subPaths.workflowsDir).catch(() => {});
      }
    }

    if (targetLockfile && targetLockfile.installed && targetLockfile.installed.workflows && targetLockfile.installed.workflows.length > 0) {
      for (const w of targetLockfile.installed.workflows) {
        let skillName = w.replace(/\.md$/, '').replace(/--/g, '-');
        if (!skillName.startsWith('workflow-')) {
          skillName = `workflow-${skillName}`;
        }
        if (targetLockfile.installed.skills && !targetLockfile.installed.skills.includes(skillName)) {
          targetLockfile.installed.skills.push(skillName);
        }
      }
      targetLockfile.installed.workflows = [];
    }

    if (targetLockfile && (lockfileLoadedFromDisk || (await fs.pathExists(subPaths.lockfile)))) {
      await writeLockfileAt(subPaths.lockfile, targetLockfile, links);
    }

    return migratedCount;
  }

  /**
   * Dry-run: compute the projection plan (paths + warnings) without writing anything.
   */
  private async buildProjections(
    fanoutHosts: string[],
    resolved: ResolvedAssets,
    registryDir: string,
    scope: InstallScope,
    targetDir?: string,
    pluginLane = false,
    nativeLanes: Partial<Record<AgentHost, boolean>> = {}
  ): Promise<ProjectionInfo[]> {
    const infos: ProjectionInfo[] = [];
    if (fanoutHosts.length === 0) return infos;
    const { root } = InstallEngine.projectionRoot(scope, targetDir);

    for (const host of fanoutHosts) {
      if (host === 'codex') {
        infos.push({ host, path: 'AGENTS.md', kind: 'bridge', warnings: [] });
        continue;
      }

      if (host === 'claude') {
        const { artifacts } = await planClaude(this.registry, resolved, { scope, registryDir, pluginLane, nativeLane: nativeLanes.claude === true });
        for (const artifact of artifacts) infos.push({ host, path: artifact.relPath, kind: artifact.kind, warnings: [] });
        continue;
      }

      const base = resolveHostProjectDir(host, root);
      const subdir = HOST_REGISTRY[host].agentsSubdir ?? 'agents';
      for (const agentFile of resolved.agents) {
        const content = await fs.readFile(path.join(registryDir, 'agents', agentFile), 'utf8');
        const res = HostProjector.projectAgent(content, HOST_REGISTRY[host].profile, this.canonicalRelAgent(agentFile));
        const dest = path.join(base, subdir, agentFile);
        infos.push({ host, path: this.toPosix(path.relative(root, dest)), kind: 'role', warnings: res.warnings });
      }
    }
    return infos;
  }

  /** The copy of one role for a harness other than Claude Code. */
  private async renderOtherRole(host: string, agentFile: string, registryDir: string): Promise<{ content: string; warnings: string[] }> {
    const content = await fs.readFile(path.join(registryDir, 'agents', agentFile), 'utf8');
    return HostProjector.projectAgent(content, HOST_REGISTRY[host].profile, this.canonicalRelAgent(agentFile));
  }

  /**
   * After an install that stopped: the recorded hash of each recorded file that it had already written says what the file holds now,
   * or the next run would take our own text for an edit of the user's. Nothing else in the record changes.
   */
  private async recordRewritten(targetDir: string, links: Links): Promise<void> {
    const lockPath = AgentHostAdapter.getSubPaths(targetDir).lockfile;
    const lockfile: LockfileManifest | null = await fs.readJson(lockPath).catch(() => null);
    if (!lockfile) return;
    const root = workspaceRootOf(targetDir);
    let changed = false;
    const current = async (file: string, hash: string | undefined): Promise<string | undefined> => {
      if (!hash || !hasWritten(file)) return hash;
      const now = await this.calculateHash(file).catch(() => hash);
      changed ||= now !== hash;
      return now;
    };
    for (const [key, record] of Object.entries(lockfile.files ?? {})) record.hash = (await current(path.join(targetDir, key), record.hash))!;
    for (const [key, record] of Object.entries(lockfile.projections ?? {})) record.hash = (await current(path.join(root, key), record.hash))!;
    for (const [key, hash] of Object.entries(lockfile.writtenHashes ?? {})) lockfile.writtenHashes![key] = (await current(path.join(root, key), hash))!;
    if (changed) await writeLockfileAt(lockPath, lockfile, links);
  }

  /** A file we write that gets no record of its own: its hash tells an edited file from ours the next time it is written. */
  private recordWritten(lockfile: LockfileManifest, relPath: string, content: string): void {
    lockfile.writtenHashes = { ...lockfile.writtenHashes, [relPath]: `sha256:${crypto.createHash('sha256').update(content, 'utf8').digest('hex')}` };
  }

  private codexBridge(resolved: ResolvedAssets): string {
    const assets: IndexableAsset[] = [];
    resolved.agents.forEach(f => assets.push({ name: f.replace(/\.md$/, ''), type: 'agent', relPath: `.agents/agents/${f}` }));
    resolved.workflows.forEach(f => assets.push({ name: f.replace(/\.md$/, ''), type: 'workflow', relPath: `.agents/workflows/${f}` }));
    resolved.skills.forEach(s => assets.push({ name: s, type: 'skill', relPath: `.agents/skills/${s}/SKILL.md` }));
    return HostProjector.buildAgentsMdIndex(assets);
  }

  /**
   * Every file that this run writes, with what it will hold. The check before the first write and the dry run read this one list, and a
   * test compares it with what an install really writes. Not in it: our record, and the settings files that are merged.
   */
  private async plannedFiles(plan: DeliveryPlan): Promise<PlannedFile[]> {
    const { stateDir, targetDirs, scope, options, resolved, registryDir, fanout, pluginLane, nativeLanes, antigravity } = plan;
    const root = workspaceRootOf(stateDir);
    const files: PlannedFile[] = [];
    const nativePlan = antigravity ? await AntigravityProjector.plan(resolved, registryDir) : undefined;
    const project = (artifacts: readonly PlannedProjectionArtifact[]): void => {
      for (const artifact of artifacts) files.push({ kind: 'projection', file: path.join(root, artifact.relPath), artifact });
    };

    // A sidecar gets no library files (ADR 0153), so nothing there is planned, in the way or saved as written over.
    for (const targetDir of targetDirs.filter(dir => !isSidecarDir(dir))) {
      const lockfile = await this.readDeliveryLockfile(targetDir);
      const native = targetDir === stateDir ? nativePlan : undefined;
      const add = (key: string, item: string, next: () => Promise<Buffer>, companion = false): void => {
        files.push({ kind: 'library', file: path.join(targetDir, key), targetDir, key, item, next, companion });
      };
      for (const agentFile of resolved.agents) {
        if (native?.coveredAgents.has(agentFile)) continue;
        add(`agents/${agentFile}`, `agents/${agentFile}`, async () => {
          const text = await fs.readFile(path.join(registryDir, 'agents', agentFile));
          return hasHostSections(text.toString('utf8')) ? Buffer.from(hostSections(text.toString('utf8'), 'antigravity'), 'utf8') : text;
        });
      }
      const implicit = !isSidecarDir(targetDir) && InstallEngine.effectiveImplicitStore(options, lockfile);
      const shadowed = implicit ? InstallEngine.replacedByRecordedWorkflow(lockfile) : new Set<string>();
      for (const skillName of resolved.skills) {
        if (shadowed.has(skillName)) continue;
        const src = path.join(registryDir, 'skills', skillName);
        const fallback = await librarySkillFallback(path.join(src, 'SKILL.md'), skillName);
        for (const within of await shippedFiles(src)) {
          add(`skills/${skillName}/${this.toPosix(within)}`, `skills/${skillName}`, () => librarySkillBytes(src, within, fallback.content));
        }
        if (fallback.activationPaths && fallback.activationPaths.length > 0) {
          const { relPath, content } = companionPathRule(skillName, fallback.activationPaths);
          add(relPath, relPath, async () => Buffer.from(content, 'utf8'), true);
        }
      }
      // The legacy entrypoint is left out while a native rule is installed.
      const omitted = native && (native.coveredRules.size > 0 || InstallEngine.hasAntigravityRule(lockfile)) ? ANTIGRAVITY_LEGACY_ENTRYPOINT_RULE : undefined;
      const rules = resolved.rules.filter(file => !native?.coveredRules.has(file) && file !== omitted);
      for (const [folder, names] of [['workflows', resolved.workflows], ['rules', rules]] as const) {
        for (const name of names) {
          const src = path.join(registryDir, folder, name);
          if (await fs.pathExists(src)) add(`${folder}/${name}`, `${folder}/${name}`, () => fs.readFile(src));
        }
      }
    }

    project(nativePlan?.artifacts ?? []);
    for (const host of fanout) {
      if (host === 'claude') {
        project((await planClaude(this.registry, resolved, { scope, registryDir, pluginLane, nativeLane: nativeLanes.claude === true })).artifacts);
        continue;
      }
      const folder = path.join(resolveHostProjectDir(host, root), HOST_REGISTRY[host].agentsSubdir ?? 'agents');
      for (const file of host === 'codex' ? [path.join(root, 'AGENTS.md')] : resolved.agents.map(agentFile => path.join(folder, agentFile))) files.push({ kind: 'copy', file });
    }
    return files;
  }

  /**
   * Everything that would stop this run after its first write: files of the user's where ours belong, edited copies of the main library,
   * folders and files in each other's place. An update holds what the user edited in a recorded file by its own rules, so there only a
   * file that no record names is in the way. The write asks nothing of this again.
   */
  private async filesInTheWay(plan: DeliveryPlan, files: readonly PlannedFile[]): Promise<InTheWay[]> {
    const { stateDir, targetDirs, scope, options, resolved, registryDir, fanout, antigravity } = plan;
    const root = workspaceRootOf(stateDir);
    const found = new InTheWayList(root);
    const force = InstallEngine.userForce(options);
    const updating = options.keepEdited === true;
    const nativePlan = antigravity ? await AntigravityProjector.plan(resolved, registryDir) : undefined;
    const read = (file: string): Promise<Buffer | null> => fs.readFile(file).catch(() => null);
    const isLink = async (file: string): Promise<boolean> => (await fs.lstat(file).catch(() => null))?.isSymbolicLink() === true;
    const behindLink = async (base: string, key: string): Promise<boolean> => {
      let current = base;
      for (const part of key.split('/')) if (await isLink(current = path.join(current, part))) return true;
      return false;
    };
    const locks = new Map<string, LockfileManifest>();
    for (const dir of new Set([stateDir, ...targetDirs])) locks.set(dir, await this.readDeliveryLockfile(dir));

    /** A record that only says where an agent was projected to is no proof of a file in the library. */
    const recordOf = (dir: string, key: string): LockfileManifest['files'][string] | undefined => {
      const record = locks.get(dir)!.files[key];
      return record && (record.hash || record.method) ? record : undefined;
    };

    const heldSkills = new Set<string>();
    // A Skill file with the hash of the Codex record is ours as much as one with the hash of this record.
    const codex = await codexBeside(stateDir);
    for (const targetDir of targetDirs.filter(dir => !isSidecarDir(dir))) {
      const { files: records } = locks.get(targetDir)!;
      const dirs = AgentHostAdapter.getSubPaths(targetDir);
      for (const dir of [dirs.agentsDir, dirs.skillsDir, dirs.rulesDir, ...(resolved.workflows.length > 0 ? [dirs.workflowsDir] : [])]) await found.fits(dir, 'folder');
      const isEdited = async (key: string): Promise<boolean> => {
        const { hash, method } = records[key] ?? {};
        if (!hash || method !== 'copy' || await behindLink(targetDir, key)) return false;
        const bytes = await read(path.join(targetDir, key));
        return bytes !== null && !hasHash(bytes, hash) && !codex.matches(path.join(targetDir, key), bytes);
      };
      for (const skillName of resolved.skills) {
        const item = `skills/${skillName}`;
        const dest = path.join(targetDir, item);
        const own = Object.keys(records).filter(key => key.startsWith(`${item}/`));
        if (own.length === 0) continue;
        // An update leaves a Skill as it is that holds work of the user's, and says so.
        if (updating) {
          if ((await fs.lstat(dest).catch(() => null))?.isDirectory() && (await this.reviewSkillFolder(targetDir, dest, path.join(registryDir, item), locks.get(targetDir)!)).held !== undefined) heldSkills.add(dest);
        } else if (!force) {
          const shipped = new Set(files.flatMap(file => (file.kind === 'library' && file.targetDir === targetDir && file.item === item ? [file.key] : [])));
          for (const key of own) if (!shipped.has(key) && await isEdited(key)) found.add(path.join(targetDir, key), 'edited');
        }
      }
      if (force) continue;
      const replaced = targetDir === stateDir ? [...nativePlan?.replacedBy.keys() ?? []] : [];
      const { projections: native = {} } = locks.get(targetDir)!;
      // At the same path stands the native file itself, which has its own record.
      const gone = replaced.filter(key => records[key] && !recordOf(targetDir, key) && !native[this.toPosix(path.relative(root, path.join(targetDir, key)))]);
      for (const key of gone) if (await read(path.join(targetDir, key)) !== null) found.add(path.join(targetDir, key), 'foreign');
      if (updating) continue;
      // The move of the old workflows (ADR 0016) would take a text of the user's for one of ours, and this run would then write over it.
      const old = await fs.readdir(AgentHostAdapter.getSubPaths(targetDir).workflowsDir, { withFileTypes: true }).catch(() => []);
      for (const entry of old) {
        const key = `workflows/${entry.name}`;
        const skill = `workflow-${entry.name.replace(/\.md$/, '').replace(/--/g, '-').replace(/^workflow-/, '')}`;
        if (!entry.isFile() || !entry.name.endsWith('.md') || !resolved.skills.includes(skill) || await read(path.join(targetDir, 'skills', skill, 'SKILL.md')) !== null) continue;
        if (!recordOf(targetDir, key)) found.add(path.join(targetDir, key), 'foreign');
      }
      // What goes: a copy that a native file replaces, and a companion rule that its Skill no longer has.
      const planned = new Set(files.map(({ file }) => file));
      for (const key of replaced) if (await isEdited(key)) found.add(path.join(targetDir, key), 'edited');
      for (const skillName of resolved.skills) {
        const key = companionPathRule(skillName, []).relPath;
        const file = path.join(targetDir, key);
        if (!planned.has(path.join(targetDir, key)) && await isEdited(key) && hasCompanionMarker((await read(file))!, skillName)) found.add(file, 'edited');
      }
    }
    const lockfile = locks.get(stateDir)!;
    const on = (choice: unknown, recorded: object | undefined): boolean => (choice === undefined ? recorded !== undefined && !('off' in recorded) : choice !== false);
    if (fanout.includes('claude')) {
      // The script of the session guard gets a folder beside the settings file. A settings file that cannot be read has its own answer there.
      if (on(options.sessionGuard, lockfile.sessionGuard)) await found.fits(path.join(root, '.claude', 'hooks'), 'folder');
      if (scope === 'project' && on(options.permissionPreset, lockfile.permissionPreset)) await found.fits(path.join(root, '.claude', 'settings.local.json'));
    }

    for (const planned of files) {
      const { file } = planned;
      if (planned.kind === 'library' && heldSkills.has(path.join(planned.targetDir, planned.item))) continue;
      if (!await found.fits(file) || force) continue;
      // The library an install moves into has no record yet: `planMove` judged these files by the record of the install.
      if (planned.kind === 'library' && plan.move && planned.targetDir === stateDir) continue;

      if (planned.kind === 'library') {
        const { targetDir, key } = planned;
        const lock = locks.get(targetDir)!;
        // Without the native package of Antigravity, the library copy takes the place of its native file back.
        const record = recordOf(targetDir, key) ?? lock.projections?.[this.toPosix(path.relative(root, file))];
        if (await behindLink(targetDir, key)) {
          // Links in the place of an agent, a Skill or a rule are checked before this (`assertLinksAreOurs`).
          if (planned.companion && !record) found.add(file, 'foreign');
          continue;
        }
        const next = await planned.next();
        const existing = await read(file);
        if (existing === null || (record && !record.hash) || (record?.hash && hasHash(existing, record.hash)) || sameText(existing, next) || (!record && isUnfinished(existing, next)) || codex.matches(file, existing)) continue;
        // Older versions recorded only the SKILL.md of a Skill, so its other files are ours without a record.
        if (!record && key !== `${planned.item}/SKILL.md` && onlySkillFile(Object.keys(lock.files), planned.item)) continue;
        else if (record && !updating) found.add(file, 'edited');
        else if (!record) found.add(file, 'foreign');
      } else if (planned.kind === 'projection') {
        const { artifact } = planned;
        if (lockfile.projections?.[artifact.relPath] !== undefined && (updating || !artifact.managedMarker)) continue;
        // The library copy that a native file takes the place of, at the same path, is ours; an edited one is named above.
        if (nativePlan && [...nativePlan.replacedBy.keys()].some(key => path.join(stateDir, key) === file && lockfile.files[key])) continue;
        const existing = await read(file);
        if (existing === null || (artifact.managedMarker && HostProjector.hasManagedMarker(existing.toString('utf8')))) continue;
        // A file that already holds what would be written is not in the way.
        const next = artifact.content !== undefined ? Buffer.from(artifact.content, 'utf8') : artifact.sourceFilePath ? await fs.readFile(artifact.sourceFilePath) : undefined;
        if (next === undefined || !(sameText(existing, next) || isUnfinished(existing, next))) found.add(file, 'foreign');
      } else {
        const recorded = lockfile.writtenHashes?.[this.toPosix(path.relative(root, file))] !== undefined;
        const existing = updating && recorded ? null : await read(file);
        if (existing !== null && !HostProjector.hasManagedMarker(existing.toString('utf8'))) found.add(file, 'foreign');
      }
    }
    // Of a sidecar only the record is written (ADR 0153).
    for (const dir of targetDirs.filter(isSidecarDir)) await found.fits(lockfilePathIn(dir));
    if (!force) for (const key of plan.move?.foreign ?? []) found.add(path.join(stateDir, key), 'foreign');
    return found.files;
  }

  /**
   * A dry run's list of the edited files the real run would save: every place it would write over or delete, in the same order of rules.
   * What the real run refuses to touch without `--force` is left out.
   */
  private async planSaves(plan: DeliveryPlan): Promise<void> {
    const { stateDir, targetDirs, scope, options, resolved, registryDir, fanout, pluginLane, nativeLanes, antigravity } = plan;
    const root = workspaceRootOf(stateDir);
    const force = options.force === true;
    const userForce = InstallEngine.userForce(options);
    const owner = ownerOf(resolved);
    const read = (file: string): Promise<Buffer> => fs.readFile(file);
    const unmanaged = async (file: string): Promise<boolean> => !force && await canBeRead(file) && !HostProjector.hasManagedMarker(await fs.readFile(file, 'utf8'));
    const nativePlan = antigravity ? await AntigravityProjector.plan(resolved, registryDir) : undefined;
    const codex = await codexBeside(stateDir);

    for (const targetDir of targetDirs) {
      const subPaths = AgentHostAdapter.getSubPaths(targetDir);
      const lockfile = await this.readDeliveryLockfile(targetDir);
      if (isSidecarDir(targetDir)) {
        const library = await this.sidecarLibrary(lockfile, resolved, registryDir, plan.scope, options);
        await takeOutCopies(targetDir, [...Object.keys(lockfile.files), ...library.map(file => file.key)], registryDir, true);
        continue;
      }
      /** An edit that stops the real run without `--force`. An update writes over a file of the user's that stands in place of a link. */
      const refused = async (file: string): Promise<boolean> => {
        const record = lockfile.files[this.toPosix(path.relative(targetDir, file))];
        if (force || (options.keepEdited && record?.method !== 'copy')) return false;
        return !!record?.hash && await canBeRead(file) && !await fileHasHash(file, record.hash) && !codex.matches(file, await read(file));
      };
      for (const agentFile of resolved.agents) {
        if (nativePlan?.coveredAgents.has(agentFile)) continue;
        const dest = path.join(subPaths.agentsDir, agentFile);
        if (await refused(dest)) continue;
        const source = await fs.readFile(path.join(registryDir, 'agents', agentFile), 'utf8');
        await saveBeforeChange(dest, hasHostSections(source) ? hostSections(source, 'antigravity') : source);
      }
      for (const skillName of resolved.skills) {
        const src = path.join(registryDir, 'skills', skillName);
        const dest = path.join(subPaths.skillsDir, skillName);
        const copied = Object.keys(lockfile.files).filter(key => key.startsWith(`skills/${skillName}/`) && lockfile.files[key].method === 'copy');
        let held = false;
        for (const key of copied) held ||= await refused(path.join(targetDir, key));
        // As the real update reads the folder: one that holds work of the user's is left whole.
        if (!held && options.keepEdited && (await fs.lstat(dest).catch(() => null))?.isDirectory()) held = (await this.reviewSkillFolder(targetDir, dest, src, lockfile)).held !== undefined;
        if (!held) await saveTreeBeforeChange(dest, { from: src, removing: userForce, filter: from => !isMaintainerOnlySkillPath(path.relative(src, from)) });
      }
      for (const [dir, folder, files] of [[subPaths.workflowsDir, 'workflows', resolved.workflows], [subPaths.rulesDir, 'rules', resolved.rules]] as const) {
        for (const file of files) {
          const src = path.join(registryDir, folder, file);
          if (folder === 'rules' && (nativePlan?.coveredRules.has(file) || nativePlan?.omittedRules.has(file))) continue;
          if (await fs.pathExists(src)) await saveBeforeChange(path.join(dir, file), await read(src));
        }
      }
      if (nativePlan && force) {
        for (const storeKey of nativePlan.replacedBy.keys()) if (lockfile.files[storeKey]) await saveBeforeChange(path.join(targetDir, storeKey));
      }
    }

    if (plan.move) await takeOutCopies(plan.move.sidecar, Object.keys(plan.move.record.files), registryDir, true);

    const lockfile = await this.readDeliveryLockfile(stateDir);
    adoptOldItems(lockfile);
    const planCompound = async (host: string, artifacts: readonly PlannedProjectionArtifact[]): Promise<void> => {
      const planned = new Set(artifacts.map(artifact => artifact.relPath));
      for (const [relPath, proj] of Object.entries(lockfile.projections ?? {})) {
        if (proj.host !== host || planned.has(relPath) || !proj.owners.includes(owner) || proj.owners.length > 1) continue;
        const file = path.join(root, relPath);
        if (userForce || await isProvenOurs(file, relPath, [proj.hash])) await saveBeforeChange(file);
      }
      for (const artifact of artifacts) {
        const dest = path.join(root, artifact.relPath);
        if (artifact.managedMarker && await unmanaged(dest)) continue;
        const next = artifact.content ?? (artifact.sourceFilePath ? await read(artifact.sourceFilePath) : undefined);
        await saveBeforeChange(dest, next);
      }
    };
    // With the lane off, what it left is pruned.
    await planCompound('antigravity', nativePlan?.artifacts ?? []);

    for (const host of fanout) {
      if (host === 'codex') {
        const bridge = path.join(root, 'AGENTS.md');
        if (!await unmanaged(bridge)) await saveBeforeChange(bridge, this.codexBridge(resolved));
        continue;
      }
      if (host === 'claude') {
        await planCompound(host, (await planClaude(this.registry, resolved, { scope, registryDir, pluginLane, nativeLane: nativeLanes.claude === true })).artifacts);
        continue;
      }
      const base = resolveHostProjectDir(host, root);
      const subdir = HOST_REGISTRY[host].agentsSubdir ?? 'agents';
      for (const agentFile of resolved.agents) {
        const dest = path.join(base, subdir, agentFile);
        if (!await unmanaged(dest)) await saveBeforeChange(dest, (await this.renderOtherRole(host, agentFile, registryDir)).content);
      }
    }
  }

  /**
   * Real fan-out: project canonical `.agents/` agents into each non-bridge host, build
   * the root AGENTS.md bridge for `codex`, and record every projection in the lockfile
   * of the canonical `.agents/` store that `targetDir` points at.
   */
  private async applyFanout(
    fanoutHosts: string[],
    resolved: ResolvedAssets,
    registryDir: string,
    scope: InstallScope,
    targetDir: string,
    lockfile: LockfileManifest,
    options: InstallOptions,
    projections: ProjectionInfo[]
  ): Promise<void> {
    const links = linksFor(targetDir, scope, options.followLinks);
    if (fanoutHosts.length === 0) return;
    const { root } = InstallEngine.projectionRoot(scope, options.targetDir);
    const now = new Date().toISOString();

    // Plan 016 / ADR 0018 decision 12 — the plugin-lane opt-in is sticky. `agents update` re-runs
    // the installer without `--plugin`, so an unset flag must mean "keep the recorded choice"
    // rather than "prune the opted-in package"; only an explicit `false` (CLI `--no-plugin`) turns
    // it off. Persisted for the same reason `fanout` is.
    const pluginLane = InstallEngine.effectivePluginLane(options, lockfile);
    // Plan 032 Phase 7 — the native-lane opt-in is sticky for the same reason, and (ADR 0026 decision 6) recorded per host.
    const nativeLane = InstallEngine.effectiveNativeLane(options, lockfile, 'claude');
    if (fanoutHosts.includes('claude')) {
      if (pluginLane) {
        lockfile.pluginLane = true;
      } else if (options.pluginLane === false) {
        delete lockfile.pluginLane;
      }
      if (nativeLane) {
        lockfile.nativeLane = true;
      } else if ((options.claudeNativeLane ?? options.nativeLane) === false) {
        lockfile.nativeLane = false;
      }
    }

    for (const host of fanoutHosts) {
      if (host === 'codex') {
        const bridge = this.codexBridge(resolved);
        const bridgeDest = path.join(root, 'AGENTS.md');
        if (await canBeRead(bridgeDest) && !options.force) {
          const existing = await fs.readFile(bridgeDest, 'utf8');
          if (!HostProjector.hasManagedMarker(existing)) {
            throw new Error(
              `File AGENTS.md already exists at the workspace root and is not managed by agents-universe. Use --force to overwrite. ${SAVED_FIRST}`
            );
          }
          // Ours (managed marker present): deterministic content — regenerate silently.
        }
        await writeOwnFile(root, 'AGENTS.md', bridge, links);
        this.recordWritten(lockfile, 'AGENTS.md', bridge);
        projections.push({ host, path: 'AGENTS.md', kind: 'bridge', warnings: [] });
        resolved.agents.forEach(f => this.recordProjectedTo(lockfile, this.lockRel('agents', f), 'AGENTS.md'));
        resolved.workflows.forEach(f => this.recordProjectedTo(lockfile, this.lockRel('workflows', f), 'AGENTS.md'));
        resolved.skills.forEach(s => this.recordProjectedTo(lockfile, this.lockRel('skills', path.join(s, 'SKILL.md')), 'AGENTS.md'));
        continue;
      }

      if (host === 'claude') {
        // The per-host plan is the only host-specific input: pruning, owners, writing and the reconcile are shared (ADR 0018, ADR 0145).
        const { artifacts, declared } = await planClaude(this.registry, resolved, { scope, registryDir, pluginLane, nativeLane });
        await this.applyCompoundLane(host, ownerOf(resolved), artifacts, {
          root,
          lockfile,
          declared,
          projections,
          now,
          force: options.force,
          userForce: InstallEngine.userForce(options),
          links,
        });
        continue;
      }

      const base = resolveHostProjectDir(host, root);
      const subdir = HOST_REGISTRY[host].agentsSubdir ?? 'agents';
      for (const agentFile of resolved.agents) {
        const rendered = await this.renderOtherRole(host, agentFile, registryDir);
        const dest = path.join(base, subdir, agentFile);
        const projPath = this.toPosix(path.relative(root, dest));
        if (await canBeRead(dest) && !options.force && !HostProjector.hasManagedMarker(await fs.readFile(dest, 'utf8'))) {
          throw new Error(`Projection target ${projPath} already exists and is not managed by agents-universe. Use --force to overwrite. ${SAVED_FIRST}`);
        }
        await writeOwnFile(root, projPath, rendered.content, links);
        this.recordWritten(lockfile, projPath, rendered.content);
        projections.push({ host, path: projPath, kind: 'role', warnings: rendered.warnings });
        this.recordProjectedTo(lockfile, this.lockRel('agents', agentFile), projPath);
      }
    }
  }

  /** Read the state a pending sidecar-to-store move will carry, without performing it. */
  private async readDeliveryLockfile(targetDir: string): Promise<LockfileManifest> {
    const lockPath = lockfilePathIn(targetDir);
    if (!isSidecarDir(targetDir) && !await fs.pathExists(lockPath)) {
      const root = workspaceRootOf(targetDir);
      const prior = [stateDirFor(root, 'sidecar'), path.join(root, ...FORMER_SIDECAR_DIR.split('/'))].map(lockfilePathIn);
      for (const file of prior) if (await fs.pathExists(file)) return this.readLockfile(file);
    }
    return this.readLockfile(lockPath);
  }

  /**
   * The harnesses a fan-out covers: the recorded ones, and the asked ones beside them. `add` and `update` never drop a recorded harness,
   * only `remove` does. A record with nothing installed holds no harness to keep, and never a retired one.
   */
  private static keptFanout(lockfile: LockfileManifest | null | undefined, options: InstallOptions, asked: readonly string[]): string[] {
    const holds = !!(lockfile?.installed?.bundles?.length || lockfile?.installed?.agents?.length || lockfile?.installed?.skills?.length || lockfile?.installed?.items?.length);
    const recorded = (lockfile?.fanout ?? []).filter(host => holds || !options.leaveHosts?.includes(host));
    if (options.fanout === undefined) return [...recorded];
    return [...new Set([...(holds ? recorded : []), ...asked])];
  }

  private async assertDeliveryAvailable(
    identifier: string, resolved: ResolvedAssets, options: InstallOptions, scope: InstallScope,
    hosts: AgentHost[], stateDir: string, targetDirs: string[], fanoutHosts: string[],
  ): Promise<void> {
    const manifest = await this.registry.loadBundles();
    const definitions = Object.values(manifest.bundles);
    const required = new Map<string, BundleDefinition>();
    const add = (bundle: BundleDefinition): void => {
      if (required.has(bundle.name)) return;
      required.set(bundle.name, bundle);
      const parent = definitions.find(candidate => candidate.name === bundle.parentBundle || candidate.aliases?.includes(bundle.parentBundle ?? ''));
      if (parent) add(parent);
    };
    const selected = await this.registry.getBundle(resolved.targetBundle ?? identifier);
    if (selected) add(selected);
    else if (resolved.targetBundle?.startsWith('domain:')) {
      definitions.filter(bundle => bundle.domain?.toLowerCase() === resolved.targetBundle!.slice(7) && bundle.status !== 'under-construction' && !bundle.internal).forEach(add);
    } else {
      // A direct item cannot bypass its exclusive owner's delivery requirements. Shared
      // ordinary assets remain available independently of a contributor declaration.
      const declares = (bundle: BundleDefinition): boolean => resolved.skills.some(skill => bundle.skills?.includes(skill))
        || resolved.agents.some(agent => bundle.orchestrator === agent || bundle.agents?.includes(agent))
        || resolved.workflows.some(workflow => bundle.workflows?.includes(workflow));
      const owners = definitions.filter(declares);
      if (owners.length > 0 && owners.every(bundle => bundle.hostAvailability !== undefined)) {
        owners.forEach(add);
        // A single-item request that is the complete declared bundle can retain its
        // real loading and ownership path. Partial restricted bundles need named selection.
        const owner = owners.length === 1 ? owners[0] : undefined;
        if (owner?.name === 'agent-factory'
          && resolved.skills.length === 1 && resolved.skills.every(isBoundFactorySkill)
          && resolved.agents.length === 0 && resolved.workflows.length === 0) {
          // The bound task entry selects its complete contributor package, including
          // shared worker support. Availability and the native binding are still
          // validated below before any state write; other partial bundles stay refused.
          Object.assign(resolved, await this.registry.resolve(owner.name));
        } else if (owner && !owner.parentBundle && !owner.orchestrator
          && (owner.agents?.length ?? 0) === 0 && (owner.workflows?.length ?? 0) === 0
          && (owner.skills?.length ?? 0) === resolved.skills.length
          && resolved.skills.every(skill => owner.skills?.includes(skill))) {
          resolved.targetBundle = owner.name;
        } else {
          throw new Error(`Bundle ${owners.map(bundle => bundle.name).join(', ')} is unavailable as a partial direct item; select the required bundle by name.`);
        }
        for (const bundle of owners) {
          for (const rule of bundle.rules ?? []) if (!resolved.rules.includes(rule)) resolved.rules.push(rule);
        }
      }
    }
    const restricted = [...required.values()].filter(bundle => bundle.hostAvailability !== undefined);
    const needsBinding = required.has('agent-factory') || resolved.skills.some(isBoundFactorySkill) || resolved.skills.includes('realize-artifact') || resolved.skills.includes('author-contract') || resolved.skills.includes('author-bundle') || resolved.skills.includes('evaluate-artifact') || resolved.skills.includes('sync-host') || resolved.skills.includes('coordinate-artifact');
    const unownedBoundSkill = resolved.skills.find(isBoundFactorySkill);
    if (unownedBoundSkill !== undefined && !required.has('agent-factory')) {
      throw new Error(`${unownedBoundSkill} requires its owning contributor bundle declaration agent-factory before delivery.`);
    }
    if (resolved.skills.includes('realize-artifact') && !required.has('agent-factory')) {
      throw new Error('realize-artifact requires its owning contributor bundle declaration agent-factory before delivery.');
    }
    if (resolved.skills.includes('evaluate-artifact') && !required.has('agent-factory')) {
      throw new Error('evaluate-artifact requires its owning contributor bundle declaration agent-factory before delivery.');
    }
    if (resolved.skills.includes('sync-host') && !required.has('agent-factory')) {
      throw new Error('sync-host requires its owning contributor bundle declaration agent-factory before delivery.');
    }
    if (resolved.skills.includes('author-contract') && !required.has('agent-factory')) {
      throw new Error('author-contract requires its owning contributor bundle declaration agent-factory before delivery.');
    }
    if (resolved.skills.includes('author-bundle') && !required.has('agent-factory')) {
      throw new Error('author-bundle requires its owning contributor bundle declaration agent-factory before delivery.');
    }
    if (resolved.skills.includes('coordinate-artifact') && !required.has('agent-factory')) {
      throw new Error('coordinate-artifact requires its owning contributor bundle declaration agent-factory before delivery.');
    }
    if (restricted.length === 0 && !needsBinding) return;
    for (const targetDir of new Set([stateDir, ...targetDirs])) {
      const lock = await this.readDeliveryLockfile(targetDir);
      const effectiveFanout = InstallEngine.keptFanout(lock, options, fanoutHosts)
        .filter(host => isKnownHost(host) && HOST_REGISTRY[host]?.projectionCapable && !options.leaveHosts?.includes(host));
      const targets = [...hosts.filter(host => host !== 'agents'), ...effectiveFanout];
      if (hosts.includes('agents') && !isSidecarDir(stateDir) && !InstallEngine.effectiveImplicitStore(options, lock)) targets.push('agents');
      // A raw requested alias is still a user-facing target even when it has no projector.
      if (options.fanout !== undefined) targets.push(...options.fanout);
      if (options.target !== undefined) {
        const raw = Array.isArray(options.target) ? options.target.join(',') : options.target;
        targets.push(...splitHostList(raw).map(host => host.trim().toLowerCase()));
      }
      const native = (host: string): boolean => {
        const normalized = normalizeAvailabilityHost(host);
        return (normalized === 'claude' || normalized === 'antigravity')
          && InstallEngine.effectiveNativeLane(options, lock, normalized);
      };
      const hint = (lock.fanout ?? []).includes('claude') && !native('claude')
        ? ` This Claude Code install uses translated copies. Switch it first with: agents update --native${scope === 'global' ? ' -g' : ''}` : '';
      // A restricted bundle does not go into the `.agents/` library (ADR 0141), also where the library stands for no harness.
      if (options.canonicalStore && restricted.length > 0) {
        throw new Error(`Bundle "${restricted[0].name}" is unavailable with the .agents/ library. Leave out --canonical-store.`);
      }
      for (const bundle of restricted) assertBundleHostAvailability(bundle, [...new Set(targets)], scope, native, hint);
      if (resolved.skills.includes('author-contract') && InstallEngine.effectivePluginLane(options, lock)) {
        throw new Error('Claude author-contract plugin distribution is unavailable; select the workspace native lane without --plugin.');
      }
      if (resolved.skills.includes('author-bundle') && InstallEngine.effectivePluginLane(options, lock)) {
        throw new Error('Claude author-bundle plugin distribution is unavailable; select the workspace native lane without --plugin.');
      }
      if (['realize-artifact', 'evaluate-artifact', 'sync-host', 'coordinate-artifact'].some(skill => resolved.skills.includes(skill)) && InstallEngine.effectivePluginLane(options, lock)) {
        throw new Error('Claude factory worker plugin distribution is unavailable; select the workspace native lane without --plugin.');
      }
      if (targets.includes('claude')) {
        assertClaudeFactoryTargets(resolved, this.registry.getRegistryDir(), workspaceRootOf(targetDir), lock, options.force === true);
        for (const bundle of required.values()) {
          if (assertClaudeSkillBindings(bundle, resolved, this.registry.getRegistryDir(), scope, native('claude')).length > 0) {
            const artifacts = await ClaudeProjector.planCompoundProjection(bundle, scope, resolved, this.registry.getRegistryDir(), undefined, native('claude'));
            assertClaudeContractTaskTargets(artifacts, workspaceRootOf(targetDir), lock, options.force === true);
          }
        }
      }
    }
  }

  public async install(identifier: string, options: InstallOptions = {}): Promise<InstallResult> {
    return withBackups(options.dryRun, () => this.runInstall(identifier, options));
  }

  /**
   * The Declared Asset Set: what a Bundle names in its own definition, not what it has from its parent Bundle, so a child install never
   * over-claims. A department or a single item has no definition of its own: everything it resolves is declared.
   */
  private async declaredAssets(resolved: ResolvedAssets): Promise<Set<string>> {
    const bundle = resolved.targetBundle ? await this.registry.getBundle(resolved.targetBundle) : undefined;
    const source = bundle
      ? { agents: [...(bundle.orchestrator ? [bundle.orchestrator] : []), ...(bundle.agents ?? [])], skills: bundle.skills ?? [], workflows: bundle.workflows ?? [] }
      : resolved;
    return new Set([
      ...source.agents.map(file => `agents/${file}`),
      ...source.skills.map(name => `skills/${name}/SKILL.md`),
      ...source.workflows.map(file => `workflows/${file}`),
    ]);
  }

  private static ownersAfter(owner: string): (owners: readonly string[] | undefined, declares: boolean) => string[] {
    return (owners = [], declares) => (declares ? [...new Set([...owners, owner])] : [...owners]);
  }

  /** The library files behind what this run writes for Claude Code. */
  private async sidecarLibrary(lockfile: LockfileManifest, resolved: ResolvedAssets, registryDir: string, scope: InstallScope, options: InstallOptions): Promise<LibraryFile[]> {
    const nativeLane = InstallEngine.effectiveNativeLane(options, lockfile, 'claude');
    const { artifacts } = await planClaude(this.registry, resolved, { scope, registryDir, nativeLane });
    return claudeLibrary(registryDir, resolved, artifacts);
  }

  /**
   * A Claude-only install writes no library (ADR 0153): the record names the library files behind what Claude Code gets, and the copies
   * an earlier release kept beside the record are taken out.
   */
  private async recordLibrary(copy: Pick<LibraryCopy, 'lockfile' | 'resolved' | 'registryDir' | 'options' | 'targetDir' | 'declared' | 'owner' | 'now'> & { scope: InstallScope }): Promise<void> {
    const { lockfile, resolved, registryDir, options, targetDir, declared, owner, now, scope } = copy;
    lockfile.files = Object.fromEntries(Object.entries(lockfile.files).map(([key, record]) => [key.replace(/\\/g, '/'), record]));
    const library = await this.sidecarLibrary(lockfile, resolved, registryDir, scope, options);
    // A file at one of these places was written by us or is in the place of ours: it is saved where it differs, and taken out.
    await takeOutCopies(targetDir, [...Object.keys(lockfile.files), ...library.map(file => file.key)], registryDir, false);

    // A file that is no longer written anywhere loses its record.
    const written = new Set(library.map(file => file.key));
    for (const key of Object.keys(lockfile.files)) {
      const [folder, name] = key.split('/');
      const ofThis = (folder === 'skills' && resolved.skills.includes(name!)) || (folder === 'rules' && resolved.rules.includes(name!));
      if (ofThis && !written.has(key)) delete lockfile.files[key];
    }
    for (const { key, asset, hash } of library) {
      const existing = lockfile.files[key];
      lockfile.files[key] = {
        hash,
        bundle: existing?.bundle ?? resolved.targetBundle,
        // Every Bundle owns the rules it brings; an agent or a Skill is owned by who declares it.
        owners: InstallEngine.ownersAfter(owner)(existing?.owners, key.startsWith('rules/') || declared.has(asset)),
        method: 'copy',
        installedAt: existing?.installedAt ?? now,
        ...(existing?.projectedTo ? { projectedTo: existing.projectedTo } : {}),
      };
    }
    lockfile.installed.agents = [...new Set([...lockfile.installed.agents, ...resolved.agents])];
    lockfile.installed.skills = [...new Set([...lockfile.installed.skills, ...resolved.skills])];
  }

  /** Writes the library files of one Bundle, department or item into a `.agents/` library, and records them. */
  private async copyLibrary(copy: LibraryCopy): Promise<void> {
    const { targetDir, lockfile, resolved, registryDir, options, links, now, projections, implicitStore, declared, owner, nativePlan, method: iterMethod } = copy;
    const subPaths = AgentHostAdapter.getSubPaths(targetDir);
    const declaresAsset = (assetKey: string): boolean => declared.has(assetKey);
    const ownersAfter = InstallEngine.ownersAfter(owner);

    await fs.ensureDir(subPaths.agentsDir);
    await fs.ensureDir(subPaths.skillsDir);
    if (resolved.workflows && resolved.workflows.length > 0) {
      await fs.ensureDir(subPaths.workflowsDir);
    }
    await fs.ensureDir(subPaths.rulesDir);

    // Copy/Symlink Agents
    for (const agentFile of resolved.agents) {
      if (nativePlan?.coveredAgents.has(agentFile)) continue; // a native agent replaces this store copy
      const src = path.join(registryDir, 'agents', agentFile);
      const dest = path.join(subPaths.agentsDir, agentFile);

      // ADR 0079: the store copy is the Antigravity copy of a canonical agent: a body with host sections is written rendered for Antigravity (a real file, never a link into the registry),
      // and its recorded hash is the hash of the bytes written, so a re-install and the doctor see no edit.
      const sourceText = await fs.readFile(src, 'utf8');
      const rendersSections = hasHostSections(sourceText);

      let actualMethod: 'symlink' | 'copy';
      let hash: string;
      if (rendersSections) {
        const rendered = hostSections(sourceText, 'antigravity');
        await writeOwnFile(targetDir, path.relative(targetDir, dest), rendered, links);
        actualMethod = 'copy';
        hash = 'sha256:' + crypto.createHash('sha256').update(Buffer.from(rendered, 'utf8')).digest('hex');
      } else {
        actualMethod = await this.deployFile(src, dest, iterMethod, links, options.force);
        hash = await this.calculateHash(src);
      }
      const relPath = this.toPosix(path.relative(targetDir, dest));
      // Preserve projection tracking and co-ownership across re-installs;
      // applyFanout re-records the current fan-out below (deduplicated).
      const existing = lockfile.files[relPath];
      const owners = ownersAfter(existing?.owners, declaresAsset(`agents/${agentFile}`));
      lockfile.files[relPath] = {
        hash,
        bundle: existing?.bundle ?? resolved.targetBundle,
        owners,
        method: actualMethod,
        installedAt: existing?.installedAt ?? now,
        ...(existing?.projectedTo ? { projectedTo: existing.projectedTo } : {}),
      };

      if (!lockfile.installed.agents.includes(agentFile)) {
        lockfile.installed.agents.push(agentFile);
      }
    }

    // Copy/Symlink Skills. With the Antigravity native lane on they are real copies whatever the method: agy 1.2.16 did not list a skill folder that
    // is a link (a junction on Windows) and does list a real one (observations 2026-10-03, probe b). Per-file records say 'copy', so drift is tracked.
    const skillMethod: InstallMethod = nativePlan ? 'copy' : iterMethod;
    // ADR 0156: Codex reads a real folder, so a Skill its record names is not made a link.
    const codexSkills = (await codexBeside(targetDir)).skills;
    const shadowedSkills = implicitStore ? InstallEngine.replacedByRecordedWorkflow(lockfile) : new Set<string>();
    for (const skillName of resolved.skills) {
      if (shadowedSkills.has(skillName)) continue;
      const src = path.join(registryDir, 'skills', skillName);
      const dest = path.join(subPaths.skillsDir, skillName);

      // An update's own `force` does not remove the user's work from a Skill folder; theirs does. Files of theirs beside ours
      // stay, and the folder is then written into, never replaced.
      let keepsExtras = false;
      if (options.keepEdited && (await fs.lstat(dest).catch(() => null))?.isDirectory()) {
        const found = await this.reviewSkillFolder(targetDir, dest, src, lockfile);
        if (found.held !== undefined) {
          projections.push({ host: 'agents', path: this.toPosix(path.relative(targetDir, dest)), warnings: [`User modifications detected in ${found.held}. Use --force to overwrite. ${SAVED_FIRST}`] });
          if (!lockfile.installed.skills.includes(skillName)) lockfile.installed.skills.push(skillName);
          continue;
        }
        keepsExtras = found.extras;
        if (keepsExtras) {
          for (const relPath of found.retired) {
            const file = path.join(targetDir, relPath);
            await assertInside(links, path.dirname(file));
            await saveBeforeChange(file);
            await fs.unlink(file);
            for (let dir = path.dirname(file); dir !== dest && (await fs.readdir(dir)).length === 0; dir = path.dirname(dir)) await fs.rmdir(dir);
          }
        }
      }
      // Plan 035 — a skill's `evals/` is for the maintainers: a copy leaves it out, and the records below skip it (a link still shows the whole folder).
      const factoryCopy = isBoundFactorySkill(skillName) || skillName === 'realize-artifact' || skillName === 'author-contract' || skillName === 'author-bundle' || skillName === 'evaluate-artifact' || skillName === 'sync-host' || skillName === 'coordinate-artifact';
      const skillFile = path.join(src, 'SKILL.md');
      const hasSkillFile = await fs.pathExists(skillFile);
      const { content: fallbackText, activationPaths } = await librarySkillFallback(skillFile, skillName);
      const companionPlan = await this.planAntigravityCompanion(targetDir, skillName, activationPaths, lockfile);
      // Judged by the text that will stand there in the end, not by the source's.
      if (fallbackText !== undefined && !(await fs.lstat(dest).catch(() => null))?.isSymbolicLink()) await saveBeforeChange(path.join(dest, 'SKILL.md'), fallbackText);
      const actualMethod = await this.deployFile(src, dest, factoryCopy || fallbackText !== undefined || keepsExtras || codexSkills.has(skillName) ? 'copy' : skillMethod, links, !keepsExtras && options.force, from => !isMaintainerOnlySkillPath(path.relative(src, from)));
      if (hasSkillFile) {
        let hash: string;
        if (fallbackText !== undefined) {
          const destSkillFile = path.join(dest, 'SKILL.md');
          // The deploy just put the source's text there: what was there before it is already saved.
          backupsWrote(destSkillFile);
          await writeOwnFile(targetDir, path.relative(targetDir, destSkillFile), fallbackText, links);
          hash = 'sha256:' + crypto.createHash('sha256').update(Buffer.from(fallbackText, 'utf8')).digest('hex');
        } else {
          hash = await this.calculateHash(skillFile);
        }
        const relPath = this.toPosix(path.relative(targetDir, path.join(subPaths.skillsDir, skillName, 'SKILL.md')));
        const existing = lockfile.files[relPath];
        const owners = ownersAfter(existing?.owners, declaresAsset(`skills/${skillName}/SKILL.md`));
        lockfile.files[relPath] = {
          hash,
          bundle: existing?.bundle ?? resolved.targetBundle,
          owners,
          method: actualMethod,
          installedAt: existing?.installedAt ?? now,
          ...(existing?.projectedTo ? { projectedTo: existing.projectedTo } : {}),
        };
      }

      if (companionPlan.action === 'drop-record') {
        delete lockfile.files[companionPlan.relPath];
      } else if (companionPlan.action === 'remove') {
        await assertInside(links, path.dirname(companionPlan.dest));
        await saveBeforeChange(companionPlan.dest);
        await fs.unlink(companionPlan.dest);
        delete lockfile.files[companionPlan.relPath];
      } else if (companionPlan.action === 'write') {
        await writeOwnFile(targetDir, companionPlan.companion.relPath, companionPlan.companion.content, links);
        const ruleHash = 'sha256:' + crypto.createHash('sha256').update(Buffer.from(companionPlan.companion.content, 'utf8')).digest('hex');
        const existingRule = lockfile.files[companionPlan.companion.relPath];
        const existingRuleOwners = existingRule?.owners ?? [];
        const ruleOwners = Array.from(new Set([...existingRuleOwners, owner]));
        lockfile.files[companionPlan.companion.relPath] = {
          hash: ruleHash,
          bundle: existingRule?.bundle ?? resolved.targetBundle,
          owners: ruleOwners,
          method: 'copy',
          installedAt: existingRule?.installedAt ?? now,
          ...(existingRule?.projectedTo ? { projectedTo: existingRule.projectedTo } : {}),
        };
      }

      // Gate 7 sidecar fix (2026-09-25, ADR 0017 amendment): skill folders ship sidecar
      // files (LICENSE.txt, references/**) alongside SKILL.md. Every deployed file gets a
      // lockfile record with owners — an unrecorded sidecar is an uninstall orphan.
      const sidecarStack: string[] = [dest];
      while (sidecarStack.length > 0) {
        const dir = sidecarStack.pop() as string;
        for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
          const abs = path.join(dir, entry.name);
          if (isMaintainerOnlySkillPath(path.relative(dest, abs))) continue;
          if (entry.isDirectory()) {
            sidecarStack.push(abs);
            continue;
          }
          const sideRel = this.toPosix(path.relative(targetDir, abs));
          if (abs === path.join(dest, 'SKILL.md')) continue;
          // Only what the registry's version brings is ours to record: a later removal leaves the user's own files.
          if (!(await fs.pathExists(path.join(src, path.relative(dest, abs))))) continue;
          const existingSide = lockfile.files[sideRel];
          const sideOwners = ownersAfter(existingSide?.owners, declaresAsset(`skills/${skillName}/SKILL.md`));
          lockfile.files[sideRel] = {
            hash: await this.calculateHash(abs),
            bundle: existingSide?.bundle ?? resolved.targetBundle,
            owners: sideOwners,
            method: actualMethod,
            installedAt: existingSide?.installedAt ?? now,
            ...(existingSide?.projectedTo ? { projectedTo: existingSide.projectedTo } : {}),
          };
        }
      }

      // A record of a file that is gone, one the new version no longer has, goes with it.
      const folderKey = `${this.toPosix(path.relative(targetDir, dest))}/`;
      for (const key of Object.keys(lockfile.files)) {
        if (key.startsWith(folderKey) && !(await fs.pathExists(path.join(targetDir, key)))) delete lockfile.files[key];
      }

      if (!lockfile.installed.skills.includes(skillName)) {
        lockfile.installed.skills.push(skillName);
      }
    }

    // Copy/Symlink Workflows
    for (const workflowFile of resolved.workflows) {
      const src = path.join(registryDir, 'workflows', workflowFile);
      const dest = path.join(subPaths.workflowsDir, workflowFile);

      const actualMethod = await this.deployFile(src, dest, iterMethod, links, options.force);
      const hash = await this.calculateHash(src);
      const relPath = this.toPosix(path.relative(targetDir, dest));
      const existing = lockfile.files[relPath];
      const owners = ownersAfter(existing?.owners, declaresAsset(`workflows/${workflowFile}`));
      lockfile.files[relPath] = {
        hash,
        bundle: existing?.bundle ?? resolved.targetBundle,
        owners,
        method: actualMethod,
        installedAt: existing?.installedAt ?? now,
        ...(existing?.projectedTo ? { projectedTo: existing.projectedTo } : {}),
      };

      lockfile.installed.workflows = lockfile.installed.workflows || [];
      if (!lockfile.installed.workflows.includes(workflowFile)) {
        lockfile.installed.workflows.push(workflowFile);
      }
    }

    // Copy/Symlink Rules
    for (const ruleFile of resolved.rules) {
      if (nativePlan?.coveredRules.has(ruleFile)) continue; // a native rule replaces this store copy
      if (nativePlan?.omittedRules.has(ruleFile)) continue; // the legacy entrypoint is left out while a native rule is installed
      const src = path.join(registryDir, 'rules', ruleFile);
      const dest = path.join(subPaths.rulesDir, ruleFile);

      if (await fs.pathExists(src)) {
        const actualMethod = await this.deployFile(src, dest, iterMethod, links, options.force);
        const hash = await this.calculateHash(src);
        const relPath = this.toPosix(path.relative(targetDir, dest));
        const existing = lockfile.files[relPath];
        const existingOwners = existing?.owners ?? [];
        // Rule files are bundle-derived coordination artifacts, not members of the
        // declared asset set: every installing bundle always owns the rule it deploys.
        const owners = Array.from(new Set([...existingOwners, owner]));
        lockfile.files[relPath] = {
          hash,
          bundle: existing?.bundle ?? resolved.targetBundle,
          owners,
          method: actualMethod,
          installedAt: existing?.installedAt ?? now,
          ...(existing?.projectedTo ? { projectedTo: existing.projectedTo } : {}),
        };
      }
    }
  }

  private async runInstall(identifier: string, options: InstallOptions): Promise<InstallResult> {
    const scope = this.parseScope(options);
    const method = this.parseMethod(options);
    // A retired harness is never written to, whoever asks: its copies and records stay as they are.
    options = { ...options, leaveHosts: [...(options.leaveHosts ?? []), ...RETIRED_HOSTS] };
    let hosts = this.parseHosts(options).filter(host => !RETIRED_HOSTS.includes(host));

    const resolved = await this.registry.resolve(identifier);
    // ADR 0156: `codex` as a harness is the native package, which has its own record and writer. The fan-out is the old row.
    if (hosts.includes('codex')) return installCodex(this.registry, identifier, resolved, options, hosts);
    // Contributor task skills use the same state/projection route the CLI selects for
    // Claude-only installs, including callers of the public installer API.
    if (resolved.skills.some(isBoundFactorySkill) && hosts.includes('claude')) {
      const override = options.targetDir && path.basename(path.resolve(options.targetDir)) === '.claude'
        ? path.join(path.resolve(options.targetDir), '.agents-universe') : options.targetDir;
      const explicitStateHost = hosts.includes('agents');
      hosts = [...new Set(['agents' as const, ...hosts.filter(host => host !== 'claude')])];
      options = { ...options, hosts, targetDir: override, storeShape: options.storeShape ?? (explicitStateHost ? undefined : 'sidecar'), implicitStore: options.implicitStore ?? !explicitStateHost, fanout: [...new Set(['claude', ...(options.fanout ?? [])])] };
    }
    const registryDir = this.registry.getRegistryDir();

    // Fan-out only from the canonical state dir, and only to projection-capable hosts.
    const hasCanonicalAgents = hosts.includes('agents');
    const fanoutHosts = (options.fanout || [])
      .map(h => (typeof h === 'string' ? h.trim().toLowerCase() : h))
      .filter(h => isKnownHost(h) && HOST_REGISTRY[h]?.projectionCapable && !RETIRED_HOSTS.includes(h));
    // Plan 023 B (ADR 0022) — the `agents` host's directory is the STATE DIR: the `.agents/` store
    // or the store-less `.claude/.agents-universe/` sidecar. Every other host keeps its own dir.
    let stateDir = InstallEngine.resolveInstallStateDir(scope, options, fanoutHosts);
    let targetDirs: string[] = hosts.map(h =>
      options.targetDir && !(h === 'agents') ? path.resolve(options.targetDir)
        : h === 'agents' ? stateDir
        : AgentHostAdapter.resolveHostDir(scope, h, options.targetDir));

    // A lockfile that cannot be used stops the command here, before it is read for anything, so it is never replaced by a fresh one.
    const readFrom = new Set([stateDir, ...targetDirs]);
    if (hasCanonicalAgents && !isSidecarDir(stateDir) && !(await fs.pathExists(lockfilePathIn(stateDir)))) readFrom.add(stateDirFor(workspaceRootOf(stateDir), 'sidecar'));
    // The record of the native Codex package, which a write of a shared Skill brings up to date.
    const codexDir = codexStateDir(workspaceRootOf(stateDir));
    const codexPresent = await fs.pathExists(lockfilePathIn(codexDir));
    if (codexPresent && !isSidecarDir(stateDir)) {
      await assertCodexRecordUsable(workspaceRootOf(stateDir));
      readFrom.add(codexDir);
    }
    const replaceGuard = options.sessionGuard !== undefined;
    for (const dir of readFrom) await assertStateDirUsable(dir, { replaceGuard });
    await assertStaysInside([...readFrom].map(dir => [dir, scope] as const), { followLinks: options.followLinks, replaceGuard });

    // Resolve all required delivery choices from state without changing it. This must precede
    // sidecar upgrades, migrations, directory creation and lockfile writes, including dry-run.
    await this.assertDeliveryAvailable(identifier, resolved, options, scope, hosts, stateDir, targetDirs, fanoutHosts);
    // An update writes over what stands where its items belong, so only an install asks about links.
    if (method === 'symlink' && !options.force && !options.keepEdited) await this.assertLinksAreOurs(stateDir, targetDirs, resolved, registryDir, options);
    // The backup folder is checked, and the recorded hashes are read, before the first write.
    for (const dir of readFrom) await attachBackups(dir);

    // What this run writes, read from the state without changing it. The opt-ins are sticky, so the recorded choices count.
    const recordedState = await this.readDeliveryLockfile(stateDir);
    const plan: DeliveryPlan = {
      stateDir, targetDirs, scope, options, resolved, registryDir, method,
      fanout: hasCanonicalAgents
        ? InstallEngine.keptFanout(recordedState, options, fanoutHosts).filter(h => isKnownHost(h) && HOST_REGISTRY[h]?.projectionCapable && !options.leaveHosts?.includes(h))
        : [],
      pluginLane: InstallEngine.effectivePluginLane(options, recordedState),
      nativeLanes: { claude: InstallEngine.effectiveNativeLane(options, recordedState, 'claude') },
      // The Antigravity lane belongs to the `.agents/` library: a store-less Claude-only install has none (ADR 0022).
      antigravity: hasCanonicalAgents && !isSidecarDir(stateDir) && InstallEngine.effectiveNativeLane(options, recordedState, 'antigravity') && !InstallEngine.effectiveImplicitStore(options, recordedState),
    };
    if (codexPresent && (plan.fanout.includes('codex') || fanoutHosts.includes('codex'))) await assertNoNativeCodex(workspaceRootOf(stateDir));
    plan.move = hasCanonicalAgents ? await this.planMove(plan) : undefined;
    const move = plan.move;
    const planned = await this.plannedFiles(plan);
    const inTheWay = await this.filesInTheWay(plan, planned);
    if (inTheWay.length > 0) throw new InTheWayError(inTheWay, scope === 'global' ? '~/' : '');
    // Not even `--force` writes a move over what is not ours.
    const [foreign] = move?.foreign ?? [];
    if (foreign !== undefined) {
      throw new Error(`.agents/${foreign} is already there and is not ours, so the install in .claude/.agents-universe/ cannot move into .agents/. Nothing was moved. Move or delete it and run the command again.`);
    }

    if (options.dryRun) {
      const projections = hasCanonicalAgents
        ? await this.buildProjections(plan.fanout, resolved, registryDir, scope, stateDir, plan.pluginLane, plan.nativeLanes)
        : [];
      if (plan.antigravity) {
        for (const artifact of (await AntigravityProjector.plan(resolved, registryDir)).artifacts) {
          projections.push({ host: 'antigravity', path: artifact.relPath, kind: artifact.kind, warnings: [] });
          if (artifact.relPath === ANTIGRAVITY_GUARD_SCRIPT) projections.push({ host: 'antigravity', path: ANTIGRAVITY_HOOKS_FILE, kind: 'hook', warnings: [] });
        }
        if (await this.declaresPackagedMcpServer(registryDir, resolved)) projections.push({ host: 'antigravity', path: ANTIGRAVITY_MCP_FILE, warnings: [] });
      }
      if (planningSaves()) {
        for (const dir of targetDirs) await planCarryOverSaves(dir, options.force === true);
        await this.planSaves(plan);
      }
      const root = workspaceRootOf(stateDir);
      const writes = [...planned.map(({ file }) => file), ...move?.files ?? []];
      return { installed: resolved, targetDirs, dryRun: true, method, projections, planned: [...new Set(writes.map(file => this.toPosix(path.relative(root, file))))] };
    }


    // An install under the former name moves first (ADR 0132): what this run writes to, and the sidecar it may take into the store.
    const former = [...targetDirs];
    if (hasCanonicalAgents && !isSidecarDir(stateDir) && !(await fs.pathExists(lockfilePathIn(stateDir)))) former.push(stateDirFor(workspaceRootOf(stateDir), 'sidecar'));
    const links = linksFor(stateDir, scope, options.followLinks);
    for (const dir of new Set(former)) await carryOver(dir, { force: options.force, links, replaceGuard });
    stateDir = currentStateDir(stateDir);
    targetDirs = targetDirs.map(currentStateDir);

    const now = new Date().toISOString();
    // Collect projections across target-dir iterations (dedup by host+path).
    const projections: ProjectionInfo[] = [];
    const agentsTarget = stateDir;
    // ADR 0022 upgrade path: a store-backed install into a workspace that so far had only the sidecar takes its record into `.agents/`
    // (keys need no rewrite: `files` are state-dir-relative, `projections` root-relative). The record is written there only after the
    // library, so a run that stops is finished by the next one.
    if (move) {
      move.sidecar = currentStateDir(move.sidecar);
      move.record = await this.readLockfile(lockfilePathIn(move.sidecar));
      await takeOutCopies(move.sidecar, Object.keys(move.record.files), registryDir, false);
      backupsAlsoRecorded(move.sidecar, stateDir);
    }

    try {
    for (const targetDir of targetDirs) {
      const subPaths = AgentHostAdapter.getSubPaths(targetDir);
      const moving = move && targetDir === stateDir ? move : undefined;
      // A sidecar record says 'copy': nothing of an install for Claude Code alone is a link.
      const iterMethod: InstallMethod = isSidecarDir(targetDir) ? 'copy' : moving ? InstallEngine.moveMethod(moving, ownerOf(resolved), options, method) : method;

      const lockfile = moving ? moving.record : await this.readLockfile(subPaths.lockfile);
      await this.migrateLegacyWorkspaceWorkflows(targetDir, lockfile, links);
      adoptOldItems(lockfile);
      lockfile.scope = scope;
      lockfile.method = iterMethod;
      // Plan 023 B — record the shape only on a sidecar; a store-backed lockfile keeps its exact shape.
      if (isSidecarDir(targetDir)) lockfile.storeShape = 'sidecar';
      else delete lockfile.storeShape;
      lockfile.hosts = hosts;

      // Fan-out resolution: an explicit --fanout wins and is persisted to the lockfile;
      // otherwise the fan-out recorded at the original install is inherited, so
      // `agents update` / plain re-install regenerate projections without the flag.
      // A harness that is left alone stays recorded, also when an explicit fan-out names others.
      const effectiveFanout = InstallEngine.keptFanout(lockfile, options, fanoutHosts)
        .filter(h => isKnownHost(h) && HOST_REGISTRY[h]?.projectionCapable);
      const writtenFanout = effectiveFanout.filter(h => !options.leaveHosts?.includes(h));
      if (options.fanout !== undefined) {
        lockfile.fanout = effectiveFanout;
      }

      const declared = await this.declaredAssets(resolved);
      const owner = ownerOf(resolved);
      const declaresAsset = (assetKey: string): boolean => declared.has(assetKey);

      // Plan 032 Phase 8 / ADR 0031 — the Antigravity native lane works on the canonical store, so it runs before the store copies below.
      let nativePlan: AntigravityNativePlan | undefined;
      // Plan 032 close-out — is the `.agents/` store an Antigravity library, or only here for another host? Recorded, sticky.
      const implicitStore = hasCanonicalAgents && !isSidecarDir(targetDir) && InstallEngine.effectiveImplicitStore(options, lockfile);
      if (hasCanonicalAgents && !isSidecarDir(targetDir)) {
        if (implicitStore) lockfile.implicitStore = true;
        else delete lockfile.implicitStore;
      }

      const copy = { targetDir, lockfile, registryDir, options, links, now, projections, implicitStore };
      // The library an install moves into is written for every recorded Bundle and single item, not only for the one named (ADR 0153). It is
      // written first, so that it stands as if it had been there before: what the native lane below replaces, it replaces here as well.
      for (const other of moving?.others ?? []) {
        const name = ownerOf(other);
        await this.copyLibrary({ ...copy, resolved: other, declared: await this.declaredAssets(other), owner: name, method: InstallEngine.moveMethod(moving!, name, options, method) });
      }

      // Only the `.agents/` library, and only when Antigravity is a target: the store-less Claude sidecar is not an Antigravity library, and neither is a
      // store added for another host; the lane would write `.agents/` files only Antigravity reads.
      if (hasCanonicalAgents && !isSidecarDir(targetDir) && !implicitStore && path.resolve(targetDir) === path.resolve(agentsTarget)) {
        const nativeAntigravity = InstallEngine.effectiveNativeLane(options, lockfile, 'antigravity');
        if (nativeAntigravity) {
          lockfile.nativeLanes = { ...lockfile.nativeLanes, antigravity: true };
        } else if (options.nativeLane === false && lockfile.nativeLanes) {
          delete lockfile.nativeLanes.antigravity;
          if (Object.keys(lockfile.nativeLanes).length === 0) delete lockfile.nativeLanes;
        }
        nativePlan = await this.applyAntigravityNative({
          links,
          enabled: nativeAntigravity,
          storeDir: targetDir,
          root: InstallEngine.projectionRoot(scope, options.targetDir).root,
          lockfile,
          resolved,
          registryDir,
          bundleName: owner,
          declared,
          declaredAgentFiles: resolved.agents.filter(agentFile => declaresAsset(`agents/${agentFile}`)),
          options,
          projections,
          now,
        });
      }

      if (isSidecarDir(targetDir)) {
        await this.recordLibrary({ lockfile, resolved, registryDir, scope, options, targetDir, declared, owner, now });
      } else {
        await this.copyLibrary({ ...copy, resolved, declared, owner, method: iterMethod, nativePlan });
      }

      // Update Lockfile Bundles
      if (resolved.targetBundle) {
        if (!lockfile.installed.bundles.includes(resolved.targetBundle)) {
          lockfile.installed.bundles.push(resolved.targetBundle);
        }
        lockfile.bundleVersions = lockfile.bundleVersions || {};
        const bundleDef = await this.registry.getBundle(resolved.targetBundle);
        lockfile.bundleVersions[resolved.targetBundle] = bundleDef?.version || '1.0.0';

        if (options.mode) {
          lockfile.bundleModes = lockfile.bundleModes || {};
          lockfile.bundleModes[resolved.targetBundle] = options.mode;
        }
      } else {
        lockfile.installed.items = [...new Set([...(lockfile.installed.items ?? []), itemName(resolved)])];
      }

      // Fan-out canonical `.agents/` assets into selected runtimes (only when this
      // iteration is the canonical agents store AND a fan-out is in effect — either
      // passed explicitly or inherited from the lockfile).
      if (hasCanonicalAgents && writtenFanout.length > 0 && path.resolve(targetDir) === path.resolve(agentsTarget)) {
        await this.applyFanout(writtenFanout, resolved, registryDir, scope, targetDir, lockfile, options, projections);
      }

      // Plan 023 A — plain-session guard, Claude lane only (same canonical-store iteration).
      if (hasCanonicalAgents && effectiveFanout.includes('claude') && path.resolve(targetDir) === path.resolve(agentsTarget)) {
        await this.applySessionGuard(scope, workspaceRootOf(agentsTarget), lockfile, options, projections);
      }

      // Plan 024 S4 — opt-in command-permission preset (same canonical-store iteration).
      if (hasCanonicalAgents && effectiveFanout.length > 0 && path.resolve(targetDir) === path.resolve(agentsTarget)) {
        await this.applyPermissionPreset(scope, workspaceRootOf(agentsTarget), lockfile, options, effectiveFanout, projections);
      }

      await recordBundleWorkflows(this.registry, lockfile);
      await followInCodexRecord(targetDir, [resolved, ...moving?.others ?? []].flatMap(assets => assets.skills), registryDir, lockfile, links, now);
      await writeLockfileAt(subPaths.lockfile, lockfile, links);
      if (moving) await removeSidecarRecord(moving.sidecar);
    }
    } catch (error) {
      // What stopped the command is reported; a record that cannot be written now is left as it was.
      for (const targetDir of [...targetDirs, ...(move ? [move.sidecar] : [])]) await this.recordRewritten(targetDir, links).catch(() => undefined);
      throw error;
    }

    return { installed: resolved, targetDirs, dryRun: false, method, projections };
  }
}
