import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';
import { DoctorEngine } from '../src/core/doctor.js';
import { isolateHome } from './helpers/isolated-home.js';
import { STORE_RECORD, addAntigravity, addClaude, addCodex, linkDir, remove, tree, update, useProject } from './helpers/codex-project.js';

/** ADR 0156 — an Antigravity record that is there and cannot be read is not an absent one: its Skills are still its Skills. */

isolateHome();
const project = useProject();

const at = (rel: string): string => path.join(project.dir, ...rel.split('/'));
const NAMED = /\.agents\/agents-universe\.json cannot be read/;
const SHARED = '.agents/skills/test-driven-development/SKILL.md';

const both = async (): Promise<string[]> => {
  await addAntigravity(project.dir, { method: 'copy' });
  await addCodex();
  await fs.writeFile(at(STORE_RECORD), '<<<<<<< ours\n{}\n=======\n{}\n>>>>>>> theirs\n');
  return tree(project.dir);
};

describe.each([
  ['remove -t codex', () => remove({ hosts: ['codex'] })],
  ['remove -t codex --dry-run', () => remove({ hosts: ['codex'], dryRun: true })],
  ['remove without -t', () => remove()],
  ['remove without -t --dry-run', () => remove({ dryRun: true })],
  ['update -t codex', () => update(project.dir, { target: 'codex' })],
  ['update -t codex --dry-run', () => update(project.dir, { target: 'codex', dryRun: true })],
  ['update', () => update(project.dir)],
  ['update --dry-run', () => update(project.dir, { dryRun: true })],
  ['add -t codex', () => addCodex()],
] as Array<[string, () => Promise<unknown>]>)('%s with an Antigravity record that cannot be read', (_label, run) => {
  it('stops, names the file and changes nothing', async () => {
    const before = await both();
    expect(await run().then(() => 'ran to the end', (error: Error) => error.message)).toMatch(NAMED);
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);
});

describe('a Claude Code record that a link puts in the place of the Codex one', () => {
  const linked = async (): Promise<string[]> => {
    await addClaude(project.dir);
    await fs.ensureDir(at('.codex'));
    await linkDir(at('.claude/.agents-universe'), at('.codex/.agents-universe'));
    return tree(project.dir);
  };

  it.each([
    ['add -t codex', () => addCodex()],
    ['remove -t codex', () => remove({ hosts: ['codex'] })],
  ] as Array<[string, () => Promise<unknown>]>)('is no Codex record: %s stops and changes nothing', async (_label, run) => {
    const before = await linked();
    expect(await run().then(() => 'ran to the end', (error: Error) => error.message)).toContain('The Codex record .codex/.agents-universe/agents-universe.json cannot be read');
    expect(await tree(project.dir)).toEqual(before);
  }, 60_000);

  it('doctor says to remove the link, not the file behind it', async () => {
    await linked();
    const report = await DoctorEngine.runDoctor(undefined, undefined, { screen: true });
    const message = report.issues.join('\n');
    expect(message).toContain('is not the record of a Codex install');
    expect(message).toContain('remove that link, not what it leads to');
    expect(message).not.toContain('Delete that file');
  }, 60_000);
});

describe('a broken Codex record that no link of the project leads to', () => {
  it.each([
    ['in a project reached through a link', async () => {
      const through = path.join(path.dirname(project.dir), 'through');
      await linkDir(project.dir, through);
      return through;
    }],
    ['with the project folder typed in another letter case', async () => (process.platform === 'win32' ? project.dir.toUpperCase() : project.dir)],
  ] as Array<[string, () => Promise<string>]>)('%s: doctor says to delete the file', async (_label, folder) => {
    await fs.outputFile(at('.codex/.agents-universe/agents-universe.json'), '{}');
    const report = await DoctorEngine.runDoctor(path.join(await folder(), '.agents'), undefined, { screen: true });
    expect(report.issues.join('\n')).toContain('Delete that file.');
  }, 60_000);
});

describe('doctor with an Antigravity record that cannot be read', () => {
  it('judges no shared Skill by it and offers no command for the Codex files', async () => {
    await both();
    await fs.appendFile(at(SHARED), 'what the unreadable record may name\n');
    await fs.appendFile(at('.codex/agents/code-reviewer.toml'), '# mine\n');
    await fs.remove(at('.codex/agents/repo-index.toml'));
    const report = await DoctorEngine.runDoctor(undefined, undefined, { screen: true });
    const findings = report.findings ?? [];
    expect(findings.filter(finding => finding.item === SHARED)).toEqual([]);
    expect(findings.flatMap(finding => finding.fix ?? [])).toEqual([]);
    expect(findings.map(finding => finding.item)).toEqual(expect.arrayContaining(['.codex/agents/code-reviewer.toml', '.codex/agents/repo-index.toml']));
    expect(findings.map(finding => finding.message).join('\n')).toMatch(NAMED);
  }, 60_000);
});
