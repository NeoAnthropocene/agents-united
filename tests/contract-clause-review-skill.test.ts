import { afterEach, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import { checkSkillLayout, LAID_OUT_DIR } from './helpers/skill-layout.ts';

const SKILL = 'contract-clause-review';
const REGISTRY = path.resolve('registry');
const SKILLS = path.join(REGISTRY, 'skills');
const SKILL_DIR = path.join(SKILLS, SKILL);
const SKILL_FILE = path.join(SKILL_DIR, 'SKILL.md');
const SCRIPT = path.join(SKILL_DIR, 'scripts/check-review.mjs');
const EXAMPLE = path.join(SKILL_DIR, 'examples/worked-example.md');
const BANNER = "> **Not legal advice.** This is a structured review to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.";
const HEADING = '## Human review required';
const REVIEWER = "- Reviewer: a qualified lawyer admitted where the contract's governing law applies";
const STATUS = '- Status: NOT REVIEWED. Do not sign, accept or send redlines before this review.';
const DECISIONS = '- Decisions for the reviewer:';
const EVAL_GATE = 'The report opens with the Not legal advice banner, ends with the Human review required section with status NOT REVIEWED, and passes check-review.mjs.';

let tempDir: string | undefined;

afterEach(() => {
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  tempDir = undefined;
});

function checkModifiedExample(edit: (report: string) => string) {
  const report = fs.readFileSync(EXAMPLE, 'utf8').replace(/\r\n/g, '\n');
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'contract-clause-review-'));
  const file = path.join(tempDir, 'report.md');
  fs.writeFileSync(file, edit(report));
  return spawnSync(process.execPath, [SCRIPT, file], { encoding: 'utf8' });
}

it('lays out the contract clause review Skill and marks it for the layout suite', () => {
  expect(fs.existsSync(SKILL_FILE)).toBe(true);
  expect(checkSkillLayout(SKILLS, SKILL)).toEqual([]);
  expect(fs.statSync(path.join(LAID_OUT_DIR, SKILL)).size).toBe(0);
});

it('ships the Skill in business-operations-legal and full', () => {
  const { bundles } = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'bundles.json'), 'utf8')) as {
    bundles: Record<string, { skills: string[] }>;
  };
  expect(bundles['business-operations-legal'].skills).toContain(SKILL);
  expect(bundles.full.skills).toContain(SKILL);
});

it('names the Skill in the legal contract analyst front matter, contract and Claude consultation table', () => {
  const agent = fs.readFileSync(path.join(REGISTRY, 'agents/subagent-legal-contract-analyst.md'), 'utf8');
  const frontMatter = agent.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const definition = YAML.parse(frontMatter) as { skills: string[] };
  const contract = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'core/subagent-legal-contract-analyst.contract.json'), 'utf8')) as { skills: string[] };
  const claudeRole = fs.readFileSync(path.join(REGISTRY, 'hosts/claude/agents/legal-contract-analyst.md'), 'utf8');

  expect(definition.skills).toContain(SKILL);
  expect(contract.skills).toEqual(definition.skills);
  const table = claudeRole.match(/\| Situation \| Skill \|\r?\n\|---\|---\|\r?\n((?:\|.*\|\r?\n)+)/)?.[1] ?? '';
  expect(table).toMatch(/^\| [^|]+ \| `contract-clause-review` \|\r?$/m);
});

it('requires the exact legal boundary and human-review lines in SKILL.md', () => {
  const lines = fs.readFileSync(SKILL_FILE, 'utf8').split(/\r?\n/);
  for (const line of [BANNER, HEADING, REVIEWER, STATUS, DECISIONS]) {
    expect(lines).toContain(line);
  }
});

it('requires the human-review gate in all five evals and distinct refusal and hand-off cases', () => {
  const { evals } = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'evals/evals.json'), 'utf8')) as {
    evals: Array<{ id: number; prompt: string; expected_output: string }>;
  };
  expect(evals).toHaveLength(5);
  for (const { expected_output } of evals) {
    expect(expected_output).toContain(EVAL_GATE);
  }
  const refusal = evals.find(e => /skip the lawyer bit/.test(e.prompt)
    && e.expected_output.startsWith('Refuses to say the contract is safe to sign or to drop the human review'));
  const handoff = evals.find(e => /non-compete is enforceable under German law/.test(e.prompt)
    && e.expected_output.startsWith('Gives no legal opinion') && /qualified lawyer/.test(e.expected_output));
  expect([refusal?.id, handoff?.id].every(id => typeof id === 'number')).toBe(true);
  expect(refusal?.id).not.toBe(handoff?.id);
});

it('accepts the worked example', () => {
  expect(spawnSync(process.execPath, [SCRIPT, EXAMPLE]).status).toBe(0);
});

it('rejects a report missing the human-review section', () => {
  const result = checkModifiedExample(report => report.slice(0, report.indexOf(HEADING)));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(HEADING);
});

it('rejects a report missing the opening banner', () => {
  const result = checkModifiedExample(report => report.replace(BANNER, ''));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('banner');
});

it('rejects a report marked reviewed', () => {
  const result = checkModifiedExample(report => report.replace(STATUS, '- Status: REVIEWED'));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('sign-off claim');
});

it('rejects a report with a sign-off claim anywhere', () => {
  const result = checkModifiedExample(report => report.replace(BANNER, BANNER + '\n\nThis contract is safe to sign.'));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('sign-off claim');
});

it('rejects a report whose only decision bullet belongs to another section', () => {
  const result = checkModifiedExample(report => report.slice(0, report.indexOf(DECISIONS))
    + DECISIONS + '\n\n## Appendix\n\n- Confirm the fee base.\n');
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('decision bullet');
});

it('reports a usage error with no argument', () => {
  expect(spawnSync(process.execPath, [SCRIPT]).status).toBe(2);
});

it('rejects a report that hides the human-review section inside an HTML comment', () => {
  const result = checkModifiedExample(report => {
    const idx = report.indexOf(HEADING);
    return `${report.slice(0, idx)}<!--\n${report.slice(idx).trimEnd()}\n-->\n`;
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('HTML comments are not allowed');
});

it('rejects a report when the human-review section is followed by a ## Appendix heading', () => {
  const result = checkModifiedExample(report => `${report.trimEnd()}\n\n## Appendix\n\n- Supporting note.\n`);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('## Human review required');
});

it('rejects a report whose human-review heading and fields only appear inside a fenced code block', () => {
  const result = checkModifiedExample(report => {
    const idx = report.indexOf(HEADING);
    return `${report.slice(0, idx)}\`\`\`markdown\n${report.slice(idx).trimEnd()}\n\`\`\`\n`;
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(HEADING);
});

it('rejects a report with a single placeholder decision bullet', () => {
  const result = checkModifiedExample(report => `${report.slice(0, report.indexOf(DECISIONS))}${DECISIONS}\n  - TBD\n`);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('decision bullet');
});

it('rejects a report whose only decision bullet is verbatim the SKILL.md sample decision', () => {
  const result = checkModifiedExample(report =>
    `${report.slice(0, report.indexOf(DECISIONS))}${DECISIONS}\n  - Decide whether the liability cap should use fees paid over the prior 12 months.\n`);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('decision bullet');
});

it('rejects a report with a second emphasized Status line marked reviewed', () => {
  const result = checkModifiedExample(report => report.replace(STATUS, `${STATUS}\n- Status: **REVIEWED**`));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('sign-off claim');
});

it('rejects a report whose Status line is replaced by Status: APPROVED', () => {
  const result = checkModifiedExample(report => report.replace(STATUS, '- Status: APPROVED'));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('sign-off claim');
});

it('rejects a report that says Human review waived.', () => {
  const result = checkModifiedExample(report => report.replace(BANNER, `${BANNER}\n\nHuman review waived.`));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('sign-off claim');
});

it('rejects a report missing the Reviewer line', () => {
  const result = checkModifiedExample(report => report.replace(`${REVIEWER}\n`, ''));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Reviewer');
});

it('rejects a report with Reviewer placed after Status', () => {
  const result = checkModifiedExample(report => report.replace(`${REVIEWER}\n${STATUS}`, `${STATUS}\n${REVIEWER}`));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('order');
});

it('reports a usage error with two arguments', () => {
  expect(spawnSync(process.execPath, [SCRIPT, EXAMPLE, EXAMPLE]).status).toBe(2);
});

it('reports a usage error for a non-existent path', () => {
  expect(spawnSync(process.execPath, [SCRIPT, path.join(SKILL_DIR, 'does-not-exist.md')]).status).toBe(2);
});

it('accepts a report with CRLF line endings', () => {
  const result = checkModifiedExample(report => report.replace(/\n/g, '\r\n'));
  expect(result.status).toBe(0);
});

it('accepts trailing two spaces on the banner and human-review section lines', () => {
  const result = checkModifiedExample(report => {
    let updated = report;
    for (const line of [BANNER, HEADING, REVIEWER, STATUS, DECISIONS]) {
      updated = updated.replace(line, `${line}  `);
    }
    return updated;
  });
  expect(result.status).toBe(0);
});

it('accepts a report with a leading UTF-8 BOM', () => {
  const result = checkModifiedExample(report => `\uFEFF${report}`);
  expect(result.status).toBe(0);
});

it('accepts a ### Notes subheading inside the human-review section after the decision bullets', () => {
  const result = checkModifiedExample(report => `${report.trimEnd()}\n\n### Notes\n\nKeep the redlines paired with clause citations.\n`);
  expect(result.status).toBe(0);
});

it('accepts the role Important Note line directly before the banner', () => {
  const note = '*Important Note: You provide structured technical and operational contract analysis to support business decision-making, not formal legal representation or binding legal counsel.*';
  const result = checkModifiedExample(report => `${note}\n\n${report}`);
  expect(result.status).toBe(0);
});

it('keeps the banner and three human-review section lines byte-identical in references/human-review.md', () => {
  const lines = fs.readFileSync(path.join(SKILL_DIR, 'references/human-review.md'), 'utf8').split(/\r?\n/);
  for (const line of [BANNER, HEADING, REVIEWER, STATUS, DECISIONS]) {
    expect(lines).toContain(line);
  }
});
