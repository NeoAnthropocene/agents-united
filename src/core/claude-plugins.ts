import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import fse from 'fs-extra';

/**
 * ADR 0148 - which plugins of Claude Code are in force for a folder, read from its settings files and its install records. Of each file only one key is
 * read (`enabledPlugins`, `plugins`), because a settings file can hold a credential. A file that cannot be read or has another shape counts as nothing.
 */

const isMap = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** The folder Claude Code keeps its user files in: `CLAUDE_CONFIG_DIR`, else `~/.claude`. */
export function claudeConfigDir(): string {
  return process.env.CLAUDE_CONFIG_DIR || path.join(process.env.USERPROFILE || process.env.HOME || os.homedir(), '.claude');
}

/** The file that holds the user-scope and local-scope servers: it moves with `CLAUDE_CONFIG_DIR`, else it is `~/.claude.json`. */
export function claudeUserConfigFile(): string {
  return path.join(process.env.CLAUDE_CONFIG_DIR ? claudeConfigDir() : path.dirname(claudeConfigDir()), '.claude.json');
}

/** The file that records which plugins are installed, and for which folder. */
export function claudePluginRecords(): string {
  return path.join(claudeConfigDir(), 'plugins', 'installed_plugins.json');
}

async function mapKey(file: string, key: 'enabledPlugins' | 'plugins'): Promise<Record<string, unknown>> {
  try {
    const value: unknown = (await fse.readJson(file) as Record<string, unknown>)?.[key];
    return isMap(value) ? value : {};
  } catch {
    return {};
  }
}

/** A folder as it is compared: resolved, links followed, and without regard to case on Windows. */
function comparable(folder: string): string {
  let real = path.resolve(folder);
  try {
    real = fs.realpathSync(real);
  } catch {
    // A folder that is gone is compared as written.
  }
  return process.platform === 'win32' ? real.toLowerCase() : real;
}

/** The settings file that switches a plugin off for this folder, as a person would name it; undefined where none does. */
export async function claudePluginSwitchedOffIn(id: string, cwd: string, options: { userOnly?: boolean } = {}): Promise<string | undefined> {
  const user = { file: path.join(claudeConfigDir(), 'settings.json'), name: process.env.CLAUDE_CONFIG_DIR ? path.join(claudeConfigDir(), 'settings.json') : '~/.claude/settings.json' };
  const folder = ['settings.local.json', 'settings.json'].map(name => ({ file: path.join(cwd, '.claude', name), name: `.claude/${name}` }));
  // The first file that says anything about the plugin is the one that counts.
  for (const { file, name } of [...(options.userOnly ? [] : folder), user]) {
    const enabled = await mapKey(file, 'enabledPlugins');
    if (Object.prototype.hasOwnProperty.call(enabled, id)) return enabled[id] === false ? name : undefined;
  }
  return undefined;
}

/**
 * Plugin ids that are switched on for this folder (local over project over user settings) and installed for it or for the user.
 * `userOnly` leaves out everything that belongs to one folder, for an install in the home folder.
 */
export async function installedClaudePlugins(cwd: string, options: { userOnly?: boolean } = {}): Promise<string[]> {
  const settings = [path.join(claudeConfigDir(), 'settings.json')];
  if (!options.userOnly) settings.push(path.join(cwd, '.claude', 'settings.json'), path.join(cwd, '.claude', 'settings.local.json'));
  const enabled = new Map<string, unknown>();
  for (const file of settings) {
    for (const [id, on] of Object.entries(await mapKey(file, 'enabledPlugins'))) enabled.set(id, on);
  }

  const records = await mapKey(claudePluginRecords(), 'plugins');
  const folder = comparable(cwd);
  const installed = (id: string): boolean => {
    const entries = Object.prototype.hasOwnProperty.call(records, id) ? records[id] : undefined;
    if (!Array.isArray(entries)) return false;
    return entries.some(entry => {
      if (!isMap(entry)) return false;
      if (entry.scope === 'user' || entry.scope === 'managed') return true;
      return !options.userOnly && typeof entry.projectPath === 'string' && comparable(entry.projectPath) === folder;
    });
  };
  return [...enabled].filter(([id, on]) => on === true && installed(id)).map(([id]) => id).sort();
}
