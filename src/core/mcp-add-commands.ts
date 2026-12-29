import { McpLocationRegistry } from './mcp-locations.js';

/**
 * ADR 0079 - the add commands that the doctor and the install panel print, from one table.
 *
 * A hosted server is added by its address (ADR 0138), and the image server is a stdio server that the user starts with their own key. None of them has a stdio definition that
 * agents-universe could write, so none takes the generic `<command>` form or the `npx -y <name>` fallback: the doctor and the install panel print the command, and no file is
 * written. The media URLs below are the ones in `registry/skills/mcp-setup/references/media-setup.md`; the image command is the base command of
 * `registry/skills/mcp-setup/references/claude-code.md`. Tests read both references and compare.
 */

/** The four hosted HTTP servers of the motion and sound designers, and the endpoint of each (human OAuth sign-in follows in `/mcp`). */
export const HOSTED_MEDIA_SERVERS: Readonly<Record<string, string>> = {
  higgsfield: 'https://mcp.higgsfield.ai/mcp',
  klingai: 'https://kling.ai/mcp',
  elevenlabs: 'https://api.elevenlabs.io/v1/mcp',
  'fish-audio': 'https://api.fish.audio/mcp',
};

/** Every hosted server that needs no key in a header: the user signs in through the browser (Context7 also answers without an account). */
export const HOSTED_SERVERS: Readonly<Record<string, string>> = {
  context7: 'https://mcp.context7.com/mcp',
  apify: 'https://mcp.apify.com',
  firecrawl: 'https://mcp.firecrawl.dev/v2/mcp-oauth',
  figma: 'https://mcp.figma.com/mcp',
  ...HOSTED_MEDIA_SERVERS,
};

/** Stitch's hosted server takes the user's own key in a header, so, like GitHub's, its entry is printed and never written. */
export const STITCH_SERVER_URL = 'https://stitch.googleapis.com/mcp';
export const STITCH_HEADERS = { 'X-Goog-Api-Key': '<your-key>' };

/** The Firecrawl tool that can overwrite or disable a team's saved instructions. The hosted server offers no switch for it, so each host switches the tool off. */
const FIRECRAWL_SAVE_SKILL = 'firecrawl_save_skill';

const hostedUrl = (name: string): string | undefined => (Object.prototype.hasOwnProperty.call(HOSTED_SERVERS, name) ? HOSTED_SERVERS[name] : undefined);

/** The name of the optional image server, which the creative designer reaches through its one tool. */
export const IMAGE_SERVER = 'image-gen';

/** The reviewed command for the image server with the Gemini key (another provider's key pair is in the same reference). The version is pinned to a number, not to a floating tag. */
export const IMAGE_SERVER_ADD_COMMAND =
  'claude mcp add --scope local image-gen --env GEMINI_API_KEY=<your-ai-studio-key> --env IMAGE_PROVIDER=gemini --env SKIP_PROMPT_ENHANCEMENT=true --env IMAGE_OUTPUT_DIR=<absolute path of the project>/assets/generated -- npx -y mcp-image@0.20.1';

/**
 * ADR 0138 - GitHub's own hosted server, which replaces the archived npm package. It takes the user's token in a header, so no entry is written: each host gets
 * the form its own page shows (github/github-mcp-server, docs/installation-guides, read on 2026-12-29), with the token left for the user to fill in.
 */
export const GITHUB_SERVER_URL = 'https://api.githubcopilot.com/mcp/';

/** The names the GitHub server goes by; Antigravity calls it `github-mcp-server`. */
const isGitHub = (name: string): boolean => name === 'github' || name === 'github-mcp-server';

const GITHUB_HEADERS = { Authorization: 'Bearer <your-token>' };

const NEVER_WRITTEN = 'agents-universe never writes a credential';

const GITHUB_CLAUDE_COMMAND =
  `claude mcp add --scope local --transport http github ${GITHUB_SERVER_URL} --header "Authorization: ${GITHUB_HEADERS.Authorization}" (run it yourself with your own GitHub token; ` +
  `--scope local keeps it out of the shared .mcp.json; ${NEVER_WRITTEN}). The other way is the plugin github@claude-plugins-official, which reads GITHUB_PERSONAL_ACCESS_TOKEN from your environment`;

/** The entry to add by hand, as one line of JSON members with a space after each colon and comma. */
const jsonEntry = (name: string, entry: Record<string, unknown>): string => {
  const value = (item: unknown): string => {
    if (Array.isArray(item)) return `[${item.map(value).join(', ')}]`;
    return item !== null && typeof item === 'object'
      ? `{ ${Object.entries(item).map(([key, inner]) => `"${key}": ${value(inner)}`).join(', ')} }`
      : JSON.stringify(item);
  };
  return `"${name}": ${value(entry)}`;
};

/** Stitch or a hosted server on Cline: the command its pages document, or for a key in a header the settings entry, as for GitHub. */
function clineAddCommand(server: string, workspaceRoot: string): string | undefined {
  const name = server.trim().toLowerCase();
  if (name === 'stitch') {
    const entry = { url: STITCH_SERVER_URL, type: 'streamableHttp', headers: STITCH_HEADERS, disabled: false };
    return `Add it to ${McpLocationRegistry.getPrimaryWritePath('cline', workspaceRoot)} under "mcpServers": ${jsonEntry(server, entry)}, with your Stitch key in place of <your-key> (${NEVER_WRITTEN})`;
  }
  const url = hostedUrl(name);
  if (url === undefined) return undefined;
  const signIn = name === 'context7' ? 'it works without an account, and `cline mcp` shows the server' : 'then sign in through `cline mcp`';
  const warning = name === 'firecrawl'
    ? `. Its tool ${FIRECRAWL_SAVE_SKILL} can overwrite a team's saved instructions, and Cline's pages document no way to switch off a single tool of a server`
    : '';
  return `Add it with: cline mcp add ${name} ${url} --transport http, ${signIn} (${NEVER_WRITTEN})${warning}`;
}

/** What to do about the GitHub server on one host: the entry or the command, never a written file. */
function githubAddCommand(host: string, server: string, workspaceRoot: string): string {
  const into = (file: string, entry: Record<string, unknown>): string =>
    `Add it to ${file} under "mcpServers": ${jsonEntry(server, entry)}, with your GitHub token in place of <your-token> (${NEVER_WRITTEN})`;
  if (host === 'claude') return `Add it with: ${GITHUB_CLAUDE_COMMAND}`;
  if (host === 'antigravity') {
    return into('~/.gemini/config/mcp_config.json (a file that is not in version control)', { serverUrl: GITHUB_SERVER_URL, headers: GITHUB_HEADERS });
  }
  if (host === 'cursor') return into('~/.cursor/mcp.json', { url: GITHUB_SERVER_URL, headers: GITHUB_HEADERS });
  if (host === 'cline') {
    return into(McpLocationRegistry.getPrimaryWritePath('cline', workspaceRoot), { url: GITHUB_SERVER_URL, type: 'streamableHttp', headers: GITHUB_HEADERS, disabled: false });
  }
  return `Add GitHub's hosted server ${GITHUB_SERVER_URL} with your own token in an Authorization header, as this host's documentation shows (${NEVER_WRITTEN})`;
}

const STITCH_CLAUDE_COMMAND =
  `claude mcp add --scope local --transport http stitch ${STITCH_SERVER_URL} --header "X-Goog-Api-Key: ${STITCH_HEADERS['X-Goog-Api-Key']}" (run it yourself with your own Stitch key; ` +
  `--scope local keeps it out of the shared .mcp.json; ${NEVER_WRITTEN})`;

/** Whether the server has no stdio definition to write: a hosted server (GitHub's and Stitch's among them) or the image server. */
export function hasNoStdioDefinition(server: string): boolean {
  const name = server.trim().toLowerCase();
  return isGitHub(name) || name === 'stitch' || name === IMAGE_SERVER || hostedUrl(name) !== undefined;
}

/** The Claude Code command for a server that has no definition to write, as a sentence for the user to act on, or undefined for any other server. */
export function claudeAddCommand(server: string): string | undefined {
  const name = server.trim().toLowerCase();
  if (isGitHub(name)) return GITHUB_CLAUDE_COMMAND;
  if (name === 'stitch') return STITCH_CLAUDE_COMMAND;
  if (name === IMAGE_SERVER) {
    return `from the project folder (cd <absolute path of the project>), run it yourself with your own key: ${IMAGE_SERVER_ADD_COMMAND} (the key pair of another provider is in the skill mcp-setup, references/claude-code.md)`;
  }
  const url = hostedUrl(name);
  if (url === undefined) return undefined;
  const signIn = name === 'context7' ? 'it works without an account, and /mcp shows the connection' : 'then sign in through /mcp';
  const deny = name === 'firecrawl'
    ? `. Also deny the tool that can overwrite a team's saved instructions: add the permission rule mcp__firecrawl__${FIRECRAWL_SAVE_SKILL} to permissions.deny in .claude/settings.json`
    : '';
  return `claude mcp add --scope project --transport http ${name} ${url}, ${signIn} (${NEVER_WRITTEN})${deny}`;
}

/**
 * The host's own command for registering a server, PRINTED for the user to run. `agents doctor` never executes it, never installs a server and never writes an MCP config file.
 * The GitHub server gets its own form on each host. On Cline a hosted server gets `cline mcp add` with its address and Stitch its settings entry. A hosted server and the image server get the command of the table on Claude Code. On Antigravity a hosted server gets the `serverUrl`
 * entry for `.agents/mcp_config.json` (the media servers were seen to connect, with the sign-in through `/mcp`, on 2026-11-24), Stitch the entry with its key for the global file, and the
 * image server a statement that no command is verified (Antigravity generates images itself); every other server keeps the generic form.
 */
export function mcpAddCommand(host: string, server: string, workspaceRoot: string): string {
  if (isGitHub(server.trim().toLowerCase())) return githubAddCommand(host, server, workspaceRoot);
  const special = claudeAddCommand(server);
  if (host === 'antigravity') {
    const key = server.trim().toLowerCase();
    if (key === 'stitch') {
      return `Add it to ~/.gemini/config/mcp_config.json (a file that is not in version control) under "mcpServers": ` +
        `${jsonEntry(server, { serverUrl: STITCH_SERVER_URL, headers: STITCH_HEADERS })}, with your Stitch key in place of <your-key> (${NEVER_WRITTEN})`;
    }
    const url = hostedUrl(key);
    if (url !== undefined) {
      const entry = { serverUrl: url, ...(key === 'firecrawl' ? { disabledTools: [FIRECRAWL_SAVE_SKILL] } : {}) };
      const signIn = key === 'context7' ? 'it works without an account, and /mcp shows the connection' : 'then sign in through /mcp';
      return `Add it to .agents/mcp_config.json under "mcpServers": ${jsonEntry(server, entry)}, ${signIn} (${NEVER_WRITTEN})`;
    }
    if (special !== undefined) {
      return `No verified add command for ${server} on Antigravity (it generates images itself, through its built-in image-generator subagent, and ${server} is a stdio server that needs your own provider key); see the skill mcp-setup, references/claude-code.md.`;
    }
    return `Add it with: agy mcp add ${server} -- <command> [args...]`;
  }
  if (host === 'cline') {
    const hosted = clineAddCommand(server, workspaceRoot);
    if (hosted !== undefined) return hosted;
    const settingsPath = McpLocationRegistry.getPrimaryWritePath('cline', workspaceRoot);
    return `Add it with the interactive wizard: cline mcp install|add <name> (or cline config mcp for the current list); settings live in ${settingsPath}.`;
  }
  return special !== undefined ? `Add it with: ${special}` : `Add it with: claude mcp add ${server} -- <command> [args...]`;
}
