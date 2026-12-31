#!/usr/bin/env node
// repo-doctor fast checks (Plan 052 step 1, ADR 0080). Reads an agents-universe checkout and prints one JSON line:
// { ok, root, checks, skipped, findings: [{ check, evidence, proposedFix }] }. Writes nothing except the --out report.
// Exit 0: no finding. Exit 1: findings. Exit 2: usage error or not an agents-universe checkout.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CHECKS = ['catalogue-counts', 'relative-links', 'plans-index', 'adr-numbers'];
const REPORT_NAME = '.repo-doctor-report.md';
const ROOT_DOCS = ['README.md', 'PROJECT.md', 'CONTEXT.md', 'ROADMAP.md', 'AGENTS.md', 'CLAUDE.md', 'TEST_INFRA.md', 'CHANGELOG.md', 'TEST_READY.md', 'CONTRIBUTING.md', 'CREDITS.md'];
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const CLOSING_FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const CODE_SPAN = /(?<!`)(`+)(?!`)((?:(?!\n[ \t]*\n)[\s\S])*?)(?<!`)\1(?!`)/g;
const INLINE_LINK = /((?<!\\)!)?\[((?:(?!\n[ \t]*\n)(?:[^[\]]|\[[^[\]]*\]))*)\]\(\s*<?([^()\s<>]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;

function parseArgs(argv) {
  const args = { root: undefined, out: undefined, offline: false, base: 'origin/dev', prJson: undefined };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--offline') args.offline = true;
    else if ((flag === '--root' || flag === '--out' || flag === '--base') && argv[i + 1] !== undefined) args[flag.slice(2)] = argv[++i];
    else if (flag === '--pr-json' && argv[i + 1] !== undefined) args.prJson = argv[++i];
    else return { error: `Unknown or incomplete option ${flag}.` };
  }
  if (!args.root) return { error: 'Missing --root <absolute checkout path>.' };
  return args;
}

function stop(message) {
  process.stdout.write(`${JSON.stringify({ ok: false, error: message })}\n`);
  process.exit(2);
}

const rel = (root, file) => path.relative(root, file).split(path.sep).join('/');

function markdownUnder(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? markdownUnder(full) : entry.name.endsWith('.md') ? [full] : [];
  });
}

/** Inline links and images outside fences; brackets inside code spans are blanked so an example is not read as a link. */
function inlineLinks(markdown) {
  const kept = [];
  let fence;
  for (const line of markdown.split(/\r?\n/)) {
    const open = FENCE.exec(line);
    if (fence !== undefined) {
      const close = CLOSING_FENCE.exec(line);
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) fence = undefined;
      kept.push('');
    } else if (open) {
      fence = open[1];
      kept.push('');
    } else kept.push(line);
  }
  const text = kept.join('\n').replace(CODE_SPAN, span => span.replace(/[[\]()]/g, ' '));
  return [...text.matchAll(INLINE_LINK)].map(match => ({ image: match[1] === '!', target: match[3] }));
}

function relativeTarget(target) {
  if (target.startsWith('#') || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(target) || target.startsWith('/') || target.startsWith('~')) return undefined;
  let file = target.split('#')[0];
  try { file = decodeURI(file); } catch { /* a malformed escape is checked as written */ }
  return file === '' ? undefined : file;
}

function resolvedLinks(file) {
  return inlineLinks(fs.readFileSync(file, 'utf8')).flatMap(link => {
    const target = relativeTarget(link.target);
    return target === undefined ? [] : [{ ...link, absolute: path.resolve(path.dirname(file), target) }];
  });
}

/** The 1-based line of the first `](target` in the file, for the evidence. */
function lineOf(file, target) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const index = lines.findIndex(line => line.includes(`](${target}`) || line.includes(`](<${target}`));
  return index >= 0 ? index + 1 : undefined;
}

const at = (root, file, target) => {
  const line = lineOf(file, target);
  return line === undefined ? rel(root, file) : `${rel(root, file)}:${line}`;
};

/** Inside the checkout and present with this exact case in every segment, as on a case-sensitive file system. */
function existsExactly(root, absolute) {
  const inside = path.relative(root, absolute);
  if (inside === '..' || inside.startsWith(`..${path.sep}`) || path.isAbsolute(inside)) return false;
  let dir = root;
  for (const segment of inside.split(path.sep).filter(Boolean)) {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory() || !fs.readdirSync(dir).includes(segment)) return false;
    dir = path.join(dir, segment);
  }
  return true;
}

function catalogueCounts(root) {
  const findings = [];
  const catalogue = path.join(root, 'docs', 'catalogue.md');
  if (!fs.existsSync(catalogue)) return [{ check: 'catalogue-counts', evidence: 'docs/catalogue.md is missing.', proposedFix: 'Restore docs/catalogue.md from the base branch.' }];
  const text = fs.readFileSync(catalogue, 'utf8');
  const line = text.split(/\r?\n/).find(row => row.includes('**In numbers:**'));

  const skillsDir = path.join(root, 'registry', 'skills');
  const skills = fs.existsSync(skillsDir) ? fs.readdirSync(skillsDir).filter(name => fs.existsSync(path.join(skillsDir, name, 'SKILL.md'))) : [];
  const workflows = skills.filter(name => name.startsWith('workflow-')).length;
  const agentsDir = path.join(root, 'registry', 'agents');
  const agents = fs.existsSync(agentsDir) ? fs.readdirSync(agentsDir).filter(name => name.endsWith('.md')) : [];
  const orchestrators = agents.filter(name => name.startsWith('orchestrator-')).length;
  const bundles = Object.values(JSON.parse(fs.readFileSync(path.join(root, 'registry', 'bundles.json'), 'utf8')).bundles ?? {});
  const endUser = bundles.filter(bundle => bundle.status !== 'under-construction').length;

  const expected = [
    [/(\d+) end-user bundles/, endUser, 'end-user bundles', 'registry/bundles.json (status other than under-construction)'],
    [/(\d+) canonical agents/, agents.length, 'canonical agents', 'registry/agents'],
    [/\((\d+) orchestrators/, orchestrators, 'orchestrators', 'registry/agents (orchestrator-*)'],
    [/(\d+) sub-agents/, agents.length - orchestrators, 'sub-agents', 'registry/agents'],
    [/(\d+) skills/, skills.length, 'skills', 'registry/skills'],
    [/(\d+) domain skills/, skills.length - workflows, 'domain skills', 'registry/skills'],
    [/(\d+) workflow playbooks/, workflows, 'workflow playbooks', 'registry/skills (workflow-*)'],
  ];
  if (!line) findings.push({ check: 'catalogue-counts', evidence: 'docs/catalogue.md has no "**In numbers:**" line.', proposedFix: 'Restore the "**In numbers:**" line in docs/catalogue.md.' });
  const lineNo = line ? text.split(/\r?\n/).indexOf(line) + 1 : 0;
  for (const [pattern, actual, label, source] of line ? expected : []) {
    const match = pattern.exec(line);
    if (!match) {
      findings.push({ check: 'catalogue-counts', evidence: `docs/catalogue.md:${lineNo} "**In numbers:**" line states no count of ${label}.`,
        proposedFix: `Restore "${actual} ${label}" to the "**In numbers:**" line of docs/catalogue.md, counted from ${source}.` });
      continue;
    }
    const stated = Number(match[1]);
    if (stated !== actual) {
      findings.push({
        check: 'catalogue-counts',
        evidence: `docs/catalogue.md says ${stated} ${label}; ${source.split(' ')[0]} has ${actual}.`,
        proposedFix: `Set the "**In numbers:**" line of docs/catalogue.md (and every other sentence there that repeats it) to ${actual} ${label}, counted from ${source}.`,
      });
    }
  }
  // The catalogue sentence repeats the Skill counts: "The N skills are ... N are **domain skills** ... N are **workflow playbooks**".
  const rows = text.split(/\r?\n/);
  const sentence = rows.findIndex(row => /^The \d+ skills are/.test(row));
  if (sentence < 0) {
    findings.push({ check: 'catalogue-counts', evidence: 'docs/catalogue.md has no catalogue sentence ("The N skills are …").',
      proposedFix: `Restore the catalogue sentence with ${skills.length} skills, ${skills.length - workflows} domain skills and ${workflows} workflow playbooks.` });
  } else {
    const row = rows[sentence];
    for (const [pattern, actual, label] of [[/^The (\d+) skills/, skills.length, 'skills'], [/(\d+) are \*\*domain skills\*\*/, skills.length - workflows, 'domain skills'], [/(\d+) are \*\*workflow playbooks\*\*/, workflows, 'workflow playbooks']]) {
      const match = pattern.exec(row);
      if (!match) {
        findings.push({ check: 'catalogue-counts', evidence: `docs/catalogue.md:${sentence + 1} catalogue sentence states no count of ${label}.`,
          proposedFix: `Restore "${actual}" ${label} to the catalogue sentence at docs/catalogue.md:${sentence + 1}.` });
      } else if (Number(match[1]) !== actual) {
        findings.push({ check: 'catalogue-counts', evidence: `docs/catalogue.md:${sentence + 1} says ${match[1]} ${label}; registry/skills has ${actual}.`,
          proposedFix: `Set the catalogue sentence at docs/catalogue.md:${sentence + 1} to ${actual} ${label}.` });
      }
    }
  }
  return findings;
}

function linkFiles(root) {
  return [
    ...ROOT_DOCS.map(name => path.join(root, name)).filter(file => fs.existsSync(file)),
    ...markdownUnder(path.join(root, 'docs')),
    ...markdownUnder(path.join(root, 'plans')),
  ];
}

function relativeLinks(root) {
  const findings = [];
  for (const file of linkFiles(root)) {
    for (const link of resolvedLinks(file)) {
      const first = path.relative(root, link.absolute).split(path.sep)[0].toLowerCase();
      if (first === 'scratch') {
        findings.push({ check: 'relative-links', evidence: `${at(root, file, link.target)} links ${link.target}, inside the ignored scratch/ folder.`,
          proposedFix: `Name the local path as plain text in ${rel(root, file)}, or move the evidence into the repository and link it there.` });
      } else if (!existsExactly(root, link.absolute)) {
        findings.push({ check: 'relative-links', evidence: `${at(root, file, link.target)} links ${link.target}, which does not exist.`,
          proposedFix: `Point the link in ${rel(root, file)} at the file that exists (check the ../ depth and the exact case), or remove it.` });
      }
    }
  }
  return findings;
}

function plansIndex(root) {
  const plansDir = path.join(root, 'plans');
  if (!fs.existsSync(plansDir)) return [];
  const index = path.join(plansDir, 'README.md');
  const isPlan = file => path.dirname(file) === plansDir && /^\d{3}-.*\.md$/.test(path.basename(file));
  const plans = fs.readdirSync(plansDir).map(name => path.join(plansDir, name)).filter(isPlan);
  if (!existsExactly(root, index)) {
    return plans.length === 0 ? [] : [{ check: 'plans-index', evidence: `plans/README.md is missing; ${plans.length} numbered plans have no index.`,
      proposedFix: 'Restore plans/README.md from the base branch.' }];
  }
  // A link counts only when its target exists with the exact case, so Windows and Linux agree.
  const plansFrom = file => resolvedLinks(file).filter(link => !link.image && isPlan(link.absolute) && existsExactly(root, link.absolute)).map(link => link.absolute);
  const direct = new Set(plansFrom(index));
  const reached = new Set(direct);
  for (const plan of direct) for (const target of plansFrom(plan)) reached.add(target);
  return plans.filter(plan => !reached.has(plan)).map(plan => ({
    check: 'plans-index',
    evidence: `${rel(root, plan)} is not reached from plans/README.md.`,
    proposedFix: `Add a row or line linking ${path.basename(plan)} to plans/README.md, or link it from the plan it belongs to.`,
  }));
}

function adrNumbers(root) {
  const dir = path.join(root, 'docs', 'adr');
  if (!fs.existsSync(dir)) return [];
  const byNumber = new Map();
  for (const name of fs.readdirSync(dir).filter(file => /^\d{4}-.*\.md$/.test(file)).sort()) {
    const number = name.slice(0, 4);
    byNumber.set(number, [...(byNumber.get(number) ?? []), `docs/adr/${name}`]);
  }
  return [...byNumber].filter(([, files]) => files.length > 1).map(([number, files]) => ({
    check: 'adr-numbers',
    evidence: `ADR ${number} is used by ${files.join(' and ')}.`,
    proposedFix: `Renumber the later ADR to the next free number and update every link to it.`,
  }));
}

const PR_LIMIT = 100;

/**
 * ADR files that open pull requests to dev add, against the ADRs on the base ref and each other. An ADR path the base
 * already has is an edit, not an addition. Base names come from `git ls-tree <base>`; when that ref cannot be read the
 * check is skipped rather than compared with a possibly stale worktree. `prs` is a list of `{ number, files: [{ path }] }`.
 */
function openPrAdrNumbers(root, base, prs) {
  const tree = spawnSync('git', ['ls-tree', '--name-only', `${base}:docs/adr`], { cwd: root, encoding: 'utf8' });
  if (tree.error || tree.status !== 0) return { skipped: `open-pr-adr-numbers: ${base} not readable (git ls-tree); fetch it or pass --base` };
  const baseFiles = new Set(tree.stdout.split(/\r?\n/).filter(name => /^\d{4}-.*\.md$/.test(name)));
  const baseNumbers = new Map([...baseFiles].map(name => [name.slice(0, 4), name]));
  // the list holds no change type: a path the base lacks counts as added. A pull request that renames a base ADR and
  // keeps its number therefore shows as a collision; the evidence names both files so the reader can tell.
  const added = new Map();
  for (const pr of prs) {
    for (const file of pr.files ?? []) {
      const match = /^docs\/adr\/((\d{4})-.*\.md)$/.exec(file.path);
      if (!match || baseFiles.has(match[1])) continue;
      const claims = added.get(match[2]) ?? [];
      if (!claims.some(claim => claim.pr === pr.number && claim.name === match[1])) claims.push({ pr: pr.number, name: match[1] });
      added.set(match[2], claims);
    }
  }
  const findings = [];
  for (const [number, claims] of added) {
    const onBase = baseNumbers.get(number);
    if (onBase || claims.length > 1) {
      const who = claims.map(claim => `#${claim.pr} (docs/adr/${claim.name})`).join(' and ');
      findings.push({ check: 'open-pr-adr-numbers', evidence: `ADR ${number} is added by ${who}${onBase ? ` and ${base} already has docs/adr/${onBase}` : ''}.`,
        proposedFix: onBase && claims.length === 1
          ? `First confirm whether #${claims[0].pr} renames docs/adr/${onBase}; if it adds a new ADR, give it the next number free on ${base} and in every open pull request, and update its links.`
          : `Give the newer ADR the next number free on ${base} and in every open pull request, and update its links.` });
    }
  }
  const partial = prs.length >= PR_LIMIT ? [`open-pr-adr-numbers: only the first ${PR_LIMIT} open pull requests were read`] : [];
  return { findings, partial };
}

function listOpenPrs(root, prJson) {
  if (prJson) return { prs: JSON.parse(fs.readFileSync(path.resolve(prJson), 'utf8')) };
  // `gh api` and not `gh pr list`, which needs GraphQL: a cloud session refuses that. gh fills {owner} and {repo} from the checkout.
  const read = (endpoint, ...more) => spawnSync('gh', ['api', '--method', 'GET', endpoint, ...more], { cwd: root, encoding: 'utf8', windowsHide: true });
  const failed = answer => answer.error || answer.status !== 0;
  const skipped = answer => ({ skipped: `open-pr-adr-numbers: gh api failed${answer.stderr ? ` (${answer.stderr.trim().split(/\r?\n/)[0]})` : ''}` });
  const listed = read(`repos/{owner}/{repo}/pulls?base=dev&state=open&per_page=${PR_LIMIT}`, '--jq', '.[].number');
  if (failed(listed)) return skipped(listed);
  const prs = [];
  for (const number of listed.stdout.split(/\r?\n/).filter(line => /^\d+$/.test(line)).map(Number)) {
    const files = read(`repos/{owner}/{repo}/pulls/${number}/files?per_page=100`, '--paginate', '--jq', '.[].filename');
    if (failed(files)) return skipped(files);
    prs.push({ number, files: files.stdout.split(/\r?\n/).filter(Boolean).map(name => ({ path: name })) });
  }
  return { prs };
}

/**
 * The report path must be `<root>/.repo-doctor-report.md`, ignored by git and not tracked, and, if it exists, a plain file
 * with one link (not a symbolic or hard link to another file). When git cannot answer, the report is refused.
 */
function reportPathProblem(root, out) {
  const resolved = path.resolve(out);
  if (resolved !== path.join(root, REPORT_NAME)) return `--out must be ${path.join(root, REPORT_NAME)}`;
  const tracked = spawnSync('git', ['ls-files', '--', REPORT_NAME], { cwd: root, encoding: 'utf8' });
  if (tracked.error || tracked.status !== 0) return 'git could not confirm the report is untracked (git ls-files failed)';
  if (tracked.stdout.trim() !== '') return `${resolved} is tracked by git`;
  const ignored = spawnSync('git', ['check-ignore', '-q', '--', REPORT_NAME], { cwd: root, encoding: 'utf8' });
  if (ignored.error || ignored.status !== 0) return `${REPORT_NAME} is not ignored by git in ${root}`;
  return existingReportProblem(resolved);
}

/** Absent, or a plain file with one link. Any error other than "does not exist" refuses. */
function existingReportProblem(resolved) {
  let stat;
  try { stat = fs.lstatSync(resolved); } catch (error) { return error && error.code === 'ENOENT' ? undefined : `${resolved} could not be inspected (${error && error.code})`; }
  if (stat.isSymbolicLink() || !stat.isFile()) return `${resolved} exists and is not a plain file`;
  if (stat.nlink > 1) return `${resolved} has other hard links`;
  return undefined;
}

/**
 * Write the report to a new temporary file beside it and rename it into place. The rename replaces the directory entry,
 * so it never writes through a link that appeared after the check; the path is checked again just before.
 */
function writeReport(resolved, text) {
  const problem = existingReportProblem(resolved);
  if (problem) stop(problem);
  const temp = `${resolved}.${process.pid}.tmp`;
  fs.writeFileSync(temp, text, { flag: 'wx' });
  try { fs.renameSync(temp, resolved); } catch (error) { fs.rmSync(temp, { force: true }); throw error; }
}

/** The branch, commit and state that the checks saw, so a report cannot stand for another commit by mistake. */
function gitState(root) {
  const git = (...args) => spawnSync('git', ['--no-optional-locks', ...args], { cwd: root, encoding: 'utf8', windowsHide: true });
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD'), head = git('rev-parse', '--short=12', 'HEAD'), changes = git('status', '--porcelain');
  if ([branch, head, changes].some(result => result.error || result.status !== 0)) return ' (branch and commit could not be read)';
  return ` on \`${branch.stdout.trim()}\` at \`${head.stdout.trim()}\` (uncommitted changes: ${changes.stdout.trim() === '' ? 'no' : 'yes'})`;
}

function report(result) {
  const lines = ['# Repo doctor report', '', `Checkout: \`${result.root}\`${gitState(result.root)}`, `Checks run: ${result.checks.join(', ')}`];
  if (result.skipped.length) lines.push(`Skipped: ${result.skipped.join('; ')}`);
  lines.push('', result.findings.length ? `## Findings (${result.findings.length})` : '## Findings', '');
  if (!result.findings.length) lines.push('None from the fast checks.');
  for (const finding of result.findings) lines.push(`- **${finding.check}**: ${finding.evidence}`, `  - Proposed fix: ${finding.proposedFix}`);
  return `${lines.join('\n')}\n`;
}

const args = parseArgs(process.argv.slice(2));
if (args.error) stop(args.error);
const root = path.resolve(args.root);
let name;
try { name = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).name; } catch { name = undefined; }
if (name !== 'agents-universe' || !fs.existsSync(path.join(root, 'registry', 'bundles.json'))) stop(`${root} is not an agents-universe checkout (package.json name and registry/bundles.json).`);

if (args.out) {
  const problem = reportPathProblem(root, args.out);
  if (problem) stop(problem);
}

const result = { ok: true, root, checks: [...CHECKS], skipped: [], findings: [] };
result.findings.push(...catalogueCounts(root), ...relativeLinks(root), ...plansIndex(root), ...adrNumbers(root));
if (args.offline && !args.prJson) result.skipped.push('open-pr-adr-numbers: --offline');
else {
  const listed = listOpenPrs(root, args.prJson);
  const open = listed.skipped ? listed : openPrAdrNumbers(root, args.base, listed.prs);
  if (open.skipped) result.skipped.push(open.skipped);
  else { result.checks.push('open-pr-adr-numbers'); result.findings.push(...open.findings); result.skipped.push(...open.partial); }
}
result.ok = result.findings.length === 0;
if (args.out) writeReport(path.resolve(args.out), report(result));
process.stdout.write(`${JSON.stringify(result)}\n`);
process.exit(result.ok ? 0 : 1);
