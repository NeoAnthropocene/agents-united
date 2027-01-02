/**
 * ADR 0156 — what `--session-guard` means for the Codex package: whether its guard against destructive commands holds in every
 * session. Codex has one place for it, so Claude Code's `local` and `user` do not reach it.
 */
export type SessionGuardFlag = 'project' | 'local' | 'user' | boolean | undefined;

export const CODEX_PLACE_REFUSAL = 'The places local and user exist for Claude Code only; for Codex write --session-guard.';
export const CODEX_LEFT_AS_IS = `The Codex install was left as it is. ${CODEX_PLACE_REFUSAL}`;

const claudeOnlyPlace = (flag: SessionGuardFlag): boolean => flag === 'local' || flag === 'user';

/** The value for `InstallOptions.sessionGuard` of the Codex install; undefined keeps what it records. */
export function codexGuardOption(flag: SessionGuardFlag): 'project' | false | undefined {
  if (flag === true || flag === 'project') return 'project';
  return flag === false ? false : undefined;
}

/**
 * For `update`. `codex`: this project has the native Codex package; `others`: there is an install beside it; `targets`: what -t named.
 * `refuse` stops the command, `note` is said while the other installs take the flag.
 */
export function codexUpdateGuard(
  flag: SessionGuardFlag,
  here: { codex: boolean; others: boolean; targets?: readonly string[] },
): { refuse?: string; note?: string } {
  if (!claudeOnlyPlace(flag) || !here.codex || (here.targets && !here.targets.includes('codex'))) return {};
  const onlyCodex = !here.others || here.targets?.every(target => target === 'codex') === true;
  return onlyCodex ? { refuse: CODEX_PLACE_REFUSAL } : { note: CODEX_LEFT_AS_IS };
}

/** The Guard line of the install plan. `blocked`: Codex takes no hooks of ours here, so the line says nothing about what they stop. */
export const codexGuardPlanLine = (everySession: boolean, blocked = false): string => {
  if (blocked) return `${everySession ? 'on' : 'off'}: but Codex takes no hooks of ours here, see the notes after the install`;
  return everySession
    ? 'on: destructive commands are held in every Codex session in this project'
    : 'off: our specialists and our lead are held all the same';
};
