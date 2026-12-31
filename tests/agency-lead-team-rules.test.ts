import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Cut 2: how to shut a coordinated team down left the digital agency lead for a file that it opens when the host shows such a team. */
const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const lead = read('registry/hosts/claude/agents/orchestrator-digital-agency.md');
const team = read('registry/skills/subagent-driven-development/references/coordinated-team.md');

describe('the rules for a coordinated team', () => {
  it('sends the lead to the file at the moment the host shows a team, with the path of both installs', () => {
    const step = lead.slice(lead.indexOf('Settle which worker mechanism'), lead.indexOf('Settle which guards'));
    expect(step).toContain('When a launch shows a coordinated team, read `coordinated-team.md` before your next message to a teammate');
    expect(step).toContain('`.claude/skills/subagent-driven-development/references/coordinated-team.md` in the project folder');
    expect(step).toContain('`~/.claude/skills/subagent-driven-development/references/coordinated-team.md` in a user install');
    expect(lead).toContain('open that file first, never write the request from memory');
  });

  it('keeps in the lead, in full words, what must hold without the file', () => {
    for (const rule of [
      'Take the mechanism from what the host returns for your own launches',
      'Once all requests are accepted, immediately deliver your final **Completion report** and return control to the user. Do not wait for shutdown approvals or `teammate_terminated` notices before delivering that report, and do not finish with only "I am waiting".',
      '**The host does not enforce `blockedBy`.**',
      'spawn a teammate for a slice, or message it to begin, only when the slice\'s blockers are completed',
      'never tell a teammate to start a blocked task. When a teammate reports an open blocker, hold it; do not override it.',
      'keep a consulted teammate\'s task unowned until the consultation is accepted',
      'Send it no `shutdown_request`, wait for no approval and no `teammate_terminated` notice',
    ]) expect(lead, rule).toContain(rule);
  });

  it('holds the exact request and reply in the file, and only there', () => {
    for (const text of ['{"type":"shutdown_request","reason":"<why>"}', 'type shutdown_response, the request_id of this request, approve true.', '`/resume` does not restore in-process teammates']) {
      expect(team, text).toContain(text);
      expect(lead, text).not.toContain(text);
    }
  });

  it('is named by its Skill', () => expect(read('registry/skills/subagent-driven-development/SKILL.md')).toContain('(references/coordinated-team.md)'));
});

describe('the lead holds rules, not their history', () => {
  it('has the observations of cut 2 in the ADR', () => {
    const adr = read('docs/adr/0113-the-agency-lead-holds-rules-not-their-history.md');
    for (const seen of ['a lead wrote the line twice while it repeated a held call', 'was then held 11 and 13 times', 'seven of seven runs', 'Updated task #2 status', 'a lead printed a restart command with its consultant still running']) {
      expect(adr, seen).toContain(seen);
      expect(lead, seen).not.toContain(seen);
    }
  });
});
