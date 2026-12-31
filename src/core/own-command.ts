/** How this person types the program: the commands on a screen have to work when they are copied. */

/** The commands that a screen tells a person to type. */
const VERBS = 'add|remove|update|doctor|start|connect|init|list|find|--help|[a-z]+-check';
const NAMED = new RegExp(`(?<![\\w./-])agents (?=(?:${VERBS})(?![\\w-]))`, 'g');

/**
 * `npx agents-universe` where npm ran it through npx, else the installed `agents`. Seen with npm 11 in PowerShell, cmd and Git Bash: a
 * package that npx fetched runs from an `_npx` folder, and for one of a project npx sets the two variables below.
 */
export function typedCommand(env: NodeJS.ProcessEnv = process.env, program: string = process.argv[1] ?? ''): string {
  const viaNpx = /[\\/]_npx[\\/]/.test(program)
    // The script name keeps out a program that npx runs and that then calls the installed `agents`.
    || (env.npm_lifecycle_event === 'npx' && /^"?agents(?:-universe|-united)?(?![\w-])/.test(env.npm_lifecycle_script ?? ''));
  return viaNpx ? 'npx agents-universe' : 'agents';
}

/** The commands inside a text, as this person types them. Text that was converted once stays as it is. */
export function asTyped(text: string, command = 'agents'): string {
  return command === 'agents' ? text : text.replace(NAMED, `${command} `);
}
