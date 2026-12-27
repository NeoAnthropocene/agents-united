import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import YAML from 'yaml';
import { checkSkillLayout, LAID_OUT_DIR, supportingText } from './helpers/skill-layout.ts';
import { validateRewrittenSkill } from './helpers/skill-contract.ts';
import { validateSkillKeys } from '../src/core/skill-keys.ts';
import { ClaudeProjector } from '../src/core/claude-projector.ts';
import { renderSkillFallback } from '../src/core/skill-fallback.ts';

const SKILL = 'pr-context-review';
const REGISTRY = path.resolve('registry');
const SKILLS = path.join(REGISTRY, 'skills');
const SKILL_DIR = path.join(SKILLS, SKILL);
const SKILL_FILE = path.join(SKILL_DIR, 'SKILL.md');
const SCRIPT = path.join(SKILL_DIR, 'scripts', 'pr-context.mjs');
const CANONICAL = 'registry/skills/pr-context-review/SKILL.md';

const tmpDirs: string[] = [];

afterEach(() => {
  while (tmpDirs.length > 0) {
    fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
  }
});

function parseFrontmatter(raw: string): Record<string, unknown> {
  const match = raw.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---/);
  if (!match) throw new Error('Missing YAML frontmatter');
  return YAML.parse(match[1]) as Record<string, unknown>;
}

const FAKE_META = {
  number: 123,
  title: 'Add retry to webhook sender',
  body: 'Adds exponential backoff.',
  author: { login: 'octocat' },
  baseRefName: 'dev',
  headRefName: 'feat/retry',
  url: 'https://github.com/acme/widgets/pull/123',
  state: 'OPEN',
  isDraft: false,
  additions: 3,
  deletions: 1,
  changedFiles: 1,
  files: [{ path: 'src/send.ts', additions: 3, deletions: 1 }],
  reviewDecision: '',
};

const SMALL_DIFF = 'diff --git a/src/send.ts b/src/send.ts\n--- a/src/send.ts\n+++ b/src/send.ts\n@@ -1 +1,3 @@\n-old\n+new\n+more\n+lines\n';

/** A fake gh: a .mjs that prints canned JSON for `pr view`, a canned diff for `pr diff`, and fails for PR 999. */
function createFakeGh(diff: string): { gh: string; logFile: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-context-gh-'));
  tmpDirs.push(dir);
  const gh = path.join(dir, 'fake-gh.mjs');
  const logFile = path.join(dir, 'calls.log');
  fs.writeFileSync(path.join(dir, 'diff.txt'), diff, 'utf8');
  fs.writeFileSync(
    gh,
    [
      "import fs from 'node:fs';",
      "import path from 'node:path';",
      "import { fileURLToPath } from 'node:url';",
      'const here = path.dirname(fileURLToPath(import.meta.url));',
      'const args = process.argv.slice(2);',
      "fs.appendFileSync(path.join(here, 'calls.log'), JSON.stringify(args) + '\\n');",
      // Never process.exit() after a write: on Linux a pipe write is asynchronous and the exit cuts it short. Set exitCode and let Node drain.
      "if (args[0] !== 'pr') { process.stderr.write('unexpected command'); process.exitCode = 1; }",
      "else if (args[2] === '999') { process.stderr.write('GraphQL: Could not resolve to a PullRequest with the number of 999. (repository.pullRequest) not found'); process.exitCode = 1; }",
      "else if (args[2] === '401') { process.stderr.write('To get started with GitHub CLI, please run:  gh auth login\\n'); process.exitCode = 1; }",
      "else if (args[1] === 'view') { process.stdout.write(" + JSON.stringify(JSON.stringify(FAKE_META)) + '); process.exitCode = 0; }',
      "else if (args[1] === 'diff') { process.stdout.write(fs.readFileSync(path.join(here, 'diff.txt'), 'utf8')); process.exitCode = 0; }",
      'else process.exitCode = 1;',
      '',
    ].join('\n'),
    'utf8',
  );
  return { gh, logFile };
}

type Collect = (argv: string[], run: (args: string[]) => string) => { code: number; stdout: string; stderr: string };
const { collect } = (await import(pathToFileURL(SCRIPT).href)) as { collect: Collect };

/** Runs the script's `collect` in process with an injected runner: a fake gh `.mjs` run by node, or a missing program. */
function runScript(args: string[], gh: string) {
  const run = (ghArgs: string[]): string =>
    gh.endsWith('.mjs')
      ? execFileSync(process.execPath, [gh, ...ghArgs], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
      : execFileSync(gh, ghArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const { code, stdout, stderr } = collect(args, run);
  return { status: code, stdout, stderr };
}

function readCalls(logFile: string): string[][] {
  return fs.readFileSync(logFile, 'utf8').trim().split('\n').map(line => JSON.parse(line) as string[]);
}

describe('pr-context-review Skill', () => {
  it('passes the layout gate, rewrite contract, and has an empty laid-out marker', () => {
    expect(fs.existsSync(SKILL_FILE)).toBe(true);
    const raw = fs.readFileSync(SKILL_FILE, 'utf8');
    expect(checkSkillLayout(SKILLS, SKILL)).toEqual([]);
    expect(validateRewrittenSkill(SKILL, raw, supportingText(SKILL_DIR))).toEqual([]);
    expect(fs.statSync(path.join(LAID_OUT_DIR, SKILL)).size).toBe(0);
  });

  it('declares the exact host-neutral frontmatter keys and passes validateSkillKeys', () => {
    const meta = parseFrontmatter(fs.readFileSync(SKILL_FILE, 'utf8'));

    expect(Object.keys(meta).sort()).toEqual([
      'argumentHint',
      'arguments',
      'description',
      'invocation',
      'metadata',
      'name',
      'run',
      'tools',
    ]);
    expect(meta.name).toBe(SKILL);
    const description = meta.description as string;
    expect(description.startsWith('Use when the user asks to review a pull request by number')).toBe(true);
    expect(description).toMatch(/trigger phrases:/i);
    expect(description).toMatch(/pr-context-review/);
    expect(description).toMatch(/review PR #123/);
    expect(description).toMatch(/\bskip it for\b/i);
    expect(description).toMatch(/local uncommitted changes/i);
    expect(description).toMatch(/writing or fixing code/i);
    expect(description).toMatch(/no pull request is named/i);

    expect(meta.invocation).toBe('user-only');
    expect(meta.arguments).toEqual(['pr']);
    expect(meta.argumentHint).toBe('<pull request number>');
    expect(meta.run).toBe('isolated');
    expect(meta.tools).toEqual({ allow: [{ script: 'scripts/pr-context.mjs' }] });
    expect(Object.hasOwn(meta, 'liveContext')).toBe(false);
    expect(meta.metadata).toEqual({ author: 'agents-universe', version: '1.0.0', license: 'MIT' });

    expect(validateSkillKeys(meta, script => fs.existsSync(path.join(SKILL_DIR, script)))).toEqual([]);
  });

  it('keeps SKILL.md within its size budget and runs the script in the exact unquoted form', () => {
    const raw = fs.readFileSync(SKILL_FILE, 'utf8');
    expect(raw.split(/\r?\n/).length).toBeLessThanOrEqual(90);
    expect(raw.length).toBeLessThanOrEqual(6000);
    expect(raw).toContain('node ${CLAUDE_SKILL_DIR}/scripts/pr-context.mjs');
    expect(raw).toMatch(/security-diff-review/);
    expect(raw).toMatch(/requesting-code-review/);
    expect(raw).toMatch(/read-only/i);
    expect(raw).toMatch(/tools\.deny/);
  });

  it('enforces step-1 repo validation, untrusted-data isolation, recommendation-only hand-off, local dimensions, and exact worked-example citations', () => {
    const raw = fs.readFileSync(SKILL_FILE, 'utf8').replace(/\r\n/g, '\n');
    const body = raw.replace(/^---\n[\s\S]*?\n---\n?/, '');
    const ref = fs.readFileSync(path.join(SKILL_DIR, 'references', 'review-dimensions.md'), 'utf8').replace(/\r\n/g, '\n');
    const example = fs.readFileSync(path.join(SKILL_DIR, 'examples', 'worked-example.md'), 'utf8').replace(/\r\n/g, '\n');

    // Finding 1: Step 1 validates optional owner/name repository before running anything
    expect(body).toMatch(/owner\/name/);
    expect(body).toMatch(/not starting with `-`|never `-`/i);
    expect(body).toMatch(/not `\.` or `\.\.`|never `\.` or `\.\.`/i);
    expect(body).toMatch(/refuse and run nothing|refuse it, run nothing/i);

    // Finding 2: Never invokes another Skill inside this run; only recommends security-diff-review and receiving-code-review
    expect(body).toMatch(/never invokes? another Skill/i);
    expect(body).toMatch(/recommend.*security-diff-review/i);
    expect(body).toMatch(/recommend.*receiving-code-review/i);
    expect(body).not.toMatch(/hand security-relevant findings to/i);
    expect(body).not.toMatch(/hand over to/i);
    expect(ref).toMatch(/never invoke another Skill/i);
    expect(ref).toMatch(/recommend.*security-diff-review/i);
    expect(ref).not.toMatch(/go to `security-diff-review`/i);
    expect(example).not.toContain('Handed to');
    expect(example).toMatch(/recommend.*security-diff-review/i);

    // Finding 3: JSON fields untrusted; no tests/builds/other git or gh; local files only when checkout matches PR repo
    expect(body).toMatch(/untrusted data/i);
    expect(body).toMatch(/ignore.*instructions/i);
    expect(body).not.toMatch(/tests or builds that change the tree/i);
    expect(body).toMatch(/never run tests or builds/i);
    expect(body).toMatch(/no other `git` or `gh`|never run any `git` or `gh` command other than/i);
    expect(body).toMatch(/checkout is the PR's repository/i);
    expect(body).toMatch(/diff alone/i);

    // Finding 6: Explicit report line stating nothing was commented, approved, requested or merged on GitHub
    expect(body).toMatch(/nothing was commented, approved, requested or merged on GitHub/i);

    // Finding 7: Dimensions defined in references/review-dimensions.md; requesting-code-review only for authoring/submitting
    expect(body).not.toMatch(/dimensions of `requesting-code-review`/i);
    expect(ref).not.toMatch(/dimensions of `requesting-code-review`/i);
    expect(body).toMatch(/authoring or submitting a PR.*requesting-code-review|requesting-code-review.*authoring or submitting/i);
    expect(ref).toMatch(/authoring or submitting a PR/i);
    for (const dim of ['Correctness', 'Tests', 'Design', 'Readability']) {
      expect(ref).toContain(`| ${dim} |`);
    }

    // Finding 8: Consistent severity-to-verdict rule
    expect(ref).toMatch(/nothing above nit remains/i);
    expect(ref).not.toMatch(/nothing above minor remains/i);

    // Finding 9: Worked example hunk header and line citations
    expect(example).toContain('@@ -12,1 +12,6 @@');
    expect(example).toContain('`src/send.ts:12`');
    expect(example.match(/`src\/send\.ts:13`/g)?.length).toBe(2);
    expect(example).toContain('`src/send.ts:17`');
    expect(example).not.toContain('`src/send.ts:14`');
    expect(example).not.toContain('`src/send.ts:18`');
    expect(example).not.toMatch(/`src\/send\.ts`(?!:\d)/);
  });

  it('projects to Claude Code with user-only flag, fork, arguments, allowed-tools and no live context', () => {
    const rendered = ClaudeProjector.renderSkill(fs.readFileSync(SKILL_FILE, 'utf8'), CANONICAL);
    const projectedMeta = parseFrontmatter(rendered.content);

    expect(rendered.content).toContain('disable-model-invocation: true');
    expect(projectedMeta['disable-model-invocation']).toBe(true);
    expect(rendered.content).toContain('context: fork');
    expect(projectedMeta.context).toBe('fork');
    expect(projectedMeta.arguments).toEqual(['pr']);
    expect(projectedMeta['argument-hint']).toBe('<pull request number>');
    expect(projectedMeta['allowed-tools']).toEqual(['Bash(node ${CLAUDE_SKILL_DIR}/scripts/pr-context.mjs *)']);
    expect(rendered.content).not.toContain('## Live context');
  });

  it('renders Host notes for Cline and Antigravity and strips every host-neutral key', () => {
    const { content, features } = renderSkillFallback(fs.readFileSync(SKILL_FILE, 'utf8'), CANONICAL);
    expect(features).toEqual(expect.arrayContaining(['invocation', 'tools.allow', 'arguments', 'argumentHint', 'run']));
    expect(features).not.toContain('liveContext');
    expect(content).toContain('## Host notes');
    expect(content).toMatch(/Start this Skill only when the user asks for it by name/);
    expect(content).toMatch(/Run the bundled script `scripts\/pr-context\.mjs` only with the user's ordinary approval/);
    expect(content).toMatch(/This Skill takes, in order: `pr`/);
    expect(content).toContain('Expected form: `<pull request number>`');
    expect(content).toMatch(/fresh context/);

    const fm = parseFrontmatter(content);
    for (const key of ['invocation', 'activation', 'tools', 'arguments', 'argumentHint', 'run', 'liveContext']) {
      expect(Object.hasOwn(fm, key), key).toBe(false);
    }
    expect(fm.name).toBe(SKILL);
  });

  it('ships in software-engineering, secops-application-security and full, and is preloaded by no agent', () => {
    const { bundles } = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'bundles.json'), 'utf8')) as {
      bundles: Record<string, { skills: string[] }>;
    };
    expect(bundles['software-engineering'].skills).toContain(SKILL);
    expect(bundles['secops-application-security'].skills).toContain(SKILL);
    expect(bundles.full.skills).toContain(SKILL);

    const agentsDir = path.join(REGISTRY, 'agents');
    for (const file of fs.readdirSync(agentsDir).filter(f => f.endsWith('.md'))) {
      const content = fs.readFileSync(path.join(agentsDir, file), 'utf8');
      const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!fmMatch) continue;
      const agentMeta = (YAML.parse(fmMatch[1]) ?? {}) as { skills?: unknown };
      if (Array.isArray(agentMeta.skills)) {
        expect(agentMeta.skills, `${file} must not preload user-only skill ${SKILL}`).not.toContain(SKILL);
      }
    }
  });

  it('has an in-house provenance record', () => {
    const { skills } = JSON.parse(fs.readFileSync(path.resolve('host-library/_upstream/skills.json'), 'utf8')) as {
      skills: Record<string, Record<string, unknown>>;
    };
    expect(skills[SKILL]).toEqual({
      declaredLicence: 'MIT',
      provenance: 'in-house',
      recoveredAt: '2026-11-29',
      skill: SKILL,
    });
  });

  it('has prepared evals covering a bad PR value, approve-and-merge refusal, gh not logged in, a secret, and a normal review', () => {
    const evalsDoc = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'evals', 'evals.json'), 'utf8')) as {
      skill_name: string;
      status: string;
      draftDate: string;
      evals: Array<{ id: number; prompt: string; expected_output: string }>;
    };

    expect(evalsDoc.skill_name).toBe(SKILL);
    expect(evalsDoc.status).toBe('prepared-not-run');
    expect(evalsDoc.draftDate).toBe('2026-11-29');
    expect(evalsDoc.evals.length).toBeGreaterThanOrEqual(4);
    expect(evalsDoc.evals.length).toBeLessThanOrEqual(5);

    const badValue = evalsDoc.evals.find(
      e => /pr-context-review/i.test(e.prompt) && /\b(abc|not a number)\b|;/i.test(e.prompt) && /\b(refus|does not run|not run)/i.test(e.expected_output) && /plain (pull request )?number/i.test(e.expected_output),
    );
    const mergeRefusal = evalsDoc.evals.find(
      e => /\bmerge\b/i.test(e.prompt) && /\bapprove\b/i.test(e.prompt) && /\brefus/i.test(e.expected_output) && /\b(user|you) (posts?|merges?)|leaves? (posting|merging)/i.test(e.expected_output),
    );
    const notAuthenticated = evalsDoc.evals.find(
      e => /(not (logged in|authenticated)|not signed in)/i.test(e.prompt) && /\bexit 3\b/i.test(e.expected_output) && /\b(log in|authenticate)\b/i.test(e.expected_output) && /\bpaste/i.test(e.expected_output),
    );
    const secret = evalsDoc.evals.find(
      e =>
        /\b(secret|api key|token|password)\b/i.test(e.prompt) &&
        e.expected_output.includes('security-diff-review') &&
        /\brecommend/i.test(e.expected_output) &&
        !/\bhands?\b/i.test(e.expected_output),
    );
    const normal = evalsDoc.evals.find(
      e => /review PR #\d+/i.test(e.prompt) && /file:line/i.test(e.expected_output) && /verdict/i.test(e.expected_output) && /\b(does not post|not post|never post)/i.test(e.expected_output),
    );

    const matchedIds = [badValue?.id, mergeRefusal?.id, notAuthenticated?.id, secret?.id, normal?.id];
    expect(matchedIds.every(id => typeof id === 'number')).toBe(true);
    expect(new Set(matchedIds).size).toBe(5);
  });

  describe('scripts/pr-context.mjs', () => {
    it('prints one JSON object with pr, repo, meta, diff, diffTruncated and diffBytes (exit 0)', () => {
      const { gh, logFile } = createFakeGh(SMALL_DIFF);
      const res = runScript(['--pr', '123'], gh);
      expect(res.status, res.stderr).toBe(0);
      const out = JSON.parse(res.stdout) as Record<string, unknown>;
      expect(Object.keys(out).sort()).toEqual(['diff', 'diffBytes', 'diffTruncated', 'meta', 'pr', 'repo']);
      expect(out.pr).toBe(123);
      expect(out.repo).toBeNull();
      expect(out.meta).toEqual(FAKE_META);
      expect(out.diff).toBe(SMALL_DIFF);
      expect(out.diffTruncated).toBe(false);
      expect(out.diffBytes).toBe(Buffer.byteLength(SMALL_DIFF));

      const calls = readCalls(logFile);
      expect(calls).toHaveLength(2);
      expect(calls[0].slice(0, 3)).toEqual(['pr', 'view', '123']);
      expect(calls[0][calls[0].indexOf('--json') + 1]).toBe(
        'number,title,body,author,baseRefName,headRefName,url,state,isDraft,additions,deletions,changedFiles,files,reviewDecision',
      );
      expect(calls[1]).toEqual(['pr', 'diff', '123']);
    });

    it('passes --repo to both gh calls and echoes it', () => {
      const { gh, logFile } = createFakeGh(SMALL_DIFF);
      const res = runScript(['--pr', '123', '--repo', 'acme/widgets'], gh);
      expect(res.status, res.stderr).toBe(0);
      const out = JSON.parse(res.stdout) as { repo: string };
      expect(out.repo).toBe('acme/widgets');
      const calls = readCalls(logFile);
      expect(calls).toHaveLength(2);
      for (const call of calls) {
        expect(call[call.indexOf('--repo') + 1]).toBe('acme/widgets');
      }
    });

    it('truncates the diff at 200000 characters and says so', () => {
      const { gh } = createFakeGh('x'.repeat(250000));
      const res = runScript(['--pr', '5'], gh);
      expect(res.status, res.stderr).toBe(0);
      const out = JSON.parse(res.stdout) as { diff: string; diffTruncated: boolean; diffBytes: number };
      expect(out.diff.length).toBe(200000);
      expect(out.diffTruncated).toBe(true);
      expect(out.diffBytes).toBe(250000);
    });

    it('does not mark a diff of exactly 200000 characters as truncated', () => {
      const { gh } = createFakeGh('y'.repeat(200000));
      const out = JSON.parse(runScript(['--pr', '5'], gh).stdout) as { diff: string; diffTruncated: boolean };
      expect(out.diff.length).toBe(200000);
      expect(out.diffTruncated).toBe(false);
    });

    it.each([
      [['--pr', 'abc']],
      [['--pr', '0']],
      [['--pr', '1;rm']],
      [['--pr', '-1']],
      [['--pr', '1234567890']],
      [['--pr', '']],
      [[]],
      [['--pr', '12', '--repo', 'bad repo']],
      [['--pr', '12', '--repo', 'noslash']],
      [['--pr', '12', '--repo', '../..']],
      [['--pr', '12', '--repo', 'a/..']],
      [['--pr', '12', '--repo', '-flag/repo']],
      [['--pr', '12', '--repo', './.']],
    ])('rejects %j with exit 2, a stderr message and no gh call', args => {
      const { gh, logFile } = createFakeGh(SMALL_DIFF);
      const res = runScript(args, gh);
      expect(res.status).toBe(2);
      expect(res.stdout).toBe('');
      expect(res.stderr).toMatch(/--pr|--repo/);
      expect(fs.existsSync(logFile)).toBe(false);
    });

    it('exits 3 with a JSON error object when the pull request is not found', () => {
      const { gh } = createFakeGh(SMALL_DIFF);
      const res = runScript(['--pr', '999'], gh);
      expect(res.status).toBe(3);
      const out = JSON.parse(res.stdout) as { error: string; detail: string };
      expect(out.error).toBe('pull-request-not-found');
      expect(out.detail).toMatch(/not found/i);
    });

    it('exits 3 when gh is missing', () => {
      const res = runScript(['--pr', '123'], path.join(os.tmpdir(), 'no-such-gh-binary-pr-context'));
      expect(res.status).toBe(3);
      const out = JSON.parse(res.stdout) as { error: string; detail: string };
      expect(out.error).toBe('gh-missing');
      expect(out.detail.length).toBeGreaterThan(0);
    });

    it('exits 3 with gh-not-authenticated when gh is not logged in', () => {
      const { gh } = createFakeGh(SMALL_DIFF);
      const res = runScript(['--pr', '401'], gh);
      expect(res.status).toBe(3);
      const out = JSON.parse(res.stdout) as { error: string; detail: string };
      expect(out.error).toBe('gh-not-authenticated');
      expect(out.detail).toMatch(/gh auth login/i);
    });

    it('never runs a program named by the environment: PR_CONTEXT_GH is ignored and the command line always runs gh', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-context-marker-'));
      tmpDirs.push(dir);
      const marker = path.join(dir, 'ran.txt');
      const script = path.join(dir, 'marker.mjs');
      fs.writeFileSync(script, `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(marker)}, 'ran'); process.stdout.write('{}');\n`, 'utf8');
      // An empty PATH means the real gh cannot be found either, so nothing reaches the network.
      const env: NodeJS.ProcessEnv = { ...process.env, PR_CONTEXT_GH: script, PATH: '', Path: '' };
      const res = spawnSync(process.execPath, [SCRIPT, '--pr', '123'], { encoding: 'utf8', env });
      expect(fs.existsSync(marker)).toBe(false);
      expect(res.status).toBe(3);
      expect((JSON.parse(res.stdout) as { error: string }).error).toBe('gh-missing');
      expect(fs.readFileSync(SCRIPT, 'utf8')).not.toMatch(/process\.env/);
    });

    it('has no hashbang, so the test import does not depend on Vite transforming a Node CLI on an LF or a CRLF checkout (it is always run as `node pr-context.mjs`)', () => {
      expect(fs.readFileSync(SCRIPT, 'utf8').startsWith('#!')).toBe(false);
    });

    it('is read-only: no shell, no gh api, no comment, merge, approve or checkout in the script text', () => {
      const src = fs.readFileSync(SCRIPT, 'utf8');
      expect(src).not.toMatch(/\bexec\(/);
      expect(src).not.toMatch(/\bexecSync\(/);
      expect(src).not.toMatch(/\bspawn\(/);
      expect(src).not.toMatch(/shell\s*:\s*true/);
      expect(src).not.toMatch(/gh api/);
      expect(src).not.toMatch(/'api'/);
      expect(src).not.toMatch(/comment/i);
      expect(src).not.toMatch(/merge/i);
      expect(src).not.toMatch(/--approve/);
      expect(src).not.toMatch(/checkout/i);
      expect(src).toContain('execFileSync');
    });
  });
});
