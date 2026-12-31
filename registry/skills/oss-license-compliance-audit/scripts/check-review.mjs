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
const REVIEW_CLAIM = /\b(?:signed[\s-]+off|sign[\s-]+off\s+(?:complete|completed|granted|done|given)|approved\s+by|(?:is|are|was|were|been|already)\s+approved|reviewed\s+by|(?:already|been)\s+reviewed|review\s+(?:is\s+|was\s+)?(?:complete|completed|done|finished)|no\s+further\s+review|no\s+review\s+(?:is\s+)?(?:needed|required|necessary)|(?:is|are|was|were|been|confirmed|verified|deemed|found)\s+(?:fully\s+)?compliant|licen[cs]e[\s-]+compliant)\b/i;
const SETEXT_UNDERLINE = /^ {0,3}(?:={2,}|-{2,})[ \t]*$/;
const HTML_TAG = /(?:<\/[a-z][a-z0-9-]*(?:\s*>|\s|$)|<(?:style|script|div|details|summary|span|template|iframe|noscript|object|embed|svg|math|dialog|section|article|aside|header|footer|main|nav|blockquote|pre|table|thead|tbody|tfoot|tr|td|th|ul|ol|li|form|textarea|select|button|input|label|p|a|img|link|meta|body|html|head|h[1-6]|br|hr)\b(?:\s|\/|>|$)|^ {0,3}<[a-z][a-z0-9-]*(?:\s|$)|<[a-z][a-z0-9-]*(?:[ \t]+[^>]*\/?|\/)?>|<!(?:[a-z]|\[CDATA\[)|<\?)/i;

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
  const match = text.match(/^[ \t]+(?:[-+*]|\d+[.)])[ \t]+(.*)$/);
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

function isSetextHeading(outsideFence, index) {
  if (index < 0 || index + 1 >= outsideFence.length) return false;
  const current = outsideFence[index];
  const next = outsideFence[index + 1];
  if (next.lineNumber !== current.lineNumber + 1) return false;
  const text = current.text;
  if (text.trim() === '') return false;
  if (/^ {0,3}(?:#{1,6}(?:\s|$)|>|(?:[-+*]|\d+[.)])[ \t]+|\|)/.test(text)) return false;
  if (/^ {0,3}(?:=+|-+|\*+|_+)[ \t]*$/.test(text)) return false;
  return SETEXT_UNDERLINE.test(next.text);
}

function isMajorHeadingAt(outsideFence, index) {
  return /^ {0,3}#{1,2}(?:\s|$)/.test(outsideFence[index].text) || isSetextHeading(outsideFence, index);
}

function checkFindings(outsideFence, reviewIndex, errors) {
  const starts = [];
  outsideFence.forEach((entry, i) => { if (entry.text === FINDINGS) starts.push(i); });
  if (starts.length === 0) { errors.push('Missing ## Findings heading.'); return; }
  if (starts.length > 1) errors.push('Duplicate ## Findings heading; it must appear exactly once.');
  const start = starts[0];
  if (reviewIndex !== -1 && start > reviewIndex) errors.push('## Findings must come before ## Human review required.');
  let end = outsideFence.findIndex((entry, i) => i > start && isMajorHeadingAt(outsideFence, i));
  if (end === -1) end = outsideFence.length;
  const section = outsideFence.slice(start + 1, end);

  const findings = [];
  let activeFinding = null;
  let inNonConformingHeading = false;
  let hasNonConforming = false;
  let noFindingsCount = 0;

  for (const entry of section) {
    if (entry.text === NO_FINDINGS) {
      noFindingsCount += 1;
      continue;
    }
    const heading = entry.text.match(/^ {0,3}###\s+F(\d+)\b/);
    if (heading) {
      activeFinding = { id: heading[1], evidence: [] };
      findings.push(activeFinding);
      inNonConformingHeading = false;
      continue;
    }
    if (/^ {0,3}#{3,}(?:\s|$)/.test(entry.text)) {
      activeFinding = null;
      inNonConformingHeading = true;
      hasNonConforming = true;
      errors.push(`Finding on line ${entry.lineNumber} without the F<n> form or without evidence.`);
      continue;
    }
    if (activeFinding !== null) {
      const plain = entry.text.replace(/[*_`~]/g, '').trim();
      const evidence = plain.match(/^[-+*]\s+Evidence:\s*(.*)$/i);
      if (evidence) activeFinding.evidence.push(evidence[1].trim());
    } else if (!inNonConformingHeading && /^ {0,3}(?:[-+*]|\d+[.)])[ \t]+/.test(entry.text)) {
      hasNonConforming = true;
      errors.push(`Finding on line ${entry.lineNumber} without the F<n> form or without evidence.`);
    }
  }

  if (noFindingsCount > 0 && (findings.length > 0 || hasNonConforming)) {
    errors.push('"- No findings in scope." is allowed only when no other finding is present.');
  }
  if (noFindingsCount > 1) {
    errors.push('Duplicate "- No findings in scope." line in ## Findings.');
  }
  if (findings.length === 0 && !hasNonConforming && noFindingsCount === 0) {
    errors.push('## Findings needs at least one ### F<n> finding, or the line "- No findings in scope."');
  }
  for (const finding of findings) {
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
  for (const entry of outsideFence) {
    if (HTML_TAG.test(entry.text.replace(/`[^`]+`/g, ''))) {
      errors.push('HTML tags are not allowed outside code fences (line ' + entry.lineNumber + ').');
    }
  }

  const headingIndices = [];
  outsideFence.forEach((entry, i) => { if (entry.text === HEADING) headingIndices.push(i); });
  let signedLine = null;

  if (headingIndices.length === 0) {
    errors.push('Missing ## Human review required heading.');
  } else {
    if (headingIndices.length > 1) errors.push('Duplicate ## Human review required heading; it must appear exactly once.');
    const headingIndex = headingIndices[0];
    const nextMajor = outsideFence.findIndex((entry, i) => i > headingIndex && isMajorHeadingAt(outsideFence, i));
    if (nextMajor !== -1) errors.push('No # or ## heading (ATX or Setext) may follow ## Human review required; the section must close the report.');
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
    let hasDecision = false;
    if (decisions.length >= 1) {
      for (let i = decisions[0] + 1; i < section.length; i += 1) {
        const entry = section[i];
        if (entry.text.trim() === '') continue;
        if (/^ {0,3}#+(?:\s|$)/.test(entry.text) || isSetextHeading(outsideFence, headingIndex + 1 + i)) break;
        if (!/^[ \t]+/.test(entry.text)) break;
        if (isValidDecisionBullet(entry.text)) hasDecision = true;
      }
    }
    if (!hasDecision) {
      errors.push('Missing concrete decision bullet directly under Decisions for the reviewer.');
    }
    if (!(allowSigned && signedLine !== null)) {
      const scanStart = status.length > 0 ? headingIndex + 1 + status[0] + 1 : headingIndex + 1;
      for (let i = scanStart; i < outsideFence.length; i += 1) {
        const entry = outsideFence[i];
        if (REVIEW_CLAIM.test(entry.text.replace(/[*_`~]/g, ''))) {
          errors.push('Prohibited review sign-off or compliance claim on line ' + entry.lineNumber + '.');
        }
      }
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
