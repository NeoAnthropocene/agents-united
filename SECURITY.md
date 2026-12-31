# Security policy

## Report a vulnerability

Use GitHub's private vulnerability reporting: [Report a vulnerability](https://github.com/NeoAnthropocene/agents-universe/security/advisories/new). It is also the "Report a vulnerability" button under the Security tab of the repository.

Please do not open a public issue for it, and do not describe it in a public pull request.

What helps in a report:

- the version of Agents Universe;
- the host (the assistant) and the operating system;
- the steps that show the problem;
- what an attacker gains.

No answer time is promised.

## Which versions get fixes

Only the newest release on npm gets fixes.

## In scope

What this repository ships:

- the installer and the command line;
- the hooks and the guards;
- the scripts;
- the texts that an assistant reads, such as agents, skills, workflows and rules.

## Not in scope

- The hosts themselves. Report a problem in a host to its vendor.
- Third-party packages, servers and tools that this repository only names. Report it to their maintainers.
- The guards are no sandbox. A limit that the documentation already names is not a new report by itself.
