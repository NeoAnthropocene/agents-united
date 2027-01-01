import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CODEX_BUNDLE, CODEX_LEAD, CODEX_LEFT_OUT, CodexProjector, hasCodexPackage, type CodexArtifact } from '../src/core/codex-projector.js';
import { InstallEngine } from '../src/core/installer.js';
import { NATIVE_MARKER_PROFILES } from '../src/core/native-package.js';
import { RegistryResolver } from '../src/core/registry.js';
import type { ResolvedAssets } from '../src/core/types.js';
import { isolateHome } from './helpers/isolated-home.js';

/** ADR 0156 — what an install of the native Codex package would write. Nothing here writes a Codex file. */

isolateHome();

const REGISTRY = path.resolve('registry');
const ROLES = ['backend-architect', 'code-reviewer', 'frontend-architect', 'repo-index'];
const leadSource = `---\nname: ${CODEX_LEAD}\ndescription: For OpenAI Codex. Leads.\n---\n\nLead the team.\n`;
const roleSource = (role: string): string => `---\r\nname: ${role}\r\ndescription: Does ${role} work.\r\n---\r\n\r\nBody of ${role}.\r\n`;
const sha = (text: string): string => crypto.createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
const marker = (canonical: string, source: string): string => `managed-by: agents-universe | profile: codex-native | canonical: ${canonical} | source: sha256:${sha(source)} | do not edit`;

async function filesUnder(dir: string, below = ''): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await fs.readdir(path.join(dir, below), { withFileTypes: true })) {
    const rel = below ? `${below}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...await filesUnder(dir, rel));
    else found.push(rel);
  }
  return found;
}

let temp: string;
let registry: string;
let resolved: ResolvedAssets;
let artifacts: CodexArtifact[];

beforeAll(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'au-codex-package-'));
  registry = path.join(temp, 'registry');
  await fs.copy(path.join(REGISTRY, 'skills'), path.join(registry, 'skills'));
  for (const role of ROLES) await fs.outputFile(path.join(registry, `hosts/codex/agents/${role}.md`), roleSource(role));
  await fs.outputFile(path.join(registry, `hosts/codex/skills/${CODEX_LEAD}/SKILL.md`), leadSource);
  resolved = await new RegistryResolver().resolve(CODEX_BUNDLE);
  artifacts = await CodexProjector.plan(registry, resolved);
}, 60_000);

afterAll(async () => {
  await fs.remove(temp);
});

describe('which selection has a Codex package', () => {
  it('is the software-engineering Bundle and nothing else', async () => {
    const resolver = new RegistryResolver();
    expect(CODEX_BUNDLE).toBe('software-engineering');
    expect(hasCodexPackage(resolved)).toBe(true);
    expect(hasCodexPackage(await resolver.resolve('deep-research'))).toBe(false);
    expect(hasCodexPackage(await resolver.resolve('domain:engineering'))).toBe(false);
    expect(hasCodexPackage({ agents: [], skills: ['tdd'], workflows: [], rules: [] })).toBe(false);
  });

  it('names what is left out and why, and the marker profile of the lane', () => {
    expect([...CODEX_LEFT_OUT.keys()]).toEqual(['role-session']);
    expect(CODEX_LEFT_OUT.get('role-session')).toMatch(/desktop app/i);
    expect(CODEX_LEAD).toBe('software-engineering-lead');
    expect(NATIVE_MARKER_PROFILES.codex).toBe('codex-native');
  });
});

describe('the planned files', () => {
  it('are the four roles, the lead and the files of 40 Skills, sorted by path', () => {
    const paths = artifacts.map(artifact => artifact.relPath);
    expect(paths).toEqual([...paths].sort());
    expect(new Set(paths).size).toBe(paths.length);
    expect(artifacts.filter(a => a.kind === 'role').map(a => a.relPath)).toEqual(ROLES.map(role => `.codex/agents/${role}.toml`));
    expect(artifacts.filter(a => a.kind === 'lead').map(a => a.relPath)).toEqual([`.agents/skills/${CODEX_LEAD}/SKILL.md`]);
    const skills = new Set(artifacts.filter(a => a.kind === 'skill').map(a => a.relPath.split('/')[2]));
    expect(skills.size).toBe(40);
    expect(skills).not.toContain('role-session');
    expect(paths.some(p => p.includes('/evals/'))).toBe(false);
    expect(paths.every(p => !p.includes('\\'))).toBe(true);
  });

  it('render a role as TOML behind the managed marker, from an LF-normalised source', () => {
    const role = artifacts.find(a => a.relPath === '.codex/agents/code-reviewer.toml')!;
    expect(role.canonical).toBe('hosts/codex/agents/code-reviewer.md');
    expect(role.content.toString('utf8')).toBe(
      `# ${marker(role.canonical, roleSource('code-reviewer'))}\nname = "code-reviewer"\ndescription = "Does code-reviewer work."\ndeveloper_instructions = """\nBody of code-reviewer.\n"""\n`,
    );
  });

  it('render the lead as a Skill with the marker as its first body line', () => {
    const lead = artifacts.find(a => a.kind === 'lead')!;
    expect(lead.canonical).toBe(`hosts/codex/skills/${CODEX_LEAD}/SKILL.md`);
    expect(lead.content.toString('utf8')).toBe(
      `---\nname: ${CODEX_LEAD}\ndescription: For OpenAI Codex. Leads.\n---\n<!-- ${marker(lead.canonical, leadSource)} -->\n\nLead the team.\n`,
    );
  });

  it('hold for every Skill the very bytes an install writes into .agents/skills', async () => {
    const workspace = path.join(temp, 'workspace');
    await fs.ensureDir(workspace);
    await new InstallEngine().install(CODEX_BUNDLE, { targetDir: path.join(workspace, '.agents'), method: 'copy' });
    const installed = (await filesUnder(path.join(workspace, '.agents/skills'))).filter(file => !file.startsWith('role-session/')).sort();
    const skills = artifacts.filter(a => a.kind === 'skill');
    expect(skills.map(a => a.relPath.slice('.agents/skills/'.length)).sort()).toEqual(installed);
    for (const skill of skills) {
      expect(skill.canonical).toBe(skill.relPath.slice('.agents/'.length));
      expect(skill.content.equals(await fs.readFile(path.join(workspace, skill.relPath))), skill.relPath).toBe(true);
    }
    const changed = skills.find(a => a.relPath === '.agents/skills/pr-context-review/SKILL.md')!;
    expect(changed.content.toString('utf8')).toContain('## Host notes');
  }, 120_000);

  it.each([
    `hosts/codex/agents/repo-index.md`,
    `hosts/codex/skills/${CODEX_LEAD}/SKILL.md`,
  ])('name the file when %s is missing', async missing => {
    const file = path.join(registry, missing);
    await fs.move(file, `${file}.away`);
    try {
      await expect(CodexProjector.plan(registry, resolved)).rejects.toThrow(`registry/${missing}`);
    } finally {
      await fs.move(`${file}.away`, file);
    }
  });

  it.each([
    ['another name', '---\nname: other\ndescription: x\n---\nBody.\n'],
    ['no description', '---\nname: repo-index\n---\nBody.\n'],
    ['no frontmatter', 'Body.\n'],
  ])('refuse a role text with %s, and name the file', async (_label, text) => {
    const file = path.join(registry, 'hosts/codex/agents/repo-index.md');
    await fs.writeFile(file, text);
    try {
      await expect(CodexProjector.plan(registry, resolved)).rejects.toThrow('hosts/codex/agents/repo-index.md');
    } finally {
      await fs.writeFile(file, roleSource('repo-index'));
    }
  });
});

/** Red until the authored Codex texts are in the registry. */
describe('the package from the real registry', () => {
  it('plans the four roles, the lead and the Skills', async () => {
    const real = await CodexProjector.plan(REGISTRY, resolved);
    expect(real.filter(a => a.kind !== 'skill')).toHaveLength(5);
    for (const role of real.filter(a => a.kind === 'role')) {
      expect(role.content.toString('utf8').startsWith(`# managed-by: agents-universe | profile: codex-native | canonical: ${role.canonical} | `)).toBe(true);
    }
  });
});
