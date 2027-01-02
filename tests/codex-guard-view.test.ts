import { describe, expect, it } from 'vitest';
import {
  CODEX_SCRIPT_CHANGED, CODEX_TRUST_AGAIN, codexConfigNotes, codexGuardDoctorLine, codexGuardTrustText,
} from '../src/core/codex-guard-view.js';
import type { CodexGuardState } from '../src/core/types.js';

const STATES: CodexGuardState[] = ['healthy', 'not-installed', 'script-changed', 'script-missing', 'script-blocked', 'script-link', 'entry-edited', 'entry-missing', 'entry-elsewhere', 'entry-doubled', 'unreadable', 'script-unfinished'];

describe('what the user reads about the Codex guards', () => {
  it('says in each healthy line which of the two is on', () => {
    expect(codexGuardDoctorLine('healthy', false)).toBe('Codex guards: installed and unchanged. The rules against destructive commands hold for our four specialists and for a session with our lead. code-reviewer and repo-index also only read. Codex runs them only after you trust them, which this command cannot see. Look in Codex under /hooks.');
    expect(codexGuardDoctorLine('healthy', true)).toBe('Codex guards: installed and unchanged. The one against destructive commands holds in every Codex session in this project. code-reviewer and repo-index only read, and starting further agents is limited for our specialists and our lead. Codex runs them only after you trust them, which this command cannot see. Look in Codex under /hooks.');
  });

  it('has a line of its own for each state, and never claims that a guard runs', () => {
    const all = STATES.flatMap(state => [codexGuardDoctorLine(state, false), codexGuardDoctorLine(state, true)]);
    expect(new Set(STATES.map(state => codexGuardDoctorLine(state, false))).size).toBe(STATES.length);
    const other = [...codexGuardTrustText(false), ...codexGuardTrustText(true), CODEX_SCRIPT_CHANGED, CODEX_TRUST_AGAIN, ...codexConfigNotes({ holds: true, off: true })];
    for (const line of [...all, ...other]) expect(line).not.toMatch(/\b(works|active)\b/i);
  });

  it('gives the command that repairs', () => {
    expect(codexGuardDoctorLine('script-changed', false)).toContain('agents update software-engineering -t codex --force');
    expect(codexGuardDoctorLine('script-missing', false)).toMatch(/refuses every tool call here\. Run: agents update software-engineering$/);
    expect(codexGuardDoctorLine('entry-missing', false)).toMatch(/no guard of ours\. Run: agents update software-engineering$/);
    expect(codexGuardDoctorLine('entry-edited', false)).toContain('left as it is');
  });

  it.each([[false, 'our four specialists and for a session with our lead'], [true, 'every Codex session in this project']])('says how to trust them (every session: %s)', (every, scope) => {
    const text = codexGuardTrustText(every).join(' ');
    expect(text).toContain('The guards run only after you trust them: start codex here, choose "Review hooks" and trust the entry that names agents-universe-guard.');
    expect(text).toContain(scope);
    expect(text).toContain('Do not choose "Trust all": that also trusts hooks we did not write.');
  });

  it('says what an update and a removal leave to trust', () => {
    expect(CODEX_SCRIPT_CHANGED).toContain('does not ask you again');
    expect(CODEX_TRUST_AGAIN).toBe('Codex may ask you to trust again the hooks that stood after ours in .codex/hooks.json.');
  });

  it('speaks of the project\'s config.toml only where it matters', () => {
    expect(codexConfigNotes({ holds: false, off: false })).toEqual([]);
    expect(codexConfigNotes({ holds: true, off: false })).toEqual(['Your .codex/config.toml holds hooks too. Codex loads both and shows a warning at startup.']);
    expect(codexConfigNotes({ holds: false, off: true })).toEqual(['Your .codex/config.toml switches hooks off, so Codex runs no guard of ours.']);
  });
});
