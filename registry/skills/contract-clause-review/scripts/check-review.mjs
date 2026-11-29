import { readFileSync } from 'node:fs';

const BANNER = "> **Not legal advice.** This is a structured review to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.";
const HEADING = '## Human review required';
const REVIEWER = "- Reviewer: a qualified lawyer admitted where the contract's governing law applies";
const STATUS = '- Status: NOT REVIEWED. Do not sign, accept or send redlines before this review.';
const DECISIONS = '- Decisions for the reviewer:';
const SIGN_OFF = /\b(?:safe\s+to\s+sign|approved\s+by\s+legal|status:\s*reviewed)\b/i;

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

  const lines = report.split(/\r?\n/);
  const errors = [];
  if (lines.find(line => line.trim()) !== BANNER) {
    errors.push('Missing exact Not legal advice banner on the first non-empty line.');
  }

  const heading = lines.indexOf(HEADING);
  if (heading === -1) {
    errors.push('Missing ## Human review required heading.');
  }
  const nextHeading = heading === -1 ? -1 : lines.findIndex((line, index) =>
    index > heading && /^ {0,3}#{1,6}(?:\s|$)/.test(line));
  const section = heading === -1 ? [] : lines.slice(heading + 1, nextHeading === -1 ? lines.length : nextHeading);
  const reviewer = section.indexOf(REVIEWER);
  const status = section.indexOf(STATUS);
  const decisions = section.indexOf(DECISIONS);
  if (reviewer === -1) errors.push('Missing exact Reviewer line in the human-review section.');
  if (status === -1) errors.push('Missing exact Status line in the human-review section.');
  if (decisions === -1) errors.push('Missing exact Decisions for the reviewer line in the human-review section.');
  const firstDecision = decisions === -1 ? '' : section.slice(decisions + 1).find(line => line.trim()) ?? '';
  if (!/^\s*[-+*][ \t]+\S/.test(firstDecision) || firstDecision === REVIEWER || firstDecision === STATUS) {
    errors.push('Missing decision bullet after Decisions for the reviewer.');
  }
  if (reviewer !== -1 && status !== -1 && decisions !== -1 && !(reviewer < status && status < decisions)) {
    errors.push('Use the order Reviewer, Status, then Decisions for the reviewer.');
  }

  for (const [index, line] of lines.entries()) {
    if (SIGN_OFF.test(line)) errors.push('Prohibited sign-off claim on line ' + (index + 1) + '.');
  }
  for (const error of errors) console.error(error);
  return errors.length === 0 ? 0 : 1;
}

process.exitCode = checkReport(process.argv.slice(2));
