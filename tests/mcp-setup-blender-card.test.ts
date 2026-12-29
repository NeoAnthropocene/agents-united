import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Plan 053 3D-4 (D34, ADR 0089 decisions 5 and 7): an opt-in card in `mcp-setup` for the official Blender Lab MCP, kept apart from the
 * 3D designer. The body is `references/blender-lab.md`. The second block proves the 3D designer's contract and Bundle did not change.
 */

const SKILL_DIR = path.resolve('registry/skills/mcp-setup');
const readAt = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const read = (rel: string): string => readAt(path.join(SKILL_DIR, rel));
const SKILL = (): string => read('SKILL.md');
const CARD = (): string => read('references/blender-lab.md');
const CLAUDE = (): string => read('references/claude-code.md');
const claudeSection = (): string => {
  const text = CLAUDE();
  const start = text.indexOf('## The Blender Lab MCP');
  expect(start, 'heading "## The Blender Lab MCP" in claude-code.md').toBeGreaterThanOrEqual(0);
  const next = text.indexOf('\n## ', start + 5);
  return text.slice(start, next < 0 ? undefined : next);
};

const PIN_TEXT = 'release `v1.0.3` from https://projects.blender.org/lab/blender_mcp/releases';
const WARNING = 'will execute LLM generated code in Blender without any guards';

describe('mcp-setup: the Blender Lab MCP card', () => {
  it('is opt-in only, never suggested by default, never by the 3D designer, never auto-approved', () => {
    const text = CARD();
    expect(text).toMatch(/opt-in/i);
    expect(text).toMatch(/only when the user asks to connect Blender/i);
    expect(text).toMatch(/never suggested by default/i);
    expect(text).toMatch(/never by the 3D designer/i);
    expect(text).toMatch(/never auto-approved/i);
    expect(text).toMatch(/ADR 0089 decision 7/);
    expect(text).toMatch(/not part of `agency-3d-production`/);
  });

  it("quotes Blender's warning as recorded and says it first, with the VM advice", () => {
    const text = CARD();
    expect(text).toContain(WARNING);
    expect(text).toMatch(/virtual machine/i);
    expect(text).toMatch(/without sensitive data/i);
    expect(text).toMatch(/lead says this before any step/i);
    expect(text).toMatch(/recorded 2026-11-03 \/ 2026-11-29, not re-read/);
    expect(text).toMatch(/Blender 5\.1 or newer/);
  });

  // The check of 2026-12-29: the pin stays, and the card says what was found.
  it('confirms the minimum version from the manifest, names the missing sandbox and the two groups of known problems', () => {
    const text = CARD();
    expect(text).toMatch(/manifest[^\n]*5\.1\.0[^\n]*2026-12-29/);
    expect(text).toMatch(/this isn't really a sandbox/);
    const known = text.split('\n').find(line => /Known problems/.test(line)) ?? '';
    expect(known).toMatch(/open issues report failed installs of the Claude Desktop extension on Windows and macOS/);
    expect(known).toMatch(/`\*_for_cli` tools that hang on Windows/);
    expect(known).toContain('Tell a Windows or macOS user before the yes.');
    expect(text).toMatch(/same at the pinned `v1\.0\.3` except for version numbers[^\n]*2026-12-29/);
  });

  it('names both routes and leaves download and install to the user', () => {
    for (const text of [CARD(), claudeSection()]) {
      expect(text).toContain(PIN_TEXT);
      expect(text).toContain('.mcpb');
      expect(text).toContain('blender-mcp');
    }
    const text = CARD();
    expect(text).toMatch(/Claude Desktop[^\n]*"Blender" connector/);
    expect(text).toMatch(/downloaded and installed by the user, never by the lead/i);
    expect(text).toMatch(/add-on[^\n]*installed and enabled by the user inside Blender/i);
    expect(text).toMatch(/exact command line/i);
    expect(text).toMatch(/no command is guessed/i);
    for (const line of text.split('\n').filter(l => l.includes('claude mcp add'))) expect(line, line).toContain('--scope project');
  });

  it('offers no card for either community Blender server, declines the first with its reasons and says when to look at the second again', () => {
    const text = CARD();
    const start = text.indexOf('## The community Blender servers are not offered');
    expect(start).toBeGreaterThan(-1);
    const section = text.slice(start, text.indexOf('\n## ', start + 5));
    const item = (name: string): string => section.split('\n').find(line => line.startsWith(`- \`${name}\``)) ?? '';
    const first = item('ahujasid/mcp-for-blender');
    expect(first).toMatch(/not offered/i);
    expect(first).toMatch(/declined/i);
    for (const reason of ['GPL-3.0', 'arbitrary Python', 'telemetry', 'its one-line installer is `curl | sh`', 'BLENDER_MCP_SAFE_MODE', 'DISABLE_TELEMETRY=true']) expect(first, reason).toContain(reason);
    const second = item('EL4CTEO/rust-blender-mcp');
    expect(second).toMatch(/not offered yet/i);
    for (const part of ['`cargo install`', 'Apache-2.0', '2026-12-23', 'no npm provenance', 'GHSA-m665-v7pm-7grj', 'guarded', 'is not a sandbox against a determined attacker']) expect(second, part).toContain(part);
    expect(second).toMatch(/Look again at the end of January 2027/);
    expect(section).toMatch(/2026-12-29/);
    expect(section).toMatch(/neither was installed or run/i);
  });

  it('holds no credential, vendors nothing and states what is unverified', () => {
    const text = CARD();
    expect(text).not.toMatch(/<your-(api-key|token)>|API_KEY|ACCESS_TOKEN|Bearer/);
    expect(text).toMatch(/no key, token or account/i);
    expect(text).toContain('GPL-3.0');
    expect(text).toMatch(/not vendored|never vendored/i);
    expect(text).toMatch(/read 2026-12-29/);
    expect(text).toMatch(/Unverified[^\n]*no install or run/i);
    expect(text).toMatch(/lead never (installs|runs)/i);
  });

  it('SKILL.md carries a short card after the Comfy card that points to the reference', () => {
    const skill = SKILL();
    const nine = skill.indexOf('### ComfyUI: local');
    const start = skill.indexOf('### Blender Lab MCP (official, opt-in)');
    expect(nine).toBeGreaterThanOrEqual(0);
    expect(start).toBeGreaterThan(nine);
    const end = skill.indexOf('\n## ', start);
    const entry = skill.slice(start, end).trimEnd().split('\n');
    expect(entry.length).toBeLessThanOrEqual(6);
    expect(entry.join('\n')).toContain('references/blender-lab.md');
  });

  it('has the blender-lab-mcp row in registry/tested-pins.json', () => {
    const pins = JSON.parse(fs.readFileSync(path.resolve('registry/tested-pins.json'), 'utf8')) as { entries: Array<Record<string, any>> };
    const row = pins.entries.find(e => e.id === 'blender-lab-mcp');
    expect(row?.kind).toBe('github-release');
    expect(row?.name).toBe('lab/blender_mcp');
    expect(row?.source).toBe('https://projects.blender.org/lab/blender_mcp');
    expect(row?.pin).toEqual({ tag: 'v1.0.3', commit: '2cea8d566dde07fbac28a61d698909d69724e853', publishedAt: '2026-09-11' });
    expect(row?.licence.spdx).toBe('GPL-3.0');
    expect(row?.status).toBe('current');
    expect(row?.usedBy.map((u: any) => u.match)).toContain(PIN_TEXT);
    // The dates move with every review: hold only how it was checked, and that the next look comes after it.
    expect(row?.checked.method).toBe('upstream-evidence');
    expect(Date.parse(row?.nextReview)).toBeGreaterThan(Date.parse(row?.checked.on));
  });
});

describe('the 3D designer is unchanged by the Blender card (ADR 0089 decision 7)', () => {
  const SKILLS = ['3d-design-direction', 'threejs-scene-production', '3d-asset-review', 'workflow-agency-3d-production', 'audiovisual-review', 'handoff'];
  const FILES = [
    'registry/core/subagent-3d-designer.core.md',
    'registry/core/subagent-3d-designer.contract.json',
    'registry/hosts/claude/agents/agency-3d-designer.md',
  ];

  it('keeps the contract exactly', () => {
    const contract = JSON.parse(fs.readFileSync(path.resolve('registry/core/subagent-3d-designer.contract.json'), 'utf8'));
    expect(contract).toEqual({ definition: 'subagent-3d-designer', workflows: [], skills: SKILLS, hooks: [] });
  });

  it('keeps the agency-3d-production Bundle without mcp-setup', () => {
    const bundles = JSON.parse(fs.readFileSync(path.resolve('registry/bundles.json'), 'utf8'));
    const bundle = (bundles.bundles ?? bundles)['agency-3d-production'];
    expect(bundle.agents).toEqual(['subagent-3d-designer.md']);
    // Plan 053 CAT-2 adds external-skill-catalog, and Plan 053 3D-1 adds the two shared Skills
    // system-specs and creative-tech-triage; Plan 053 Team 3D adds product-label-wrap, so Arda can print a
    // client's label on a product in a clip; none of them is Blender wiring.
    expect(bundle.skills).toEqual([
      ...SKILLS,
      'host-agent-router',
      'git-guardrails',
      'external-skill-catalog',
      'system-specs',
      'creative-tech-triage',
      'product-label-wrap',
      // ADR 0115: the 3D designer publishes 3D Builds pages.
      'design-artifact-publishing',
    ]);
    expect(bundle.skills).not.toContain('mcp-setup');
    expect(bundle.skills.filter((skill: string) => /blender/i.test(skill))).toEqual([]);
  });

  it('keeps Blender deferred and never mentions the Blender MCP in the designer files', () => {
    expect(readAt(path.resolve(FILES[0]))).toMatch(/Blender[^\n]*deferred/i);
    for (const file of FILES) {
      expect(readAt(path.resolve(file)), file).not.toMatch(/blender_mcp|blender-mcp|mcp__blender|Blender Lab/i);
    }
  });

  it('grants the 3D designer agent no Blender tool', () => {
    const agent = readAt(path.resolve('registry/hosts/claude/agents/agency-3d-designer.md'));
    const tools = agent.match(/^tools:.*$/m)?.[0] ?? '';
    expect(tools).not.toBe('');
    expect(tools).not.toMatch(/mcp__blender/i);
  });
});
