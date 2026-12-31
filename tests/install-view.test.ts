import { describe, expect, it } from 'vitest';
import {
  renderInstallResult, renderRemovePlan, renderUpdatePlan, renderUpdateResult,
  type InstallResultInput, type RemovePlanInput, type UpdateResultInput,
} from '../src/core/install-view.js';

/** The add, remove and update screens as pure functions: data in, lines out. */

const full: InstallResultInput = {
  title: 'Software Engineering Team', name: 'software-engineering', kind: 'bundle', scope: 'project',
  lead: 'orchestrator-engineering', team: ['backend-architect', 'frontend-architect', 'code-reviewer', 'repo-index'],
  skills: 41, workflows: ['planning', 'build', 'test', 'review', 'git', 'diagnose', 'cleanup', 'spec', 'implement'].map(name => `workflow-${name}`), files: [{ folder: '.claude/', count: 207 }], guard: { state: 'on', reach: 'project' },
  start: 'agents start software-engineering', reload: ['/reload-skills'], mcpMissing: 6, connect: true, dynamicWorkflows: ['workflow-build', 'workflow-diagnose', 'workflow-test'], notes: [],
  width: 77, color: false,
};

const bare: InstallResultInput = {
  title: 'x', name: 'tdd', kind: 'item', scope: 'project', team: [], skills: 0, workflows: [], files: [],
  reload: [], mcpMissing: 0, dynamicWorkflows: [], notes: [], width: 77, color: false,
};

const result = (changes: Partial<InstallResultInput> = {}) => renderInstallResult({ ...full, ...changes });
const text = (changes: Partial<InstallResultInput> = {}): string => result(changes).lines.join('\n');
/** The same words whatever the width. */
const flat = (lines: readonly string[]): string => lines.join(' ').replace(/ +/g, ' ');

const removePlan: RemovePlanInput = {
  title: 'Software Engineering Team', scope: 'project', deleted: 412, kept: 30, owners: ['Product Design Team'],
  edited: ['.claude/agents/code-reviewer.md'], listAll: 'agents remove software-engineering --dry-run', width: 77, color: false,
};

const updated: UpdateResultInput = {
  items: [{ title: 'Software Engineering Team', version: '1.0.0', scope: 'project' }],
  files: [{ folder: '.claude/', count: 207 }], notes: [], width: 77, color: false,
};

const paths = (count: number): string[] => Array.from({ length: count }, (_, i) => `.claude/skills/skill-${i + 1}/SKILL.md`);

function wellFormed(lines: readonly string[]): void {
  expect(lines[0]).not.toBe('');
  expect(lines.at(-1)).not.toBe('');
  expect(lines.join('\n')).not.toContain('\n\n\n');
  expect(lines.join('\n')).not.toContain('\u001b');
  expect(lines.join('\n')).not.toContain('\u00a0');
}

/** A line over the width is a single command or path, with at most its indent. */
function fits(lines: readonly string[], width: number, whole: readonly string[] = []): void {
  for (const line of lines.filter(entry => entry.length > width)) expect(whole).toContain(line.trim());
}

describe('the result of add', () => {
  it('the full example', () => {
    const { heading, lines } = result();
    expect(heading).toBe('Installed in this project');
    expect(lines).toEqual([
      'Software Engineering Team',
      'Lead      orchestrator-engineering',
      'Team      backend-architect, frontend-architect, code-reviewer, repo-index',
      'Skills    41',
      'Workflows 9: planning, build, test, review and 5 more: agents doctor',
      'Files     207 in .claude/',
      'Guard     on: blocks git push --force, .env writes and vercel --prod in this',
      '          project, and holds each lead to its team',
      '',
      'Next step',
      'agents start software-engineering',
      'or in an open Claude session: /reload-skills',
      '',
      'Optional',
      '6 MCP servers give some roles more tools.',
      'Add them: agents connect',
      '/workflow-build, /workflow-diagnose and /workflow-test exist only while',
      '"Dynamic workflows" is on in Claude Code. Claude Pro starts with it off: turn',
      'it on in /config. Until then these commands are missing. To have them as',
      'Skills instead: agents update --no-native',
    ]);
  });

  it.each([57, 77, 97])('fits width %i and keeps every command whole', width => {
    const { lines } = result({ width });
    wellFormed(lines);
    fits(lines, width);
    for (const command of ['git push --force', 'vercel --prod', 'agents start software-engineering', 'agents connect']) {
      expect(lines.some(line => line.includes(command))).toBe(true);
    }
    expect(flat(lines)).toContain('on: blocks git push --force, .env writes and vercel --prod in this project, and holds each lead to its team');
  });

  it('the team wraps in the value column', () => {
    expect(text({ width: 57 })).toContain('Team      backend-architect, frontend-architect,\n          code-reviewer, repo-index');
  });

  it('sections without content are left out', () => {
    const { lines } = renderInstallResult(bare);
    expect(lines).toEqual(['tdd']);
    const some = result({ mcpMissing: 0, dynamicWorkflows: [], start: undefined, reload: [] }).lines;
    wellFormed(some);
    expect(some.join('\n')).not.toMatch(/Next step|Optional|Good to know/);
  });

  it('one and many', () => {
    const one = text({ mcpMissing: 1, dynamicWorkflows: ['workflow-build'], skills: 1, workflows: ['workflow-build'], files: [{ folder: '.claude/', count: 1 }] });
    expect(one).toContain('1 MCP server gives some roles more tools.');
    expect(flat(one.split('\n'))).toContain('/workflow-build exists only while');
    expect(one).toContain('Skills    1\nWorkflows 1: build\n');
    expect(one).toContain('Files     1 in .claude/');
    const two = text({ workflows: [], files: [{ folder: '.claude/', count: 2 }, { folder: '.agents/', count: 3 }] });
    expect(two).toContain('Skills    41\n');
    expect(two).toContain('Files     2 in .claude/, 3 in .agents/');
    expect(two).toContain('6 MCP servers give ');
  });

  it('a department lists all its Bundles in place of lead and team', () => {
    const bundles = Array.from({ length: 10 }, (_, i) => `Team Number ${i + 1}`);
    const { lines } = result({ kind: 'department', title: 'Engineering', lead: undefined, team: [], bundles });
    expect(lines.join('\n')).not.toMatch(/^(Lead|Team {2})/m);
    expect(lines.join('\n')).toMatch(/^Bundles   Team Number 1,/m);
    expect(flat(lines)).toContain(bundles.join(', '));
    fits(lines, 77);
  });

  it('a single item: its name, and only the reload line when it cannot be started', () => {
    const { lines } = renderInstallResult({ ...bare, skills: 1, files: [{ folder: '.claude/', count: 1 }], reload: ['/reload-skills'] });
    expect(lines).toEqual(['tdd', 'Skills    1', 'Files     1 in .claude/', '', 'Next step', 'In an open Claude session: /reload-skills']);
  });

  it('a team of more than 8 is cut', () => {
    const team = Array.from({ length: 11 }, (_, i) => `role-${i + 1}`);
    const out = flat(result({ team }).lines);
    expect(out).toContain('role-7, role-8 and 3 more');
    expect(out).not.toContain('role-9');
    expect(flat(result({ team: team.slice(0, 8) }).lines)).not.toContain('more, ');
  });

  it('an organisation Bundle: Agent Team, guard off, things not found', () => {
    const { lines } = result({ agentTeam: true, guard: { state: 'off', reach: 'project' }, missing: ['github', 'figma'], width: 90 });
    const out = flat(lines);
    expect(out).toContain('Guard off. Turn it on: agents update software-engineering --session-guard');
    expect(out).toContain('It runs as an Agent Team: the session guard is the only guard its teammates get.');
    expect(out).toContain('Optional 6 MCP servers give some roles more tools.');
    expect(out).toContain('Not found yet: github, figma. The team works without them, with fewer tools.');
    expect(lines.findIndex(line => line.includes('Agent Team'))).toBeGreaterThan(lines.findIndex(line => line.startsWith('Guard')));
    fits(lines, 90);
  });

  it('the home folder, with -g in the command and a guard over all sessions', () => {
    const off = result({ scope: 'global', guard: { state: 'off', reach: 'home' }, width: 40 });
    expect(off.heading).toBe('Installed in your home folder');
    const command = 'agents update software-engineering --session-guard -g';
    expect(off.lines.map(line => line.trim())).toContain(command);
    fits(off.lines, 40, [command]);
    expect(flat(result({ scope: 'global', guard: { state: 'on', reach: 'home' } }).lines)).toContain('vercel --prod in all your Claude sessions, and holds');
  });

  it('notes stand last under Good to know, wrapped, with commands whole', () => {
    const note = 'A role file does not limit a headless run. Turn the guard on with agents update software-engineering --session-guard when you run it that way.';
    for (const width of [40, 57]) {
      const { lines } = result({ notes: [note, 'Second paragraph.'], width });
      wellFormed(lines);
      expect(flat(lines.slice(lines.indexOf('Good to know') + 1))).toContain(`${note} Second paragraph.`);
      const command = 'agents update software-engineering --session-guard';
      expect(lines.some(line => line.includes(command))).toBe(true);
      fits(lines, width, [command]);
    }
  });

  it('a command with a name and no option stays whole in a note', () => {
    const command = 'agents start software-engineering';
    const { lines } = result({ notes: [`Open a new window and then type ${command} there.`], width: 50 });
    expect(lines.slice(lines.indexOf('Good to know')).some(line => line.includes(command))).toBe(true);
  });

  it('colour adds codes and no words', () => {
    const coloured = text({ color: true });
    expect(coloured).toContain('\u001b[');
    expect(coloured.replace(/\u001b\[\d+m/g, '')).toBe(text());
  });
});

describe('the plan of remove', () => {
  it('what goes, what stays, what is saved, and the question', () => {
    const { lines, question } = renderRemovePlan({ ...removePlan, width: 100 });
    expect(lines).toEqual([
      '412 files will be deleted in this project.',
      '30 files stay: they also belong to Product Design Team.',
      'You edited 1 of these files. A copy is saved first under .agents-universe-backup/:',
      '  .claude/agents/code-reviewer.md',
    ]);
    expect(question).toBe('Remove Software Engineering Team from this project?');
  });

  it('one and none, in the home folder', () => {
    const { lines, question } = renderRemovePlan({ ...removePlan, scope: 'global', deleted: 1, kept: 1, edited: [] });
    expect(lines).toEqual(['1 file will be deleted in your home folder.', '1 file stays: it also belongs to Product Design Team.']);
    expect(question).toBe('Remove Software Engineering Team from your home folder?');
    expect(renderRemovePlan({ ...removePlan, deleted: 2, kept: 0, owners: [], edited: [] }).lines).toEqual(['2 files will be deleted in this project.']);
  });

  it('shows at most 10 edited files and says how to list all', () => {
    const { lines } = renderRemovePlan({ ...removePlan, edited: paths(13) });
    expect(flat(lines)).toContain('You edited 13 of these files. A copy of each is saved first');
    expect(lines.filter(line => line.startsWith('  .claude/'))).toHaveLength(10);
    expect(flat(lines)).toContain('and 3 more (agents remove software-engineering --dry-run lists all)');
    expect(lines.some(line => line.includes(removePlan.listAll))).toBe(true);
    wellFormed(lines);
  });

  it('a long path stands whole on its own line', () => {
    const long = `.claude/skills/${'very-long-name-'.repeat(8)}end/SKILL.md`;
    const { lines } = renderRemovePlan({ ...removePlan, edited: [long], width: 40 });
    expect(lines).toContain(`  ${long}`);
    fits(lines, 40, [long]);
  });
});

describe('the plan of update', () => {
  it('two files', () => {
    const { lines, question } = renderUpdatePlan({ edited: paths(2), listAll: 'agents update --dry-run', width: 57, color: false });
    expect(flat(lines)).toContain('You edited 2 files that this update replaces. A copy of each is saved first under .agents-universe-backup/:');
    expect(lines.slice(-2)).toEqual(paths(2).map(path => `  ${path}`));
    expect(question).toBe('Replace them with the shipped text?');
    fits(lines, 57);
  });

  it('one file', () => {
    const { lines, question } = renderUpdatePlan({ edited: paths(1), listAll: 'agents update --dry-run', width: 77, color: false });
    expect(flat(lines)).toContain('You edited 1 file that this update replaces. A copy is saved first');
    expect(question).toBe('Replace it with the shipped text?');
  });

  it('more than 10', () => {
    const { lines } = renderUpdatePlan({ edited: paths(12), listAll: 'agents update --dry-run', width: 77, color: false });
    expect(lines.at(-1)).toBe('  and 2 more (agents update --dry-run lists all)');
  });
});

describe('the result of update', () => {
  it('in this project', () => {
    const { heading, lines } = renderUpdateResult(updated);
    expect(heading).toBe('Updated in this project');
    expect(lines).toEqual(['Software Engineering Team  1.0.0', 'Files     207 in .claude/']);
  });

  it('in the home folder, with notes', () => {
    const { heading, lines } = renderUpdateResult({
      ...updated, items: [{ title: 'Product Design Team', version: '1.2.0', scope: 'global' }], notes: ['Restart Claude Code.'],
    });
    expect(heading).toBe('Updated in your home folder');
    expect(lines).toEqual(['Product Design Team  1.2.0', 'Files     207 in .claude/', '', 'Good to know', 'Restart Claude Code.']);
  });

  it('in both: each line says where', () => {
    const items = [...updated.items, { title: 'Product Design Team', version: '1.2.0', scope: 'global' as const }];
    const { heading, lines } = renderUpdateResult({ ...updated, items, files: [] });
    expect(heading).toBe('Updated');
    expect(lines).toEqual(['Software Engineering Team  1.0.0  in this project', 'Product Design Team  1.2.0  in your home folder']);
    const narrow = renderUpdateResult({ ...updated, items, width: 40 }).lines;
    wellFormed(narrow);
    fits(narrow, 40);
  });
});

describe('required MCP servers that were not found', () => {
  it.each([[true, 'agents connect'], [false, 'agents doctor --host claude']])('names the way to their commands once (Claude Code install: %s)', (connect, command) => {
    const count = (mcpMissing: number): number =>
      result({ missing: ['github'], mcpMissing, connect, width: 90 }).lines.join('\n').split(command).length - 1;
    expect(count(0)).toBe(1);
    expect(count(2)).toBe(1);
  });
});

describe('the way to the optional MCP servers', () => {
  it('a Claude Code install: agents connect, with -g for the home folder', () => {
    expect(text({ scope: 'global' })).toContain('Add them: agents connect -g\n');
    expect(text({ mcpMissing: 1 })).toContain('Add it: agents connect\n');
    expect(text()).not.toContain('doctor --host claude');
    expect(flat(result({ width: 40, scope: 'global' }).lines)).toContain('agents connect -g');
  });

  it('another harness keeps the way through doctor', () => {
    expect(text({ connect: false })).toContain('See them: agents doctor --host claude');
    expect(text({ connect: false })).not.toContain('agents connect');
  });
});

describe('the command that turns the guard on', () => {
  it.each([57, 77])('stands whole on a line at width %i', width => {
    const { lines } = result({ guard: { state: 'off', reach: 'project' }, width });
    const line = lines.find(entry => entry.includes('agents update software-engineering --session-guard'));
    expect(line, lines.join('\n')).toBeDefined();
    expect(line!.length).toBeLessThanOrEqual(width);
  });
});

describe('dynamic workflows', () => {
  it.each([57, 77, 97])('names them, what is missing without the switch, and the way back, at width %i', width => {
    const { lines } = result({ width });
    const words = flat(lines);
    for (const name of ['/workflow-build', '/workflow-diagnose', '/workflow-test']) expect(words).toContain(name);
    expect(words).toContain('"Dynamic workflows"');
    expect(words).toContain('/config');
    expect(words).toContain('Until then these commands are missing.');
    expect(lines.some(line => line.includes('agents update --no-native'))).toBe(true);
    expect(flat(result({ width, scope: 'global' }).lines)).toContain('agents update --no-native -g');
  });
});
