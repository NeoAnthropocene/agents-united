import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** ADR 0114 in the base files: a task stands with the lead or with a specialist, never with both. */
const read = (d: string): string => fs.readFileSync(path.resolve('registry/agents', `orchestrator-${d}.md`), 'utf8').replace(/\r\n/g, '\n');
const SCOPE = 'You set the scope, the order and the acceptance; you do not do the specialists\' work.';
const ACCEPT = 'Check each report against the agreed scope and its acceptance evidence. What is missing or looks wrong goes back to the same specialist as one named question; do not do the work again.';

/** taken: what the lead no longer does. delegated: owner and work, on one line of the delegation phase. */
const LEADS: Record<string, { taken: RegExp[]; delegated: [string, RegExp][] }> = {
  business: {
    taken: [/^\d\. Execute targeted web research/m, /^\d\. Identify core value proposition gaps/m, /^\d\. Formulate data-driven hypotheses/m, /^\d\. Calculate unit economics/m, /^\d\. Draft initial strategic artifacts/m, /^\d\. Define measurable KPIs/m, /Priority tool for gathering external market data/, /Your role is to formulate strategic product vision, perform/],
    delegated: [['subagent-business-panel-experts', /unit economics/i], ['subagent-business-panel-experts', /pricing/i], ['subagent-business-panel-experts', /personas/i], ['subagent-deep-research', /technical literature review/], ['subagent-market-intelligence-analyst', /competitive feature mapping.*TAM\/SAM\/SOM/], ['subagent-operations-strategist', /KPI/]],
  },
  design: {
    taken: [/^\d\. Audit existing user interfaces/m, /^\d\. Formulate visual language specifications/m, /^\d\. Map complete user interaction flows/m, /^\d\. Establish CSS variable tokens/m, /^\d\. Define reusable component primitives/m, /^\d\. Audit layout responsiveness/m, /^\d\. Verify WCAG/m, /^\d\. Validate hardware-accelerated/m, /Use for generating high-fidelity UI mockups/, /Use to construct design token stylesheets/, /Your role is to craft state-of-the-art visual interfaces/],
    delegated: [['subagent-design-systems-architect', /`DESIGN\.md`/], ['subagent-design-systems-architect', /CSS variable tokens/i], ['subagent-design-systems-architect', /primitives/i], ['subagent-ux-strategist', /user (interaction )?flows/i], ['subagent-ui-designer', /breakpoints/i], ['subagent-ui-designer', /mockups/i], ['subagent-interaction-designer', /hardware-accelerated transitions/i]],
  },
  'digital-agency': {
    taken: [/^\d\. Audit baseline marketing assets/m, /^\d\. Crawl competitor positioning/m, /^\d\. Quantify ICP pain points/m, /^\d\. Execute multi-device verification/m, /Primary tools for competitive copywriting analysis/, /Tools for producing marketing briefs, landing page copy/, /Firecrawl competitor scraping/, /test suites or crawlers/],
    delegated: [['subagent-marketing-growth-strategist', /competitive teardowns/], ['subagent-marketing-growth-strategist', /ICP pain points/], ['subagent-marketing-growth-strategist', /CAC/], ['subagent-marketing-content-strategist', /competitors' keyword coverage/], ['subagent-marketing-conversion-specialist', /messaging frameworks/], ['subagent-marketing-campaign-specialist', /campaign runbooks/], ['subagent-seo-specialist', /technical SEO structures/], ['subagent-seo-specialist', /Core Web Vitals/], ['subagent-qa-automation-lead', /device/i]],
  },
  engineering: {
    taken: [/^\d\. Map symbol dependencies/m, /perform evidence-driven root cause analysis/, /\*\*Red\*\*: Write a failing/, /\*\*Green\*\*: Implement minimal/, /\*\*Refactor\*\*: Clean implementation/, /^\d\. Prune dead code/m, /minor glue configurations/],
    delegated: [['subagent-repo-index', /symbol/i], ['subagent-backend-architect', /Red-Green-Refactor/], ['subagent-backend-architect', /root cause/i]],
  },
  research: {
    taken: [/^\d\. Formulate multi-perspective search queries/m, /^\d\. Gather raw evidence/m, /^\d\. Inspect local workspace files/m, /^\d\. Cross-verify empirical claims/m, /Primary tools for gathering external technical literature/, /Your role is to conduct exhaustive investigations/, /You systematically investigate complex topics/],
    delegated: [['subagent-deep-research', /search queries/i], ['subagent-deep-research', /two independent primary sources/i], ['subagent-socratic-mentor', /logical consistency/i], ['subagent-repo-index', /index/i]],
  },
};

describe.each(Object.entries(LEADS))('the base file of the %s lead', (lead, { taken, delegated }) => {
  it.each(taken.map(r => [String(r), r] as const))('no longer gives the lead %s', (_name, pattern) => expect(read(lead)).not.toMatch(pattern));

  it.each(delegated.map(([owner, work]) => [owner, String(work), work] as const))('sends to %s: %s', (owner, _name, work) => {
    const protocol = read(lead).split(/^## /m).find(s => /Step-by-Step Reasoning/.test(s.split('\n')[0])) ?? '';
    const lines = protocol.split('\n').filter(l => l.includes(owner) && /delegate/i.test(l));
    expect(lines.some(l => work.test(l)), lines.join('\n')).toBe(true);
  });

  it('says what the lead does, before and after the delegation', () => {
    const text = read(lead);
    expect(text).toContain(SCOPE);
    expect(text).toContain(ACCEPT);
    expect(text.indexOf(SCOPE)).toBeLessThan(text.indexOf(ACCEPT));
  });

  it('describes a coordinator, not a solo worker', () => {
    const head = read(lead).split('\n---\n')[0].replace(/\s+/g, ' ');
    expect(head).toMatch(lead === 'digital-agency' || lead === 'engineering' ? /Coordinates|Manages/ : /delegates .* to the specialists/);
  });
});

describe('what stays with the lead', () => {
  it('the user still gets one answer from the lead', () => {
    expect(read('business')).toMatch(/Synthesize panel feedback/);
    expect(read('research')).toMatch(/Structure research output into comprehensive/);
    expect(read('research')).toContain('You may open a source that the specialist cited to check a quotation or a figure; do not repeat the research.');
    expect(read('engineering')).toMatch(/npm run typecheck && npm test && npm run build/);
    expect(read('digital-agency')).toMatch(/For coordinated film, the media production order is/);
    expect(read('design')).toMatch(/4\.5:1 for normal text/);
  });
});

describe('links in the role files', () => {
  it('no file under registry/agents or registry/core points to a place on one machine', () => {
    const local = /file:\/\/\/|(?<![A-Za-z])[A-Za-z]:[\\/](?!\/)/;
    const hits = ['registry/agents', 'registry/core'].flatMap(dir =>
      fs.readdirSync(path.resolve(dir), { recursive: true, withFileTypes: true }).filter(e => e.isFile()).flatMap(e =>
        fs.readFileSync(path.join(e.parentPath, e.name), 'utf8').split('\n').flatMap((line, i) => (local.test(line) ? [`${dir}/${e.name}:${i + 1}`] : []))));
    expect(hits).toEqual([]);
  });
});
