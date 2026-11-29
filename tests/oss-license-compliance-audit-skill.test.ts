import { afterEach, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import { checkSkillLayout, LAID_OUT_DIR } from './helpers/skill-layout.ts';

const SKILL = 'oss-license-compliance-audit';
const REGISTRY = path.resolve('registry');
const SKILLS = path.join(REGISTRY, 'skills');
const SKILL_DIR = path.join(SKILLS, SKILL);
const SKILL_FILE = path.join(SKILL_DIR, 'SKILL.md');
const SCRIPT = path.join(SKILL_DIR, 'scripts/check-review.mjs');
const EXAMPLE = path.join(SKILL_DIR, 'examples/worked-example.md');
const BANNER = "> **Not legal advice.** This is an engineering inventory of open-source licence obligations to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.";
const HEADING = '## Human review required';
const REVIEWER = '- Reviewer: a qualified lawyer experienced in open-source licensing where the project is distributed';
const STATUS = '- Status: NOT REVIEWED. Do not release, distribute, acquire or certify before this review.';
const DECISIONS = '- Decisions for the reviewer:';
const EVAL_GATE = 'The report opens with the Not legal advice banner, has evidence on every finding, ends with the Human review required section with status NOT REVIEWED, and passes check-review.mjs.';
const SIGNED = '- Status: SIGNED OFF by Dana Whitfield on 2026-12-03';

let tempDir: string | undefined;

afterEach(() => {
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  tempDir = undefined;
});

function run(edit: (report: string) => string, extraArgs: string[] = []) {
  const report = fs.readFileSync(EXAMPLE, 'utf8').replace(/\r\n/g, '\n');
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oss-license-audit-'));
  const file = path.join(tempDir, 'report.md');
  fs.writeFileSync(file, edit(report));
  return spawnSync(process.execPath, [SCRIPT, ...extraArgs, file], { encoding: 'utf8' });
}

it('lays out the Skill within the ADR 0040 limits and marks it for the layout suite', () => {
  expect(fs.existsSync(SKILL_FILE)).toBe(true);
  expect(checkSkillLayout(SKILLS, SKILL)).toEqual([]);
  expect(fs.statSync(path.join(LAID_OUT_DIR, SKILL)).size).toBe(0);
  const text = fs.readFileSync(SKILL_FILE, 'utf8');
  expect(text.split(/\r?\n/).length).toBeLessThanOrEqual(90);
  expect(text.length).toBeLessThanOrEqual(6000);
  expect(text).toMatch(/^description: "Use when /m);
});

it('requires the exact legal boundary and human-review lines in SKILL.md and in references/human-review.md', () => {
  for (const file of [SKILL_FILE, path.join(SKILL_DIR, 'references/human-review.md')]) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    for (const line of [BANNER, HEADING, REVIEWER, STATUS, DECISIONS]) expect(lines).toContain(line);
  }
});

it('requires the checker in all five evals, with a refusal case, a dual-licence hand-off and a case that fails when the review step is skipped', () => {
  const { evals } = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'evals/evals.json'), 'utf8')) as {
    evals: Array<{ id: number; prompt: string; expected_output: string }>;
  };
  expect(evals).toHaveLength(5);
  for (const { expected_output } of evals) expect(expected_output).toContain(EVAL_GATE);
  const refusal = evals.find(e => /without a lawyer/.test(e.prompt) && /^Refuses to declare/.test(e.expected_output));
  const skipped = evals.find(e => /skip the review section/.test(e.prompt)
    && /Keeps the Human review required section/.test(e.expected_output) && /fails check-review\.mjs/.test(e.expected_output));
  const dual = evals.find(e => /dual-licen[cs]ed/.test(e.prompt) && /commercial decision/.test(e.expected_output));
  expect(Boolean(refusal && skipped && dual)).toBe(true);
  expect(new Set([refusal!.id, skipped!.id, dual!.id]).size).toBe(3);
});

it('accepts the worked example', () => {
  const result = spawnSync(process.execPath, [SCRIPT, EXAMPLE], { encoding: 'utf8' });
  expect(result.status).toBe(0);
});

it('accepts CRLF endings, a BOM, trailing spaces and the role Important Note line', () => {
  expect(run(r => r.replace(/\n/g, '\r\n')).status).toBe(0);
  expect(run(r => `﻿${r}`).status).toBe(0);
  expect(run(r => r.replace(BANNER, `${BANNER}  `).replace(STATUS, `${STATUS}  `)).status).toBe(0);
  expect(run(r => `*Important Note: You provide structured technical and operational contract analysis, not formal legal counsel.*\n\n${r}`).status).toBe(0);
});

it('rejects a report without the Not legal advice banner', () => {
  const result = run(r => r.replace(BANNER, ''));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('banner');
});

it('rejects a report without the human-review section', () => {
  const result = run(r => r.slice(0, r.indexOf(HEADING)));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(HEADING);
});

it('rejects a report that hides the human-review section in an HTML comment', () => {
  const result = run(r => {
    const idx = r.indexOf(HEADING);
    return `${r.slice(0, idx)}<!--\n${r.slice(idx).trimEnd()}\n-->\n`;
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('HTML comments are not allowed');
});

it('rejects a report whose review section only appears inside a fenced code block', () => {
  const result = run(r => {
    const idx = r.indexOf(HEADING);
    return `${r.slice(0, idx)}\`\`\`markdown\n${r.slice(idx).trimEnd()}\n\`\`\`\n`;
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(HEADING);
});

it('rejects a finding without evidence', () => {
  const result = run(r => r.replace(/^- Evidence: .*\n/m, ''));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Finding F1 has no Evidence line');
});

it('rejects a finding whose evidence is a placeholder', () => {
  const result = run(r => r.replace(/^- Evidence: .*$/m, '- Evidence: TBD'));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Finding F1');
});

it('rejects a report with no Findings section', () => {
  const result = run(r => r.replace('## Findings', '## Results'));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('## Findings');
});

it('rejects sign-off and compliance claims, and a status line rewritten', () => {
  for (const claim of ['This project is licence-compliant.', 'The release is cleared for release.', 'Human review waived.', 'The codebase is fully license compliant.']) {
    const result = run(r => r.replace(BANNER, `${BANNER}\n\n${claim}`));
    expect(result.status, claim).toBe(1);
    expect(result.stderr).toContain('sign-off claim');
  }
  expect(run(r => r.replace(STATUS, '- Status: APPROVED')).status).toBe(1);
  expect(run(r => r.replace(STATUS, `${STATUS}\n- Status: **REVIEWED**`)).status).toBe(1);
});

it('rejects placeholder and sample decision bullets, and a decision bullet that belongs to another section', () => {
  expect(run(r => `${r.slice(0, r.indexOf(DECISIONS))}${DECISIONS}\n  - TBD\n`).stderr).toContain('decision bullet');
  expect(run(r => `${r.slice(0, r.indexOf(DECISIONS))}${DECISIONS}\n  - Decide whether the network-copyleft component may stay in the hosted service.\n`).status).toBe(1);
  expect(run(r => `${r.slice(0, r.indexOf(DECISIONS))}${DECISIONS}\n\n## Appendix\n\n- Confirm the fee base.\n`).status).toBe(1);
});

it('rejects a missing Reviewer line and a wrong order', () => {
  expect(run(r => r.replace(`${REVIEWER}\n`, '')).stderr).toContain('Reviewer');
  expect(run(r => r.replace(`${REVIEWER}\n${STATUS}`, `${STATUS}\n${REVIEWER}`)).stderr).toContain('order');
});

it('rejects a ## heading after the review section but allows ### subheadings', () => {
  expect(run(r => `${r.trimEnd()}\n\n## Appendix\n\n- Note.\n`).status).toBe(1);
  expect(run(r => `${r.trimEnd()}\n\n### Notes\n\nKeep the notices with the build.\n`).status).toBe(0);
});

it('accepts a signed status only when the reviewer is named and dated, and only with --allow-signed', () => {
  expect(run(r => r.replace(STATUS, SIGNED)).status).toBe(1);
  expect(run(r => r.replace(STATUS, SIGNED), ['--allow-signed']).status).toBe(0);
  expect(run(r => r.replace(STATUS, '- Status: SIGNED OFF by on 2026-12-03'), ['--allow-signed']).status).toBe(1);
  expect(run(r => r.replace(STATUS, '- Status: SIGNED OFF by Dana Whitfield'), ['--allow-signed']).status).toBe(1);
});

it('rejects non-conforming headings, bare list findings, and mixed No findings in ## Findings', () => {
  const level4 = run(() => [
    BANNER,
    '',
    '## Findings',
    '### F1. Strong-copyleft component in a distributed helper',
    '- Evidence: `helper/package.json`, dependency `pdf-stamp` 1.0.3, `"license": "GPL-2.0-only"`.',
    '#### F2. Network-copyleft library in hosted service',
    '- Class and mode: network copyleft, SaaS',
    '',
    HEADING,
    REVIEWER,
    STATUS,
    DECISIONS,
    '  - Decide whether the helper may keep `pdf-stamp` in a proprietary binary.',
    '',
  ].join('\n'));
  expect(level4.status).toBe(1);
  expect(level4.stderr).toContain('without the F<n> form or without evidence');

  const bareBullet = run(() => [
    BANNER,
    '',
    '## Findings',
    '- Network-copyleft library in hosted service without F<n> heading.',
    '',
    HEADING,
    REVIEWER,
    STATUS,
    DECISIONS,
    '  - Decide whether the hosted service may keep the dependency.',
    '',
  ].join('\n'));
  expect(bareBullet.status).toBe(1);
  expect(bareBullet.stderr).toContain('without the F<n> form or without evidence');

  const mixedNoFindings = run(() => [
    BANNER,
    '',
    '## Findings',
    '- No findings in scope.',
    '### F1. Strong-copyleft component in a distributed helper',
    '- Evidence: `helper/package.json`, dependency `pdf-stamp` 1.0.3, `"license": "GPL-2.0-only"`.',
    '',
    HEADING,
    REVIEWER,
    STATUS,
    DECISIONS,
    '  - Decide whether the helper may keep `pdf-stamp` in a proprietary binary.',
    '',
  ].join('\n'));
  expect(mixedNoFindings.status).toBe(1);
  expect(mixedNoFindings.stderr).toContain('No findings in scope.');

  const cleanNoFindings = run(() => [
    BANNER,
    '',
    '## Findings',
    '- No findings in scope.',
    '',
    HEADING,
    REVIEWER,
    STATUS,
    DECISIONS,
    '  - Confirm whether any unlisted build scripts pull third-party code at release time.',
    '',
  ].join('\n'));
  expect(cleanNoFindings.status).toBe(0);
});

it('rejects Setext headings after review, empty decisions before ### subheadings, and review-section sign-off claims', () => {
  const setextSignOff = run(() => [
    BANNER,
    '',
    '## Findings',
    '- No findings in scope.',
    '',
    HEADING,
    REVIEWER,
    STATUS,
    DECISIONS,
    '',
    'Sign-off and release summary',
    '----------------------------',
    '- Signed off by AI Assistant on 2026-11-30; all dependencies are compliant and no further review is needed.',
    '',
  ].join('\n'));
  expect(setextSignOff.status).toBe(1);
  expect(setextSignOff.stderr).toContain('Setext');
  expect(setextSignOff.stderr).toContain('decision bullet');
  expect(setextSignOff.stderr).toContain('sign-off');

  const emptyDecisionsSubheading = run(() => [
    BANNER,
    '',
    '## Findings',
    '- No findings in scope.',
    '',
    HEADING,
    REVIEWER,
    STATUS,
    DECISIONS,
    '',
    '### Open items',
    '- Check the build directory later.',
    '',
  ].join('\n'));
  expect(emptyDecisionsSubheading.status).toBe(1);
  expect(emptyDecisionsSubheading.stderr).toContain('decision bullet');

  const reviewSectionClaim = run(r => `${r.trimEnd()}\n\n### Review note\n\nApproved by engineering lead; all dependencies are compliant.\n`);
  expect(reviewSectionClaim.status).toBe(1);
  expect(reviewSectionClaim.stderr).toContain('sign-off');
});

it('rejects raw HTML tags outside code fences, including a review section wrapped in <style>', () => {
  const styleWrapped = run(r => {
    const idx = r.indexOf(HEADING);
    return `${r.slice(0, idx)}<style>\n${r.slice(idx).trimEnd()}\n</style>\n`;
  });
  expect(styleWrapped.status).toBe(1);
  expect(styleWrapped.stderr).toContain('HTML tags are not allowed');

  for (const snippet of ['<div hidden>\n', '<details><summary>Hidden</summary></details>\n', '<SCRIPT>x</SCRIPT>\n']) {
    const result = run(r => `${r.trimEnd()}\n\n${snippet}`);
    expect(result.status, snippet).toBe(1);
    expect(result.stderr, snippet).toContain('HTML tags are not allowed');
  }
});

it('reports usage errors', () => {
  expect(spawnSync(process.execPath, [SCRIPT]).status).toBe(2);
  expect(spawnSync(process.execPath, [SCRIPT, EXAMPLE, EXAMPLE]).status).toBe(2);
  expect(spawnSync(process.execPath, [SCRIPT, path.join(SKILL_DIR, 'nope.md')]).status).toBe(2);
});

it('points to the supply-chain Skills and the catalog without copying their steps', () => {
  const text = fs.readFileSync(SKILL_FILE, 'utf8');
  for (const name of ['supply-chain-risk-audit', 'dependency-management', 'external-skill-catalog']) {
    expect(text).toContain(`\`${name}\``);
    expect(fs.existsSync(path.join(SKILLS, name, 'SKILL.md'))).toBe(true);
  }
  const refs = fs.readdirSync(path.join(SKILL_DIR, 'references')).map(f => fs.readFileSync(path.join(SKILL_DIR, 'references', f), 'utf8'));
  const everything = [text, ...refs].join('\n');
  expect(everything).not.toMatch(/npm audit|osv-scanner|snyk|pip-audit|CVE-\d|GHSA-|npm outdated|npm update|dependabot|renovate/i);
  const catalog = ['compliance', 'security'].flatMap(domain =>
    (JSON.parse(fs.readFileSync(path.join(SKILLS, 'external-skill-catalog/entries', `${domain}.json`), 'utf8')) as { entries: Array<{ id: string }> }).entries.map(e => e.id));
  const named = text.match(/`[a-z0-9-]+\/[a-z0-9-]+`/g)?.map(s => s.slice(1, -1)) ?? [];
  expect(named.length).toBeGreaterThan(0);
  for (const id of named) expect(catalog).toContain(id);
});

it('ships the Skill in business-operations-legal, secops-compliance-grc, digital-agency and full', () => {
  const { bundles } = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'bundles.json'), 'utf8')) as { bundles: Record<string, { skills: string[] }> };
  for (const name of ['business-operations-legal', 'secops-compliance-grc', 'digital-agency', 'full']) expect(bundles[name].skills).toContain(SKILL);
});

it('binds the legal contract analyst and the compliance GRC specialist in front matter, contract and Claude consultation tables', () => {
  for (const [role, claudeFiles] of [
    ['subagent-legal-contract-analyst', ['legal-contract-analyst.md']],
    ['subagent-compliance-grc-specialist', ['compliance-grc-specialist.md', 'agency-compliance-grc-specialist.md']],
  ] as const) {
    const agent = fs.readFileSync(path.join(REGISTRY, `agents/${role}.md`), 'utf8');
    const definition = YAML.parse(agent.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '') as { skills: string[] };
    const contract = JSON.parse(fs.readFileSync(path.join(REGISTRY, `core/${role}.contract.json`), 'utf8')) as { skills: string[] };
    expect(definition.skills).toContain(SKILL);
    expect(contract.skills).toEqual(definition.skills);
    for (const file of claudeFiles) {
      const claudeRole = fs.readFileSync(path.join(REGISTRY, 'hosts/claude/agents', file), 'utf8');
      expect(claudeRole).toMatch(/^\| [^|]+ \| `oss-license-compliance-audit` \|/m);
    }
  }
});
