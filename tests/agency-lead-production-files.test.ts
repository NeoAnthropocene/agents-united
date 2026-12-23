import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Cut 3 (ADR 0113): the detail of film work and of installs left the digital agency lead for two files. The gates and the consent rules did not. */
const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const lead = read('registry/hosts/claude/agents/orchestrator-digital-agency.md');
const FILM = 'workflow-agency-motion-production/references/lead-production.md';
const PREFLIGHT = 'mcp-setup/references/lead-preflight.md';

describe('the lead opens the two files', () => {
  it('reads the film file before it proposes a treatment, with the path of both installs', () => {
    expect(lead).toContain('**When a job has film, motion or sound, read `lead-production.md` before you propose a treatment or ask about a renderer**');
    expect(lead).toContain(`\`.claude/skills/${FILM}\` in the project folder, or \`~/.claude/skills/${FILM}\` in a user install`);
  });

  it('reads the preflight file before it proposes a package or a route', () => {
    expect(lead).toMatch(/its `lead-preflight\.md` \(`\.claude\/skills\/mcp-setup\/references\/lead-preflight\.md` in the project folder, or `~\/\.claude\/skills\/mcp-setup\/references\/lead-preflight\.md` in a user install\) before you propose a package/);
    expect(lead).toContain('Before you ask, read `lead-preflight.md` too');
  });

  it.each([[FILM, 'lead-production.md'], [PREFLIGHT, 'lead-preflight.md']])('%s is named by its Skill', (file, name) => {
    expect(read(`registry/skills/${file.split('/')[0]}/SKILL.md`)).toContain(`(references/${name})`);
    expect(read(`registry/skills/${file}`).length).toBeGreaterThan(3000);
  });
});

describe('what stays in the lead in full words', () => {
  it.each([
    ['paid footage', 'Obtain a separate **external-footage opt-in** for generated footage, plus selected provider/model, rights/upload consent, expected cost, retry/revision limits and a USD spend ceiling with per-job acknowledgement.'],
    ['paid footage', 'No paid generation follows from saved preferences alone.'],
    ['timing gate', 'obtain explicit scoped timing approval for the relevant timeline or beat map before dependent production'],
    ['motion gate', '`media/specs/visual-handoff.md` (with 1–2 viewed local reference frames / `referenceFrames`) before Motion starts'],
    ['motion gate', '`check-prompt-spec.mjs --require-craft-gate --timeline media/timeline.json` exit 0 result'],
    ['render gate', 'Before the full render, require the proof-frame review and side-by-side `proofComparison` board'],
    ['install', 'After a manual install, stop: spawn nobody, create no deliverable'],
    ['install', "a machine-wide install or a PATH edit needs the user's explicit consent"],
    ['install', 'Install only what the plan needs and only after a yes.'],
    ['key', 'Never ask for a key in the chat, and never write one in a file or in a command you run.'],
    ['key', 'never `--scope project`, because a key would land in a `.mcp.json` that the team shares'],
  ])('%s: %s', (_what, rule) => expect(lead).toContain(rule));
});
