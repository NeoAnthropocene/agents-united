/**
 * Plan 035 N1 (slice 3) - the other names an integration's tools take on Claude Code when it does not come from `claude mcp add`.
 *
 * A server added with `claude mcp add --scope project <name>` keeps its name, and its tools are `mcp__<name>__<tool>`: the form a role's `tools:` line names.
 * A plugin's MCP server is another server. Seen on 2.1.291 with context7: after `claude plugin install context7@claude-plugins-official --scope project`,
 * `claude mcp list` and `/mcp` show `plugin:context7:context7`, and the running session loads it after `/reload-plugins`, with no restart. Its tools are named
 * `mcp__plugin_<plugin>_<server>__<tool>` (the host docs; context7 asks for authentication, so no tool name was seen). A claude.ai connector in the CLI is
 * `mcp__claude_ai_<Name>__<tool>` (seen for Firecrawl in earlier session records; the desktop app names a connector by an id of the user's own set-up instead, which a
 * static allowlist does not carry). A grant names one server, so a role that names only the first form cannot use the others: the table below adds the other
 * forms for the integrations that have them.
 *
 * Read on 2026-12-29 (ADR 0138): the Firecrawl plugin 2.22.0 declares a hosted server, https://mcp.firecrawl.dev/v2/mcp-search, and Apify's plugin 1.0.4 declares
 * https://mcp.apify.com/. Both ask for a sign-in, so their tool names were not seen under the plugin name. Markitdown and stitch have no plugin in the official
 * marketplace, so they have no plugin entry. The chrome-devtools-mcp plugin declares its server as `chrome-devtools`.
 */

export interface McpRoute {
  /** The plugin that carries the server, the key of the server in its manifest and the marketplace that lists the plugin. */
  plugin?: { name: string; server: string; marketplace: string };
  /** The name of the claude.ai connector in the CLI. */
  connector?: string;
}

const OFFICIAL = 'claude-plugins-official';
/** The marketplace of the built-in Anthropic Directory. */
const DIRECTORY = 'anthropic-plugin-directory';

export const CLAUDE_MCP_ROUTES: Readonly<Record<string, McpRoute>> = {
  apify: { plugin: { name: 'apify', server: 'apify', marketplace: DIRECTORY } },
  'chrome-devtools-mcp': { plugin: { name: 'chrome-devtools-mcp', server: 'chrome-devtools', marketplace: OFFICIAL } },
  context7: { plugin: { name: 'context7', server: 'context7', marketplace: OFFICIAL } },
  figma: { plugin: { name: 'figma', server: 'figma', marketplace: OFFICIAL } },
  firecrawl: { plugin: { name: 'firecrawl', server: 'firecrawl', marketplace: OFFICIAL }, connector: 'Firecrawl' },
  github: { plugin: { name: 'github', server: 'github', marketplace: OFFICIAL } },
  playwright: { plugin: { name: 'playwright', server: 'playwright', marketplace: OFFICIAL } },
};

/** A service a user can set up for Claude Code. */
export interface ClaudeService {
  /** The name roles declare, e.g. 'context7'. */
  id: string;
  title: string;
  /** A few words: 'library documentation'. */
  what: string;
  /** Best route: plugin, else hosted, else local; `own`: needs the user's key in the command, so we only print it. */
  route: 'plugin' | 'hosted' | 'local' | 'own';
  /** The claude.ai directory page, where the service has a connector. */
  connectorUrl?: string;
  /** What the user has to do once: 'sign-in' (through /mcp), 'token' (environment variable or a key in the command), 'none'. */
  access: 'sign-in' | 'token' | 'none';
  tokenVariable?: string;
  /** A tool that the user should deny, as the permission rule for this route. */
  deny?: string;
  /** Said before the choice where it matters: 'can spend credits', 'needs uv'. */
  hint?: string;
}

const CREDITS = 'can spend credits';
const directory = (name: string): string => `https://claude.ai/directory/${name}`;

/** Playwright and Chrome DevTools have plugins and stay local and pinned by default (ADR 0138 point 3). */
const SERVICES: readonly ClaudeService[] = [
  { id: 'apify', title: 'Apify', what: 'web data from ready-made scrapers', route: 'plugin', access: 'sign-in' },
  { id: 'chrome-devtools-mcp', title: 'Chrome DevTools', what: 'inspect and measure pages in Chrome', route: 'local', access: 'none' },
  { id: 'context7', title: 'Context7', what: 'library documentation', route: 'plugin', access: 'sign-in', connectorUrl: directory('context7') },
  { id: 'elevenlabs', title: 'ElevenLabs', what: 'voice and sound', route: 'hosted', access: 'sign-in', hint: CREDITS },
  { id: 'figma', title: 'Figma', what: 'design files', route: 'plugin', access: 'sign-in', connectorUrl: directory('figma') },
  {
    id: 'firecrawl', title: 'Firecrawl', what: 'web search and scraping', route: 'plugin', access: 'sign-in', connectorUrl: directory('firecrawl'),
    deny: `${pluginServerGrant('firecrawl')}__firecrawl_save_skill`,
  },
  { id: 'fish-audio', title: 'Fish Audio', what: 'voice generation', route: 'hosted', access: 'sign-in', hint: CREDITS },
  { id: 'github', title: 'GitHub', what: 'repositories, issues and pull requests', route: 'plugin', access: 'token', tokenVariable: 'GITHUB_PERSONAL_ACCESS_TOKEN' },
  { id: 'higgsfield', title: 'Higgsfield', what: 'video and image generation', route: 'hosted', access: 'sign-in', hint: CREDITS },
  { id: 'image-gen', title: 'Image generation', what: 'images from a text prompt', route: 'own', access: 'token' },
  { id: 'klingai', title: 'Kling AI', what: 'video generation', route: 'hosted', access: 'sign-in', hint: CREDITS },
  { id: 'markitdown', title: 'MarkItDown', what: 'turn documents into Markdown', route: 'local', access: 'none', hint: 'needs uv' },
  { id: 'playwright', title: 'Playwright', what: 'drive a browser', route: 'local', access: 'none' },
  { id: 'stitch', title: 'Stitch', what: 'UI design generation', route: 'own', access: 'token' },
];

/** Another name a role or a user gives a service. */
const ALIASES: ReadonlyMap<string, string> = new Map([['chrome-devtools', 'chrome-devtools-mcp']]);

/** The service of a name, whatever its case; undefined for an unknown one. */
export function claudeService(id: string): ClaudeService | undefined {
  const name = id.trim().toLowerCase();
  const wanted = ALIASES.get(name) ?? name;
  const found = SERVICES.find(service => service.id === wanted);
  return found ? { ...found } : undefined;
}

export function claudeServices(): ClaudeService[] {
  return SERVICES.map(service => ({ ...service }));
}

/** The host replaces any character outside `A-Z`, `a-z`, `0-9`, `_` and `-` with `_` in the segments of a tool name. */
function segment(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, '_');
}

/** `mcp__plugin_<plugin>_<server>` for an integration that a plugin brings as an MCP server, else undefined. */
export function pluginServerGrant(integration: string): string | undefined {
  const plugin = CLAUDE_MCP_ROUTES[integration]?.plugin;
  return plugin ? `mcp__plugin_${segment(plugin.name)}_${segment(plugin.server)}` : undefined;
}

/** `mcp__claude_ai_<Name>` for an integration whose connector name was seen, else undefined. */
export function connectorServerGrant(integration: string): string | undefined {
  const connector = CLAUDE_MCP_ROUTES[integration]?.connector;
  return connector ? `mcp__claude_ai_${segment(connector)}` : undefined;
}

/** Splits `mcp__<server>` or `mcp__<server>__<tool>` into its server segment and its tool, if any. */
function parse(grant: string): { server: string; tool?: string } | undefined {
  if (!grant.startsWith('mcp__')) return undefined;
  const rest = grant.slice('mcp__'.length);
  const cut = rest.indexOf('__');
  return cut === -1 ? { server: rest } : { server: rest.slice(0, cut), tool: rest.slice(cut + 2) };
}

/** Each `mcp__<integration>` or `mcp__<integration>__<tool>` grant followed by the same grant under the plugin name and the connector name, where there are any. */
export function withRoutes(grants: readonly string[]): string[] {
  const out: string[] = [];
  const add = (grant: string): void => {
    if (!out.includes(grant)) out.push(grant);
  };
  for (const grant of grants) {
    add(grant);
    const parsed = parse(grant);
    if (!parsed) continue;
    for (const other of [pluginServerGrant(parsed.server), connectorServerGrant(parsed.server)]) {
      if (other) add(parsed.tool === undefined ? other : `${other}__${parsed.tool}`);
    }
  }
  return out;
}

/** The integration behind a grant, whichever route its name comes from; the server segment itself when the grant is a manual one. */
export function integrationOf(grant: string): string {
  const parsed = parse(grant);
  if (!parsed) return grant;
  for (const integration of Object.keys(CLAUDE_MCP_ROUTES)) {
    for (const prefix of [pluginServerGrant(integration), connectorServerGrant(integration)]) {
      if (prefix && (grant === prefix || grant.startsWith(`${prefix}__`))) return integration;
    }
  }
  return parsed.server;
}
