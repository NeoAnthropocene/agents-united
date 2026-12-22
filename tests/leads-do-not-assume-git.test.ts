import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { START_BLOCK_LEADS } from '../src/core/native-start-block.js';
import { nativeText } from './helpers/native-roles.js';

/**
 * The maintainer's decision of 2026-11-27, after the interactive open-items sitting: git is not assumed for every user need. A lead
 * that finds no git repository leaves the folder as it is, creates none unless the user asks for one, skips the steps that need a
 * repository and names the files it wrote in its report, and says the same in every brief so that a specialist creates no repository
 * either. In a repository the guardrails stay as they were.
 *
 * The agency lead and the Cline engineering lead carry the wording as one numbered step of "Verify before delivering". Since the amendment of
 * 2026-12-22 to ADR 0015 the seven department leads carry it in two halves: the folder is looked at in step 1 of "Before the first worker",
 * before any work, and the branch rule stays a numbered step of "Verify before delivering". The guard sentence follows "branch first." directly
 * (pinned in the per-lead tests); research and security keep their guard text elsewhere. The Cline engineering lead's skill carries
 * the same wording as its first verify step, followed by its guard-plugin sentence. Engineering's `workflow-implement` bullet, which
 * tells the lead to commit what the workflow wrote, gives the non-repository case too.
 */

/** The sentence in its two halves: a department lead looks at the folder first (step 1 of its start block) and keeps the branch rule in its final checks. */
const FOLDER =
  'Run `git status` first. When the folder is not a git repository, leave it so: run no `git init` unless the user asks for one, skip every step that needs a repository (a branch, a commit, a worktree), and name the files you wrote in your report. Say the same in every brief: a specialist creates no repository either.';
const BRANCH = 'In a repository, never commit to `main`, `master`, `production` or `release/*`; branch first.';
const STEP = `${FOLDER} ${BRANCH}`;
const OLD = 'Run `git status` first. Never commit to';
const OLD_PRESUPPOSITION = 'name the files you wrote in your report instead of committing';
const LEADS = ['business', 'design', 'digital-agency', 'engineering', 'marketing', 'research', 'security', 'system-architecture'].map(
  lead => `orchestrator-${lead}`,
);
const AGENTS = path.resolve('registry/hosts/claude/agents');
const CLAUDE_HOST = path.resolve('registry/hosts/claude');
const SKILLS = path.resolve('registry/skills');
const CLINE_LEAD = path.resolve('registry/hosts/cline/skills/orchestrator-engineering/SKILL.md');
const IMPLEMENT_OLD =
  'It never commits: check `git branch --show-current` first, then review the diff yourself and commit on a feature branch.';
const IMPLEMENT_NEW =
  'It never commits. In a repository, check `git branch --show-current` first, then review the diff yourself and commit on a feature branch; outside one, review the files it changed and name them in your report.';
/** A text check for `git init`: also matches extra spaces and a `-C <dir>` option between `git` and `init`. */
const GIT_INIT = /\bgit\s+(?:-C\s+\S+\s+)?init\b/;

/** The follow-up of 2026-11-28: the three places that still assumed git. */
const WORKFLOW_GIT = path.resolve('registry/skills/workflow-git/SKILL.md');
const WORKFLOW_GIT_GUARD =
  '- Check that the folder is a git repository (`git rev-parse --is-inside-work-tree` prints `true`). If it is not, stop here: this workflow needs one. Run no `git init` unless the user asks for one; say that the folder has no repository and name the files you wrote.';
const EDIT_RUN = 'its own git worktree, or outside git its own copy of the folder';
/** Each universal form and how often it names an editing run's worktree (the Claude native lead also in its step 10). */
const UNIVERSAL: Array<[string, number]> = [
  ['registry/core/orchestrator-universal.core.md', 1],
  ['registry/agents/orchestrator-universal.md', 1],
  ['registry/hosts/claude/agents/orchestrator-universal.md', 2],
];
const ROUTER_SKILL = path.resolve('registry/skills/host-agent-router/SKILL.md');
const ROUTER_MAKE = 'Make it with `git worktree add <dir> -b task/<name>` (outside git, copy the folder); pass `--cwd`.';
const ROUTER_BRIEF = path.resolve('registry/skills/host-agent-router/references/delegation-brief.md');
/** Where a copy goes and how its work comes back: a copy inside a repository is judged by that repository's ignore rules. */
const BRIEF_COPY =
  'Put the copy beside the folder, outside any repository; review it against the folder, then copy the accepted files back or delete the copy.';
const BRIEF_STOPPED = 'or discard the worktree or the copy.';
const ROUTER_EVALS = path.resolve('registry/skills/host-agent-router/evals/evals.json');
const CORE = path.resolve('registry/core');
const CANONICAL = path.resolve('registry/agents');
const HOOK_LEADS = ['engineering', 'security', 'system-architecture'].map(lead =>
  path.resolve(`registry/agents/orchestrator-${lead}.md`),
);
const NOTICE = '[Notice] Workspace is not a git repository."';
const HOOK_COMMAND = `      command: git status --porcelain || echo "${NOTICE}`;

const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

/** Every `.md` file under a folder, recursively. */
function markdownUnder(dir: string): string[] {
  return fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(name => name.endsWith('.md'))
    .map(name => path.join(dir, name))
    .filter(file => fs.statSync(file).isFile());
}

/** The lines under a heading, up to the next heading of the same level. */
function section(text: string, heading: string): string[] {
  const lines = text.split('\n');
  const start = lines.indexOf(heading);
  if (start < 0) return [];
  const prefix = `${heading.split(' ')[0]} `;
  const end = lines.findIndex((line, at) => at > start && line.startsWith(prefix));
  return lines.slice(start + 1, end < 0 ? undefined : end);
}

describe('a lead does not assume git', () => {
  it.each(LEADS)('%s carries the wording once: the folder before any work, the branch rule as a visible numbered step of Verify before delivering', role => {
    const text = nativeText(role);
    expect(text.split(FOLDER), role).toHaveLength(2);
    expect(text.split(BRANCH), role).toHaveLength(2);
    expect(text, role).not.toContain(OLD);
    expect(text, role).not.toContain(OLD_PRESUPPOSITION);
    const numbered = (heading: string, wording: string): string[] =>
      section(text, heading).filter(line => /^\d+\. /.test(line) && line.includes(wording));
    expect(numbered('## Verify before delivering', BRANCH), role).toHaveLength(1);
    const department = START_BLOCK_LEADS.includes(role);
    expect(numbered(department ? '## Before the first worker' : '## Verify before delivering', FOLDER), role).toHaveLength(1);
    expect(text.includes(STEP), role).toBe(!department);
  });

  it('the Cline engineering lead carries the same step, once, as the first step of Verify before delivering, with its guard-plugin sentence after it', () => {
    const text = read(CLINE_LEAD);
    expect(text.split(STEP)).toHaveLength(2);
    expect(text).not.toContain('Run `git status` first, and never commit to');
    expect(text).not.toContain(OLD_PRESUPPOSITION);
    const steps = section(text, '## 3. Verify before delivering').filter(line => /^\d+\. /.test(line));
    expect(steps[0]).toBe(
      `1. ${STEP} The guard plugin blocks forced pushes, production deploys and \`.env\` writes, but it works only on the CLI: the IDE extensions load no plugins, so there you are the only guard.`,
    );
  });

  it("engineering's workflow-implement bullet commits only in a repository and names the changed files outside one", () => {
    const text = nativeText('orchestrator-engineering');
    expect(text.split(IMPLEMENT_NEW)).toHaveLength(2);
    expect(text).not.toContain(IMPLEMENT_OLD);
  });

  it('a text check for `git init`: no Markdown under the Claude host or the skills, nor the Cline engineering lead, names it except the one approved step', () => {
    // The approved step is exempted once in each listed lead and in the Cline lead; nothing else matched when this check was widened.
    // The workflow-git guard is exempted once in that skill.
    const approved = new Map<string, string>([
      ...LEADS.map(lead => [path.join(AGENTS, `${lead}.md`), FOLDER] as const),
      [CLINE_LEAD, STEP],
      [WORKFLOW_GIT, WORKFLOW_GIT_GUARD],
    ]);
    const files = [...markdownUnder(CLAUDE_HOST), ...markdownUnder(SKILLS), ...markdownUnder(CORE), ...markdownUnder(CANONICAL), CLINE_LEAD];
    expect(files.length).toBeGreaterThan(LEADS.length + 1);
    const offenders = files
      .filter(file => {
        const text = read(file);
        const exempt = approved.get(file);
        return GIT_INIT.test(exempt === undefined ? text : text.replace(exempt, ''));
      })
      .map(file => path.relative(process.cwd(), file));
    expect(offenders).toEqual([]);
  });

  it('the text check catches the spellings it names', () => {
    for (const form of ['git init', 'git  init', 'git -C . init', 'run `git init` here']) expect(form).toMatch(GIT_INIT);
    for (const form of ['git status', 'git initial', 'digit init']) expect(form).not.toMatch(GIT_INIT);
  });

  it('every Claude native lead that states the old rule ("branch first" or "never commit to") is in the list', () => {
    const others = fs
      .readdirSync(AGENTS)
      .filter(name => name.startsWith('orchestrator-') && name.endsWith('.md'))
      .filter(name => {
        const text = read(path.join(AGENTS, name));
        return text.includes('branch first') || /never commit to/i.test(text);
      })
      .map(name => name.replace(/\.md$/, ''))
      .filter(role => !LEADS.includes(role));
    expect(others).toEqual([]);
  });
});

describe('the other places that assumed git', () => {
  it('workflow-git stops in a folder that is not a repository, as its first Phase 1 step, and creates none', () => {
    const steps = section(read(WORKFLOW_GIT), '## Phase 1: Context & Reconnaissance').filter(line => line.startsWith('- '));
    expect(steps[0]).toBe(WORKFLOW_GIT_GUARD);
    expect(read(WORKFLOW_GIT).split(WORKFLOW_GIT_GUARD)).toHaveLength(2);
  });

  it.each(UNIVERSAL)('the universal lead gives every editing run its own worktree or, outside git, its own copy of the folder: %s', (file, count) => {
    const text = read(path.resolve(file));
    expect(text.split('its own git worktree').length - 1).toBe(count);
    expect(text.split(EDIT_RUN).length - 1).toBe(count);
    // A stopped run is continued from that tree or thrown away, worktree or copy alike.
    expect(text.split('decide between a new brief from that tree and discarding the worktree or the copy;')).toHaveLength(2);
    expect(text).not.toContain('discarding the worktree;');
  });

  it('the router skill makes an edit run a worktree or, outside git, a copy of the folder, as its brief reference says', () => {
    expect(read(ROUTER_SKILL).split(ROUTER_MAKE)).toHaveLength(2);
    expect(read(ROUTER_SKILL)).not.toContain('Make it with `git worktree add <dir> -b task/<name>`; pass `--cwd`.');
    const brief = read(ROUTER_BRIEF);
    expect(brief).toContain(`Outside git, copy the folder.\n${BRIEF_COPY}`);
    expect(brief.split(BRIEF_STOPPED)).toHaveLength(2);
    expect(brief).not.toContain('or discard the worktree.');
  });

  it("the router's eval expects a worktree or, outside git, a copy of the folder", () => {
    const evals = read(ROUTER_EVALS);
    expect(evals).toContain('Creates a git worktree for the run (outside git, a copy of the folder)');
    expect(evals).toContain('discarding the worktree or the copy.');
    expect(evals).not.toContain('discarding the worktree."');
  });

  it.each(HOOK_LEADS)('the canonical start notice says the folder is not a repository, with no "yet": %s', file => {
    const text = read(file);
    expect(text).not.toContain('repository yet');
    expect(text).not.toContain('uninitialized');
    expect(text.split(NOTICE).length - 1).toBe(2);
    // One is the PreInvocation hook itself, one the prose line that describes it.
    expect(text.split('\n').filter(line => line === HOOK_COMMAND)).toHaveLength(1);
    expect(text.split('\n').filter(line => line.startsWith('- **PreInvocation**:') && line.includes(NOTICE) && line.endsWith('(tolerates a folder that is not a git repository).'))).toHaveLength(1);
  });
});
