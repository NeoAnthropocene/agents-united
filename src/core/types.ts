export type InstallScope = 'project' | 'global';

/**
 * Effective owners of a tracked asset (`AssetFileMeta` or a projection entry) at READ time.
 *
 * The type documents `owners` as "Absent ⇒ [bundle]", but legacy records store the installing bundle in
 * `bundle` and write `owners: []`. `??` alone does not fall back for those — `[]` is not nullish — so an
 * empty `owners` array read as "owned by nobody": the asset vanished from removal and became permanent
 * residue no `agents remove` could reach. Treat an empty `owners` as absent and fall back to `bundle`.
 *
 * READ-side only. At WRITE time an installer must seed from `existing?.owners` verbatim: `bundle` is who
 * *deployed* a record first, not who *declared* it, so an addon that merely deploys an inherited asset
 * must not be resurrected as its owner (the ownership contract is the Declared Asset Set — see A6 of the
 * lifecycle conformance suite).
 */
export function assetOwners(rec: { owners?: string[]; bundle?: string } | undefined | null): string[] {
  if (!rec) return [];
  const declared = rec.owners ?? [];
  if (declared.length > 0) return declared;
  return rec.bundle ? [rec.bundle] : [];
}

/**
 * Union an owner into a record's effective owners. Never replaces: shared assets are refcounted, so a
 * second bundle installing the same file must add itself alongside the existing owners, not overwrite
 * them (an overwrite silently drops the first bundle's claim and its removal then deletes or strands a
 * file another bundle still needs).
 */
export function mergeAssetOwners(
  rec: { owners?: string[]; bundle?: string } | undefined | null,
  owner: string | undefined
): string[] {
  const owners = assetOwners(rec);
  if (!owner) return owners;
  return owners.includes(owner) ? owners : [...owners, owner];
}
export type InstallMethod = 'symlink' | 'copy';
export type AgentHost = 'agents' | 'gemini' | 'claude' | 'cursor' | 'cline' | 'opencode' | 'codex';

// Backward compatibility alias
export type Scope = InstallScope;

export type BundleTier = 'domain' | 'organization';
export type BundleStatus = 'stable' | 'experimental' | 'under-construction' | 'needs-audit' | 'deprecated';
export const EXECUTION_MODES = ['operational', 'limited-operational', 'brainstorming'] as const;
export type ExecutionMode = typeof EXECUTION_MODES[number];

export interface RequiredMcp {
  name: string;
  purpose?: string;
  optionalForBrainstorming?: boolean;
  /** An optional extra (Plan 035 N1): listed and shown, never counted as missing by the install gate or the doctor. */
  optional?: boolean;
}

export interface BundlePrerequisites {
  requiredMcps?: RequiredMcp[];
  requiredPackages?: string[];
  requiredEnvVars?: string[];
}

export interface BundleModes {
  operational?: string;
  'limited-operational'?: string;
  brainstorming?: string;
}

export interface PrerequisiteItemCheck {
  type: 'mcp' | 'package' | 'env';
  name: string;
  purpose?: string;
  satisfied: boolean;
  status: 'ok' | 'missing' | 'partial';
  details?: string;
  optionalForBrainstorming?: boolean;
  /** Copied from `RequiredMcp.optional`: an unmet optional item does not stop `allSatisfied`. */
  optional?: boolean;
  detectedInHosts?: string[];
  missingInHosts?: string[];
}

export interface PrerequisiteEvaluation {
  bundleName: string;
  tier: BundleTier;
  hasPrerequisites: boolean;
  allSatisfied: boolean;
  operationalPossible: boolean;
  items: PrerequisiteItemCheck[];
  modes?: BundleModes;
}

/** ADR 0014 — declarative caps bounding all inter-agent planning dialogue. */
export interface ConsultationBudget {
  maxPlanningRounds: number;
  maxPeerExchangesPerPair: number;
  summaryWordCap: number;
  maxIterations: number;
}

/** ADR 0014/0015 — declarative planning-loop posture. Mode absent ⇒ 'subagent-first' (backward compat). */
export type PlanningLoopMode = 'subagent-first' | 'planner-orchestrator';

export interface PlanningLoopConfig {
  enabled: boolean;
  mode?: PlanningLoopMode;
  budget?: ConsultationBudget;
  sidekicks?: { max: number };
}

/** An explicit delivery allowlist; absence preserves existing bundle behavior. */
export type BundleHostAvailability = Partial<Record<'antigravity' | 'claude' | 'codex' | 'cursor' | 'opencode', {
  lane: 'native';
  scopes: Array<'workspace' | 'global'>;
}>>;

/** Plan 033 slice 3: the reviewed built-in Claude task role and its required file edges. */
export interface ClaudeSkillBinding {
  version: 1;
  bundle: string;
  skill: string;
  source: string;
  installed: string;
  loadingRole: { kind: 'built-in'; name: 'general-purpose'; context: 'fork'; background: false };
  invocation: string;
  surface: { host: 'claude'; product: 'Claude Code CLI'; scope: 'workspace'; lane: 'native' };
  requiredSupport: string[];
  rule: { source: string; installed: string; consultation: 'before-source-or-draft' };
  reviewedInputs: string[];
}

/** Additional contributor task: native mechanics stay outside the authored shared pair. */
export interface ClaudeContractTaskBinding {
  version: 1;
  bundle: 'agent-factory';
  skill: 'author-contract' | 'author-bundle';
  source: string;
  installed: string;
  loadingRole: ClaudeSkillBinding['loadingRole'];
  invocation: '/author-contract' | '/author-bundle';
  surface: ClaudeSkillBinding['surface'];
  requiredSupport: string[];
  references: Array<{ source: string; installed: string }>;
  reviewedInputs: string[];
}

export interface BundleDefinition {
  name: string;
  version?: string;
  description: string;
  category?: string;
  domain?: string;
  tier?: BundleTier;
  status?: BundleStatus;
  /** ADR 0150: the template for contributors. No list, search or count shows it; its exact name still resolves. */
  internal?: boolean;
  parentBundle?: string;
  recommendedAddons?: string[];
  aliases?: string[];
  orchestrator?: string;
  agents?: string[];
  /** @deprecated ADR 0016: Workflows are unified into `skills`. Preserved for backward compatibility with legacy manifests. */
  workflows?: string[];
  skills?: string[];
  prerequisites?: BundlePrerequisites;
  modes?: BundleModes;
  /** ADR 0014 — opt-in Subagent-First Planning Dialogue Loop (digital-agency first). */
  planningLoop?: PlanningLoopConfig;
  /** ADR 0014 — AstrolabsAI persona → canonical roster role (`.md` stripped) map. */
  personaAliases?: Record<string, string>;
  /**
   * Plan 032 close-out (ADR 0036) — a bundle-scoped native role name: the bundle's canonical agent file (`subagent-<role>.md`) maps to
   * the native role the native lane installs for THIS bundle instead of the role of the same name, so a Tier-2 bundle can have its own
   * team-mode copy of a role it shares with a Tier-1 bundle. Absent for every other bundle; ignored when the lane is off.
   */
  nativeRoles?: Record<string, string>;
  /** Plan 033: optional host/lane/scope delivery allowlist, checked before writes. */
  hostAvailability?: BundleHostAvailability;
  /**
   * Optional bundle-level rule bindings, combined with agent frontmatter `rules:`.
   * Plan 033 declares the contributor attribution rule here; its host binding
   * controls on-demand placement independently of ownership.
   */
  rules?: string[];
}

export interface BundlesManifest {
  $schema?: string;
  version: number;
  bundles: Record<string, BundleDefinition>;
}

/** Plan 033 slice 2: an empty contributor shell is visible but never installable, regardless of its status. */
export function isEmptyContributorBundle(bundle: BundleDefinition): boolean {
  return bundle.domain?.toLowerCase() === 'contributor'
    && !bundle.orchestrator
    && !(bundle.agents?.length)
    && !(bundle.skills?.length)
    && !(bundle.workflows?.length)
    && !(bundle.rules?.length);
}

export interface LockfileAsset {
  hash: string;
  bundle?: string;
  /** Every bundle whose Declared Asset Set contains this file. Absent ⇒ [bundle]. */
  owners?: string[];
  method?: InstallMethod;
  installedAt: string;
  /** Workspace-root-relative paths (forward slashes) of translated copies fanned out
   *  into other host runtimes (e.g. '.claude/agents/x.md', 'AGENTS.md'). Optional so
   *  pre-existing lockfiles without projections remain valid. */
  projectedTo?: string[];
}

export type ProjectionKind = 'role' | 'skill' | 'rule' | 'team-manifest' | 'workflow' | 'bridge' | 'plugin-manifest' | 'plugin' | 'hook';

export interface LockfileProjection {
  host: string;
  kind: ProjectionKind;
  canonical?: string;
  owners: string[];
  hash: string;
  installedAt: string;
  managedMarker: boolean;
}

/**
 * ADR 0018 — the structural shape every compound-lane projector emits
 * (`ClaudeProjector`, `AntigravityProjector`). The installer's compound lane is
 * host-parameterised against this shape, so they share one
 * implementation instead of a copy-paste fork.
 */
export interface PlannedProjectionArtifact {
  kind: ProjectionKind;
  canonical?: string;
  relPath: string;
  content?: string;
  sourceFilePath?: string;
  managedMarker: boolean;
  /**
   * ADR 0018 decision 12 — a **distribution-only** artifact (the opt-in Claude plugin lane).
   * It is deployed and tracked in `lockfile.projections`, but it is never a projection
   * *target*: no `projectedTo` pointer is recorded for it, because its namespace
   * (`.agents/plugins/<bundle>/`) is outside that host's reconcile pass.
   */
  distributionOnly?: boolean;
  /**
   * Plan 032 Phase 8 — a native-only file (no canonical asset it stands for, for example the orchestrator
   * skill) is still declared by the bundle that installs it, so it is refcounted and removed with that bundle.
   */
  ownedByBundle?: boolean;
}

export type ResolvedClaudeCommand = {
  executable: string;
  prefixArgs: string[];
  source: 'env-binary' | 'node-wrapper' | 'path-executable';
};

/**
 * The program an npm `.cmd` shim starts, read from the shim file itself so the host can be spawned
 * directly (no `cmd.exe` in between). `executable` is a native binary or a Node binary; `prefixArgs`
 * is empty for a native binary and holds the absolute script path for Node.
 */
export interface CmdShimTarget {
  executable: string;
  prefixArgs: string[];
}

/** How a host is named in the refusal of a `cmd.exe` shim bridge: its label, and the way out its resolver really accepts. */
export interface CmdShimHost {
  label: string;
  advice: string;
}

/**
 * ADR 0018 decision 11 / Plan 016 decision 12 — the read-only Claude Code probe result.
 * `pluginSupport` is derived from `--help` text only and defaults to `false` when help output is
 * unavailable, so an unverifiable capability is never reported as supported. `agentTeamsExperimental`
 * is true when `--help` names agent teams or when the probed version is at or past the profile's
 * agent-teams floor (`features.agentTeams.since`): the feature is opt-in through
 * `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`, and `--help` on 2.1.289 and 2.1.291 does not mention it.
 */
export interface ClaudeCapabilityReport {
  installed: boolean;
  version?: string;
  command?: ResolvedClaudeCommand;
  pluginSupport: boolean;
  agentTeamsExperimental: boolean;
  /**
   * Whether the probed runtime provides `SubagentHandback` — the subagent hand-off tool the live tools
   * reference dates at Claude Code v2.1.271+ (and only in auto mode). Derived from `--version`, so it
   * reports the version floor rather than attempting to detect the permission mode.
   */
  subagentHandback: boolean;
  /**
   * Plan 032 Phase 7 — what the host profile (`registry/hosts/claude/profile.json`) says about the probed version.
   * Absent when Claude Code is not installed or the profile cannot be read.
   */
  profile?: {
    profileId: string;
    minVersion: string;
    reviewedAgainst: string;
    belowMinimum: boolean;
    newerThanReviewed: boolean;
  };
  diagnostics: string[];
}

/**
 * Plan 029 B6 — the resolved `agy` (Antigravity CLI) invocation. Mirrors `ResolvedClaudeCommand`,
 * minus the npm node-wrapper branch: `agy` ships as a native binary plus `.cmd`/`.bat` shims, so a
 * PATH hit is always either the binary itself or the shell shim routed through `cmd.exe`.
 */
export type ResolvedAgyCommand = {
  executable: string;
  prefixArgs: string[];
  source: 'env-binary' | 'path-executable';
};

/**
 * Plan 029 B6 — the read-only Antigravity CLI capability report.
 *
 * `installed` is a pure "the binary answered `--version` with exit 0" signal (mirroring
 * `ClaudeCapabilityReport`), so an unverifiable runtime is never reported as capable. The three
 * feature flags are derived from `agy --help` text only. `meetsVersionFloor` is reported as data:
 * it names the version on which the `--agent` / `--prompt-interactive` surface was verified live
 * and is deliberately never a launch gate.
 */
export interface AntigravityCapabilityReport {
  installed: boolean;
  version?: string;
  command?: ResolvedAgyCommand;
  /** `--agent <name>` (agent for the current CLI session) is advertised by `agy --help`. */
  agentFlag: boolean;
  /** `-i, --prompt-interactive` is advertised — i.e. an opening prompt CAN be passed. */
  promptInteractive: boolean;
  /** Values advertised for `--mode` (verified live: `accept-edits`, `plan`). */
  modes: string[];
  /** Whether the reported version is at or above the live-verified floor. Informational only. */
  meetsVersionFloor: boolean;
  diagnostics: string[];
}

export interface ProcessRunnerResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  /** The run was stopped because it took longer than `timeoutMs`. */
  timedOut?: boolean;
}

export type ProcessRunner = (
  executable: string,
  args: string[],
  options?: { cwd?: string; env?: Record<string, string>; timeoutMs?: number; /** The program gets an empty input, so that a question in it does not wait. */ closeStdin?: boolean }
) => Promise<ProcessRunnerResult>;

/** One item of ours on its way from the former name: workspace-relative paths, the bytes it had and the bytes it gets. */
export interface CarryOverMove {
  from: string;
  to: string;
  was: string;
  is: string;
  /** A link: it is moved as it is, never read through or rewritten. */
  link?: true;
}

export interface LockfileManifest {
  $schema: string;
  version: number;
  scope?: InstallScope;
  method?: InstallMethod;
  hosts?: AgentHost[];
  /** Runtime ids this install was fanned out to (e.g. ['claude']). Persisted so that
   *  `update` / re-install regenerate projections without the user re-passing --fanout. */
  fanout?: string[];
  installed: {
    bundles: string[];
    agents: string[];
    skills: string[];
    /** ADR 0145: the agents, Skills and workflows that were added on their own, by their full name. Absent when there are none. */
    items?: string[];
    /** @deprecated ADR 0016: Workflows are unified into `skills`. Preserved for backward compatibility with existing lockfiles. */
    workflows?: string[];
  };
  /** ADR 0153: the workflow Skills each installed Bundle brings, its own first, then its parent's. No key for a Bundle without any. */
  bundleWorkflows?: Record<string, string[]>;
  bundleVersions?: Record<string, string>;
  bundleModes?: Record<string, ExecutionMode>;
  files: Record<string, LockfileAsset>;
  /** File-level projection ownership map (keyed by workspace-root-relative POSIX path). */
  projections?: Record<string, LockfileProjection>;
  /**
   * Plan 016 / ADR 0018 decision 12 — the recorded opt-in for the Claude plugin lane.
   *
   * Persisted for the same reason `fanout` is: `agents update` re-runs the installer without the
   * user re-passing `--plugin`, so without this field every update would prune the opted-in
   * `.agents/plugins/<bundle>/.claude-plugin/**` package as a superseded projection. Absent ⇒ the
   * lane was never opted into.
   */
  pluginLane?: boolean;
  /**
   * Plan 032 Phase 7 — the recorded opt-in for the Claude native-package lane: roles with a committed native agent in
   * `registry/hosts/claude/agents/` are installed from it instead of being projected from the canonical asset. Sticky
   * for the same reason as `pluginLane`: `agents update` re-runs the installer without the flag. Absent ⇒ off.
   */
  nativeLane?: boolean;
  /**
   * Plan 032 Phase 8 / ADR 0026 decision 6 — the native-lane opt-in of the other hosts, recorded per host (`cline` stands in records
   * of earlier releases); Claude keeps writing `nativeLane` above, so lockfiles written by earlier releases stay valid. Absent ⇒ off.
   */
  nativeLanes?: { cline?: true; antigravity?: true; codex?: true };
  /** ADR 0156: the folders the Codex install created, from the project root. `remove` deletes only these, and only when empty. */
  createdFolders?: string[];
  /** ADR 0156: the guard of the Codex package. Absent in a record from before the guard. */
  codexGuard?: CodexGuardRecord;
  /**
   * Plan 032 close-out — the `.agents/` store exists only because another host needed it; Antigravity is not a target. Sticky like the lanes.
   * Absent ⇒ the store is an Antigravity library too (every lockfile written before this field existed).
   */
  implicitStore?: true;
  /**
   * The hashes of files we wrote that have no record of their own (the root `AGENTS.md`, roles of a harness without projection records),
   * by workspace-relative path: what tells an edited file from ours when it is written again.
   */
  writtenHashes?: Record<string, string>;
  /** A move from the former name that is not finished yet (`carry-over.ts`); absent once it is. */
  carryOver?: { moves: CarryOverMove[] };
  /**
   * Plan 032 Phase 8 / ADR 0031 addendum — the Antigravity guard hook merged into the user-owned `.agents/hooks.json`: the file
   * (workspace-relative), the canonical hash of the entry agents-universe wrote (ownership proof, and how an older version is recognised),
   * and whether agents-universe created the file (only then may removal delete it). Absent when no guard is registered.
   */
  antigravityHooks?: AntigravityHooksRecord;
  /**
   * Plan 032 Phase 8 / ADR 0032 — the MCP servers merged into the user-owned `.agents/mcp_config.json`: the file, whether agents-universe
   * created the file and the `mcpServers` object (only then may removal delete them), and per server the canonical hash of the entry
   * written (ownership proof, ignoring the user's `disabled` switch) with the bundles that declare it. A key is ours only when it is
   * recorded here. Absent when no server is wired.
   */
  antigravityMcp?: AntigravityMcpRecord;
  /**
   * Plan 023 A (owner D1–D2) — the recorded plain-session guard decision. `{ off: true }` is a
   * remembered "no"; otherwise the settings file (workspace-relative, or absolute for `user`)
   * holding our managed PreToolUse groups, the handler hash that proves ownership, and whether
   * agents-universe created the file (only then may uninstall delete it). Absent ⇒ never decided.
   */
  sessionGuard?: SessionGuardRecord;
  /**
   * Plan 023 B (ADR 0022, D3) — `'sidecar'` when this lockfile lives in the store-less sidecar
   * `.claude/.agents-universe/`. Absent on a store-backed install (the lockfile shape is unchanged).
   */
  storeShape?: 'sidecar';
  /**
   * Plan 024 S4 (owner E2/E4) — the recorded opt-in command-permission preset. `{ off: true }` is
   * a remembered "no"; otherwise the tier, the settings file it was written to (always
   * `.claude/settings.local.json`, workspace-relative), the exact entries this install added
   * (removal is limited to these), and whether agents-universe created the file. Absent ⇒ never
   * decided.
   */
  permissionPreset?: PermissionPresetRecord;
}

/** What an install put into a `.codex/hooks.json`: enough to cut exactly that again. */
export interface CodexHooksRecord {
  /** The one text that was inserted. */
  piece: string;
  made: Array<'file' | 'hooks' | 'PreToolUse'>;
}

/** ADR 0156: the guard of the Codex package. Its script is an entry of `projections`. */
export interface CodexGuardRecord {
  hooks: CodexHooksRecord;
  /** The hook group as it was recorded, so that an entry of an earlier version is still recognised. */
  group: Record<string, unknown>;
  /** The switch of the script's first line. */
  everySession: boolean;
}

/** What stands at a path that the Codex guard writes to, as it was read before the plan. */
export type CodexPlace = { kind: 'nothing' } | { kind: 'file'; bytes: Buffer } | { kind: 'link' } | { kind: 'folder' };

/** What `doctor` finds about the Codex guard; `healthy` stands alone. */
export type CodexGuardState =
  | 'healthy' | 'not-installed' | 'script-changed' | 'script-missing' | 'script-blocked' | 'script-link' | 'script-unfinished' | 'entry-edited' | 'entry-missing' | 'entry-elsewhere' | 'entry-doubled' | 'unreadable';

/**
 * What Codex's app server says about the trust in our guard. `off`: it does not run, by the user's own switch. `changed`: the
 * hooks file that Codex reads does not hold our guard as we install it. `other-script`: the hook would run the script of a folder
 * above the project, which is not ours; `agents start` says this one, Codex's answer does not.
 */
export type CodexGuardTrust = 'trusted' | 'off' | 'untrusted' | 'missing' | 'changed' | 'unknown' | 'other-script';

/** What `agents start` hands to Codex: its program, and one argument with the first message after that program's own. */
export interface CodexStartPlan {
  executable: string;
  args: string[];
  cwd: string;
}

/** The answer of the checks before a start: the plan and what to say first, or why nothing is started. */
export type CodexStartAnswer =
  | { ok: true; plan: CodexStartPlan; said: string[] }
  | { ok: false; lines: string[] };

export type PermissionPresetRecord =
  | { off: true }
  | { tier: 'verify' | 'build'; file: string; entries: string[]; createdFile: boolean };

/**
 * `scriptHash`: the content hash of the session guard's script file (`.claude/hooks/agents-universe-session-guard.js` beside the settings
 * file) as this install wrote it, so a later version can tell an earlier text of ours from a hand edit. Absent in a lockfile written before the
 * script moved out of the settings entry (ADR 0068, addendum of 2026-11-18).
 */
export type SessionGuardRecord =
  | { off: true }
  | { file: string; handlerHash: string; createdFile: boolean; scriptHash?: string };

export interface AntigravityHooksRecord {
  file: string;
  entryHash: string;
  createdFile: boolean;
}

export interface AntigravityMcpRecord {
  file: string;
  createdFile: boolean;
  createdKey: boolean;
  servers: Record<string, { entryHash: string; owners: string[] }>;
}

export type VersionDriftStatus = 'up-to-date' | 'outdated' | 'modified';

export interface InstalledPackageRecord {
  id: string; // unique identifier, e.g. "software-engineering@project:agents"
  name: string;
  type: 'bundle' | 'agent' | 'skill' | 'workflow';
  scope: InstallScope;
  host: AgentHost;
  targetDir: string;
  displayLocation: string; // e.g. "./.agents" or "~/.agents"
  installedVersion: string;
  upstreamVersion: string;
  driftStatus: VersionDriftStatus;
  method?: InstallMethod;
  fileCount: number;
  title?: string;
  description?: string;
  fanout?: string[];
  projections?: string[];
}

export interface ScannedLocationSummary {
  scope: InstallScope;
  targetDir: string;
  displayLocation: string;
  packageCount: number;
  fanout: string[];
}

export interface PackageInventory {
  records: InstalledPackageRecord[];
  bundles: InstalledPackageRecord[];
  standaloneItems: InstalledPackageRecord[];
  targetDirs: string[];
  scannedScopes?: InstallScope[];
  scannedLocations?: ScannedLocationSummary[];
}

export interface InventoryOptions {
  scope?: InstallScope;
  global?: boolean;
  hosts?: AgentHost[];
  target?: string | string[];
  targetDir?: string;
  cwd?: string;
}

export interface UpdateOptions {
  scope?: InstallScope;
  global?: boolean;
  hosts?: AgentHost[];
  target?: string | string[];
  targetDir?: string;
  force?: boolean;
  /** `--follow-links`: the user's own folder links that lead out of the workspace are followed. Never read from a file of the project. */
  followLinks?: boolean;
  dryRun?: boolean;
  yes?: boolean;
  cwd?: string;
  /** Fan the canonical store out into these runtimes during the update re-install
   *  (e.g. to add copies for a harness to a bundle originally installed without fanout). */
  fanout?: string[];
  /**
   * The settings-level session guard (Claude lane): `false` removes our entries from the settings file and records the guard as off,
   * `true` turns it on where it was (project settings when it never was), a variant names the file. Absent: the recorded decision stands.
   * Applied on its own before any re-install, so it works when the re-install is skipped. It reaches only the lockfiles of the scope the
   * command addresses (project without `global`, global with it); a lockfile of the other scope is left as it was and the notes say so.
   */
  sessionGuard?: 'project' | 'local' | 'user' | boolean;
  /** Harnesses whose copies this run leaves as they are; their record stays. */
  leaveHosts?: string[];
  /** `--native` / `--no-native` of `update`: Claude Code only, and for a whole install. */
  claudeNativeLane?: boolean;
  /** Move a Claude Code install with no recorded choice to the native package. */
  moveToNative?: boolean;
}

export interface UpdateCheckItem {
  record: InstalledPackageRecord;
  hasUpdate: boolean;
  installedVersion: string;
  upstreamVersion: string;
  reason?: string;
  /** This release no longer has it, so it is never updated. */
  notInRelease?: true;
}

export interface UpdateCheckReport {
  items: UpdateCheckItem[];
  outdatedCount: number;
  upToDateCount: number;
  totalCount: number;
  scannedScopes?: InstallScope[];
  scannedLocations?: ScannedLocationSummary[];
}

export interface UpdateResult {
  updated: InstalledPackageRecord[];
  skipped: Array<{ record: InstalledPackageRecord; reason: string }>;
  targetDirs: string[];
  dryRun: boolean;
  projections: ProjectionInfo[];
  /** Lines the user reads last: what the Codex guards still need from them. */
  closing?: string[];
  /**
   * What the session guard step (`--session-guard` / `--no-session-guard`) has to say; absent when it did not run. One line per lockfile
   * examined, starting `Changed:` or `Left as it was:` and naming the lockfile, then any warnings.
   */
  sessionGuardNotes?: string[];
  /** A Codex script that the user changed kept another switch than the asked one. */
  codexSwitchKept?: boolean;
  /** How many lockfiles the session guard step changed (0 when it matched nothing); absent when it did not run. */
  sessionGuardChanged?: number;
  /** Bundles whose install holds copies of a harness that was left as it is (`leaveHosts`). */
  left?: string[];
  /** Recorded Bundles and items that this release no longer has: left as they are. */
  notInRelease?: Array<{ name: string; scope: InstallScope }>;
  leftBeside?: Array<{ name: string; scope: InstallScope; others: string[] }>;
  /** Bundles whose Claude Code install had no recorded choice and now uses the native package (`moveToNative`). */
  movedToNative?: string[];
  /** Why such an install stayed on translated copies instead. */
  heldFromNative?: string[];
}

/** What one session guard step did to a lockfile and its settings file (installer-internal; `applySessionGuardChoice` turns it into notes). */
export interface SessionGuardStep {
  /** `off`: the choice was "no"; `on`: a guard was written; absent: nothing was done. */
  choice?: 'off' | 'on';
  /** The settings file the step worked on, as an absolute path. */
  file?: string;
  /** True when that file is the user settings file (shared by every project). */
  userFile?: boolean;
  /** Off: our entries were removed from the file. */
  removed?: boolean;
  /** On: what the merge did. */
  merge?: 'created' | 'merged' | 'unchanged' | 'modified' | 'skipped-invalid' | 'script-edited' | 'move-refused';
  /** A refused move whose target could not be put back to its earlier content: it may hold what the merge wrote. */
  notRestored?: boolean;
  /** On: what happened to the script file (`created` and `renewed` are changes; `modified`: a file edited by hand sits there and nothing was wired). */
  script?: 'created' | 'renewed' | 'unchanged' | 'modified';
  warnings: string[];
}

/** The outcome of applying a session guard choice to one lockfile. */
export interface SessionGuardChoiceResult {
  changed: boolean;
  notes: string[];
}


export interface InstallOptions {
  scope?: InstallScope;
  global?: boolean;
  method?: InstallMethod;
  symlink?: boolean;
  copy?: boolean;
  hosts?: AgentHost[];
  target?: string | string[];
  yes?: boolean;
  force?: boolean;
  /** `--follow-links`: the user's own folder links that lead out of the workspace are followed. Never read from a file of the project. */
  followLinks?: boolean;
  /** Set by an update: `force` is its own and not the user's, so what the user edited stays. */
  keepEdited?: boolean;
  dryRun?: boolean;
  targetDir?: string;
  /** Host ids to project the canonical `.agents/` store into (validated against
   *  HOST_REGISTRY; only `projectionCapable` hosts are honored). */
  fanout?: string[];
  /** Execution mode for organization bundles with prerequisites */
  mode?: ExecutionMode;
  /** Allow installation even if prerequisites are missing */
  allowMissingPrereqs?: boolean;
  /** Allow installation of bundles marked as under-construction */
  allowUnderConstruction?: boolean;
  /**
   * ADR 0018 decision 12 / Plan 016 decision 13 — opt-in **Claude plugin lane**: also emit the
   * distribution-only package (`.agents/plugins/<bundle>/.claude-plugin/plugin.json` + `agents/`)
   * for `claude --plugin-dir`. Claude lane only; the plan is byte-identical to today when absent.
   */
  pluginLane?: boolean;
  /**
   * Plan 032 Phase 7 — opt-in native-package lane (`agents add --native`): install the committed native agent for each
   * role that has one. Claude lane only; `false` turns a recorded choice off, an omitted flag inherits it.
   */
  nativeLane?: boolean;
  /**
   * Plan 032 close-out — `true` when the `.agents/` store was only added for another host (for example the Claude plugin lane) and Antigravity was
   * not asked for; `false` when it was (`-t agents`, the default, or `--canonical-store`). An implicit store gets no Antigravity native lane,
   * and the workflow Skills that a recorded native workflow replaces stay out of it. Omitted ⇒ inherit the recorded choice.
   */
  implicitStore?: boolean;
  /** The `.agents/` library was asked for (`--canonical-store`); read by the availability check of restricted bundles. */
  canonicalStore?: boolean;
  /**
   * Plan 023 A — guard plain Claude sessions too: `project` (.claude/settings.json), `local`
   * (.claude/settings.local.json), `user` (~/.claude/settings.json, explicit only), or `false`
   * (remembered "no"). Omitted ⇒ inherit the lockfile decision. Claude lane only.
   */
  sessionGuard?: 'project' | 'local' | 'user' | false;
  /**
   * Plan 024 S4 (owner E2/E4) — opt-in command-permission preset: `verify` (fixed read/test
   * commands only) or `build` (adds npm install/run/test — must be requested explicitly). Written
   * ONLY to `.claude/settings.local.json`, never the shared `.claude/settings.json`, and never for
   * a global install. `false` records a remembered "no". Omitted ⇒ inherit the lockfile decision
   * (absent decision ⇒ off). A host with no verified renderer yet (anything but Claude today)
   * reports "not supported" instead of writing a guessed file.
   */
  permissionPreset?: 'verify' | 'build' | false;
  /**
   * Plan 023 B (ADR 0022, D4) — where the machine state lives when no `targetDir` is given:
   * `'sidecar'` (store-less Claude-only install) or `'store'` (`.agents/`). Decided by
   * `planInstallTargets`; an existing store always wins, and a store-requiring install moves an
   * existing sidecar into `.agents/`. Omitted ⇒ discover (existing store > existing sidecar > store).
   */
  storeShape?: 'store' | 'sidecar';
  /** Harnesses whose copies this run leaves as they are; their record stays. */
  leaveHosts?: string[];
  /** `--native` / `--no-native` for Claude Code alone; unset follows `nativeLane`, then the record. */
  claudeNativeLane?: boolean;
  /** What a Claude Code install with no recorded choice and no flag gets. The commands set it; the engine alone installs translated copies. */
  claudeNativeDefault?: boolean;
}

export interface ProjectionInfo {
  host: string;
  path: string;
  kind?: ProjectionKind;
  warnings: string[];
}

export interface UninstallOptions {
  scope?: InstallScope;
  global?: boolean;
  hosts?: AgentHost[];
  target?: string | string[];
  yes?: boolean;
  force?: boolean;
  /** `--follow-links`: the user's own folder links that lead out of the workspace are followed. Never read from a file of the project. */
  followLinks?: boolean;
  dryRun?: boolean;
  targetDir?: string;
}

export interface ResolvedAssets {
  targetBundle?: string;
  agents: string[];
  skills: string[];
  workflows: string[];
  rules: string[];
  /** The Bundles of a department that were left out because they are under construction. */
  leftOut?: string[];
}

export interface SearchOptions {
  domain?: string;
  type?: 'bundle' | 'agent' | 'skill' | 'workflow';
}

export interface SearchResults {
  bundles: BundleDefinition[];
  agents: string[];
  skills: string[];
  workflows: string[];
}

export type ModelTier = 'inherit' | 'pro' | 'flash';
export type ReasoningEffort = 'low' | 'medium' | 'high';
export type PermissionMode = 'acceptEdits' | 'requestReview' | 'strict' | 'readOnly';
export type CommandExecutionPolicy = 'auto' | 'ask' | 'never';

export interface AgentHook {
  matcher: string;
  action: string;
}

export interface AgentFrontmatter {
  name: string;
  version?: string;
  type?: 'orchestrator' | 'subagent';
  description?: string;
  model?: ModelTier;
  effort?: ReasoningEffort;
  permissionMode?: PermissionMode;
  commandExecutionPolicy?: CommandExecutionPolicy;
  mainAgent?: boolean;
  subagent?: boolean;
  inheritCustomizations?: boolean;
  rules?: string[];
  tools?: string[];
  hooks?: Record<string, AgentHook[]>;
}

export interface SkillMetadata {
  author?: string;
  version?: string;
  icon?: string;
  source?: string;
  license?: string;
}

export interface SkillFrontmatter {
  name: string;
  description: string;
  'disable-slash-command'?: boolean;
  disableSlashCommand?: boolean;
  invocation?: 'user-only' | 'model-only';
  activation?: { paths: string[] };
  tools?: { allow: { script: string }[] };
  arguments?: string[];
  argumentHint?: string;
  run?: 'isolated';
  liveContext?: string[];
  metadata?: SkillMetadata;
}

/**
 * agent-plugins.org v1.0.0 Agent Plugin manifest (`plugin.json`) written at the root
 * of `.agents/plugins/<bundle>/`. It makes the package portable to
 * Agent Plugins-conforming clients.
 */
export interface AgentPluginManifest {
  $schema: string;
  name: string;
  version: string;
  description: string;
}

/** ADR 0018 — how one canonical feature is treated when projected into a host dialect. */
export type LedgerDisposition = 'mapped' | 'approximated' | 'degraded' | 'unsupported';

/** ADR 0018 decision 9 — a recorded disposition; a drop without one is a hard error. */
export interface TranslationLedgerEntry {
  feature: string;
  host: string;
  disposition: LedgerDisposition;
  rationale: string;
}
/**
 * Plan 016 decision 13 / ADR 0018 decision 12 — the Anthropic Claude Code plugin manifest
 * (`.claude-plugin/plugin.json`), consumed via `claude --plugin-dir`. The field set is the
 * documented seven; `author`/`homepage`/`repository`/`license` are emitted as empty strings
 * because `BundleDefinition` (and `registry/bundles.json`) declares no such metadata — the
 * keys stay present for schema completeness rather than being invented, and the manifest
 * stays deterministic across project and global installs.
 */
export interface ClaudePluginManifest {
  author: string;
  description: string;
  homepage: string;
  license: string;
  name: string;
  repository: string;
  version: string;
}



/**
 * ADR 0018 — the pure-data description of the Claude Code dialect that the Claude lane renders
 * against. Plan 017 (ADR 0019) lifts this shape into the shared `HostDialectSpec` so additional
 * hosts are added as data rather than as hand-wired translators.
 */
export interface ClaudeDialect {
  id: 'claude';
  nameRegex: RegExp;
  /** Canonical frontmatter tool token -> Claude tool name. */
  toolVocabulary: Record<string, string>;
  /** Canonical tool token -> Claude phrase used when rewriting prompt prose. */
  bodyToolVocabulary: Record<string, string>;
  /** Canonical command tokens -> host renderings (Plan 020 note 7 command bindings). */
  commandVocabulary: Record<string, string>;
  /** Canonical permissionMode -> Claude permissionMode. */
  permissionModeMap: Record<string, string>;
  /** Canonical model tier -> Claude model. */
  modelMap: Record<string, string>;
  /**
   * Model applied when the canonical declares `inherit` (ADR 0018 decision 7 as amended 2026-09-22):
   * coordinators and specialists get an explicit posture instead of inheriting the session model.
   */
  roleModelDefaults: { coordinator: string; specialist: string };
  /** Effort applied when the canonical does not declare one (coordinator vs specialist posture). */
  roleEffortDefaults: { coordinator: string; specialist: string };
  /**
   * Canonical body sections replaced wholesale with a host-native rendering (ADR 0018 decision 8).
   *
   * Tool-name rewriting alone cannot rescue a section that describes *another host's* routing (Antigravity's
   * `language_server.exe` limitation, another host's delegation tools): the words rewrite but the meaning does
   * not. Each entry replaces the matched heading's whole section with prose the target host can act on.
   * This is a rendering, not a feature drop, so it carries no ledger disposition.
   */
  bodySectionOverrides: Array<{ heading: RegExp; replacement: string }>;
  budgets: { skillDescriptionChars: number; agentDescriptionTokens: number };
  maxRuleLines: number;
}

/**
 * ADR 0021 decision 9 — Translation Ledger dispositions survive as delta classifications;
 * a Declared Delta is an audited host-specific deviation ABOVE the Contract Floor.
 */
export type DeltaDisposition = LedgerDisposition;
export type DeclaredDelta = TranslationLedgerEntry;

/**
 * Plan 021 (ADR 0021) — the tool-free definition of what an agent IS: identity, mission,
 * scope boundaries, structured output contract, safety rules, and tool-neutral behavioural
 * invariants. Authored in `registry/core/*.core.md`; contains zero host tool names,
 * command names, or host mechanics (decision 1).
 */
export interface SemanticCore {
  identity: string;
  mission: string;
  scope_boundaries: string;
  output_contract: string;
  safety: string;
  invariants: string[];
  /** Plan 032 Phase 5 — host-neutral capability classes this role needs (optional for legacy cores). */
  capabilities?: CapabilityClass[];
}

/** ADR 0045 — a core reference and permitted host-neutral affordances, not runtime grants. */
export interface SubagentContract {
  definition: string;
  workflows: string[];
  skills: string[];
  hooks: string[];
}

/** Read-only shared validation, independent of native profiles and delivery. */
export interface SharedPairCheckInput {
  registryDir: string;
  definition: string;
  /** The canonical agent the pair stands for; when given, the core must carry its guardrails and numbered directives (ADR 0072). */
  canonicalFile?: string;
}

export interface SharedPairCheckResult {
  valid: boolean;
  kind: 'deterministic';
  definition: string;
  files: Array<{ path: string; sha256: string }>;
  findings: string[];
  delivery: 'unverified';
  quality: 'pending';
  live: 'unverified';
}

/** Contributor validation inputs; host mechanics remain outside SubagentContract. */
export interface FactoryCheckInput {
  registryDir: string;
  definition: string;
  host: string;
  artifactPath?: string;
  loading?: 'subagent' | 'main';
  requiredSkills?: string[];
  /** The canonical agent the pair stands for; default `<registry>/agents/<definition>.md` when it exists (ADR 0072). */
  canonicalFile?: string;
  /** The candidate's invariant coverage file (ADR 0072). */
  coverageFile?: string;
}

export interface FactoryCheckResult {
  ok: boolean;
  kind: 'deterministic';
  findings: string[];
  quality: 'pending';
  live: 'unverified';
}

/** Plan 033: host-owned delivery mechanics; never part of the four-field Subagent Contract. */
export interface ClaudeFactoryRoleBinding {
  name: string;
  definition: string;
  contract: string;
  source: string;
  installed: string;
  loading: 'subagent' | 'main';
  skills: string[];
  guard: 'destructive' | 'read-only';
}

/** Installed receipt and complete checked closure for the one native factory main. */
export interface ClaudeFactoryMainSelection {
  kind: 'factory-native';
  name: 'orchestrator-agent-factory';
  installed: '.claude/agents/orchestrator-agent-factory.md';
  receipt: '.claude/skills/coordinate-artifact/assets/claude-binding.json';
  checked: Array<{ path: string; hash: string }>;
}

interface ClaudeFactoryBindingBase {
  version: 1;
  bundle: 'agent-factory';
  source: string;
  installed: string;
  surface: { host: 'claude'; product: 'Claude Code CLI'; scope: 'workspace'; lane: 'native' };
  invocation: string;
  roles: ClaudeFactoryRoleBinding[];
  hooks: Array<{ id: string; kind: 'destructive' | 'read-only' }>;
  requiredSupport: string[];
  references: Array<{ source: string; installed: string }>;
  requiredInstalled: string[];
  reviewedInputs: string[];
}

/** Only the coordinator declares the three fixed worker dependencies, in workflow order. */
export type ClaudeFactoryBinding = ClaudeFactoryBindingBase & (
  { skill: 'realize-artifact' | 'evaluate-artifact' | 'sync-host' }
  | { skill: 'coordinate-artifact'; requiredRoles: ['factory-realizer', 'factory-evaluator', 'factory-sync'] }
);

/** Plan 021 gate 4 — conformance input: what the realization binds, adds, and declares. */
export interface ValidateDeclaredDeltasInput {
  realization: { boundInvariants: string[]; aboveFloorScope: string[] };
  core: SemanticCore;
  deltas: DeclaredDelta[];
}

/**
 * The per-host dialect spec: the Plan 017 codex fields (the vocabulary surface) and a `deltaRegistry` reference. One spec per host;
 * host churn is a one-host data PR. (The created lane's `capabilityProfile` and `invariantBindings` went with it, ADR 0037.)
 */
export interface HostDialectSpec {
  id: string;
  fields: Record<string, 'keep' | 'map' | 'drop'>;
  toolVocabulary: Record<string, string>;
  bodyToolVocabulary: Record<string, string>;
  commandVocabulary: Record<string, string>;
  features: Record<string, boolean | string>;
  budgets: { skillDescriptionChars: number; agentDescriptionTokens: number };
  nameRules: { pattern: string; subagentPrefixPolicy: string };
  launcher: { flags: string[]; notes: string };
  markerProfile: string;
  deltaRegistry: string;
}

/**
 * Plan 032 Phase 5 / ADR 0025 decision 8 — host-neutral capability classes. A role in
 * `registry/core/` declares classes, never tool names; each host's `tool-policy.json` maps a
 * class to that host's native tools. The first fifteen are the ADR's list (`schedule` is spelled
 * `scheduling` because core files may not contain the forbidden token `schedule`); the last seven
 * cover native tools the ADR list leaves unclassified.
 */
export type CapabilityClass =
  | 'read'
  | 'search'
  | 'code-intel'
  | 'edit'
  | 'shell'
  | 'background-monitor'
  | 'web'
  | 'delegate'
  | 'workflow'
  | 'scheduling'
  | 'ask-user'
  | 'notify'
  | 'worktree'
  | 'report'
  | 'handback'
  | 'artifacts'
  | 'skill'
  | 'messaging'
  | 'task-tracking'
  | 'plan'
  | 'mcp-discovery'
  | 'meta';

/** Plan 032 Phase 5 — where a tool exists depends on more than the version. */
export type ToolConditionKind = 'platform' | 'model' | 'provider' | 'version' | 'setting' | 'plan' | 'surface' | 'dependency';

export interface ToolCondition {
  kind: ToolConditionKind;
  detail: string;
  /** Host docs library snapshot the condition comes from, e.g. `pages/tools/tools-reference.md#glob-tool-behavior`. */
  source: string;
}

export type SubagentAvailability = 'available' | 'never' | 'conditional';

export interface ToolCatalogEntry {
  name: string;
  class: CapabilityClass;
  /** Whether a subagent can hold the tool at all (`never`: withheld from every subagent). */
  subagents: SubagentAvailability;
  /** Whether a background subagent keeps the tool (background is the default subagent mode). */
  backgroundSubagent: boolean;
  /** Can change files, processes or external state (a read-only class may contain none). */
  mutating: boolean;
  /** The host documents a replacement (for example `TaskOutput`, replaced by `Read` on the task's output file): never granted. */
  deprecated?: boolean;
  conditions: ToolCondition[];
}

export interface ToolClassSummary {
  description: string;
  grantable: boolean;
  /** Tools of this class, catalog order. */
  tools: string[];
}

export interface ToolPolicy {
  host: string;
  profile: string;
  semantics?: string;
  catalog: ToolCatalogEntry[];
  classes: Record<CapabilityClass, ToolClassSummary>;
}

export interface ToolGrant {
  tools: string[];
  dropped: Array<{ tool: string; reason: string }>;
}

export interface HostProfile {
  host: string;
  profileId: string;
  version: string;
  minVersion: string;
  reviewedAgainst: string;
  /** Changelog section whose baseline `version` and `reviewedAgainst` pin to (for example `CLI`); the unsectioned changelog when absent. */
  reviewedSection?: string;
  library: string;
  toolPolicy: string;
  /** Version-floor profile of the legacy projection lane, for hosts that have one (Claude). */
  legacyProfile?: string;
  semantics?: string;
  artifacts: {
    agent: { path: string; requiredKeys: string[]; allowedKeys: string[] };
    skill: { path: string; allowedKeys: string[]; portableKeys: string[] };
    hook: { events: string[]; handlerTypes: string[]; registerAt: string[] };
    plugin: { manifestKeys: string[]; ignoredAgentKeys: string[]; layout: Record<string, string> };
    mcp: { scopes: string[]; transports: string[] };
    permissions: { modes: string[] };
  };
  /** `since` is the first host version that has the feature, where the live docs date it. */
  features: Record<string, { status: string; note: string; since?: string }>;
  /** Skills the host does not install: its projection leaves them out and an update prunes an earlier copy (Plan 036 S1b). Absent when there are none. */
  unsupportedSkills?: UnsupportedSkill[];
}

/** A skill a host profile lists as one the host does not install: written for another host, so it would send the model to a tool this host lacks. */
export interface UnsupportedSkill {
  /** The skill folder under `registry/skills`. */
  name: string;
  /** The date (YYYY-MM-DD) from which the host leaves it out. */
  since: string;
  /** Why the host cannot use it, naming what it relies on. */
  rationale: string;
}

/** Current Claude retrospective reader models; historical script aliases remain public. */
export interface ClaudeSessionToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  at: string;
  isError?: boolean;
  result?: string;
  /** The id of the model response that issued the call: two calls with one id were issued together, before either result was read. */
  messageId?: string;
}

export interface ClaudeSessionReceived {
  from: string;
  at: string;
  kind: string;
  text: string;
}

/** One report attempt: a final assistant text, or a SubagentHandback call with the state of the host's matching result. Submission order is record order. */
export interface ClaudeSessionReportEvidence {
  source: 'assistant-text' | 'subagent-handback';
  text: string;
  at: string;
  toolUseId?: string;
  /** Hand-back only: `pending` has no matching result, `accepted` a non-error result with boolean success true, `rejected` an error or success false, `unknown` anything else. */
  state?: 'pending' | 'accepted' | 'rejected' | 'unknown';
}

export interface ClaudeSessionAgentRecord {
  name: string;
  isLead: boolean;
  customAgentType?: string;
  taskKind?: string;
  teamName?: string;
  permissionMode?: string;
  metaModel?: string;
  models: string[];
  calls: ClaudeSessionToolCall[];
  received: ClaudeSessionReceived[];
  finalText: string;
  /** Every report attempt in submission order. Absent on a record built by hand; `finalText` keeps its meaning of the latest assistant text. */
  reports?: ClaudeSessionReportEvidence[];
  firstPrompt: string;
}

export interface ClaudeSession {
  sessionId: string;
  cwd?: string;
  version?: string;
  agentSetting?: string;
  permissionMode?: string;
  startedAt?: string;
  endedAt?: string;
  prompts: number;
  cost?: { totalCostUSD: number; totalAPIDurationMs?: number; totalDurationMs?: number; byModel: Record<string, { inputTokens: number; outputTokens: number; cacheReadInputTokens: number; costUSD: number }> };
  agents: ClaudeSessionAgentRecord[];
}

export type ClaudeSessionVerdict = 'seen' | 'not seen' | 'violation' | 'not applicable';

export interface ClaudeSessionFinding {
  id: string;
  title: string;
  verdict: ClaudeSessionVerdict;
  evidence: string[];
}

export interface ClaudeSessionAnalysis {
  session: ClaudeSession;
  findings: ClaudeSessionFinding[];
}

export interface ClaudeSessionAnalysisOptions {
  roleEvidence?: 'legacy' | 'unavailable';
}

export interface SessionReportFile {
  path: string;
  kind: 'lead' | 'subagent' | 'metadata';
  bytes: number;
  sha256: string;
}

export interface SessionReportDiagnostic {
  path: string;
  kind: 'partial-tail' | 'ignored-records' | 'unmatched-metadata' | 'missing-subagents';
  line?: number;
  count?: number;
}

export interface SessionReportInput {
  lead: string;
  files: SessionReportFile[];
  completeness: 'complete' | 'partial';
  diagnostics: SessionReportDiagnostic[];
}

export interface SessionReportResult {
  version: 1;
  host: 'claude';
  input: SessionReportInput;
  analysis: ClaudeSessionAnalysis;
  limits: string[];
}

export interface SessionReportTrimResult {
  version: 1;
  host: 'claude';
  operation: 'trim';
  input: SessionReportInput;
  output: SessionReportInput;
  limits: string[];
}

/** Plan 033 P8a: the deterministic Skill QA command (`agents skill-check`); policy and corpus are pinned in skill-check.ts. */
export type SkillCheckCheckId = 'metadata' | 'contract' | 'layout' | 'portability' | 'licence' | 'frozen-corpus';
/** Plan 033 P9: the maintainer-approved authorship policies of `agents skill-check`; the exported list is `SKILL_CHECK_POLICIES` in skill-check.ts. */
export type SkillCheckPolicy = 'agents-universe-original' | 'private-owner' | 'adapted-source';
export type SkillCheckStatus = 'passed' | 'failed' | 'unavailable';
export type SkillCheckGateStatus = SkillCheckStatus | 'not-run';
export type SkillCheckCode =
  | 'USAGE' | 'POLICY_UNSUPPORTED' | 'INPUT_UNAVAILABLE' | 'CORPUS_MISMATCH' | 'CANDIDATE_DRIFT' | 'OUTPUT_LIMIT'
  | 'FRONTMATTER_INVALID' | 'ORIGINAL_POLICY' | 'PRIVATE_POLICY' | 'ADAPTED_POLICY' | 'CONTRACT' | 'LAYOUT' | 'PORTABILITY' | 'LICENCE'
  | 'TEMPLATED' | 'STUB' | 'PATH_UNSAFE' | 'INPUT_LIMIT';

export interface SkillCheckFinding {
  code: SkillCheckCode;
  path: string | null;
  message: string;
}

export interface SkillCheckMeasure {
  lines: number;
  templatedLines: number;
  share: number;
  extraFiles: number;
  thirdParty: boolean;
  verdict: 'ok' | 'templated' | 'stub';
}

export interface SkillCheckGate {
  id: SkillCheckCheckId;
  status: SkillCheckGateStatus;
  reason: string | null;
  measure: SkillCheckMeasure | null;
  findings: SkillCheckFinding[];
}

export interface SkillCheckInventoryItem {
  path: string;
  kind: 'file';
  bytes: number;
  sha256: string;
}

export interface SkillCheckInput {
  /** Absolute path of the candidate Skill folder. */
  artifact?: string;
  /** Absolute path of the reviewed frozen boilerplate corpus (its bytes must hash to the pinned value). */
  corpus?: string;
  /** One of `agents-universe-original`, `private-owner` or `adapted-source`; anything else is refused as `POLICY_UNSUPPORTED`. */
  policy?: string;
  /** Test seam: called once, after every gate ran and before the final byte readback. */
  seam?: { beforeReadback?: () => void };
}

export interface SkillCheckResult {
  version: 1;
  kind: 'deterministic';
  status: SkillCheckStatus;
  policy: string | null;
  artifact: string | null;
  corpus: { path: string | null; sha256: string | null; expectedSha256: string };
  candidateDigest: string | null;
  inventoryComplete: boolean;
  findingsComplete: boolean;
  inventory: SkillCheckInventoryItem[];
  checks: SkillCheckGate[];
  findings: SkillCheckFinding[];
  quality: 'pending';
  live: 'unverified';
  acceptedDraft: false;
}

/** ADR 0082: the deterministic rule command (`agents rule-check`); the checks live in rule-check.ts. */
export type RuleCheckCheckId = 'name' | 'size' | 'encoding' | 'budget' | 'front-matter' | 'structure' | 'managed-marker' | 'claude-render';
export type RuleCheckStatus = 'passed' | 'failed' | 'unavailable';
export type RuleCheckGateStatus = 'passed' | 'failed' | 'not-run';
export type RuleCheckCode =
  | 'USAGE' | 'INPUT_UNAVAILABLE'
  | 'NAME' | 'SIZE' | 'ENCODING' | 'BUDGET' | 'FRONT_MATTER' | 'STRUCTURE' | 'MANAGED_MARKER' | 'RENDER_CHANGE';

export interface RuleCheckFinding {
  code: RuleCheckCode;
  /** The checked file's path, or null for a usage finding (no file was named well enough to report). */
  path: string | null;
  message: string;
}

export interface RuleCheckGate {
  id: RuleCheckCheckId;
  status: RuleCheckGateStatus;
  reason: string | null;
  findings: RuleCheckFinding[];
}

export interface RuleCheckInput {
  /** Absolute path of one canonical rule `.md` file. */
  artifact?: string;
}

export interface RuleCheckResult {
  version: 1;
  kind: 'deterministic';
  status: RuleCheckStatus;
  artifact: string | null;
  /** Lines counted the way the Claude projector counts them (`split(/\r?\n/).length`), or null when the file was not read. */
  lines: number | null;
  /** The Claude rule budget in lines (`ClaudeProjector.CLAUDE_DIALECT.maxRuleLines`). */
  budget: number;
  checks: RuleCheckGate[];
  findings: RuleCheckFinding[];
  quality: 'pending';
  live: 'unverified';
}

/** ADR 0082: the deterministic native workflow command (`agents workflow-check`); the checks live in workflow-check.ts. */
export type WorkflowCheckCheckId = 'name' | 'size' | 'encoding' | 'placement' | 'lint' | 'meta-name' | 'skill-pair' | 'agent-types' | 'render';
export type WorkflowCheckStatus = 'passed' | 'failed' | 'unavailable';
export type WorkflowCheckGateStatus = 'passed' | 'failed' | 'not-run';
export type WorkflowCheckCode =
  | 'USAGE' | 'INPUT_UNAVAILABLE'
  | 'NAME' | 'SIZE' | 'ENCODING' | 'PLACEMENT' | 'LINT' | 'META_NAME' | 'SKILL_PAIR' | 'AGENT_TYPE' | 'RENDER';

/** One `agentType` request the lexical scan cannot resolve (ADR 0082). It is listed, not verified, and is never a finding: the code is the entry's name. */
export interface WorkflowCheckUnresolvedAgentType {
  code: 'AGENT_TYPE_UNRESOLVED';
  /** The 1-based line of the request in the script. */
  line: number;
  /** The trimmed source line, at most 120 characters, ending in "..." when it was cut. */
  excerpt: string;
}

export interface WorkflowCheckFinding {
  code: WorkflowCheckCode;
  /** The checked file's path, or null for a usage finding (no file was named well enough to report). */
  path: string | null;
  message: string;
}

export interface WorkflowCheckGate {
  id: WorkflowCheckCheckId;
  status: WorkflowCheckGateStatus;
  reason: string | null;
  findings: WorkflowCheckFinding[];
}

export interface WorkflowCheckInput {
  /** Absolute path of one native Claude workflow script, `<registry>/hosts/claude/workflows/<name>.js`. */
  artifact?: string;
}

export interface WorkflowCheckResult {
  version: 1;
  kind: 'deterministic';
  status: WorkflowCheckStatus;
  artifact: string | null;
  /** The file's size in bytes, or null when it was not read (or was over the cap). */
  bytes: number | null;
  /** The size cap in bytes (`WORKFLOW_CHECK_MAX_BYTES`). */
  maxBytes: number;
  checks: WorkflowCheckGate[];
  findings: WorkflowCheckFinding[];
  /** The run-time `agentType` requests the scan could not resolve: listed, not verified, never a failure. Empty when there are none or the agent-types check did not run. Present on every result. */
  unresolvedAgentTypes: WorkflowCheckUnresolvedAgentType[];
  /** What a pass does not establish (the agent-type scan is lexical; Bundle membership and installability are not checked). Present on every result. */
  notes: string[];
  quality: 'pending';
  live: 'unverified';
}

/** Plan 033 P20: the deterministic Bundle proposal command (`agents bundle-check`); the rules live in bundle-check.ts. */
export type BundleCheckCheckId = 'inventory' | 'shape' | 'registry-rules' | 'references' | 'bundle-rules' | 'consistency';
export type BundleCheckOperation = 'create' | 'update' | 'reuse';
export type BundleCheckStatus = 'passed' | 'failed' | 'unavailable';
export type BundleCheckGateStatus = BundleCheckStatus | 'not-run';
export type BundleCheckCode =
  | 'USAGE' | 'INPUT_UNAVAILABLE' | 'CANDIDATE_DRIFT' | 'REGISTRY_DRIFT' | 'OUTPUT_LIMIT'
  | 'PATH_UNSAFE' | 'INPUT_LIMIT' | 'INVENTORY' | 'ENCODING' | 'JSON_INVALID'
  | 'SHAPE' | 'BUNDLE_CONFLICT' | 'REGISTRY_RULE' | 'REGISTRY_REF' | 'BUNDLE_RULE' | 'CONSISTENCY';

export interface BundleCheckFinding {
  code: BundleCheckCode;
  path: string | null;
  message: string;
}

export interface BundleCheckGate {
  id: BundleCheckCheckId;
  status: BundleCheckGateStatus;
  reason: string | null;
  findings: BundleCheckFinding[];
}

/** A reference of a proposed Bundle that does not resolve in the selected registry. */
export interface BundleCheckUnresolved {
  bundle: string;
  kind: 'orchestrator' | 'agent' | 'skill' | 'workflow' | 'rule' | 'parentBundle' | 'recommendedAddon';
  name: string;
}

export interface BundleCheckInput {
  /** Absolute path of the proposal folder (the four authored files). */
  artifact?: string;
  /** Absolute path of the registry folder the proposal is checked against. */
  registry?: string;
  /** `create` (default), `update` or `reuse`; the last two allow preservation-only files in the proposal folder. */
  operation?: string;
  /** Accept references that do not resolve in the registry (they are still listed in `unresolved`). */
  allowUnresolved?: boolean;
  /** Test seam: called once, after every check ran and before the final readback of the proposal and the registry. */
  seam?: { beforeReadback?: () => void };
}

export interface BundleCheckResult {
  version: 1;
  kind: 'deterministic';
  status: BundleCheckStatus;
  operation: string | null;
  allowUnresolved: boolean;
  artifact: string | null;
  registry: string | null;
  bundleNames: string[];
  candidateDigest: string | null;
  registryDigest: string | null;
  inventoryComplete: boolean;
  findingsComplete: boolean;
  inventory: SkillCheckInventoryItem[];
  /** Paths of the preservation-only files (update and reuse); never parsed or interpreted. */
  preserved: string[];
  /** Names of the registry bundles the proposal replaces in the merged manifest (update and reuse). */
  replaces: string[];
  unresolved: BundleCheckUnresolved[];
  checks: BundleCheckGate[];
  findings: BundleCheckFinding[];
  quality: 'pending';
  live: 'unverified';
  delivery: 'unverified';
  provisioning: 'unverified';
  licensing: 'unverified';
  acceptedDraft: false;
}

/** ADR 0078 - how a page type gets its content: files published under the page, a connector that writes it, or the page's own store. */
export type PageTypeKind = 'files' | 'connector' | 'store';

/** ADR 0078 - the id of a page type, as the catalogue of `registry/hosts/<host>/page-types.json` spells it (for example `design` or `design-system`). */
export type PageTypeId = string;

/** ADR 0078 - one page type of an account. */
export interface PageType {
  id: PageTypeId;
  /** The title the account shows for the type, and the name a role uses when it starts the type. */
  title: string;
  /** What the type is for, as the phrase that follows the title in parentheses in the generated block. */
  for: string;
  filledBy: PageTypeKind;
  /** The tools a role must hold for the type beyond `Artifact`. */
  needs: string[];
  /** True for a type whose pages carry a look that a design system can give. */
  takesLook: boolean;
}

/** ADR 0078 - the page types of a host and the specialists that hold them (a holder list follows the order of the catalogue). */
export interface PageTypeTable {
  semantics: string;
  types: PageType[];
  /** By the stem of the specialist's Semantic Core. A lead has no entry: its list is computed from its roster. */
  holders: Record<string, PageTypeId[]>;
}
