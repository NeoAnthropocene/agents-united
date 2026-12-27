import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The lead of the agent-factory Bundle knows every Skill of its own Bundle: it has a route for one rule or workflow
 * draft (ADR 0082, the `author-rule` and `author-workflow` forks) and for repository health (`repo-doctor`).
 */

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, ...rel.split('/')), 'utf8').replace(/\r\n/g, '\n');
const LEAD = read('registry/hosts/claude/agents/orchestrator-agent-factory.md');
const REFERENCE = 'registry/skills/coordinate-artifact/references/branch-drafts.md';
const bundleSkills = (JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { skills: string[] }> }).bundles['agent-factory']!.skills;

const section = (heading: string): string => {
  const start = LEAD.indexOf(`\n## ${heading}\n`);
  expect(start, heading).toBeGreaterThanOrEqual(0);
  return LEAD.slice(start + 1).split('\n## ')[0]!;
};
const names = (text: string, name: string): boolean => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(text);
/** Whether a text names a Skill. A one-word name such as `handoff` is also an English word, so it counts only as code or a path. */
const namesSkill = (text: string, skill: string): boolean => (skill.includes('-') ? names(text, skill) : new RegExp(`[\`/]${skill}[\`/]`).test(text));
/** One sentence of the lead, from its fixed opening words to the next full stop followed by a space or a line end. */
const sentence = (opening: string): string => {
  const at = LEAD.indexOf(opening);
  expect(at, opening).toBeGreaterThanOrEqual(0);
  return LEAD.slice(at).split(/\.(?=\s)/)[0]!;
};

/** Skills of the Bundle that the lead has no route of its own for, each with its reason. A new Skill is named in the lead or listed here. */
const NOT_NAMED: Record<string, string> = {
  'realize-artifact': 'the preload of the factory-realizer worker; the lead dispatches the worker',
  'sync-host': 'the preload of the factory-sync worker; the lead dispatches the worker',
  handoff: 'a portable session handoff, not a factory route',
  'git-guardrails': 'a safety policy that the lead receives as an installed rule reference',
  'external-skill-catalog': 'a catalog for picking third-party Skills, not a factory route',
};

describe('the lead routes to every Skill of its Bundle', () => {
  it('names each Skill of the agent-factory Bundle, or this test says why not', () => {
    for (const skill of bundleSkills) expect(namesSkill(LEAD, skill) || skill in NOT_NAMED, skill).toBe(true);
    for (const skill of Object.keys(NOT_NAMED)) {
      expect(bundleSkills, `stale exception ${skill}`).toContain(skill);
      expect(namesSkill(LEAD, skill), `${skill} is named now; drop the exception`).toBe(false);
    }
    expect(read('registry/hosts/claude/agents/factory-realizer.md')).toContain('realize-artifact');
    expect(read('registry/hosts/claude/agents/factory-sync.md')).toContain('sync-host');
  });

  it('has a short rule and workflow route: the reference, the two typed forks, the lead\'s own check and the P5 review', () => {
    const text = section('One rule or workflow draft');
    for (const needle of ['references/branch-drafts.md', '`/author-rule <absolute brief path>`', '`/author-workflow <absolute brief path>`',
      'This main has no Skill tool', 'run `rule-check` or `workflow-check` yourself', 'P5 `rule` or `workflow` review']) expect(text, needle).toContain(needle);
    // Live 2026-12-25: a short diff did not name the bundle, so the review of a sound rule stayed inconclusive.
    expect(read(REFERENCE)).toContain('a diff of `registry/bundles.json` that shows the bundle key');
    expect(LEAD.indexOf('## One Bundle proposal')).toBeLessThan(LEAD.indexOf('## One rule or workflow draft'));
    expect(LEAD.indexOf('## One rule or workflow draft')).toBeLessThan(LEAD.indexOf('## Repository health'));
  });

  it('has a repository health route that the lead follows itself and that changes nothing but the report', () => {
    const text = section('Repository health');
    for (const needle of ['"repo doctor"', '"is the repository healthy"', 'before a contribution is prepared', '`.claude/skills/repo-doctor/SKILL.md` in full and follow it yourself',
      'not a fork', 'needs no worker', 'writes only its report', 'never made there']) expect(text, needle).toContain(needle);
  });

  it('has a comparison route that starts only on request and only after a yes to the session count', () => {
    const text = section('Does a Skill change the results');
    for (const needle of ['`.claude/skills/skill-host-eval/SKILL.md` in full and follow it yourself', 'only when the maintainer asks', 'say how many sessions', 'wait for a yes', 'blind reader']) expect(text, needle).toContain(needle);
    // The lead forbids other CLIs and paid evaluation elsewhere: the route and the closing sentence both name the exception.
    for (const needle of ['one exception', '`claude plugin eval`', 'You start no reader yourself', 'no blind reading was done']) expect(text, needle).toContain(needle);
    expect(sentence('Real Host/model')).toContain('"Does a Skill change the results"');
  });

  it('compares the old and the new text of a role with the same Skill (ADR 0131)', () => {
    const text = section('Does a Skill change the results');
    for (const needle of ['the old and the new text of a role, Skill or rule', '`compare-text.mjs --yes`']) expect(text, needle).toContain(needle);
    const skill = read('registry/skills/skill-host-eval/SKILL.md').replace(/\r\n/g, '\n');
    expect(skill.length).toBeLessThanOrEqual(6000);
    expect(skill.split('\n').find(line => line.startsWith('description:'))).toContain('compare the old and new role text');
    expect(skill).toContain('(references/old-new-text.md)');
    const reference = read('registry/skills/skill-host-eval/references/old-new-text.md');
    for (const word of ['BETTER WITH THE NEW TEXT', 'BETTER WITH THE OLD TEXT', 'NO DIFFERENCE SHOWN', 'TOO FEW RUNS', 'CANNOT TELL']) expect(reference, word).toContain(word);
    for (const needle of ['before the first run', 'wait for a yes', 'compare-text.mjs', 'blind-pack.mjs', 'verdict.mjs', 'hooks', 'cannot prove', 'Report every round', 'no shell']) expect(reference, needle).toContain(needle);
  });

  it('keeps the sentences about routes, review kinds and typed forks in agreement', () => {
    const routes = sentence('Use only the current P2');
    for (const needle of ['Skill draft', 'contract draft', 'Bundle proposal', 'rule or workflow draft', 'host-update sync', 'tested-pin', 'repository health', 'Skill comparison']) expect(routes, needle).toContain(needle);
    const kinds = sentence('The P5 kinds are');
    const builder = read('registry/skills/evaluate-artifact/scripts/review-job.mjs');
    for (const kind of ['claude-agent', 'skill', 'shared-pair', 'rule', 'workflow']) {
      expect(names(builder, kind), kind).toBe(true);
      expect(kinds, kind).toContain(kind);
    }
    const forks = sentence('the maintainer, not this main, invokes');
    const typed = [...LEAD.matchAll(/`\/(author-[a-z]+) </g)].map(match => match[1]!);
    for (const skill of bundleSkills.filter(name => name.startsWith('author-'))) {
      expect(typed, skill).toContain(skill);
      expect(forks, skill).toContain(`\`${skill}\``);
    }
  });
});

describe('the branch drafts reference', () => {
  it('is short and linked from both coordinator entries', () => {
    expect(read(REFERENCE).length).toBeLessThanOrEqual(5000);
    for (const rel of ['registry/skills/coordinate-artifact/SKILL.md', 'registry/hosts/claude/skills/coordinate-artifact/SKILL.md']) expect(read(rel), rel).toContain('](references/branch-drafts.md)');
  });

  it('names the exact check commands, which src/cli.ts has with that one option', () => {
    const text = read(REFERENCE), cli = read('src/cli.ts');
    for (const command of ['rule-check', 'workflow-check']) {
      expect(text, command).toContain(`\`node <checkout>/dist/cli.js ${command} --artifact <absolute path>\``);
      const start = cli.indexOf(`.command('${command}'`);
      expect(start, command).toBeGreaterThan(0);
      expect([...cli.slice(start, cli.indexOf('.action(', start)).matchAll(/\.option\('--([a-z-]+)/g)].map(match => match[1])).toEqual(['artifact']);
    }
  });

  it('states the preconditions, the baseline, the typed command, the comparison, the review and that hooks have no route', () => {
    const text = read(REFERENCE);
    for (const needle of ['`main`, `dev`, `master`, `production` or `release/*`', '`dist/cli.js`', 'no conversation history', 'git status --porcelain', 'SHA-256', '`registry/bundles.json`',
      '`/author-rule <absolute brief path>`', '`/author-workflow <absolute brief path>`', '`registry/rules/<name>.md`', '`registry/hosts/claude/workflows/<name>.js`', 'does not clean',
      'actual exit', 'unresolvedAgentTypes', 'review-job.mjs', 'check-review.mjs', 'factory-evaluator', 'uncommitted', 'Hooks have no route']) expect(text, needle).toContain(needle);
  });
});
