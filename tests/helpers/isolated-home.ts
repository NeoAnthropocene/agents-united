import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll } from 'vitest';

/**
 * Points the home folder at an empty one for a whole suite. An install with the Antigravity native lane reads the server names of
 * `~/.gemini/config/mcp_config.json` (ADR 0138, point 1a), so without this the file of whoever runs the suite would decide what gets written.
 * Call it at the top of the file, before any other hook.
 */
export function isolateHome(): void {
  const saved: Record<string, string | undefined> = {};
  let home = '';
  beforeAll(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'au-home-'));
    for (const key of ['HOME', 'USERPROFILE']) {
      saved[key] = process.env[key];
      process.env[key] = home;
    }
    // The installed plugins of Claude Code are read from this folder when it is set, whatever the home folder is.
    saved.CLAUDE_CONFIG_DIR = process.env.CLAUDE_CONFIG_DIR;
    delete process.env.CLAUDE_CONFIG_DIR;
  });
  afterAll(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(home, { recursive: true, force: true });
  });
}
