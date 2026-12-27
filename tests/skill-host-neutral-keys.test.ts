import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import yaml from 'yaml';
import { ClaudeProjector } from '../src/core/claude-projector.js';
import type { ClaudeRenderResult } from '../src/core/claude-projector.js';
import { checkSkillLayout, KNOWN_KEYS } from '../src/core/skill-layout.js';
import type { TranslationLedgerEntry } from '../src/core/types.js';

const NAME = 'release-check';
const CANONICAL_PATH = `skills/${NAME}/SKILL.md`;
const DESCRIPTION = 'Use when preparing a release. Trigger phrases: release check. Skip it for local experiments.';
const MARKER = `<!-- managed-by: agents-universe | profile: claude | canonical: ${CANONICAL_PATH} | do not edit -->`;
const SCRIPT = 'scripts/deploy/release.mjs';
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

function skill(meta: Record<string, unknown>, body = BODY): string {
  return `---\n${yaml.stringify({ name: NAME, description: DESCRIPTION, ...meta })}---\n\n${body}\n`;
}

function render(meta: Record<string, unknown>, body = BODY): ClaudeRenderResult {
  return ClaudeProjector.renderSkill(skill(meta, body), CANONICAL_PATH);
}

function yamlOf(content: string): Record<string, unknown> {
  const match = content.match(/^---\n([\s\S]*?)\n---\n/);
  expect(match, 'projection must start with YAML frontmatter').not.toBeNull();
  return yaml.parse(match![1]!) as Record<string, unknown>;
}

function frontmatter(meta: Record<string, unknown>): Record<string, unknown> {
  return yamlOf(render(meta).content);
}

describe('Claude host-neutral Skill keys', () => {
  it('projects invocation to the flag for each invocation mode', () => {
    expect(frontmatter({ invocation: 'user-only' })).toEqual({
      name: NAME, description: DESCRIPTION, 'disable-model-invocation': true,
    });
    expect(frontmatter({ invocation: 'model-only' })).toEqual({
      name: NAME, description: DESCRIPTION, 'user-invocable': false,
    });
  });

  it('projects activation.paths as an ordered list', () => {
    expect(frontmatter({ activation: ALL_KEYS.activation }).paths).toEqual(['infra/**', 'app/*.ts']);
  });

  it('projects tools.allow as one Bash node pre-approval per script', () => {
    expect(frontmatter({ tools: ALL_KEYS.tools })['allowed-tools']).toEqual([
      'Bash(node ${CLAUDE_SKILL_DIR}/scripts/deploy/release.mjs *)',
      'Bash(node ${CLAUDE_SKILL_DIR}/scripts/verify.mjs *)',
    ]);
  });

  it('projects ordered arguments and the optional argument hint', () => {
    const { arguments: args, argumentHint } = ALL_KEYS;
    expect(frontmatter({ arguments: args, argumentHint })).toEqual({
      name: NAME, description: DESCRIPTION, arguments: ['environment', 'release_id'],
      'argument-hint': '<environment> <release_id>',
    });
  });

  it('projects run: isolated to context: fork', () => {
    expect(frontmatter({ run: 'isolated' })).toEqual({ name: NAME, description: DESCRIPTION, context: 'fork' });
  });

  it('projects liveContext in the body only, after the marker and before the rewritten body', () => {
    const { content } = render({ name: 'release_check', liveContext: ALL_KEYS.liveContext }, 'Use the release_check skill.');
    expect(yamlOf(content)).toEqual({ name: NAME, description: DESCRIPTION });
    expect(content.slice(content.indexOf(MARKER))).toBe([
      MARKER, '', '## Live context', '', '!`git status --short`', '!`git log -1 --oneline`', '',
      'Use the release-check skill.', '',
    ].join('\n'));
    expect(content).not.toContain('|| true');
  });

  it('emits frontmatter in the prescribed order', () => {
    const projected = frontmatter({ license: 'MIT', ...ALL_KEYS, metadata: { author: 'Example' } });
    expect(Object.keys(projected)).toEqual([
      'name', 'description', 'user-invocable', 'metadata', 'license', 'paths',
      'allowed-tools', 'arguments', 'argument-hint', 'context',
    ]);
  });

  it('preserves the exact projection and metadata ledger of a legacy Skill', () => {
    const description = 'Check release readiness.';
    expect(render({ description, metadata: { author: 'Example', category: 'ops' }, license: 'MIT' })).toEqual({
      content: `---\nname: ${NAME}\ndescription: ${description}\nmetadata:\n  author: Example\nlicense: MIT\n---\n${MARKER}\n\n${BODY}\n`,
      ledger: [{
        feature: 'metadata:category', host: 'claude', disposition: 'mapped',
        rationale: 'Non-standard skill metadata; stripped because the projection carries only the Agent Skills contract.',
      }],
    });
  });

  it('preserves the output and ledger for disable-slash-command: true alone', () => {
    const description = 'Check release readiness.';
    expect(render({ description, 'disable-slash-command': true })).toEqual({
      content: `---\nname: ${NAME}\ndescription: ${description}\nuser-invocable: false\n---\n${MARKER}\n\n${BODY}\n`,
      ledger: [{
        feature: 'disable-slash-command', host: 'claude', disposition: 'mapped',
        rationale: 'Hidden from the / palette while staying model-invocable (Claude polarity: user-invocable, never disable-model-invocation).',
      }],
    });
  });

  it('emits no invocation flag or ledger entry for disable-slash-command: false alone', () => {
    const result = render({ 'disable-slash-command': false });
    expect(yamlOf(result.content)).toEqual({ name: NAME, description: DESCRIPTION });
    expect(result.ledger).toEqual([]);
  });

  it('emits a single user-invocable flag for the true alias and model-only', () => {
    expect(frontmatter({ 'disable-slash-command': true, invocation: 'model-only' })).toEqual({
      name: NAME, description: DESCRIPTION, 'user-invocable': false,
    });
  });

  it('rejects the true alias with user-only', () => {
    expect(() => render({ 'disable-slash-command': true, invocation: 'user-only' })).toThrow(/disable-slash-command.*invocation|invocation.*disable-slash-command/);
  });

  it('rejects the true camel-case alias with user-only', () => {
    expect(() => render({ disableSlashCommand: true, invocation: 'user-only' })).toThrow(/invocation.*cannot/);
  });

  it('emits disable-model-invocation for the false alias and user-only', () => {
    const result = render({ 'disable-slash-command': false, invocation: 'user-only' });
    expect(yamlOf(result.content)).toEqual({ name: NAME, description: DESCRIPTION, 'disable-model-invocation': true });
    expect(result.ledger.map(row => row.feature)).toEqual(['invocation']);
  });

  it('accepts the false alias with model-only', () => {
    expect(frontmatter({ 'disable-slash-command': false, invocation: 'model-only' })['user-invocable']).toBe(false);
  });

  it('preserves the camel-case alias', () => {
    expect(render({ disableSlashCommand: true })).toEqual(render({ 'disable-slash-command': true }));
  });

  it('records each used feature with its declared Claude disposition and rationale', () => {
    const { ledger } = render({ ...ALL_KEYS, 'disable-slash-command': true });
    const declared = JSON.parse(fs.readFileSync('registry/translation-ledger.json', 'utf8')) as { entries: TranslationLedgerEntry[] };
    expect(ledger.map(row => row.feature).sort()).toEqual([
      'activation.paths', 'argumentHint', 'arguments', 'disable-slash-command', 'invocation', 'liveContext', 'run', 'tools.allow',
    ]);
    for (const row of ledger) {
      expect(row.host).toBe('claude');
      expect(row.disposition).toBe('mapped');
      expect(declared.entries).toContainEqual(row);
    }
    expect(ledger.find(row => row.feature === 'tools.allow')?.rationale).toBe(
      'Each bundled .mjs script becomes one allowed-tools Bash(node ${CLAUDE_SKILL_DIR}/scripts/<path> *) pre-approval for the invoking turn; it pre-approves and does not restrict (ADR 0087).',
    );
  });

  it('rejects the Skill-only invocation key when projecting an agent', () => {
    expect(() => ClaudeProjector.renderRole('---\nname: reviewer\ninvocation: user-only\n---\nReview a release.\n', 'agents/reviewer.md'))
      .toThrow('No translation-ledger disposition recorded for feature "invocation"');
  });
});

const INVALID_FIELDS: ReadonlyArray<readonly [string, string, unknown]> = [
  ['unknown invocation mode', 'invocation', 'both'],
  ['wrong invocation type', 'invocation', true],
  ['wrong activation type', 'activation', []],
  ['flat activation.paths', 'activation.paths', ['infra/**']],
  ['unknown activation field', 'activation', { paths: ['infra/**'], extra: true }],
  ['missing paths', 'activation', {}],
  ['null paths', 'activation', { paths: null }],
  ['non-list paths', 'activation', { paths: 'infra/**' }],
  ['empty paths', 'activation', { paths: [] }],
  ['duplicate paths', 'activation', { paths: ['infra/**', 'infra/**'] }],
  ['non-string path', 'activation', { paths: [17] }],
  ['blank path', 'activation', { paths: ['  '] }],
  ['leading whitespace in a path', 'activation', { paths: [' infra/**'] }],
  ['trailing whitespace in a path', 'activation', { paths: ['infra/** '] }],
  ['multiline path', 'activation', { paths: ['src/**\ninfra/**'] }],
  ['absolute path', 'activation', { paths: ['/infra/**'] }],
  ['drive path', 'activation', { paths: ['C:infra/**'] }],
  ['backslash path', 'activation', { paths: ['infra\\**'] }],
  ['parent path segment', 'activation', { paths: ['infra/../**'] }],
  ['negated parent path', 'activation', { paths: ['!../secret/**'] }],
  ['multiply negated drive path', 'activation', { paths: ['!!C:/infra/**'] }],
  ['negated absolute path with whitespace', 'activation', { paths: ['! /etc/**'] }],
  ['relative negated path', 'activation', { paths: ['!infra/**'] }],
  ['comma in a path', 'activation', { paths: ['src/**,infra/**'] }],
  ['brace list with a comma', 'activation', { paths: ['src/*.{ts,tsx}'] }],
  ['backtick in a path', 'activation', { paths: ['src/`x`/**'] }],
  ['wrong tools type', 'tools', 'Bash'],
  ['flat tools.allow', 'tools.allow', [{ script: SCRIPT }]],
  ['unknown tools field', 'tools', { allow: [{ script: SCRIPT }], extra: true }],
  ['missing allow', 'tools', {}],
  ['null allow', 'tools', { allow: null }],
  ['non-list allow', 'tools', { allow: { script: SCRIPT } }],
  ['empty allow', 'tools', { allow: [] }],
  ['duplicate scripts', 'tools', { allow: [{ script: SCRIPT }, { script: SCRIPT }] }],
  ['null allow entry', 'tools', { allow: [null] }],
  ['non-mapping allow entry', 'tools', { allow: [SCRIPT] }],
  ['missing script', 'tools', { allow: [{}] }],
  ['extra allow entry field', 'tools', { allow: [{ script: SCRIPT, extra: true }] }],
  ['null script', 'tools', { allow: [{ script: null }] }],
  ['non-string script', 'tools', { allow: [{ script: 10 }] }],
  ['blank script', 'tools', { allow: [{ script: ' ' }] }],
  ['multiline script', 'tools', { allow: [{ script: 'scripts/x\ny' }] }],
  ['script outside scripts/', 'tools', { allow: [{ script: 'bin/release.mjs' }] }],
  ['invalid script component', 'tools', { allow: [{ script: 'scripts/.bin/release.mjs' }] }],
  ['script parent segment', 'tools', { allow: [{ script: 'scripts/../release.mjs' }] }],
  ['script path with space and glob', 'tools', { allow: [{ script: 'scripts/a *.mjs' }] }],
  ['script path with backslash', 'tools', { allow: [{ script: 'scripts\\a.mjs' }] }],
  ['absolute script path', 'tools', { allow: [{ script: '/scripts/a.mjs' }] }],
  ['non-mjs script', 'tools', { allow: [{ script: 'scripts/a.sh' }] }],
  ['non-list arguments', 'arguments', 'environment'],
  ['empty arguments', 'arguments', []],
  ['duplicate arguments', 'arguments', ['environment', 'environment']],
  ['null argument', 'arguments', [null]],
  ['non-string argument', 'arguments', [42]],
  ['blank argument', 'arguments', [' ']],
  ['multiline argument', 'arguments', ['environment\nrelease']],
  ['invalid argument start', 'arguments', ['_environment']],
  ['invalid argument character', 'arguments', ['release-id']],
  ['wrong hint type', 'argumentHint', []],
  ['blank argument hint', 'argumentHint', '  '],
  ['multiline argument hint', 'argumentHint', '<environment>\n<release>'],
  ['backtick in argument hint', 'argumentHint', '<`environment`>'],
  ['unknown run mode', 'run', 'inline'],
  ['wrong run type', 'run', true],
  ['non-list live context', 'liveContext', 'git status'],
  ['empty live context', 'liveContext', []],
  ['duplicate live commands', 'liveContext', ['git status', 'git status']],
  ['null live command', 'liveContext', [null]],
  ['non-string live command', 'liveContext', [false]],
  ['blank live command', 'liveContext', [' ']],
  ['multiline live command', 'liveContext', ['git status\ngit log']],
  ['backticks', 'liveContext', ['echo `git status`']],
  ['control characters', 'liveContext', ['git\tstatus']],
  ['all-arguments substitution', 'liveContext', ['echo $ARGUMENTS']],
  ['braced all-arguments substitution', 'liveContext', ['echo ${ARGUMENTS}']],
  ['first positional substitution', 'liveContext', ['echo $0']],
  ['braced first positional substitution', 'liveContext', ['echo ${0}']],
  ['braced multi-digit positional substitution', 'liveContext', ['echo ${12}']],
  ['last positional substitution', 'liveContext', ['echo $9']],
  ['named argument substitution', 'liveContext', ['echo $environment']],
  ['braced named argument substitution', 'liveContext', ['echo ${environment}']],
  ['null alias', 'disable-slash-command', null],
  ['non-boolean alias', 'disable-slash-command', 'true'],
  ['non-boolean camel-case alias', 'disableSlashCommand', 'true'],
];

describe('canonical Skill key validation', () => {
  it.each(Object.keys(ALL_KEYS))('rejects null %s', key => {
    expect(() => render({ [key]: null })).toThrow(new RegExp(`${key}.*(?:must|requires)`));
  });

  it.each(INVALID_FIELDS)('rejects %s', (_label, key, value) => {
    const needsArguments = key === 'argumentHint' || key === 'liveContext';
    const meta = needsArguments ? { arguments: ['environment'], [key]: value } : { [key]: value };
    expect(() => render(meta)).toThrow(new RegExp(`${key}.*(?:must|requires|duplicate|unknown|cannot)`));
  });

  it('requires arguments when argumentHint is present', () => {
    expect(() => render({ argumentHint: '<environment>' })).toThrow(/argumentHint.*arguments/);
  });

  it('reports multiple validation errors together', () => {
    expect(() => render({ invocation: 'both', run: 'inline' })).toThrow(/invocation[\s\S]*run/);
  });

  it('allows shell variables that are not argument substitutions', () => {
    const { content } = render({ arguments: ['environment'], liveContext: ['echo $HOME ${HOME} $environment_name'] });
    expect(content).toContain('!`echo $HOME ${HOME} $environment_name`');
  });

  it('rejects negated activation globs, which neither Host documents', () => {
    expect(() => render({ activation: { paths: ['!infra/**'] } })).toThrow(/activation\.paths\[0\]/);
  });

  const CONFLICTS = [
    ['activation', 'paths', ['native/**']],
    ['tools', 'allowed-tools', ['Bash']],
    ['argumentHint', 'argument-hint', '<native>'],
    ['run', 'context', 'fork'],
    ['invocation', 'disable-model-invocation', false],
    ['invocation', 'user-invocable', true],
  ] as const;

  it.each(CONFLICTS)('rejects %s with native %s', (neutral, native, value) => {
    expect(() => render({ ...ALL_KEYS, [native]: value })).toThrow(new RegExp(`${neutral}.*${native}`));
  });

  it.each(CONFLICTS)('preserves the existing projection disposition for native %s / %s alone', (_neutral, native, value) => {
    expect(() => render({ [native]: value })).toThrow(`No translation-ledger disposition recorded for feature "${native}"`);
  });
});

describe('Skill layout integration', () => {
  let root: string | undefined;
  const scriptCommand = `node \${CLAUDE_SKILL_DIR}/${SCRIPT}`;
  const checklist = 'or read [the checklist](references/checklist.md).';

  afterEach(() => {
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  function fixture(meta: Record<string, unknown>, includeScript: boolean, body = BODY): string {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-host-neutral-keys-'));
    const dir = path.join(root, NAME);
    fs.mkdirSync(dir);
    if (includeScript) {
      fs.mkdirSync(path.join(dir, path.dirname(SCRIPT)), { recursive: true });
      fs.writeFileSync(path.join(dir, SCRIPT), 'process.exitCode = 0;\n');
      fs.mkdirSync(path.join(dir, 'references'));
      fs.writeFileSync(path.join(dir, 'references/checklist.md'), '# Release checklist\n');
    }
    fs.writeFileSync(path.join(dir, 'SKILL.md'), skill(meta, body));
    return root;
  }

  it('accepts valid canonical keys with an existing bundled script', () => {
    const root = fixture({ ...ALL_KEYS, tools: { allow: [{ script: SCRIPT }] } }, true,
      `Run \`${scriptCommand}\` ${checklist}`);
    expect(checkSkillLayout(root, NAME, 'adapted-source')).toEqual([]);
  });

  it.each([
    ['a bare script path', scriptCommand.slice('node '.length)],
    ['a quoted script path', `node "\${CLAUDE_SKILL_DIR}/${SCRIPT}"`],
    ['a longer script path', `${scriptCommand}.backup`],
  ])('requires the exact unquoted Node command when the body contains %s', (_label, command) => {
    const root = fixture({ tools: { allow: [{ script: SCRIPT }] } }, true, `Run \`${command}\` ${checklist}`);
    expect(checkSkillLayout(root, NAME, 'adapted-source')).toEqual([expect.stringContaining(scriptCommand)]);
  });

  it('reports a missing bundled script', () => {
    const root = fixture({ tools: { allow: [{ script: SCRIPT }] } }, false, `Run \`${scriptCommand}\`.`);
    expect(checkSkillLayout(root, NAME, 'adapted-source')).toEqual([expect.stringContaining(`${SCRIPT} does not exist`)]);
  });

  it('rejects a symbolic link as a bundled script file', () => {
    const root = fixture({ tools: { allow: [{ script: SCRIPT }] } }, true, `Run \`${scriptCommand}\` ${checklist}`);
    const scriptFile = path.join(root, NAME, SCRIPT);
    const target = path.join(root, 'release-target.mjs');
    fs.renameSync(scriptFile, target);
    fs.symlinkSync(target, scriptFile, 'file');
    expect(checkSkillLayout(root, NAME, 'adapted-source')).toEqual([expect.stringContaining(`${SCRIPT} does not exist as a file`)]);
  });

  it('keeps the camel-case alias out of the canonical layout keys', () => {
    expect(KNOWN_KEYS.has('disableSlashCommand')).toBe(false);
  });

  it('uses the shared validator for canonical values', () => {
    const root = fixture({ activation: { paths: ['../infra/**'] } }, false);
    expect(checkSkillLayout(root, NAME, 'adapted-source')).toEqual([expect.stringMatching(/activation\.paths.*relative/)]);
  });

  it('keeps the canonical body command-injection rule', () => {
    const root = fixture({ liveContext: ['git log'] }, false, '!`git status`');
    expect(checkSkillLayout(root, NAME, 'adapted-source')).toEqual([expect.stringContaining('no "!" command injection')]);
  });

  it('still recognizes native-only frontmatter keys in layout checks', () => {
    const root = fixture({ paths: ['infra/**'], context: 'fork', 'allowed-tools': ['Bash'] }, false);
    expect(checkSkillLayout(root, NAME, 'adapted-source')).toEqual([]);
  });
});
