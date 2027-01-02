import path from 'node:path';
import { BackupError, SAVED_FIRST, attachBackups, planningSaves, saveBeforeChange, withBackups, withoutPlanning, fileHasHash } from './backup.js';
import fs from 'fs-extra';
import { InTheWayError } from './files-in-the-way.js';
import { codexGuardOption } from './codex-guard-switch.js';
import { assertCodexRecordUsable } from './lockfile-check.js';
import { halfDone } from './shared-skills.js';
import { isCodexStateDir, lockfilePathIn, stateDirFor, workspaceRootOf } from './state-dir.js';
import { RegistryResolver } from './registry.js';
import { InventoryScanner, homeReachSentence, isHomeFolder, recordingStateDir } from './inventory.js';
import { heldFiles, isManagedCopy } from './held-files.js';
import { isKnownHost, recordedHostIds, RETIRED_HOSTS } from './hosts.js';
import { InstallEngine } from './installer.js';
import { FORMER_LOCKFILE, FORMER_NAME } from './former-name.js';
import { assertStateDirUsable, carryOver } from './carry-over.js';
import { linksFor, type Links } from './containment.js';
import { assertStaysInside } from './preflight.js';
import { removeEmptyProjectionDirs, removeRecorded, whyKept, writeLockfileAt } from './recorded-removal.js';
import { ClaudeProjector } from './claude-projector.js';
import { inRelease, keepOwnership, missingFromRelease } from './release.js';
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

  /** Why an update would leave this record alone: a copy or a projection that the user changed. `--force` overwrites both. */
  private async modifiedByUser(record: InstalledPackageRecord, lockfile: LockfileManifest, options: UpdateOptions, leaveHosts: string[]): Promise<string | undefined> {
    if (options.force || !lockfile.files) return undefined;
    const [first] = await heldFiles(lockfile, record.targetDir, record.name, { copyMode: record.method === 'copy', leaveHosts });
    if (!first) return undefined;
    return `User modifications detected in ${first.projection ? 'projection ' : ''}${first.path}. Use --force to overwrite. ${SAVED_FIRST}`;
  }

  /**
   * A typed switch reaches a whole install or nothing: naming a part of it, or a file that an update would skip, refuses the command. It
   * runs before the first write (the session guard step and the move of a former install included).
   */
  private async refuseSwitch(records: InstalledPackageRecord[], all: InstalledPackageRecord[], options: UpdateOptions, leaveHosts: string[]): Promise<void> {
    const flag = options.claudeNativeLane;
    if (flag === undefined) return;
    const name = `--${flag ? '' : 'no-'}native`;
    for (const dir of new Set(records.map(record => record.targetDir))) {
      const lock: LockfileManifest | null = await fs.readJson(lockfilePathIn(dir)).catch(() => null);
      if (!lock) continue;
      const hasClaude = (lock.fanout ?? []).includes('claude') || Object.values(lock.projections ?? {}).some(p => p.host === 'claude');
      if (!hasClaude || flag === (lock.nativeLane === true)) continue;
      const mine = records.filter(record => record.targetDir === dir);
      const g = lock.scope === 'global' ? ' -g' : '';
      const [missing] = await missingFromRelease(this.registry, lock);
      if (missing) {
        throw new Error(`${name} switches the whole install, and this release no longer has ${missing}. Remove it first: agents remove ${missing}${g}`);
      }
      if (!all.filter(record => record.targetDir === dir).every(record => mine.includes(record))) {
        throw new Error(`${name} switches the whole install. Run it without a bundle name: agents update ${name}${g}${await homeReachSentence(lock.scope, options.cwd)}`);
      }
      if (options.force) continue;
      // All or nothing: a bundle that an update would skip would leave the install half switched.
      const held: string[] = [];
      for (const record of mine) {
        const files = await heldFiles(lock, record.targetDir, record.name, { copyMode: record.method === 'copy', leaveHosts });
        held.push(...files.map(file => file.path));
      }
      if (held.length > 0) {
        throw new Error(
          `${options.dryRun ? 'Nothing would be changed (dry run)' : 'Nothing was changed'}. ${name} switches the whole install, and these files were edited by hand:\n` +
          [...new Set(held)].map(file => `  ${file}`).join('\n') +
          `\nMove your changes somewhere else, or write over these files with: agents update ${name} --force${g}${await homeReachSentence(lock.scope, options.cwd)}\n${SAVED_FIRST}`
        );
      }
    }
  }

  /**
   * What `update` does about the Claude Code method, per state folder, where no method was typed: an install with no recorded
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
      // A typed switch is checked before anything is written (`refuseSwitch`).
      if (options.claudeNativeLane !== undefined) continue;
      if (!options.moveToNative || lock.nativeLane !== undefined) continue;
      if (!hasClaude) {
        choices.defaults.add(dir); // Claude Code is new here, so there is nothing to mix
        continue;
      }
      const [missing] = await missingFromRelease(this.registry, lock);
      let reason = missing ? `this release no longer has ${missing}.` : whole ? undefined : 'only part of it was named';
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
   * `.claude/skills/generative_ui/SKILL.md` and/or the plugin copy
   * `.agents/plugins/<bundle>/skills/generative_ui/SKILL.md`, which the current renderers
   * no longer produce.
   *
   * Runs before each record's re-install so the freshly rendered normalized path is
   * registered by the normal install path. Guarantees: (a) a file that lacks the managed
   * marker is never deleted (its lockfile entries are left untouched too, so the
   * migration never lies about a file it did not remove); (b) a second run is a no-op
   * because the entries are gone; (c) it is host-agnostic, so it covers `.claude/**` and
   * the plugin copies alike, and it never touches the canonical registry store.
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
        const managed = await isManagedCopy(absProjection, posixPath === 'AGENTS.md');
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
          if (record.hash && !await fileHasHash(file, record.hash).catch(() => true)) return false; // edited by the user: keep it and its record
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
      const gone = !await inRelease(this.registry, record.name, record.type === 'bundle');
      const hasUpdate = former || (!gone && (record.driftStatus === 'outdated' || record.installedVersion !== record.upstreamVersion));
      items.push({
        record,
        ...(gone ? { notInRelease: true as const } : {}),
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
      return await withBackups(options.dryRun, () => this.runUpdate(targets, options, progress));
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

  /** --fanout adds copies of an install; the native Codex package has none, and is refused beside another harness (ADR 0156). */
  private static fanoutOf(record: InstalledPackageRecord, options: UpdateOptions): UpdateOptions['fanout'] {
    return isCodexStateDir(record.targetDir) ? undefined : options.fanout;
  }

  /** The Codex install takes the switch of its guard in its own run; Claude Code's session guard is a step of its own (ADR 0156). */
  private static codexGuardOf(record: InstalledPackageRecord, options: UpdateOptions): { sessionGuard?: 'project' | false } {
    return isCodexStateDir(record.targetDir) ? { sessionGuard: codexGuardOption(options.sessionGuard) } : {};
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
    // A Codex record that cannot be used is passed over by the scan (ADR 0156). Only the library of this project shares Skills with it.
    const root = options.targetDir ? workspaceRootOf(options.targetDir) : options.cwd ?? process.cwd();
    if (!options.global && options.scope !== 'global' && !isHomeFolder(root) && (!options.target || /codex|agents/i.test(String(options.target)))
      && (inventory.records.length === 0 || inventory.records.some(record => path.resolve(record.targetDir) === stateDirFor(root, 'store')))) {
      await assertCodexRecordUsable(root);
    }

    const isAll = targets === '__all__' || targets === '*' || (Array.isArray(targets) && targets.includes('__all__'));
    const targetList = Array.isArray(targets) ? targets : [targets];
    const asked = (r: InstalledPackageRecord): boolean => isAll || targetList.includes(r.name) || targetList.includes(r.id);
    // What this release no longer has is named and otherwise left out of everything that writes.
    const gone = new Set<string>();
    for (const r of inventory.records) if (!await inRelease(this.registry, r.name, r.type === 'bundle')) gone.add(r.name);
    const missing = inventory.records.filter(r => asked(r) && gone.has(r.name));
    const notInRelease = [...new Map(missing.map(r => [`${r.scope}:${r.name}`, { name: r.name, scope: r.scope }])).values()];
    const wanted = (r: InstalledPackageRecord): boolean => asked(r) && !gone.has(r.name);

    // Every lockfile this update would touch is checked before any install is changed, also for a dry run.
    const replaceGuard = options.sessionGuard !== undefined;
    const dirs = new Map(inventory.records.filter(wanted).map(record => [record.targetDir, record.scope]));
    for (const dir of dirs.keys()) await assertStateDirUsable(dir, { replaceGuard });
    await assertStaysInside(dirs, { followLinks: options.followLinks, replaceGuard });
    // The backup folders are checked, and the recorded hashes are read, before the first write.
    for (const dir of dirs.keys()) await attachBackups(dir);
    const leaveHosts = [...new Set([...(options.leaveHosts ?? []), ...RETIRED_HOSTS])];
    await this.refuseSwitch(inventory.records.filter(r => wanted(r) && !leaveHosts.includes(r.host)), inventory.records, options, leaveHosts);

    // An install under the former name moves first (ADR 0132). One that cannot (a file changed by hand) is left whole and reported.
    const held = new Map<string, string>();
    if (!options.dryRun) {
      let moved = false;
      for (const [dir, scope] of dirs) {
        try {
          moved = await carryOver(dir, { force: options.force, links: linksFor(dir, scope, options.followLinks), replaceGuard }) || moved;
        } catch (error) {
          // A save that failed stops the command; it is no reason to skip one install and go on.
          if (error instanceof BackupError) throw error;
          held.set(dir, error instanceof Error ? error.message : String(error));
        }
      }
      if (moved) inventory = await this.scanner.scan(where);
    }

    const skippedHeld = inventory.records.filter(r => wanted(r) && held.has(r.targetDir)).map(record => ({ record, reason: held.get(record.targetDir)! }));
    const found = inventory.records.filter(r => wanted(r) && !held.has(r.targetDir));
    // A harness that is left alone: an install of its own is not touched, and its copies inside another install are not written.
    const left = new Set<string>();
    // For each of those bundles: the other harnesses its record holds, which a removal takes the bundle from as well.
    const leftBeside: NonNullable<UpdateResult['leftBeside']> = [];
    for (const record of found) {
      const lock: LockfileManifest | null = await fs.readJson(lockfilePathIn(record.targetDir)).catch(() => null);
      const holds = [record.host, ...(lock?.fanout ?? []), ...Object.values(lock?.projections ?? {}).map(p => p.host)];
      if (holds.some(host => leaveHosts.includes(host))) {
        left.add(record.name);
        // One entry per install: the same bundle in the project and at home takes a removal each.
        if (!leftBeside.some(entry => entry.name === record.name && entry.scope === record.scope)) {
          leftBeside.push({ name: record.name, scope: record.scope, others: lock ? recordedHostIds(lock).filter(host => !leaveHosts.includes(host)) : [] });
        }
      }
    }
    const recordsToUpdate: InstalledPackageRecord[] = found.filter(r => !leaveHosts.includes(r.host));

    // The session guard is the way out of a guard that blocks, so it also reaches an install that only holds what is missing.
    if (recordsToUpdate.length === 0 && (options.sessionGuard === undefined || missing.length === 0)) {
      return {
        notInRelease,
        updated: [],
        skipped: skippedHeld,
        targetDirs: inventory.targetDirs,
        dryRun: options.dryRun || false,
        projections: [],
        left: [...left],
        leftBeside,
        ...(options.sessionGuard !== undefined && !options.dryRun ? { sessionGuardNotes: [], sessionGuardChanged: 0 } : {}),
      };
    }

    // `--session-guard` / `--no-session-guard`: applied to each install's lockfile before anything that can skip the record, because it is
    // the way out of a session guard that blocks (the maintainer's decision of 2026-11-17). It reaches only the lockfiles of the scope the
    // command addresses: the project's without `--global`, the global one with it. The scan lists both scopes without `--global`, so the
    // other scope's lockfile is named in the notes and left as it was. In the home folder both scopes are one install, and the project's
    // settings file is the user's.
    let sessionGuardNotes: string[] | undefined;
    let sessionGuardChanged: number | undefined;
    if (options.sessionGuard !== undefined && !options.dryRun) {
      sessionGuardNotes = [];
      sessionGuardChanged = 0;
      progress.notes = sessionGuardNotes;
      const inHome = isHomeFolder(options.cwd);
      const addressed: InstallScope = options.global || options.scope === 'global' ? 'global' : 'project';
      // The Codex record holds no session guard of Claude Code (ADR 0156).
      const guarded = [...recordsToUpdate, ...missing].filter(record => !isCodexStateDir(record.targetDir));
      for (const dir of new Set(guarded.map(record => record.targetDir))) {
        const scope = guarded.find(record => record.targetDir === dir)!.scope;
        if (scope !== addressed && !inHome) {
          const reach = addressed === 'project' ? 'add --global to reach the global scope' : 'run it without --global in a project folder to reach that project';
          sessionGuardNotes.push(`Left as it was: ${path.join(dir, 'agents-universe.json')} (${scope} scope): this command addresses the ${addressed} scope; ${reach}.`);
          continue;
        }
        const choice = inHome && scope === 'global' && options.sessionGuard === 'project' ? 'user' : options.sessionGuard;
        const outcome = await this.installer.applySessionGuardChoice(dir, scope, choice, { followLinks: options.followLinks });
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
    // The files in the way of every record are named at once.
    const inTheWay: InTheWayError[] = [];
    const checked = <T>(work: Promise<T>): Promise<T | undefined> => work.catch((error: unknown) => {
      if (!(error instanceof InTheWayError)) throw error;
      inTheWay.push(error);
      return undefined;
    });
    if (!options.dryRun) {
      for (const record of recordsToUpdate) {
        if (!await fs.pathExists(lockfilePathIn(record.targetDir))) continue;
        await checked(this.installer.install(record.name, {
          scope: record.scope, method: record.method, hosts: [record.host],
          targetDir: record.targetDir, fanout: UpdateEngine.fanoutOf(record, options), dryRun: true,
          force: options.force, keepEdited: !options.force, followLinks: options.followLinks, leaveHosts, ...nativeOptions(record.targetDir),
          ...UpdateEngine.codexGuardOf(record, options),
        }));
      }
      if (inTheWay.length > 0) throw InTheWayError.join(inTheWay);
    }

    if (options.dryRun) {
      const dryProjections: ProjectionInfo[] = [];
      for (const record of recordsToUpdate) {
        const lockfilePath = lockfilePathIn(record.targetDir);
        if (await fs.pathExists(lockfilePath)) {
          // A record that the real run skips loses nothing, so nothing of it is listed.
          const lock: LockfileManifest = await fs.readJson(lockfilePath);
          const skipped = planningSaves() && await this.modifiedByUser(record, lock, options, leaveHosts) !== undefined;
          const dryResult = await checked(withoutPlanning(skipped, () => this.installer.install(record.name, {
            scope: record.scope,
            method: record.method,
            hosts: [record.host],
            targetDir: record.targetDir,
            fanout: UpdateEngine.fanoutOf(record, options),
            dryRun: true,
            force: options.force,
            keepEdited: !options.force,
            followLinks: options.followLinks,
            leaveHosts,
            ...nativeOptions(record.targetDir),
            sessionGuard: options.sessionGuard === true ? 'project' : options.sessionGuard,
            ...UpdateEngine.codexGuardOf(record, options),
          })));
          if (dryResult?.projections) {
            dryProjections.push(...dryResult.projections);
          }
        }
      }
      if (inTheWay.length > 0) throw InTheWayError.join(inTheWay);
      return {
        notInRelease,
        updated: recordsToUpdate,
        skipped: [],
        targetDirs: inventory.targetDirs,
        dryRun: true,
        projections: this.deduplicateProjections(dryProjections),
        left: [...left],
        leftBeside,
        ...nativeReport,
      };
    }


    const updated: InstalledPackageRecord[] = [];
    const skipped: Array<{ record: InstalledPackageRecord; reason: string }> = [...skippedHeld];
    const collectedProjections: ProjectionInfo[] = [];
    const closing = new Set<string>();
    let codexSwitchKept = false;

    // What each install records before anything is written: an update that stops halfway through a switch must not leave a record
    // that claims the native package for files that were never written. The next run repairs the files.
    const methodBefore = new Map<string, boolean | undefined>();
    for (const dir of new Set(recordsToUpdate.map(record => record.targetDir))) {
      const lock: LockfileManifest | null = await fs.readJson(lockfilePathIn(dir)).catch(() => null);
      if (lock) methodBefore.set(dir, lock.nativeLane);
    }
    try {
    for (const record of recordsToUpdate) {
      const lockfilePath = lockfilePathIn(record.targetDir);
      if (!await fs.pathExists(lockfilePath)) {
        continue;
      }

      const lockfile: LockfileManifest = await fs.readJson(lockfilePath);
      if (keepOwnership(lockfile, await missingFromRelease(this.registry, lockfile))) {
        await writeLockfileAt(lockfilePath, lockfile, linksFor(record.targetDir, record.scope, options.followLinks));
      }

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
        fanout: UpdateEngine.fanoutOf(record, options),
        force: true, // force overwrite since we passed collision check above
        keepEdited: !options.force,
        followLinks: options.followLinks,
        leaveHosts,
        ...nativeOptions(record.targetDir),
        ...UpdateEngine.codexGuardOf(record, options),
      });

      if (installResult.projections) {
        collectedProjections.push(...installResult.projections);
      }
      for (const line of installResult.closing ?? []) closing.add(line);
      codexSwitchKept ||= installResult.codexSwitchKept === true;

      // Synchronize bundleVersion in lockfile
      if (await fs.pathExists(lockfilePath)) {
        const updatedLockfile: LockfileManifest = await fs.readJson(lockfilePath);
        updatedLockfile.bundleVersions = updatedLockfile.bundleVersions || {};
        updatedLockfile.bundleVersions[record.name] = record.upstreamVersion;
        // The Codex install wrote the version inside its own run, which a failure takes back (ADR 0156).
        if (!isCodexStateDir(record.targetDir)) await writeLockfileAt(lockfilePath, updatedLockfile, linksFor(record.targetDir, record.scope, options.followLinks));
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
    } catch (error) {
      for (const [dir, before] of methodBefore) {
        const lock: LockfileManifest | null = await fs.readJson(lockfilePathIn(dir)).catch(() => null);
        if (!lock) continue;
        // Away from the native package, native files may already be gone when nothing is recorded yet: claim translated copies.
        // Towards it: what was recorded before.
        const leaving = options.claudeNativeLane === false && before === true;
        if (!leaving && lock.nativeLane === before) continue;
        const claim = leaving ? false : before;
        if (claim === undefined) delete lock.nativeLane;
        else lock.nativeLane = claim;
        const scope = recordsToUpdate.find(record => record.targetDir === dir)!.scope;
        await writeLockfileAt(lockfilePathIn(dir), lock, linksFor(dir, scope, options.followLinks));
      }
      const failed = recordsToUpdate.find(record => !updated.includes(record) && !skipped.some(entry => entry.record === record));
      throw failed && isCodexStateDir(failed.targetDir) ? halfDone(error, 'updated', updated.map(record => record.targetDir)) : error;
    }

    return {
      notInRelease,
      updated,
      skipped,
      targetDirs: inventory.targetDirs,
      dryRun: false,
      projections: this.deduplicateProjections(collectedProjections),
      ...(closing.size > 0 ? { closing: [...closing] } : {}),
      ...(codexSwitchKept ? { codexSwitchKept } : {}),
      left: [...left],
      leftBeside,
      ...nativeReport,
      ...(sessionGuardNotes ? { sessionGuardNotes, sessionGuardChanged: sessionGuardChanged ?? 0 } : {}),
    };

  }
}
