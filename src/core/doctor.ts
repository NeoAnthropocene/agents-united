import os from 'node:os';
import { fileHasHash, hasHash } from './backup.js';
import path from 'node:path';
import fs from 'fs-extra';
import crypto from 'node:crypto';
import YAML from 'yaml';
import { AgentHostAdapter } from './adapter.js';
import { HostProjector } from './projector.js';
import { FORMER_LOCKFILE, FORMER_NAME, carriesManagedMarker } from './former-name.js';
import { ClaudeCapabilityProbe, claudeBelowFloorMessage } from './claude-capabilities.js';
import { ClaudeLauncher } from './claude-launcher.js';
import { CLAUDE_SHIM_HOST, cmdShimRefusalFor } from './cmd-shim.js';
import { AntigravityProjector } from './antigravity-projector.js';
import { RegistryResolver, loadTranslationLedger } from './registry.js';
import { planClaude, planClaudeFor } from './claude-plan.js';
import { adoptOldItems, itemOf, itemOwner, ownerName } from './single-items.js';
import { inRelease, missingFromRelease, notInReleaseMessage } from './release.js';
import { HOST_REGISTRY, isKnownHost, recordedHostIds, retiredMessage } from './hosts.js';
import { claudeService } from './claude-mcp-routes.js';
import { McpLocationRegistry } from './mcp-locations.js';
import { forHomeInstall, mcpAddAdvice, mcpAddCommand } from './mcp-add-commands.js';
import { heldFiles } from './held-files.js';
import { ANTIGRAVITY_GUARD_SCRIPT, ANTIGRAVITY_HOOKS_FILE, ANTIGRAVITY_HOOK_NAME, inspectAntigravityHook, loadGuardHookEntry } from './antigravity-hooks.js';
import { inspectAntigravityMcp, loadMcpCatalog } from './antigravity-mcp.js';
import { installedServerNames } from './mcp-declarations.js';
import { installedWorkflows } from './bundle-workflows.js';
import { optionalMcpNames } from './prerequisites.js';
import { inspectAntigravityNativeAgent, inspectNativeAgent, nativeGuardProblem, toolSearchProblem } from './native-guard.js';
import { GUARD_ON_FAILURE_MIN_VERSION, NATIVE_GUARD_FILES, type NativeGuardKind } from './guard.js';
import { installedClaudeWorkflows, userSettingsFile, workflowsDisabledBy } from './native-workflows.js';
import { assetOwners } from './types.js';
import { type InspectStatus, inspectSessionGuard, inspectSessionGuardScript, sessionGuardEntriesKind, sessionGuardNamesScript, sessionGuardCommands as sessionGuardCommandsFor, sessionGuardManualRoute, sessionGuardReach, sessionGuardRestoreCommand, sessionGuardScriptPath, sessionGuardSnippet, variantOfRecordedFile } from './session-guard.js';
import { inspectSessionTeamGuard, installedLeadTeams } from './session-team-guard.js';
import { isSidecarDir, lockfilePathIn, resolveStateDir, stateDirFor, unusedFormerLockfile, workspaceRootOf } from './state-dir.js';
import { assertLockfileUsable } from './lockfile-check.js';
import { codexHealth, type CodexHealth } from './codex-doctor.js';
import { CODEX_BUNDLE, CODEX_LEAD } from './codex-projector.js';
import { linkedSkillAdvice, listLinkedSkills } from './skill-links.js';
import type {
  BundleDefinition,
  ClaudeCapabilityReport,
  AgentHost,
  InstallScope,
  LockfileManifest,
  TranslationLedgerEntry,
} from './types.js';

/**
 * The teammate-guard warning of a native Agent Team (ADR 0036): what protects its shell and file writes, said by the state of the entries.
 * `script-modified` alone is not enough to say what is true: with no entry of ours the guard is not installed (and a file that is not ours
 * keeps a command from writing it); with earlier inline entries those keep guarding and only the renewal is blocked; with wired entries the
 * guard is installed but the script that runs may allow anything.
 */
export function teammateGuardClause(input: {
  team: string;
  firstTeam?: string;
  sessionGuard?: HealthReport['sessionGuard'];
  entryState?: InspectStatus;
  /** What the entries are, when they are earlier forms: `inline` entries carry their own script and keep guarding; `file` entries run the file. */
  entriesKind?: 'none' | 'inline' | 'edited-inline' | 'file' | 'unreadable';
  scriptLabel: string;
  /** ` -g` for a global install, so that the commands reach it. */
  flag?: string;
}): string {
  const g = input.flag ?? '';
  const first = input.firstTeam ?? input.team;
  const head = `Native Agent Team ${input.team}: a teammate is not guarded by a role's own frontmatter hook (observed on Claude Code 2.1.288), so the team's shell and file writes are guarded only by the settings-level guard, which is `;
  const guard = input.sessionGuard;
  const noEntries = input.entryState === 'missing' || input.entryState === 'absent';
  if (guard === 'script-modified' && noEntries) {
    return `${head}not installed, and a script file that is not ours sits at ${input.scriptLabel}, so agents update will not write it. Delete or restore that file, then run: agents update ${first} --session-guard${g}.`;
  }
  if (guard === 'script-modified' && input.entryState === 'outdated') {
    // Inline entries carry their own script and keep guarding; entries of the file form run the file that is not ours.
    return input.entriesKind === 'inline'
      ? `${head}installed in an earlier form that keeps guarding, but its renewal is blocked by a script file that is not ours at ${input.scriptLabel}. Delete or restore that file, then run: agents update${g}.`
      : `${head}installed in an earlier form whose entries run the script file at ${input.scriptLabel}, which is not ours, so what it allows is not known. Delete or restore that file, then run: agents update${g}.`;
  }
  if (guard === undefined || guard === 'off' || guard === 'missing') {
    return `${head}not installed. Run: agents update ${first} --session-guard${g} to add it.`;
  }
  const reasons: Record<string, string> = {
    'script-modified': 'its script file was edited by hand, so what it allows is not known',
    'script-missing': 'its script file is missing, so guarded calls are blocked',
    outdated: 'its entries are an earlier form',
    modified: 'its entries were edited by hand',
    'skipped-invalid': 'its settings file is not valid JSON, so nothing is wired',
  };
  return `${head}installed but not in effect (${reasons[guard] ?? 'see the session guard warning'}). See the session guard warning above for what to do.`;
}

export interface HealthReport {
  valid: boolean;
  targetDir: string;
  isInitialized: boolean;
  issues: string[];
  warnings: string[];
  agentsCount: number;
  skillsCount: number;
  workflowsCount: number;
  claudeCapability?: ClaudeCapabilityReport;
  /** Plan 023 A — plain-session guard state; absent when no decision was ever recorded. */
  sessionGuard?: 'wired' | 'missing' | 'modified' | 'outdated' | 'skipped-invalid' | 'off' | 'script-missing' | 'script-outdated' | 'script-modified';
  /** The two commands that repair the install and remove the session guard; present wherever a session guard is recorded (not when it is off). */
  sessionGuardCommands?: { repair: string; remove: string; folder?: string; manual?: string; restore?: string };
  /** Plan 024 S4 — command-permission preset state; absent when no decision was ever recorded. */
  permissionPreset?: 'wired' | 'missing' | 'skipped-invalid' | 'off';
  /**
   * Plan 026 Objective 3 — the Declared-Delta Registry entries (`registry/
   * translation-ledger.json`) for `host` that are `degraded` or `unsupported`: what does
   * not carry over to this host, in the user's own vocabulary. Present only when `host`
   * was recognized (a known Declared-Delta Registry host); absent for an unknown/omitted
   * host so the CLI never guesses.
   */
  declaredDeltas?: TranslationLedgerEntry[];
  /** What is installed here; collected only for the screen (`DoctorOptions.screen`). */
  overview?: InstallOverview;
  /** The issues and warnings again, with what the screen needs to group them and to name the repair; only for the screen. */
  findings?: DoctorFinding[];
}

export type FindingKind = 'missing' | 'stale' | 'edited' | 'changed' | 'outdated' | 'mcp' | 'retired' | 'unwritten';

export interface DoctorFinding {
  severity: 'issue' | 'warning';
  message: string;
  /** Findings of one kind with one repair are shown as one entry. */
  kind?: FindingKind;
  /** The file or server the finding is about. */
  item?: string;
  /** The command that repairs it; several lines for several commands. */
  fix?: string;
  note?: string;
  /** The files that a `--force` repair writes over. */
  writes?: string[];
}

export interface InstallOverview {
  root: string;
  scope: InstallScope;
  installed: boolean;
  /** The harness ids the install records (`recordedHostIds`). */
  hosts: string[];
  folders: string[];
  mainLibrary: boolean;
  /** `starts: false`: the role that `agents start` opens in Claude Code is not there. */
  bundles: { name: string; lead?: string; newer?: string; starts?: false; workflows?: string[] }[];
  method?: string;
  nativeLane?: boolean;
  files?: { total: number; ok: number; compared: boolean };
  /** Agent definition files read and checked in the state folder. */
  definitions: number;
  mcp: { host: string; declared: number; missing: number }[];
  roleGuards?: { roles: number; problems: number };
  /** The harness ids that were audited. */
  audited: string[];
  /** Bundles of an install in the home folder, beside the one of this folder. */
  homeBundles?: string[];
  /** Whether that install is for Claude Code, so that a command without -g reaches it. */
  homeClaude?: boolean;
  /** ADR 0156: the native Codex package is installed here, or is what is left of one whose record is gone. */
  codex?: 'installed' | 'lost';
  /** What there is to say about the Codex guards and is no damage. */
  codexGuard?: string[];
}

export interface DoctorOptions {
  /** The `agents doctor` screen: audit every harness the install records, and collect the overview. */
  screen?: boolean;
}

/** `agents` and `gemini` are the Antigravity harness to the audit. */
const auditId = (host: string): string => (host === 'agents' || host === 'gemini' ? 'antigravity' : host);


/** Hosts the Declared-Delta Registry (Plan 026) carries entries for. */
/**
 * What a missing guard script means, per kind. The two guards carry onFailure "block" (Claude Code 2.1.295 or later); the mode-line gate does not,
 * so its missing script blocks nothing. The read-only matcher (READ_ONLY_GUARD_MATCHER) covers shells, file writers, the delegation tools and every connected-server tool.
 */
const MISSING_SCRIPT_EFFECT: Record<NativeGuardKind, string> = {
  destructive: `The guard blocks when its hook cannot run (onFailure "block", Claude Code ${GUARD_ON_FAILURE_MIN_VERSION} or later), so the shell and file-write tools it guards are blocked until the file is restored; below ${GUARD_ON_FAILURE_MIN_VERSION} the behaviour with this field is unverified (without it, a hook that cannot start lets the call through).`,
  'read-only': `The guard blocks when its hook cannot run (onFailure "block", Claude Code ${GUARD_ON_FAILURE_MIN_VERSION} or later), so every tool call its matcher covers (shells, file writers, the delegation tools Agent, Workflow, CronCreate, EnterWorktree, Artifact and SendUserFile, and every connected-server mcp__ tool) is blocked until the file is restored; below ${GUARD_ON_FAILURE_MIN_VERSION} the behaviour with this field is unverified (without it, a hook that cannot start lets the call through).`,
  'mode-line': "The gate does not run, so the lead's first-message check is not enforced; nothing is blocked.",
  team: `The team guard blocks when its hook cannot run (onFailure "block", Claude Code ${GUARD_ON_FAILURE_MIN_VERSION} or later), so the lead cannot start any agent or workflow until the file is restored; below ${GUARD_ON_FAILURE_MIN_VERSION} the behaviour with this field is unverified (without it, the team limit would not hold).`,
};

const DECLARED_DELTA_HOSTS = new Set(['claude', 'antigravity']);

/** The hosts that own a content-derived compound lane: Claude (ADR 0018) and Antigravity. */
type CompoundLaneHost = 'claude' | 'antigravity';

/**
 * Plan 029 A3 — the hosts whose MCP configuration surface `agents doctor --host <h>` audits.
 * `agents` is deliberately absent: the canonical store configures no MCP servers itself.
 */
const MCP_AUDIT_HOSTS: ReadonlySet<string> = new Set(['claude', 'antigravity']);

/**
 * Plan 029 A3 — the McpLocationRegistry host key each audited host's config is discovered under.
 * Antigravity reads the Gemini config surface (`~/.gemini/config/mcp_config.json`, ADR 0009), which
 * the registry files under the `gemini` host key.
 */
const MCP_LOCATION_HOST: Record<string, string> = {
  claude: 'claude',
  antigravity: 'gemini',
};

/** A projection that now serves the same canonical at a different path. */
interface SupersedingProjection {
  relPath: string;
  host: string;
  owners: string[];
}

export class DoctorEngine {
  private static async isManagedProjection(absPath: string, isAgentsMd: boolean, recordedHash?: string): Promise<boolean> {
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

  private static isCompoundLaneHost(host: string | undefined): host is CompoundLaneHost {
    return host === 'claude' || host === 'antigravity';
  }

  /**
   * The host a recorded projection path belongs to: the host of its `projections` record, else (a path only `projectedTo` knows, as the
   * Claude lane and older lockfiles record it) the one its own folder names. A path in any other folder has no host to ask: `undefined`.
   */
  private static hostOfProjectionPath(manifest: LockfileManifest, projPath: string): string | undefined {
    const recorded = manifest.projections?.[projPath]?.host;
    if (recorded) return recorded;
    const posix = projPath.replace(/\\/g, '/');
    if (posix.startsWith('.claude/')) return 'claude';
    if (posix.startsWith('.cline/')) return 'cline';
    return undefined;
  }

  /**
   * Plan 015 §5.9 item 3 / ADR 0018 decision 2 — find the projection that now serves
   * `canonical` at a *different* path and actually exists on disk. A hit turns an absent
   * recorded path into self-healing staleness (`Stale projection … (superseded by …)`)
   * instead of a user-deletion report.
   *
   * Covers the renames that keep the canonical key: the ADR 0016 workflow slug rename
   * (`…/workflows/implement-feature-or-fix.md` → `…/workflow-implement.md`) and the
   * ADR 0018 prefix strip (`.claude/agents/subagent-<role>.md` → `.claude/agents/<role>.md`).
   * The lookup is by the exact canonical key, so a rename that also changed the key (the
   * `generative_ui` → `generative-ui` skill: `skills/generative_ui/SKILL.md` became
   * `skills/generative-ui/SKILL.md`) has no survivor under the old key here: a deleted legacy copy
   * is reported as missing, and `agents update` owns that rename
   * (UpdateEngine.migrateLegacyGenerativeUiProjections).
   *
   * Two CURRENT projections of one canonical are not a rename (ADR 0082: the attribution rule is
   * projected under each bound factory Skill). A missing path that the current renderer still
   * produces is therefore a deleted copy, whatever its folder. The renderer asked is the MISSING
   * path's own (`missingHost`), never the survivor's: `currentPaths(host)` gives the paths the
   * installed bundles render for that host now, or `null` when they cannot be rendered (unknown
   * host, no owner, registry unavailable, a renderer that throws). Nothing is guessed then: the path
   * is not classified as superseded and is reported as missing.
   */
  private static async findSupersedingProjection(
    projPath: string,
    canonical: string | undefined,
    missingHost: string | undefined,
    manifest: LockfileManifest,
    workspaceRoot: string,
    currentPaths: (host: string) => Promise<ReadonlySet<string> | null>
  ): Promise<SupersedingProjection | null> {
    if (!canonical || !missingHost) return null;
    for (const [projRelPath, proj] of Object.entries(manifest.projections ?? {})) {
      if (projRelPath === projPath || proj.host === 'cline') continue;
      if (proj.canonical !== canonical) continue;
      if (!await fs.pathExists(path.join(workspaceRoot, projRelPath))) continue;
      const rendered = await currentPaths(missingHost);
      if (!rendered || rendered.has(projPath)) return null;
      return { relPath: projRelPath, host: proj.host, owners: proj.owners ?? [] };
    }
    return null;
  }

  /**
   * The projection paths the installed bundles render now for `host`, or `null` when they cannot be rendered (unknown host, registry
   * unavailable) or when the render of any one owner failed this run: the paths of that owner are unknown, so a path of this host that is
   * not listed cannot be called renamed (the caller then reports it Missing).
   */
  private static async currentProjectionPaths(
    manifest: LockfileManifest,
    host: string
  ): Promise<ReadonlySet<string> | null> {
    if (!DoctorEngine.isCompoundLaneHost(host)) return null;
    const owners = new Set<string>();
    for (const proj of Object.values(manifest.projections ?? {})) {
      if (proj.host === host) for (const owner of proj.owners) owners.add(owner);
    }
    const failedOwners: string[] = [];
    const rendered = await DoctorEngine.renderProjectionVariants(
      owners,
      host,
      host === 'claude' ? manifest.nativeLane === true : manifest.nativeLanes?.[host] === true,
      manifest.scope ?? 'project',
      failedOwners
    );
    return rendered && failedOwners.length === 0 ? new Set(rendered.keys()) : null;
  }

  /**
   * ADR 0017 — re-render the compound projections owned by the installed bundles so
   * doctor can compare what is on disk with what the current renderer produces.
   *
   * Returns projection path -> acceptable content variants **for `host` only**, or `null`
   * when the registry is unavailable (the freshness check is then skipped rather than
   * guessed).
   *
   * ADR 0018 decision 11 — the renderer is dispatched by the *recorded projection's* host.
   * Claude entries are diffed against `ClaudeProjector` output and Antigravity entries
   * against `AntigravityProjector` output; nothing else is comparable.
   *
   * Several owners of one path may render it differently. Matching *any* of them means the projection is fresh, which keeps
   * the check false-positive free.
   *
   * The Claude render is given the scope the install recorded, because it changes what is written: global roles name their guard
   * scripts under the home folder. The Antigravity render does not need it.
   *
   * `failedOwners`, when given, receives each owner whose render threw: the returned map then lacks that owner's paths.
   */
  private static async renderProjectionVariants(
    owners: Set<string>,
    host: CompoundLaneHost,
    nativeLane = false,
    scope: InstallScope = 'project',
    failedOwners?: string[]
  ): Promise<Map<string, string[]> | null> {
    if (owners.size === 0) return null;

    let resolver: RegistryResolver;
    try {
      resolver = new RegistryResolver();
      await resolver.loadBundles();
    } catch {
      return null;
    }

    const registryDir = resolver.getRegistryDir();
    const variants = new Map<string, string[]>();

    for (const owner of owners) {
      try {
        const resolved = await resolver.resolve(itemOf(owner) ?? owner).catch(() => undefined);
        if (!resolved) continue; // a retired bundle
        const { artifacts } = host === 'antigravity'
          ? await AntigravityProjector.plan(resolved, registryDir)
          : await planClaude(resolver, resolved, { scope, registryDir, nativeLane });
        for (const artifact of artifacts) {
          // A path without rendered content (a support file copied from its source) is still a path the renderer produces: it
          // keeps an empty list, which the freshness check treats as nothing to compare.
          const list = variants.get(artifact.relPath) ?? [];
          if (artifact.content !== undefined && !list.includes(artifact.content)) list.push(artifact.content);
          variants.set(artifact.relPath, list);
        }
      } catch {
        failedOwners?.push(owner); // degrade gracefully — never emit a speculative warning; the caller learns this owner did not render
        continue;
      }
    }

    return variants;
  }

  /**
   * Plan 035 N1 — the servers the installed bundles list as optional extras and no installed bundle requires, by lower-case name. A bundle the registry no
   * longer knows (a retired one, a `domain:*` pseudo-entry) adds nothing, so the doctor keeps warning for what it cannot place.
   */
  private static async optionalMcpExtras(installedBundles: readonly string[]): Promise<Set<string>> {
    const resolver = new RegistryResolver();
    const definitions: BundleDefinition[] = [];
    for (const name of installedBundles) {
      try {
        const definition = await resolver.getBundle(name);
        if (definition) definitions.push(definition);
      } catch {
        continue; // never emit a speculative change of the warnings
      }
    }
    return optionalMcpNames(definitions);
  }

  /**
   * Plan 029 A3 — warn for every server an installed role declares that this host has NOT
   * configured, printing that host's own add command. STRICTLY READ-ONLY: doctor reads the MCP
   * location registry, never installs a server and never writes a config file (the printed command
   * belongs to the user, and is never executed here).
   */
  private static async auditMcpServers(
    host: string,
    workspaceRoot: string,
    /** Names only (`mcpServers:` of the installed agents): a credential or an `env` block never reaches this list (Risk R4). */
    installed: readonly string[],
    warnings: string[],
    optionalExtras: ReadonlySet<string> = new Set(),
    globalInstall = false,
    meta: Map<string, Partial<DoctorFinding>> = new Map()
  ): Promise<{ declared: number; missing: number }> {
    // Plan 035 N1 — an optional extra of an installed bundle (the digital-agency lists markitdown and stitch) is not a missing server.
    const declared = installed.filter(server => !optionalExtras.has(server.toLowerCase()));
    if (declared.length === 0) return { declared: 0, missing: 0 };

    // On Claude Code one service goes by more than one name, as `agents connect` knows them.
    const nameOf = (server: string): string => (host === 'claude' ? claudeService(server)?.id : undefined) ?? server.toLowerCase();
    const discovered = await McpLocationRegistry.discoverForHosts(
      [MCP_LOCATION_HOST[host]],
      workspaceRoot
    );
    const configured = new Set<string>();
    for (const location of discovered) {
      for (const server of Object.keys(location.servers ?? {})) configured.add(nameOf(server));
    }

    const unconfigured = declared.filter(server => !configured.has(nameOf(server)));
    for (const server of unconfigured) {
      // A home install is not one project: the servers belong to the user scope there.
      const command = mcpAddCommand(host, server, workspaceRoot);
      const advice = globalInstall ? forHomeInstall(command) : command;
      const message =
        `MCP server "${server}" is declared by the installed roles but not configured for ` +
        `--host ${host}. ${advice}`;
      const parts = mcpAddAdvice(host, server, workspaceRoot);
      const fix = globalInstall && parts.command ? forHomeInstall(parts.command) : parts.command;
      const note = [parts.condition, parts.note].filter(Boolean).join(' ');
      meta.set(message, { kind: 'mcp', item: server, ...(fix ? { fix } : {}), ...(note ? { note } : {}) });
      warnings.push(message);
    }
    return { declared: declared.length, missing: unconfigured.length };
  }

  /** The count of the doctor's MCP row, for the screen after an install. `stateDir` holds the lockfile. */
  public static async mcpSetup(stateDir: string, host: string): Promise<{ declared: number; missing: number }> {
    const none = { declared: 0, missing: 0 };
    if (!MCP_AUDIT_HOSTS.has(host)) return none;
    const subPaths = AgentHostAdapter.getSubPaths(stateDir);
    const manifest = await fs.readJson(subPaths.lockfile).catch(() => undefined) as LockfileManifest | undefined;
    if (!manifest) return none;
    const optionalExtras = await DoctorEngine.optionalMcpExtras(manifest.installed?.bundles ?? []);
    const declared = await installedServerNames(stateDir, manifest.installed?.agents ?? [], new RegistryResolver().getRegistryDir());
    return DoctorEngine.auditMcpServers(host, workspaceRootOf(stateDir), declared, [], optionalExtras);
  }

  public static async runDoctor(targetDir?: string, host?: string, options: DoctorOptions = {}): Promise<HealthReport> {
    const screen = options.screen === true;
    const meta = new Map<string, Partial<DoctorFinding>>();
    const tag = (message: string, finding: Partial<DoctorFinding>): string => {
      meta.set(message, finding);
      return message;
    };
    let recorded: string[] = [];
    // ` -g` once the install turns out to be a global one, so that every printed command reaches it.
    let g = '';
    const mcp: InstallOverview['mcp'] = [];
    let roleGuards: InstallOverview['roleGuards'];
    let definitions = 0;
    // Plan 023 B — the state dir: the `.agents/` store or the store-less `.claude/.agents-universe/` sidecar.
    const root = resolveStateDir('project', targetDir);
    const subPaths = AgentHostAdapter.getSubPaths(root);

    const issues: string[] = [];
    const warnings: string[] = [];

    let agentsCount = 0;
    let skillsCount = 0;
    let workflowsCount = 0;
    let manifest: LockfileManifest | undefined;
    /** The recorded Bundles and items that this release no longer has. */
    let gone: string[] = [];
    let claudeCapability: ClaudeCapabilityReport | undefined;
    let isInitialized = false;

    const lockfileExists = await fs.pathExists(subPaths.lockfile);
    const agentsDirExists = await fs.pathExists(subPaths.agentsDir);

    // Check Lockfile
    if (lockfileExists) {
      try {
        const parsed: LockfileManifest = await fs.readJson(subPaths.lockfile);
        // One that names something it may not is reported and then not followed: none of its paths is read.
        const unusable = await assertLockfileUsable(parsed, subPaths.lockfile, { stateDir: path.dirname(subPaths.lockfile) }).then(() => undefined, (error: Error) => error.message);
        if (unusable) issues.push(`${unusable} "agents remove" and "agents update" refuse this lockfile.`);
        else {
          manifest = parsed;
          // Read only: the single items of an earlier version are told apart as an update would.
          adoptOldItems(parsed);
          gone = await missingFromRelease(new RegistryResolver(), parsed);
        }
        agentsCount = parsed.installed?.agents?.length || 0;
        // The native lanes replace the store's agent copies with role projections, so the store can list none while the roles are
        // installed: fall back to what the lockfile records (the asked host's roles, or distinct role names across hosts).
        if (agentsCount === 0) {
          const roles = Object.entries(manifest?.projections ?? {})
            .filter(([, proj]) => proj.kind === 'role' && (screen || !host || proj.host === host))
            .map(([relPath]) => path.posix.basename(relPath.replace(/\\/g, '/')).replace(/\.(md|yml)$/, ''));
          agentsCount = new Set(roles).size;
        }
        skillsCount = parsed.installed?.skills?.length || 0;
        recorded = recordedHostIds(parsed);
        g = parsed.scope === 'global' ? ' -g' : '';
        // ADR 0016 unified workflows into skills: `installed.workflows` is a
        // deprecated legacy field that stays empty on modern installs, so reading it
        // made the report show "Installed Workflows: 0" even when workflow skills
        // were installed and projected. Count workflow skills (plus any legacy
        // entries) so the number reflects reality. Note this is a SUBSET of
        // `skillsCount`, not a partition — the CLI labels it "Workflow Skills".
        const legacyWorkflows = parsed.installed?.workflows?.length || 0;
        const workflowSkillCount = (parsed.installed?.skills || [])
          .filter(s => String(s).startsWith('workflow-')).length;
        workflowsCount = legacyWorkflows + workflowSkillCount;
        isInitialized = true;
        // An install under the former name, or a move from it that stopped, is read and left as it is (ADR 0132): the checks below
        // ask for files under the current names, so they wait for `agents update`.
        const global = parsed.scope === 'global' ? ' --global' : '';
        if (subPaths.lockfile.endsWith(FORMER_LOCKFILE)) {
          warnings.push(tag(`This install was made as ${FORMER_NAME}; "agents update${global}" moves it to agents-universe, and doctor checks the rest after that.`, { fix: `agents update${g}` }));
          manifest = undefined;
        } else if (parsed.carryOver) {
          warnings.push(tag(`The move from ${FORMER_NAME} stopped halfway; "agents update${global}" finishes it, and doctor checks the rest after that.`, { fix: `agents update${g}` }));
          manifest = undefined;
        }
        const unused = unusedFormerLockfile(root);
        if (unused && !parsed.carryOver) warnings.push(`A second install, made as ${FORMER_NAME}, is recorded in ${unused}. It is not used and nothing in it was changed.`);
      } catch (err: any) {
        issues.push(`Corrupt lockfile at ${subPaths.lockfile}: ${err.message}`);
      }
    } else if (agentsDirExists) {
      warnings.push(`No lockfile found at ${subPaths.lockfile}, but agent files were detected in ${subPaths.agentsDir}. Run 'agents add <bundle>' to install again.`);
    }

    const codex = screen ? await codexHealth(workspaceRootOf(root)) : undefined;

    // Validate Agents YAML Frontmatter. A Claude-only install has no library (ADR 0153): its role files are judged by their recorded hashes.
    if (!isSidecarDir(root) && await fs.pathExists(subPaths.agentsDir)) {
      const agentFiles = await fs.readdir(subPaths.agentsDir);
      for (const file of agentFiles) {
        if (file.endsWith('.md')) {
          definitions += 1;
          // A link whose target is gone (the package it pointed into was removed) is a finding, not the end of the report.
          const content = await fs.readFile(path.join(subPaths.agentsDir, file), 'utf8').catch(() => undefined);
          if (content === undefined) {
            issues.push(tag(`Agent ${file} cannot be read: it may be a link to a file that is gone. "agents update${g}" writes it again.`, { fix: `agents update${g}` }));
            continue;
          }
          const frontmatterMatch = content.match(/^---\r?\n([\s\S]+?)\r?\n---/);
          if (!frontmatterMatch) {
            warnings.push(`Agent ${file} is missing YAML frontmatter.`);
          } else {
            try {
              const meta = YAML.parse(frontmatterMatch[1]);
              if (!meta.name) issues.push(`Agent ${file} missing 'name' in frontmatter.`);
              if (!meta.description) warnings.push(`Agent ${file} missing 'description'.`);
              // A native Antigravity agent leaves `model` to the host default (`inherit`, ADR 0030 decision 8); the repository tests validate it.
              if (!meta.model && !content.includes('profile: antigravity-native')) warnings.push(`Agent ${file} missing 'model' definition.`);
            } catch (err: any) {
              issues.push(`Invalid YAML in agent ${file}: ${err.message}`);
            }
          }
        }
      }
    }

    // Check for unmigrated legacy workflows (ADR 0016)
    if (await fs.pathExists(subPaths.workflowsDir)) {
      const remainingWorkflowFiles = (await fs.readdir(subPaths.workflowsDir)).filter(f => f.endsWith('.md'));
      if (remainingWorkflowFiles.length > 0) {
        warnings.push(`Detected ${remainingWorkflowFiles.length} legacy workflows in ${subPaths.workflowsDir}. Run 'agents update${g}' to automatically migrate them to modern skills.`);
      }
    }

    // The harnesses to audit: the asked one, and on the screen with none asked every harness the install records. Cline is never audited:
    // one warning says what to do about it, and nothing else can repair its copies.
    const audits = new Set<string>(
      (!screen ? (host ? [host] : []) : (host ? [auditId(host)] : recorded.map(auditId))).filter(id => id !== 'cline')
    );
    // The native package is no translation of anything: neither the ledger nor the server audit speaks of it.
    if (codex) audits.delete('codex');
    const skipped = (projectionHost: string | undefined): boolean => projectionHost === 'cline';

    // Projection checks: verify each recorded `projectedTo` and `projections` path
    if (manifest) {
      const workspaceRoot = workspaceRootOf(root);

      // ADR 0017 decision 2 — exactly one warning per projection path. The presence, marker
      // and content passes below all inspect the same recorded paths (one path is routinely
      // present in both `files[canonical].projectedTo` and `projections`), so the first
      // cause found for a path wins and every later pass stays silent for it instead of
      // double-reporting the same defect under two names.
      const warnedProjectionPaths = new Set<string>();
      const pushProjectionWarning = (projPath: string, message: string): void => {
        if (warnedProjectionPaths.has(projPath)) return;
        warnedProjectionPaths.add(projPath);
        warnings.push(message);
      };

      // What the installed bundles render now, per host, read once and only when a recorded path is missing: a missing path that is still
      // rendered is a deleted current copy, not a rename (findSupersedingProjection).
      const renderedByHost = new Map<string, Promise<ReadonlySet<string> | null>>();
      const currentPaths = (host: string): Promise<ReadonlySet<string> | null> => {
        let pending = renderedByHost.get(host);
        if (!pending) {
          // A renderer that throws is as unavailable as one that cannot render: null, so the path stays missing.
          pending = DoctorEngine.currentProjectionPaths(manifest, host).catch(() => null);
          renderedByHost.set(host, pending);
        }
        return pending;
      };

      // 1. Check legacy/compatible projectedTo
      for (const [relPath, assetMeta] of Object.entries(manifest.files)) {
        const projectedTo = assetMeta.projectedTo;
        if (!projectedTo || projectedTo.length === 0) continue;
        for (const projPath of projectedTo) {
          const projHost = DoctorEngine.hostOfProjectionPath(manifest, projPath);
          if (skipped(projHost)) continue;
          const owner = assetOwners(assetMeta)[0];
          const absProjection = path.join(workspaceRoot, projPath);
          if (!await fs.pathExists(absProjection)) {
            // Plan 015 §5.9 item 3 — distinguish a RENAMED/superseded projection
            // (the same canonical is served by a newer path, so `agents update
            // --fanout` self-heals it) from one the user DELETED (which must keep
            // the "Missing projection" advice).
            const superseding = await this.findSupersedingProjection(projPath, relPath, DoctorEngine.hostOfProjectionPath(manifest, projPath), manifest, workspaceRoot, currentPaths);

            if (superseding) {
              const fix = DoctorEngine.repairCommand(superseding.owners[0], superseding.host, g);
              pushProjectionWarning(
                projPath,
                tag(
                  `Stale projection ${projPath} for canonical ${relPath} (superseded by ${superseding.relPath}).` +
                  (fix ? ` Run: ${fix} to reconcile.` : ''),
                  { kind: 'stale', item: projPath, fix }
                )
              );
            } else {
              const fix = DoctorEngine.repairCommand(owner, projHost, g) ?? `agents update${g}`;
              pushProjectionWarning(
                projPath,
                tag(`Missing projection ${projPath} for canonical ${relPath}. Run: ${fix}`, { kind: 'missing', item: projPath, fix })
              );
            }
            continue;
          }
          const managed = await this.isManagedProjection(absProjection, projPath === 'AGENTS.md', manifest.projections?.[projPath]?.hash);
          if (!managed) {
            pushProjectionWarning(projPath, tag(`user-modified projection ${projPath}`, { kind: 'edited', item: projPath, fix: `agents update --force${g}` }));
          }
        }
      }

      // 2. Check compound projections (ADR 0018 Claude lane).
      //    Same stale-vs-missing classification as §1: a recorded path whose canonical is
      //    now served by a different, existing path is a rename this CLI can self-heal —
      //    e.g. `.claude/agents/subagent-<role>.md` after the ADR 0018 decision 2 prefix
      //    strip — and must never be reported as a missing file.
      if (manifest.projections) {
        for (const [projRelPath, proj] of Object.entries(manifest.projections)) {
          if (skipped(proj.host)) continue;
          const absPath = path.join(workspaceRoot, projRelPath);
          if (!await fs.pathExists(absPath)) {
            const superseding = await this.findSupersedingProjection(projRelPath, proj.canonical, proj.host, manifest, workspaceRoot, currentPaths);
            if (superseding) {
              const fix = DoctorEngine.repairCommand(superseding.owners[0], superseding.host, g);
              pushProjectionWarning(
                projRelPath,
                tag(
                  `Stale projection ${projRelPath} for canonical ${proj.canonical} (superseded by ${superseding.relPath}).` +
                  (fix ? ` Run: ${fix} to reconcile.` : ''),
                  { kind: 'stale', item: projRelPath, fix }
                )
              );
            } else {
              pushProjectionWarning(
                projRelPath,
                tag(`Missing ${proj.host} projection ${projRelPath} (owners: ${proj.owners.join(', ')}).`,
                  { kind: 'missing', item: projRelPath, fix: DoctorEngine.repairCommand(proj.owners[0], proj.host, g) })
              );
            }
            continue;
          }
          if (proj.managedMarker) {
            const managed = await this.isManagedProjection(absPath, projRelPath === 'AGENTS.md', proj.hash);
            if (!managed) {
              pushProjectionWarning(projRelPath, tag(`user-modified projection ${projRelPath}`, { kind: 'edited', item: projRelPath, fix: `agents update --force${g}` }));
            }
          }
        }
      }

      // 2b. ADR 0017 — renderer-backed freshness. Presence and marker integrity cannot
      //     reveal a projection rendered from an older bundle definition (the on-disk
      //     hash still matches what was recorded), so the only reliable check is to
      //     re-render with the current registry and diff. Exactly one warning is raised
      //     per path, attributed to the actual cause.
      //
      //     ADR 0018 decision 11 — variants are rendered PER HOST and a recorded
      //     projection is only ever diffed against its own host's renderer. Comparing a
      //     `.claude/**` entry against another host's variants is meaningless: it made the
      //     Claude freshness check inert.
      if (manifest.projections && manifest.installed) {
        const ownersByHost = new Map<CompoundLaneHost, Set<string>>();
        for (const proj of Object.values(manifest.projections)) {
          if (!DoctorEngine.isCompoundLaneHost(proj.host)) continue;
          const owners = ownersByHost.get(proj.host) ?? new Set<string>();
          for (const owner of proj.owners) owners.add(owner);
          ownersByHost.set(proj.host, owners);
        }

        const variantsByHost = new Map<CompoundLaneHost, Map<string, string[]>>();
        for (const [projHost, owners] of ownersByHost) {
          const variants = await this.renderProjectionVariants(
            owners,
            projHost,
            projHost === 'claude' ? manifest.nativeLane === true : manifest.nativeLanes?.[projHost] === true,
            manifest.scope ?? 'project'
          );
          if (variants) variantsByHost.set(projHost, variants);
        }

        if (variantsByHost.size > 0) {
          for (const [projRelPath, proj] of Object.entries(manifest.projections)) {
            const projHost = proj.host;
            if (!DoctorEngine.isCompoundLaneHost(projHost) || skipped(projHost)) continue;
            // `--native` restores an Antigravity package; beside a Claude Code install on translated copies it would switch that one too.
            const agFlag = recorded.includes('claude') && manifest.nativeLane !== true ? '' : ' --native';
            const restore = (owner: string): string => projHost === 'antigravity' ? `agents update ${ownerName(owner)}${agFlag}${g}`
              : `agents update ${ownerName(owner)} --fanout ${projHost}${g}`;
            const expectedVariants = variantsByHost.get(projHost);
            if (!expectedVariants) continue; // registry unavailable for this host — never guess
            const absPath = path.join(workspaceRoot, projRelPath);
            if (!await fs.pathExists(absPath)) continue;  // missing/stale reported above
            if (!proj.managedMarker) continue;            // unmanaged artifacts are not ours
            const content = await fs.readFile(absPath, 'utf8');
            if (!HostProjector.hasManagedMarker(content)) continue; // user-modified reported above

            // Content drift — edited after installation, marker left intact.
            if (proj.hash) {
              const diskHash = `sha256:${crypto.createHash('sha256').update(await fs.readFile(absPath)).digest('hex')}`;
              if (!await fileHasHash(absPath, proj.hash)) {
                const owner = proj.owners[0];
                pushProjectionWarning(
                  projRelPath,
                  tag(
                    `Content drift ${projRelPath} — edited after installation (recorded ${proj.hash.slice(0, 16)}…, on disk ${diskHash.slice(0, 16)}…).` +
                    (owner ? ` Run: ${restore(owner)} to restore it.` : ''),
                    { kind: 'changed', item: projRelPath, fix: owner ? restore(owner) : undefined }
                  )
                );
                continue;
              }
            }

            // Stale render — hash matches what was deployed, but the current renderer
            // would produce something different.
            const variants = expectedVariants.get(projRelPath);
            if (!variants || variants.length === 0) continue;
            const onDisk = content.replace(/\r\n/g, '\n');
            if (!variants.some(variant => variant.replace(/\r\n/g, '\n') === onDisk)) {
              const owner = proj.owners[0];
              pushProjectionWarning(
                projRelPath,
                tag(
                  `Outdated projection ${projRelPath} (content differs from the current render).` +
                  (owner ? ` Run: ${restore(owner)} to refresh it.` : ''),
                  { kind: 'outdated', item: projRelPath, fix: owner ? restore(owner) : undefined }
                )
              );
            }
          }
        }
      }

      // 2c. ADR 0145: files of the plan that no record names.
      if (recorded.includes('claude') && !skipped('claude')) {
        for (const { name, count } of await this.notInstalled(manifest)) {
          const fix = `agents update${g}`;
          const one = count === 1;
          warnings.push(tag(`${count} ${one ? 'file' : 'files'} of ${name} ${one ? 'is' : 'are'} not installed for Claude Code, so it cannot use ${one ? 'it' : 'them'}. Run: ${fix}`, { kind: 'unwritten', item: name, fix }));
        }
      }

      // 3. Ownership cross-validation
      const installedBundles = manifest.installed?.bundles ?? [];
      const known = [...installedBundles, ...(manifest.installed?.items ?? []).map(itemOwner)];
      const fileOwnersOf = (rec: { owners?: string[]; bundle?: string }): string[] =>
        assetOwners(rec);

      // 3a. Projection owned by a bundle absent from installed.bundles
      if (manifest.projections) {
        for (const [projRelPath, proj] of Object.entries(manifest.projections)) {
          if (skipped(proj.host)) continue;
          for (const owner of proj.owners) {
            if (!known.includes(owner)) {
              warnings.push(`Projection ${projRelPath} is owned by bundle "${owner}" which is not in installed.bundles.`);
            }
          }
        }
      }
      // 3b. File-record owner absent from installed.bundles
      for (const [relPath, rec] of Object.entries(manifest.files)) {
        for (const owner of fileOwnersOf(rec)) {
          if (!known.includes(owner)) {
            warnings.push(`File record ${relPath} is owned by bundle "${owner}" which is not in installed.bundles.`);
          }
        }
      }
      // 3c. Installed bundle with zero owned file records
      for (const bundleName of installedBundles.filter(name => !gone.includes(name))) {
        const fileCount = Object.values(manifest.files)
          .filter(m => fileOwnersOf(m).includes(bundleName)).length;
        if (fileCount === 0) {
          warnings.push(`Installed bundle "${bundleName}" owns zero file records.`);
        }
      }
      // 3d. What this release no longer has
      warnings.push(...gone.map(name => notInReleaseMessage(name, manifest!.scope ?? 'project')));
    }

    // Plan 023 A — plain-session guard. Reported whenever a decision is recorded; repairs are
    // never automatic (a hand-edited guard or an unparseable settings file is the user's call).
    let sessionGuard: HealthReport['sessionGuard'];
    let sessionGuardCommands: HealthReport['sessionGuardCommands'];
    let sessionGuardInEffect = false;
    let guardEntryState: InspectStatus | undefined;
    let guardEntriesKind: Awaited<ReturnType<typeof sessionGuardEntriesKind>> | undefined;
    let guardScriptLabel = '';
    const guardRecord = manifest?.sessionGuard;
    if (guardRecord) {
      if ('off' in guardRecord) {
        sessionGuard = 'off';
      } else {
        const guardFile = path.isAbsolute(guardRecord.file)
          ? guardRecord.file
          : path.join(workspaceRootOf(root), guardRecord.file);
        const state = await inspectSessionGuard(guardFile, guardRecord.handlerHash);
        sessionGuard = state === 'absent' ? 'missing' : state;
        // The entries run a script file beside the settings file. Its own state is part of the guard's state: gone while ANY entry of ours
        // names it, whatever state that entry is in (the Host blocks every guarded call and no way-out message is printed); an earlier text of
        // ours; or a file edited by hand, which also keeps `agents update` from wiring or renewing anything (it is never wired).
        const scriptState = await inspectSessionGuardScript(guardFile, guardRecord.scriptHash);
        const namesScript = state === 'wired' || (scriptState === 'missing' && (await sessionGuardNamesScript(guardFile)));
        const scriptBlocks = scriptState === 'modified' && (state === 'missing' || state === 'absent' || state === 'outdated');
        if (scriptState === 'missing' && namesScript) sessionGuard = 'script-missing';
        else if (state === 'wired' && (scriptState === 'outdated' || scriptState === 'modified')) sessionGuard = `script-${scriptState}`;
        else if (scriptBlocks) sessionGuard = 'script-modified';
        // A script that is missing blocks everything; one edited by hand may allow everything. Neither is a guard in effect.
        sessionGuardInEffect = state === 'wired' && scriptState !== 'missing' && scriptState !== 'modified';
        guardEntryState = state;
        const scriptLabel = path.isAbsolute(guardRecord.file)
          ? sessionGuardScriptPath(guardFile)
          : path.relative(workspaceRootOf(root), sessionGuardScriptPath(guardFile)).replace(/\\/g, '/');
        guardScriptLabel = scriptLabel;
        // Wherever a guard is recorded, name the two commands that repair the install and remove the guard (the same two its block message
        // names). They follow the install that records the guard: this lockfile's scope, not where the settings file sits. A guard in the user
        // settings file recorded by a project install is found from that project's folder, so the folder is named.
        const recordedScope: InstallScope = manifest?.scope ??(path.resolve(workspaceRootOf(root)) === path.resolve(os.homedir()) ? 'global' : 'project');
        const reach = sessionGuardReach(variantOfRecordedFile(guardRecord.file), recordedScope);
        const userFile = variantOfRecordedFile(guardRecord.file) === 'user';
        const missing = state === 'missing' || state === 'absent';
        sessionGuardCommands = {
          ...sessionGuardCommandsFor(reach),
          ...(reach === 'user-project' ? { folder: path.resolve(workspaceRootOf(root)) } : {}),
          // The manual route needs no CLI; doctor can name the file, the script cannot.
          manual: sessionGuardManualRoute(guardFile),
          // A guard that is absent from the shared user file is not re-created by a plain update: say how to put it back on purpose.
          ...(userFile && missing ? { restore: sessionGuardRestoreCommand(recordedScope) } : {}),
        };
        if (scriptBlocks) {
          // A file edited by hand (or not a readable file) sits at the script path: `agents update` writes nothing and renews nothing until it is gone.
          const kind = await sessionGuardEntriesKind(guardFile, guardRecord.handlerHash);
          guardEntriesKind = kind;
          const rest = missing
            ? `${guardRecord.file} holds no entry of ours, so nothing guards plain Claude sessions through it`
            : kind === 'file'
              ? `the entries in ${guardRecord.file} run that file, so what they allow is up to it`
              : kind === 'edited-inline'
                ? `an entry of ours in ${guardRecord.file} was edited by hand and what it allows is not known`
                : `the entries in ${guardRecord.file} are an earlier form and stay as they are, and they keep guarding`;
          // A plain update never re-creates a guard that is absent from the shared user file: name the command that does.
          const rerun = userFile && missing ? sessionGuardRestoreCommand(recordedScope) : `'agents update${g}'`;
          warnings.push(`Session guard script ${scriptLabel} was edited by hand or cannot be read as a file, and the entries of the guard would run it, so agents update does not write or renew the guard (${rest}). Delete or restore that file, then run ${rerun}.`);
        } else if (missing && userFile) {
          warnings.push(`Session guard missing from ${guardRecord.file}, the user settings file that every install shares: plain Claude sessions are unguarded. A plain 'agents update' does not re-create it there (a way out may have removed it on purpose). To restore it, run: ${sessionGuardRestoreCommand(recordedScope)}`);
        } else if (missing) {
          warnings.push(`Session guard missing from ${guardRecord.file}: plain Claude sessions are unguarded. Run 'agents update${g}' to restore it.`);
        } else if (state === 'outdated') {
          warnings.push(`Session guard in ${guardRecord.file} is outdated: it is an earlier form, which may not block when it cannot run and does not cover the PowerShell and MultiEdit tools. Run 'agents update${g}' to renew it.`);
        } else if (state === 'modified') {
          warnings.push(`Session guard in ${guardRecord.file} was edited by hand; agents-universe leaves it as-is.`);
        } else if (state === 'skipped-invalid') {
          warnings.push(`Session guard not wired: ${guardRecord.file} is not valid JSON (comments or trailing commas?), so agents-universe left it untouched. Paste this into it by hand (it names the script file ${scriptLabel}, which agents update writes):\n${sessionGuardSnippet(reach)}`);
        }
        // ADR 0112: with a guard recorded, the leads' team limit sits beside it.
        const teams = await installedLeadTeams(workspaceRootOf(root), manifest!);
        const teamState = Object.keys(teams).length > 0 ? await inspectSessionTeamGuard(guardFile, teams) : 'wired';
        // A settings file that is not valid JSON is named once, by the guard's own warning above.
        if (teamState !== 'wired' && !(state === 'skipped-invalid' && teamState === 'skipped-invalid')) {
          warnings.push(`The leads' team limit in ${guardRecord.file} is ${teamState === 'skipped-invalid' ? 'not readable' : teamState}: ${teamState === 'outdated' ? 'a headless run may not hold every lead to its limit (an earlier form holds Agent calls but not Workflow calls)' : 'a headless run does not hold the leads to their teams'}. ${teamState === 'modified' ? 'agents-universe leaves a hand-edited entry or script as-is.' : `Run '${sessionGuardCommandsFor(reach).repair}' to write it again.`}`);
        }
        // The script's own warnings come in addition to the entries' state: they are independent.
        if (scriptState === 'missing' && namesScript) {
          const { repair, remove } = sessionGuardCommandsFor(reach);
          warnings.push(`Session guard script ${scriptLabel} is missing, but ${guardRecord.file} still has hook entries that run it: node cannot load the file, so every shell and file-write call of a plain Claude session is blocked (the hooks are set to block when they fail) and no way-out message is printed. In your own terminal, run: ${repair} (repairs the install) or ${remove} (removes the session guard).`);
        } else if (state === 'wired' && scriptState === 'outdated') {
          warnings.push(`Session guard script ${scriptLabel} holds an earlier text of ours. Run 'agents update${g}' to renew it.`);
        } else if (state === 'wired' && scriptState === 'modified') {
          warnings.push(`Session guard script ${scriptLabel} was edited by hand; agents-universe leaves it as-is. The entries run it, so guarded calls may be allowed or blocked as that file decides, not as the guard does.`);
        }
      }
    }

    // ADR 0036 — a native Tier-2 bundle runs as an Agent Team, and a teammate gets no frontmatter hook (observed on Claude Code 2.1.288),
    // so only the settings-level guard protects its shell and file writes. Say so while that guard is not in effect.
    // In effect means: entries wired and a script that is ours (current or an earlier text of ours). A missing script blocks everything and
    // one edited by hand may allow everything, so neither counts.
    if (audits.has('claude') && manifest?.nativeLane === true && !sessionGuardInEffect) {
      const registry = new RegistryResolver();
      const teams: string[] = [];
      for (const bundleName of manifest.installed?.bundles ?? []) {
        const definition = await registry.getBundle(bundleName).catch(() => null);
        if (definition?.tier === 'organization') teams.push(bundleName);
      }
      if (teams.length > 0) {
        warnings.push(teammateGuardClause({ team: teams.join(', '), firstTeam: teams[0], sessionGuard, entryState: guardEntryState, entriesKind: guardEntriesKind, scriptLabel: guardScriptLabel, flag: g }));
      }
    }

    // Plan 024 S4 — command-permission preset. Reported whenever a decision is recorded; a user
    // who removed an entry by hand is left alone (never auto-repaired).
    let permissionPreset: HealthReport['permissionPreset'];
    const presetRecord = manifest?.permissionPreset;
    if (presetRecord) {
      if ('off' in presetRecord) {
        permissionPreset = 'off';
      } else {
        const presetFile = path.isAbsolute(presetRecord.file)
          ? presetRecord.file
          : path.join(workspaceRootOf(root), presetRecord.file);
        if (!await fs.pathExists(presetFile)) {
          permissionPreset = 'missing';
          warnings.push(tag(`Permission preset missing: ${presetRecord.file} not found. Run 'agents update${g}' to restore it.`, { fix: `agents update${g}` }));
        } else {
          const text = await fs.readFile(presetFile, 'utf8').catch(() => null);
          let parsed: { permissions?: { allow?: unknown[] } } | null = null;
          try {
            parsed = text === null ? null : JSON.parse(text);
          } catch {
            parsed = null;
          }
          if (parsed === null) {
            permissionPreset = 'skipped-invalid';
            warnings.push(`Permission preset not wired: ${presetRecord.file} is not valid JSON (comments or trailing commas?), so agents-universe left it untouched.`);
          } else {
            const allow = parsed.permissions?.allow ?? [];
            const stillPresent = presetRecord.entries.every(e => allow.includes(e));
            permissionPreset = stillPresent ? 'wired' : 'missing';
            if (!stillPresent) {
              const drop = `agents add ${manifest?.installed?.bundles?.find(name => !gone.includes(name)) ?? '<bundle>'} --no-permission-preset${g}`;
              warnings.push(tag(`Permission preset partially removed from ${presetRecord.file}. Run 'agents update${g}' to restore it, or '${drop}' to drop it for good.`, { fix: `agents update${g}` }));
            }
          }
        }
      }
    }

    // Plan 026 Objective 3 — surface the Declared-Delta Registry's degraded/unsupported
    // features for a recognized host, independent of which host-specific probe (if any)
    // also runs below. An unrecognized/omitted host yields no section (never guessed).
    let declaredDeltas: TranslationLedgerEntry[] | undefined;
    const deltaHosts = [...audits].filter(id => DECLARED_DELTA_HOSTS.has(id));
    if (deltaHosts.length > 0) {
      // The ledger lives beside the package's own `registry/`, not the CWD (this runs from
      // an arbitrary workspace directory via the installed CLI) — resolve it the same way
      // RegistryResolver does, module-relative with a CWD fallback.
      const ledger = loadTranslationLedger(new RegistryResolver().getRegistryDir());
      declaredDeltas = ledger.filter(
        e => deltaHosts.includes(e.host) && (e.disposition === 'degraded' || e.disposition === 'unsupported')
      );
    }

    // Plan 029 A3 — MCP access audit (read-only). Every server an installed role declares that
    // this host has not configured is reported with the host's own add command; doctor never
    // installs a server and never writes an MCP config file.
    for (const audited of audits) {
      if (!MCP_AUDIT_HOSTS.has(audited)) continue;
      const optionalExtras = await DoctorEngine.optionalMcpExtras(manifest?.installed?.bundles ?? []);
      const declared = await installedServerNames(root, manifest?.installed?.agents ?? [], new RegistryResolver().getRegistryDir());
      const result = await DoctorEngine.auditMcpServers(audited, workspaceRootOf(root), declared, warnings, optionalExtras, g !== '', meta);
      if (result.declared > 0) mcp.push({ host: audited, ...result });
    }

    // Host-specific checks (e.g. --host claude)
    if (screen || host === 'claude') {
      // ADR 0018 decision 11 / Plan 016 decision 12 — read-only probe: `--version` and
      // `--help` only, never `claude agents --json` (daemon) and never headless `-p`.
      const probe = new ClaudeCapabilityProbe();
      claudeCapability = await probe.probe();
      if (!audits.has('claude')) {
        // The screen says whether Claude Code is here even when nothing is installed for it; that is not a finding.
      } else if (!claudeCapability.installed) {
        warnings.push('Claude Code executable was not detected on PATH or via CLAUDE_BIN_PATH.');
      } else if (claudeCapability.command) {
        // Found, but only as a cmd.exe shim bridge: the real start refuses it (cmd-shim.ts).
        const refusal = cmdShimRefusalFor(CLAUDE_SHIM_HOST, claudeCapability.command.executable, claudeCapability.command.prefixArgs);
        if (refusal) warnings.push(refusal);
      }
    }

    // Plan 032 Phase 7 — a native package is the product, so users get no translation report. What does concern them is
    // safety: an installed native role that can run a shell or write files must still carry its guard. Integrity
    // (edits, stale installs) is already covered by the projection hash and freshness checks above.
    if (audits.has('claude') && manifest?.nativeLane === true) {
      const workspaceRoot = workspaceRootOf(root);
      roleGuards = { roles: 0, problems: 0 };
      // Roles that name a guard script file (project scope), per script: the guard handlers carry onFailure "block" (Claude Code 2.1.295 or later),
      // so a gone script blocks the role's guarded calls there. Below that version the behaviour with this field is unverified (without it, a hook that cannot start lets the call through).
      const needsScript = new Map<NativeGuardKind, { roles: string[]; owner?: string }>();
      for (const [relPath, proj] of Object.entries(manifest.projections ?? {})) {
        const match = proj.host === 'claude' && proj.kind === 'role' ? /^\.claude\/agents\/([a-z0-9-]+)\.md$/.exec(relPath) : null;
        if (!match) continue;
        const abs = path.join(workspaceRoot, relPath);
        if (!await fs.pathExists(abs)) continue; // missing is reported above
        const text = await fs.readFile(abs, 'utf8');
        if (!text.includes('profile: claude-native')) continue;
        const facts = inspectNativeAgent(text);
        roleGuards.roles += 1;
        const problem = nativeGuardProblem(facts) ?? toolSearchProblem(facts);
        if (problem) {
          const owner = proj.owners[0];
          const fix = owner ? `agents update ${owner} --fanout claude${g}` : undefined;
          roleGuards.problems += 1;
          warnings.push(tag(`Native agent ${match[1]} ${problem}.` + (fix ? ` Run: ${fix} to restore it.` : ''), { fix }));
        }
        for (const kind of facts.guardFiles) {
          const need = needsScript.get(kind) ?? { roles: [], owner: proj.owners[0] };
          need.roles.push(match[1]);
          needsScript.set(kind, need);
        }
      }
      for (const [kind, need] of needsScript) {
        const { rel } = NATIVE_GUARD_FILES[kind];
        if (await fs.pathExists(path.join(workspaceRoot, rel))) continue;
        const fix = need.owner ? `agents update ${need.owner} --fanout claude${g}` : undefined;
        roleGuards.problems += need.roles.length;
        warnings.push(tag(
          `Native agent${need.roles.length > 1 ? 's' : ''} ${need.roles.join(', ')} ${need.roles.length > 1 ? 'depend' : 'depends'} on the guard script ${rel}, which is missing:` +
          ` ${MISSING_SCRIPT_EFFECT[kind]}` +
          (fix ? ` Run: ${fix} to restore it.` : ''), { fix }
        ));
      }
    }

    // The supported floor is the host profile's minVersion, 2.1.295 (the maintainer's decision of 2026-11-17): the guard handlers carry
    // onFailure "block", which needs it (hooks.md). A probed version below it is an error; installs and starts are not refused.
    // An unknown version raises nothing.
    if (audits.has('claude') && claudeCapability?.installed && claudeCapability.version !== undefined && claudeCapability.profile?.belowMinimum) {
      issues.push(claudeBelowFloorMessage(claudeCapability.version, claudeCapability.profile.minVersion));
    }

    // Plan 032 close-out — the native lane swaps three skills for dynamic workflows, which a documented switch can turn off.
    if (audits.has('claude') && manifest?.nativeLane === true) {
      const workflows = installedClaudeWorkflows(Object.entries(manifest.projections ?? {}).map(([relPath, proj]) => ({ host: proj.host, path: relPath, kind: proj.kind })));
      if (workflows.length > 0) {
        const settings = await fs.readFile(userSettingsFile(process.env, os.homedir()), 'utf8').catch(() => undefined);
        const why = workflowsDisabledBy(settings, process.env);
        if (why) {
          const owner = Object.values(manifest.projections ?? {}).find(proj => proj.host === 'claude' && proj.kind === 'workflow')?.owners[0];
          // A switch reaches the whole install, so with several bundles the command names none.
          const fix = owner ? `agents update --no-native${g}` : undefined;
          warnings.push(tag(
            `Dynamic workflows are turned off (${why}), so ${workflows.map(name => `/${name}`).join(', ')} do not exist in Claude Code.` +
            ` Turn workflows back on` + (fix ? `, or run: ${fix} to get the skills back.` : '.'), { fix }
          ));
        }
      }
    }

    // Plan 032 Phase 8 — the same safety property for the Antigravity native lane: a native role that can run commands or edit files
    // needs the guard hook to be in effect, which means the script is there and `.agents/hooks.json` holds our key, as shipped and
    // switched on. Only our key is looked at, so a hook the user added is never reported (and never read as drift).
    if (manifest?.nativeLanes?.antigravity === true) {
      const workspaceRoot = workspaceRootOf(root);
      const writers: string[] = [];
      let owner: string | undefined;
      for (const [relPath, proj] of Object.entries(manifest.projections ?? {})) {
        const role = proj.host === 'antigravity' && proj.kind === 'role' ? /^\.agents\/agents\/([a-z0-9-]+)\.md$/.exec(relPath) : null;
        if (!role) continue;
        const abs = path.join(workspaceRoot, relPath);
        if (!await fs.pathExists(abs)) continue; // missing is reported above
        const text = await fs.readFile(abs, 'utf8');
        if (!text.includes('profile: antigravity-native') || !inspectAntigravityNativeAgent(text).holdsWriter) continue;
        writers.push(role[1]);
        owner ??= proj.owners[0];
      }
      if (writers.length > 0) {
        const scriptPresent = manifest.projections?.[ANTIGRAVITY_GUARD_SCRIPT] !== undefined && await fs.pathExists(path.join(workspaceRoot, ANTIGRAVITY_GUARD_SCRIPT));
        const state = scriptPresent
          ? await inspectAntigravityHook(path.join(workspaceRoot, ANTIGRAVITY_HOOKS_FILE), loadGuardHookEntry(new RegistryResolver().getRegistryDir()))
          : 'script-missing';
        const reasons: Record<string, string | undefined> = {
          'script-missing': `its script ${ANTIGRAVITY_GUARD_SCRIPT} is missing`,
          absent: `${ANTIGRAVITY_HOOKS_FILE} does not exist`,
          'skipped-invalid': `${ANTIGRAVITY_HOOKS_FILE} is not valid JSON, so the hook cannot be verified`,
          missing: `${ANTIGRAVITY_HOOKS_FILE} has no '${ANTIGRAVITY_HOOK_NAME}' entry`,
          disabled: `the '${ANTIGRAVITY_HOOK_NAME}' entry in ${ANTIGRAVITY_HOOKS_FILE} is disabled (enabled: false)`,
          modified: `the '${ANTIGRAVITY_HOOK_NAME}' entry in ${ANTIGRAVITY_HOOKS_FILE} was edited by hand`,
        };
        const reason = reasons[state];
        if (reason) {
          const handEdited = state === 'disabled' || state === 'modified' || state === 'skipped-invalid';
          const agFlag = recorded.includes('claude') && manifest.nativeLane !== true ? '' : ' --native';
          warnings.push(
            `Native agent${writers.length > 1 ? 's' : ''} ${writers.join(', ')} can run commands or edit files, but the guard hook is not in effect: ${reason}.` +
            (owner ? ` ${handEdited ? 'Fix or remove it by hand, then run' : 'Run'}: agents update ${owner}${agFlag}${g} to restore it.` : '')
          );
        }
      }
    }

    // ADR 0032 — the MCP servers the lane wired into `.agents/mcp_config.json`: the servers of ours the lockfile records must still be there,
    // as shipped (a switch the user flipped on a server we ship off is theirs, and a server of theirs is never looked at).
    if (manifest?.antigravityMcp) {
      const record = manifest.antigravityMcp;
      const owner = Object.values(record.servers)[0]?.owners[0];
      const agFlag = recorded.includes('claude') && manifest.nativeLane !== true ? '' : ' --native';
      const fix = (handEdited: boolean): string => (owner ? ` ${handEdited ? 'Fix or remove it by hand, then run' : 'Run'}: agents update ${owner}${agFlag}${g} to restore it.` : '');
      const state = await inspectAntigravityMcp(path.join(workspaceRootOf(root), record.file), record, loadMcpCatalog(new RegistryResolver().getRegistryDir()));
      if (state.file === 'absent') {
        warnings.push(`The MCP servers agents-universe wired are not in effect: ${record.file} does not exist.${fix(false)}`);
      } else if (state.file === 'skipped-invalid') {
        warnings.push(`The MCP servers agents-universe wired cannot be verified: ${record.file} is not valid JSON.${fix(true)}`);
      } else {
        const reasons: Record<string, string | undefined> = {
          missing: `is missing from ${record.file}`,
          disabled: `is switched off in ${record.file} (disabled: true)`,
          modified: `was edited by hand in ${record.file}`,
          stale: `in ${record.file} is an older version than this release ships`,
        };
        for (const [name, status] of Object.entries(state.servers)) {
          if (status === 'withdrawn') {
            warnings.push(`MCP server '${name}' in ${record.file} is an entry from an older release: servers that need a credential are no longer written.${fix(false).replace('to restore it', 'to remove it')}`);
            continue;
          }
          const reason = reasons[status];
          if (reason) warnings.push(`MCP server '${name}' ${reason}, so the roles that declare it may not reach it.${fix(status === 'disabled' || status === 'modified')}`);
        }
      }
    }

    DoctorEngine.dropRepairsOf(gone, warnings, meta);

    // Plan 032 Phase 8: a skill folder installed as a link is not listed by agy 1.2.16 (probe b, 2026-10-03); the native lane installs copies.
    // With a Codex install alone, a link in .agents/skills is the user's.
    const linkedAdvice = codex && !manifest ? undefined : linkedSkillAdvice(await listLinkedSkills(path.join(root, 'skills')), manifest?.installed?.bundles?.find(name => !gone.includes(name)),
      recorded.includes('claude') && manifest?.nativeLane !== true && (manifest?.installed?.bundles?.length ?? 0) > 1);
    if (linkedAdvice) {
      // `add` refuses to join a Claude Code install to one that is for Antigravity only, so the command names that target.
      const target = recorded.includes('agents') && !recorded.includes('claude') ? ' -t agents --allow-tba-hosts' : '';
      warnings.push(linkedAdvice.replace(/agents add (\S+) (--native|--copy)/g, `agents add $1 $2${target}${g}`));
    }

    if (screen) warnings.push(...await DoctorEngine.leftovers(workspaceRootOf(root), root, manifest));

    let overview: InstallOverview | undefined;
    let findings: DoctorFinding[] | undefined;
    if (screen) {
      const installedBundles = manifest?.installed?.bundles ?? [];
      const files = manifest ? await DoctorEngine.checkInstalledFiles(manifest, root, warnings, meta, g) : undefined;
      // One warning for Cline, however many of its copies there are. It is no issue and never changes the exit code.
      if (recorded.includes('cline')) {
        const names = installedBundles.length > 0 ? installedBundles : ['<identifier>'];
        const message = `${retiredMessage('cline', names[0], g)}\nIts files are left as they are: nothing updates them, and its files and guards are no longer checked.`;
        warnings.push(tag(message, { kind: 'retired', fix: names.map(name => `agents remove ${name}${g}`).join('\n') }));
      }
      const record = lockfileExists ? await fs.readJson(subPaths.lockfile).catch(() => undefined) as LockfileManifest | undefined : undefined;
      overview = await DoctorEngine.describeInstall(root, record, recorded);
      Object.assign(overview, { definitions, mcp, roleGuards, files, audited: [...audits] });
      // Every role that is installed, once: the roles of the state folder and the copies, also those that only a native package has.
      agentsCount = await DoctorEngine.countRoles(record);
      findings = [
        ...issues.map(message => ({ ...meta.get(message), severity: 'issue' as const, message })),
        ...warnings.map(message => ({ ...meta.get(message), severity: 'warning' as const, message })),
      ];
      if (manifest) await DoctorEngine.offerForceOnlyWhereHeld(manifest, root, findings, g);
      // Last, so that no repair of another install is put on a Codex file.
      if (codex) {
        await DoctorEngine.addCodex(overview, codex);
        for (const finding of codex.findings) {
          (finding.severity === 'issue' ? issues : warnings).push(finding.message);
          findings.push(finding);
        }
        agentsCount = Math.max(agentsCount, codex.record?.installed.agents.length ?? 0);
        skillsCount = Math.max(skillsCount, codex.record?.installed.skills.length ?? 0);
        isInitialized ||= !!codex.record;
      }
    }

    return {
      valid: issues.length === 0,
      targetDir: root,
      isInitialized,
      issues,
      warnings,
      agentsCount,
      skillsCount,
      workflowsCount,
      permissionPreset,
      claudeCapability,
      sessionGuard,
      sessionGuardCommands,
      declaredDeltas,
      ...(screen ? { overview, findings } : {}),
    };
  }

  /** What the screen shows of the native Codex package, added to what the rest of the folder holds (ADR 0156). */
  private static async addCodex(overview: InstallOverview, { record, files, guard }: CodexHealth): Promise<void> {
    if (!record) {
      overview.codex = 'lost';
      return;
    }
    overview.codex = 'installed';
    overview.codexGuard = guard;
    const version = record.bundleVersions?.[CODEX_BUNDLE];
    const current = (await new RegistryResolver().getBundle(CODEX_BUNDLE).catch(() => null))?.version;
    const newer = version && current && version !== current ? current : undefined;
    const known = overview.bundles.find(bundle => bundle.name === CODEX_BUNDLE);
    if (known) known.newer ??= newer;
    else overview.bundles.push({ name: CODEX_BUNDLE, lead: CODEX_LEAD, starts: false, ...(newer ? { newer } : {}) });
    if (!overview.installed) overview.method = 'copy';
    overview.installed = true;
    if (!overview.hosts.includes('codex')) overview.hosts.push('codex');
    overview.folders.push('.codex/');
    const before = overview.files;
    overview.files = { total: (before?.total ?? 0) + files!.total, ok: (before?.ok ?? 0) + files!.ok, compared: before?.compared ?? true };
  }

  /** `update` cannot restore what this release no longer has, so no warning names it as the repair. */
  private static dropRepairsOf(gone: readonly string[], warnings: string[], meta: Map<string, Partial<DoctorFinding>>): void {
    for (const [index, message] of warnings.entries()) {
      const name = / (?:Run|run): agents update (\S+)/.exec(message)?.[1] ?? /^agents update (\S+)/.exec(meta.get(message)?.fix ?? '')?.[1];
      if (!name || !gone.includes(name)) continue;
      const finding = { ...meta.get(message) };
      delete finding.fix;
      const text = message.replace(/\s*(?:Run|Fix or remove it by hand, then run): agents update [^]*$/, '');
      warnings[index] = text;
      meta.set(text, finding);
    }
  }

  /**
   * What an `add` that stopped halfway left in `.claude/.agents-universe/`, the folder that agents-universe alone writes: agents, Skills
   * and rules that no record names. A Skill counts once, and what one wrote into its own recorded folder does not count.
   */
  private static async leftovers(workspace: string, stateDir: string, manifest: LockfileManifest | undefined): Promise<string[]> {
    const folder = stateDirFor(workspace, 'sidecar');
    const own = path.resolve(folder) === path.resolve(stateDir);
    // A record that cannot be read says nothing about the files.
    if (!own ? await fs.pathExists(lockfilePathIn(folder)) : !manifest && await fs.pathExists(lockfilePathIn(folder))) return [];
    const recorded = new Set(own ? Object.keys(manifest?.files ?? {}).map(key => key.split('/').slice(0, 2).join('/')) : []);
    const left: string[] = [];
    for (const kind of ['agents', 'skills', 'rules']) {
      const names = await fs.readdir(path.join(folder, kind)).catch(() => [] as string[]);
      left.push(...names.map(name => `${kind}/${name}`).filter(key => !recorded.has(key)));
    }
    if (left.length === 0) return [];
    const what = left.length === 1 ? '1 agent, Skill or rule in .claude/.agents-universe/ belongs' : `${left.length} agents, Skills or rules in .claude/.agents-universe/ belong`;
    return [`${what} to no install. An earlier release kept such copies and none is used. "agents add" removes the unchanged ones it brings.`];
  }

  /**
   * The roles of an install, each once: the role files that were written, and the listed agents that have none. A bundle may name a
   * role's native file differently from the canonical one (`nativeRoles`).
   */
  private static async countRoles(record: LockfileManifest | undefined): Promise<number> {
    const registry = new RegistryResolver();
    const native = new Map<string, string[]>();
    for (const name of record?.installed?.bundles ?? []) {
      const definition = await registry.getBundle(name).catch(() => null);
      for (const [file, role] of Object.entries(definition?.nativeRoles ?? {})) {
        const canonical = DoctorEngine.roleName(file);
        native.set(canonical, [...(native.get(canonical) ?? []), role]);
      }
    }
    const written = new Set(Object.entries(record?.projections ?? {})
      .filter(([, proj]) => proj.kind === 'role' && proj.host !== 'cline').map(([relPath]) => DoctorEngine.roleName(relPath)));
    const without = (record?.installed?.agents ?? []).map(file => DoctorEngine.roleName(file))
      .filter(agent => !written.has(agent) && !(native.get(agent) ?? []).some(role => written.has(role)));
    return new Set([...written, ...without]).size;
  }

  /**
   * `agents update` leaves a whole bundle as it is when one of its files was changed by hand. So `--force` is offered only there,
   * with every file it writes over; anywhere else the plain command repairs.
   */
  private static async offerForceOnlyWhereHeld(manifest: LockfileManifest, stateDir: string, findings: DoctorFinding[], g: string): Promise<void> {
    const repairable = new Set<FindingKind>(['missing', 'stale', 'edited', 'changed', 'outdated']);
    const held = new Map<string, string[]>();
    const installed = [...(manifest.installed?.bundles ?? []), ...(manifest.installed?.items ?? [])];
    for (const bundle of installed) {
      const files = await heldFiles(manifest, stateDir, bundle, { copyMode: manifest.method === 'copy', leaveHosts: ['cline'] });
      if (files.length > 0) held.set(bundle, files.map(file => file.path));
    }
    for (const finding of findings) {
      if (!finding.kind || !repairable.has(finding.kind) || !finding.item) continue;
      const projection = manifest.projections?.[finding.item];
      const record = manifest.files[finding.item] ?? Object.values(manifest.files).find(file => file.projectedTo?.includes(finding.item!));
      // Only an installed bundle can be named to update: a record keeps the name of the bundle that wrote it, also after its removal.
      const named = finding.fix?.split(' ')[2];
      const owner = [...(projection?.owners ?? []), ...assetOwners(record), ...(named ? [named] : [])].map(ownerName)
        .find(name => installed.includes(name));
      if (!owner) {
        if (named && !named.startsWith('-')) finding.fix = `agents update${g}`;
        continue;
      }
      const writes = held.get(owner);
      const claude = projection?.host === 'claude' ? ' --fanout claude' : '';
      finding.fix = writes ? `agents update ${owner} --force${g}` : `agents update ${owner}${claude}${g}`;
      if (writes) finding.writes = writes;
    }
  }

  /** The name of a role, from the path of an agent file or of its copy. */
  private static roleName(file: string): string {
    return path.posix.basename(file.replace(/\\/g, '/')).replace(/\.(md|yml)$/, '').replace(/^subagent-/, '');
  }

  /**
   * The Bundles, departments and single items that lack files for Claude Code which their own install writes and that no record names: an
   * earlier version never wrote them, or took them out with another Bundle. A file that the user took out still has its record.
   */
  private static async notInstalled(manifest: LockfileManifest): Promise<{ name: string; count: number }[]> {
    const registry = new RegistryResolver();
    const projections = manifest.projections ?? {};
    // A role can have a copy under a former name: that copy counts.
    const written = new Set(Object.values(projections).filter(record => record.host === 'claude').flatMap(record => record.canonical?.replace(/^\.agents\//, '') ?? []));
    const found: { name: string; count: number }[] = [];
    for (const name of [...(manifest.installed?.bundles ?? []), ...(manifest.installed?.items ?? []).map(itemOwner)]) {
      const plan = await planClaudeFor(registry, name, { scope: manifest.scope ?? 'project', registryDir: registry.getRegistryDir(), nativeLane: manifest.nativeLane === true })
        .catch(() => undefined);
      const count = plan?.artifacts.filter(({ canonical, relPath }) => !projections[relPath] && !(canonical && written.has(canonical))).length ?? 0;
      if (count > 0) found.push({ name: ownerName(name), count });
    }
    return found;
  }

  /** The command that writes a copy again. */
  private static repairCommand(owner: string | undefined, host: string | undefined, g: string): string | undefined {
    if (!owner) return undefined;
    // Only the harness that is available can be named to --fanout; every recorded one is inherited without it.
    return host === 'claude' ? `agents update ${ownerName(owner)} --fanout claude${g}` : `agents update ${ownerName(owner)}${g}`;
  }

  /**
   * The files the install records as copies: how many are still there and, under `.claude/` (which the package writes alone), unchanged.
   * A change that no other check has named is added to the warnings, so that the count and the list agree.
   */
  private static async checkInstalledFiles(
    manifest: LockfileManifest,
    stateDir: string,
    warnings: string[],
    meta: Map<string, Partial<DoctorFinding>>,
    g: string
  ): Promise<InstallOverview['files']> {
    const projections = Object.entries(manifest.projections ?? {}).filter(([, proj]) => proj.host !== 'cline');
    // A Claude-only install has no library files to count (ADR 0153): what Claude Code uses are the copies.
    const copies = projections.length > 0 || isSidecarDir(stateDir);
    const base = copies ? workspaceRootOf(stateDir) : stateDir;
    const entries: [string, string | undefined][] = copies
      ? projections.map(([relPath, proj]) => [relPath, proj.hash])
      : Object.keys(manifest.files ?? {}).map(relPath => [relPath, undefined]);
    if (entries.length === 0) return undefined;
    let ok = 0;
    let total = entries.length;
    for (const [relPath, hash] of entries) {
      const bytes = await fs.readFile(path.join(base, relPath)).catch(() => undefined);
      const compared = hash !== undefined && relPath.startsWith('.claude/');
      if (bytes && (!compared || hasHash(bytes, hash!))) {
        ok += 1;
        continue;
      }
      if (warnings.some(warning => warning.includes(relPath))) continue;
      // A Skill that a native Cline workflow of the same name replaces was never written to the store.
      const replaced = /^skills\/([a-z0-9-]+)\/SKILL\.md$/.exec(relPath);
      if (!bytes && replaced && manifest.nativeLanes?.cline === true && manifest.projections?.[`.cline/workflows/${replaced[1]}.md`]) {
        total -= 1;
        continue;
      }
      const fix = `agents update --force${g}`;
      const message = bytes ? `Content drift ${relPath} — edited after installation.` : `Missing installed file ${relPath}.`;
      meta.set(message, { kind: bytes ? 'changed' : 'missing', item: relPath, fix });
      warnings.push(message);
    }
    return { total, ok, compared: entries.every(([relPath, hash]) => hash !== undefined && relPath.startsWith('.claude/')) };
  }

  /** Where the install is and what it holds, from the lockfile and the registry of this release. */
  private static async describeInstall(stateDir: string, record: LockfileManifest | undefined, hosts: string[]): Promise<InstallOverview> {
    const root = workspaceRootOf(stateDir);
    const home = path.resolve(os.homedir());
    const scope: InstallScope = record?.scope ?? (path.resolve(root) === home ? 'global' : 'project');
    const registry = new RegistryResolver();
    const bundles: InstallOverview['bundles'] = [];
    for (const name of record?.installed?.bundles ?? []) {
      const definition = await registry.getBundle(name).catch(() => null);
      const installed = record?.bundleVersions?.[name];
      const current = definition?.version ?? '1.0.0';
      // A bundle may declare no orchestrator and still install one: then the one orchestrator role the record gives this bundle is its lead.
      const leadRoles = Object.entries(record?.projections ?? {})
        .filter(([relPath, proj]) => proj.kind === 'role' && proj.owners?.includes(name) && path.posix.basename(relPath).startsWith('orchestrator-'))
        .map(([relPath]) => DoctorEngine.roleName(relPath));
      const lead = definition?.orchestrator?.replace(/\.md$/, '') ?? (new Set(leadRoles).size === 1 ? leadRoles[0] : undefined);
      const starts = !await inRelease(registry, name, true) ? false : !hosts.includes('claude') || name === 'agent-factory'
        || await fs.pathExists(path.join(root, ClaudeLauncher.coordinatorFile((await registry.leadingBundle(name))?.orchestrator)));
      const workflows = record ? await installedWorkflows(registry, record, name) : [];
      bundles.push({
        name,
        ...(workflows.length > 0 ? { workflows } : {}),
        ...(lead ? { lead } : {}),
        ...(starts ? {} : { starts: false as const }),
        ...(installed && definition && installed !== current ? { newer: current } : {}),
      });
    }
    const installed = !!(record?.installed?.bundles?.length || record?.installed?.agents?.length || record?.installed?.skills?.length);
    const mainLibrary = installed && !isSidecarDir(stateDir);
    const folders = hosts
      .filter(host => isKnownHost(host) && HOST_REGISTRY[host].status !== 'retired' && !(host === 'agents' && mainLibrary))
      .map(host => HOST_REGISTRY[host as AgentHost])
      .map(definition => (definition.projectDir === '.' ? 'AGENTS.md' : `${definition.projectDir}/`));
    let homeBundles: string[] | undefined;
    let homeClaude = false;
    if (path.resolve(root) !== home) {
      const homeState = resolveStateDir('global');
      const other = await fs.readJson(lockfilePathIn(homeState)).catch(() => null) as LockfileManifest | null;
      if (other?.installed?.bundles?.length) {
        homeBundles = other.installed.bundles.map(String);
        homeClaude = recordedHostIds(other).includes('claude');
      }
    }
    return {
      root,
      scope,
      installed,
      hosts,
      folders,
      mainLibrary,
      bundles,
      ...(record?.method ? { method: record.method } : {}),
      ...(record?.nativeLane !== undefined ? { nativeLane: record.nativeLane } : {}),
      definitions: 0,
      mcp: [],
      audited: [],
      ...(homeBundles ? { homeBundles, homeClaude } : {}),
    };
  }
}
