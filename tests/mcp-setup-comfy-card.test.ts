import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Plan 053 IMG-5 (D20, D25, D28): the official local Comfy MCP (`comfy-mcp`) in `mcp-setup`, offered unasked only when the System Specs sheet says ComfyUI
 * was found. ADR 0138 (2026-12-29): one `uvx` line starts it with `comfy-cli` (nothing installed user-wide), an eighth tool is denied, and Comfy Cloud has
 * its own page. The bodies are `references/comfy-local.md` and `references/comfy-cloud.md`.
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

const LAUNCH = 'uvx --from comfy-mcp==0.14.0 --with comfy-cli==1.33.0 comfy-mcp';
const CHECK = 'uvx --from comfy-mcp==0.14.0 --with comfy-cli==1.33.0 comfy --version';
const ADD_LINE = `claude mcp add --scope project comfy-mcp --env DO_NOT_TRACK=1 --env COMFY_NO_TELEMETRY=1 -- ${LAUNCH}`;
const DENIED = ['partner_generate', 'auth_login', 'download_model', 'download', 'install_node', 'install_comfyui', 'update_comfyui', 'switch_comfyui_version'];
const CLOUD = (): string => read('references/comfy-cloud.md');
const ADDRESS = 'https://cloud.comfy.org/mcp';
const CONNECTOR_LINK = 'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Comfy&connectorUrl=https%3A%2F%2Fcloud.comfy.org%2Fmcp';
const hostSection = (text: string, host: string): string => {
  const start = text.indexOf(`### ${host}`);
  expect(start, `heading "### ${host}" in comfy-local.md`).toBeGreaterThanOrEqual(0);
  const next = text.slice(start + 4).search(/\n##+ /);
  return next < 0 ? text.slice(start) : text.slice(start, start + 4 + next);
};

describe('mcp-setup: the local Comfy MCP card', () => {
  it('holds the one pinned line in the reference and in the claude-code.md section, and installs nothing user-wide', () => {
    for (const text of [CARD(), claudeSection()]) {
      expect(text).toContain(CHECK);
      expect(text).toContain(ADD_LINE);
      expect(text).not.toContain('uv tool install "');
      expect(text).not.toMatch(/--env COMFY_BIN|-e COMFY_BIN/);
    }
  });

  it('is offered unasked only when the sheet says comfyui.status found, on request by name, and the card itself probes nothing', () => {
    const text = CARD();
    expect(text).toMatch(/unasked[^\n]*only when[^\n]*`comfyui\.status`[^\n]*`found`/i);
    expect(text).toMatch(/`not found`[^\n]*`not determined`[^\n]*not offered unasked/i);
    expect(text).toMatch(/asks for ComfyUI by name/i);
    expect(text).toMatch(/needs a ComfyUI[^\n]*(cloud|comfy-cloud\.md)/i);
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

  it('has one yes name both packages, their versions and source before the lead runs anything, and says this replaces D20', () => {
    const text = CARD();
    expect(text).toMatch(/one yes[^\n]*both packages[^\n]*versions[^\n]*source/i);
    expect(text).toMatch(/after (a|that|the user's) yes/i);
    expect(text).toMatch(/replaces D20[^\n]*nothing is installed user-wide/i);
    expect(text).toContain('PyPI');
  });

  it('registers in project scope and never tells anyone to pip install', () => {
    for (const text of [CARD(), claudeSection()]) {
      for (const line of text.split('\n').filter(l => l.includes('claude mcp add'))) expect(line, line).toContain('--scope project');
      expect(text).not.toMatch(/pip install/);
    }
  });

  it('holds no key, token or account, and points to the cloud page for Comfy Cloud', () => {
    const text = CARD();
    expect(text).not.toMatch(/<your-(api-key|token)>|API_KEY|ACCESS_TOKEN|Bearer/);
    expect(text).toMatch(/no key, token or account/i);
    expect(text).toContain('(comfy-cloud.md');
    expect(text).not.toContain(ADDRESS);
  });

  it('says in one line why the comfy-local plugin is not the route', () => {
    for (const text of [CARD(), claudeSection()]) {
      expect(text).toMatch(/`comfy-local`[^\n]*`comfy-mcp>=0\.11,<0\.12`[^\n]*`comfy` must be on PATH[^\n]*(telemetry)[^\n]*(denies|denied)/i);
    }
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
    expect(text).toMatch(/2026-12-29[^\n]*44 tools/);
    expect(text).toMatch(/ComfyUI 0\.49\.0[^\n]*`run_workflow` made a 768 x 768 picture/);
  });

  it('distinguishes the two new read-only tools from the denied download and records both pilots', () => {
    const text = CARD();
    expect(text).toContain('44 tools (0.14.0)');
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

  it('gives an install section for every host, each denying or refusing the same eight tools and switching telemetry off', () => {
    const text = CARD();
    for (const host of ['Claude Code', 'Codex', 'Cline', 'Antigravity', 'Cursor', 'Claude Desktop Chat']) {
      const sec = hostSection(text, host);
      expect(sec, host).toContain('DO_NOT_TRACK');
      expect(sec, host).toContain('COMFY_NO_TELEMETRY');
      expect(sec, host).toContain('comfy-mcp==0.14.0');
      expect(sec, host).toContain('comfy-cli==1.33.0');
      if (host === 'Cline' || host === 'Cursor' || host === 'Claude Desktop Chat') {
        expect(sec, host).toMatch(/no per-tool deny/i);
        if (host === 'Cline') expect(sec).toContain('"autoApprove": []');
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
    expect(hostSection(text, 'Codex')).toContain(`codex mcp add comfy-mcp --env DO_NOT_TRACK=1 --env COMFY_NO_TELEMETRY=1 -- ${LAUNCH}`);
    expect(hostSection(text, 'Antigravity')).toContain('"disabledTools": [');
    expect(hostSection(text, 'Antigravity')).toContain('.agents/mcp_config.json');
  });

  it('names why each of the eight tools is denied', () => {
    const text = CARD();
    const start = text.indexOf('## The eight denied tools');
    expect(start).toBeGreaterThanOrEqual(0);
    const sec = text.slice(start, text.indexOf('\n## ', start + 5));
    for (const tool of DENIED) expect(sec, tool).toMatch(new RegExp('`' + tool + '`'));
    expect(sec).toMatch(/hash/i);
    expect(sec).toMatch(/`install_comfyui`[^\n]*never installs ComfyUI/i);
  });

  it('is also offered once the user picks a ComfyUI route in creative-tech-triage, and triage points to it', () => {
    expect(CARD()).toMatch(/picks? a ComfyUI route/i);
    const asking = fs.readFileSync(path.resolve('registry/skills/creative-tech-triage/references/asking.md'), 'utf8');
    expect(asking).toMatch(/mcp-setup[^\n]*comfy-local\.md|comfy-local\.md[^\n]*mcp-setup/);
  });

  it('SKILL.md carries one short ComfyUI card that offers both and links both pages', () => {
    const skill = SKILL();
    const start = skill.indexOf('### ComfyUI: local (`comfy-mcp`) or Comfy Cloud');
    expect(start).toBeGreaterThanOrEqual(0);
    const end = skill.indexOf('\n### ', start + 5);
    const entry = skill.slice(start, end).trimEnd().split('\n');
    expect(entry.length).toBeLessThanOrEqual(8);
    expect(entry.join('\n')).toContain('(references/comfy-local.md)');
    expect(entry.join('\n')).toContain('(references/comfy-cloud.md)');
    expect(entry.join('\n')).toContain('comfyui.status');
    expect(skill.length).toBeLessThanOrEqual(6000);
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
    expect(mcp?.pin).toEqual({ version: '0.14.0', publishedAt: '2026-12-23' });
    expect(mcp?.policy).toEqual({
      cadence: 'weekly', track: 'latest',
      decided: { by: 'maintainer', on: '2026-12-12', adr: 'docs/adr/0090-comfy-mcp-follows-latest.md' },
    });
    expect(mcp?.nextReview).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mcp?.status).toBe('current');
    expect(mcp?.checked.evidence.join(' ')).toMatch(/Generation 2026-12-29[^|]*ComfyUI 0\.49\.0[^|]*made a 768 x 768 picture/);
    expect(mcp?.licence.spdx).toBe('AGPL-3.0-or-later');
    expect(cli?.usedBy.map(u => u.match)).toEqual(['comfy-cli==1.33.0', 'comfy-cli==1.33.0']);
    expect(mcp?.usedBy.map(u => u.match)).toEqual(['comfy-mcp==0.14.0', 'comfy-mcp==0.14.0']);
  });
});

describe('mcp-setup: the Comfy Cloud page', () => {
  it('gives the exact connector link first, which only the user opens, then the hosted address and the plugin', () => {
    const text = CLOUD();
    expect(text).toContain(CONNECTOR_LINK);
    expect(text).toMatch(/only the user[^\n]*(open|confirm)/i);
    const add = `claude mcp add --scope project --transport http comfy-cloud ${ADDRESS}`;
    expect(text).toContain(add);
    const plugin = 'claude plugin install comfy-cloud@comfy-skills --scope project';
    expect(text).toContain('claude plugin marketplace add Comfy-Org/comfy-skills --scope project');
    expect(text.indexOf(CONNECTOR_LINK)).toBeLessThan(text.indexOf(add));
    expect(text.indexOf(add)).toBeLessThan(text.indexOf(plugin));
    expect(text).toMatch(/1,370 tokens/);
    expect(text).toMatch(/`clone-voice`[^\n]*written consent/i);
    expect(text).toContain('"serverUrl"');
    for (const host of [/Codex/, /Cursor/, /Antigravity/, /Cline/, /OpenCode/]) expect(text).toMatch(host);
  });

  it('says what it needs, asks before anything that spends or publishes, and puts no key in a command or file', () => {
    const text = CLOUD();
    expect(text).toMatch(/subscription[^\n]*any tier/i);
    expect(text).toMatch(/credits alone are not enough/i);
    expect(text).toMatch(/before every run that spends/i);
    expect(text).toContain('`share_workflow`');
    expect(text).toContain('`estimate_credits`');
    expect(text).toContain('`search_templates`');
    expect(text).toMatch(/never a generation/i);
    expect(text).toMatch(/unchanged/i);
    expect(text).not.toMatch(/comfyui-[A-Za-z0-9]/);
    for (const line of text.split('\n').filter(l => /\bmcp add\b/.test(l))) expect(line, line).not.toMatch(/X-API-Key|Authorization|-H /);
    expect(text).toMatch(/never in (the )?chat or (in )?a shared file/i);
  });

  it('has the local-or-cloud choice in one place, linked from the local page, and every link resolves', () => {
    expect(CLOUD()).toContain('## Local or cloud');
    expect(CARD()).toContain('(comfy-cloud.md#local-or-cloud)');
    expect(CARD()).not.toContain('## Local or cloud');
    for (const rel of ['references/comfy-cloud.md', 'references/comfy-local.md']) {
      for (const [, target] of read(rel).matchAll(/\]\((?!https?:)([^)#]+)(#[^)]*)?\)/g)) expect(fs.existsSync(path.join(SKILL_DIR, 'references', target!)), target).toBe(true);
    }
    for (const page of ['claude-code.md', 'media-providers.md', 'codex.md', 'antigravity.md', 'cursor.md', 'cline.md', 'other-hosts.md']) {
      expect(read(`references/${page}`), page).toContain('(comfy-cloud.md)');
    }
  });

  it('leaves no text that still says seven denied tools or starts comfy-mcp 0.12.0 outside history', () => {
    for (const rel of ['SKILL.md', 'references/comfy-local.md', 'references/comfy-cloud.md', 'references/claude-code.md']) {
      const now = read(rel).replace(/## Pilot \(2026-12-12\)[\s\S]*?(?=\n## )/, '');
      expect(now, rel).not.toMatch(/seven (denied|`permissions)/i);
      expect(read(rel), rel).not.toContain('comfy-mcp==0.12.0');
    }
    expect(fs.readFileSync(path.resolve('registry/hosts/claude/workflows/workflow-follow-pins.js'), 'utf8')).toContain('keep the eight denied tools blocked');
  });
});
