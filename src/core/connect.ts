import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { AgentHostAdapter } from './adapter.js';
import { loadMcpCatalog } from './antigravity-mcp.js';
import { ClaudeCapabilityProbe } from './claude-capabilities.js';
import { CLAUDE_MCP_ROUTES, claudeService, type ClaudeService } from './claude-mcp-routes.js';
import { claudePluginSwitchedOffIn, claudeUserConfigFile, installedClaudePlugins } from './claude-plugins.js';
import { CLAUDE_SHIM_HOST, isCmdShimBridge } from './cmd-shim.js';
import { HOSTED_SERVERS, claudeOwnCommand, forHomeInstall } from './mcp-add-commands.js';
import { declaredServerNames, installedServerNames } from './mcp-declarations.js';
import { RegistryResolver } from './registry.js';
import { McpLocationRegistry } from './mcp-locations.js';
import { optionalMcpNames } from './prerequisites.js';
import { defaultProcessRunner } from './process-runner.js';
import { resolveStateDir, workspaceRootOf } from './state-dir.js';
import type { BundleDefinition, InstallScope, LockfileManifest, ProcessRunner, ProcessRunnerResult, ResolvedClaudeCommand } from './types.js';

/** ADR 0148 - setting up the services of an install for Claude Code, each through its best route. Nothing runs that was not asked for. */

export interface ServiceState {
  service: ClaudeService;
  needed: 'role' | 'optional' | 'asked';
  connected?: 'plugin' | 'config';
}
export interface ConnectStep {
  service: ClaudeService;
  /** The arguments after `claude`. */
  argv: string[];
  /** The line a person can type. */
  command: string;
}
export interface ConnectOutcome {
  service: ClaudeService;
  ok: boolean;
  /** One line of Claude's own, at most 200 characters, without control characters. */
  message?: string;
}
export type ConnectedServices = ReadonlyMap<string, 'plugin' | 'config'>;
export type ClaudeLocation = { found: true; executable: string; prefixArgs: string[] } | { found: false; reason: string };
export interface RunConnectOptions {
  cwd: string;
  runner?: ProcessRunner;
  onStep?: (step: ConnectStep) => void;
  /** How the program is found; the default is `findClaude`. */
  find?: () => ClaudeLocation;
}

const STEP_TIMEOUT_MS = 180_000;
const MESSAGE_LENGTH = 200;
const SILENT = 'Claude Code stopped without saying why.';

/** The config files of Claude Code itself: its plugins are read on their own, and a server of the desktop app does not reach Claude Code. */
const PROJECT_SOURCES: ReadonlySet<string> = new Set(['claude-project', 'claude-user-local']);

/** The services that are set up for Claude Code in this scope, by service id. For the home folder only the user scope counts, which every project sees. */
export async function connectedServices(scope: InstallScope, cwd: string): Promise<ConnectedServices> {
  const connected = new Map<string, 'plugin' | 'config'>();
  const mark = (name: string, how: 'plugin' | 'config'): void => {
    const service = claudeService(name);
    if (service && !connected.has(service.id)) connected.set(service.id, how);
  };
  const root = scope === 'global' ? os.homedir() : cwd;

  const plugins = new Set(await installedClaudePlugins(root, { userOnly: scope === 'global' }));
  for (const [name, { plugin }] of Object.entries(CLAUDE_MCP_ROUTES)) {
    if (plugin && plugins.has(`${plugin.name}@${plugin.marketplace}`)) mark(name, 'plugin');
  }

  if (scope === 'global') {
    const user = await fs.readJson(claudeUserConfigFile()).catch(() => undefined);
    for (const name of Object.keys(user?.mcpServers ?? {})) mark(name, 'config');
  } else {
    for (const location of await McpLocationRegistry.discoverForHosts(['claude'], root)) {
      if (!PROJECT_SOURCES.has(location.id)) continue;
      for (const name of Object.keys(location.servers ?? {})) mark(name, 'config');
    }
  }
  return connected;
}

/** The names the installed roles declare: the agents of the install and the role files written for Claude Code. */
async function declaredByRoles(stateDir: string, manifest: LockfileManifest): Promise<string[]> {
  const names = await installedServerNames(stateDir, manifest.installed?.agents ?? [], new RegistryResolver().getRegistryDir());
  const root = workspaceRootOf(stateDir);
  for (const [relPath, projection] of Object.entries(manifest.projections ?? {})) {
    if (projection.host !== 'claude' || projection.kind !== 'role') continue;
    const file = path.resolve(root, relPath);
    // A record that points out of the workspace is not followed.
    if (path.relative(root, file).startsWith('..')) continue;
    names.push(...await declaredServerNames(path.dirname(file), [path.basename(file)]));
  }
  return names;
}

async function installOf(scope: InstallScope, cwd: string): Promise<{ stateDir: string; manifest?: LockfileManifest }> {
  const stateDir = resolveStateDir(scope, undefined, { cwd, home: os.homedir() });
  return { stateDir, manifest: await fs.readJson(AgentHostAdapter.getSubPaths(stateDir).lockfile).catch(() => undefined) as LockfileManifest | undefined };
}

/** Whether this scope has roles written for Claude Code as translated copies: their `tools:` lines name no plugin's tools. */
export async function translatedRoles(scope: InstallScope, cwd: string): Promise<boolean> {
  const { manifest } = await installOf(scope, cwd);
  return manifest?.nativeLane !== true && Object.values(manifest?.projections ?? {}).some(projection => projection.host === 'claude' && projection.kind === 'role');
}

export async function connectable(scope: InstallScope, cwd: string): Promise<ServiceState[] | undefined> {
  const { stateDir, manifest } = await installOf(scope, cwd);
  const forClaude = manifest?.fanout?.includes('claude') || Object.values(manifest?.projections ?? {}).some(projection => projection.host === 'claude');
  if (!manifest || !forClaude) return undefined;

  const resolver = new RegistryResolver();
  const bundles: BundleDefinition[] = [];
  for (const name of manifest.installed?.bundles ?? []) {
    // A retired Bundle adds nothing.
    const definition = await resolver.getBundle(name).catch(() => undefined);
    if (definition) bundles.push(definition);
  }
  const listed = bundles.flatMap(bundle => (bundle.prerequisites?.requiredMcps ?? []).map(mcp => mcp.name));
  const optional = optionalMcpNames(bundles);
  const connected = await connectedServices(scope, cwd);

  const states = new Map<string, ServiceState>();
  for (const name of [...await declaredByRoles(stateDir, manifest), ...listed]) {
    const service = claudeService(name);
    if (!service || states.has(service.id)) continue;
    const how = connected.get(service.id);
    states.set(service.id, { service, needed: optional.has(service.id) ? 'optional' : 'role', ...(how ? { connected: how } : {}) });
  }
  return [...states.values()].sort((a, b) =>
    Number(a.needed === 'optional') - Number(b.needed === 'optional') || a.service.title.localeCompare(b.service.title, 'en'));
}

/** Adds services that were typed; unknown names come back in `unknown`. `connected` marks a typed service that no installed role names. */
export function pick(names: readonly string[], all: readonly ServiceState[], connected?: ConnectedServices): { chosen: ServiceState[]; unknown: string[] } {
  const chosen = new Map<string, ServiceState>();
  const unknown: string[] = [];
  for (const name of names) {
    const service = claudeService(name);
    if (!service) {
      unknown.push(name);
      continue;
    }
    const how = connected?.get(service.id);
    chosen.set(service.id, all.find(state => state.service.id === service.id) ?? { service, needed: 'asked', ...(how ? { connected: how } : {}) });
  }
  return { chosen: [...chosen.values()], unknown };
}

/** The arguments after `claude` for one service; undefined for a service that only the user sets up. */
function stepArguments(service: ClaudeService, scope: 'project' | 'user'): string[] | undefined {
  const add = ['mcp', 'add', '--scope', scope];
  switch (service.route) {
    case 'plugin': {
      const plugin = CLAUDE_MCP_ROUTES[service.id]!.plugin!;
      return ['plugin', 'install', `${plugin.name}@${plugin.marketplace}`, '--scope', scope, '--json'];
    }
    case 'hosted':
      return [...add, '--transport', 'http', service.id, HOSTED_SERVERS[service.id]!];
    case 'local': {
      const { entry } = loadMcpCatalog(new RegistryResolver().getRegistryDir())[service.id]!;
      return [...add, service.id, '--', entry.command as string, ...(entry.args as string[])];
    }
    case 'own':
      return undefined;
  }
}

/** One step a service; a service of the route `own` gives none. */
export function planConnect(services: readonly ClaudeService[], scope: InstallScope): ConnectStep[] {
  return services.flatMap(service => {
    const argv = stepArguments(service, scope === 'global' ? 'user' : 'project');
    return argv ? [{ service, argv, command: ['claude', ...argv.filter(arg => arg !== '--json')].join(' ') }] : [];
  });
}

/** The command of an `own` service, for the user to fill in and run. */
export function ownCommand(service: ClaudeService, scope: InstallScope = 'project'): string {
  const command = claudeOwnCommand(service.id) ?? '';
  return scope === 'global' ? forHomeInstall(command) : command;
}

export function findClaude(resolve: () => ResolvedClaudeCommand | null = () => new ClaudeCapabilityProbe().resolveExecutable()): ClaudeLocation {
  const command = resolve();
  if (!command) return { found: false, reason: 'Claude Code was not found on PATH. Install it first: https://code.claude.com/docs/en/setup. If it is installed, set CLAUDE_BIN_PATH to the full path of its program.' };
  if (isCmdShimBridge(command.executable, command.prefixArgs)) {
    const shim = command.prefixArgs[command.prefixArgs.length - 1];
    return { found: false, reason: `Claude Code resolved to the Windows command shim "${shim}", which is not started through cmd.exe. ${CLAUDE_SHIM_HOST.advice}` };
  }
  return { found: true, executable: command.executable, prefixArgs: command.prefixArgs };
}

/** A line of a program without colour codes or control characters. */
export function printable(text: string): string {
  return text.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '').replace(/\t/g, ' ').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, '').trim();
}

/** One line of what a program said, without colour codes or control characters. */
export function oneLine(text: string): string | undefined {
  for (const raw of text.split(/[\r\n]+/)) {
    const line = printable(raw);
    if (line) return line.slice(0, MESSAGE_LENGTH);
  }
  return undefined;
}

/** The first line of `--json` output that is a result; Claude Code adds lines that are not JSON after a failure. */
function pluginResult(stdout: string): { outcome?: unknown; message?: unknown } | undefined {
  for (const line of stdout.split(/\r?\n/)) {
    try {
      const value: unknown = JSON.parse(line);
      if (value && typeof value === 'object' && 'outcome' in value) return value;
    } catch {
      continue;
    }
  }
  return undefined;
}

/** Claude's own sentence for a server that is there under this name; no other text that says that something exists. */
const addedAlready = (step: ConnectStep, output: string): boolean =>
  output.split(/\r?\n/).some(line => new RegExp(`^MCP server ${step.service.id} already exists in (?:user config|\\.mcp\\.json)$`).test(line.trim()));

function outcomeOf(step: ConnectStep, result: ProcessRunnerResult): ConnectOutcome {
  if (result.timedOut) return { service: step.service, ok: false, message: `No answer from Claude Code after ${STEP_TIMEOUT_MS / 1000} seconds.` };
  const json = step.argv[0] === 'plugin' ? pluginResult(result.stdout) : undefined;
  const ok = step.argv[0] === 'plugin'
    ? result.exitCode === 0 && json?.outcome === 'ok'
    : result.exitCode === 0 || addedAlready(step, `${result.stderr}\n${result.stdout}`);
  // The runner's own text for a run that said nothing holds the whole command line.
  const said = (text: string): string | undefined => (text.startsWith('Command failed:') ? undefined : oneLine(text));
  const message = (typeof json?.message === 'string' ? oneLine(json.message) : undefined) ?? said(result.stderr) ?? said(result.stdout) ?? (ok ? undefined : SILENT);
  return { service: step.service, ok, ...(message ? { message } : {}) };
}

/** Claude Code says ok also where a switch of the user keeps the plugin off; then it is not added. */
async function inForce(step: ConnectStep, outcome: ConnectOutcome, cwd: string): Promise<ConnectOutcome> {
  if (!outcome.ok || step.argv[0] !== 'plugin') return outcome;
  const id = step.argv[2]!;
  const userOnly = step.argv[step.argv.indexOf('--scope') + 1] === 'user';
  if ((await installedClaudePlugins(cwd, { userOnly })).includes(id)) return outcome;
  const file = await claudePluginSwitchedOffIn(id, cwd, { userOnly });
  const message = file ? `Installed, but switched off in ${file}. Switch it on there.` : 'Installed, but not switched on here. Look in /plugin in Claude Code.';
  return { service: step.service, ok: false, message };
}

/** One after the other; a failure does not stop the next. */
export async function runConnect(steps: readonly ConnectStep[], options: RunConnectOptions): Promise<ConnectOutcome[]> {
  const claude = (options.find ?? findClaude)();
  if (!claude.found) return steps.map(step => ({ service: step.service, ok: false, message: claude.reason }));
  const runner = options.runner ?? defaultProcessRunner;
  const outcomes: ConnectOutcome[] = [];
  for (const step of steps) {
    options.onStep?.(step);
    const result = await runner(claude.executable, [...claude.prefixArgs, ...step.argv], { cwd: options.cwd, timeoutMs: STEP_TIMEOUT_MS, closeStdin: true });
    outcomes.push(await inForce(step, outcomeOf(step, result), options.cwd));
  }
  return outcomes;
}
