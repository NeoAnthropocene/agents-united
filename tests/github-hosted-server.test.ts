import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import fse from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PrerequisiteChecker } from '../src/core/prerequisites.js';
import { GITHUB_SERVER_URL, mcpAddCommand } from '../src/core/mcp-add-commands.js';
import { loadMcpCatalog } from '../src/core/antigravity-mcp.js';

/**
 * ADR 0138 point 6: nothing we write starts the archived `@modelcontextprotocol/server-github`; GitHub's own hosted server replaces it. It needs
 * the user's token, so no entry is written: the entry is printed, in the form each host reads (github/github-mcp-server, docs/installation-guides,
 * read on 2026-12-29).
 */
describe("GitHub's hosted server", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await fse.mkdtemp(path.join(os.tmpdir(), 'au-github-'));
  });
  afterEach(async () => {
    await fse.remove(dir);
  });

  it('has no definition to write, also under the name Antigravity uses', async () => {
    for (const name of ['github', 'github-mcp-server']) expect(PrerequisiteChecker.getMcpDefinition(name), name).toBeUndefined();
    const file = path.join(dir, 'mcp.json');
    const result = await PrerequisiteChecker.autoConfigureConfigFile(file, ['github']);
    expect([result.addedServers, result.skippedServers]).toEqual([[], ['github']]);
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).mcpServers).toEqual({});
  });

  it('keeps an entry an existing install already has', async () => {
    const file = path.join(dir, 'mcp.json');
    const own = { command: 'npx', args: ['-y', '@modelcontextprotocol/server-github'] };
    await fse.writeJson(file, { mcpServers: { github: own } });
    const result = await PrerequisiteChecker.autoConfigureConfigFile(file, ['github']);
    expect([result.addedServers, result.skippedServers]).toEqual([[], []]);
    expect((await fse.readJson(file)).mcpServers.github).toEqual(own);
  });

  it.each([
    ['claude', ['claude mcp add --scope local --transport http github https://api.githubcopilot.com/mcp/ --header "Authorization: Bearer <your-token>"', 'github@claude-plugins-official', 'GITHUB_PERSONAL_ACCESS_TOKEN']],
    ['antigravity', ['~/.gemini/config/mcp_config.json', '"serverUrl": "https://api.githubcopilot.com/mcp/"', '"Authorization": "Bearer <your-token>"']],
    ['cursor', ['~/.cursor/mcp.json', '"url": "https://api.githubcopilot.com/mcp/"', '"Authorization": "Bearer <your-token>"']],
    ['codex', ['https://api.githubcopilot.com/mcp/']],
  ])('prints what to do on %s, with the token left to the user', (host, parts) => {
    const text = mcpAddCommand(host, 'github', '/work/project');
    for (const part of parts) expect(text).toContain(part);
    expect(text).toContain('never writes a credential');
    expect(text).not.toContain('server-github');
  });

  it('is what the install panel says for the targeted hosts that miss it', async () => {
    const evaluation = await new PrerequisiteChecker().evaluate(
      { name: 'x', prerequisites: { requiredMcps: [{ name: 'github', purpose: 'p' }] } } as never,
      { cwd: dir, targetHosts: ['claude', 'agents', 'cursor', 'cline'] },
    );
    const item = evaluation.items[0]!;
    // A retired harness that a caller still names is no target.
    expect(`${item.missingInHosts} ${item.details}`).not.toMatch(/cline/i);
    // The machine's own user files may hold a github server; only the missing hosts are told anything.
    for (const [label, host] of [['Claude Code', 'claude'], ['Google Antigravity', 'antigravity'], ['Cursor', 'cursor']] as const) {
      if (item.missingInHosts!.includes(label)) expect(item.details, host).toContain(mcpAddCommand(host, 'github', dir));
    }
  });

  it('is the packaged Antigravity entry, which needs a token and so is never written', () => {
    const server = loadMcpCatalog(path.resolve('registry')).github!;
    expect(server.entry).toEqual({ serverUrl: GITHUB_SERVER_URL });
    expect(server.requiresEnv).toEqual(['GITHUB_PERSONAL_ACCESS_TOKEN']);
  });

  it('is started by no file of src or of the packaged Antigravity entries', () => {
    const files = [...fs.readdirSync(path.resolve('src/core')).map(file => path.join('src/core', file)), 'registry/hosts/antigravity/mcp/servers.json'];
    for (const file of files) expect(fs.readFileSync(path.resolve(file), 'utf8'), file).not.toContain('server-github');
  });
});

describe('a server found only in the Roo Code settings', () => {
  it('is named as Roo Code, not by the internal id of the location', async () => {
    const appData = await fse.mkdtemp(path.join(os.tmpdir(), 'au-roo-'));
    const saved = process.env.APPDATA;
    process.env.APPDATA = appData;
    try {
      await fse.outputJson(path.join(appData, 'Code/User/globalStorage/rooveterinaryinc.roo-cline/settings/cline_mcp_settings.json'), { mcpServers: { 'roo-only': { command: 'x' } } });
      const evaluation = await new PrerequisiteChecker().evaluate(
        { name: 'x', prerequisites: { requiredMcps: [{ name: 'roo-only', purpose: 'p' }] } } as never,
        { cwd: appData, targetHosts: ['claude'] },
      );
      expect(evaluation.items[0]!.details).toContain('Detected in Roo Code;');
    } finally {
      if (saved === undefined) delete process.env.APPDATA;
      else process.env.APPDATA = saved;
      await fse.remove(appData);
    }
  });
});
