import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The version of the first candidate file that is this package's own package.json, else 'unknown'. It never throws. */
export function readPackageVersion(candidates: readonly string[]): string {
  for (const candidate of candidates) {
    try {
      const manifest = JSON.parse(fs.readFileSync(candidate, 'utf8')) as { name?: unknown; version?: unknown } | null;
      if (manifest?.name === 'agents-universe' && typeof manifest.version === 'string' && manifest.version !== '') return manifest.version;
    } catch {
      // Missing or unreadable: try the next candidate.
    }
  }
  return 'unknown';
}

/**
 * Read at run time on purpose: the release builds before semantic-release writes the version into package.json, so a
 * number embedded at build time would be the placeholder `0.0.0-from-source` that the repository holds (ADR 0151). The
 * paths start at this file, never at the working directory:
 * one level up from the bundled dist/cli.js, two up from src/core/.
 */
export function ownPackageVersion(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return readPackageVersion([path.resolve(here, '../package.json'), path.resolve(here, '../../package.json')]);
}
