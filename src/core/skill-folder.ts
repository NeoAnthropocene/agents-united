import path from 'node:path';
import fs from 'fs-extra';
import { renderSkillFallback, skillActivationPaths } from './skill-fallback.js';

/**
 * Older releases recorded only the SKILL.md of a Skill, so such a record proves the other files of its folder ours. `keys` are the
 * record's, `item` is the Skill's folder as they name it.
 */
export function onlySkillFile(keys: readonly string[], item: string): boolean {
  const own = keys.filter(key => key.startsWith(`${item}/`));
  return own.length === 1 && own[0] === `${item}/SKILL.md`;
}

/**
 * Folders directly under a registry skill that belong to the maintainers and are never installed (Plan 035). `evals/` holds the
 * prompts a skill is tried with; a user's agent has no use for them. Only a folder at the top of the skill counts:
 * `references/evals/` is an ordinary folder and ships.
 */
export const MAINTAINER_ONLY_SKILL_DIRS: readonly string[] = ['evals'];

/**
 * Whether a path inside a skill folder is one that no install lane copies. `rel` is relative to the skill folder and may use either
 * separator. The skill folder itself (an empty path) is never maintainer-only, so a copy filter keeps the root.
 */
export function isMaintainerOnlySkillPath(rel: string): boolean {
  const first = rel.split(/[\\/]/).find(segment => segment !== '' && segment !== '.');
  return first !== undefined && MAINTAINER_ONLY_SKILL_DIRS.includes(first);
}

/** Every file of a Skill that is installed, from its folder. */
export async function shippedFiles(folder: string, below = ''): Promise<string[]> {
  const found: string[] = [];
  for (const name of await fs.readdir(path.join(folder, below))) {
    const within = path.join(below, name);
    if (isMaintainerOnlySkillPath(within)) continue;
    if ((await fs.stat(path.join(folder, within))).isDirectory()) found.push(...await shippedFiles(folder, within));
    else found.push(within);
  }
  return found;
}

/** What a library copy of a Skill holds instead of its SKILL.md where a harness reads fewer fields, and the paths that switch it on there. */
export async function librarySkillFallback(skillFile: string, skillName: string): Promise<{ content?: string; activationPaths?: string[] }> {
  if (!(await fs.pathExists(skillFile))) return {};
  const text = await fs.readFile(skillFile, 'utf8');
  const fallback = renderSkillFallback(text, `skills/${skillName}/SKILL.md`);
  return fallback.features.length > 0 ? { content: fallback.content, activationPaths: skillActivationPaths(text) } : {};
}

/** The bytes of one file of a Skill in the library; `fallback` is the content of `librarySkillFallback`. */
export async function librarySkillBytes(folder: string, within: string, fallback: string | undefined): Promise<Buffer> {
  return within === 'SKILL.md' && fallback !== undefined ? Buffer.from(fallback, 'utf8') : fs.readFile(path.join(folder, within));
}
