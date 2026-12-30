import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'fs-extra';
import { RegistryResolver } from './registry.js';
import { assertBundleHostAvailability, normalizeAvailabilityHost } from './bundle-host-availability.js';
import { assertClaudeSkillBindings, isBoundFactorySkill } from './claude-skill-binding.js';
import { assertClaudeContractTaskTargets } from './claude-contract-binding.js';
import { assertClaudeFactoryTargets } from './claude-factory-binding.js';
import { AgentHostAdapter } from './adapter.js';
import { isKnownHost, HOST_REGISTRY, resolveHostProjectDir, splitHostList } from './hosts.js';
import { HostProjector } from './projector.js';
import type { IndexableAsset } from './projector.js';
import { ClineProjector } from './cline-projector.js';
import { AntigravityProjector } from './antigravity-projector.js';
import type { AntigravityNativePlan } from './antigravity-projector.js';
import { ANTIGRAVITY_LEGACY_ENTRYPOINT_RULE } from './antigravity-projector.js';
import { ANTIGRAVITY_GUARD_SCRIPT, ANTIGRAVITY_HOOKS_FILE, ANTIGRAVITY_HOOK_NAME, loadGuardHookEntry, mergeAntigravityHook, removeAntigravityHook } from './antigravity-hooks.js';
import { ANTIGRAVITY_MCP_FILE, describeMcpOutcomes, loadMcpCatalog, readMcpServerNames, syncAntigravityMcp, type McpEntry } from './antigravity-mcp.js';
import { McpLocationRegistry } from './mcp-locations.js';
import { declaredServerNames } from './mcp-declarations.js';
import { hasHostSections, hostSections } from './host-sections.js';
import { ClaudeProjector } from './claude-projector.js';
import { listNativeWorkflows } from './native-package.js';
import { isMaintainerOnlySkillPath } from './skill-folder.js';
import { antigravityCompanionMarker, companionPathRule, renderSkillFallback, skillActivationPaths } from './skill-fallback.js';
import { isSidecarDir, lockfilePathIn, resolveStateDir, stateDirFor, workspaceRootOf } from './state-dir.js';
import { assertStateDirUsable, carryOver, currentStateDir, planCarryOverSaves } from './carry-over.js';
import { assertInside, linksFor, linksOut, type Links } from './containment.js';
import { assertStaysInside } from './preflight.js';
import { canBeRead, isPlainFile, isProvenOurs, removeEmptyProjectionDirs, removeRecorded, unlinkAtItem, whyKept, writeLockfileAt, writeOwnFile, writeStateFile } from './recorded-removal.js';
import { FORMER_SIDECAR_DIR, currentSpelling } from './former-name.js';
import { SAVED_FIRST, attachBackups, backupsAlsoRecorded, backupsMoved, backupsWrote, forgetWrite, hasWritten, noteWrite, planningSaves, saveBeforeChange, saveTreeBeforeChange, withBackups } from './backup.js';
import { displaySessionGuardPath, sessionGuardScriptUsedBy, inspectSessionGuard, inspectSessionGuardScript, mergeSessionGuard, sameSessionGuardFile, undoSessionGuardScript, sameSessionGuardPath, sessionGuardEntriesKind, resolveSessionGuardFile, sessionGuardRestoreCommand, isForeignGuardFile, sessionGuardScriptLeftNote, sessionGuardScriptPath, variantOfRecordedFile, sessionGuardSnippet } from './session-guard.js';
import { hasSessionTeamGuardEntry, installedLeadTeams, removeSessionGuards, syncSessionTeamGuard } from './session-team-guard.js';
import { mergePermissionPreset, SUPPORTED_PERMISSION_PRESET_HOSTS } from './permission-preset.js';
import YAML from 'yaml';
import type { BundleDefinition, InstallOptions, LockfileManifest, ResolvedAssets, InstallScope, InstallMethod, AgentHost, PlannedProjectionArtifact, ProjectionInfo, SessionGuardChoiceResult, SessionGuardStep } from './types.js';
import { assetOwners, mergeAssetOwners } from './types.js';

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

    // A copy never goes through a link: a link here points into the registry, so copying onto it would write the registry (fs-extra refuses it as the same file).
    if ((await fs.lstat(dest).catch(() => null))?.isSymbolicLink()) await fs.unlink(dest);
    // Nor through a link inside a Skill's folder: the folder is our item.
    await this.unlinkLinksBelow(dest, src);
    await fs.copy(src, dest, { overwrite: true, filter });
    await this.noteCopied(src, dest, filter);
    return 'copy';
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
   * A skill folder copied earlier and edited since is never overwritten without --force (as for agents). Only files the lockfile records as copies are
   * compared; a link has no copy of its own to protect.
   */
  private async assertSkillCopyUnmodified(targetDir: string, dest: string, lockfile: LockfileManifest, force?: boolean): Promise<void> {
    if (force) return;
    const stat = await fs.lstat(dest).catch(() => null);
    if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) return;
    const stack: string[] = [dest];
    while (stack.length > 0) {
      const dir = stack.pop() as string;
      for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          stack.push(abs);
          continue;
        }
        const relPath = this.toPosix(path.relative(targetDir, abs));
        const record = lockfile.files[relPath];
        if (record?.method !== 'copy' || !record.hash) continue;
        const current = await this.calculateHash(abs).catch(() => null);
        if (current && current !== record.hash) throw new Error(`File ${relPath} has user modifications. Use --force to overwrite. ${SAVED_FIRST}`);
      }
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
    force?: boolean,
  ): Promise<
    | { action: 'none' }
    | { action: 'write'; companion: { relPath: string; content: string }; dest: string; unlinkFirst: boolean }
    | { action: 'remove'; relPath: string; dest: string }
    | { action: 'drop-record'; relPath: string }
  > {
    if (isSidecarDir(targetDir)) return { action: 'none' };
    const marker = antigravityCompanionMarker(skillName);

    if (activationPaths && activationPaths.length > 0) {
      const companion = companionPathRule(skillName, activationPaths, 'antigravity');
      const dest = path.join(targetDir, companion.relPath);
      const stat = await fs.lstat(dest).catch(() => null);
      if (!stat) return { action: 'write', companion, dest, unlinkFirst: false };
      if (stat.isDirectory()) {
        throw new Error(
          force
            ? `File ${companion.relPath} exists and is a directory, not a companion rule managed by agents-universe.`
            : `File ${companion.relPath} exists and is not a companion rule managed by agents-universe. Use --force to overwrite. ${SAVED_FIRST}`,
        );
      }
      if (stat.isSymbolicLink()) {
        if (!force) {
          throw new Error(`File ${companion.relPath} exists and is not a companion rule managed by agents-universe. Use --force to overwrite. ${SAVED_FIRST}`);
        }
        return { action: 'write', companion, dest, unlinkFirst: true };
      }
      if (!stat.isFile()) {
        throw new Error(`File ${companion.relPath} exists and is not a companion rule managed by agents-universe. Use --force to overwrite. ${SAVED_FIRST}`);
      }
      const record = lockfile.files[companion.relPath];
      const raw = await fs.readFile(dest);
      const hasMarker = raw.toString('utf8').split(/\r?\n/).some(line => currentSpelling(line) === marker);
      const isVerified = Boolean(record) && hasMarker;
      if (!isVerified) {
        if (!force) {
          throw new Error(`File ${companion.relPath} exists and is not a companion rule managed by agents-universe. Use --force to overwrite. ${SAVED_FIRST}`);
        }
        return { action: 'write', companion, dest, unlinkFirst: false };
      }
      if (!force) {
        const existingHash = 'sha256:' + crypto.createHash('sha256').update(raw).digest('hex');
        if (record.hash !== existingHash) {
          throw new Error(`File ${companion.relPath} has user modifications. Use --force to overwrite. ${SAVED_FIRST}`);
        }
      }
      return { action: 'write', companion, dest, unlinkFirst: false };
    }

    const staleRel = companionPathRule(skillName, [], 'antigravity').relPath;
    const staleRecord = lockfile.files[staleRel];
    if (!staleRecord) return { action: 'none' };
    const staleDest = path.join(targetDir, staleRel);
    const stat = await fs.lstat(staleDest).catch(() => null);
    if (!stat) return { action: 'drop-record', relPath: staleRel };
    if (!stat.isFile()) return { action: 'none' };
    const raw = await fs.readFile(staleDest);
    const hasMarker = raw.toString('utf8').split(/\r?\n/).some(line => currentSpelling(line) === marker);
    if (!hasMarker) return { action: 'none' };
    if (!force) {
      const staleHash = 'sha256:' + crypto.createHash('sha256').update(raw).digest('hex');
      if (staleRecord.hash !== staleHash) {
        throw new Error(`File ${staleRel} has user modifications. Use --force to overwrite. ${SAVED_FIRST}`);
      }
    }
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
   * its own host namespace. Bundle-scoped lanes (`.agents/plugins/<bundle>/`) are
   * additionally narrowed to the bundle that owns them, so re-projecting bundle A
   * never drops bundle B's plugin-lane entries.
   */
  private static projectionNamespacePrefixes(host: string, bundleName: string): string[] {
    switch (host) {
      case 'cline':
        return ['.cline/', `.agents/plugins/${bundleName}/`];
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
   * `.cline/workflows/implement-feature-or-fix.md` to
   * `.cline/workflows/workflow-implement.md`). The obsolete-projection cleanup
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
    bundleName: string,
    producedByCanonical: Map<string, string[]>
  ): void {
    const prefixes = InstallEngine.projectionNamespacePrefixes(host, bundleName);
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
   * ADR 0018 — the shared compound-lane body used by every host that owns a
   * dedicated projector (Cline per ADR 0013, Claude per ADR 0018).
   *
   * Parameterising by `host` instead of forking the body is deliberate: the two
   * lanes must stay behaviourally identical in pruning, refcounting and
   * reconcile semantics, and the Cline path is provably unchanged because it
   * passes the exact same literal `'cline'` (and the same `declared` set, plan
   * artifacts and force flag) it previously used inline.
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
            this.removeProjectedTo(lockfile, proj.canonical, projRelPath);
          }
        }
      }
    }

    for (const artifact of artifacts) {
      const dest = path.join(root, artifact.relPath);
      if (await fs.pathExists(dest) && !force) {
        const existing = await fs.readFile(dest, 'utf8').catch(() => null);
        // A file that already holds what would be written is not in the way (a run that stopped may have written it and not recorded it).
        const next = artifact.content ?? (artifact.sourceFilePath ? await fs.readFile(artifact.sourceFilePath, 'utf8') : undefined);
        if (existing !== null && existing !== next) {
          if (artifact.managedMarker && !HostProjector.hasManagedMarker(existing)) {
            throw new Error(
              `Projection target ${artifact.relPath} already exists and is not managed by agents-universe. Use --force to overwrite. ${SAVED_FIRST}`
            );
          } else if (!artifact.managedMarker) {
            const registeredProj = lockfile.projections?.[artifact.relPath];
            if (!registeredProj) {
              throw new Error(
                `Projection target ${artifact.relPath} already exists and is not managed by agents-universe. Use --force to overwrite. ${SAVED_FIRST}`
              );
            }
          }
        }
      }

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
      // `['.claude/']` on purpose: `.agents/plugins/<bundle>/` belongs to the *cline* reconcile
      // pass, and a claude pointer recorded inside it would be dropped by that pass on the next
      // Cline install — healthy artifacts turned into orphaned lockfile state.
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
    this.reconcileProjectedTo(lockfile, host, bundleName, producedByCanonical);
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
  private static effectiveNativeLane(options: InstallOptions, lockfile?: LockfileManifest | null, host: 'claude' | 'cline' | 'antigravity' = 'claude'): boolean {
    if (host === 'claude' && typeof options.claudeNativeLane === 'boolean') return options.claudeNativeLane;
    if (typeof options.nativeLane === 'boolean') return options.nativeLane;
    // ADR 0026 decision 6 — the choice is recorded per host: Claude in the long-standing `nativeLane`, the others in `nativeLanes`.
    if (host === 'claude') return lockfile?.nativeLane ?? options.claudeNativeDefault === true;
    return lockfile?.nativeLanes?.[host] === true;
  }

  /**
   * Plan 032 close-out — whether the `.agents/` store exists only because another host needed it (Cline, the Claude plugin lane) and Antigravity was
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
   * Plan 032 close-out — a native Cline workflow and a generic skill of the same name both answer `/<name>`, and the skill wins (observed on Cline
   * 3.0.68: with the skill removed the host expanded the workflow). With an implicit store the generic copies are cleared from it: a link is unlinked
   * (never the registry), an unmodified copy is removed. A copy the user edited stays, is no longer tracked and the install says so; `--force` removes it.
   */
  private async dropShadowedSkills(storeDir: string, lockfile: LockfileManifest, names: ReadonlySet<string>, force: boolean | undefined, projections: ProjectionInfo[], links: Links): Promise<void> {
    for (const name of names) {
      const prefix = `skills/${name}/`;
      const keys = Object.keys(lockfile.files).filter(key => key.startsWith(prefix));
      lockfile.installed.skills = lockfile.installed.skills.filter(skillName => skillName !== name);
      if (keys.length === 0) continue;
      const folder = path.join(storeDir, 'skills', name);
      await assertInside(links, path.dirname(folder));
      const stat = await fs.lstat(folder).catch(() => null);
      if (stat?.isSymbolicLink()) {
        await fs.unlink(folder);
      } else if (stat) {
        if (!force && await this.holdsUserWork(storeDir, folder, lockfile)) {
          for (const key of keys) delete lockfile.files[key];
          projections.push({
            host: 'cline',
            path: `.agents/skills/${name}/SKILL.md`,
            warnings: [`${name} was edited, so it is left in place and no longer tracked. It answers /${name} in Cline instead of the native workflow; delete it by hand to use the workflow.`],
          });
          continue;
        }
        await saveTreeBeforeChange(folder, { removing: true });
        await fs.remove(folder);
      }
      for (const key of keys) delete lockfile.files[key];
    }
  }

  /** Is there anything in this folder that is not what we put there: a file we have no record of, or one that was changed? */
  private async holdsUserWork(storeDir: string, dir: string, lockfile: LockfileManifest): Promise<boolean> {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (await this.holdsUserWork(storeDir, file, lockfile)) return true;
        continue;
      }
      const relPath = this.toPosix(path.relative(storeDir, file));
      const record = lockfile.files[relPath];
      if (!record) return true;
      // A record that says link and a file that is none: the file is not what we made, unless its content is.
      if (record.method === 'symlink' && !(await isPlainFile(storeDir, relPath))) continue;
      if (record.hash && await this.calculateHash(file) !== record.hash) return true;
    }
    return false;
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
        const hash = await this.calculateHash(file);
        let ours = brought?.isFile() === true && await this.calculateHash(shipped) === hash;
        // A SKILL.md is written with the text a harness without the fields reads, which a run that stopped may have left unrecorded.
        if (!ours && within === 'SKILL.md' && brought?.isFile() === true) {
          const rendered = renderSkillFallback(await fs.readFile(shipped, 'utf8'), this.toPosix(path.relative(storeDir, file)));
          ours = `sha256:${crypto.createHash('sha256').update(rendered.content, 'utf8').digest('hex')}` === hash;
        }
        const record = lockfile.files[relPath];
        if (record) {
          if (!ours && record.hash && record.hash !== hash) found.held = relPath;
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
      if (await fs.pathExists(dest)) {
        if (!options.force && record.method !== 'symlink') {
          const current = await this.calculateHash(dest).catch(() => null);
          if (current && record.hash && current !== record.hash) {
            throw new Error(`File ${storeKey} has user modifications. Use --force to overwrite. ${SAVED_FIRST}`);
          }
        }
        await removeRecorded(args.links, dest, storeKey, [record.hash]);
      }
      inheritedOwners.set(nativeRel, record.owners ?? []);
      delete lockfile.files[storeKey];
    }
    if (plan.coveredAgents.size > 0) lockfile.installed.agents = lockfile.installed.agents.filter(file => !plan.coveredAgents.has(file));

    await this.applyCompoundLane('antigravity', bundleName, plan.artifacts, { root, lockfile, declared, projections, now, force: options.force, userForce: InstallEngine.userForce(options), links });

    // ADR 0031 addendum — while any native rule is installed (any bundle), the legacy entrypoint rule is left out of the store: agy reads it as well,
    // so the same policy would reach the agent twice. It is judged on the lockfile, so a second bundle cannot bring it back.
    if (enabled && Object.values(lockfile.projections ?? {}).some(proj => proj.host === 'antigravity' && proj.kind === 'rule')) {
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
      const current = await this.calculateHash(dest).catch(() => null);
      if (!force && record.method !== 'symlink' && current && record.hash && current !== record.hash) {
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

  /** Move an existing sidecar into the store dir (ADR 0022 upgrade path); a no-op otherwise. */
  private static async upgradeSidecarToStore(stateDir: string, links: Links): Promise<void> {
    if (isSidecarDir(stateDir)) return;
    const sidecar = stateDirFor(workspaceRootOf(stateDir), 'sidecar');
    if (!(await fs.pathExists(path.join(sidecar, 'agents-universe.json')))) return;
    if (await fs.pathExists(path.join(stateDir, 'agents-universe.json'))) return; // store already authoritative
    await assertInside(links, stateDir);
    await assertInside(links, sidecar);
    const record: LockfileManifest | null = await fs.readJson(path.join(sidecar, 'agents-universe.json')).catch(() => null);
    const hashOf = async (file: string): Promise<string> => `sha256:${crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex')}`;
    // Everything is decided before anything is moved: what is already in the store stays unless it is ours.
    const moves: string[] = [];
    const plan = async (rel: string): Promise<void> => {
      const from = path.join(sidecar, rel);
      const to = path.join(stateDir, rel);
      await assertInside(links, path.dirname(from));
      await assertInside(links, path.dirname(to));
      const there = await fs.lstat(to).catch(() => null);
      const reached = there ? await fs.stat(to).catch(() => null) : null;
      const posix = rel.split(path.sep).join('/');
      if (!there || (there.isSymbolicLink() && (path.basename(path.dirname(to)) === 'skills' || !reached?.isDirectory()))) {
        moves.push(rel);
        return;
      }
      const source = await fs.lstat(from);
      if (reached?.isDirectory() && source.isDirectory()) {
        for (const entry of await fs.readdir(from)) await plan(path.join(rel, entry));
        return;
      }
      // Behind a link out of the workspace neither a hash nor a marker is proof: what is there may be anyone's.
      if (reached?.isFile() && source.isFile() && (await linksOut(links.root, path.dirname(to))).length === 0 && await isProvenOurs(to, posix, [await hashOf(from), record?.files?.[posix]?.hash])) {
        moves.push(rel);
        return;
      }
      throw new Error(`.agents/${posix} is already there and is not ours, so the install in .claude/.agents-universe/ cannot move into .agents/. Nothing was moved. Move or delete it and run the command again.`);
    };
    for (const entry of await fs.readdir(sidecar)) await plan(entry);
    // The lockfile last, so a run that stops is finished by the next one.
    moves.sort((a, b) => Number(a === 'agents-universe.json') - Number(b === 'agents-universe.json'));
    await fs.ensureDir(stateDir);
    // What a move replaces is saved before the first move.
    for (const rel of moves) {
      backupsAlsoRecorded(path.join(sidecar, rel), path.join(stateDir, rel));
      if (rel !== 'agents-universe.json') await saveTreeBeforeChange(path.join(stateDir, rel), { from: path.join(sidecar, rel), removing: true });
    }
    for (const rel of moves) {
      const to = path.join(stateDir, rel);
      if ((await fs.lstat(to).catch(() => null))?.isSymbolicLink()) await fs.unlink(to);
      await fs.move(path.join(sidecar, rel), to, { overwrite: true });
      backupsMoved(path.join(sidecar, rel), to);
    }
    await fs.remove(sidecar);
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

  /**
   * ADR 0018 — the host-specific projection plan, the single input that differs per host once
   * `applyCompoundLane` shared the mechanics. `pluginLane` (Plan 016 decision 13) is honoured for
   * the **Claude lane only**: the Cline package must stay byte-identical with the flag on and off,
   * so the flag is inert for `cline`.
   */
  private static async planCompoundArtifacts(
    host: AgentHost,
    bundleDef: BundleDefinition,
    scope: InstallScope,
    resolved: ResolvedAssets,
    registryDir: string,
    pluginLane: boolean,
    nativeLane = false,
    root?: string
  ): Promise<PlannedProjectionArtifact[]> {
    if (host === 'cline') {
      // `root` is the directory the install is rooted at: a global install names a workflow's supporting files by absolute path from it.
      return ClineProjector.planCompoundProjection(bundleDef, scope, resolved, registryDir, undefined, nativeLane, root);
    }
    const artifacts = await ClaudeProjector.planCompoundProjection(bundleDef, scope, resolved, registryDir, undefined, nativeLane);
    if (pluginLane) {
      // Distribution-only extras (ADR 0018 decision 12): deployed and tracked through the same
      // lane, but never recorded as a `projectedTo` target (`distributionOnly` artifacts).
      artifacts.push(...await ClaudeProjector.planPluginLane(bundleDef, resolved, registryDir, nativeLane));
    }
    return artifacts;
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
          const unedited = targetLockfile?.files?.[this.toPosix(path.relative(targetDir, legacyPath))]?.hash === await this.calculateHash(legacyPath).catch(() => undefined);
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

      if (host === 'cline' || host === 'claude') {
        const bundleDef = resolved.targetBundle ? await this.registry.getBundle(resolved.targetBundle) : undefined;
        if (bundleDef) {
          const artifacts = await InstallEngine.planCompoundArtifacts(
            host as AgentHost,
            bundleDef,
            scope,
            resolved,
            registryDir,
            pluginLane,
            nativeLanes[host as AgentHost] === true,
            root
          );
          for (const artifact of artifacts) {
            infos.push({ host, path: artifact.relPath, kind: artifact.kind, warnings: [] });
          }
          continue;
        }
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

  /** The copy of one role for a harness without a bundle definition to plan from. */
  private async renderFallbackRole(host: AgentHost, agentFile: string, resolved: ResolvedAssets, registryDir: string, nativeLane: boolean, scope: InstallScope) {
      const content = await fs.readFile(path.join(registryDir, 'agents', agentFile), 'utf8');
      const canonicalRel = this.canonicalRelAgent(agentFile);
      // ADR 0018: the Claude dialect renderer is the only correct writer for `.claude/agents/`.
      // This fallback runs whenever a fanout cannot resolve a bundle definition — the `domain:*`
      // pseudo-entries (registry.ts resolves them to `targetBundle: 'domain:<name>'`, which is not
      // in bundles.json), addon identifiers, and bundles absent from the registry. The legacy
      // generic projector only knows the small TOOL_NAME_MAP, so it dropped `invoke_subagent` and
      // `send_message` outright; a coordinator projected that way had NO `Agent` tool at all and
      // could not delegate. Rendering through the dialect keeps the tool vocabulary, the frontmatter
      // translation and the ledger dispositions identical to the compound lane's.
      // A coordinator projected without a bundle definition still needs a real allowlist: `Agent`
      // with no parentheses grants *any* subagent, which is not the bound ADR 0018 decision 3
      // describes. The peer roster of this projection run is the best available bound — exactly the
      // specialists this run made available in this workspace.
      const isCoordinatorRole = /^\s*type:\s*orchestrator\s*$/m.test(content)
        || /^\s*mainAgent:\s*true\s*$/m.test(content);
      const peerRoles = resolved.agents
        .filter(f => f !== agentFile)
        .map(f => ClaudeProjector.stripSubagentPrefix(f.replace(/\.md$/i, '')));
      const nativeRoleName = ClaudeProjector.stripSubagentPrefix(agentFile.replace(/.md$/i, ''));
      const nativeContent = host === 'claude' && nativeLane
        ? ClaudeProjector.nativeRoleContent(registryDir, nativeRoleName, canonicalRel, scope === 'global' ? 'inline' : 'file')
        : undefined;
      const res = host === 'claude'
        ? (nativeContent !== undefined
            ? { content: nativeContent, warnings: [] as string[] }
            : ClaudeProjector.renderRole(content, canonicalRel, {
                allowlist: isCoordinatorRole ? peerRoles : undefined,
              }))
        : HostProjector.projectAgent(content, HOST_REGISTRY[host].profile, canonicalRel);
      // ADR 0013 / ADR 0018: the compound-lane hosts (Cline, Claude) name their
      // projected roles by stripping the canonical `subagent-` prefix, so the
      // unbundled fallback must use the same names or the two writers would
      // disagree about the same role (`.cline/agents/<role>.yml`,
      // `.claude/agents/<role>.md`).
      const strippedRoleName = agentFile.replace(/\.md$/i, '').replace(/^subagent-/, '');
      const projName = host === 'cline'
        ? `${strippedRoleName}.yml`
        : (host === 'claude' ? `${strippedRoleName}.md` : agentFile);
    return { canonicalRel, res, projName, nativeContent, nativeRoleName };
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
   * A dry run's list of the edited files the real run would save: every place it would write over or delete, in the same order of rules.
   * What the real run refuses to touch without `--force` is left out.
   */
  private async planSaves(args: {
    stateDir: string;
    targetDirs: string[];
    scope: InstallScope;
    options: InstallOptions;
    resolved: ResolvedAssets;
    registryDir: string;
    fanout: string[];
    pluginLane: boolean;
    nativeLanes: Partial<Record<AgentHost, boolean>>;
    antigravity: boolean;
  }): Promise<void> {
    const { stateDir, targetDirs, scope, options, resolved, registryDir, fanout, pluginLane, nativeLanes, antigravity } = args;
    const root = workspaceRootOf(stateDir);
    const force = options.force === true;
    const userForce = InstallEngine.userForce(options);
    const bundleName = resolved.targetBundle;
    const read = (file: string): Promise<Buffer> => fs.readFile(file);
    const unmanaged = async (file: string): Promise<boolean> => !force && await canBeRead(file) && !HostProjector.hasManagedMarker(await fs.readFile(file, 'utf8'));
    const nativePlan = antigravity ? await AntigravityProjector.plan(resolved, registryDir) : undefined;

    for (const targetDir of targetDirs) {
      const subPaths = AgentHostAdapter.getSubPaths(targetDir);
      const lockfile = await this.readDeliveryLockfile(targetDir);
      /** An edit that stops the real run without `--force`. An update writes over a file of the user's that stands in place of a link. */
      const refused = async (file: string): Promise<boolean> => {
        const record = lockfile.files[this.toPosix(path.relative(targetDir, file))];
        if (force || (options.keepEdited && record?.method !== 'copy')) return false;
        return !!record?.hash && await canBeRead(file) && await this.calculateHash(file) !== record.hash;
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

    const lockfile = await this.readDeliveryLockfile(stateDir);
    const planCompound = async (host: string, artifacts: readonly PlannedProjectionArtifact[]): Promise<void> => {
      const planned = new Set(artifacts.map(artifact => artifact.relPath));
      for (const [relPath, proj] of Object.entries(lockfile.projections ?? {})) {
        if (proj.host !== host || planned.has(relPath) || !proj.owners.includes(bundleName ?? 'unbundled') || proj.owners.length > 1) continue;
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
      const bundleDef = (host === 'cline' || host === 'claude') && bundleName ? await this.registry.getBundle(bundleName) : undefined;
      if (bundleDef) {
        await planCompound(host, await InstallEngine.planCompoundArtifacts(
          host as AgentHost, bundleDef, scope, resolved, registryDir, pluginLane, nativeLanes[host as AgentHost] === true, root,
        ));
        continue;
      }
      const base = resolveHostProjectDir(host, root);
      const subdir = HOST_REGISTRY[host].agentsSubdir ?? 'agents';
      const nativeRoleNames: string[] = [];
      for (const agentFile of resolved.agents) {
        const { res, projName, nativeContent, nativeRoleName } = await this.renderFallbackRole(host as AgentHost, agentFile, resolved, registryDir, nativeLanes.claude === true, scope);
        if (nativeContent !== undefined) nativeRoleNames.push(nativeRoleName);
        const dest = path.join(base, subdir, projName);
        if (!await unmanaged(dest)) await saveBeforeChange(dest, res.content);
      }
      if (host === 'claude' && nativeLanes.claude === true && scope !== 'global') {
        for (const artifact of ClaudeProjector.nativeGuardArtifacts(registryDir, ClaudeProjector.nativeGuardKinds(registryDir, nativeRoleNames))) {
          const dest = path.join(root, artifact.relPath);
          if (!await unmanaged(dest)) await saveBeforeChange(dest, artifact.content ?? '');
        }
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
    const nativeClineLane = InstallEngine.effectiveNativeLane(options, lockfile, 'cline');
    if (fanoutHosts.includes('cline')) {
      if (nativeClineLane) {
        lockfile.nativeLanes = { ...lockfile.nativeLanes, cline: true };
      } else if (options.nativeLane === false) {
        delete lockfile.nativeLanes?.cline;
        if (lockfile.nativeLanes && Object.keys(lockfile.nativeLanes).length === 0) delete lockfile.nativeLanes;
      }
    }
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

      if (host === 'cline' || host === 'claude') {
        const bundleDef = resolved.targetBundle ? await this.registry.getBundle(resolved.targetBundle) : undefined;
        if (bundleDef) {
          // Declared Asset Set of this bundle (its own bundles.json fields, NOT the
          // inherited/resolved superset). Projections for inherited artifacts are not
          // owned by this bundle — only those it actually declares (plus its own
          // coordinator rule and team manifest).
          const declared = new Set<string>();
          if (bundleDef.orchestrator) declared.add(`agents/${bundleDef.orchestrator}`);
          (bundleDef.agents || []).forEach(a => declared.add(`agents/${a}`));
          (bundleDef.skills || []).forEach(s => declared.add(`skills/${s}/SKILL.md`));
          (bundleDef.workflows || []).forEach(w => declared.add(`workflows/${w}`));

          // ADR 0018 - the per-host plan is the only host-specific input; pruning,
          // refcounting, deployment and reconcile are shared via applyCompoundLane.
          const artifacts = await InstallEngine.planCompoundArtifacts(
            host as AgentHost,
            bundleDef,
            scope,
            resolved,
            registryDir,
            pluginLane,
            host === 'cline' ? nativeClineLane : nativeLane,
            root
          );

          await this.applyCompoundLane(host, bundleDef.name, artifacts, {
            root,
            lockfile,
            declared,
            projections,
            now,
            force: options.force,
            userForce: InstallEngine.userForce(options),
            links,
          });

          // Installed-addon freshness (plan 003): when the installed bundle extends a
          // parent essentials with its own coordinator rule + team manifest already
          // projected, re-render those two coordination artifacts excluding every
          // installed bundle listed in the lockfile, so the coordinator stops prompting
          // for addons already present. Ownership is left untouched (the parent stays
          // the sole owner). If the parent rule/manifest don't exist yet (parent not
          // installed as its own bundle), skip silently.
          if (host === 'cline' && bundleDef.parentBundle) {
            const parentDef = await this.registry.getBundle(bundleDef.parentBundle);
            if (parentDef) {
              const parentProjection = await ClineProjector.planCompoundProjection(
                parentDef,
                scope,
                resolved,
                registryDir,
                lockfile.installed.bundles
              );
              for (const artifact of parentProjection) {
                if (artifact.kind !== 'rule' && artifact.kind !== 'team-manifest') continue;
                if (artifact.content === undefined) continue;
                const dest = path.join(root, artifact.relPath);
                if (!await fs.pathExists(dest)) continue; // parent not installed as its own bundle
                await writeOwnFile(root, artifact.relPath, artifact.content, links);
                const deployedHash = await this.calculateHash(dest);
                lockfile.projections = lockfile.projections || {};
                const existingProj = lockfile.projections[artifact.relPath];
                lockfile.projections[artifact.relPath] = {
                  host: 'cline',
                  kind: artifact.kind,
                  canonical: artifact.canonical,
                  // Preserve existing ownership; the parent remains the sole owner.
                  owners: existingProj?.owners ?? [],
                  hash: deployedHash,
                  installedAt: existingProj?.installedAt ?? now,
                  managedMarker: artifact.managedMarker,
                };
              }
            }
          }
          continue;
        }
      }

      const base = resolveHostProjectDir(host, root);
      const subdir = HOST_REGISTRY[host].agentsSubdir ?? 'agents';
      const nativeRoleNames: string[] = [];
      for (const agentFile of resolved.agents) {
        const { canonicalRel, res, projName, nativeContent, nativeRoleName } = await this.renderFallbackRole(host as AgentHost, agentFile, resolved, registryDir, nativeLane, scope);
        if (nativeContent !== undefined) nativeRoleNames.push(nativeRoleName);
        const dest = path.join(base, subdir, projName);
        const projPath = this.toPosix(path.relative(root, dest));

        // ADR 0017 / ADR 0018: a COMPOUND-lane role is authoritative and must never be replaced by
        // this fallback. Ownership is read from the recorded canonical: the compound planner stores
        // the store-relative `agents/<file>`, while this fallback stores the `.agents/`-prefixed form
        // (`canonicalRelAgent`). The earlier broad guard — "any role entry exists" — also froze roles
        // that THIS fallback had written with the legacy projector, which made the degradation
        // permanent: re-projection skipped them forever, so a `domain:*` install could never be
        // repaired. Cline deliberately keeps the broad guard, because its two writers render
        // genuinely different artifacts (configured-agent YAML vs the generic translation).
        const existingRoleProj = lockfile.projections?.[projPath];
        if (existingRoleProj?.kind === 'role') {
          const compoundOwned = !(existingRoleProj.canonical ?? '').startsWith('.agents/');
          if (host === 'cline' || (host === 'claude' && compoundOwned)) {
            continue;
          }
        }

        if (await canBeRead(dest) && !options.force) {
          const existing = await fs.readFile(dest, 'utf8');
          if (!HostProjector.hasManagedMarker(existing)) {
            throw new Error(
              `Projection target ${this.toPosix(path.relative(root, dest))} already exists and is not managed by agents-universe. Use --force to overwrite. ${SAVED_FIRST}`
            );
          }
          // Ours (managed marker present): deterministic content — regenerate silently.
        }
        await writeOwnFile(root, projPath, res.content, links);
        if (host !== 'cline' && host !== 'claude') this.recordWritten(lockfile, projPath, res.content);
        // `ClaudeRenderResult` reports translation losses through its ledger, not a warnings array.
        projections.push({
          host,
          path: projPath,
          kind: 'role',
          warnings: 'warnings' in res ? res.warnings : [],
        });
        this.recordProjectedTo(lockfile, this.lockRel('agents', agentFile), projPath);

        // ADR 0017 / ADR 0018: record a projection entry with a matching hash for anything
        // this fallback writes, so the freshness check never reports phantom drift and the
        // bookkeeping stays consistent with the compound lane. Host value comes from the
        // loop variable, never a literal, so both compound-lane hosts are covered without
        // changing Cline semantics.
        if (host === 'cline' || host === 'claude') {
          lockfile.projections = lockfile.projections || {};
          // Projection ownership is refcounted: a projection shared with an earlier install must
          // keep that owner too. Replacing the list silently drops the first bundle's claim, after
          // which its removal strands or deletes a projection another bundle still needs.
          const existingProj = lockfile.projections[projPath];
          // Same sharing rule as the compound lane: a projection of a shared canonical is shared.
          // The fallback records canonicals as `.agents/<sub>/<file>` while the files map uses
          // `<sub>/<file>` — resolve both spellings.
          const canonicalRecord = lockfile.files[canonicalRel] ?? lockfile.files[canonicalRel.replace(/^\.agents\//, '')];
          lockfile.projections[projPath] = {
            host,
            kind: 'role',
            canonical: canonicalRel,
            owners: mergeAssetOwners(existingProj, resolved.targetBundle ?? undefined)
              .concat(canonicalRecord?.owners ?? [])
              .filter((o, i, arr) => arr.indexOf(o) === i),
            hash: await this.calculateHash(dest),
            installedAt: existingProj?.installedAt ?? new Date().toISOString(),
            managedMarker: true,
          };
        }
      }

      // The guard scripts the native roles name travel with them, as in the compound lane (project scope only: see `nativeRoleContent`).
      if (host === 'claude' && nativeLane && scope !== 'global') {
        for (const artifact of ClaudeProjector.nativeGuardArtifacts(registryDir, ClaudeProjector.nativeGuardKinds(registryDir, nativeRoleNames))) {
          const dest = path.join(root, artifact.relPath);
          if (await canBeRead(dest) && !options.force && !HostProjector.hasManagedMarker(await fs.readFile(dest, 'utf8'))) {
            throw new Error(`Projection target ${artifact.relPath} already exists and is not managed by agents-universe. Use --force to overwrite. ${SAVED_FIRST}`);
          }
          await writeOwnFile(root, artifact.relPath, artifact.content ?? '', links);
          projections.push({ host, path: artifact.relPath, kind: 'hook', warnings: [] });
          lockfile.projections = lockfile.projections || {};
          const existingProj = lockfile.projections[artifact.relPath];
          lockfile.projections[artifact.relPath] = {
            host,
            kind: 'hook',
            owners: mergeAssetOwners(existingProj, resolved.targetBundle ?? undefined),
            hash: await this.calculateHash(dest),
            installedAt: existingProj?.installedAt ?? new Date().toISOString(),
            managedMarker: true,
          };
        }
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
    const holds = !!(lockfile?.installed?.bundles?.length || lockfile?.installed?.agents?.length || lockfile?.installed?.skills?.length);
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
      definitions.filter(bundle => bundle.domain?.toLowerCase() === resolved.targetBundle!.slice(7)).forEach(add);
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
        return (normalized === 'claude' || normalized === 'cline' || normalized === 'antigravity')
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

  public async install(identifier: string, options: InstallOptions = {}): Promise<{ installed: ResolvedAssets; targetDirs: string[]; dryRun: boolean; method: InstallMethod; projections: ProjectionInfo[] }> {
    return withBackups(options.dryRun, () => this.runInstall(identifier, options));
  }

  private async runInstall(identifier: string, options: InstallOptions): Promise<{ installed: ResolvedAssets; targetDirs: string[]; dryRun: boolean; method: InstallMethod; projections: ProjectionInfo[] }> {
    const scope = this.parseScope(options);
    const method = this.parseMethod(options);
    let hosts = this.parseHosts(options);

    const resolved = await this.registry.resolve(identifier);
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
      .filter(h => isKnownHost(h) && HOST_REGISTRY[h]?.projectionCapable);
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
    const replaceGuard = options.sessionGuard !== undefined;
    for (const dir of readFrom) await assertStateDirUsable(dir, { replaceGuard });
    await assertStaysInside([...readFrom].map(dir => [dir, scope] as const), { followLinks: options.followLinks, replaceGuard });

    // Resolve all required delivery choices from state without changing it. This must precede
    // sidecar upgrades, migrations, directory creation and lockfile writes, including dry-run.
    await this.assertDeliveryAvailable(identifier, resolved, options, scope, hosts, stateDir, targetDirs, fanoutHosts);
    // The backup folder is checked, and the recorded hashes are read, before the first write.
    for (const dir of readFrom) await attachBackups(dir);

    if (options.dryRun) {
      let effectiveDryFanout = fanoutHosts;
      let effectiveDryPluginLane = options.pluginLane === true;
      let effectiveDryNativeLane = false;
      let effectiveDryNativeClineLane = options.nativeLane === true;
      let effectiveDryNativeAntigravityLane = options.nativeLane === true;
      let dryLockfile: LockfileManifest | null = null;
      {
        const lockfile = await this.readDeliveryLockfile(stateDir);
        dryLockfile = lockfile;
        if (hasCanonicalAgents) {
          effectiveDryFanout = InstallEngine.keptFanout(lockfile, options, fanoutHosts)
            .filter(h => isKnownHost(h) && HOST_REGISTRY[h]?.projectionCapable);
        }
        // The plugin-lane opt-in is sticky (see `effectivePluginLane`), so the dry-run plan must
        // reflect the recorded choice rather than reporting a package it would not prune.
        if (options.pluginLane === undefined && lockfile?.pluginLane === true) {
          effectiveDryPluginLane = true;
        }
        effectiveDryNativeLane = InstallEngine.effectiveNativeLane(options, lockfile, 'claude');
        if (options.nativeLane === undefined && lockfile?.nativeLanes?.cline === true) {
          effectiveDryNativeClineLane = true;
        }
        if (options.nativeLane === undefined && lockfile?.nativeLanes?.antigravity === true) {
          effectiveDryNativeAntigravityLane = true;
        }
      }
      effectiveDryFanout = effectiveDryFanout.filter(h => !options.leaveHosts?.includes(h));
      const projections = hasCanonicalAgents
        ? await this.buildProjections(effectiveDryFanout, resolved, registryDir, scope, stateDir, effectiveDryPluginLane, { claude: effectiveDryNativeLane, cline: effectiveDryNativeClineLane })
        : [];
      // The Antigravity lane belongs to the `.agents/` library: a store-less Claude-only install has none (ADR 0022).
      if (hasCanonicalAgents && !isSidecarDir(stateDir) && effectiveDryNativeAntigravityLane && !InstallEngine.effectiveImplicitStore(options, dryLockfile)) {
        for (const artifact of (await AntigravityProjector.plan(resolved, registryDir)).artifacts) {
          projections.push({ host: 'antigravity', path: artifact.relPath, kind: artifact.kind, warnings: [] });
          if (artifact.relPath === ANTIGRAVITY_GUARD_SCRIPT) projections.push({ host: 'antigravity', path: ANTIGRAVITY_HOOKS_FILE, kind: 'hook', warnings: [] });
        }
        if (await this.declaresPackagedMcpServer(registryDir, resolved)) projections.push({ host: 'antigravity', path: ANTIGRAVITY_MCP_FILE, warnings: [] });
      }
      if (planningSaves()) {
        for (const dir of targetDirs) await planCarryOverSaves(dir, options.force === true);
        await this.planSaves({
          stateDir, targetDirs, scope, options, resolved, registryDir,
          fanout: hasCanonicalAgents ? effectiveDryFanout : [],
          pluginLane: effectiveDryPluginLane,
          nativeLanes: { claude: effectiveDryNativeLane, cline: effectiveDryNativeClineLane },
          antigravity: hasCanonicalAgents && !isSidecarDir(stateDir) && effectiveDryNativeAntigravityLane && !InstallEngine.effectiveImplicitStore(options, dryLockfile),
        });
      }
      return { installed: resolved, targetDirs, dryRun: true, method, projections };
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
    // ADR 0022 upgrade path: a store-backed install into a workspace that so far had only the
    // sidecar moves the sidecar into `.agents/` first (keys need no rewrite: `files` are
    // state-dir-relative, `projections` root-relative). Crash-safe: the next run finishes it.
    if (hasCanonicalAgents) await InstallEngine.upgradeSidecarToStore(stateDir, links);

    try {
    for (const targetDir of targetDirs) {
      const subPaths = AgentHostAdapter.getSubPaths(targetDir);
      // The sidecar is an immutable snapshot: always copies, never symlinks into the registry.
      const iterMethod: InstallMethod = isSidecarDir(targetDir) ? 'copy' : method;

      await fs.ensureDir(subPaths.agentsDir);
      await fs.ensureDir(subPaths.skillsDir);
      if (resolved.workflows && resolved.workflows.length > 0) {
        await fs.ensureDir(subPaths.workflowsDir);
      }
      await fs.ensureDir(subPaths.rulesDir);

      const lockfile = await this.readLockfile(subPaths.lockfile);
      await this.migrateLegacyWorkspaceWorkflows(targetDir, lockfile, links);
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

      // Declared Asset Set of the bundle being installed (its own bundles.json fields,
      // NOT the inherited/resolved superset). Inherited parent assets are deployed but
      // are NOT owned by this bundle, so a child install never over-claims provenance.
      const declared = new Set<string>();
      // A real bundle definition draws the Declared Asset Set line; a Domain-Atlas pseudo-entry
      // (`domain:*`) or unknown identifier has no definition to draw it from, so everything it
      // resolves is its declared set. Without this, the ownership gate below stamps `owners: []`
      // on every record of an unbundled install and the assets become unremovable residue.
      let hasDeclaredRoster = false;
      if (resolved.targetBundle) {
        const bundleDef = await this.registry.getBundle(resolved.targetBundle);
        if (bundleDef) {
          hasDeclaredRoster = true;
          if (bundleDef.orchestrator) declared.add(`agents/${bundleDef.orchestrator}`);
          (bundleDef.agents || []).forEach(a => declared.add(`agents/${a}`));
          (bundleDef.skills || []).forEach(s => declared.add(`skills/${s}/SKILL.md`));
          (bundleDef.workflows || []).forEach(w => declared.add(`workflows/${w}`));
        }
      }
      const declaresAsset = (assetKey: string): boolean => !hasDeclaredRoster || declared.has(assetKey);

      // Plan 032 Phase 8 / ADR 0031 — the Antigravity native lane works on the canonical store, so it runs before the store copies below.
      let nativePlan: AntigravityNativePlan | undefined;
      // Plan 032 close-out — is the `.agents/` store an Antigravity library, or only here for another host? Recorded, sticky.
      const implicitStore = hasCanonicalAgents && !isSidecarDir(targetDir) && InstallEngine.effectiveImplicitStore(options, lockfile);
      if (hasCanonicalAgents && !isSidecarDir(targetDir)) {
        if (implicitStore) lockfile.implicitStore = true;
        else delete lockfile.implicitStore;
      }

      // Only the `.agents/` library, and only when Antigravity is a target: the store-less Claude sidecar is not an Antigravity library, and neither is a
      // store added for Cline or the plugin lane; the lane would write `.agents/` files only Antigravity reads.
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
          bundleName: resolved.targetBundle ?? 'unbundled',
          declared,
          declaredAgentFiles: resolved.agents.filter(agentFile => declaresAsset(`agents/${agentFile}`)),
          options,
          projections,
          now,
        });
      }

      // Copy/Symlink Agents
      for (const agentFile of resolved.agents) {
        if (nativePlan?.coveredAgents.has(agentFile)) continue; // a native agent replaces this store copy
        const src = path.join(registryDir, 'agents', agentFile);
        const dest = path.join(subPaths.agentsDir, agentFile);

        // ADR 0079: the store copy is the Antigravity copy of a canonical agent: a body with host sections is written rendered for Antigravity (a real file, never a link into the registry),
        // and its recorded hash is the hash of the bytes written, so a re-install and the doctor see no edit. The guard follows what is installed and not what the source holds now: a
        // file in place that is not a link (a rendered copy, or a copy that an earlier install made) is protected whatever the method and whatever the source has become.
        const sourceText = await fs.readFile(src, 'utf8');
        const rendersSections = hasHostSections(sourceText);
        const destIsLink = (await fs.lstat(dest).catch(() => null))?.isSymbolicLink() === true;
        if (await fs.pathExists(dest) && !options.force && (method !== 'symlink' || !destIsLink)) {
          const existingHash = await this.calculateHash(dest).catch(() => null);
          const relPath = this.toPosix(path.relative(targetDir, dest));
          if (existingHash && lockfile.files[relPath] && lockfile.files[relPath].hash !== existingHash) {
            throw new Error(`File ${relPath} has user modifications. Use --force to overwrite. ${SAVED_FIRST}`);
          }
        }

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
        const existingOwners = existing?.owners ?? [];
        const owners = resolved.targetBundle && declaresAsset(`agents/${agentFile}`)
          ? Array.from(new Set([...existingOwners, resolved.targetBundle]))
          : existingOwners;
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
      // Plan 032 close-out — with an implicit store and a native Cline lane, the generic skills a native Cline workflow replaces stay out of the store.
      const shadowedSkills: ReadonlySet<string> = implicitStore && effectiveFanout.includes('cline') && InstallEngine.effectiveNativeLane(options, lockfile, 'cline')
        ? new Set(listNativeWorkflows(registryDir, 'cline'))
        : new Set<string>();
      if (shadowedSkills.size > 0) await this.dropShadowedSkills(targetDir, lockfile, shadowedSkills, InstallEngine.userForce(options), projections, links);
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
        await this.assertSkillCopyUnmodified(targetDir, dest, lockfile, options.force);
        // Plan 035 — a skill's `evals/` is for the maintainers: a copy leaves it out, and the records below skip it (a link still shows the whole folder).
        const factoryCopy = isBoundFactorySkill(skillName) || skillName === 'realize-artifact' || skillName === 'author-contract' || skillName === 'author-bundle' || skillName === 'evaluate-artifact' || skillName === 'sync-host' || skillName === 'coordinate-artifact';
        const skillFile = path.join(src, 'SKILL.md');
        const hasSkillFile = await fs.pathExists(skillFile);
        const sidecar = isSidecarDir(targetDir);
        // A Claude sidecar store is a private snapshot that Antigravity never reads: keep its existing path untouched (no fallback rendering, no companion).
        const sourceSkillText = !sidecar && hasSkillFile ? await fs.readFile(skillFile, 'utf8') : undefined;
        const fallback = sourceSkillText !== undefined
          ? renderSkillFallback(sourceSkillText, `skills/${skillName}/SKILL.md`)
          : undefined;
        const rendersFallback = fallback !== undefined && fallback.features.length > 0;
        const activationPaths = rendersFallback && sourceSkillText !== undefined
          ? skillActivationPaths(sourceSkillText)
          : undefined;
        const companionPlan = await this.planAntigravityCompanion(targetDir, skillName, activationPaths, lockfile, options.force);
        const actualMethod = await this.deployFile(src, dest, factoryCopy || rendersFallback || keepsExtras ? 'copy' : skillMethod, links, !keepsExtras && options.force, from => !isMaintainerOnlySkillPath(path.relative(src, from)));
        if (hasSkillFile) {
          let hash: string;
          if (rendersFallback && fallback) {
            const destSkillFile = path.join(dest, 'SKILL.md');
            // The deploy just put the source's text there: what was there before it is already saved.
            backupsWrote(destSkillFile);
            await writeOwnFile(targetDir, path.relative(targetDir, destSkillFile), fallback.content, links);
            hash = 'sha256:' + crypto.createHash('sha256').update(Buffer.from(fallback.content, 'utf8')).digest('hex');
          } else {
            hash = await this.calculateHash(skillFile);
          }
          const relPath = this.toPosix(path.relative(targetDir, path.join(subPaths.skillsDir, skillName, 'SKILL.md')));
          const existing = lockfile.files[relPath];
          const existingOwners = existing?.owners ?? [];
          const owners = resolved.targetBundle && declaresAsset(`skills/${skillName}/SKILL.md`)
            ? Array.from(new Set([...existingOwners, resolved.targetBundle]))
            : existingOwners;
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
          const ruleOwners = resolved.targetBundle
            ? Array.from(new Set([...existingRuleOwners, resolved.targetBundle]))
            : existingRuleOwners;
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
            const existingSideOwners = existingSide?.owners ?? [];
            const sideOwners = resolved.targetBundle && declaresAsset(`skills/${skillName}/SKILL.md`)
              ? Array.from(new Set([...existingSideOwners, resolved.targetBundle]))
              : existingSideOwners;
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
        const existingOwners = existing?.owners ?? [];
        const owners = resolved.targetBundle && declaresAsset(`workflows/${workflowFile}`)
          ? Array.from(new Set([...existingOwners, resolved.targetBundle]))
          : existingOwners;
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
          const owners = resolved.targetBundle
            ? Array.from(new Set([...existingOwners, resolved.targetBundle]))
            : existingOwners;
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

      await writeLockfileAt(subPaths.lockfile, lockfile, links);
    }
    } catch (error) {
      // What stopped the command is reported; a record that cannot be written now is left as it was.
      for (const targetDir of targetDirs) await this.recordRewritten(targetDir, links).catch(() => undefined);
      throw error;
    }

    return { installed: resolved, targetDirs, dryRun: false, method, projections };
  }
}
