import { readFileSync } from 'node:fs';

const BANNER = "> **Not legal advice.** This is an engineering inventory of open-source licence obligations to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.";
const HEADING = '## Human review required';
const FINDINGS = '## Findings';
const REVIEWER = '- Reviewer: a qualified lawyer experienced in open-source licensing where the project is distributed';
const STATUS = '- Status: NOT REVIEWED. Do not release, distribute, acquire or certify before this review.';
const DECISIONS = '- Decisions for the reviewer:';
const NO_FINDINGS = '- No findings in scope.';
const SIGNED = /^- Status: SIGNED OFF by (\p{L}[\p{L} .'-]*\p{L}) on (\d{4})-(\d{2})-(\d{2})$/u;
const SAMPLE_DECISIONS = new Set([
  'decide whether the network-copyleft component may stay in the hosted service.',
  'decide whether the dual-licence choice for the parser library needs a commercial agreement.',
]);
const PLACEHOLDER_WORDS = new Set(['tbd', 'todo', 'none', 'n/a', 'pending', 'placeholder', 'decision']);
const PLACEHOLDER_ONLY = /^(?:tbd|todo|none|n\/a|pending|placeholder|decision|-+|\.{2,}|…)[\s.,;:!?…-]*$/i;
const CLAIM = /\b(?:(?:safe|ready|cleared|approved)\s+(?:to|for)\s+(?:sign|ship|release|distribut\w*|launch|acquisition|closing|publication)|(?:project|codebase|product|repository|dependency\s+set|release)\s+is\s+(?:fully\s+)?licen[cs]e[\s-]*compliant|fully\s+licen[cs]e[\s-]*compliant|licen[cs]e[\s-]*clean|no\s+licen[cs]e\s+(?:risks?|issues|problems)|(?:human|legal)\s+review\s+(?:waived|skipped|not\s+required)|status:\s*(?:reviewed|approved|signed\s+off|signed|completed|complete|waived|skipped|cleared|ready))\b/i;

function words(text) {
  return text.split(/\s+/).filter(token => /[\p{L}\p{N}]/u.test(token));
}

function isPlaceholder(cleaned) {
  if (!cleaned || PLACEHOLDER_ONLY.test(cleaned)) return true;
  return words(cleaned).every(word => PLACEHOLDER_WORDS.has(word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase()));
}

function isStatusLine(text) {
  return /^status:/i.test(text.replace(/^\s*(?:[-+*][ \t]+)?/, '').replace(/[*_`~]/g, '').trimStart());
}

function isValidDecisionBullet(text) {
  if (text === REVIEWER || text === STATUS || text === DECISIONS || isStatusLine(text)) return false;
  const match = text.match(/^\s*[-+*][ \t]+(.*)$/);
  if (!match) return false;
  const cleaned = match[1].trim().replace(/^\[[ xX]\]\s*/, '').trim();
  if (SAMPLE_DECISIONS.has(cleaned.toLowerCase())) return false;
  return words(cleaned).length >= 3 && !isPlaceholder(cleaned);
}

function validSignedLine(text) {
  const match = text.match(SIGNED);
  if (!match) return false;
  const [, , year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return date.getUTCFullYear() === Number(year) && date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day);
}

function extractOutsideFence(lines) {
  const outsideFence = [];
  let fence = null;
  for (let i = 0; i < lines.length; i += 1) {
    const text = lines[i].trimEnd();
    if (fence === null) {
      const openMatch = text.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if (openMatch && !(openMatch[1][0] === '`' && openMatch[2].includes('`'))) {
        fence = { char: openMatch[1][0], length: openMatch[1].length };
        continue;
      }
      outsideFence.push({ lineNumber: i + 1, text });
    } else {
      const closeMatch = text.match(/^ {0,3}(`{3,}|~{3,})$/);
      if (closeMatch && closeMatch[1][0] === fence.char && closeMatch[1].length >= fence.length) fence = null;
    }
  }
  return outsideFence;
}

function checkFindings(outsideFence, reviewIndex, errors) {
  const starts = [];
  outsideFence.forEach((entry, i) => { if (entry.text === FINDINGS) starts.push(i); });
  if (starts.length === 0) { errors.push('Missing ## Findings heading.'); return; }
  if (starts.length > 1) errors.push('Duplicate ## Findings heading; it must appear exactly once.');
  const start = starts[0];
  if (reviewIndex !== -1 && start > reviewIndex) errors.push('## Findings must come before ## Human review required.');
  let end = outsideFence.findIndex((entry, i) => i > start && /^ {0,3}#{1,2}(?:\s|$)/.test(entry.text));
  if (end === -1) end = outsideFence.length;
  const section = outsideFence.slice(start + 1, end);
  const findings = [];
  for (const entry of section) {
    const heading = entry.text.match(/^ {0,3}###\s+F(\d+)\b/);
    if (heading) findings.push({ id: heading[1], evidence: [], other: false });
    else if (/^ {0,3}#{3,6}\s/.test(entry.text)) findings.push({ id: null, evidence: [], other: true });
    else if (findings.length > 0) {
      const plain = entry.text.replace(/[*_`~]/g, '').trim();
      const evidence = plain.match(/^[-+*]\s+Evidence:\s*(.*)$/i);
      if (evidence) findings[findings.length - 1].evidence.push(evidence[1].trim());
    }
  }
  const real = findings.filter(f => f.id !== null);
  if (real.length === 0 && !section.some(entry => entry.text.trim() === NO_FINDINGS)) {
    errors.push('## Findings needs at least one ### F<n> finding, or the line "- No findings in scope."');
  }
  for (const finding of real) {
    if (finding.evidence.length === 0) errors.push(`Finding F${finding.id} has no Evidence line.`);
    else if (!finding.evidence.some(text => words(text).length >= 3 && !isPlaceholder(text))) {
      errors.push(`Finding F${finding.id} has a placeholder or too-short Evidence line.`);
    }
  }
}

function checkReport(args) {
  const allowSigned = args.includes('--allow-signed');
  const files = args.filter(arg => arg !== '--allow-signed');
  if (files.length !== 1) {
    console.error('Usage: node check-review.mjs [--allow-signed] <report.md>');
    return 2;
  }
  let report;
  try {
    report = readFileSync(files[0], 'utf8');
  } catch {
    console.error('Cannot read the report file.');
    return 2;
  }

  const lines = report.replace(/^﻿/, '').split(/\r?\n/);
  const errors = [];

  const nonEmpty = lines.map(line => line.trimEnd()).filter(line => line.trim() !== '');
  const hasOpeningBanner = nonEmpty[0] === BANNER
    || (Boolean(nonEmpty[0]?.startsWith('*Important Note:')) && nonEmpty[1] === BANNER);
  if (!hasOpeningBanner) {
    errors.push('Missing exact Not legal advice banner on the first non-empty line (or directly after a role Important Note).');
  }

  const outsideFence = extractOutsideFence(lines);
  if (outsideFence.some(entry => entry.text.includes('<!--'))) {
    errors.push('HTML comments are not allowed: they can hide the review section.');
  }

  const headingIndices = [];
  outsideFence.forEach((entry, i) => { if (entry.text === HEADING) headingIndices.push(i); });
  let signedLine = null;

  if (headingIndices.length === 0) {
    errors.push('Missing ## Human review required heading.');
  } else {
    if (headingIndices.length > 1) errors.push('Duplicate ## Human review required heading; it must appear exactly once.');
    const headingIndex = headingIndices[0];
    const nextMajor = outsideFence.findIndex((entry, i) => i > headingIndex && /^ {0,3}#{1,2}(?:\s|$)/.test(entry.text));
    if (nextMajor !== -1) errors.push('No # or ## heading may follow ## Human review required; the section must close the report.');
    const section = outsideFence.slice(headingIndex + 1, nextMajor === -1 ? outsideFence.length : nextMajor);

    const reviewer = [];
    const status = [];
    const candidates = [];
    const decisions = [];
    section.forEach(({ text }, i) => {
      if (text === REVIEWER) reviewer.push(i);
      if (text === STATUS || (allowSigned && validSignedLine(text))) status.push(i);
      if (allowSigned && validSignedLine(text)) signedLine = text;
      if (isStatusLine(text)) candidates.push(i);
      if (text === DECISIONS) decisions.push(i);
    });

    if (reviewer.length === 0) errors.push('Missing exact Reviewer line in the human-review section.');
    else if (reviewer.length > 1) errors.push('Duplicate Reviewer line in the human-review section; it must appear exactly once.');
    if (status.length === 0) errors.push('Missing exact pending Status line in the human-review section' + (allowSigned ? ' (or a valid SIGNED OFF line with a name and an ISO date).' : '.'));
    else if (status.length > 1) errors.push('Duplicate Status line in the human-review section; it must appear exactly once.');
    if (candidates.some(i => !status.includes(i))) errors.push('Only the exact pending Status line is allowed in the human-review section.');
    if (decisions.length === 0) errors.push('Missing exact Decisions for the reviewer line in the human-review section.');
    else if (decisions.length > 1) errors.push('Duplicate Decisions for the reviewer line in the human-review section; it must appear exactly once.');
    if (reviewer.length >= 1 && status.length >= 1 && decisions.length >= 1
      && !(reviewer[0] < status[0] && status[0] < decisions[0])) {
      errors.push('Use the order Reviewer, Status, then Decisions for the reviewer.');
    }
    if (decisions.length === 0 || !section.slice(decisions[0] + 1).some(entry => isValidDecisionBullet(entry.text))) {
      errors.push('Missing concrete decision bullet after Decisions for the reviewer.');
    }
  }

  checkFindings(outsideFence, headingIndices.length ? headingIndices[0] : -1, errors);

  for (const entry of outsideFence) {
    if (signedLine !== null && entry.text === signedLine) continue;
    if (CLAIM.test(entry.text.replace(/[*_`~]/g, ''))) {
      errors.push('Prohibited sign-off claim on line ' + entry.lineNumber + '.');
    }
  }

  for (const error of errors) console.error(error);
  return errors.length === 0 ? 0 : 1;
}

process.exitCode = checkReport(process.argv.slice(2));
