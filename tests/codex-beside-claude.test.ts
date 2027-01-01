import path from 'node:path';
import fs from 'fs-extra';
import { describe, expect, it } from 'vitest';
import { isolateHome } from './helpers/isolated-home.js';
import { CODEX_RECORD, SIDECAR_RECORD, addClaude, addCodex, remove, tree, update, useProject } from './helpers/codex-project.js';

/** ADR 0156 and ADR 0153 — Claude Code keeps its own files and record, whatever Codex does. */

isolateHome();
const project = useProject();

const claude = async (): Promise<string[]> => (await tree(project.dir)).filter(line => /^(dir|file|link) \.claude(\/|\s|$)/.test(line));
const codex = async (): Promise<string[]> => (await tree(project.dir)).filter(line => /^(dir|file|link) \.(codex|agents)(\/|\s|$)/.test(line));

describe('Claude Code beside the Codex package', () => {
  it('keeps its bytes when Codex is added, updated and removed after it', async () => {
    await addClaude(project.dir);
    const before = await claude();
    await addCodex();
    expect(await claude()).toEqual(before);
    await update(project.dir, { target: 'codex' });
    expect(await claude()).toEqual(before);
    await remove({ hosts: ['codex'] });
    expect(await claude()).toEqual(before);
    expect(await codex()).toEqual([]);
  }, 180_000);

  it('can be added and removed after Codex without touching it', async () => {
    await addCodex();
    const before = await codex();
    await addClaude(project.dir);
    expect(await codex()).toEqual(before);
    await update(project.dir, { target: 'claude' });
    expect(await codex()).toEqual(before);
    await remove({ hosts: ['claude'] });
    expect(await codex()).toEqual(before);
    expect(await claude()).toEqual([]);
  }, 180_000);

  it('remove without a target takes the Bundle out of both, and says from which folders', async () => {
    await addClaude(project.dir);
    await addCodex();
    const dry = await remove({ dryRun: true });
    const folders = [path.join(project.dir, '.claude', '.agents-universe'), path.join(project.dir, '.codex', '.agents-universe')];
    expect(dry.targetDirs).toEqual(folders);
    const result = await remove();
    expect(result.targetDirs).toEqual(folders);
    expect(await tree(project.dir)).toEqual([]);
  }, 180_000);

  it('remove without a target reaches a Codex record alone', async () => {
    await addCodex();
    const result = await remove();
    expect(result.targetDirs).toEqual([path.join(project.dir, '.codex', '.agents-universe')]);
    expect(await tree(project.dir)).toEqual([]);
  }, 180_000);

  it('remove without a target changes nothing when one of the two refuses', async () => {
    await addClaude(project.dir);
    await addCodex();
    await fs.appendFile(path.join(project.dir, '.codex/agents/code-reviewer.toml'), '# mine\n');
    const before = await tree(project.dir);
    await expect(remove()).rejects.toThrow(/user modifications/);
    expect(await tree(project.dir)).toEqual(before);
    expect(await fs.pathExists(path.join(project.dir, SIDECAR_RECORD))).toBe(true);
    expect(await fs.pathExists(path.join(project.dir, CODEX_RECORD))).toBe(true);
  }, 180_000);

  it('update without a target treats both records', async () => {
    await addClaude(project.dir);
    await addCodex();
    const result = await update(project.dir);
    expect(result.updated.map(record => record.host).sort()).toEqual(['agents', 'codex']);
  }, 180_000);
});
