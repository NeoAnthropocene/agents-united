/**
 * The screens of `agents connect --host codex`, as connect-view.ts: data in, lines out, a command is never broken, and nothing that still needs a
 * sign-in is called connected.
 */
import pc from 'picocolors';
import { ownCodexCommand, STITCH_VARIABLE, type CodexOutcome, type CodexService, type CodexStep } from './codex-connect.js';
import { asTyped } from './own-command.js';
import { and, commandLines, facts, flow, ownCommandLines } from './connect-view.js';
import type { ServiceState } from './connect.js';

export const CODEX_CONNECT = 'agents connect --host codex';

const FOR_YOU = 'you, in all your projects';
const NO_CATALOGUE = 'Codex has not loaded its plugin catalogue yet. Start codex once, then run this again.';

export const codexIntro = (width: number): string[] => flow('Codex adds services for you, in all your projects.', width);
export const codexTbaLine = (width: number): string[] => flow('Codex itself is still TBA in agents add; this sets up services only.', width);

const titles = (services: readonly CodexService[]): string => and(services.map(service => service.title));

/** Never a table to write: one that holds only `enabled` makes every command of Codex fail. */
export function switchedOffLines(off: readonly CodexService[], file: string, width: number): string[] {
  return off.flatMap(({ title }) => flow(`${title} is there, and switched off in Codex. To switch it on, remove enabled = false from it, in ${file} or in this project's .codex/config.toml.`, width));
}

export function signInOpenLines(names: readonly string[]): string[] {
  return names.map(name => `Sign-in open: codex mcp login ${name}`);
}

export function noCatalogueLines(services: readonly CodexService[], width: number): string[] {
  return services.length === 0 ? [] : flow(`Not run: ${titles(services)}. ${NO_CATALOGUE}`, width);
}

/** Without Codex we cannot know which of OpenAI's two catalogues it has, so no command is shown for their plugins. */
export function unknownCatalogueLines(services: readonly CodexService[], width: number): string[] {
  return services.length === 0 ? [] : flow(`${titles(services)}: from OpenAI's catalogue of plugins. Codex says which catalogue it has, so the command is shown once Codex is installed.`, width);
}

export function needsTerminalLines(steps: readonly CodexStep[], width: number): string[] {
  if (steps.length === 0) return [];
  return [
    ...flow(`The sign-in of a hosted service needs you at a terminal, so this is not run: ${titles(steps.map(step => step.service))}. To run it yourself:`, width),
    ...commandLines(steps.flatMap(step => step.commands)),
  ];
}

/** What only the user sets up, because it takes their key: a command, or for Stitch the block that names the variable with the key. */
export function codexOwnLines(services: readonly CodexService[], file: string, width: number): string[] {
  return services.flatMap((service, index) => [
    ...(index > 0 ? [''] : []),
    ...(service.id === 'stitch'
      ? [...flow(`Stitch takes your own key from the variable ${STITCH_VARIABLE}. Set it, and add this to ${file}:`, width), ...commandLines([ownCodexCommand(service)])]
      : ownCommandLines([{ title: service.title, command: ownCodexCommand(service) }], width)),
  ]);
}

/** Said where Codex could not be asked and a `codex mcp add` is shown. */
export function lookFirstLines(shown: readonly string[], width: number): string[] {
  return shown.some(command => command.startsWith('codex mcp add '))
    ? flow('Look first with codex mcp list: codex mcp add replaces an entry of the same name.', width) : [];
}

/** Codex cannot be started: why, and what to type instead. `above`: the commands that this screen already shows. */
export function renderNoCodex(reason: string, commands: readonly string[], unknown: readonly CodexService[], width: number, above: readonly string[] = []): string[] {
  const look = lookFirstLines([...above, ...commands], width);
  return [
    ...flow(reason, width),
    ...(look.length > 0 ? ['', ...look] : []),
    ...(commands.length > 0 ? [...(look.length > 0 ? [] : ['']), 'Run these yourself:', ...commandLines(commands)] : []),
    ...(unknown.length > 0 ? ['', ...unknownCatalogueLines(unknown, width)] : []),
  ];
}

/**
 * Every service with its state and its commands, for a run without a terminal and without names. `commands` is empty where only Codex can tell.
 * `asked`: Codex answered; without that nothing is said about what it has.
 */
export function renderCodexList(input: { services: readonly { state: ServiceState; off: boolean; commands: readonly string[] }[]; asked: boolean; width: number; command?: string }): string[] {
  const { width, asked } = input;
  const out = input.services.flatMap(({ state, off, commands }) => {
    const { service } = state;
    const what = state.connected ? `set up (${state.connected === 'plugin' ? 'plugin' : 'MCP server'})`
      : off ? 'there, switched off in Codex'
        : [...(asked ? ['not set up here'] : []), ...facts(service)].join(' · ');
    const lines = state.connected || off ? [] : commands.length > 0 ? commandLines(commands) : flow(asked ? "A plugin of OpenAI's catalogue; its command shows once Codex has loaded the catalogue."
      : "A plugin of OpenAI's catalogue; its command depends on which catalogue Codex has.", width, '  ');
    return [...flow(`${service.title}: ${what}`, width, '  ', ''), ...lines];
  });
  return [...out, '', 'Nothing was changed. To add some:', `  ${asTyped(CODEX_CONNECT, input.command)} <name> <name>`];
}

/** What is about to be run, above the one question. */
export function renderCodexPlan(input: { steps: readonly CodexStep[]; file: string; width: number }): { lines: string[]; question: string } {
  const { steps, width } = input;
  const label = (name: string, value: string): string[] => flow(value, width, ' '.repeat(10), name.padEnd(10));
  const hosted = steps.filter(step => step.kind === 'hosted').map(step => step.service);
  const count = `${steps.length} ${steps.length === 1 ? 'service' : 'services'}`;
  return {
    lines: [
      ...steps.flatMap(({ service }, index) => label(index === 0 ? (steps.length === 1 ? 'Service' : 'Services') : '', [service.title, ...facts(service)].join(' · '))),
      ...label('Where', FOR_YOU),
      ...label('File', input.file),
      '',
      'Codex runs:',
      ...commandLines(steps.flatMap(step => step.commands)),
      ...(hosted.length > 0 ? ['', ...flow(`Codex opens your browser to sign in to ${titles(hosted)}.`, width)] : []),
    ],
    question: `Set up ${count} for you, in all your projects?`,
  };
}

/** `leftOut`: how many asked services were not run at all. */
export function renderCodexResult(input: {
  outcomes: readonly CodexOutcome[];
  steps: readonly CodexStep[];
  leftOut: number;
  width: number;
  color: boolean;
  command?: string;
}): { heading: string; lines: string[]; failed: boolean; added: number; closing: string } {
  const { outcomes, width, steps } = input;
  const c = pc.createColors(input.color);
  const stepOf = (service: CodexService): CodexStep => steps.find(step => step.service.id === service.id)!;
  const unconfirmed = outcomes.find(outcome => outcome.unconfirmed)?.unconfirmed;
  const added = outcomes.filter(outcome => outcome.ok && !outcome.already).map(outcome => outcome.service);
  const failed = outcomes.filter(outcome => !outcome.ok && !outcome.unconfirmed).map(outcome => outcome.service);
  const already = outcomes.filter(outcome => outcome.already).length;
  const plugins = added.filter(service => stepOf(service).kind === 'plugin');
  const servers = added.filter(service => stepOf(service).kind !== 'plugin');

  const rows = outcomes.flatMap(outcome => {
    const { service } = outcome;
    const { kind } = stepOf(service);
    if (outcome.unconfirmed) return [`? ${service.title}`, ...(outcome.message ? flow(outcome.message, width, '  ') : [])];
    if (outcome.already) return [`- ${service.title}`, ...flow('It is in Codex already, added meanwhile. Left as it is.', width, '  ')];
    if (outcome.ok) {
      const how = `${c.green('✔')} ${service.title}  ${kind === 'plugin' ? 'official plugin' : kind === 'hosted' ? 'hosted' : 'runs on this computer'}`;
      if (kind !== 'hosted') return [how];
      return outcome.signedIn ? [`${how} · signed in`] : [how, `  added, sign-in open: codex mcp login ${service.id}`];
    }
    const message = outcome.message ?? 'Codex did not say why.';
    const line = `${service.title}  ${message}`;
    const [first, ...rest] = line.length + 2 <= width ? [`✖ ${line}`] : [`✖ ${service.title}`, ...flow(message, width, '  ')];
    return [first!.replace('✖', c.red('✖')), ...rest];
  });

  if (unconfirmed) {
    return {
      heading: 'Could not be confirmed',
      lines: [...rows, '', ...flow(unconfirmed, width), ...flow('Run the same command again: it shows what is set up.', width)],
      failed: true,
      added: added.length,
      closing: '✖ Could not be confirmed.',
    };
  }

  const next: string[] = [];
  if (added.length > 0) next.push(...flow(`Start a new Codex session: it loads ${titles(added)} when it starts.`, width));
  next.push(...plugins.map(service => `Sign in: codex mcp login ${service.id}`));
  const apps = plugins.filter(service => service.id === 'figma' || service.id === 'github');
  if (apps.length > 0) next.push(...flow(`With a ChatGPT account, ${titles(apps)} can be under /plugins instead, as ${apps.length === 1 ? 'an app' : 'apps'}.`, width));

  const good: string[] = [];
  if (added.some(service => service.id === 'firecrawl')) {
    good.push(...flow('Firecrawl has a tool to keep from Codex. In config.toml, under [mcp_servers.firecrawl], add:', width), '  disabled_tools = ["firecrawl_save_skill"]');
  }
  const remove = [
    ...plugins.slice(0, 1).map(service => `codex plugin remove ${stepOf(service).plugin}`),
    ...servers.slice(0, 1).map(service => `codex mcp remove ${service.id}`),
  ];
  if (remove.length > 0) good.push('To take one away again:', ...commandLines(remove));

  const retry = failed.length > 0 ? ['To try again what failed:', `  ${asTyped(CODEX_CONNECT, input.command)} ${failed.map(service => service.id).join(' ')}`] : [];
  const section = (title: string, lines: string[]): string[] => (lines.length > 0 ? ['', c.bold(title), ...lines] : []);
  const total = outcomes.length - already + input.leftOut;
  const not = total - added.length;
  const nothingDue = not === 0 && added.length === 0;
  return {
    heading: added.length > 0 ? 'Added for you in Codex' : nothingDue ? 'Nothing had to be added' : 'Nothing was added',
    lines: [...rows, ...section('Next step', next), ...section('Good to know', good), ...(retry.length > 0 ? ['', ...retry] : [])],
    failed: not > 0,
    added: added.length,
    closing: nothingDue ? '✔ Nothing had to be added.'
      : not === 0 ? `✔ ${added.length} ${added.length === 1 ? 'service is' : 'services are'} added.`
      : `✖ ${not} of ${total} ${total === 1 ? 'service' : 'services'} ${not === 1 ? 'was' : 'were'} not added.`,
  };
}
