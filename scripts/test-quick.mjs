/**
 * ADR 0139 - a quick check before a push: `npm run test:quick`.
 *
 *   node scripts/test-quick.mjs [--base <ref>] [-- <Vitest arguments>]
 *
 * It runs every test file that is not in tests/slow-test-files.json, plus each slow file that is changed or whose text
 * names a changed file. This is a guess about what is related: most tests read repository files as text, and Vitest's
 * own --changed cannot see that. A name that many slow files hold (package.json, core/types) says nothing about the
 * change and is not used. CI runs the whole suite and decides.
 *
 * Exit code: that of Vitest, or 2 when the changed files cannot be worked out.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SLOW_LIST = 'tests/slow-test-files.json';
/** Longer limits and fewer workers than CI: this runs next to other work, and a test must not fail because of that. */
const DEFAULTS = ['--testTimeout=120000', '--hookTimeout=120000', '--maxWorkers=50%'];
/** A name found in more slow files than this is too common to choose by. */
export const TOO_COMMON = 6;

const slashes = file => file.replaceAll('\\', '/');

/** The string by which a test would name a changed file: the Skill, the source module, or the file name. */
export function nameOf(changed) {
  const file = slashes(changed);
  const skill = /^registry\/skills\/([^/]+)\/SKILL\.md$/.exec(file);
  if (skill) return skill[1];
  if (!file.startsWith('src/')) return path.posix.basename(file);
  const bare = file.slice(0, file.length - path.posix.extname(file).length);
  const inside = bare.slice('src/'.length);
  return inside.includes('/') ? inside : bare;
}

/** The slow test files to run, and the names that were too common to use. `readText` may throw for a file that is gone. */
export function selectSlow(slow, changed, readText) {
  const files = changed.map(slashes);
  const texts = new Map(slow.map(test => {
    try {
      return [test, readText(test)];
    } catch {
      return [test, ''];
    }
  }));
  const run = new Set(slow.filter(test => files.includes(test)));
  const common = [];
  for (const name of new Set(files.map(nameOf))) {
    // Whole names only: `release.yml` is not in `pre-release.yml`.
    const whole = new RegExp(`(?<![\\w.-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
    const hits = slow.filter(test => whole.test(texts.get(test)));
    if (hits.length > TOO_COMMON) common.push(name);
    else hits.forEach(test => run.add(test));
  }
  return { run: slow.filter(test => run.has(test)), common };
}

export function parseArgs(argv) {
  const cut = argv.indexOf('--');
  const own = cut === -1 ? argv : argv.slice(0, cut);
  const rest = cut === -1 ? [] : argv.slice(cut + 1);
  if (own.length === 0) return { base: 'origin/dev', rest };
  if (own.length === 2 && own[0] === '--base') return { base: own[1], rest };
  throw new Error(`Unknown arguments: ${own.join(' ')}. Use [--base <ref>] [-- <Vitest arguments>].`);
}

/** Excluding the left-out files keeps the command line short; a list of the files to run would not fit on Windows. */
export function vitestArgs(leftOut, rest) {
  // Vitest refuses an option that stands twice, so a value given by hand replaces the default.
  const defaults = DEFAULTS.filter(option => !rest.some(own => own.split('=')[0] === option.split('=')[0]));
  return ['run', ...defaults, ...leftOut.flatMap(file => ['--exclude', file]), ...rest];
}

const git = args => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const gitFiles = args => git(args).split('\0').filter(Boolean);

/** Committed since the merge base with `base`, staged, unstaged and untracked. Old names of moved files count too. */
function changedFiles(base) {
  const from = git(['merge-base', base, 'HEAD']).trim();
  const diff = ['diff', '--name-only', '--no-renames', '-z'];
  return [...new Set([
    ...gitFiles([...diff, from, 'HEAD']),
    ...gitFiles([...diff, '--cached']),
    ...gitFiles(diff),
    ...gitFiles(['ls-files', '--others', '--exclude-standard', '-z']),
  ])];
}

function main(argv) {
  let options;
  let changed;
  try {
    options = parseArgs(argv);
    process.chdir(git(['rev-parse', '--show-toplevel']).trim());
    changed = changedFiles(options.base);
  } catch (error) {
    const detail = String(error.stderr ?? '').trim() || error.message;
    console.error(`test:quick: cannot work out the changed files (is the base ref fetched? try \`git fetch origin\`).\n${detail}`);
    return 2;
  }

  const slow = JSON.parse(fs.readFileSync(SLOW_LIST, 'utf8'));
  const { run, common } = selectSlow(slow, changed, file => fs.readFileSync(file, 'utf8'));
  const leftOut = slow.filter(file => !run.includes(file));
  const all = gitFiles(['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', 'tests/*.test.ts'])
    .filter(file => fs.existsSync(file));

  const env = { ...process.env };
  delete env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS;
  const vitest = path.join(path.dirname(createRequire(import.meta.url).resolve('vitest/package.json')), 'vitest.mjs');
  const result = spawnSync(process.execPath, [vitest, ...vitestArgs(leftOut, options.rest)], { stdio: 'inherit', env });

  const ran = all.filter(file => !leftOut.includes(file)).length;
  console.log(`\ntest:quick: ${changed.length} changed files; ${ran} test files selected, ${leftOut.length} slow test files left out.`);
  if (common.length > 0) console.log(`Too common to choose slow files by: ${common.join(', ')}.`);
  console.log('CI runs the slow files left out here, with all the others, on the pull request.');
  return result.status ?? 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
