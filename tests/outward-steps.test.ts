import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OUTWARD_STEP_RULE, renderRequests } from '../src/core/native-requests.js';
import { inPreflightFile } from './helpers/agency-lead-moved.js';

const read = (file: string): string => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const agents = 'registry/hosts/claude/agents';
const skills = [
  'workflow-git',
  'finishing-a-development-branch',
  'workflow-marketing-launch',
  'workflow-marketing-content-pipeline',
  'workflow-paid-campaign-launch',
  'workflow-email-drip-sequence',
  'workflow-deploy-staging',
  'workflow-serverless-gpu-deploy',
  'workflow-rag-pipeline-deploy',
  'workflow-design-systems-tokenize',
  'workflow-incident-triage',
];

describe('nothing goes out without a yes', () => {
  it('gives leads one rule for commands and server calls', () => {
    const block = renderRequests('coordinator', []);
    expect(OUTWARD_STEP_RULE).toBe("Before a push, a public post, a mail send, a paid launch, or a change to live infrastructure or a shared database, name the exact action and its target and wait for the user's yes to that step. An accepted plan is not that yes, unless the user's own words name the action. A worker that cannot ask the user hands the step to its lead.");
    expect(block.split('\n')).toContain(`- **Nothing goes out without a yes.** ${OUTWARD_STEP_RULE}`);
    for (const type of ['run-command', 'use-server']) {
      const row = block.split('\n').find(line => line.startsWith(`| \`${type}\` |`));
      expect(row).toContain('Nothing goes out without a yes');
      expect(row).toContain('outside this machine');
      if (type === 'use-server') expect(row).toMatch(/spends money.*needs a credential/);
    }
  });

  it('gives the same rule to every lead and every specialist', () => {
    // The factory workers may not send anything out, and their files say so.
    const without = globSync(`${agents}/*.md`).filter(file => !read(file).includes(`- **Nothing goes out without a yes.** ${OUTWARD_STEP_RULE}`))
      .map(file => file.replaceAll('\\', '/').split('/').at(-1));
    expect(without.sort()).toEqual(['factory-author.md', 'factory-builder.md', 'factory-evaluator.md', 'factory-realizer.md', 'factory-sync.md', 'factory-triager.md']);
  });

  // ADR 0135, slice 2: the lead gives the shared rule, and after it the one exception that a plan's yes makes.
  it('the factory lead follows the shared rule with the yes to a plan, once', () => {
    const lead = read(`${agents}/orchestrator-agent-factory.md`).replace(/\s+/g, ' ');
    const yes = 'The yes to a plan also covers the one draft pull request to `dev` that the plan names and the repairs of that pull request, and nothing more.';
    const rule = lead.indexOf(`- **Nothing goes out without a yes.** ${OUTWARD_STEP_RULE}`);
    expect(rule).toBeGreaterThan(-1);
    expect(lead.split(yes)).toHaveLength(2);
    expect(lead.indexOf(yes)).toBeGreaterThan(rule);
  });

  it.each(skills)('%s gives the rule before the first phase and a handback without a yes', name => {
    const skill = read(`registry/skills/${name}/SKILL.md`);
    const phase = skill.search(/^###? Phase 1:/m);
    expect(phase).toBeGreaterThan(0);
    expect(skill.slice(0, phase).includes(`## Nothing goes out without a yes\n\n${OUTWARD_STEP_RULE}\n`)).toBe(true);
    expect(skill.slice(phase)).toContain("after the user's yes to this step");
    expect(skill).toMatch(/Without a yes, .*staged .*exact steps/);
  });

  it.each(['workflow-git', 'finishing-a-development-branch'])('%s follows the project base and protects pushed commits', name => {
    const skill = read(`registry/skills/${name}/SKILL.md`);
    expect(skill).not.toMatch(/origin\/main|--force|git rebase/);
    expect(skill).toMatch(/project's instructions.*open pull request.*remote's default branch.*ask/);
    expect(skill).toMatch(/never pushed.*only when the user asks/);
  });

  it('does not accept a brief alone as permission for a live change', () => {
    const unsafe = globSync('registry/**/*.md').filter(file => /unless (?:your|the) brief authorises it/i.test(read(file)));
    expect(unsafe).toEqual([]);
  });

  it.each(['cloud-infrastructure-architect', 'database-administrator'])("%s requires the user's words in both the floor and the method", role => {
    const consent = "your brief carries the user's own yes to that exact action and target";
    expect(read(`registry/core/subagent-${role}.core.md`).includes(consent)).toBe(true);
    expect(read(`${agents}/${role}.md`).split('\n').find(line => line.startsWith('6. **Hold'))).toContain(consent);
  });

  it.each([
    'registry/hosts/claude/agents/orchestrator-security.md',
    'registry/hosts/claude/agents/security-engineer.md',
    'registry/skills/edge-security-audit/SKILL.md',
    'registry/skills/security-best-practices/references/javascript-typescript-vue-web-frontend-security.md',
    'registry/skills/security-best-practices/references/javascript-typescript-react-web-frontend-security.md',
  ])('%s never prints secret matches', file => {
    const searches = read(file).split('\n').filter(line =>
      /\b(?:grep|rg)\b/i.test(line) && /password|secret|credential|api.?key|private.?key|\btokens?\b/i.test(line));
    expect(searches.length).toBeGreaterThan(0);
    for (const line of searches) {
      expect(line).toContain("rg -n -o -r '[hidden]' '<pattern>'");
      expect(line).toContain('files_with_matches');
      expect(line).toContain('Never print the matching line');
      expect(line).not.toMatch(/\bgrep for\b|\brg (?!-n -o -r )|output_mode.*content/i);
    }
  });

  it('leaves the full server list to the user on every lead and in the setup reference', () => {
    const files = [...globSync('registry/**/agents/orchestrator-*.md'), 'registry/skills/mcp-setup/references/claude-code.md'];
    for (const file of files) {
      const text = read(file);
      for (const match of text.matchAll(/claude mcp list/g)) {
        const before = text.slice(0, match.index);
        expect(before.slice(-60), file).toMatch(/(?:the user can run|never lists it, whatever) `$/i);
      }
      if (/claude[\\/]agents[\\/]orchestrator-digital-agency\.md|claude-code\.md/.test(file)) {
        expect(inPreflightFile(text)).toMatch(/`claude mcp get <name>` only for the server .*just installed.*needs no credential/);
        expect(text).toContain('credentials of other servers');
        expect(text).toContain('only the status of the named server');
      }
    }
  });
});
