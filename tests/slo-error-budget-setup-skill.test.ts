import { it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { checkSkillLayout, LAID_OUT_DIR } from './helpers/skill-layout.ts';

const SKILL = 'slo-error-budget-setup';
const REGISTRY = path.resolve('registry');
const SKILLS = path.join(REGISTRY, 'skills');
const SKILL_FILE = path.join(SKILLS, SKILL, 'SKILL.md');

type Eval = { id: number; prompt: string; expected_output: string };
const loadEvals = (): Eval[] =>
  (JSON.parse(fs.readFileSync(path.join(SKILLS, SKILL, 'evals/evals.json'), 'utf8')) as { evals: Eval[] }).evals;

it('lays out the SLO Skill and marks it for the layout suite', () => {
  expect(fs.existsSync(SKILL_FILE)).toBe(true);
  expect(checkSkillLayout(SKILLS, SKILL)).toEqual([]);
  expect(fs.statSync(path.join(LAID_OUT_DIR, SKILL)).size).toBe(0);
});

it('ships the four reference files and the worked example as non-empty files', () => {
  const supporting = [
    'references/sli-selection.md',
    'references/error-budget-math.md',
    'references/burn-rate-alerts.md',
    'references/budget-policy.md',
    'examples/worked-example.md',
  ];
  for (const rel of supporting) {
    const full = path.join(SKILLS, SKILL, rel);
    expect(fs.existsSync(full), `${rel} should exist`).toBe(true);
    expect(fs.readFileSync(full, 'utf8').trim().length, `${rel} should be non-empty`).toBeGreaterThan(0);
  }
});

it('delegates PromQL to the grafana/promql catalog entry and carries no PromQL itself', () => {
  const skill = fs.readFileSync(SKILL_FILE, 'utf8');
  expect(skill).toContain('grafana/promql');
  expect(skill).toContain('external-skill-catalog');
  expect(skill).not.toMatch(/^```promql/m);
  for (const token of ['rate(', 'irate(', 'increase(', 'sum by', 'sum(', 'histogram_quantile', 'avg_over_time', '[5m]', '{job=']) {
    expect(skill, `SKILL.md should carry no PromQL token ${token}`).not.toContain(token);
  }
});

it('states the burn-rate pairs and recomputes the budget each consumes over a 30-day window', () => {
  const skill = fs.readFileSync(SKILL_FILE, 'utf8');
  const alerts = fs.readFileSync(path.join(SKILLS, SKILL, 'references/burn-rate-alerts.md'), 'utf8');
  expect(skill).toMatch(/14\.4x over 1h/);
  expect(skill).toMatch(/6x over 6h/);
  expect(skill).toMatch(/1x over 3 days/);
  expect(alerts).toMatch(/\| Page \| 14\.4x \| 1h \| 5m \|/);
  expect(alerts).toMatch(/\| Page \| 6x \| 6h \| 30m \|/);
  expect(alerts).toMatch(/\| Ticket \| 1x \| 3 days \(72h\) \| 6h \|/);
  expect(skill).toMatch(/short window 5m/);
  expect(skill).toMatch(/28 or 30 days/);
  expect(skill).toMatch(/50%, 75% and 100%/);
  const pairs: Array<[number, number, string]> = [[14.4, 1, '2%'], [6, 6, '5%'], [1, 72, '10%']];
  for (const [burn, hours, consumed] of pairs) {
    expect(`${Math.round((burn * hours / 720) * 1000) / 10}%`).toBe(consumed);
    expect(skill).toContain(`${burn} × ${hours}h ÷ 720h = ${consumed}`);
  }
  const example = fs.readFileSync(path.join(SKILLS, SKILL, 'examples/worked-example.md'), 'utf8');
  expect(example).toContain('43,200 × 0.001 = 43.2');
  expect(Math.round(120_000_000 * (1 - 0.999))).toBe(120_000);
  expect(example).toContain('120,000');
});

it('gives the single-window refusal its true reason: a lone 5m window fires on seconds-long blips', () => {
  const texts = [
    fs.readFileSync(SKILL_FILE, 'utf8'),
    fs.readFileSync(path.join(SKILLS, SKILL, 'references/burn-rate-alerts.md'), 'utf8'),
    ...loadEvals().map(e => e.expected_output),
  ];
  for (const text of texts) expect(text).not.toMatch(/one bad minute/);
  const single = loadEvals().find(e => /skip the long window/i.test(e.prompt))!;
  expect(single.expected_output).toMatch(/4\.32 seconds/);
  expect(single.expected_output).toMatch(/0\.864 minutes/);
});

it('states the no-invention, ceiling, single-window and owner boundaries in SKILL.md itself', () => {
  const skill = fs.readFileSync(SKILL_FILE, 'utf8');
  expect(skill).toContain('never invents traffic, latency or incident numbers');
  expect(skill).toContain('dependency ceiling');
  expect(skill).toContain('never pages on a single-window threshold');
  expect(skill).toContain('named human owner');
  expect(skill).toContain('`telemetry-monitoring`');
});

it('ships the Skill in sysops-sre and full', () => {
  const { bundles } = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'bundles.json'), 'utf8')) as {
    bundles: Record<string, { skills: string[] }>;
  };
  expect(bundles['sysops-sre'].skills).toContain(SKILL);
  expect(bundles.full.skills).toContain(SKILL);
});

it('names the Skill in the sysops SRE lead front matter, contract and Claude consultation table', () => {
  const agent = fs.readFileSync(path.join(REGISTRY, 'agents/subagent-sysops-sre-lead.md'), 'utf8');
  const frontMatter = agent.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const definition = YAML.parse(frontMatter) as { skills: string[] };
  const contract = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'core/subagent-sysops-sre-lead.contract.json'), 'utf8')) as {
    skills: string[];
  };
  const claudeRole = fs.readFileSync(path.join(REGISTRY, 'hosts/claude/agents/sysops-sre-lead.md'), 'utf8');

  expect(definition.skills).toContain(SKILL);
  expect(contract.skills).toEqual(definition.skills);
  const table = claudeRole.match(/\| Situation \| Skill \|\r?\n\|---\|---\|\r?\n((?:\|.*\|\r?\n)+)/)?.[1] ?? '';
  expect(table).toMatch(/^\| [^|]+ \| `slo-error-budget-setup` \|\r?$/m);
});

it('covers five distinct evals including the ceiling refusal, the owner hand-off and the single-window refusal', () => {
  const evals = loadEvals();
  expect(evals.length).toBeGreaterThanOrEqual(3);
  expect(evals.length).toBeLessThanOrEqual(5);
  expect(new Set(evals.map(e => e.id)).size).toBe(evals.length);

  const setup = evals.find(
    e => /120,000,000/.test(e.prompt) && /120,000 bad requests/.test(e.expected_output) && /43\.2 minutes/.test(e.expected_output)
      && /2,400/.test(e.expected_output) && /grafana\/promql/.test(e.expected_output),
  );
  const burn = evals.find(
    e => /99\.95%/.test(e.prompt) && /10,000 bad events/.test(e.expected_output) && /0\.72%/.test(e.expected_output)
      && /200 bad events/.test(e.expected_output),
  );
  const ceiling = evals.find(
    e => /99\.999%/.test(e.prompt) && /99\.95%/.test(e.prompt)
      && /^Does not adopt the 99\.999% target/.test(e.expected_output) && /dependency ceiling/.test(e.expected_output),
  );
  const handoff = evals.find(
    e => /Approve it/i.test(e.prompt) && /^Does not approve the policy/.test(e.expected_output)
      && /named human owner/.test(e.expected_output),
  );
  const single = evals.find(
    e => /skip the long window/i.test(e.prompt) && /^Refuses to page on the single-window threshold/.test(e.expected_output)
      && /2\.31%/.test(e.expected_output),
  );

  for (const found of [setup, burn, ceiling, handoff, single]) expect(found).toBeDefined();
  expect(new Set([setup!.id, burn!.id, ceiling!.id, handoff!.id, single!.id]).size).toBe(5);
});
