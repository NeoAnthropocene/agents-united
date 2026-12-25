// Plan 057: the Workflow that lets the creatives work as one crew is in every Bundle with a creative, the leads are told to
// open it before they consult anybody, and the brief of each creative carries one line, the same everywhere.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const SKILL = 'workflow-creative-production';
const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const bundles = (JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { agents?: string[]; skills?: string[] }> }).bundles;
const LEADS = ['registry/hosts/claude/agents/orchestrator-digital-agency.md', 'registry/agents/orchestrator-digital-agency.md', 'registry/hosts/claude/agents/orchestrator-marketing.md', 'registry/agents/orchestrator-marketing.md'];
const ROLES = ['registry/hosts/claude/agents/agency-motion-designer.md', 'registry/agents/subagent-motion-designer.md', 'registry/hosts/claude/agents/agency-sound-designer.md', 'registry/agents/subagent-sound-designer.md', 'registry/hosts/claude/agents/agency-creative-designer.md', 'registry/agents/subagent-marketing-creative-designer.md'];
const LINE = 'First step, before you plan or make anything: run the Skill `workflow-creative-production`, read `media/crew.json` and print your orders with its `crew.mjs orders --for <your craft>`.';

describe('the crew Workflow reaches the teams', () => {
  it('is in every Bundle that has a picture, motion or sound creative', () => {
    for (const [name, bundle] of Object.entries(bundles)) {
      const creative = (bundle.agents ?? []).some(agent => /marketing-creative-designer|motion-designer|sound-designer/.test(agent));
      if (creative) expect(bundle.skills, name).toContain(SKILL);
    }
  });

  it('is opened by each lead before anybody is consulted, and not for one picture alone', () => {
    for (const file of LEADS) {
      const text = read(file), at = text.indexOf('**A piece made by two or more creative crafts**');
      expect(at, file).toBeGreaterThan(0);
      const rule = text.slice(at, at + 900);
      expect(rule, file).toContain('First step, before you consult anybody');
      expect(rule, file).toContain(`\`${SKILL}\``);
      expect(rule, file).toContain('One picture, one clip or one sound alone does not need it');
    }
  });

  it('gives every creative the same line', () => {
    for (const file of LEADS) expect(read(file), file).toContain(LINE);
    for (const file of ROLES) expect(read(file), file).toContain('`media/crew.json`');
  });

  it('is linked from the page where the creatives ask each other, and the film Workflow does not ask again', () => {
    expect(read('registry/skills/audiovisual-review/references/creative-peers.md')).toContain(`\`${SKILL}\``);
    expect(read('registry/skills/workflow-agency-motion-production/SKILL.md')).toContain('Do not ask its questions again');
  });
});

describe('the worked example', () => {
  it('passes the check that it explains', async () => {
    const { checkSheet } = await import(/* @vite-ignore */ pathToFileURL(path.resolve(`registry/skills/${SKILL}/scripts/crew.mjs`)).href) as { checkSheet(sheet: unknown): Array<{ level: string }> };
    const sheet = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(read(`registry/skills/${SKILL}/examples/worked-example.md`))![1]!) as unknown;
    expect(checkSheet(sheet).filter(item => item.level === 'problem')).toEqual([]);
  });
});

describe('the page', () => {
  const page = read(`registry/skills/${SKILL}/SKILL.md`);
  it('names only commands and crafts that the script has', () => {
    const script = read(`registry/skills/${SKILL}/scripts/crew.mjs`);
    for (const command of ['new', 'lanes', 'check', 'orders', 'deliver']) { expect(page).toContain(`crew.mjs" ${command}`); expect(script).toContain(`command === '${command}'`); }
    for (const craft of ['picture', 'video', 'music', 'effects', 'voice', '3d']) expect(page).toContain(`\`${craft}\``);
  });
  it('keeps code out of the rule of the one runtime, and asks the user only once', () => {
    expect(page).toContain('**Code is not a second runtime**');
    expect(page).toContain('**The user is asked once**');
  });
});

// ADR 0125: one rule has one wording in every place that a lead reads.
describe('voice first, and what the team cannot make', () => {
  const EARLY = "**What nobody in this team can make is said before production, not at the end.** The user chooses: a film without it, their own file, or another Bundle that has the role. Write the choice into `told` of that order.";
  const VOICE = "**The voice comes first.** In a film with a voice, the user hears one or two short takes before the picture is timed, or says that this can be skipped. Write the answer into `chosen` of the voice order. Nobody says that they listened who did not.";
  it.each([`registry/skills/${SKILL}/SKILL.md`, 'registry/agents/orchestrator-digital-agency.md', 'registry/hosts/claude/agents/orchestrator-digital-agency.md', 'registry/agents/orchestrator-marketing.md', 'registry/hosts/claude/agents/orchestrator-marketing.md'])('stand word for word in %s', file => {
    expect(read(file)).toContain(EARLY);
    expect(read(file)).toContain(VOICE);
  });
  it.each([['sound', 'Hand each file over with `crew.mjs deliver`, the voice with the measured time of every line'], ['motion', 'After joining, run `film-sync.mjs` of the Skill `audiovisual-review`.']])('the %s designer has its part in the base file and in the Claude file', (role, line) => {
    expect(read(`registry/agents/subagent-${role}-designer.md`)).toContain(line);
    expect(read(`registry/hosts/claude/agents/agency-${role}-designer.md`)).toContain(line);
  });
});
