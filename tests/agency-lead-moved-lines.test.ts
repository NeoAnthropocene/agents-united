import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Craft rules that left the digital agency lead for the Skills that own them (cut 1). The lead must open the file before it writes a brief. */
const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const lead = read('registry/hosts/claude/agents/orchestrator-digital-agency.md');
const LINES = 'registry/skills/creative-direction/references/brief-lines.md';
const JOBS = [
  ['A picture that exists and must change', 'Picture change', 'generative-media-prompting', '`agency-creative-designer`'],
  ['Music that people will notice', 'Music', 'audio-generation', '`agency-sound-designer`'],
  ['A short animated story', 'Story animation', 'story-animation', 'the creatives who make its pictures and its film'],
  ["A job for the user's ComfyUI", 'ComfyUI job', 'creative-tech-triage', 'the creative whose craft it is'],
  ['A film with a cut', 'Film with a cut', 'workflow-creative-production', 'the creative who makes its pictures and its clips'],
  ['A label on a product in a clip', 'Label', 'product-label-wrap', 'the motion designer'],
] as const;
const trigger = (title: string): string => lead.split('\n').find(line => line.startsWith(`- **${title}**`)) ?? '';

describe('the word-for-word lines for the briefs', () => {
  it.each(JOBS)('%s: the file holds its line, and the lead names the trigger, the owner and the file to read first', (title, label, skill, owner) => {
    const section = read(LINES).split(/^## /m).find(part => part.startsWith(`${title}\n`)) ?? '';
    expect(section).toMatch(new RegExp(`\`\`\`text\\n${label}: First step, before you [^\\n]*run the Skill \`${skill}\``));
    const line = trigger(title);
    expect(line).toContain(owner);
    expect(line).toMatch(/[Ff]irst read `brief-lines\.md`/);
    expect(lead).not.toContain(`\n${label}: First step`);
  });

  it('sends a film with a cut to the page on consistency, in both leads and where a maker of clips reads', () => {
    const line = /^Film with a cut: (First step,.*)$/m.exec(read(LINES))![1]!;
    expect(line).toContain('references/film-consistency.md');
    expect(fs.existsSync(path.resolve('registry/skills/workflow-creative-production/references/film-consistency.md'))).toBe(true);
    expect(line).toMatch(/Make the pictures first/);
    expect(read('registry/agents/orchestrator-digital-agency.md')).toContain(`> Film with a cut: ${line}`);
    expect(lead).toContain('\nFilm with a cut: <only for each creative who makes its pictures or its clips');
    const shots = read('registry/skills/generative-media-prompting/references/local-scenarios.md').split('\n').find(row => row.startsWith('**A film of several shots.**'))!;
    expect(shots).toContain('`references/film-consistency.md` of the Skill `workflow-creative-production`');
  });

  it('says where the file lies in a project install and in a user install, and that a skipped Skill is no reason not to read it', () => {
    expect(lead).toContain('`.claude/skills/creative-direction/references/brief-lines.md` in the project folder');
    expect(lead).toContain('`~/.claude/skills/creative-direction/references/brief-lines.md`');
    expect(lead).toMatch(/before you write the first brief, the consultation included, also when the step of `creative-direction` is skipped/);
    expect(lead).toContain('A brief that lacks its line is not sent');
    expect(trigger('A picture that exists and must change')).toContain('its step below is skipped for such a job');
  });

  it('keeps the two rules that protect the user from the label job in the lead', () => {
    const line = trigger('A label on a product in a clip');
    expect(line).toContain('Never give one label job to both');
    expect(line).toContain("Show the user the film before you call it done: the user's eye is the verdict, the figures are a help.");
    expect(line).toContain('`product-label-wrap/references/lead.md`');
  });
});

describe('photographs', () => {
  const start = lead.indexOf('**Photographs.**');
  const text = lead.slice(start, lead.indexOf('\n\n', start));

  it('opens the file before the question', () => {
    expect(text).toMatch(/Before you ask[^.]*read `image-generation\/references\/lead-offer\.md`/);
  });

  it('keeps cost, consent and key in full words', () => {
    for (const rule of ['Never ask without the figures, and never in prose.', 'a go-ahead that names how many images, which provider and at which size, with the ceiling they accept', 'for the user to run (never run it yourself)', 'Do not run `claude mcp get`, read credential-bearing MCP configuration, or dump environment variables', 'You never call it yourself']) expect(text, rule).toContain(rule);
  });
});
