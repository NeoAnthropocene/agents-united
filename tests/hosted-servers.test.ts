import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import fse from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadMcpCatalog } from '../src/core/antigravity-mcp.js';
import { HOSTED_MEDIA_SERVERS, HOSTED_SERVERS, STITCH_HEADERS, STITCH_SERVER_URL, mcpAddCommand } from '../src/core/mcp-add-commands.js';
import { PrerequisiteChecker } from '../src/core/prerequisites.js';
import { isolateHome } from './helpers/isolated-home.js';

/**
 * ADR 0138: "connected, plugin/connector, hosted address, pinned local". A service with an official hosted server is named by its address;
 * the three tools without one start at the tested pin.
 */
isolateHome();

const catalog = loadMcpCatalog(path.resolve('registry'));
const pins = JSON.parse(fs.readFileSync(path.resolve('registry/tested-pins.json'), 'utf8')) as { entries: { id: string; pin: { version: string } }[] };
const pin = (id: string): string => pins.entries.find(entry => entry.id === id)!.pin.version;
const NEW_HOSTED: Record<string, string> = {
  context7: 'https://mcp.context7.com/mcp',
  apify: 'https://mcp.apify.com',
  firecrawl: 'https://mcp.firecrawl.dev/v2/mcp-oauth',
  figma: 'https://mcp.figma.com/mcp',
};
const LOCAL: Record<string, { command: string; args: string[] }> = {
  playwright: { command: 'npx', args: ['-y', `@playwright/mcp@${pin('playwright-mcp')}`] },
  'chrome-devtools-mcp': { command: 'npx', args: ['-y', `chrome-devtools-mcp@${pin('chrome-devtools-mcp')}`] },
  markitdown: { command: 'uvx', args: [`markitdown-mcp@${pin('markitdown-mcp')}`] },
};
const DENY = 'mcp__firecrawl__firecrawl_save_skill';

describe('the table of hosted servers and the packaged catalog', () => {
  it('holds the four services beside the media servers, whose own table is unchanged', () => {
    expect(HOSTED_SERVERS).toEqual({ ...NEW_HOSTED, ...HOSTED_MEDIA_SERVERS });
    expect(Object.keys(HOSTED_MEDIA_SERVERS).sort()).toEqual(['elevenlabs', 'fish-audio', 'higgsfield', 'klingai']);
    expect(STITCH_SERVER_URL).toBe('https://stitch.googleapis.com/mcp');
  });

  it('names each of them by the address of the table, with no variable to set', () => {
    for (const [name, url] of Object.entries(HOSTED_SERVERS)) {
      expect(catalog[name]!.entry.serverUrl, name).toBe(url);
      expect(catalog[name]!.requiresEnv, name).toEqual([]);
      expect(catalog[name]!.optionalEnv, name).toEqual([]);
    }
    for (const name of ['context7', 'apify', 'figma']) expect(catalog[name]!.entry, name).toEqual({ serverUrl: NEW_HOSTED[name] });
  });

  it('switches off the one Firecrawl tool that can overwrite saved instructions', () => {
    expect(catalog.firecrawl!.entry).toEqual({ serverUrl: NEW_HOSTED.firecrawl, disabledTools: ['firecrawl_save_skill'] });
  });

  it("names Stitch by its address, still needing the user's key, in its own header", () => {
    expect(catalog.stitch!.entry).toEqual({ serverUrl: STITCH_SERVER_URL });
    expect(catalog.stitch!.requiresEnv).toEqual(['STITCH_API_KEY']);
    expect(catalog.stitch!.keyHeader).toBe('X-Goog-Api-Key');
    expect(STITCH_HEADERS).toEqual({ 'X-Goog-Api-Key': '<your-key>' });
  });

  it('starts the three tools without a hosted server at the tested pin', () => {
    for (const [name, entry] of Object.entries(LOCAL)) expect(catalog[name]!.entry, name).toEqual(entry);
    expect(Object.keys(catalog).filter(name => catalog[name]!.entry.command !== undefined).sort()).toEqual(Object.keys(LOCAL).sort());
  });
});

describe('the server definitions', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await fse.mkdtemp(path.join(os.tmpdir(), 'au-hosted-'));
  });
  afterEach(async () => {
    await fse.remove(dir);
  });

  it('are undefined for every hosted server, so nothing is written for them', async () => {
    const names = [...Object.keys(HOSTED_SERVERS), 'stitch', 'Firecrawl '];
    for (const name of names) expect(PrerequisiteChecker.getMcpDefinition(name), name).toBeUndefined();
    const file = path.join(dir, 'mcp.json');
    const result = await PrerequisiteChecker.autoConfigureConfigFile(file, names);
    expect([result.addedServers, result.skippedServers]).toEqual([[], names]);
    expect(PrerequisiteChecker.generateClientConfig('claude', names)).toEqual({ mcpServers: {} });
  });

  it('come from the packaged catalog for the local tools, also under the short Chrome DevTools name', () => {
    for (const [name, entry] of Object.entries(LOCAL)) expect(PrerequisiteChecker.getMcpDefinition(name), name).toEqual(entry);
    expect(PrerequisiteChecker.getMcpDefinition('chrome-devtools')).toEqual(LOCAL['chrome-devtools-mcp']);
  });

  it('hand out a copy, so a caller cannot change what the next one gets', () => {
    PrerequisiteChecker.getMcpDefinition('playwright')!.args.push('--mine');
    expect(PrerequisiteChecker.getMcpDefinition('playwright')).toEqual(LOCAL.playwright);
  });
});

describe('the add command of a hosted server', () => {
  const claude = (name: string): string => mcpAddCommand('claude', name, '/work/project');
  const antigravity = (name: string): string => mcpAddCommand('antigravity', name, '/work/project');

  it.each(Object.entries(NEW_HOSTED))('on Claude adds %s over HTTP at project scope, then points to /mcp', (name, url) => {
    const text = claude(name);
    expect(text).toContain(`claude mcp add --scope project --transport http ${name} ${url}`);
    expect(text).toContain('/mcp');
    expect(text).toContain('never writes a credential');
    expect(text).not.toContain('<command>');
  });

  it('says that Context7 works without an account', () => {
    expect(claude('context7')).toMatch(/without an account/);
    expect(antigravity('context7')).toMatch(/without an account/);
    expect(claude('apify')).not.toMatch(/without an account/);
  });

  it('says on Claude to deny the Firecrawl tool, and for no other server', () => {
    expect(claude('firecrawl')).toContain(DENY);
    expect(claude('firecrawl')).toContain('.claude/settings.json');
    for (const name of ['context7', 'apify', 'figma']) expect(claude(name), name).not.toContain(DENY);
  });

  it('prints the serverUrl entry on Antigravity, with the Firecrawl tool switched off', () => {
    for (const [name, url] of Object.entries(NEW_HOSTED)) {
      const tools = name === 'firecrawl' ? ', "disabledTools": ["firecrawl_save_skill"]' : '';
      const text = antigravity(name);
      expect(text, name).toContain(`"${name}": { "serverUrl": "${url}"${tools} }`);
      expect(text, name).toContain('.agents/mcp_config.json');
      expect(text, name).toContain('/mcp');
    }
  });

  it('leaves Stitch to the user with their own key, outside the shared files', () => {
    const text = claude('stitch');
    expect(text).toContain('claude mcp add --scope local --transport http stitch https://stitch.googleapis.com/mcp --header "X-Goog-Api-Key: <your-key>"');
    expect(text).toContain('never writes a credential');
    const agy = antigravity('stitch');
    expect(agy).toContain('~/.gemini/config/mcp_config.json');
    expect(agy).toContain('"stitch": { "serverUrl": "https://stitch.googleapis.com/mcp", "headers": { "X-Goog-Api-Key": "<your-key>" } }');
    expect(agy).not.toContain('.agents/');
  });

  it('gives the local tools their whole command on Claude Code, and keeps the generic form on Antigravity', () => {
    for (const [name, { command, args }] of Object.entries(LOCAL)) {
      expect(claude(name), name).toBe(`Add it with: claude mcp add --scope project ${name} -- ${command} ${args.join(' ')}`);
      expect(antigravity(name), name).toBe(`Add it with: agy mcp add ${name} -- <command> [args...]`);
    }
  });

  it('is what the install panel says when Claude Code misses the server', async () => {
    const dir = await fse.mkdtemp(path.join(os.tmpdir(), 'au-hosted-panel-'));
    try {
      const evaluation = await new PrerequisiteChecker().evaluate(
        { name: 'x', prerequisites: { requiredMcps: [{ name: 'figma', purpose: 'p' }] } } as never,
        { cwd: dir, targetHosts: ['claude'] },
      );
      expect(evaluation.items[0]!.details).toContain(`claude mcp add --scope project --transport http figma ${NEW_HOSTED.figma}`);
    } finally {
      await fse.remove(dir);
    }
  });
});
