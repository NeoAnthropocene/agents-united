import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * ADR 0148: services come through Claude Code's own plugins first, and `agents connect` sets them up. The documents must say what it installs
 * (only what was ticked or typed) and where its limits are, and the sentences that the command made untrue must be gone.
 */

const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
const between = (text: string, from: string, to: string): string => {
  const start = text.indexOf(from);
  return start === -1 ? '' : text.slice(start, text.indexOf(to, start + from.length));
};

describe('ADR 0148', () => {
  const name = fs.readdirSync(path.resolve('docs/adr')).find(file => file.startsWith('0148-')) ?? '';
  const adr = (): string => read(`docs/adr/${name}`);

  it('is there, accepted, with context, decision and consequences, and names the records it builds on and changes', () => {
    expect(name).not.toBe('');
    expect(adr()).toMatch(/^# ADR 0148: Services come through Claude Code's own plugins first, and `agents connect` sets them up$/m);
    for (const part of ['- **Status**: Accepted', '## Context', '## Decision', '## Consequences', 'ADR 0138', 'ADR 0144', 'ADR 0147']) expect(adr(), part).toContain(part);
  });

  it('states the limits', () => {
    for (const limit of [/connector cannot be seen/, /marketplace's choice/, /[Ss]ign-ins? stays? with the user/, /shared through the repository/, /`agents remove` leaves/, /Windows/, /other harnesses/i]) {
      expect(adr()).toMatch(limit);
    }
  });
});

describe('docs/cli.md: the agents connect and MCP servers sections', () => {
  const section = (): string => between(read('docs/cli.md'), '\n## agents connect\n', '\n## Commands for contributors');

  it('says that only what is ticked or typed is installed, through the commands of Claude Code, and no longer that nothing is', () => {
    for (const file of ['README.md', 'docs/cli.md']) expect(read(file), file).not.toContain('never installs or configures MCP servers');
    expect(section()).toMatch(/only what you tick or type/);
    expect(section()).toMatch(/Claude Code's own commands/);
    expect(section()).toMatch(/never written, asked for or printed/);
  });

  it('gives the command, its order of routes and its limits', () => {
    for (const needle of ['agents connect', '--dry-run', '/reload-plugins --force', '/mcp', '.claude/settings.json', '.mcp.json', 'agents remove']) expect(section(), needle).toContain(needle);
    expect(section()).toMatch(/plugin[^\n]*else[^\n]*hosted address[^\n]*else[^\n]*local server/);
    expect(section()).toMatch(/connector/);
    expect(section()).not.toMatch(/plain `agents doctor`, warns/);
  });

  it('keeps the promise to Claude Code and says what an Antigravity install writes', () => {
    expect(section()).toMatch(/For Claude Code, [^.]*only what you tick or type/);
    expect(section()).toMatch(/Antigravity install with `--native`[^\n]*`\.agents\/mcp_config\.json`/);
  });

  it('says what happens with a connector, with translated copies and with a plugin that is switched off', () => {
    for (const text of [section(), read(`docs/adr/${fs.readdirSync(path.resolve('docs/adr')).find(file => file.startsWith('0148-'))}`)]) {
      expect(text).toMatch(/link[^\n]*only you can approve/);
      expect(text).toMatch(/[Tt]ranslated (role )?copies[^\n]*plugin's tools/);
      expect(text).toMatch(/switched off in `\.claude\/settings\.local\.json` stays off/);
    }
  });

  it('lists the command in the command table', () => {
    expect(read('docs/cli.md')).toMatch(/^\| \[`agents connect \[services\.\.\.\]`\]\(#agents-connect\) \|/m);
  });
});

describe('the other documents', () => {
  it('CONTEXT.md names the command in the MCP Route', () => {
    expect(between(read('CONTEXT.md'), '**MCP Route**:', '_Avoid_')).toContain('`agents connect`');
  });

  it('PROJECT.md lists it with the core commands', () => {
    expect(between(read('PROJECT.md'), '### 8.1 Core Commands', '\n## 9.')).toContain('agents connect');
  });
});
