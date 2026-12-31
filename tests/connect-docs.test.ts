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

/**
 * ADR 0149: `agents connect --host codex` sets up services in Codex, Codex's own plugins first. Codex stays TBA. The documents must say both, and the
 * limits of what was tried.
 */
describe('ADR 0149', () => {
  const name = fs.readdirSync(path.resolve('docs/adr')).find(file => file.startsWith('0149-')) ?? '';
  const adr = (): string => read(`docs/adr/${name}`);

  it('is there, accepted, with context, decision and consequences, and names the records it builds on', () => {
    expect(name).not.toBe('');
    expect(adr()).toMatch(/^# ADR 0149: [^\n]*`agents connect --host codex`[^\n]*TBA/m);
    for (const part of ['- **Status**: Accepted', '- **Date**: 2026-12-31', '## Context', '## Decision', '## Consequences', 'ADR 0138', 'ADR 0141', 'ADR 0148']) expect(adr(), part).toContain(part);
  });

  it('keeps Codex TBA and decides the routes, the reach and the truth', () => {
    for (const needle of [
      /[Nn]o exception to anything in (\[)?ADR 0141/, /`add`[^\n]*refuses? it/, /OpenAI's catalogue[^\n]*publisher's own marketplace[^\n]*hosted[^\n]*local/,
      /for the user[^\n]*no project option/, /never touched/, /read back from Codex/, /[Ss]ign-ins? stays? with the user/, /[Nn]o key is written/,
    ]) expect(adr()).toMatch(needle);
  });

  it('states the limits', () => {
    for (const limit of [/started once/, /depends on the sign-in/, /publisher's choice/, /16475/, /38342/, /signed out, on Linux/, /no sign-in to a real service was finished/, /no tool was called/, /Windows/, /macOS/]) {
      expect(adr()).toMatch(limit);
    }
  });
});

describe('the documents on `agents connect --host codex`', () => {
  const HEADING = '\n### agents connect --host codex\n';
  const part = (): string => between(read('docs/cli.md'), HEADING, '\n## MCP servers');

  it('has its own part in the command reference, inside the agents connect section', () => {
    expect(between(read('docs/cli.md'), '\n## agents connect\n', '\n## Commands for contributors')).toContain(HEADING);
    for (const needle of ['agents connect --host codex', 'ADR 0149', 'codex mcp login', 'codex plugin remove', 'codex mcp remove', '~/.codex/config.toml', 'CODEX_HOME', '--host claude']) expect(part(), needle).toContain(needle);
    expect(part()).toMatch(/plugin[^\n]*OpenAI's catalogue[^\n]*publisher's own marketplace[^\n]*hosted address[^\n]*local server/);
    expect(part()).toMatch(/Codex is still TBA for `agents add`/);
    expect(part()).toMatch(/in all your projects/);
    expect(part()).toMatch(/claude\.ai connector[^\n]*Codex has its own apps/);
    expect(part()).toMatch(/signed out, on Linux/);
    expect(part()).toMatch(/no sign-in to a real service was finished/);
  });

  it('names all 14 services by their route', () => {
    for (const title of ['Figma', 'GitHub', 'Higgsfield', 'Context7', 'Apify', 'Firecrawl', 'Kling AI', 'ElevenLabs', 'Fish Audio', 'Playwright', 'Chrome DevTools', 'MarkItDown', 'Stitch', 'image server']) {
      expect(part(), title).toContain(title);
    }
  });

  it('says what happens with a switched-off server, one that appears meanwhile, no catalogue, no terminal, an unread end and the exit code', () => {
    for (const needle of [
      /switched-off server is left off[^\n]*where to switch it on/, /appears while the question is open/, /started once/, /without a terminal or with `CI` set[^\n]*hosted[^\n]*not run/,
      /could not be confirmed/i, /exit code 1/,
    ]) expect(part()).toMatch(needle);
  });

  it('is named in one sentence of the README and of the harness page: services yes, teams not yet', () => {
    expect(between(read('README.md'), '\n## Which tools it works with', '\n## ')).toMatch(/`agents connect --host codex`[^\n]*services[^\n]*Codex[^\n]*[Tt]eams[^\n]*not yet/);
    expect(read('docs/harnesses.md')).toMatch(/\]\(cli\.md#agents-connect---host-codex\)[^\n]*TBA/);
  });

  it('leaves no sentence that no other harness is covered', () => {
    for (const file of ['README.md', 'docs/cli.md']) expect(read(file), file).not.toContain('Other harnesses are not covered.');
  });

  it('CONTEXT.md and PROJECT.md name it, and still call Codex TBA', () => {
    expect(between(read('CONTEXT.md'), '**MCP Route**:', '_Avoid_')).toMatch(/`agents connect --host codex`[^\n]*TBA/);
    expect(between(read('PROJECT.md'), '### 8.1 Core Commands', '\n## 9.')).toContain('agents connect --host codex');
  });
});
