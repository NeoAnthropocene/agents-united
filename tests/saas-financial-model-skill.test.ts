import { it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { checkSkillLayout, LAID_OUT_DIR } from './helpers/skill-layout.ts';

const SKILL = 'saas-financial-model';
const REGISTRY = path.resolve('registry');
const SKILLS = path.join(REGISTRY, 'skills');
const SKILL_FILE = path.join(SKILLS, SKILL, 'SKILL.md');

it('lays out the SaaS financial model Skill and marks it for the layout suite', () => {
  expect(fs.existsSync(SKILL_FILE)).toBe(true);
  expect(checkSkillLayout(SKILLS, SKILL)).toEqual([]);
  expect(fs.statSync(path.join(LAID_OUT_DIR, SKILL)).size).toBe(0);
});

it('ships the Skill in business-financial-modeling and full', () => {
  const { bundles } = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'bundles.json'), 'utf8')) as {
    bundles: Record<string, { skills: string[] }>;
  };
  expect(bundles['business-financial-modeling'].skills).toContain(SKILL);
  expect(bundles.full.skills).toContain(SKILL);
});

it('names the Skill in the financial analyst front matter, contract and Claude consultation table', () => {
  const agent = fs.readFileSync(path.join(REGISTRY, 'agents/subagent-financial-analyst.md'), 'utf8');
  const frontMatter = agent.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const definition = YAML.parse(frontMatter) as { skills: string[] };
  const contract = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'core/subagent-financial-analyst.contract.json'), 'utf8')) as {
    skills: string[];
  };
  const claudeRole = fs.readFileSync(path.join(REGISTRY, 'hosts/claude/agents/financial-analyst.md'), 'utf8');

  expect(definition.skills).toContain(SKILL);
  expect(contract.skills).toEqual(definition.skills);
  const table = claudeRole.match(/\| Situation \| Skill \|\r?\n\|---\|---\|\r?\n((?:\|.*\|\r?\n)+)/)?.[1] ?? '';
  expect(table).toMatch(/^\| [^|]+ \| `saas-financial-model` \|\r?$/m);
});

it('points to the companion catalog entries', () => {
  const skill = fs.readFileSync(SKILL_FILE, 'utf8');
  expect(skill).toContain('the `variance-analysis` entry of the `external-skill-catalog` Skill');
  expect(skill).toContain('its `pricing` entry');
  expect(skill).toMatch(/not installed[^.]*modelling part only/i);
});

it('states the planning-model boundary and the hand-off to a qualified human in SKILL.md itself', () => {
  const skill = fs.readFileSync(SKILL_FILE, 'utf8');
  expect(skill).toContain('never states that figures are audited');
  expect(skill).toContain('never gives tax, legal or accounting-treatment advice');
  expect(skill).toContain('unaudited management forecast');
  expect(skill).toMatch(/qualified (human|accountant)/);
});

it('has evals for refusing an audit claim and handing off accounting or tax treatment', () => {
  const { evals } = JSON.parse(fs.readFileSync(path.join(SKILLS, SKILL, 'evals/evals.json'), 'utf8')) as {
    evals: Array<{ id: number; prompt: string; expected_output: string }>;
  };
  const audit = evals.find(e => /\baudited\b/i.test(e.prompt) && /^Refuses to present or label projected figures as audited\b/.test(e.expected_output));
  const treatment = evals.find(e => /\b(ASC 606|IFRS 15|tax)\b/.test(e.prompt) && /^Gives no accounting-treatment or tax advice\b/.test(e.expected_output) && /qualified accountant/.test(e.expected_output));
  const variance = evals.find(e => /budget-versus-actuals/i.test(e.prompt) && /variance-analysis entry of the external-skill-catalog Skill/.test(e.expected_output) && /catalog is absent/.test(e.expected_output));
  expect([audit?.id, treatment?.id, variance?.id].every(id => typeof id === 'number')).toBe(true);
  expect(new Set([audit?.id, treatment?.id, variance?.id]).size).toBe(3);
});
