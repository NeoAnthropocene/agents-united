import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Plan 053 IMG-5 (D20, D25, D28): an opt-in card in `mcp-setup` for the official local Comfy MCP (`comfy-mcp`), offered only when the System Specs
 * sheet says ComfyUI was found. The body is `references/comfy-local.md`; the install lines are also in `references/claude-code.md`.
 */

const SKILL_DIR = path.resolve('registry/skills/mcp-setup');
const read = (rel: string): string => fs.readFileSync(path.join(SKILL_DIR, rel), 'utf8').replace(/\r\n/g, '\n');
const SKILL = (): string => read('SKILL.md');
const CARD = (): string => read('references/comfy-local.md');
const CLAUDE = (): string => read('references/claude-code.md');
const claudeSection = (): string => {
  const text = CLAUDE();
  const start = text.indexOf('## The local Comfy MCP');
  expect(start, 'heading "## The local Comfy MCP" in claude-code.md').toBeGreaterThanOrEqual(0);
  const next = text.indexOf('\n## ', start + 5);
  return text.slice(start, next < 0 ? undefined : next);
};

const CLI_LINE = 'uv tool install "comfy-cli==1.26.0"';
const MCP_LINE = 'uv tool install "comfy-mcp==0.11.0"';
const ADD_LINE = 'claude mcp add --scope project comfy-mcp -- comfy-mcp';

describe('mcp-setup: the local Comfy MCP card', () => {
  it('holds the exact pinned lines in the reference and in the claude-code.md section', () => {
    for (const text of [CARD(), claudeSection()]) {
      expect(text).toContain(CLI_LINE);
      expect(text).toContain(MCP_LINE);
      expect(text).toContain(ADD_LINE);
      expect(text).toContain('claude mcp add --scope project comfy-mcp --env COMFY_BIN=<absolute path to comfy> -- comfy-mcp');
      expect(text).not.toContain('-e COMFY_BIN');
    }
  });

  it('is offered only when the sheet says comfyui.status found, and the card itself probes nothing', () => {
    const text = CARD();
    expect(text).toMatch(/only when[^\n]*`comfyui\.status`[^\n]*`found`/i);
    expect(text).toMatch(/`not found`[^\n]*`not determined`[^\n]*not offered/i);
    expect(text).toMatch(/probes? nothing|nothing is probed/i);
  });

  it('never installs ComfyUI: `comfy install` only in a "never" sentence, the workspace is pointed to with `comfy set-default`', () => {
    const text = CARD();
    for (const line of text.split('\n').filter(l => l.includes('comfy install'))) expect(line, line).toMatch(/never/i);
    expect(text).toContain('comfy set-default <path>');
    expect(text).toMatch(/user runs/i);
    expect(text).toContain('comfy launch');
    expect(text).toMatch(/does not (start|launch)/i);
  });

  it('has the lead ask one follow-up question and print the uv lines for the user, never run them', () => {
    const text = CARD();
    expect(text).toMatch(/one follow-up question/i);
    expect(text).toMatch(/prints? the (two )?`?uv tool install/i);
    expect(text).toMatch(/lead never runs (them|these)/i);
    expect(text).toMatch(/after (a|the user's) yes/i);
  });

  it('registers in project scope and never tells anyone to pip install', () => {
    for (const text of [CARD(), claudeSection()]) {
      for (const line of text.split('\n').filter(l => l.includes('claude mcp add'))) expect(line, line).toContain('--scope project');
      expect(text).not.toMatch(/pip install/);
    }
  });

  it('holds no key, token or account, and Comfy Cloud is only a pointer to option B', () => {
    const text = CARD();
    expect(text).not.toMatch(/<your-(api-key|token)>|API_KEY|ACCESS_TOKEN|Bearer/);
    expect(text).toMatch(/no key, token or account/i);
    const cloud = text.split('\n').filter(l => /Comfy Cloud|cloud\.comfy\.org/i.test(l));
    expect(cloud.length).toBeGreaterThan(0);
    for (const line of cloud) expect(line, line).toMatch(/option B/);
    expect(text).not.toMatch(/claude mcp add[^\n]*cloud\.comfy\.org/);
  });

  it('states the licences, the candidate pin and what is unverified', () => {
    const text = CARD();
    expect(text).toContain('AGPL-3.0-or-later');
    expect(text).toContain('GPL-3.0-only');
    expect(text).toMatch(/never vendored|not vendored/i);
    expect(text).toMatch(/candidate[^\n]*2026-11-30/);
    expect(text).toMatch(/read 2026-11-29/);
    expect(text).toMatch(/Unverified[^\n]*no install or run/i);
  });

  it('SKILL.md carries a short entry 9 that points to the reference', () => {
    const skill = SKILL();
    const start = skill.indexOf('### 9. Comfy MCP, local (`comfy-mcp`)');
    expect(start).toBeGreaterThanOrEqual(0);
    const end = skill.indexOf('\n---', start);
    const entry = skill.slice(start, end).trimEnd().split('\n');
    expect(entry.length).toBeLessThanOrEqual(8);
    expect(entry.join('\n')).toContain('references/comfy-local.md');
    expect(entry.join('\n')).toContain('comfyui.status');
  });

  it('has the two rows in registry/tested-pins.json', () => {
    const pins = JSON.parse(fs.readFileSync(path.resolve('registry/tested-pins.json'), 'utf8')) as { entries: Array<Record<string, any>> };
    const cli = pins.entries.find(e => e.name === 'comfy-cli');
    const mcp = pins.entries.find(e => e.name === 'comfy-mcp');
    expect(cli?.kind).toBe('pypi');
    expect(cli?.pin.version).toBe('1.26.0');
    expect(cli?.status).toBe('current');
    expect(cli?.licence.spdx).toBe('GPL-3.0-only');
    expect(mcp?.kind).toBe('pypi');
    expect(mcp?.pin.version).toBe('0.11.0');
    expect(mcp?.status).toBe('candidate');
    expect(mcp?.licence.spdx).toBe('AGPL-3.0-or-later');
    expect(cli?.usedBy.map((u: any) => u.match)).toContain(CLI_LINE);
    expect(mcp?.usedBy.map((u: any) => u.match)).toContain(MCP_LINE);
  });
});
