import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** The shells of this computer that Codex could start a hook command line in. */
export interface Shell { program: string; args: (line: string) => string[]; verbatim?: boolean }

const windows = process.platform === 'win32';
const onPath = (program: string): string | undefined => (process.env.PATH ?? '').split(path.delimiter)
  .map(folder => path.join(folder, program)).find(file => fs.existsSync(file));
const ps = (program: string): Shell => ({ program, args: line => ['-NoProfile', '-Command', line] });
const sh = (program: string): Shell => ({ program, args: line => ['-lc', line] });
const cmd = (...flags: string[]): Shell => ({ program: process.env.COMSPEC!, args: line => [...flags, '/C', `"${line}"`], verbatim: true });
const gitBash = 'C:/Program Files/Git/bin/bash.exe';

/** Undefined where this computer does not have that shell. */
export const shells: Array<[string, Shell | undefined]> = windows
  ? [
      ['cmd', cmd()],
      ['cmd with delayed expansion', cmd('/V:ON')],
      ['pwsh', onPath('pwsh.exe') ? ps('pwsh') : undefined],
      ['Windows PowerShell', onPath('powershell.exe') ? ps('powershell') : undefined],
      ['Git Bash', fs.existsSync(gitBash) ? sh(gitBash) : undefined],
    ]
  : [
      ['sh', sh('/bin/sh')],
      ...['bash', 'zsh', 'dash'].map((name): [string, Shell | undefined] => [name, onPath(name) ? sh(name) : undefined]),
    ];

export const runLine = (shell: Shell, line: string, cwd: string, stdin: string): Promise<{ status: number | null; stdout: string; stderr: string }> =>
  new Promise((resolve, reject) => {
    const child = spawn(shell.program, shell.args(line), { cwd, windowsVerbatimArguments: shell.verbatim });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', piece => { stdout += piece; });
    child.stderr.on('data', piece => { stderr += piece; });
    child.on('error', reject);
    child.on('close', status => resolve({ status, stdout, stderr }));
    child.stdin.end(stdin);
  });
