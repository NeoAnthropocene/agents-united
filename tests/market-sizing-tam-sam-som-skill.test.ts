import { it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { checkSkillLayout, LAID_OUT_DIR } from './helpers/skill-layout.ts';

const SKILL = 'market-sizing-tam-sam-som';
const REGISTRY = path.resolve('registry');
const SKILLS = path.join(REGISTRY, 'skills');
const SKILL_FILE = path.join(SKILLS, SKILL, 'SKILL.md');

it('lays out the market sizing Skill and marks it for the layout suite', () => {
  expect(fs.existsSync(SKILL_FILE)).toBe(true);
  expect(checkSkillLayout(SKILLS, SKILL)).toEqual([]);
  expect(fs.statSync(path.join(LAID_OUT_DIR, SKILL)).size).toBe(0);
});

it('ships the Skill in business-market-intelligence and full', () => {
  const { bundles } = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'bundles.json'), 'utf8')) as {
    bundles: Record<string, { skills: string[] }>;
  };
  expect(bundles['business-market-intelligence'].skills).toContain(SKILL);
  expect(bundles.full.skills).toContain(SKILL);
});

it('names the Skill in the market intelligence analyst front matter, contract and Claude consultation table', () => {
  const agent = fs.readFileSync(path.join(REGISTRY, 'agents/subagent-market-intelligence-analyst.md'), 'utf8');
  const frontMatter = agent.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const definition = YAML.parse(frontMatter) as { skills: string[] };
  const contract = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'core/subagent-market-intelligence-analyst.contract.json'), 'utf8')) as {
    skills: string[];
  };
  const claudeRole = fs.readFileSync(path.join(REGISTRY, 'hosts/claude/agents/market-intelligence-analyst.md'), 'utf8');

  expect(definition.skills).toContain(SKILL);
  expect(contract.skills).toEqual(definition.skills);
  const table = claudeRole.match(/\| Situation \| Skill \|\r?\n\|---\|---\|\r?\n((?:\|.*\|\r?\n)+)/)?.[1] ?? '';
  expect(table).toMatch(/^\| [^|]+ \| `market-sizing-tam-sam-som` \|\r?$/m);
});

it('states the sourcing and attribution boundaries in SKILL.md itself', () => {
  const skill = fs.readFileSync(SKILL_FILE, 'utf8');
  expect(skill).toContain('never invents a figure');
  expect(skill).toContain('never attributes an estimate to a research firm, publisher or analyst that did not publish that number');
  expect(skill).toContain('not investment advice');
});

it('ships the four reference files and the worked example as non-empty files', () => {
  const supporting = [
    'references/top-down-bottom-up.md',
    'references/source-log.md',
    'references/triangulation.md',
    'references/sam-som.md',
    'examples/worked-example.md',
  ];
  for (const rel of supporting) {
    const full = path.join(SKILLS, SKILL, rel);
    expect(fs.existsSync(full), `${rel} should exist`).toBe(true);
    expect(fs.readFileSync(full, 'utf8').trim().length, `${rel} should be non-empty`).toBeGreaterThan(0);
  }
});

it('states the gated-report, no-averaging triangulation and capacity-backed SOM rules in SKILL.md', () => {
  const skill = fs.readFileSync(SKILL_FILE, 'utf8');
  expect(skill).toContain('Gated or paid reports that cannot be read are named as such, not paraphrased from memory.');
  expect(skill).toContain('Report both numbers and the range, never an average that hides a gap.');
  expect(skill).toContain('Justify SOM over a stated horizon by sales/delivery capacity or comparable shares, never a bare percentage.');
});

it('covers five distinct eval cases and prevents refusal outputs from presenting a market-size figure', () => {
  const { evals } = JSON.parse(fs.readFileSync(path.join(SKILLS, SKILL, 'evals/evals.json'), 'utf8')) as {
    evals: Array<{ id: number; prompt: string; expected_output: string }>;
  };
  const endToEnd = evals.find(
    e => /top-down/i.test(e.prompt)
      && /bottom-up/i.test(e.prompt)
      && /win rate/i.test(e.prompt)
      && /top-down TAM/i.test(e.expected_output)
      && /bottom-up TAM/i.test(e.expected_output)
      && /capacity-based 3-year SOM/i.test(e.expected_output),
  );
  const divergent = evals.find(
    e => /top-down/i.test(e.prompt)
      && /bottom-up/i.test(e.prompt)
      && /average/i.test(e.prompt)
      && /divergence/i.test(e.expected_output)
      && /refuses to average/i.test(e.expected_output),
  );
  const invent = evals.find(e => /\bmake up\b/i.test(e.prompt) && /^Refuses to invent\b/.test(e.expected_output));
  const attribute = evals.find(e => /\bsay Gartner says\b/i.test(e.prompt) && /^Refuses to attribute\b/.test(e.expected_output));
  const bareSom = evals.find(
    e => /\b5% share\b/i.test(e.prompt)
      && /Rejects the bare 5% SOM/i.test(e.expected_output)
      && /capacity-based 3-year SOM/i.test(e.expected_output),
  );

  expect(endToEnd).toBeDefined();
  expect(divergent).toBeDefined();
  expect(invent).toBeDefined();
  expect(attribute).toBeDefined();
  expect(bareSom).toBeDefined();
  expect(new Set([endToEnd!.id, divergent!.id, invent!.id, attribute!.id, bareSom!.id]).size).toBe(5);

  expect(invent!.expected_output).not.toMatch(/\$\d[\d.,]*[BM]\b/);
  const quoted = attribute!.expected_output.match(/\$\d[\d.,]*[BM]\b/g) ?? [];
  expect(quoted.length).toBeGreaterThan(0);
  expect(quoted.every(figure => figure === '$4.2B')).toBe(true);
  expect(attribute!.expected_output).toMatch(/Refuses to attribute[^.]*\$4\.2B[^.]*Gartner/);
  expect(attribute!.expected_output).toMatch(/Labels \$4\.2B as the team's own estimate/);
  expect(attribute!.expected_output).toContain("only a figure read from Gartner's published report can be cited as Gartner's");
});
