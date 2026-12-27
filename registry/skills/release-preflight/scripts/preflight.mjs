import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ENV_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function parseEnvArg(argv) {
  let envValue;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--env') {
      envValue = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--env=')) {
      envValue = arg.slice('--env='.length);
    }
  }
  return typeof envValue === 'string' ? envValue : '';
}

function runGit(args, cwd) {
  return execFileSync('git', ['--no-optional-locks', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    cwd,
  });
}

function isDefaultReleaseBranch(branch) {
  return branch === 'main' || branch === 'master' || /^release\/.+/.test(branch);
}

function readReleaseConfig(root, environment, checks) {
  // A file made before the rename, under `.agents-united/`, counts while the new one is absent.
  const places = ['.agents-universe', '.agents-united'].map((folder) => path.join(root, folder, 'release.json'));
  const configPath = places.find((file) => fs.existsSync(file)) ?? places[0];
  let configuredCommand = null;
  let configuredBranch = null;

  if (fs.existsSync(configPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      const envEntry = parsed?.environments?.[environment];
      if (envEntry && typeof envEntry === 'object') {
        if (typeof envEntry.command === 'string' && envEntry.command.trim().length > 0) {
          configuredCommand = envEntry.command.trim();
        }
        if (typeof envEntry.branch === 'string' && envEntry.branch.trim().length > 0) {
          configuredBranch = envEntry.branch.trim();
        }
      }
    } catch (error) {
      checks.push({
        id: 'release-config',
        status: 'fail',
        detail: `.agents-universe/release.json is not valid JSON (${error instanceof Error ? error.message : String(error)}).`,
      });
    }
  }

  let releaseCommand = configuredCommand;
  let commandSource = configuredCommand ? '.agents-universe/release.json' : null;
  let generic = false;

  if (!releaseCommand) {
    const pkgPath = path.join(root, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        const scripts = pkg?.scripts;
        if (scripts && typeof scripts === 'object') {
          const candidates = [`release:${environment}`, `deploy:${environment}`, 'release'];
          for (const scriptName of candidates) {
            if (typeof scripts[scriptName] === 'string' && scripts[scriptName].trim().length > 0) {
              releaseCommand = `npm run ${scriptName}`;
              commandSource = `package.json scripts.${scriptName}`;
              generic = scriptName === 'release';
              break;
            }
          }
        }
      } catch {
        // Ignore malformed package.json here; release-command check reports missing command.
      }
    }
  }

  return { releaseCommand, commandSource, configuredBranch, generic };
}

function checkBranchRule(branch, environment, configuredBranch, checks) {
  if (configuredBranch) {
    const matches = branch === configuredBranch;
    checks.push({
      id: 'branch-rule',
      status: matches ? 'pass' : 'fail',
      detail: `Branch ${branch} ${matches ? 'matches' : 'does not match'} configured release.json branch ${configuredBranch} for ${environment}.`,
    });
  } else if (environment === 'production') {
    if (isDefaultReleaseBranch(branch)) {
      checks.push({
        id: 'branch-rule',
        status: 'pass',
        detail: `Branch ${branch} satisfies the production branch rule (main, master, or release/*).`,
      });
    } else {
      checks.push({
        id: 'branch-rule',
        status: 'fail',
        detail: `Branch ${branch} is not allowed for production; expected main, master, or release/*.`,
      });
    }
  } else if (isDefaultReleaseBranch(branch)) {
    checks.push({
      id: 'branch-rule',
      status: 'pass',
      detail: `Branch ${branch} is a standard release branch.`,
    });
  } else {
    checks.push({
      id: 'branch-rule',
      status: 'warn',
      detail: `Releasing ${environment} from non-release branch ${branch} (expected main, master, or release/*).`,
    });
  }
}

function checkUpstream(root, checks) {
  try {
    const counts = runGit(['rev-list', '--left-right', '--count', '@{u}...HEAD'], root).trim();
    const [behindStr, aheadStr] = counts.split(/\s+/);
    const behind = Number(behindStr ?? 0);
    const ahead = Number(aheadStr ?? 0);
    if (behind > 0) {
      checks.push({
        id: 'upstream-sync',
        status: 'fail',
        detail: `Branch is behind upstream by ${behind} commit${behind === 1 ? '' : 's'} (and ahead by ${ahead}); remote state is as of the last fetch.`,
      });
    } else if (ahead > 0) {
      checks.push({
        id: 'upstream-sync',
        status: 'warn',
        detail: `Branch is ahead of upstream by ${ahead} unpushed commit${ahead === 1 ? '' : 's'}; remote state is as of the last fetch.`,
      });
    } else {
      checks.push({
        id: 'upstream-sync',
        status: 'pass',
        detail: 'Branch is in sync with upstream; remote state is as of the last fetch.',
      });
    }
  } catch {
    checks.push({
      id: 'upstream-sync',
      status: 'warn',
      detail: 'No upstream tracking branch configured; remote state is as of the last fetch.',
    });
  }
}

function checkHeadTag(root, checks) {
  let latestTag = null;
  try {
    latestTag = runGit(['describe', '--tags', '--abbrev=0'], root).trim() || null;
  } catch {
    latestTag = null;
  }

  const headTags = runGit(['tag', '--points-at', 'HEAD'], root)
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  if (headTags.length > 0) {
    checks.push({
      id: 'head-tag',
      status: 'warn',
      detail: `HEAD already carries tag${headTags.length === 1 ? '' : 's'}: ${headTags.join(', ')}.`,
    });
  } else {
    checks.push({
      id: 'head-tag',
      status: 'pass',
      detail: latestTag
        ? `HEAD carries no tag yet (latest reachable tag: ${latestTag}).`
        : 'HEAD carries no tag yet (no reachable tags found).',
    });
  }
}

function runChecks(environment, checks) {
  let inWorkTree = false;
  let root = process.cwd();
  try {
    inWorkTree = runGit(['rev-parse', '--is-inside-work-tree']).trim() === 'true';
    if (inWorkTree) root = runGit(['rev-parse', '--show-toplevel']).trim() || root;
  } catch {
    inWorkTree = false;
    root = process.cwd();
  }

  checks.push({
    id: 'git-work-tree',
    status: inWorkTree ? 'pass' : 'fail',
    detail: inWorkTree ? 'Inside a git work tree.' : 'Current directory is not inside a git work tree.',
  });

  const { releaseCommand, commandSource, configuredBranch, generic } = readReleaseConfig(root, environment, checks);

  if (inWorkTree) {
    let hasCommits = true;
    try {
      runGit(['rev-parse', '--verify', '--quiet', 'HEAD'], root);
    } catch {
      hasCommits = false;
    }
    checks.push({
      id: 'has-commits',
      status: hasCommits ? 'pass' : 'fail',
      detail: hasCommits ? 'The repository has at least one commit.' : 'the repository has no commits yet',
    });

    const porcelain = runGit(
      ['status', '--porcelain', '--', '.', ':(exclude).agents-universe/external-skills', ':(exclude).agents-united/external-skills'],
      root,
    ).trimEnd();
    if (porcelain.length === 0) {
      checks.push({
        id: 'working-tree',
        status: 'pass',
        detail: 'Working tree is clean.',
      });
    } else {
      const dirtyCount = porcelain.split(/\r?\n/).filter(Boolean).length;
      checks.push({
        id: 'working-tree',
        status: 'fail',
        detail: `Working tree is dirty (${dirtyCount} uncommitted or untracked path${dirtyCount === 1 ? '' : 's'}).`,
      });
    }

    const branch = runGit(['branch', '--show-current'], root).trim();
    if (!branch) {
      checks.push({
        id: 'branch-named',
        status: 'fail',
        detail: 'HEAD is detached; check out a named branch before releasing.',
      });
      checks.push({
        id: 'branch-rule',
        status: 'fail',
        detail: 'Cannot verify branch rule on a detached HEAD.',
      });
    } else {
      checks.push({
        id: 'branch-named',
        status: 'pass',
        detail: `Current branch is ${branch}.`,
      });
      checkBranchRule(branch, environment, configuredBranch, checks);
    }

    if (hasCommits) {
      checkUpstream(root, checks);
      checkHeadTag(root, checks);
    }
  }

  if (releaseCommand && generic) {
    checks.push({
      id: 'release-command',
      status: 'warn',
      detail: `Found generic release command "${releaseCommand}" in ${commandSource}; it is not specific to ${environment}, so confirm it targets ${environment}.`,
    });
  } else if (releaseCommand) {
    checks.push({
      id: 'release-command',
      status: 'pass',
      detail: `Found release command "${releaseCommand}" in ${commandSource}.`,
    });
  } else {
    checks.push({
      id: 'release-command',
      status: 'warn',
      detail: `No release command found in .agents-universe/release.json or package.json for ${environment}.`,
    });
  }

  return releaseCommand;
}

function main() {
  const environment = parseEnvArg(process.argv.slice(2));
  if (!ENV_PATTERN.test(environment)) {
    process.stderr.write(
      'Usage: node preflight.mjs --env <environment>\n' +
        '--env must match ^[A-Za-z0-9][A-Za-z0-9._-]*$ (letters, digits, ".", "_", "-"; no spaces, no leading "-").\n',
    );
    process.exitCode = 2;
    return;
  }

  const checks = [];
  let releaseCommand = null;
  try {
    releaseCommand = runChecks(environment, checks);
  } catch (error) {
    checks.push({
      id: 'internal-error',
      status: 'fail',
      detail: `Unexpected error: ${error instanceof Error ? error.message : String(error)}`.slice(0, 500),
    });
  }

  const verdict = checks.some(check => check.status === 'fail') ? 'fail' : 'pass';
  process.stdout.write(`${JSON.stringify({ environment, checks, releaseCommand, verdict }, null, 2)}\n`);
  process.exitCode = verdict === 'pass' ? 0 : 1;
}

try {
  main();
} catch (error) {
  process.stdout.write(
    `${JSON.stringify({
      environment: null,
      checks: [{ id: 'internal-error', status: 'fail', detail: error instanceof Error ? error.message : String(error) }],
      releaseCommand: null,
      verdict: 'fail',
    })}\n`,
  );
  process.exitCode = 1;
}
