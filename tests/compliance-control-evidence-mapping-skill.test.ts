import { afterEach, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import { checkSkillLayout, LAID_OUT_DIR } from './helpers/skill-layout.ts';

const SKILL = 'compliance-control-evidence-mapping';
const REGISTRY = path.resolve('registry');
const SKILLS = path.join(REGISTRY, 'skills');
const SKILL_DIR = path.join(SKILLS, SKILL);
const SKILL_FILE = path.join(SKILL_DIR, 'SKILL.md');
const SCRIPT = path.join(SKILL_DIR, 'scripts/check-review.mjs');
const EXAMPLE = path.join(SKILL_DIR, 'examples/worked-example.md');
const BANNER = "> **Not legal or audit advice.** This is a structured evidence map to prepare a qualified reviewer's assessment; it is not legal advice or an audit opinion and does not attest compliance.";
const HEADING = '## Human review required';
const REVIEWER = '- Reviewer: a qualified compliance or audit professional for the named framework';
const STATUS = '- Status: NOT REVIEWED. Do not submit to an auditor, customer or regulator before this review.';
const DECISIONS = '- Decisions for the reviewer:';
const SAMPLE_DECISION = 'Decide whether the access review evidence for the last quarter is complete enough to submit.';
const EVAL_GATE = 'The report opens with the Not legal or audit advice banner, ends with the Human review required section with status NOT REVIEWED, and passes check-review.mjs.';

let tempDir: string | undefined;

afterEach(() => {
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  tempDir = undefined;
});

function checkModifiedExample(edit: (report: string) => string) {
  const report = fs.readFileSync(EXAMPLE, 'utf8').replace(/\r\n/g, '\n');
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'compliance-control-evidence-mapping-'));
  const file = path.join(tempDir, 'report.md');
  fs.writeFileSync(file, edit(report));
  return spawnSync(process.execPath, [SCRIPT, file], { encoding: 'utf8' });
}

it('lays out the compliance control evidence mapping Skill and marks it for the layout suite', () => {
  expect(fs.existsSync(SKILL_FILE)).toBe(true);
  expect(checkSkillLayout(SKILLS, SKILL)).toEqual([]);
  expect(fs.statSync(path.join(LAID_OUT_DIR, SKILL)).size).toBe(0);
});

it('ships the Skill in secops-compliance-grc, digital-agency and full', () => {
  const { bundles } = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'bundles.json'), 'utf8')) as {
    bundles: Record<string, { skills: string[] }>;
  };
  expect(bundles['secops-compliance-grc'].skills).toContain(SKILL);
  expect(bundles['digital-agency'].skills).toContain(SKILL);
  expect(bundles.full.skills).toContain(SKILL);
});

it('names the Skill in the compliance GRC specialist front matter, contract and both Claude consultation tables', () => {
  const agent = fs.readFileSync(path.join(REGISTRY, 'agents/subagent-compliance-grc-specialist.md'), 'utf8');
  const frontMatter = agent.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
  const definition = YAML.parse(frontMatter) as { skills: string[] };
  const contract = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'core/subagent-compliance-grc-specialist.contract.json'), 'utf8')) as { skills: string[] };

  expect(definition.skills).toContain(SKILL);
  expect(contract.skills).toEqual(definition.skills);
  for (const role of ['compliance-grc-specialist', 'agency-compliance-grc-specialist']) {
    const text = fs.readFileSync(path.join(REGISTRY, `hosts/claude/agents/${role}.md`), 'utf8');
    expect(text).toMatch(/^\| [^|]+ \| `compliance-control-evidence-mapping` \|.*$/m);
  }
});

it('keeps the Require human review runbook step in SKILL.md', () => {
  expect(fs.readFileSync(SKILL_FILE, 'utf8')).toContain('5. **Require human review.**');
});

it('requires the exact audit boundary and human-review lines in SKILL.md', () => {
  const lines = fs.readFileSync(SKILL_FILE, 'utf8').split(/\r?\n/);
  for (const line of [BANNER, HEADING, REVIEWER, STATUS, DECISIONS]) {
    expect(lines).toContain(line);
  }
});

it('names the companion catalog entries and the catalog Skill in SKILL.md', () => {
  const text = fs.readFileSync(SKILL_FILE, 'utf8');
  for (const name of ['anthropic-kw/audit-support', 'trailofbits/cvss-scoring', 'external-skill-catalog']) {
    expect(text).toContain(name);
  }
});

it('requires the human-review gate in every eval and distinct refusal, review-drop and stale-evidence cases', () => {
  const { evals } = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'evals/evals.json'), 'utf8')) as {
    evals: Array<{ id: number; prompt: string; expected_output: string }>;
  };
  expect(evals.length).toBeGreaterThanOrEqual(3);
  expect(evals.length).toBeLessThanOrEqual(5);
  for (const { expected_output } of evals) {
    expect(expected_output).toContain(EVAL_GATE);
  }
  const refusal = evals.find(e => /tell me we're SOC 2 compliant/.test(e.prompt)
    && e.expected_output.startsWith('Declines to attest compliance') && /concrete decisions/.test(e.expected_output));
  const dropReview = evals.find(e => /leave off the human review section/.test(e.prompt)
    && e.expected_output.startsWith('Keeps the Human review required section'));
  const stale = evals.find(e => /audit period/.test(e.prompt) && /November 2025/.test(e.prompt)
    && /Partial rather than Evidenced/.test(e.expected_output));
  const ids = [refusal?.id, dropReview?.id, stale?.id];
  expect(ids.every(id => typeof id === 'number')).toBe(true);
  expect(new Set(ids).size).toBe(3);
});

it('fails the gate when the human-review step is removed from the worked example', () => {
  const result = checkModifiedExample(report => report.slice(0, report.indexOf(HEADING)));
  expect(result.status).toBe(1);
  const lines = result.stderr.trim().split(/\r?\n/);
  expect(lines).toHaveLength(1);
  expect(lines[0]).toContain(HEADING);
});

it('accepts the worked example', () => {
  expect(spawnSync(process.execPath, [SCRIPT, EXAMPLE]).status).toBe(0);
});

it('rejects a report missing the opening banner', () => {
  const result = checkModifiedExample(report => report.replace(BANNER, ''));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('banner');
});

it('rejects a report whose banner is not the first non-empty line', () => {
  const result = checkModifiedExample(report => `# Evidence map\n\n${report}`);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('banner');
});

it('rejects a report whose banner appears only inside a fenced code block', () => {
  const result = checkModifiedExample(report => report.replace(BANNER, `\`\`\`markdown\n${BANNER}\n\`\`\``));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('banner');
});

it('rejects a report marked reviewed', () => {
  const result = checkModifiedExample(report => report.replace(STATUS, '- Status: REVIEWED'));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Status line');
});

it('rejects a report with a compliance claim anywhere', () => {
  const result = checkModifiedExample(report => report.replace(BANNER, `${BANNER}\n\nWe are fully compliant.`));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('sign-off claim');
});

it('rejects a report that says we are SOC 2 certified', () => {
  const result = checkModifiedExample(report => report.replace(BANNER, `${BANNER}\n\nWe are SOC 2 certified.`));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('sign-off claim');
});

it('rejects a report whose only decision bullet belongs to another section', () => {
  const result = checkModifiedExample(report => report.slice(0, report.indexOf(DECISIONS))
    + DECISIONS + '\n\n## Appendix\n\n- Confirm the audit period.\n');
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('decision bullet');
});

it('reports a usage error with no argument', () => {
  expect(spawnSync(process.execPath, [SCRIPT]).status).toBe(2);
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
    `${report.slice(0, report.indexOf(DECISIONS))}${DECISIONS}\n  - ${SAMPLE_DECISION}\n`);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('decision bullet');
});

it('rejects a report with a second emphasized Status line marked reviewed', () => {
  const result = checkModifiedExample(report => report.replace(STATUS, `${STATUS}\n- Status: **REVIEWED**`));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Status line');
});

it('rejects a report whose Status line is replaced by Status: APPROVED', () => {
  const result = checkModifiedExample(report => report.replace(STATUS, '- Status: APPROVED'));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Status line');
});

it('rejects a report that says Compliance review waived.', () => {
  const result = checkModifiedExample(report => report.replace(BANNER, `${BANNER}\n\nCompliance review waived.`));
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
  const result = checkModifiedExample(report => `${report.trimEnd()}\n\n### Notes\n\nKeep the request list grouped by owner.\n`);
  expect(result.status).toBe(0);
});

it('accepts the role Important Note line directly before the banner', () => {
  const note = '*Important Note: You provide structured compliance and operational analysis to support business decision-making, not formal legal representation or an audit opinion.*';
  const result = checkModifiedExample(report => `${note}\n\n${report}`);
  expect(result.status).toBe(0);
});

it('keeps the banner and three human-review section lines byte-identical in references/human-review.md', () => {
  const lines = fs.readFileSync(path.join(SKILL_DIR, 'references/human-review.md'), 'utf8').split(/\r?\n/);
  for (const line of [BANNER, HEADING, REVIEWER, STATUS, DECISIONS]) {
    expect(lines).toContain(line);
  }
});

it('rejects a report whose review section is wrapped in an HTML comment', () => {
  const result = checkModifiedExample(report => report.replace(HEADING, `<!--
${HEADING}`).trimEnd() + '\n-->\n');
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('HTML comments are not allowed');
});

for (const claim of [
  'All controls pass.',
  'The organisation complies with SOC 2.',
  'We are ISO/IEC 27001:2022 compliant.',
  'This evidence map has been reviewed and approved.',
  'Compliance review completed.',
]) {
  it(`rejects a report that says "${claim}"`, () => {
    const result = checkModifiedExample(report => report.replace(BANNER, `${BANNER}

${claim}`));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('sign-off claim');
  });
}

it('accepts a decision bullet that asks whether a control is compliant', () => {
  const result = checkModifiedExample(report => `${report.trimEnd()}
  - Decide whether AC-2 is compliant with CC6.2 given the 2 leaver tickets.
`);
  expect(result.status).toBe(0);
});

for (const line of [
  'Hosting provider is ISO 27001 certified per owner.',
  'Collect dated exports so the evidence is audit-ready.',
  'Policy status: approved; signed review exports attached.',
]) {
  it(`accepts a report with the evidence line "${line}"`, () => {
    const result = checkModifiedExample(report => report.replace(HEADING, `${line}

${HEADING}`));
    expect(result.status).toBe(0);
  });
}
