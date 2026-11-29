#!/usr/bin/env node
// Read-only collector for one pull request: metadata and diff, printed as one JSON object.
// Usage: node pr-context.mjs --pr <number> [--repo <owner/name>]
// It runs exactly two gh reads (`gh pr view` and `gh pr diff`) with execFileSync, never through a shell.
// Exit codes: 0 success, 2 usage error (message on stderr), 3 gh missing, not signed in or pull request not found
// (a JSON object {error, detail} on stdout).
import { execFileSync } from 'node:child_process';

const PR_PATTERN = /^[1-9][0-9]{0,8}$/;
const REPO_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]*\/(?!\.{1,2}$)[A-Za-z0-9_.-]+$/;
const MAX_DIFF_CHARS = 200000;
const MAX_BUFFER = 256 * 1024 * 1024;
const VIEW_FIELDS =
  'number,title,body,author,baseRefName,headRefName,url,state,isDraft,additions,deletions,changedFiles,files,reviewDecision';

function usage(message) {
  process.stderr.write(`pr-context: ${message}\nUsage: node pr-context.mjs --pr <number> [--repo <owner/name>]\n`);
  process.exit(2);
}

function parseArgs(argv) {
  const out = { pr: undefined, repo: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    let name = argv[i];
    let value;
    const eq = name.indexOf('=');
    if (name.startsWith('--') && eq > -1) {
      value = name.slice(eq + 1);
      name = name.slice(0, eq);
    }
    if (name !== '--pr' && name !== '--repo') usage(`unknown argument ${JSON.stringify(argv[i])}; only --pr and --repo are accepted`);
    if (value === undefined) {
      i += 1;
      value = argv[i];
    }
    if (value === undefined) usage(`${name} needs a value`);
    out[name.slice(2)] = value;
  }
  if (out.pr === undefined) usage('--pr is required');
  if (!PR_PATTERN.test(out.pr)) usage('--pr must be a plain pull request number (digits only, no leading zero)');
  if (out.repo !== undefined && !REPO_PATTERN.test(out.repo)) usage('--repo must look like owner/name');
  return { pr: Number(out.pr), repo: out.repo ?? null };
}

function fail(error, detail) {
  process.stdout.write(`${JSON.stringify({ error, detail })}\n`);
  process.exit(3);
}

function gh(args) {
  const configured = process.env.PR_CONTEXT_GH || 'gh';
  const [file, prefix] = configured.endsWith('.mjs') ? [process.execPath, [configured]] : [configured, []];
  return execFileSync(file, [...prefix, ...args], {
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
}

function classify(err) {
  const stderr = String(err?.stderr ?? '').trim();
  const detail = stderr || String(err?.message ?? err);
  if (err?.code === 'ENOENT') return { error: 'gh-missing', detail: 'the gh command was not found; install the GitHub CLI or paste the diff' };
  if (/auth login|not logged in|authentication|GH_TOKEN|HTTP 401/i.test(detail)) return { error: 'gh-not-authenticated', detail };
  if (/not found|could not resolve|HTTP 404/i.test(detail)) return { error: 'pull-request-not-found', detail };
  return { error: 'gh-failed', detail };
}

const { pr, repo } = parseArgs(process.argv.slice(2));
const repoFlags = repo ? ['--repo', repo] : [];

try {
  const meta = JSON.parse(gh(['pr', 'view', String(pr), '--json', VIEW_FIELDS, ...repoFlags]));
  const fullDiff = gh(['pr', 'diff', String(pr), ...repoFlags]);
  const diffTruncated = fullDiff.length > MAX_DIFF_CHARS;
  const diff = diffTruncated ? fullDiff.slice(0, MAX_DIFF_CHARS) : fullDiff;
  process.stdout.write(
    `${JSON.stringify({ pr, repo, meta, diff, diffTruncated, diffBytes: Buffer.byteLength(fullDiff) })}\n`,
  );
} catch (err) {
  const { error, detail } = classify(err);
  fail(error, detail);
}
