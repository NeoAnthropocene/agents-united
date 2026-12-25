#!/usr/bin/env node
// Prepares one pull request to `dev`, and opens it only for exactly the state that was shown (ADR 0080, decision 6).
//
//   node pull-request.mjs prepare --checkout <folder> --title <title> --body <file> --doctor <report> --out <plan.json>
//   node pull-request.mjs open --plan <plan.json> --digest <digest>
//
// `prepare` changes nothing outside the plan file. `open` checks everything again, pushes one commit to one branch without force and opens a
// DRAFT pull request. The script cannot see the maintainer's yes: the caller shows the summary, asks, and passes the digest only after a yes.
// GitHub is read and written through `gh api` alone; `gh pr` needs GraphQL, which a cloud session refuses.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const BASE = 'dev';
const TITLE = /^(?:feat|fix|docs|test|refactor|ci|chore)(?:\([\w.-]+\))?: \S.{2,100}$/;
const BRANCH = /^[A-Za-z0-9][\w./-]{2,120}$/;
const SHA = /^[0-9a-f]{40}$/;

class Refused extends Error {}
const refuse = message => { throw new Refused(message); };
const sha256 = data => createHash('sha256').update(data).digest('hex');

/** The default way to run a program: no shell, no prompt, the output as text. */
function runProgram(program, args, { cwd, input } = {}) {
  const result = spawnSync(program, args, { cwd, input, encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GH_PROMPT_DISABLED: '1' } });
  return { status: result.status ?? -1, stdout: result.stdout ?? '', stderr: result.stderr ?? result.error?.message ?? '' };
}

export function isProtected(branch) {
  return /^(?:main|master|dev|develop|production)$/i.test(branch) || /^release(?:\/|$)/i.test(branch);
}

export function repositoryOf(url) {
  const found = /^(?:https:\/\/(?:[^@/]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(String(url).trim());
  return found ? { owner: found[1], name: found[2] } : null;
}

const SECRET_FILE = /(?:^|\/)(?:\.env(?:\.(?!example$|sample$|template$)[^/]*)?|id_(?:rsa|dsa|ecdsa|ed25519)|[^/]*\.(?:pem|p12|pfx|key))$/i;
// install output of a Host; the tracked files under .claude are the exceptions that .gitignore names
const INSTALLED = /^(?:\.agents|\.cline|\.cursor|\.codex|\.opencode|\.gemini)\/|^\.claude\/(?!settings\.json$|skills\/(?:host-update-sync|realize-for-host)\/)/;
const SECRET_TEXT = [
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/, /\bgh[pousr]_[A-Za-z0-9]{36,}\b/, /\bgithub_pat_\w{40,}\b/, /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/, /\bAIza[0-9A-Za-z_-]{35}\b/, /\bxox[abprs]-[A-Za-z0-9-]{20,}\b/, /\bhf_[A-Za-z0-9]{30,}\b/, /\bnpm_[A-Za-z0-9]{36}\b/,
];

const looksSecret = text => SECRET_TEXT.some(pattern => pattern.test(text));

/** Names of files that must not go out, and files whose ADDED lines look like a credential. The credential itself is never returned. */
export function findSecrets(files, diff) {
  const found = files.filter(file => SECRET_FILE.test(file)).map(file => `${file}: a file name for secrets`);
  // Inside a hunk every line is content, also one that reads "+++ "; a merge has one column of signs for each parent.
  let file = '', parents = 1, inHunk = false;
  for (const line of diff.split('\n')) {
    const hunk = /^(@@+) /.exec(line);
    if (hunk) { inHunk = true; parents = hunk[1].length - 1; }
    else if (line.startsWith('diff ')) inHunk = false;
    else if (!inHunk && line.startsWith('+++ ')) file = line.slice(4).replace(/^b\//, '').trim();
    else if (inHunk && line.startsWith('+'.repeat(parents)) && looksSecret(line)) found.push(`${file}: an added line looks like a credential`);
  }
  return [...new Set(found)];
}

/**
 * Secrets in any commit that the push would publish, not only in the final difference: a key that a later commit removes is public all the same.
 * `-c` shows for a merge what no parent holds, so neither a change made in the merge itself nor what `dev` already has is misjudged.
 */
function secretsInCommits(git, base, head) {
  const found = [];
  for (const sha of git('rev-list', '--reverse', `${base}..${head}`).split('\n').filter(Boolean)) {
    const show = (...args) => git('-c', 'log.showRoot=true', 'show', '--no-show-signature', '--format=', '-c', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', ...args, sha);
    const files = show('--name-only', '-z').split('\0').map(file => file.trim()).filter(Boolean);
    // --text: an attribute that calls a file binary must not hide it
    const problems = findSecrets(files, show('-p', '--text', '-U0', '--src-prefix=a/', '--dst-prefix=b/'));
    if (looksSecret(git('show', '--no-show-signature', '-s', '--format=%an%n%ae%n%cn%n%ce%n%B', sha))) problems.push('the commit message looks like it holds a credential');
    found.push(...problems.map(problem => `commit ${sha.slice(0, 8)}, ${problem}`));
  }
  return found;
}

/** Where `git push origin` really goes: `pushurl` and `pushInsteadOf` can differ from the address that is read. No address is ever printed. */
function requireOnePushAddress(git, origin) {
  const name = repository => `${repository?.owner}/${repository?.name}`.toLowerCase();
  const addresses = git('remote', 'get-url', '--push', '--all', 'origin').split('\n').filter(Boolean).map(repositoryOf);
  if (addresses.length !== 1 || name(addresses[0]) !== name(origin)) refuse(`git would push to another place than ${origin.owner}/${origin.name}, or to more than one; the push address of origin must be exactly that repository`);
}

/** Reads the whole state again; `prepare` and `open` both use it, so nothing can change unseen between them. */
export function readState({ checkout, title, body, doctor }, run = runProgram) {
  const git = (...args) => {
    const result = run('git', args, { cwd: checkout });
    if (result.status !== 0) refuse(`git ${args[0]} failed: ${result.stderr.trim().split('\n')[0].slice(0, 200)}`);
    return result.stdout.trim();
  };
  if (!TITLE.test(title)) refuse('the title must be a Conventional Commit line, for example "feat(scope): what changes"');
  if (path.resolve(git('rev-parse', '--show-toplevel')) !== path.resolve(checkout)) refuse('--checkout must be the top folder of the checkout');
  const branch = git('branch', '--show-current');
  if (!branch) refuse('the checkout is on no branch');
  if (isProtected(branch) || !BRANCH.test(branch) || branch.includes('..')) refuse(`"${branch}" is protected or no usable branch name; a pull request needs a branch of its own`);
  if (git('status', '--porcelain') !== '') refuse('there are uncommitted or untracked files; commit them or take them out first');
  const head = git('rev-parse', 'HEAD');

  const target = repositoryOf(JSON.parse(fs.readFileSync(path.join(checkout, 'package.json'), 'utf8')).repository?.url ?? '');
  const origin = repositoryOf(git('config', '--get', 'remote.origin.url'));
  if (!target || !origin) refuse('origin and the repository in package.json must both be GitHub addresses');
  requireOnePushAddress(git, origin);
  git('fetch', '--quiet', 'origin', BASE);
  const base = git('rev-parse', 'FETCH_HEAD');
  if (run('git', ['merge-base', '--is-ancestor', base, head], { cwd: checkout }).status !== 0) refuse(`the branch does not contain the newest ${BASE}; merge origin/${BASE} into it (no rebase), run the checks again and prepare again`);
  const files = git('-c', 'core.quotePath=false', 'diff', '--name-only', '--no-renames', `${base}...${head}`).split('\n').filter(Boolean);
  if (files.length === 0) refuse(`the branch has no change against ${BASE}`);
  const diff = git('diff', '--no-color', '--no-ext-diff', '--no-textconv', `${base}...${head}`);
  const installed = files.filter(file => INSTALLED.test(file));
  if (installed.length > 0) refuse(`install output of a Host is in the change: ${installed.slice(0, 5).join(', ')}`);
  const secrets = secretsInCommits(git, base, head);
  if (secrets.length > 0) refuse(`possible secrets: ${secrets.slice(0, 5).join('; ')}. The push would publish every commit, so a later removal does not help: cut a new branch without that commit, and replace the credential if it is real`);

  const bodyText = fs.readFileSync(body, 'utf8').replace(/\r\n/g, '\n'), report = fs.readFileSync(doctor, 'utf8');
  if (bodyText.trim().length < 80) refuse('the body is empty or too short to review');
  if (looksSecret(bodyText) || looksSecret(title)) refuse('possible secrets in the title or the body');
  if (!/^#+ .*repo doctor|^repo doctor:/im.test(bodyText)) refuse('the body has no line "Repo doctor: <result>" (ADR 0080, decision 5)');
  const checked = /^Checkout: .* at `([0-9a-f]{7,40})`/m.exec(report)?.[1];
  if (!checked || !head.startsWith(checked)) refuse('the repo doctor report is not about this commit; run it again');
  if (/^Checkout: .*\(uncommitted changes: yes\)/m.test(report)) refuse('the repo doctor ran with uncommitted changes; run it again on the commit');

  const pulls = run('gh', ['api', '--method', 'GET', `repos/${target.owner}/${target.name}/pulls`, '-f', `head=${origin.owner}:${branch}`, '-f', 'state=all', '-f', 'per_page=100']);
  if (pulls.status !== 0) refuse('the pull requests of this branch could not be read, so nothing is prepared or opened');
  let list;
  try { list = JSON.parse(pulls.stdout); } catch { list = null; }
  if (!Array.isArray(list)) refuse('GitHub gave no usable list of pull requests');
  if (list.length > 0) refuse(`the branch already has pull request #${list[0].number} (${list[0].merged_at ? 'merged' : list[0].state}); ${list[0].state === 'open' && !list[0].merged_at ? 'this route opens new ones only' : 'cut a new branch from a fresh origin/dev'}`);

  const commits = git('log', '--no-show-signature', '--format=%h %s', `${base}..${head}`).split('\n').filter(Boolean);
  const state = { version: 1, checkout: path.resolve(checkout), body: path.resolve(body), doctor: path.resolve(doctor), target: `${target.owner}/${target.name}`, origin: `${origin.owner}/${origin.name}`, branch, base: BASE, baseCommit: base, head, title, bodySha256: sha256(bodyText), diffSha256: sha256(diff), files, commits };
  return { state, digest: sha256(JSON.stringify(state)).slice(0, 16), bodyText };
}

export function summary({ state, digest }) {
  const shown = (list, limit) => [...list.slice(0, limit).map(item => `  ${item}`), ...(list.length > limit ? [`  and ${list.length - limit} more`] : [])];
  return [
    `Prepared, nothing pushed: "${state.title}"`,
    `${state.origin} ${state.branch} at ${state.head.slice(0, 8)} -> ${state.target} ${state.base}, as a draft`,
    `Commits (${state.commits.length}):`, ...shown(state.commits, 20),
    `Files (${state.files.length}):`, ...shown(state.files, 40),
    `Digest: ${digest}`,
    'Show this, the diff and the body to the maintainer and ask for a yes to this one pull request. Without a yes, stop here.',
  ].join('\n');
}

export function prepare(options, run) {
  const found = readState(options, run);
  fs.writeFileSync(options.out, `${JSON.stringify({ digest: found.digest, state: found.state }, null, 2)}\n`);
  return found;
}

export function open({ plan, digest }, run = runProgram) {
  const saved = JSON.parse(fs.readFileSync(plan, 'utf8'));
  if (digest !== saved.digest) refuse('the digest is not the one of the plan');
  const { state, digest: now, bodyText } = readState(saved.state, run);
  if (now !== saved.digest) refuse('something changed since the plan was shown; prepare again and ask again');
  if (!SHA.test(state.head)) refuse('no usable commit');
  // one commit to one new branch; without force, git itself refuses to replace other work
  const pushed = run('git', ['push', '--no-follow-tags', '--recurse-submodules=no', 'origin', `${state.head}:refs/heads/${state.branch}`], { cwd: state.checkout });
  if (pushed.status !== 0) refuse(`the push failed, no pull request was opened: ${pushed.stderr.trim().split('\n').at(-1).slice(0, 200)}`);
  const request = { title: state.title, head: `${state.origin.split('/')[0]}:${state.branch}`, base: BASE, body: bodyText, draft: true };
  const opened = run('gh', ['api', '--method', 'POST', `repos/${state.target}/pulls`, '--input', '-'], { input: JSON.stringify(request) });
  let answer;
  try { answer = JSON.parse(opened.stdout); } catch { answer = null; }
  if (opened.status !== 0 || !Number.isInteger(answer?.number)) refuse(`the branch ${state.branch} is pushed, but GitHub did not confirm a pull request; look on GitHub before you try again`);
  return { number: answer.number, url: `https://github.com/${state.target}/pull/${answer.number}`, head: state.head };
}

function parse(argv) {
  const [command, ...rest] = argv, names = { prepare: ['checkout', 'title', 'body', 'doctor', 'out'], open: ['plan', 'digest'] }[command];
  if (!names || rest.length !== names.length * 2) return null;
  const options = {};
  for (let i = 0; i < rest.length; i += 2) {
    const name = rest[i].slice(2);
    if (!rest[i].startsWith('--') || !names.includes(name) || name in options) return null;
    if (!['title', 'digest'].includes(name) && !path.isAbsolute(rest[i + 1])) return null;
    options[name] = rest[i + 1];
  }
  return { command, options };
}

function main() {
  const chosen = parse(process.argv.slice(2));
  if (!chosen) {
    process.stderr.write('usage: pull-request.mjs prepare --checkout <folder> --title <title> --body <file> --doctor <report> --out <plan.json>\n       pull-request.mjs open --plan <plan.json> --digest <digest>\nAll paths are absolute.\n');
    return 2;
  }
  try {
    if (chosen.command === 'prepare') process.stdout.write(`${summary(prepare(chosen.options))}\n`);
    else {
      const { number, url, head } = open(chosen.options);
      process.stdout.write(`Draft pull request #${number} is open: ${url} (commit ${head.slice(0, 8)})\n`);
    }
    return 0;
  } catch (error) {
    process.stderr.write(`Refused: ${error.message}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) process.exitCode = main();
