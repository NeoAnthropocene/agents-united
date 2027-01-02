import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** ADR 0156, amendment "the guards": what the role texts, the lead and the guides say about the Codex guards. */

const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const between = (text: string, from: string, to: RegExp): string => {
  const start = text.indexOf(from);
  expect(start, `missing: ${from}`).toBeGreaterThanOrEqual(0);
  const rest = text.slice(start + from.length);
  const end = rest.search(to);
  return end === -1 ? rest : rest.slice(0, end);
};

const lead = read('registry/hosts/codex/skills/software-engineering-lead/SKILL.md');
const role = (name: string): string => read(`registry/hosts/codex/agents/${name}.md`);
const WRITERS = ['backend-architect', 'frontend-architect'];
const READERS = ['code-reviewer', 'repo-index'];

const REFUSES = 'Once the user has trusted it, a guard refuses common forms of a forced push, a production deploy, a `.env` write and other destructive commands.';
const LIMIT = 'The guard is no full lock; a reviewer\'s commands are checked against a list.';
const REPAIR = 'run `agents update software-engineering -t codex --force`, or `agents remove software-engineering -t codex --force` (edited files are saved first). Then start Codex again.';

describe('the Codex texts about the guards', () => {
  it('no longer say that there is no guard', () => {
    for (const text of [lead, ...[...WRITERS, ...READERS].map(role)]) expect(text).not.toMatch(/no guard/i);
  });

  it('give the lead and the writing specialists one wording for what is refused', () => {
    for (const text of [lead, ...WRITERS.map(role)]) expect(text).toContain(REFUSES);
    for (const text of WRITERS.map(role)) expect(text).toMatch(/Keep these rules yourself too/);
  });

  it('tell every role to report a refusal and to take no other way', () => {
    for (const name of [...WRITERS, ...READERS]) {
      expect(role(name), name).toContain('When a guard, a sandbox or an approval refuses an action, report it. Do not reach the same result another way.');
    }
    expect(lead).toContain('When a guard, a sandbox, an approval or the user refuses an action, report it to the user. Do not reach the same result with another command or tool.');
  });

  it.each(READERS)('%s: names the list of readers and sends tests and scripts to the lead', name => {
    const text = role(name);
    for (const reader of ['rg', 'cat', 'sed -n', 'Get-Content', 'Select-String']) expect(text, reader).toContain(`\`${reader}\``);
    expect(text).toContain('one simple reader per step, joined by pipes');
    expect(text).toMatch(/refuses tests and scripts[^\n]*`Open items`[^\n]*lead/);
    expect(text).toContain(LIMIT);
  });

  it('keep the line the guard searches for, and say how the lead starts and what the user has to trust', () => {
    expect(lead.split('\n')).toContain('- Loading this Skill makes this session the lead until the user ends it. It holds for every later message too, not only the first. The user starts it by naming `$software-engineering-lead` in the first message.');
    expect(lead).toContain('refuses a start without a role or as `default`, `worker` or `explorer`');
    expect(lead).toContain('The guards run only after the user has trusted them, and you cannot see whether they did. Tell them once: in Codex, open `/hooks` and check that the entry that names agents-universe-guard is trusted.');
    expect(lead).toContain(LIMIT);
  });

  it('harnesses.md: the chapter of the native package says how to trust, switch, remove and repair', () => {
    const chapter = between(read('docs/harnesses.md'), '\n### The native Codex package\n', /\n## /);
    expect(chapter).not.toMatch(/no guard is installed/i);
    expect(chapter.split(LIMIT.replace('\'', '\''))).toHaveLength(2);
    for (const words of ['"Review hooks"', 'agents-universe-guard', 'Not "Trust all"', '--session-guard', '--no-session-guard', '`/hooks`', 'agents remove', 'Node has to be on the PATH',
      'the two read-only ones included, only tests show', 'Never commit `.codex/hooks.json` without `.codex/hooks/`']) expect(chapter, words).toContain(words);
  });

  it('harnesses.md: the repair names Codex, and says what holds in a worktree, who is held, and what an update does', () => {
    const chapter = between(read('docs/harnesses.md'), '\n### The native Codex package\n', /\n## /);
    for (const words of [REPAIR, 'Check that Node is on the PATH', 'Codex takes the entry from the main checkout', 'that copy runs, with its own switch',
      'a session that only reads that file counts too', 'a role of yours with one of the four names is held too', 'with `.codex/.agents-universe/`', '`.agents/skills/`',
      'leaves that script, repairs everything else, does not change the switch and says so', 'takes over an unchanged script of the same version and keeps its switch']) expect(chapter, words).toContain(words);
    expect(chapter).not.toMatch(/`agents remove software-engineering`/);
  });

  it('harnesses.md and ADR 0156: which of two installs counts, new work for an agent, and connected resources', () => {
    const chapter = between(read('docs/harnesses.md'), '\n### The native Codex package\n', /\n## /);
    const amendment = between(read('docs/adr/0156-codex-gets-a-native-package.md'), '\n## Amendment, 2027-01-02: the guards\n', /\n## /);
    for (const words of ['the script and the switch of the top folder count', 'Starting an agent or giving one new work', 'resources of connected services']) expect(chapter, words).toContain(words);
    for (const words of ['the script of the top folder counts', 'give no agent new work', 'resources of connected services']) expect(amendment, words).toContain(words);
  });

  it('harnesses.md: what --force, a plain update and remove do with the entry and a cut-off script', () => {
    const chapter = between(read('docs/harnesses.md'), '\n### The native Codex package\n', /\n## /);
    for (const words of ['puts our one entry at the end of `PreToolUse`', 'A cut-off script of ours is written again by a plain `agents update`',
      'a command that still names our script is pointed out']) expect(chapter, words).toContain(words);
  });

  it('cli.md: the two session guard switches for Codex', () => {
    const add = between(read('docs/cli.md'), '\n## agents add\n', /\n## /);
    const codex = add.split('\n').find(line => line.startsWith('**The session guard for Codex**')) ?? '';
    for (const words of ['--session-guard', '--no-session-guard', '`-y` alone leaves it off', '`local` and `user`', '(harnesses.md#the-codex-guards)',
      'a session that only reads that file counts too', 'one of the four names']) expect(codex, words).toContain(words);
    expect(add).toContain('\n**The session guard for Claude Code** adds entries to a settings file');
  });

  it('ADR 0156 holds the amendment on the guards, and its open point about inline hooks is decided', () => {
    const adr = read('docs/adr/0156-codex-gets-a-native-package.md');
    const amendment = between(adr, '\n## Amendment, 2027-01-02: the guards\n', /\n## /);
    expect(amendment.trim().split('\n').length).toBeLessThanOrEqual(35);
    for (const words of ['Merging it is the maintainer\'s acceptance.', '2027-01-02-codex-0.180.0-guards.md', 'so only tests show those rules', 'rust-v0.180.0', 'codex-rs/hooks/src/engine/discovery.rs',
      'codex-rs/config/src/loader/worktree_hooks_tests.rs', 'config.toml', 'ADR 0155', REPAIR, 'where nobody changed it since', 'that copy runs, with its own switch']) expect(amendment, words).toContain(words);
    expect(between(adr, '\n**Open:**\n', /\n## /)).not.toContain('hooks inline');
  });
});
