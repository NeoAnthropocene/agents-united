import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import { ClaudeProjector } from '../src/core/claude-projector.ts';
import { companionPathRule, renderSkillFallback } from '../src/core/skill-fallback.ts';
import { validateSkillKeys } from '../src/core/skill-keys.ts';
import { checkSkillLayout, LAID_OUT_DIR } from './helpers/skill-layout.ts';

/**
 * Plan 053 KEY-5 — path scoping of stack-specific Skills (ADR 0087 `activation.paths`), batches 1 to 3. The maintainer's rule of 2026-11-30: a
 * Skill is scoped only when its globs cover every file family its own description, triggers and examples name, and its meaning is not
 * changed to fit (a model-only Skill stays model-only). What remains, recorded in ADR 0087's consequences: with no matching file in play
 * (an empty project, pure planning) a model-only scoped Skill cannot be reached. Only the frontmatter changes: the Claude projection's body is
 * compared with the canonical body below, and the commit diff touches the frontmatter only. Whether a Host really scopes by these paths is unverified
 * (release gate "Host claims"); these tests pin the projections only.
 */

const SKILLS = path.resolve('registry/skills');
// The rule (maintainer, 2026-11-30): the globs cover every file family the Skill's own description, triggers and examples name. Each glob
// below names the line of the Skill it serves. react-best-practices is not scoped: its rules hold plain TypeScript and JavaScript (72
// `typescript` blocks, the js- rules, Server Actions, route handlers), next.config.js and a CSS file, so honest globs match nearly every
// file of a frontend project and the listing saving would be close to zero.
const BATCH: Record<string, string[]> = {
  'terraform-test-patterns': [
    '**/*.tftest.hcl', // SKILL.md "Creating or reviewing `*.tftest.hcl` / `*.tftest.json` files."; the test layout `tests/*_unit_test.tftest.hcl`
    '**/*.tftest.json', // the same trigger
    '**/*.tf', // "A module change that needs unit (plan) or integration (apply) coverage."; references/test-syntax.md main.tf, variables.tf, outputs.tf
    // CI files are matched at the root only: GitHub Actions and GitLab CI read them only there, and whether `**/` also matches zero folders
    // (a root file) is not documented on every Host.
    '.github/workflows/*.yml', // "Adding Terraform tests to a CI pipeline"; references/ci-cd.md "## GitHub Actions"
    '.github/workflows/*.yaml', // the same, the other extension GitHub Actions reads
    '.gitlab-ci.yml', // references/ci-cd.md "## GitLab CI"
  ],
  'terraform-style-guide': [
    '**/*.tf', // SKILL.md:62 "Formatted HCL" output (main.tf, variables.tf and other module files)
    '**/.tflint.hcl', // SKILL.md:57 "An existing style or lint config wins over this guide"; tflint at :48
    '**/*.tfstate', // references/style-conventions.md:275, "Never commit"
    '**/*.tfstate.backup', // references/style-conventions.md:275, state backups
    '**/.terraform/**', // references/style-conventions.md:276, Terraform's working directory
    '**/*.tfplan', // references/style-conventions.md:277, saved plans
    '**/*.tfvars', // references/style-conventions.md:278, variable files
    '**/.terraform.lock.hcl', // references/style-conventions.md:282, dependency lock file
    '**/.checkov.yaml', // SKILL.md:48 checkov, SKILL.md:57 "An existing style or lint config wins": Checkov's config file
    '**/.checkov.yml', // the same, the other extension Checkov reads
    '**/trivy.yaml', // SKILL.md:48 trivy, SKILL.md:57: Trivy's config file
  ],
  'maestro-mobile-testing': [
    '.maestro/**/*.yaml', // SKILL.md:33 "Create `.maestro/` directory containing YAML test flow files"
    '.maestro/**/*.yml', // same YAML flow family, alternate extension
    '.maestro/*.yaml', // SKILL.md:33 auth_flow.yaml and checkout_flow.yaml at the flow directory root
    '.maestro/*.yml', // same root-level flow family, alternate extension
    '**/.maestro/**/*.yaml', // SKILL.md:33 in an app folder of a monorepo (apps/mobile/.maestro/)
    '**/.maestro/**/*.yml', // the same, alternate extension
    '**/.maestro/*.yaml', // the same, flows at the nested flow directory root
    '**/.maestro/*.yml', // the same, alternate extension
  ],
  'ci-cd-pipeline-automation': [
    // CI files are matched at the root only, as for terraform-test-patterns: GitHub Actions reads workflows only there, and `.gitlab-ci.yml` at the root is GitLab CI's default entry point (the Skill names no custom path or include).
    '.github/workflows/*.yml', // description "GitHub Actions workflows"; SKILL.md Phase 1 "Create `.github/workflows/ci.yml`"
    '.github/workflows/*.yaml', // the same, the other extension GitHub Actions reads
    '.gitlab-ci.yml', // SKILL.md Overview "across GitHub Actions, GitLab CI, and Docker container workflows"
    // Dockerfiles at the root and in any folder (a service folder of a monorepo), as for maestro-mobile-testing's two forms.
    'Dockerfile', // description "container builds"; SKILL.md Phase 2 "Create multi-stage `Dockerfile`"
    'Dockerfile.*', // the same family, a per-target Dockerfile such as Dockerfile.prod
    '*.Dockerfile', // the same family, the other naming convention (api.Dockerfile)
    '**/Dockerfile', // the same three in a subfolder
    '**/Dockerfile.*',
    '**/*.Dockerfile',
  ],
};

const read = (name: string): string => fs.readFileSync(path.join(SKILLS, name, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
const split = (raw: string): { meta: Record<string, unknown>; body: string } => {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw)!;
  return { meta: YAML.parse(match[1]) as Record<string, unknown>, body: match[2] };
};

describe.each(Object.entries(BATCH))('path scoping of %s (KEY-5)', (name, globs) => {
  const canonical = `skills/${name}/SKILL.md`;

  it('declares exactly these activation.paths and no other host-neutral key, keeps disable-slash-command, and passes the key validator (and the layout gate once laid out)', () => {
    const { meta } = split(read(name));
    expect(meta.activation).toEqual({ paths: globs });
    expect(meta['disable-slash-command']).toBe(true);
    for (const key of ['invocation', 'tools', 'arguments', 'argumentHint', 'run', 'liveContext']) expect(Object.hasOwn(meta, key), key).toBe(false);
    expect(validateSkillKeys(meta)).toEqual([]);
    // The layout gate (ADR 0040) holds a Skill once it is laid out; laying one out rewrites its description and adds evals, a change of
    // meaning this slice does not make. A batch Skill that is laid out must pass it; one that is not stays on the gate's to-do list.
    if (fs.existsSync(path.join(LAID_OUT_DIR, name))) expect(checkSkillLayout(SKILLS, name)).toEqual([]);
  });

  it('projects to Claude Code with `paths` and leaves the body as it was', () => {
    const raw = read(name);
    const projected = ClaudeProjector.renderSkill(raw, canonical).content.replace(/\r\n/g, '\n');
    const { meta, body } = split(projected);
    expect(meta.paths).toEqual(globs);
    expect(meta['user-invocable']).toBe(false);
    expect(meta.activation).toBeUndefined();
    // The projection adds its managed marker as the first body line; everything after it is the canonical body.
    expect(body.replace(/^<!-- managed-by: agents-universe[^\n]*-->\n/, '').trim()).toBe(split(raw).body.trim());
  });

  it('gives Cline and Antigravity the Host note and a companion rule naming the same globs', () => {
    const { content, features } = renderSkillFallback(read(name), canonical);
    expect(features).toEqual(['activation.paths']);
    expect(content).toContain('## Host notes');
    expect(split(content).meta.activation).toBeUndefined();
    // The note names the globs in order, each in backticks: compare the exact list, so a glob that is a prefix of another cannot hide a missing one.
    const noteLine = content.split('\n').find(line => line.includes(`\`${globs[0]}\``))!;
    expect([...noteLine.matchAll(/`([^`]+)`/g)].map(m => m[1]).filter(g => globs.includes(g) || /[*]/.test(g))).toEqual(globs);
    const cline = companionPathRule(name, globs, 'cline');
    expect(cline.relPath).toBe(`.cline/rules/skill-${name}-activation.md`);
    expect(YAML.parse(/^---\n([\s\S]*?)\n---/.exec(cline.content)![1])).toEqual({ paths: globs });
    // The path is relative to the store; the installer writes it under `.agents/` (pinned in tests/skill-host-neutral-keys-cline-antigravity.test.ts).
    const antigravity = companionPathRule(name, globs, 'antigravity');
    expect(antigravity.relPath).toBe(`rules/skill-${name}-activation.md`);
    expect(YAML.parse(/^---\n([\s\S]*?)\n---/.exec(antigravity.content)![1])).toEqual({ trigger: 'glob', globs: globs.join(',') });
  });
});

describe('a glob cannot break the Antigravity globs line (KEY-5)', () => {
  it('refuses a comma, so a brace list such as {yml,yaml} is refused too, and the split of the joined line gives back the globs', () => {
    for (const glob of ['**/*.{yml,yaml}', 'a,b', '**/{x,y}/*.tf']) expect(validateSkillKeys({ activation: { paths: [glob] } }).length, glob).toBeGreaterThan(0);
    const globs = BATCH['terraform-test-patterns']!;
    expect(validateSkillKeys({ activation: { paths: globs } })).toEqual([]);
    expect(globs.join(',').split(',')).toEqual(globs);
  });

  it('serialises a brace without a comma, a double quote or an apostrophe as a YAML string that parses back unchanged (how a Host parses it is unverified)', () => {
    const odd = ['**/*.{tf}', 'docs/"quoted"/*.md', "it's/*.md"];
    for (const glob of odd) expect(validateSkillKeys({ activation: { paths: [glob] } }), glob).toEqual([]);
    const rule = companionPathRule('x', odd, 'antigravity');
    expect((YAML.parse(/^---\n([\s\S]*?)\n---/.exec(rule.content)![1]) as { globs: string }).globs).toBe(odd.join(','));
  });
});
