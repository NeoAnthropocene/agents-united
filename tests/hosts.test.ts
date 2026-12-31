import { describe, it, expect } from 'vitest';
import path from 'node:path';
import os from 'node:os';
import { HOST_REGISTRY, KNOWN_HOST_IDS, isKnownHost, planInstallTargets, HARNESS_LINEUP, harnessLineupNote, splitHostList } from '../src/core/hosts.js';
import { AgentHostAdapter } from '../src/core/adapter.js';

describe('Host Registry', () => {
  it('contains the canonical hosts with identical dir resolution to today', () => {
    const cwd = process.cwd();
    const home = os.homedir();

    expect(HOST_REGISTRY.agents.projectDir).toBe('.agents');
    expect(HOST_REGISTRY.agents.globalDirSegments).toEqual(['.agents']);
    expect(AgentHostAdapter.resolveHostDir('project', 'agents')).toBe(
      path.resolve(cwd, '.agents')
    );
    expect(AgentHostAdapter.resolveHostDir('global', 'agents')).toBe(path.join(home, '.agents'));

    expect(HOST_REGISTRY.gemini.projectDir).toBe('.gemini');
    expect(HOST_REGISTRY.gemini.globalDirSegments).toEqual(['.gemini', 'config']);
    expect(AgentHostAdapter.resolveHostDir('project', 'gemini')).toBe(
      path.resolve(cwd, '.gemini')
    );
    expect(AgentHostAdapter.resolveHostDir('global', 'gemini')).toBe(
      path.join(home, '.gemini', 'config')
    );

    expect(HOST_REGISTRY.claude.projectDir).toBe('.claude');
    expect(HOST_REGISTRY.claude.globalDirSegments).toEqual(['.claude']);
    expect(AgentHostAdapter.resolveHostDir('project', 'claude')).toBe(
      path.resolve(cwd, '.claude')
    );
    expect(AgentHostAdapter.resolveHostDir('global', 'claude')).toBe(path.join(home, '.claude'));

    expect(HOST_REGISTRY.cursor.projectDir).toBe('.cursor');
    expect(HOST_REGISTRY.cursor.globalDirSegments).toEqual(['.cursor']);
    expect(AgentHostAdapter.resolveHostDir('project', 'cursor')).toBe(
      path.resolve(cwd, '.cursor')
    );
    expect(AgentHostAdapter.resolveHostDir('global', 'cursor')).toBe(path.join(home, '.cursor'));
  });

  it('exposes every host id in KNOWN_HOST_IDS', () => {
    expect(isKnownHost('agents')).toBe(true);
    expect(isKnownHost('gemini')).toBe(true);
    expect(isKnownHost('claude')).toBe(true);
    expect(isKnownHost('cursor')).toBe(true);
    expect(isKnownHost('cline')).toBe(true);
    expect(isKnownHost('opencode')).toBe(true);
    expect(isKnownHost('codex')).toBe(true);
    expect(KNOWN_HOST_IDS).toContain('cline');
    expect(KNOWN_HOST_IDS).toContain('opencode');
    expect(KNOWN_HOST_IDS).toContain('codex');
  });

  it('rejects unknown hosts', () => {
    expect(isKnownHost('cline')).toBe(true);
    expect(isKnownHost('nope')).toBe(false);
  });

  it('resolves new host project dirs', () => {
    expect(AgentHostAdapter.resolveHostDir('project', 'cline')).toBe(
      path.resolve(process.cwd(), '.cline')
    );
  });

  it('resolves new host global dirs', () => {
    expect(AgentHostAdapter.resolveHostDir('global', 'opencode')).toBe(
      path.join(os.homedir(), '.config', 'opencode')
    );
  });
});

describe('planInstallTargets (Option B — main library + translated copies)', () => {
  it('maps a lone runtime selection to the main library + fan-out', () => {
    expect(planInstallTargets(['cline'])).toEqual({
      hosts: ['agents'],
      fanout: ['cline'],
      addedCanonicalStore: true,
      storeShape: 'store',
    });
  });

  it('keeps agents direct and moves projection-capable hosts to fan-out', () => {
    expect(planInstallTargets(['agents', 'claude', 'cline'])).toEqual({
      hosts: ['agents'],
      fanout: ['claude', 'cline'],
      addedCanonicalStore: false,
      storeShape: 'store',
    });
  });

  it('a plain agents selection fans out nowhere', () => {
    expect(planInstallTargets(['agents'])).toEqual({
      hosts: ['agents'],
      fanout: [],
      addedCanonicalStore: false,
      storeShape: 'store',
    });
  });

  it('gemini stays a direct install (Antigravity dialect, no translation needed)', () => {
    expect(planInstallTargets(['gemini'])).toEqual({
      hosts: ['gemini'],
      fanout: [],
      addedCanonicalStore: false,
      storeShape: 'store',
    });
  });

  it('agents + gemini + claude: canonical+legacy direct, claude projected', () => {
    expect(planInstallTargets(['agents', 'gemini', 'claude'])).toEqual({
      hosts: ['agents', 'gemini'],
      fanout: ['claude'],
      addedCanonicalStore: false,
      storeShape: 'store',
    });
  });

  it('defaults to agents for empty or all-unknown input', () => {
    expect(planInstallTargets([])).toEqual({ hosts: ['agents'], fanout: [], addedCanonicalStore: false, storeShape: 'store' });
    expect(planInstallTargets(['nope'])).toEqual({ hosts: ['agents'], fanout: [], addedCanonicalStore: false, storeShape: 'store' });
  });

  it('dedupes case-insensitively', () => {
    expect(planInstallTargets(['Cline', ' cline '])).toEqual({
      hosts: ['agents'],
      fanout: ['cline'],
      addedCanonicalStore: true,
      storeShape: 'store',
    });
  });
});

describe('Host availability (Claude Code is the pilot)', () => {
  it('makes Claude Code the one pilot host and Cline retired; every other host is TBA', () => {
    const byStatus = (status: string): string[] => Object.values(HOST_REGISTRY).filter(h => h.status === status).map(h => h.id).sort();
    expect(byStatus('pilot')).toEqual(['claude']);
    expect(byStatus('retired')).toEqual(['cline']);
    expect(byStatus('tba')).toEqual(['agents', 'codex', 'cursor', 'gemini', 'opencode']);
  });

  it('agrees with the line-up, which shows Grok under the id cursor, DeepSeek and Kimi without an entry in HOST_REGISTRY and Cline nowhere', () => {
    for (const harness of HARNESS_LINEUP) {
      for (const id of harness.ids) expect(HOST_REGISTRY[id]!.status).toBe(harness.status);
    }
    expect(HARNESS_LINEUP.filter(h => h.ids.length === 0).map(h => h.name)).toEqual(['DeepSeek', 'Kimi']);
    expect(HARNESS_LINEUP.find(h => h.name === 'Grok')!.ids).toEqual(['cursor']);
    expect(isKnownHost('grok')).toBe(false);
    expect(isKnownHost('deepseek')).toBe(false);
    expect(isKnownHost('kimi')).toBe(false);
    expect(JSON.stringify(HARNESS_LINEUP)).not.toMatch(/cline/i);
  });

  it('renders the line-up note', () => {
    expect(harnessLineupNote()).toContain('Claude Code (pilot)');
    expect(harnessLineupNote()).toContain('TBA: Codex → Antigravity → OpenCode → Grok · later: DeepSeek, Kimi');
  });
});

describe('splitHostList (owner field test, 2026-09-28)', () => {
  it('splits a comma-separated value', () => {
    expect(splitHostList('claude,cline')).toEqual(['claude', 'cline']);
  });

  it('splits a Windows-PowerShell-mangled value (comma flattened to a space by the shell)', () => {
    // PowerShell parses an unquoted `claude,cline` as an array literal, then flattens it to
    // a single space-joined argument when invoking a native command — the comma never reaches
    // Node. Observed live: `--fanout claude,cline` arrived here as `--fanout "claude cline"`.
    expect(splitHostList('claude cline')).toEqual(['claude', 'cline']);
  });

  it('tolerates mixed separators and stray whitespace', () => {
    expect(splitHostList(' claude ,, cline  opencode ')).toEqual(['claude', 'cline', 'opencode']);
  });

  it('returns an empty array for an empty value', () => {
    expect(splitHostList('')).toEqual([]);
  });
});