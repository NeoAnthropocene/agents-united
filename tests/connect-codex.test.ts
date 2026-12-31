import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  codexService, codexServices, codexStatus, findCodex, ownCodexCommand, planCodex, readCodex, runCodex, type CodexState,
} from '../src/core/codex-connect.js';
import { runWatchedProcess } from '../src/core/process-runner.js';
import { renderCodexResult } from '../src/core/codex-connect-view.js';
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
      cwd: box.project, program: program(), signInTimeoutMs: 5000,
      onAddress: () => { pid = Number(fs.readFileSync(path.join(box.codexHome, 'pid'), 'utf8')); },
    });
    expect(outcomes[0]).toMatchObject({ ok: true });
    expect(outcomes[0]!.signedIn).toBeUndefined();
    expect(pid).toBeGreaterThan(0);
    expect(() => process.kill(pid, 0)).toThrow();
  }, 30_000);

  it('a marketplace that cannot be added: its plugin is not tried, the next service goes on, with Codex\'s line', async () => {
    process.env.FAKE_FAIL = 'upstash';
    const outcomes = await run(['context7', 'markitdown']);
    expect(outcomes[0]).toMatchObject({ ok: false, message: 'Error: could not clone upstash/context7' });
    expect(outcomes[1]).toMatchObject({ ok: true });
    expect(box.calls().filter(args => args[1] === 'add' && args[0] === 'plugin')).toEqual([]);
  });

  it('where the lists cannot be read afterwards, nothing is called added', async () => {
    const { steps } = planCodex(services('markitdown'), await state());
    box.breakAfterAdd();
    const [outcome] = await runCodex(steps, { cwd: box.project, program: program() });
    expect(outcome).toMatchObject({ ok: false, unconfirmed: 'Codex could not list its MCP servers: its answer could not be read.' });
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
  /** A killed process that is not reaped yet still takes signal 0, so on Linux its state is read. */
  const alive = (pid: number): boolean => {
    try {
      process.kill(pid, 0);
      return process.platform !== 'linux' || !/\) [ZX] /.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8'));
    } catch {
      return false;
    }
  };
  const watch = async (code: string, timeoutMs: number) => {
    const lines: string[] = [];
    const result = await runWatchedProcess(process.execPath, ['-e', code], { cwd: box.project, timeoutMs, graceMs: 500, onLine: line => lines.push(line) });
    return { lines, result };
  };

  it('is asked to end after the limit, and killed where it does not', async () => {
    const { lines, result } = await watch("process.on('SIGTERM',()=>console.log('asked'));console.log(process.pid);setInterval(()=>{},1000)", 5000);
    expect(result.timedOut).toBe(true);
    const pid = Number(lines[0]);
    expect(pid).toBeGreaterThan(0);
    // Windows has no signal to hand on: the program is ended at once.
    if (process.platform !== 'win32') expect(lines).toContain('asked');
    expect(alive(pid)).toBe(false);
  }, 30_000);

  /**
   * A program that starts another one, which holds its output open, and ends at once. On Windows libuv ends a child that is not detached together with its
   * parent, so there it is detached. Elsewhere it stays in the group, so that a signal to the group would reach it.
   */
  const LEAVES_ONE_BEHIND = "const c=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],"
    // Not in the test folder: Windows cannot remove a folder that a program still has as its own, and a killed one takes a moment to go.
    + "{stdio:'inherit',detached:process.platform==='win32',cwd:require('os').tmpdir()});console.log(c.pid);c.unref()";

  it('a program that ended in time did not time out, also where the limit passes while its output is still open', async () => {
    const kill = vi.spyOn(process, 'kill');
    const lines: string[] = [];
    const result = await runWatchedProcess(process.execPath, ['-e', LEAVES_ONE_BEHIND],
      { cwd: box.project, timeoutMs: 5000, graceMs: 7000, onLine: line => lines.push(line) });
    const pid = Number(lines[0]);
    const groups = kill.mock.calls.filter(([target]) => target < 0);
    kill.mockRestore();
    try {
      expect(pid).toBeGreaterThan(0);
      expect(result.timedOut).toBeUndefined();
      expect(result.exitCode).toBe(0);
      expect(groups).toEqual([]);
    } finally {
      if (alive(pid)) process.kill(pid, 'SIGKILL');
    }
  }, 40_000);

  it('after a normal end, what it started (a browser) is left alone', async () => {
    const kill = vi.spyOn(process, 'kill');
    const { lines, result } = await watch(LEAVES_ONE_BEHIND, 20_000);
    const pid = Number(lines[0]);
    expect(pid).toBeGreaterThan(0);
    const groups = kill.mock.calls.filter(([target]) => target < 0);
    kill.mockRestore();
    try {
      expect(groups).toEqual([]);
      expect(result).toMatchObject({ exitCode: 0 });
      expect(result.timedOut).toBeUndefined();
      expect(alive(pid)).toBe(true);
    } finally {
      if (alive(pid)) process.kill(pid, 'SIGKILL');
    }
  }, 30_000);
});

describe('nothing is written over', () => {
  const run = async (ids: string[], options: Partial<Parameters<typeof runCodex>[1]> = {}) => {
    const { steps } = planCodex(services(...ids), await state());
    return runCodex(steps, { cwd: box.project, program: program(), ...options });
  };

  it('a name that appeared since the plan is left as it is, also under its other name', async () => {
    const theirs = [{ name: 'playwright', env: { TOKEN: 'theirs' } }, { name: 'chrome-devtools' }];
    const outcomes = await run(['playwright', 'chrome-devtools-mcp', 'markitdown'], { onStep: step => { if (step.service.id !== 'markitdown') box.set({ servers: theirs }); } });
    expect(outcomes.map(one => [one.service.id, one.ok, one.already ?? false])).toEqual([
      ['playwright', true, true], ['chrome-devtools-mcp', true, true], ['markitdown', true, false],
    ]);
    expect(box.calls().filter(args => args[0] === 'mcp' && args[1] === 'add').map(args => args[2])).toEqual(['markitdown']);
    expect(box.servers()).toContainEqual(theirs[0]);
  });

  it('where the server list cannot be read just before, the add is not run', async () => {
    const [outcome] = await run(['markitdown'], { onStep: () => { process.env.FAKE_BROKEN = 'mcp'; } });
    expect(outcome).toMatchObject({ ok: false, message: 'Not run. Codex could not list its MCP servers: its answer could not be read.' });
    expect(outcome!.unconfirmed).toBeUndefined();
    expect(box.calls().filter(args => args[1] === 'add')).toEqual([]);
  });
});

describe('a switched-off service', () => {
  const plugin = (marketplace: string, enabled: boolean) => ({ pluginId: `figma@${marketplace}`, name: 'figma', marketplaceName: marketplace, installed: true, enabled });

  it('a plugin that is on while its server is off is off too', async () => {
    box.set({ installed: [plugin('openai-curated', true)], servers: [{ name: 'figma', enabled: false }] });
    expect(codexStatus(codexService('figma')!, await state())).toBe('off');
  });

  it('a plugin whose server stays off after adding is not called added', async () => {
    box.set({ marketplaces: ['openai-curated'], installed: [plugin('openai-curated', false)] });
    const { steps } = planCodex(services('figma'), await state());
    const [outcome] = await runCodex(steps, { cwd: box.project, program: program(), onStep: () => box.set({ marketplaces: ['openai-curated'], servers: [{ name: 'figma', enabled: false }] }) });
    expect(outcome).toMatchObject({ ok: false, message: 'Added, but its server is switched off in Codex.' });
  });

  it('a switched-off plugin is added from its OpenAI catalogue only where Codex has that one', async () => {
    box.set({ marketplaces: ['openai-api-curated'], installed: [plugin('openai-curated', false)] });
    expect(commands(planCodex(services('figma'), await state()).steps)).toEqual(['codex plugin add figma@openai-api-curated']);
    box.set({ marketplaces: ['openai-api-curated', 'openai-curated'], installed: [plugin('openai-api-curated', false)] });
    expect(commands(planCodex(services('figma'), await state()).steps)).toEqual(['codex plugin add figma@openai-api-curated']);
    box.set({ installed: [plugin('openai-curated', false)] });
    expect(planCodex(services('figma'), await state()).noCatalogue.map(one => one.id)).toEqual(['figma']);
  });
});

describe('a result of more than one kind', () => {
  const screen = (ids: string[], outcomes: Record<string, object>, leftOut = 0) => {
    const { steps } = planCodex(services(...ids), undefined);
    const result = renderCodexResult({ outcomes: steps.map(step => ({ service: step.service, ok: false, ...outcomes[step.service.id] })), steps, leftOut, width: 80, color: false });
    return { ...result, text: result.lines.join('\n') };
  };
  const already = { ok: true, already: true };
  const unconfirmed = { unconfirmed: 'Codex could not list its plugins: Error: broken' };

  it('already there beside one left out: nothing was added, and the left out one counts', () => {
    const result = screen(['playwright'], { playwright: already }, 1);
    expect(result).toMatchObject({ heading: 'Nothing was added', failed: true, added: 0, closing: '✖ 1 of 1 service was not added.' });
    expect(result.text).toContain('added meanwhile');
  });

  it('already there beside one added: only the added one counts, and only it can be taken away', () => {
    const result = screen(['playwright', 'markitdown'], { playwright: already, markitdown: { ok: true } });
    expect(result).toMatchObject({ heading: 'Added for you in Codex', failed: false, added: 1, closing: '✔ 1 service is added.' });
    expect(result.text).toContain('codex mcp remove markitdown');
    expect(result.text).not.toContain('codex mcp remove playwright');
  });

  it('not confirmed beside one that was not run: each says its own', () => {
    const result = screen(['playwright', 'markitdown'], { playwright: unconfirmed, markitdown: { message: 'Not run. Codex could not list its MCP servers: x' } });
    expect(result).toMatchObject({ heading: 'Could not be confirmed', failed: true, closing: '✖ Could not be confirmed.' });
    expect(result.text).toContain('? Playwright');
    expect(result.text).toContain('✖ MarkItDown  Not run.');
  });

  it('an add that failed keeps Codex\'s line where the end cannot be read', async () => {
    process.env.FAKE_FAIL = 'playwright';
    box.breakAfterAdd();
    const { steps } = planCodex(services('playwright', 'markitdown'), await state());
    const outcomes = await runCodex(steps, { cwd: box.project, program: program() });
    expect(outcomes[0]).toMatchObject({ ok: false, message: 'Error: could not add playwright', unconfirmed: expect.any(String) });
    const result = renderCodexResult({ outcomes, steps, leftOut: 0, width: 80, color: false });
    expect(result.lines.join('\n')).toContain('? Playwright\n  Error: could not add playwright\n? MarkItDown');
    expect(result.heading).toBe('Could not be confirmed');
  });
});
