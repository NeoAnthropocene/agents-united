import { McpLocationRegistry } from './mcp-locations.js';

/**
 * ADR 0079 - the add commands that the doctor and the install panel print, from one table.
 *
 * The creative, motion and sound designers declare their media servers by name. Four of them are hosted HTTP servers that the user signs in to; the fifth, `image-gen`, is a stdio
 * server that the user starts with their own key. None of the five has a stdio definition that agents-universe could write, so none of them takes the generic `<command>` form or the
 * `npx -y <name>` fallback: the doctor and the install panel print the command that the `mcp-setup` references give, and no file is written. The URLs below are the ones in
 * `registry/skills/mcp-setup/references/media-setup.md`; the image command is the base command of `registry/skills/mcp-setup/references/claude-code.md`. Tests read both references
 * and compare.
 */

/** The four hosted HTTP servers of the motion and sound designers, and the endpoint of each (human OAuth sign-in follows in `/mcp`). */
export const HOSTED_MEDIA_SERVERS: Readonly<Record<string, string>> = {
  higgsfield: 'https://mcp.higgsfield.ai/mcp',
  klingai: 'https://kling.ai/mcp',
  elevenlabs: 'https://api.elevenlabs.io/v1/mcp',
  'fish-audio': 'https://api.fish.audio/mcp',
};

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
  const value = (item: unknown): string =>
    item !== null && typeof item === 'object'
      ? `{ ${Object.entries(item).map(([key, inner]) => `"${key}": ${value(inner)}`).join(', ')} }`
      : JSON.stringify(item);
  return `"${name}": ${value(entry)}`;
};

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

/** Whether the server has no stdio definition to write: a hosted media server, the image server, or GitHub's hosted server. */
export function hasNoStdioDefinition(server: string): boolean {
  const name = server.trim().toLowerCase();
  return isGitHub(name) || name === IMAGE_SERVER || Object.prototype.hasOwnProperty.call(HOSTED_MEDIA_SERVERS, name);
}

/** The Claude Code command for a server that has no definition to write, as a sentence for the user to act on, or undefined for any other server. */
export function claudeAddCommand(server: string): string | undefined {
  const name = server.trim().toLowerCase();
  if (isGitHub(name)) return GITHUB_CLAUDE_COMMAND;
  if (name === IMAGE_SERVER) {
    return `from the project folder (cd <absolute path of the project>), run it yourself with your own key: ${IMAGE_SERVER_ADD_COMMAND} (the key pair of another provider is in the skill mcp-setup, references/claude-code.md)`;
  }
  if (Object.prototype.hasOwnProperty.call(HOSTED_MEDIA_SERVERS, name)) {
    return `claude mcp add --scope project --transport http ${name} ${HOSTED_MEDIA_SERVERS[name]}, then sign in through /mcp (agents-universe never writes a credential)`;
  }
  return undefined;
}

/**
 * The host's own command for registering a server, PRINTED for the user to run. `agents doctor` never executes it, never installs a server and never writes an MCP config file.
 * The GitHub server gets its own form on each host. The five servers of ADR 0079 get the command of the table on Claude Code. On Antigravity a hosted server gets the `serverUrl` entry for `.agents/mcp_config.json` (seen to connect, with the
 * sign-in through `/mcp`, on 2026-11-24) and the image server a statement that no command is verified (Antigravity generates images itself); every other server keeps the generic form.
 */
export function mcpAddCommand(host: string, server: string, workspaceRoot: string): string {
  if (isGitHub(server.trim().toLowerCase())) return githubAddCommand(host, server, workspaceRoot);
  const special = claudeAddCommand(server);
  if (host === 'antigravity') {
    const key = server.trim().toLowerCase();
    const url = Object.prototype.hasOwnProperty.call(HOSTED_MEDIA_SERVERS, key) ? HOSTED_MEDIA_SERVERS[key] : undefined;
    if (url !== undefined) {
      return `Add it to .agents/mcp_config.json under "mcpServers": "${server}": { "serverUrl": "${url}" }, then sign in through /mcp (agents-universe never writes a credential)`;
    }
    if (special !== undefined) {
      return `No verified add command for ${server} on Antigravity (it generates images itself, through its built-in image-generator subagent, and ${server} is a stdio server that needs your own provider key); see the skill mcp-setup, references/claude-code.md.`;
    }
    return `Add it with: agy mcp add ${server} -- <command> [args...]`;
  }
  if (host === 'cline') {
    const settingsPath = McpLocationRegistry.getPrimaryWritePath('cline', workspaceRoot);
    return `Add it with the interactive wizard: cline mcp install|add <name> (or cline config mcp for the current list); settings live in ${settingsPath}.`;
  }
  return special !== undefined ? `Add it with: ${special}` : `Add it with: claude mcp add ${server} -- <command> [args...]`;
}
