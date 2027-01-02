/**
 * ADR 0156 — what an install of the native Codex package writes: the specialists as role files, the lead as a Skill and the
 * Bundle's Skills as the `.agents/` library holds them. Pure planning: no writes.
 */
import path from 'node:path';
import fs from 'fs-extra';
import yaml from 'yaml';
import { roleNameOf } from './antigravity-projector.js';
import { renderCodexRole } from './codex-toml.js';
import { markerText, nativeRoleSource, nativeSkillSource, parseFramed, renderNativeSkill } from './native-package.js';
import { librarySkillBytes, librarySkillFallback, shippedFiles } from './skill-folder.js';
import type { ResolvedAssets } from './types.js';

/** The one Bundle that has a Codex package. */
export const CODEX_BUNDLE = 'software-engineering';
export const CODEX_LEAD = 'software-engineering-lead';
/** The one way every screen names the start of this package; right also where another harness is added later. */
export const CODEX_START_ARGS: readonly string[] = ['start', CODEX_BUNDLE, '--host', 'codex'];
export const CODEX_START = `agents ${CODEX_START_ARGS.join(' ')}`;
/** Skills of the Bundle that are not installed for Codex, with the reason. */
export const CODEX_LEFT_OUT: ReadonlyMap<string, string> = new Map([['role-session', 'it needs the Claude desktop app and cannot work in Codex']]);

export interface CodexArtifact {
  kind: 'role' | 'lead' | 'skill';
  /** From the project root, with `/`. */
  relPath: string;
  content: Buffer;
  /** The registry file it comes from. */
  canonical: string;
}

/** True for a resolved selection that has a complete Codex package. */
export const hasCodexPackage = (resolved: ResolvedAssets): boolean => resolved.targetBundle === CODEX_BUNDLE;

const missing = (canonical: string): Error => new Error(`Native package error: registry/${canonical} is missing; the Codex package needs it.`);

async function planRole(registryDir: string, role: string): Promise<CodexArtifact> {
  const canonical = `hosts/codex/agents/${role}.md`;
  const file = nativeRoleSource(registryDir, 'codex', role);
  if (file === undefined) throw missing(canonical);
  const { source, frontmatter, body } = parseFramed(await fs.readFile(file, 'utf8'), canonical, 'role');
  const meta = yaml.parse(frontmatter) as { name?: unknown; description?: unknown } | null;
  if (meta?.name !== role || typeof meta.description !== 'string') {
    throw new Error(`Native package error: ${canonical} needs the name "${role}" and a description.`);
  }
  const text = renderCodexRole({ name: role, description: meta.description, instructions: body, marker: markerText('codex', canonical, source) });
  return { kind: 'role', relPath: `.codex/agents/${role}.toml`, content: Buffer.from(text, 'utf8'), canonical };
}

async function planLead(registryDir: string): Promise<CodexArtifact> {
  const canonical = `hosts/codex/skills/${CODEX_LEAD}/SKILL.md`;
  const file = nativeSkillSource(registryDir, 'codex', CODEX_LEAD);
  if (file === undefined) throw missing(canonical);
  const text = renderNativeSkill(await fs.readFile(file, 'utf8'), canonical, 'codex');
  return { kind: 'lead', relPath: `.agents/skills/${CODEX_LEAD}/SKILL.md`, content: Buffer.from(text, 'utf8'), canonical };
}

export class CodexProjector {
  static async plan(registryDir: string, resolved: ResolvedAssets): Promise<CodexArtifact[]> {
    const artifacts: CodexArtifact[] = [await planLead(registryDir)];
    for (const agentFile of resolved.agents.filter(file => file.startsWith('subagent-'))) {
      artifacts.push(await planRole(registryDir, roleNameOf(agentFile)));
    }
    for (const name of resolved.skills.filter(skill => !CODEX_LEFT_OUT.has(skill))) {
      const folder = path.join(registryDir, 'skills', name);
      const { content } = await librarySkillFallback(path.join(folder, 'SKILL.md'), name);
      for (const within of await shippedFiles(folder)) {
        const inSkills = `skills/${name}/${within.replace(/\\/g, '/')}`;
        artifacts.push({ kind: 'skill', relPath: `.agents/${inSkills}`, content: await librarySkillBytes(folder, within, content), canonical: inSkills });
      }
    }
    return artifacts.sort((a, b) => (a.relPath < b.relPath ? -1 : 1));
  }
}
