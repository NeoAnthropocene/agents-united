import path from 'node:path';
import os from 'node:os';
import fs from 'fs-extra';
import { RegistryResolver } from './registry.js';
import { AgentHostAdapter } from './adapter.js';
import { KNOWN_HOST_IDS, recordedHostIds, type RecordedInstall } from './hosts.js';
import { adoptOldItems, itemOwner } from './single-items.js';
import { codexStateDir, isCodexStateDir, lockfilePathIn, resolveStateDir } from './state-dir.js';
import { isCodexRecord } from './lockfile-check.js';
import type {
  InventoryOptions,
  PackageInventory,
  InstalledPackageRecord,
  LockfileManifest,
  InstallScope,
  AgentHost,
  VersionDriftStatus,
  ScannedLocationSummary,
} from './types.js';

/**
 * Where `-t <harness>` leads when the harness has no lockfile in a folder of its own: its copies are then recorded by the state folder
 * (`.claude/.agents-universe/` or `.agents/`), as every install for Claude Code is. `others` are the harnesses that record shares.
 */
export async function recordingStateDir(
  scope: InstallScope,
  host: AgentHost,
  opts: { cwd?: string; targetDir?: string } = {},
): Promise<{ dir: string; others: string[]; lock: RecordedInstall } | undefined> {
  if (host === 'agents') return undefined;
  const own = opts.targetDir ?? (scope === 'global'
    ? AgentHostAdapter.resolveHostDir(scope, host)
    : path.resolve(opts.cwd ?? process.cwd(), AgentHostAdapter.resolveHostDir(scope, host)));
  const dir = resolveStateDir(scope, opts.targetDir, { cwd: opts.cwd });
  if (path.resolve(own) !== path.resolve(dir) && await fs.pathExists(lockfilePathIn(own))) return undefined;
  const lock: RecordedInstall | null = await fs.readJson(lockfilePathIn(dir)).catch(() => null);
  if (!lock) return undefined;
  const recorded = recordedHostIds(lock);
  return recorded.includes(host) ? { dir, others: recorded.filter(id => id !== host), lock } : undefined;
}

/** One spelling per folder: links are followed, and on Windows the letter case says nothing. */
function sameFolder(dir: string): string {
  const real = fs.existsSync(dir) ? fs.realpathSync(dir) : path.resolve(dir);
  return process.platform === 'win32' ? real.toLowerCase() : real;
}

/** In the home folder the project and the global install are one install. */
export function isHomeFolder(cwd: string = process.cwd()): boolean {
  return sameFolder(cwd) === sameFolder(os.homedir());
}

/**
 * `update` without -g also reaches an install in the home folder: the sentence that says so, beside a printed command that would reach a
 * Claude Code install there; else nothing.
 */
export async function homeReachSentence(scope: InstallScope | undefined, cwd: string = process.cwd()): Promise<string> {
  if (scope === 'global' || isHomeFolder(cwd)) return '';
  const lock: RecordedInstall | null = await fs.readJson(lockfilePathIn(resolveStateDir('global'))).catch(() => null);
  return lock && recordedHostIds(lock).includes('claude') ? '\nWithout -g this command also reaches the install in your home folder.' : '';
}

export class InventoryScanner {
  private registry: RegistryResolver;

  constructor(registry?: RegistryResolver) {
    this.registry = registry || new RegistryResolver();
  }

  public static formatDisplayLocation(scope: InstallScope, host: AgentHost, targetDir: string, fanout?: string[]): string {
    const home = os.homedir();
    const cwd = process.cwd();

    let prettyPath = targetDir;
    if (targetDir.startsWith(cwd)) {
      const rel = path.relative(cwd, targetDir);
      prettyPath = rel ? `./${rel.replace(/\\/g, '/')}` : '.';
    } else if (targetDir.startsWith(home)) {
      const rel = path.relative(home, targetDir);
      prettyPath = `~/${rel.replace(/\\/g, '/')}`;
    }

    const fanoutSuffix = fanout && fanout.length > 0 ? ` + ${fanout.join(', ')}` : '';
    return `[${scope}: ${prettyPath}${fanoutSuffix}]`;
  }

  private parseHosts(options: InventoryOptions): AgentHost[] {
    if (options.hosts && options.hosts.length > 0) return options.hosts;
    if (options.target) {
      const raw = Array.isArray(options.target) ? options.target.join(',') : options.target;
      const parsed = raw.split(',').map(s => s.trim().toLowerCase()) as AgentHost[];
      const valid = parsed.filter(h => KNOWN_HOST_IDS.includes(h));
      if (valid.length > 0) return valid as AgentHost[];
    }
    return [...KNOWN_HOST_IDS] as AgentHost[];
  }

  public async scan(options: InventoryOptions = {}): Promise<PackageInventory> {
    const cwd = options.cwd || process.cwd();
    const hosts = this.parseHosts(options);

    const scopes: InstallScope[] = [];
    if (options.global || options.scope === 'global') {
      scopes.push('global');
    } else if (options.scope === 'project') {
      scopes.push('project');
    } else {
      scopes.push('project', 'global');
    }

    const candidateDirs: Array<{ dir: string; scope: InstallScope; host: AgentHost }> = [];

    if (options.targetDir) {
      candidateDirs.push({
        dir: path.resolve(options.targetDir),
        scope: options.scope || 'project',
        host: isCodexStateDir(options.targetDir) ? 'codex' : hosts[0] || 'agents',
      });
    } else {
      for (const scope of scopes) {
        for (const asked of hosts) {
          const host: AgentHost = options.target && await recordingStateDir(scope, asked, { cwd }) ? 'agents' : asked;
          // Plan 023 B (ADR 0022) — the `agents` host's directory is the discovered state dir (the
          // `.agents/` store or the store-less `.claude/.agents-universe/` sidecar), so a sidecar
          // install is listed under host `agents` and `update` re-installs into it.
          const dir = host === 'agents'
            ? resolveStateDir(scope, undefined, { cwd })
            : AgentHostAdapter.resolveHostDir(scope, host);
          if (!candidateDirs.some(item => item.dir === dir && item.scope === scope)) candidateDirs.push({ dir, scope, host });
        }
        // ADR 0156: the native Codex package records in a folder of its own, for a project only.
        if (scope === 'project' && hosts.includes('codex') && !isHomeFolder(cwd)) candidateDirs.push({ dir: codexStateDir(cwd), scope, host: 'codex' });
      }
    }

    // In the home folder both scopes are the same folder: an install there is listed once, with the scope that it records.
    const twice = new Map<string, InstallScope>();
    for (const dir of new Set(candidateDirs.map(item => item.dir))) {
      const both = candidateDirs.filter(item => sameFolder(item.dir) === sameFolder(dir));
      if (new Set(both.map(item => item.scope)).size < 2) continue;
      const recorded = await fs.readJson(lockfilePathIn(dir)).catch(() => null) as LockfileManifest | null;
      twice.set(sameFolder(dir), recorded?.scope === 'project' ? 'project' : 'global');
    }
    const counts = (dir: string, scope: InstallScope): boolean => (twice.get(sameFolder(dir)) ?? scope) === scope;

    const allRecords: InstalledPackageRecord[] = [];
    const bundleRecords: InstalledPackageRecord[] = [];
    const standaloneRecords: InstalledPackageRecord[] = [];
    const scannedTargetDirs: Set<string> = new Set();
    const scannedLocationsMap = new Map<string, ScannedLocationSummary>();

    const home = os.homedir();
    for (const scope of scopes) {
      const canonicalDir = resolveStateDir(scope, options.targetDir, { cwd });
      if (!counts(canonicalDir, scope)) continue;
      let displayLoc = canonicalDir;
      if (canonicalDir.startsWith(cwd)) {
        const rel = path.relative(cwd, canonicalDir);
        displayLoc = rel ? `./${rel.replace(/\\/g, '/')}` : '.';
      } else if (canonicalDir.startsWith(home)) {
        const rel = path.relative(home, canonicalDir);
        displayLoc = `~/${rel.replace(/\\/g, '/')}`;
      }
      scannedLocationsMap.set(`${scope}:${canonicalDir}`, {
        scope,
        targetDir: canonicalDir,
        displayLocation: displayLoc,
        packageCount: 0,
        fanout: [],
      });
    }

    for (const item of candidateDirs.filter(entry => counts(entry.dir, entry.scope))) {
      const lockfilePath = lockfilePathIn(item.dir);
      if (!await fs.pathExists(lockfilePath)) {
        continue;
      }

      // A Codex record that cannot be used is passed over, so its folder is not named among the ones that were treated.
      if (isCodexStateDir(item.dir) && !isCodexRecord(await fs.readJson(lockfilePath).catch(() => null))) continue;
      scannedTargetDirs.add(item.dir);
      let lockfile: LockfileManifest;
      try {
        lockfile = await fs.readJson(lockfilePath);
      } catch {
        continue;
      }

      adoptOldItems(lockfile);
      const lockfileFanout = lockfile.fanout || [];
      const displayLocation = InventoryScanner.formatDisplayLocation(item.scope, item.host, item.dir, lockfileFanout);

      const locKey = `${item.scope}:${item.dir}`;
      const locSummary = scannedLocationsMap.get(locKey) || {
        scope: item.scope,
        targetDir: item.dir,
        displayLocation: InventoryScanner.formatDisplayLocation(item.scope, item.host, item.dir),
        packageCount: 0,
        fanout: [],
      };
      for (const f of lockfileFanout) {
        if (!locSummary.fanout.includes(f)) {
          locSummary.fanout.push(f);
        }
      }
      scannedLocationsMap.set(locKey, locSummary);

      // Track all skills/agents/workflows mapped to installed bundles
      const bundleOwnedSkills = new Set<string>();
      const bundleOwnedAgents = new Set<string>();
      const bundleOwnedWorkflows = new Set<string>();

      // A row of one install in an id: scope and folder. The project folder itself also counts for codex, beside `.codex/`.
      const place = `${item.scope}:${item.host === 'codex' && !isCodexStateDir(item.dir) ? 'codex-root' : item.host}`;

      // 1. Process Installed Bundles
      const installedBundleNames = lockfile.installed?.bundles || [];
      // A Bundle that this release no longer has cannot say what it brought, so nothing without an owner is taken for a single item.
      let unknownBundle = false;
      for (const bundleName of installedBundleNames) {
        const bundleDef = await this.registry.getBundle(bundleName).catch(() => null);
        const resolvedBundle = await this.registry.resolve(bundleName).catch(() => null);
        unknownBundle ||= !resolvedBundle;
        const installedVersion = lockfile.bundleVersions?.[bundleName] || '1.0.0';
        const upstreamVersion = bundleDef?.version || '1.0.0';

        let driftStatus: VersionDriftStatus = 'up-to-date';
        if (installedVersion !== upstreamVersion) {
          driftStatus = 'outdated';
        }

        // Count associated files
        let fileCount = 0;
        if (lockfile.files) {
          fileCount = isCodexStateDir(item.dir)
            ? Object.values(lockfile.projections ?? {}).filter(f => f.owners.includes(bundleName)).length
            : Object.values(lockfile.files).filter(f => f?.bundle === bundleName).length;
        }

        if (resolvedBundle) {
          resolvedBundle.skills?.forEach(s => bundleOwnedSkills.add(s));
          resolvedBundle.agents?.forEach(a => {
            bundleOwnedAgents.add(a);
            bundleOwnedAgents.add(a.replace(/\.md$/, ''));
          });
          resolvedBundle.workflows?.forEach(w => {
            bundleOwnedWorkflows.add(w);
            bundleOwnedWorkflows.add(w.replace(/\.md$/, ''));
          });
        }
        if (bundleDef) {
          if (bundleDef.orchestrator) {
            bundleOwnedAgents.add(bundleDef.orchestrator);
            bundleOwnedAgents.add(bundleDef.orchestrator.replace(/\.md$/, ''));
          }
          bundleDef.skills?.forEach(s => bundleOwnedSkills.add(s));
          bundleDef.agents?.forEach(a => {
            bundleOwnedAgents.add(a);
            bundleOwnedAgents.add(a.replace(/\.md$/, ''));
          });
          bundleDef.workflows?.forEach(w => {
            bundleOwnedWorkflows.add(w);
            bundleOwnedWorkflows.add(w.replace(/\.md$/, ''));
          });
        }

        locSummary.packageCount++;

        const record: InstalledPackageRecord = {
          id: `${bundleName}@${place}`,
          name: bundleName,
          type: 'bundle',
          scope: item.scope,
          host: item.host,
          targetDir: item.dir,
          displayLocation,
          installedVersion,
          upstreamVersion,
          driftStatus,
          method: lockfile.method || 'symlink',
          fileCount,
          title: bundleDef?.name || bundleName,
          description: bundleDef?.description,
          fanout: lockfileFanout,
          projections: lockfileFanout,
        };

        allRecords.push(record);
        bundleRecords.push(record);
      }

      // 2. Process single items (ADR 0145): their own records, also when a Bundle brings the same files.
      const items = lockfile.installed?.items ?? [];
      for (const name of items) {
        const type = (await this.registry.resolve(name).catch(() => null))?.agents.length ? 'agent' : 'skill';
        locSummary.packageCount++;
        const record: InstalledPackageRecord = {
          id: `${type}:${name}@${place}`,
          name,
          type,
          scope: item.scope,
          host: item.host,
          targetDir: item.dir,
          displayLocation,
          installedVersion: '1.0.0',
          upstreamVersion: '1.0.0',
          driftStatus: 'up-to-date',
          method: lockfile.method || 'symlink',
          fileCount: Object.values(lockfile.files ?? {}).filter(file => file.owners?.includes(itemOwner(name))).length,
          title: name,
          description: `Standalone ${type} (${name})`,
          fanout: lockfileFanout,
          projections: lockfileFanout,
        };
        allRecords.push(record);
        standaloneRecords.push(record);
      }

      // 3. What a lockfile lists without an owner to go by: Skills. The Codex package holds nothing but its Bundle.
      const listsBundleOnly = unknownBundle || isCodexStateDir(item.dir);
      const installedSkills = listsBundleOnly ? [] : lockfile.installed?.skills || [];
      for (const skillName of installedSkills) {
        if (bundleOwnedSkills.has(skillName) || items.includes(skillName)) continue;

        locSummary.packageCount++;

        const record: InstalledPackageRecord = {
          id: `skill:${skillName}@${place}`,
          name: skillName,
          type: 'skill',
          scope: item.scope,
          host: item.host,
          targetDir: item.dir,
          displayLocation,
          installedVersion: '1.0.0',
          upstreamVersion: '1.0.0',
          driftStatus: 'up-to-date',
          method: lockfile.method || 'symlink',
          fileCount: 1,
          title: skillName,
          description: `Standalone skill (${skillName})`,
          fanout: lockfileFanout,
          projections: lockfileFanout,
        };

        allRecords.push(record);
        standaloneRecords.push(record);
      }

      // ... and agents
      const installedAgents = listsBundleOnly ? [] : lockfile.installed?.agents || [];
      for (const agentFile of installedAgents) {
        if (bundleOwnedAgents.has(agentFile)) continue;
        const agentName = agentFile.replace(/\.md$/, '');
        if (items.includes(agentName)) continue;

        locSummary.packageCount++;

        const record: InstalledPackageRecord = {
          id: `agent:${agentName}@${place}`,
          name: agentName,
          type: 'agent',
          scope: item.scope,
          host: item.host,
          targetDir: item.dir,
          displayLocation,
          installedVersion: '1.0.0',
          upstreamVersion: '1.0.0',
          driftStatus: 'up-to-date',
          method: lockfile.method || 'symlink',
          fileCount: 1,
          title: agentName,
          description: `Standalone agent (${agentFile})`,
          fanout: lockfileFanout,
          projections: lockfileFanout,
        };

        allRecords.push(record);
        standaloneRecords.push(record);
      }
    }

    return {
      records: allRecords,
      bundles: bundleRecords,
      standaloneItems: standaloneRecords,
      targetDirs: Array.from(scannedTargetDirs),
      scannedScopes: scopes,
      scannedLocations: Array.from(scannedLocationsMap.values()),
    };
  }
}

