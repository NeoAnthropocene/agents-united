/**
 * The `agents doctor` screen: a report in, lines out. Nothing here reads a file or a terminal, so every state of an install can be
 * tested as data. Columns use narrow characters only; a command and a path are never broken.
 */
import pc from 'picocolors';
import { SAVED_FIRST } from './backup.js';
import { CLAUDE_SHIM_HOST, cmdShimRefusalFor } from './cmd-shim.js';
import { CODEX_START } from './codex-projector.js';
import type { DoctorFinding, FindingKind, HealthReport, InstallOverview } from './doctor.js';
import { addBackCommand, DEFAULT_TARGET, fullName, HARNESS_LINEUP, harnessFor, type Harness } from './hosts.js';
import type { ClaudeCapabilityReport, TranslationLedgerEntry } from './types.js';
import { shortWorkflowName } from './workflow-names.js';
import { asTyped } from './own-command.js';

export interface DoctorViewInput {
  report: HealthReport;
  version: string;
  width: number;
  color: boolean;
  /** The `--host` value, lower case; absent for every harness of the install. */
  requestedHost?: string;
  /** The caller asks right below the screen whether to run the repair, so the screen names no next step. */
  asking?: boolean;
  lineup?: readonly Harness[];
  /** How this person types the program; `agents` when absent. */
  command?: string;
}

type Colors = ReturnType<typeof pc.createColors>;

const LIST_LIMIT = 5;
const BUNDLE_LIMIT = 6;

/** The harness of an id, for a `--host` the screen only announces: TBA and nothing of it installed here. */
export function announcedOnly(requested: string | undefined, hosts: readonly string[]): Harness | undefined {
  const harness = requested ? harnessFor(requested) : undefined;
  return harness && harness.status === 'tba' && !harness.ids.some(id => hosts.includes(id)) ? harness : undefined;
}

/** Words of a sentence; `agents update` and its like stay together. */
function words(text: string): string[] {
  return text.replace(/(["'`]?(?:npx agents-universe|agents)) (add|update|remove|start|doctor|list|connect)\b/g, match => match.replace(/ /g, '\u0000'))
    .split(/ +/).filter(Boolean).map(word => word.replace(/\u0000/g, ' '));
}

/** Wraps to `width` with a hanging indent. A word that is longer than the line stands alone on it. */
export function wrap(text: string, width: number, indent = '', first = indent): string[] {
  const lines: string[] = [];
  for (const [paragraphIndex, paragraph] of text.split('\n').entries()) {
    let line = paragraphIndex === 0 ? first : indent;
    let empty = true;
    for (const word of words(paragraph)) {
      if (!empty && line.length + 1 + word.length > width) {
        lines.push(line);
        line = indent;
        empty = true;
      }
      line += empty ? word : ` ${word}`;
      empty = false;
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

const firstSentence = (text: string): string => /^.*?[.](?=\s+[A-Z]|$)/.exec(text)?.[0] ?? text;

/** Words of the machinery that a user of the screen has not met. */
const plain = (text: string): string =>
  text.replace(/\bcanonical\b/g, 'shared').replace(/\bprojection target\b/g, 'target').replace(/\bprojected\b/g, 'installed')
    .replace(/\bprojections?\b/g, 'copy').replace(/ \((?:Plan|ADR) [^)]*\)/g, '');

const CLAUDE_CODE_LINK = 'https://claude.com/claude-code';

const harnessName = (id: string): string => (id === 'antigravity' ? 'Antigravity' : harnessFor(id)?.name ?? id);

/** The refusal text when Claude Code was found only as a cmd.exe shim bridge (cmd-shim.ts), else undefined. */
export function claudeShimRefusal(capability: ClaudeCapabilityReport): string | undefined {
  return capability.installed && capability.command
    ? cmdShimRefusalFor(CLAUDE_SHIM_HOST, capability.command.executable, capability.command.prefixArgs)
    : undefined;
}

/**
 * The probe diagnostics the doctor prints under Claude Code. The refusal text is printed once, among the doctor warnings,
 * and the below-floor message once, among the doctor issues; neither is repeated as a diagnostic.
 */
export function claudeDiagnosticsToShow(capability: ClaudeCapabilityReport, issues: string[]): string[] {
  const refusal = claudeShimRefusal(capability);
  return capability.diagnostics.filter(diagnostic => diagnostic !== refusal && !issues.includes(diagnostic));
}

/** The doctor's one-line state of the session guard, including the three states of its script file (ADR 0068, addendum of 2026-11-18). */
export function sessionGuardStateLabel(state: string, colors: Colors = pc, command?: string): string {
  const label: Record<string, string> = {
    wired: colors.green('✔ Wired (plain Claude sessions guarded)'),
    off: colors.dim('Off (declined)'),
    missing: colors.yellow('✖ Missing (see the warning below for the command that restores it)'),
    modified: colors.yellow('⚠ Edited by hand — left as-is'),
    outdated: colors.yellow('⚠ Outdated — run agents update'),
    'skipped-invalid': colors.yellow('⚠ Not wired — settings file is not valid JSON (see warning)'),
    'script-missing': colors.red('✖ Script file missing — shell and file-write calls are blocked (see the commands below)'),
    'script-outdated': colors.yellow('⚠ Script file is an earlier text — run agents update'),
    'script-modified': colors.yellow('⚠ Script file edited by hand — left as-is'),
  };
  return asTyped(label[state] ?? state, command);
}

/**
 * The two doctor lines of the session-guard section: the commands that repair the install and remove the guard, to be run in the
 * user's own terminal (while the guard blocks, the session's shell calls are blocked too). Empty when no guard is recorded.
 */
export function sessionGuardCommandLines(commands: { repair: string; remove: string; folder?: string; manual?: string; restore?: string } | undefined): string[] {
  if (!commands) return [];
  const lines = [`     Repair the install:   ${commands.repair}`, `     Remove the guard:     ${commands.remove}`];
  // A guard in the user settings file recorded by a project install is found only from that project's folder.
  if (commands.folder !== undefined) lines.push(`     Run them in:          ${commands.folder} (the project that installed this guard)`);
  // A guard absent from the shared user settings file is put back on purpose, not by a plain update.
  if (commands.restore !== undefined) lines.push(`     Restore it:           ${commands.restore}`);
  // The route that needs no working CLI.
  if (commands.manual !== undefined) lines.push(`     ${commands.manual}`);
  return lines;
}

function field(label: string, value: string, width: number): string[] {
  return wrap(value, width, ' '.repeat(14), `  ${label.padEnd(12)}`);
}

/** ADR 0153: the workflows of each Bundle, all of them, and how one is started. */
function workflowsField(overview: InstallOverview, width: number, c: Colors): string[] {
  const teams = overview.bundles.flatMap(bundle => (bundle.workflows?.length ? [{ name: bundle.name, workflows: bundle.workflows }] : []));
  const [first] = teams;
  if (!first) return [];
  const several = overview.bundles.length > 1;
  const out = teams.flatMap((team, index) => {
    const names = team.workflows.map(shortWorkflowName).join(', ');
    return wrap(several ? `${team.name}: ${names}` : names, width, ' '.repeat(several ? 16 : 14), `  ${(index === 0 ? 'Workflows' : '').padEnd(12)}`);
  });
  if (overview.hosts.includes(DEFAULT_TARGET)) {
    out.push(...wrap(`In Claude Code type /workflow-<name>, for example /${first.workflows[0]}`, width, ' '.repeat(14)).map(line => c.dim(line)));
  }
  return out;
}

function infoSection(input: DoctorViewInput, overview: InstallOverview, c: Colors): string[] {
  const { report, width } = input;
  const out = [c.bold('ⓘ Info'), ...field('Version', `agents-universe ${input.version}`, width)];
  if (!overview.installed) {
    out.push(...field('Folder', overview.root, width));
    const unreadable = report.issues.length > 0 || overview.codex === 'lost';
    out.push(...field('Install', unreadable ? 'the install record cannot be used (see below)' : 'No agents or bundles installed in this folder.', width));
    if (overview.homeBundles) out.push(...field('Also', `your home folder has an install (${overview.homeBundles.join(', ')}). Run ${asTyped('agents doctor', input.command)} there to check it.`, width));
    return out;
  }
  const place = overview.scope === 'global' ? `home folder (${overview.root})` : 'this project';
  const where = [...overview.folders, ...(overview.mainLibrary ? ['main library .agents/'] : [])].join(' · ');
  out.push(...field('Install', where ? `${place} · ${where}` : place, width));
  // A retired harness is on no list: the warning below names it.
  // This line is where an install is named, so a former name is said here and nowhere else on the screen.
  const listed = Array.from(new Set(overview.hosts.filter(id => harnessFor(id)).map(id => fullName(harnessFor(id)!))));
  if (listed.length > 0) out.push(...field('For', listed.join(', '), width));
  const counts = `${plural(report.agentsCount, 'agent')}, ${plural(report.skillsCount, 'skill')}`;
  if (overview.bundles.length === 1) {
    out.push(...field('Bundles', `${overview.bundles[0].name} (${counts})`, width));
    if (overview.bundles[0].lead) out.push(...field('Team lead', overview.bundles[0].lead, width));
  } else {
    out.push(...field('Bundles', `${overview.bundles.length === 0 ? 'none, single items only' : overview.bundles.length} (${counts})`, width));
    for (const bundle of overview.bundles.slice(0, BUNDLE_LIMIT)) {
      out.push(...wrap(bundle.lead ? `${bundle.name} · lead ${bundle.lead}` : bundle.name, width, '      ', '    '));
    }
    if (overview.bundles.length > BUNDLE_LIMIT) out.push(`    and ${overview.bundles.length - BUNDLE_LIMIT} more (${asTyped('agents list', input.command)})`);
  }
  out.push(...workflowsField(overview, width, c));
  const claude = overview.hosts.includes(DEFAULT_TARGET);
  const kind = [
    ...(claude ? [overview.nativeLane ? 'native package' : 'translated copies'] : []),
    ...(overview.method === 'symlink' ? ['linked'] : overview.method === 'copy' ? ['copied'] : []),
  ];
  if (kind.length > 0) out.push(...field('Files', kind.join(' · '), width));
  if (claude && overview.nativeLane) out.push(...field('', 'native roles, workflows and guards; Skills and rules from the shared base', width));
  const newer = overview.bundles.filter(bundle => bundle.newer).map(bundle => bundle.name);
  if (newer.length > 0) out.push(...field('Update', `this release has a newer version of ${newer.join(', ')}: ${asTyped('agents update', input.command)}${overview.scope === 'global' ? ' -g' : ''}`, width));
  if (overview.homeBundles) out.push(...field('Also', `your home folder has an install too (${overview.homeBundles.join(', ')}). Run ${asTyped('agents doctor', input.command)} there to check it.`, width));
  return out;
}

function harnessSection(input: DoctorViewInput, overview: InstallOverview, c: Colors): string[] {
  const { report, width } = input;
  const lineup = input.lineup ?? HARNESS_LINEUP;
  const out = [c.bold('Harnesses')];
  const capability = report.claudeCapability;
  const refusal = capability ? claudeShimRefusal(capability) : undefined;
  let state = 'not checked';
  let mark = c.dim('-');
  if (capability) {
    if (!capability.installed) {
      state = `not found on this computer · get it at ${CLAUDE_CODE_LINK}`;
      mark = c.yellow('⚠');
    } else if (refusal) {
      state = 'Detected, but cannot be started (cmd.exe shim)';
      mark = c.yellow('⚠');
    } else {
      state = `${/\d+\.\d+\.\d+/.exec(capability.version ?? '')?.[0] ?? 'version unknown'} found`;
      mark = c.green('✔');
    }
  }
  const pilot = lineup.filter(harness => harness.status === 'pilot');
  for (const harness of pilot) out.push(...wrap(`pilot · ${state}`, width, ' '.repeat(18), `  ${mark} ${harness.name.padEnd(14)}`));
  if (capability?.installed) {
    const yes = (value: boolean): string => (value ? 'yes' : 'no');
    const details = refusal
      // Nothing was run, so nothing is known: not "unsupported", and not a version floor that was missed.
      ? 'plugins, Agent Teams and hand-off are unknown: the\nversion could not be read because the shim cannot be started'
      : `plugins: ${yes(capability.pluginSupport)} · Agent Teams (experimental): ${yes(capability.agentTeamsExperimental)} · ` +
        `subagent hand-off: ${capability.subagentHandback ? 'yes' : 'no (needs 2.1.271 or later, auto mode)'}` +
        (input.requestedHost === DEFAULT_TARGET && capability.profile ? ` · checked against ${capability.profile.profileId}` : '');
    out.push(...wrap(details, width, ' '.repeat(18)));
    for (const diagnostic of claudeDiagnosticsToShow(capability, report.issues)) out.push(...wrap(diagnostic, width, ' '.repeat(20), `${' '.repeat(18)}• `));
  }
  // A TBA harness that this folder has an install for: it keeps working, so it is named.
  const installed = lineup.filter(harness => harness.status === 'tba' && harness.ids.some(id => overview.hosts.includes(id)));
  for (const harness of installed) out.push(...wrap('TBA · installed here, kept working', width, ' '.repeat(18), `  ${c.dim('-')} ${harness.name.padEnd(14)}`));
  const tba = lineup.filter(harness => harness.status === 'tba' && !installed.includes(harness));
  const ordered = tba.filter(harness => harness.order !== undefined).map(harness => harness.name).join(' → ');
  const later = tba.filter(harness => harness.order === undefined).map(harness => harness.name).join(', ');
  out.push(...wrap([ordered, later ? `later: ${later}` : ''].filter(Boolean).join(' · '), width, ' '.repeat(18), `  ${c.dim('-')} ${'TBA'.padEnd(14)}`));
  return out;
}

function checkSection(input: DoctorViewInput, overview: InstallOverview, c: Colors): string[] {
  const { report, width } = input;
  const rows: string[] = [];
  const ok = c.green('✔');
  const warn = c.yellow('⚠');
  const fail = c.red('✖');
  const skipped = c.dim('-');
  const row = (mark: string, label: string, value: string): void => {
    rows.push(...wrap(value, width, ' '.repeat(26), `  ${mark} ${label.padEnd(22)}`));
  };

  const files = overview.files;
  if (files) {
    const word = files.compared ? 'unchanged' : 'present';
    row(files.ok === files.total ? ok : warn, 'Installed files', `${files.ok} of ${files.total} ${word}`);
  } else {
    row(skipped, 'Installed files', 'not checked');
  }
  // A dash: whether Codex runs them depends on the user's trust, which is not checked here.
  for (const line of overview.codexGuard ?? []) row(skipped, 'Codex guards', line.replace(/^Codex guards: /, ''));
  const bad = report.issues.filter(issue => /^(Agent |Invalid YAML in agent )/.test(issue)).length;
  // A native package brings roles that the state folder holds no file for: a smaller count beside the roles would read as a loss.
  if (overview.definitions > 0 && (bad > 0 || overview.definitions >= report.agentsCount)) {
    row(bad > 0 ? fail : ok, 'Agent definitions', bad > 0 ? `${bad} of ${overview.definitions} broken` : `${plural(overview.definitions, 'file')} well formed`);
  }
  const guards = overview.roleGuards;
  if (guards) {
    row(guards.problems > 0 ? warn : ok, 'Role guards', guards.problems > 0 ? `${plural(guards.problems, 'problem')}, see below` : `in place in the ${plural(guards.roles, 'role')}`);
  }
  if (report.sessionGuard) {
    const label = sessionGuardStateLabel(report.sessionGuard, c, input.command);
    const [mark, ...rest] = label.split(' ');
    const marked = /[✔✖⚠]/.test(mark);
    row(marked ? mark : skipped, 'Session guard', marked ? rest.join(' ') : label);
  }
  if (report.permissionPreset) {
    const preset: Record<string, [string, string]> = {
      wired: [ok, 'Wired (npm test/tsc/vitest/eslint pre-approved)'],
      off: [skipped, 'Off (declined)'],
      missing: [warn, 'Missing or partially removed'],
      'skipped-invalid': [warn, 'Not wired: settings.local.json is not valid JSON'],
    };
    row(preset[report.permissionPreset][0], 'Permission preset', preset[report.permissionPreset][1]);
  }
  const capability = report.claudeCapability;
  if (overview.audited.includes(DEFAULT_TARGET)) {
    const version = /\d+\.\d+\.\d+/.exec(capability?.version ?? '')?.[0];
    const minimum = capability?.profile?.minVersion;
    if (!version || !minimum) row(skipped, 'Claude Code version', 'not checked');
    else if (capability!.profile!.belowMinimum) row(fail, 'Claude Code version', `${version}, older than the minimum ${minimum}`);
    else row(ok, 'Claude Code version', `${version}, minimum ${minimum}`);
  }
  for (const { host, declared, missing } of overview.mcp) {
    const label = overview.mcp.length > 1 ? `MCP (${harnessName(host)})` : 'MCP servers';
    row(missing > 0 ? skipped : ok, label, `${declared - missing} of ${declared} set up${missing > 0 ? ', optional' : ''}`);
    // Not wrapped: the command stays whole.
    if (missing > 0 && !input.requestedHost) {
      rows.push(`${' '.repeat(26)}${host === DEFAULT_TARGET ? `Add them: ${connectCommand(overview, input)}` : `See them: ${asTyped(`agents doctor --host ${host}`, input.command)}`}`);
    }
  }
  const out = [c.bold('Checks'), ...rows];
  const commands = sessionGuardCommandLines(report.sessionGuardCommands).map(line => asTyped(line, input.command));
  // The lines with a command stay whole; the sentence for a missing CLI wraps.
  const manual = report.sessionGuardCommands?.manual && asTyped(report.sessionGuardCommands.manual, input.command);
  if (commands.length > 0) {
    out.push('  Session guard commands, for your own terminal:');
    for (const line of commands) out.push(...(manual && line.trim() === manual ? wrap(manual, width, '     ') : [line]));
  }
  return out;
}

const connectCommand = (overview: InstallOverview, input: DoctorViewInput): string =>
  asTyped(`agents connect${overview.scope === 'global' ? ' -g' : ''}`, input.command);

interface Entry {
  severity: 'issue' | 'warning';
  what: string;
  means?: string;
  items: { name?: string; fix?: string; note?: string }[];
  fix?: string;
  /** MCP servers of Claude Code: one command adds them. */
  connect?: boolean;
  /** The command takes the install away instead of repairing it. */
  remove?: boolean;
  /** The files that a `--force` repair writes over. */
  writes?: string[];
}

const KINDS: Record<Exclude<FindingKind, 'mcp' | 'retired' | 'unwritten'>, { what: (n: number) => string; means: string }> = {
  missing: { what: n => `${plural(n, 'installed file')} missing`, means: 'The harness cannot use what is not there.' },
  stale: { what: n => `${plural(n, 'file')} recorded under an old name`, means: 'A newer file took its place; the record still names the old one.' },
  edited: { what: n => `${plural(n, 'installed file')} edited by hand`, means: 'The managed marker is gone, so the file counts as yours.' },
  changed: { what: n => `${plural(n, 'installed file')} changed after installation`, means: `What runs is not what was installed. The repair writes the shipped text over your change. ${SAVED_FIRST}` },
  outdated: { what: n => `${plural(n, 'installed file')} older than this release`, means: 'This release ships a different text.' },
};

/** A command that a sentence ends with is shown on its own line instead. */
const withoutCommand = (message: string): string => message.replace(/\s*(?:Run|Re-run): agents [^]*$/, '');

/** The findings as they are listed: issues first, equal ones together. */
function entries(findings: readonly DoctorFinding[]): Entry[] {
  const grouped = new Map<string, DoctorFinding[]>();
  for (const [index, finding] of findings.entries()) {
    const key = !finding.kind || finding.kind === 'retired' || finding.kind === 'unwritten' ? `one:${index}`
      : `${finding.severity}|${finding.kind}|${finding.kind === 'mcp' ? (/--host (\S+?)\./.exec(finding.message)?.[1] ?? '') : finding.fix ?? ''}`;
    grouped.set(key, [...(grouped.get(key) ?? []), finding]);
  }
  return [...grouped.values()].map(group => {
    const [head] = group;
    const items = group.map(finding => ({ name: finding.item, fix: finding.fix, note: finding.note }));
    if (head.kind === 'mcp') {
      const host = harnessName(/--host (\S+?)\./.exec(head.message)?.[1] ?? '');
      return {
        severity: head.severity,
        connect: /--host (\S+?)\./.exec(head.message)?.[1] === DEFAULT_TARGET,
        what: `${plural(group.length, 'MCP server')} not set up for ${host}`,
        means: 'The roles that use them work with fewer tools. Add the ones you want; agents-universe never writes a credential. '
          + 'Where asked, sign in through /mcp. Put your own token or key in place of <...>.',
        items,
      };
    }
    if (head.kind && head.kind !== 'retired' && head.kind !== 'unwritten') {
      // An edit that holds nothing back is written over by the plain repair: say so, and not that the file counts as the user's.
      const means = head.kind === 'edited' && !head.writes && head.fix?.startsWith('agents update ') && !head.fix.includes('--force')
        ? `The managed marker is gone, but the repair writes the shipped text over your change. ${SAVED_FIRST}`
        : KINDS[head.kind].means;
      return { severity: head.severity, what: KINDS[head.kind].what(group.length), means, items, fix: head.fix, writes: head.writes };
    }
    if (head.kind === 'retired') {
      const what = 'Cline is no longer supported. Its files are left as they are: nothing updates them, and its files and guards are no longer checked.';
      return { severity: head.severity, what, items: [], fix: head.fix, remove: true };
    }
    return { severity: head.severity, what: plain(head.fix ? withoutCommand(head.message) : head.message), items: [], fix: head.fix };
  }).sort((a, b) => Number(a.severity === 'warning') - Number(b.severity === 'warning'));
}

function problemSection(list: readonly Entry[], input: DoctorViewInput, c: Colors): string[] {
  const overview = input.report.overview!;
  const hosts = overview.hosts;
  // One record holds every harness of the install, so removing a bundle removes it for all of them.
  const shared = hosts.filter(id => harnessFor(id)).length > 0 && hosts.some(id => !harnessFor(id));
  const { width, requestedHost } = input;
  const out: string[] = [c.bold('What needs attention')];
  const typed = (text: string): string => asTyped(text, input.command);
  for (const entry of list) {
    const mark = entry.severity === 'issue' ? c.red('✖') : c.yellow('⚠');
    const [head, ...rest] = typed(entry.what).split('\n');
    out.push(...wrap(head, width, '    ', `  ${mark} `));
    // A block that must be pasted keeps its own lines.
    if (rest.some(line => /^\s*[{}[\]"]/.test(line))) out.push(...rest.map(line => `    ${line}`));
    else for (const line of rest) out.push(...wrap(line, width, '    '));
    if (entry.connect) out.push(`    Add them: ${connectCommand(overview, input)}`);
    if (entry.means) out.push(...wrap(typed(entry.means), width, '    '));
    if (entry.remove && shared) {
      out.push(...wrap('The command removes the bundle for every harness of this install. Afterwards add it again for the ones you keep:', width, '    '));
      for (const fix of entry.fix?.split('\n') ?? []) {
        const back = addBackCommand(fix.split(' ')[2] ?? '<bundle>', hosts, overview.scope === 'global' ? ' -g' : '');
        if (back) out.push(`    Then: ${typed(back)}`);
      }
    }
    const servers = entry.items.some(item => item.name && item.fix !== entry.fix);
    const shown = requestedHost || servers ? entry.items : entry.items.slice(0, LIST_LIMIT);
    for (const item of shown) {
      if (!item.name) continue;
      out.push(`    ${item.name}`);
      if (entry.fix === undefined && item.fix && servers) out.push(`      ${typed(item.fix)}`);
      // The explanation above says once that nothing writes a credential.
      if (item.note) out.push(...wrap(typed(plain(item.note)).replace(/ \((?:run it yourself[^)]*?; )?agents-universe never writes a credential\)/g, ''), width, '      '));
    }
    // Any --host lists everything; the one named is a harness that is installed here.
    const listing = hosts.includes(DEFAULT_TARGET) ? DEFAULT_TARGET : hosts.find(id => harnessFor(id)) ?? DEFAULT_TARGET;
    if (entry.items.length > shown.length) out.push(`    and ${entry.items.length - shown.length} more (${typed(`agents doctor --host ${listing}`)} lists all)`);
    for (const fix of entry.fix?.split('\n') ?? []) out.push(`    ${entry.remove ? 'Remove it' : 'Repair'}: ${typed(fix)}`);
    if (entry.writes) {
      out.push(...wrap(`${typed('agents update')} leaves this bundle as it is while a file of it is edited. --force writes the shipped text over:`, width, '    '));
      for (const file of entry.writes) out.push(`      ${file}`);
      out.push(...wrap(SAVED_FIRST, width, '    '));
    }
    const whole = entry.fix ?? entry.what;
    if (/--(?:force|no-native|native)\b/.test(whole) && overview.scope === 'project' && overview.homeClaude) {
      out.push(...wrap('Without -g this command also reaches the install in your home folder.', width, '    '));
    }
  }
  return out;
}

const FEATURES: Record<string, string> = {
  commandExecutionPolicy: 'Shell command rules',
  hooks: 'Hooks',
  generate_image: 'Image generation',
  skills: 'Skills',
  workflows: 'Workflows',
  mcpServers: 'MCP servers',
};

function differenceSection(deltas: readonly TranslationLedgerEntry[], input: DoctorViewInput, c: Colors): string[] {
  const out: string[] = [];
  const full = input.requestedHost === DEFAULT_TARGET;
  for (const host of new Set(deltas.map(delta => delta.host))) {
    const native = host === DEFAULT_TARGET && input.report.overview?.nativeLane === true;
    // The ledger is written about translated copies: for a native install it is only a comparison, and only when it is asked for.
    if (native && !full) continue;
    out.push(c.bold(native ? `How ${harnessName(host)} compares with the shared base roles` : `Where ${harnessName(host)} works differently`));
    // Its workflow entry does not hold for the native package, which installs Claude Code workflows.
    // Features that the ledger explains in the same words are one line.
    const lines = new Map<string, string[]>();
    for (const delta of deltas.filter(entry => entry.host === host && !(native && entry.feature === 'workflows'))) {
      const how = delta.disposition === 'unsupported' ? 'not available' : 'limited';
      const text = `(${how}): ${plain(full ? delta.rationale : firstSentence(delta.rationale))}`;
      lines.set(text, [...(lines.get(text) ?? []), FEATURES[delta.feature] ?? delta.feature]);
    }
    for (const [text, features] of lines) out.push(...wrap(`${features.join(', ')} ${text}`, input.width, '    ', '  • '));
    if (!full && host === DEFAULT_TARGET) out.push(`  Full text: ${asTyped('agents doctor', input.command)} --host ${DEFAULT_TARGET}`);
  }
  return out;
}

function nextSection(input: DoctorViewInput, overview: InstallOverview, list: readonly Entry[], c: Colors): string[] {
  const out = [c.bold('Next step')];
  const typed = (text: string): string => asTyped(text, input.command);
  const g = overview.scope === 'global' ? ' -g' : '';
  if (!overview.installed) {
    if (overview.codex === 'lost') return [...out, `  Run the repair above, then: ${typed('agents doctor')}`];
    if (input.report.issues.length > 0) return [...out, `  Repair what is listed above, then run: ${typed('agents doctor')}`];
    const column = typed('agents add software-engineering').length + 3;
    const row = (command: string, what: string): string => `  ${typed(command).padEnd(column)}${what}`;
    return [...out, row('agents add', 'choose in the wizard'), row('agents add software-engineering', 'the engineering team'), row('agents list', 'all bundles')];
  }
  if (list.some(entry => entry.severity === 'issue')) return [...out, `  Repair what is marked ✖ above, then run: ${typed('agents doctor')}`];
  const [bundle] = overview.bundles;
  const retiredOnly = overview.hosts.length > 0 && overview.hosts.every(id => harnessFor(id) === undefined);
  // Removal first: a bundle added beside the old copies shares their record, and removing it would take both.
  if (retiredOnly) return [...out, '  Remove the old install with the command above, then:', `  ${typed('agents add')} ${bundle?.name ?? '<bundle>'} -t ${DEFAULT_TARGET}${g}`];
  if (list.some(entry => entry.fix && !entry.remove)) return [...out, `  Run the repair above, then: ${typed('agents doctor')}`];
  const startable = overview.hosts.some(id => id === DEFAULT_TARGET || id === 'agents' || id === 'gemini');
  const start = overview.bundles.find(entry => entry.starts !== false);
  if (!startable || !start) return [...out, overview.codex ? `  ${typed(CODEX_START)}` : '  Open this folder in your harness: the files are installed.'];
  // Beside another harness the line above starts that one.
  const codex = overview.codex ? [`  For Codex: ${typed(CODEX_START)}`] : [];
  // `agents start` picks Cline for a record that holds it without Claude Code, and refuses: name the harness that does start.
  const host = overview.hosts.includes('cline') && !overview.hosts.includes(DEFAULT_TARGET) ? ' --host antigravity' : '';
  // Without Claude Code there is nothing to start yet.
  if (overview.hosts.includes(DEFAULT_TARGET) && input.report.claudeCapability?.installed === false) {
    return [...out, `  Install Claude Code: ${CLAUDE_CODE_LINK}`, `  then: ${typed('agents start')} ${start.name}${g}`];
  }
  out.push(`  ${typed('agents start')} ${start.name}${g}${host}`);
  if (overview.hosts.includes(DEFAULT_TARGET)) {
    out.push(...wrap('or run claude in this folder: the roles and skills are already there.', input.width, '  '));
  }
  return [...out, ...codex];
}

function verdict(input: DoctorViewInput, list: readonly Entry[], installed: boolean, c: Colors): string {
  const issues = list.filter(entry => entry.severity === 'issue').length;
  const warnings = list.length - issues;
  if (issues > 0 || !input.report.valid) {
    const more = warnings > 0 ? `, ${plural(warnings, 'more thing needs', 'more things need')} attention` : '';
    return c.red(`✖ ${plural(Math.max(issues, 1), 'problem')} must be fixed${more}.`);
  }
  if (warnings > 0) return c.yellow(`⚠ ${plural(warnings, 'thing needs', 'things need')} your attention.`);
  return c.green(installed ? '✔ Everything that was checked is healthy.' : '✔ Healthy: nothing is installed here yet.');
}

/** MCP servers are optional: their commands are listed, and counted in the verdict, only for an asked harness. */
function listedEntries(input: Pick<DoctorViewInput, 'report' | 'requestedHost'>): Entry[] {
  return entries((input.report.findings ?? []).filter(finding => input.requestedHost || finding.kind !== 'mcp'));
}

/** A repair that doctor may run after a yes: a plain `agents update` of one name. */
export interface OfferedRepair {
  command: string;
  name: string;
  fanout?: string[];
}

/** The listed repairs that can be offered: never one with --force, a removal, or one that names nothing to update. */
export function offeredRepairs(input: Pick<DoctorViewInput, 'report' | 'requestedHost'>): OfferedRepair[] {
  if (!input.report.overview?.installed) return [];
  const found = new Map<string, OfferedRepair>();
  for (const { fix } of listedEntries(input)) {
    const match = /^agents update ([a-z0-9][\w.:-]*)( --fanout claude)?(?: -g)?$/.exec(fix ?? '');
    if (match) found.set(match[0], { command: match[0], name: match[1], ...(match[2] ? { fanout: [DEFAULT_TARGET] } : {}) });
  }
  return [...found.values()];
}

/** The one question. Where only some of the listed repairs can be run, it names them. */
export function repairQuestion(input: Pick<DoctorViewInput, 'report' | 'requestedHost' | 'command'>, offered: readonly OfferedRepair[]): string {
  const listed = new Set(listedEntries(input).flatMap(entry => entry.fix?.split('\n') ?? []));
  if (listed.size > offered.length) return `Run ${offered.map(repair => asTyped(repair.command, input.command)).join(' and ')} now?`;
  return offered.length > 1 ? `Run these ${offered.length} repairs now?` : 'Run this repair now?';
}

/** The edited files that the repair replaces, for above the question. */
export function renderRepairEdits(edited: readonly string[], width: number): string[] {
  if (edited.length === 0) return [];
  const sentence = edited.length === 1 ? 'You edited this file. The repair replaces it. Your version is saved first:'
    : `You edited ${edited.length} files. The repair replaces them. Your versions are saved first:`;
  const more = edited.length > LIST_LIMIT ? [`  and ${edited.length - LIST_LIMIT} more`] : [];
  return [...wrap(sentence, width), ...edited.slice(0, LIST_LIMIT).map(file => `  ${file}`), ...more];
}

/** The second check, after a repair: what is still open, and the closing line. */
export function renderChecked(input: DoctorViewInput): { lines: string[]; closing: string } {
  const c = pc.createColors(input.color);
  const list = listedEntries(input);
  const files = input.report.overview!.files;
  const count = files ? `${files.ok} of ${files.total} installed files ${files.compared ? 'unchanged' : 'present'}.` : '';
  if (list.length === 0 && input.report.valid) return { lines: [], closing: c.green(`✔ Checked again: ${count || 'healthy.'}`) };
  return { lines: [`Checked again: ${count}`.trimEnd(), '', ...problemSection(list, input, c)], closing: verdict(input, list, true, c) };
}

export function renderDoctor(input: DoctorViewInput): string[] {
  const c = pc.createColors(input.color);
  const overview = input.report.overview!;
  const out = [...infoSection(input, overview, c), '', ...harnessSection(input, overview, c), ''];
  // What cannot be read is listed also where nothing else is checked.
  const broken = entries((input.report.findings ?? []).filter(finding => finding.severity === 'issue'));
  const only = (sentence: string): string[] => {
    out.push(...wrap(sentence, input.width));
    if (!input.report.valid) out.push('', ...problemSection(broken, input, c), '', verdict(input, broken, overview.installed, c));
    return out;
  };
  if (input.requestedHost && !harnessFor(input.requestedHost) && !overview.hosts.includes(input.requestedHost)) {
    return only('Cline is no longer supported. Nothing of it is installed here, so there is nothing to check.');
  }
  const announced = announcedOnly(input.requestedHost, overview.hosts);
  if (announced) {
    const place = announced.order === undefined ? '' : ` It is number ${announced.order} in the order of coming harnesses.`;
    return only(`${fullName(announced)} is TBA: it is not available yet.${place} Nothing of it is installed here, so there is nothing to check.`);
  }
  const list = listedEntries(input);
  if (overview.installed) out.push(...checkSection(input, overview, c), '');
  if (list.length > 0) out.push(...problemSection(list, input, c), '');
  const differences = overview.installed ? differenceSection(input.report.declaredDeltas ?? [], input, c) : [];
  if (differences.length > 0) out.push(...differences, '');
  if (!input.asking) out.push(...nextSection(input, overview, list, c), '');
  out.push(verdict(input, list, overview.installed, c));
  return out;
}
