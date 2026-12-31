import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { installTargetHostKeys, planInstallTargets } from '../src/core/hosts.js';
import { mcpAddAdvice, mcpAddCommand } from '../src/core/mcp-add-commands.js';
import { PrerequisiteChecker } from '../src/core/prerequisites.js';
import { isolateHome } from './helpers/isolated-home.js';

/** The advice for Claude Code gives the best route first: the plugin, else the hosted address, else the pinned local command. */
isolateHome();

const claude = (name: string): string => mcpAddCommand('claude', name, '/work/project');

describe('the Claude Code advice', () => {
  it.each(['context7', 'figma', 'firecrawl'])('names the plugin of %s first, and the hosted server after it', name => {
    const text = claude(name);
    const plugin = text.indexOf(`claude plugin install ${name}@claude-plugins-official --scope project`);
    expect(plugin).toBeGreaterThanOrEqual(0);
    expect(text.indexOf('claude mcp add')).toBeGreaterThan(plugin);
    expect(mcpAddAdvice('claude', name, '/work').command).toBe(`claude plugin install ${name}@claude-plugins-official --scope project`);
  });

  it('takes the Apify plugin from the Anthropic directory, and GitHub the plugin before the command with a token', () => {
    expect(mcpAddAdvice('claude', 'apify', '/work').command).toBe('claude plugin install apify@anthropic-plugin-directory --scope project');
    expect(mcpAddAdvice('claude', 'github', '/work').command).toBe('claude plugin install github@claude-plugins-official --scope project');
    const text = claude('github');
    expect(text.indexOf('claude plugin install')).toBeLessThan(text.indexOf('claude mcp add'));
    expect(mcpAddAdvice('claude', 'github', '/work').condition).toContain('GITHUB_PERSONAL_ACCESS_TOKEN');
  });

  it('denies the Firecrawl tool under the plugin name and under the server name', () => {
    expect(claude('firecrawl')).toContain('mcp__plugin_firecrawl_firecrawl__firecrawl_save_skill');
    expect(claude('firecrawl')).toContain('mcp__firecrawl__firecrawl_save_skill');
  });

  it('gives a local tool its whole command from the catalog', () => {
    for (const name of ['playwright', 'chrome-devtools-mcp', 'chrome-devtools', 'markitdown']) {
      const { command, args } = PrerequisiteChecker.getMcpDefinition(name)!;
      const line = `claude mcp add --scope project ${name} -- ${command} ${args.join(' ')}`;
      expect(mcpAddAdvice('claude', name, '/work').command, name).toBe(line);
      expect(claude(name), name).toContain(line);
      expect(claude(name), name).not.toContain('<command>');
    }
  });

  it('keeps the other harnesses as they were', () => {
    for (const host of ['antigravity', 'cursor']) {
      for (const name of ['context7', 'playwright', 'figma']) expect(mcpAddCommand(host, name, '/work'), `${host} ${name}`).not.toContain('claude plugin');
    }
    expect(mcpAddCommand('antigravity', 'playwright', '/work')).toBe('Add it with: agy mcp add playwright -- <command> [args...]');
    expect(mcpAddCommand('cursor', 'playwright', '/work')).toBe('Add it with: claude mcp add playwright -- <command> [args...]');
  });
});

describe('the install panel of a Claude Code only install', () => {
  const github = { name: 'x', prerequisites: { requiredMcps: [{ name: 'github', purpose: 'p' }] } } as never;
  const panel = async (selected: string[]): Promise<string> => {
    const { hosts, fanout, storeShape } = planInstallTargets(selected);
    const targetHosts = installTargetHostKeys(hosts, fanout, storeShape);
    const evaluation = await new PrerequisiteChecker().evaluate(github, { cwd: path.resolve('/nowhere'), targetHosts });
    return evaluation.items[0]!.details!;
  };

  it('has no Antigravity advice', async () => {
    const text = await panel(['claude']);
    expect(text).toContain('claude plugin install github@claude-plugins-official');
    expect(text).not.toContain('Antigravity');
    expect(text).not.toContain('mcp_config.json');
  });

  it('keeps it where Antigravity was chosen as well', async () => {
    expect(await panel(['claude', 'agents'])).toContain('~/.gemini/config/mcp_config.json');
  });
});
