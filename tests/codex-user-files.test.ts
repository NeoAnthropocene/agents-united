import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';
import { BACKUP_DIR } from '../src/core/backup.js';
import { InTheWayError } from '../src/core/files-in-the-way.js';
import type { InstallResult } from '../src/core/installer.js';
import { isolateHome } from './helpers/isolated-home.js';
import { CODEX_RECORD, LEAD, addCodex, linkDir, remove, tree, update, useProject } from './helpers/codex-project.js';

/** ADR 0156 — the user's own files beside and in the place of the native Codex package. */

isolateHome();
const project = useProject();

const at = (rel: string): string => path.join(project.dir, ...rel.split('/'));
const write = (rel: string, text: string): Promise<void> => fs.outputFile(at(rel), text);
const read = (rel: string): Promise<string> => fs.readFile(at(rel), 'utf8');
const ROLE = '.codex/agents/code-reviewer.toml';
const SKILL = '.agents/skills/test-driven-development/SKILL.md';
const LEAD_FILE = `.agents/skills/${LEAD}/SKILL.md`;

async function backups(rel: string): Promise<string[]> {
  const base = at(BACKUP_DIR);
  if (!await fs.pathExists(base)) return [];
  const found: string[] = [];
  for (const run of await fs.readdir(base)) {
    const file = path.join(base, run, ...rel.split('/'));
    if (await fs.pathExists(file)) found.push(await fs.readFile(file, 'utf8'));
  }
  return found;
}

const warnings = (result: InstallResult): string => result.projections.flatMap(entry => entry.warnings).join('\n');

describe('a project with files of its own', () => {
  it.each([
    ['all of them', async () => {
      await write('AGENTS.md', '# mine\r\n');
      await write('.codex/config.toml', 'model = "x"\n');
      await write('.codex/agents/mine.toml', 'name = "mine"\n');
      await write('.codex/hooks.json', '{}');
      await write('.agents/skills/mine/SKILL.md', 'mine');
    }],
    ['an empty .codex/agents', async () => { await fs.ensureDir(at('.codex/agents')); }],
    ['an empty .agents', async () => { await fs.ensureDir(at('.agents')); }],
    ['an empty .agents/skills and Skill folder', async () => { await fs.ensureDir(at('.agents/skills/test-driven-development')); }],
  ])('is the same after add and remove: %s', async (_label, arrange) => {
    await arrange();
    const before = await tree(project.dir);
    await addCodex();
    await remove({ hosts: ['codex'] });
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);
});

describe('a file in the way', () => {
  it.each([ROLE, SKILL, LEAD_FILE])('stops the install and is named: %s', async rel => {
    await write(rel, 'mine\n');
    const before = await tree(project.dir);
    const error = await addCodex().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InTheWayError);
    expect((error as InTheWayError).files).toEqual([{ path: rel, kind: 'foreign' }]);
    await expect(addCodex({ dryRun: true })).rejects.toThrow(InTheWayError);
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);

  it('is saved first with --force', async () => {
    for (const rel of [ROLE, SKILL, LEAD_FILE]) await write(rel, `mine ${rel}\n`);
    await addCodex({ force: true, dryRun: true });
    expect(await fs.pathExists(at(BACKUP_DIR))).toBe(false);
    await addCodex({ force: true });
    for (const rel of [ROLE, SKILL, LEAD_FILE]) {
      expect(await backups(rel)).toEqual([`mine ${rel}\n`]);
      expect(await read(rel)).not.toContain('mine .');
    }
  }, 60_000);

  it('is accepted when it already holds our text', async () => {
    await addCodex();
    const ours = await read(ROLE);
    await remove({ hosts: ['codex'] });
    await write(ROLE, ours.replace(/\n/g, '\r\n'));
    await addCodex();
    expect(await read(ROLE)).toBe(ours.replace(/\n/g, '\r\n'));
  }, 60_000);

  it('a folder in the place of a file is never replaced', async () => {
    await fs.ensureDir(at(ROLE));
    await expect(addCodex({ force: true })).rejects.toThrow(/folder is in the way|in the way/);
    expect((await tree(project.dir)).filter(line => line.startsWith('file '))).toEqual([]);
  }, 60_000);

  it('extra files of the user in a Skill folder stay through add, update and remove', async () => {
    await addCodex();
    await write('.agents/skills/test-driven-development/my-notes.md', 'notes');
    await write('.agents/skills/test-driven-development/extra/deep.md', 'deep');
    await addCodex();
    await update(project.dir);
    await remove({ hosts: ['codex'] });
    expect(await read('.agents/skills/test-driven-development/my-notes.md')).toBe('notes');
    expect(await read('.agents/skills/test-driven-development/extra/deep.md')).toBe('deep');
    expect(await fs.pathExists(at(SKILL))).toBe(false);
  }, 60_000);

  it('a link at a Skill of the user is not written through', async () => {
    await write('elsewhere/SKILL.md', 'mine');
    await fs.ensureDir(at('.agents/skills'));
    await linkDir(at('elsewhere'), at('.agents/skills/test-driven-development'));
    const before = await tree(project.dir);
    await expect(addCodex()).rejects.toThrow(/\.agents\/skills\/test-driven-development/);
    expect(await tree(project.dir)).toEqual(before);
    await addCodex({ force: true });
    expect(await read('elsewhere/SKILL.md')).toBe('mine');
    expect((await fs.lstat(at('.agents/skills/test-driven-development'))).isSymbolicLink()).toBe(false);
  }, 60_000);
});

describe('a role of the same name in another file', () => {
  it.each([
    'name = "code-reviewer"\n',
    "name = 'code-reviewer'\n",
    'name = """code-reviewer"""\n',
  ])('stops the install, with --force too: %j', async text => {
    await write('.codex/agents/x.toml', text);
    const before = await tree(project.dir);
    for (const force of [false, true]) {
      await expect(addCodex({ force })).rejects.toThrow(/\.codex\/agents\/x\.toml.*"code-reviewer".*[Rr]ename.*move/s);
    }
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);

  it('also stops an update once it is there', async () => {
    await addCodex();
    await write('.codex/agents/sub/x.toml', 'name = "repo-index"\n');
    const before = await tree(project.dir);
    await expect(update(project.dir)).rejects.toThrow(/x\.toml/);
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);
});

describe('a role file that cannot be understood', () => {
  it.each([
    ['not TOML', 'this is no toml\n'],
    ['an unterminated string', 'name = "x\n'],
    ['bytes', '\u0000\u0001\u0002'],
    ['empty', ''],
  ])('is left as it is and warned about: %s', async (_label, text) => {
    await write('.codex/agents/broken.toml', text);
    const result = await addCodex();
    expect(warnings(result)).toContain('.codex/agents/broken.toml');
    expect(await read('.codex/agents/broken.toml')).toBe(text);
  }, 60_000);

  it('a folder called x.toml is left alone and warned about', async () => {
    await fs.ensureDir(at('.codex/agents/x.toml'));
    const result = await addCodex();
    expect(warnings(result)).toContain('.codex/agents/x.toml');
    expect((await fs.stat(at('.codex/agents/x.toml'))).isDirectory()).toBe(true);
  }, 60_000);

  it('a file that cannot be read is left alone and warned about', async ctx => {
    await write('.codex/agents/locked.toml', 'name = "code-reviewer"\n');
    await fs.chmod(at('.codex/agents/locked.toml'), 0o000);
    const readable = await fs.readFile(at('.codex/agents/locked.toml')).then(() => true, () => false);
    // Windows and root read it all the same, so there is nothing to test there.
    if (readable) ctx.skip();
    const result = await addCodex();
    expect(warnings(result)).toContain('.codex/agents/locked.toml');
    await fs.chmod(at('.codex/agents/locked.toml'), 0o644);
  }, 60_000);
});

describe('another letter case', () => {
  const other = '.codex/agents/Code-Reviewer.toml';
  const ignoresCase = async (): Promise<boolean> => {
    const probe = await fs.mkdtemp(path.join(os.tmpdir(), 'au-case-'));
    await fs.writeFile(path.join(probe, 'a'), '');
    const same = await fs.pathExists(path.join(probe, 'A'));
    await fs.remove(probe);
    return same;
  };

  it('is our path where the file system ignores case, and a second file where it does not', async () => {
    await write(other, 'name = "their-own"\n');
    if (await ignoresCase()) {
      const before = await tree(project.dir);
      await expect(addCodex()).rejects.toThrow(InTheWayError);
      expect(await tree(project.dir)).toEqual(before);
    } else {
      await addCodex();
      expect(await read(other)).toBe('name = "their-own"\n');
    }
  }, 60_000);

  it('stops when its name is ours and it is another file', async () => {
    await write(other, 'name = "code-reviewer"\n');
    const before = await tree(project.dir);
    await expect(addCodex()).rejects.toThrow((await ignoresCase()) ? InTheWayError : /Code-Reviewer\.toml/);
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);
});

describe('a folder that is a link out of the project', () => {
  it.each(['.codex', '.codex/agents', '.agents', '.agents/skills', '.codex/.agents-universe'])('%s: refused, nothing written on either side', async rel => {
    const outside = path.join(path.dirname(project.dir), 'outside');
    await fs.outputFile(path.join(outside, 'theirs.txt'), 'theirs');
    await fs.ensureDir(path.dirname(at(rel)));
    await linkDir(outside, at(rel));
    const before = [await tree(project.dir), await tree(outside)];
    await expect(addCodex()).rejects.toThrow(/leads outside the workspace/);
    await expect(addCodex({ force: true })).rejects.toThrow(/leads outside the workspace/);
    await expect(addCodex({ dryRun: true })).rejects.toThrow(/leads outside the workspace/);
    expect([await tree(project.dir), await tree(outside)]).toEqual(before);
    expect(await fs.pathExists(at(CODEX_RECORD))).toBe(false);
  }, 60_000);
});
