/**
 * The screens of `agents connect`: data in, lines out. Nothing here reads a file or a terminal, and a command is never broken.
 * What still needs a sign-in or a token is never called connected or working: it is "added".
 */
import { asTyped } from './own-command.js';
import pc from 'picocolors';
import { wrap } from './doctor-view.js';
import type { ClaudeService } from './claude-mcp-routes.js';
import type { ConnectOutcome, ConnectStep, ServiceState } from './connect.js';

type Scope = 'project' | 'global';

const ROUTES: Record<ClaudeService['route'], string> = {
  plugin: 'official plugin', hosted: 'hosted', local: 'runs on this computer', own: 'needs your own key',
};
const HOW: Record<NonNullable<ServiceState['connected']>, string> = { plugin: 'plugin', config: 'MCP server' };

const placeName = (scope: Scope): string => (scope === 'global' ? 'your home folder' : 'this project');
export const and = (names: readonly string[]): string =>
  (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '');
export const flow = (text: string, width: number, indent = '', first = indent): string[] => wrap(text, width, indent, first);

/** How one service is described: its route, what it asks of the user, and what to know before choosing it. */
export function facts(service: ClaudeService): string[] {
  return [ROUTES[service.route], ...(service.access === 'token' && service.route !== 'own' ? ['needs your token'] : []), ...(service.hint ? [service.hint] : [])];
}

export function serviceOption(state: ServiceState): { value: string; label: string; hint: string } {
  const { service } = state;
  return {
    value: service.id,
    label: service.title,
    hint: [service.what, ...facts(service), ...(state.needed === 'optional' ? ['optional'] : [])].join(' · '),
  };
}

export function connectedLines(states: readonly ServiceState[], width: number): string[] {
  const connected = states.filter(state => state.connected).map(state => `${state.service.title} (${HOW[state.connected!]})`);
  return connected.length > 0 ? flow(`Set up already: ${connected.join(', ')}`, width) : [];
}

export const connectorLine = (width: number): string[] =>
  flow('Already use one of these as a claude.ai connector? Leave it out here; /mcp in Claude Code shows it.', width);

/** The connector page of each service that is not set up and has one; an address is never broken. */
export function connectorLinks(states: readonly ServiceState[], width: number): string[] {
  const linked = states.filter(state => !state.connected && state.service.connectorUrl);
  if (linked.length === 0) return [];
  return [
    ...flow('Some also come as a claude.ai connector, which only you can approve, and then for all your projects:', width),
    ...linked.map(({ service }) => `  ${service.title}  ${service.connectorUrl}`),
  ];
}

/** Under the list: the services that need the user's own key in the command, which this command only prints. */
export function ownLines(states: readonly ServiceState[], width: number, base = 'agents connect'): string[] {
  const own = states.filter(state => state.service.route === 'own' && !state.connected);
  if (own.length === 0) return [];
  const command = `${base} ${own.map(state => state.service.id).join(' ')}`;
  return [
    ...flow(`Not in this list, because your own key goes into the command: ${and(own.map(state => state.service.title))}. To see the command:`, width),
    `  ${command}`,
  ];
}

/** Commands the user runs; each keeps its own lines. */
export function commandLines(commands: readonly string[]): string[] {
  return commands.flatMap(command => command.split('\n').map(line => `  ${line}`));
}

export function ownCommandLines(own: readonly { title: string; command: string }[], width: number): string[] {
  return own.flatMap((entry, index) => [
    ...(index > 0 ? [''] : []),
    ...flow(`${entry.title} needs your own key, so it is yours to run. Put the key in place of <...>:`, width),
    ...commandLines([entry.command]),
  ]);
}

/** Every service with its state and its command, for a run without a terminal and without names. */
export function renderServiceList(input: {
  services: readonly { state: ServiceState; command: string }[];
  scope: Scope;
  width: number;
  /** How this person types the program; `agents` when absent. */
  command?: string;
}): string[] {
  const { width } = input;
  const out = input.services.flatMap(({ state, command }) => {
    const { service } = state;
    const what = state.connected ? `set up (${HOW[state.connected]})`
      : ['not set up here', ...facts(service), ...(state.needed === 'optional' ? ['optional'] : [])].join(' · ');
    return [...flow(`${service.title}: ${what}`, width, '  ', ''), ...(state.connected ? [] : commandLines([command]))];
  });
  const flag = input.scope === 'global' ? ' -g' : '';
  return [...out, '', ...connectorLine(width), ...connectorLinks(input.services.map(entry => entry.state), width), '', 'Nothing was changed. To add some:', `  ${asTyped('agents connect', input.command)} <name> <name>${flag}`];
}

/** What is about to be run, above the one question. `files`: the files that Claude Code writes for these steps. */
export function renderConnectPlan(input: {
  steps: readonly ConnectStep[];
  scope: Scope;
  files: readonly string[];
  width: number;
  /** The roles installed in this scope are translated copies, which name no plugin's tools. */
  translatedRoles?: boolean;
  command?: string;
}): { lines: string[]; question: string } {
  const { steps, scope, width } = input;
  const label = (name: string, value: string): string[] => flow(value, width, ' '.repeat(10), name.padEnd(10));
  const count = `${steps.length} ${steps.length === 1 ? 'service' : 'services'}`;
  return {
    lines: [
      ...steps.flatMap(({ service }, index) => label(index === 0 ? (steps.length === 1 ? 'Service' : 'Services') : '', [service.title, ...facts(service)].join(' · '))),
      ...label('Where', placeName(scope)),
      ...label(input.files.length === 1 ? 'File' : 'Files', input.files.join(', ')),
      ...(scope === 'project' ? label('', 'A project file is shared with everyone who uses this repository.') : []),
      '',
      'Claude Code runs:',
      ...commandLines(steps.map(step => step.command)),
      ...(input.translatedRoles && steps.some(step => step.argv[0] === 'plugin') ? [
        '',
        ...flow("The installed roles, the lead included, are translated copies that cannot use a plugin's tools; only a session without a role can.", width),
        ...flow(asTyped(`To move them to the native package: agents update --native${scope === 'global' ? ' -g' : ''}`, input.command), width),
      ] : []),
    ],
    question: `Set up ${count} in ${placeName(scope)}?`,
  };
}

/** Claude Code cannot be started: why, and what to type instead. */
export function renderNoClaude(reason: string, steps: readonly ConnectStep[], width: number): string[] {
  return [...flow(reason, width), '', 'Run these yourself:', ...commandLines(steps.map(step => step.command))];
}

/** The name `claude mcp add` was given: the first word after the options and their values. */
function serverName(argv: readonly string[]): string | undefined {
  for (let index = 2; index < argv.length; index++) {
    if (argv[index]!.startsWith('-')) index++;
    else return argv[index];
  }
  return undefined;
}

export function renderConnectResult(input: {
  outcomes: readonly ConnectOutcome[];
  steps: readonly ConnectStep[];
  scope: Scope;
  width: number;
  color: boolean;
  command?: string;
}): { heading: string; lines: string[]; failed: boolean; added: number } {
  const { outcomes, width, scope } = input;
  const c = pc.createColors(input.color);
  const argvOf = (service: ClaudeService): readonly string[] => input.steps.find(step => step.service.id === service.id)?.argv ?? [];
  const added = outcomes.filter(outcome => outcome.ok).map(outcome => outcome.service);
  const failed = outcomes.filter(outcome => !outcome.ok).map(outcome => outcome.service);
  const plugins = added.filter(service => argvOf(service)[0] === 'plugin');
  const servers = added.filter(service => argvOf(service)[0] === 'mcp');
  const scopeFlag = scope === 'global' ? 'user' : 'project';

  const rows = outcomes.flatMap(outcome => {
    const { service } = outcome;
    if (outcome.ok) {
      const how = argvOf(service)[0] === 'plugin' ? ROUTES.plugin : ROUTES[service.route === 'plugin' ? 'hosted' : service.route];
      return [`${c.green('✔')} ${service.title}  ${how}`];
    }
    const message = outcome.message ?? 'Claude Code did not say why.';
    const line = `${service.title}  ${message}`;
    // Too long for one line: the message goes below the title.
    const [first, ...rest] = line.length + 2 <= width ? [`✖ ${line}`] : [`✖ ${service.title}`, ...flow(message, width, '  ')];
    return [first!.replace('✖', c.red('✖')), ...rest];
  });

  const next: string[] = [];
  if (plugins.length > 0) next.push(...flow('In an open Claude session: /reload-plugins --force', width));
  if (servers.length > 0) next.push(...flow(`Start Claude Code again: it loads ${and(servers.map(service => service.title))} when it starts.`, width));
  const signIn = added.filter(service => service.access === 'sign-in');
  if (signIn.length > 0) next.push(...flow(`Sign in: type /mcp, then pick ${and(signIn.map(service => service.title))}`, width));
  for (const variable of new Set(added.flatMap(service => (service.access === 'token' && service.tokenVariable ? [service.tokenVariable] : [])))) {
    next.push(...flow(`Set ${variable} in your environment before you start Claude Code`, width));
  }

  const good: string[] = [];
  for (const service of added) {
    if (service.deny) good.push(...flow(`${service.title} has a tool to keep from Claude. In /permissions, add this deny rule:`, width), `  ${service.deny}`);
  }
  const remove = [
    ...plugins.slice(0, 1).map(service => `claude plugin uninstall ${argvOf(service)[2]} --scope ${scopeFlag}`),
    ...servers.slice(0, 1).map(service => `claude mcp remove ${serverName(argvOf(service)) ?? service.id} --scope ${scopeFlag}`),
  ];
  if (remove.length > 0) good.push('To take one away again:', ...commandLines(remove));

  const retry = failed.length > 0
    ? ['To try again what failed:', `  ${asTyped('agents connect', input.command)} ${failed.map(service => service.id).join(' ')}${scope === 'global' ? ' -g' : ''}`]
    : [];
  const section = (title: string, lines: string[]): string[] => (lines.length > 0 ? ['', c.bold(title), ...lines] : []);
  return {
    heading: added.length > 0 ? `Added in ${placeName(scope)}` : 'Nothing was added',
    lines: [...rows, ...section('Next step', next), ...section('Good to know', good), ...(retry.length > 0 ? ['', ...retry] : [])],
    failed: failed.length > 0,
    added: added.length,
  };
}
