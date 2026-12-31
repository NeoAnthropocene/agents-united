import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { renderDoctor, type DoctorViewInput } from '../src/core/doctor-view.js';
import { DoctorEngine, type HealthReport, type InstallOverview } from '../src/core/doctor.js';
import type { ClaudeCapabilityReport } from '../src/core/types.js';

/** The doctor screen as a pure function: a report in, lines out. */

const claude: ClaudeCapabilityReport = {
  installed: true, version: '2.1.358 (Claude Code)', pluginSupport: true, agentTeamsExperimental: true, subagentHandback: true, diagnostics: [],
  profile: { profileId: 'claude@2.1.285', minVersion: '2.1.295', reviewedAgainst: '2.1.323', belowMinimum: false, newerThanReviewed: false },
};

const overview = (changes: Partial<InstallOverview> = {}): InstallOverview => ({
  root: '/work/app', scope: 'project', installed: true, hosts: ['claude'], folders: ['.claude/'], mainLibrary: false,
  bundles: [{ name: 'software-engineering', lead: 'orchestrator-engineering' }], method: 'copy', nativeLane: true,
  files: { total: 207, ok: 207, compared: true }, definitions: 5, mcp: [], audited: ['claude'], ...changes,
});

const report = (changes: Partial<HealthReport> = {}): HealthReport => ({
  valid: true, targetDir: '/work/app/.claude/.agents-universe', isInitialized: true, issues: [], warnings: [],
  agentsCount: 5, skillsCount: 41, workflowsCount: 9, claudeCapability: claude, overview: overview(), findings: [], ...changes,
});

const screen = (changes: Partial<HealthReport> = {}, input: Partial<DoctorViewInput> = {}): string[] =>
  renderDoctor({ report: report(changes), version: '0.15.0', width: 80, color: false, ...input });
const text = (...args: Parameters<typeof screen>): string => screen(...args).join('\n');
const empty = (changes: Partial<InstallOverview> = {}): Partial<HealthReport> => ({
  isInitialized: false, agentsCount: 0, skillsCount: 0, workflowsCount: 0,
  overview: overview({ installed: false, hosts: [], folders: [], bundles: [], files: undefined, definitions: 0, audited: [], ...changes }),
});

describe('the doctor screen', () => {
  it('a healthy install: what, where, which version, how to start, in this order', () => {
    const out = text();
    expect(out).toMatch(/Version\s+agents-universe 0\.15\.0/);
    expect(out).toMatch(/Install\s+this project · \.claude\//);
    expect(out).toContain('software-engineering (5 agents, 41 skills');
    expect(out).toMatch(/Team lead\s+orchestrator-engineering/);
    expect(out).toContain('native package · copied');
    expect(out).toContain('207 of 207 unchanged');
    expect(out).toContain('pilot · 2.1.358 found');
    expect(out).toContain('Codex → Antigravity → OpenCode → Grok · later: DeepSeek, Kimi');
    expect(out).toContain('agents start software-engineering');
    const order = ['Info', 'Harnesses', 'Checks', 'Next step'].map(heading => out.indexOf(heading));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(screen().at(-1)).toContain('healthy');
    expect(out).not.toContain('Cline');
  });

  it('warnings never read as healthy, and equal ones are grouped', () => {
    const findings = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(name => ({
      severity: 'warning' as const, message: `Missing claude projection .claude/agents/${name}.md`, kind: 'missing' as const,
      item: `.claude/agents/${name}.md`, fix: 'agents update software-engineering --fanout claude',
    }));
    const out = text({ findings, warnings: findings.map(f => f.message) });
    expect(out).toContain('7 installed files missing');
    expect(out).toContain('and 2 more');
    expect(out.match(/Repair: agents update software-engineering --fanout claude/g)).toHaveLength(1);
    expect(out).not.toMatch(/projection|canonical|healthy/i);
    expect(out.split('\n').at(-1)).toBe('⚠ 1 thing needs your attention.');
  });

  it('issues come first and the last line says that they must be fixed', () => {
    const out = text({ valid: false, issues: ['bad'], findings: [{ severity: 'warning', message: 'a warning' }, { severity: 'issue', message: 'an issue' }] });
    expect(out.indexOf('✖ an issue')).toBeLessThan(out.indexOf('⚠ a warning'));
    expect(out.split('\n').at(-1)).toBe('✖ 1 problem must be fixed, 1 more thing needs attention.');
  });

  it('a command at the end of a message stands on its own line', () => {
    const out = text({ findings: [{ severity: 'warning', message: 'Native agent x has no guard. Run: agents update b --fanout claude to restore it.', fix: 'agents update b --fanout claude' }] });
    expect(out).toContain('⚠ Native agent x has no guard.\n    Repair: agents update b --fanout claude');
  });

  it('an empty folder: Info, Harnesses and Next step only', () => {
    const out = text(empty());
    expect(out).toContain('No agents or bundles installed');
    expect(out).toContain('agents add software-engineering');
    expect(out).not.toContain('Checks');
    expect(out.split('\n').at(-1)).toContain('Healthy');
    expect(text(empty({ homeBundles: ['full'] }))).toMatch(/home folder has an install \(full\)/);
  });

  it('a lockfile that cannot be read: the issue, and no invitation to install over it', () => {
    const out = text({ ...empty(), valid: false, issues: ['Corrupt lockfile at /x: bad'], findings: [{ severity: 'issue', message: 'Corrupt lockfile at /x: bad' }] });
    expect(out).toContain('Corrupt lockfile');
    expect(out).not.toContain('No agents or bundles installed');
    expect(out).not.toContain('agents add');
  });

  it('lists several bundles with their leads, and a count beyond the limit', () => {
    const bundles = Array.from({ length: 9 }, (_, i) => ({ name: `bundle-${i}`, lead: `lead-${i}` }));
    const out = text({ overview: overview({ bundles }) });
    expect(out).toContain('bundle-0 · lead lead-0');
    expect(out).toContain('and 3 more');
    expect(out).not.toContain('bundle-8');
  });

  it('a home install reads as one, with -g on the commands', () => {
    const out = text({ overview: overview({ scope: 'global', root: '/home/u' }) });
    expect(out).toContain('home folder (/home/u)');
    expect(out).toContain('agents start software-engineering -g');
  });

  it('names the main library and translated copies', () => {
    const out = text({ overview: overview({ mainLibrary: true, nativeLane: undefined, hosts: ['claude', 'agents'] }) });
    expect(out).toContain('main library .agents/');
    expect(out).toContain('translated copies');
    expect(out).toMatch(/Antigravity\s+TBA · installed here/);
    expect(out).not.toMatch(/- TBA.*Antigravity/);
  });

  it('an installed Antigravity alone is named and started', () => {
    const out = text({ overview: overview({ hosts: ['agents'], folders: [], mainLibrary: true, nativeLane: undefined, audited: ['antigravity'] }) });
    expect(out).toMatch(/Antigravity\s+TBA · installed here/);
    expect(out).toContain('agents start software-engineering');
    expect(out).not.toContain('translated copies');
  });

  it('an installed Cline: one warning with the remove command, no Cline section', () => {
    const message = 'Cline is no longer supported.\nAn existing install can be removed with: agents remove software-engineering';
    const out = text({ warnings: [message], findings: [{ severity: 'warning', message, kind: 'retired', fix: 'agents remove software-engineering' }], overview: overview({ hosts: ['cline'], folders: ['.cline/'], audited: [] }) });
    expect(out).toContain('Cline is no longer supported');
    expect(out).not.toMatch(/For\s+cline/);
    expect(out).toContain('Remove it: agents remove software-engineering');
    expect(out.indexOf('Remove the old install')).toBeLessThan(out.indexOf('agents add software-engineering -t claude'));
    expect(out).not.toContain('every harness of this install');
    const shared = text({ findings: [{ severity: 'warning', message, kind: 'retired', fix: 'agents remove software-engineering' }], overview: overview({ hosts: ['claude', 'cline'] }) });
    expect(shared).toContain('every harness of this install');
    expect(shared).toMatch(/For\s+Claude Code\n/);
    expect(out).not.toContain('Cline Runtime');
    expect(out).not.toContain('healthy');
  });

  it('says when Claude Code is missing or too old', () => {
    const missing = { installed: false, pluginSupport: false, agentTeamsExperimental: false, subagentHandback: false, diagnostics: [] };
    expect(text({ claudeCapability: missing })).toMatch(/not found on this computer[\s\S]*Claude Code version\s+not checked/);
    const old = { ...claude, version: '2.1.200', profile: { ...claude.profile!, belowMinimum: true } };
    expect(text({ claudeCapability: old })).toContain('2.1.200, older than the minimum 2.1.295');
  });

  it('names installing Claude Code as the next step when it is not found', () => {
    const missing = { installed: false, pluginSupport: false, agentTeamsExperimental: false, subagentHandback: false, diagnostics: [] };
    const out = text({ claudeCapability: missing });
    expect(out).toContain('Next step\n  Install Claude Code: https://claude.com/claude-code\n  then: agents start software-engineering');
    expect(out).not.toContain('or run claude in this folder');
  });

  it('a TBA harness that is not installed here is announced and not checked', () => {
    const out = text({}, { requestedHost: 'codex' });
    expect(out).toContain('Codex is TBA');
    expect(out).not.toContain('Checks');
    expect(text(empty(), { requestedHost: 'grok' })).toContain('Grok (formerly Cursor) is TBA');
  });

  it('Cline asked for where nothing of it is recorded: said, and nothing checked', () => {
    const out = text({}, { requestedHost: 'cline' });
    expect(out).toContain('Nothing of it is installed here');
    expect(out).not.toContain('Checks');
  });

  it('uses colour only when asked', () => {
    const escape = String.fromCharCode(27);
    expect(text()).not.toContain(escape);
    expect(text({ sessionGuard: 'wired' })).not.toContain(escape);
    expect(text({}, { color: true })).toContain(escape);
  });

  it('compares a native install with the shared base roles only when Claude Code is asked for', () => {
    const declaredDeltas = [{ feature: 'hooks', host: 'claude' as const, disposition: 'unsupported' as const, rationale: 'Short. More.' }];
    expect(text({ declaredDeltas })).not.toMatch(/works differently|compares with|Short/);
    expect(text({ declaredDeltas }, { requestedHost: 'claude' })).toContain('How Claude Code compares with the shared base roles');
    expect(text({ declaredDeltas, overview: overview({ nativeLane: undefined }) })).toContain('Where Claude Code works differently');
  });

  describe('MCP servers', () => {
    const servers = ['context7', 'github'].map(name => ({
      severity: 'warning' as const, message: `MCP server "${name}" is declared but not configured for --host claude. Add it with: claude mcp add ${name}`,
      kind: 'mcp' as const, item: name, fix: `claude mcp add ${name}`,
    }));
    const missing = { findings: servers, warnings: servers.map(f => f.message), overview: overview({ mcp: [{ host: 'claude', declared: 6, missing: 6 }] }) };

    it('without --host: one quiet row with the way to the commands, and the install stays healthy', () => {
      const out = text(missing);
      expect(out).toMatch(/^ {2}- MCP servers {11}0 of 6 set up, optional\n {26}Add them: agents connect$/m);
      expect(out).not.toContain('claude mcp add');
      expect(out).not.toContain('not set up for');
      expect(out).not.toContain('What needs attention');
      expect(out.split('\n').at(-1)).toBe('✔ Everything that was checked is healthy.');
    });

    it('with --host: the commands, and they count in the verdict', () => {
      const out = text(missing, { requestedHost: 'claude' });
      expect(out).toContain('2 MCP servers not set up for Claude Code');
      expect(out).toContain('claude mcp add context7');
      expect(out).toContain('claude mcp add github');
      expect(out).toMatch(/- MCP servers {11}0 of 6 set up, optional/);
      expect(out).toMatch(/2 MCP servers not set up for Claude Code\n {4}Add them: agents connect\n/);
      expect(out).not.toContain('See them:');
      expect(out.split('\n').at(-1)).toBe('⚠ 1 thing needs your attention.');
    });

    it('all set up: a check mark and nothing to see', () => {
      const out = text({ overview: overview({ mcp: [{ host: 'claude', declared: 6, missing: 0 }] }) });
      expect(out).toMatch(/✔ MCP servers {11}6 of 6 set up$/m);
      expect(out).not.toContain('See them:');
      expect(out).not.toContain('agents connect');
    });

    it('keeps the command whole in a narrow window', () => {
      expect(text(missing, { width: 40 })).toContain('Add them: agents connect');
    });

    it('a home install: the command reaches it', () => {
      const home = { ...missing, overview: overview({ scope: 'global', mcp: [{ host: 'claude', declared: 6, missing: 6 }] }) };
      expect(text(home)).toContain('Add them: agents connect -g\n');
      expect(text(home, { requestedHost: 'claude' })).toContain('Add them: agents connect -g\n');
    });

    it('another harness keeps the way through doctor', () => {
      const other = { overview: overview({ mcp: [{ host: 'agents', declared: 6, missing: 6 }] }) };
      expect(text(other)).toContain('See them: agents doctor --host agents');
      expect(text(other)).not.toContain('agents connect');
    });
  });

  it('a listed Repair command without an issue: the next step is to run it', () => {
    const findings = [{ severity: 'warning' as const, message: 'm', kind: 'missing' as const, item: 'a.md', fix: 'agents update b' }];
    const out = text({ findings });
    expect(out).toContain('Next step\n  Run the repair above, then: agents doctor');
    expect(out).not.toContain('agents start');
  });

  it('keeps 80 columns, but for a command or a path that cannot break', () => {
    const long = 'A sentence that goes on and on about what is wrong with this install, far past the width of a terminal window of eighty columns.';
    const out = screen({
      sessionGuard: 'script-missing', permissionPreset: 'skipped-invalid',
      declaredDeltas: [{ feature: 'hooks', host: 'claude', disposition: 'unsupported', rationale: `${long} ${long}` }],
      findings: [{ severity: 'warning', message: long }, { severity: 'warning', message: long, kind: 'mcp', item: 'x', fix: `claude mcp add ${'y'.repeat(90)}`, note: long }],
      overview: overview({ homeBundles: ['software-engineering', 'digital-agency'], mcp: [{ host: 'claude', declared: 6, missing: 6 }] }),
    }, { requestedHost: 'claude' });
    expect(out.filter(line => line.length > 80 && !/claude mcp add/.test(line))).toEqual([]);
  });
});

describe('DoctorEngine.mcpSetup', () => {
  let dir = '';
  const state = (): string => path.join(dir, '.agents');
  const lockfile = (): Promise<void> => fs.writeJson(path.join(state(), 'agents-universe.json'), { installed: { bundles: [] } });

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'au-mcp-setup-'));
    // An empty home: the developer's own MCP configuration never counts.
    for (const key of ['HOME', 'USERPROFILE', 'APPDATA']) vi.stubEnv(key, path.join(dir, 'home'));
    await fs.outputFile(path.join(state(), 'agents', 'role.md'), '---\nname: role\nmcpServers:\n  - context7\n  - github\n---\n');
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await fs.remove(dir);
  });

  it('counts the declared and the missing servers of the install', async () => {
    await lockfile();
    expect(await DoctorEngine.mcpSetup(state(), 'claude')).toEqual({ declared: 2, missing: 2 });
    await fs.writeJson(path.join(dir, '.mcp.json'), { mcpServers: { github: { command: 'x' } } });
    expect(await DoctorEngine.mcpSetup(state(), 'claude')).toEqual({ declared: 2, missing: 1 });
  });

  it('a missing or unreadable lockfile, or a harness that is not audited: zeros', async () => {
    const zeros = { declared: 0, missing: 0 };
    expect(await DoctorEngine.mcpSetup(state(), 'claude')).toEqual(zeros);
    await fs.writeFile(path.join(state(), 'agents-universe.json'), 'not json');
    expect(await DoctorEngine.mcpSetup(state(), 'claude')).toEqual(zeros);
    await lockfile();
    expect(await DoctorEngine.mcpSetup(state(), 'codex')).toEqual(zeros);
  });
});
