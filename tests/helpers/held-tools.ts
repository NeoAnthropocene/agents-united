import { inspectNativeAgent } from '../../src/core/native-guard.js';

/**
 * What a committed role holds, in one place (ADR 0112): the built-ins the deny list leaves,
 * for a lead with `Agent(<team>)` from its team guard. No role names a server, because each sees every connected one (`seesEveryServer`).
 */
export const heldTools = (agentText: string): string[] => inspectNativeAgent(agentText).tools;

/** A role file without its `disallowedTools` line, which names the built-ins the role does not hold: for a claim that the text names none. */
export const withoutDenyList = (agentText: string): string => agentText.replace(/^disallowedTools: .*\r?\n/m, '');

/** The role file with one built-in more: its name taken off the deny list (ADR 0155). */
export const widened = (agentText: string, tool: string): string => agentText.replace(new RegExp(`^(disallowedTools:.*?[ ])${tool}(, |(?=\\r?$))`, 'm'), '$1');

/** No `tools` line and no server denied (ADR 0112, ADR 0155). */
export const seesEveryServer = (agentText: string): boolean => inspectNativeAgent(agentText).seesAllServers;
