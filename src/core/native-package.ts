/**
 * Plan 032 Phases 7 and 8 — the native-package install lane. A host's committed native files live under
 * `registry/hosts/<host>/` (ADR 0025 decisions 1 and 3): agents and workflows, and for some hosts rules, skills and hooks.
 * Install copies one verbatim behind the managed marker. Pure and deterministic: no LLM, no clock, line endings normalised
 * so the bytes (and the hash the lockfile records) are the same on every OS.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** The hosts that have a native-package lane. The flag is recorded per host (ADR 0026 decision 6). */
export type NativeHost = 'claude' | 'antigravity' | 'codex';

/** Marker profile of the Claude lane; the legacy projection lane writes `profile: claude`. */
export const NATIVE_MARKER_PROFILE = 'claude-native';

/** Marker profile per host, as `-native` beside the legacy `profile: <host>`. */
export const NATIVE_MARKER_PROFILES: Record<NativeHost, string> = { claude: NATIVE_MARKER_PROFILE, antigravity: 'antigravity-native', codex: 'codex-native' };

const ROLE_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** True for a name the native package lists: lower-case kebab-case (`a`, `a-b`, `2fa`). Any other file stem is never installed. */
export const isNativeName = (name: string): boolean => ROLE_NAME.test(name);
const FRONTMATTER = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;

/** The file extension of a host's agent files and workflow files. */

const hostDir = (registryDir: string, host: string, kind: string): string => path.join(registryDir, 'hosts', host, kind);
const profileOf = (host: string): string => NATIVE_MARKER_PROFILES[host as NativeHost] ?? `${host}-native`;

/** Sorted stems of the files of one kind that a host ships, `[]` when the host or the folder does not exist. */
function listStems(registryDir: string, host: string, kind: string, ext: string): string[] {
  const dir = hostDir(registryDir, host, kind);
  if (!ROLE_NAME.test(host) || !fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter(name => name.endsWith(ext) && ROLE_NAME.test(name.slice(0, -ext.length)))
    .map(name => name.slice(0, -ext.length))
    .sort();
}

function sourceOf(registryDir: string, host: string, kind: string, name: string, ext: string): string | undefined {
  if (!ROLE_NAME.test(name) || !ROLE_NAME.test(host)) return undefined;
  const file = path.join(hostDir(registryDir, host, kind), `${name}${ext}`);
  return fs.existsSync(file) ? file : undefined;
}

const normalise = (text: string): string => text.replace(/\r\n/g, '\n');
const sha = (text: string): string => crypto.createHash('sha256').update(text).digest('hex');
const posix = (rel: string): string => rel.replace(/\\/g, '/');
/** The managed marker of an installed file; `source` is the LF-normalised source text. */
export const markerText = (host: string, canonicalRelPath: string, source: string): string =>
  `managed-by: agents-universe | profile: ${profileOf(host)} | canonical: ${posix(canonicalRelPath)} | source: sha256:${sha(source)} | do not edit`;

/** The parts of an authored file with YAML frontmatter, line ends normalised; `body` ends in exactly one. */
export function parseFramed(sourceText: string, canonicalRelPath: string, what: string): { source: string; frontmatter: string; body: string } {
  const source = normalise(sourceText);
  const match = FRONTMATTER.exec(source);
  if (!match) throw new Error(`Native package error: ${canonicalRelPath} has no YAML frontmatter (a native ${what} needs it).`);
  return { source, frontmatter: match[1]!, body: match[2]!.replace(/^\n+/, '').replace(/\n*$/, '\n') };
}

/** A file with YAML frontmatter: the marker becomes the first body line. */
function renderFramed(sourceText: string, canonicalRelPath: string, host: string, what: string): string {
  const { source, frontmatter, body } = parseFramed(sourceText, canonicalRelPath, what);
  return `---\n${frontmatter}\n---\n<!-- ${markerText(host, canonicalRelPath, source)} -->\n\n${body}`;
}

/** Code: the script is kept as written and the marker is the LAST line, a comment the parser ignores (a workflow must begin with `export const meta`). */
function renderTrailingMarker(sourceText: string, canonicalRelPath: string, host: string): string {
  const source = normalise(sourceText).replace(/\n*$/, '\n');
  return `${source}// ${markerText(host, canonicalRelPath, source)}\n`;
}

// ── Roles: `registry/hosts/<host>/agents/<role>.<ext>` ───────────────────────────────────────────────────────────────

/** Role names (file stems) with a committed native agent for `host`, sorted. Empty when the host has none. */
export function listNativeRoles(registryDir: string, host: string): string[] {
  return listStems(registryDir, host, 'agents', '.md');
}

/** Absolute path of the native agent for a (prefix-stripped) role name, or `undefined` when the role is legacy-only. */
export function nativeRoleSource(registryDir: string, host: string, roleName: string): string | undefined {
  return sourceOf(registryDir, host, 'agents', roleName, '.md');
}

/**
 * The installed bytes: the authored file with the managed marker as the first body line, which carries the canonical
 * asset it stands for and the hash of the (LF-normalised) source, so a stale install is a plain hash compare.
 */
export function renderNativeRole(sourceText: string, canonicalRelPath: string, host: NativeHost | string = 'claude'): string {
  return renderFramed(sourceText, canonicalRelPath, host, 'role');
}

// ── Workflows: `registry/hosts/<host>/workflows/<name>.<ext>` ────────────────────────────────────────────────────────
// A host workflow replaces the skill of the same name for that host: both want the slash command `/<name>`, and a workflow
// is the host's own form of a fan-out runbook: a script (`.js`).

/** Names (file stems) with a committed native workflow for `host`, sorted. Empty when the host has none. */
export function listNativeWorkflows(registryDir: string, host: string): string[] {
  return listStems(registryDir, host, 'workflows', '.js');
}

/** Absolute path of the native workflow named `name`, or `undefined` when the host has none by that name. */
export function nativeWorkflowSource(registryDir: string, host: string, name: string): string | undefined {
  return sourceOf(registryDir, host, 'workflows', name, '.js');
}

/** The installed bytes of a workflow: the script with the marker as its LAST line. */
export function renderNativeWorkflow(sourceText: string, canonicalRelPath: string, host: NativeHost | string = 'claude'): string {
  return renderTrailingMarker(sourceText, canonicalRelPath, host);
}

// ── Rules and skills: native-only files with no canonical asset ──────────────────────────────────────────────────────

/** Names of the committed native rules for `host` (`registry/hosts/<host>/rules/<name>.md`), sorted. */
export function listNativeRules(registryDir: string, host: string): string[] {
  return listStems(registryDir, host, 'rules', '.md');
}

export function nativeRuleSource(registryDir: string, host: string, name: string): string | undefined {
  return sourceOf(registryDir, host, 'rules', name, '.md');
}

/**
 * A rule with no frontmatter gets the marker above its title. An Antigravity rule must START with
 * frontmatter (the host discards a rule that does not), so a source that has frontmatter keeps it first and the marker follows it.
 */
export function renderNativeRule(sourceText: string, canonicalRelPath: string, host: NativeHost | string = 'claude'): string {
  const source = normalise(sourceText);
  if (FRONTMATTER.test(source)) return renderFramed(sourceText, canonicalRelPath, host, 'rule');
  const body = source.replace(/^\n+/, '').replace(/\n*$/, '\n');
  return `<!-- ${markerText(host, canonicalRelPath, source)} -->\n\n${body}`;
}

/** Absolute path of the native skill's `SKILL.md`, or `undefined`. */
export function nativeSkillSource(registryDir: string, host: string, name: string): string | undefined {
  if (!ROLE_NAME.test(name) || !ROLE_NAME.test(host)) return undefined;
  const file = path.join(hostDir(registryDir, host, 'skills'), name, 'SKILL.md');
  return fs.existsSync(file) ? file : undefined;
}

export function renderNativeSkill(sourceText: string, canonicalRelPath: string, host: NativeHost | string = 'claude'): string {
  return renderFramed(sourceText, canonicalRelPath, host, 'skill');
}

// ── Hook scripts (Antigravity): `registry/hosts/<host>/hooks/<name>.js`, run by the host as a command hook ─────────────

export function nativeHookSource(registryDir: string, host: string, name: string): string | undefined {
  return sourceOf(registryDir, host, 'hooks', name, '.js');
}

/** A hook script is code the host executes, so it is copied unchanged and the marker is a trailing comment. */
export function renderNativeHook(sourceText: string, canonicalRelPath: string, host: NativeHost | string = 'antigravity'): string {
  return renderTrailingMarker(sourceText, canonicalRelPath, host);
}
