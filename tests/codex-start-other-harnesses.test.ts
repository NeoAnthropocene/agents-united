import { describe, expect, it } from 'vitest';
import { ADD_ANTIGRAVITY, ADD_CLAUDE, ADD_CODEX, useHarnesses } from './helpers/fake-harness.js';

/**
 * `agents start` for Claude Code and Antigravity: the arguments that their program receives. The literals were taken from the program
 * as it was before `agents start` learned Codex, and hold with the Codex package beside them too.
 */

const box = useHarnesses();
const TASK = 'fix the "login" of $USER at 100%\nthen - run the tests';

/** What the one session of `program` was given, with the project folder written as <project>. */
function received(program: 'claude' | 'agy', args: readonly string[]): string[] {
  box.forget();
  const run = box.agents(args);
  expect(run.status, run.all).toBe(0);
  expect(box.sessions().map(call => call.program)).toEqual([program]);
  const [session] = box.sessions();
  expect(session!.cwd).toBe(box.dir);
  return session!.args.map(arg => arg.split(box.dir).join('<project>'));
}

const CLAUDE = (task: string): string[] => [
  '--agent',
  'orchestrator-engineering',
  '--add-dir=<project>',
  [
    'You are coordinating the "software-engineering" team in Agents Universe.',
    'Read your coordinator role definition at ".claude/agents/orchestrator-engineering.md" before acting. Specialist roles are discoverable by name and description from the projected definitions in ".claude/agents/" (there is no host-neutral team manifest in this workspace).',
    'If your coordinator definition has a section named "The first message", follow it in your first message, before anything else.',
    'Delegation on this host works by description: in an ordinary Claude Code session you name a specialist and Claude picks the matching definition from ".claude/agents/". This session was started with `claude --agent orchestrator-engineering`, so your own projected coordinator definition runs on the main thread and the real `Agent(...)` allowlist in its frontmatter is what bounds the specialists you may delegate to - send work only to those exact agent type names.',
    'Use specialist roles only when necessary.',
    'Before installing any recommended addon, explain the requirement to the user and request explicit confirmation to run: agents add <addon> -t claude -y.',
    'Deployment note: this bundle is already projected natively for this workspace - roles in ".claude/agents/", skills in ".claude/skills/" and rules in ".claude/rules/". These are managed files that `agents update` writes: read them, never edit them.',
    task,
    'For multi-step work, discover the actual TaskCreate, TaskGet, TaskUpdate and TaskList tools. Reuse task IDs from their returned results and keep the accepted slices, owners, blockers and evidence current. Use TodoWrite only when that legacy tool is actually available; otherwise track progress through the briefs and handoffs. An ordinary background subagent may not receive the Task tools: check each worker surface rather than assuming inheritance. Do not duplicate an existing task list, start a blocked slice, or mark a task complete merely because a turn ended.',
  ].join('\n\n'),
];
const AGY = (task: string | undefined): string[] => ['--agent', 'orchestrator-engineering', ...(task === undefined ? [] : ['--prompt-interactive', task])];

describe('Claude Code', () => {
  it.each([
    ['alone', [ADD_CLAUDE], []],
    ['with Codex beside it', [ADD_CLAUDE, ADD_CODEX], []],
    ['with Codex beside it and --host claude', [ADD_CLAUDE, ADD_CODEX], ['--host', 'claude']],
  ] as const)('%s receives what it received before', (_name, installs, flags) => {
    for (const install of installs) expect(box.agents(install).status).toBe(0);
    const start = ['start', 'software-engineering', ...flags];
    expect(received('claude', [...start, TASK])).toEqual(CLAUDE(`User task: ${TASK}`));
    expect(received('claude', start)).toEqual(CLAUDE('Please ask the user for their first task.'));
    // Left alone: a task after -- is dropped and extra words are ignored.
    expect(received('claude', [...start, '--', TASK])).toEqual(CLAUDE('Please ask the user for their first task.'));
    expect(received('claude', [...start, 'fix', 'the', 'login'])).toEqual(CLAUDE('User task: fix'));
  });
});

describe('Antigravity', () => {
  it.each([
    ['alone', [ADD_ANTIGRAVITY], []],
    ['with Codex beside it', [ADD_ANTIGRAVITY, ADD_CODEX], []],
    ['with Codex beside it and --host antigravity', [ADD_ANTIGRAVITY, ADD_CODEX], ['--host', 'antigravity']],
  ] as const)('%s receives what it received before', (_name, installs, flags) => {
    for (const install of installs) expect(box.agents(install).status).toBe(0);
    const start = ['start', 'software-engineering', ...flags];
    expect(received('agy', [...start, TASK])).toEqual(AGY(TASK));
    expect(received('agy', start)).toEqual(AGY(undefined));
  });
});
