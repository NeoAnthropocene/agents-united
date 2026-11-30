import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import { ClaudeProjector } from '../src/core/claude-projector.ts';
import { companionPathRule, renderSkillFallback } from '../src/core/skill-fallback.ts';
import { validateSkillKeys } from '../src/core/skill-keys.ts';
import { checkSkillLayout, LAID_OUT_DIR } from './helpers/skill-layout.ts';

/**
 * Plan 053 KEY-5 — path scoping of stack-specific Skills (ADR 0087 `activation.paths`), batch 1. A Skill is scoped only when it is about
 * one file family and a user has no need of it before such a file exists. Only the frontmatter changes: the Claude projection's body is
 * compared with the canonical body below, and the commit diff touches the frontmatter only. Whether a Host really scopes by these paths is unverified
 * (release gate "Host claims"); these tests pin the projections only.
 */

const SKILLS = path.resolve('registry/skills');
const BATCH: Record<string, string[]> = {
  'terraform-test-patterns': ['**/*.tf', '**/*.tftest.hcl', '**/*.tfmock.hcl'],
  'react-best-practices': ['**/*.jsx', '**/*.tsx'],
};

const read = (name: string): string => fs.readFileSync(path.join(SKILLS, name, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
const split = (raw: string): { meta: Record<string, unknown>; body: string } => {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw)!;
  return { meta: YAML.parse(match[1]) as Record<string, unknown>, body: match[2] };
};

describe.each(Object.entries(BATCH))('path scoping of %s (KEY-5 batch 1)', (name, globs) => {
  const canonical = `skills/${name}/SKILL.md`;

  it('declares exactly these activation.paths and no other host-neutral key, and passes the key validator and the layout gate', () => {
    const { meta } = split(read(name));
    expect(meta.activation).toEqual({ paths: globs });
    for (const key of ['invocation', 'tools', 'arguments', 'argumentHint', 'run', 'liveContext']) expect(Object.hasOwn(meta, key), key).toBe(false);
    expect(validateSkillKeys(meta)).toEqual([]);
    // The layout gate (ADR 0040) holds a Skill once it is laid out; laying one out rewrites its description and adds evals, a change of
    // meaning this slice does not make. A batch Skill that is laid out must pass it; one that is not stays on the gate's to-do list.
    if (fs.existsSync(path.join(LAID_OUT_DIR, name))) expect(checkSkillLayout(SKILLS, name)).toEqual([]);
  });

  it('projects to Claude Code with `paths` and leaves the body as it was', () => {
    const raw = read(name);
    const projected = ClaudeProjector.renderSkill(raw, canonical).content.replace(/\r\n/g, '\n');
    const { meta, body } = split(projected);
    expect(meta.paths).toEqual(globs);
    expect(meta.activation).toBeUndefined();
    // The projection adds its managed marker as the first body line; everything after it is the canonical body.
    expect(body.replace(/^<!-- managed-by: agents-united[^\n]*-->\n/, '').trim()).toBe(split(raw).body.trim());
  });

  it('gives Cline and Antigravity the Host note and a companion rule naming the same globs', () => {
    const { content, features } = renderSkillFallback(read(name), canonical);
    expect(features).toEqual(['activation.paths']);
    expect(content).toContain('## Host notes');
    expect(split(content).meta.activation).toBeUndefined();
    for (const glob of globs) expect(content).toContain(glob);
    const cline = companionPathRule(name, globs, 'cline');
    expect(cline.relPath).toBe(`.cline/rules/skill-${name}-activation.md`);
    expect(YAML.parse(/^---\n([\s\S]*?)\n---/.exec(cline.content)![1])).toEqual({ paths: globs });
    const antigravity = companionPathRule(name, globs, 'antigravity');
    expect(antigravity.content).toContain('trigger: glob');
    expect(antigravity.content).toContain(`globs: "${globs.join(',')}"`);
  });
});
