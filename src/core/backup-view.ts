/** The block that `add`, `init`, `update` and `remove` end with when a command saved edited files. Paths are never broken or boxed. */
import path from 'node:path';
import type { SavedFile } from './backup.js';

export function savedFilesLines(saved: readonly SavedFile[], dryRun: boolean, cwd: string): string[] {
  if (saved.length === 0) return [];
  // A path below another root than the folder the command runs in (a home install) is written in full.
  const shown = (root: string, rel: string): string => (path.resolve(root) === path.resolve(cwd) ? rel : path.join(root, ...rel.split('/')));
  return [
    dryRun
      ? 'You edited these files. The command would save each one before it replaces or deletes it (dry run, nothing was written):'
      : 'You edited these files. Each one was saved before it was replaced or deleted:',
    ...saved.flatMap(entry => [`  ${shown(entry.root, entry.file)}`, `    saved as ${shown(entry.root, entry.copy)}`]),
    'A change that should last belongs in a file under a name of your own.',
  ];
}
