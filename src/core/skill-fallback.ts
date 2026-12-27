import yaml from 'yaml';
import { validateSkillKeys } from './skill-keys.js';
import type { SkillFrontmatter } from './types.js';

export const HOST_NEUTRAL_KEYS = [
  'invocation',
  'activation',
  'tools',
  'arguments',
  'argumentHint',
  'run',
  'liveContext',
] as const;

const HOST_NEUTRAL_KEY_SET: ReadonlySet<string> = new Set(HOST_NEUTRAL_KEYS);
const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n([\s\S]*))?$/;

/** Returns true when Skill frontmatter declares any host-neutral key (ADR 0087). */
export function usesHostNeutralKeys(meta: Record<string, unknown>): boolean {
  return HOST_NEUTRAL_KEYS.some((key) => Object.hasOwn(meta, key));
}

function parseFrontmatter(content: string): { meta: Record<string, unknown>; body: string } | undefined {
  const match = content.match(FRONTMATTER_REGEX);
  if (!match) return undefined;
  let parsed: unknown;
  try {
    parsed = yaml.parse(match[1]);
  } catch {
    return undefined;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
  return { meta: parsed as Record<string, unknown>, body: match[2] ?? '' };
}

/** Extracts validated `activation.paths` globs from canonical Skill markdown, if present. */
export function skillActivationPaths(content: string): string[] | undefined {
  const parsed = parseFrontmatter(content);
  if (!parsed) return undefined;
  const activation = parsed.meta.activation;
  if (activation === null || typeof activation !== 'object' || Array.isArray(activation)) return undefined;
  const paths = (activation as Record<string, unknown>).paths;
  if (!Array.isArray(paths) || paths.length === 0 || !paths.every((item): item is string => typeof item === 'string')) {
    return undefined;
  }
  return paths;
}

function formatCodeSpans(items: readonly string[]): string {
  return items.map((item) => `\`${item}\``).join(', ');
}

function formatCommandList(commands: readonly string[]): string {
  const spans = commands.map((cmd) => `\`${cmd}\``);
  if (spans.length <= 1) return spans[0] ?? '';
  if (spans.length === 2) return `${spans[0]} and ${spans[1]}`;
  return `${spans.slice(0, -1).join(', ')} and ${spans[spans.length - 1]}`;
}

/**
 * Translates ADR 0087 host-neutral Skill keys into a deterministic `## Host notes` prose block
 * for Cline and Antigravity, stripping the seven keys from frontmatter while preserving all
 * other keys in order. Skills that use none of the seven keys are returned unchanged.
 */
export function renderSkillFallback(
  content: string,
  canonicalRelPath: string,
): { content: string; features: string[] } {
  const parsed = parseFrontmatter(content);
  if (!parsed || !usesHostNeutralKeys(parsed.meta)) {
    return { content, features: [] };
  }

  const errors = validateSkillKeys(parsed.meta);
  if (errors.length > 0) {
    throw new Error(`Cannot project ${canonicalRelPath}: invalid Skill frontmatter\n- ${errors.join('\n- ')}`);
  }

  const kept: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(parsed.meta)) {
    if (!HOST_NEUTRAL_KEY_SET.has(key)) kept[key] = value;
  }

  const keys = parsed.meta as Partial<SkillFrontmatter>;
  const bullets: string[] = [];
  const features: string[] = [];

  if (keys.invocation === 'user-only') {
    features.push('invocation');
    bullets.push('- Start this Skill only when the user asks for it by name; never start it on your own.');
  } else if (keys.invocation === 'model-only') {
    features.push('invocation');
    bullets.push('- This Skill is background knowledge for the agent; the user does not start it directly.');
  }

  if (keys.activation) {
    features.push('activation.paths');
    bullets.push(`- Use this Skill only when working with files that match ${formatCodeSpans(keys.activation.paths)}.`);
  }

  if (keys.tools) {
    features.push('tools.allow');
    const scripts = keys.tools.allow.map((entry) => entry.script);
    bullets.push(
      `- Run the bundled script ${formatCodeSpans(scripts)} only with the user's ordinary approval; this Host gives no pre-approval.`,
    );
  }

  if (keys.arguments) {
    features.push('arguments');
    if (keys.argumentHint !== undefined) features.push('argumentHint');
    const hint = keys.argumentHint !== undefined ? ` Expected form: \`${keys.argumentHint}\`.` : '';
    bullets.push(
      `- This Skill takes, in order: ${formatCodeSpans(keys.arguments)}. Ask the user for any that were not given before starting.${hint}`,
    );
  }

  if (keys.run === 'isolated') {
    features.push('run');
    bullets.push(
      '- Run this Skill in a fresh context (a new task or subagent) where the Host offers one; otherwise keep its work apart from the earlier conversation.',
    );
  }

  if (keys.liveContext) {
    features.push('liveContext');
    bullets.push(
      `- Before proceeding, collect the output of ${formatCommandList(keys.liveContext)} in order using permitted tools, or ask the user to supply it. Stop if required output is unavailable.`,
    );
  }

  const frontmatterStr = yaml.stringify(kept).replace(/\r\n/g, '\n').trimEnd();
  const originalBody = parsed.body.replace(/^(?:\r?\n)+/, '');
  const notesBlock = `## Host notes\n\n${bullets.join('\n')}`;
  const outBody = originalBody.length > 0 ? `${notesBlock}\n\n${originalBody}` : `${notesBlock}\n`;

  return {
    content: `---\n${frontmatterStr}\n---\n${outBody}`,
    features,
  };
}

/** Managed marker line embedded in Antigravity companion path rules directly after frontmatter. */
export function antigravityCompanionMarker(skillName: string): string {
  return `<!-- managed-by: agents-universe | profile: antigravity | companion: skills/${skillName}/SKILL.md | do not edit -->`;
}

/**
 * Emits a host-native companion path rule pointing to a Skill when `activation.paths` is set.
 */
export function companionPathRule(
  skillName: string,
  paths: string[],
  host: 'cline' | 'antigravity',
): { relPath: string; content: string } {
  const body = `When working with these files, use the \`${skillName}\` Skill (\`.agents/skills/${skillName}/SKILL.md\`).`;

  if (host === 'cline') {
    const marker = `<!-- managed-by: agents-universe | profile: cline | canonical: skills/${skillName}/SKILL.md | do not edit -->`;
    const frontmatter = yaml.stringify({ paths }).replace(/\r\n/g, '\n').trimEnd();
    return {
      relPath: `.cline/rules/skill-${skillName}-activation.md`,
      content: `---\n${frontmatter}\n---\n${marker}\n\n${body}\n`,
    };
  }

  const marker = antigravityCompanionMarker(skillName);
  return {
    relPath: `rules/skill-${skillName}-activation.md`,
    content: `---\ntrigger: glob\nglobs: ${JSON.stringify(paths.join(','))}\n---\n${marker}\n\n${body}\n`,
  };
}
