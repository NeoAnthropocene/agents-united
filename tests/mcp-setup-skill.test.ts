import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * ADR 0138 (2026-12-29): the main text of `mcp-setup` is short, names no package and no version, and points to one page per Host. Package names stand in the
 * page that installs them. A dead package name once stood in the main text for months, so the whole Skill folder is read for the three that do not exist.
 */

const SKILL_DIR = path.resolve('registry/skills/mcp-setup');
const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const SKILL = read(path.join(SKILL_DIR, 'SKILL.md'));
const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => (entry.isDirectory() ? files(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
const HOST_PAGES = ['claude-code.md', 'codex.md', 'antigravity.md', 'cursor.md', 'other-hosts.md'];
const PAGES = files(path.join(SKILL_DIR, 'references'));

describe('mcp-setup: the main text', () => {
  it('stays short, and says it covers plugins, connectors and hosted servers', () => {
    expect(SKILL.length).toBeLessThanOrEqual(7500);
    const front = SKILL.slice(0, SKILL.indexOf('\n---', 4));
    for (const word of [/plugin/i, /connector/i, /hosted/i]) expect(front).toMatch(word);
    expect(front).toMatch(/version: 2\.1\.0/);
  });

  it('names no package and no version of a server', () => {
    const body = SKILL.slice(SKILL.indexOf('\n---', 4));
    expect(body).not.toMatch(/\bnpx\b|\buvx\b|@modelcontextprotocol|@playwright\/|@upstash\/|@apify\/|firecrawl-mcp|markitdown-mcp|ai-figma-mcp/);
    expect(body).not.toMatch(/\b\d+\.\d+\.\d+\b/);
  });

  it('points to one page per Host, and every reference it names exists', () => {
    for (const page of HOST_PAGES) expect(SKILL, page).toContain(`(references/${page})`);
    for (const [, target] of SKILL.matchAll(/\((references\/[^)#]+)\)/g)) expect(fs.existsSync(path.join(SKILL_DIR, target!)), target).toBe(true);
  });

  it('asks one question per service with the route, what it needs, the floating version and what else a plugin brings, and checks by the tools', () => {
    for (const needle of [/sign-in/, /key/, /restart/, /marketplace's choice/, /Skills/, /hooks/, /claude plugin details/]) expect(SKILL).toMatch(needle);
    expect(SKILL).toMatch(/"connected" is not the check/i);
    for (const mode of ['Fully Operational', 'Limited Operational', 'Brainstorming']) expect(SKILL).toContain(mode);
  });
});

describe('mcp-setup: the command of this package (ADR 0148)', () => {
  it('lets a lead offer `agents connect` for the user to confirm, and keeps its own route where the package is missing', () => {
    const step = SKILL.slice(SKILL.indexOf('## After the yes')).split('\n').find(line => line.startsWith('1. ')) ?? '';
    expect(step).toContain('`agents connect <names>`');
    expect(step).toMatch(/the user runs[^.]*confirms/);
    expect(step).toMatch(/not on this computer[^.]*the route below/);
  });
});

describe('mcp-setup: the whole folder', () => {
  it('names none of the three packages that do not exist', () => {
    for (const file of files(SKILL_DIR)) {
      expect(read(file), file).not.toMatch(/@modelcontextprotocol\/server-figma|@modelcontextprotocol\/server-playwright|@google\/stitch-mcp/);
    }
  });

  it('names the archived GitHub package only to say that it is archived or deprecated', () => {
    for (const file of files(SKILL_DIR)) {
      for (const line of read(file).split('\n').filter(text => text.includes('server-github'))) expect(line, file).toMatch(/deprecated|archived/i);
    }
  });

  it('installs no floating tag in any reference', () => {
    for (const file of PAGES) {
      for (const line of read(file).split('\n').filter(text => /\b(npx|uvx|mcp add|plugin install)\b/.test(text))) {
        expect(line.replace(/it runs `@playwright\/mcp@latest`/, ''), file).not.toMatch(/(npx|uvx|mcp add)[^`|]*@latest/);
      }
    }
  });

  it('says on every Host page what was run and what only comes from documentation', () => {
    for (const page of HOST_PAGES) expect(read(path.join(SKILL_DIR, 'references', page)), page).toMatch(/\*\*Checked\*\*|Checked on/);
  });
});
