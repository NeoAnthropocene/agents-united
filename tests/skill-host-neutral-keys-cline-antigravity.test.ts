import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import yaml from 'yaml';
import { ClineProjector } from '../src/core/cline-projector.js';
import { DoctorEngine } from '../src/core/doctor.js';
import { InstallEngine } from '../src/core/installer.js';
import { UninstallEngine } from '../src/core/uninstaller.js';
import { UpdateEngine } from '../src/core/updater.js';
import { HostProjector } from '../src/core/projector.js';
import { RegistryResolver } from '../src/core/registry.js';
import {
  HOST_NEUTRAL_KEYS,
  companionPathRule,
  renderSkillFallback,
  usesHostNeutralKeys,
} from '../src/core/skill-fallback.js';
import type { BundleDefinition, TranslationLedgerEntry } from '../src/core/types.js';

const NAME = 'release-check';
const CANONICAL_PATH = `skills/${NAME}/SKILL.md`;
const DESCRIPTION = 'Use when preparing a release. Trigger phrases: release check. Skip it for local experiments.';
const SCRIPT = 'scripts/release.mjs';
const BODY = 'Check the release status.';

const ALL_KEYS = {
  invocation: 'model-only',
  activation: { paths: ['infra/**', 'app/*.ts'] },
  tools: { allow: [{ script: SCRIPT }, { script: 'scripts/verify.mjs' }] },
  arguments: ['environment', 'release_id'],
  argumentHint: '<environment> <release_id>',
  run: 'isolated',
  liveContext: ['git status --short', 'git log -1 --oneline'],
};

function makeSkill(meta: Record<string, unknown>, body = BODY): string {
  return `---\n${yaml.stringify({ name: NAME, description: DESCRIPTION, ...meta })}---\n\n${body}\n`;
}

function parseFrontmatter(content: string): { keys: string[]; data: Record<string, unknown>; body: string } {
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  expect(match, 'content must start with YAML frontmatter').not.toBeNull();
  const data = yaml.parse(match![1]!) as Record<string, unknown>;
  return { keys: Object.keys(data), data, body: match![2]! };
}

function sha256Hex(content: string | Buffer): string {
  return `sha256:${crypto.createHash('sha256').update(content).digest('hex')}`;
}

const CAN_CREATE_FILE_SYMLINK = (() => {
  const probeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'symlink-probe-'));
  try {
    const target = path.join(probeDir, 'target.txt');
    const link = path.join(probeDir, 'link.txt');
    fs.writeFileSync(target, 'x');
    fs.symlinkSync(target, link, 'file');
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'EPERM') return false;
    throw err;
  } finally {
    fs.rmSync(probeDir, { recursive: true, force: true });
  }
})();

describe('HOST_NEUTRAL_KEYS and usesHostNeutralKeys', () => {
  it('lists the seven host-neutral Skill keys in canonical order', () => {
    expect(HOST_NEUTRAL_KEYS).toEqual([
      'invocation',
      'activation',
      'tools',
      'arguments',
      'argumentHint',
      'run',
      'liveContext',
    ]);
  });

  it('returns false when only standard keys or disable-slash-command are present', () => {
    expect(usesHostNeutralKeys({ name: NAME, description: DESCRIPTION, 'disable-slash-command': true })).toBe(false);
    expect(usesHostNeutralKeys({ name: NAME, description: DESCRIPTION, disableSlashCommand: true })).toBe(false);
  });

  it.each(HOST_NEUTRAL_KEYS)('returns true when %s is present', (key) => {
    expect(usesHostNeutralKeys({ name: NAME, [key]: 'x' })).toBe(true);
  });
});

describe('renderSkillFallback', () => {
  it('writes the exact bullet for invocation: user-only', () => {
    const result = renderSkillFallback(makeSkill({ invocation: 'user-only' }), CANONICAL_PATH);
    expect(result.features).toEqual(['invocation']);
    expect(parseFrontmatter(result.content).body).toBe(
      `## Host notes\n\n- Start this Skill only when the user asks for it by name; never start it on your own.\n\n${BODY}\n`,
    );
  });

  it('writes the exact bullet for invocation: model-only', () => {
    const result = renderSkillFallback(makeSkill({ invocation: 'model-only' }), CANONICAL_PATH);
    expect(result.features).toEqual(['invocation']);
    expect(parseFrontmatter(result.content).body).toBe(
      `## Host notes\n\n- This Skill is background knowledge for the agent; the user does not start it directly.\n\n${BODY}\n`,
    );
  });

  it('writes the exact bullet for activation.paths (single and multiple globs)', () => {
    const single = renderSkillFallback(makeSkill({ activation: { paths: ['infra/**'] } }), CANONICAL_PATH);
    expect(single.features).toEqual(['activation.paths']);
    expect(parseFrontmatter(single.content).body).toBe(
      `## Host notes\n\n- Use this Skill only when working with files that match \`infra/**\`.\n\n${BODY}\n`,
    );

    const multi = renderSkillFallback(makeSkill({ activation: { paths: ['infra/**', 'app/*.ts'] } }), CANONICAL_PATH);
    expect(multi.features).toEqual(['activation.paths']);
    expect(parseFrontmatter(multi.content).body).toBe(
      `## Host notes\n\n- Use this Skill only when working with files that match \`infra/**\`, \`app/*.ts\`.\n\n${BODY}\n`,
    );
  });

  it('writes the exact bullet for tools.allow (single and multiple scripts)', () => {
    const single = renderSkillFallback(makeSkill({ tools: { allow: [{ script: SCRIPT }] } }), CANONICAL_PATH);
    expect(single.features).toEqual(['tools.allow']);
    expect(parseFrontmatter(single.content).body).toBe(
      `## Host notes\n\n- Run the bundled script \`scripts/release.mjs\` only with the user's ordinary approval; this Host gives no pre-approval.\n\n${BODY}\n`,
    );

    const multi = renderSkillFallback(makeSkill({ tools: ALL_KEYS.tools }), CANONICAL_PATH);
    expect(multi.features).toEqual(['tools.allow']);
    expect(parseFrontmatter(multi.content).body).toBe(
      `## Host notes\n\n- Run the bundled script \`scripts/release.mjs\`, \`scripts/verify.mjs\` only with the user's ordinary approval; this Host gives no pre-approval.\n\n${BODY}\n`,
    );
  });

  it('writes the exact bullet for arguments with and without argumentHint', () => {
    const withoutHint = renderSkillFallback(makeSkill({ arguments: ALL_KEYS.arguments }), CANONICAL_PATH);
    expect(withoutHint.features).toEqual(['arguments']);
    expect(parseFrontmatter(withoutHint.content).body).toBe(
      `## Host notes\n\n- This Skill takes, in order: \`environment\`, \`release_id\`. Ask the user for any that were not given before starting.\n\n${BODY}\n`,
    );

    const withHint = renderSkillFallback(
      makeSkill({ arguments: ALL_KEYS.arguments, argumentHint: ALL_KEYS.argumentHint }),
      CANONICAL_PATH,
    );
    expect(withHint.features).toEqual(['arguments', 'argumentHint']);
    expect(parseFrontmatter(withHint.content).body).toBe(
      `## Host notes\n\n- This Skill takes, in order: \`environment\`, \`release_id\`. Ask the user for any that were not given before starting. Expected form: \`<environment> <release_id>\`.\n\n${BODY}\n`,
    );
  });

  it('writes the exact bullet for run: isolated', () => {
    const result = renderSkillFallback(makeSkill({ run: 'isolated' }), CANONICAL_PATH);
    expect(result.features).toEqual(['run']);
    expect(parseFrontmatter(result.content).body).toBe(
      `## Host notes\n\n- Run this Skill in a fresh context (a new task or subagent) where the Host offers one; otherwise keep its work apart from the earlier conversation.\n\n${BODY}\n`,
    );
  });

  it('writes the exact bullet for liveContext with 1, 2, and 3 commands', () => {
    const one = renderSkillFallback(makeSkill({ liveContext: ['git status --short'] }), CANONICAL_PATH);
    expect(one.features).toEqual(['liveContext']);
    expect(parseFrontmatter(one.content).body).toBe(
      `## Host notes\n\n- Before proceeding, collect the output of \`git status --short\` in order using permitted tools, or ask the user to supply it. Stop if required output is unavailable.\n\n${BODY}\n`,
    );

    const two = renderSkillFallback(
      makeSkill({ liveContext: ['git status --short', 'git log -1 --oneline'] }),
      CANONICAL_PATH,
    );
    expect(parseFrontmatter(two.content).body).toBe(
      `## Host notes\n\n- Before proceeding, collect the output of \`git status --short\` and \`git log -1 --oneline\` in order using permitted tools, or ask the user to supply it. Stop if required output is unavailable.\n\n${BODY}\n`,
    );

    const three = renderSkillFallback(
      makeSkill({ liveContext: ['git status --short', 'git log -1 --oneline', 'git branch --show-current'] }),
      CANONICAL_PATH,
    );
    expect(parseFrontmatter(three.content).body).toBe(
      `## Host notes\n\n- Before proceeding, collect the output of \`git status --short\`, \`git log -1 --oneline\` and \`git branch --show-current\` in order using permitted tools, or ask the user to supply it. Stop if required output is unavailable.\n\n${BODY}\n`,
    );
  });

  it('orders all six bullets deterministically directly after --- and strips the seven keys', () => {
    const result = renderSkillFallback(makeSkill(ALL_KEYS), CANONICAL_PATH);
    expect(result.features).toEqual([
      'invocation',
      'activation.paths',
      'tools.allow',
      'arguments',
      'argumentHint',
      'run',
      'liveContext',
    ]);
    const parsed = parseFrontmatter(result.content);
    expect(parsed.data).toEqual({ name: NAME, description: DESCRIPTION });
    expect(parsed.body).toBe(
      [
        '## Host notes',
        '',
        '- This Skill is background knowledge for the agent; the user does not start it directly.',
        '- Use this Skill only when working with files that match `infra/**`, `app/*.ts`.',
        "- Run the bundled script `scripts/release.mjs`, `scripts/verify.mjs` only with the user's ordinary approval; this Host gives no pre-approval.",
        '- This Skill takes, in order: `environment`, `release_id`. Ask the user for any that were not given before starting. Expected form: `<environment> <release_id>`.',
        '- Run this Skill in a fresh context (a new task or subagent) where the Host offers one; otherwise keep its work apart from the earlier conversation.',
        '- Before proceeding, collect the output of `git status --short` and `git log -1 --oneline` in order using permitted tools, or ask the user to supply it. Stop if required output is unavailable.',
        '',
        BODY,
        '',
      ].join('\n'),
    );
  });

  it('strips only the seven host-neutral keys and keeps other keys including disable-slash-command in original order', () => {
    const raw = [
      '---',
      'name: release-check',
      'license: MIT',
      'invocation: model-only',
      `description: ${JSON.stringify(DESCRIPTION)}`,
      'disable-slash-command: true',
      'run: isolated',
      'metadata:',
      '  author: Example',
      '---',
      '',
      BODY,
      '',
    ].join('\n');

    const result = renderSkillFallback(raw, CANONICAL_PATH);
    const parsed = parseFrontmatter(result.content);
    expect(parsed.keys).toEqual(['name', 'license', 'description', 'disable-slash-command', 'metadata']);
    expect(parsed.data['disable-slash-command']).toBe(true);
    expect(parsed.data.license).toBe('MIT');
    expect(parsed.data.metadata).toEqual({ author: 'Example' });
  });

  it('returns content unchanged and empty features when none of the seven keys are used', () => {
    const legacy = `---\r\nname: legacy-skill\r\ndescription:   Keep formatting untouched.\r\ndisable-slash-command: true\r\n---\r\n\r\nLegacy body.\r\n`;
    expect(renderSkillFallback(legacy, 'skills/legacy-skill/SKILL.md')).toEqual({
      content: legacy,
      features: [],
    });

    const plain = '# No frontmatter\n\nJust markdown.\n';
    expect(renderSkillFallback(plain, 'skills/plain/SKILL.md')).toEqual({
      content: plain,
      features: [],
    });
  });

  it('throws validation errors from validateSkillKeys', () => {
    expect(() => renderSkillFallback(makeSkill({ invocation: 'both' }), CANONICAL_PATH)).toThrow(/invocation/);
    expect(() => renderSkillFallback(makeSkill({ activation: { paths: ['../escape'] } }), CANONICAL_PATH)).toThrow(
      /activation\.paths/,
    );
    expect(() => renderSkillFallback(makeSkill({ argumentHint: '<env>' }), CANONICAL_PATH)).toThrow(
      /argumentHint.*arguments/,
    );
    expect(() =>
      renderSkillFallback(makeSkill({ invocation: 'user-only', 'disable-slash-command': true }), CANONICAL_PATH),
    ).toThrow(/disable-slash-command/);
    expect(() =>
      renderSkillFallback(makeSkill({ invocation: 'both', run: 'inline' }), CANONICAL_PATH),
    ).toThrow(/invocation[\s\S]*run/);
  });
});

describe('companionPathRule', () => {
  it('renders the Cline companion rule with paths frontmatter, managed marker, and pointer body', () => {
    const rule = companionPathRule(NAME, ['infra/**', 'app/*.ts'], 'cline');
    expect(rule.relPath).toBe(`.cline/rules/skill-${NAME}-activation.md`);
    expect(rule.content).toBe(
      [
        '---',
        'paths:',
        '  - infra/**',
        '  - app/*.ts',
        '---',
        `<!-- managed-by: agents-universe | profile: cline | canonical: ${CANONICAL_PATH} | do not edit -->`,
        '',
        `When working with these files, use the \`${NAME}\` Skill (\`.agents/skills/${NAME}/SKILL.md\`).`,
        '',
      ].join('\n'),
    );
    expect(HostProjector.hasManagedMarker(rule.content)).toBe(true);
  });

  it('renders the Antigravity companion rule with trigger: glob, quoted comma-separated globs, and managed marker', () => {
    const rule = companionPathRule(NAME, ['infra/**', 'app/*.ts'], 'antigravity');
    expect(rule.relPath).toBe(`rules/skill-${NAME}-activation.md`);
    expect(rule.content).toBe(
      [
        '---',
        'trigger: glob',
        'globs: "infra/**,app/*.ts"',
        '---',
        `<!-- managed-by: agents-universe | profile: antigravity | companion: ${CANONICAL_PATH} | do not edit -->`,
        '',
        `When working with these files, use the \`${NAME}\` Skill (\`.agents/skills/${NAME}/SKILL.md\`).`,
        '',
      ].join('\n'),
    );
    expect(HostProjector.hasManagedMarker(rule.content)).toBe(true);
  });
});

describe('ClineProjector Skill fallback and companion rules', () => {
  let tempDir: string | undefined;

  afterEach(() => {
    if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
    tempDir = undefined;
  });

  it('renderSkillMd places the managed marker after frontmatter, strips neutral keys, and includes Host notes', () => {
    const raw = makeSkill({ 'disable-slash-command': true, invocation: 'model-only', run: 'isolated' });
    const rendered = ClineProjector.renderSkillMd(raw, CANONICAL_PATH);
    const marker = `<!-- managed-by: agents-universe | profile: cline | canonical: ${CANONICAL_PATH} | do not edit -->`;

    const parsed = parseFrontmatter(rendered);
    expect(parsed.keys).toEqual(['name', 'description', 'disable-slash-command']);
    expect(parsed.data['disable-slash-command']).toBe(true);
    expect(parsed.body).toBe(
      [
        marker,
        '',
        '## Host notes',
        '',
        '- This Skill is background knowledge for the agent; the user does not start it directly.',
        '- Run this Skill in a fresh context (a new task or subagent) where the Host offers one; otherwise keep its work apart from the earlier conversation.',
        '',
        BODY,
        '',
      ].join('\n'),
    );
    expect(HostProjector.hasManagedMarker(rendered)).toBe(true);
  });

  it('renderSkillMd preserves exact legacy output for a Skill without host-neutral keys', () => {
    const legacy = makeSkill({ 'disable-slash-command': true });
    const rendered = ClineProjector.renderSkillMd(legacy, CANONICAL_PATH);
    const marker = `<!-- managed-by: agents-universe | profile: cline | canonical: ${CANONICAL_PATH} | do not edit -->`;
    const expectedFm = yaml.stringify({ name: NAME, description: DESCRIPTION, 'disable-slash-command': true }).trim();
    expect(rendered).toBe(`---\n${expectedFm}\n---\n${marker}\n\n${BODY}\n`);
  });

  it('planCompoundProjection emits the Cline companion rule only for Skills with activation.paths', async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cline-skill-companion-'));
    const registryDir = path.join(tempDir, 'registry');
    fs.mkdirSync(path.join(registryDir, 'skills', NAME), { recursive: true });
    fs.mkdirSync(path.join(registryDir, 'skills', 'plain-skill'), { recursive: true });
    fs.writeFileSync(
      path.join(registryDir, 'skills', NAME, 'SKILL.md'),
      makeSkill({ activation: { paths: ['infra/**', 'app/*.ts'] } }),
    );
    fs.writeFileSync(
      path.join(registryDir, 'skills', 'plain-skill', 'SKILL.md'),
      makeSkill({ name: 'plain-skill', run: 'isolated' }),
    );

    const bundle: BundleDefinition = {
      name: 'test-bundle',
      description: 'Test bundle',
      orchestrator: 'orchestrator-test.md',
      agents: [],
      skills: [NAME, 'plain-skill'],
    };
    const artifacts = await ClineProjector.planCompoundProjection(
      bundle,
      'project',
      {
        targetBundle: 'test-bundle',
        agents: [],
        skills: [NAME, 'plain-skill'],
        workflows: [],
        rules: [],
      },
      registryDir,
    );

    const companion = artifacts.find((a) => a.relPath === `.cline/rules/skill-${NAME}-activation.md`);
    expect(companion).toBeDefined();
    expect(companion!.kind).toBe('rule');
    expect(companion!.canonical).toBe(CANONICAL_PATH);
    expect(companion!.managedMarker).toBe(true);
    expect(companion!.content).toBe(companionPathRule(NAME, ['infra/**', 'app/*.ts'], 'cline').content);

    expect(artifacts.find((a) => a.relPath === '.cline/rules/skill-plain-skill-activation.md')).toBeUndefined();
  });
});

describe('InstallEngine store skill fallback and Antigravity companion rule', () => {
  let tempRoot: string | undefined;

  afterEach(() => {
    if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
    tempRoot = undefined;
  });

  it('copies and renders Skills with host-neutral keys, writes companion rules for both Hosts, and leaves plain Skills untouched', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-cline-agy-'));
    const registryDir = path.join(tempRoot, 'registry');
    const workspace = path.join(tempRoot, 'workspace');
    const agentsDir = path.join(workspace, '.agents');

    fs.mkdirSync(path.join(registryDir, 'agents'), { recursive: true });
    fs.mkdirSync(path.join(registryDir, 'rules'), { recursive: true });
    fs.mkdirSync(path.join(registryDir, 'hosts', 'antigravity', 'mcp'), { recursive: true });
    fs.writeFileSync(path.join(registryDir, 'hosts', 'antigravity', 'mcp', 'servers.json'), JSON.stringify({ servers: {} }));
    fs.mkdirSync(path.join(registryDir, 'skills', NAME, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(registryDir, 'skills', 'plain-skill'), { recursive: true });
    fs.mkdirSync(workspace, { recursive: true });

    fs.writeFileSync(
      path.join(registryDir, 'bundles.json'),
      JSON.stringify(
        {
          version: 1,
          bundles: {
            'test-bundle': {
              name: 'test-bundle',
              description: 'Test bundle for host-neutral Skill keys',
              orchestrator: 'orchestrator-test.md',
              agents: [],
              skills: [NAME, 'plain-skill'],
            },
          },
        },
        null,
        2,
      ),
    );
    fs.writeFileSync(
      path.join(registryDir, 'agents', 'orchestrator-test.md'),
      '---\nname: orchestrator-test\ndescription: Test coordinator\n---\n\nCoordinate.\n',
    );
    fs.writeFileSync(path.join(registryDir, 'rules', 'GEMINI.md'), '# Entrypoint rule\n');

    const neutralSkillRaw = makeSkill(ALL_KEYS, 'Run `node ${CLAUDE_SKILL_DIR}/scripts/release.mjs`.\n');
    const plainSkillRaw = '---\nname: plain-skill\ndescription: Plain skill without neutral keys.\n---\n\nPlain body.\n';
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, 'SKILL.md'), neutralSkillRaw);
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, SCRIPT), 'process.exitCode = 0;\n');
    fs.writeFileSync(path.join(registryDir, 'skills', 'plain-skill', 'SKILL.md'), plainSkillRaw);

    const installer = new InstallEngine(new RegistryResolver(registryDir));
    await installer.install('test-bundle', {
      targetDir: agentsDir,
      method: 'symlink',
      fanout: ['cline'],
    });

    const installedSkillDir = path.join(agentsDir, 'skills', NAME);
    const installedSkillFile = path.join(installedSkillDir, 'SKILL.md');
    expect(fs.lstatSync(installedSkillDir).isSymbolicLink()).toBe(false);
    // Under method: 'symlink' a plain Skill's store folder stays a link (a junction on Windows reads as a symbolic link).
    expect(fs.lstatSync(path.join(agentsDir, 'skills', 'plain-skill')).isSymbolicLink()).toBe(true);

    const expectedFallback = renderSkillFallback(neutralSkillRaw, CANONICAL_PATH).content;
    const diskSkillContent = fs.readFileSync(installedSkillFile, 'utf8');
    expect(diskSkillContent).toBe(expectedFallback);
    expect(diskSkillContent).toContain('## Host notes');
    expect(parseFrontmatter(diskSkillContent).data).toEqual({ name: NAME, description: DESCRIPTION });

    const agyRuleRel = `rules/skill-${NAME}-activation.md`;
    const agyRuleFile = path.join(agentsDir, agyRuleRel);
    const expectedAgyRule = companionPathRule(NAME, ALL_KEYS.activation.paths, 'antigravity').content;
    expect(fs.readFileSync(agyRuleFile, 'utf8')).toBe(expectedAgyRule);

    const lockfile = JSON.parse(fs.readFileSync(path.join(agentsDir, 'agents-universe.json'), 'utf8')) as {
      files: Record<string, { hash: string; method?: string; owners?: string[] }>;
      projections?: Record<string, { host: string; kind?: string; canonical?: string; hash: string }>;
    };
    expect(lockfile.files[`skills/${NAME}/SKILL.md`].method).toBe('copy');
    expect(lockfile.files[`skills/${NAME}/SKILL.md`].hash).toBe(sha256Hex(Buffer.from(diskSkillContent, 'utf8')));
    expect(lockfile.files[agyRuleRel].method).toBe('copy');
    expect(lockfile.files[agyRuleRel].hash).toBe(sha256Hex(Buffer.from(expectedAgyRule, 'utf8')));
    expect(lockfile.files[agyRuleRel].owners).toEqual(['test-bundle']);

    // Plain skill keeps original bytes unchanged.
    expect(fs.readFileSync(path.join(agentsDir, 'skills', 'plain-skill', 'SKILL.md'), 'utf8')).toBe(plainSkillRaw);

    // Cline plugin skill and companion rule projections.
    const clineSkillFile = path.join(agentsDir, 'plugins', 'test-bundle', 'skills', NAME, 'SKILL.md');
    expect(fs.readFileSync(clineSkillFile, 'utf8')).toBe(ClineProjector.renderSkillMd(neutralSkillRaw, CANONICAL_PATH));

    const clineRuleRel = `.cline/rules/skill-${NAME}-activation.md`;
    const clineRuleFile = path.join(workspace, clineRuleRel);
    const expectedClineRule = companionPathRule(NAME, ALL_KEYS.activation.paths, 'cline').content;
    expect(fs.readFileSync(clineRuleFile, 'utf8')).toBe(expectedClineRule);
    expect(lockfile.projections?.[clineRuleRel]).toMatchObject({
      host: 'cline',
      kind: 'rule',
      canonical: CANONICAL_PATH,
      hash: sha256Hex(Buffer.from(expectedClineRule, 'utf8')),
    });

    // Re-install without --force succeeds because recorded hash matches rendered bytes on disk.
    await expect(
      installer.install('test-bundle', {
        targetDir: agentsDir,
        method: 'symlink',
        fanout: ['cline'],
      }),
    ).resolves.toBeDefined();

    // The re-install leaves the recorded SKILL.md hash unchanged, equal to the hash of the bytes on disk.
    const lockfileAfter = JSON.parse(fs.readFileSync(path.join(agentsDir, 'agents-universe.json'), 'utf8')) as {
      files: Record<string, { hash: string }>;
    };
    const recordedHash = lockfileAfter.files[`skills/${NAME}/SKILL.md`].hash;
    expect(recordedHash).toBe(lockfile.files[`skills/${NAME}/SKILL.md`].hash);
    expect(recordedHash).toBe(sha256Hex(fs.readFileSync(installedSkillFile)));
    expect(fs.lstatSync(installedSkillDir).isSymbolicLink()).toBe(false);
    expect(fs.lstatSync(path.join(agentsDir, 'skills', 'plain-skill')).isSymbolicLink()).toBe(true);
  });
});

describe('Antigravity companion rule lifecycle in the store', () => {
  let tempRoot: string | undefined;

  afterEach(() => {
    if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
    tempRoot = undefined;
  });

  function buildRegistry(root: string, skillRaw: string): string {
    const registryDir = path.join(root, 'registry');
    fs.mkdirSync(path.join(registryDir, 'agents'), { recursive: true });
    fs.mkdirSync(path.join(registryDir, 'rules'), { recursive: true });
    fs.mkdirSync(path.join(registryDir, 'hosts', 'antigravity', 'mcp'), { recursive: true });
    fs.writeFileSync(path.join(registryDir, 'hosts', 'antigravity', 'mcp', 'servers.json'), JSON.stringify({ servers: {} }));
    fs.mkdirSync(path.join(registryDir, 'skills', NAME, 'scripts'), { recursive: true });
    fs.writeFileSync(
      path.join(registryDir, 'bundles.json'),
      JSON.stringify({
        version: 1,
        bundles: {
          'test-bundle': {
            name: 'test-bundle',
            description: 'Test bundle for host-neutral Skill keys',
            orchestrator: 'orchestrator-test.md',
            agents: [],
            skills: [NAME],
          },
        },
      }),
    );
    fs.writeFileSync(
      path.join(registryDir, 'agents', 'orchestrator-test.md'),
      '---\nname: orchestrator-test\ndescription: Test coordinator\n---\n\nCoordinate.\n',
    );
    fs.writeFileSync(path.join(registryDir, 'rules', 'GEMINI.md'), '# Entrypoint rule\n');
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, 'SKILL.md'), skillRaw);
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, SCRIPT), 'process.exitCode = 0;\n');
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, 'scripts', 'verify.mjs'), 'process.exitCode = 0;\n');
    return registryDir;
  }

  const RULE_REL = `rules/skill-${NAME}-activation.md`;
  const readLock = (stateDir: string) =>
    JSON.parse(fs.readFileSync(path.join(stateDir, 'agents-universe.json'), 'utf8')) as {
      files: Record<string, { hash: string }>;
    };

  it('removes the companion rule and its record when a re-install finds the activation key gone', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-stale-rule-'));
    const registryDir = buildRegistry(tempRoot, makeSkill(ALL_KEYS));
    const agentsDir = path.join(tempRoot, 'workspace', '.agents');
    fs.mkdirSync(path.dirname(agentsDir), { recursive: true });
    const installer = new InstallEngine(new RegistryResolver(registryDir));
    const options = { targetDir: agentsDir, method: 'copy' as const, fanout: ['cline' as const] };

    await installer.install('test-bundle', options);
    expect(fs.existsSync(path.join(agentsDir, RULE_REL))).toBe(true);
    expect(readLock(agentsDir).files[RULE_REL]).toBeDefined();

    // Drop only the activation key: the Skill still renders a fallback (other keys stay) but has no paths.
    const { activation: _activation, ...withoutActivation } = ALL_KEYS;
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, 'SKILL.md'), makeSkill(withoutActivation));
    await installer.install('test-bundle', options);
    expect(fs.existsSync(path.join(agentsDir, RULE_REL))).toBe(false);
    expect(readLock(agentsDir).files[RULE_REL]).toBeUndefined();
    expect(fs.existsSync(path.join(agentsDir, 'skills', NAME, 'SKILL.md'))).toBe(true);
  });

  it('removes the companion rule when the Skill becomes plain, too', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-stale-rule-plain-'));
    const registryDir = buildRegistry(tempRoot, makeSkill(ALL_KEYS));
    const agentsDir = path.join(tempRoot, 'workspace', '.agents');
    fs.mkdirSync(path.dirname(agentsDir), { recursive: true });
    const installer = new InstallEngine(new RegistryResolver(registryDir));
    const options = { targetDir: agentsDir, method: 'copy' as const, fanout: ['cline' as const] };

    await installer.install('test-bundle', options);
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, 'SKILL.md'), makeSkill({}));
    await installer.install('test-bundle', options);
    expect(fs.existsSync(path.join(agentsDir, RULE_REL))).toBe(false);
    expect(readLock(agentsDir).files[RULE_REL]).toBeUndefined();
  });

  it('refuses to remove a hand-edited stale companion rule without --force, and removes it with --force', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-stale-rule-edited-'));
    const registryDir = buildRegistry(tempRoot, makeSkill(ALL_KEYS));
    const agentsDir = path.join(tempRoot, 'workspace', '.agents');
    fs.mkdirSync(path.dirname(agentsDir), { recursive: true });
    const installer = new InstallEngine(new RegistryResolver(registryDir));
    const options = { targetDir: agentsDir, method: 'copy' as const, fanout: ['cline' as const] };

    await installer.install('test-bundle', options);
    const rule = path.join(agentsDir, RULE_REL);
    fs.appendFileSync(rule, '\nMy own note.\n');
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, 'SKILL.md'), makeSkill({}));

    await expect(installer.install('test-bundle', options)).rejects.toThrow(
      `File ${RULE_REL} has user modifications. Use --force to overwrite.`,
    );
    expect(fs.existsSync(rule)).toBe(true);

    await installer.install('test-bundle', { ...options, force: true });
    expect(fs.existsSync(rule)).toBe(false);
    expect(readLock(agentsDir).files[RULE_REL]).toBeUndefined();
  });

  it('writes no Antigravity companion rule and renders nothing into a Claude sidecar store', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-sidecar-'));
    const registrySkill = makeSkill(ALL_KEYS);
    const registryDir = buildRegistry(tempRoot, registrySkill);
    const sidecar = path.join(tempRoot, 'workspace', '.claude', '.agents-universe');
    fs.mkdirSync(path.dirname(sidecar), { recursive: true });
    const installer = new InstallEngine(new RegistryResolver(registryDir));

    await installer.install('test-bundle', { targetDir: sidecar, method: 'copy', fanout: ['claude'] });
    const sidecarSkill = path.join(sidecar, 'skills', NAME, 'SKILL.md');
    expect(fs.existsSync(sidecarSkill)).toBe(true);
    expect(fs.readFileSync(sidecarSkill, 'utf8')).toBe(registrySkill);
    expect(readLock(sidecar).files[`skills/${NAME}/SKILL.md`].hash).toBe(sha256Hex(Buffer.from(registrySkill, 'utf8')));
    expect(fs.existsSync(path.join(sidecar, RULE_REL))).toBe(false);
    expect(readLock(sidecar).files[RULE_REL]).toBeUndefined();
  });

  it('refuses to overwrite an unrecorded user file at the companion path without --force, and replaces it with --force', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-user-file-'));
    const registryDir = buildRegistry(tempRoot, makeSkill(ALL_KEYS));
    const agentsDir = path.join(tempRoot, 'workspace', '.agents');
    const rulePath = path.join(agentsDir, RULE_REL);
    fs.mkdirSync(path.dirname(rulePath), { recursive: true });
    const userContent = '# User custom rule\n';
    fs.writeFileSync(rulePath, userContent);

    const installer = new InstallEngine(new RegistryResolver(registryDir));
    const options = { targetDir: agentsDir, method: 'copy' as const, fanout: ['cline' as const] };

    await expect(installer.install('test-bundle', options)).rejects.toThrow(
      `File ${RULE_REL} exists and is not a companion rule managed by agents-universe. Use --force to overwrite.`,
    );
    expect(fs.readFileSync(rulePath, 'utf8')).toBe(userContent);
    expect(fs.existsSync(path.join(agentsDir, 'skills', NAME, 'SKILL.md'))).toBe(false);

    await installer.install('test-bundle', { ...options, force: true });
    const expected = companionPathRule(NAME, ALL_KEYS.activation.paths, 'antigravity').content;
    expect(fs.readFileSync(rulePath, 'utf8')).toBe(expected);
    expect(readLock(agentsDir).files[RULE_REL].hash).toBe(sha256Hex(Buffer.from(expected, 'utf8')));
  });

  it.skipIf(!CAN_CREATE_FILE_SYMLINK)('refuses a symlink at the companion path without --force, and unlinks and replaces it with --force', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-symlink-rule-'));
    const registryDir = buildRegistry(tempRoot, makeSkill(ALL_KEYS));
    const agentsDir = path.join(tempRoot, 'workspace', '.agents');
    const rulePath = path.join(agentsDir, RULE_REL);
    const externalFile = path.join(tempRoot, 'external.md');
    fs.mkdirSync(path.dirname(rulePath), { recursive: true });
    fs.writeFileSync(externalFile, '# External target\n');
    fs.symlinkSync(externalFile, rulePath, 'file');

    const installer = new InstallEngine(new RegistryResolver(registryDir));
    const options = { targetDir: agentsDir, method: 'copy' as const, fanout: ['cline' as const] };

    await expect(installer.install('test-bundle', options)).rejects.toThrow(
      `File ${RULE_REL} exists and is not a companion rule managed by agents-universe. Use --force to overwrite.`,
    );
    expect(fs.lstatSync(rulePath).isSymbolicLink()).toBe(true);
    expect(fs.readFileSync(externalFile, 'utf8')).toBe('# External target\n');

    await installer.install('test-bundle', { ...options, force: true });
    expect(fs.lstatSync(rulePath).isSymbolicLink()).toBe(false);
    expect(fs.readFileSync(rulePath, 'utf8')).toBe(
      companionPathRule(NAME, ALL_KEYS.activation.paths, 'antigravity').content,
    );
    expect(fs.readFileSync(externalFile, 'utf8')).toBe('# External target\n');
  });

  it('refuses a directory at the companion path even with --force and leaves it intact', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-dir-rule-'));
    const registryDir = buildRegistry(tempRoot, makeSkill(ALL_KEYS));
    const agentsDir = path.join(tempRoot, 'workspace', '.agents');
    const ruleDir = path.join(agentsDir, RULE_REL);
    const keepFile = path.join(ruleDir, 'keep.txt');
    fs.mkdirSync(ruleDir, { recursive: true });
    fs.writeFileSync(keepFile, 'keep');

    const installer = new InstallEngine(new RegistryResolver(registryDir));
    const options = { targetDir: agentsDir, method: 'copy' as const, fanout: ['cline' as const] };

    await expect(installer.install('test-bundle', options)).rejects.toThrow(
      `File ${RULE_REL} exists and is not a companion rule managed by agents-universe. Use --force to overwrite.`,
    );
    expect(fs.lstatSync(ruleDir).isDirectory()).toBe(true);
    expect(fs.readFileSync(keepFile, 'utf8')).toBe('keep');

    await expect(installer.install('test-bundle', { ...options, force: true })).rejects.toThrow();
    expect(fs.lstatSync(ruleDir).isDirectory()).toBe(true);
    expect(fs.readFileSync(keepFile, 'utf8')).toBe('keep');
  });

  it('leaves an unmarked recorded rule file and its record untouched during stale cleanup, dropping the record only when the file is gone', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-unmarked-record-'));
    const registryDir = buildRegistry(tempRoot, makeSkill({}));
    const agentsDir = path.join(tempRoot, 'workspace', '.agents');
    fs.mkdirSync(path.dirname(agentsDir), { recursive: true });
    const installer = new InstallEngine(new RegistryResolver(registryDir));
    const options = { targetDir: agentsDir, method: 'copy' as const, fanout: ['cline' as const] };

    await installer.install('test-bundle', options);

    const rulePath = path.join(agentsDir, RULE_REL);
    const ordinaryRule = '---\ntrigger: always_on\n---\n\nOrdinary rule.\n';
    fs.mkdirSync(path.dirname(rulePath), { recursive: true });
    fs.writeFileSync(rulePath, ordinaryRule);
    const lockPath = path.join(agentsDir, 'agents-universe.json');
    const lockData = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as {
      files: Record<string, { hash: string; method: string; owners: string[]; installedAt: string }>;
    };
    lockData.files[RULE_REL] = {
      hash: sha256Hex(Buffer.from(ordinaryRule, 'utf8')),
      method: 'copy',
      owners: ['other-bundle'],
      installedAt: new Date().toISOString(),
    };
    fs.writeFileSync(lockPath, JSON.stringify(lockData, null, 2));

    await installer.install('test-bundle', options);
    expect(fs.existsSync(rulePath)).toBe(true);
    expect(fs.readFileSync(rulePath, 'utf8')).toBe(ordinaryRule);
    expect(readLock(agentsDir).files[RULE_REL]).toBeDefined();

    await installer.install('test-bundle', { ...options, force: true });
    expect(fs.existsSync(rulePath)).toBe(true);
    expect(fs.readFileSync(rulePath, 'utf8')).toBe(ordinaryRule);
    expect(readLock(agentsDir).files[RULE_REL]).toBeDefined();

    fs.unlinkSync(rulePath);
    await installer.install('test-bundle', options);
    expect(readLock(agentsDir).files[RULE_REL]).toBeUndefined();
  });

  it('leaves the Skill SKILL.md bytes and lockfile hash unchanged when a re-install is refused on companion conflict', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-order-'));
    const registryDir = buildRegistry(tempRoot, makeSkill(ALL_KEYS, 'Original body.'));
    const agentsDir = path.join(tempRoot, 'workspace', '.agents');
    fs.mkdirSync(path.dirname(agentsDir), { recursive: true });
    const installer = new InstallEngine(new RegistryResolver(registryDir));
    const options = { targetDir: agentsDir, method: 'copy' as const, fanout: ['cline' as const] };

    await installer.install('test-bundle', options);
    const installedSkill = path.join(agentsDir, 'skills', NAME, 'SKILL.md');
    const skillBefore = fs.readFileSync(installedSkill, 'utf8');
    const hashBefore = readLock(agentsDir).files[`skills/${NAME}/SKILL.md`].hash;

    fs.appendFileSync(path.join(agentsDir, RULE_REL), '\nUser edit.\n');

    // Case 1: activation removed (stale cleanup conflict).
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, 'SKILL.md'), makeSkill({}, 'Updated body.'));
    await expect(installer.install('test-bundle', options)).rejects.toThrow(
      `File ${RULE_REL} has user modifications. Use --force to overwrite.`,
    );
    expect(fs.readFileSync(installedSkill, 'utf8')).toBe(skillBefore);
    expect(readLock(agentsDir).files[`skills/${NAME}/SKILL.md`].hash).toBe(hashBefore);

    // Case 2: activation kept with updated Skill body (write conflict).
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, 'SKILL.md'), makeSkill(ALL_KEYS, 'Updated body 2.'));
    await expect(installer.install('test-bundle', options)).rejects.toThrow(
      `File ${RULE_REL} has user modifications. Use --force to overwrite.`,
    );
    expect(fs.readFileSync(installedSkill, 'utf8')).toBe(skillBefore);
    expect(readLock(agentsDir).files[`skills/${NAME}/SKILL.md`].hash).toBe(hashBefore);
  });

  it.skipIf(!CAN_CREATE_FILE_SYMLINK)('unlinks a symlinked SKILL.md inside the copied skill folder before writing rendered fallback', async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-unlink-skillmd-'));
    const originalSkill = makeSkill(ALL_KEYS);
    const registryDir = buildRegistry(tempRoot, originalSkill);
    const externalSkill = path.join(tempRoot, 'external-skill.md');
    fs.writeFileSync(externalSkill, originalSkill);
    const registrySkillFile = path.join(registryDir, 'skills', NAME, 'SKILL.md');
    fs.unlinkSync(registrySkillFile);
    fs.symlinkSync(externalSkill, registrySkillFile, 'file');

    const agentsDir = path.join(tempRoot, 'workspace', '.agents');
    fs.mkdirSync(path.dirname(agentsDir), { recursive: true });
    const installer = new InstallEngine(new RegistryResolver(registryDir));

    await installer.install('test-bundle', { targetDir: agentsDir, method: 'copy', fanout: ['cline'] });
    const installedSkill = path.join(agentsDir, 'skills', NAME, 'SKILL.md');
    expect(fs.lstatSync(installedSkill).isSymbolicLink()).toBe(false);
    expect(fs.readFileSync(installedSkill, 'utf8')).toBe(
      renderSkillFallback(originalSkill, CANONICAL_PATH).content,
    );
    expect(fs.readFileSync(externalSkill, 'utf8')).toBe(originalSkill);
  });
});

describe('Catalog pass-through for existing registry Skills', () => {
  it('passes every existing registry Skill without host-neutral keys through renderSkillFallback unchanged', () => {
    const skillsRoot = path.resolve('registry/skills');
    const dirs = fs.readdirSync(skillsRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory());
    let checked = 0;

    for (const dir of dirs) {
      const skillFile = path.join(skillsRoot, dir.name, 'SKILL.md');
      if (!fs.existsSync(skillFile)) continue;
      const raw = fs.readFileSync(skillFile, 'utf8');
      const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      const meta = fmMatch ? ((yaml.parse(fmMatch[1]!) as Record<string, unknown>) ?? {}) : {};
      if (usesHostNeutralKeys(meta)) continue;

      const result = renderSkillFallback(raw, `skills/${dir.name}/SKILL.md`);
      expect(result.features, dir.name).toEqual([]);
      expect(result.content, dir.name).toBe(raw);
      checked += 1;
    }

    expect(checked).toBeGreaterThan(0);
  });
});

describe('Translation ledger entries for ADR 0087 (Cline and Antigravity)', () => {
  const expectedDispositions: ReadonlyArray<readonly [string, string]> = [
    ['invocation', 'degraded'],
    ['activation.paths', 'approximated'],
    ['tools.allow', 'degraded'],
    ['arguments', 'degraded'],
    ['argumentHint', 'degraded'],
    ['run', 'degraded'],
    ['liveContext', 'degraded'],
    ['disable-slash-command', 'degraded'],
  ];

  it('declares all eight ADR 0087 Skill features for both antigravity and cline', () => {
    const ledger = JSON.parse(fs.readFileSync('registry/translation-ledger.json', 'utf8')) as {
      entries: TranslationLedgerEntry[];
    };

    for (const host of ['antigravity', 'cline'] as const) {
      for (const [feature, disposition] of expectedDispositions) {
        const entry = ledger.entries.find((row) => row.host === host && row.feature === feature);
        expect(entry, `${host}:${feature}`).toBeDefined();
        expect(entry!.disposition, `${host}:${feature}`).toBe(disposition);
        expect(entry!.rationale, `${host}:${feature}`).toContain('(ADR 0087)');
        if (feature === 'activation.paths') {
          expect(entry!.rationale).toContain(host === 'cline' ? '`paths:`' : '`trigger: glob`');
        }
      }
    }
  });
});

/**
 * The two files the installer renders into the store for a Skill that uses the host-neutral keys (ADR 0087 decision 6): the rendered
 * `.agents/skills/<name>/SKILL.md` and the Antigravity companion rule `rules/skill-<name>-activation.md`. Each is guarded the way ADR 0079
 * guards the rendered store copy of an agent (tests/host-sections.test.ts, "a rendered store copy is guarded like any copy"): the lockfile
 * hash is the rendered bytes, an edit is refused on re-install, `agents update` and uninstall without --force, and an unedited copy follows
 * its source. tests/host-sections.test.ts names this block in its count of the installer's write helpers.
 */
describe('the rendered store files of a key-using Skill are guarded like the rendered agent copy (ADR 0079)', () => {
  let root: string | undefined;
  afterEach(() => {
    if (root) fs.rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  const KEYED = { invocation: 'user-only', activation: { paths: ['infra/**'] }, tools: { allow: [{ script: SCRIPT }] } };
  const RULE_REL = `rules/skill-${NAME}-activation.md`;
  const SKILL_REL = `skills/${NAME}/SKILL.md`;

  function setup(skillRaw: string) {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-keys-guard-'));
    const registryDir = path.join(root, 'registry');
    for (const dir of ['agents', 'rules', path.join('hosts', 'antigravity', 'mcp'), path.join('skills', NAME, 'scripts')]) fs.mkdirSync(path.join(registryDir, dir), { recursive: true });
    fs.writeFileSync(path.join(registryDir, 'hosts', 'antigravity', 'mcp', 'servers.json'), JSON.stringify({ servers: {} }));
    fs.writeFileSync(path.join(registryDir, 'bundles.json'), JSON.stringify({ version: 1, bundles: { 'test-bundle': { name: 'test-bundle', description: 'Guard test bundle', orchestrator: 'orchestrator-test.md', agents: [], skills: [NAME] } } }));
    fs.writeFileSync(path.join(registryDir, 'agents', 'orchestrator-test.md'), '---\nname: orchestrator-test\ndescription: Test coordinator\n---\n\nCoordinate.\n');
    fs.writeFileSync(path.join(registryDir, 'rules', 'GEMINI.md'), '# Entrypoint rule\n');
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, 'SKILL.md'), skillRaw);
    fs.writeFileSync(path.join(registryDir, 'skills', NAME, SCRIPT), 'process.exitCode = 0;\n');
    const agentsDir = path.join(root, 'workspace', '.agents');
    fs.mkdirSync(path.dirname(agentsDir), { recursive: true });
    const resolver = new RegistryResolver(registryDir);
    const options = { targetDir: agentsDir, method: 'symlink' as const };
    return {
      registryDir,
      agentsDir,
      skillFile: path.join(agentsDir, SKILL_REL),
      ruleFile: path.join(agentsDir, RULE_REL),
      setSource: (raw: string) => fs.writeFileSync(path.join(registryDir, 'skills', NAME, 'SKILL.md'), raw),
      install: (extra: Record<string, unknown> = {}) => new InstallEngine(resolver).install('test-bundle', { ...options, ...extra }),
      update: (extra: Record<string, unknown> = {}) => new UpdateEngine(resolver).update('test-bundle', { targetDir: agentsDir, ...extra }),
      uninstall: (extra: Record<string, unknown> = {}) => new UninstallEngine(resolver).uninstall('test-bundle', { targetDir: agentsDir, ...extra }),
      lock: () => JSON.parse(fs.readFileSync(path.join(agentsDir, 'agents-universe.json'), 'utf8')) as { files: Record<string, { hash: string; method: string }> },
    };
  }

  it('records the hash of the rendered SKILL.md and of the rule (not of the source), as a copy, in a real folder under the default symlink method', async () => {
    const f = setup(makeSkill(KEYED));
    await f.install();
    const rendered = renderSkillFallback(makeSkill(KEYED), CANONICAL_PATH).content;
    expect(fs.lstatSync(path.dirname(f.skillFile)).isSymbolicLink()).toBe(false);
    expect(fs.readFileSync(f.skillFile, 'utf8')).toBe(rendered);
    expect(f.lock().files[SKILL_REL]).toMatchObject({ hash: sha256Hex(rendered), method: 'copy' });
    expect(f.lock().files[SKILL_REL]!.hash).not.toBe(sha256Hex(makeSkill(KEYED)));
    expect(f.lock().files[RULE_REL]).toMatchObject({ hash: sha256Hex(fs.readFileSync(f.ruleFile)), method: 'copy' });
  });

  for (const which of ['SKILL.md', 'rule'] as const) {
    const rel = which === 'SKILL.md' ? SKILL_REL : RULE_REL;

    it(`refuses a re-install over an edited rendered ${which} without --force, leaves it byte for byte, and lets --force rewrite it`, async () => {
      const f = setup(makeSkill(KEYED));
      await f.install();
      const file = path.join(f.agentsDir, rel);
      fs.appendFileSync(file, '\nMy own note.\n');
      const before = fs.readFileSync(file);
      await expect(f.install()).rejects.toThrow(/user modifications/);
      expect(fs.readFileSync(file).equals(before)).toBe(true);
      await f.install({ force: true });
      expect(fs.readFileSync(file, 'utf8')).not.toContain('My own note.');
    });

    it(`has agents update skip an edited rendered ${which} without --force, naming it, and restore it with --force`, async () => {
      const f = setup(makeSkill(KEYED));
      await f.install();
      const file = path.join(f.agentsDir, rel);
      fs.appendFileSync(file, '\nMy own note.\n');
      const result = await f.update();
      expect(result.skipped.map(entry => entry.reason).join('\n')).toContain(`User modifications detected in ${rel}`);
      expect(fs.readFileSync(file, 'utf8')).toContain('My own note.');
      await f.update({ force: true });
      expect(fs.readFileSync(file, 'utf8')).not.toContain('My own note.');
    });

    it(`has uninstall refuse an edited rendered ${which} with the message the agent copy gets, and remove it with --force`, async () => {
      const f = setup(makeSkill(KEYED));
      await f.install();
      const file = path.join(f.agentsDir, rel);
      fs.appendFileSync(file, '\nMy own note.\n');
      await expect(f.uninstall()).rejects.toThrow(`File ${rel} has user modifications. Use --force to remove.`);
      expect(fs.existsSync(file)).toBe(true);
      await f.uninstall({ force: true });
      expect(fs.existsSync(file)).toBe(false);
    });
  }

  it('has agents update report nothing as modified when nothing changed, and re-render both files when the canonical Skill changed', async () => {
    const f = setup(makeSkill(KEYED));
    await f.install();
    expect((await f.update()).skipped).toEqual([]);
    const changed = { ...KEYED, activation: { paths: ['deploy/**'] } };
    const body = 'Check the release status, now with a second step.';
    f.setSource(makeSkill(changed, body));
    expect((await f.update()).skipped).toEqual([]);
    const rendered = renderSkillFallback(makeSkill(changed, body), CANONICAL_PATH).content;
    expect(fs.readFileSync(f.skillFile, 'utf8')).toBe(rendered);
    expect(f.lock().files[SKILL_REL]!.hash).toBe(sha256Hex(rendered));
    expect(fs.readFileSync(f.ruleFile, 'utf8')).toContain('deploy/**');
    expect(fs.readFileSync(f.ruleFile, 'utf8')).not.toContain('infra/**');
    expect((await f.update()).skipped).toEqual([]);
  });

  it('has the doctor raise nothing about the rendered SKILL.md or the rule of a clean install', async () => {
    const f = setup(makeSkill(KEYED));
    await f.install();
    const report = await DoctorEngine.runDoctor(f.agentsDir);
    const findings = [...report.issues, ...report.warnings].join('\n');
    expect(findings).not.toContain(SKILL_REL);
    expect(findings).not.toContain(RULE_REL);
    expect(findings).not.toMatch(/release-check/);
  });

  it('has uninstall remove both unedited files', async () => {
    const f = setup(makeSkill(KEYED));
    await f.install();
    await f.uninstall();
    expect(fs.existsSync(f.skillFile)).toBe(false);
    expect(fs.existsSync(f.ruleFile)).toBe(false);
  });

  it('switches a plain linked Skill to a rendered copy when it gains the keys without writing into the registry, and follows its source again through agents update when it loses them', async () => {
    const f = setup(makeSkill({}));
    await f.install();
    expect(fs.lstatSync(path.dirname(f.skillFile)).isSymbolicLink()).toBe(true);
    f.setSource(makeSkill(KEYED));
    await f.install();
    expect(fs.lstatSync(path.dirname(f.skillFile)).isSymbolicLink()).toBe(false);
    expect(fs.readFileSync(f.skillFile, 'utf8')).toBe(renderSkillFallback(makeSkill(KEYED), CANONICAL_PATH).content);
    expect(fs.existsSync(path.join(f.registryDir, 'skills', NAME, 'rules'))).toBe(false);
    expect(fs.readFileSync(path.join(f.registryDir, 'skills', NAME, 'SKILL.md'), 'utf8')).toBe(makeSkill(KEYED));
    f.setSource(makeSkill({}));
    expect((await f.update()).skipped).toEqual([]);
    expect(fs.readFileSync(f.skillFile, 'utf8')).toBe(makeSkill({}));
    expect(fs.existsSync(f.ruleFile)).toBe(false);
    expect(f.lock().files[RULE_REL]).toBeUndefined();
  });
});
