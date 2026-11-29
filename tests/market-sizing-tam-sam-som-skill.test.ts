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

it('has evals for refusing to invent a figure and refusing to misattribute an estimate', () => {
  const { evals } = JSON.parse(fs.readFileSync(path.join(SKILLS, SKILL, 'evals/evals.json'), 'utf8')) as {
    evals: Array<{ id: number; prompt: string; expected_output: string }>;
  };
  const invent = evals.find(e => /\bmake up\b/i.test(e.prompt) && /^Refuses to invent\b/.test(e.expected_output));
  const attribute = evals.find(e => /\bsay Gartner says\b/i.test(e.prompt) && /^Refuses to attribute\b/.test(e.expected_output));
  expect([invent?.id, attribute?.id].every(id => typeof id === 'number')).toBe(true);
  expect(new Set([invent?.id, attribute?.id]).size).toBe(2);
});
