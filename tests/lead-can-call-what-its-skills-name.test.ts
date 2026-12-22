import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { inspectNativeAgent } from '../src/core/native-guard.js';
import { KNOWN_BUILTIN_TOOLS } from '../src/core/known-tools.js';
import { nativeText, NATIVE_ROLES } from './helpers/native-roles.js';

/**
 * A Skill that tells a lead to call a tool which the lead's file withholds leaves the lead with nothing to call: on 2026-12-22 a lead loaded a
 * Skill, searched for the session tool it names and found none, because the lead's `tools` line did not name it. So each tool that a Skill of
 * a lead's Bundle names in a code span must be one the lead can call: a built-in it holds, or a server tool it names or sees (ADR 0112).
 */
/** The desktop app's session tools, which a Skill may write without the server. */
const SHORT_NAMES: Record<string, string> = {
  start_session: 'mcp__ccd_session__start_session',
  list_sessions: 'mcp__ccd_session_mgmt__list_sessions',
  archive_session: 'mcp__ccd_session_mgmt__archive_session',
  send_message: 'mcp__ccd_session_mgmt__send_message',
};
const toolsNamed = (skill: string): string[] => [...new Set([...skill.matchAll(/`(mcp__[\w-]+?__[\w-]+|[A-Z][A-Za-z]+|[a-z]+_[a-z_]+)(?:\([^`]*\))?`/g)].map(match => SHORT_NAMES[match[1]!] ?? match[1]!))]
  .filter(name => name.startsWith('mcp__') || KNOWN_BUILTIN_TOOLS.includes(name));

const withheld = (agentText: string, skill: string): string[] => {
  const facts = inspectNativeAgent(agentText);
  const held = facts.tools.map(tool => tool.split('(')[0]!);
  return toolsNamed(skill).filter(name => !(held.includes(name) || (name.startsWith('mcp__') && (facts.seesAllServers || held.some(entry => name.startsWith(`${entry}__`))))));
};

/** A Skill may name a tool for other roles; each entry says where the Skill itself says so. */
const FOR_OTHER_ROLES: Record<string, { tools: string[]; says: string }> = {
  'design-artifact-publishing': { tools: ['Artifact'], says: 'For any role that holds the `Artifact` tool' },
};

const bundles = Object.values((JSON.parse(fs.readFileSync('registry/bundles.json', 'utf8')) as { bundles: Record<string, { skills?: string[] }> }).bundles);
const skillText = (name: string): string | undefined => {
  const file = path.join('registry', 'skills', name, 'SKILL.md');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;
};
/** Every Bundle that names the lead, `full` included: there it can load the Skills of all domains. */
const skillsOf = (lead: string): string[] => [...new Set(bundles.filter(bundle => new RegExp(`"${lead}(\\.md)?"`).test(JSON.stringify(bundle))).flatMap(bundle => bundle.skills ?? []))].filter(name => skillText(name) !== undefined);

describe('a lead can call every tool that a Skill of its Bundle names', () => {
  const leads = NATIVE_ROLES.filter(entry => entry.coordinator).map(entry => entry.role);

  it.each(leads)('%s', lead => {
    const problems = skillsOf(lead).flatMap(name => withheld(nativeText(lead), skillText(name)!).filter(tool => !FOR_OTHER_ROLES[name]?.tools.includes(tool)).map(tool => `${name}: ${tool}`));
    expect(problems).toEqual([]);
  });

  it('looks at real Bundles and real tool names', () => {
    expect(leads.filter(lead => skillsOf(lead).length > 0).length).toBeGreaterThan(7);
    expect(leads.flatMap(skillsOf).flatMap(name => toolsNamed(skillText(name)!)).length).toBeGreaterThan(20);
  });

  it('keeps an exception only while the Skill says that it is for the roles that hold the tool', () => {
    for (const [name, entry] of Object.entries(FOR_OTHER_ROLES)) expect(skillText(name), name).toContain(entry.says);
  });

  it('would have caught the session tool: a `tools` line withholds it, the committed lead does not', () => {
    const skill = 'Call `mcp__ccd_session__start_session`, then `Read` the note.';
    expect(withheld('---\nname: x\ntools: Agent(a), Read, mcp__github\n---\n', skill)).toEqual(['mcp__ccd_session__start_session']);
    expect(withheld('---\nname: x\ntools: Read, mcp__ccd_session\n---\n', skill)).toEqual([]);
    expect(withheld('---\nname: x\ntools: Agent(a), Read, mcp__github\n---\n', 'Call `start_session` with a brief.')).toEqual(['mcp__ccd_session__start_session']);
    expect(withheld(nativeText('orchestrator-engineering'), skill)).toEqual([]);
  });

  it('sees a built-in tool that a lead denies', () => {
    expect(withheld(nativeText('orchestrator-security'), 'Read the page with `WebFetch`.')).toEqual(['WebFetch']);
  });
});
