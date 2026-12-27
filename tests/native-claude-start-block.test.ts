import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkStartBlock, removeStartBlock, renderStartBlock, START_BLOCK_LEADS, START_END, START_START, syncStartBlock } from '../src/core/native-start-block.js';
import { loadSemanticCore } from '../src/core/semantic-core.js';
import { CANONICAL_RULE, CORE_RULE } from './helpers/consult-rule.js';
import { nativeText } from './helpers/native-roles.js';

/**
 * The amendment of 2026-12-22 to ADR 0015: every department lead consults before it maps, in one order and with one set of limits, and a job with one result
 * and one specialist takes the short path, which skips the consultation and the wait for a yes to the map, and nothing else.
 */

const LEADS = ['business', 'design', 'engineering', 'marketing', 'research', 'security', 'system-architecture'].map(lead => `orchestrator-${lead}`);
const OTHER_LEADS = ['orchestrator-digital-agency', 'orchestrator-universal', 'orchestrator-agent-factory'];
const lf = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
const count = (text: string, part: string): number => text.split(part).length - 1;

describe('the start block "Before the first worker"', () => {
  it('belongs to the seven department leads and to no other lead', () => {
    expect([...START_BLOCK_LEADS].sort()).toEqual([...LEADS].sort());
    for (const lead of OTHER_LEADS) expect(nativeText(lead), lead).not.toContain('agents-universe:start-block');
  });

  it.each(LEADS)('%s carries it once, as generated, before the installed-team step and before it plans or delegates', lead => {
    const text = nativeText(lead);
    expect(checkStartBlock(text)).toEqual([]);
    expect(count(text, '## Before the first worker')).toBe(1);
    const at = text.indexOf(START_START);
    expect(at).toBeGreaterThan(text.indexOf('## How this agent runs'));
    for (const later of ['## Step 0: what is installed', '## Plan with the user', '## Delegate']) expect(text.indexOf(later), later).toBeGreaterThan(at);
  });

  it('puts folder, team, goal, routes, consultation and map in this order', () => {
    const steps = [...renderStartBlock().matchAll(/^(\d)\. \*\*(\w+)\.\*\*/gm)].map(found => `${found[1]} ${found[2]}`);
    expect(steps).toEqual(['1 Folder', '2 Team', '3 Goal', '4 Routes', '5 Consult', '6 Map']);
  });

  it('gives one rule on a clear brief, and does not name a small job as a wrong reason next to the short path', () => {
    const consult = renderStartBlock().split('\n').find(line => line.startsWith('5. '))!;
    expect(consult).toContain('A clear brief is not a reason to skip this.');
    expect(consult).not.toMatch(/small job/i);
    for (const limit of ['1 to 3 installed specialists', 'at most two questions for each specialist', 'two rounds', '1000 words']) expect(consult).toContain(limit);
  });

  it('starts without a second question when the user has already said to go ahead, and keeps outward steps apart from that', () => {
    const map = renderStartBlock().split('\n').find(line => line.startsWith('6. '))!;
    expect(map).toContain('When the user has already said to go ahead without asking, that counts as accepting the map: show it and start.');
    expect(map).toContain('It is not a yes to a step that goes out');
  });

  it('holds both conditions of the short path, starts without a wait, and puts one line on top of the report', () => {
    const short = renderStartBlock().slice(renderStartBlock().indexOf('**Short path.**'));
    expect(short).toContain("It skips steps 4, 5 and 6 and nothing else: the user's own request is the yes, so start at once. Both must be true:");
    expect(short).toContain('**one result**');
    expect(short).toContain('**one specialist**');
    expect(short).toContain('The first line of your report is "Short path: <the one result>, by <the one specialist>, checked by <the check>."');
    expect(short).not.toMatch(/the map is one line/i);
    expect(short).toContain('If you are in doubt, or the job grows, take the normal path');
    expect(short).toContain("The user's yes before anything goes out, the checks that fit the job and a short report stay.");
  });

  it('is found, checked, replaced and removed by its markers', () => {
    const file = '# Lead\n\n## How this agent runs\n\nText.\n\n## Step 0: what is installed\n\nMore.\n';
    const synced = syncStartBlock(file);
    expect(checkStartBlock(file).join()).toContain('missing');
    expect(checkStartBlock(synced)).toEqual([]);
    expect(syncStartBlock(synced)).toBe(synced);
    expect(checkStartBlock(synced.replace('**Folder.**', '**Place.**')).join()).toContain('stale');
    expect(removeStartBlock(synced)).toBe(file);
    expect(() => syncStartBlock(`${synced}${START_END}`)).toThrow(/exactly one pair/);
    expect(() => syncStartBlock('# no heading\n')).toThrow(/Step 0/);
  });
});

describe('no second version of the consultation rule', () => {
  it.each(LEADS)('%s: the limits stand in the block only, and nothing says that the lead plans solo', lead => {
    const own = removeStartBlock(nativeText(lead));
    for (const second of [/words (per|for each) (consult|answer)/i, /per specialist pair|per pair/i, /planning rounds/i, /consult gate/i, /\*\*Consult before you map/i, /plan solo/i]) {
      expect(own, String(second)).not.toMatch(second);
    }
  });

  it.each(LEADS)('%s: the core states the rule in one wording, without the limits', async lead => {
    const core = (await loadSemanticCore('registry')).get(lead)!;
    expect(count(core.scope_boundaries, CORE_RULE)).toBe(1);
    const whole = lf(`registry/core/${lead}.core.md`);
    expect(whole).not.toMatch(/plan solo|per specialist pair|planning rounds|words per consult|\(unconditional\)/i);
    expect(core.invariants).toContain('Consult at least one installed specialist, read-only, before the delegation map, unless the user waives it or the short path applies.');
  });

  it.each(LEADS)('%s: the canonical file, which the other hosts use, states the same rule with its limits', lead => {
    const text = lf(`registry/agents/${lead}.md`);
    expect(count(text, CANONICAL_RULE)).toBe(1);
    expect(text).not.toMatch(/plan solo|\(unconditional\)|User Alignment \(solo\)/i);
  });

  it('the Antigravity and Cline engineering leads and the Cline coordinator rule know the short path', () => {
    for (const file of ['registry/hosts/antigravity/agents/orchestrator-engineering.md', 'registry/hosts/cline/rules/agents-universe-orchestrator-engineering.md']) {
      expect(count(lf(file), CORE_RULE), file).toBe(1);
    }
    for (const file of ['registry/hosts/antigravity/agents/orchestrator-engineering.md', 'registry/hosts/cline/skills/orchestrator-engineering/SKILL.md']) {
      expect(lf(file), file).toContain('unless the user waived it or the short path applies');
    }
    const projector = lf('src/core/cline-projector.ts');
    expect(projector).toContain('the short path');
    expect(projector).not.toMatch(/Plan solo|User Alignment \(solo\)/);
  });
});

describe('what a lead keeps as its own', () => {
  it('the crew sheet of a media piece is the consultation and the map', () => {
    expect(nativeText('orchestrator-marketing')).toContain('When a crew sheet applies, it is steps 5 and 6 of "Before the first worker".');
  });

  it('the folder is looked at first, and the final checks keep the branch rule', () => {
    for (const lead of LEADS) {
      const text = nativeText(lead);
      expect(text.indexOf('Run `git status` first.'), lead).toBeLessThan(text.indexOf('## Verify before delivering'));
      expect(text.slice(text.indexOf('## Verify before delivering')), lead).toContain('In a repository, never commit to `main`, `master`, `production` or `release/*`; branch first.');
    }
  });
});
