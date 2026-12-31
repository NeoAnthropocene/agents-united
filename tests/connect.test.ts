import path from 'node:path';
import fse from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { claudeService, claudeServices } from '../src/core/claude-mcp-routes.js';
import { connectable, connectedServices, findClaude, ownCommand, pick, planConnect, runConnect, translatedRoles, type ConnectStep } from '../src/core/connect.js';
import { DoctorEngine } from '../src/core/doctor.js';
import { McpLocationRegistry } from '../src/core/mcp-locations.js';
import { defaultProcessRunner } from '../src/core/process-runner.js';
import { InstallEngine } from '../src/core/installer.js';
import { planInstallTargets } from '../src/core/hosts.js';
import { IMAGE_SERVER_ADD_COMMAND } from '../src/core/mcp-add-commands.js';
import { PrerequisiteChecker } from '../src/core/prerequisites.js';
import type { ProcessRunnerResult } from '../src/core/types.js';
import { claudeSandbox, type ClaudeSandbox } from './helpers/claude-sandbox.js';

let box: ClaudeSandbox;
beforeEach(() => { box = claudeSandbox(); });
afterEach(() => { box.remove(); });

const service = (id: string) => claudeService(id)!;
const pinned = (name: string) => PrerequisiteChecker.getMcpDefinition(name)!;

describe('the services', () => {
  it('finds a service whatever its case, also under the short Chrome DevTools name, and nothing for another word', () => {
    expect(service('Context7').id).toBe('context7');
    expect(service('chrome-devtools').id).toBe('chrome-devtools-mcp');
    for (const name of ['constructor', '__proto__', 'toString', 'nothing', '']) expect(claudeService(name), name).toBeUndefined();
  });

  it('gives each one its best route and what the user has to do', () => {
    const by = (route: string) => claudeServices().filter(s => s.route === route).map(s => s.id).sort();
    expect(by('plugin')).toEqual(['apify', 'context7', 'figma', 'firecrawl', 'github']);
    expect(by('hosted')).toEqual(['elevenlabs', 'fish-audio', 'higgsfield', 'klingai']);
    expect(by('local')).toEqual(['chrome-devtools-mcp', 'markitdown', 'playwright']);
    expect(by('own')).toEqual(['image-gen', 'stitch']);
    expect(service('github')).toMatchObject({ access: 'token', tokenVariable: 'GITHUB_PERSONAL_ACCESS_TOKEN' });
    expect(service('firecrawl').deny).toBe('mcp__plugin_firecrawl_firecrawl__firecrawl_save_skill');
    for (const s of claudeServices().filter(s => s.route === 'hosted')) expect(s.hint, s.id).toBe('can spend credits');
    expect(service('markitdown').hint).toBe('needs uv');
  });

  it('hands out copies', () => {
    service('figma').title = 'mine';
    claudeServices()[0]!.title = 'mine';
    expect(claudeServices().map(s => s.title)).not.toContain('mine');
  });
});

describe('planConnect', () => {
  const steps = (scope: 'project' | 'global', ...ids: string[]) => planConnect(ids.map(service), scope);

  it('installs a plugin in the scope of the Bundle, asking for JSON, and prints the line without it', () => {
    expect(steps('project', 'context7', 'apify')).toMatchObject([
      { argv: ['plugin', 'install', 'context7@claude-plugins-official', '--scope', 'project', '--json'], command: 'claude plugin install context7@claude-plugins-official --scope project' },
      { command: 'claude plugin install apify@anthropic-plugin-directory --scope project' },
    ]);
    expect(steps('global', 'figma')[0]!.command).toBe('claude plugin install figma@claude-plugins-official --scope user');
  });

  it('adds a hosted server by its address', () => {
    expect(steps('project', 'higgsfield')[0]!.argv).toEqual(['mcp', 'add', '--scope', 'project', '--transport', 'http', 'higgsfield', 'https://mcp.higgsfield.ai/mcp']);
    expect(steps('global', 'klingai')[0]!.command).toBe('claude mcp add --scope user --transport http klingai https://kling.ai/mcp');
  });

  it('adds a local server as the packaged catalog starts it', () => {
    for (const id of ['playwright', 'chrome-devtools-mcp', 'markitdown']) {
      const { command, args } = pinned(id);
      expect(steps('project', id)[0]!.argv, id).toEqual(['mcp', 'add', '--scope', 'project', id, '--', command, ...args]);
    }
  });

  it("gives no step for a service that takes the user's own key, whose command is only printed", () => {
    expect(steps('project', 'stitch', 'image-gen')).toEqual([]);
    expect(ownCommand(service('image-gen'))).toBe(IMAGE_SERVER_ADD_COMMAND);
    expect(ownCommand(service('stitch'))).toMatch(/^claude mcp add --scope local --transport http stitch .*"X-Goog-Api-Key: <your-key>"$/);
  });
});

describe('the command of your own in the home folder', () => {
  it('is for the user scope', () => {
    for (const id of ['stitch', 'image-gen']) {
      expect(ownCommand(service(id), 'global'), id).toContain('claude mcp add --scope user ');
      expect(ownCommand(service(id), 'global'), id).not.toContain('--scope local');
    }
  });
});

describe('runConnect', () => {
  const found = () => ({ found: true as const, executable: '/fake/claude', prefixArgs: ['cli.js'] });
  const json = (outcome: string, message: string) => JSON.stringify({ command: 'install', outcome, message });
  const run = async (results: Partial<ProcessRunnerResult>[], ...ids: string[]) => {
    const calls: { executable: string; args: string[]; cwd?: string; timeoutMs?: number }[] = [];
    const closed: (boolean | undefined)[] = [];
    const seen: ConnectStep[] = [];
    const outcomes = await runConnect(planConnect(ids.map(service), 'project'), {
      cwd: box.project,
      find: found,
      onStep: step => seen.push(step),
      runner: async (executable, args, options) => {
        calls.push({ executable, args, cwd: options?.cwd, timeoutMs: options?.timeoutMs });
        closed.push(options?.closeStdin);
        const result = { exitCode: 0, stdout: '', stderr: '', ...results[calls.length - 1] };
        // A successful install leaves its switch and its record, as Claude Code does.
        if (result.exitCode === 0 && result.stdout.includes('"outcome":"ok"')) await box.plugin(args[3]!);
        return result;
      },
    });
    return { outcomes, calls, closed, seen };
  };

  it('starts Claude from an argument array, in the folder, with 180 seconds a step', async () => {
    const { calls, seen } = await run([{ stdout: json('ok', 'Successfully installed plugin') }], 'context7');
    expect(calls).toEqual([{ executable: '/fake/claude', args: ['cli.js', 'plugin', 'install', 'context7@claude-plugins-official', '--scope', 'project', '--json'], cwd: box.project, timeoutMs: 180000 }]);
    expect(seen.map(step => step.service.id)).toEqual(['context7']);
  });

  it('goes on after a failure, and reads the first JSON line although a second line is not JSON', async () => {
    const { outcomes } = await run([
      { exitCode: 1, stdout: `${json('failed', 'Plugin "figma" not found in marketplace')}\nError: not found\n` },
      { stdout: json('ok', 'already installed') },
    ], 'figma', 'context7');
    expect(outcomes).toMatchObject([
      { service: { id: 'figma' }, ok: false, message: 'Plugin "figma" not found in marketplace' },
      { service: { id: 'context7' }, ok: true, message: 'already installed' },
    ]);
  });

  it('counts a plugin as added only with exit 0 and the outcome ok', async () => {
    for (const result of [{ exitCode: 1, stdout: json('ok', 'x') }, { stdout: json('failed', 'x') }, { stdout: 'done' }, {}]) {
      expect((await run([result], 'context7')).outcomes[0]!.ok, JSON.stringify(result)).toBe(false);
    }
  });

  it('does not call a plugin added that stays switched off, and names the file that switches it off', async () => {
    await fse.outputJson(path.join(box.project, '.claude', 'settings.local.json'), { enabledPlugins: { 'context7@claude-plugins-official': false } });
    const { outcomes } = await run([{ stdout: json('ok', 'Successfully installed plugin') }], 'context7');
    expect(outcomes[0]).toMatchObject({ ok: false, message: 'Installed, but switched off in .claude/settings.local.json. Switch it on there.' });
  });

  it('names the user settings for an install in the home folder', async () => {
    delete process.env.CLAUDE_CONFIG_DIR;
    await fse.outputJson(path.join(box.home, '.claude', 'settings.json'), { enabledPlugins: { 'context7@claude-plugins-official': false } });
    const outcomes = await runConnect(planConnect([service('context7')], 'global'), {
      cwd: box.project, find: found, runner: async () => ({ exitCode: 0, stdout: json('ok', 'x'), stderr: '' }),
    });
    expect(outcomes[0]).toMatchObject({ ok: false, message: 'Installed, but switched off in ~/.claude/settings.json. Switch it on there.' });
  });

  it('does not call a plugin added that Claude Code does not show as switched on', async () => {
    const outcomes = await runConnect(planConnect([service('context7')], 'project'), {
      cwd: box.project, find: found, runner: async () => ({ exitCode: 0, stdout: json('ok', 'x'), stderr: '' }),
    });
    expect(outcomes[0]).toMatchObject({ ok: false, message: 'Installed, but not switched on here. Look in /plugin in Claude Code.' });
  });

  it("takes only Claude's own sentence about this server as added already", async () => {
    for (const stderr of ['MCP server playwright already exists in user config', 'MCP server playwright already exists in .mcp.json']) {
      expect((await run([{ exitCode: 1, stderr }], 'playwright')).outcomes[0]!.ok, stderr).toBe(true);
    }
    for (const stderr of ['EEXIST: file already exists, mkdir x', 'MCP server other already exists in .mcp.json', 'A lock already exists']) {
      expect((await run([{ exitCode: 1, stderr }], 'playwright')).outcomes[0], stderr).toMatchObject({ ok: false, message: stderr });
    }
  });

  it('closes the input of a step, and says that there was no answer when the time ran out', async () => {
    const { outcomes, closed } = await run([{ exitCode: 1, stderr: 'Command failed: x', timedOut: true }], 'playwright');
    expect(closed).toEqual([true]);
    expect(outcomes[0]).toMatchObject({ ok: false, message: 'No answer from Claude Code after 180 seconds.' });
  });

  it('takes a server that exists already as added, and another failure of `mcp add` as one', async () => {
    const { outcomes } = await run([
      { exitCode: 1, stderr: 'MCP server playwright already exists in .mcp.json' },
      { exitCode: 1, stderr: 'no permission' },
      { stdout: 'Added stdio MCP server' },
    ], 'playwright', 'chrome-devtools-mcp', 'higgsfield');
    expect(outcomes.map(o => o.ok)).toEqual([true, false, true]);
    expect(outcomes[1]!.message).toBe('no permission');
  });

  it('keeps one line, at most 200 characters, without control characters', async () => {
    const { outcomes } = await run([{ exitCode: 1, stderr: `\n\u001b[31mbad\u0007\u009b2J\u001b[0m\t${'x'.repeat(400)}\r\nsecond` }], 'playwright');
    const message = outcomes[0]!.message!;
    expect(message).toHaveLength(200);
    expect(message.startsWith('bad x')).toBe(false);
    expect(message).toMatch(/^bad2J x+$|^bad x+$/);
  });

  it('does not show the command line of a run that stopped without a word', async () => {
    const { outcomes } = await run([{ exitCode: 1, stderr: 'Command failed: /fake/claude mcp add x\n' }], 'playwright');
    expect(outcomes[0]!.message).toBe('Claude Code stopped without saying why.');
  });

  it('runs nothing when Claude Code cannot be started, and says why', async () => {
    const outcomes = await runConnect(planConnect([service('context7')], 'project'), {
      cwd: box.project,
      find: () => ({ found: false, reason: 'not here' }),
      runner: async () => { throw new Error('must not run'); },
    });
    expect(outcomes).toMatchObject([{ ok: false, message: 'not here' }]);
  });
});

describe('the process runner', () => {
  it('closes the input when asked, so that a question in the program does not wait', async () => {
    const result = await defaultProcessRunner(process.execPath, ['-e', "process.stdin.on('end', () => console.log('closed')).resume()"], { closeStdin: true, timeoutMs: 30000 });
    expect(result).toMatchObject({ exitCode: 0, stdout: 'closed\n' });
    expect(result.timedOut).toBeUndefined();
  });

  it('says that a program ran into its time limit', async () => {
    const result = await defaultProcessRunner(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { timeoutMs: 200 });
    expect(result).toMatchObject({ timedOut: true });
    expect(result.exitCode).not.toBe(0);
  });
});

describe('translatedRoles', () => {
  it.each([[false, true], [true, false]])('native %s: translated copies %s', async (native, translated) => {
    expect(await translatedRoles('project', box.project)).toBe(false);
    const { hosts, fanout, storeShape } = planInstallTargets(['claude']);
    await new InstallEngine().install('software-engineering', {
      scope: 'project', hosts, fanout, storeShape, nativeLane: native, targetDir: path.join(box.project, '.claude', '.agents-universe'),
    });
    expect(await translatedRoles('project', box.project)).toBe(translated);
  });
});

describe('findClaude', () => {
  it('gives the program and its first arguments', () => {
    expect(findClaude(() => ({ executable: '/usr/bin/claude', prefixArgs: [], source: 'path-executable' }))).toEqual({ found: true, executable: '/usr/bin/claude', prefixArgs: [] });
  });

  it('says that it was not found, and refuses a cmd.exe bridge', () => {
    expect(findClaude(() => null)).toMatchObject({ found: false, reason: expect.stringContaining('CLAUDE_BIN_PATH') });
    expect(findClaude(() => null)).toMatchObject({ reason: expect.stringContaining('Install it first: https://code.claude.com/docs/en/setup') });
    const bridged = findClaude(() => ({ executable: 'cmd.exe', prefixArgs: ['/c', 'C:\\npm\\claude.cmd'], source: 'path-executable' }));
    expect(bridged).toMatchObject({ found: false, reason: expect.stringContaining('C:\\npm\\claude.cmd') });
    expect(bridged).toMatchObject({ reason: expect.stringContaining('claude.exe') });
  });
});

describe('pick', () => {
  const all = [{ service: service('figma'), needed: 'role' as const, connected: 'plugin' as const }];

  it('takes typed names once each, keeps the state of a listed one and marks another as asked', () => {
    const { chosen, unknown } = pick(['FIGMA', 'figma', 'chrome-devtools', 'foo', 'constructor'], all, new Map([['chrome-devtools-mcp', 'config']]));
    expect(chosen).toEqual([all[0], { service: service('chrome-devtools-mcp'), needed: 'asked', connected: 'config' }]);
    expect(unknown).toEqual(['foo', 'constructor']);
  });
});

describe('connectable', () => {
  const add = async (bundle: string, scope: 'project' | 'global' = 'project') => {
    const { hosts, fanout, storeShape } = planInstallTargets(['claude']);
    await new InstallEngine().install(bundle, {
      scope, hosts, fanout, storeShape, claudeNativeDefault: true,
      ...(scope === 'project' ? { targetDir: path.join(box.project, '.claude', '.agents-universe') } : {}),
    });
  };

  it('is undefined where nothing is installed for Claude Code', async () => {
    expect(await connectable('project', box.project)).toBeUndefined();
    await fse.outputJson(path.join(box.project, '.agents', 'agents-universe.json'), { version: 1, installed: { bundles: ['digital-agency'], agents: [], skills: [] }, files: {} });
    expect(await connectable('project', box.project)).toBeUndefined();
  });

  it('lists what the roles declare and the Bundle lists, needed first, then optional, each by title, with what is connected', async () => {
    await add('digital-agency');
    await box.plugin('figma@claude-plugins-official');
    await fse.outputJson(path.join(box.project, '.mcp.json'), { mcpServers: { Playwright: { command: 'npx' } } });
    const states = (await connectable('project', box.project))!;
    const needed = states.filter(s => s.needed === 'role').map(s => s.service.id);
    const optional = states.filter(s => s.needed === 'optional').map(s => s.service.id);
    expect(needed).toEqual(['chrome-devtools-mcp', 'context7', 'figma', 'firecrawl', 'github', 'playwright']);
    expect(optional).toEqual(['elevenlabs', 'fish-audio', 'higgsfield', 'image-gen', 'klingai', 'markitdown', 'stitch']);
    expect(states.map(s => s.needed)).toEqual([...needed.map(() => 'role'), ...optional.map(() => 'optional')]);
    expect(states.filter(s => s.connected).map(s => [s.service.id, s.connected])).toEqual([['figma', 'plugin'], ['playwright', 'config']]);
  });

  it('counts only the user scope for an install in the home folder', async () => {
    await add('digital-agency', 'global');
    await box.plugin('figma@claude-plugins-official', 'user');
    await box.plugin('context7@claude-plugins-official');
    await fse.outputJson(path.join(box.home, '.mcp.json'), { mcpServers: { github: {} } });
    await fse.outputJson(path.join(box.config, '.claude.json'), { mcpServers: { playwright: {} }, projects: { [box.home]: { mcpServers: { firecrawl: {} } } } });
    // With CLAUDE_CONFIG_DIR set, Claude Code does not read the file in the home folder.
    await fse.outputJson(path.join(box.home, '.claude.json'), { mcpServers: { github: {} } });
    const states = (await connectable('global', box.project))!;
    expect(states.filter(s => s.connected).map(s => [s.service.id, s.connected])).toEqual([['figma', 'plugin'], ['playwright', 'config']]);
    expect(await connectable('project', box.project)).toBeUndefined();
  });

  it.each(['global', 'project'] as const)('reads the user servers from `~/.claude.json` when CLAUDE_CONFIG_DIR is not set (%s)', async scope => {
    delete process.env.CLAUDE_CONFIG_DIR;
    await fse.outputJson(path.join(box.home, '.claude.json'), { mcpServers: { playwright: {} } });
    expect([...(await connectedServices(scope, box.project))]).toEqual([['playwright', 'config']]);
  });

  it('reads the user and local servers from the config folder when CLAUDE_CONFIG_DIR is set', async () => {
    await fse.outputJson(path.join(box.config, '.claude.json'), { mcpServers: { playwright: {} }, projects: { [box.project]: { mcpServers: { firecrawl: {} } } } });
    await fse.outputJson(path.join(box.home, '.claude.json'), { mcpServers: { github: {} } });
    expect([...(await connectedServices('project', box.project)).keys()].sort()).toEqual(['firecrawl', 'playwright']);
    expect([...(await connectedServices('global', box.project)).keys()]).toEqual(['playwright']);
  });

  it('names the config folder in the label of the user servers when CLAUDE_CONFIG_DIR is set', async () => {
    const label = async () => (await McpLocationRegistry.discoverForHosts(['claude'], box.project)).find(location => location.id === 'claude-user-local')!.label;
    expect(await label()).toBe('Claude Code User & Local Config ($CLAUDE_CONFIG_DIR/.claude.json)');
    delete process.env.CLAUDE_CONFIG_DIR;
    expect(await label()).toBe('Claude Code User & Local Config (~/.claude.json)');
  });

  it('is one service for doctor too, whether the role or .mcp.json says chrome-devtools or chrome-devtools-mcp', async () => {
    await add('software-engineering');
    const state = path.join(box.project, '.claude', '.agents-universe');
    const before = await DoctorEngine.mcpSetup(state, 'claude');
    await fse.outputJson(path.join(box.project, '.mcp.json'), { mcpServers: { 'chrome-devtools': { command: 'npx' } } });
    expect((await DoctorEngine.mcpSetup(state, 'claude')).missing).toBe(before.missing - 1);
  });

  it('does not count a server of the Claude Desktop app', async () => {
    await fse.outputJson(path.join(process.env.APPDATA!, 'Claude', 'claude_desktop_config.json'), { mcpServers: { figma: {} } });
    expect([...(await connectedServices('project', box.project))]).toEqual([]);
  });
});
