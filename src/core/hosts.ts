import path from 'node:path';
import type { AgentHost } from './types.js';

export type ProjectionProfile =
  | 'antigravity'
  | 'claude-code'
  | 'cursor'
  | 'cline'
  | 'opencode'
  | 'agentsmd';

/** 'pilot' is the one harness a user can choose, 'tba' is announced and not available, 'retired' is on no list and only removable. */
export type HostStatus = 'pilot' | 'tba' | 'retired';

export interface HostDefinition {
  id: string;
  label: string;
  projectDir: string; // '.claude' | '.cline' | '.opencode' | '.agents' | ...
  globalDirSegments: string[]; // joined under homedir, e.g. ['.claude'] or ['.config','opencode']
  agentsSubdir?: string; // 'agents' | 'agent' | undefined (agentsmd-only hosts)
  detectionMarkers: string[]; // ['.cline', '.clinerules'], ['.claude'], ...
  profile: ProjectionProfile;
  projectionCapable: boolean; // false for 'agents' (it IS the canonical) & 'gemini'
  /** Product availability; the install gate below reads it. The engine can still install every host here. */
  status: HostStatus;
}

export const HOST_REGISTRY: Record<string, HostDefinition> = {
  agents: {
    id: 'agents',
    label: 'Google Antigravity (📁 .agents/)',
    projectDir: '.agents',
    globalDirSegments: ['.agents'],
    agentsSubdir: 'agents',
    detectionMarkers: ['.agents'],
    profile: 'antigravity',
    projectionCapable: false,
    status: 'tba',
  },
  gemini: {
    id: 'gemini',
    label: 'Antigravity legacy (📁 .gemini/)',
    projectDir: '.gemini',
    globalDirSegments: ['.gemini', 'config'],
    agentsSubdir: 'agents',
    detectionMarkers: ['.gemini'],
    profile: 'antigravity',
    projectionCapable: false,
    status: 'tba',
  },
  claude: {
    id: 'claude',
    label: 'Anthropic Claude Code (📁 .claude/)',
    projectDir: '.claude',
    globalDirSegments: ['.claude'],
    agentsSubdir: 'agents',
    detectionMarkers: ['.claude'],
    profile: 'claude-code',
    projectionCapable: true,
    status: 'pilot',
  },
  cursor: {
    id: 'cursor',
    label: 'Grok, formerly Cursor (📁 .cursor/)',
    projectDir: '.cursor',
    globalDirSegments: ['.cursor'],
    agentsSubdir: 'agents',
    detectionMarkers: ['.cursor'],
    profile: 'cursor',
    projectionCapable: true,
    status: 'tba',
  },
  cline: {
    id: 'cline',
    label: 'Cline (📁 .cline/)',
    projectDir: '.cline',
    globalDirSegments: ['.cline'],
    agentsSubdir: 'agents',
    detectionMarkers: ['.cline', '.clinerules'],
    profile: 'cline',
    projectionCapable: true,
    status: 'retired',
  },
  opencode: {
    id: 'opencode',
    label: 'OpenCode (📁 .opencode/)',
    projectDir: '.opencode',
    globalDirSegments: ['.config', 'opencode'],
    agentsSubdir: 'agent',
    detectionMarkers: ['.opencode', 'opencode.json'],
    profile: 'opencode',
    projectionCapable: true,
    status: 'tba',
  },
  codex: {
    id: 'codex',
    label: 'OpenAI Codex, Copilot, Aider & Zed (📄 ./AGENTS.md)',
    projectDir: '.',
    globalDirSegments: ['.codex'],
    agentsSubdir: undefined,
    detectionMarkers: ['AGENTS.md', '.codex'],
    profile: 'agentsmd',
    projectionCapable: true,
    status: 'tba',
  },
};

export const KNOWN_HOST_IDS = Object.keys(HOST_REGISTRY);
/** Harnesses whose recorded installs are only removed: no engine writes a file of theirs. */
export const RETIRED_HOSTS = KNOWN_HOST_IDS.filter(id => HOST_REGISTRY[id]!.status === 'retired');
export function isKnownHost(id: string): id is keyof typeof HOST_REGISTRY {
  return Object.prototype.hasOwnProperty.call(HOST_REGISTRY, id);
}

/**
 * Splits a `--target`/`--fanout`-style option value into host ids.
 *
 * On Windows PowerShell, an unquoted `a,b` is parsed as an array literal, and PowerShell
 * flattens that array into a single space-joined argument when invoking a native command —
 * so `--fanout claude,cline` arrives here as the one string `"claude cline"` (comma gone,
 * space in its place; verified against the owner's field test, 2026-09-28). Host ids never
 * contain whitespace, so splitting on comma or whitespace is unambiguous and safe.
 */
export function splitHostList(value: string): string[] {
  return value.split(/[,\s]+/).filter(Boolean);
}
/** One row of the line-up as users read it. A row without ids has no code yet: it is shown and never stubbed. */
export interface Harness {
  name: string;
  ids: readonly string[];
  status: 'pilot' | 'tba';
  /** Place in the order in which the next harnesses come. */
  order?: number;
  /** The name it had before, said once where a person may look for it under that name. */
  formerly?: string;
}

export const HARNESS_LINEUP: readonly Harness[] = [
  { name: 'Claude Code', ids: ['claude'], status: 'pilot' },
  { name: 'Codex', ids: ['codex'], status: 'tba', order: 1 },
  { name: 'Antigravity', ids: ['agents', 'gemini'], status: 'tba', order: 2 },
  { name: 'OpenCode', ids: ['opencode'], status: 'tba', order: 3 },
  // Cursor and Grok are one harness; the id `cursor` and the folder `.cursor/` stay, which the desktop app still reads.
  { name: 'Grok', ids: ['cursor'], status: 'tba', order: 4, formerly: 'Cursor' },
  { name: 'DeepSeek', ids: [], status: 'tba' },
  { name: 'Kimi', ids: [], status: 'tba' },
];

export const DEFAULT_TARGET = 'claude';
export const ALLOW_TBA_FLAG = '--allow-tba-hosts';

/** The row of a host id, or of a row name such as `grok` or `antigravity`. */
export function harnessFor(id: string): Harness | undefined {
  return HARNESS_LINEUP.find(h => h.ids.includes(id) || h.name.toLowerCase() === id);
}

/** A row's name, with the former one where it had one. */
export const fullName = (harness: Harness): string => (harness.formerly ? `${harness.name} (formerly ${harness.formerly})` : harness.name);

/** A row name as typed (`grok`) read as its id, where the row has exactly one; anything else is left as it is. */
export function asHostId(word: string): string {
  const harness = harnessFor(word);
  return harness?.ids.length === 1 ? harness.ids[0]! : word;
}

/** The TBA rows in one line: the ordered ones first, then the rest. */
export function tbaLineup(): string {
  const tba = HARNESS_LINEUP.filter(h => h.status === 'tba');
  const ordered = tba.filter(h => h.order !== undefined).map(h => h.name).join(' → ');
  const later = tba.filter(h => h.order === undefined).map(h => h.name).join(', ');
  return `${ordered} · later: ${later}`;
}

export function harnessLineupNote(): string {
  return `Claude Code (pilot): your team is set up for it.\nTBA: ${tbaLineup()}`;
}

/** The sentence for a harness that is no longer supported. */
export function retiredMessage(id: string, identifier = '<identifier>', flag = ''): string {
  return `${id.charAt(0).toUpperCase()}${id.slice(1)} is no longer supported.\nAn existing install can be removed with: agents remove ${identifier}${flag}\n` +
    `That removes ${identifier} for every harness of the same install.`;
}

/** The command that puts a bundle back for the harnesses that lose it when it is removed; nothing when the record holds no other one. */
export function addBackCommand(identifier: string, recorded: readonly string[], flag = ''): string | undefined {
  const others = recorded.filter(id => harnessFor(id));
  if (others.length === 0) return undefined;
  const tba = others.some(id => harnessFor(id)!.status === 'tba');
  return `agents add ${identifier} -t ${others.join(',')}${tba ? ` ${ALLOW_TBA_FLAG}` : ''}${flag}`;
}

/**
 * Sorts requested host ids for `add`, `init` and `update`: the ones that may be installed, the unknown ones, and one refusal per
 * retired or TBA harness. `allowTba` lets a TBA harness through when it has code; nothing brings a retired one back.
 */
export function checkHarnessIds(
  ids: readonly string[],
  opts: { allowTba?: boolean; identifier?: string; flag?: string } = {},
): { valid: string[]; unknown: string[]; refusals: string[] } {
  const valid: string[] = [];
  const unknown: string[] = [];
  const refusals = new Set<string>();
  for (const id of new Set(ids)) {
    if (isKnownHost(id) && HOST_REGISTRY[id].status === 'retired') {
      refusals.add(retiredMessage(id, opts.identifier, opts.flag));
      continue;
    }
    const harness = harnessFor(id);
    if (!harness) {
      unknown.push(id);
      continue;
    }
    if (harness.status === 'pilot' || (opts.allowTba && isKnownHost(id))) {
      valid.push(id);
      continue;
    }
    const place = harness.order === undefined ? '' : ` (number ${harness.order} in the order of coming harnesses)`;
    const reach = !opts.allowTba ? '' : harness.ids.length === 0
      ? `\n${ALLOW_TBA_FLAG} does not reach it: it has no code yet.`
      : `\nIts ids are ${harness.ids.join(' and ')}.`;
    refusals.add(`${fullName(harness)} is TBA: it is not available yet${place}.\nWhat works today: Claude Code (-t ${DEFAULT_TARGET}).${reach}`);
  }
  return { valid, unknown, refusals: [...refusals] };
}

/** The part of a lockfile that says which harnesses an install is for. */
export interface RecordedInstall {
  hosts?: readonly string[];
  fanout?: readonly string[];
  projections?: Record<string, { host?: string }>;
  implicitStore?: boolean;
  nativeLane?: boolean;
  /** The hosts whose native package the record is of (`codex`: ADR 0156). */
  nativeLanes?: Record<string, boolean | undefined>;
  storeShape?: string;
  installed?: { bundles?: readonly string[]; agents?: readonly string[]; skills?: readonly string[]; items?: readonly string[] };
}

/** Every host id a lockfile records, with the copies it lists. `agents` counts only where the `.agents/` library is there for Antigravity. */
export function recordedHostIds(lock: RecordedInstall): string[] {
  const installed = lock.installed;
  if (!installed?.bundles?.length && !installed?.agents?.length && !installed?.skills?.length && !installed?.items?.length) return [];
  const ids = new Set<string>(lock.fanout ?? []);
  for (const projection of Object.values(lock.projections ?? {})) {
    if (projection.host) ids.add(projection.host === 'antigravity' ? 'agents' : projection.host);
  }
  for (const host of lock.hosts ?? []) {
    if (host !== 'agents' || (lock.storeShape !== 'sidecar' && !lock.implicitStore)) ids.add(host);
  }
  return [...ids];
}

/** The TBA host ids of a workspace whose installs are for TBA harnesses and none for Claude Code; else nothing. */
export function tbaOnlyHostIds(locks: readonly RecordedInstall[]): string[] {
  const ids = Array.from(new Set(locks.flatMap(recordedHostIds)));
  if (ids.includes(DEFAULT_TARGET)) return [];
  return ids.filter(id => isKnownHost(id) && HOST_REGISTRY[id].status === 'tba');
}

export function resolveHostProjectDir(host: string, cwd: string): string {
  return path.resolve(cwd, HOST_REGISTRY[host].projectDir);
}
export function resolveHostGlobalDir(host: string, home: string): string {
  return path.join(home, ...HOST_REGISTRY[host].globalDirSegments);
}

/**
 * The result of turning a user-facing "which assistants do you use?" selection into
 * an install plan: which directories get direct installs, and which get translated
 * copies fanned out from the main library (.agents/).
 */
export interface InstallTargetPlan {
  /** Direct install targets. Contains 'agents' whenever any translated copy is needed. */
  hosts: AgentHost[];
  /** Projection-capable runtimes that receive translated copies from the main library. */
  fanout: string[];
  /** True when .agents/ was not selected but had to be added as the shared source. */
  addedCanonicalStore: boolean;
  /**
   * Plan 023 B (ADR 0022, D4) — where the machine state lives: `'sidecar'` (the hidden
   * `.claude/.agents-universe/` record alone, ADR 0153, no `.agents/`) only when Claude is the sole
   * selected host and neither `--canonical-store` nor the plugin lane asks for the store.
   */
  storeShape: 'store' | 'sidecar';
}

/**
 * Maps a user selection of assistants/IDEs to an install plan (Option B):
 * - `agents` (main library) and `gemini` (legacy Antigravity) install directly.
 * - Every other assistant (Claude Code, Cursor, Cline, OpenCode, Codex) receives a
 *   translated copy projected from the main library — never an untranslated direct
 *   install, so no runtime ever gets Antigravity-only frontmatter it cannot parse.
 * - When any translated copy is needed, the main library is added automatically.
 */
export function planInstallTargets(
  selected: string[],
  opts: { canonicalStore?: boolean; pluginLane?: boolean } = {},
): InstallTargetPlan {
  const normalized = Array.from(
    new Set(selected.map(s => (typeof s === 'string' ? s.trim().toLowerCase() : '')).filter(Boolean))
  );
  const known = normalized.filter(isKnownHost);

  const fanout = known.filter(h => HOST_REGISTRY[h].projectionCapable);
  const hosts = known.filter(h => !HOST_REGISTRY[h].projectionCapable) as AgentHost[];

  // ADR 0022 (D4): Claude alone needs no canonical store — its created artifacts are
  // self-contained, and the sidecar keeps the machine state. Every other selection keeps `.agents/`.
  const storeShape: 'store' | 'sidecar' =
    hosts.length === 0 && fanout.length === 1 && fanout[0] === 'claude' && !opts.canonicalStore && !opts.pluginLane
      ? 'sidecar'
      : 'store';

  let addedCanonicalStore = false;
  if (fanout.length > 0 && !hosts.includes('agents')) {
    // The `agents` host is the state-dir host in both shapes; only a store shape adds `.agents/`.
    hosts.unshift('agents');
    addedCanonicalStore = storeShape === 'store';
  }
  if (hosts.length === 0 && fanout.length === 0) {
    hosts.push('agents');
  }

  return { hosts, fanout, addedCanonicalStore, storeShape };
}

/**
 * Every host an install targets, for the prerequisite panel: the hosts and the fan-out together, in that order and without repeats, or the default host when both are empty.
 * `planInstallTargets` puts a projection-capable host such as Claude in `fanout`, so a panel that looked at `hosts` alone never reached it (ADR 0079).
 * In the store-less shape of a Claude Code only install, `agents` stands for the state folder and not for Antigravity, so the panel leaves it out.
 */
export function installTargetHostKeys(hosts: readonly string[], fanout: readonly string[], storeShape?: InstallTargetPlan['storeShape']): string[] {
  if (storeShape === 'sidecar' && fanout.length === 1 && fanout[0] === 'claude') return ['claude'];
  const all = Array.from(new Set([...hosts, ...fanout]));
  return all.length > 0 ? all : ['agents'];
}
