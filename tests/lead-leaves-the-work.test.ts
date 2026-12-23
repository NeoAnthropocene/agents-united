import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** ADR 0114: a lead sets scope, order and acceptance. The specialist does the work. One rule has one wording in every lead. */
const read = (rel: string): string => fs.readFileSync(path.resolve('registry', rel), 'utf8').replace(/\r\n/g, '\n');
const DEPARTMENTS = ['business', 'design', 'digital-agency', 'engineering', 'marketing', 'research', 'security', 'system-architecture', 'universal'];
const CLAUDE = (d: string): string => `hosts/claude/agents/orchestrator-${d}.md`;
const CORE = (d: string): string => `core/orchestrator-${d}.core.md`;
const BASE = (d: string): string => `agents/orchestrator-${d}.md`;

const DECLINED = 'If the user declines to install, you do not do that slice. You may write a specification of it, and the report names the slice as not done. If the user then asks you in their own words to do it yourself, that is the user\'s choice, and the report says that you did it.';
const CHECK = '**Check, do not repeat.** When the report is in, open the lines that the findings cite: all of them for High and above, and for every finding whose severity or truth the specialist left open. Compare the report with the agreed scope. What is not covered or looks wrong goes back to the same specialist as one named question; do not read the whole project again.';
const GAP = '**Name a gap.** A check that nobody made is named in the report. Close it yourself only when the specialist\'s tools cannot do it, and say in the report who checked. A refused permission is not worked round: when the refusal was meant for that check, the gap stays open.';
const OPEN = '**Open items by number.** The brief asks the specialist for one numbered list `Not checked or open` in its section `Open items`, with a reason for each item. Copy that list as it is into your own report, under the same heading and with the same numbers; with more than one specialist, one list for each. You may add a remark after an item, also when it is settled by now, and say by whom. So a dropped item shows as a missing number.';
const FILE = 'Write `SECURITY.md` only when the user asks for it or accepts it by name in the plan; a general go-ahead does not order the file. It then carries the same sections as the report.';

const phase = (text: string, from: RegExp, to: RegExp): string => {
  const start = text.search(from);
  expect(start, String(from)).toBeGreaterThan(-1);
  const rest = text.slice(start);
  const end = rest.slice(5).search(to);
  return end < 0 ? rest : rest.slice(0, end + 5);
};

describe('a declined installation has one wording in every lead', () => {
  it.each(DEPARTMENTS.flatMap(d => [BASE(d), CLAUDE(d)]))('%s', file => expect(read(file)).toContain(DECLINED));
  it.each(['business', 'design', 'marketing', 'research', 'security', 'system-architecture', 'universal'].map(CORE))('%s', file => expect(read(file)).toContain(DECLINED));

  it.each([...DEPARTMENTS.flatMap(d => [BASE(d), CORE(d), CLAUDE(d)]), 'hosts/antigravity/agents/orchestrator-engineering.md'])('%s no longer lets a decline hand the work to the lead', file => {
    const text = read(file);
    expect(text).not.toMatch(/(handle|do) (that|the) slice yourself/i);
    expect(text).not.toMatch(/not installed and the user declined to install/i);
    expect(text).not.toMatch(/Fallback Execution|provide best-effort|foundational best-effort/i);
    expect(text).not.toMatch(/If the user (proceeds without|prefers (not )?to (proceed|install)|elects to proceed|chooses to proceed)/i);
  });

  it('keeps the two cases of ADR 0014: absent tools and a trivial task', () => {
    for (const d of DEPARTMENTS.filter(name => name !== 'universal')) {
      expect(read(BASE(d)), d).toMatch(/genuinely absent[\s\S]{0,80}trivial/);
      expect(read(CLAUDE(d)), d).toMatch(/genuinely absent[\s\S]{0,260}trivial/);
    }
  });
});

describe('the security lead leaves the scans to the specialist', () => {
  it.each([CORE('security'), CLAUDE('security'), BASE('security')])('%s', file => {
    const text = read(file);
    const before = phase(text, /Phase 1: /, /Phase 3: /);
    expect(before).not.toMatch(/(^|\) |\. )(Scan|Search|Audit|Evaluate|Inspect) /m);
    expect(before).toContain('You set the scope, the order and the acceptance; you do not scan.');
    const delegated = phase(text, /Phase 3: /, /Phase 4: /);
    for (const work of [/dependency audit/i, /npm audit/, /exposed API keys, private keys, passwords or hardcoded tokens/, /static analysis/i]) expect(delegated).toMatch(work);
    expect(text).toContain(CHECK);
    expect(text).toContain(GAP);
  });
});

describe('what the independent read of the diff found', () => {
  it('the audit phases of the Claude security lead do not scan either', () => {
    const phases = phase(read(CLAUDE('security')), /^## The phases of an audit/m, /^## Saved workflow/m);
    expect(phases).not.toMatch(/(^|\*\* |\. )(Scan the dependencies|Check for exposed|Inspect file handling|Audit command execution)/m);
    expect(phases).toContain('You set the scope, the order and the acceptance; you do not scan.');
    expect(phases).toMatch(/Send to `security-engineer`[^\n]*dependency audit[^\n]*secrets[^\n]*static analysis/);
    expect(phases).toContain('Never print the matching line.');
  });

  it('an uninstalled type is not an absent tool', () => {
    for (const d of DEPARTMENTS) for (const file of [CORE(d), CLAUDE(d)]) {
      expect(read(file), file).not.toMatch(/specialist types are genuinely absent/);
      expect(read(file), file).not.toMatch(/when a specialist for it is installed/);
    }
  });

  it.each(['business', 'design', 'engineering', 'marketing', 'research', 'security', 'system-architecture'])('the step numbers of the %s lead point to the goal and the map', d => {
    const text = read(CLAUDE(d));
    const start = phase(text, /^## Before the first worker/m, /^## /m);
    expect(start).toMatch(/^3\. \*\*Goal\.\*\*/m);
    expect(start).toMatch(/^6\. \*\*Map\.\*\*/m);
    expect(text).toContain('**For the map (step 6):**');
    expect(text).toContain('Step 3 above');
    expect(text).not.toMatch(/map \(step 5\)|Step 1 above/);
  });

  it('the descriptions of the base files do not claim the work of the specialists', () => {
    const head = (d: string): string => read(BASE(d)).split('\n---\n')[0].replace(/\s+/g, ' ');
    expect(head('security')).not.toMatch(/Conducts static code analysis/);
    expect(head('system-architecture')).not.toMatch(/Designs distributed systems/);
    expect(head('marketing')).not.toMatch(/Drives growth marketing strategy/);
    for (const d of ['security', 'system-architecture', 'marketing']) expect(head(d), d).toMatch(/delegates .* to the specialists/);
    expect(read(BASE('system-architecture'))).not.toMatch(/Your role is to design resilient[^\n]*specify API contracts/);
    expect(read(BASE('marketing'))).not.toMatch(/Your mission is to formulate high-converting/);
  });

  it('what the lead gave up is named in the delegation', () => {
    for (const file of [CORE('marketing'), CLAUDE('marketing'), BASE('marketing')]) {
      expect(read(file), file).toMatch(/Delegate growth funnel architecture, channel strategy, acquisition strategies, referral loops and funnel milestones to/);
      expect(read(file), file).toMatch(/content campaign planning and roadmaps/);
    }
    for (const file of [CORE('system-architecture'), CLAUDE('system-architecture'), BASE('system-architecture')]) {
      expect(read(file), file).toMatch(/Delegate the API contracts[^\n]*shared type declarations and interface scaffolding/);
    }
  });
});

describe('the architecture lead leaves contracts and schemas to the specialist', () => {
  it.each([CORE('system-architecture'), CLAUDE('system-architecture'), BASE('system-architecture')])('%s', file => {
    const text = read(file);
    const design = phase(text, /Phase 2[:,] ADR/, /Phase 3[:,] /i);
    expect(design).not.toMatch(/^\d\. (Specify exact|Design relational)/m);
    expect(design).toContain('Name the API contracts and database schemas the work needs, their owner and their acceptance criteria. You do not write them.');
    const delegated = phase(text, /Phase 3[:,] /i, /Phase 4[:,] /i);
    expect(delegated).toMatch(/Delegate the API contracts \(OpenAPI, GraphQL, gRPC, TypeScript interfaces\), the relational and document database schemas with their indexing strategies, shared type declarations and interface scaffolding/);
    expect(text).not.toMatch(/^1\. Implement system interface scaffolding/m);
  });
});

describe('the marketing lead leaves the growth strategy to the strategist', () => {
  it.each([CORE('marketing'), CLAUDE('marketing'), BASE('marketing')])('%s', file => {
    const text = read(file);
    expect(text).not.toMatch(/Formulate (user )?acquisition strategies/);
    expect(text).not.toMatch(/Outline content campaign roadmaps|outline content campaign roadmaps/);
    expect(text).toContain('You do not write the strategy: acquisition strategies, referral loops and funnel milestones come from the growth strategist, and campaign roadmaps from the content strategist.');
    expect(text).toMatch(/Delegate growth funnel architecture, channel strategy/);
  });
});

describe('research', () => {
  it('gives the worker file and the final report different default paths', () => {
    for (const file of ['agents/subagent-deep-research.md', 'core/subagent-deep-research.core.md', 'hosts/claude/agents/deep-research.md']) {
      expect(read(file), file).toMatch(/docs\/research\/notes\//);
      expect(read(file), file).not.toMatch(/docs\/research\/(\[TOPIC\]|<topic>)/);
    }
    expect(read(CLAUDE('research'))).toContain('`docs/research/<topic>-<date>.md`');
    expect(read(CLAUDE('research'))).toContain('Do not overwrite a file under `docs/research/notes/`');
  });

  it('lets the lead open a cited source to check a quotation or a figure', () => {
    const text = read(CLAUDE('research'));
    expect(text).not.toContain('do not reread the source the specialist cited');
    expect(text).toContain('You may open a source that the specialist cited to check a quotation or a figure; do not repeat the research.');
  });
});

describe('the security lead carries open items by number and writes its file on request', () => {
  it.each([CORE('security'), CLAUDE('security'), BASE('security')])('%s', file => {
    const text = read(file);
    expect(text).toContain(OPEN);
    expect(text).toContain(FILE);
    expect(text).not.toMatch(/none is dropped/);
    expect(text).not.toMatch(/(Document|Write)[^\n.]*(risks|documentation)[^\n.]*(in |\()`SECURITY\.md`/);
    expect(text).not.toContain('and `SECURITY.md` carries the same sections');
    expect(text.match(/`Not checked or open`/g)?.length ?? 0).toBeGreaterThan(1);
  });
});
