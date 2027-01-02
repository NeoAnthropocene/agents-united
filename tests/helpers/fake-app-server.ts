import { CODEX_GUARD_COMMAND } from '../../src/core/codex-guard-entry.js';

/** Our entry as Codex lists it; `sourcePath` is filled in by the server from the folder that it was started in. */
export const OUR_HOOK = {
  command: CODEX_GUARD_COMMAND, source: 'project', eventName: 'preToolUse', handlerType: 'command', matcher: '*', enabled: true, trustStatus: 'trusted',
} as const;

/**
 * The source of a fake `codex app-server`: it answers `initialize` and `hooks/list` as Codex does and ends when its input closes.
 * One entry a change, each our entry with these fields over it.
 */
export const fakeAppServer = (changes: readonly Record<string, unknown>[] = [{}]): string => [
  "const path = require('node:path');",
  `const ours = ${JSON.stringify(OUR_HOOK)};`,
  `const changes = ${JSON.stringify(changes)};`,
  "const say = message => process.stdout.write(JSON.stringify(message) + '\\n');",
  "require('node:readline').createInterface({ input: process.stdin }).on('line', line => {",
  '  const { id, method, params } = JSON.parse(line);',
  "  if (method === 'initialize') say({ id, result: {} });",
  "  if (method !== 'hooks/list') return;",
  "  const sourcePath = path.join(process.cwd(), '.codex', 'hooks.json');",
  '  const hooks = changes.map(change => ({ ...ours, sourcePath, ...change }));',
  '  say({ id, result: { data: [{ cwd: params.cwds[0], hooks, warnings: [], errors: [] }] } });',
  '});',
  '',
].join('\n');
