import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterAll, beforeAll } from 'vitest';
import { CODEX_GUARD_FILE, CODEX_GUARD_MARKER, CODEX_HOOKS_FILE } from '../../src/core/codex-guard-entry.js';

export { CODEX_GUARD_FILE, CODEX_GUARD_MARKER, CODEX_HOOKS_FILE };

/** A hooks.json of the user's, with its own layout, which has to stay as it is. */
export const USER_HOOKS = `{
    "hooks": {
        "PreToolUse": [
            { "matcher": "Bash",   "hooks": [ { "type": "command", "command": "echo mine" } ] }
        ],
        "Stop": [{"hooks":[{"type":"command","command":"echo done"}]}]
    }
}
`;

/** The registry as an earlier release could have had it: another text of the guard script. */
export function useOlderGuard(): { registry: string } {
  const box = { registry: '' };
  let temp = '';
  beforeAll(async () => {
    temp = await fs.mkdtemp(path.join(os.tmpdir(), 'au-older-guard-'));
    box.registry = path.join(temp, 'registry');
    await fs.copy(path.resolve('registry'), box.registry);
    await fs.appendFile(path.join(box.registry, 'hosts/codex/hooks/agents-universe-guard.cjs'), '\n// an earlier release\n');
  }, 120_000);
  afterAll(async () => { await fs.remove(temp); });
  return box;
}
