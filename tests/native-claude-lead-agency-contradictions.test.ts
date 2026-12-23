import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { nativeText } from './helpers/native-roles.js';

/** Pairs of rules in the digital-agency lead that could not both be followed (leader audit of 2026-12-22, A1 to A9). Each case holds both sides. */
const lead = nativeText('orchestrator-digital-agency');
const lineWith = (part: string): string => {
  const found = lead.split('\n').filter(line => line.includes(part));
  expect(found, part).toHaveLength(1);
  return found[0]!;
};

describe('orchestrator-digital-agency: rules that contradicted each other', () => {
  it('A1: the Preflight comes before the first deliverable, and leaves room for the consultation and the task list', () => {
    const intro = lineWith('Run this once the user has accepted the delegation map');
    expect(intro).toContain('before you set the first task owner or launch the first worker that makes a deliverable');
    expect(intro).toContain('The consultation has run by then, and tasks may already be listed.');
    expect(intro).not.toContain('before the first `TaskCreate` or `Agent` call');
    expect(lead).toContain('you may list tasks and their dependencies first');
  });

  it('A2: only one place says what the first message holds', () => {
    expect(lead).not.toContain('Your first message is the mode line');
    expect(lead).toContain('Your first message holds `ToolSearch` calls and nothing else');
  });

  it('A3: a line that goes into both briefs is a plan in the consultation and an order in the work brief', () => {
    const consult = lineWith('2. **Consult before you map.**');
    // In the opening itself: a live run copied the opening word for word and skipped the same sentence where it stood apart.
    expect(consult).toContain('"CONSULTATION ONLY: write no files, claim no task. Plan with the lines below: look up and choose, make and change nothing yet."');
    expect(consult).toContain('Some lines below go word for word into both briefs: under that opening they are a plan, in the work brief they are carried out.');
  });

  it('A4: a consultant is asked to shut down only when nothing of it is open', () => {
    expect(lead).toContain('A consultant has delivered when it has answered and nothing of it is open (no blocking request, no answer from a peer that it waits for)');
    expect(lead).toContain('do not ask a teammate to shut down while a blocking request of its is unanswered');
  });

  it('A6: the full campaign is chosen by the way the brief asks for, not by the number of roles', () => {
    const row = lineWith('| `workflow-agency-full-campaign` |');
    expect(row).toContain('strategy through launch');
    expect(row).toContain('The number of roles alone does not decide');
  });

  it('A7: two specialists never write one page at the same time', () => {
    const skill = fs.readFileSync(path.resolve('registry/skills/workflow-agency-full-campaign/SKILL.md'), 'utf8');
    expect(lineWith('**The Agency Assembly Line.**')).toContain('Selin changes the page only after Deniz has reported it');
    expect(skill).toContain('Selin writes structured data and metadata in own files, added to that layout only after Deniz reports it');
  });

  it('A9: the inline report of a foreground launch is one observed form, not a promise', () => {
    expect(lead).toContain('The host can change these wordings, so read what your own launch returns');
    expect(fs.readFileSync(path.resolve('docs/adr/0113-the-agency-lead-holds-rules-not-their-history.md'), 'utf8').replace(/\r\n/g, '\n')).toContain('on 2.1.346 the same kind of launch came back as an async agent');
  });
});
