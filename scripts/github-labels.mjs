// The labels that the issue forms name (.github/labels.json), compared with the labels of the repository.
//   node scripts/github-labels.mjs                             reads and prints the plan; changes nothing
//   node scripts/github-labels.mjs --create --digest <digest>  creates the missing labels of that plan
// It never changes or deletes an existing label. Exit codes: 0 fine, 1 refused or failed, 2 wrong usage.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'Usage: node scripts/github-labels.mjs [--create --digest <digest from the plan>]';
const json = (file) => JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));

const gh = (program, args, options = {}) => {
  const result = spawnSync(program, args, { encoding: 'utf8', input: options.input });
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.error ? String(result.error.message) : result.stderr ?? '' };
};

function repositoryName() {
  const found = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(json('package.json').repository?.url ?? '');
  if (!found) throw new Error('package.json names no GitHub repository.');
  return `${found[1]}/${found[2]}`;
}

// A failed or unreadable answer is a stop. It never means "the repository has no labels".
function readLabels(repository, run) {
  const answer = run('gh', ['api', '--paginate', '--method', 'GET', `repos/${repository}/labels?per_page=100`, '--jq', '.[] | {name, color, description} | @json']);
  const stop = (why) => new Error(`could not read the labels of ${repository}: ${why}`);
  if (answer.status !== 0) throw stop(answer.stderr.trim() || `gh ended with ${answer.status}`);
  return answer.stdout.split('\n').filter((line) => line.trim()).map((line) => {
    let label;
    try { label = JSON.parse(line); } catch { throw stop('the answer is not JSON'); }
    if (typeof label?.name !== 'string' || typeof label?.color !== 'string') throw stop('the answer is not a list of labels');
    return { name: label.name, color: label.color.toLowerCase(), description: label.description ?? '' };
  });
}

// GitHub compares label names without case.
const find = (labels, name) => labels.find((label) => label.name.toLowerCase() === name.toLowerCase());
const same = (a, b) => a.color === b.color && a.description === b.description;

function planOf(repository, wanted, existing) {
  const plan = { repository, missing: [], differs: [], fine: [] };
  for (const label of wanted) {
    const has = find(existing, label.name);
    if (!has) plan.missing.push(label);
    else if (same(has, label)) plan.fine.push(label);
    else plan.differs.push({ wanted: label, has });
  }
  return { ...plan, digest: createHash('sha256').update(JSON.stringify(plan)).digest('hex') };
}

const shown = (label) => `colour ${label.color}, ${JSON.stringify(label.description)}`;

function planText(plan) {
  const lines = [`Labels of ${plan.repository}`];
  for (const label of plan.missing) lines.push(`missing: ${label.name} (${shown(label)})`);
  for (const { wanted, has } of plan.differs) lines.push(`differs: ${wanted.name} (has ${shown(has)}; labels.json has ${shown(wanted)}). This script does not change it.`);
  for (const label of plan.fine) lines.push(`fine: ${label.name}`);
  lines.push(plan.missing.length ? `Nothing changed. To create the missing labels: node scripts/github-labels.mjs --create --digest ${plan.digest}` : 'Nothing to create.');
  return `${lines.join('\n')}\n`;
}

export function main(argv, run = gh) {
  const create = argv.length === 3 && argv[0] === '--create' && argv[1] === '--digest' && /^[0-9a-f]{64}$/.test(argv[2]);
  if (argv.length && !create) return { code: 2, out: '', err: `${USAGE}\n` };
  let out = '';
  try {
    const repository = repositoryName();
    const wanted = json('.github/labels.json');
    const plan = planOf(repository, wanted, readLabels(repository, run));
    if (!create) return { code: 0, out: planText(plan), err: '' };
    if (plan.digest !== argv[2]) throw new Error('the plan changed since that digest. Run the script without arguments and read the new plan.');
    if (!plan.missing.length) return { code: 0, out: 'Nothing to create.\n', err: '' };
    for (const label of plan.missing) {
      const answer = run('gh', ['api', '--method', 'POST', `repos/${repository}/labels`, '--input', '-'], { input: JSON.stringify(label) });
      if (answer.status !== 0) throw new Error(`could not create ${label.name}: ${answer.stderr.trim() || `gh ended with ${answer.status}`}`);
      out += `created: ${label.name}\n`;
    }
    const after = readLabels(repository, run);
    const wrong = plan.missing.filter((label) => !find(after, label.name) || !same(find(after, label.name), label));
    if (wrong.length) throw new Error(`the read back does not show these labels as created: ${wrong.map((label) => label.name).join(', ')}`);
    return { code: 0, out: `${out}Read back: all created labels are there.\n`, err: '' };
  } catch (error) {
    return { code: 1, out, err: `github-labels: ${error.message}\n` };
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { code, out, err } = main(process.argv.slice(2));
  process.stdout.write(out);
  process.stderr.write(err);
  process.exitCode = code;
}
