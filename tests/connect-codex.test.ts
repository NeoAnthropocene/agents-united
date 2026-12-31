import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  codexService, codexServices, codexStatus, findCodex, ownCodexCommand, planCodex, readCodex, runCodex, type CodexState,
} from '../src/core/codex-connect.js';
import { runWatchedProcess } from '../src/core/process-runner.js';
import { codexSandbox, type CodexSandbox } from './helpers/codex-sandbox.js';

/** Setting up services for Codex: the routes, what counts as set up, the commands, and that the truth comes from Codex. A stand-in, no real `codex`. */

const saved = { ...process.env };
let box: CodexSandbox;
beforeEach(() => {
  box = codexSandbox();
  process.env.CODEX_HOME = box.codexHome;
});
afterEach(() => {
  box.remove();
  for (const key of ['CODEX_HOME', 'FAKE_FAIL', 'FAKE_SIGNIN', 'FAKE_BROKEN', 'FAKE_CONFIG_ERROR']) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

const program = () => box.program;
const state = async (): Promise<CodexState> => {
  const read = await readCodex(program(), { cwd: box.project });
  if (!read.ok) throw new Error(read.message);
  return read.state;
};
const services = (...ids: string[]) => ids.map(id => codexService(id)!);
const commands = (steps: ReturnType<typeof planCodex>['steps']) => steps.flatMap(step => step.commands);

describe('the routes of Codex', () => {
  it('the same fourteen services and titles, each with its route', () => {
    const all = codexServices();
    expect(all).toHaveLength(14);
    const routes = Object.fromEntries(all.map(one => [one.id, one.route]));
    expect(routes).toMatchObject({
      figma: 'plugin', github: 'plugin', higgsfield: 'plugin', context7: 'plugin', apify: 'plugin', firecrawl: 'hosted', klingai: 'hosted', elevenlabs: 'hosted',
      'fish-audio': 'hosted', playwright: 'local', 'chrome-devtools-mcp': 'local', markitdown: 'local', stitch: 'own', 'image-gen': 'own',
    });
    expect(codexService('chrome-devtools')!.title).toBe('Chrome DevTools');
    expect(codexService('higgsfield')!.hint).toBe('can spend credits');
  });

  it('commands: plugins first, then local, hosted last', async () => {
    box.set({ marketplaces: ['openai-api-curated'] });
    const { steps, noCatalogue } = planCodex(services('klingai', 'playwright', 'figma', 'context7'), await state());
    expect(noCatalogue).toEqual([]);
    expect(commands(steps)).toEqual([
      'codex plugin add figma@openai-api-curated',
      'codex plugin marketplace add upstash/context7',
      'codex plugin add context7@context7-marketplace',
      expect.stringMatching(/^codex mcp add playwright -- npx -y @playwright\/mcp@\d+\.\d+\.\d+$/),
      'codex mcp add klingai --url https://kling.ai/mcp',
    ]);
  });

  it('the catalogue of a ChatGPT sign-in is taken where it is there, and a publisher marketplace that is listed is not added again', async () => {
    box.set({ marketplaces: ['openai-curated', 'apify-plugins'] });
    expect(commands(planCodex(services('github', 'apify'), await state()).steps)).toEqual([
      'codex plugin add github@openai-curated', 'codex plugin add apify@apify-plugins',
    ]);
  });

  it('without a catalogue its three plugins are left out and the rest goes on', async () => {
    const { steps, noCatalogue } = planCodex(services('figma', 'github', 'higgsfield', 'markitdown'), await state());
    expect(noCatalogue.map(one => one.id)).toEqual(['figma', 'github', 'higgsfield']);
    expect(steps.map(step => step.service.id)).toEqual(['markitdown']);
  });

  it('a key is printed only, never a step', () => {
    expect(planCodex(services('stitch', 'image-gen'), undefined).steps).toEqual([]);
    const stitch = ownCodexCommand(codexService('stitch')!);
    expect(stitch).toContain('[mcp_servers.stitch]');
    expect(stitch).toContain('env_http_headers = { "X-Goog-Api-Key" = "STITCH_API_KEY" }');
    expect(ownCodexCommand(codexService('image-gen')!)).toMatch(/^codex mcp add image-gen --env GEMINI_API_KEY=<your-ai-studio-key> .* -- npx -y mcp-image@\d+\.\d+\.\d+$/);
  });
});

describe('what counts as set up', () => {
  it('a switched-on plugin of a known marketplace, or a switched-on server', async () => {
    box.set({
      installed: [
        { pluginId: 'figma@openai-curated', name: 'figma', marketplaceName: 'openai-curated', installed: true, enabled: true },
        { pluginId: 'context7@somewhere', name: 'context7', marketplaceName: 'somewhere', installed: true, enabled: true },
        { pluginId: 'apify@apify-plugins', name: 'apify', marketplaceName: 'apify-plugins', installed: true, enabled: false },
      ],
      servers: [{ name: 'chrome-devtools' }, { name: 'playwright', enabled: false }],
    });
    const now = await state();
    expect(codexStatus(codexService('figma')!, now)).toBe('plugin');
    expect(codexStatus(codexService('context7')!, now)).toBeUndefined();
    expect(codexStatus(codexService('apify')!, now)).toBeUndefined();
    expect(codexStatus(codexService('chrome-devtools-mcp')!, now)).toBe('config');
    expect(codexStatus(codexService('playwright')!, now)).toBe('off');
  });

  it('nothing but names, switches and the sign-in state is kept of the server list', async () => {
    box.set({ servers: [{ name: 'figma' }] });
    expect(JSON.stringify([...(await state()).servers])).not.toContain('sk-FAKESECRET123');
  });
});

describe('a list of Codex that cannot be read', () => {
  it('broken JSON: said without a byte of the answer', async () => {
    process.env.FAKE_BROKEN = 'mcp';
    const read = await readCodex(program(), { cwd: box.project });
    expect(read).toEqual({ ok: false, message: 'Codex could not list its MCP servers: its answer could not be read.' });
  });

  it('a broken config.toml: Codex\'s own first line and the file and line, never the quoted text of the file', async () => {
    process.env.FAKE_CONFIG_ERROR = '1';
    const read = await readCodex(program(), { cwd: box.project });
    expect(read).toEqual({ ok: false, message: `Codex could not list its plugins: Error: failed to load bootstrap configuration (see ${path.join(box.codexHome, 'config.toml')}, line 3)` });
    expect(box.calls()).toHaveLength(1);
  });
});

describe('running', () => {
  const run = async (ids: string[], options: Partial<Parameters<typeof runCodex>[1]> = {}) => {
    const { steps } = planCodex(services(...ids), await state());
    return runCodex(steps, { cwd: box.project, program: program(), ...options });
  };

  it('added is what Codex lists afterwards; a sign-in is done only where Codex says so', async () => {
    box.set({ marketplaces: ['openai-api-curated'] });
    const addresses: string[] = [];
    const outcomes = await run(['figma', 'context7', 'markitdown', 'klingai'], { onAddress: (_step, url) => addresses.push(url) });
    expect(outcomes.map(one => [one.service.id, one.ok, one.signedIn ?? false])).toEqual([
      ['figma', true, false], ['context7', true, false], ['markitdown', true, false], ['klingai', true, true],
    ]);
    expect(addresses).toEqual(['https://sign.example/authorize?server=klingai&state=abc']);
    expect(box.calls().filter(args => args.includes('add')).every(args => args[0] === 'mcp' || args.includes('--json'))).toBe(true);
  });

  it.each(['fail', 'maybe'])('a sign-in that ends without success (%s) still counts as added, sign-in open', async how => {
    process.env.FAKE_SIGNIN = how;
    const [outcome] = await run(['klingai']);
    expect(outcome).toMatchObject({ ok: true });
    expect(outcome!.signedIn).toBeUndefined();
  });

  it('a sign-in that never ends is stopped after the limit, and the program is gone', async () => {
    process.env.FAKE_SIGNIN = 'wait';
    const { steps } = planCodex(services('klingai'), await state());
    let pid = 0;
    const outcomes = await runCodex(steps, {
      cwd: box.project, program: program(), signInTimeoutMs: 1500,
      onAddress: () => { pid = Number(fs.readFileSync(path.join(box.codexHome, 'pid'), 'utf8')); },
    });
    expect(outcomes[0]).toMatchObject({ ok: true });
    expect(outcomes[0]!.signedIn).toBeUndefined();
    expect(pid).toBeGreaterThan(0);
    expect(() => process.kill(pid, 0)).toThrow();
  });

  it('a marketplace that cannot be added: its plugin is not tried, the next service goes on, with Codex\'s line', async () => {
    process.env.FAKE_FAIL = 'upstash';
    const outcomes = await run(['context7', 'markitdown']);
    expect(outcomes[0]).toMatchObject({ ok: false, message: 'Error: could not clone upstash/context7' });
    expect(outcomes[1]).toMatchObject({ ok: true });
    expect(box.calls().filter(args => args[1] === 'add' && args[0] === 'plugin')).toEqual([]);
  });

  it('where the lists cannot be read afterwards, nothing is called added', async () => {
    const { steps } = planCodex(services('markitdown'), await state());
    const [outcome] = await runCodex(steps, { cwd: box.project, program: program(), onStep: () => { process.env.FAKE_BROKEN = 'mcp'; } });
    expect(outcome).toMatchObject({ ok: false, message: 'Not confirmed. Codex could not list its MCP servers: its answer could not be read.' });
  });
});

describe('finding Codex', () => {
  it('not there: how to get it', () => {
    expect(findCodex(() => null)).toEqual({ found: false, reason: expect.stringContaining('npm install -g @openai/codex') });
  });

  it('a command shim that cannot be read is not started through cmd.exe', () => {
    const found = findCodex(() => ({ executable: 'cmd.exe', prefixArgs: ['/c', 'C:\\x\\codex.cmd'], source: 'path-executable' }));
    expect(found).toEqual({ found: false, reason: expect.stringContaining('Windows command shim') });
  });
});

describe('a program that is watched', () => {
  it('is killed where it does not end on request', async () => {
    const lines: string[] = [];
    const result = await runWatchedProcess(process.execPath, ['-e', "process.on('SIGTERM',()=>{});console.log(process.pid);setInterval(()=>{},1000)"],
      { cwd: box.project, timeoutMs: 1000, graceMs: 200, onLine: line => lines.push(line) });
    expect(result.timedOut).toBe(true);
    expect(() => process.kill(Number(lines[0]), 0)).toThrow();
  });
});
