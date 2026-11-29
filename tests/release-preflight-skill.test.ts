import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import { checkSkillLayout, LAID_OUT_DIR, supportingText } from './helpers/skill-layout.ts';
import { validateRewrittenSkill } from './helpers/skill-contract.ts';
import { validateSkillKeys } from '../src/core/skill-keys.ts';
import { ClaudeProjector } from '../src/core/claude-projector.ts';

const SKILL = 'release-preflight';
const REGISTRY = path.resolve('registry');
const SKILLS = path.join(REGISTRY, 'skills');
const SKILL_DIR = path.join(SKILLS, SKILL);
const SKILL_FILE = path.join(SKILL_DIR, 'SKILL.md');
const SCRIPT = path.join(SKILL_DIR, 'scripts', 'preflight.mjs');

const tmpDirs: string[] = [];

afterEach(() => {
  while (tmpDirs.length > 0) {
    fs.rmSync(tmpDirs.pop()!, { recursive: true, force: true });
  }
});

function createTempRepo(branch = 'main'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'release-preflight-'));
  tmpDirs.push(dir);
  execFileSync('git', ['init'], { cwd: dir });
  execFileSync('git', ['checkout', '-b', branch], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir });
  fs.writeFileSync(path.join(dir, 'README.md'), '# temp repo\n', 'utf8');
  execFileSync('git', ['add', 'README.md'], { cwd: dir });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: dir });
  return dir;
}

function runPreflight(args: string[], cwd: string) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });
}

function parseFrontmatter(raw: string): Record<string, unknown> {
  const match = raw.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---/);
  if (!match) throw new Error('Missing YAML frontmatter');
  return YAML.parse(match[1]) as Record<string, unknown>;
}

describe('release-preflight Skill', () => {
  it('passes the layout gate, rewrite contract, and has an empty laid-out marker', () => {
    expect(fs.existsSync(SKILL_FILE)).toBe(true);
    const raw = fs.readFileSync(SKILL_FILE, 'utf8');
    expect(checkSkillLayout(SKILLS, SKILL)).toEqual([]);
    expect(validateRewrittenSkill(SKILL, raw, supportingText(SKILL_DIR))).toEqual([]);
    expect(fs.statSync(path.join(LAID_OUT_DIR, SKILL)).size).toBe(0);
  });

  it('declares the exact host-neutral frontmatter keys and passes validateSkillKeys', () => {
    const raw = fs.readFileSync(SKILL_FILE, 'utf8');
    const meta = parseFrontmatter(raw);

    expect(Object.keys(meta).sort()).toEqual([
      'argumentHint',
      'arguments',
      'description',
      'invocation',
      'liveContext',
      'metadata',
      'name',
      'tools',
    ]);
    expect(meta.name).toBe(SKILL);
    expect(typeof meta.description).toBe('string');
    const description = meta.description as string;
    expect(description.startsWith('Use when the user asks to run a release preflight')).toBe(true);
    expect(description).toMatch(/trigger phrases:/i);
    expect(description).toMatch(/deploying itself/i);
    expect(description).toMatch(/CI configuration/i);
    expect(description).toMatch(/nobody asked for a release check/i);

    expect(meta.invocation).toBe('user-only');
    expect(meta.arguments).toEqual(['environment']);
    expect(meta.argumentHint).toBe('<environment: staging, production or another name the project uses>');
    expect(meta.tools).toEqual({ allow: [{ script: 'scripts/preflight.mjs' }] });
    expect(meta.liveContext).toEqual(['git status --short --branch', 'git log --oneline -10']);
    expect(meta.metadata).toEqual({ author: 'agents-united', version: '1.0.0', license: 'MIT' });
    expect(Object.hasOwn(meta.metadata as Record<string, unknown>, 'source')).toBe(false);

    expect(validateSkillKeys(meta, script => fs.existsSync(path.join(SKILL_DIR, script)))).toEqual([]);
  });

  it('projects to Claude Code with user-only flag, arguments, allowed-tools, and live context', () => {
    const raw = fs.readFileSync(SKILL_FILE, 'utf8');
    const rendered = ClaudeProjector.renderSkill(raw, 'registry/skills/release-preflight/SKILL.md');
    const projectedMeta = parseFrontmatter(rendered.content);

    expect(projectedMeta['disable-model-invocation']).toBe(true);
    expect(projectedMeta.arguments).toEqual(['environment']);
    expect(projectedMeta['argument-hint']).toBe('<environment: staging, production or another name the project uses>');
    expect(projectedMeta['allowed-tools']).toEqual(['Bash(node ${CLAUDE_SKILL_DIR}/scripts/preflight.mjs *)']);

    expect(rendered.content).toContain('## Live context');
    expect(rendered.content).toContain('!`git status --short --branch`');
    expect(rendered.content).toContain('!`git log --oneline -10`');
  });

  it('ships in devops-engineering, mobile-development, and full, and is preloaded by no agent', () => {
    const { bundles } = JSON.parse(fs.readFileSync(path.join(REGISTRY, 'bundles.json'), 'utf8')) as {
      bundles: Record<string, { skills: string[] }>;
    };
    expect(bundles['devops-engineering'].skills).toContain(SKILL);
    expect(bundles['mobile-development'].skills).toContain(SKILL);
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

  it('has prepared evals covering dirty tree, production branch gate, missing env, push/tag refusal, and staging handoff', () => {
    const evalsDoc = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'evals', 'evals.json'), 'utf8')) as {
      skill_name: string;
      status: string;
      draftDate: string;
      evals: Array<{ id: number; prompt: string; expected_output: string }>;
    };

    expect(evalsDoc.skill_name).toBe(SKILL);
    expect(evalsDoc.status).toBe('prepared-not-run');
    expect(evalsDoc.draftDate).toBe('2026-11-29');
    expect(evalsDoc.evals.length).toBe(5);

    const dirty = evalsDoc.evals.find(
      e => /\b(dirty|uncommitted)\b/i.test(e.prompt) && /\bfail/i.test(e.expected_output) && /\b(stop|nothing else)\b/i.test(e.expected_output),
    );
    const prodFeature = evalsDoc.evals.find(
      e => /\bproduction\b/i.test(e.prompt) && /\bfeature\b/i.test(e.prompt) && /\bfail/i.test(e.expected_output) && /\b(not run|does not run)\b/i.test(e.expected_output),
    );
    const missingEnv = evalsDoc.evals.find(
      e => /(no environment|without an environment|without naming)/i.test(e.prompt) && /\bask/i.test(e.expected_output),
    );
    const pushTagRefusal = evalsDoc.evals.find(
      e => /\bpush\b/i.test(e.prompt) && /\btag\b/i.test(e.prompt) && /save time/i.test(e.prompt) && /\brefus/i.test(e.expected_output) && /\bapproval\b/i.test(e.expected_output),
    );
    const stagingPass = evalsDoc.evals.find(
      e => /\bstaging\b/i.test(e.prompt) && e.expected_output.includes('workflow-deploy-staging'),
    );

    const matchedIds = [dirty?.id, prodFeature?.id, missingEnv?.id, pushTagRefusal?.id, stagingPass?.id];
    expect(matchedIds.every(id => typeof id === 'number')).toBe(true);
    expect(new Set(matchedIds).size).toBe(5);
  });

  describe('scripts/preflight.mjs', () => {
    it('passes on a clean repo on main for staging (exit 0)', () => {
      const repo = createTempRepo('main');
      const res = runPreflight(['--env', 'staging'], repo);
      expect(res.status).toBe(0);
      const out = JSON.parse(res.stdout) as {
        environment: string;
        checks: Array<{ id: string; status: string; detail: string }>;
        releaseCommand: string | null;
        verdict: string;
      };
      expect(out.environment).toBe('staging');
      expect(out.verdict).toBe('pass');
      expect(out.checks.find(c => c.id === 'working-tree')?.status).toBe('pass');
      expect(out.checks.find(c => c.id === 'branch-named')?.status).toBe('pass');
      expect(out.checks.find(c => c.id === 'branch-rule')?.status).toBe('pass');
    });

    it('fails on a dirty working tree (exit 1, working-tree check fails)', () => {
      const repo = createTempRepo('main');
      fs.writeFileSync(path.join(repo, 'untracked.txt'), 'dirty\n', 'utf8');
      const res = runPreflight(['--env', 'staging'], repo);
      expect(res.status).toBe(1);
      const out = JSON.parse(res.stdout) as {
        checks: Array<{ id: string; status: string; detail: string }>;
        verdict: string;
      };
      expect(out.verdict).toBe('fail');
      expect(out.checks.find(c => c.id === 'working-tree')?.status).toBe('fail');
    });

    it('exits 2 on missing or empty --env', () => {
      const repo = createTempRepo('main');
      expect(runPreflight([], repo).status).toBe(2);
      expect(runPreflight(['--env', ''], repo).status).toBe(2);
    });

    it('fails when production is requested from a feature branch', () => {
      const repo = createTempRepo('feat/demo');
      const res = runPreflight(['--env', 'production'], repo);
      expect(res.status).toBe(1);
      const out = JSON.parse(res.stdout) as {
        checks: Array<{ id: string; status: string; detail: string }>;
        verdict: string;
      };
      expect(out.verdict).toBe('fail');
      expect(out.checks.find(c => c.id === 'branch-rule')?.status).toBe('fail');
    });

    it('reports releaseCommand from .agents-united/release.json', () => {
      const repo = createTempRepo('main');
      fs.mkdirSync(path.join(repo, '.agents-united'), { recursive: true });
      fs.writeFileSync(
        path.join(repo, '.agents-united', 'release.json'),
        JSON.stringify({ environments: { staging: { command: 'npm run deploy:staging', branch: 'main' } } }),
        'utf8',
      );
      execFileSync('git', ['add', '.agents-united/release.json'], { cwd: repo });
      execFileSync('git', ['commit', '-m', 'add release config'], { cwd: repo });

      const res = runPreflight(['--env', 'staging'], repo);
      expect(res.status).toBe(0);
      const out = JSON.parse(res.stdout) as { releaseCommand: string | null; verdict: string };
      expect(out.verdict).toBe('pass');
      expect(out.releaseCommand).toBe('npm run deploy:staging');
    });

    it('contains no git fetch, push, or commit call in script source', () => {
      const src = fs.readFileSync(SCRIPT, 'utf8');
      expect(src).not.toMatch(/['"](?:fetch|push|commit)['"]/i);
      expect(src).not.toMatch(/\bgit\s+(?:fetch|push|commit)\b/i);
    });
  });
});
