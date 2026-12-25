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

const CLI_LINE = 'uv tool install "comfy-cli==1.33.0"';
const MCP_LINE = 'uv tool install "comfy-mcp==0.12.0"';
const ADD_LINE = 'claude mcp add --scope project comfy-mcp -- comfy-mcp';
const DENIED = ['partner_generate', 'auth_login', 'download_model', 'download', 'install_node', 'update_comfyui', 'switch_comfyui_version'];
const hostSection = (text: string, host: string): string => {
  const start = text.indexOf(`### ${host}`);
  expect(start, `heading "### ${host}" in comfy-local.md`).toBeGreaterThanOrEqual(0);
  const next = text.slice(start + 4).search(/\n##+ /);
  return next < 0 ? text.slice(start) : text.slice(start, start + 4 + next);
};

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

  it('states the licences, the current pins, the 2026-12-12 pilot and what is unverified', () => {
    const text = CARD();
    expect(text).toContain('AGPL-3.0-or-later');
    expect(text).toContain('GPL-3.0-only');
    expect(text).toMatch(/never vendored|not vendored/i);
    expect(text).not.toMatch(/candidate/i);
    expect(text).toMatch(/read 2026-11-29/);
    expect(text).toMatch(/## Pilot \(2026-12-12\)/);
    expect(text).toMatch(/## Not verified/);
  });

  it('distinguishes the two new read-only tools from the denied download and records both pilots', () => {
    const text = CARD();
    expect(text).toContain('43 tools (0.12.0)');
    expect(text).toMatch(/read-only[^\n]*`check_template`[^\n]*`workflow_models`/i);
    expect(text).toMatch(/`workflow_models`[^\n]*1\.31\.0[^\n]*`download_model`[^\n]*denied/);
    expect(text).toContain('ADR 0090');
    for (const reference of [text, claudeSection()]) {
      expect(reference, 'an older CLI does not name the version it lacks').not.toMatch(/reports that requirement/);
      expect(reference).toMatch(/`workflow_models`[^\n]*No such command/);
      expect(reference).toMatch(/0\.11\.0[^\n]*41 tools/);
      expect(reference).toMatch(/0\.12\.0[^\n]*43 tools[^\n]*3\.2 s[^\n]*1,054,056-byte/);
    }
  });

  it('gives an install section for every host, each denying the same seven tools and switching telemetry off', () => {
    const text = CARD();
    for (const host of ['Claude Code', 'Codex', 'Cline', 'Antigravity']) {
      const sec = hostSection(text, host);
      expect(sec, host).toContain('DO_NOT_TRACK');
      expect(sec, host).toContain('COMFY_NO_TELEMETRY');
      if (host === 'Cline') {
        expect(sec).toMatch(/no per-tool deny/i);
        expect(sec).toContain('"autoApprove": []');
        for (const tool of DENIED) expect(sec, tool).toContain(tool);
        continue;
      }
      for (const tool of DENIED) {
        const name = host === 'Claude Code' ? `mcp__comfy-mcp__${tool}` : tool;
        expect(sec, `${host} ${tool}`).toContain(`"${name}"`);
      }
    }
    expect(hostSection(text, 'Claude Code')).toMatch(/"permissions"[\s\S]*"deny"/);
    expect(hostSection(text, 'Codex')).toContain('[mcp_servers.comfy-mcp]');
    expect(hostSection(text, 'Codex')).toContain('disabled_tools = [');
    expect(hostSection(text, 'Codex')).toContain('codex mcp add comfy-mcp --env DO_NOT_TRACK=1 --env COMFY_NO_TELEMETRY=1 -- comfy-mcp');
    expect(hostSection(text, 'Antigravity')).toContain('"disabledTools": [');
    expect(hostSection(text, 'Antigravity')).toContain('.agents/mcp_config.json');
  });

  it('names why each of the seven tools is denied', () => {
    const text = CARD();
    const start = text.indexOf('## The seven denied tools');
    expect(start).toBeGreaterThanOrEqual(0);
    const sec = text.slice(start, text.indexOf('\n## ', start + 5));
    for (const tool of DENIED) expect(sec, tool).toMatch(new RegExp('`' + tool + '`'));
    expect(sec).toMatch(/hash/i);
  });

  it('is also offered once the user picks a ComfyUI route in creative-tech-triage, and triage points to it', () => {
    expect(CARD()).toMatch(/picks? a ComfyUI route/i);
    const asking = fs.readFileSync(path.resolve('registry/skills/creative-tech-triage/references/asking.md'), 'utf8');
    expect(asking).toMatch(/mcp-setup[^\n]*comfy-local\.md|comfy-local\.md[^\n]*mcp-setup/);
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
    const pins: { entries: Array<{
      name: string; kind: string; status: string; pin: { version: string; publishedAt: string };
      policy: unknown; licence: { spdx: string }; usedBy: { match: string }[];
      checked: { evidence: string[] }; nextReview: string;
    }> } = JSON.parse(fs.readFileSync(path.resolve('registry/tested-pins.json'), 'utf8'));
    const cli = pins.entries.find(e => e.name === 'comfy-cli');
    const mcp = pins.entries.find(e => e.name === 'comfy-mcp');
    expect(cli?.kind).toBe('pypi');
    expect(cli?.pin.version).toBe('1.33.0');
    expect(cli?.policy).toEqual({
      cadence: 'weekly', minAgeDays: 14,
      ageLifted: { version: '1.33.0', by: 'maintainer', on: '2026-12-24', adr: 'docs/adr/0122-minimum-age-lifted-for-named-versions.md' },
    });
    expect(cli?.status).toBe('current');
    expect(cli?.licence.spdx).toBe('GPL-3.0-only');
    expect(mcp?.kind).toBe('pypi');
    expect(mcp?.pin).toEqual({ version: '0.12.0', publishedAt: '2026-12-12' });
    expect(mcp?.policy).toEqual({
      cadence: 'weekly', track: 'latest',
      decided: { by: 'maintainer', on: '2026-12-12', adr: 'docs/adr/0090-comfy-mcp-follows-latest.md' },
    });
    expect(mcp?.nextReview).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mcp?.status).toBe('current');
    expect(mcp?.checked.evidence.join(' ')).toMatch(/2026-12-12/);
    expect(mcp?.licence.spdx).toBe('AGPL-3.0-or-later');
    expect(cli?.usedBy.map(u => u.match)).toContain(CLI_LINE);
    expect(mcp?.usedBy.map(u => u.match)).toEqual([MCP_LINE, MCP_LINE]);
  });
});
