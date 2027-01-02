import path from 'node:path';
import { SAVED_FIRST, attachBackups, planningSaves, saveBeforeChange, withBackups, fileHasHash } from './backup.js';
import fs from 'fs-extra';
import { RegistryResolver } from './registry.js';
import { AgentHostAdapter } from './adapter.js';
import { fullName, harnessFor, isKnownHost, HOST_REGISTRY, RETIRED_HOSTS } from './hosts.js';
import { isHomeFolder, recordingStateDir } from './inventory.js';
import { planCodexRemoval } from './codex-install.js';
import { codexBeside, halfDone } from './shared-skills.js';
import { assertCodexRecordUsable } from './lockfile-check.js';
import { HostProjector } from './projector.js';
import { carriesManagedMarker } from './former-name.js';
import { assertStateDirUsable, carryOver, currentStateDir } from './carry-over.js';
import { assertInside, linksFor, type Links } from './containment.js';
import { assertStaysInside } from './preflight.js';
import { isPlainFile, linkAtItem, removeEmptyProjectionDirs, removeRecorded, whyKept, writeLockfileAt, writeOwnFile } from './recorded-removal.js';
import { ANTIGRAVITY_GUARD_SCRIPT, removeAntigravityHook } from './antigravity-hooks.js';
import { syncAntigravityMcp } from './antigravity-mcp.js';
import { displaySessionGuardPath, sessionGuardRestoreCommand, sessionGuardScriptLeftNote, sessionGuardScriptPath } from './session-guard.js';
import { installedLeadTeams, removeSessionGuards, syncSessionTeamGuard } from './session-team-guard.js';
import { planCarryOverSaves } from './carry-over.js';
import { claudeAllowEntries, removePermissionPreset } from './permission-preset.js';
import { codexStateDir, isCodexStateDir, isSidecarDir, lockfilePathIn, resolveStateDir, workspaceRootOf } from './state-dir.js';
import type { UninstallOptions, LockfileManifest, LockfileAsset, LockfileProjection, InstallScope, AgentHost } from './types.js';
import { assetOwners } from './types.js';
import { adoptOldItems, holdsNothing, itemName, itemOf, itemOwner, ownerName, ownerOf } from './single-items.js';
import { installedBringers, removeSidecarRecord, takeOutCopies } from './sidecar.js';
import { recordBundleWorkflows } from './bundle-workflows.js';
import { assertClaudeFactoryRemoval } from './claude-factory-binding.js';
import { inRelease } from './release.js';

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]+?)\r?\n---/;

/** Once no copy of a retired harness is recorded, the install is no longer for it: no command speaks of it again. */
function forgetRetiredHarnesses(lockfile: LockfileManifest): void {
  for (const host of RETIRED_HOSTS) {
    const folder = `${HOST_REGISTRY[host]!.projectDir}/`;
    const left = Object.values(lockfile.projections ?? {}).some(record => record.host === host)
      || Object.values(lockfile.files).some(record => record.projectedTo?.some(copy => copy.startsWith(folder)));
    if (left) continue;
    if (lockfile.fanout?.includes(host)) lockfile.fanout = lockfile.fanout.filter(id => id !== host);
    const lanes: Partial<Record<string, true>> | undefined = lockfile.nativeLanes;
    if (lanes?.[host]) {
      delete lanes[host];
      if (Object.keys(lanes).length === 0) delete lockfile.nativeLanes;
    }
  }
}

/** The name matches nothing in the installs that were looked at. */
export class NotInstalledError extends Error {
  constructor(identifier: string) {
    super(`No installed assets found matching "${identifier}".`);
    this.name = 'NotInstalledError';
  }
}

/** The item is there only because a Bundle or a department brings it, so it does not go on its own. */
export class HeldByBundleError extends Error {
  constructor(readonly item: string, readonly bundles: readonly string[]) {
    super(`"${item}" belongs to ${bundles.join(', ')}, so it is not removed on its own.`);
    this.name = 'HeldByBundleError';
  }
}

export class UninstallEngine {
  private registry: RegistryResolver;

  constructor(registry?: RegistryResolver) {
    this.registry = registry || new RegistryResolver();
  }

  /**
   * Determines whether a projected file still carries our managed marker. Agent
   * projections have YAML frontmatter with the marker as the first body line; the
   * AGENTS.md bridge (agentsmd profile) is a plain markdown index with no
   * frontmatter, so the marker is checked against the whole content.
   */
  private async isManagedProjection(absPath: string, isAgentsMd: boolean, recordedHash?: string): Promise<boolean> {
    const content = await fs.readFile(absPath, 'utf8');
    if (isAgentsMd) {
      return carriesManagedMarker(content);
    }
    if (HostProjector.hasManagedMarker(content)) return true;
    // ADR 0017 amendment (Gate 7, 2026-09-25): markerless sidecar artifacts (LICENSE.txt,
    // references/**) cannot carry the marker — they are managed iff their bytes still hash
    // to the value recorded at install time.
    if (recordedHash) {
      return fileHasHash(absPath, recordedHash);
    }
    return false;
  }

  /**
   * Removes every recorded projection for a canonical asset, guarding against
   * clobbering user-modified files. Mirrors the hash-conflict error pattern.
   */
  private async removeProjections(
    links: Links,
    workspaceRoot: string,
    projectedTo: string[],
    force?: boolean,
    projectionHashes?: Record<string, { hash?: string }>,
  ): Promise<void> {
    for (const projPath of projectedTo) {
      const absProjection = path.join(workspaceRoot, projPath);
      if (!await fs.pathExists(absProjection)) {
        continue;
      }

      await this.assertRemovable(workspaceRoot, absProjection, projPath, [projectionHashes?.[projPath]?.hash]);
      const isAgentsMd = projPath === 'AGENTS.md';
      const managed = await this.isManagedProjection(absProjection, isAgentsMd, projectionHashes?.[projPath]?.hash);
      // A link at our item is only unlinked, so what it shows is not judged.
      if (!managed && !force && !(await linkAtItem(workspaceRoot, absProjection))) {
        throw new Error(
          `Projection ${projPath} has user modifications. Use --force to remove. ${SAVED_FIRST}`
        );
      }

      await removeRecorded(links, absProjection, projPath, [projectionHashes?.[projPath]?.hash]);
      await removeEmptyProjectionDirs(workspaceRoot, projPath);
    }
  }

  /** A dry run's list: a file of the state folder that the real removal would delete. Without `--force` an edit there stops it instead. */
  private async planStoreSave(targetDir: string, relPath: string, record: LockfileAsset, force?: boolean): Promise<void> {
    if (await this.skillLinkOf(targetDir, relPath)) return;
    const file = path.join(targetDir, relPath);
    if (!force && await fs.pathExists(file) && !await fileHasHash(file, record.hash)) return;
    await saveBeforeChange(file);
  }

  /** As `planStoreSave`, for a harness copy: without `--force` a copy that no longer is ours stops the removal. */
  private async planProjectionSave(targetDir: string, projPath: string, lockfile: LockfileManifest, force?: boolean): Promise<void> {
    const file = path.join(workspaceRootOf(targetDir), projPath);
    if (!await fs.pathExists(file)) return;
    if (!force && !await this.isManagedProjection(file, projPath === 'AGENTS.md', lockfile.projections?.[projPath]?.hash)) return;
    await saveBeforeChange(file);
  }

  /** Stops at what is never removed, also with --force, before its content is read. */
  private async assertRemovable(workspaceRoot: string, file: string, label: string, hashes: Array<string | undefined>): Promise<void> {
    const reason = await whyKept(workspaceRoot, file, label, hashes);
    if (reason) throw new Error(reason);
  }

  private parseHosts(options: UninstallOptions): AgentHost[] {
    if (options.hosts && options.hosts.length > 0) return options.hosts;
    if (options.target) {
      const raw = Array.isArray(options.target) ? options.target.join(',') : options.target;
      const parsed = raw.split(',').map(s => s.trim().toLowerCase()) as AgentHost[];
      const valid = parsed.filter(isKnownHost);
      if (valid.length > 0) return valid;
    }
    return ['agents'];
  }

  /**
   * The folder to remove from for one asked harness. A harness that the state folder records is removed there, and only when nothing
   * else is recorded with it: removing a bundle from that record removes it from all of them.
   */
  /**
   * ADR 0145: before `leaving` goes, every installed Bundle that needs one of its files is written down as an owner of it. A Bundle needs
   * what its own install writes, also what it has from its parent Bundle and does not own (ADR 0019). It is read from the registry and not
   * from the owner lists, so the order of the installs and the age of the lockfile change nothing.
   */
  private async handOver(lockfile: LockfileManifest, leaving: string): Promise<void> {
    for (const name of lockfile.installed.bundles) {
      if (name === leaving) continue;
      const needs = await this.registry.resolve(name).catch(() => undefined);
      if (needs?.targetBundle !== name) continue; // no longer in the registry: its owner entries are all there is
      const folders = new Map<string, readonly string[]>([['agents', needs.agents], ['skills', needs.skills], ['workflows', needs.workflows]]);
      for (const [key, record] of Object.entries(lockfile.files)) {
        const owners = assetOwners(record);
        const [folder, item] = key.split('/');
        if (owners.includes(leaving) && !owners.includes(name) && folders.get(folder!)?.includes(item!)) record.owners = [...owners, name];
      }
    }
  }

  private async removalDir(host: AgentHost, asked: readonly AgentHost[], scope: InstallScope, identifier: string, targetDir?: string): Promise<string> {
    // Plan 023 B (ADR 0022) — the `agents` host's directory is the discovered state dir: the
    // `.agents/` store or the store-less `.claude/.agents-universe/` sidecar.
    if (host === 'agents') return resolveStateDir(scope, targetDir);
    // ADR 0156: the native Codex package has a record of its own.
    if (host === 'codex' && scope === 'project') {
      const codexDir = UninstallEngine.codexDirOf(targetDir);
      if (await fs.pathExists(lockfilePathIn(codexDir))) return codexDir;
    }
    const shared = await recordingStateDir(scope, host, { targetDir });
    if (!shared) return AgentHostAdapter.resolveHostDir(scope, host, targetDir);
    const others = shared.others.filter(id => !(asked as readonly string[]).includes(id));
    const installed = shared.lock.installed;
    // An alias names its bundle; a Skill or an agent is named exactly.
    const resolved = await this.registry.resolve(identifier).catch(() => null);
    const holdsIt = !!installed?.bundles?.includes(resolved?.targetBundle ?? identifier)
      || [...(installed?.skills ?? []), ...(installed?.agents ?? [])].some(item => item.replace(/\.md$/, '') === (resolved && !resolved.targetBundle ? itemName(resolved) : identifier.replace(/\.md$/, '')));
    // What is not installed is not looked for in a shared record: a part of a name would take files that the others use.
    if (others.length > 0 && !holdsIt) return AgentHostAdapter.resolveHostDir(scope, host, targetDir);
    if (others.length > 0) {
      const names = others.map(id => (id === 'agents' ? 'the .agents/ library' : (harnessFor(id) ? fullName(harnessFor(id)!) : `${id.charAt(0).toUpperCase()}${id.slice(1)}`)));
      const g = scope === 'global' ? ' -g' : '';
      throw new Error(
        `Nothing was removed. One record holds this install for ${host} and for ${[...new Set(names)].join(', ')}, so -t ${asked.join(',')} ` +
        `cannot take out ${host} alone. To remove "${identifier}" from all of them: agents remove ${identifier}${g}`
      );
    }
    return shared.dir;
  }

  private static codexDirOf(targetDir?: string): string {
    return codexStateDir(targetDir ? workspaceRootOf(path.resolve(targetDir)) : process.cwd());
  }

  /**
   * A removal that names no harness takes a Bundle out of the Codex record as well. Where that record holds it, only the folders that
   * hold it are removed from, the Codex one last.
   */
  private async withCodexDir(targetDirs: string[], bundle: string): Promise<string[]> {
    const codexDir = UninstallEngine.codexDirOf();
    const holds = async (dir: string): Promise<boolean> => {
      const lock: LockfileManifest | null = await fs.readJson(lockfilePathIn(dir)).catch(() => null);
      return !!lock?.installed?.bundles?.includes(bundle);
    };
    if (isHomeFolder() || !await holds(codexDir)) return targetDirs;
    const others: string[] = [];
    for (const dir of targetDirs) if (await holds(dir)) others.push(dir);
    return [...others, codexDir];
  }

  private parseScope(options: UninstallOptions): InstallScope {
    if (options.global) return 'global';
    return options.scope || 'project';
  }

  /** The linked skill folder that `relPath` is in, when it is one (a symlink or junction install). It is unlinked and never read through. */
  private async skillLinkOf(targetDir: string, relPath: string): Promise<string | undefined> {
    const parts = relPath.split(/[/\\]/);
    if (parts[0] !== 'skills' || parts.length < 2) return undefined;
    const folder = path.join(targetDir, parts[0], parts[1]!);
    return (await fs.lstat(folder).catch(() => null))?.isSymbolicLink() ? folder : undefined;
  }

  /** As `assertRemovable`, for a file of the state dir: what a linked skill folder shows is not removed, only the link is. */
  private async assertStoreRemovable(targetDir: string, relPath: string, recordedHash?: string): Promise<void> {
    if (await this.skillLinkOf(targetDir, relPath)) return;
    await this.assertRemovable(workspaceRootOf(targetDir), path.join(targetDir, relPath), relPath, [recordedHash]);
  }

  /** Without `--force` an edited file of the state dir stops the removal. */
  private async refuseEditedStoreFile(targetDir: string, relPath: string, record: LockfileAsset): Promise<void> {
    const file = path.join(targetDir, relPath);
    if (!await fs.pathExists(file)) return;
    await this.assertStoreRemovable(targetDir, relPath, record.hash);
    if (await linkAtItem(workspaceRootOf(targetDir), file) || (record.method === 'symlink' && !await isPlainFile(targetDir, relPath))) return;
    if (!await fileHasHash(file, record.hash).catch(() => true)) throw new Error(`File ${relPath} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
  }

  private async safeRemove(links: Links, targetDir: string, relPath: string, recordedHash?: string): Promise<void> {
    const link = await this.skillLinkOf(targetDir, relPath);
    if (link) {
      await assertInside(links, path.dirname(link));
      await fs.unlink(link);
      return;
    }
    await removeRecorded(links, path.join(targetDir, relPath), relPath, [recordedHash]);
  }

  public async uninstall(identifier: string, options: UninstallOptions = {}): Promise<{ removed: string[]; kept: string[]; staleRecords: string[]; retainedOwners: string[]; targetDirs: string[]; dryRun: boolean; notes: string[]; codexNotes?: string[] }> {
    return withBackups(options.dryRun, () => this.runUninstall(identifier, options));
  }

  private async runUninstall(identifier: string, options: UninstallOptions): Promise<{ removed: string[]; kept: string[]; staleRecords: string[]; retainedOwners: string[]; targetDirs: string[]; dryRun: boolean; notes: string[]; codexNotes?: string[] }> {
    const scope = this.parseScope(options);
    const hosts = this.parseHosts(options);

    let targetDirs: string[] = [...new Set(await Promise.all(hosts.map(h => this.removalDir(h, hosts, scope, identifier, options.targetDir))))];
    const named = await this.registry.resolve(identifier).catch(() => null);
    if (scope === 'project' && !options.hosts?.length && !options.target && !options.targetDir) {
      targetDirs = await this.withCodexDir(targetDirs, named?.targetBundle ?? identifier);
    }
    // The Codex folder comes last, whatever order the harnesses were typed in: the other folders leave what its record names.
    targetDirs.sort((a, b) => Number(isCodexStateDir(a)) - Number(isCodexStateDir(b)));
    const root = workspaceRootOf(UninstallEngine.codexDirOf(options.targetDir));
    if (scope === 'project' && !isHomeFolder(root) && !targetDirs.every(isSidecarDir)) await assertCodexRecordUsable(root);
    // Beside the Codex record, every folder is checked before the first one loses a file.
    const besideCodex = targetDirs.length > 1 && targetDirs.some(isCodexStateDir);
    if (besideCodex && !options.dryRun) await this.runUninstall(identifier, { ...options, dryRun: true });
    // Every lockfile is checked before the first install is touched, also for a dry run.
    for (const dir of targetDirs) await assertStateDirUsable(dir);
    await assertStaysInside(targetDirs.map(dir => [dir, scope] as const), { followLinks: options.followLinks });
    for (const dir of targetDirs) await attachBackups(dir);
    // An install under the former name moves first (ADR 0132), so what is removed below is all there is of it.
    if (!options.dryRun) {
      for (const dir of targetDirs) await carryOver(dir, { force: options.force, links: linksFor(dir, scope, options.followLinks) });
      targetDirs = targetDirs.map(currentStateDir);
    }
    if (planningSaves()) for (const dir of targetDirs) await planCarryOverSaves(dir, options.force === true);

    const totalRemoved: string[] = [];
    const totalKept: string[] = [];
    const totalStale: string[] = [];
    // What the user has to know beyond the file counts: a guard entry left or a settings file that could not be read (session guard).
    const totalNotes: string[] = [];
    const codexNotes: string[] = [];
    const retainedOwners = new Set<string>();

    let matched = false;
    /** The folders that held the install, for an error in the last of them. */
    const treated: string[] = [];
    // What the Codex folder, the last, removes is not kept, though the store left it for that record (ADR 0156).
    const stillKept = (): string[] => (besideCodex ? totalKept.filter(file => !totalRemoved.includes(`.agents/${file.replace(/\\/g, '/')}`)) : totalKept);
    for (const targetDir of targetDirs) {
      const subPaths = AgentHostAdapter.getSubPaths(targetDir);
      // A Claude-only install has no library of its own (ADR 0153): its `files` records say who owns what, and name no file to delete.
      const sidecar = isSidecarDir(targetDir);

      if (!await fs.pathExists(subPaths.lockfile)) {
        continue;
      }

      const lockfile: LockfileManifest = await fs.readJson(subPaths.lockfile);

      if (isCodexStateDir(targetDir)) {
        const bundle = named?.targetBundle ?? identifier;
        const plan = await planCodexRemoval(targetDir, bundle, {
          force: options.force,
          followLinks: options.followLinks,
          leaving: besideCodex && options.dryRun ? bundle : undefined,
        });
        if (plan) {
          await plan.run(options.dryRun === true).catch((error: unknown) => {
            throw options.dryRun ? error : halfDone(error, 'removed', treated);
          });
          totalRemoved.push(...plan.removed);
          totalKept.push(...plan.kept);
          codexNotes.push(...plan.notes);
          matched = true;
          continue;
        }
        const name = named && !named.targetBundle ? itemName(named) : identifier;
        const listed = [...lockfile.installed.skills, ...lockfile.installed.agents].map(item => item.replace(/\.md$/, ''));
        if (listed.includes(name)) throw new HeldByBundleError(name, lockfile.installed.bundles);
        continue;
      }

      adoptOldItems(lockfile);
      // Skills that the Codex record names too stay on disk: only this record lets go of them (ADR 0156).
      const shared = new Set(sidecar ? [] : [...(await codexBeside(targetDir)).hashes.keys()].map(rel => rel.replace(/^\.agents\//, '')));
      // Older releases wrote the keys of the store with backslashes.
      const isShared = (key: string): boolean => shared.has(key.replace(/\\/g, '/'));
      // A recorded Bundle that is gone is not read as the item that has the same short name.
      const resolved = lockfile.installed.bundles.includes(identifier) && !await inRelease(this.registry, identifier, true) ? null : named;
      const links = linksFor(targetDir, scope, options.followLinks);
      const removedFiles: string[] = [];
      const keptFiles: string[] = [];
      const staleRecords: string[] = [];
      // Projection ownership is the UNION of its own refcount and its canonical record's owners
      // (legacy `bundle` fallback included). Deriving it only at stamping time made the sharing
      // guarantee order-dependent: a projection created BEFORE a second bundle co-owned its
      // canonical stayed single-owner, and removing that bundle deleted the projection out from
      // under the other owner (reported both ways round). Unioning here makes "a shared canonical's
      // projections are shared" true regardless of install order. Bundle-scoped lanes
      // (`.agents/plugins/<bundle>/`) are per-bundle distribution copies: the canonical's other
      // owners do not keep them alive.
      //
      // A retired harness's records are never written again, so only what they held then counts, not who owns the canonical
      // now. Each bundle installed for it wrote its own package; a domain has none, so only a record naming it shows it.
      const homeOf = (projRelPath: string): string | undefined => /^\.agents\/plugins\/([^/]+)\//.exec(projRelPath)?.[1];
      const retiredRecords = Object.entries(lockfile.projections ?? {}).filter(([, record]) => RETIRED_HOSTS.includes(record.host));
      const retiredBundles = new Set(retiredRecords.flatMap(([relPath]) => homeOf(relPath) ?? []));
      const namedThen = new Set(retiredRecords.flatMap(([, record]) => record.owners ?? []));
      const hadCopies = (id: string): boolean => retiredBundles.size === 0 || retiredBundles.has(id) || (id.startsWith('domain:') && namedThen.has(id));
      const storeRecord = (canonical = ''): LockfileAsset | undefined => lockfile.files[canonical] ?? lockfile.files[canonical.replace(/^\.agents\//, '')];
      const projectionOwners = (projRelPath: string, proj: { host?: string; owners?: string[]; canonical?: string }): string[] => {
        const own = proj.owners ?? [];
        const home = homeOf(projRelPath);
        if (RETIRED_HOSTS.includes(proj.host ?? '')) {
          if (home) return own.length > 0 ? own : [home];
          const record = storeRecord(proj.canonical);
          if (own.length === 0) {
            // With no owner of its own it follows the canonical: none for an item added on its own, which therefore stays
            // until that item is removed. With the canonical gone, it goes with the last bundle.
            return (record ? assetOwners(record) : lockfile.installed.bundles).filter(id => hadCopies(id) || itemOf(id) !== undefined);
          }
          const then = own.filter(hadCopies);
          const owners = then.length > 0 ? then : lockfile.installed.bundles.filter(id => retiredBundles.has(id));
          if (owners.length > 0) return owners;
        }
        if (home) return own;
        return Array.from(new Set([...own, ...assetOwners(storeRecord(proj.canonical))]));
      };

      /**
       * Universal Coverage Rule (ADR 0019). An artifact is deletable only when no surviving
       * installed identifier covers its source. A surviving identifier covers:
       *   - a canonical asset, when what it DECLARES contains that asset (a domain declares its
       *     whole expansion; a bundle declares its own bundles.json fields — never an inherited
       *     parent's extras, per the A6 Declared-Asset-Set contract); and
       *   - a bundle-derived artifact (`.agents/plugins/<b>/…` — team manifest, plugin.json,
       *     skill mirrors), when what it declares contains every asset `<b>` declares.
       * Owner refcounts alone answered "does anyone still name this?" — coverage answers "does
       * anyone still need this?", which is what the operator means by "don't break my domain".
       */
      const survivingCoverage = async (
        source: { asset?: string; declaringBundle?: string },
        removedId: string
      ): Promise<string[]> => {
        const survivors = lockfile.installed.bundles.filter(b => b !== removedId);
        const covering: string[] = [];
        for (const id of survivors) {
          try {
            // DECLARATION semantics, not resolution: a survivor covers exactly what it declares.
            // A real bundle declares its own bundles.json fields only (ADR 0006/A6 — an addon
            // must NOT keep the parent's undeclared surface alive); a domain pseudo-bundle's
            // declaration IS its expansion (the union of its members), which is what makes
            // `domain:engineering` cover everything `software-engineering` declares.
            const def = await this.registry.getBundle(id);
            const have = new Set<string>([]);
            if (def) {
              if (def.orchestrator) have.add(`agents/${def.orchestrator}`);
              (def.agents || []).forEach(a => have.add(`agents/${a}`));
              (def.skills || []).forEach(s => have.add(`skills/${s}/SKILL.md`));
              (def.workflows || []).forEach(w => have.add(`workflows/${w}`));
              (def.rules || []).forEach(rl => have.add(`rules/${rl}`));
            } else {
              const r = await this.registry.resolve(id);
              r.agents.forEach(f => have.add(`agents/${f}`));
              r.skills.forEach(s => have.add(`skills/${s}/SKILL.md`));
              (r.workflows || []).forEach(w => have.add(`workflows/${w}`));
              (r.rules || []).forEach(rl => have.add(`rules/${rl}`));
            }
            if (source.asset) {
              if (have.has(source.asset)) covering.push(id);
            } else if (source.declaringBundle) {
              const def = await this.registry.getBundle(source.declaringBundle);
              if (!def) continue;
              const want = new Set<string>([]);
              if (def.orchestrator) want.add(`agents/${def.orchestrator}`);
              (def.agents || []).forEach(a => want.add(`agents/${a}`));
              (def.skills || []).forEach(s => want.add(`skills/${s}/SKILL.md`));
              (def.workflows || []).forEach(w => want.add(`workflows/${w}`));
              (def.rules || []).forEach(rl => want.add(`rules/${rl}`));
              if (want.size > 0 && [...want].every(k => have.has(k))) covering.push(id);
            }
          } catch {
            // A survivor that no longer resolves cannot cover anything.
          }
        }
        return covering;
      };

      // Bundle removal mode. Triggered by a roster entry OR by owned assets: a lockfile that lost
      // its `installed.bundles` entry (older partial removals, pre-fix rosters) still has records
      // naming this owner, and those must be reachable — otherwise `agents remove` reports
      // "No installed assets found" for assets that are visibly right there in the lockfile.
      const recorded = (owner: string): boolean => lockfile.installed.bundles.includes(owner) ||
        !!lockfile.installed.items?.some(name => itemOwner(name) === owner) ||
        Object.values(lockfile.files).some(m => assetOwners(m).includes(owner)) ||
        Object.values(lockfile.projections || {}).some(p => (p.owners ?? []).includes(owner));
      // The registry no longer has it: the lockfile says whether the name is a Bundle or a single item.
      const retiredOwner = resolved ? undefined : [identifier, itemOwner(identifier)].find(recorded);
      const retiredBundle = retiredOwner !== undefined;
      // ADR 0145: a single item is an owner too, so it is removed as a Bundle is.
      const bundleName = resolved ? ownerOf(resolved) : retiredOwner;
      if (bundleName) {
        const ownsSomething =
          Object.values(lockfile.files).some(m => assetOwners(m).includes(bundleName)) ||
          Object.values(lockfile.projections || {}).some(p => (p.owners ?? []).includes(bundleName));
        const item = itemOf(bundleName);
        // A Skill that Claude Code cannot run is listed as added, and has no file at all (ADR 0153).
        const listed = item !== undefined && !!lockfile.installed.items?.includes(item);
        if (item !== undefined && !ownsSomething && !listed) {
          const files = Object.entries(lockfile.files).filter(([key]) => resolved!.agents.some(file => key === `agents/${file}`)
            || resolved!.workflows.some(file => key === `workflows/${file}`) || resolved!.skills.some(name => key.startsWith(`skills/${name}/`)));
          let holders = [...new Set(files.flatMap(([, record]) => assetOwners(record)))];
          if (holders.length === 0 && sidecar) holders = await installedBringers(this.registry, lockfile, resolved!);
          if (holders.length > 0) throw new HeldByBundleError(item, holders);
        }
        if (lockfile.installed.bundles.includes(bundleName) || ownsSomething || listed) {
          matched = true;
          treated.push(targetDir);
          await this.handOver(lockfile, bundleName);
          const workspaceRoot = workspaceRootOf(targetDir);
          /** The survivors that keep a bundle-derived file (see the Universal Coverage Rule below). */
          const coverOf = async (projRelPath: string, proj: LockfileProjection): Promise<string[]> => {
            const declaringMatch = /^\.agents\/plugins\/([^/]+)\//.exec(projRelPath);
            const derivedCoordination = Boolean(declaringMatch)
              || proj.kind === 'rule' || proj.kind === 'team-manifest' || proj.kind === 'plugin-manifest'
              // Plan 032 Phase 8 — a native-only file (no canonical asset) is bundle-derived coordination too.
              || proj.kind === 'plugin' || proj.kind === 'hook' || (proj.kind === 'skill' && !proj.canonical);
            const covering = derivedCoordination
              ? await survivingCoverage({ declaringBundle: declaringMatch ? declaringMatch[1] : bundleName }, bundleName)
              : [];
            return RETIRED_HOSTS.includes(proj.host) ? covering.filter(hadCopies) : covering;
          };
          // An edited file that the removal below would refuse stops it here: before the first file goes, and in a dry run too.
          const refuseEdited = async (): Promise<void> => {
            if (options.force) return;
            const gone = new Set<string>();
            const there = async (file: string): Promise<boolean> => await fs.pathExists(file) && !(await linkAtItem(workspaceRoot, file));
            for (const [relPath, proj] of Object.entries(lockfile.projections ?? {})) {
              const owners = projectionOwners(relPath, proj);
              if (!owners.includes(bundleName) || owners.some(owner => owner !== bundleName)) continue;
              if ((await coverOf(relPath, proj)).length > 0) continue;
              gone.add(relPath);
              const file = path.join(workspaceRoot, relPath);
              if (!await there(file)) continue;
              await this.assertRemovable(workspaceRoot, file, relPath, [proj.hash]);
              const ours = proj.managedMarker
                ? await this.isManagedProjection(file, relPath === 'AGENTS.md')
                : await fileHasHash(file, proj.hash).catch(() => true);
              if (!ours) throw new Error(`Projection ${relPath} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
            }
            for (const [relPath, meta] of Object.entries(lockfile.files)) {
              const owners = assetOwners(meta);
              if (!owners.includes(bundleName) || owners.some(owner => owner !== bundleName)) continue;
              for (const projection of meta.projectedTo ?? []) {
                const file = path.join(workspaceRoot, projection);
                if (gone.has(projection) || !await there(file)) continue;
                const hash = lockfile.projections?.[projection]?.hash;
                await this.assertRemovable(workspaceRoot, file, projection, [hash]);
                if (!await this.isManagedProjection(file, projection === 'AGENTS.md', hash)) {
                  throw new Error(`Projection ${projection} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
                }
              }
              if (!sidecar && !isShared(relPath)) await this.refuseEditedStoreFile(targetDir, relPath, meta);
            }
          };
          if (!options.dryRun) {
            // The leads before anything is removed: the shared user team guard says which of them stay.
            const leadsBefore = Object.keys(await installedLeadTeams(workspaceRoot, lockfile));

            // Transactional validation BEFORE any write: if this bundle owns zero file
            // records and zero projections, reject without mutating the lockfile.
            const ownedFiles = Object.entries(lockfile.files)
              .filter(([, m]) => assetOwners(m).includes(bundleName));
            const ownedProjections = lockfile.projections
              ? Object.entries(lockfile.projections).filter(([p, v]) => projectionOwners(p, v).includes(bundleName)).length
              : 0;
            if (ownedFiles.length === 0 && ownedProjections === 0 && !listed) {
              throw new NotInstalledError(identifier);
            }

            // A retired definition cannot be re-resolved after a partial removal. Check every
            // exclusively owned recorded artifact before touching any of them.
            if (retiredBundle && !options.force) {
              for (const [relPath, meta] of ownedFiles) {
                if (assetOwners(meta).some(owner => owner !== bundleName)) continue;
                const file = path.join(targetDir, relPath);
                if (!sidecar && !isShared(relPath)) {
                  await this.assertStoreRemovable(targetDir, relPath, meta.hash);
                  if (!(await linkAtItem(workspaceRoot, file)) && (meta.method !== 'symlink' || await isPlainFile(targetDir, relPath)) && await fs.pathExists(file) && !await fileHasHash(file, meta.hash)) {
                    throw new Error(`File ${relPath} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
                  }
                }
                for (const projection of meta.projectedTo ?? []) {
                  const projectedFile = path.join(workspaceRoot, projection);
                  const hash = lockfile.projections?.[projection]?.hash;
                  await this.assertRemovable(workspaceRoot, projectedFile, projection, [hash]);
                  if (await fs.pathExists(projectedFile) && !(await linkAtItem(workspaceRoot, projectedFile))) {
                    const unchanged = hash ? await fileHasHash(projectedFile, hash) : true;
                    const managed = await this.isManagedProjection(projectedFile, projection === 'AGENTS.md', hash);
                    if (!unchanged || !managed) throw new Error(`Projection ${projection} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
                  }
                }
              }
              for (const [relPath, proj] of Object.entries(lockfile.projections ?? {})) {
                const owners = projectionOwners(relPath, proj);
                if (!owners.includes(bundleName) || owners.some(owner => owner !== bundleName)) continue;
                const file = path.join(workspaceRoot, relPath);
                if (!await fs.pathExists(file) || await linkAtItem(workspaceRoot, file)) continue;
                await this.assertRemovable(workspaceRoot, file, relPath, [proj.hash]);
                const managed = proj.managedMarker
                  ? await this.isManagedProjection(file, relPath === 'AGENTS.md')
                  : await fileHasHash(file, proj.hash);
                const unchanged = proj.hash ? await fileHasHash(file, proj.hash) : true;
                if (!managed || !unchanged) throw new Error(`Projection ${relPath} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
              }
            }
            if (bundleName === 'agent-factory') assertClaudeFactoryRemoval(workspaceRoot, targetDir, lockfile, options.force === true);

            // Every removal that has to be refused is found before the first one is made, so a refusal changes nothing.
            const refuseIfKept = async (relPath: string): Promise<void> => {
              const file = path.join(workspaceRoot, relPath);
              if (await fs.pathExists(file)) await this.assertRemovable(workspaceRoot, file, relPath, [lockfile.projections?.[relPath]?.hash]);
            };
            for (const [relPath, proj] of Object.entries(lockfile.projections ?? {})) {
              const owners = projectionOwners(relPath, proj);
              if (owners.length > 0 && owners.every(owner => owner === bundleName)) await refuseIfKept(relPath);
            }
            for (const [relPath, meta] of ownedFiles) {
              if (assetOwners(meta).some(owner => owner !== bundleName)) continue;
              for (const projection of meta.projectedTo ?? []) await refuseIfKept(projection);
              if (!sidecar && !isShared(relPath) && await fs.pathExists(path.join(targetDir, relPath))) await this.assertStoreRemovable(targetDir, relPath, meta.hash);
            }

            await refuseEdited();
            if (sidecar) await takeOutCopies(targetDir, Object.keys(lockfile.files), this.registry.getRegistryDir(), false);

            // Clean up compound projections using owner refcounting
            if (lockfile.projections) {
              for (const [projRelPath, proj] of Object.entries(lockfile.projections)) {
                const owners = projectionOwners(projRelPath, proj);
                if (owners.includes(bundleName)) {
                  proj.owners = owners.filter(o => o !== bundleName);
                  if (proj.owners.length === 0) {
                    // Universal Coverage Rule (ADR 0019) — bundle-DERIVED coordination artifacts:
                    // everything under `.agents/plugins/<b>/` (team manifest, plugin.json, skill
                    // mirrors) and the bundle's own coordinator rule. Each bundle's package is its
                    // OWN (A6: an addon shares skills but ships its own mirror, so it does not keep
                    // the parent's package alive); what keeps these alive is a survivor that
                    // DECLARES A SUPERSET of the bundle — a domain that contains it. That is
                    // exactly the reported case: `remove software-engineering` under a standing
                    // `domain:engineering` must delete nothing.
                    const covering = await coverOf(projRelPath, proj);
                    if (covering.length > 0) {
                      proj.owners = covering;
                      keptFiles.push(projRelPath);
                      covering.forEach(o => retainedOwners.add(o));
                      continue;
                    }
                    const absProjection = path.join(workspaceRoot, projRelPath);
                    // Capture existence BEFORE deleting: the accounting below must distinguish a
                    // file that really left the disk from a ghost record that never had one.
                    const existedOnDisk = await fs.pathExists(absProjection);
                    if (existedOnDisk && await linkAtItem(workspaceRoot, absProjection)) {
                      await removeRecorded(links, absProjection, projRelPath, [proj.hash]);
                      await removeEmptyProjectionDirs(workspaceRoot, projRelPath);
                    } else if (existedOnDisk) {
                      await this.assertRemovable(workspaceRoot, absProjection, projRelPath, [proj.hash]);
                      if (proj.managedMarker) {
                        const managed = await this.isManagedProjection(absProjection, projRelPath === 'AGENTS.md');
                        if (!managed && !options.force) {
                          throw new Error(`Projection ${projRelPath} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
                        }
                      } else {
                        if (!options.force && !await fileHasHash(absProjection, proj.hash).catch(() => true)) {
                          throw new Error(`Projection ${projRelPath} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
                        }
                      }
                      await removeRecorded(links, absProjection, projRelPath, [proj.hash]);
                      await removeEmptyProjectionDirs(workspaceRoot, projRelPath);
                    }
                    delete lockfile.projections[projRelPath];
                    // Honest accounting: only a path whose FILE existed counts as "deleted". A
                    // record without a file (ghost bookkeeping from older partial removals) is
                    // stale-record cleanup — reporting it as a deleted file told operators that
                    // content vanished when nothing on disk changed.
                    if (existedOnDisk) {
                      removedFiles.push(projRelPath);
                    } else {
                      staleRecords.push(projRelPath);
                    }
                    // Drop the pointer from its canonical record too: a surviving canonical that
                    // still lists this path sends `agents doctor` hunting for a projection that is
                    // deliberately gone ("Missing projection …" storm). The fallback lane spells
                    // canonicals `.agents/<sub>/<file>`, the files map `<sub>/<file>` — try both.
                    const canonicalKey = (proj.canonical ?? '').replace(/^\.agents\//, '');
                    for (const key of new Set([proj.canonical ?? '', canonicalKey])) {
                      const rec = key ? lockfile.files[key] : undefined;
                      if (rec?.projectedTo) {
                        rec.projectedTo = rec.projectedTo.filter(p => p !== projRelPath);
                        if (rec.projectedTo.length === 0) delete rec.projectedTo;
                      }
                    }
                  } else {
                    // Survives for its remaining owners: report it as kept, not removed.
                    keptFiles.push(projRelPath);
                    proj.owners.forEach(o => retainedOwners.add(o));
                  }
                }
              }
            }

            for (const [relPath, assetMeta] of Object.entries(lockfile.files)) {
              const recordOwners = assetOwners(assetMeta);
              if (!recordOwners.includes(bundleName)) continue;

              const newOwners = recordOwners.filter(o => o !== bundleName);
              if (newOwners.length === 0) {
                // Last owner removed: drop the recorded projections, then the canonical file.
                if (assetMeta.projectedTo && assetMeta.projectedTo.length > 0) {
                  await this.removeProjections(links, workspaceRoot, assetMeta.projectedTo, options.force, lockfile.projections);
                }

                const fullPath = path.join(targetDir, relPath);
                if (isShared(relPath)) {
                  keptFiles.push(relPath);
                } else if (!sidecar && (await fs.pathExists(fullPath) || await fs.pathExists(fullPath).catch(() => false))) {
                  await this.assertStoreRemovable(targetDir, relPath, assetMeta.hash);
                  if (!options.force && !(await linkAtItem(workspaceRootOf(targetDir), fullPath)) && (assetMeta.method !== 'symlink' || await isPlainFile(targetDir, relPath))) {
                    if (!await fileHasHash(fullPath, assetMeta.hash).catch(() => true)) {
                      throw new Error(`File ${relPath} has user modifications. Use --force to remove. ${SAVED_FIRST}`);
                    }
                  }

                  await this.safeRemove(links, targetDir, relPath, assetMeta.hash);
                  await removeEmptyProjectionDirs(targetDir, relPath);
                  removedFiles.push(relPath);
                }

                delete lockfile.files[relPath];
              } else {
                // A surviving bundle still owns this file: keep it on disk, shrink owners.
                lockfile.files[relPath] = { ...assetMeta, owners: newOwners };
                if (!sidecar) keptFiles.push(relPath);
                newOwners.forEach(o => retainedOwners.add(o));
              }
            }

            // Prune the managed subdirectories once empty — a removal that leaves `.agents/agents/`
            // behind as an empty shell reads as residue to the operator even though nothing in it is
            // tracked anymore. Projections already do this via removeEmptyProjectionDirs.
            for (const dir of [subPaths.agentsDir, subPaths.skillsDir, subPaths.workflowsDir, subPaths.rulesDir]) {
              if (await fs.pathExists(dir)) {
                const entries = await fs.readdir(dir).catch(() => [] as string[]);
                if (entries.length === 0) {
                  await fs.remove(dir);
                }
              }
            }

            lockfile.installed.bundles = lockfile.installed.bundles.filter(b => b !== bundleName);
            const items = (lockfile.installed.items ?? []).filter(name => itemOwner(name) !== bundleName);
            if (items.length > 0) lockfile.installed.items = items;
            else delete lockfile.installed.items;
            if (lockfile.bundleVersions) {
              delete lockfile.bundleVersions[itemOf(bundleName) ?? bundleName];
            }
            // Survival set: the roster keeps what a surviving bundle declares, and what still has an owner.
            const surviving = lockfile.installed.bundles.filter(b => b !== bundleName);
            const survival = new Set<string>();
            for (const b of surviving) {
              const bdef = await this.registry.getBundle(b);
              if (!bdef) {
                // Unbundled survivor (`domain:*` pseudo-entry or unknown identifier): it has no
                // declaration to read, so what it still owns in the lockfile IS its roster.
                for (const skill of (await this.registry.resolve(b).catch(() => null))?.skills ?? []) survival.add(`skills/${skill}/SKILL.md`);
                for (const [relPath, meta] of Object.entries(lockfile.files)) {
                  if (assetOwners(meta).includes(b)) survival.add(relPath);
                }
                continue;
              }
              if (bdef.orchestrator) survival.add(`agents/${bdef.orchestrator}`);
              (bdef.agents || []).forEach(a => survival.add(`agents/${a}`));
              (bdef.skills || []).forEach(s => survival.add(`skills/${s}/SKILL.md`));
              (bdef.workflows || []).forEach(w => survival.add(`workflows/${w}`));
            }
            for (const [relPath, record] of Object.entries(lockfile.files)) {
              if (assetOwners(record).length > 0) survival.add(relPath);
            }
            for (const name of lockfile.installed.items ?? []) survival.add(`skills/${name}/SKILL.md`).add(`agents/${name}.md`);
            lockfile.installed.agents = lockfile.installed.agents.filter(a => survival.has(`agents/${a}`));
            lockfile.installed.skills = lockfile.installed.skills.filter(s => survival.has(`skills/${s}/SKILL.md`));
            if (lockfile.installed.workflows) {
              lockfile.installed.workflows = lockfile.installed.workflows.filter(w => survival.has(`workflows/${w}`));
            }

            // ADR 0031 addendum — the Antigravity guard's key in the user-owned `.agents/hooks.json` goes with the guard script (which is
            // refcounted above): only our key is removed, and the file is deleted only when agents-universe created it and nothing remains.
            const antigravityHooks = lockfile.antigravityHooks;
            if (antigravityHooks && lockfile.projections?.[ANTIGRAVITY_GUARD_SCRIPT] === undefined) {
              const hooksFile = path.join(workspaceRoot, antigravityHooks.file);
              await assertInside(links, hooksFile);
              const outcome = await removeAntigravityHook(hooksFile, { createdFile: antigravityHooks.createdFile });
              if (outcome === 'removed' || outcome === 'deleted-file') removedFiles.push(antigravityHooks.file);
              delete lockfile.antigravityHooks;
            }

            // ADR 0032 — the MCP servers wired into the user-owned `.agents/mcp_config.json` are refcounted by bundle: this bundle stops
            // owning its servers, and a server nobody owns any more is removed (one the user edited is left, and the file is deleted only
            // when agents-universe created it and nothing remains).
            const antigravityMcp = lockfile.antigravityMcp;
            if (antigravityMcp) {
              await assertInside(links, path.join(workspaceRoot, antigravityMcp.file));
              const outcome = await syncAntigravityMcp(path.join(workspaceRoot, antigravityMcp.file), { desired: {}, bundle: bundleName, record: antigravityMcp });
              if (outcome.record) lockfile.antigravityMcp = outcome.record;
              else delete lockfile.antigravityMcp;
              if (outcome.deletedFile) removedFiles.push(antigravityMcp.file);
            }

            // Plan 023 A — the plain-session guard serves the whole workspace, so it goes with the
            // LAST bundle: only the handlers that are ours and not hand-edited are removed (a hook of the
            // user's own in the same group stays, and so does an edited handler, reported), and the
            // settings file is deleted only when agents-universe created it and nothing of the user's remains.
            // A guard in the user settings file is removed too, although other projects may record it: there
            // is no reference count, so the note says the file is shared.
            const guard = lockfile.sessionGuard;
            if (holdsNothing(lockfile) && guard && !('off' in guard)) {
              const guardFile = path.isAbsolute(guard.file) ? guard.file : path.join(workspaceRoot, guard.file);
              await assertInside(links, guardFile);
              await assertInside(links, path.dirname(sessionGuardScriptPath(guardFile)));
              const outcome = await removeSessionGuards(guardFile, workspaceRoot, { createdFile: guard.createdFile, recordedHash: guard.handlerHash, recordedScriptHash: guard.scriptHash });
              const removed = outcome.status === 'removed' || outcome.status === 'deleted-file';
              if (removed) removedFiles.push(guard.file);
              const display = (abs: string): string => displaySessionGuardPath(abs, workspaceRoot);
              if (outcome.script === 'removed') removedFiles.push(display(sessionGuardScriptPath(guardFile)));
              const scriptNote = sessionGuardScriptLeftNote(guardFile, outcome, display);
              if (scriptNote) totalNotes.push(scriptNote);
              if (outcome.teamNote) totalNotes.push(outcome.teamNote);
              if (outcome.status === 'skipped-invalid') {
                totalNotes.push(`Session guard not removed: ${guard.file} is not valid JSON (comments or trailing commas?), so agents-universe left it untouched. Remove the agents-universe guard entries from it by hand.`);
              } else if (outcome.left > 0) {
                totalNotes.push(`Session guard in ${guard.file} was edited by hand, so ${outcome.left} entr${outcome.left === 1 ? 'y was' : 'ies were'} left in place; remove ${outcome.left === 1 ? 'it' : 'them'} by hand.`);
              }
              if (removed && path.isAbsolute(guard.file)) {
                totalNotes.push(`The session guard was removed from ${guard.file}, the user settings file shared by every install: another install that records the guard there will show it as missing, and its plain update does not re-create it. To put it back on purpose, run ${sessionGuardRestoreCommand('project')} (with --global for the global install).`);
              }
              delete lockfile.sessionGuard;
            }

            // ADR 0112: while bundles remain, the team limit follows the leads that are still installed.
            if (!holdsNothing(lockfile) && guard && !('off' in guard)) {
              const guardFile = path.isAbsolute(guard.file) ? guard.file : path.join(workspaceRoot, guard.file);
              await assertInside(links, guardFile);
              await assertInside(links, path.dirname(sessionGuardScriptPath(guardFile)));
              const teamWarning = await syncSessionTeamGuard(guardFile, await installedLeadTeams(workspaceRoot, lockfile), workspaceRoot, leadsBefore);
              if (teamWarning) totalNotes.push(teamWarning);
            }

            // Plan 024 S4 — the command-permission preset is workspace-wide too: remove only the
            // entries this install recorded, and delete the file only if agents-universe created it.
            const preset = lockfile.permissionPreset;
            if (holdsNothing(lockfile) && preset && !('off' in preset)) {
              const presetFile = path.isAbsolute(preset.file) ? preset.file : path.join(workspaceRoot, preset.file);
              await assertInside(links, presetFile);
              // The record is the project's to write: only entries of our own list for its tier are taken out.
              const ours = new Set(claudeAllowEntries(preset.tier === 'build' ? 'build' : 'verify'));
              const outcome = await removePermissionPreset(presetFile, preset.entries.filter(entry => ours.has(entry)), { createdFile: preset.createdFile });
              if (outcome === 'removed' || outcome === 'deleted-file') removedFiles.push(preset.file);
              delete lockfile.permissionPreset;
            }

            // A record nobody owns, of a file that is gone, is nothing: left behind it would still say that the install is for that harness.
            for (const [relPath, proj] of Object.entries(lockfile.projections ?? {})) {
              if ((proj.owners ?? []).length === 0 && !await fs.pathExists(path.join(workspaceRoot, relPath))) delete lockfile.projections![relPath];
            }
            // Likewise a record of the store that never had content, with nobody to own it and no copy left of it.
            for (const [relPath, record] of Object.entries(lockfile.files)) {
              if (!record.hash && assetOwners(record).length === 0 && !record.projectedTo?.length) delete lockfile.files[relPath];
            }
            forgetRetiredHarnesses(lockfile);

            // Plan 023 B (ADR 0022) — the store-less sidecar's record goes with the last Bundle, and the folder and `.claude/` with it
            // where nothing else is left in them (the store-backed `.agents/` keeps its record).
            if (sidecar && holdsNothing(lockfile)) await removeSidecarRecord(targetDir);
            else {
              await recordBundleWorkflows(this.registry, lockfile);
              await writeLockfileAt(subPaths.lockfile, lockfile, links);
            }
          } else {
            await refuseEdited();
            // Dry run: report the same refcount outcome the real pass would produce, without
            // mutating anything — "would remove 84" when every asset is co-owned is a lie.
            for (const [relPath, m] of Object.entries(lockfile.files)) {
              const owners = assetOwners(m);
              if (!owners.includes(bundleName)) continue;
              const remaining = owners.filter(o => o !== bundleName);
              if (!sidecar) (remaining.length === 0 && !isShared(relPath) ? removedFiles : keptFiles).push(relPath);
              remaining.forEach(o => retainedOwners.add(o));
              if (planningSaves() && remaining.length === 0) {
                if (!sidecar && !isShared(relPath)) await this.planStoreSave(targetDir, relPath, m, options.force);
                for (const projection of m.projectedTo ?? []) await this.planProjectionSave(targetDir, projection, lockfile, options.force);
              }
            }
            for (const [projRelPath, proj] of Object.entries(lockfile.projections || {})) {
              const owners = projectionOwners(projRelPath, proj);
              if (!owners.includes(bundleName)) continue;
              const remaining = owners.filter(o => o !== bundleName);
              (remaining.length === 0 ? removedFiles : keptFiles).push(projRelPath);
              remaining.forEach(o => retainedOwners.add(o));
              if (planningSaves() && remaining.length === 0) await this.planProjectionSave(targetDir, projRelPath, lockfile, options.force);
            }
            if (sidecar) await takeOutCopies(targetDir, Object.keys(lockfile.files), this.registry.getRegistryDir(), true);
          }
        }
      }

      totalRemoved.push(...removedFiles);
      totalKept.push(...keptFiles);
      totalStale.push(...staleRecords);
    }

    // "Nothing deleted" is not "nothing found": a removal whose assets are all co-owned legitimately
    // deletes nothing and keeps every record for the remaining owners. Only a removal that matched
    // no records at all is an error.
    if (!matched && totalRemoved.length === 0 && totalKept.length === 0 && totalStale.length === 0) {
      throw new NotInstalledError(identifier);
    }

    return {
      removed: totalRemoved,
      kept: stillKept(),
      staleRecords: totalStale,
      retainedOwners: [...retainedOwners].map(ownerName).sort(),
      targetDirs,
      dryRun: options.dryRun || false,
      notes: totalNotes,
      ...(codexNotes.length > 0 ? { codexNotes } : {}),
    };
  }
}
