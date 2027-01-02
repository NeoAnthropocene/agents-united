import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { anchorsOf } from '../scripts/hostlib/guides.ts';
import { loadHostProfile, loadToolPolicy, resolveGrant, toolPolicyReport } from '../src/core/host-profile.js';
import { loadSemanticCore } from '../src/core/semantic-core.js';

/**
 * ADR 0156 — the Codex host profile and class-based tool policy. Codex is TBA: the Codex package installs only with
 * `--allow-tba-hosts`, with its guard. The committed
 * `registry/hosts/codex/*` files are pinned to the docs snapshots (the subagent schema table, the hooks page's event and location
 * tables and tool coverage, the config reference), so a library refresh fails here and surfaces in the host-update PR. Plain literals,
 * not read from a page: the agent and skill paths, `requirements.toml`, the feature statuses, the MCP scopes and transports, and the
 * plugin manifest keys (from the one example on the hooks page, so probably not all of them). What was seen in Codex sessions is
 * written in three records under `host-library/codex/observations/`; `observed` features, the tool names that no page gives and the
 * conditions taken from a session point at the first. A record is not a snapshot, so it has no lock entry, but it must exist.
 */

const registry = path.resolve('registry');
const LIB = path.resolve('host-library/codex');
const read = (rel: string): string => fs.readFileSync(path.join(LIB, rel), 'utf8').replace(/\r\n/g, '\n');
const section = (markdown: string, heading: string): string => {
  const start = markdown.indexOf(`\n${heading}\n`);
  expect(start, `Missing source heading: ${heading}`).toBeGreaterThanOrEqual(0);
  const rest = markdown.slice(start + heading.length + 2);
  const level = /^#+/.exec(heading)![0].length;
  const end = rest.search(new RegExp(`\\n#{1,${level}} `));
  return end === -1 ? rest : rest.slice(0, end);
};
const lock = JSON.parse(read('library.lock.json')) as { changelog: { lastSeen: Record<string, string> }; files: Record<string, unknown> };

const RECORD = 'observations/2027-01-01-codex-0.180.0-specialists-lead-and-guards.md';
/** The two sessions with the native package itself. */
const PACKAGE_RECORD = 'observations/2027-01-01-codex-0.180.0-native-package.md';
/** The two sessions with its guards. */
const GUARD_RECORD = 'observations/2027-01-02-codex-0.180.0-guards.md';
const record = (): string => (fs.existsSync(path.join(LIB, RECORD)) ? read(RECORD) : '');
/** The names a hook got for the multi-agent tools; no page read names them. */
const HOOK_NAMES = ['collaborationspawn_agent', 'collaborationwait_agent', 'collaborationlist_agents', 'collaborationsend_message', 'collaborationfollowup_task'];

const STATUSES = ['documented', 'release-note', 'source', 'observed', 'not-seen-yet', 'deprecated', 'unknown'];
const FEATURES: Record<string, string> = {
  projectRoles: 'observed',
  roleLimits: 'documented',
  namedSpecialistStart: 'observed',
  nestingDepth: 'observed',
  sessionAsRole: 'unknown',
  leadAsSkill: 'observed',
  skillListNamesOnly: 'documented',
  instructionsLimit: 'documented',
  specialistReadsAgentsMd: 'observed',
  hookTrust: 'documented',
  hookFailure: 'observed',
  agentFieldsInHookInput: 'observed',
  hookSeesSpecialistStart: 'observed',
  hooksInLinkedWorktree: 'documented',
  headlessApprovals: 'documented',
  configOverrideFlag: 'deprecated',
  automaticApprovalReview: 'release-note',
  mcpInheritance: 'documented',
  appsInSpecialist: 'not-seen-yet',
  customPrompts: 'deprecated',
  windowsSandbox: 'documented',
  commandWindows: 'documented',
};

describe('the committed Codex host profile', () => {
  const profile = loadHostProfile(registry, 'codex');

  it('declares 0.180.0 and records the release its review really read, which a library refresh moves', () => {
    expect(profile.host).toBe('codex');
    expect(profile.library).toBe('host-library/codex');
    expect(fs.existsSync(path.resolve(profile.library))).toBe(true);
    expect(profile.version).toBe('0.180.0');
    expect(profile.minVersion).toBe('0.180.0');
    expect(profile.profileId).toBe('codex@0.180.0');
    expect(profile.reviewedSection).toBe('CLI');
    // Red after a refresh of the library, until somebody has reviewed the profile again.
    expect(profile.reviewedAgainst).toBe(lock.changelog.lastSeen.CLI);
    expect(profile.toolPolicy).toBe('tool-policy.json');
    expect(profile.semantics).toMatch(/ADR 0156/);
    expect(profile.semantics).toMatch(/TBA/);
  });

  it('says that the package installs only with the switch, and which refusals of its guard only tests show', () => {
    for (const text of [profile.semantics, loadToolPolicy(registry, 'codex').semantics]) {
      expect(text).toContain('agents add software-engineering -t codex --allow-tba-hosts');
      expect(text).toContain('.codex/hooks.json');
      expect(text).toContain('that it refuses a specialist or a read-only role, only tests show');
      expect(text).not.toMatch(/no session has shown/i);
      expect(text).not.toMatch(/no guard is installed/i);
      expect(text).not.toMatch(/nothing installs/i);
    }
  });

  it('declares the role file of the subagents page, and no key that fails to override the parent', () => {
    const page = read('pages/agent/subagents.md');
    const schema = section(page, '### Custom agent file schema');
    const required = [...schema.matchAll(/^\| `([a-z_]+)`\s*\| \w+\s*\|\s*Yes\s*\|/gm)].map(match => match[1]);
    const agent = profile.artifacts.agent;
    expect(agent.path).toBe('.codex/agents/<role>.toml');
    expect(required).toEqual(['name', 'description', 'developer_instructions']);
    expect(agent.requiredKeys).toEqual(required);
    for (const key of agent.allowedKeys.filter(name => !required.includes(name))) expect(schema, key).toContain(`\`${key}`);
    expect(schema).toContain("don't override the parent configuration");
    for (const key of ['sandbox_mode', 'approval_policy', 'model_provider', 'mcp_servers']) {
      expect(schema, key).toContain(`\`${key}\``);
      expect(agent.allowedKeys).not.toContain(key);
    }
  });

  it('declares the skill file and its two required keys', () => {
    expect(read('pages/skill/build-skills.md')).toContain('The `SKILL.md` file must include `name` and `description`.');
    expect(profile.artifacts.skill.path).toBe('.agents/skills/<name>/SKILL.md');
    expect(profile.artifacts.skill.allowedKeys).toEqual(['name', 'description']);
    expect(profile.artifacts.skill.portableKeys).toEqual(['name', 'description']);
  });

  it('declares the hook events, handler types and hook files of the hooks page', () => {
    const page = read('pages/hook/hooks.md');
    const table = page.slice(0, page.indexOf('\n## Where Codex looks for hooks\n'));
    const events = table
      .split('\n')
      .filter(line => line.startsWith('|'))
      .flatMap(line => [...line.matchAll(/`([A-Za-z]+)`/g)].map(match => match[1]));
    expect(events.length).toBe(14);
    expect([...profile.artifacts.hook.events].sort()).toEqual([...events].sort());
    expect(page).toContain('`command` and `mcp_tool` handlers are supported');
    expect(profile.artifacts.hook.handlerTypes).toEqual(['command', 'mcp_tool']);
    const locations = [...section(page, '## Where Codex looks for hooks').matchAll(/^\|[^|\n]+\|\s*`([^`]+)`\s*\|/gm)].map(match => match[1]);
    expect(locations.length).toBe(4);
    expect(page).toContain('you can also declare hooks inline under `[hooks]` in `config.toml`');
    const inline = locations.map(file => file.replace(/hooks\.json$/, 'config.toml'));
    expect([...profile.artifacts.hook.registerAt].sort()).toEqual([...locations, ...inline, 'requirements.toml', 'hooks/hooks.json'].sort());
  });

  it('declares the plugin, MCP and sandbox vocabularies the pages give', () => {
    const hooks = read('pages/hook/hooks.md');
    const plugin = profile.artifacts.plugin;
    expect(plugin.manifestKeys).toEqual(['name', 'hooks']);
    expect(plugin.ignoredAgentKeys).toEqual([]);
    expect(plugin.layout.manifest).toBe('.codex-plugin/plugin.json');
    expect(plugin.layout.hooks).toBe('hooks/hooks.json');
    for (const file of [plugin.layout.manifest, plugin.layout.hooks]) expect(hooks).toContain(`\`${file}\``);
    expect(read('pages/mcp/mcp.md')).toContain(`\`${plugin.layout.mcp}\``);
    expect(profile.artifacts.mcp.scopes).toEqual(['user', 'project']);
    expect(profile.artifacts.mcp.transports).toEqual(['stdio', 'streamableHttp']);
    const reference = read('pages/settings/config-reference.md');
    expect(profile.artifacts.permissions.modes).toEqual(['read-only', 'workspace-write', 'danger-full-access']);
    expect(reference).toContain(`"${profile.artifacts.permissions.modes.join(' | ')}"`);
  });

  it('gives every feature a status from the small set', () => {
    for (const [name, feature] of Object.entries(profile.features)) {
      expect(STATUSES, name).toContain(feature.status);
      expect(feature.note.length, name).toBeGreaterThan(20);
    }
    expect(Object.fromEntries(Object.entries(profile.features).map(([name, feature]) => [name, feature.status]))).toEqual(FEATURES);
  });

  it('says for every observed feature what was seen, and names the record', () => {
    for (const [name, feature] of Object.entries(profile.features)) {
      if (feature.status !== 'observed') continue;
      // At least one sentence reports a sighting and denies nothing.
      const sentences = feature.note.split(/(?<=\.)\s+/);
      expect(sentences.some(sentence => /\b(sessions?|once)\b/i.test(sentence) && !/\b(not|no|never|nothing|none|neither|cannot|could|unknown)\b/i.test(sentence)), name).toBe(true);
    }
    for (const file of [RECORD, PACKAGE_RECORD, GUARD_RECORD]) {
      expect(profile.semantics).toContain(file);
      expect(fs.existsSync(path.join(LIB, file)), file).toBe(true);
    }
  });

  it('keeps apart what a release note says and what the library pages say', () => {
    const features = profile.features;
    // `onFailure` is in a release note only; when the page learns it, review the status.
    expect(read('pages/hook/hooks.md')).not.toContain('onFailure');
    expect(features.hookFailure.note).toMatch(/onFailure/);
    expect(features.hookFailure.since).toBe('0.173.0');
    const releases = read('changelog-cli.md');
    expect(releases).toContain('can set `onFailure` to `block`');
    expect(read('pages/skill/build-skills.md')).toContain('Starting in version 0.176.0, Codex CLI omits skill descriptions');
    expect(features.skillListNamesOnly.since).toBe('0.176.0');
    expect(read('pages/rule/agents-md.md')).toContain('32 KiB');
    expect(features.instructionsLimit.note).toMatch(/32 KiB/);
    expect(releases).toContain('Deprecated `-c` and `--config`');
    expect(features.configOverrideFlag.since).toBe('0.175.0');
    // The release note and two pages disagree on the CLI's default reviewer; when one of them moves, review the note.
    expect(read('pages/permissions/auto-review.md')).toContain('The CLI asks you to review requests unless');
    expect(releases).toContain('sessions now default to automatic approval review');
    expect(read('pages/settings/config-reference.md')).toContain('The CLI uses `user` unless configuration or policy overrides it.');
    expect(features.automaticApprovalReview.since).toBe('0.180.0');
  });
});

describe('the committed Codex tool policy', () => {
  const policy = loadToolPolicy(registry, 'codex');
  const byName = Object.fromEntries(policy.catalog.map(entry => [entry.name, entry]));

  it('puts each tool in the class its work serves, and marks the mutating ones', () => {
    const expected: Record<string, [string, boolean]> = {
      Bash: ['shell', true],
      exec_command: ['shell', true],
      write_stdin: ['shell', true],
      apply_patch: ['edit', true],
      view_image: ['read', false],
      WebSearch: ['web', false],
      spawn_agent: ['delegate', true],
      collaborationlist_agents: ['delegate', false],
      collaborationsend_message: ['delegate', true],
      collaborationfollowup_task: ['delegate', true],
      send_input: ['delegate', true],
      resume_agent: ['delegate', true],
      wait_agent: ['delegate', false],
      close_agent: ['delegate', true],
      update_plan: ['task-tracking', false],
      request_permissions: ['meta', false],
    };
    expect(policy.catalog.map(entry => entry.name).sort()).toEqual(Object.keys(expected).sort());
    for (const [name, [cls, mutating]] of Object.entries(expected)) {
      expect(byName[name]?.class, `${name} class`).toBe(cls);
      expect(byName[name]?.mutating, `${name} mutating`).toBe(mutating);
    }
    expect(policy.profile).toBe('codex@0.180.0');
  });

  it('names only tools that the hooks page, the config reference or the record of the sessions names', () => {
    // Only the first bullet of that section lists what hook logs hold; other names in the record are no tools.
    const logged = section(record(), '## Tool names a hook gets').split('\n').find(line => line.startsWith('- From the hook logs:')) ?? '';
    const named = read('pages/hook/hooks.md') + read('pages/settings/config-reference.md') + logged;
    for (const entry of policy.catalog) expect(named, entry.name).toContain(`\`${entry.name}\``);
    for (const name of HOOK_NAMES) expect(logged, name).toContain(`\`${name}\``);
  });

  it('tells a guard the name a hook gets where it differs from the documented one', () => {
    for (const name of ['spawn_agent', 'wait_agent']) {
      const condition = byName[name].conditions.find(entry => entry.source === `${RECORD}#tool-names-a-hook-gets`);
      expect(condition?.detail, name).toContain(`collaboration${name}`);
    }
  });

  it('gives every condition a source that resolves to a heading of a locked snapshot or of a record', () => {
    const problems: string[] = [];
    for (const entry of policy.catalog) {
      for (const condition of entry.conditions) {
        const [file, anchor] = condition.source.split('#');
        const onDisk = path.join(LIB, file);
        if (file !== RECORD && !(file in lock.files)) problems.push(`${entry.name}: ${file} is not a locked snapshot`);
        else if (!fs.existsSync(onDisk)) problems.push(`${entry.name}: ${file} does not exist`);
        else if (anchor && !anchorsOf(fs.readFileSync(onDisk, 'utf8')).has(anchor)) problems.push(`${entry.name}: ${condition.source} matches no heading`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('records the known limit: no separate tool reads text files or searches, so a read-only role cannot look at code', () => {
    expect(policy.classes.read.tools).toEqual(['view_image']);
    expect(policy.classes.search.tools).toEqual([]);
    expect(resolveGrant(policy, ['read', 'search'], { subagent: true }).tools).toEqual(['view_image']);
    expect(resolveGrant(policy, ['search'], { subagent: true }).tools).toEqual([]);
    expect(policy.semantics).toMatch(/known limit/i);
    expect(policy.semantics).toMatch(/shell/i);
  });

  describe('capability classes on the shipped cores', () => {
    it('read-only roles resolve to exactly these tools, none of which reads code, in every context', async () => {
      const cores = await loadSemanticCore(registry);
      const expected = { 'subagent-code-reviewer': ['view_image', 'WebSearch', 'update_plan'], 'subagent-repo-index': ['view_image', 'update_plan'] };
      for (const [role, tools] of Object.entries(expected)) {
        const capabilities = cores.get(role)!.capabilities!;
        for (const context of [{ subagent: true }, { subagent: true, background: true }, { subagent: false }]) {
          const grant = resolveGrant(policy, capabilities, context);
          expect(grant.tools, `${role} ${JSON.stringify(context)}`).toEqual(tools);
        }
      }
    });

    it('the lead can edit, run commands and start specialists, and the writers hold the editor and the shell', async () => {
      const cores = await loadSemanticCore(registry);
      const lead = resolveGrant(policy, cores.get('orchestrator-engineering')!.capabilities!, { subagent: false });
      expect(lead.tools).toEqual(expect.arrayContaining(['apply_patch', 'Bash', 'spawn_agent']));
      for (const role of ['subagent-backend-architect', 'subagent-frontend-architect']) {
        const grant = resolveGrant(policy, cores.get(role)!.capabilities!, { subagent: true });
        expect(grant.tools, role).toEqual(expect.arrayContaining(['apply_patch', 'Bash', 'exec_command']));
      }
    });

    it('reports the tool that no role reaches', async () => {
      const cores = await loadSemanticCore(registry);
      const roles = ['orchestrator-engineering', 'subagent-code-reviewer', 'subagent-repo-index', 'subagent-backend-architect', 'subagent-frontend-architect'];
      const report = toolPolicyReport(policy, roles.map(role => ({ role, capabilities: cores.get(role)!.capabilities!, subagent: role !== 'orchestrator-engineering', realizationTools: [] })));
      expect(report.unreachable.map(entry => entry.tool)).toEqual(['request_permissions']);
      expect(report.text).toMatch(/codex@/);
    });
  });
});
