import { describe, expect, it } from 'vitest';
import {
  connectedLines, connectorLine, connectorLinks, ownCommandLines, ownLines, renderConnectPlan, renderConnectResult, renderNoClaude, renderServiceList, serviceOption,
} from '../src/core/connect-view.js';
import type { ClaudeService } from '../src/core/claude-mcp-routes.js';
import type { ConnectOutcome, ConnectStep, ServiceState } from '../src/core/connect.js';

/** The screens of `agents connect` as pure functions: data in, lines out. */

const service = (changes: Partial<ClaudeService> & { id: string; title: string }): ClaudeService =>
  ({ what: 'library documentation', route: 'plugin', access: 'none', ...changes });
const context7 = service({ id: 'context7', title: 'Context7', access: 'sign-in' });
const github = service({ id: 'github', title: 'GitHub', what: 'pull requests and issues', access: 'token', tokenVariable: 'GITHUB_PERSONAL_ACCESS_TOKEN' });
const higgsfield = service({ id: 'higgsfield', title: 'Higgsfield', what: 'video', route: 'hosted', access: 'sign-in', hint: 'can spend credits', deny: 'mcp__higgsfield__spend' });
const playwright = service({ id: 'playwright', title: 'Playwright', what: 'a browser', route: 'local' });
const stitch = service({ id: 'stitch', title: 'Stitch', what: 'screen design', route: 'own' });

const step = (of: ClaudeService, argv: string[]): ConnectStep => ({ service: of, argv, command: `claude ${argv.join(' ')}` });
const plugin = (of: ClaudeService, scope = 'project'): ConnectStep => step(of, ['plugin', 'install', `${of.id}@claude-plugins-official`, '--scope', scope, '--json']);
const hosted = step(higgsfield, ['mcp', 'add', '--scope', 'project', '--transport', 'http', 'higgsfield', 'https://mcp.higgsfield.ai/mcp']);
const local = step(playwright, ['mcp', 'add', '--scope', 'project', 'playwright', '--', 'npx', '-y', '@playwright/mcp@0.0.1']);

const WIDTHS = [40, 57, 80, 97];
/** A line over the width is one command or path, with at most its indent. */
function fits(lines: readonly string[], width: number): void {
  for (const line of lines.filter(entry => entry.length > width)) expect(line.trim()).toMatch(/^(claude |agents |mcp__)/);
  expect(lines.join('\n')).not.toContain('\u001b');
}
const flat = (lines: readonly string[]): string => lines.join(' ').replace(/ +/g, ' ');

describe('the list', () => {
  it('a row: title, then what, route, what it needs, and optional', () => {
    expect(serviceOption({ service: context7, needed: 'role' })).toEqual({ value: 'context7', label: 'Context7', hint: 'library documentation · official plugin' });
    expect(serviceOption({ service: github, needed: 'asked' }).hint).toBe('pull requests and issues · official plugin · needs your token');
    expect(serviceOption({ service: higgsfield, needed: 'optional' }).hint).toBe('video · hosted · can spend credits · optional');
    expect(serviceOption({ service: playwright, needed: 'role' }).hint).toBe('a browser · runs on this computer');
    expect(serviceOption({ service: { ...stitch, access: 'token' }, needed: 'role' }).hint).toBe('screen design · needs your own key');
  });

  it.each(WIDTHS)('says what is connected already and how, at width %i', width => {
    const states: ServiceState[] = [
      { service: context7, needed: 'role', connected: 'plugin' }, { service: playwright, needed: 'role', connected: 'config' }, { service: github, needed: 'role' },
    ];
    const lines = connectedLines(states, width);
    expect(flat(lines)).toBe('Set up already: Context7 (plugin), Playwright (MCP server)');
    fits(lines, width);
    expect(connectedLines([states[2]!], width)).toEqual([]);
  });

  it.each(WIDTHS)('says where a claude.ai connector shows, and how to add the services with a key of your own, at width %i', width => {
    expect(flat(connectorLine(width))).toBe('Already use one of these as a claude.ai connector? Leave it out here; /mcp in Claude Code shows it.');
    const lines = ownLines([{ service: stitch, needed: 'role' }, { service: context7, needed: 'role' }], width);
    expect(flat(lines)).toContain('your own key goes into the command: Stitch.');
    expect(lines.at(-1)).toBe('  agents connect stitch');
    fits(lines, width);
    expect(ownLines([{ service: context7, needed: 'role' }], width)).toEqual([]);
  });

  it.each(WIDTHS)('gives the connector page of each service that is not set up and has one, the address whole, at width %i', width => {
    const linked = (of: ClaudeService): ClaudeService => ({ ...of, connectorUrl: `https://claude.ai/directory/${of.id}` });
    const states: ServiceState[] = [
      { service: linked(context7), needed: 'role' }, { service: linked(github), needed: 'role', connected: 'plugin' }, { service: playwright, needed: 'role' },
    ];
    const lines = connectorLinks(states, width);
    expect(flat(lines.slice(0, -1))).toBe('Some also come as a claude.ai connector, which only you can approve, and then for all your projects:');
    expect(lines.at(-1)).toBe('  Context7  https://claude.ai/directory/context7');
    expect(connectorLinks(states.slice(1), width)).toEqual([]);
    const listed = renderServiceList({ services: states.map(state => ({ state, command: 'claude x' })), scope: 'project', width });
    expect(listed).toContain('  Context7  https://claude.ai/directory/context7');
    expect(listed.join('\n')).not.toContain('directory/github');
  });

  it('prints a command of your own whole, line by line', () => {
    const lines = ownCommandLines([{ title: 'Stitch', command: 'claude mcp add stitch --header "X-Goog-Api-Key: <your-key>"' }], 40);
    expect(lines.at(-1)).toBe('  claude mcp add stitch --header "X-Goog-Api-Key: <your-key>"');
    expect(flat(lines)).toContain('yours to run');
  });

  it.each(WIDTHS)('without a terminal: every service with its state and command, and nothing changed, at width %i', width => {
    const lines = renderServiceList({
      services: [{ state: { service: context7, needed: 'role', connected: 'plugin' }, command: 'unused' }, { state: { service: higgsfield, needed: 'optional' }, command: hosted.command }],
      scope: 'global', width,
    });
    expect(flat(lines)).toContain('Context7: set up (plugin)');
    expect(flat(lines)).toContain('Higgsfield: not set up here · hosted · can spend credits · optional');
    expect(lines).toContain(`  ${hosted.command}`);
    expect(lines.join('\n')).not.toContain('unused');
    // A claude.ai connector cannot be seen from here, so nothing is called missing.
    expect(flat(lines)).toContain('claude.ai connector');
    expect(flat(lines)).not.toMatch(/not connected|missing/);
    expect(lines).toContain('  agents connect <name> <name> -g');
    fits(lines, width);
  });
});

describe('the summary', () => {
  it('in a project: the services, where, the files, that they are shared, the exact commands, and one question', () => {
    const { lines, question } = renderConnectPlan({ steps: [plugin(context7), hosted], scope: 'project', files: ['.claude/settings.json', '.mcp.json'], width: 80 });
    expect(lines).toEqual([
      'Services  Context7 · official plugin',
      '          Higgsfield · hosted · can spend credits',
      'Where     this project',
      'Files     .claude/settings.json, .mcp.json',
      '          A project file is shared with everyone who uses this repository.',
      '',
      'Claude Code runs:',
      `  ${plugin(context7).command}`,
      `  ${hosted.command}`,
    ]);
    expect(question).toBe('Set up 2 services in this project?');
  });

  it('in the home folder: no word about sharing', () => {
    const { lines, question } = renderConnectPlan({ steps: [plugin(context7, 'user')], scope: 'global', files: ['~/.claude/settings.json'], width: 80 });
    expect(flat(lines)).not.toContain('shared');
    expect(question).toBe('Set up 1 service in your home folder?');
  });

  it.each(WIDTHS)('fits width %i and keeps every command whole', width => {
    const { lines } = renderConnectPlan({ steps: [plugin(context7), hosted, local], scope: 'project', files: ['.mcp.json'], width });
    fits(lines, width);
    for (const one of [plugin(context7), hosted, local]) expect(lines).toContain(`  ${one.command}`);
  });

  it.each(['project', 'global'] as const)('says what translated copies cannot do, and how to move them, where a plugin is among the steps (%s)', scope => {
    const input = { scope, files: ['.mcp.json'], width: 80 };
    const said = flat(renderConnectPlan({ ...input, steps: [plugin(context7), hosted], translatedRoles: true }).lines);
    expect(said).toContain("The installed roles, the lead included, are translated copies that cannot use a plugin's tools; only a session without a role can.");
    expect(said).toContain(`To move them to the native package: agents update --native${scope === 'global' ? ' -g' : ''}`);
    expect(flat(renderConnectPlan({ ...input, steps: [hosted], translatedRoles: true }).lines)).not.toContain('translated');
    expect(flat(renderConnectPlan({ ...input, steps: [plugin(context7)] }).lines)).not.toContain('translated');
  });

  it('without Claude Code: why, and the commands to type', () => {
    const lines = renderNoClaude('Claude Code was not found on this computer.', [hosted], 40);
    expect(lines).toContain(`  ${hosted.command}`);
    expect(flat(lines)).toContain('Claude Code was not found on this computer. Run these yourself:');
  });
});

describe('the result', () => {
  const steps = [plugin(context7), plugin(github), hosted, local];
  const all: ConnectOutcome[] = steps.map(one => ({ service: one.service, ok: true }));
  const result = (outcomes = all, width = 80, scope: 'project' | 'global' = 'project') => renderConnectResult({ outcomes, steps, scope, width, color: false });

  it('one line for each service, then what applies', () => {
    const { heading, lines, failed, added } = result();
    expect([heading, failed, added]).toEqual(['Added in this project', false, 4]);
    expect(lines).toEqual([
      '✔ Context7  official plugin',
      '✔ GitHub  official plugin',
      '✔ Higgsfield  hosted',
      '✔ Playwright  runs on this computer',
      '',
      'Next step',
      'In an open Claude session: /reload-plugins --force',
      'Start Claude Code again: it loads Higgsfield and Playwright when it starts.',
      'Sign in: type /mcp, then pick Context7 and Higgsfield',
      'Set GITHUB_PERSONAL_ACCESS_TOKEN in your environment before you start Claude',
      'Code',
      '',
      'Good to know',
      'Higgsfield has a tool to keep from Claude. In /permissions, add this deny rule:',
      '  mcp__higgsfield__spend',
      'To take one away again:',
      '  claude plugin uninstall context7@claude-plugins-official --scope project',
      '  claude mcp remove higgsfield --scope project',
    ]);
    expect(lines.join('\n')).not.toMatch(/works|connected/i);
  });

  it('says only what applies', () => {
    const only = flat(result([{ service: playwright, ok: true }]).lines);
    expect(only).not.toMatch(/reload-plugins|\/mcp|GITHUB|plugin uninstall/);
    expect(only).toContain('claude mcp remove playwright --scope project');
  });

  it('a failure: its message, the others, and the command that repeats only the failed ones', () => {
    const { lines, failed, heading } = result([{ service: context7, ok: true }, { service: higgsfield, ok: false, message: 'the address did not answer' }], 80, 'global');
    expect(failed).toBe(true);
    expect(heading).toBe('Added in your home folder');
    expect(lines).toContain('✖ Higgsfield  the address did not answer');
    expect(lines.at(-1)).toBe('  agents connect higgsfield -g');
    expect(flat(lines)).not.toContain('higgsfield__spend');
    expect(flat(lines)).toContain('plugin uninstall context7@claude-plugins-official --scope user');
    expect(result([{ service: github, ok: false }]).heading).toBe('Nothing was added');
  });

  it.each(WIDTHS)('fits width %i', width => {
    fits(result([...all.slice(0, 3), { service: playwright, ok: false, message: 'word '.repeat(40).trim() }], width).lines, width);
  });
});
