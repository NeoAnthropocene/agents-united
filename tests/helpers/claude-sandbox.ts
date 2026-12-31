import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import fse from 'fs-extra';

export interface ClaudeSandbox {
  project: string;
  home: string;
  config: string;
  /** Records plugins as `claude plugin install` does: the switch in a settings file and the record under the config folder. */
  plugin(id: string, scope?: 'project' | 'local' | 'user', projectPath?: string): Promise<void>;
  remove(): void;
}

const KEYS = ['HOME', 'USERPROFILE', 'APPDATA', 'CLAUDE_CONFIG_DIR'] as const;

/** A throwaway project and home, so that no file of whoever runs the suite decides a result. */
export function claudeSandbox(): ClaudeSandbox {
  const saved = Object.fromEntries(KEYS.map(key => [key, process.env[key]]));
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'au-claude-')));
  const project = path.join(root, 'project');
  const home = path.join(root, 'home');
  const config = path.join(home, '.claude');
  for (const dir of [project, config]) fs.mkdirSync(dir, { recursive: true });
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  process.env.APPDATA = path.join(root, 'appdata');
  process.env.CLAUDE_CONFIG_DIR = config;

  const edit = async (file: string, change: (value: any) => void): Promise<void> => {
    const value = await fse.readJson(file).catch(() => ({}));
    change(value);
    await fse.outputJson(file, value);
  };
  return {
    project,
    home,
    config,
    async plugin(id, scope = 'project', projectPath = project) {
      const settings = scope === 'user'
        ? path.join(config, 'settings.json')
        : path.join(projectPath, '.claude', scope === 'local' ? 'settings.local.json' : 'settings.json');
      await edit(settings, value => { (value.enabledPlugins ??= {})[id] = true; });
      await edit(path.join(config, 'plugins', 'installed_plugins.json'), value => {
        value.version = 2;
        ((value.plugins ??= {})[id] ??= []).push(scope === 'user' ? { scope } : { scope, projectPath });
      });
    },
    remove() {
      for (const key of KEYS) {
        if (saved[key] === undefined) delete process.env[key];
        else process.env[key] = saved[key];
      }
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}
