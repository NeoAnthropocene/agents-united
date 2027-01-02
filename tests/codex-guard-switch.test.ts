import { describe, expect, it } from 'vitest';
import {
  CODEX_LEFT_AS_IS, CODEX_PLACE_REFUSAL, codexGuardOption, codexGuardPlanLine, codexUpdateGuard, type SessionGuardFlag,
} from '../src/core/codex-guard-switch.js';

describe('the switch of the Codex guard', () => {
  it.each<[SessionGuardFlag, 'project' | false | undefined]>([
    [true, 'project'], ['project', 'project'], [false, false], [undefined, undefined], ['local', undefined], ['user', undefined],
  ])('takes %j as %j', (flag, expected) => {
    expect(codexGuardOption(flag)).toBe(expected);
  });

  it('says in one sentence that local and user are Claude Code\'s', () => {
    expect(CODEX_PLACE_REFUSAL).toBe('The places local and user exist for Claude Code only; for Codex write --session-guard.');
    expect(CODEX_LEFT_AS_IS).toBe('The Codex guard switch was left as it is: local and user are places of Claude Code.');
  });

  it.each(['local', 'user'] as const)('%s stops where Codex is all there is, or all that -t names', flag => {
    expect(codexUpdateGuard(flag, { codex: true, others: false })).toEqual({ refuse: CODEX_PLACE_REFUSAL });
    expect(codexUpdateGuard(flag, { codex: true, others: true, targets: ['codex'] })).toEqual({ refuse: CODEX_PLACE_REFUSAL });
  });

  it.each(['local', 'user'] as const)('%s goes to Claude Code beside Codex, with one line about Codex', flag => {
    expect(codexUpdateGuard(flag, { codex: true, others: true })).toEqual({ note: CODEX_LEFT_AS_IS });
    expect(codexUpdateGuard(flag, { codex: true, others: true, targets: ['claude', 'codex'] })).toEqual({ note: CODEX_LEFT_AS_IS });
  });

  it('says nothing where -t leaves Codex out, or there is no Codex install', () => {
    expect(codexUpdateGuard('local', { codex: true, others: true, targets: ['claude'] })).toEqual({});
    expect(codexUpdateGuard('local', { codex: false, others: true })).toEqual({});
    expect(codexUpdateGuard('local', { codex: false, others: false, targets: ['codex'] })).toEqual({});
  });

  it.each([true, 'project', false, undefined] as const)('lets %j through', flag => {
    expect(codexUpdateGuard(flag, { codex: true, others: false })).toEqual({});
  });

  it('shows the choice in the install plan', () => {
    expect(codexGuardPlanLine(true)).toBe('on: destructive commands are held in every Codex session in this project');
    expect(codexGuardPlanLine(false)).toBe('off: our specialists and our lead are held all the same');
  });
});
