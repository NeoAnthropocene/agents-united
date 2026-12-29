/**
 * A Skill with `context: fork` starts a worker when it is run, and no `Agent` hook sees that start. So a fork that a model can start must
 * name an agent type of the lead's team, or a model must not be able to start it (`disable-model-invocation: true`, a person types it).
 */
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import YAML from 'yaml';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InstallEngine } from '../src/core/installer.js';

const LEAD = 'orchestrator-agent-factory';
const TYPED = ['author-bundle', 'author-contract', 'author-rule', 'author-skill', 'author-workflow'];
const frontmatter = (text: string): Record<string, unknown> => YAML.parse(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)![1]!) as Record<string, unknown>;

/** The agent types that the team guard of the lead's installed role file lets through. */
function teamOf(role: string): string[] {
  const hooks = frontmatter(role).hooks as { PreToolUse: Array<{ hooks: Array<{ args?: string[] }> }> };
  const args = hooks.PreToolUse.flatMap(group => group.hooks).find(hook => hook.args?.some(arg => arg.includes('team')))?.args ?? [];
  return args.slice(1).filter(arg => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(arg));
}

describe('the forked Skills that agent-factory installs for Claude', () => {
  let root: string;
  const entries = new Map<string, Record<string, unknown>>();
  let team: string[] = [];
  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'au-forked-entries-'));
    await new InstallEngine().install('agent-factory', { targetDir: path.join(root, '.claude/.agents-universe'), method: 'copy', fanout: ['claude'], nativeLane: true });
    const skills = path.join(root, '.claude/skills');
    for (const name of await fs.readdir(skills)) entries.set(name, frontmatter(await fs.readFile(path.join(skills, name, 'SKILL.md'), 'utf8')));
    team = teamOf(await fs.readFile(path.join(root, `.claude/agents/${LEAD}.md`), 'utf8'));
  }, 120_000);
  afterAll(async () => { await fs.remove(root); });

  it('reads the lead team from the installed guard', () => {
    expect(team).toContain('factory-builder');
    expect(team).not.toContain('general-purpose');
  });

  it('has no fork that a model can start with an agent type outside the team', () => {
    const open = [...entries].filter(([, meta]) => meta.context === 'fork' && meta['disable-model-invocation'] !== true
      && !team.includes(String(meta.agent ?? 'general-purpose'))).map(([name]) => name);
    expect(open).toEqual([]);
  });

  it.each(TYPED)('%s is a fork that only a person can start', name => {
    expect(entries.get(name)).toMatchObject({ context: 'fork', 'disable-model-invocation': true });
    expect(entries.get(name)).not.toHaveProperty('user-invocable');
  });
});
