import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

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
  return typeof envValue === 'string' ? envValue.trim() : '';
}

function runGit(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function isDefaultReleaseBranch(branch) {
  return branch === 'main' || branch === 'master' || /^release\/.+/.test(branch);
}

function readReleaseConfig(cwd, environment, checks) {
  const configPath = path.join(cwd, '.agents-united', 'release.json');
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
        detail: `.agents-united/release.json is not valid JSON (${error instanceof Error ? error.message : String(error)}).`,
      });
    }
  }

  let releaseCommand = configuredCommand;
  let commandSource = configuredCommand ? '.agents-united/release.json' : null;

  if (!releaseCommand) {
    const pkgPath = path.join(cwd, 'package.json');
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
              break;
            }
          }
        }
      } catch {
        // Ignore malformed package.json here; release-command check reports missing command.
      }
    }
  }

  return { releaseCommand, commandSource, configuredBranch };
}

function main() {
  const environment = parseEnvArg(process.argv.slice(2));
  if (!environment) {
    process.stderr.write('Usage: node preflight.mjs --env <environment>\n');
    process.exit(2);
  }

  const cwd = process.cwd();
  const checks = [];
  const { releaseCommand, commandSource, configuredBranch } = readReleaseConfig(cwd, environment, checks);

  let inWorkTree = false;
  try {
    inWorkTree = runGit(['rev-parse', '--is-inside-work-tree']).trim() === 'true';
  } catch {
    inWorkTree = false;
  }

  if (!inWorkTree) {
    checks.push({
      id: 'git-work-tree',
      status: 'fail',
      detail: 'Current directory is not inside a git work tree.',
    });
  } else {
    checks.push({
      id: 'git-work-tree',
      status: 'pass',
      detail: 'Inside a git work tree.',
    });

    const porcelain = runGit(['status', '--porcelain']).trimEnd();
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

    const branch = runGit(['branch', '--show-current']).trim();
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

      if (configuredBranch) {
        if (branch === configuredBranch) {
          checks.push({
            id: 'branch-rule',
            status: 'pass',
            detail: `Branch ${branch} matches configured release.json branch ${configuredBranch} for ${environment}.`,
          });
        } else {
          checks.push({
            id: 'branch-rule',
            status: 'fail',
            detail: `Branch ${branch} does not match configured release.json branch ${configuredBranch} for ${environment}.`,
          });
        }
      } else if (environment.toLowerCase() === 'production') {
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

    try {
      const counts = runGit(['rev-list', '--left-right', '--count', '@{u}...HEAD']).trim();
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

    let latestTag = null;
    try {
      latestTag = runGit(['describe', '--tags', '--abbrev=0']).trim() || null;
    } catch {
      latestTag = null;
    }

    const headTags = runGit(['tag', '--points-at', 'HEAD'])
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

  if (releaseCommand) {
    checks.push({
      id: 'release-command',
      status: 'pass',
      detail: `Found release command "${releaseCommand}" in ${commandSource}.`,
    });
  } else {
    checks.push({
      id: 'release-command',
      status: 'warn',
      detail: `No release command found in .agents-united/release.json or package.json for ${environment}.`,
    });
  }

  const verdict = checks.some(check => check.status === 'fail') ? 'fail' : 'pass';
  process.stdout.write(`${JSON.stringify({ environment, checks, releaseCommand, verdict }, null, 2)}\n`);
  process.exit(verdict === 'pass' ? 0 : 1);
}

main();
