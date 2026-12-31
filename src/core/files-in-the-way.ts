/**
 * What stands where an install wants to write, and stops it before the first write: a file of the user's, one of ours that they edited,
 * a folder in the place of a file, or a file in the place of a folder.
 */
import path from 'node:path';
import fs from 'fs-extra';
import { SAVED_FIRST } from './backup.js';

export interface InTheWay {
  /** From the workspace (or home) folder, with forward slashes. */
  path: string;
  kind: 'foreign' | 'edited' | 'folder' | 'file';
}

const SHOWN = 5;

function listed(files: readonly InTheWay[], prefix: string): string[] {
  const several = files.length > 1;
  const lines = files.slice(0, SHOWN).map(file => `  ${prefix}${file.path}${several && file.kind === 'folder' ? ' (a folder)' : ''}`);
  return files.length > SHOWN ? [...lines, `  and ${files.length - SHOWN} more`] : lines;
}

/** The whole answer to the user, without the word "Error". */
function explain(files: readonly InTheWay[], prefix: string): string[] {
  const edited = files.filter(file => file.kind === 'edited');
  const others = files.filter(file => file.kind !== 'edited');
  const lines: string[] = [];
  if (others.length > 0) {
    const what = others.length > 1 ? `${others.length} files are in the way and are` : `This ${others[0].kind === 'folder' ? 'folder' : 'file'} is in the way and is`;
    lines.push(`${what} not managed by agents-universe:`, ...listed(others, prefix));
  }
  if (edited.length > 0) lines.push(edited.length > 1 ? `${edited.length} files have user modifications:` : 'This file has user modifications:', ...listed(edited, prefix));
  const them = files.length > 1 ? 'them' : 'it';
  // A folder is never replaced by a file, nor the other way round.
  const replaceable = files.every(file => file.kind === 'foreign' || file.kind === 'edited');
  lines.push(replaceable ? `Move or rename ${them}, or run the command again with --force. ${SAVED_FIRST}` : `Move or rename ${them}, then run the command again.`);
  return lines;
}

export class InTheWayError extends Error {
  public readonly lines: string[];
  private readonly prefix: string;

  /** `prefix` stands before every shown path: `~/` for the home folder. */
  constructor(public readonly files: readonly InTheWay[], prefix = '') {
    const lines = explain(files, prefix);
    super(['Nothing was changed.', ...lines].join('\n'));
    this.name = 'InTheWayError';
    this.lines = lines;
    this.prefix = prefix;
  }

  /** One answer for several installs, each file named once. */
  static join(errors: readonly InTheWayError[]): InTheWayError {
    const files = errors.flatMap(({ files: found, prefix }) => found.map(file => ({ ...file, path: `${prefix}${file.path}` })));
    return new InTheWayError([...new Map(files.map(file => [file.path, file])).values()]);
  }
}

/** The files found so far; the same place is named once. */
export class InTheWayList {
  private readonly found = new Map<string, InTheWay>();

  constructor(private readonly root: string) {}

  public get files(): InTheWay[] {
    return [...this.found.values()];
  }

  public add(file: string, kind: InTheWay['kind']): void {
    const rel = path.relative(this.root, file).split(path.sep).join('/');
    if (!this.found.has(rel)) this.found.set(rel, { path: rel, kind });
  }

  /** Can a file (or a folder) be written at `file` at all? A link is no obstacle here: ours is unlinked, any other has its own check. */
  public async fits(file: string, what: 'file' | 'folder' = 'file'): Promise<boolean> {
    let current = this.root;
    const parts = path.relative(this.root, file).split(path.sep);
    for (const [index, part] of parts.entries()) {
      current = path.join(current, part);
      const stat = await fs.lstat(current).catch(() => null);
      if (!stat || stat.isSymbolicLink()) return true;
      const last = what === 'file' && index === parts.length - 1;
      if (last ? !stat.isDirectory() : stat.isDirectory()) continue;
      this.add(current, last ? 'folder' : 'file');
      return false;
    }
    return true;
  }
}
