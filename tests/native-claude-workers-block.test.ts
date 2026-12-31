import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inspectNativeAgent } from '../src/core/native-guard.js';
import { renderRequests, REQUESTS_START } from '../src/core/native-requests.js';
import { checkWorkersBlock, removeWorkersBlock, renderWorkersBlock, syncWorkersBlock, WORKERS_BLOCK_LEADS, WORKERS_START } from '../src/core/native-workers-block.js';
import { nativeText, NATIVE_ROLES } from './helpers/native-roles.js';

/** Amendment of 2026-12-22 to ADR 0015: one text for all leads on where workers run, how a launch is named, fixed values and the check of the final report. */
const line = (start: string): string => renderWorkersBlock().split('\n').find(text => text.startsWith(`- **${start}`)) ?? '';

describe('the workers block', () => {
  it('belongs to every lead that starts workers, except the factory lead with its fixed jobs', () => {
    const starters = NATIVE_ROLES.filter(entry => entry.coordinator && inspectNativeAgent(nativeText(entry.role)).tools.some(tool => tool.startsWith('Agent'))).map(entry => entry.role);
    expect([...WORKERS_BLOCK_LEADS, 'orchestrator-agent-factory'].sort()).toEqual(starters.sort());
    for (const lead of ['orchestrator-universal', 'orchestrator-agent-factory']) expect(nativeText(lead), lead).not.toContain('agents-universe:workers-block');
  });

  it.each(WORKERS_BLOCK_LEADS)('%s carries it once, as generated, directly before the requests block', lead => {
    const text = nativeText(lead);
    expect(checkWorkersBlock(text)).toEqual([]);
    expect(text.split('## Workers: launch, brief and report')).toHaveLength(2);
    expect(text.indexOf(WORKERS_START)).toBeGreaterThan(0);
    expect(text.indexOf(WORKERS_START)).toBeLessThan(text.indexOf(REQUESTS_START));
    expect(syncWorkersBlock(text)).toBe(text);
    expect(syncWorkersBlock(removeWorkersBlock(text))).toBe(text);
  });

  it('refuses a file without a requests block to place it before', () => {
    expect(() => syncWorkersBlock('# A lead\n')).toThrow(/workers-block/);
  });

  it('says where the user sees the workers, and takes the mechanism from the launch and not from a setting', () => {
    const where = line('Where they run.');
    for (const part of ['**Background tasks**', 'in a terminal in the panel below the prompt', 'not in the sidebar', 'what your launch returns, never from a setting']) expect(where).toContain(part);
  });

  it('names a launch by type and piece of work, and leaves `name` to the rules of a team', () => {
    const name = line('Name each launch.');
    expect(name).toContain('`<type>: <piece of work>`');
    expect(name).toContain('Leave `name` out unless your own rules give the workers names.');
  });

  it('keeps fixed values in one block that every brief carries unchanged, and says what happens when one changes', () => {
    const values = line('Fixed values.');
    for (const part of ['`Fixed values`', 'unchanged into every brief', 'also where a worker seems not to need it', 'When a value changes', 'write no block']) expect(values).toContain(part);
  });

  it('checks the claims of the final report against the task list and the briefs', () => {
    const claims = line('Before the final report');
    for (const part of ['the task list', 'the briefs', 'the reports', '"Every worker was told" is true only when every brief holds it', 'correct the sentence']) expect(claims).toContain(part);
  });

  it('is the only place of these rules: no lead repeats them in its own words', () => {
    for (const lead of WORKERS_BLOCK_LEADS) expect(removeWorkersBlock(nativeText(lead)), lead).not.toMatch(/Background tasks|Agent Teams are experimental and opt-in\. Never make a plan depend/);
  });

  it('agrees with the Skill for a session of its own, once that Skill is in the tree', () => {
    expect(line('Where they run.')).toContain('A session of its own is something else');
    const skill = 'registry/skills/role-session/SKILL.md';
    if (fs.existsSync(skill)) expect(fs.readFileSync(skill, 'utf8')).toContain('use a subagent');
  });
});

describe('one question that several specialists ask', () => {
  it('goes to the user once, and each asker gets the answer', () => {
    const rule = renderRequests('coordinator', ['AskUserQuestion', 'Agent']).split('\n').find(text => text.startsWith('- **The same question from several specialists**')) ?? '';
    for (const part of ['once', 'one answer settles it for all of them', 'the wording of one of them', 'Return the answer to each', 'If you are not sure', 'keep them apart']) expect(rule).toContain(part);
    expect(renderRequests('specialist', ['Read'])).not.toContain('The same question from several specialists');
  });
});
