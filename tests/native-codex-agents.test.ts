import fs from 'node:fs';
import path from 'node:path';
import yaml from 'yaml';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadToolPolicy } from '../src/core/host-profile.js';
import { CODEX_FLOOR_MARKERS, checkFloor, syncFloor } from '../src/core/native-floor.js';
import { RegistryResolver } from '../src/core/registry.js';
import { loadSemanticCore } from '../src/core/semantic-core.js';
import type { SemanticCore } from '../src/core/types.js';

/**
 * ADR 0156 — the authored Codex texts: four specialists and the lead Skill. Their Contract Floor block is generated
 * (regenerate with `UPDATE_NATIVE=1 npx vitest run tests/native-codex-agents.test.ts`).
 */

interface TextSpec {
  name: string;
  stem: string;
  file: string;
}

const registry = path.resolve('registry');
const role = (name: string): TextSpec => ({ name, stem: `subagent-${name}`, file: path.join(registry, `hosts/codex/agents/${name}.md`) });
const LEAD: TextSpec = { name: 'software-engineering-lead', stem: 'orchestrator-engineering', file: path.join(registry, 'hosts/codex/skills/software-engineering-lead/SKILL.md') };
const ROLES = ['backend-architect', 'code-reviewer', 'frontend-architect', 'repo-index'].map(role);
const TEXTS = [...ROLES, LEAD];

const codexTools = new Set(loadToolPolicy(registry, 'codex').catalog.map(tool => tool.name));
const claudeTools = loadToolPolicy(registry, 'claude').catalog.map(tool => tool.name).filter(name => !codexTools.has(name));
const antigravityTools = loadToolPolicy(registry, 'antigravity').catalog.map(tool => tool.name).filter(name => !codexTools.has(name) && name.includes('_'));
const FOREIGN_PATHS = ['.claude/', '.claude\\', 'CLAUDE.md', 'CLAUDE_', '.agents/agents', '.agents/rules', '.agents/workflows', '.gemini', 'GEMINI.md'];
const registrySkills = new Set(fs.readdirSync(path.join(registry, 'skills')));

let cores: Map<string, SemanticCore>;
let bundleSkills: Set<string>;

beforeAll(async () => {
  cores = await loadSemanticCore(registry);
  bundleSkills = new Set((await new RegistryResolver().resolve('software-engineering')).skills);
  if (process.env.UPDATE_NATIVE === '1') {
    for (const spec of TEXTS.filter(entry => fs.existsSync(entry.file))) {
      fs.writeFileSync(spec.file, syncFloor(fs.readFileSync(spec.file, 'utf8'), cores.get(spec.stem)!, CODEX_FLOOR_MARKERS));
    }
  }
});

/** What is wrong with one authored text; empty when it is fine. */
function problemsOf(source: string, spec: TextSpec): string[] {
  const text = source.replace(/\r\n/g, '\n');
  const problems = checkFloor(text, cores.get(spec.stem)!, CODEX_FLOOR_MARKERS);
  const front = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!front) return [...problems, 'no frontmatter'];
  const meta = yaml.parse(front[1]) as Record<string, unknown>;
  if (Object.keys(meta).sort().join() !== 'description,name') problems.push(`frontmatter keys: ${Object.keys(meta).join()}`);
  if (meta.name !== spec.name) problems.push(`name: ${String(meta.name)}`);
  if (spec.name === LEAD.name && !String(meta.description).startsWith('For OpenAI Codex')) problems.push('the description does not begin with "For OpenAI Codex"');

  const own = text.slice(0, text.indexOf(CODEX_FLOOR_MARKERS.start)) + text.slice(text.indexOf(CODEX_FLOOR_MARKERS.end) + CODEX_FLOOR_MARKERS.end.length);
  const ticked = [...own.matchAll(/`\$?([^`\n]+)`/g)].map(match => match[1]);
  for (const tool of [...claudeTools, ...antigravityTools]) if (ticked.includes(tool)) problems.push(`foreign tool: ${tool}`);
  for (const word of [/\bAskUserQuestion\b/, /\bSendMessage\b/, /\bSubagentHandback\b/, /\bsubagent_type\b/, /\bTodoWrite\b/, /\binvoke_subagent\b/]) if (word.test(own)) problems.push(`foreign tool: ${word.source}`);
  for (const foreign of FOREIGN_PATHS) if (own.includes(foreign)) problems.push(`foreign path: ${foreign}`);
  if (text.includes('role-session')) problems.push('names role-session');

  // A Skill is named in code marks, as `$name`, or in a "Situation | Skill" table.
  const named = new Set([...ticked.filter(token => registrySkills.has(token)), ...[...own.matchAll(/\$([a-z][a-z0-9-]+)/g)].map(match => match[1])]);
  let inSkillTable = false;
  for (const line of own.split('\n')) {
    if (/^\|\s*Situation.*\bSkill/.test(line)) inSkillTable = true;
    else if (!line.startsWith('|')) inSkillTable = false;
    else if (inSkillTable) for (const match of line.matchAll(/`\$?([a-z][a-z0-9-]+)`/g)) named.add(match[1]);
  }
  for (const skill of named) if (skill !== LEAD.name && !bundleSkills.has(skill)) problems.push(`not a Skill of the Bundle: ${skill}`);
  return problems;
}

describe('the checks themselves', () => {
  const sample = (spec: TextSpec, description: string, extra: string): string =>
    syncFloor(`---\nname: ${spec.name}\ndescription: ${description}\n---\n\n${CODEX_FLOOR_MARKERS.start}\n${CODEX_FLOOR_MARKERS.end}\n\n${extra}\n`, cores.get(spec.stem)!, CODEX_FLOOR_MARKERS);

  it('pass a good text', () => {
    const [first, second] = [...bundleSkills].filter(skill => skill !== 'role-session');
    expect(problemsOf(sample(LEAD, 'For OpenAI Codex. Leads.', `Use \`${first}\` and $${second} with \`apply_patch\`.`), LEAD)).toEqual([]);
    expect(problemsOf(sample(ROLES[1], 'Reviews.', 'Read the diff with `Bash`.'), ROLES[1])).toEqual([]);
  });

  it.each([
    ['a Claude tool', 'Call `AskUserQuestion`.'],
    ['an Antigravity tool', 'Call `invoke_subagent`.'],
    ['a Claude path', 'See .claude/agents.'],
    ['an Antigravity path', 'See `.agents/rules`.'],
    ['role-session', 'Use `role-session`.'],
    ['a Skill outside the Bundle', 'Use $no-such-skill.'],
  ])('report %s', (_label, extra) => {
    expect(problemsOf(sample(ROLES[1], 'Reviews.', extra), ROLES[1])).not.toEqual([]);
  });

  it('report a lead description for another harness and a third frontmatter key', () => {
    expect(problemsOf(sample(LEAD, 'Leads.', ''), LEAD)).not.toEqual([]);
    expect(problemsOf(sample(ROLES[1], 'Reviews.\nmodel: x', ''), ROLES[1])).not.toEqual([]);
  });
});

/** Red until the authored Codex texts are in the registry. */
describe('the native Codex roster', () => {
  it('ships the four specialists and the lead Skill, and nothing else', () => {
    expect(fs.readdirSync(path.join(registry, 'hosts/codex/agents')).sort()).toEqual(ROLES.map(spec => `${spec.name}.md`));
    expect(fs.readdirSync(path.join(registry, 'hosts/codex/skills'))).toEqual([LEAD.name]);
  });

  it.each(TEXTS)('$name: floor, frontmatter and Codex words only', spec => {
    expect(problemsOf(fs.readFileSync(spec.file, 'utf8'), spec)).toEqual([]);
  });
});
