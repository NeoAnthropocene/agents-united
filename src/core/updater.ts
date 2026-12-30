import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'fs-extra';
import { lockfilePathIn, workspaceRootOf } from './state-dir.js';
import { RegistryResolver } from './registry.js';
import { InventoryScanner, recordingStateDir } from './inventory.js';
import { isKnownHost } from './hosts.js';
import { InstallEngine } from './installer.js';
import { HostProjector } from './projector.js';
import { FORMER_LOCKFILE, FORMER_NAME, carriesManagedMarker } from './former-name.js';
import { assertStateDirUsable, carryOver } from './carry-over.js';
import { linksFor, type Links } from './containment.js';
import { assertStaysInside } from './preflight.js';
import { canBeRead, removeEmptyProjectionDirs, removeRecorded, whyKept, writeLockfileAt } from './recorded-removal.js';
import { ClaudeProjector } from './claude-projector.js';
import type {
  AgentHost,
  UpdateOptions,
  UpdateCheckReport,
  UpdateCheckItem,
  UpdateResult,
  InstalledPackageRecord,
  LockfileManifest,
  InventoryOptions,
  InstallScope,
  ProjectionInfo,
} from './types.js';

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]+?)\r?\n---/;

/**
 * An update that failed after the session guard step had already changed a lockfile. The message is the original error's; the notes of what
 * was changed ride on it, so the CLI can report a change that was made even though a later step threw.
 */
export class UpdateFailedAfterGuardChange extends Error {
  public readonly sessionGuardNotes: string[];
  public readonly sessionGuardChanged: number;
  constructor(original: Error, sessionGuardNotes: string[], sessionGuardChanged: number) {
    super(original.message, { cause: original });
    this.name = original.name;
    this.sessionGuardNotes = sessionGuardNotes;
    this.sessionGuardChanged = sessionGuardChanged;
  }
}

export class UpdateEngine {
  private registry: RegistryResolver;
  private scanner: InventoryScanner;
  private installer: InstallEngine;

  constructor(registry?: RegistryResolver, scanner?: InventoryScanner, installer?: InstallEngine) {
    this.registry = registry || new RegistryResolver();
    this.scanner = scanner || new InventoryScanner(this.registry);
    this.installer = installer || new InstallEngine(this.registry);
  }

  private deduplicateProjections(projections: ProjectionInfo[]): ProjectionInfo[] {
    // One entry per file, with the lines of every bundle that wrote to it: a later bundle may be the only one with something to say.
    const byFile = new Map<string, ProjectionInfo>();
    for (const p of projections) {
      const key = `${p.host}:${p.path}`;
      const first = byFile.get(key);
      byFile.set(key, { ...(first ?? p), warnings: Array.from(new Set([...(first?.warnings ?? []), ...p.warnings])) });
    }
    return Array.from(byFile.values());
  }

  private async calculateHash(filePath: string): Promise<string> {
    const buffer = await fs.readFile(filePath);
    return 'sha256:' + crypto.createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * Determines whether a projected file still carries our managed marker (plan 007
   * M5). Agent projections place the marker as the first body line after frontmatter;
   * the AGENTS.md bridge has no frontmatter so it is checked over the whole content.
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
      const bytes = await fs.readFile(absPath);
      return `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}` === recordedHash;
    }
    return false;
  }

  /**
   * Returns the first user-modified projection path belonging to a record, or '' when
   * every recorded projection still carries the managed marker.
   */
  private async staleProjection(record: InstalledPackageRecord, lockfile: LockfileManifest, leaveHosts: string[] = []): Promise<string> {
    const workspaceRoot = workspaceRootOf(record.targetDir);
    for (const assetMeta of Object.values(lockfile.files)) {
      if (assetMeta.bundle !== record.name) continue;
      if (!assetMeta.projectedTo || assetMeta.projectedTo.length === 0) continue;
      for (const projPath of assetMeta.projectedTo) {
        // What is left alone is not overwritten, so an edit there holds nothing back.
        if (leaveHosts.includes(lockfile.projections?.[projPath]?.host ?? '')) continue;
        const absProjection = path.join(workspaceRoot, projPath);
        if (await canBeRead(absProjection)) {
          const managed = await this.isManagedProjection(absProjection, projPath === 'AGENTS.md', lockfile.projections?.[projPath]?.hash);
          if (!managed) {
            return projPath;
          }
        }
      }
    }
    return '';
  }

  /** Why an update would leave this record alone: a copy or a projection that the user changed. `--force` overwrites both. */
  private async modifiedByUser(record: InstalledPackageRecord, lockfile: LockfileManifest, options: UpdateOptions, leaveHosts: string[]): Promise<string | undefined> {
    if (options.force || !lockfile.files) return undefined;
    // A symlink-mode install can still hold copies (the Antigravity native lane copies its skills): those are checked file by file,
    // and a file recorded as a symlink is never compared (its bytes follow the registry).
    const copyMode = record.method === 'copy';
    for (const [relPath, assetMeta] of Object.entries(lockfile.files)) {
      if (!copyMode && assetMeta.method !== 'copy') continue;
      if (assetMeta.bundle === record.name || relPath.includes(record.name)) {
        const fullPath = path.join(record.targetDir, relPath);
        if (await fs.pathExists(fullPath)) {
          const currentHash = await this.calculateHash(fullPath).catch(() => null);
          if (currentHash && currentHash !== assetMeta.hash) return `User modifications detected in ${relPath}. Use --force to overwrite.`;
        }
      }
    }
    // Projection-aware guard (plan 007 M5): a stale projection whose managed marker was manually removed counts as user-modified and
    // is never clobbered without --force.
    const stale = await this.staleProjection(record, lockfile, leaveHosts);
    return stale ? `User modifications detected in projection ${stale}. Use --force to overwrite.` : undefined;
  }

  /**
   * What `update` does about the Claude Code method, per state folder. A switch reaches a whole install or nothing, so that no
   * install is left half native: `--native` / `--no-native` with only part of it named is an error, and an install with no recorded
   * choice moves to the native package only when every record of it is updated.
   */
  private async nativeChoices(
    records: InstalledPackageRecord[],
    all: InstalledPackageRecord[],
    options: UpdateOptions,
    leaveHosts: string[],
  ): Promise<{ defaults: Set<string>; moved: string[]; held: string[] }> {
    const choices = { defaults: new Set<string>(), moved: [] as string[], held: [] as string[] };
    for (const dir of new Set(records.map(record => record.targetDir))) {
      const lock: LockfileManifest | null = await fs.readJson(lockfilePathIn(dir)).catch(() => null);
      if (!lock) continue;
      const mine = records.filter(record => record.targetDir === dir);
      const whole = all.filter(record => record.targetDir === dir).every(record => mine.includes(record));
      const hasClaude = (lock.fanout ?? []).includes('claude') || Object.values(lock.projections ?? {}).some(p => p.host === 'claude');
      const flag = options.claudeNativeLane;
      if (flag !== undefined) {
        if (hasClaude && !whole && flag !== (lock.nativeLane === true)) {
          throw new Error(`--${flag ? '' : 'no-'}native switches the whole install. Run it without a bundle name: agents update --${flag ? '' : 'no-'}native${lock.scope === 'global' ? ' -g' : ''}`);
        }
        continue;
      }
      if (!options.moveToNative || lock.nativeLane !== undefined) continue;
      if (!hasClaude) {
        choices.defaults.add(dir); // Claude Code is new here, so there is nothing to mix
        continue;
      }
      let reason = whole ? undefined : 'only part of it was named';
      for (const record of mine) reason ??= await this.modifiedByUser(record, lock, options, leaveHosts);
      if (reason) {
        choices.held.push(reason);
      } else {
        choices.defaults.add(dir);
        choices.moved.push(...mine.map(record => record.name));
      }
    }
    return choices;
  }

  /** Plan 016 Step 4 — the canonical asset whose dialect name changed (ADR 0016 pattern). */
  private static readonly LEGACY_GENERATIVE_UI_CANONICAL = 'skills/generative_ui/SKILL.md';
  private static readonly LEGACY_GENERATIVE_UI_PATH = /(^|\/)generative_ui\/SKILL\.md$/;

  /** Drops one projected path from every canonical file record (host-agnostic). */
  private dropProjectedTo(lockfile: LockfileManifest, projectedRelPath: string): void {
    const normProj = projectedRelPath.replace(/\\/g, '/');
    for (const asset of Object.values(lockfile.files)) {
      if (!asset.projectedTo || asset.projectedTo.length === 0) continue;
      const kept = asset.projectedTo.filter(p => p !== normProj);
      if (kept.length === asset.projectedTo.length) continue;
      if (kept.length === 0) {
        delete asset.projectedTo;
      } else {
        asset.projectedTo = kept;
      }
    }
  }

  /**
   * Plan 016 Step 4 — silent, bounded, idempotent migration of the `generative_ui`
   * projection rename (ADR 0016 pattern).
   *
   * (History: the canonical skill was first left as `generative_ui` because the underscore is
   * invalid in every host dialect and the projectors normalize the name at projection
   * time, `generative_ui` -> `generative-ui`; ADR 0018 decision 2. The canonical skill itself
   * was renamed `generative-ui` on 2026-10-03, and `migrateLegacyGenerativeUiStore` handles the
   * store copy.) Projections recorded before the projection-level change still point at
   * `.claude/skills/generative_ui/SKILL.md` and/or the Cline plugin copy
   * `.agents/plugins/<bundle>/skills/generative_ui/SKILL.md`, which the current renderers
   * no longer produce.
   *
   * Runs before each record's re-install so the freshly rendered normalized path is
   * registered by the normal install path. Guarantees: (a) a file that lacks the managed
   * marker is never deleted (its lockfile entries are left untouched too, so the
   * migration never lies about a file it did not remove); (b) a second run is a no-op
   * because the entries are gone; (c) it is host-agnostic, so it covers `.claude/**` and
   * the Cline plugin lane alike, and it never touches the canonical registry store.
   */
  private async migrateLegacyGenerativeUiProjections(
    links: Links,
    lockfile: LockfileManifest,
    leaveHosts: string[] = []
  ): Promise<string[]> {
    const workspaceRoot = links.root;
    const projections = lockfile.projections;
    if (!projections) return [];

    const normalized = ClaudeProjector.normalizeSkillName('generative_ui');
    const removed: string[] = [];

    for (const [projRelPath, proj] of Object.entries(projections)) {
      const posixPath = projRelPath.replace(/\\/g, '/');
      const isLegacy = proj.canonical === UpdateEngine.LEGACY_GENERATIVE_UI_CANONICAL
        || UpdateEngine.LEGACY_GENERATIVE_UI_PATH.test(posixPath);
      if (!isLegacy || leaveHosts.includes(proj.host)) continue;
      // Already the normalized path (a re-projection landed first): nothing to migrate.
      if (posixPath.includes(`/${normalized}/`)) continue;

      const absProjection = path.join(workspaceRoot, projRelPath);
      if (await fs.pathExists(absProjection)) {
        if (await whyKept(workspaceRoot, absProjection, projRelPath, [])) continue;
        const managed = await this.isManagedProjection(absProjection, posixPath === 'AGENTS.md');
        if (!managed) continue; // (a) never clobber a foreign or user-modified file
        await removeRecorded(links, absProjection, projRelPath, []);
        await removeEmptyProjectionDirs(workspaceRoot, projRelPath);
      }

      delete projections[projRelPath];
      this.dropProjectedTo(lockfile, projRelPath);
      removed.push(projRelPath);
    }

    return removed;
  }

  /**
   * The store half of the `generative_ui` rename (2026-10-03). The canonical skill is now `generative-ui`, so an install made before
   * the rename still holds `skills/generative_ui/SKILL.md` in the store, and the installer never prunes a store skill that left the
   * registry: both would sit side by side. Replace the old copy, its lockfile record and its roster entry, so `agents update`
   * leaves one skill under the compliant name. A copy the user edited is never deleted (its record stays too), and a store made by
   * symlinks has nothing of the user's to protect.
   */
  private async migrateLegacyGenerativeUiStore(storeDir: string, lockfile: LockfileManifest, links: Links): Promise<boolean> {
    const key = UpdateEngine.LEGACY_GENERATIVE_UI_CANONICAL;
    const record = lockfile.files?.[key];
    if (!record) return false;

    const file = path.join(storeDir, ...key.split('/'));
    const folder = path.dirname(file);
    const folderStat = await fs.lstat(folder).catch(() => null);
    if (folderStat?.isSymbolicLink()) {
      await fs.unlink(folder);
    } else {
      const fileStat = await fs.lstat(file).catch(() => null);
      if (fileStat) {
        const root = workspaceRootOf(storeDir);
        if (await whyKept(root, file, key, [record.hash])) return false;
        if (!fileStat.isSymbolicLink()) {
          const current = await this.calculateHash(file).catch(() => null);
          if (current && record.hash && current !== record.hash) return false; // edited by the user: keep it and its record
        }
        await removeRecorded(links, file, key, [record.hash]);
      }
      if (folderStat && (await fs.readdir(folder).catch(() => ['keep'])).length === 0) await fs.remove(folder);
    }

    delete lockfile.files[key];
    if (lockfile.installed?.skills) lockfile.installed.skills = lockfile.installed.skills.filter(skill => skill !== 'generative_ui');
    return true;
  }

  public async checkUpdates(options: InventoryOptions = {}): Promise<UpdateCheckReport> {
    const inventory = await this.scanner.scan(options);
    const items: UpdateCheckItem[] = [];

    for (const record of inventory.records) {
      // An install under the former name is to be moved whatever its versions say (ADR 0132).
      const former = lockfilePathIn(record.targetDir).endsWith(FORMER_LOCKFILE);
      const hasUpdate = former || record.driftStatus === 'outdated' || record.installedVersion !== record.upstreamVersion;
      items.push({
        record,
        hasUpdate,
        installedVersion: record.installedVersion,
        upstreamVersion: record.upstreamVersion,
        reason: former
          ? `Installed as ${FORMER_NAME}; updating moves it to agents-universe`
          : hasUpdate
          ? `Upstream version (${record.upstreamVersion}) is newer than installed version (${record.installedVersion})`
          : undefined,
      });
    }

    const outdatedCount = items.filter(i => i.hasUpdate).length;
    const upToDateCount = items.filter(i => !i.hasUpdate).length;

    return {
      items,
      outdatedCount,
      upToDateCount,
      totalCount: items.length,
      scannedScopes: inventory.scannedScopes,
      scannedLocations: inventory.scannedLocations,
    };
  }

  public async update(
    targets: string | string[] | '__all__',
    options: UpdateOptions = {}
  ): Promise<UpdateResult> {
    const progress: { notes?: string[]; changed: number } = { changed: 0 };
    try {
      return await this.runUpdate(targets, options, progress);
    } catch (error) {
      // The guard step runs first and writes files; if a later step throws, the change that was made is still reported.
      if (error instanceof Error && progress.notes && progress.notes.length > 0) {
        throw new UpdateFailedAfterGuardChange(error, progress.notes, progress.changed);
      }
      throw error;
    }
  }

  private async assertNotShared(options: UpdateOptions): Promise<void> {
    if (!options.target) return;
    const asked = (Array.isArray(options.target) ? options.target.join(',') : options.target).split(',').map(id => id.trim().toLowerCase());
    const scopes: InstallScope[] = options.global || options.scope === 'global' ? ['global'] : options.scope === 'project' ? ['project'] : ['project', 'global'];
    for (const scope of scopes) {
      for (const host of asked.filter(isKnownHost) as AgentHost[]) {
        const shared = await recordingStateDir(scope, host, { cwd: options.cwd, targetDir: options.targetDir });
        // What an update leaves alone anyway (a retired harness) does not count.
        const others = shared?.others.filter(id => !asked.includes(id) && !options.leaveHosts?.includes(id)) ?? [];
        if (others.length === 0) continue;
        const g = scope === 'global' ? ' -g' : '';
        throw new Error(
          `Nothing was updated. One record holds this install for ${host} and for ${others.join(', ')}, so -t ${asked.join(',')} ` +
          `cannot update ${host} alone. To update all of them: agents update${g}`
        );
      }
    }
  }

  private async runUpdate(
    targets: string | string[] | '__all__',
    options: UpdateOptions,
    progress: { notes?: string[]; changed: number },
  ): Promise<UpdateResult> {
    const where = {
      scope: options.scope,
      global: options.global,
      hosts: options.hosts,
      target: options.target,
      targetDir: options.targetDir,
      cwd: options.cwd,
    };
    // `-t <harness>` on a record that several harnesses share would write the others' files too: refused before anything.
    await this.assertNotShared(options);
    let inventory = await this.scanner.scan(where);

    const isAll = targets === '__all__' || targets === '*' || (Array.isArray(targets) && targets.includes('__all__'));
    const targetList = Array.isArray(targets) ? targets : [targets];
    const wanted = (r: InstalledPackageRecord): boolean => isAll || targetList.includes(r.name) || targetList.includes(r.id);

    // Every lockfile this update would touch is checked before any install is changed, also for a dry run.
    const replaceGuard = options.sessionGuard !== undefined;
    const dirs = new Map(inventory.records.filter(wanted).map(record => [record.targetDir, record.scope]));
    for (const dir of dirs.keys()) await assertStateDirUsable(dir, { replaceGuard });
    await assertStaysInside(dirs, { followLinks: options.followLinks, replaceGuard });

    // An install under the former name moves first (ADR 0132). One that cannot (a file changed by hand) is left whole and reported.
    const held = new Map<string, string>();
    if (!options.dryRun) {
      let moved = false;
      for (const [dir, scope] of dirs) {
        try {
          moved = await carryOver(dir, { force: options.force, links: linksFor(dir, scope, options.followLinks), replaceGuard }) || moved;
        } catch (error) {
          held.set(dir, error instanceof Error ? error.message : String(error));
        }
      }
      if (moved) inventory = await this.scanner.scan(where);
    }

    const skippedHeld = inventory.records.filter(r => wanted(r) && held.has(r.targetDir)).map(record => ({ record, reason: held.get(record.targetDir)! }));
    const leaveHosts = options.leaveHosts ?? [];
    const found = inventory.records.filter(r => wanted(r) && !held.has(r.targetDir));
    // A harness that is left alone: an install of its own is not touched, and its copies inside another install are not written.
    const left = new Set<string>();
    for (const record of found) {
      const lock: LockfileManifest | null = await fs.readJson(lockfilePathIn(record.targetDir)).catch(() => null);
      const holds = [record.host, ...(lock?.fanout ?? []), ...Object.values(lock?.projections ?? {}).map(p => p.host)];
      if (holds.some(host => leaveHosts.includes(host))) left.add(record.name);
    }
    const recordsToUpdate: InstalledPackageRecord[] = found.filter(r => !leaveHosts.includes(r.host));

    if (recordsToUpdate.length === 0) {
      return {
        updated: [],
        skipped: skippedHeld,
        targetDirs: inventory.targetDirs,
        dryRun: options.dryRun || false,
        projections: [],
        left: [...left],
        ...(options.sessionGuard !== undefined && !options.dryRun ? { sessionGuardNotes: [], sessionGuardChanged: 0 } : {}),
      };
    }

    // `--session-guard` / `--no-session-guard`: applied to each install's lockfile before anything that can skip the record, because it is
    // the way out of a session guard that blocks (the maintainer's decision of 2026-11-17). It reaches only the lockfiles of the scope the
    // command addresses: the project's without `--global`, the global one with it. The scan lists both scopes without `--global`, so the
    // other scope's lockfile is named in the notes and left as it was.
    let sessionGuardNotes: string[] | undefined;
    let sessionGuardChanged: number | undefined;
    if (options.sessionGuard !== undefined && !options.dryRun) {
      sessionGuardNotes = [];
      sessionGuardChanged = 0;
      progress.notes = sessionGuardNotes;
      const addressed: InstallScope = options.global || options.scope === 'global' ? 'global' : 'project';
      for (const dir of new Set(recordsToUpdate.map(record => record.targetDir))) {
        const scope = recordsToUpdate.find(record => record.targetDir === dir)!.scope;
        if (scope !== addressed) {
          const reach = addressed === 'project' ? 'add --global to reach the global scope' : 'run it without --global in a project folder to reach that project';
          sessionGuardNotes.push(`Left as it was: ${path.join(dir, 'agents-universe.json')} (${scope} scope): this command addresses the ${addressed} scope; ${reach}.`);
          continue;
        }
        const outcome = await this.installer.applySessionGuardChoice(dir, scope, options.sessionGuard, { followLinks: options.followLinks });
        sessionGuardNotes.push(...outcome.notes);
        if (outcome.changed) progress.changed = ++sessionGuardChanged;
      }
    }

    const native = await this.nativeChoices(recordsToUpdate, inventory.records, options, leaveHosts);
    const nativeOptions = (dir: string): { claudeNativeLane?: boolean; claudeNativeDefault?: boolean } =>
      ({ claudeNativeLane: options.claudeNativeLane, claudeNativeDefault: native.defaults.has(dir) });
    const nativeReport = { movedToNative: native.moved, heldFromNative: native.held };

    // Preflight the entire requested update before any legacy migration can remove files
    // or write state. Reinstall uses exactly these sticky host/native choices.
    if (!options.dryRun) {
      for (const record of recordsToUpdate) {
        if (!await fs.pathExists(lockfilePathIn(record.targetDir))) continue;
        await this.installer.install(record.name, {
          scope: record.scope, method: record.method, hosts: [record.host],
          targetDir: record.targetDir, fanout: options.fanout, dryRun: true,
          force: options.force, followLinks: options.followLinks, leaveHosts, ...nativeOptions(record.targetDir),
        });
      }
    }

    if (options.dryRun) {
      const dryProjections: ProjectionInfo[] = [];
      for (const record of recordsToUpdate) {
        const lockfilePath = lockfilePathIn(record.targetDir);
        if (await fs.pathExists(lockfilePath)) {
          const dryResult = await this.installer.install(record.name, {
            scope: record.scope,
            method: record.method,
            hosts: [record.host],
            targetDir: record.targetDir,
            fanout: options.fanout,
            dryRun: true,
            force: options.force,
            followLinks: options.followLinks,
            leaveHosts,
            ...nativeOptions(record.targetDir),
            sessionGuard: options.sessionGuard === true ? 'project' : options.sessionGuard,
          });
          if (dryResult.projections) {
            dryProjections.push(...dryResult.projections);
          }
        }
      }
      return {
        updated: recordsToUpdate,
        skipped: [],
        targetDirs: inventory.targetDirs,
        dryRun: true,
        projections: this.deduplicateProjections(dryProjections),
        left: [...left],
        ...nativeReport,
      };
    }


    const updated: InstalledPackageRecord[] = [];
    const skipped: Array<{ record: InstalledPackageRecord; reason: string }> = [...skippedHeld];
    const collectedProjections: ProjectionInfo[] = [];

    for (const record of recordsToUpdate) {
      const lockfilePath = lockfilePathIn(record.targetDir);
      if (!await fs.pathExists(lockfilePath)) {
        continue;
      }

      const lockfile: LockfileManifest = await fs.readJson(lockfilePath);

      const reason = await this.modifiedByUser(record, lockfile, options, leaveHosts);
      if (reason) {
        skipped.push({ record, reason });
        continue;
      }

      // Plan 016 Step 4 (ADR 0016 pattern) — silent migration of the legacy
      // `generative_ui` projection path before re-installation registers the
      // normalized one. Deliberately implemented on UpdateEngine rather than
      // InstallEngine: it is an update-path reconciliation (`agents update` is the
      // documented remediation for it) and it leaves fresh installs untouched, since
      // a fresh install can never have recorded the legacy path.
      const migratedGenerativeUi = await this.migrateLegacyGenerativeUiProjections(
        linksFor(record.targetDir, record.scope, options.followLinks),
        lockfile,
        leaveHosts
      );
      const migratedGenerativeUiStore = await this.migrateLegacyGenerativeUiStore(record.targetDir, lockfile, linksFor(record.targetDir, record.scope, options.followLinks));
      if (migratedGenerativeUi.length > 0 || migratedGenerativeUiStore) {
        await writeLockfileAt(lockfilePath, lockfile, linksFor(record.targetDir, record.scope, options.followLinks));
      }

      // Re-install with upstream version. Fan-out flows from --fanout if given,
      // otherwise the installer inherits the fanout recorded in the lockfile.
      const installResult = await this.installer.install(record.name, {
        scope: record.scope,
        method: record.method,
        hosts: [record.host],
        targetDir: record.targetDir,
        fanout: options.fanout,
        force: true, // force overwrite since we passed collision check above
        keepEdited: !options.force,
        followLinks: options.followLinks,
        leaveHosts,
        ...nativeOptions(record.targetDir),
      });

      if (installResult.projections) {
        collectedProjections.push(...installResult.projections);
      }

      // Synchronize bundleVersion in lockfile
      if (await fs.pathExists(lockfilePath)) {
        const updatedLockfile: LockfileManifest = await fs.readJson(lockfilePath);
        updatedLockfile.bundleVersions = updatedLockfile.bundleVersions || {};
        updatedLockfile.bundleVersions[record.name] = record.upstreamVersion;
        await writeLockfileAt(lockfilePath, updatedLockfile, linksFor(record.targetDir, record.scope, options.followLinks));
        if (updatedLockfile.fanout) {
          record.fanout = updatedLockfile.fanout;
          record.projections = updatedLockfile.fanout;
          record.displayLocation = InventoryScanner.formatDisplayLocation(
            record.scope,
            record.host,
            record.targetDir,
            updatedLockfile.fanout
          );
        }
      }

      record.installedVersion = record.upstreamVersion;
      record.driftStatus = 'up-to-date';
      updated.push(record);
    }

    return {
      updated,
      skipped,
      targetDirs: inventory.targetDirs,
      dryRun: false,
      projections: this.deduplicateProjections(collectedProjections),
      left: [...left],
      ...nativeReport,
      ...(sessionGuardNotes ? { sessionGuardNotes, sessionGuardChanged: sessionGuardChanged ?? 0 } : {}),
    };

  }
}
