import type { ClaudeService } from './claude-mcp-routes.js';
import type { InstallScope, ProcessRunner, ResolvedClaudeCommand } from './types.js';

export interface ServiceState {
  service: ClaudeService;
  needed: 'role' | 'optional' | 'asked';
  connected?: 'plugin' | 'config';
}
export interface ConnectStep {
  service: ClaudeService;
  /** The arguments after `claude`. */
  argv: string[];
  /** The line a person can type. */
  command: string;
}
export interface ConnectOutcome {
  service: ClaudeService;
  ok: boolean;
  /** One line of Claude's own, at most 200 characters, without control characters. */
  message?: string;
}
export type ConnectedServices = ReadonlyMap<string, 'plugin' | 'config'>;
export type ClaudeLocation = { found: true; executable: string; prefixArgs: string[] } | { found: false; reason: string };
export interface RunConnectOptions {
  cwd: string;
  runner?: ProcessRunner;
  onStep?: (step: ConnectStep) => void;
  /** How the program is found; the default is `findClaude`. */
  find?: () => ClaudeLocation;
}

/** The services that are set up for Claude Code in this scope, by service id. */
export async function connectedServices(scope: InstallScope, cwd: string): Promise<ConnectedServices> {
  void scope; void cwd;
  return new Map();
}

/** The services that the installed roles declare and the Bundles list: needed first, then optional, each by title. undefined: nothing is installed for Claude Code in this scope. */
export async function connectable(scope: InstallScope, cwd: string): Promise<ServiceState[] | undefined> {
  void scope; void cwd;
  return undefined;
}

/** Adds services that were typed; unknown names come back in `unknown`. `connected` marks a typed service that no installed role names. */
export function pick(names: readonly string[], all: readonly ServiceState[], connected?: ConnectedServices): { chosen: ServiceState[]; unknown: string[] } {
  void all; void connected;
  return { chosen: [], unknown: [...names] };
}

/** One step a service; a service of the route `own` gives none. */
export function planConnect(services: readonly ClaudeService[], scope: InstallScope): ConnectStep[] {
  void services; void scope;
  return [];
}

/** The command of an `own` service, for the user to fill in and run. */
export function ownCommand(service: ClaudeService): string {
  void service;
  return '';
}

/** One after the other; a failure does not stop the next. */
export async function runConnect(steps: readonly ConnectStep[], options: RunConnectOptions): Promise<ConnectOutcome[]> {
  void steps; void options;
  return [];
}

export function findClaude(resolve?: () => ResolvedClaudeCommand | null): ClaudeLocation {
  void resolve;
  return { found: false, reason: '' };
}
