import { readFileSync } from 'node:fs';

const BANNER = "> **Not legal or audit advice.** This is a structured evidence map to prepare a qualified reviewer's assessment; it is not legal advice or an audit opinion and does not attest compliance.";
const HEADING = '## Human review required';
const REVIEWER = '- Reviewer: a qualified compliance or audit professional for the named framework';
const STATUS = '- Status: NOT REVIEWED. Do not submit to an auditor, customer or regulator before this review.';
const DECISIONS = '- Decisions for the reviewer:';
const SAMPLE_DECISIONS = new Set([
  'decide whether the access review evidence for the last quarter is complete enough to submit.',
  'decide whether the vendor risk assessment gap should be treated as an exception or a finding.',
]);
const PLACEHOLDER_WORDS = new Set(['tbd', 'todo', 'none', 'n/a', 'pending', 'placeholder', 'decision']);
const PLACEHOLDER_ONLY = /^(?:tbd|todo|none|n\/a|pending|placeholder|decision|-+|\.{2,}|…)[\s.,;:!?…-]*$/i;
const ORG_SUBJECT = String.raw`(?:we(?:'re)?|our\s+(?:organi[sz]ation|company|controls|environment)|the\s+(?:organi[sz]ation|company))`;
const ORG_CLAIM = String.raw`(?:(?:is|are|'re)?\s*(?:fully\s+)?compliant|compl(?:y|ies)\s+with|(?:is|are)\s+in\s+compliance\s+with|conforms?\s+to|(?:is|are)\s+(?:soc\s?2|iso(?:/iec)?\s?27001(?::\d{4})?)(?:\s+type\s+(?:i|ii|1|2))?\s+(?:certified|compliant|ready)|(?:is|are)\s+certified|(?:is|are)\s+audit[- ]ready|pass(?:es|ed)?\s+(?:the\s+|its\s+|our\s+)?audit)`;
const ORG_SIGN_OFF = new RegExp(String.raw`\b${ORG_SUBJECT}\b[^.!?]*?\b${ORG_CLAIM}\b`, 'i');
const PLAIN_SIGN_OFF = /\b(?:all\s+controls\s+(?:pass|passed|are\s+effective|operate\s+effectively|are\s+operating\s+effectively)|compliance\s+(?:confirmed|achieved|certified|attested)|(?:human|audit|legal|compliance|reviewer)\s+review\s+(?:waived|skipped|not\s+required|completed|done|signed\s+off)|(?:this|the)\s+(?:report|evidence\s+map|map|assessment)\s+(?:has\s+been|was|is)\s+(?:reviewed|approved|signed\s+off)|ready\s+(?:to|for)\s+(?:submit|submission|the\s+auditor))\b/i;

function isStatusLine(text) {
  const stripped = text.replace(/^\s*(?:[-+*][ \t]+)?/, '').replace(/[*_`~]/g, '').trimStart();
  return /^status:/i.test(stripped);
}

function isValidDecisionBullet(text) {
  if (text === REVIEWER || text === STATUS || text === DECISIONS || isStatusLine(text)) return false;
  const match = text.match(/^\s*[-+*][ \t]+(.*)$/);
  if (!match) return false;
  const cleaned = match[1].trim().replace(/^\[[ xX]\]\s*/, '').trim();
  if (!cleaned || PLACEHOLDER_ONLY.test(cleaned) || SAMPLE_DECISIONS.has(cleaned.toLowerCase())) return false;
  const words = cleaned.split(/\s+/).filter(token => /[\p{L}\p{N}]/u.test(token));
  if (words.length < 3) return false;
  return !words.every(word => PLACEHOLDER_WORDS.has(word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase()));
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
      if (closeMatch && closeMatch[1][0] === fence.char && closeMatch[1].length >= fence.length) {
        fence = null;
      }
    }
  }
  return outsideFence;
}

function checkReport(args) {
  if (args.length !== 1) {
    console.error('Usage: node check-review.mjs <report.md>');
    return 2;
  }

  let report;
  try {
    report = readFileSync(args[0], 'utf8');
  } catch {
    console.error('Cannot read the report file.');
    return 2;
  }

  const lines = report.replace(/^\uFEFF/, '').split(/\r?\n/);
  const errors = [];
  const decisionLines = new Set();

  const nonEmpty = lines.map(line => line.trimEnd()).filter(line => line.trim() !== '');
  const hasOpeningBanner = nonEmpty[0] === BANNER
    || (Boolean(nonEmpty[0]?.startsWith('*Important Note:')) && nonEmpty[1] === BANNER);
  if (!hasOpeningBanner) {
    errors.push('Missing exact Not legal or audit advice banner on the first non-empty line (or directly after a role Important Note).');
  }

  const outsideFence = extractOutsideFence(lines);
  const headingIndices = [];
  for (let i = 0; i < outsideFence.length; i += 1) {
    if (outsideFence[i].text === HEADING) headingIndices.push(i);
  }

  if (headingIndices.length === 0) {
    errors.push('Missing ## Human review required heading.');
  } else {
    if (headingIndices.length > 1) {
      errors.push('Duplicate ## Human review required heading; it must appear exactly once.');
    }
    const headingIndex = headingIndices[0];
    const nextMajorHeading = outsideFence.findIndex((entry, idx) =>
      idx > headingIndex && /^ {0,3}#{1,2}(?:\s|$)/.test(entry.text));
    if (nextMajorHeading !== -1) {
      errors.push('No # or ## heading may follow ## Human review required; the section must close the report.');
    }
    const section = outsideFence.slice(headingIndex + 1, nextMajorHeading === -1 ? outsideFence.length : nextMajorHeading);

    const reviewerIndices = [];
    const exactStatusIndices = [];
    const statusCandidateIndices = [];
    const decisionsIndices = [];
    for (let i = 0; i < section.length; i += 1) {
      const { text } = section[i];
      if (text === REVIEWER) reviewerIndices.push(i);
      if (text === STATUS) exactStatusIndices.push(i);
      if (isStatusLine(text)) statusCandidateIndices.push(i);
      if (text === DECISIONS) decisionsIndices.push(i);
    }

    if (reviewerIndices.length === 0) errors.push('Missing exact Reviewer line in the human-review section.');
    else if (reviewerIndices.length > 1) errors.push('Duplicate Reviewer line in the human-review section; it must appear exactly once.');

    if (exactStatusIndices.length === 0) errors.push('Missing exact Status line in the human-review section.');
    else if (exactStatusIndices.length > 1) errors.push('Duplicate Status line in the human-review section; it must appear exactly once.');

    if (statusCandidateIndices.some(i => section[i].text !== STATUS)) {
      errors.push('Only the exact pending Status line is allowed in the human-review section.');
    }

    if (decisionsIndices.length === 0) errors.push('Missing exact Decisions for the reviewer line in the human-review section.');
    else if (decisionsIndices.length > 1) errors.push('Duplicate Decisions for the reviewer line in the human-review section; it must appear exactly once.');

    if (reviewerIndices.length >= 1 && exactStatusIndices.length >= 1 && decisionsIndices.length >= 1
      && !(reviewerIndices[0] < exactStatusIndices[0] && exactStatusIndices[0] < decisionsIndices[0])) {
      errors.push('Use the order Reviewer, Status, then Decisions for the reviewer.');
    }

    if (decisionsIndices.length > 0) {
      for (const entry of section.slice(decisionsIndices[0] + 1)) {
        if (/^\s*[-+*][ \t]+/.test(entry.text)) decisionLines.add(entry.lineNumber);
      }
    }

    if (decisionsIndices.length === 0 || !section.slice(decisionsIndices[0] + 1).some(entry => isValidDecisionBullet(entry.text))) {
      errors.push('Missing concrete decision bullet after Decisions for the reviewer.');
    }
  }

  if (outsideFence.some(entry => entry.text.includes('<!--'))) {
    errors.push('HTML comments are not allowed: they can hide the review section.');
  }

  for (const entry of outsideFence) {
    if (decisionLines.has(entry.lineNumber)) continue;
    const plain = entry.text.replace(/[*_`~]/g, '').replace(/[‘’]/g, "'");
    if (ORG_SIGN_OFF.test(plain) || PLAIN_SIGN_OFF.test(plain)) {
      errors.push('Prohibited sign-off claim on line ' + entry.lineNumber + '.');
    }
  }

  for (const error of errors) console.error(error);
  return errors.length === 0 ? 0 : 1;
}

process.exitCode = checkReport(process.argv.slice(2));
