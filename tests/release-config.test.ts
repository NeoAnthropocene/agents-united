import { describe, it, expect } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import { parse } from 'yaml';
// @ts-ignore
import { analyzeCommits } from '@semantic-release/commit-analyzer';
// The template engine @semantic-release/github renders the release body with.
// @ts-ignore
import { template } from 'lodash-es';

describe('semantic-release configuration (.releaserc.json)', () => {
  const releasercPath = path.resolve(process.cwd(), '.releaserc.json');

  it('contains valid JSON with releaseRules configuring release and Release', () => {
    const config = fs.readJsonSync(releasercPath);
    expect(config.branches).toContain('main');

    const commitAnalyzerPlugin = config.plugins.find(
      (p: any) => Array.isArray(p) && p[0] === '@semantic-release/commit-analyzer'
    );

    expect(commitAnalyzerPlugin).toBeDefined();
    const rules = commitAnalyzerPlugin[1]?.releaseRules;
    expect(rules).toBeDefined();

    // Until 1.0.0 a breaking change is a minor release (ADR 0134).
    for (const rule of [{ breaking: true }, { type: 'release' }, { type: 'Release' }, { type: 'feat' }]) {
      expect(rules).toContainEqual({ ...rule, release: 'minor' });
    }
    for (const type of ['fix', 'perf']) expect(rules).toContainEqual({ type, release: 'patch' });
  });

  it('triggers a minor release for a feature and a breaking change, a patch for a fix, and none for a chore', async () => {
    const config = fs.readJsonSync(releasercPath);
    const commitAnalyzerPlugin = config.plugins.find(
      (p: any) => Array.isArray(p) && p[0] === '@semantic-release/commit-analyzer'
    );
    const pluginConfig = commitAnalyzerPlugin[1];

    const releaseUpper = await analyzeCommits(pluginConfig, {
      commits: [{ message: 'Release: Plan 012 Subagent-First Planning Loop (#13)', hash: 'abc1234' }],
      logger: { log: () => {} },
    });
    expect(releaseUpper).toBe('minor');

    const releaseLower = await analyzeCommits(pluginConfig, {
      commits: [{ message: 'release: 0.7.0 update', hash: 'abc1235' }],
      logger: { log: () => {} },
    });
    expect(releaseLower).toBe('minor');

    const featCommit = await analyzeCommits(pluginConfig, {
      commits: [{ message: 'feat: add new agent bundle', hash: 'abc1236' }],
      logger: { log: () => {} },
    });
    expect(featCommit).toBe('minor');

    const breakingCommit = await analyzeCommits(pluginConfig, {
      commits: [{ message: 'feat(cli)!: change the default\n\nBREAKING CHANGE: the default is new.', hash: 'abc1239' }],
      logger: { log: () => {} },
    });
    expect(breakingCommit).toBe('minor');

    const fixCommit = await analyzeCommits(pluginConfig, {
      commits: [{ message: 'fix: resolve race condition', hash: 'abc1237' }],
      logger: { log: () => {} },
    });
    expect(fixCommit).toBe('patch');

    const choreCommit = await analyzeCommits(pluginConfig, {
      commits: [{ message: 'chore: update documentation', hash: 'abc1238' }],
      logger: { log: () => {} },
    });
    expect(choreCommit).toBeNull();
  });
});

/** True when `version` is `minimum` or newer. Pre-release tags are not expected here. */
function atLeast(version: string, minimum: string): boolean {
  const a = version.split('.').map(n => parseInt(n, 10));
  const b = minimum.split('.').map(n => parseInt(n, 10));
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

describe('npm trusted publishing (ADR 0134)', () => {
  const workflowPath = path.resolve(process.cwd(), '.github/workflows/release.yml');
  const text = fs.readFileSync(workflowPath, 'utf8');
  const workflow = parse(text);

  it('publishes without a stored npm token, registry setting or npm cache', () => {
    expect(text).not.toContain('NPM_TOKEN');
    expect(text).not.toContain('NODE_AUTH_TOKEN');
    expect(text).not.toContain('registry-url');
    expect(text).not.toContain('actions/cache');
    // The release job builds what is published. The `tests` job only runs the suite (ADR 0139): it may call the
    // suite workflow and nothing else, without secrets or more rights.
    expect(workflow.jobs.tests).toEqual({ uses: './.github/workflows/tests.yml' });
    expect(Object.keys(workflow.jobs).sort()).toEqual(['release', 'tests']);
    for (const step of workflow.jobs.release.steps) {
      expect(step.with?.cache).toBeUndefined();
    }
    // Newer versions of setup-node can switch a cache on by themselves.
    const node = workflow.jobs.release.steps.find((step: any) => step.uses?.startsWith('actions/setup-node@'));
    expect(node.with['package-manager-cache']).toBe(false);
  });

  it('lets the release job ask GitHub for an OIDC identity', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' });
    expect(workflow.jobs.release.permissions).toEqual({
      contents: 'write',
      issues: 'write',
      'pull-requests': 'write',
      'id-token': 'write',
    });
  });

  it('runs only on pushes to main and by hand', () => {
    expect(Object.keys(workflow.on).sort()).toEqual(['push', 'workflow_dispatch']);
    expect(workflow.on.push).toEqual({ branches: ['main'] });
  });

  it('runs the locked semantic-release, never a downloaded one', () => {
    const commands = workflow.jobs.release.steps.map((step: any) => step.run ?? '');
    expect(commands).toContain('npx --no-install semantic-release');
  });

  it('names the package and repository exactly as registered on npm', () => {
    const pkg = fs.readJsonSync(path.resolve(process.cwd(), 'package.json'));
    expect(pkg.name).toBe('agents-universe');
    expect(pkg.repository.url).toBe('https://github.com/NeoAnthropocene/agents-universe.git');
  });

  it('locks an npm plugin and an npm CLI that can use trusted publishing and staging', () => {
    const { packages } = fs.readJsonSync(path.resolve(process.cwd(), 'package-lock.json'));
    const suffix = 'node_modules/@semantic-release/npm';
    const plugins = Object.keys(packages).filter(key => key === suffix || key.endsWith(`/${suffix}`));
    expect(plugins.length).toBeGreaterThan(0);

    for (const plugin of plugins) {
      expect(atLeast(packages[plugin].version, '13.1.0'), `${plugin} ${packages[plugin].version}`).toBe(true);

      // Find the npm copy the plugin would load: its own folder first, then each parent.
      let dir = plugin;
      while (dir && !packages[`${dir}/node_modules/npm`]) {
        dir = dir.slice(0, Math.max(dir.lastIndexOf('/node_modules/'), 0));
      }
      const npm = packages[dir ? `${dir}/node_modules/npm` : 'node_modules/npm'];
      expect(npm, `no npm CLI for ${plugin}`).toBeDefined();
      expect(atLeast(npm.version, '11.15.0'), `npm ${npm.version} for ${plugin}`).toBe(true);
    }
    // The copy `npx --no-install npm` runs: staging needs 11.15.0.
    const root = packages['node_modules/npm'];
    expect(atLeast(root.version, '11.15.0'), `npm ${root.version}`).toBe(true);
  });
});

describe('a very large release still goes through (ADR 0134)', () => {
  const config = fs.readJsonSync(path.resolve(process.cwd(), '.releaserc.json'));
  const options = (name: string): any =>
    config.plugins.find((p: any) => Array.isArray(p) && p[0] === name)?.[1] ?? {};
  const render = (notes: string): string =>
    template(options('@semantic-release/github').releaseBodyTemplate)({
      nextRelease: { notes, gitTag: 'v9.8.7' },
    });

  it('keeps the notes out of the release commit message, a single git argument', () => {
    expect(options('@semantic-release/git').message).toBe('chore(release): ${nextRelease.version} [skip ci]');
  });

  it('uses short notes unchanged as the GitHub release body', () => {
    const notes = '## 9.8.7\n\n* fix: a "quoted" <tag> & ${text}\n';
    expect(render(notes)).toBe(notes);
    expect(render('x'.repeat(120_000))).toBe('x'.repeat(120_000));
  });

  it('replaces notes over GitHub\'s limit with a link to the changelog at the tag', () => {
    const body = render('x'.repeat(323_332));
    expect(body.length).toBeLessThan(125_000);
    expect(body).not.toContain('xxx');
    expect(body).toContain('https://github.com/NeoAnthropocene/agents-universe/blob/v9.8.7/CHANGELOG.md');
  });

  it('does not comment on or label the pull requests and issues of a release', () => {
    const github = options('@semantic-release/github');
    expect(github.successCommentCondition).toBe(false);
    expect(github.releasedLabels).toBe(false);
    // The issue that reports a failed release stays on.
    expect(github.failComment).toBeUndefined();
    expect(github.failTitle).toBeUndefined();
  });
});

describe('every version waits on npm for approval (ADR 0134)', () => {
  const releaserc = fs.readFileSync(path.resolve(process.cwd(), '.releaserc.json'), 'utf8');
  const config = JSON.parse(releaserc);
  const names: string[] = config.plugins.map((p: any) => (Array.isArray(p) ? p[0] : p));
  const options = (name: string): any => config.plugins[names.indexOf(name)]?.[1];

  it('has the npm plugin write the version without publishing', () => {
    expect(options('@semantic-release/npm').npmPublish).toBe(false);
  });

  it('checks the npm link before the release and stages after the tag', () => {
    expect(options('@semantic-release/exec')).toEqual({
      verifyConditionsCmd: 'node scripts/check-npm-link.mjs',
      publishCmd: 'npx --no-install npm stage publish --tag latest',
    });
    const exec = names.indexOf('@semantic-release/exec');
    expect(exec).toBeGreaterThan(names.indexOf('@semantic-release/git'));
    expect(exec).toBeLessThan(names.indexOf('@semantic-release/github'));
  });

  it('never publishes directly', () => {
    const workflow = fs.readFileSync(path.resolve(process.cwd(), '.github/workflows/release.yml'), 'utf8');
    expect(releaserc).not.toMatch(/npm publish/);
    expect(workflow).not.toMatch(/npm publish/);
  });
});
