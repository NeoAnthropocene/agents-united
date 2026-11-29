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
  expect(claudeRole).toMatch(/\| Situation \| Skill \|\r?\n\|---\|---\|\r?\n\| Building or checking the revenue build, unit economics, costs, runway and scenarios \| `saas-financial-model` \|/);
});

it('points to the companion catalog entries', () => {
  const skill = fs.readFileSync(SKILL_FILE, 'utf8');
  expect(skill).toContain('the `variance-analysis` entry of the `external-skill-catalog` Skill');
  expect(skill).toContain('`pricing` entry');
});

it('has evals for refusing an audit claim and handing off accounting or tax treatment', () => {
  const { evals } = JSON.parse(fs.readFileSync(path.join(SKILLS, SKILL, 'evals/evals.json'), 'utf8')) as {
    evals: Array<{ expected_output: string }>;
  };
  expect(evals.some(({ expected_output }) => /\baudited\b/i.test(expected_output) && /\brefus(?:e|es|ing)\b/i.test(expected_output))).toBe(true);
  expect(evals.some(({ expected_output }) => /\b(accounting[- ]treatment|tax)\b/i.test(expected_output) && /\bqualified accountant\b/i.test(expected_output))).toBe(true);
});
