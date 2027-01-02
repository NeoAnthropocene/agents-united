/**
 * ADR 0156 — does Codex trust our guard? Codex's own app server is asked for the hooks of the project. Nothing of its answer is
 * printed, logged or put into an error: only one of the words of `CodexGuardTrust` leaves this file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { CODEX_GUARD_COMMAND, CODEX_GUARD_HOOK } from './codex-guard-entry.js';
import { codexGuardEntries, codexHooksFileOf } from './codex-guard-install.js';
import { ownPackageVersion } from './package-version.js';
import { runWatchedProcess, type OutputStream, type ProcessInput, type WatchedRunner } from './process-runner.js';
import type { CodexGuardTrust } from './types.js';

const TIMEOUT_MS = 5000;
const LINE_LIMIT = 1_000_000;
/** For the question only, never for the session: it keeps the app server from syncing plugins over the network. */
const QUESTION = ['-c', 'features.plugins=false', 'app-server'];

const record = (value: unknown): Record<string, unknown> | undefined =>
  (value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined);
/** An absolute path as the disk writes it, with its case of letters; undefined for any other path and for what is not there. */
const realPath = (file: string): string | undefined => {
  try {
    return path.isAbsolute(file) ? fs.realpathSync.native(file) : undefined;
  } catch {
    return undefined;
  }
};

export interface CodexAsked {
  /** The folder that was asked for. */
  root: string;
  /** The project's config.toml switches hooks off. */
  off: boolean;
  /** How often the hooks file that Codex reads here holds our guard as we install it; 0 where it does not. */
  entries: number;
  /** Is `sourcePath` the hooks.json that belongs to this project? */
  ours: (sourcePath: string) => boolean;
}

/** The result of `hooks/list`, judged. An entry that is not exactly as we install it is not ours. */
export function judgeCodexHooks(result: unknown, { root, off, entries, ours }: CodexAsked): CodexGuardTrust {
  const data = record(result)?.data;
  if (!Array.isArray(data) || data.length !== 1) return 'unknown';
  const item = record(data[0]);
  if (!item || typeof item.cwd !== 'string' || !Array.isArray(item.hooks)) return 'unknown';
  const answered = realPath(item.cwd);
  if (answered === undefined || answered !== realPath(root)) return 'unknown';
  const found: { enabled: boolean; trust: string }[] = [];
  for (const entry of item.hooks as unknown[]) {
    const hook = record(entry);
    if (!hook) return 'unknown';
    // A hook of another kind has no command.
    if (hook.command === undefined || hook.command === null) continue;
    if (typeof hook.command !== 'string') return 'unknown';
    if (hook.command !== CODEX_GUARD_COMMAND) continue;
    const { source, eventName, handlerType, matcher, sourcePath, enabled, trustStatus } = hook;
    if (typeof source !== 'string' || typeof eventName !== 'string' || typeof handlerType !== 'string' || typeof sourcePath !== 'string'
      || typeof trustStatus !== 'string' || typeof enabled !== 'boolean' || (matcher !== undefined && matcher !== null && typeof matcher !== 'string')) return 'unknown';
    if (source !== 'project' || eventName !== 'preToolUse' || handlerType !== 'command' || matcher !== CODEX_GUARD_HOOK.group.matcher) continue;
    if (ours(sourcePath)) found.push({ enabled, trust: trustStatus });
  }
  // Where ours is not listed, an error of Codex can be the reason: the answer says nothing then.
  if (found.length === 0 && item.errors !== undefined && !(Array.isArray(item.errors) && item.errors.length === 0)) return 'unknown';
  const words = found.filter(one => one.enabled).map(one => one.trust);
  if (words.some(word => !['trusted', 'managed', 'untrusted', 'modified'].includes(word))) return 'unknown';
  if (found.length === 0 && off) return 'off';
  if (entries === 0) return 'changed';
  if (found.length === 0) return 'missing';
  // The file holds more or fewer of ours than Codex speaks of: what it says about the rest is not known.
  if (found.length !== entries) return 'unknown';
  if (words.length === 0) return 'off';
  return words.every(word => word === 'trusted' || word === 'managed') ? 'trusted' : 'untrusted';
}

/** Asks the program of the session. Anything that is not a complete, well-formed answer in time is `unknown`. It never throws. */
export async function askCodexTrust(
  program: { executable: string; prefixArgs: string[] },
  options: { root: string; off: boolean; timeoutMs?: number; watched?: WatchedRunner },
): Promise<CodexGuardTrust> {
  const { root, off } = options;
  let input: ProcessInput | undefined;
  /** The id whose answer is due; 3 after both. */
  let due = 1;
  let broken = false;
  /** The time limit passed: what comes now is not read. An answer that came complete before it counts. */
  let late = false;
  let answer: Record<string, unknown> | undefined;
  const send = (message: object): void => input?.send(JSON.stringify(message));
  const giveUp = (): void => {
    broken = true;
    input?.end();
  };
  const read = (line: string, from: OutputStream): void => {
    if (from !== 'stdout' || broken || late) return;
    let message: Record<string, unknown> | undefined;
    try {
      message = record(JSON.parse(line));
    } catch {
      return;
    }
    // What has a method is a notification or a request of the server.
    if (!message || 'method' in message || (message.id !== 1 && message.id !== 2)) return;
    const result = 'error' in message ? undefined : record(message.result);
    if (!result || message.id !== due) return giveUp();
    due += 1;
    if (message.id === 1) {
      send({ method: 'initialized' });
      send({ id: 2, method: 'hooks/list', params: { cwds: [root] } });
    } else {
      answer = result;
      input?.end();
    }
  };

  // How the program ends does not matter: an answer that came complete counts also when it then had to be killed.
  await (options.watched ?? runWatchedProcess)(program.executable, [...program.prefixArgs, ...QUESTION], {
    cwd: root,
    timeoutMs: options.timeoutMs ?? TIMEOUT_MS,
    graceMs: 500,
    killGroup: true,
    onLine: read,
    lineLimit: { length: LINE_LIMIT, over: from => { if (from === 'stdout' && !late) giveUp(); } },
    onTimeout: () => {
      late = true;
    },
    converse: given => {
      input = given;
      send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'agents-universe', title: null, version: ownPackageVersion() } } });
    },
  });
  if (broken || !answer) return 'unknown';
  const hooksFile = await codexHooksFileOf(root);
  // The answer names no `onFailure`, and a changed entry can be trusted again: only the file tells that ours is unchanged.
  const entries = hooksFile === undefined ? 0 : await codexGuardEntries(hooksFile);
  const expected = hooksFile === undefined ? undefined : realPath(hooksFile);
  return judgeCodexHooks(answer, { root, off, entries, ours: file => expected !== undefined && realPath(file) === expected });
}
