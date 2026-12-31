import path from 'node:path';
import fs from 'node:fs';
import fse from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { claudeUserConfigFile, installedClaudePlugins } from '../src/core/claude-plugins.js';
import { McpLocationRegistry } from '../src/core/mcp-locations.js';
import { PrerequisiteChecker } from '../src/core/prerequisites.js';
import { claudeSandbox, type ClaudeSandbox } from './helpers/claude-sandbox.js';

const CONTEXT7 = 'context7@claude-plugins-official';
const FIGMA = 'figma@claude-plugins-official';

let box: ClaudeSandbox;
beforeEach(() => { box = claudeSandbox(); });
afterEach(() => { box.remove(); });

const project = (file: string): string => path.join(box.project, '.claude', file);
const records = (): string => path.join(box.config, 'plugins', 'installed_plugins.json');

describe('installedClaudePlugins', () => {
  it('is empty with no file at all', async () => {
    expect(await installedClaudePlugins(box.project)).toEqual([]);
  });

  it('gives a plugin that is switched on and installed for the project, or for the user', async () => {
    await box.plugin(CONTEXT7);
    await box.plugin(FIGMA, 'user');
    expect(await installedClaudePlugins(box.project)).toEqual([CONTEXT7, FIGMA]);
  });

  it('leaves out a plugin that is installed for another folder, and one that is switched on but not installed', async () => {
    const other = path.join(box.home, 'other');
    await box.plugin(CONTEXT7, 'project', other);
    await fse.outputJson(project('settings.json'), { enabledPlugins: { [CONTEXT7]: true, [FIGMA]: true } });
    expect(await installedClaudePlugins(box.project)).toEqual([]);
  });

  it('lets local settings win over project settings, and project over user', async () => {
    await box.plugin(CONTEXT7, 'user');
    await box.plugin(FIGMA);
    await fse.outputJson(project('settings.json'), { enabledPlugins: { [CONTEXT7]: false, [FIGMA]: true } });
    await fse.outputJson(project('settings.local.json'), { enabledPlugins: { [FIGMA]: false } });
    expect(await installedClaudePlugins(box.project)).toEqual([]);
  });

  it('takes a local-scope install of this folder', async () => {
    await box.plugin(CONTEXT7, 'local');
    expect(await installedClaudePlugins(box.project)).toEqual([CONTEXT7]);
  });

  it('counts a settings file with a comment, broken JSON or another shape as nothing', async () => {
    await box.plugin(CONTEXT7, 'user');
    for (const text of ['// note\n{"enabledPlugins":{}}', '{', 'null', '[]', '{"enabledPlugins":["a"]}']) {
      await fse.outputFile(project('settings.json'), text);
      expect(await installedClaudePlugins(box.project), text).toEqual([CONTEXT7]);
    }
    for (const text of ['{', 'null', '{"plugins":[]}', `{"plugins":{"${CONTEXT7}":{}}}`, `{"plugins":{"${CONTEXT7}":[null]}}`]) {
      await fse.outputFile(records(), text);
      expect(await installedClaudePlugins(box.project), text).toEqual([]);
    }
  });

  it('treats ids that name inherited object members like any other id', async () => {
    await fse.outputFile(project('settings.json'), '{"enabledPlugins":{"__proto__":true,"constructor":true,"toString":true}}');
    await fse.outputFile(records(), '{"version":2,"plugins":{}}');
    expect(await installedClaudePlugins(box.project)).toEqual([]);
    await fse.outputFile(records(), '{"plugins":{"constructor":[{"scope":"user"}]}}');
    expect(await installedClaudePlugins(box.project)).toEqual(['constructor']);
  });

  it('finds the folder through a link', async () => {
    const link = path.join(box.home, 'link');
    fs.symlinkSync(box.project, link, 'junction');
    await box.plugin(CONTEXT7);
    expect(await installedClaudePlugins(link)).toEqual([CONTEXT7]);
  });

  it('compares the folder without regard to case on Windows, and with it elsewhere', async () => {
    await box.plugin(CONTEXT7, 'project', box.project);
    await fse.outputJson(records(), { version: 2, plugins: { [CONTEXT7]: [{ scope: 'project', projectPath: box.project.toUpperCase() }] } });
    const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
    try {
      Object.defineProperty(process, 'platform', { value: 'linux' });
      expect(await installedClaudePlugins(box.project)).toEqual([]);
      Object.defineProperty(process, 'platform', { value: 'win32' });
      expect(await installedClaudePlugins(box.project)).toEqual([CONTEXT7]);
    } finally {
      Object.defineProperty(process, 'platform', platform);
    }
  });

  it('reads `~/.claude` when CLAUDE_CONFIG_DIR is not set', async () => {
    await box.plugin(CONTEXT7, 'user');
    delete process.env.CLAUDE_CONFIG_DIR;
    expect(await installedClaudePlugins(box.project)).toEqual([CONTEXT7]);
  });
});

describe('the file of the user-scope servers', () => {
  it('stands in the config folder when CLAUDE_CONFIG_DIR is set, else in the home folder', () => {
    expect(claudeUserConfigFile()).toBe(path.join(box.config, '.claude.json'));
    delete process.env.CLAUDE_CONFIG_DIR;
    expect(claudeUserConfigFile()).toBe(path.join(box.home, '.claude.json'));
  });
});

describe('an installed plugin is a configured server of Claude Code, under the service name', () => {
  const servers = async (): Promise<string[]> =>
    (await McpLocationRegistry.discoverForHosts(['claude'], box.project)).flatMap(location => Object.keys(location.servers ?? {}));

  it('is discovered, and only under the service name of a plugin that we know', async () => {
    await box.plugin(CONTEXT7);
    await box.plugin('apify@anthropic-plugin-directory', 'user');
    await box.plugin('context7@some-other-marketplace');
    await box.plugin('chrome-devtools-mcp@claude-plugins-official');
    expect((await servers()).sort()).toEqual(['apify', 'chrome-devtools-mcp', 'context7']);
  });

  it('satisfies the prerequisite check', async () => {
    await box.plugin(FIGMA);
    const evaluation = await new PrerequisiteChecker().evaluate(
      { name: 'x', prerequisites: { requiredMcps: [{ name: 'figma', purpose: 'p' }] } } as never,
      { cwd: box.project, targetHosts: ['claude'] },
    );
    expect(evaluation.items[0]).toMatchObject({ satisfied: true, details: 'Configured in Claude Code' });
  });

  it('is never a place that a config file is written to', () => {
    expect(McpLocationRegistry.getPrimaryWritePath('claude', box.project)).toBe(path.join(box.project, '.mcp.json'));
  });
});
