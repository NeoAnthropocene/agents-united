import path from 'node:path';
import { loadMcpCatalog } from './antigravity-mcp.js';
import { claudeService, claudeServices, type ClaudeService } from './claude-mcp-routes.js';
import { CODEX_SHIM_HOST, isCmdShimBridge } from './cmd-shim.js';
import { oneLine, printable, type ClaudeLocation, type ServiceState } from './connect.js';
import { resolveHostBinary } from './host-binary.js';
import { HOSTED_SERVERS, IMAGE_SERVER, IMAGE_SERVER_ADD_COMMAND, STITCH_SERVER_URL } from './mcp-add-commands.js';
import { defaultProcessRunner, runWatchedProcess, type WatchedRunner } from './process-runner.js';
import { RegistryResolver } from './registry.js';
import type { ProcessRunner, ProcessRunnerResult, ResolvedClaudeCommand } from './types.js';

/**
 * ADR 0149 (the ways of ADR 0148, for Codex): setting up services with Codex's own commands, its plugins first. Codex has no project option, so everything is for the user.
 * Codex itself stays a TBA harness: nothing here writes a role, a Skill or a config file. Seen on Codex CLI 0.180.0.
 */

/** A service has the same id, title and words as for Claude Code; the route, the access and the hint are those of Codex. */
export type CodexService = ClaudeService;
export type CodexProgram = ClaudeLocation;
export type CodexStatus = 'plugin' | 'config' | 'off';

export interface CodexState {
  /** The names that `plugin marketplace list` shows. */
  marketplaces: ReadonlySet<string>;
  plugins: readonly { name: string; marketplace: string; enabled: boolean }[];
  /** Server name to what is read of it. Nothing else of the list is kept: its `env` and headers can hold the user's keys. */
  servers: ReadonlyMap<string, { enabled: boolean; signedOut: boolean }>;
}
export interface CodexStep {
  service: CodexService;
  kind: 'plugin' | 'local' | 'hosted';
  /** The arguments after `codex`, one list a command. */
  argvs: string[][];
  /** The lines a person can type. */
  commands: string[];
  /** `name@marketplace` of a plugin step. */
  plugin?: string;
}
export interface CodexOutcome {
  service: CodexService;
  ok: boolean;
  /** Codex said that the sign-in succeeded. */
  signedIn?: boolean;
  /** Its name appeared in Codex after the plan was made: left as it is, and not added by us. */
  already?: boolean;
  /** Its commands ran and Codex's lists could not be read afterwards: why. Neither added nor not added. */
  unconfirmed?: string;
  /** One line, at most 200 characters, without control characters. */
  message?: string;
}

/** OpenAI's catalogue under a ChatGPT sign-in, else under an API key or none. Codex loads it when it is started. */
export const OPENAI_CATALOGUES = ['openai-curated', 'openai-api-curated'] as const;

interface Route {
  route: ClaudeService['route'];
  /** A publisher's own marketplace; a plugin without one comes from OpenAI's catalogue. */
  publisher?: { source: string; marketplace: string };
}

const ROUTES: Readonly<Record<string, Route>> = {
  apify: { route: 'plugin', publisher: { source: 'apify/apify-codex-plugin', marketplace: 'apify-plugins' } },
  'chrome-devtools-mcp': { route: 'local' },
  context7: { route: 'plugin', publisher: { source: 'upstash/context7', marketplace: 'context7-marketplace' } },
  elevenlabs: { route: 'hosted' },
  figma: { route: 'plugin' },
  firecrawl: { route: 'hosted' },
  'fish-audio': { route: 'hosted' },
  github: { route: 'plugin' },
  higgsfield: { route: 'plugin' },
  'image-gen': { route: 'own' },
  klingai: { route: 'hosted' },
  markitdown: { route: 'local' },
  playwright: { route: 'local' },
  stitch: { route: 'own' },
};

const ACCESS: Readonly<Record<ClaudeService['route'], ClaudeService['access']>> = { plugin: 'sign-in', hosted: 'sign-in', local: 'none', own: 'token' };

const forCodex = ({ id, title, what, hint }: ClaudeService): CodexService => {
  const { route } = ROUTES[id]!;
  return { id, title, what, route, access: ACCESS[route], ...(hint ? { hint } : {}) };
};

export function codexServices(): CodexService[] {
  return claudeServices().map(forCodex).sort((a, b) => a.title.localeCompare(b.title, 'en'));
}

export function codexService(name: string): CodexService | undefined {
  const service = claudeService(name);
  return service && forCodex(service);
}

/** The config file as a person reads it: under CODEX_HOME where that is set. */
export function codexConfigFile(): string {
  const home = process.env.CODEX_HOME;
  return home ? path.join(home, 'config.toml') : '~/.codex/config.toml';
}

export const STITCH_VARIABLE = 'STITCH_API_KEY';

/** What the user adds for a service that takes their own key: Stitch's block names a variable, since `codex mcp add` has no option for a header. */
export function ownCodexCommand(service: CodexService): string {
  if (service.id === IMAGE_SERVER) return IMAGE_SERVER_ADD_COMMAND.replace('claude mcp add --scope local', 'codex mcp add');
  return [`[mcp_servers.${service.id}]`, `url = "${STITCH_SERVER_URL}"`, `env_http_headers = { "X-Goog-Api-Key" = "${STITCH_VARIABLE}" }`].join('\n');
}

export function findCodex(resolve: () => ResolvedClaudeCommand | null = () => resolveHostBinary({
  binaryName: 'codex', envVar: 'CODEX_BIN_PATH', adjacentWrappers: [['node_modules', '@openai', 'codex', 'bin', 'codex.js']], shimSource: () => 'node-wrapper',
})): CodexProgram {
  const command = resolve();
  if (!command) return { found: false, reason: 'Codex was not found on PATH. Install it first: npm install -g @openai/codex. If it is installed, set CODEX_BIN_PATH to the full path of its program.' };
  if (isCmdShimBridge(command.executable, command.prefixArgs)) {
    const shim = command.prefixArgs[command.prefixArgs.length - 1];
    return { found: false, reason: `Codex resolved to the Windows command shim "${shim}", which is not started through cmd.exe. ${CODEX_SHIM_HOST.advice}` };
  }
  return { found: true, executable: command.executable, prefixArgs: command.prefixArgs };
}

type Found = Extract<CodexProgram, { found: true }>;

const READ_TIMEOUT_MS = 60_000;
const STEP_TIMEOUT_MS = 180_000;
const SILENT = 'Codex did not say why.';
const noAnswer = (ms: number): string => `No answer from Codex after ${ms / 1000} seconds.`;

/**
 * Codex's own line about a failure. Its error stream carries warnings first, so the line that begins with "Error" wins. Only that one line is taken:
 * the lines below it can quote config.toml, keys included, and of the place in the file only its name and line number are added.
 */
function codexSaid(result: ProcessRunnerResult): string | undefined {
  // The runner's own text for a run that said nothing holds the whole command line.
  const lines = result.stderr.startsWith('Command failed:') ? [] : result.stderr.split(/[\r\n]+/).map(printable).filter(Boolean);
  const line = lines.find(text => /^error\b/i.test(text)) ?? lines[0];
  if (!line) return undefined;
  const at = lines.map(text => /^\d+:\s+(.+?\.toml):(\d+):\d+:/.exec(text)).find(Boolean);
  return oneLine(at ? `${line} (see ${at[1]}, line ${at[2]})` : line);
}

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? value as Record<string, unknown> : {});

type ReadOptions = { cwd: string; runner?: ProcessRunner };
type List = { what: string; args: string[]; pick: (value: unknown) => unknown };
type Read<T> = ({ ok: true } & T) | { ok: false; message: string };

const PLUGINS: List = { what: 'plugins', args: ['plugin', 'list', '--json'], pick: value => record(value).installed };
const SERVERS: List = { what: 'MCP servers', args: ['mcp', 'list', '--json'], pick: value => value };
const MARKETPLACES: List = { what: 'plugin marketplaces', args: ['plugin', 'marketplace', 'list', '--json'], pick: value => record(value).marketplaces };

/** The entries of one list of Codex, or why it cannot be said. */
async function readList(program: Found, list: List, options: ReadOptions): Promise<Read<{ entries: Record<string, unknown>[] }>> {
  const failed = (why: string): { ok: false; message: string } => ({ ok: false, message: `Codex could not list its ${list.what}: ${why}` });
  const result = await (options.runner ?? defaultProcessRunner)(program.executable, [...program.prefixArgs, ...list.args], { cwd: options.cwd, timeoutMs: READ_TIMEOUT_MS, closeStdin: true });
  if (result.timedOut) return failed(noAnswer(READ_TIMEOUT_MS));
  if (result.exitCode !== 0) return failed(codexSaid(result) ?? SILENT);
  // What was answered is never quoted, and neither is the parser's complaint, which quotes it.
  let entries: unknown;
  try {
    entries = list.pick(JSON.parse(result.stdout));
  } catch {
    entries = undefined;
  }
  return Array.isArray(entries) ? { ok: true, entries: entries.map(record) } : failed('its answer could not be read.');
}

/** What Codex has now, from the current folder. */
export async function readCodex(program: Found, options: ReadOptions): Promise<Read<{ state: CodexState }>> {
  const read: Record<string, unknown>[][] = [];
  for (const list of [PLUGINS, SERVERS, MARKETPLACES]) {
    const answer = await readList(program, list, options);
    if (!answer.ok) return answer;
    read.push(answer.entries);
  }
  const [plugins, servers, marketplaces] = read as [Record<string, unknown>[], Record<string, unknown>[], Record<string, unknown>[]];
  return {
    ok: true,
    state: {
      plugins: plugins.map(one => ({ name: String(one.name), marketplace: String(one.marketplaceName), enabled: one.installed === true && one.enabled === true })),
      servers: new Map(servers.map(one => [String(one.name), { enabled: one.enabled !== false, signedOut: one.auth_status === 'not_logged_in' }])),
      marketplaces: new Set(marketplaces.map(one => String(one.name))),
    },
  };
}

/** The server names a service goes by. */
const serverNames = (service: CodexService): string[] => (service.id === 'chrome-devtools-mcp' ? [service.id, 'chrome-devtools'] : [service.id]);

/** A plugin of this name from a marketplace of ours or of OpenAI. */
const pluginsOf = (service: CodexService, state: CodexState): CodexState['plugins'] => state.plugins.filter(plugin => plugin.name === service.id
  && (plugin.marketplace.startsWith('openai-') || plugin.marketplace === ROUTES[service.id]!.publisher?.marketplace));

/** A server that is there and switched off decides, also where its plugin is on: the service has no tools then. */
export function codexStatus(service: CodexService, state: CodexState): CodexStatus | undefined {
  const servers = serverNames(service).flatMap(name => state.servers.get(name) ?? []);
  if (servers.length > 0 && !servers.some(server => server.enabled)) return 'off';
  if (pluginsOf(service, state).some(plugin => plugin.enabled)) return 'plugin';
  return servers.length > 0 ? 'config' : undefined;
}

/** The set-up services whose server Codex calls signed out. */
export const signedOutOf = (states: readonly ServiceState[], state: CodexState): string[] => states
  .filter(one => one.connected === 'config' && one.service.access === 'sign-in')
  .flatMap(one => serverNames(one.service).filter(name => state.servers.get(name)?.signedOut));

const step = (service: CodexService, kind: CodexStep['kind'], argvs: string[][], plugin?: string): CodexStep => ({
  service, kind, argvs, commands: argvs.map(argv => ['codex', ...argv.filter(arg => arg !== '--json')].join(' ')), ...(plugin ? { plugin } : {}),
});

/**
 * The marketplace a plugin is added from: the one a switched-off copy came from (one of OpenAI's only while Codex lists it), else the publisher's, else
 * OpenAI's catalogue where Codex has it.
 */
function marketplaceOf(service: CodexService, state: CodexState | undefined): string | undefined {
  // The name goes back to Codex as an argument, so only a plain one is taken.
  const installed = state && pluginsOf(service, state).find(plugin => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(plugin.marketplace)
    && (!plugin.marketplace.startsWith('openai-') || state.marketplaces.has(plugin.marketplace)))?.marketplace;
  return installed ?? ROUTES[service.id]!.publisher?.marketplace ?? OPENAI_CATALOGUES.find(name => state?.marketplaces.has(name));
}

/**
 * One step a service, in the order of running: plugins, local servers, and the hosted ones last, so that nothing waits behind a sign-in. A service of the
 * route `own` gives none. `state`: undefined where Codex could not be asked. `noCatalogue`: plugins of OpenAI's catalogue while there is none.
 */
export function planCodex(services: readonly CodexService[], state: CodexState | undefined): { steps: CodexStep[]; noCatalogue: CodexService[] } {
  const steps: CodexStep[] = [];
  const noCatalogue: CodexService[] = [];
  for (const service of services) {
    if (service.route === 'plugin') {
      const marketplace = marketplaceOf(service, state);
      if (!marketplace) {
        noCatalogue.push(service);
        continue;
      }
      const plugin = `${service.id}@${marketplace}`;
      const { publisher } = ROUTES[service.id]!;
      const add = publisher && publisher.marketplace === marketplace && !state?.marketplaces.has(marketplace);
      steps.push(step(service, 'plugin', [...(add ? [['plugin', 'marketplace', 'add', publisher.source, '--json']] : []), ['plugin', 'add', plugin, '--json']], plugin));
    } else if (service.route === 'hosted') {
      steps.push(step(service, 'hosted', [['mcp', 'add', service.id, '--url', HOSTED_SERVERS[service.id]!]]));
    } else if (service.route === 'local') {
      const { entry } = loadMcpCatalog(new RegistryResolver().getRegistryDir())[service.id]!;
      steps.push(step(service, 'local', [['mcp', 'add', service.id, '--', entry.command as string, ...(entry.args as string[])]]));
    }
  }
  const order = { plugin: 0, local: 1, hosted: 2 };
  return { steps: steps.sort((a, b) => order[a.kind] - order[b.kind]), noCatalogue };
}

export interface RunCodexOptions {
  cwd: string;
  program: CodexProgram;
  runner?: ProcessRunner;
  watched?: WatchedRunner;
  signInTimeoutMs?: number;
  onStep?: (step: CodexStep) => void;
  /** A hosted add starts now, after the list was read once more: from here on Codex may wait for the sign-in. */
  onSignIn?: (step: CodexStep) => void;
  /** The sign-in address that Codex printed, while it waits. For the screen only. */
  onAddress?: (step: CodexStep, address: string) => void;
}

interface Attempt {
  message?: string;
  signedIn?: boolean;
  already?: boolean;
  /** Not one of its commands was run. */
  notRun?: boolean;
}

/** The address of a sign-in in a line of Codex: after its sentence about it, or alone on a line, and only http or https. */
function addressReader(found: (address: string) => void): (line: string) => void {
  let announced = false;
  let done = false;
  return raw => {
    const line = printable(raw);
    announced ||= /opening this URL/i.test(line);
    const match = (announced ? /https?:\/\/\S+/i : /^https?:\/\/\S+$/i).exec(line);
    if (done || !match || !URL.canParse(match[0])) return;
    done = true;
    found(match[0]);
  };
}

/** A hosted add can wait for the sign-in in the browser; the entry is written before that, so it stays. */
async function addHosted(step: CodexStep, program: Found, options: RunCodexOptions): Promise<Attempt> {
  const limit = options.signInTimeoutMs ?? STEP_TIMEOUT_MS;
  const result = await (options.watched ?? runWatchedProcess)(program.executable, [...program.prefixArgs, ...step.argvs[0]!], {
    cwd: options.cwd, timeoutMs: limit, onLine: addressReader(address => options.onAddress?.(step, address)),
  });
  if (result.timedOut) return { message: noAnswer(limit) };
  if (/Successfully logged in/.test(`${result.stdout}\n${result.stderr}`)) return { signedIn: true };
  return result.exitCode === 0 ? {} : { message: codexSaid(result) };
}

/** The commands of a plugin or local step one after the other; after a failure the rest of this step is not run. */
async function add(step: CodexStep, program: Found, options: RunCodexOptions): Promise<Attempt> {
  for (const argv of step.argvs) {
    const result = await (options.runner ?? defaultProcessRunner)(program.executable, [...program.prefixArgs, ...argv], { cwd: options.cwd, timeoutMs: STEP_TIMEOUT_MS, closeStdin: true });
    if (result.timedOut) return { message: noAnswer(STEP_TIMEOUT_MS) };
    if (result.exitCode !== 0) return { message: codexSaid(result) };
  }
  return {};
}

/**
 * `codex mcp add` replaces an entry of the same name without asking, and the plan can be minutes old: the list is read again directly before it.
 * Undefined: the name is free.
 */
async function nameTaken(step: CodexStep, program: Found, options: RunCodexOptions): Promise<Attempt | undefined> {
  const listed = await readList(program, SERVERS, options);
  if (!listed.ok) return { notRun: true, message: oneLine(`Not run. ${listed.message}`)! };
  const names = new Set(listed.entries.map(one => String(one.name)));
  return serverNames(step.service).some(name => names.has(name)) ? { already: true } : undefined;
}

/** One step after the other; a failure does not stop the next. What is added is what Codex lists and has switched on afterwards, not an exit code. */
export async function runCodex(steps: readonly CodexStep[], options: RunCodexOptions): Promise<CodexOutcome[]> {
  const { program } = options;
  if (!program.found) return steps.map(one => ({ service: one.service, ok: false, message: program.reason }));
  const attempts: Attempt[] = [];
  for (const one of steps) {
    options.onStep?.(one);
    const taken = one.kind === 'plugin' ? undefined : await nameTaken(one, program, options);
    if (!taken && one.kind === 'hosted') options.onSignIn?.(one);
    attempts.push(taken ?? await (one.kind === 'hosted' ? addHosted(one, program, options) : add(one, program, options)));
  }
  const after = await readCodex(program, options);
  return steps.map(({ service, kind, plugin }, index) => {
    const { message, signedIn, already, notRun } = attempts[index]!;
    if (already) return { service, ok: true, already };
    if (notRun) return { service, ok: false, message: message! };
    // What Codex said about an add that failed is kept: it is all that is known.
    if (!after.ok) return { service, ok: false, unconfirmed: after.message, ...(message ? { message } : {}) };
    const listed = after.state.servers.get(service.id);
    const installed = kind === 'plugin' && after.state.plugins.some(one => `${one.name}@${one.marketplace}` === plugin && one.enabled);
    // A plugin need not show a server: with a ChatGPT account an app takes its place.
    const added = kind === 'plugin' ? installed && listed?.enabled !== false : listed?.enabled === true;
    if (added) return { service, ok: true, ...(signedIn ? { signedIn } : {}) };
    const off = installed ? 'Added, but its server is switched off in Codex.' : listed && !listed.enabled ? 'Added, but switched off in Codex.' : undefined;
    return { service, ok: false, message: message ?? off ?? SILENT };
  });
}
