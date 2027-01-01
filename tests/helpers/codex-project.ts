import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, vi } from 'vitest';
import { InstallEngine } from '../../src/core/installer.js';
import { RegistryResolver } from '../../src/core/registry.js';
import { UninstallEngine } from '../../src/core/uninstaller.js';
import { UpdateEngine } from '../../src/core/updater.js';
import type { InstallOptions, LockfileManifest, UninstallOptions, UpdateOptions } from '../../src/core/types.js';

export const BUNDLE = 'software-engineering';
export const LEAD = 'software-engineering-lead';
export const ROLES = ['backend-architect', 'code-reviewer', 'frontend-architect', 'repo-index'];
export const CODEX_RECORD = '.codex/.agents-universe/agents-universe.json';
export const STORE_RECORD = '.agents/agents-universe.json';
export const SIDECAR_RECORD = '.claude/.agents-universe/agents-universe.json';

/** A fresh project folder per test, which is also the current folder of the engines. */
export function useProject(): { dir: string } {
  const project = { dir: '' };
  let temp = '';
  beforeEach(async () => {
    temp = await fs.mkdtemp(path.join(os.tmpdir(), 'au-codex-'));
    project.dir = path.join(temp, 'project');
    await fs.ensureDir(project.dir);
    vi.spyOn(process, 'cwd').mockReturnValue(project.dir);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.remove(temp);
  });
  return project;
}

/** Every file with its bytes, every folder (empty ones too) and every link, sorted. */
export async function tree(dir: string, below = ''): Promise<string[]> {
  const found: string[] = [];
  for (const name of (await fs.readdir(path.join(dir, below))).sort()) {
    const rel = below ? `${below}/${name}` : name;
    const full = path.join(dir, rel);
    const stat = await fs.lstat(full);
    if (stat.isSymbolicLink()) found.push(`link ${rel} -> ${await fs.readlink(full)}`);
    else if (stat.isDirectory()) found.push(`dir ${rel}`, ...await tree(dir, rel));
    else found.push(`file ${rel} ${crypto.createHash('sha256').update(await fs.readFile(full)).digest('hex')}`);
  }
  return found;
}

export const linkDir = (target: string, link: string): Promise<void> => fs.symlink(target, link, process.platform === 'win32' ? 'junction' : 'dir');

export const readRecord = (dir: string, rel: string): Promise<LockfileManifest> => fs.readJson(path.join(dir, rel));

export const addCodex = (options: InstallOptions = {}, registry?: string) =>
  new InstallEngine(new RegistryResolver(registry)).install(BUNDLE, { hosts: ['codex'], ...options });

export const addAntigravity = (dir: string, options: InstallOptions = {}, registry?: string) =>
  new InstallEngine(new RegistryResolver(registry)).install(BUNDLE, { targetDir: path.join(dir, '.agents'), ...options });

export const addClaude = (dir: string, options: InstallOptions = {}) =>
  new InstallEngine().install(BUNDLE, { targetDir: path.join(dir, '.claude', '.agents-universe'), hosts: ['agents'], fanout: ['claude'], method: 'copy', nativeLane: true, ...options });

export const remove = (options: UninstallOptions = {}) => new UninstallEngine().uninstall(BUNDLE, options);

export const update = (dir: string, options: UpdateOptions = {}, registry?: string) =>
  new UpdateEngine(new RegistryResolver(registry)).update('__all__', { cwd: dir, scope: 'project', ...options });

/** Every file a record of the project names, as a path from the project. */
export async function recordedFiles(dir: string): Promise<string[]> {
  const found: string[] = [];
  if (await fs.pathExists(path.join(dir, STORE_RECORD))) {
    const lock = await readRecord(dir, STORE_RECORD);
    found.push(...Object.keys(lock.files).map(key => `.agents/${key}`), ...Object.keys(lock.projections ?? {}));
  }
  if (await fs.pathExists(path.join(dir, CODEX_RECORD))) found.push(...Object.keys((await readRecord(dir, CODEX_RECORD)).projections ?? {}));
  return [...new Set(found)].sort();
}
