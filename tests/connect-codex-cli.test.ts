import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { codexSandbox, type CodexSandbox } from './helpers/codex-sandbox.js';

/** `agents connect --host codex` as a whole, without a terminal, with a stand-in for Codex. No real `codex` and no network. */

const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
let box: CodexSandbox;
let env: NodeJS.ProcessEnv = {};

beforeEach(() => {
  box = codexSandbox();
  env = { ...process.env };
  for (const key of Object.keys(env)) if (['PATH', 'CODEX_BIN_PATH', 'CODEX_HOME', 'CI'].includes(key.toUpperCase())) delete env[key];
  Object.assign(env, { PATH: box.bin, HOME: box.home, USERPROFILE: box.home, APPDATA: path.join(box.home, 'appdata'), CODEX_HOME: box.codexHome });
});
afterEach(() => box.remove());

function agents(args: string[], extra: NodeJS.ProcessEnv = {}): { status: number | null; output: string; flat: string } {
  const result = spawnSync(process.execPath, [cliPath, ...args], { cwd: box.project, env: { ...env, ...extra }, encoding: 'utf8' });
  // eslint-disable-next-line no-control-regex
  const output = `${result.stdout}${result.stderr}`.replace(/\x1b\[[0-9;]*m/g, '');
  return { status: result.status, output, flat: output.replace(/[\s│]+/g, ' ') };
}
const connect = (args: string[], extra: NodeJS.ProcessEnv = {}) => agents(['connect', '--host', 'codex', ...args], extra);
const changes = () => box.calls().filter(args => args.includes('add'));
const catalogue = () => box.set({ marketplaces: ['openai-api-curated'] });

describe('agents connect --host codex', () => {
  it('plugins and local servers are set up, and Codex is read before and after', () => {
    catalogue();
    const { status, output, flat } = connect(['figma', 'context7', 'playwright']);
    expect(status, output).toBe(0);
    expect(changes().map(args => args.slice(0, 3))).toEqual([
      ['plugin', 'add', 'figma@openai-api-curated'], ['plugin', 'marketplace', 'add'], ['plugin', 'add', 'context7@context7-marketplace'], ['mcp', 'add', 'playwright'],
    ]);
    expect(flat).toContain('Codex adds services for you, in all your projects');
    expect(flat).toContain('config.toml');
    expect(output).toContain('codex mcp login figma');
    expect(output).toContain('Start a new Codex session');
    expect(output).toContain('codex plugin remove figma@openai-api-curated');
    expect(output).toContain('codex mcp remove playwright');
    expect(output).toContain('3 services are added.');
  });

  it('a second run changes nothing, and -g is accepted', () => {
    catalogue();
    expect(connect(['figma', 'playwright', '-y']).status).toBe(0);
    const before = changes().length;
    const { status, output, flat } = connect(['figma', 'playwright', '-g', '-y']);
    expect(status, output).toBe(0);
    expect(flat).toContain('Set up already: Figma (plugin), Playwright (MCP server)');
    expect(changes()).toHaveLength(before);
  });

  it('without a terminal a hosted service is not run: its command is printed, exit 1, and the others go on', () => {
    const { status, output, flat } = connect(['klingai', 'markitdown', '-y']);
    expect(status, output).toBe(1);
    expect(output).toContain('codex mcp add klingai --url https://kling.ai/mcp');
    expect(flat).toContain('needs you at a terminal');
    expect(changes().map(args => args[2])).toEqual(['markitdown']);
    expect(flat).toContain('1 of 2 services was not added.');
  });

  it('no catalogue yet: the catalogue plugins are not run and the others are', () => {
    const { status, output, flat } = connect(['figma', 'github', 'markitdown']);
    expect(status, output).toBe(1);
    expect(flat).toContain('Codex has not loaded its plugin catalogue yet. Start codex once, then run this again.');
    expect(changes().map(args => args[2])).toEqual(['markitdown']);
  });

  it('a switched-off server is not touched and not counted', () => {
    box.set({ servers: [{ name: 'figma', enabled: false }] });
    const { status, output, flat } = connect(['figma']);
    expect(status, output).toBe(1);
    expect(flat).toContain('Figma is there, and switched off in Codex.');
    expect(flat).toContain(`To switch it on, remove enabled = false from it, in ${path.join(box.codexHome, 'config.toml')} or in this project's .codex/config.toml.`);
    expect(output).not.toMatch(/enabled = true|\[mcp_servers/);
    expect(changes()).toEqual([]);
  });

  it('the end cannot be read: could not be confirmed, never "nothing was added", exit 1', () => {
    box.breakAfterAdd();
    const { status, output, flat } = connect(['markitdown']);
    expect(status, output).toBe(1);
    expect(flat).toContain('Could not be confirmed');
    expect(flat).toContain('Codex could not list its MCP servers: its answer could not be read.');
    expect(flat).toContain('Run the same command again: it shows what is set up.');
    expect(output).not.toMatch(/Nothing was added|To try again|not added/);
  });

  const LOOK = 'Look first with codex mcp list: codex mcp add replaces an entry of the same name.';

  it('without Codex a printed `mcp add` comes with the warning that it replaces; a plugin command does not', () => {
    const none = { PATH: box.project };
    const { flat } = connect(['playwright'], none);
    expect(flat).toContain(`${LOOK} Run these yourself:`);
    expect(connect(['apify'], none).flat).not.toContain(LOOK);
    expect(connect(['image-gen'], none).flat).toContain(LOOK);
    expect(connect([], none).flat).toContain(LOOK);
    expect(connect(['klingai']).flat).not.toContain(LOOK);
  });

  it('the list without Codex says nothing as if Codex had been asked', () => {
    const { status, flat } = connect([], { PATH: box.project });
    expect(status).toBe(1);
    expect(flat).toContain('Figma: official plugin');
    expect(flat).not.toMatch(/not set up|has loaded/);
  });

  it('a server that only this project has is set up, and nothing says "in all projects" of it', () => {
    box.set({ servers: [{ name: 'playwright' }] });
    const { status, flat } = connect(['playwright']);
    expect(status).toBe(0);
    expect(flat).toContain('Set up already: Playwright (MCP server)');
    expect(flat.replace('Codex adds services for you, in all your projects.', '')).not.toContain('all your projects');
  });

  it('the help names both', () => {
    const { flat } = agents(['connect', '--help']);
    expect(flat).toContain('in your home folder (Codex: always)');
    expect(flat).toContain('Show what would run, and run nothing');
    // The description of a command stands in the help of the whole program.
    expect(agents(['--help']).flat).toContain('that you choose to Claude Code, or to Codex');
  });

  it('--dry-run shows the commands and runs none', () => {
    catalogue();
    const { status, output, flat } = connect(['figma', 'klingai', '--dry-run']);
    expect(status, output).toBe(0);
    expect(output).toContain('codex plugin add figma@openai-api-curated');
    expect(output).toContain('codex mcp add klingai --url https://kling.ai/mcp');
    expect(flat).toContain('Codex opens your browser to sign in to Kling AI');
    expect(changes()).toEqual([]);
  });

  it('no Codex: how to get it, the known commands, exit 1; a dry run exits 0', () => {
    const none = { PATH: box.project };
    const run = connect(['figma', 'playwright'], none);
    expect(run.status, run.output).toBe(1);
    expect(run.flat).toContain('npm install -g @openai/codex');
    expect(run.output).toContain('codex mcp add playwright --');
    expect(run.output).not.toContain('figma@');
    const dry = connect(['figma', '--dry-run'], none);
    expect(dry.status, dry.output).toBe(0);
    expect(dry.flat).toContain("OpenAI's catalogue");
    expect(dry.output).not.toMatch(/figma@|<catalogue>/);
    expect(box.calls()).toEqual([]);
  });

  it('a broken config.toml: said, nothing run, and no text of the file', () => {
    const { status, output, flat } = connect(['figma'], { FAKE_CONFIG_ERROR: '1' });
    expect(status, output).toBe(1);
    expect(flat).toContain('failed to load bootstrap configuration');
    expect(output).not.toContain('sk-FAKESECRET123');
    expect(changes()).toEqual([]);
  });

  it('a key in the server list appears nowhere, also not where the list is broken', () => {
    box.set({ servers: [{ name: 'figma' }] });
    for (const extra of [{}, { FAKE_BROKEN: 'mcp' }]) expect(connect(['figma', 'markitdown'], extra).output).not.toContain('sk-FAKESECRET123');
  });

  it('without names and without a terminal: every service with its command, and nothing changed', () => {
    catalogue();
    const { status, output, flat } = connect([]);
    expect(status, output).toBe(0);
    for (const title of ['Figma', 'Stitch', 'Image generation', 'Fish Audio']) expect(output).toContain(title);
    expect(output).toContain('codex plugin add figma@openai-api-curated');
    expect(flat).toContain('Codex itself is still TBA in agents add');
    expect(flat).toContain('agents connect --host codex <name>');
    expect(changes()).toEqual([]);
  });

  it('keys are the user\'s to add: printed, not run', () => {
    const { status, output } = connect(['stitch', 'image-gen']);
    expect(status, output).toBe(0);
    expect(output).toContain('[mcp_servers.stitch]');
    expect(output).toContain('codex mcp add image-gen --env GEMINI_API_KEY=<your-ai-studio-key>');
    expect(changes()).toEqual([]);
  });

  it.each([
    ['grok', 'agents connect works for Claude Code and Codex. Grok comes later.'],
    ['Antigravity', 'agents connect works for Claude Code and Codex. Antigravity comes later.'],
    ['nothing', '--host takes claude or codex.'],
  ])('--host %s is refused and nothing runs', (word, said) => {
    const { status, output, flat } = agents(['connect', 'figma', '--host', word]);
    expect(status, output).toBe(1);
    expect(flat).toContain(said);
    expect(box.calls()).toEqual([]);
  });

  it('--host Codex in any case; an unknown service is refused', () => {
    const { status, output } = agents(['connect', 'figmma', '--host', 'CODEX']);
    expect(status, output).toBe(1);
    expect(output).toContain('Did you mean: figma');
    expect(box.calls()).toEqual([]);
  });
});
