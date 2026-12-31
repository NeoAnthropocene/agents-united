import { inspectNativeAgent } from '../../src/core/native-guard.js';

/**
 * What a committed role holds, in one place (ADR 0112): a specialist's `tools` line, or for a lead the built-ins its deny list leaves,
 * with `Agent(<team>)` from its team guard. A lead names no server, because it sees every connected one (`seesEveryServer`).
 */
export const heldTools = (agentText: string): string[] => inspectNativeAgent(agentText).tools;

/** A lead: no `tools` line, the team guard, and no server denied. */
export const seesEveryServer = (agentText: string): boolean => inspectNativeAgent(agentText).seesAllServers;
