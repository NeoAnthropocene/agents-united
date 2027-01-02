import { cac } from 'cac';
import pc from 'picocolors';
import { intro, outro, spinner as clackSpinner, note as clackNote, log, select as clackSelect, multiselect as clackMultiselect, autocomplete, autocompleteMultiselect, confirm, text, isCancel } from '@clack/prompts';
import fs from 'fs-extra';
import { realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AmbiguousNameError, RegistryResolver } from './core/registry.js';
import { unsupportedSkillNames } from './core/host-profile.js';
import { itemName } from './core/single-items.js';
import { notInReleaseMessage } from './core/release.js';
import { ownPackageVersion } from './core/package-version.js';
import { BackupRun } from './core/backup.js';
import { savedFilesLines } from './core/backup-view.js';
import { asTyped, typedCommand } from './core/own-command.js';
import { InstallEngine } from './core/installer.js';
import { checkFactoryArtifact } from './core/factory-check.js';
import { checkSharedPair } from './core/shared-pair.js';
import { runSkillCheck, skillCheckExitCode, skillCheckUsageResult } from './core/skill-check.js';
import { bundleCheckExitCode, bundleCheckUsageResult, runBundleCheck } from './core/bundle-check.js';
import { ruleCheckExitCode, ruleCheckUsageResult, runRuleCheck } from './core/rule-check.js';
import { runWorkflowCheck, workflowCheckExitCode, workflowCheckUsageResult } from './core/workflow-check.js';
import type { FactoryCheckResult } from './core/types.js';
import { CODEX_STATE_DIR, SIDECAR_DIR, codexStateDir, isCodexStateDir, isSidecarDir, lockfilePathIn, resolveStateDir, workspaceRootOf } from './core/state-dir.js';
import { besideRefusal } from './core/codex-install.js';
import { CODEX_PLACE_REFUSAL, codexGuardOption, codexGuardPlanLine, codexGuardStaysLine, codexUpdateGuard } from './core/codex-guard-switch.js';
import { codexHooksHere } from './core/codex-guard-install.js';
import { UNREADABLE_CODEX, codexRecordBroken, isCodexRecord } from './core/lockfile-check.js';
import { CODEX_BUNDLE, CODEX_LEAD, CODEX_START, CODEX_START_ARGS } from './core/codex-projector.js';
import { CODEX_DASH_TASK, codexEndText, codexInstallAbove, codexPlanText, codexStartingText, launchCodex, planCodexStart } from './core/codex-launcher.js';
import { InTheWayError } from './core/files-in-the-way.js';
import { RECOMMENDED_LABEL, bundleRows, matchesBundle, sortBundles, statusLabel, type BundleChoice } from './core/choice-view.js';
import { bundleWorkflows, describedWorkflows, ownWorkflows, workflowLines, type DescribedWorkflows } from './core/bundle-workflows.js';
import { isWorkflow, shortWorkflowName } from './core/workflow-names.js';
import { flow, renderInstallPlan, renderInstallResult, renderStoppedInstall, renderRemovePlan, renderUpdatePlan, renderUpdateResult } from './core/install-view.js';
import { CHECK_HOME, UPDATE_OR_REMOVE, WHICH_TEAM, homeMenu, renderHome, teamMenu, updateMenu, type HomeInput, type HomeRow } from './core/home-view.js';
import { closest, nameErrorLines, renderFirstScreen, unknownCommandLines, usageErrorLines } from './core/entry-view.js';
import { connectedLines, connectorLine, connectorLinks, ownCommandLines, ownLines, renderConnectPlan, renderConnectResult, renderNoClaude, renderServiceList, serviceOption } from './core/connect-view.js';
import { connectable, connectedServices, findClaude, ownCommand, pick, planConnect, runConnect, translatedRoles, type ConnectStep, type ServiceState } from './core/connect.js';
import {
  codexConfigFile, codexService, codexServices, codexStatus, findCodex, ownCodexCommand, planCodex, readCodex, runCodex, signedOutOf,
  type CodexService, type CodexState,
} from './core/codex-connect.js';
import {
  CODEX_CONNECT, codexIntro, codexOwnLines, codexTbaLine, needsTerminalLines, noCatalogueLines, renderCodexList, renderCodexPlan, renderCodexResult, renderNoCodex,
  signInOpenLines, switchedOffLines, lookFirstLines,
} from './core/codex-connect-view.js';
import { claudeServices } from './core/claude-mcp-routes.js';
import { AgentHostAdapter } from './core/adapter.js';
import { HeldByBundleError, NotInstalledError, UninstallEngine } from './core/uninstaller.js';
import { InventoryScanner, homeReachSentence, isHomeFolder } from './core/inventory.js';
import { UpdateEngine } from './core/updater.js';
import { DoctorEngine } from './core/doctor.js';
import { claudeDiagnosticsToShow, claudeShimRefusal, offeredRepairs, renderChecked, renderDoctor, renderRepairEdits, repairQuestion, sessionGuardCommandLines, sessionGuardStateLabel, wrap, type DoctorViewInput, type OfferedRepair } from './core/doctor-view.js';
export { claudeDiagnosticsToShow, sessionGuardCommandLines, sessionGuardStateLabel };
import { ClaudeLauncher } from './core/claude-launcher.js';
import type { ClaudeActivationPlan } from './core/claude-launcher.js';
import { ClaudeCapabilityProbe } from './core/claude-capabilities.js';
import { AntigravityLauncher } from './core/antigravity-launcher.js';
import type { AntigravityActivationPlan } from './core/antigravity-launcher.js';
import { AntigravityCapabilityProbe } from './core/antigravity-capabilities.js';
import { PrerequisiteChecker, describeRequiredMcps, prerequisiteStatusLabel } from './core/prerequisites.js';
import { McpLocationRegistry } from './core/mcp-locations.js';
import { explicitNativeFlag } from './core/native-flag.js';
import { linkedSkillAdvice, listLinkedSkills } from './core/skill-links.js';
import { installedClaudeWorkflows, nativeWorkflowNote } from './core/native-workflows.js';
import { displaySessionGuardPath, resolveSessionGuardFile, sessionGuardScriptPath } from './core/session-guard.js';
import { nativeTeamNote, sessionGuardReach } from './core/native-teams.js';
import { isKnownHost, HARNESS_LINEUP, HOST_REGISTRY, KNOWN_HOST_IDS, planInstallTargets, installTargetHostKeys, splitHostList, checkHarnessIds, harnessFor, fullName, asHostId, harnessLineupNote, recordedHostIds, retiredMessage, addBackCommand, tbaOnlyHostIds, ALLOW_TBA_FLAG, DEFAULT_TARGET, RETIRED_HOSTS } from './core/hosts.js';
import type { RecordedInstall } from './core/hosts.js';
import { dropKeys, keyboardHold, type KeyboardHold } from './core/keyboard-hold.js';
import { BACK_CODE, MENU_ENV } from './core/menu-sign.js';
import type { InstallScope, InstallMethod, InstallOptions, AgentHost, BundleDefinition, BundleTier, InstalledPackageRecord, PrerequisiteItemCheck, ProjectionInfo, ExecutionMode, ClaudeCapabilityReport, ResolvedAssets, LockfileManifest } from './core/types.js';
import { EXECUTION_MODES, assetOwners, isEmptyContributorBundle } from './core/types.js';

export const cli = cac('agents-universe');
const registry = new RegistryResolver();
const installer = new InstallEngine(registry);
/** How this person types the program; `say` puts it into every command that a screen names. */
const COMMAND = typedCommand();
const say = (text: string): string => asTyped(text, COMMAND);
/**
 * The closing line of a command that could replace or delete files, also one that failed. Which edited files it saved, and where, stands
 * directly above that line, after every box: a long list of files would push it out of sight.
 */
function closeWithSaved(backups: BackupRun, closing: string): void {
  const lines = savedFilesLines(backups.saved, backups.dryRun === true, process.cwd());
  if (lines.length > 0) console.log(`\n${lines.join('\n')}`);
  outro(say(closing));
}
/** The exit code of a program that Ctrl+C stopped, as a shell gives it. */
const STOPPED_CODE = 130;
/**
 * Every spinner of ours. clack reads the keyboard while it turns and answers Ctrl+C, and Esc, with exit code 0, as if the work were done.
 * A command that is stopped there ends with 130 and says how things stand. `finish`: the command that finishes the work, where this
 * spinner stands for writing.
 */
function spinner(finish?: () => string): ReturnType<typeof clackSpinner> {
  const drawn = clackSpinner();
  const stopped = (code: number): void => {
    if (code !== 0) return;
    process.exitCode = STOPPED_CODE;
    if (finish) log.message([...wrapText('Stopped. Some files may be missing or half written. To finish, run:', screenWidth(), ''), `  ${pc.cyan(say(finish()))}`].join('\n'));
    outro(pc.yellow(finish ? 'Stopped before the end.' : 'Stopped. Nothing was changed.'));
  };
  const ending = <Args extends unknown[]>(end: (...args: Args) => void) => (...args: Args): void => {
    process.off('exit', stopped);
    end(...args);
  };
  return {
    ...drawn,
    start: message => {
      process.off('exit', stopped);
      drawn.start(message);
      // After clack's own listener, which draws the last line of the spinner.
      process.on('exit', stopped);
    },
    stop: ending(message => drawn.stop(message)),
    error: ending(message => drawn.error(message)),
    cancel: ending(message => drawn.cancel(message)),
    clear: ending(() => drawn.clear()),
  };
}
/** Our lists without clack's line of key help: a short list says enough by itself. */
const select: typeof clackSelect = options => clackSelect({ ...options, showInstructions: false });
const multiselect: typeof clackMultiselect = options => clackMultiselect({ ...options, showInstructions: false });
/** A note wraps to the terminal. In a pipe or a file there is no width: clack would assume 80 columns and break a command or a path in two. */
function note(text: string, title: string, asIs = false): void {
  // An activation plan shows what the harness is really given.
  const message = asIs ? text : say(text);
  if (typeof process.stdout.columns === 'number') return clackNote(message, title);
  const output = { columns: 100_000, write: (text: string) => process.stdout.write(text) } as unknown as NodeJS.WriteStream;
  clackNote(message, title, { output });
}
/** The end of a command that failed. What stood in the way before the first write is listed above the closing line. */
function closeWithError(backups: BackupRun, error: any): void {
  if (!(error instanceof InTheWayError)) return closeWithSaved(backups, pc.red(`Error: ${error.message}`));
  log.message(error.lines.map(say).flatMap(line => (line.startsWith('  ') ? [line] : wrap(line, screenWidth()))).join('\n'));
  // An update can switch the session guard before it looks at the files (it says so itself).
  closeWithSaved(backups, pc.red((error as { sessionGuardChanged?: number }).sessionGuardChanged ? 'Error: nothing else was changed.' : 'Error: nothing was changed.'));
}
const uninstaller = new UninstallEngine(registry);
const scanner = new InventoryScanner(registry);
const updater = new UpdateEngine(registry, scanner, installer);
const CONTRIBUTOR_LABEL = 'Developers only: contribute to Agents Universe';
const CONTRIBUTOR_GUIDANCE = 'Author Agents Universe artifacts for local drafts or a reviewed PR to dev.';
const DEPARTMENT_LABELS: Record<string, string> = {
  universal: 'Universal Autonomous Department',
  engineering: 'Software Engineering & Delivery',
  architecture: 'System Architecture & SRE',
  design: 'Product Design & UI/UX',
  marketing: 'Growth & Marketing Operations',
  security: 'Security Operations',
  research: 'Deep Technical Research',
  business: 'Business Strategy & Economics',
  organization: 'Organization Bundles (Cross-Functional)',
  contributor: CONTRIBUTOR_LABEL,
};
/** ADR 0112: said when `--session-guard` turns the guard on. */
const TEAM_LIMIT_NOTE = 'The session guard also holds each installed lead to its team, in headless runs too.';

function unavailableBundleBadge(bundle: BundleDefinition): string {
  return isEmptyContributorBundle(bundle) ? pc.yellow(' [Unavailable]') : '';
}

export function underConstructionNotice(bundle: BundleDefinition): string {
  const heading = `The bundle "${bundle.name}" is currently under active construction (status: under-construction).\n`;
  if (bundle.internal) {
    return heading
      + 'It is the template for contributors who build an organization Bundle, not a team to work with.\n'
      + 'Copy its entry in registry/bundles.json and replace the example values. See docs/organization-bundles.md.';
  }
  if (bundle.name === 'agent-factory') {
    return heading
      + '`author-skill` creates or repairs one skill folder and prepares draft evidence.\n'
      + '`author-rule` creates or repairs one rule file and prepares draft evidence.\n'
      + '`author-workflow` creates or repairs one native Claude workflow for an existing Skill and prepares draft evidence.\n'
      + '`author-contract` prepares a shared definition/contract pair; `factory-realizer` prepares one Claude agent draft.\n'
      + '`factory-evaluator` gives an independent read-only review of a draft; `factory-sync` plans host-update syncs, read-only.\n'
      + 'Development of this repository: the factory lead with builder, author, triager, code review and research workers.\n'
      + 'First delivery: Claude Code CLI. Use:\n'
      + 'agents add agent-factory -t claude --allow-under-construction --copy -y\n'
      + 'Validation requires a reviewed source checkout and Node.js 24+. Local work ends with a draft; live invocation remains unverified.';
  }
  return heading
    + 'Its orchestrators, workflows, and specialized skills are being authored and are not ready for production use.\n\n'
    + 'Planned Capabilities:\n'
    + '• Lead Orchestrator with Firecrawl & GitHub MCP tool calling\n'
    + '• Full-stack web, design & SEO delivery workflows\n'
    + '• Dual Execution Modes (Operational / Brainstorming)';
}

/** Harnesses whose copies no command writes again; `remove` takes them away. */
const TARGET_OPTION_HELP = `Harness to set up (default: ${DEFAULT_TARGET}). Only ${DEFAULT_TARGET} (Claude Code, the pilot harness) is available; the others are TBA`;
const ALLOW_TBA_HELP = 'For contributors building the next harnesses: allow a TBA harness that has code. Unsupported';
const START_OPTION_HELP = 'No longer supported';

/** The host ids of a `--target` or `--fanout` value, lower case. */
function requestedIds(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  const raw: string[] = Array.isArray(value) ? value.map(String) : splitHostList(String(value));
  // `grok` is what the line-up calls the id `cursor`.
  return raw.map(h => asHostId(h.trim().toLowerCase())).filter(Boolean);
}

function startRefusal(bundle: string | undefined): string {
  return `Error: nothing was changed. --start is no longer supported: install first, then run: agents start ${bundle ?? '<bundle>'}`;
}

function stop(message: string): never {
  outro(pc.red(say(message)));
  process.exit(1);
}

/**
 * The one gate of `add`, `init` and `update`, before anything is written: a TBA or retired harness is refused, and an unknown id is an
 * error when nothing valid is left beside it, else a warning.
 */
function gateHarnesses(
  asked: { target?: string[]; fanout?: string[] },
  opts: { allowTba?: boolean; identifier?: string; flag?: string },
): { target: string[]; fanout: string[] } {
  const target = checkHarnessIds(asked.target ?? [], opts);
  const fanout = checkHarnessIds(asked.fanout ?? [], opts);
  const refusals = Array.from(new Set([...target.refusals, ...fanout.refusals]));
  if (refusals.length > 0) stop(`Error: nothing was changed.\n${refusals.join('\n')}`);

  const projectable = fanout.valid.filter(h => isKnownHost(h) && HOST_REGISTRY[h].projectionCapable);
  const invalidFanout = [...fanout.unknown, ...fanout.valid.filter(h => !projectable.includes(h))];
  const unknown = Array.from(new Set([...target.unknown, ...invalidFanout]));
  if (unknown.length > 0) {
    const askedSomething = (asked.target?.length ?? 0) > 0 || (asked.target === undefined && (asked.fanout?.length ?? 0) > 0);
    if (askedSomething && target.valid.length === 0 && projectable.length === 0) {
      stop(`Error: unknown host id(s): ${unknown.join(', ')}. Use -t ${DEFAULT_TARGET}.`);
    }
    if (target.unknown.length > 0) note(`Ignoring unknown host id(s): ${target.unknown.join(', ')}`, 'Invalid target');
    if (invalidFanout.length > 0) note(`Ignoring invalid fanout host id(s): ${invalidFanout.join(', ')}`, 'Invalid fanout');
  }
  return { target: target.valid, fanout: projectable };
}

/** The ids of a `-t` value that only says where to look (`remove`, `update`): a harness that is TBA or retired is a place too. */
function knownTargets(value: unknown): string[] | undefined {
  const ids = requestedIds(value);
  if (ids.length === 0) return undefined;
  const unknown = ids.filter(id => !isKnownHost(id));
  const known = ids.filter(isKnownHost);
  if (known.length === 0) stop(`Error: unknown host id(s): ${unknown.join(', ')}. Valid ids: ${KNOWN_HOST_IDS.join(', ')}.`);
  if (unknown.length > 0) note(`Ignoring unknown host id(s): ${unknown.join(', ')}`, 'Invalid target');
  return known;
}

/** The lockfiles of one scope: the state folder and the folder of each harness that is installed into directly. */
async function recordedInstalls(scope: InstallScope): Promise<RecordedInstall[]> {
  const dirs = new Set([resolveStateDir(scope), ...KNOWN_HOST_IDS.filter(h => h !== 'agents').map(h => AgentHostAdapter.resolveHostDir(scope, h as AgentHost))]);
  // ADR 0156: the native Codex package has a record of its own, in a project only.
  if (scope === 'project' && !isHomeFolder()) dirs.add(codexStateDir(process.cwd()));
  const locks = await Promise.all(Array.from(dirs, async dir => {
    const lock: unknown = await fs.readJson(lockfilePathIn(dir)).catch(() => null);
    return isCodexStateDir(dir) && !isCodexRecord(lock) ? null : lock;
  }));
  return locks.filter((lock): lock is RecordedInstall => lock !== null && typeof lock === 'object');
}

const isNativeCodex = (lock: RecordedInstall): boolean => lock.nativeLanes?.codex === true;

/** Whether this project has the native Codex package, with this Bundle where one is named. */
async function codexInstalled(bundle?: string): Promise<boolean> {
  return (await recordedInstalls('project')).some(lock => isNativeCodex(lock) && (!bundle || !!lock.installed?.bundles?.includes(bundle)));
}

/** Whether every install that is recorded here and in the home folder is the native Codex package. */
async function codexAlone(): Promise<boolean> {
  const locks = [...await recordedInstalls('project'), ...await recordedInstalls('global')].filter(lock => recordedHostIds(lock).length > 0);
  return locks.length > 0 && locks.every(isNativeCodex);
}

/** ADR 0156: what a command says where the Codex record is there but cannot be read, and nothing else is installed; else undefined. */
async function unreadableCodex(): Promise<string | undefined> {
  if (isHomeFolder() || !await codexRecordBroken(process.cwd())) return undefined;
  const others = [...await recordedInstalls('project'), ...await recordedInstalls('global')];
  if (others.some(other => recordedHostIds(other).length > 0)) return undefined;
  return UNREADABLE_CODEX;
}

/** For `update` and `remove`: stops where that record is all there is, and says that it is passed over beside another install. */
async function checkCodexRecord(options: { global?: boolean; target?: unknown }): Promise<void> {
  if (options.global) return;
  const broken = await unreadableCodex();
  if (broken) stop(broken);
  if (!options.target && !isHomeFolder() && await codexRecordBroken(process.cwd())) log.warn(say(UNREADABLE_CODEX));
}

const harnessNames = (ids: readonly string[]): string => [...new Set(ids.map(id => harnessFor(id)?.name ?? id))].join(' and ');

/**
 * ADR 0156: whether `codex` among the asked harnesses means the native package, which is not so with --no-native or where the Codex
 * files of that are installed. The package beside another harness is refused here, before a question or a write.
 */
async function nativeCodex(asked: readonly string[], names: string, scope: InstallScope): Promise<boolean> {
  if (!asked.includes('codex') || explicitNativeFlag(process.argv) === false) return false;
  if ((await recordedInstalls(scope)).some(lock => recordedHostIds(lock).includes('codex') && !isNativeCodex(lock))) return false;
  const beside = asked.filter(id => id !== 'codex');
  if (beside.length > 0) stop(`Error: nothing was changed. ${besideRefusal(names, beside, scope === 'global', scope === 'global' || isHomeFolder(), scope === 'project' && await codexInstalled())}`);
  return true;
}

/** ADR 0156: with codex alone, --no-native chooses the earlier Codex files only, so what is installed beside them keeps its method. */
function claudeNativeFlag(asked: readonly string[]): boolean | undefined {
  const flag = explicitNativeFlag(process.argv);
  return flag === false && asked.every(id => id === 'codex') ? undefined : flag;
}

/** The edited files of a planned run; a path below another root than this folder is written in full. */
function savedPaths(run: BackupRun): string[] {
  return run.saved.map(entry => (path.resolve(entry.root) === path.resolve(process.cwd()) ? entry.file : path.join(entry.root, ...entry.file.split('/'))));
}

let keyboardOfStdin: KeyboardHold | undefined;
const keyboard = (): KeyboardHold => (keyboardOfStdin ??= keyboardHold(process.stdin));
/** The running command was started by the home menu or the catalogue, which hold the keyboard. */
let fromMenu = false;
// A program of the menu leaves raw mode on, so that no gap opens before the menu reads again.
process.on('exit', () => {
  if (keyboardOfStdin?.held && !fromMenu) keyboardOfStdin.release();
});

/** The first thing of a command that the menu can start: who started it, and the keyboard held where it may ask. */
function beginCommand(yes: unknown): void {
  fromMenu = process.env[MENU_ENV] === '1';
  delete process.env[MENU_ENV];
  if (mayAsk(yes)) keyboard().hold();
}

/** Questions are asked only with a terminal on both sides, without -y, and not where CI is set: a runner can offer a terminal that nobody reads. */
function mayAsk(yes: unknown): boolean {
  return process.stdin.isTTY === true && process.stdout.isTTY === true && !process.env.CI && !yes;
}

/** No question can be put here and `-y` did not answer it: a command that asks in a terminal then writes nothing. */
const cannotAsk = (yes: unknown): boolean => !yes && !mayAsk(yes);

function stopUnasked(command: string, names: readonly string[], options: object): never {
  const again = [command, ...names, ...typedOptions({ ...options }), '-y'].join(' ');
  return stop(`Error: nothing was changed, nobody can be asked here. To go ahead, run: ${again}`);
}

function cancelled(): void {
  outro(pc.yellow('Cancelled. Nothing was changed.'));
}

/** Esc, a "No" or a Cancel row ended the command with nothing changed: the menu is told so, and goes one step back. */
function markBack(): void {
  if (fromMenu) process.exitCode = BACK_CODE;
}

function stepOut(): void {
  cancelled();
  markBack();
}

/** A question with a step before it says so. Under the menu the first question of a command has one too. */
const backHint = (message: string, stepBefore = true): string => (stepBefore || fromMenu ? `${message} Esc goes back.` : message);

/**
 * Work between two questions: no key reaches the next one, and Ctrl+C ends the command. `word`: shown with a spinner while it takes.
 */
async function whileBusy<T>(work: () => Promise<T>, word?: string, interrupt: () => void = cancelled): Promise<T> {
  const shown = word === undefined ? undefined : clackSpinner({ withGuide: false });
  const others = new Set(process.stdin.rawListeners('keypress'));
  shown?.start(word);
  // clack would end the program on Esc too; Ctrl+C is answered below.
  for (const listener of process.stdin.rawListeners('keypress')) {
    if (!others.has(listener)) process.stdin.removeListener('keypress', listener as () => void);
  }
  const stop = keyboardOfStdin?.held || fromMenu
    ? dropKeys(process.stdin, () => {
      shown?.clear?.();
      interrupt();
      process.exit(0);
    })
    : undefined;
  try {
    return await work();
  } finally {
    await stop?.();
    shown?.clear?.();
  }
}

/** The width of a screen: the terminal less the bar on the left. */
function screenWidth(): number {
  return Math.min(Math.max((process.stdout.columns || 80) - 3, 40), 97);
}

type InstallRun = Awaited<ReturnType<InstallEngine['install']>>;

/** Everything the lockfiles of these scopes record as installed. */
async function installedItems(...scopes: InstallScope[]): Promise<{ bundles: string[]; items: string[]; all: string[] }> {
  const locks = (await Promise.all(scopes.map(recordedInstalls))).flat();
  const bundles = locks.flatMap(lock => lock.installed?.bundles ?? []);
  const others = locks.flatMap(lock => [...(lock.installed?.agents ?? []), ...(lock.installed?.skills ?? []), ...(lock.installed?.items ?? [])]);
  const items = locks.flatMap(lock => lock.installed?.items ?? []);
  return { bundles: [...new Set(bundles)], items: [...new Set(items)], all: [...new Set([...bundles, ...others, ...others.map(name => name.replace(/\.md$/, ''))])] };
}

/** The departments that `add domain:<name>` takes. */
const addableDepartments = (): string[] => Object.keys(DEPARTMENT_LABELS).filter(domain => domain !== 'contributor');

/** The full name nearest to a typed one; short names and aliases count, letter case and a slash at the end do not. */
async function suggestedName(typed: string): Promise<string | undefined> {
  if (typed.startsWith('domain:')) {
    // Often the name of a Bundle: its department is meant.
    const name = typed.slice('domain:'.length).toLowerCase().replace(/[\\/]+$/, '');
    const domain = (await registry.getBundle(name))?.domain ?? closest(name, addableDepartments());
    return domain && addableDepartments().includes(domain) ? `domain:${domain}` : undefined;
  }
  const all = await registry.find('');
  const items = [...all.agents, ...all.skills, ...all.workflows].map(entry => entry.replace(/\.md$/, ''));
  const short = new Map(items.map(name => [name.replace(/^(subagent|workflow)-/, ''), name]));
  const near = closest(typed.replace(/[\\/]+$/, ''), [...all.bundles.flatMap(b => [b.name, ...(b.aliases ?? [])]), ...items, ...short.keys()]);
  return near && ((await registry.getBundle(near))?.name ?? (items.includes(near) ? near : short.get(near)));
}

/** `update`, `start` and `remove` with a name that is not installed, or that nothing has: say which, and end with exit code 1. */
async function failOnName(command: 'update' | 'start' | 'remove', typed: string, name: string, installed: readonly string[], global: boolean): Promise<never> {
  const there = (await installedItems(global ? 'project' : 'global')).all.includes(name);
  const known = there || await registry.resolve(name).then(() => true, () => false);
  const suggestion = known ? undefined : await suggestedName(typed);
  const elsewhere = there ? `agents ${command} ${name}${global ? '' : ' -g'}` : undefined;
  log.message(nameErrorLines({ typed, name, known, installed, suggestion, global, elsewhere, removing: command === 'remove' }).map(say).join('\n'));
  stop(`Error: nothing was ${command === 'start' ? 'started' : 'changed'}.`);
}

/** An alias becomes the real name of the Bundle, and a short name the full one of the item; a name that is itself recorded as installed stays. */
async function realName(typed: string): Promise<string> {
  if ((await installedItems('project', 'global')).bundles.includes(typed)) return typed;
  const bundle = await registry.getBundle(typed).catch(() => null);
  if (bundle) return bundle.name;
  const item = await registry.resolve(typed).catch(error => (error instanceof AmbiguousNameError ? stop(`Error: ${error.message}`) : null));
  return item && !item.targetBundle ? itemName(item) : typed;
}

/** The installed Bundles that hold an agent, Skill, rule or workflow, with the place of each. */
async function holdersOf(item: string, scopes: readonly InstallScope[]): Promise<{ name: string; scope: InstallScope }[]> {
  const holders = new Map<string, { name: string; scope: InstallScope }>();
  for (const scope of scopes) {
    for (const lock of await recordedInstalls(scope) as Partial<LockfileManifest>[]) {
      // The Codex record lists files by path, and its items by name.
      if (lock.nativeLanes?.codex && [...lock.installed?.skills ?? [], ...lock.installed?.agents ?? []].some(name => name.replace(/\.md$/, '') === item.replace(/\.md$/, ''))) {
        for (const name of lock.installed?.bundles ?? []) holders.set(`${scope}:${name}`, { name, scope });
      }
      for (const [file, record] of Object.entries(lock.files ?? {})) {
        if (file.split('/')[1]?.replace(/\.md$/, '') !== item.replace(/\.md$/, '')) continue;
        for (const name of assetOwners(record)) if (lock.installed?.bundles?.includes(name)) holders.set(`${scope}:${name}`, { name, scope });
      }
    }
  }
  return [...holders.values()];
}

/** One line for each recorded name that this release no longer has. */
function notInReleaseLines(missing: ReadonlyArray<{ name: string; scope: InstallScope }>): string[] {
  return missing.flatMap(({ name, scope }) => wrap(say(notInReleaseMessage(name, scope)), screenWidth()));
}

/** `update` and `remove` of an item that is there only because a Bundle brings it: names the Bundle and its command. */
function failOnHeldItem(command: 'update' | 'remove', item: string, holders: readonly { name: string; scope: InstallScope }[]): never {
  log.message([
    ...wrapText(`${item} is part of ${[...new Set(holders.map(holder => bundleTitle(holder.name)))].join(', ')} and is ${command}d with it.`, screenWidth(), ''),
    ...holders.map(holder => say(`${command === 'update' ? 'Update' : 'Remove'} the Bundle: agents ${command} ${holder.name}${holder.scope === 'global' ? ' -g' : ''}`)),
  ].join('\n'));
  return stop('Error: nothing was changed.');
}

/** Why Claude Code has nothing to open for this install, or undefined when the lead's file is there. */
async function missingLead(bundle: string, resolution: Awaited<ReturnType<ClaudeLauncher['resolveInstallation']>>): Promise<string | undefined> {
  const orchestrator = bundle === 'agent-factory' ? undefined : (await registry.leadingBundle(bundle))?.orchestrator;
  const file = ClaudeLauncher.coordinatorFile(orchestrator, resolution.nativeFactoryMain);
  if (await fs.pathExists(path.join(resolution.workspace, file))) return undefined;
  if (orchestrator || resolution.nativeFactoryMain) {
    return `Claude projection "${file}" was not found in ${resolution.workspace}.\n` +
      `Run 'agents update ${bundle} --fanout claude' before starting an --agent session.`;
  }
  return `"${bundle}" has no lead that agents start can open.\n` +
    `Add a Bundle that has one: agents add software-engineering${resolution.scope === 'global' ? ' -g' : ''}`;
}

/** Whether `agents start` of this install would find its lead in Claude Code. */
async function startsInClaude(bundle: string, scope: InstallScope): Promise<boolean> {
  try {
    return await missingLead(bundle, await new ClaudeLauncher().resolveInstallation(bundle, { global: scope === 'global', cwd: process.cwd() })) === undefined;
  } catch {
    return false;
  }
}

function bundleTitle(name: string): string {
  if (name.startsWith('domain:')) return DEPARTMENT_LABELS[name.slice('domain:'.length)] ?? name;
  return BUNDLE_DISPLAY_NAMES[name]?.title ?? name;
}

/** The files of the installed items in a `.agents/` library, from the workspace root; links are followed. */
async function libraryFiles(targetDir: string, installed: ResolvedAssets): Promise<string[]> {
  const found: string[] = [];
  const walk = async (file: string): Promise<void> => {
    const stat = await fs.stat(file).catch(() => null);
    if (stat?.isDirectory()) for (const entry of await fs.readdir(file)) await walk(path.join(file, entry));
    else if (stat) found.push(path.relative(workspaceRootOf(targetDir), file).split(path.sep).join('/'));
  };
  for (const [folder, names] of Object.entries({ agents: installed.agents, skills: installed.skills, rules: installed.rules, workflows: installed.workflows })) {
    for (const name of names) await walk(path.join(targetDir, folder, name));
  }
  return found;
}

/** The files of an install. An entry without a kind reports on a settings file of the user's, which is not one of ours. */
const installedPaths = (projections: readonly ProjectionInfo[]): string[] =>
  projections.filter(projection => projection.kind !== undefined).map(projection => projection.path.replace(/\\/g, '/'));

/** Files per top folder, each file once. */
function countByFolder(files: Iterable<string>): { folder: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const file of new Set(files)) {
    const [top, ...rest] = file.split(/[\\/]/);
    const folder = rest.length > 0 ? `${top}/` : top;
    counts.set(folder, (counts.get(folder) ?? 0) + 1);
  }
  return [...counts].map(([folder, count]) => ({ folder, count }));
}

/** The screen after `add`, `init` and the install from `list`: what is there now and what comes next. */
async function installScreen(input: {
  /** The names of one command, in the order of the install. */
  identifiers: readonly string[];
  scope: InstallScope;
  /** The harness ids of this install. */
  targets: readonly string[];
  result: Awaited<ReturnType<InstallEngine['install']>>;
  /** Required things that were not found. */
  missing?: readonly PrerequisiteItemCheck[];
  notes?: readonly string[];
}): Promise<{ heading: string; lines: string[]; closing: string }> {
  const { identifiers, scope, targets, result, missing = [] } = input;
  const [identifier] = identifiers as [string, ...string[]];
  const several = identifiers.length > 1;
  const installed = result.installed;
  const flag = scope === 'global' ? ' -g' : '';
  const domain = identifier.startsWith('domain:') ? identifier.slice('domain:'.length) : undefined;
  const bundle = domain ? null : await registry.getBundle(identifier).catch(() => null);
  const kind = domain ? 'department' : bundle ? 'bundle' : 'item';
  const behind = await Promise.all(identifiers.map(async name => (name.startsWith('domain:') ? registry.membersOf(name.slice('domain:'.length)) : [await registry.getBundle(name)])));
  const members = [...new Map(behind.flat().filter(member => member !== null).map(member => [member.name, member])).values()];
  // As the question counted them: a department is its Bundles.
  const singles = behind.filter(([member]) => !member).length;
  const title = kind === 'item' ? identifier : bundleTitle(bundle?.name ?? identifier);
  const claude = targets.includes(DEFAULT_TARGET);
  const codex = result.targetDirs.some(isCodexStateDir);

  const short = (name: string): string => name.replace(/\.md$/, '').replace(/^subagent-/, '');
  const agents = [...new Set(installed.agents.map(short))];
  const leads = await Promise.all(identifiers.map(async name => {
    const leader = (await registry.leadingBundle(name).catch(() => undefined))?.orchestrator;
    return leader && agents.includes(short(leader)) ? short(leader) : undefined;
  }));
  const lead = codex ? CODEX_LEAD : leads[0];
  const skills = [...new Set(installed.skills)];

  const files = installedPaths(result.projections);
  for (const dir of result.targetDirs) if (!isSidecarDir(dir) && !isCodexStateDir(dir)) files.push(...await libraryFiles(dir, installed));

  const locks = await Promise.all(result.targetDirs.map(async dir => ({ dir, lock: await fs.readJson(lockfilePathIn(dir)).catch(() => null) as LockfileManifest | null })));
  const state = locks.find(entry => entry.lock !== null);
  const record = state?.lock?.sessionGuard;
  const written = record !== undefined && !('off' in record) ? record : undefined;
  const userWide = scope === 'global' || (written !== undefined && path.isAbsolute(written.file));
  const guard = written || claude ? { state: written ? 'on' as const : 'off' as const, reach: userWide ? 'home' as const : 'project' as const } : undefined;

  const starts = async (name: string): Promise<boolean> =>
    (name.startsWith('domain:') || await registry.getBundle(name).catch(() => null) !== null)
    && (claude ? startsInClaude(name, scope) : targets.every(id => isKnownHost(id) && HOST_REGISTRY[id].profile === 'antigravity'));
  // One line for each lead: Bundles with the same one open the same session.
  const start: string[] = [];
  for (const [index, name] of identifiers.entries()) {
    if (leads.indexOf(leads[index]) === index && await starts(name)) start.push(say(`agents start ${name}${flag}`));
  }
  if (codex) start.push(say(CODEX_START));
  const workflows = installedClaudeWorkflows(result.projections);
  const reach = workflows.length > 0 && scope === 'global' ? (await homeReachSentence(scope)).trim() : '';
  const linked = new Set<string>();
  for (const dir of result.targetDirs) for (const name of await listLinkedSkills(path.join(dir, 'skills'))) linked.add(name);

  // A Bundle leaves such a Skill out without a word; a Skill that was named is said.
  const cannotRun = claude ? unsupportedSkillNames(registry.getRegistryDir(), DEFAULT_TARGET) : new Set<string>();
  const notRun = identifiers.filter((name, index) => !name.startsWith('domain:') && !behind[index]![0] && cannotRun.has(name));
  const unsupported = !several && notRun.length > 0;
  const working = identifiers.filter(name => !notRun.includes(name));

  const notes = [
    unsupported ? 'Claude Code has no way to run this Skill, so no copy was written for it.'
      : notRun.length > 0 ? `Claude Code has no way to run ${notRun.join(', ')}, so no copy was written for ${notRun.length > 1 ? 'them' : 'it'}.` : undefined,
    installed.leftOut ? `Left out: ${installed.leftOut.join(', ')}, which is under construction.` : undefined,
    ...result.projections.flatMap(projection => projection.warnings),
    linkedSkillAdvice([...linked], installed.targetBundle),
    targets.includes('agents') && result.projections.length === 0
      ? `Antigravity reads the main library (.agents/, its skills in .agents/skills/) directly. For Claude Code run: agents update ${identifier} --fanout ${DEFAULT_TARGET}`
      : undefined,
    targets.includes('agents') || targets.includes('gemini')
      ? 'Antigravity CLI finds new skills after /skills reload; in the app, restart it or use @<skill_name>.'
      : undefined,
    ...(input.notes ?? []),
    reach,
  ].filter((entry): entry is string => !!entry);

  const brought = await Promise.all(identifiers.map(name => bundleWorkflows(registry, name)));
  // The doctor's count holds the required servers too; the ones named as not found are not counted twice.
  const setup = state && !codex ? await DoctorEngine.mcpSetup(state.dir, claude ? 'claude' : 'antigravity') : { missing: 0 };
  const mcpMissing = Math.max(0, setup.missing - missing.filter(item => item.type === 'mcp').length);

  const titles = identifiers.map(name => bundleTitle(name));
  const { heading, lines } = renderInstallResult({
    command: COMMAND,
    title: several && singles > 0 ? 'items' : title,
    name: identifier,
    kind: several ? 'several' : kind,
    scope,
    lead: several ? sharedLead(leads, titles) : lead,
    team: several || kind === 'bundle' ? agents.filter(name => !leads.includes(name)) : [],
    bundles: several ? working.map(name => bundleTitle(name)) : domain ? members.map(member => bundleTitle(member.name)) : undefined,
    skills: skills.filter(skill => !notRun.includes(skill)).length,
    // Those the named Bundles bring, their own first, then any other.
    workflows: [...new Set([...brought.flatMap(team => [...team.own, ...team.fromParent]), ...skills.filter(isWorkflow)])]
      .filter(skill => skills.includes(skill) && !notRun.includes(skill)),
    files: countByFolder(files),
    guard,
    agentTeam: claude && state?.lock?.nativeLane === true && members.some(member => member.tier === 'organization'),
    // A department is started by its own name, and opens the lead of its first Bundle.
    start,
    reload: claude && working.length > 0 ? ['/reload-skills'] : [],
    mcpMissing,
    connect: claude,
    missing: missing.map(item => item.name),
    dynamicWorkflows: workflows,
    notes: [...new Set(notes)],
    closing: result.closing,
    width: screenWidth(),
    color: pc.isColorSupported,
  });
  const count = members.length + singles - notRun.length;
  const closing = unsupported ? pc.yellow(`⚠ ${title} is installed, but Claude Code does not support it.`)
    : !several ? pc.green(`✔ ${title} is installed.`)
      : notRun.length > 0 ? pc.yellow(`⚠ ${count} of ${count + notRun.length} items ${count === 1 ? 'is' : 'are'} installed for Claude Code.`)
        : pc.green(`✔ ${count} ${singles === 0 ? 'Bundles' : 'items'} are installed.`);
  return { heading, lines, closing };
}

/** "x, for both" where all have one lead; otherwise each lead with the title that it leads. */
function sharedLead(leads: readonly (string | undefined)[], titles: readonly string[]): string | undefined {
  const distinct = [...new Set(leads.filter(lead => lead !== undefined))];
  if (distinct.length === 1 && !leads.includes(undefined)) return `${distinct[0]}, for ${leads.length === 2 ? 'both' : `all ${leads.length}`}`;
  return distinct.map(lead => `${lead} (${titles[leads.indexOf(lead)]})`).join(', ') || undefined;
}

function statusBadge(bundle: BundleDefinition): string {
  return statusLabel(bundle) + unavailableBundleBadge(bundle);
}

/** Rows of a search list: what is left of the window below the question. */
const listRows = (): number => Math.min(Math.max((process.stdout.rows || 24) - 10, 5), 12);

/** How a question ended: answered, Esc (one step back) or Ctrl+C (end this command). */
type Reply<T> = { key: 'answer'; value: T } | { key: 'back' } | { key: 'stop' };

/** Asks, and tells Esc from Ctrl+C: clack answers both with the same cancel sign. */
async function ask<T>(question: () => Promise<T | symbol>): Promise<Reply<T>> {
  let last: string | undefined;
  const remember = (_text: string | undefined, key?: { name?: string }): void => { last = key?.name; };
  process.stdin.on('keypress', remember);
  try {
    const value = await question();
    if (!isCancel(value)) return { key: 'answer', value: value as T };
    return { key: last === 'escape' ? 'back' : 'stop' };
  } finally {
    process.stdin.off('keypress', remember);
  }
}

type Step = () => Promise<'next' | 'back' | 'stop' | 'skip'>;

/** Questions one after the other; Esc goes to the one before that was asked. 'back': Esc in the first one. */
async function inSteps(steps: readonly Step[]): Promise<'done' | 'back' | 'stop'> {
  let direction = 1;
  let at = 0;
  while (at >= 0 && at < steps.length) {
    const outcome = await steps[at]!();
    if (outcome === 'stop') return 'stop';
    if (outcome !== 'skip') direction = outcome === 'next' ? 1 : -1;
    at += direction;
  }
  return at < 0 ? 'back' : 'done';
}

/** What was picked for `add`, so that the lists open again as they were left. */
interface Picking {
  department: string;
  chosen: string[];
}

/** The row for the `full` Bundle, the same in `add` and in the catalogue. */
async function everythingRow(): Promise<{ value: string; label: string; hint: string }> {
  const { agents, skills } = await registry.resolve('full');
  return { value: 'full', label: 'Add everything (the full Bundle)', hint: `${agents.length} agents, ${skills.length} Skills; most projects need one Bundle` };
}

/** Department, then the Bundles, or one single item. `again`: where the user comes back from. */
async function pickIdentifiers(again?: Picking): Promise<Reply<Picking>> {
  const bundles = await registry.listBundles();
  const inDomain = (domain: string): BundleDefinition[] =>
    bundles.filter(b => b.domain === domain || (domain === 'organization' && b.tier === 'organization'));
  const hint = (domain: string): string => {
    const count = inDomain(domain).length;
    if (domain === 'contributor') return CONTRIBUTOR_GUIDANCE;
    if (domain === 'universal') return 'meta-skills baseline + full suite';
    return domain === 'organization' ? 'cross-functional teams with prerequisites' : `${count} specialized team${count > 1 ? 's' : ''}`;
  };
  // The one Bundle for contributors, and `full`, have no second list.
  const direct = (domain: string): string[] | undefined => {
    if (domain === 'full') return [domain];
    return domain === 'contributor' ? inDomain(domain).slice(0, 1).map(b => b.name) : undefined;
  };
  let department = again?.department;
  let reopen = department !== undefined && direct(department) === undefined;
  for (;;) {
    if (!reopen) {
      const reply = await ask<string>(async () => select({
        message: backHint('Department', false),
        initialValue: department,
        options: [
          { value: '__search__', label: 'All departments', hint: 'type to search' },
          ...Object.entries(DEPARTMENT_LABELS).map(([value, label]) => ({ value, label, hint: hint(value) })),
          await everythingRow(),
          { value: '__item__', label: 'One agent, Skill or workflow' },
        ],
      }));
      if (reply.key !== 'answer') return reply;
      department = reply.value;
    }
    reopen = false;
    const domain = department!;
    const alone = direct(domain);
    if (alone) return { key: 'answer', value: { department: domain, chosen: alone } };
    const marked = domain === again?.department ? again.chosen : undefined;
    const reply = domain === '__item__' ? await pickItem(marked?.[0]) : await pickBundles(domain, domain === '__search__' ? bundles : inDomain(domain), marked);
    if (reply.key === 'back') continue;
    return reply.key === 'answer' ? { key: 'answer', value: { department: domain, chosen: reply.value } } : reply;
  }
}

async function pickItem(before?: string): Promise<Reply<string[]>> {
  const all = await registry.find('');
  const kinds = [['Agent', all.agents], ['Skill', all.skills], ['Workflow', all.workflows]] as const;
  const items = new Map(kinds.flatMap(([kind, names]) => names.map(name => [name.replace(/\.md$/, ''), `[${kind}] ${name.replace(/\.md$/, '')}`] as const)));
  const reply = await ask<string>(() => autocomplete({
    message: 'Which one? Esc goes back.',
    placeholder: 'type a name, for example: git',
    maxItems: listRows(),
    initialValue: before,
    options: [...items].map(([value, label]) => ({ value, label })),
    filter: (query, option) => query.toLowerCase().split(/\s+/).every(word => String(option.label).toLowerCase().includes(word)),
  }));
  if (reply.key !== 'answer') return reply;
  return typeof reply.value === 'string' ? { key: 'answer', value: [reply.value] } : { key: 'stop' };
}

async function pickBundles(domain: string, members: BundleDefinition[], marked?: string[]): Promise<Reply<string[]>> {
  const choices: BundleChoice[] = sortBundles(members.filter(b => b.status !== 'under-construction'), Object.keys(DEPARTMENT_LABELS)).map(b => ({
    name: b.name,
    title: `${bundleTitle(b.name)}${statusBadge(b)}`,
    department: `${(b.domain ?? '').charAt(0).toUpperCase()}${(b.domain ?? '').slice(1)}`,
    text: [BUNDLE_DISPLAY_NAMES[b.name]?.summary ?? b.description, ...(b.aliases ?? [])].join(' '),
  }));
  const whole = `domain:${domain}`;
  const wholeLabel = `All ${members.length} Bundles of this department`;
  const reply = await ask<string[]>(() => autocompleteMultiselect({
    message: 'Which Bundles? Mark with Tab. Esc goes back.',
    placeholder: 'type a name or a topic, for example: backend',
    maxItems: listRows(),
    required: true,
    initialValues: marked,
    options: [
      // Only ordinary department domains offer a batch install.
      ...(domain !== '__search__' && canInstallEntireDomain(domain, members.length) ? [{ value: whole, label: wholeLabel }] : []),
      ...bundleRows(choices, screenWidth(), pc.dim),
    ],
    filter: (query, option) => {
      const choice = choices.find(entry => entry.name === option.value);
      return choice ? matchesBundle(query, choice) : wholeLabel.toLowerCase().includes(query.trim().toLowerCase());
    },
  }));
  if (reply.key !== 'answer') return reply;
  return Array.isArray(reply.value) && reply.value.length > 0 ? reply : { key: 'stop' };
}

/** Where `add` installs, how, and with the session guard or not. */
interface AddSettings {
  scope: InstallScope;
  method: InstallMethod;
  guard: boolean;
}

/** "Where?", "Link or copy" and the guard. 'back': Esc in "Where?", with nothing changed. */
async function askSettings(now: AddSettings, asks: { scope: boolean; method(scope: InstallScope): boolean; guard(scope: InstallScope): Promise<boolean> }): Promise<Reply<AddSettings>> {
  const draft = { ...now };
  const outcome = await inSteps([
    async () => {
      if (!asks.scope) return 'skip';
      const reply = await ask<InstallScope>(() => select({
        message: backHint('Where?'),
        initialValue: draft.scope,
        options: [
          { value: 'project', label: 'This project', hint: 'tracked in Git and shared with the team' },
          { value: 'global', label: 'Your home folder', hint: 'available in all your projects' },
        ],
      }));
      if (reply.key !== 'answer') return reply.key;
      draft.scope = reply.value;
      return 'next';
    },
    async () => {
      if (!asks.method(draft.scope)) return 'skip';
      const reply = await ask<InstallMethod>(() => select({
        message: backHint('Link or copy the files?'),
        initialValue: draft.method,
        options: [
          { value: 'symlink', label: 'Symlink', hint: 'one source; package updates show at once' },
          { value: 'copy', label: 'Copy', hint: 'independent files that work offline' },
        ],
      }));
      if (reply.key !== 'answer') return reply.key;
      draft.method = reply.value;
      return 'next';
    },
    async () => {
      if (!await asks.guard(draft.scope)) return 'skip';
      const reply = await ask<boolean>(() => confirm({ message: backHint('Add the session guard?'), initialValue: draft.guard }));
      if (reply.key !== 'answer') return reply.key;
      draft.guard = reply.value === true;
      return 'next';
    },
  ]);
  return outcome === 'done' ? { key: 'answer', value: draft } : { key: outcome };
}

/** Each name once, a parent Bundle before the ones that build on it. */
async function installOrder(names: readonly string[]): Promise<string[]> {
  const depth = async (name: string): Promise<number> => {
    let steps = 0;
    for (let bundle = await registry.getBundle(name); bundle?.parentBundle && steps < 10; bundle = await registry.getBundle(bundle.parentBundle)) steps += 1;
    return steps;
  };
  const ranked = await Promise.all([...new Set(names)].map(async name => ({ name, depth: await depth(name) })));
  return ranked.sort((a, b) => a.depth - b.depth).map(entry => entry.name);
}

/**
 * The flags of the `agents add` that runs, for the command that finishes it, written anew from the parsed options: typed words can be
 * joined (`-gf`) or hold their value (`--global=true`). The place and the method are those of the run, which a question can have changed.
 */
function finishingFlags(options: Readonly<Record<string, unknown>>, scope: InstallScope, copy: boolean): string[] {
  return [...typedOptions({ ...options, global: undefined, symlink: undefined, copy: undefined }), ...(scope === 'global' ? ['-g'] : []), ...(copy ? ['--copy'] : [])];
}

/** The options of the running command as they would be typed. */
function typedOptions(options: Readonly<Record<string, unknown>>): string[] {
  const native = explicitNativeFlag(process.argv);
  const flags: string[] = native === undefined ? [] : [native ? '--native' : '--no-native'];
  for (const { name, rawName, config } of cli.matchedCommand?.options ?? []) {
    const value = options[name];
    if (name === 'native' || value === undefined || value === config.default) continue;
    const long = /--[\w-]+/.exec(rawName)![0];
    if (value === false) flags.push(long.replace('--', '--no-'));
    else if (value === true || value === '') flags.push(name === 'yes' ? '-y' : name === 'global' ? '-g' : long);
    else {
      const text = Array.isArray(value) ? value.join(',') : String(value);
      flags.push(long, /[\s"]/.test(text) ? JSON.stringify(text) : text);
    }
  }
  return flags;
}

/** The Guard line for a Codex install in this folder: what the flag or the answer asks for, else what the install keeps. */
async function codexGuardLine(flag: unknown, planned: InstallRun): Promise<string> {
  const recorded = await fs.readJson(lockfilePathIn(codexStateDir(process.cwd()))).catch(() => null);
  const here = await codexHooksHere(process.cwd());
  const blocked = here.linked || here.off;
  if (flag === undefined && recorded?.codexGuard) return codexGuardStaysLine(recorded.codexGuard.everySession, blocked);
  return codexGuardPlanLine(flag === undefined ? planned.codexEverySession === true : flag === 'project' || flag === true, blocked);
}

/** Several installs of one command as one result: every file and name once, and every warning. */
function joinResults(results: readonly InstallRun[]): InstallRun {
  const union = (key: 'agents' | 'skills' | 'workflows' | 'rules'): string[] => [...new Set(results.flatMap(result => result.installed[key]))];
  const leftOut = [...new Set(results.flatMap(result => result.installed.leftOut ?? []))];
  const projections = new Map<string, ProjectionInfo>();
  for (const projection of results.flatMap(result => result.projections)) {
    const before = projections.get(projection.path);
    projections.set(projection.path, before ? { ...before, kind: before.kind ?? projection.kind, warnings: [...new Set([...before.warnings, ...projection.warnings])] } : projection);
  }
  return {
    ...results.at(-1)!,
    targetDirs: [...new Set(results.flatMap(result => result.targetDirs))],
    projections: [...projections.values()],
    planned: [...new Set(results.flatMap(result => result.planned ?? []))],
    installed: {
      ...results.at(-1)!.installed,
      agents: union('agents'), skills: union('skills'), workflows: union('workflows'), rules: union('rules'),
      leftOut: leftOut.length > 0 ? leftOut : undefined,
    },
  };
}

/**
 * With no `-t`, an install that is only for TBA harnesses, or only for Cline, is not joined by a second one for Claude Code without
 * being asked.
 */
async function refuseSecondInstall(scope: InstallScope, command: string): Promise<void> {
  const locks = await recordedInstalls(scope);
  const flag = scope === 'global' ? ' -g' : '';
  const recorded = Array.from(new Set(locks.flatMap(recordedHostIds)));
  if (recorded.length > 0 && recorded.every(id => RETIRED_HOSTS.includes(id))) {
    const bundles = Array.from(new Set(locks.filter(lock => recordedHostIds(lock).length > 0).flatMap(lock => lock.installed?.bundles ?? [])));
    stop(
      `Error: nothing was changed. The install recorded here is for Cline only, and Cline is no longer supported.\n` +
        `No second install for Claude Code was started. First remove the old install, which removes each bundle for every harness of that install:\n` +
        (bundles.length > 0 ? bundles : ['<identifier>']).map(bundle => `  agents remove ${bundle}${flag}`).join('\n') +
        `\nThen install for Claude Code:\n` +
        `  ${command}${flag} -t ${DEFAULT_TARGET}`
    );
  }
  const ids = tbaOnlyHostIds(locks);
  if (ids.length === 0) return;
  const names = Array.from(new Set(ids.map(id => { const row = harnessFor(id); return row ? fullName(row) : id; }))).join(', ');
  stop(
    `Error: nothing was changed. The install recorded here is for ${names} only, which is TBA.\n` +
      `No second install for Claude Code was started. Choose one:\n` +
      `  ${command}${flag} -t ${DEFAULT_TARGET}\n` +
      `  ${command}${flag} -t ${ids.join(',')} ${ALLOW_TBA_FLAG}`
  );
}

/** What a user of the native package has to know after `add` or after a move to it: dynamic workflows, and the guard of an Agent Team. */
async function printNativeNotes(projections: readonly ProjectionInfo[], bundles: string[], targetDirs: string[], global: boolean, askedGuard: boolean): Promise<void> {
  // Plan 032 close-out — the native Claude lane swaps three skills for dynamic workflows, which Pro keeps off until switched on.
  const workflowNote = nativeWorkflowNote(projections, global);
  if (workflowNote) {
    const reach = await homeReachSentence(global ? 'global' : 'project');
    note(wrapText(say(`${workflowNote}${reach ? `\n${reach.trim()}` : ''}`), 68, '').join('\n'), 'Dynamic workflows');
  }
  if (!projections.some(p => p.host === 'claude')) return;
  const lockfiles = await Promise.all(targetDirs.map(dir => fs.readJson(lockfilePathIn(dir)).catch(() => null)));
  const lock = lockfiles.find(entry => entry !== null) as { nativeLane?: boolean; sessionGuard?: Record<string, unknown> } | undefined;
  const guarded = lock?.sessionGuard !== undefined && !('off' in lock.sessionGuard);
  // ADR 0036 — a native Tier-2 bundle runs as an Agent Team, and only the settings-level guard protects a teammate.
  for (const bundle of new Set(bundles)) {
    const definition = await registry.getBundle(bundle).catch(() => null);
    const teamNote = nativeTeamNote({ bundle, tier: definition?.tier, nativeLane: lock?.nativeLane === true, sessionGuard: guarded });
    if (teamNote) note(wrapText(say(teamNote), 68, '').join('\n'), 'Agent Team');
  }
  if (askedGuard && guarded) note(wrapText(TEAM_LIMIT_NOTE, 68, '').join('\n'), 'Session guard');
}

const NATIVE_HELP = 'Claude Code: install the native package (native roles, workflows and guards; Skills and rules from the shared base). The default for a new install, so it is not needed';
const NO_NATIVE_HELP = 'Claude Code: use translated copies instead, the previous method. Recorded, so later commands keep it';

/** Where the Claude Code installs of a scope stand: none yet (a new one is native), and what is recorded. */
async function claudeInstalls(scope: InstallScope): Promise<RecordedInstall[]> {
  return (await recordedInstalls(scope)).filter(lock => recordedHostIds(lock).includes(DEFAULT_TARGET));
}

/** `add` cannot switch part of an install: the other bundles would keep the old method. Re-adding the only bundle can. */
async function refuseMixedInstall(installs: readonly RecordedInstall[], flag: boolean | undefined, identifiers: readonly string[], scope: InstallScope): Promise<void> {
  if (flag === undefined) return;
  const mixes = installs.some(lock => flag !== (lock.nativeLane === true) && [...(lock.installed?.bundles ?? []), ...(lock.installed?.items ?? [])].some(name => !identifiers.includes(name)));
  if (mixes) {
    stop(`Error: nothing was changed. --${flag ? '' : 'no-'}native would leave this install mixed. Switch all of it: agents update --${flag ? '' : 'no-'}native${scope === 'global' ? ' -g' : ''}${await homeReachSentence(scope)}`);
  }
}

export function canInstallEntireDomain(domain: string, bundleCount: number): boolean {
  return bundleCount > 1 && !['organization', 'universal', 'contributor'].includes(domain.toLowerCase());
}

export function detectWorkspaceHosts(cwd: string = process.cwd()): AgentHost[] {
  const detected: AgentHost[] = [];
  for (const host of Object.values(HOST_REGISTRY)) {
    const found = host.detectionMarkers.some(marker => fs.pathExistsSync(path.join(cwd, marker)));
    if (found) detected.push(host.id as AgentHost);
  }
  return detected;
}

export function getTerminalContentWidth(): number {
  const cols = typeof process !== 'undefined' && process.stdout?.columns ? process.stdout.columns : 80;
  return Math.max(40, Math.min(cols - 8, 68));
}

export function wrapText(text: string, maxLen?: number, indent: string = ''): string[] {
  if (!text) return [];
  const limit = maxLen ?? getTerminalContentWidth();
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = indent;

  for (const word of words) {
    if (!word) continue;
    if (current.length > indent.length && (current.length + 1 + word.length > limit)) {
      lines.push(current);
      current = indent + word;
    } else {
      current = current.length === indent.length ? current + word : current + ' ' + word;
    }
  }

  if (current.trim().length > 0) {
    lines.push(current);
  }

  return lines;
}

export function formatWrappedList(
  items: string[],
  indent: string = '  ',
  maxLineLen?: number
): string[] {
  if (!items || items.length === 0) return [];

  const limit = maxLineLen ?? getTerminalContentWidth();
  const lines: string[] = [];
  let currentLine = indent;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const isLast = i === items.length - 1;
    const token = isLast ? item : `${item}, `;

    if (currentLine.length > indent.length && (currentLine.length + token.length > limit)) {
      lines.push(currentLine.trimEnd());
      currentLine = indent + token;
    } else {
      currentLine += token;
    }
  }

  if (currentLine.trim().length > 0) {
    lines.push(currentLine.trimEnd());
  }

  return lines;
}

export function renderProjections(projections: ProjectionInfo[]): string {
  const byHost = new Map<string, ProjectionInfo[]>();
  for (const p of projections) {
    const list = byHost.get(p.host) ?? [];
    list.push(p);
    byHost.set(p.host, list);
  }
  const lines: string[] = [];
  for (const [host, items] of byHost) {
    // Only the native Codex package writes role files there; the row of that label writes AGENTS.md.
    const label = items.some(p => p.path.startsWith('.codex/agents/') && p.path.endsWith('.toml')) ? 'Codex' : HOST_REGISTRY[host]?.label ?? host;
    lines.push(`${label} — ${items.length} file${items.length > 1 ? 's' : ''}`);
    for (const p of items) {
      lines.push(`  → ${p.path}`);
      for (const w of p.warnings) {
        const wrapped = wrapText(`⚠ ${w}`, 68, '  ');
        for (const wl of wrapped) {
          lines.push(pc.yellow(wl));
        }
      }
    }
  }
  return lines.join('\n');
}

const BUNDLE_DISPLAY_NAMES: Record<string, { title: string; summary?: string }> = {
  'software-engineering': {
    title: 'Software Engineering Team',
    summary: 'Autonomous dev lead, backend/frontend architects, TDD & git guardrails',
  },
  'mobile-development': {
    title: 'Mobile Development Team',
    summary: 'iOS (SwiftUI), Android (Compose) & Cross-Platform (React Native/Flutter)',
  },
  'frontend-engineering': {
    title: 'Frontend Architecture Team',
    summary: 'Next.js/React App Router, Server Components & Web Vitals',
  },
  'backend-distributed-systems': {
    title: 'Backend & Distributed Systems Team',
    summary: 'Microservices, Kafka/RabbitMQ event streams & DB migrations',
  },
  'qa-automation': {
    title: 'QA & Test Automation Team',
    summary: 'Playwright E2E automation, test matrix planning & chaos engineering',
  },
  'devops-engineering': {
    title: 'DevOps & Delivery Pipeline Team',
    summary: 'CI/CD automation, Docker/K8s, Infrastructure as Code & release engineering',
  },
  'ai-ml-engineering': {
    title: 'AI & Machine Learning Engineering Team',
    summary: 'Serverless GPU deployment, LLM fine-tuning, RAG vector pipelines & AI safety guardrails',
  },
  'sysops-sre': {
    title: 'SysOps & Site Reliability Team',
    summary: '99.999% uptime, Prometheus telemetry, incident triage & disaster recovery',
  },
  'system-architecture': {
    title: 'System Architecture Team',
    summary: 'High-level distributed systems, API schemas, and ADR planning',
  },
  'product-design': {
    title: 'Product Design Team',
    summary: 'UI/UX designers, design systems architect, and prototyping',
  },
  'growth-marketing': {
    title: 'Growth & Marketing Team',
    summary: 'Growth strategists, creative visual designer, content pipeline & conversion optimization',
  },
  'seo-content-marketing': {
    title: 'SEO & Content Marketing Team',
    summary: 'Programmatic SEO, technical SEO audits, content pipeline automation & schema markup',
  },
  'performance-paid-acquisition': {
    title: 'Performance & Paid Acquisition Team',
    summary: 'Multi-channel PPC (Google/Meta/LinkedIn), ROAS/CAC attribution & ad copy testing',
  },
  'product-led-growth': {
    title: 'Product-Led Growth Team',
    summary: 'Onboarding CRO, signup funnel optimization, viral referral loops & paywalls',
  },
  'lifecycle-email-marketing': {
    title: 'Lifecycle & Email Marketing Team',
    summary: 'Automated email drip sequences, churn prevention playbooks & newsletter workflows',
  },
  'security-operations': {
    title: 'Security Operations Team',
    summary: 'AppSec engineer, threat modeling, and vulnerability audits',
  },
  'deep-research': {
    title: 'Deep Research Team',
    summary: 'Technical research lead, literature review, and Socratic mentor',
  },
  'business-strategy': {
    title: 'Business Strategy Team',
    summary: 'Market analysts, monetization experts, and executive spec panels',
  },
  'digital-agency': {
    title: 'Digital Agency',
    summary: 'A capable, full-service digital product agency: strategy, copy, design, web, film, sound and 3D',
  },
  'universal-orchestration': {
    title: 'Universal Orchestration',
    summary: 'Prime Orchestrator front door: routes to the correct department Essentials bundle and hands off',
  },
  'universal-skills': {
    title: 'Universal Meta-Skills',
    summary: 'Domain-agnostic Socratic grilling, spec generation, handoff, and domain modeling',
  },
  'design-systems-ops': {
    title: 'Design Systems & Ops Team',
    summary: 'Token governance, component libraries, design handoff & version control workflows',
  },
  'design-research-testing': {
    title: 'Design Research & Testing Team',
    summary: 'Usability testing, user journey mapping, interactive prototypes & AI prototype refactoring',
  },
  'full': {
    title: 'All-in-One Autonomous Department',
    summary: 'End-user suite of department teams, skills and workflow playbooks',
  },
  // The description in the registry is the short text of these.
  'secops-cloud-security': { title: 'Cloud Security Team' },
  'secops-application-security': { title: 'Application Security Team' },
  'secops-compliance-grc': { title: 'Compliance & GRC Team' },
  'business-financial-modeling': { title: 'Financial Modeling Team' },
  'business-market-intelligence': { title: 'Market Intelligence Team' },
  'business-operations-legal': { title: 'Operations & Legal Team' },
  'deep-research-analytics': { title: 'Research Analytics Team' },
  'system-architecture-cloud': { title: 'Cloud Architecture Team' },
  'system-architecture-data': { title: 'Data Architecture Team' },
  'system-architecture-finops': { title: 'Cloud FinOps Team' },
  'marketing-media-production': { title: 'Marketing Media Production Team' },
};

cli
  .command('contract-check', 'Validate a shared definition and companion Subagent Contract without native inputs (read-only)')
  .option('--registry <path>', 'Absolute selected source registry')
  .option('--definition <id>', 'Semantic Core/companion contract stem')
  .option('--canonical <path>', 'Absolute canonical agent the pair stands for; its guardrails and numbered directives must be in the core')
  .action(async (options: { registry?: string; definition?: string; canonical?: string }) => {
    const result = await checkSharedPair({ registryDir: options.registry ?? '', definition: options.definition ?? '', canonicalFile: options.canonical });
    console.log(JSON.stringify(result, null, 2));
    if (!result.valid) process.exitCode = 1;
  });

cli
  .command('factory-check', 'Validate a contributor shared pair and an optional authored Claude native agent (read-only)')
  .option('--registry <path>', 'Absolute source registry containing the supplied core/contract')
  .option('--definition <id>', 'Semantic Core/companion contract stem')
  .option('--host <host>', 'Target host adapter', { default: 'claude' })
  .option('--artifact <path>', 'Absolute authored native agent; omit to validate shared inputs first')
  .option('--loading <kind>', 'Native loading context: subagent or main', { default: 'subagent' })
  .option('--required-skills <json>', 'Explicit task-required preloads as a JSON array; permitted Skills are not automatically required', { default: '[]' })
  .option('--canonical <path>', 'Absolute canonical agent; default <registry>/agents/<definition>.md when it exists')
  .option('--coverage <path>', "Absolute invariant coverage file of the candidate (needed for any role but a factory worker)")
  .action(async (options: { registry?: string; definition?: string; host: string; artifact?: string; loading: string; requiredSkills: string; canonical?: string; coverage?: string }) => {
    let result: FactoryCheckResult;
    try {
      const required: unknown = JSON.parse(options.requiredSkills);
      if (!Array.isArray(required) || required.some(id => typeof id !== 'string')) throw new Error('required-skills must be a JSON array of identifiers.');
      if (options.loading !== 'main' && options.loading !== 'subagent') throw new Error('Loading must be subagent or main.');
      result = await checkFactoryArtifact({ registryDir: options.registry ?? '', definition: options.definition ?? '', host: options.host, artifactPath: options.artifact, loading: options.loading, requiredSkills: required as string[], canonicalFile: options.canonical, coverageFile: options.coverage });
    } catch (error) {
      result = { ok: false, kind: 'deterministic', findings: [error instanceof Error ? error.message : String(error)], quality: 'pending', live: 'unverified' };
    }
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  });

cli
  .command('skill-check', 'Check one Skill folder against the deterministic gates and the frozen corpus under an authorship policy (read-only)')
  .allowUnknownOptions()
  .option('--artifact [path]', 'Required: absolute path of the Skill folder to check')
  .option('--corpus [path]', 'Required: absolute path of the reviewed frozen boilerplate corpus (only its exact bytes are accepted)')
  .option('--policy [name]', 'Required: the authorship policy; agents-universe-original, private-owner or adapted-source')
  .action((options: Record<string, unknown>) => {
    // Unknown or malformed options take the same JSON exit-2 route as every other normal outcome, not CAC's prose error.
    const problems: string[] = [];
    for (const name of Object.keys(options)) {
      if (name === '--') {
        if (Array.isArray(options['--']) && options['--'].length > 0) problems.push('Unexpected arguments after --.');
      } else if (name !== 'artifact' && name !== 'corpus' && name !== 'policy') {
        problems.push(`Unknown option ${name.length > 1 ? `--${name}` : `-${name}`}.`);
      }
    }
    if (cli.args.length > 0) problems.push(`Unexpected argument ${JSON.stringify(String(cli.args[0]))}; use --artifact, --corpus and --policy.`);
    const text = (name: 'artifact' | 'corpus' | 'policy'): string | undefined => {
      const value = options[name];
      if (value === undefined) return undefined;
      if (typeof value === 'string') return value;
      problems.push(`--${name} needs exactly one text value.`);
      return undefined;
    };
    const input = { artifact: text('artifact'), corpus: text('corpus'), policy: text('policy') };
    const result = problems.length > 0 ? skillCheckUsageResult(problems, input) : runSkillCheck(input);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = skillCheckExitCode(result);
  });

cli
  .command('rule-check', 'Check one canonical rule .md file against the deterministic rule checks (read-only)')
  .allowUnknownOptions()
  .option('--artifact [path]', 'Required: absolute path of the canonical rule .md file to check')
  .action((options: Record<string, unknown>) => {
    // Unknown or malformed options take the same JSON exit-2 route as every other normal outcome, not CAC's prose error.
    const problems: string[] = [];
    for (const name of Object.keys(options)) {
      if (name === '--') {
        if (Array.isArray(options['--']) && options['--'].length > 0) problems.push('Unexpected arguments after --.');
      } else if (name !== 'artifact') {
        problems.push(`Unknown option ${name.length > 1 ? `--${name}` : `-${name}`}.`);
      }
    }
    if (cli.args.length > 0) problems.push(`Unexpected argument ${JSON.stringify(String(cli.args[0]))}; use --artifact.`);
    // CAC nests a dotted name (--artifact.x) into an object and, when two clash, keeps only one, so the raw arguments are
    // read as well: an option name with a dot is unknown, whatever else was given.
    for (const arg of cli.rawArgs.slice(2)) {
      if (arg === '--') break;
      const optionName = arg.split('=')[0] ?? '';
      if (optionName.startsWith('-') && optionName.includes('.')) problems.push(`Unknown option ${optionName}: option names with a dot are not accepted.`);
    }
    let artifact: string | undefined;
    if (options.artifact !== undefined) {
      if (typeof options.artifact === 'string') artifact = options.artifact;
      else problems.push('--artifact needs exactly one text value.');
    }
    const input = { artifact };
    const result = problems.length > 0 ? ruleCheckUsageResult(problems, input) : runRuleCheck(input);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = ruleCheckExitCode(result);
  });

cli
  .command('workflow-check', 'Check one native Claude workflow script (.js) against the deterministic workflow checks (read-only)')
  .allowUnknownOptions()
  .option('--artifact [path]', 'Required: absolute path of the native workflow, <registry>/hosts/claude/workflows/<name>.js')
  .action((options: Record<string, unknown>) => {
    // Unknown or malformed options take the same JSON exit-2 route as every other normal outcome, not CAC's prose error.
    const problems: string[] = [];
    for (const name of Object.keys(options)) {
      if (name === '--') {
        if (Array.isArray(options['--']) && options['--'].length > 0) problems.push('Unexpected arguments after --.');
      } else if (name !== 'artifact') {
        problems.push(`Unknown option ${name.length > 1 ? `--${name}` : `-${name}`}.`);
      }
    }
    if (cli.args.length > 0) problems.push(`Unexpected argument ${JSON.stringify(String(cli.args[0]))}; use --artifact.`);
    // CAC nests a dotted name (--artifact.x) into an object and, when two clash, keeps only one, so the raw arguments are
    // read as well: an option name with a dot is unknown, whatever else was given.
    for (const arg of cli.rawArgs.slice(2)) {
      if (arg === '--') break;
      const optionName = arg.split('=')[0] ?? '';
      if (optionName.startsWith('-') && optionName.includes('.')) problems.push(`Unknown option ${optionName}: option names with a dot are not accepted.`);
    }
    let artifact: string | undefined;
    if (options.artifact !== undefined) {
      if (typeof options.artifact === 'string') artifact = options.artifact;
      else problems.push('--artifact needs exactly one text value.');
    }
    const input = { artifact };
    const result = problems.length > 0 ? workflowCheckUsageResult(problems, input) : runWorkflowCheck(input);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = workflowCheckExitCode(result);
  });

cli
  .command('bundle-check', 'Check one drafted Bundle proposal folder against one registry folder (read-only)')
  .allowUnknownOptions()
  .option('--artifact [path]', 'Required: absolute path of the proposal folder (bundles.json, leader-responsibility.md, bindings.json, report.json)')
  .option('--registry [path]', 'Required: absolute path of the registry folder to check the proposal against')
  .option('--operation [name]', 'Optional: create (default), update or reuse; the last two allow preservation-only files in the proposal folder')
  .option('--allow-unresolved', 'Optional flag: accept members the registry does not have (still listed as unresolved)')
  .action((options: Record<string, unknown>) => {
    // Unknown or malformed options take the same JSON exit-2 route as every other normal outcome, not CAC's prose error.
    const problems: string[] = [];
    for (const name of Object.keys(options)) {
      if (name === '--') {
        if (Array.isArray(options['--']) && options['--'].length > 0) problems.push('Unexpected arguments after --.');
      } else if (name !== 'artifact' && name !== 'registry' && name !== 'operation' && name !== 'allowUnresolved') {
        problems.push(`Unknown option ${name.length > 1 ? `--${name}` : `-${name}`}.`);
      }
    }
    if (cli.args.length > 0) problems.push(`Unexpected argument ${JSON.stringify(String(cli.args[0]))}; use --artifact, --registry, --operation and --allow-unresolved.`);
    const text = (name: 'artifact' | 'registry' | 'operation'): string | undefined => {
      const value = options[name];
      if (value === undefined) return undefined;
      if (typeof value === 'string') return value;
      problems.push(`--${name} needs exactly one text value.`);
      return undefined;
    };
    let allowUnresolved: boolean | undefined;
    if (options.allowUnresolved !== undefined) {
      if (options.allowUnresolved === true) allowUnresolved = true;
      else problems.push('--allow-unresolved is a flag and takes no value.');
    }
    const input = { artifact: text('artifact'), registry: text('registry'), operation: text('operation'), allowUnresolved };
    const result = problems.length > 0 ? bundleCheckUsageResult(problems, input) : runBundleCheck(input);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = bundleCheckExitCode(result);
  });

cli
  .command('add [...identifiers]', 'Add bundles, agents, skills, or workflows to project or global configuration')
  .option('-g, --global', 'Install into your home folder instead of this project')
  .option('-s, --symlink', 'Create symbolic links to central registry cache (default / recommended)')
  .option('--copy', 'Create independent standalone copies of asset files')
  .option('-t, --target <hosts>', TARGET_OPTION_HELP)
  .option('--fanout <hosts>', `Also install the files for these harnesses. Only ${DEFAULT_TARGET} is available; the others are TBA`)
  .option(ALLOW_TBA_FLAG, ALLOW_TBA_HELP)
  .option('--plugin', 'Claude lane only: also emit the distribution-only plugin package (.agents/plugins/<bundle>/.claude-plugin/plugin.json + agents/) for `claude --plugin-dir`. Adds nothing when --fanout claude is absent; never the behavioural source. Sticky: the opt-in is recorded in the lockfile, so `agents update` keeps it. Use --no-plugin to turn it back off.')
  .option('--native', NATIVE_HELP)
  .option('--no-native', NO_NATIVE_HELP)
  .option('--canonical-store', 'Keep the .agents/ main library (by default an install for Claude Code is store-less: its state lives in the hidden .claude/.agents-universe/ folder, ADR 0022)')
  .option('--session-guard [where]', 'Claude lane only: also guard PLAIN Claude sessions (no --agent) by adding managed hook entries that run a script file (.claude/hooks/agents-universe-session-guard.js, beside the settings file) which blocks `git push --force`, `.env` writes and `vercel --prod`. where = project (.claude/settings.json, default) | local (.claude/settings.local.json) | user (~/.claude/settings.json, default and only place with -g). Everything else in the file is kept; invalid JSON is never rewritten. It also holds each installed lead to its team, which a role file does not do in a headless run: without this option a headless run has no team limit. Sticky; --no-session-guard turns it off and removes the script file.')
  .option('--permission-preset [tier]', 'Opt-in only, never implied by -y: pre-approve a small, fixed set of commands in .claude/settings.local.json (never the shared/committed settings.json) so background specialists are not refused command approval outside auto mode. tier = verify (default: git status/diff/log, npx tsc/vitest/eslint) | build (adds npm install/run/test — executes project code, request explicitly). Never includes git commit/push, rm, curl/wget, or any deploy/publish command. Workspace-scoped only (ignored for --global). Sticky; --no-permission-preset turns it off. Claude Code only.')
  .option('--mode <mode>', `Execution mode for organization bundles (${EXECUTION_MODES.join(' | ')})`, { default: 'operational' })
  .option('--allow-missing-prereqs', 'Proceed with installation even if some prerequisites are missing')
  .option('--allow-under-construction', 'Allow installation of bundles marked as under construction')
  .option('-y, --yes', 'Skip confirmation prompts')
  .option('-f, --force', 'Force overwrite user modified files (your version is saved under .agents-universe-backup/ first)')
  .option('--follow-links', 'Write and delete through folder links of yours that lead outside the project (refused without it; not needed with --global)')
  .option('--start', START_OPTION_HELP)
  .option('--dry-run', 'Simulate installation without writing files')
  .action(async (typed: string[], options: any = {}) => {
    beginCommand(options.yes);
    intro(pc.cyan(typed.length === 1 ? 'Add a Bundle' : 'Add Bundles'));
    let again: Picking | undefined;
    do {
      again = await addBundles(typed, options, again);
    } while (again);
  });

/** The options of `add`, as the command line gives them. */
interface AddOptions {
  global?: boolean;
  copy?: boolean;
  target?: string;
  fanout?: string;
  allowTbaHosts?: boolean;
  plugin?: boolean;
  native?: boolean;
  canonicalStore?: boolean;
  sessionGuard?: boolean | string;
  permissionPreset?: boolean | string;
  mode?: string;
  allowMissingPrereqs?: boolean;
  allowUnderConstruction?: boolean;
  yes?: boolean;
  force?: boolean;
  followLinks?: boolean;
  start?: boolean;
  dryRun?: boolean;
}

/** `agents add`. The answer: where to pick again, after Esc in the first question after the picking. */
async function addBundles(typed: readonly string[], options: AddOptions, again?: Picking): Promise<Picking | undefined> {
  let identifiers = await installOrder(await Promise.all(typed.filter(Boolean).map(realName)));
  let scope: InstallScope = options.global ? 'global' : 'project';
  let method: InstallMethod = options.copy ? 'copy' : 'symlink';
  const askedTarget = requestedIds(options.target);
  const askedFanout = requestedIds(options.fanout);
  const gated = gateHarnesses(
    { target: askedTarget.length > 0 ? askedTarget : undefined, fanout: askedFanout },
    { allowTba: options.allowTbaHosts === true, identifier: identifiers.join(' ') || undefined, flag: options.global ? ' -g' : '' },
  );
  if (options.start) stop(startRefusal(identifiers[0]));
  if (options.mode !== undefined && !(EXECUTION_MODES as readonly string[]).includes(options.mode)) {
    stop(`Error: nothing was changed. --mode takes ${EXECUTION_MODES.slice(0, -1).join(', ')} or ${EXECUTION_MODES.at(-1)} (got "${options.mode}").`);
  }

  const selectedHosts: string[] = askedTarget.length > 0 ? gated.target : [DEFAULT_TARGET];
  const codexNative = await nativeCodex([...new Set([...selectedHosts, ...gated.fanout])], identifiers.join(' ') || 'software-engineering', scope);
  // The native Codex package is copies.
  if (codexNative) method = 'copy';
  // A `--no-…` form asks for nothing, so it passes.
  const claudeOnly = codexNative && (['permissionPreset', 'plugin'] as const).find(key => options[key] !== undefined && options[key] !== false);
  if (claudeOnly) stop(`Error: nothing was changed. --${claudeOnly.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)} belongs to Claude Code: the native Codex package does not take it.`);

  // Turn the target list into a plan: the main library (.agents/) plus translated
  // copies for each assistant that can't read it directly. Never installs
  // untranslated Antigravity frontmatter into another assistant's folder.
  // Plan 023 B (ADR 0022) — remember what the operator actually selected: the store-less
  // decision is made once the final fan-out is known (right before install).
  const flagPlan = planInstallTargets(selectedHosts);
  const hosts: AgentHost[] = codexNative ? ['codex'] : flagPlan.hosts;
  if (flagPlan.addedCanonicalStore && !codexNative) {
    note(
      'Added .agents/ — the main library your assistants share.\n' +
        'Each assistant you picked gets its own files. Edit only .agents/.',
      'Main library'
    );
  }
  const fanout: string[] = codexNative ? [] : Array.from(new Set([...flagPlan.fanout, ...gated.fanout]));

  const isInteractive = mayAsk(options.yes);

  // Plan 023 A (owner D2) — plain-session guard consent: an explicit flag wins; otherwise the one question of an interactive
  // Claude-lane install includes it (default yes) unless a decision is already recorded.
  // Non-interactive runs never write the user's settings file without the explicit flag.
  let flagGuard: 'project' | 'local' | 'user' | false | undefined;
  if (options.sessionGuard === false) {
    flagGuard = false;
  } else if (options.sessionGuard === true || options.sessionGuard === '') {
    flagGuard = 'project';
  } else if (typeof options.sessionGuard === 'string') {
    const where = options.sessionGuard.trim().toLowerCase();
    if (where !== 'project' && where !== 'local' && where !== 'user') {
      note(`--session-guard accepts project, local or user (got "${options.sessionGuard}").`, 'Invalid option');
      process.exit(1);
    }
    flagGuard = where;
  }
  if (codexNative && (flagGuard === 'local' || flagGuard === 'user')) stop(`Error: nothing was changed. ${CODEX_PLACE_REFUSAL}`);

  // Plan 024 S4 (owner E2/E4) — opt-in command-permission preset: flag only, never a prompt and
  // never implied by -y (a pre-approved command is attack surface, so consent must be explicit).
  let permissionPreset: 'verify' | 'build' | false | undefined;
  if (options.permissionPreset === false) {
    permissionPreset = false;
  } else if (options.permissionPreset === true || options.permissionPreset === '') {
    permissionPreset = 'verify';
  } else if (typeof options.permissionPreset === 'string') {
    const tier = options.permissionPreset.trim().toLowerCase();
    if (tier !== 'verify' && tier !== 'build') {
      note(`--permission-preset accepts verify or build (got "${options.permissionPreset}").`, 'Invalid option');
      process.exit(1);
    }
    permissionPreset = tier;
  }

  let picked: Picking | undefined;
  if (identifiers.length === 0) {
    if (!isInteractive) stop('Name the Bundle to install, for example: agents add software-engineering\nAll Bundles: agents list');
    if (!again) log.message(pc.dim(harnessLineupNote().split('\n').flatMap(line => wrapText(line, screenWidth(), '')).join('\n')));
    const reply = await pickIdentifiers(again);
    if (reply.key === 'back') {
      stepOut();
      return;
    }
    picked = reply.key === 'answer' ? reply.value : undefined;
    identifiers = await installOrder(picked?.chosen ?? []);
    if (identifiers.length === 0) {
      cancelled();
      return;
    }
  }
  /** Esc in the first question after the picking: to the lists again, or out where the names were typed. */
  const backFromFirst = (): Picking | undefined => {
    if (picked) return picked;
    stepOut();
    return undefined;
  };
  const several = identifiers.length > 1;
  const definitions = new Map(await Promise.all(identifiers.map(async name => [name, await registry.getBundle(name)] as const)));

  let draftAllowed = false;
  for (const targetBundleDef of definitions.values()) {
    if (targetBundleDef && isEmptyContributorBundle(targetBundleDef)) {
      outro(pc.red(`Unavailable: "${targetBundleDef.name}" is an empty contributor shell under construction, with no authoring entry points. --allow-under-construction and --force cannot make it installable.`));
      if (!isInteractive) process.exit(1);
      return;
    }

    // 1. Under Construction Gate Evaluation
    if (targetBundleDef && targetBundleDef.status === 'under-construction') {
      if (isInteractive) {
        note(underConstructionNotice(targetBundleDef), 'Under Construction Gate');

        // The flag is the answer to this question.
        if (!options.allowUnderConstruction) {
          const reply = await ask<string>(() => select({
            message: backHint(pc.yellow(`"${targetBundleDef.name}" is currently under construction. How would you like to proceed?`), picked !== undefined),
            options: [
              { value: 'abort', label: 'Abort installation (Recommended)', hint: 'return without modifying workspace files' },
              { value: 'allow', label: 'Install in-development draft anyway (--allow-under-construction)', hint: 'proceed with in-progress placeholder assets' },
            ],
          }));

          if (reply.key === 'back') return backFromFirst();
          if (reply.key === 'stop') {
            cancelled();
            return;
          }
          if (reply.value === 'abort') {
            outro(pc.yellow(`Installation cancelled. "${targetBundleDef.name}" is under construction.`));
            markBack();
            return;
          }
        }
        draftAllowed = true;
      } else if (!options.allowUnderConstruction && !options.force) {
        outro(
          pc.red(
            `Error: Cannot install "${targetBundleDef.name}" — this bundle is currently under construction.\n` +
            `To bypass this gate and install draft assets anyway, pass: --allow-under-construction or --force`
          )
        );
        process.exit(1);
      }
    }
  }

  // Plan 023 B (ADR 0022, D4) — Claude alone is store-less: no `.agents/`, the machine state
  // lives in the hidden `.claude/.agents-universe/` sidecar. `--canonical-store`, the plugin lane or
  // any other assistant keeps the main library.
  const targetPlan = planInstallTargets([...selectedHosts, ...fanout], {
    canonicalStore: options.canonicalStore === true,
    pluginLane: options.plugin === true,
  });
  const storeShape = targetPlan.storeShape;

  // 2. Prerequisite Gate Evaluation: it sets the mode; what is missing is said with the result (a dry run shows the whole panel).
  const modes = new Map<string, ExecutionMode>();
  const notFound = new Map<string, PrerequisiteItemCheck>();

  const needsCheck = [...definitions.values()].some(bundle => bundle && (bundle.prerequisites || bundle.tier === 'organization'));
  await whileBusy(async () => {
    for (const [name, targetBundleDef] of definitions) {
      if (targetBundleDef && (targetBundleDef.prerequisites || targetBundleDef.tier === 'organization')) {
        const checker = new PrerequisiteChecker();
        const prereqEval = await checker.evaluate(targetBundleDef, { cwd: process.cwd(), targetHosts: installTargetHostKeys(hosts, fanout, storeShape) });

        if (prereqEval.hasPrerequisites) {
          for (const item of prereqEval.items) if (!item.satisfied && !item.optional) notFound.set(`${item.type}:${item.name}`, item);
          if (!prereqEval.allSatisfied) modes.set(name, (options.mode as ExecutionMode) || 'limited-operational');
          if (options.dryRun) {
            note(
              prereqEval.items.map(prerequisiteLine).join('\n'),
              `Prerequisite Evaluation: ${targetBundleDef.name} (${targetBundleDef.tier === 'organization' ? 'Organization Bundle' : 'Prerequisites Required'})`
            );
            if (prereqEval.allSatisfied) {
              note(pc.green('All prerequisites are satisfied! Running in Fully Operational Mode.'), 'Prerequisites Ready');
            } else {
              note(
                pc.cyan(
                  'Adaptive Tooling: Limited Operational / Brainstorming Mode ready.\n' +
                  'Your Lead Orchestrator will automatically detect active tools and guide in-session configuration seamlessly.'
                ),
                'Operational Envelope'
              );
            }
          }
        }
      }
    }
  }, needsCheck && isInteractive && !options.dryRun ? 'Checking...' : undefined);
  const missing = [...notFound.values()];

  /** Such an install always copies, so there is no method to choose. */
  const storeLess = (where: InstallScope): boolean =>
    storeShape === 'sidecar' && isSidecarDir(resolveStateDir(where, undefined, { preferShape: 'sidecar' }));

  const nativeFlag = claudeNativeFlag([...selectedHosts, ...gated.fanout]);
  const claude = fanout.includes(DEFAULT_TARGET);
  const asking = isInteractive && !options.dryRun;
  const unasked = !options.dryRun && cannotAsk(options.yes);
  // The Bundles behind the names; a single item is none.
  const groups = await Promise.all(identifiers.map(async name => (name.startsWith('domain:') ? registry.membersOf(name.slice('domain:'.length)) : [definitions.get(name)])));
  const planned = [...new Set(groups.flat().filter(bundle => !!bundle).map(bundle => bundle.name))];
  const singles = identifiers.filter(name => !name.startsWith('domain:') && !definitions.get(name));
  const count = planned.length + singles.length;
  const question = singles.length === 0 ? (count === 1 ? 'Install this Bundle?' : `Install these ${count} Bundles?`) : count === 1 ? 'Install it?' : `Install these ${count}?`;
  const tier = [...definitions.values()].some(bundle => bundle?.tier === 'organization') ? 'organization' as const : 'domain' as const;

  let guardAnswer = true;
  let sessionGuard: 'project' | 'local' | 'user' | false | undefined;
  /** The guard that a real run in this terminal would add: the plan of a dry run does not hold its files. */
  let unplannedGuard: 'project' | 'local' | 'user' | undefined;
  /** The word after --session-guard that an install in the home folder cannot follow. */
  let unusedGuard: 'project' | 'local' | undefined;
  // Read whatever the target: a recorded Claude Code install is written too, and it keeps its method.
  let claudeBefore: RecordedInstall[] = [];
  let checked: InstallRun | undefined;

  const optionsFor = (name: string, dryRun: boolean): InstallOptions => ({
    scope,
    method,
    hosts,
    fanout,
    // Plan 016 decision 13 — opt-in Claude plugin lane (distribution-only; ignored unless the
    // claude lane runs). `--plugin` opts in, `--no-plugin` opts out explicitly, and an omitted
    // flag inherits the recorded choice so `agents update` cannot prune the package.
    pluginLane: typeof options.plugin === 'boolean' ? options.plugin : undefined,
    // Plan 032 Phase 7 — opt-in native-package lane; same sticky semantics as the plugin lane.
    // Read from the arguments: with `--no-native` defined, the parsed `options.native` is `true` even when the user typed nothing.
    nativeLane: nativeFlag,
    claudeNativeDefault: claudeBefore.length === 0,
    implicitStore,
    canonicalStore: options.canonicalStore === true,
    leaveHosts: RETIRED_HOSTS,
    sessionGuard,
    permissionPreset,
    storeShape,
    mode: modes.get(name) ?? ((options.mode as ExecutionMode) || 'operational'),
    allowMissingPrereqs: options.allowMissingPrereqs,
    yes: options.yes,
    force: options.force,
    followLinks: options.followLinks,
    dryRun,
  });
  const refuse = async (error: any, refused: readonly string[], running?: ReturnType<typeof spinner>): Promise<never> => {
    const s = running ?? spinner();
    if (!running) s.start('Checking...');
    const what = refused.length === 1 ? bundleTitle(refused[0]!) : `${refused.length} ${singles.length === 0 ? 'Bundles' : 'items'}`;
    s.stop(pc.red(error instanceof InTheWayError ? `${what} cannot be installed` : 'Failed resolution'));
    for (const name of identifiers) {
      if (await registry.resolve(name).then(() => true, () => false)) continue;
      const suggestion = await suggestedName(name);
      if (suggestion) log.message(`Did you mean: ${suggestion}`);
      if (name.startsWith('domain:')) log.message(wrapText(`Departments: ${addableDepartments().map(domain => `domain:${domain}`).join(', ')}`, screenWidth(), '').join('\n'));
    }
    closeWithError(backups, error);
    process.exit(1);
  };
  /** A dry run of every name before the first write: when one is refused, none is installed, and all files in the way are named at once. */
  const checkAll = async (): Promise<InstallRun | { error: unknown; refused: string[] }> => {
    implicitStore = await storeOfPlan();
    const results: InstallRun[] = [];
    const inTheWay: InTheWayError[] = [];
    const refused: string[] = [];
    for (const name of identifiers) {
      try {
        results.push(await new BackupRun().run(() => installer.install(name, optionsFor(name, true))));
      } catch (error) {
        if (!(error instanceof InTheWayError)) return { error, refused: [name] };
        refused.push(name);
        inTheWay.push(error);
      }
    }
    if (refused.length > 0) return { error: InTheWayError.join(inTheWay), refused };
    return joinResults(results);
  };
  const checkNames = async (): Promise<InstallRun> => {
    const outcome = await whileBusy(checkAll, asking ? 'Checking...' : undefined);
    return 'refused' in outcome ? refuse(outcome.error, outcome.refused) : outcome;
  };
  const backups = new BackupRun();
  let implicitStore: boolean | undefined;
  // Plan 032 close-out — a .agents/ store that no target asked for is a folder, not Antigravity: also the library of --canonical-store and
  // of --plugin. A library added to an install that already counts Antigravity takes nothing from it: what it records stays.
  // An install for Claude Code alone says nothing about a store that is there.
  const storeOfPlan = async (): Promise<boolean | undefined> => {
    const antigravityHere = targetPlan.addedCanonicalStore
      && (await recordedInstalls(scope)).some(lock => recordedHostIds(lock).includes('agents'));
    return storeShape === 'sidecar' || antigravityHere ? undefined : targetPlan.addedCanonicalStore;
  };
  /** The dry run is done again only for other settings. */
  let stale = true;
  for (;;) {
    if (askedTarget.length === 0 && !gated.fanout.includes(DEFAULT_TARGET)) {
      await refuseSecondInstall(scope, `agents add ${identifiers.join(' ')}`);
    }
    claudeBefore = await claudeInstalls(scope);
    // Whatever the target: a recorded Claude Code install is written too, so the flag would switch a part of it.
    await refuseMixedInstall(claudeBefore, nativeFlag, identifiers, scope);

    const recorded = await fs.readJson(lockfilePathIn(codexNative ? codexStateDir(process.cwd()) : resolveStateDir(scope))).catch(() => null);
    const guardOpen = flagGuard === undefined && (codexNative ? !recorded?.codexGuard : claude && !recorded?.sessionGuard);
    // The word may be left out: then it is the one settings file that an install in this place can have.
    sessionGuard = scope === 'global' && (options.sessionGuard === true || options.sessionGuard === '') ? 'user' : flagGuard;
    unusedGuard = claude && scope === 'global' && (sessionGuard === 'project' || sessionGuard === 'local') ? sessionGuard : undefined;
    unplannedGuard = unusedGuard ? undefined : sessionGuard || (isInteractive && guardOpen ? (scope === 'global' ? 'user' : 'project') : undefined);
    if (asking && guardOpen) sessionGuard = guardAnswer ? (scope === 'global' ? 'user' : 'project') : false;
    // Without a terminal too: what would be refused is said before the command with -y is named.
    if (stale && (asking || several || unasked)) checked = await checkNames();
    stale = false;
    if (!asking) break;

    const nativeLane: boolean = nativeFlag ?? recorded?.nativeLane ?? claudeBefore.length === 0;
    const stays = recorded?.sessionGuard ? ('off' in recorded.sessionGuard ? 'stays off' : 'stays on') : undefined;
    // An install in the home folder has its guard only in the settings there.
    const guardHere = scope === 'global' && sessionGuard !== 'user' ? undefined : sessionGuard;
    const codexLine = codexNative ? await codexGuardLine(sessionGuard, checked!) : undefined;
    log.message(renderInstallPlan({
      bundles: planned.map(bundleTitle),
      items: singles,
      scope,
      files: countByFolder((checked!.planned ?? []).filter(file => !file.startsWith(`${SIDECAR_DIR}/`) && !file.startsWith(`${CODEX_STATE_DIR}/`))),
      guard: codexNative
        ? codexLine
        : !claude ? undefined : guardHere ? `on: ${sessionGuardReach({ where: guardHere, tier, nativeLane })}` : sessionGuard === false ? 'off' : stays ?? 'off',
      width: screenWidth(),
    }).join('\n'));
    const reply = await ask<string>(() => select({
      message: backHint(question, picked !== undefined),
      options: [
        { value: 'install', label: 'Install' },
        // The Codex package is for this project only, so the guard is all that can change.
        ...(!codexNative ? [{ value: 'settings', label: 'Change settings (home folder, session guard)' }]
          : guardOpen ? [{ value: 'settings', label: 'Change settings (session guard)' }] : []),
        { value: 'cancel', label: 'Cancel, change nothing' },
      ],
    }));
    if (reply.key === 'back') return backFromFirst();
    if (reply.key === 'stop') {
      cancelled();
      return;
    }
    if (reply.value === 'install') break;
    if (reply.value !== 'settings') {
      stepOut();
      return;
    }

    const settings = await askSettings({ scope, method, guard: guardAnswer }, {
      scope: !codexNative,
      method: where => !codexNative && !storeLess(where),
      guard: async where => codexNative ? guardOpen : flagGuard === undefined && claude
        && !(await fs.readJson(lockfilePathIn(resolveStateDir(where))).catch(() => null))?.sessionGuard,
    });
    if (settings.key === 'stop') {
      cancelled();
      return;
    }
    if (settings.key === 'answer') {
      ({ scope, method, guard: guardAnswer } = settings.value);
      stale = true;
    }
  }

  if (unasked) stopUnasked('agents add', typed, options);

  implicitStore = await storeOfPlan();

  const notes: string[] = [];
  if (unusedGuard) {
    const unused = `--session-guard ${unusedGuard} was not used: an install in your home folder has its guard only in your user settings file.`;
    if (options.dryRun) log.message(wrapText(unused, screenWidth(), '').join('\n'));
    else notes.push(unused);
  }
  if (nativeFlag === undefined && claude && claudeBefore.some(lock => lock.nativeLane === undefined)) {
    const translated = `This Claude Code install uses translated copies, so ${several ? 'these Bundles do' : 'this bundle does'} too.\n\`agents update${scope === 'global' ? ' -g' : ''}\` moves it to the native package.`;
    if (options.dryRun) note(translated, 'Translated copies');
    else notes.push(translated);
  }

  const results: InstallRun[] = [];
  /** The command for what is not installed yet. */
  const rest = (): string => {
    const answered = {
      ...options,
      ...(flagGuard === undefined && sessionGuard === false ? { sessionGuard: false } : {}),
      ...(draftAllowed ? { allowUnderConstruction: true } : {}),
    };
    return ['agents add', ...identifiers.slice(results.length), ...finishingFlags(answered, scope, method === 'copy' && !storeLess(scope))].join(' ');
  };
  const s = spinner(options.dryRun ? undefined : rest);
  s.start(`Resolving ${identifiers.map(name => `"${name}"`).join(', ')}...`);

  try {
    await backups.run(async () => {
      for (const name of identifiers) {
        const installOptions = optionsFor(name, options.dryRun === true);
        // The first one records these choices, and the next ones keep what is recorded.
        if (results.length > 0 && !options.dryRun) Object.assign(installOptions, { sessionGuard: undefined, permissionPreset: undefined });
        results.push(await installer.install(name, installOptions));
      }
    });
    const result = joinResults(results);

    if (options.dryRun) {
      s.stop(`Resolved assets for ${identifiers.map(name => `"${name}"`).join(', ')}`);
      if (result.projections.length > 0) {
        note(renderProjections(result.projections), 'File Plan (dry run)');
      }
      if (codexNative) log.message(wrapText(`Guard ${await codexGuardLine(sessionGuard, result)}`, screenWidth(), '').join('\n'));
      if (codexNative && unplannedGuard && flagGuard === undefined && !result.codexEverySession) {
        log.message(wrapText('The install question preselects the guard on; with -y it is off.', screenWidth(), '').join('\n'));
      }
      if (unplannedGuard && claude) {
        const root = workspaceRootOf(result.targetDirs[0]!);
        const settings = resolveSessionGuardFile(unplannedGuard, root);
        const files = [settings, sessionGuardScriptPath(settings)].map(file => displaySessionGuardPath(file, root)).join(' and ');
        log.message(wrapText(
          `Not in the plan above: the session guard, in ${files}. ` +
            (flagGuard ? 'You asked for it with --session-guard.' : 'The install question adds it by default; with -y it is not added.'),
          screenWidth(), '').join('\n'));
      }
      closeWithSaved(backups, pc.yellow(`[DRY RUN] Would install ${result.installed.agents.length} agents, ${result.installed.skills.length} skills to ${result.targetDirs.join(', ')}`));
      return;
    }

    const screen = await installScreen({ identifiers, scope, targets: Array.from(new Set([...selectedHosts, ...fanout])), result, missing, notes });
    s.stop(screen.heading);
    log.message(screen.lines.join('\n'));
    closeWithSaved(backups, screen.closing);
  } catch (err: any) {
    if (!several || options.dryRun || results.length === identifiers.length) await refuse(err, [identifiers[results.length] ?? identifiers.at(-1)!], s);
    const failed = renderStoppedInstall({
      titles: identifiers.map(bundleTitle),
      bundles: singles.length === 0,
      done: results.length,
      error: say(String(err.message)),
      command: say(rest()),
      width: screenWidth(),
    });
    s.error(pc.red(failed.heading));
    log.message(failed.lines.join('\n'));
    closeWithSaved(backups, pc.red(failed.closing));
    process.exit(1);
  }
}

cli
  .command('remove [identifier]', 'Remove an installed bundle, agent, skill, or workflow')
  .alias('uninstall')
  .option('-g, --global', 'Uninstall from global home directory')
  .option('-t, --target <hosts>', 'Which install folder to remove from (default: the install this workspace records)')
  .option('-y, --yes', 'Skip confirmation prompts')
  .option('-f, --force', 'Force removal of modified files (your version is saved under .agents-universe-backup/ first)')
  .option('--follow-links', 'Write and delete through folder links of yours that lead outside the project (refused without it; not needed with --global)')
  .option('--dry-run', 'Simulate removal without unlinking files')
  .action(async (targetIdentifier?: string, options: any = {}) => {
    beginCommand(options.yes);
    intro(pc.cyan('Agents Universe — Remove Package'));
    let previous: string | undefined;
    do {
      previous = await removePackage(targetIdentifier, options, previous);
    } while (previous !== undefined);
  });

/** The options of `remove`, as the command line gives them. */
interface RemoveOptions {
  global?: boolean;
  target?: string;
  yes?: boolean;
  force?: boolean;
  followLinks?: boolean;
  dryRun?: boolean;
}

/** `agents remove`. The answer: the row to show the list on again, after Esc in the confirmation. */
async function removePackage(targetIdentifier: string | undefined, options: RemoveOptions, previous?: string): Promise<string | undefined> {
  await checkCodexRecord(options);
  // `agents` is the state folder, so it covers an install for Claude Code.
  const removeTarget = knownTargets(options.target) ?? ['agents'];
  // ADR 0156: without -t a removal reaches the Codex record too; in a project without one nothing is different.
  const withCodex = !options.global && !options.target && await codexInstalled();

  let identifier = targetIdentifier ? await realName(targetIdentifier) : undefined;
  let selectedRecord: InstalledPackageRecord | undefined;
  const isInteractive = mayAsk(options.yes);

  if (!identifier) {
    const inventory = await scanner.scan({
      global: options.global,
      target: withCodex ? ['agents', 'codex'] : removeTarget,
    });

    if (inventory.records.length === 0 && options.target) gateHarnesses({ target: removeTarget }, {});

    if (!isInteractive) {
      stop(`Error: name what to remove, for example: agents remove ${inventory.records[0]?.name ?? 'software-engineering'}${options.global ? ' -g' : ''}`);
    }

    if (inventory.records.length === 0) {
      outro(pc.yellow(await codexInstalled() ? 'Nothing here is installed for the harness of -t. The install here is for Codex: agents remove' : 'No installed packages found in project or global configuration.'));
      return;
    }

    const itemOptions = inventory.records.map(record => {
      const meta = BUNDLE_DISPLAY_NAMES[record.name];
      const title = meta?.title || record.title || record.name;
      const typeLabel = record.type !== 'bundle' ? `[${record.type}] ` : '';
      const badge = pc.cyan(record.displayLocation);
      const versionTag = pc.dim(`(v${record.installedVersion})`);

      return {
        value: record.id,
        label: `${typeLabel}${title} ${badge} ${versionTag}`,
        hint: `${record.fileCount} file${record.fileCount > 1 ? 's' : ''} — ${record.description || record.name}`,
      };
    });

    const reply = await ask<string>(() => select({
      message: backHint('Select an installed package to remove:', false),
      options: itemOptions,
      initialValue: previous,
    }));

    if (reply.key === 'back') {
      stepOut();
      return;
    }
    if (reply.key === 'stop') {
      cancelled();
      return;
    }
    const selectedId = reply.value;

    selectedRecord = inventory.records.find(r => r.id === selectedId);
    if (selectedRecord) {
      identifier = selectedRecord.name;
    } else {
      identifier = selectedId;
    }
  }

  const removed = identifier;
  const uninstallOptions = {
    scope: selectedRecord?.scope || (options.global ? 'global' as const : 'project' as const),
    global: options.global,
    // A typed -t stays: it is what says which harness may lose the bundle.
    target: selectedRecord && !options.target ? [selectedRecord.host] : withCodex ? undefined : removeTarget,
    targetDir: selectedRecord?.targetDir,
    yes: options.yes,
    force: options.force,
    followLinks: options.followLinks,
  };

  const refuse = async (run: BackupRun, err: any): Promise<never> => {
    if (err instanceof HeldByBundleError) failOnHeldItem('remove', err.item, err.bundles.map(name => ({ name, scope: uninstallOptions.scope })));
    if (err instanceof NotInstalledError) {
      const holders = await codexInstalled() ? await holdersOf(removed, [uninstallOptions.scope]) : [];
      if (holders.length > 0) failOnHeldItem('remove', removed, holders);
      const here = await installedItems(uninstallOptions.scope);
      // With -t the install can be there, in another folder than the one asked for.
      if (!here.all.includes(removed)) await failOnName('remove', targetIdentifier ?? removed, removed, here.bundles, uninstallOptions.scope === 'global');
    }
    closeWithSaved(run, pc.red(`Error: ${err.message}`));
    process.exit(1);
  };

  // Beside or as a Codex install, the harnesses that lose it are named.
  let covers: string | undefined;
  if (uninstallOptions.scope === 'project' && await codexInstalled(removed)) {
    const others = (await recordedInstalls('project')).filter(lock => !isNativeCodex(lock) && lock.installed?.bundles?.includes(removed)).flatMap(recordedHostIds);
    covers = harnessNames(selectedRecord && !options.target ? (selectedRecord.host === 'codex' ? ['codex'] : others) : options.target ? removeTarget : [...others, 'codex']);
  }
  const forWhom = covers ? ` for ${covers}` : '';
  /** Why files stay: where no Bundle owns them, the other record names them. */
  const keptFor = (owners: readonly string[]): string => (owners.length > 0 || !covers ? `still owned by: ${owners.join(', ')}` : 'still used by the other install here');

  // What would happen is shown before the question: a dry run of the same removal. It also gives the refusals where nobody can be asked.
  if (!options.dryRun && (isInteractive || cannotAsk(options.yes))) {
    const plan = new BackupRun();
    let planned: Awaited<ReturnType<UninstallEngine['uninstall']>>;
    try {
      planned = await whileBusy(() => plan.run(() => uninstaller.uninstall(removed, { ...uninstallOptions, dryRun: true })), isInteractive ? 'Checking...' : undefined);
    } catch (err: any) {
      return await refuse(plan, err);
    }
    if (!isInteractive) stopUnasked('agents remove', [removed], options);
    const screen = renderRemovePlan({
      title: bundleTitle(removed) + forWhom,
      scope: uninstallOptions.scope,
      deleted: planned.removed.length,
      kept: planned.kept.length,
      owners: covers && planned.retainedOwners.length === 0 ? ['the other install here'] : planned.retainedOwners.map(bundleTitle),
      edited: savedPaths(plan),
      listAll: say(`agents remove ${removed}${uninstallOptions.scope === 'global' ? ' -g' : ''} --dry-run`),
      width: screenWidth(),
      color: pc.isColorSupported,
    });
    log.message(screen.lines.join('\n'));
    const sure = await ask<boolean>(() => confirm({ message: backHint(screen.question, !targetIdentifier), initialValue: false }));
    // Back to the list where the package was chosen there.
    if (sure.key === 'back' && !targetIdentifier) return selectedRecord?.id ?? identifier;
    if (sure.key === 'stop') {
      cancelled();
      return;
    }
    if (sure.key === 'back' || sure.value !== true) {
      stepOut();
      return;
    }
  }

  const s = spinner(options.dryRun ? undefined : () => ['agents remove', removed, ...typedOptions({ ...options, global: uninstallOptions.scope === 'global' || undefined })].join(' '));
  s.start(`Removing "${identifier}"...`);

  const backups = new BackupRun();
  try {
    const result = await backups.run(() => uninstaller.uninstall(removed, { ...uninstallOptions, dryRun: options.dryRun }));

    s.stop(`Uninstall processed`);

    if (options.dryRun) {
      closeWithSaved(backups, pc.yellow(
        `[DRY RUN] Would delete ${result.removed.length} and keep ${result.kept.length}` +
        (result.kept.length > 0 ? ` (${keptFor(result.retainedOwners)})` : '') +
        ` — ${result.targetDirs.join(', ')}${forWhom}`
      ));
      return;
    }

    // Honest accounting. `removed` counts only files that actually left the disk; when the
    // identifier's assets are co-owned, most or all of them survive for their other owners. The
    // old "Successfully removed 84 files" told the operator content vanished that did not — and
    // never said WHAT was deleted, so a bundle package quietly disappearing under
    // `.agents/plugins/` looked like nothing happened at all.
    if (result.kept.length > 0) {
      log.info(`${result.removed.length} deleted · ${result.kept.length} kept — ${keptFor(result.retainedOwners)}`);
    }
    if (result.removed.length > 0) {
      const sample = result.removed.slice(0, 3).join(', ');
      const more = result.removed.length > 3 ? `, … +${result.removed.length - 3} more` : '';
      log.info(`deleted: ${sample}${more}`);
    }
    if (result.staleRecords.length > 0) {
      log.info(`${result.staleRecords.length} stale record(s) cleaned — bookkeeping only, those files were already gone`);
    }
    if (result.notes.length > 0) {
      note(pc.yellow(result.notes.join('\n')), 'Session guard');
    }
    if (result.codexNotes) note(wrapText(result.codexNotes.join(' '), 68, '').join('\n'), 'Codex guards');
    closeWithSaved(backups, pc.green(
      result.removed.length === 0 && result.kept.length > 0
        ? `✔ Removed "${identifier}" from this workspace${forWhom} — nothing was deleted, ${result.kept.length} co-owned assets kept`
        : `✔ Removed "${identifier}" from this workspace${forWhom} — ${result.removed.length} deleted, ${result.kept.length} kept`
    ));
  } catch (err: any) {
    s.stop(pc.red('Uninstall failed'));
    await refuse(backups, err);
  }
}

/**
 * The command for one thing to update: a typed name, or a row of the list. An id cannot be typed, so where the row's name has another
 * install, -g or -t says which one, as closely as the options of `update` go.
 */
function updateCommand(records: readonly InstalledPackageRecord[], picked: string, options: Record<string, unknown>): string {
  const record = records.find(entry => entry.id === picked);
  const twins = records.filter(entry => entry.name === record?.name && entry !== record);
  return ['agents update', record?.name ?? picked, ...typedOptions({ ...options, ...(record?.scope === 'project'
    // Only a Claude-only folder is asked for by its harnesses; `agents` names the library, also where it serves two of them.
    ? twins.some(twin => twin.scope === 'project') && { target: (isSidecarDir(record.targetDir) && record.fanout?.join(',')) || record.host }
    : twins.length > 0 && { global: true }) })].join(' ');
}

cli
  .command('update [identifier]', 'Update installed packages to upstream registry versions')
  .alias('upgrade')
  .option('-g, --global', 'Update global packages in home directory')
  .option('-t, --target <hosts>', 'Only update the installs in these install folders (default: all recorded)')
  .option('--fanout <hosts>', `Also install the files for these harnesses during update. Only ${DEFAULT_TARGET} is available; the others are TBA`)
  .option(ALLOW_TBA_FLAG, ALLOW_TBA_HELP)
  .option('--native', 'Claude Code: switch the whole install to the native package')
  .option('--no-native', 'Claude Code: switch the whole install back to translated copies, the previous method. Recorded')
  .option('-a, --all', 'Update all installed packages without prompting')
  .option('-y, --yes', 'Skip confirmation prompts')
  .option('-f, --force', 'Force overwrite user modified files (your version is saved under .agents-universe-backup/ first)')
  .option('--follow-links', 'Write and delete through folder links of yours that lead outside the project (refused without it; not needed with --global)')
  .option('--start', START_OPTION_HELP)
  .option('--session-guard [where]', 'Claude lane only: turn the settings-level session guard on again (where = project | local | user; default: where it was, else project). --no-session-guard removes our entries from the settings file (nothing else in it is touched) and the script file of the guard, and records the guard as off. Both reach only the install of the scope the command addresses (the current project; --global for the global install).')
  .option('--dry-run', 'Simulate update without writing files')
  .action(async (targetIdentifier?: string, options: any = {}) => {
    beginCommand(options.yes);
    intro(pc.cyan('Agents Universe — Package Update Engine'));
    await checkCodexRecord(options);

    // --session-guard [where] / --no-session-guard, parsed like the add command.
    let updateSessionGuard: 'project' | 'local' | 'user' | boolean | undefined;
    if (options.sessionGuard === false) {
      updateSessionGuard = false;
    } else if (options.sessionGuard === true || options.sessionGuard === '') {
      updateSessionGuard = true;
    } else if (typeof options.sessionGuard === 'string') {
      const where = options.sessionGuard.trim().toLowerCase();
      if (where !== 'project' && where !== 'local' && where !== 'user') {
        note(`--session-guard accepts project, local or user (got "${options.sessionGuard}").`, 'Invalid option');
        process.exit(1);
      }
      updateSessionGuard = where;
    }

    const identifier = targetIdentifier ? await realName(targetIdentifier) : undefined;

    // --fanout passes the same gate as in `add`; `-t` only says where to look.
    const askedFanout = requestedIds(options.fanout);
    const updateFanout: string[] | undefined = options.fanout === undefined
      ? undefined
      : gateHarnesses({ fanout: askedFanout }, { allowTba: options.allowTbaHosts === true, identifier }).fanout;
    if (updateFanout?.length === 0) stop(`Error: nothing was changed. --fanout names no harness. Use --fanout ${DEFAULT_TARGET}.`);
    const updateTarget = knownTargets(options.target);
    if (options.start) stop(startRefusal(identifier));

    const s = spinner();
    s.start('Checking installed package inventory & upstream drift...');

    const report = await updater.checkUpdates({
      global: options.global,
      target: updateTarget,
    });

    s.stop('Inventory discovery complete');

    // Nothing is installed for the asked harness: one that is not offered is refused as `add` refuses it, not answered "nothing found".
    if (report.totalCount === 0 && updateTarget) gateHarnesses({ target: updateTarget }, { allowTba: options.allowTbaHosts === true, identifier });

    if (report.totalCount === 0 && updateTarget && await codexAlone()) {
      outro(pc.yellow(say('Nothing here is installed for the harness of -t. The install here is for Codex: agents update')));
      return;
    }
    // --fanout is for installs that the native Codex package is not.
    const added = updateFanout?.filter(id => id !== 'codex') ?? [];
    if (added.length > 0 && await codexAlone()) {
      stop(`Error: nothing was changed. The native Codex package takes no --fanout. To add another harness: agents add software-engineering -t ${added[0]}${harnessFor(added[0]!)?.status === 'tba' ? ` ${ALLOW_TBA_FLAG}` : ''}`);
    }
    // The Codex package is in a project only, so --global does not address it.
    if (updateSessionGuard !== undefined && options.global && await codexAlone()) {
      stop('Error: nothing was changed. The Codex package is in a project, so -g does not reach it. Run the command in the project without -g.');
    }
    const codexGuardRule = codexUpdateGuard(updateSessionGuard, {
      codex: !options.global && await codexInstalled(), others: !await codexAlone(), targets: updateTarget,
    });
    if (codexGuardRule.refuse) stop(`Error: nothing was changed. ${codexGuardRule.refuse}`);

    // A name that is not installed is an error; the session guard step keeps its own answer.
    if (identifier && updateSessionGuard === undefined) {
      const scopes: InstallScope[] = options.global ? ['global'] : ['project', 'global'];
      const records = report.items.map(item => item.record);
      const isInstalled = records.some(record => record.name === identifier || record.id === identifier)
        || (await installedItems(...scopes)).all.includes(identifier);
      if (isInstalled && !records.some(record => record.name === identifier || record.id === identifier)) {
        const holders = await holdersOf(identifier, scopes);
        if (holders.length > 0) {
          failOnHeldItem('update', identifier, holders);
        }
      }
      const gone = report.items.filter(item => item.record.name === identifier || item.record.id === identifier);
      if (gone.length > 0 && gone.every(item => item.notInRelease)) {
        log.message(notInReleaseLines(gone.map(item => item.record)).join('\n'));
        stop('Error: nothing was changed.');
      }
      if (!isInstalled) {
        await failOnName('update', targetIdentifier!, identifier, [...new Set(records.map(record => record.name))], options.global === true);
      }
    }

    if (report.totalCount === 0) {
      if (updateSessionGuard !== undefined && !options.dryRun) {
        outro(pc.red('No installed packages found in project or global configuration. The session guard was not changed.'));
        process.exitCode = 1;
        return;
      }
      outro(pc.yellow('No installed packages found in project or global configuration.'));
      return;
    }

    const isInteractive = mayAsk(options.yes) && !options.all;
    // `--all` answers like -y here.
    const unasked = !options.dryRun && !options.all && cannotAsk(options.yes);
    // In a terminal the list below would ask what to update.
    if (unasked && !identifier && explicitNativeFlag(process.argv) === undefined) stopUnasked('agents update', [], options);
    let targetsToUpdate: string[] | '__all__' = [];
    /** The list of actions, asked where no name and no flag says what to update. */
    let actions: Array<{ value: string; label: string; hint?: string }> | undefined;

    if (identifier) {
      targetsToUpdate = [identifier];
    } else if (options.all || options.yes || !isInteractive || explicitNativeFlag(process.argv) !== undefined) {
      // A switch of method reaches a whole install, so it is not offered as a choice of packages.
      targetsToUpdate = '__all__';
    } else {
      // Interactive Mode
      const locationLines: string[] = [];
      if (report.scannedLocations && report.scannedLocations.length > 0) {
        for (const loc of report.scannedLocations) {
          const scopeLabel = loc.scope === 'project' ? 'Project' : 'Global';
          const fanoutStr = loc.fanout.length > 0 ? ` ${pc.magenta(`(harnesses: ${loc.fanout.join(', ')})`)}` : '';
          locationLines.push(`  • ${scopeLabel} (${loc.displayLocation}): ${pc.bold(loc.packageCount)} package${loc.packageCount !== 1 ? 's' : ''}${fanoutStr}`);
        }
      } else {
        const projectCount = report.items.filter(i => i.record.scope === 'project').length;
        const globalCount = report.items.filter(i => i.record.scope === 'global').length;
        if (!options.global) {
          locationLines.push(`  • Project (./.agents): ${pc.bold(projectCount)} package${projectCount !== 1 ? 's' : ''}`);
        }
        locationLines.push(`  • Global (~/.agents): ${pc.bold(globalCount)} package${globalCount !== 1 ? 's' : ''}`);
      }

      const allDetectedFanouts = Array.from(new Set(report.items.flatMap(i => i.record.fanout || [])));
      const fanoutSummary = allDetectedFanouts.length > 0
        ? `\nHarnesses: ${allDetectedFanouts.map(h => `${pc.cyan(h)} (./.${h}/)`).join(', ')}`
        : '';

      const statusMessage =
        `Locations Checked:\n${locationLines.join('\n')}${fanoutSummary}\n\n` +
        `Total Installed Packages: ${report.totalCount}\n` +
        `Updates Available: ${report.outdatedCount > 0 ? pc.yellow(pc.bold(`${report.outdatedCount} package${report.outdatedCount > 1 ? 's' : ''} can be updated`)) : pc.green('0 (All up to date)')}`;

      note(statusMessage, 'Inventory Status');

      const menuOptions: Array<{ value: string; label: string; hint?: string }> = [];

      if (report.outdatedCount > 0) {
        menuOptions.push({
          value: '__all_outdated__',
          label: `⚡ Update All Outdated Packages (${report.outdatedCount} available)`,
          hint: 'batch upgrade all packages with newer upstream versions',
        });
      }

      menuOptions.push({
        value: '__selective__',
        label: '📦 Selectively Pick Packages to Update',
        hint: 'choose specific bundles or items from an interactive list',
      });

      menuOptions.push({
        value: '__resync_all__',
        label: `🔄 Re-sync / Repair All Packages (${report.totalCount})`,
        hint: 're-link or re-copy all packages to guarantee full integrity',
      });

      actions = menuOptions;
    }

    const updateOptions = {
      global: options.global,
      target: updateTarget,
      leaveHosts: RETIRED_HOSTS,
      claudeNativeLane: explicitNativeFlag(process.argv),
      moveToNative: true,
      force: options.force,
      fanout: updateFanout,
      sessionGuard: updateSessionGuard,
      followLinks: options.followLinks,
    };

    let action: string | undefined;
    let marked: string[] | undefined;
    const outcome = await inSteps([
      async () => {
        if (!actions) return 'skip';
        const rows = actions;
        const reply = await ask<string>(() => select({ message: backHint('Select update action:', false), options: rows, initialValue: action }));
        if (reply.key !== 'answer') {
          if (reply.key === 'stop') outro(pc.yellow('Update cancelled.'));
          return reply.key;
        }
        action = reply.value;
        if (action === '__all_outdated__') targetsToUpdate = report.items.filter(i => i.hasUpdate).map(i => i.record.name);
        else if (action === '__resync_all__') targetsToUpdate = '__all__';
        return 'next';
      },
      async () => {
        if (action !== '__selective__') return 'skip';
        // A row is one install: the same name can be in another folder or scope.
        const itemOptions = report.items.map(item => {
          const meta = BUNDLE_DISPLAY_NAMES[item.record.name];
          const title = meta?.title || item.record.title || item.record.name;
          const badge = pc.cyan(item.record.displayLocation);
          const versionDiff = item.hasUpdate
            ? pc.yellow(`(v${item.installedVersion} → v${item.upstreamVersion}) [UPDATE]`)
            : pc.dim(`(v${item.installedVersion}) [UP TO DATE]`);
          const state = item.notInRelease ? pc.yellow('[NOT IN THIS RELEASE]') : versionDiff;

          return {
            value: item.record.id,
            label: `📦 ${title} ${badge} ${state}`,
            hint: item.record.description || item.record.name,
          };
        });

        const outdated = report.items.filter(i => i.hasUpdate).map(i => i.record.id);

        const reply = await ask<string[]>(() => multiselect({
          message: backHint('Select packages to update:'),
          options: itemOptions,
          initialValues: marked ?? (outdated.length > 0 ? outdated : undefined),
          required: true,
        }));
        if (reply.key === 'back') return 'back';
        if (reply.key !== 'answer' || !Array.isArray(reply.value) || reply.value.length === 0) {
          outro(pc.yellow('No packages selected for update.'));
          return 'stop';
        }
        marked = reply.value;
        targetsToUpdate = marked;
        return 'next';
      },
      // Edited files that would be replaced are named before the question: a dry run of the same update.
      async () => {
        if (!(isInteractive || unasked) || options.dryRun) return 'skip';
        const plan = new BackupRun();
        try {
          await whileBusy(() => plan.run(() => updater.update(targetsToUpdate, { ...updateOptions, dryRun: true })), isInteractive ? 'Checking...' : undefined);
        } catch (err: any) {
          if (!(err instanceof InTheWayError)) err.message = String(err.message).replace('Nothing would be changed (dry run)', 'Nothing was changed');
          closeWithError(plan, err);
          process.exit(1);
        }
        if (plan.saved.length === 0) return 'skip';
        if (unasked) stopUnasked('agents update', identifier ? [identifier] : [], options);
        const screen = renderUpdatePlan({
          edited: savedPaths(plan),
          listAll: say(`agents update${identifier ? ` ${identifier}` : ''}${options.global ? ' -g' : ''} --dry-run`),
          width: screenWidth(),
          color: pc.isColorSupported,
        });
        log.message(screen.lines.join('\n'));
        const sure = await ask<boolean>(() => confirm({ message: backHint(screen.question, actions !== undefined), initialValue: false }));
        if (sure.key === 'back') return 'back';
        if (sure.key === 'stop') {
          cancelled();
          return 'stop';
        }
        if (sure.value === true) return 'next';
        stepOut();
        return 'stop';
      },
    ]);
    if (outcome === 'back') {
      if (actions) outro(pc.yellow('Update cancelled.'));
      else cancelled();
      markBack();
    }
    if (outcome !== 'done') return;

    const updateSpinner = spinner(options.dryRun ? undefined : () => {
      // What was picked in the list is named; `update` takes one name at a time.
      if (targetsToUpdate === '__all__') return ['agents update', ...typedOptions(options), ...(isInteractive ? ['--all'] : [])].join(' ');
      return targetsToUpdate.map(picked => updateCommand(report.items.map(item => item.record), picked, options)).join('\n  ');
    });
    updateSpinner.start('Updating packages...');

    const backups = new BackupRun();
    try {
      const result = await backups.run(() => updater.update(targetsToUpdate, { ...updateOptions, dryRun: options.dryRun }));

      updateSpinner.stop('Update completed');

      // The guard step says what it did to each lockfile it examined (`Changed:` / `Left as it was:`, with the file). When it examined
      // none, nothing was changed and the exit code says so: the CLI never claims a guard is off that it did not touch.
      // A Codex install that was updated took the switch in its own run, or its notes say that it could not.
      const guardUntouched = updateSessionGuard !== undefined && !options.dryRun && !result.sessionGuardNotes?.length
        && !result.updated.some(u => isCodexStateDir(u.targetDir));
      if (updateSessionGuard !== undefined && !options.dryRun) {
        if (result.sessionGuardNotes && result.sessionGuardNotes.length > 0) {
          note(pc.yellow(result.sessionGuardNotes.join('\n')), 'Session guard');
        } else if (guardUntouched && result.skipped.length === 0) {
          closeWithSaved(backups, pc.red(
            (identifier ? `No installed package matches "${identifier}" in the scope this command addresses. ` : 'No installed package was found in the scope this command addresses. ') +
              'The session guard was not changed.'
          ));
          process.exitCode = 1;
          return;
        }
      }

      if (codexGuardRule.note) log.warn(say(codexGuardRule.note));
      // Only where the guard step reached a Claude Code install.
      if (updateSessionGuard && !options.dryRun && result.sessionGuardNotes?.length) note(wrapText(TEAM_LIMIT_NOTE, 68, '').join('\n'), 'Session guard');

      // With a Codex install among them, each line says its harnesses.
      const withCodex = result.updated.some(u => isCodexStateDir(u.targetDir));
      const harnesses = await Promise.all(result.updated.map(async u => (withCodex
        ? harnessNames(recordedHostIds(await fs.readJson(lockfilePathIn(u.targetDir)).catch(() => ({})) as RecordedInstall)) : '')));

      const flags = options.global ? ' -g' : '';
      if (result.movedToNative && result.movedToNative.length > 0) {
        const reach = await homeReachSentence(options.global ? 'global' : 'project');
        note(
          `Claude Code ${options.dryRun ? 'would move' : 'moved'} to the native package (native roles, workflows and guards; Skills and\n` +
            `rules from the shared base). To stay with translated copies: agents update${flags} --no-native` +
            (reach ? `\n${reach.trim()}` : ''),
          'Native package'
        );
      }
      if (result.heldFromNative && result.heldFromNative.length > 0) {
        note(
          `Claude Code stays on translated copies: ${result.heldFromNative.join(' ')}\n` +
            `The native package is used once all of the install updates: agents update${flags}`,
          'Translated copies'
        );
      }

      if (result.left && result.left.length > 0) {
        note(
          (result.leftBeside ?? []).map(({ name, scope, others }) => {
            const g = scope === 'global' ? ' -g' : '';
            const back = addBackCommand(name, others, g);
            return `Cline is no longer supported. Its copies of ${name} ${options.dryRun ? 'would be' : 'were'} left as they are.\n` +
              `Remove that install with: agents remove ${name}${g}\n` +
              `That removes ${name} for every harness of the same install.` +
              (back ? `\nThen put it back with: ${back}` : '');
          }).join('\n'),
          'No longer supported'
        );
      }

      if (result.notInRelease && result.notInRelease.length > 0) {
        log.message(notInReleaseLines(result.notInRelease).join('\n'));
      }

      if (options.dryRun) {
        if (result.projections && result.projections.length > 0) {
          note(renderProjections(result.projections), 'File Plan (dry run)');
        }
        closeWithSaved(backups, pc.yellow(`[DRY RUN] Would update ${result.updated.length} packages in ${result.targetDirs.join(', ')}${withCodex ? ` for ${[...new Set(harnesses)].join(' and ')}` : ''}`));
        return;
      }

      if (result.updated.length > 0) {
        // Plain-language sync tip for any updated bundle still living only in .agents/.
        const unprojected: string[] = [];
        for (const rec of result.updated) {
          try {
            const lf = await fs.readJson(lockfilePathIn(rec.targetDir));
            if (!lf.fanout || lf.fanout.length === 0) unprojected.push(rec.name);
          } catch { /* ignore */ }
        }
        if (unprojected.length > 0) {
          note(
            pc.yellow(
              `Tip: no files for Claude Code yet: agents update ${unprojected[0]} --fanout ${DEFAULT_TARGET}`
            ),
            'One library'
          );
        }
        const screen = renderUpdateResult({
          command: COMMAND,
          items: result.updated.map((u, index) => ({ title: bundleTitle(u.name) + (harnesses[index] ? ` (${harnesses[index]})` : ''), version: u.installedVersion, scope: u.scope })),
          files: countByFolder(installedPaths(result.projections ?? [])),
          notes: [...new Set((result.projections ?? []).flatMap(projection => projection.warnings))],
          closing: result.closing,
          width: screenWidth(),
          color: pc.isColorSupported,
        });
        log.message([screen.heading, '', ...screen.lines].join('\n'));

        // An install that came to the native package now needs to hear what a new one hears.
        if (result.movedToNative?.length || explicitNativeFlag(process.argv) === true) {
          await printNativeNotes(result.projections ?? [], result.updated.map(u => u.name), result.updated.map(u => u.targetDir), options.global === true, updateSessionGuard !== undefined && updateSessionGuard !== false);
        }
      }


      if (result.skipped.length > 0) {
        const skippedList = result.skipped
          .map(s => `  ⚠ ${pc.yellow(s.record.name)}: ${s.reason}`)
          .join('\n');
        note(skippedList, 'Skipped Packages (User Modifications)');
      }

      const codexRefused = codexGuardOption(updateSessionGuard) !== undefined
        && (result.codexSwitchKept === true || result.skipped.some(entry => isCodexStateDir(entry.record.targetDir)));
      if (codexRefused) {
        closeWithSaved(backups, pc.red('The Codex guard switch was not changed.'));
        process.exitCode = 1;
      } else if (guardUntouched && result.skipped.length > 0) {
        closeWithSaved(backups, pc.red('The session guard was not changed.'));
        process.exitCode = 1;
      } else if (result.updated.length === 0 && result.skipped.length === 0 && result.notInRelease?.length) {
        closeWithSaved(backups, pc.yellow('Nothing was updated.'));
      } else if (result.updated.length === 0 && result.skipped.length === 0) {
        closeWithSaved(backups, pc.yellow('All packages are already up to date.'));
      } else {
        closeWithSaved(backups, pc.green(`✔ Successfully processed update for ${result.updated.length} package${result.updated.length > 1 ? 's' : ''}!`));
      }
    } catch (err: any) {
      updateSpinner.stop(pc.red('Update failed'));
      // A session guard change that was made before the failure is still reported.
      if (Array.isArray(err?.sessionGuardNotes) && err.sessionGuardNotes.length > 0) {
        note(pc.yellow(err.sessionGuardNotes.join('\n')), err.sessionGuardChanged > 0 ? 'Session guard (changed before the failure)' : 'Session guard');
      }
      closeWithError(backups, err);
      process.exit(1);
    }
  });

/** One line of a prerequisite panel. An unmet optional extra (Plan 035 N1) is dim and never red: the install gate does not count it. */
function prerequisiteLine(item: PrerequisiteItemCheck): string {
  const typeLabel = item.type === 'mcp' ? 'MCP' : item.type === 'env' ? 'Env' : 'Pkg';
  const { label, tone } = prerequisiteStatusLabel(item);
  const paint = tone === 'ok' ? pc.green : tone === 'partial' ? pc.yellow : tone === 'optional' ? pc.dim : pc.red;
  const icon = tone === 'ok' ? '✓' : tone === 'partial' ? '~' : tone === 'optional' ? '-' : '✗';
  return `  ${paint(icon)} [${typeLabel}] ${pc.bold(item.name)}: ${paint(label)} ${pc.dim(`(${item.details || ''})`)}`;
}

function renderBundleDetailTree(bundle: BundleDefinition, workflows: DescribedWorkflows): string {
  // Special-case full universal suite for clean, structured high-level breakdown
  if (bundle.name === 'full') {
    const agents = Array.from(new Set([...(bundle.orchestrator ? [bundle.orchestrator] : []), ...(bundle.agents || [])]));
    const leads = agents.filter(agent => agent.startsWith('orchestrator-'));
    const workers = agents.filter(agent => !agent.startsWith('orchestrator-'));
    const skills = Array.from(new Set(bundle.skills || []));
    const domainSkills = skills.filter(skill => !isWorkflow(skill));
    const workflows = ownWorkflows(bundle);
    const lines: string[] = [];
    lines.push(`📦 ${pc.bold(pc.green('full'))} ${pc.cyan('(Universal Autonomous Department)')} ${pc.green(RECOMMENDED_LABEL)}`);
    lines.push(`│   End-user suite: ${leads.length} lead orchestrators, ${workers.length} subagents, ${domainSkills.length} skills and ${workflows.length} workflow playbooks.`);
    lines.push(`│`);
    lines.push(`├── 🤖 Lead Orchestrators (${leads.length}):`);
    lines.push(...formatWrappedList(leads.map(agent => agent.replace(/\.md$/, '')), '│   ').map(line => pc.blue(line)));
    lines.push(`├── 🤖 Specialized Sub-Agents (${workers.length}):`);
    lines.push(...formatWrappedList(workers.map(agent => agent.replace(/\.md$/, '')), '│   ').map(line => pc.blue(line)));
    lines.push(`├── ⚡ Skills (${domainSkills.length}):`);
    lines.push(...formatWrappedList(domainSkills, '│   ').map(line => pc.yellow(line)));
    lines.push(`├── 🔄 Workflows (${workflows.length}):`);
    lines.push(...formatWrappedList(workflows.map(workflow => workflow.replace(/\.md$/, '')), '│   ').map(line => pc.magenta(line)));
    lines.push(`├── 🔌 Prerequisites: ${(bundle.prerequisites?.requiredMcps?.length ?? 0) > 0 ? pc.dim(`None required; optional MCPs: ${describeRequiredMcps(bundle.prerequisites!.requiredMcps!)}`) : pc.dim('None (Self-contained universal suite)')}`);
    lines.push(`└── 💡 Execution Modes: ${pc.green('Operational')}`);
    return lines.join('\n');
  }

  const meta = BUNDLE_DISPLAY_NAMES[bundle.name];
  const isEssentials = bundle.domain?.toLowerCase() !== 'contributor' && !bundle.parentBundle && bundle.name !== 'full' && bundle.name !== 'universal-skills' && bundle.name !== 'universal-orchestration' && bundle.tier !== 'organization';
  const titleSuffix = isEssentials ? pc.cyan(' (Essentials Base)') : '';
  const parentTag = bundle.parentBundle ? pc.gray(` [inherits: ${bundle.parentBundle}]`) : '';
  const aliasesTag = bundle.aliases && bundle.aliases.length > 0 ? pc.gray(` [alias: ${bundle.aliases.join(', ')}]`) : '';

  let statusBadge = statusLabel(bundle, true);
  if (isEmptyContributorBundle(bundle)) statusBadge += pc.yellow(' [Unavailable]');

  const lines: string[] = [];
  lines.push(`📦 ${pc.bold(pc.green(bundle.name))}${titleSuffix}${statusBadge}${parentTag}${aliasesTag}`);
  lines.push(`│   ${pc.white(bundle.description || meta?.summary || '')}`);
  if (bundle.domain?.toLowerCase() === 'contributor') {
    lines.push(`│   ${CONTRIBUTOR_LABEL}`);
    lines.push(...wrapText(CONTRIBUTOR_GUIDANCE, undefined, '│   '));
  }
  lines.push(`│`);

  if (isEmptyContributorBundle(bundle)) {
    lines.push(`└── 🚧 Unavailable: empty contributor shell; no authoring entry points are available yet.`);
    return lines.join('\n');
  }

  // Lead / Orchestrator
  if (bundle.orchestrator) {
    const orchName = bundle.orchestrator.replace(/\.md$/, '');
    lines.push(`├── 🤖 Lead: ${pc.blue(pc.bold(orchName))}`);
  } else {
    lines.push(`├── 🤖 Lead: ${pc.dim('None (Self-directed meta-skills)')}`);
  }

  // Subagents
  if (bundle.agents && bundle.agents.length > 0) {
    const subNames = bundle.agents.map(a => a.replace(/^subagent-/, '').replace(/\.md$/, ''));
    lines.push(`├── 🤖 Sub-agents (${bundle.agents.length}):`);
    if (subNames.length <= 5) {
      subNames.forEach((name, sIdx) => {
        const isLastSub = sIdx === subNames.length - 1;
        const subBranch = isLastSub ? '└──' : '├──';
        lines.push(`│   ${subBranch} 🤖 ${pc.blue(name)}`);
      });
    } else {
      subNames.slice(0, 4).forEach(name => {
        lines.push(`│   ├── 🤖 ${pc.blue(name)}`);
      });
      lines.push(`│   └── 🤖 ${pc.dim(`(+${subNames.length - 4} more: ${subNames.slice(4).join(', ')})`)}`);
    }
  } else {
    lines.push(`├── 🤖 Sub-agents: ${pc.dim('None')}`);
  }

  // Partition skills into domain skills and workflow playbooks (ADR 0016)
  const domainSkills = (bundle.skills || []).filter(s => !isWorkflow(s));
  const workflowSkills = ownWorkflows(bundle);

  // Skills
  if (domainSkills.length > 0) {
    lines.push(`├── ⚡ Skills (${domainSkills.length}):`);
    if (domainSkills.length <= 5) {
      lines.push(`│   └── ${pc.yellow(domainSkills.join(', '))}`);
    } else {
      lines.push(`│   ├── ${pc.yellow(domainSkills.slice(0, 5).join(', '))}`);
      lines.push(`│   └── ${pc.dim(`(+${domainSkills.length - 5} more: ${domainSkills.slice(5).join(', ')})`)}`);
    }
  } else if (!bundle.parentBundle && workflowSkills.length === 0) {
    lines.push(`├── ⚡ Skills: ${pc.dim('None')}`);
  } else if (bundle.parentBundle && domainSkills.length === 0) {
    lines.push(`├── ⚡ Skills: ${pc.dim('Inherited from base bundle')}`);
  }

  // Workflows
  lines.push(...workflowLines(workflows, screenWidth(), pc.isColorSupported));

  // Prerequisites
  if (bundle.prerequisites) {
    const prereqParts: string[] = [];
    if (bundle.prerequisites.requiredMcps && bundle.prerequisites.requiredMcps.length > 0) {
      prereqParts.push(`MCPs: ${describeRequiredMcps(bundle.prerequisites.requiredMcps)}`);
    }
    if (bundle.prerequisites.requiredPackages && bundle.prerequisites.requiredPackages.length > 0) {
      prereqParts.push(`Packages: ${bundle.prerequisites.requiredPackages.join(', ')}`);
    }
    if (bundle.prerequisites.requiredEnvVars && bundle.prerequisites.requiredEnvVars.length > 0) {
      prereqParts.push(`Env: ${bundle.prerequisites.requiredEnvVars.join(', ')}`);
    }
    if (prereqParts.length > 0) {
      lines.push(`├── 🔌 Prerequisites: ${pc.yellow(prereqParts.join(' | '))}`);
    }
  } else {
    lines.push(`├── 🔌 Prerequisites: ${pc.dim('None (Self-contained domain bundle)')}`);
  }

  // Execution Modes
  if (bundle.modes) {
    lines.push(`└── 💡 Execution Modes: ${pc.green('Operational')} (live MCPs) / ${pc.cyan('Brainstorming')} (advisory fallback)`);
  } else {
    lines.push(`└── 💡 Execution Modes: ${pc.green('Operational')}`);
  }

  return lines.join('\n');
}

function renderFullCatalogTree(bundles: BundleDefinition[]): void {
  intro(pc.cyan('Agents Universe — Registry Catalog Tree'));

  const domainTitles: Record<string, string> = {
    engineering: '🛠️  Software Engineering & Delivery',
    architecture: '🏛️  System Architecture & SRE',
    design: '🎨  Product Design & UI/UX',
    marketing: '📈  Growth & Marketing Operations',
    security: '🔒  Security Operations',
    research: '🔬  Deep Technical Research',
    business: '💼  Business Strategy & Economics',
    universal: '🌐  Universal Autonomous Department',
    contributor: `🧰  ${CONTRIBUTOR_LABEL}`,
  };

  const domainOrder = [
    'universal',
    'engineering',
    'architecture',
    'design',
    'marketing',
    'security',
    'research',
    'business',
    'contributor',
  ];

  const grouped: Record<string, typeof bundles> = {};
  const orgBundles: typeof bundles = [];

  for (const b of bundles) {
    if (b.tier === 'organization' || b.domain === 'organization') {
      orgBundles.push(b);
      continue;
    }
    const d = b.domain || 'other';
    if (!grouped[d]) grouped[d] = [];
    grouped[d].push(b);
  }

  for (const domainKey of domainOrder) {
    const items = grouped[domainKey];
    if (!items || items.length === 0) continue;

    const header = domainTitles[domainKey] || `📁  ${domainKey.toUpperCase()}`;
    console.log(`\n${pc.bold(pc.magenta(header))} ${pc.dim(`(${items.length} bundle${items.length > 1 ? 's' : ''})`)}`);
    if (domainKey === 'contributor') console.log(pc.dim(`   ${CONTRIBUTOR_GUIDANCE}`));

    items.forEach((b: BundleDefinition, bIdx: number) => {
      const isLastBundle = bIdx === items.length - 1;
      const bBranch = isLastBundle ? '└──' : '├──';
      const subIndent = isLastBundle ? '    ' : '│   ';

      const meta = BUNDLE_DISPLAY_NAMES[b.name];
      const isEssentials = b.domain?.toLowerCase() !== 'contributor' && !b.parentBundle && b.name !== 'full' && b.name !== 'universal-skills' && b.name !== 'universal-orchestration';
      const titleSuffix = isEssentials ? pc.cyan(' (Essentials)') : '';
      const parentTag = b.parentBundle ? pc.gray(` [inherits: ${b.parentBundle}]`) : '';
      const aliasesTag = b.aliases && b.aliases.length > 0 ? pc.gray(` [alias: ${b.aliases.join(', ')}]`) : '';

      let statusBadge = statusLabel(b);
      if (isEmptyContributorBundle(b)) statusBadge += pc.yellow(' [Unavailable]');

      console.log(`${bBranch} 📦 ${pc.bold(pc.green(b.name))}${titleSuffix}${statusBadge}${parentTag}${aliasesTag}`);
      console.log(`${subIndent}│   ${pc.white(b.description)}`);

      // Lead / Orchestrator
      if (b.orchestrator) {
        const orchName = b.orchestrator.replace(/\.md$/, '');
        console.log(`${subIndent}├── 🤖 Lead: ${pc.blue(orchName)}`);
      }

      // Subagents
      if (b.agents && b.agents.length > 0) {
        const subNames = b.agents.map(a => a.replace(/^subagent-/, '').replace(/\.md$/, ''));
        const displaySubs =
          subNames.length > 3 ? `${subNames.slice(0, 3).join(', ')} (+${subNames.length - 3} more)` : subNames.join(', ');
        console.log(`${subIndent}├── 🤖 Sub-agents: ${pc.blue(displaySubs)}`);
      }

      // Skills & Workflows (ADR 0016)
      const domainSkills = (b.skills || []).filter(s => !isWorkflow(s));
      const workflowSkills = ownWorkflows(b);

      // Skills
      if (domainSkills.length > 0) {
        const displaySkills =
          domainSkills.length > 3 ? `${domainSkills.slice(0, 3).join(', ')} (+${domainSkills.length - 3} more)` : domainSkills.join(', ');
        console.log(`${subIndent}├── ⚡ Skills: ${pc.yellow(displaySkills)}`);
      }

      // Workflows
      if (workflowSkills.length > 0) {
        const wfNames = workflowSkills.map(shortWorkflowName);
        const displayWfs =
          wfNames.length > 3 ? `${wfNames.slice(0, 3).join(', ')} (+${wfNames.length - 3} more)` : wfNames.join(', ');
        console.log(`${subIndent}└── 🔄 Workflows: ${pc.magenta(displayWfs)}`);
      } else if (b.parentBundle) {
        console.log(`${subIndent}└── 🔄 Workflows: ${pc.dim('Inherited from parent')}`);
      }

      if (!isLastBundle) {
        console.log(`${subIndent}`);
      }
    });
  }

  // Dedicated Organization Bundles Section
  if (orgBundles.length > 0) {
    console.log(`\n${pc.bold(pc.cyan('🏢  Organization Bundles (Cross-Functional)'))} ${pc.dim(`(${orgBundles.length} bundle${orgBundles.length > 1 ? 's' : ''})`)}`);
    console.log(pc.dim('   Cross-domain teams modeled after real organizations. Require runtime prerequisites (MCPs/packages).'));

    orgBundles.forEach((b: BundleDefinition, bIdx: number) => {
      const isLastBundle = bIdx === orgBundles.length - 1;
      const bBranch = isLastBundle ? '└──' : '├──';
      const subIndent = isLastBundle ? '    ' : '│   ';

      const statusBadge = statusLabel(b);

      const prereqBadge = pc.dim(' [Prerequisites Required]');

      console.log(`${bBranch} 🏢 ${pc.bold(pc.cyan(b.name))}${statusBadge}${prereqBadge}`);
      console.log(`${subIndent}│   ${pc.white(b.description)}`);

      if (b.orchestrator) {
        const orchName = b.orchestrator.replace(/\.md$/, '');
        console.log(`${subIndent}├── 🤖 Lead: ${pc.blue(orchName)}`);
      }

      if (b.agents && b.agents.length > 0) {
        const subNames = b.agents.map(a => a.replace(/^subagent-/, '').replace(/\.md$/, ''));
        const displaySubs =
          subNames.length > 3 ? `${subNames.slice(0, 3).join(', ')} (+${subNames.length - 3} more)` : subNames.join(', ');
        console.log(`${subIndent}├── 🤖 Sub-agents: ${pc.blue(displaySubs)}`);
      }

      // Skills & Workflows (ADR 0016)
      const orgDomainSkills = (b.skills || []).filter(s => !isWorkflow(s));
      const orgWorkflowSkills = ownWorkflows(b);

      if (orgDomainSkills.length > 0) {
        const displaySkills =
          orgDomainSkills.length > 3 ? `${orgDomainSkills.slice(0, 3).join(', ')} (+${orgDomainSkills.length - 3} more)` : orgDomainSkills.join(', ');
        console.log(`${subIndent}├── ⚡ Skills: ${pc.yellow(displaySkills)}`);
      }

      if (orgWorkflowSkills.length > 0) {
        const wfNames = orgWorkflowSkills.map(shortWorkflowName);
        const displayWfs =
          wfNames.length > 3 ? `${wfNames.slice(0, 3).join(', ')} (+${wfNames.length - 3} more)` : wfNames.join(', ');
        console.log(`${subIndent}├── 🔄 Workflows: ${pc.magenta(displayWfs)}`);
      }

      // Prerequisites Summary
      if (b.prerequisites) {
        const prereqParts: string[] = [];
        if (b.prerequisites.requiredMcps && b.prerequisites.requiredMcps.length > 0) {
          prereqParts.push(`MCPs: ${describeRequiredMcps(b.prerequisites.requiredMcps)}`);
        }
        if (b.prerequisites.requiredPackages && b.prerequisites.requiredPackages.length > 0) {
          prereqParts.push(`Packages: ${b.prerequisites.requiredPackages.join(', ')}`);
        }
        if (b.prerequisites.requiredEnvVars && b.prerequisites.requiredEnvVars.length > 0) {
          prereqParts.push(`Env: ${b.prerequisites.requiredEnvVars.join(', ')}`);
        }
        if (prereqParts.length > 0) {
          console.log(`${subIndent}├── 🔌 Prerequisites: ${pc.yellow(prereqParts.join(' | '))}`);
        }
      }

      // Modes Summary
      if (b.modes) {
        console.log(`${subIndent}└── 💡 Execution Modes: ${pc.green('Operational')} (live MCPs) / ${pc.cyan('Brainstorming')} (advisory fallback)`);
      } else {
        console.log(`${subIndent}└── 💡 Execution Modes: ${pc.green('Operational')}`);
      }

      if (!isLastBundle) {
        console.log(`${subIndent}`);
      }
    });
  }

  outro(pc.cyan(say('\nRun "agents add <bundle>" or select interactively to install.')));
}

/** Where the detail view of a Bundle leads: `__esc__` is one step back, to whichever list opened it. */
type DetailEnd = '__esc__' | '__back_bundle__' | '__back_dept__' | '__exit__' | '__cancelled__';

async function handleBundleDetailView(bundle: BundleDefinition): Promise<DetailEnd> {
  const treeOutput = renderBundleDetailTree(bundle, await describedWorkflows(registry, bundle.name));
  console.log(`\n${pc.bold(pc.cyan('┌── 📋 Bundle Detail: ' + pc.green(bundle.name) + ' ' + '─'.repeat(Math.max(2, 40 - bundle.name.length))))}`);
  console.log(treeOutput);
  console.log(`${pc.bold(pc.cyan('└' + '─'.repeat(60)))}\n`);

  const actionOptions = [
    ...(!isEmptyContributorBundle(bundle) ? [{
      value: 'install',
      label: `🚀 Install "${bundle.name}" bundle`,
      hint: `run installer for ${bundle.name}`,
    }] : []),
    {
      value: 'back_bundle',
      label: `🔙 Back to ${bundle.domain || 'Department'} bundle list`,
      hint: 'explore other bundles in this category',
    },
    {
      value: 'back_dept',
      label: `🏛️ Back to Department selection`,
      hint: 'explore other departments',
    },
    {
      value: 'exit',
      label: `🚪 Exit explorer`,
      hint: 'return to shell',
    },
  ];

  let last: string | undefined;
  for (;;) {
    const reply = await ask<string>(() => select({
      message: backHint(`Action for ${pc.bold(pc.green(bundle.name))}:`),
      options: actionOptions,
      initialValue: last,
    }));
    if (reply.key === 'back') return '__esc__';
    if (reply.key === 'stop' || reply.value === 'exit') return '__exit__';
    if (reply.value === 'back_dept') return '__back_dept__';
    if (reply.value !== 'install') return '__back_bundle__';
    last = reply.value;
    const end = await installFromDetail(bundle);
    if (end !== '__esc__') return end;
  }
}

/** The questions of an install from the detail view, and the install. `__esc__`: back to the question before them. */
async function installFromDetail(bundle: BundleDefinition): Promise<DetailEnd> {
  // The install targets are worked out once, here, as the install then receives them (`agents` is always one of them, and Claude Code
  // is a fan-out host), and the panel evaluates exactly those hosts.
  let executionMode: ExecutionMode = 'operational';
  let missing: PrerequisiteItemCheck[] = [];
  const { hosts: installHosts, fanout: installFanout, storeShape } = planInstallTargets([DEFAULT_TARGET]);
  for (;;) {
    executionMode = 'operational';
    // 1. Under Construction Gate Evaluation
    const gated = bundle.status === 'under-construction';
    if (gated) {
      note(
        underConstructionNotice(bundle),
        '🚧 Under Construction Gate'
      );

      const reply = await ask<string>(() => select({
        message: backHint(pc.yellow(`"${bundle.name}" is currently under construction. How would you like to proceed?`)),
        options: [
          {
            value: 'abort',
            label: '🛑 Abort installation (Recommended)',
            hint: 'return without modifying workspace files',
          },
          {
            value: 'allow',
            label: '⚠️  Install in-development draft anyway (--allow-under-construction)',
            hint: 'proceed with in-progress placeholder assets',
          },
        ],
      }));

      if (reply.key === 'back') return '__esc__';
      if (reply.key === 'stop') {
        cancelled();
        return '__cancelled__';
      }
      if (reply.value === 'abort') {
        outro(pc.yellow(`Installation cancelled. "${bundle.name}" is under construction.`));
        return '__back_bundle__';
      }
    }

    // 2. Prerequisite Gate Evaluation
    await refuseSecondInstall('project', `agents add ${bundle.name}`);

    if (bundle.prerequisites || bundle.tier === 'organization') {
      const checker = new PrerequisiteChecker();
      const prereqEval = await whileBusy(() => checker.evaluate(bundle, { cwd: process.cwd(), targetHosts: installTargetHostKeys(installHosts, installFanout, storeShape) }), 'Checking...');

      if (prereqEval.hasPrerequisites) {
        missing = prereqEval.items.filter(item => !item.satisfied && !item.optional);
        const checkLines: string[] = [];
        for (const item of prereqEval.items) checkLines.push(prerequisiteLine(item));

        note(
          checkLines.join('\n'),
          `Prerequisite Evaluation: ${bundle.name} (${bundle.tier === 'organization' ? 'Organization Bundle' : 'Prerequisites Required'})`
        );

        if (!prereqEval.allSatisfied) {
          const reply = await ask<string>(() => select({
            message: backHint(pc.yellow(`Prerequisites not fully satisfied for "${bundle.name}". How would you like to proceed?`)),
            options: [
              {
                value: 'abort',
                label: '🛑 Abort and configure missing prerequisites (Recommended)',
                hint: 'exit and configure MCP servers, packages, or environment variables',
              },
              {
                value: 'brainstorming',
                label: '💡 Install in Brainstorming Mode (Advisory & Spec generation only)',
                hint: 'runs in idea/planning mode without requiring live MCP tool connections',
              },
              {
                value: 'force',
                label: '⚠️  Force install in Operational Mode anyway',
                hint: 'proceed despite missing prerequisites (may fail during runtime calls)',
              },
            ],
          }));

          // Back to the gate before this one, where there was one.
          if (reply.key === 'back') {
            if (gated) continue;
            return '__esc__';
          }
          if (reply.key === 'stop') {
            cancelled();
            return '__cancelled__';
          }
          const gateChoice = reply.value;
          if (gateChoice === 'abort') {
            outro(pc.yellow('Installation aborted. Please configure required MCPs and environment variables, then retry.'));
            return '__back_bundle__';
          }

          if (gateChoice === 'brainstorming') {
            executionMode = 'brainstorming';
            note(pc.cyan('Switched execution mode to "brainstorming" (idea/spec fallback mode).'), 'Mode Selected');
          } else if (gateChoice === 'force') {
            executionMode = 'operational';
            note(pc.yellow('Proceeding in "operational" mode with missing prerequisites.'), 'Warning');
          }
        }
      }
    }
    break;
  }

  // 3. Workspace Host & Fan-out Configuration (worked out above, before the panel)

  const installSpinner = spinner(() => ['agents add', bundle.name, ...(executionMode === 'brainstorming' ? ['--mode brainstorming'] : []), ...(bundle.status === 'under-construction' ? ['--allow-under-construction'] : [])].join(' '));
  installSpinner.start(`Installing "${bundle.name}"...`);

  const backups = new BackupRun();
  try {
    const claudeNativeDefault = (await claudeInstalls('project')).length === 0;
    const result = await backups.run(() => installer.install(bundle.name, {
      scope: 'project',
      hosts: installHosts,
      fanout: installFanout,
      storeShape,
      leaveHosts: RETIRED_HOSTS,
      claudeNativeDefault,
      mode: executionMode,
      method: 'copy',
    }));

    const screen = await installScreen({ identifiers: [bundle.name], scope: 'project', targets: [DEFAULT_TARGET], result, missing });
    installSpinner.stop(screen.heading);
    log.message(screen.lines.join('\n'));
    closeWithSaved(backups, screen.closing);
  } catch (err: any) {
    installSpinner.stop(pc.red('Installation failed'));
    process.exitCode = 1;
    closeWithError(backups, err);
  }
  return '__exit__';
}

cli
  .command('list', 'List available bundles grouped by department domain')
  .alias('ls')
  .option('--json', 'Output bundles in JSON format')
  .option('--tree', 'Output full static catalog tree')
  .option('--all', 'Output full static catalog tree')
  .action(async (options: any = {}) => {
    beginCommand(options.json || options.tree || options.all);
    const bundles = await registry.listBundles();

    if (options.json) {
      console.log(JSON.stringify(bundles, null, 2));
      return;
    }

    const isInteractive = mayAsk(false) && !options.tree && !options.all;
    const broken = await unreadableCodex();
    // The catalogue is still listed.
    if (broken) log.warn(say(broken));

    if (!isInteractive) {
      renderFullCatalogTree(bundles);
      return;
    }

    // Interactive 2-Stage Catalog Explorer
    intro(pc.cyan('🌐 Agents Universe — Interactive Catalog Explorer'));

    const domainMeta: Record<string, { label: string; icon: string }> = {
      universal: { label: 'Universal Autonomous Department', icon: '🌐 ' },
      engineering: { label: 'Software Engineering & Delivery', icon: '🛠️ ' },
      architecture: { label: 'System Architecture & SRE', icon: '🏛️ ' },
      design: { label: 'Product Design & UI/UX', icon: '🎨 ' },
      marketing: { label: 'Growth & Marketing Operations', icon: '📈 ' },
      security: { label: 'Security Operations', icon: '🔒 ' },
      research: { label: 'Deep Technical Research', icon: '🔬 ' },
      business: { label: 'Business Strategy & Economics', icon: '💼 ' },
      organization: { label: 'Organization Bundles (Cross-Functional)', icon: '🏢 ' },
      contributor: { label: CONTRIBUTOR_LABEL, icon: '🧰 ' },
    };

    let activeDomain: string | undefined;
    /** The rows that the two lists open on: what was chosen there last. */
    let departmentRow: string | undefined;
    let bundleRow: string | undefined;
    /** The ordinary `add`, with its summary and its one question. True where it came back with nothing changed. */
    const addFromList = async (name: string): Promise<boolean> => {
      outro(`Same as: ${pc.cyan(say(`agents add ${name}`))}`);
      const code = await runAgain(['add', name]);
      if (code === BACK_CODE) return true;
      process.exitCode = code ?? STOPPED_CODE;
      return false;
    };
    const close = (): void => outro(pc.cyan('Catalog explorer closed.'));
    /** The search text, its results and the detail view of one. 'lists': back to the departments. */
    const searchCatalogue = async (): Promise<'lists' | 'closed'> => {
      let words: string | undefined;
      for (;;) {
        const typed = await ask<string>(() => text({
          message: backHint('Enter keyword to search:'),
          placeholder: 'e.g. mobile, playwright, react, backend, seo',
          initialValue: words,
        }));
        if (typed.key === 'back') return 'lists';
        if (typed.key === 'stop') {
          close();
          return 'closed';
        }
        words = typed.value;
        const query = words?.trim();
        if (!query) return 'lists';

        const results = await registry.find(query);
        if (results.bundles.length === 0 && results.agents.length === 0 && results.skills.length === 0 && results.workflows.length === 0) {
          note(`No items found matching "${query}".`, 'Search Results');
          return 'lists';
        }

        const searchOptions: Array<{ value: string; label: string; hint?: string }> = [
          ...results.bundles.map((b: BundleDefinition) => ({
            value: `bundle:${b.name}`,
            label: `📦 [Bundle] ${BUNDLE_DISPLAY_NAMES[b.name]?.title || b.name} (${b.name})${unavailableBundleBadge(b)}`,
            hint: b.description,
          })),
          {
            value: '__back__',
            label: '🔙 Back to Department Selection',
            hint: '',
          },
        ];

        if (searchOptions.length === 1) {
          note(`Found related agents/skills for "${words}", but no top-level bundles. Try browsing by department.`, 'Search Results');
          return 'lists';
        }

        let row: string | undefined;
        for (;;) {
          const chosen = await ask<string>(() => select({ message: backHint(`Search Results for "${query}":`), options: searchOptions, initialValue: row }));
          if (chosen.key === 'back') break;
          if (chosen.key === 'stop') {
            close();
            return 'closed';
          }
          row = chosen.value;
          const b = row.startsWith('bundle:') ? await registry.getBundle(row.replace(/^bundle:/, '')) : undefined;
          if (!b) return 'lists';
          const action = await handleBundleDetailView(b);
          if (action === '__esc__') continue;
          if (action === '__cancelled__') return 'closed';
          if (action === '__exit__') {
            close();
            return 'closed';
          }
          return 'lists';
        }
      }
    };

    while (true) {
      // Stage 1: Department Domain Selection (if none selected)
      if (!activeDomain) {
        const domainOptions = Object.entries(domainMeta).map(([domainKey, meta]) => {
          const count = bundles.filter(b => (b.domain === domainKey || (domainKey === 'organization' && b.tier === 'organization'))).length;
          return {
            value: domainKey,
            label: `${meta.icon} ${meta.label}`,
            hint: domainKey === 'contributor' ? CONTRIBUTOR_GUIDANCE : domainKey === 'universal' ? 'meta-skills baseline + full suite' : domainKey === 'organization' ? 'cross-functional teams with prerequisites' : `${count} specialized bundle${count > 1 ? 's' : ''}`,
          };
        });

        domainOptions.push(await everythingRow());

        domainOptions.push({
          value: '__search__',
          label: '🔍 Search by name / keyword...',
          hint: 'find bundles, agents, skills or workflows',
        });

        domainOptions.push({
          value: '__full_tree__',
          label: '🌳 View Full Static Catalog Tree',
          hint: `expand all ${bundles.length} bundles and ${new Set(bundles.map(b => b.domain).filter(Boolean)).size} departments at once`,
        });

        const reply = await ask<string>(() => select({
          message: backHint('Select Department Domain to explore:', false),
          options: domainOptions,
          initialValue: departmentRow,
        }));

        if (reply.key !== 'answer') {
          close();
          if (reply.key === 'back') markBack();
          return;
        }
        const selectedDomain = reply.value;
        departmentRow = selectedDomain;

        if (selectedDomain === 'full') {
          if (await addFromList(selectedDomain)) continue;
          return;
        }

        if (selectedDomain === '__full_tree__') {
          renderFullCatalogTree(bundles);
          continue;
        }

        if (selectedDomain === '__search__') {
          if (await searchCatalogue() === 'closed') return;
          continue;
        }

        bundleRow = undefined;
        activeDomain = selectedDomain;
      }

      // Stage 2: Collapsed Bundle Selection within Active Domain
      const domainBundles = bundles.filter(b => b.domain === activeDomain || (activeDomain === 'organization' && b.tier === 'organization'));

      // Sort so Essentials/universal-skills are first
      const sortedBundles = [...domainBundles].sort((a, b) => {
        if (a.name === 'universal-orchestration') return -1;
        if (b.name === 'universal-orchestration') return 1;
        if (a.name === 'universal-skills') return -1;
        if (b.name === 'universal-skills') return 1;
        if (!a.parentBundle && b.parentBundle) return -1;
        if (a.parentBundle && !b.parentBundle) return 1;
        return a.name.localeCompare(b.name);
      });

      const bundleOptions: Array<{ value: string; label: string; hint?: string }> = sortedBundles.map((b, idx) => {
        const isLast = idx === sortedBundles.length - 1;
        const branch = sortedBundles.length > 1 ? (isLast ? '└── ' : '├── ') : '';
        const meta = BUNDLE_DISPLAY_NAMES[b.name];
        const isEssentials = b.domain?.toLowerCase() !== 'contributor' && !b.parentBundle && b.name !== 'full' && b.name !== 'universal-skills' && b.name !== 'universal-orchestration' && b.tier !== 'organization';
        const titleSuffix = isEssentials ? pc.cyan(' (Essentials Base)') : '';
        const parentTag = b.parentBundle ? pc.gray(` [inherits: ${b.parentBundle}]`) : '';

        let badge = statusLabel(b);
        if (isEmptyContributorBundle(b)) badge += pc.yellow(' [Unavailable]');

        return {
          value: b.name,
          label: `${branch}📦 ${meta?.title || b.name}${titleSuffix}${badge}${parentTag}`,
          hint: b.description || meta?.summary || b.name,
        };
      });

      const whole = `domain:${activeDomain}`;
      if (canInstallEntireDomain(activeDomain, domainBundles.length)) {
        bundleOptions.unshift({ value: whole, label: `Add all ${domainBundles.length} Bundles of this department` });
      }

      bundleOptions.push({
        value: '__back_domain__',
        label: '🔙 Back to Department Selection',
        hint: 'choose another department domain',
      });

      const reply = await ask<string>(() => select({
        message: backHint(`${domainMeta[activeDomain!]?.label || activeDomain} — Select bundle to open:`),
        options: bundleOptions,
        // Enter opens a Bundle, as before; the row for all of them is one step up.
        initialValue: bundleRow ?? sortedBundles[0]?.name,
      }));

      if (reply.key === 'stop') {
        close();
        return;
      }
      if (reply.key === 'back' || reply.value === '__back_domain__') {
        activeDomain = undefined;
        continue;
      }
      const selectedBundleName = reply.value;
      bundleRow = selectedBundleName;

      if (selectedBundleName === whole) {
        if (await addFromList(whole)) continue;
        return;
      }

      const bundle = await registry.getBundle(selectedBundleName);
      if (!bundle) continue;

      // Stage 3: Render Open Tree View & Handle Action
      const action = await handleBundleDetailView(bundle);
      if (action === '__cancelled__') return;
      if (action === '__exit__') {
        close();
        return;
      }
      if (action === '__back_dept__') {
        activeDomain = undefined;
      }
      // Esc and '__back_bundle__' stay in the list of this department.
    }
  });

cli
  .command('find [query]', 'Search for agents, skills, workflows, or bundles in the registry')
  .alias('search')
  .option('-c, --category <domain>', 'Filter search by domain (e.g. engineering, architecture, design)')
  .option('-t, --type <type>', 'Filter by item type (bundle, agent, skill, workflow)')
  .option('--json', 'Output results in JSON format')
  .option('-i, --interactive', 'Interactive selection to install matching item')
  .action(async (query?: string, options: any = {}) => {
    beginCommand(!options.interactive || options.json);
    const q = query || '';
    const results = await registry.find(q, {
      domain: options.category || options.domain,
      type: options.type,
    });

    if (options.json) {
      console.log(JSON.stringify(results, null, 2));
      return;
    }

    const totalCount =
      results.bundles.length + results.agents.length + results.skills.length + results.workflows.length;

    intro(pc.cyan(`Agents Universe - Search Results: "${q || '*'}" (${totalCount} found)`));

    if (results.bundles.length > 0) {
      console.log(pc.bold(`\n📦 Bundles (${results.bundles.length}):`));
      if (results.bundles.some(bundle => bundle.domain?.toLowerCase() === 'contributor')) {
        console.log(`${CONTRIBUTOR_LABEL}\n${CONTRIBUTOR_GUIDANCE}`);
      }
      results.bundles.forEach((b: BundleDefinition) => {
        const meta = BUNDLE_DISPLAY_NAMES[b.name];
        console.log(`  - ${pc.green(pc.bold(b.name))}${statusLabel(b)}${unavailableBundleBadge(b)}: ${pc.white(meta?.title || b.name)} — ${pc.dim(b.description)}`);
      });
    }

    if (results.agents.length > 0) {
      console.log(pc.bold(`\n🤖 Agents (${results.agents.length}):`));
      results.agents.forEach((a: string) => {
        const stem = a.replace(/\.md$/, '');
        console.log(`  - ${pc.blue(stem)} ${pc.gray(`(${a})`)}`);
      });
    }

    if (results.skills.length > 0) {
      console.log(pc.bold(`\n⚡ Skills (${results.skills.length}):`));
      results.skills.forEach((s: string) => console.log(`  - ${pc.yellow(s)}`));
    }

    if (results.workflows.length > 0) {
      console.log(pc.bold(`\n🔄 Workflows (${results.workflows.length}):`));
      results.workflows.forEach((w: string) => {
        const stem = w.replace(/\.md$/, '');
        console.log(`  - ${pc.magenta(stem)} ${pc.gray(`(${w})`)}`);
      });
    }

    if (totalCount === 0) {
      console.log(pc.yellow(`\nNo matching items found for "${q}". Try searching without filters or using "${say('agents list')}".`));
    }

    if (options.interactive && totalCount > 0 && mayAsk(false)) {
      const items: Array<{ value: string; label: string }> = [
        ...results.bundles.map((b: BundleDefinition) => ({ value: b.name, label: `[Bundle] ${b.name}${unavailableBundleBadge(b)} — ${b.description}` })),
        ...results.agents.map((a: string) => ({ value: a.replace(/\.md$/, ''), label: `[Agent] ${a}` })),
        ...results.skills.map((s: string) => ({ value: s, label: `[Skill] ${s}` })),
        ...results.workflows.map((w: string) => ({ value: w.replace(/\.md$/, ''), label: `[Workflow] ${w}` })),
      ];

      const reply = await ask<string>(() => select({
        message: backHint('Select an item to install:', false),
        options: items,
      }));
      if (reply.key === 'back') markBack();

      if (reply.key === 'answer') {
        const selected = reply.value;
        const s = spinner(() => `agents add ${selected}`);
        s.start(`Installing "${selected}"...`);
        const backups = new BackupRun();
        try {
          await refuseSecondInstall('project', `agents add ${selected}`);
          const { hosts, fanout, storeShape } = planInstallTargets([DEFAULT_TARGET]);
          const claudeNativeDefault = (await claudeInstalls('project')).length === 0;
          await backups.run(() => installer.install(selected, { scope: 'project', hosts, fanout, storeShape, leaveHosts: RETIRED_HOSTS, claudeNativeDefault }));
          s.stop(`Installed ${selected}`);
          closeWithSaved(backups, pc.green(`✔ Successfully installed "${selected}"!`));
        } catch (err: any) {
          s.stop(pc.red('Installation failed'));
          process.exitCode = 1;
          closeWithError(backups, err);
        }
        return;
      }
    }

    outro(pc.cyan(say('\nUse "agents add <name>" to install any match.')));
  });

cli
  .command('init', 'Initialize project workspace directory and install recommended bundle')
  .option('-b, --bundle <bundle>', 'Default bundle to install', { default: 'software-engineering' })
  .option('-s, --symlink', 'Use symlinks (default / recommended)')
  .option('--copy', 'Use standalone copies')
  .option('-t, --target <hosts>', TARGET_OPTION_HELP)
  .option(ALLOW_TBA_FLAG, ALLOW_TBA_HELP)
  .option('--native', NATIVE_HELP)
  .option('--no-native', NO_NATIVE_HELP)
  .option('--follow-links', 'Write and delete through folder links of yours that lead outside the project (refused without it; not needed with --global)')
  .action(async (options: any) => {
    intro(pc.cyan('Agents Universe - Initialize Workspace'));
    const bundle = await realName(String(options.bundle));
    const askedTarget = requestedIds(options.target);
    const gated = gateHarnesses({ target: askedTarget.length > 0 ? askedTarget : undefined }, { allowTba: options.allowTbaHosts === true, identifier: bundle });
    if (askedTarget.length === 0) {
      await refuseSecondInstall('project', bundle === 'software-engineering' ? 'agents init' : `agents init --bundle ${bundle}`);
    }
    const initHosts = askedTarget.length > 0 ? gated.target : [DEFAULT_TARGET];
    const initPlan = await nativeCodex(initHosts, bundle, 'project')
      ? { hosts: ['codex'] as AgentHost[], fanout: [] as string[], storeShape: 'store' as const, addedCanonicalStore: false }
      : planInstallTargets(initHosts);
    const claudeBefore = await claudeInstalls('project');
    const nativeFlag = claudeNativeFlag(initHosts);
    await refuseMixedInstall(claudeBefore, nativeFlag, [bundle], 'project');
    const s = spinner(() => ['agents init', ...typedOptions(options)].join(' '));
    s.start(`Initializing workspace with bundle "${bundle}"...`);

    const backups = new BackupRun();
    try {
      const result = await backups.run(() => installer.install(bundle, {
        scope: 'project',
        symlink: options.symlink,
        copy: options.copy,
        hosts: initPlan.hosts,
        fanout: initPlan.fanout,
        storeShape: initPlan.storeShape,
        implicitStore: initPlan.storeShape === 'sidecar' ? undefined : initPlan.addedCanonicalStore,
        leaveHosts: RETIRED_HOSTS,
        nativeLane: nativeFlag,
        claudeNativeDefault: claudeBefore.length === 0,
        followLinks: options.followLinks,
      }));
      const screen = await installScreen({ identifiers: [bundle], scope: 'project', targets: askedTarget.length > 0 ? gated.target : [DEFAULT_TARGET], result });
      s.stop(screen.heading);
      log.message(screen.lines.join('\n'));
      closeWithSaved(backups, screen.closing);
    } catch (err: any) {
      s.stop(pc.red('Initialization failed'));
      closeWithError(backups, err);
      process.exit(1);
    }
  });

cli
  .command('start <bundle> [prompt]', 'Start an installed bundle team in its harness (Claude Code; Codex with --host codex)')
  .option('--host <host>', 'Harness to start (default: the one this install records)')
  .option('-g, --global', 'Select global installation')
  .option('--team <name>', 'Override generated team name')
  .option('--allow-addons', 'Pre-authorize recommended addon installations for this session')
  .option('--headless', 'Run non-interactively without interactive TUI')
  .option('--bg', 'Run the Claude Code session in the background (claude host only)')
  .option('--teams', 'Force the experimental agent-teams scaffold on (claude host only). Default: ON for organization-tier (Tier 2) bundles, OFF for domain-tier (Tier 1) bundles — pass --no-teams to opt out. Ephemeral env only, nothing persisted')
  .option('--plugin', 'Pass --plugin-dir with the bundle plugin root (claude host only)')
  .option('--dry-run', 'Print activation resolution and argv summary without launching')
  .action(async (typed: string, prompt?: string, options: any = {}) => {
    beginCommand(true);
    intro(pc.cyan('Agents Universe — Runtime Activation'));
    // The parser gives a list then, and which harness was meant is not known.
    if (Array.isArray(options.host)) stop('Error: --host is given more than once. Name one harness.');
    // ADR 0156: `--host codex` always means Codex.
    const codexHost = typeof options.host === 'string' && options.host.trim().toLowerCase() === 'codex';
    // Here the name can only be a task whose Bundle was left out, and a task is not repeated.
    if (codexHost && /\s/.test(typed)) stop(`Error: ${usageErrorLines('missing required args for command `start', 'start', [`${CODEX_BUNDLE} --host codex`]).join('\n')}`);
    // A record that cannot be read and nothing beside it: without `--host` that is a Codex start too, which gives doctor's sentence.
    const broken = !options.global && await unreadableCodex();
    if (broken && options.host !== undefined && !codexHost) stop(broken);

    const bundle = await realName(typed);
    const installed = await installedItems('project', 'global');
    if (bundle !== 'agent-factory' && !installed.all.includes(bundle) && !await registry.resolve(bundle).then(() => true, () => false)) {
      await failOnName('start', typed, bundle, installed.bundles, options.global === true);
    }

    try {
      if (codexHost || (options.host === undefined && (broken || await meansCodex(bundle)))) {
        await runCodexStart(bundle, options);
        return;
      }
      // ADR 0018 / Plan 016 (Step 6) + Plan 029 (Step 3): an explicit --host wins; otherwise inherit
      // the host recorded in the lockfile for the resolved scope/workspace. A host with no launcher is
      // reported honestly, and no other host's lane is launched in its place.
      const effectiveHost = await whileBusy(() => resolveStartHost(bundle, options));
      if (effectiveHost === 'claude') {
        await runClaudeStart(bundle, prompt, options);
        return;
      }
      if (effectiveHost === 'antigravity') {
        await runAntigravityStart(bundle, prompt, options);
        return;
      }
      if (effectiveHost === 'cline') {
        stop(`Error: ${retiredMessage('cline', bundle, options.global ? ' -g' : '')}`);
      }
      note(
        pc.yellow(
          `Host '${options.host}' has no activation launcher. Launcher-capable lanes: claude, codex, and antigravity for an existing install.\n` +
          `Re-run with --host claude to choose it explicitly.`
        ),
        'Host Runtime'
      );
      outro(pc.yellow('No session launched.'));
    } catch (err: any) {
      outro(pc.red(say(`Error: ${err.message}`)));
      process.exit(1);
    }
  });

cli
  .command('doctor', 'Show what is installed, for which harness, and check it')
  .option('--host <host>', 'Check one harness only (e.g. claude); default: every harness of the install')
  .option('--no-repair', 'Only report: do not ask whether to run a repair')
  .action(async (options: any = {}) => {
    beginCommand(options.repair === false);
    intro(pc.cyan('🩺 Agents Universe — Health Doctor'));
    const requested = typeof options.host === 'string' ? asHostId(options.host.trim().toLowerCase()) : undefined;
    if (requested !== undefined && !isKnownHost(requested) && !harnessFor(requested)) {
      const valid = [...new Set([DEFAULT_TARGET, ...KNOWN_HOST_IDS.filter(id => !RETIRED_HOSTS.includes(id)), 'antigravity', 'grok', 'kimi'])];
      stop(`Error: unknown harness "${requested}". Valid ids: ${valid.join(', ')}.`);
    }
    const check = async (): Promise<DoctorViewInput> => ({
      report: await DoctorEngine.runDoctor(undefined, requested, { screen: true }),
      version: ownPackageVersion(),
      width: Math.min(Math.max(process.stdout.columns || 80, 40), 100),
      color: pc.isColorSupported,
      requestedHost: requested,
      command: COMMAND,
    });
    const view = await whileBusy(check);
    const repairs = options.repair !== false && mayAsk(false) ? offeredRepairs(view) : [];
    console.log(renderDoctor({ ...view, asking: repairs.length > 0 }).join('\n'));
    if (!view.report.valid) process.exitCode = 1;
    if (repairs.length > 0) await offerRepair(view, repairs, check);
  });

/** Asks once whether to run the repairs that doctor listed, runs them as `agents update` does, and checks again. */
async function offerRepair(view: DoctorViewInput, repairs: readonly OfferedRepair[], check: () => Promise<DoctorViewInput>): Promise<void> {
  const updateAll = async (dryRun: boolean): Promise<Awaited<ReturnType<UpdateEngine['update']>>[]> => {
    const results = [];
    for (const { name, fanout } of repairs) {
      // Only the install that was checked: a plain `agents update` in a project also reaches the home folder.
      results.push(await updater.update([name], { scope: view.report.overview!.scope, fanout, leaveHosts: RETIRED_HOSTS, moveToNative: true, dryRun }));
    }
    return results;
  };
  const plan = new BackupRun();
  try {
    await whileBusy(() => plan.run(() => updateAll(true)), 'Checking...');
  } catch (err: any) {
    closeWithError(plan, err);
    process.exitCode = 1;
    return;
  }
  const edits = renderRepairEdits([...new Set(savedPaths(plan))], screenWidth());
  if (edits.length > 0) log.message(edits.join('\n'));
  const sure = await ask<boolean>(() => confirm({ message: backHint(repairQuestion(view, repairs), false), initialValue: false }));
  if (sure.key !== 'answer' || sure.value !== true) {
    outro('Nothing was changed.');
    // A doctor that found a fault keeps its own exit code.
    if (sure.key !== 'stop' && !process.exitCode) markBack();
    return;
  }
  const s = spinner(() => 'agents doctor');
  s.start('Repairing...');
  const backups = new BackupRun();
  try {
    const results = await backups.run(() => updateAll(false));
    const done = [...new Set(results.flatMap(result => result.updated.map(record => bundleTitle(record.name))))];
    s.stop(done.length > 0 ? `Repaired: ${done.join(', ')}` : 'Nothing was repaired');
    for (const { record, reason } of results.flatMap(result => result.skipped)) log.message(wrap(say(`${bundleTitle(record.name)} was left as it is: ${reason}`), screenWidth()).join('\n'));
    for (const line of results.flatMap(result => result.closing ?? [])) log.message(wrap(say(line), screenWidth()).join('\n'));
    if (results.some(result => result.movedToNative?.length)) log.message(wrap(say('Claude Code moved to the native package. To stay with translated copies: agents update --no-native'), screenWidth()).join('\n'));
  } catch (err: any) {
    s.stop(pc.red('Repair failed'));
    closeWithError(backups, err);
    process.exitCode = 1;
    return;
  }
  const again = await check();
  const { lines, closing } = renderChecked(again);
  if (lines.length > 0) log.message(lines.join('\n'));
  process.exitCode = again.report.valid ? undefined : 1;
  closeWithSaved(backups, closing);
}

/**
 * Plan 016 (Step 6) + Plan 029 (Step 3) — resolve the activation host for `agents start`.
 *
 * - an explicit `--host` wins: `claude`, `cline`, `antigravity` (also the `agents` / `gemini` ids,
 *   whose `HOST_REGISTRY` entry carries the `antigravity` projection PROFILE — there is no
 *   `antigravity` host key), anything else has no launcher and is reported as `unsupported`;
 * - otherwise the host recorded in the lockfile for the resolved scope/workspace is inherited,
 *   so a claude fanout activates the Claude lane, a cline install is answered as no longer
 *   supported, and an install whose only host is the canonical `.agents/` store (the Antigravity
 *   profile) activates the Antigravity lane.
 *
 * Detection is deliberately best-effort: any resolution error (bundle not installed, not projected)
 * yields no signal, and the Claude lane then reports its own actionable error.
 * `unsupported` never launches another host's lane.
 */
async function resolveStartHost(
  bundle: string,
  options: { host?: string; global?: boolean }
): Promise<'cline' | 'claude' | 'antigravity' | 'unsupported'> {
  const explicitHost = typeof options.host === 'string' ? options.host.trim().toLowerCase() : '';
  if (explicitHost === 'claude') {
    return 'claude';
  }
  if (explicitHost === 'cline') {
    return 'cline';
  }
  if (explicitHost.length > 0) {
    if (explicitHost === 'antigravity') {
      return 'antigravity';
    }
    // `agents` (canonical store) and `gemini` (legacy Antigravity) carry the antigravity profile.
    if (isKnownHost(explicitHost) && HOST_REGISTRY[explicitHost].profile === 'antigravity') {
      return 'antigravity';
    }
    return 'unsupported';
  }

  let recordedHosts: string[] = [];
  let recordedFanout: string[] = [];
  let recordedCopies: string[] = [];
  try {
    const detection = await new AntigravityLauncher().resolveInstallation(bundle, {
      global: options.global,
      cwd: process.cwd(),
    });
    recordedHosts = detection.lockfile.hosts || [];
    recordedFanout = detection.lockfile.fanout || [];
    // The copies the install lists count too: a later add may have rewritten the fan-out.
    recordedCopies = recordedHostIds(detection.lockfile).filter(host => host !== 'agents');
  } catch {
    recordedHosts = [];
    recordedFanout = [];
  }

  if (recordedFanout.includes('claude') || recordedCopies.includes('claude')) return 'claude';
  if (recordedHosts.includes('cline') || recordedFanout.includes('cline') || recordedCopies.includes('cline')) return 'cline';
  const isAntigravityProfile = (host: string): boolean =>
    isKnownHost(host) && HOST_REGISTRY[host].profile === 'antigravity';
  if (recordedHosts.length > 0 && recordedHosts.every(isAntigravityProfile)) return 'antigravity';

  // No unambiguous signal: the pilot lane reports its own actionable error.
  return 'claude';
}

/**
 * ADR 0156: without `--host`, Codex only where it is the only install of the Bundle, here and in the home folder, or where there is
 * none in both and a folder above has the Codex one. So nobody who starts another harness today sees a change.
 */
async function meansCodex(bundle: string): Promise<boolean> {
  const locks = [...await recordedInstalls('project'), ...await recordedInstalls('global')].filter(lock => lock.installed?.bundles?.includes(bundle));
  if (locks.length > 0) return locks.every(isNativeCodex);
  return await codexInstallAbove(process.cwd(), bundle) !== undefined;
}

/** The Codex lane of `agents start`: the checks and the session are in `codex-launcher.ts`; this prints. */
async function runCodexStart(bundle: string, options: Readonly<Record<string, unknown>>): Promise<void> {
  const noNativeFiles = (await recordedInstalls('project')).some(lock => !isNativeCodex(lock) && recordedHostIds(lock).includes('codex'));
  const words = [...cli.args.slice(1), ...(options['--'] as string[] | undefined ?? [])].map(String);
  const answer = await whileBusy(() => planCodexStart({ bundle, root: process.cwd(), options, words, noNativeFiles }));
  if (!answer.ok) stop(`Error: nothing was started.\n${answer.lines.join('\n')}`);
  const { plan, said } = answer;
  log.message(said.flatMap(line => flow(say(line), screenWidth(), '', '', ['"Review hooks"', '"Trust all"'])).join('\n'));
  // Typed at all: an empty word after it must not open a session.
  if (options.dryRun !== undefined) {
    note(codexPlanText(plan, typeof process.stdout.columns === 'number' ? undefined : 97), 'Codex start (dry run)', true);
    // Codex was started to be asked, so the other lanes' sentence would not be true here.
    outro(pc.yellow('Dry run complete. No session was opened.'));
    return;
  }
  note(codexStartingText(plan), 'Starting Codex', true);
  giveKeyboardBack();
  const code = await launchCodex(plan);
  outro((code === 0 ? pc.green : pc.yellow)(codexEndText(code)));
  process.exitCode = code;
}

/**
 * Plan 029 (Step 3) / Objectives 6–7 — the Antigravity lane for `agents start --host antigravity`.
 *
 * Three behaviours are load-bearing:
 *   1. `--dry-run` prints bundle / tier / scope / workspace / executable / argv and launches nothing;
 *   2. when `agy` cannot be resolved, the desktop route is printed (open the workspace in Antigravity
 *      and @-mention the canonical coordinator file) and the command exits 0 having launched NOTHING —
 *      it never falls through to another host's lane;
 *   3. the session is spawned from an argv array with `shell: false` by `AntigravityLauncher`.
 */
async function runAntigravityStart(bundle: string, prompt: string | undefined, options: any): Promise<void> {
  const launcher = new AntigravityLauncher();
  const probe = new AntigravityCapabilityProbe();

  const resolution = await launcher.resolveInstallation(bundle, {
    global: options.global,
    cwd: process.cwd(),
  });

  const bundleDef = await registry.leadingBundle(bundle);
  // The canonical coordinator file the `--agent` value names and the desktop route @-mentions.
  const coordinatorName = AntigravityLauncher.resolveCoordinatorName(bundleDef?.orchestrator);
  const coordinatorRel = path.posix.join('.agents', 'agents', `${coordinatorName}.md`);

  const probeReport = await whileBusy(() => probe.probe());

  if (!probeReport.installed) {
    note(
      pc.yellow(
        `Host: ${pc.cyan('antigravity')} — the agy CLI was not found on PATH or via AGY_BIN_PATH.\n\n` +
        `Desktop route (nothing was launched):\n` +
        `  1. Open this workspace in the Antigravity app.\n` +
        `  2. @-mention the coordinator definition: ${pc.bold(coordinatorRel)}\n\n` +
        `To use the CLI lane instead, install agy / put it on PATH, or set AGY_BIN_PATH.`
      ),
      'Antigravity (desktop route)'
    );
    outro(pc.yellow('No session launched.'));
    return;
  }

  const plan = launcher.planActivation({
    bundleName: bundle,
    workspace: resolution.workspace,
    scope: resolution.scope,
    report: probeReport,
    prompt,
    orchestrator: bundleDef?.orchestrator,
  });

  if (options.dryRun) {
    note(
      `Bundle: ${plan.bundleName}\n` +
      `Tier: ${bundleDef?.tier ?? 'not declared (Tier-1 domain default)'}\n` +
      `Scope: ${plan.scope}\n` +
      `Workspace: ${plan.workspace}\n` +
      `Executable: ${plan.executable}\n` +
      (plan.cmdShimRefusal ? `Real start: REFUSED. ${plan.cmdShimRefusal}\n` : '') +
      `Argv: ${plan.argv.map(a => (a.includes(' ') || a.includes('\n') ? `"${a.replace(/\n/g, '\\n')}"` : a)).join(' ')}`,
      'Antigravity Activation Plan (dry run)',
      true
    );
    if (plan.cmdShimRefusal) {
      // The real start refuses this plan (cmd-shim.ts): the dry run ends the way the real start would.
      outro(pc.red('Dry run: the real start would be refused. No processes launched.'));
      process.exit(1);
    }
    outro(pc.yellow('Dry run complete. No processes launched.'));
    return;
  }

  // Refuse before any note: a plan that goes through a cmd.exe shim bridge cannot carry the opening prompt (cmd-shim.ts).
  // Nothing was probed for such a plan, so the "could not confirm --prompt-interactive" note below must not describe it either.
  if (plan.cmdShimRefusal) {
    outro(pc.red(plan.cmdShimRefusal));
    process.exit(1);
  }

  // Plan 029 follow-up (owner gate-6: agy ≥1.2.13): workspace agents may live in the directory
  // layout (`.agents/agents/<name>/agent.md`), not only as flat `.agents/agents/<name>.md`
  // files. Accept either before spawning, so the check reflects what agy can discover.
  const coordinatorDirEntry = path.join(resolution.workspace, '.agents', 'agents', coordinatorName, 'agent.md');
  const coordinatorPath = path.join(resolution.workspace, '.agents', 'agents', `${coordinatorName}.md`);
  const coordinatorFound = (await fs.pathExists(coordinatorPath)) || (await fs.pathExists(coordinatorDirEntry));
  if (!coordinatorFound) {
    outro(
      pc.red(
        `Canonical coordinator "${coordinatorRel}" was not found in ${resolution.workspace}.\n` +
        `Run 'agents add ${bundle}' before starting an Antigravity session.`
      )
    );
    process.exit(1);
  }

  if (!probeReport.promptInteractive) {
    // Honest capability reporting: the flag is passed regardless (dropping the user's task silently
    // would be worse), but an unverified surface is never presented as verified.
    note(
      pc.yellow('The capability probe could not confirm --prompt-interactive from `agy --help`; the opening prompt is still passed as a single argv element.'),
      'Antigravity CLI'
    );
  }

  note(
    `Host: ${pc.cyan('antigravity')}\n` +
    `Executable: ${plan.executable}\n` +
    `Workspace: ${plan.workspace}\n` +
    `Agent: ${coordinatorName}`,
    'Starting Antigravity Session'
  );

  giveKeyboardBack();
  await launcher.launch(plan);
  outro(pc.green(`✔ Antigravity session finished.`));
}

/** Why the Agent-Teams scaffold is on or off for a Claude session. */
export type ClaudeTeamsReason = 'explicit' | 'tier-default' | 'opt-out' | 'domain-tier' | 'unresolved-tier';

export interface ClaudeTeamsPosture {
  /** Whether the ephemeral agent-teams scaffold will be injected into the spawned session. */
  active: boolean;
  reason: ClaudeTeamsReason;
  /** The resolved bundle tier that drove the decision, when the bundle could be resolved. */
  tier?: BundleTier;
}

/**
 * Tier-aware Agent-Teams posture for `agents start --host claude` (Plan 016 decision 14 + the Tier-1/Tier-2
 * split recorded in CONTEXT.md).
 *
 * - Tier 1 (`tier: 'domain'`) is a single-discipline hub-and-spoke team, so it keeps the ordinary
 *   parallel-subagent model: teams stay opt-in via `--teams`.
 * - Tier 2 (`tier: 'organization'`) is cross-functional by construction, so it runs with Agent Teams logic
 *   by default. `--no-teams` (cac parses it into `options.teams === false`) is the explicit opt-out and
 *   always wins over the tier default.
 *
 * Pure and exported so the `--dry-run` plan and the tests can assert the decision without spawning `claude`.
 */
export function resolveClaudeTeamsPosture(
  teamsOption: boolean | undefined,
  tier: BundleTier | undefined
): ClaudeTeamsPosture {
  if (teamsOption === true) return { active: true, reason: 'explicit', tier };
  if (teamsOption === false) return { active: false, reason: 'opt-out', tier };
  if (tier === 'organization') return { active: true, reason: 'tier-default', tier };
  if (tier === 'domain') return { active: false, reason: 'domain-tier', tier };
  return { active: false, reason: 'unresolved-tier' };
}

/**
 * The reason text for a factory session whose plan turned agent teams off (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` = `0` in the plan env). One place for the dry-run line and the
 * real-start note, so they cannot drift; the limit is stated because managed settings apply after the launcher's `--settings` payload.
 */
export function describeClaudeTeamsOff(detail?: string): string {
  return `turned off for this session by the launcher${detail ? `: ${detail}` : ''}; managed settings can still enable agent teams`;
}

/**
 * The value of the "Teams scaffold:" line of the real-start note. Non-factory output is unchanged; a plan that carries the teams variable as `0` (the factory plan) says the launcher turned
 * teams off instead of repeating the tier text, which would wrongly invite `--teams` (refused for the factory).
 */
export function describeClaudeTeamsScaffold(teamsActive: boolean, posture: ClaudeTeamsPosture, planTeamsValue: string | undefined): string {
  if (teamsActive) return `yes (${describeClaudeTeamsPosture(posture)}; experimental, ephemeral env only)`;
  if (planTeamsValue === '0') return `no (${describeClaudeTeamsOff()})`;
  return `no (${describeClaudeTeamsPosture(posture)})`;
}

/** One-line, honest explanation of why teams is on or off — shared by the live notice and `--dry-run`. */
export function describeClaudeTeamsPosture(posture: ClaudeTeamsPosture): string {
  switch (posture.reason) {
    case 'explicit':
      return 'explicit --teams';
    case 'tier-default':
      return "default for tier 'organization'";
    case 'opt-out':
      return '--no-teams opt-out';
    case 'domain-tier':
      return "tier 'domain' — pass --teams to enable";
    case 'unresolved-tier':
      return 'no declared tier (Tier-1 domain default) — pass --teams to enable';
  }
}

/**
 * Plan 016 (Step 6) — the Claude Code lane for `agents start --host claude`.
 *
 * `--dry-run` prints the full plan (one argv element per line, plus the active flags and the env keys that
 * would be injected) and returns without spawning anything or writing anything to disk. A real session
 * spawns `claude` with `shell: false` and the ephemeral env merged over `process.env`; the teams opt-in is
 * never persisted (no settings.json write, nothing under `~/.claude/`).
 *
 * Teams posture is tier-derived (`resolveClaudeTeamsPosture`): an organization-tier (Tier 2) bundle enables
 * Agent Teams by default, a domain-tier (Tier 1) bundle only with an explicit `--teams`, and `--no-teams`
 * always wins over the tier default.
 */
async function runClaudeStart(bundle: string, prompt: string | undefined, options: any): Promise<void> {
  const factory = bundle === 'agent-factory';
  if (factory && (options.bg || options.global || options.plugin || options.teams === true)) {
    throw new Error('Claude factory startup supports only foreground project native sessions; --bg, --global, --plugin and --teams are unavailable, including dry-run.');
  }
  const launcher = new ClaudeLauncher();
  const probe = new ClaudeCapabilityProbe();

  const resolution = await launcher.resolveInstallation(bundle, {
    global: options.global,
    cwd: process.cwd(),
  });

  const probeReport = await whileBusy(() => probe.probe());
  if (!probeReport.installed && !options.dryRun) {
    outro(pc.red(`Claude Code executable was not found on PATH or via CLAUDE_BIN_PATH. Please install Claude Code or ensure it is accessible.`));
    process.exit(1);
  }

  const bundleDef = factory ? undefined : await registry.leadingBundle(bundle);
  // Tier-aware Agent-Teams posture: an organization-tier (Tier 2) bundle runs with Agent Teams logic by
  // default, a domain-tier (Tier 1) bundle keeps the ordinary parallel-subagent model unless `--teams`,
  // and an explicit `--no-teams` always wins (Plan 016 decision 14).
  const teamsPosture = resolveClaudeTeamsPosture(options.teams, factory ? 'domain' : bundleDef?.tier);
  const teamsActive = teamsPosture.active;
  // ADR 0018 decision 6 keeps ONE host-neutral team manifest under the organization package, which
  // only an install made for a retired harness holds. A claude-only fanout has none, so the prompt must
  // not order the coordinator to read a path that does not exist.
  const manifestAvailable = factory ? false : await fs.pathExists(resolution.manifestPath);
  // `--plugin` points Claude at the bundle's plugin root. The path is workspace-relative because the session
  // is spawned with `cwd: workspace`; Step 7 emits the plugin manifest inside it.
  const pluginDir = options.plugin
    ? path.join('.agents', 'plugins', bundleDef?.name ?? bundle).split(path.sep).join('/')
    : undefined;

  const plan = launcher.planActivation({
    bundleName: bundle,
    workspace: resolution.workspace,
    scope: resolution.scope,
    report: probeReport,
    prompt,
    orchestrator: bundleDef?.orchestrator,
    nativeFactoryMain: resolution.nativeFactoryMain,
    allowAddons: options.allowAddons,
    background: options.bg,
    teams: teamsActive,
    pluginDir,
    manifestAvailable,
    // Translated copies are made from the library; native files come from the package.
    hasCanonicalStore: resolution.lockfile.storeShape !== 'sidecar' && resolution.lockfile.nativeLane !== true,
  });

  const recordedFanout = resolution.lockfile.fanout || [];
  const noLead = await missingLead(bundle, resolution);
  if (!noLead && bundle.startsWith('domain:') && bundleDef?.orchestrator) {
    log.message(`Opens ${ClaudeLauncher.resolveCoordinatorName(bundleDef.orchestrator)}, the lead of this department.`);
  }

  if (options.dryRun) {
    note(renderClaudeActivationPlan(plan, probeReport, recordedFanout, teamsPosture), 'Claude Activation Plan (dry run)', true);
    if (plan.cmdShimRefusal) {
      // The real start refuses this plan (cmd-shim.ts): the dry run ends the way the real start would.
      outro(pc.red('Dry run: the real start would be refused. No processes launched.'));
      process.exit(1);
    }
    if (noLead) {
      log.message(say(noLead));
      outro(pc.red('Dry run: the real start would be refused. No processes launched.'));
      process.exit(1);
    }
    outro(pc.yellow('Dry run complete. No processes launched.'));
    return;
  }

  // Refuse before any "Starting" note: a plan that goes through a cmd.exe shim bridge cannot carry the first message (cmd-shim.ts).
  if (plan.cmdShimRefusal) {
    outro(pc.red(plan.cmdShimRefusal));
    process.exit(1);
  }

  if (!recordedFanout.includes('claude')) {
    note(
      pc.yellow(
        `This workspace records fanout [${recordedFanout.join(', ') || 'none'}]. Run\n` +
        `'agents update ${bundle} --fanout claude' to project .claude/agents/ before the session needs it.`
      ),
      'Claude Projection'
    );
  }
  if (teamsActive && teamsPosture.reason === 'tier-default') {
    note(
      pc.yellow(
        `Agent Teams is ON by default for this organization-tier bundle (tier 'organization').\n` +
        `--no-teams falls back to ordinary parallel subagents.`
      ),
      'Agent Teams'
    );
  } else if (teamsActive) {
    note(pc.cyan('Agent Teams explicitly requested with --teams; the scaffold stays experimental.'), 'Agent Teams');
  }
  if (teamsActive && !probeReport.agentTeamsExperimental) {
    note(pc.yellow('The capability probe could not confirm agent-team support (neither the version nor --help names it); the scaffold stays experimental and unverified.'), 'Agent Teams');
  }
  if (pluginDir && !probeReport.pluginSupport) {
    note(pc.yellow('The capability probe could not confirm --plugin-dir support from --help.'), 'Plugin Dir');
  }

  note(
    `Host: ${pc.cyan('claude')}\n` +
    `Executable: ${plan.executable}\n` +
    `Workspace: ${plan.workspace}\n` +
    `Background: ${options.bg ? 'yes (--bg)' : 'no'}\n` +
    `Teams scaffold: ${describeClaudeTeamsScaffold(teamsActive, teamsPosture, plan.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS)}\n` +
    `Plugin dir: ${pluginDir || '(none)'}`,
    'Starting Claude Code Session'
  );

  // ADR 0018 decision 3: a main-thread `--agent` session is bounded by the projected coordinator
  // definition's `Agent(...)` allowlist, so that file must exist for the session to be meaningful.
  // `resolveInstallation` accepts either a recorded claude fanout OR the host-neutral manifest, and
  // the manifest of an earlier install of a retired harness passes the gate too. Fail loudly here
  // rather than spawning a session whose `--agent` target does not exist.
  if (noLead) {
    outro(pc.red(say(noLead)));
    process.exit(1);
  }

  giveKeyboardBack();
  await launcher.launch(plan);
  outro(pc.green(`✔ Claude Code session finished.`));
}

/** `agents add --start` and the install wizard: the install is done; a refused start ends with the same text and exit as `agents start`. */
function stopWhenStartRefused(refusal: string | undefined, bundleName: string | undefined): void {
  if (!refusal) return;
  outro(pc.red(`"${bundleName}" was installed successfully, but the start was refused. ${refusal}`));
  process.exit(1);
}

/** Render the `--dry-run` Claude plan: one argv element per line so each flag/value pair is unambiguous. */
export function renderClaudeActivationPlan(
  plan: ClaudeActivationPlan,
  report: ClaudeCapabilityReport,
  recordedFanout: string[],
  posture: ClaudeTeamsPosture
): string {
  const envEntries = Object.keys(plan.env);
  const pluginFlagIndex = plan.argv.indexOf('--plugin-dir');
  // The key alone no longer means "on": the factory plan carries it with the value 0 (teams turned off for its session), so the value decides.
  const teamsValue = plan.env['CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS'];
  const teamsActive = teamsValue === '1';
  const teamsOff = teamsValue === '0';
  return [
    `Bundle: ${plan.bundleName}`,
    `Host: claude`,
    `Bundle tier: ${posture.tier ?? "not declared (Tier-1 'domain' default)"}`,
    `Scope: ${plan.scope}`,
    `Workspace: ${plan.workspace}`,
    `Executable: ${plan.executable}`,
    `Background (--bg): ${plan.argv.includes('--bg') ? 'yes' : 'no'}`,
    teamsActive
      ? `Agent teams (--teams): yes (${describeClaudeTeamsPosture(posture)} — experimental; ephemeral env only, nothing persisted)`
      : teamsOff
        ? `Agent teams (--teams): no (${describeClaudeTeamsOff('environment value 0 and the --settings element below')})`
        : `Agent teams (--teams): no (${describeClaudeTeamsPosture(posture)})`,
    `Plugin (--plugin-dir): ${pluginFlagIndex >= 0 ? plan.argv[pluginFlagIndex + 1] : '(none)'}`,
    `Env injected (merged over process.env): ${envEntries.length > 0 ? envEntries.map((k) => `${k}=${plan.env[k]}`).join(', ') : '(none)'}`,
    // A refused cmd.exe bridge is never run, so nothing was probed: the capabilities are unknown, not "no".
    claudeShimRefusal(report)
      ? `Capability probe: installed=yes (found only as a cmd.exe shim that cannot be started), --plugin-dir=unknown, agent teams=unknown, subagent handback=unknown`
      : `Capability probe: installed=${report.installed ? `yes${report.version ? ` (${report.version})` : ''}` : 'no'}, --plugin-dir=${report.pluginSupport ? 'yes' : 'no'}, agent teams=${report.agentTeamsExperimental ? 'yes' : 'no'}, subagent handback=${report.subagentHandback ? 'yes' : 'no'}`,
    `Recorded fanout: [${recordedFanout.join(', ')}]`,
    ...(plan.cmdShimRefusal ? [`Real start: REFUSED. ${plan.cmdShimRefusal}`] : []),
    `Argv (${plan.argv.length} elements, one element per line, spawned with shell: false):`,
    ...plan.argv.map((arg, index) => `  [${index}] ${arg.replace(/\r?\n/g, '\\n')}`),
  ].join('\n');
}

/** The files that Claude Code writes for these steps: a plugin goes into the settings, a server into the MCP file. */
function claudeWrites(steps: readonly ConnectStep[], scope: InstallScope): string[] {
  const config = process.env.CLAUDE_CONFIG_DIR;
  const file = (inHome: string, name: string): string => (config ? path.join(config, name) : inHome);
  return [...new Set(steps.map(step => (step.argv[0] === 'plugin'
    ? (scope === 'global' ? file('~/.claude/settings.json', 'settings.json') : '.claude/settings.json')
    : (scope === 'global' ? file('~/.claude.json', '.claude.json') : '.mcp.json'))))];
}

/** The host that `agents connect` sets services up for; anything else ends the command, with nothing changed. */
function connectHost(value: unknown): 'claude' | 'codex' {
  const word = String(Array.isArray(value) ? value.at(-1) : value ?? 'claude').trim().toLowerCase();
  if (word === 'claude' || word === 'codex') return word;
  intro(pc.cyan('Connect services'));
  const harness = harnessFor(word);
  stop(harness && !harness.ids.includes('claude') ? `agents connect works for Claude Code and Codex. ${harness.name} comes later.` : '--host takes claude or codex.');
}

/** Names that no service has: say which, and end. */
function refuseUnknownServices(unknown: readonly string[], width: number): never {
  const known = claudeServices().map(service => service.id);
  for (const name of unknown) {
    const near = closest(name, known);
    log.message([say(`"${name}" is not a service that agents connect knows.`), ...(near ? [`Did you mean: ${near}`] : [])].join('\n'));
  }
  log.message(wrapText(`It knows: ${known.join(', ')}`, width, '').join('\n'));
  stop('Error: nothing was changed.');
}

/**
 * `agents connect --host codex`: the same choice and the same one question, each service added by Codex itself. Codex adds for the user only, so no scope
 * and no installed team is read.
 */
async function connectCodex(typed: readonly string[], options: { yes?: boolean; dryRun?: boolean }): Promise<void> {
  beginCommand(options.yes);
  intro(pc.cyan('Connect services'));
  const width = screenWidth();
  const cwd = process.cwd();
  const show = (lines: readonly string[]): void => {
    if (lines.length > 0) log.message(lines.join('\n'));
  };
  show(codexIntro(width));
  if (typed.length > 0) {
    const unknown = typed.filter(name => !codexService(name));
    if (unknown.length > 0) refuseUnknownServices(unknown, width);
  }
  const program = findCodex();
  let codex: CodexState | undefined;
  if (program.found) {
    const read = await whileBusy(() => readCodex(program, { cwd }));
    if (!read.ok) {
      show(wrapText(read.message, width, ''));
      stop('Error: nothing was changed.');
    }
    codex = read.state;
  }
  const isOff = (service: CodexService): boolean => codex !== undefined && codexStatus(service, codex) === 'off';
  const stateOf = (service: CodexService): ServiceState => {
    const status = codex && codexStatus(service, codex);
    return { service, needed: 'asked', ...(status && status !== 'off' ? { connected: status } : {}) };
  };
  const names = typed.length > 0 ? [...new Map(typed.map(name => [codexService(name)!.id, codexService(name)!])).values()] : codexServices();
  let chosen = names.map(stateOf);
  const offLines = (): string[] => switchedOffLines(chosen.map(one => one.service).filter(isOff), codexConfigFile(), width);
  const already = (): string[] => [
    ...connectedLines(chosen, width),
    ...(codex ? signInOpenLines(signedOutOf(chosen, codex)) : []),
  ];
  const notFound = (commands: readonly string[], unknown: readonly CodexService[] = [], above: readonly string[] = []): void => {
    if (program.found) return;
    show(renderNoCodex(program.reason, commands, unknown, width, above));
    if (!options.dryRun) process.exitCode = 1;
  };

  let listed: ServiceState[] = [];
  /** What the user could choose, also the services that take a key of their own. */
  let offered: ServiceState[] = [];
  if (typed.length === 0) {
    show(codexTbaLine(width));
    if (!mayAsk(options.yes)) {
      const services = chosen.map(state => ({
        state, off: isOff(state.service),
        commands: state.service.route === 'own' ? [ownCodexCommand(state.service)] : planCodex([state.service], codex).steps.flatMap(step => step.commands),
      }));
      show(renderCodexList({ services, asked: codex !== undefined, width, command: COMMAND }));
      notFound([], [], services.flatMap(one => one.commands));
      return outro('Nothing was changed.');
    }
    show(already());
    show(offLines());
    listed = chosen.filter(state => !state.connected && !isOff(state.service) && state.service.route !== 'own');
    offered = chosen.filter(state => !isOff(state.service));
    if (listed.length === 0) {
      show(ownLines(offered, width, asTyped(CODEX_CONNECT, COMMAND)));
      return outro('Nothing was changed.');
    }
  } else {
    show(already());
    show(offLines());
  }

  let ticked: string[] | undefined;
  let run: ReturnType<typeof planCodex>['steps'] = [];
  let leftOut = 0;
  for (;;) {
    let picked = chosen;
    if (typed.length === 0) {
      const answer = await ask<string[]>(() => multiselect<string>({
        message: backHint('Which services do you want?', false), options: listed.map(serviceOption), initialValues: ticked, required: false,
      }));
      if (answer.key === 'back') return stepOut();
      if (answer.key === 'stop' || !Array.isArray(answer.value)) return cancelled();
      const marked = ticked = answer.value;
      show(ownLines(offered, width, asTyped(CODEX_CONNECT, COMMAND)));
      picked = listed.filter(state => marked.includes(state.service.id));
      if (picked.length === 0) return outro('Nothing was ticked. Nothing was changed.');
    }
    const off = picked.filter(state => isOff(state.service)).length;
    const open = picked.filter(state => !state.connected && !isOff(state.service));
    if (open.length === 0) {
      if (off === 0) return outro(pc.green('✔ All that you named is set up already.'));
      process.exitCode = 1;
      return outro('Nothing was run.');
    }
    const own = open.filter(state => state.service.route === 'own');
    show(codexOwnLines(own.map(state => state.service), codexConfigFile(), width));
    const { steps, noCatalogue } = planCodex(open.map(state => state.service), codex);
    const ownShown = own.map(state => ownCodexCommand(state.service));

    if (!program.found) {
      if (steps.length + noCatalogue.length === 0) {
        show(lookFirstLines(ownShown, width));
        return outro('Nothing was run.');
      }
      notFound(steps.flatMap(step => step.commands), noCatalogue, ownShown);
      return outro(options.dryRun ? pc.yellow('[DRY RUN] Nothing was run.') : pc.red('Error: nothing was changed.'));
    }
    show(noCatalogueLines(noCatalogue, width));
    // A sign-in needs a person: where nobody can be asked, a hosted service is only printed. A dry run shows it as part of the plan.
    const held = options.dryRun || mayAsk(false) ? [] : steps.filter(step => step.kind === 'hosted');
    show(needsTerminalLines(held, width));
    run = steps.filter(step => !held.includes(step));
    leftOut = noCatalogue.length + held.length + off;
    if (run.length === 0) {
      if (leftOut > 0) process.exitCode = 1;
      return outro('Nothing was run.');
    }
    const plan = renderCodexPlan({ steps: run, file: codexConfigFile(), width });
    show(plan.lines);
    if (options.dryRun) {
      if (leftOut > 0) process.exitCode = 1;
      return outro(pc.yellow('[DRY RUN] Nothing was run.'));
    }

    if (mayAsk(options.yes)) {
      const sure = await ask<boolean>(() => confirm({ message: backHint(plan.question, typed.length === 0), initialValue: true }));
      if (sure.key === 'back' && typed.length === 0) continue;
      if (sure.key === 'stop') return cancelled();
      if (sure.key === 'back' || sure.value !== true) return stepOut();
    }
    break;
  }

  const running = spinner(() => `${CODEX_CONNECT} ${run.map(step => step.service.id).join(' ')}`);
  running.start('Asking Codex...');
  const outcomes = await runCodex(run, {
    cwd,
    program,
    onStep: step => running.message(`Adding ${step.service.title}...`),
    onSignIn: step => running.message(`Sign in to ${step.service.title} in your browser...`),
    onAddress: (step, address) => {
      running.stop(`Sign in to ${step.service.title} in your browser`);
      show(['If no browser opened, open this address:', address]);
      running.start(`Waiting for the sign-in to ${step.service.title}...`);
    },
  });
  const result = renderCodexResult({ outcomes, steps: run, leftOut, width, color: pc.isColorSupported, command: COMMAND });
  running.stop(result.heading);
  show(result.lines);
  if (!result.failed) return outro(pc.green(result.closing));
  process.exitCode = 1;
  outro(pc.red(result.closing));
}

/** `agents connect`: the services that the user ticks or names, each added by Claude Code itself. Nothing else is run, and no key is asked for. */
async function connectServices(typed: readonly string[], options: { global?: boolean; yes?: boolean; dryRun?: boolean; host?: unknown }): Promise<void> {
  beginCommand(options.yes);
  intro(pc.cyan('Connect services'));
  // In the home folder the install there is the one that is meant.
  const scope: InstallScope = options.global || isHomeFolder() ? 'global' : 'project';
  const flag = scope === 'global' ? ' -g' : '';
  const width = screenWidth();
  const show = (lines: readonly string[]): void => {
    if (lines.length > 0) log.message(lines.join('\n'));
  };
  const broken = scope === 'project' && (typed.length === 0 || options.host === undefined) && await unreadableCodex();
  if (broken) stop(broken);
  const states = await whileBusy(() => connectable(scope, process.cwd()));
  const codexHere = states === undefined && scope === 'project' && await codexInstalled();
  // Typed names go to Claude Code where asked for by --host, or where another install than the native Codex package is here.
  const onlyCodex = async (): Promise<boolean> => codexHere && options.host === undefined
    && (await recordedInstalls('project')).every(lock => isNativeCodex(lock) || recordedHostIds(lock).length === 0);
  if (states === undefined && (typed.length === 0 || await onlyCodex())) {
    stop(codexHere ? `Nothing was changed. The team here is for Codex. Run: ${['agents connect --host codex', ...typed].join(' ')}` : `Nothing is installed here for Claude Code yet. Run: agents add${flag}`);
  }

  let chosen = states ?? [];
  if (typed.length > 0) {
    const picked = pick(typed, chosen, await whileBusy(() => connectedServices(scope, process.cwd())));
    if (picked.unknown.length > 0) refuseUnknownServices(picked.unknown, width);
    chosen = picked.chosen;
  }
  const open = chosen.filter(state => !state.connected);
  if (open.length === 0) {
    show(connectedLines(chosen, width));
    outro(chosen.length === 0 ? 'Nothing that is installed here asks for a service.' : pc.green(`✔ ${typed.length > 0 ? 'All that you named' : 'Everything'} is set up already.`));
    return;
  }

  let listed: ServiceState[] = [];
  if (typed.length === 0) {
    if (!mayAsk(options.yes)) {
      show(renderServiceList({
        services: chosen.map(state => ({ state, command: state.service.route === 'own' ? ownCommand(state.service, scope) : planConnect([state.service], scope)[0]?.command ?? '' })),
        scope,
        width,
        command: COMMAND,
      }));
      return outro('Nothing was changed.');
    }
    show(connectedLines(chosen, width));
    listed = open.filter(state => state.service.route !== 'own');
    if (listed.length === 0) {
      show(ownLines(chosen, width, asTyped('agents connect', COMMAND)));
      return outro('Nothing was changed.');
    }
    show([...connectorLine(width), ...connectorLinks(listed, width)]);
  } else {
    show(connectedLines(chosen, width));
    chosen = open;
  }

  let ticked: string[] | undefined;
  let steps: ConnectStep[];
  let claude: ReturnType<typeof findClaude>;
  for (;;) {
    let picked = chosen;
    if (typed.length === 0) {
      const answer = await ask<string[]>(() => multiselect<string>({
        message: backHint('Which services do you want?', false), options: listed.map(serviceOption), initialValues: ticked, required: false,
      }));
      if (answer.key === 'back') return stepOut();
      if (answer.key === 'stop' || !Array.isArray(answer.value)) return cancelled();
      const marked = ticked = answer.value;
      show(ownLines(chosen, width, asTyped('agents connect', COMMAND)));
      picked = listed.filter(state => marked.includes(state.service.id));
      if (picked.length === 0) return outro('Nothing was ticked. Nothing was changed.');
    }
    const own = picked.filter(state => state.service.route === 'own');
    show(ownCommandLines(own.map(({ service }) => ({ title: service.title, command: ownCommand(service, scope) })), width));
    steps = planConnect(picked.map(state => state.service), scope);
    if (steps.length === 0) return outro('Nothing was run.');
    const plan = renderConnectPlan({ steps, scope, files: claudeWrites(steps, scope), width, translatedRoles: await translatedRoles(scope, process.cwd()), command: COMMAND });
    show(plan.lines);
    if (options.dryRun) return outro(pc.yellow('[DRY RUN] Nothing was run.'));
    claude = findClaude();
    if (!claude.found) {
      show(renderNoClaude(claude.reason, steps, width));
      process.exitCode = 1;
      return outro(pc.red('Error: nothing was changed.'));
    }

    if (mayAsk(options.yes)) {
      const sure = await ask<boolean>(() => confirm({ message: backHint(plan.question, typed.length === 0), initialValue: true }));
      if (sure.key === 'back' && typed.length === 0) continue;
      if (sure.key === 'stop') return cancelled();
      if (sure.key === 'back' || sure.value !== true) return stepOut();
    }
    break;
  }

  const running = spinner(() => `agents connect ${steps.map(step => step.service.id).join(' ')}${flag}`);
  running.start('Asking Claude Code...');
  const outcomes = await runConnect(steps, {
    cwd: process.cwd(),
    find: () => claude,
    onStep: step => running.message(`Adding ${step.service.title}...`),
  });
  const result = renderConnectResult({ outcomes, steps, scope, width, color: pc.isColorSupported, command: COMMAND });
  running.stop(result.heading);
  show(result.lines);
  if (!result.failed) return outro(pc.green(`✔ ${result.added} ${result.added === 1 ? 'service is' : 'services are'} added.`));
  process.exitCode = 1;
  const not = outcomes.length - result.added;
  outro(pc.red(`✖ ${not} of ${outcomes.length} ${outcomes.length === 1 ? 'service' : 'services'} ${not === 1 ? 'was' : 'were'} not added.`));
}

cli
  .command('connect [...services]', 'Add the services (optional MCP servers) that you choose to Claude Code, or to Codex')
  .option('-g, --global', 'Add them for you, in your home folder (Codex: always)')
  .option('-y, --yes', 'Skip the question (with names)')
  .option('--dry-run', 'Show what would run, and run nothing')
  .option('--host <name>', 'Set them up in claude (default) or codex')
  .action(async (services: string[] = [], options: any = {}) => (connectHost(options.host) === 'codex' ? connectCodex : connectServices)(services, options));

// `agents --help` lists what a user runs first and the maintainers' checks last; cac lists in the order of this array.
const HELP_ORDER: readonly string[] = ['add', 'list', 'update', 'remove', 'start', 'doctor', 'connect', 'init', 'find'];
const helpRank = (name: string): number => (name.endsWith('-check') ? HELP_ORDER.length + 1 : (HELP_ORDER.indexOf(name) + 1 || HELP_ORDER.length + 1) - 1);
cli.commands.sort((a, b) => helpRank(a.name) - helpRank(b.name));

// Options that only the ended Cline lane read (`--start` of add and update, `--headless` and `--team` of start): still parsed, so that
// they can be answered, and left out of the help.
cli.help(sections => sections.map(section => ({ ...section, body: section.body.split('\n').filter(line => !/^\s*--(start|headless|team)\s/.test(line)).join('\n')
  // A `--no-…` option has no default of its own: the CLI reads what was typed (`explicitNativeFlag`).
  .replace(/(--no-native .*?) \(default: true\)/g, '$1') })));
cli.version(ownPackageVersion());

/** True when this file is the program that was started; tests import it. */
function startedAsProgram(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  const real = (file: string): string => {
    const resolved = realpathSync(file);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  try {
    return real(entry) === real(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

/** The installed Bundles that `agents start` can open, in the order of the record. */
async function startableBundles(scope: InstallScope): Promise<string[]> {
  const startable: string[] = [];
  for (const lock of await recordedInstalls(scope)) {
    const ids = recordedHostIds(lock);
    const antigravity = ids.length > 0 && ids.every(id => isKnownHost(id) && HOST_REGISTRY[id].profile === 'antigravity');
    for (const name of lock.installed?.bundles ?? []) {
      if (antigravity || (ids.includes(DEFAULT_TARGET) && await startsInClaude(name, scope))) startable.push(name);
    }
  }
  return startable;
}

/** Whether the project's Codex team has a row of its own: not where another harness starts the same Bundle, which stays what it was. */
async function codexStartable(others: readonly string[]): Promise<boolean> {
  return !isHomeFolder() && !others.includes(CODEX_BUNDLE) && await codexInstalled(CODEX_BUNDLE);
}

/** What `agents start` can be followed by, for the sentence that says which to run. */
async function startTargets(): Promise<string[]> {
  const project = await startableBundles('project');
  const home = await startableBundles('global');
  const codex = await codexStartable([...project, ...home]) ? [CODEX_START_ARGS.slice(1).join(' ')] : [];
  return [...project, ...codex, ...home];
}

/** What is installed here and in the home folder, and what can be started. */
async function whatIsHere(): Promise<{ inHome: boolean; homeBroken?: string; bundles: BundleDefinition[]; project: string[]; home: string[]; starts: { title: string; args: string[] }[] }> {
  const inHome = isHomeFolder();
  const titlesIn = async (scope: InstallScope): Promise<string[]> => {
    const { bundles: teams, items } = await installedItems(scope);
    return [...teams, ...items].map(bundleTitle);
  };
  const startsIn = async (scope: InstallScope) =>
    (await startableBundles(scope)).map(name => ({ title: bundleTitle(name), args: ['start', name, ...(scope === 'global' ? ['-g'] : [])] }));
  const here = inHome ? [] : await startsIn('project');
  const there = await startsIn('global');
  const codex = await codexStartable([...here, ...there].map(start => start.args[1]!)) ? [{ title: bundleTitle(CODEX_BUNDLE), args: [...CODEX_START_ARGS] }] : [];
  const homeRecord = lockfilePathIn(resolveStateDir('global'));
  return {
    inHome,
    homeBroken: !inHome && await fs.pathExists(homeRecord) && await fs.readJson(homeRecord).catch(() => null) === null
      ? `~/${path.relative(os.homedir(), homeRecord).split(path.sep).join('/')}` : undefined,
    bundles: (await registry.listBundles()).filter(bundle => bundle.domain !== 'contributor' && bundle.status !== 'under-construction'),
    project: inHome ? [] : await titlesIn('project'),
    home: await titlesIn('global'),
    starts: [...here, ...codex, ...there],
  };
}

/** What `agents` alone answers in a script: what is here and what to type next. */
async function showFirstScreen(): Promise<void> {
  const { bundles, project, home, starts } = await whatIsHere();
  const [start] = starts;
  console.log(renderFirstScreen({
    version: ownPackageVersion(),
    bundleCount: bundles.length,
    project,
    home,
    // A Codex install that cannot be opened now is answered by the same command, with the repair.
    start: start ? [COMMAND, ...start.args].join(' ') : await codexInstalled() ? say(CODEX_START) : undefined,
    command: COMMAND,
    width: Math.min(Math.max(process.stdout.columns || 80, 40), 100),
    color: pc.isColorSupported,
  }).join('\n'));
}

/** How a program ends that Ctrl+C stopped: a shell's 128 + SIGINT, and STATUS_CONTROL_C_EXIT on Windows. */
const STOPPED_CODES: readonly number[] = [STOPPED_CODE, 0xC000013A];

/**
 * Runs a command of this program as a program of its own, in the same terminal: its errors and its Ctrl+C end only itself. The answer is
 * its exit code, `null` when Ctrl+C or another signal stopped it.
 */
export async function runAgain(args: readonly string[], cwd: string = process.cwd()): Promise<number | null> {
  const { spawn } = await import('node:child_process');
  // Ctrl+C reaches both programs; it is for the command.
  const ignore = (): void => {};
  process.on('SIGINT', ignore);
  try {
    return await new Promise((resolve, reject) => {
      const env = { ...process.env, [MENU_ENV]: '1' };
      const child = spawn(process.execPath, [...process.execArgv, process.argv[1]!, ...args], { cwd, stdio: 'inherit', shell: false, env });
      child.on('error', reject);
      child.on('close', code => resolve(code !== null && STOPPED_CODES.includes(code) ? null : code));
    });
  } finally {
    // A command that was stopped in a question or while it was busy cannot put the terminal back, and `start` gives it away itself.
    // Before Ctrl+C is heeded again, so that it is a key once more.
    if (keyboard().held) keyboard().hold();
    else keyboard().release();
    process.off('SIGINT', ignore);
    if (process.stdout.isTTY) process.stdout.write('\x1b[?25h');
  }
}

/** For a program that needs the terminal to itself: the harness that `start` opens. */
function giveKeyboardBack(): void {
  if (fromMenu || keyboardOfStdin?.held) keyboard().release();
}

/** A row of the home menu that was chosen: what it runs, and where it was, so that "back" opens the same list again. */
interface HomeChoice {
  args: string[];
  /** The row of the first list. */
  row: string[];
  /** The second list that held it. */
  list?: string;
}

/**
 * The first list of the home menu, and the second one of a row that has one. Esc and Ctrl+C go from the second to the first; in the
 * first they leave: undefined.
 */
async function chooseRow(menu: ReturnType<typeof homeMenu>, starts: HomeInput['starts'], back?: HomeChoice): Promise<HomeChoice | undefined> {
  const askRow = async (message: string, options: HomeRow[], initialValue?: string[]): Promise<string[] | undefined> => {
    const opened = options.find(option => option.value.join(' ') === initialValue?.join(' ')) ?? options[0]!;
    const reply = await ask<string[]>(() => select<string[]>({ message, options, initialValue: opened.value }));
    return reply.key === 'answer' && Array.isArray(reply.value) ? reply.value : undefined;
  };
  let row = back?.row ?? menu.initialValue;
  let list = back?.list;
  let inList = list ? back?.args : undefined;
  for (;;) {
    if (!list) {
      const picked = await askRow(menu.message, menu.options, row);
      if (picked === undefined || picked.length === 0) return undefined;
      row = picked;
      if (picked[0] !== WHICH_TEAM && picked[0] !== UPDATE_OR_REMOVE) return { args: picked, row };
      list = picked[0];
    }
    const args = list === WHICH_TEAM
      ? await askRow('Which team? Esc goes back.', teamMenu(starts), inList)
      : await askRow('Update or remove? Esc goes back.', updateMenu(), inList);
    if (args !== undefined && args.length > 0) return { args, row, list };
    list = undefined;
    inList = undefined;
  }
}

/** What the home screen shows: what is installed, and what the doctor says about this folder. */
async function readHomeState() {
  const here = await whatIsHere();
  // A state that cannot be read is what doctor explains; the menu still opens.
  let unreadable: string | undefined;
  const report = await DoctorEngine.runDoctor(undefined, undefined, { screen: true }).catch((error: Error) => {
    unreadable = error.message;
    return undefined;
  });
  unreadable ??= report?.issues.find(issue => issue.startsWith('Corrupt lockfile'));
  // The words of doctor, with the path from this folder and only once.
  unreadable = unreadable?.replaceAll(process.cwd() + path.sep, '').replaceAll('\\', '/').replace(/([^ ]+): \1: /, '$1: ');
  return { ...here, unreadable, report };
}

/** The state and the menu of plain `agents` in a terminal, again after each command, until the user leaves (ADR 0147). */
export async function runHome(run: (args: readonly string[], cwd?: string) => Promise<number | null> = runAgain): Promise<void> {
  keyboard().hold();
  try {
    await showHome(run);
  } finally {
    keyboard().release();
  }
}

async function showHome(run: (args: readonly string[], cwd?: string) => Promise<number | null>): Promise<void> {
  const leave = (): void => outro(`To come back: ${COMMAND}`);
  let last: string | undefined;
  let before = 0;
  let trouble: string | undefined;
  /** The row whose command came back with nothing changed. */
  let back: HomeChoice | undefined;
  for (;;) {
    intro(last === undefined ? pc.cyan(`Agents Universe ${ownPackageVersion()}`) : pc.cyan('Home'));
    // Keys pressed while the state is read are dropped, so that none reaches the menu.
    const { bundles, inHome, homeBroken, project, home, starts, unreadable, report } = await whileBusy(readHomeState, undefined, leave);
    const width = screenWidth();
    const color = pc.isColorSupported;
    const overview = report?.overview;
    const claude = report?.claudeCapability;
    const files = overview?.installed ? overview.files : undefined;
    // An install for a harness that is TBA keeps working, so it is named as doctor names it.
    const others = HARNESS_LINEUP.filter(harness => harness.status === 'tba' && harness.ids.some(id => overview?.hosts.includes(id)));
    const claudeState = claude && (claude.installed ? `Claude Code ${/\d+\.\d+\.\d+/.exec(claude.version ?? '')?.[0] ?? ''} found`.replace('  ', ' ') : 'Claude Code not found on this computer');
    const input: HomeInput = {
      project, home, starts, inHome, width, color, unreadable: unreadable && say(unreadable), homeBroken,
      harness: [claudeState, ...others.map(harness => `${harness.name} (TBA) installed here`)].filter(Boolean).join(' · ') || undefined,
      health: files && { ok: report!.valid && files.ok === files.total, text: `${files.ok} of ${files.total} files ${files.compared ? 'unchanged' : 'present'}` },
      bundleCount: bundles.length,
      departmentCount: new Set(bundles.map(bundle => bundle.domain)).size,
      mcp: overview?.mcp.some(entry => entry.host === 'claude' && entry.missing > 0) === true,
      mcpHome: overview?.scope === 'global',
      repair: report !== undefined && overview !== undefined && offeredRepairs({ report }).length > 0,
      added: last === 'add' && project.length + home.length > before,
    };
    if (trouble) log.message(pc.yellow(wrapText(trouble, width, '').join('\n')));
    const keys = wrapText('Esc goes back. Ctrl+C ends a command and returns here.', width, '').map(line => pc.dim(line));
    log.message([...renderHome(input), ...keys].join('\n'));
    before = project.length + home.length;
    trouble = undefined;

    const menu = homeMenu(input);
    const chosen = await chooseRow(menu, starts, back);
    if (!chosen) return leave();
    back = undefined;
    let { args } = chosen;
    // Doctor checks the folder that it runs in.
    const elsewhere = args[0] === CHECK_HOME;
    if (elsewhere) args = ['doctor'];
    outro(`Same as${elsewhere ? ', in your home folder' : ''}: ${pc.cyan([COMMAND, ...args].join(' '))}`);
    last = args[0];
    const code = await (elsewhere ? run(args, os.homedir()) : run(args)).catch((error: Error) => {
      trouble = `This command could not be started: ${error.message}`;
      return null;
    });
    // Doctor ends with 1 for a fault that it found and showed; the state says so too.
    if (code === BACK_CODE) back = chosen;
    else if (code === null) trouble ??= 'The last command was stopped. If it was writing, run it again to finish.';
    else if (code !== 0 && last !== 'doctor') trouble = 'The last command ended with an error.';
    // The screens of the commands end with an empty line; the help does not.
    if (last === '--help') console.log('');
  }
}

/** The words a mistyped command can be corrected to: the commands for people, not the `*-check` ones. */
const userCommands = (): string[] =>
  cli.commands.filter(command => !command.name.endsWith('-check')).flatMap(command => [command.name, ...command.aliasNames]);

/** An argument of `start` before `--` that begins with "-", holds white space and names no option of it: a task. */
function taskTakenForOption(typed: readonly string[]): boolean {
  const known = new Set(cli.commands.find(command => command.name === 'start')!.options.flatMap(option => option.rawName.match(/(?<![\w-])--?[\w-]+/g) ?? []));
  const end = typed.indexOf('--');
  return typed.slice(0, end === -1 ? undefined : end).some(word => word.startsWith('-') && /\s/.test(word) && !(word.includes('=') && known.has(word.split('=')[0]!)));
}

/** The first screen, the short answers to a mistyped command or option, and no stack trace for any error. */
async function runCommandLine(): Promise<void> {
  const fail = (lines: readonly string[]): void => {
    console.error(lines.map(say).join('\n'));
    process.exitCode = 1;
  };
  try {
    // Before the parser, which would name such a task in its error, or take a letter of it for --help.
    if (process.argv[2] === 'start' && taskTakenForOption(process.argv.slice(3))) return fail([CODEX_DASH_TASK]);
    cli.parse(process.argv, { run: false });
    if (cli.matchedCommand) {
      await cli.runMatchedCommand();
      return;
    }
    if (cli.options.help || cli.options.version) return;
    const typed = process.argv.slice(2);
    const word = cli.args[0];
    const broken = typed.length === 0 && await unreadableCodex();
    if (broken) console.log(say(broken));
    else if (typed.length === 0) await (mayAsk(false) ? runHome() : showFirstScreen());
    else if (word !== undefined) fail(unknownCommandLines(String(word), userCommands()));
    else fail(usageErrorLines(`Unknown option \`${typed[0]!.split('=')[0]}\``, undefined, await startTargets()));
  } catch (err: any) {
    if (err?.name === 'CACError') fail(usageErrorLines(err.message, cli.matchedCommand?.name, await startTargets()));
    else fail([`Error: ${err?.message ?? err}`]);
  }
}

/**
 * The read-only check commands whose every misuse is answered with their own JSON usage result and exit 2. Each maps to the
 * function that builds that result from a list of problems.
 */
const JSON_USAGE_COMMANDS: ReadonlyMap<string, (problems: string[]) => unknown> = new Map<string, (problems: string[]) => unknown>([
  ['rule-check', problems => ruleCheckUsageResult(problems)],
  ['workflow-check', problems => workflowCheckUsageResult(problems)],
  ['skill-check', problems => skillCheckUsageResult(problems)],
  ['bundle-check', problems => bundleCheckUsageResult(problems)],
]);

/**
 * The JSON check commands answer misuse with a JSON usage result and exit 2, but CAC parses the options before any action
 * runs and throws on some input (a dotted option that clashes with another, e.g. `--artifact x --artifact.y z`). So for
 * these commands the parse is done first, on its own, and a throw becomes the same JSON result. `--help` and `-h` are not
 * misuse: CAC prints the usage text for them and the exit code is 0.
 *
 * The guarantee covers the documented command-first form, `agents <command> ...`: the command is the first argument after
 * node and the script, and nothing else. An option-first form (`agents --artifact /p skill-check ...`) or any other first
 * argument goes to `cli.parse()` unchanged and keeps CAC's own behaviour. A Map holds the table, so an inherited object key
 * such as `constructor` is never taken for a command.
 */
function parseCommandLine(): void {
  const first = process.argv[2];
  const usageResult = first === undefined || first.startsWith('-') ? undefined : JSON_USAGE_COMMANDS.get(first);
  if (usageResult === undefined) {
    if (startedAsProgram()) void runCommandLine();
    else cli.parse();
    return;
  }
  // Option names are validated on the raw arguments before CAC sees them: CAC handles `--help` and `--version` itself during
  // the parse, so a dotted form (`--help.topic`) would print the usage text and exit 0 before the action could refuse it.
  const dotted: string[] = [];
  for (const arg of process.argv.slice(2)) {
    if (arg === '--') break;
    const optionName = arg.split('=')[0] ?? '';
    if (optionName.startsWith('-') && optionName.includes('.')) dotted.push(`Unknown option ${optionName}: option names with a dot are not accepted.`);
  }
  if (dotted.length > 0) {
    console.log(JSON.stringify(usageResult(dotted), null, 2));
    process.exitCode = 2;
    return;
  }
  try {
    cli.parse(process.argv, { run: false });
  } catch {
    console.log(JSON.stringify(usageResult(['The options could not be parsed: an option name clashes with another option. Pass each option once.']), null, 2));
    process.exitCode = 2;
    return;
  }
  void cli.runMatchedCommand();
}

parseCommandLine();
