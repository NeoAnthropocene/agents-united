import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Plan 053, CAT-1: the schema of `external-skill-catalog`, the index of outside Agent Skills fetched
 * on demand at pinned commits. This suite is offline: it reads only repository files. The pins were
 * verified once at build time with the GitHub API and are recorded in the skill's
 * references/sources.md ("Build check, 2026-11-29"); nothing here fetches anything, and CI never
 * re-reads the upstream repositories. Each source also has a `git-commit` row in
 * `registry/tested-pins.json`.
 */

const ROOT = process.cwd();
const SKILL_DIR = path.join(ROOT, 'registry', 'skills', 'external-skill-catalog');
const ENTRIES_DIR = path.join(SKILL_DIR, 'entries');

interface SourceRow {
  repo: string;
  commit: string;
  readOn: string;
  licence: string;
  licenceFile: string | null;
  licenceClass: 'permissive' | 'share-alike' | 'file-level-copyleft' | 'strong-copyleft' | 'per-skill';
  cadence?: string;
}

interface CatalogEntry {
  kind?: string;
  helper?: string;
  id: string;
  source: string;
  path: string;
  modality: string;
  visible?: boolean;
  useWhen?: string;
  bundles?: string[];
  fetch?: string[];
  skip?: string[];
  scripts?: { readBeforeRun?: string[] };
  neighbours?: string[];
  hiddenReason?: unknown;
  licence?: unknown;
  licenceFile?: unknown;
  licenceClass?: unknown;
  licenceNote?: unknown;
}

interface TestedPinEntry {
  id: string;
  kind: string;
  name: string;
  source: string;
  pin?: { commit?: string };
  policy?: { cadence?: string; humanReview?: boolean };
  status: string;
  usedBy?: { path: string; match: string }[];
}

const sourcesFile = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'sources.json'), 'utf8')) as {
  schema: string;
  sources: Record<string, SourceRow>;
};

const entriesFiles = fs.readdirSync(ENTRIES_DIR)
  .filter(file => file.endsWith('.json'))
  .map(file => ({ file, parsed: JSON.parse(fs.readFileSync(path.join(ENTRIES_DIR, file), 'utf8')) as { schema: string; domain: string; entries: CatalogEntry[] } }));

const allEntries: CatalogEntry[] = entriesFiles.flatMap(({ parsed }) => parsed.entries);
const bundlesManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'registry', 'bundles.json'), 'utf8')) as {
  bundles: Record<string, { skills?: string[] }>;
};

/** Every string anywhere in a value, so a branch ref cannot hide in a hint, a skip list or a note. */
function stringsDeep(value: unknown, found: string[] = []): string[] {
  if (typeof value === 'string') found.push(value);
  else if (Array.isArray(value)) for (const item of value) stringsDeep(item, found);
  else if (value !== null && typeof value === 'object') for (const nested of Object.values(value)) stringsDeep(nested, found);
  return found;
}

/** True when a string names a branch ref instead of a commit: `main`, `master`, `HEAD` or a `refs/` path. */
function namesABranchRef(text: string): boolean {
  const tokens = text.split(/[^A-Za-z0-9_-]/);
  return tokens.some(token => ['main', 'master', 'HEAD', 'refs'].includes(token));
}

function isNonEmptyTrimmedString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim();
}

it('detects branch refs next to punctuation and leaves unrelated words alone', () => {
  for (const text of ['stripe/ai@main', '?ref=main', '#HEAD', '"main"', 'refs/heads/x']) {
    expect(namesABranchRef(text), text).toBe(true);
  }
  for (const text of ['domain', 'maintain']) {
    expect(namesABranchRef(text), text).toBe(false);
  }
});

describe('sources.json: the pinned sources of the catalog', () => {
  it('declares the schema id and at least the thirteen sources of CAT-1', () => {
    expect(sourcesFile.schema).toBe('external-skill-sources/1');
    expect(Object.keys(sourcesFile.sources).length).toBeGreaterThanOrEqual(13);
  });

  it('pins each source to a full commit, read on an ISO date, with its licence and its class', () => {
    for (const [id, source] of Object.entries(sourcesFile.sources)) {
      expect(source.repo, `${id}: repo is owner/name`).toMatch(/^[\w.-]+\/[\w.-]+$/);
      expect(source.commit, `${id}: commit is 40 hex`).toMatch(/^[0-9a-f]{40}$/);
      expect(source.readOn, `${id}: readOn is an ISO date`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(source.licence.length, `${id}: licence is named`).toBeGreaterThan(0);
      expect(
        source.licenceFile === null || (typeof source.licenceFile === 'string' && source.licenceFile.length > 0),
        `${id}: licenceFile is a path or null`,
      ).toBe(true);
      expect(['permissive', 'share-alike', 'file-level-copyleft', 'strong-copyleft', 'per-skill'], `${id}: licenceClass`).toContain(source.licenceClass);
    }
  });

  it('classes CC-BY-SA-4.0 as share-alike, MPL-2.0 as file-level-copyleft, and the per-skill source as per-skill', () => {
    for (const [id, source] of Object.entries(sourcesFile.sources)) {
      if (source.licence.includes('CC-BY-SA-4.0')) expect(source.licenceClass, id).toBe('share-alike');
      if (source.licence.includes('MPL-2.0')) expect(source.licenceClass, id).toBe('file-level-copyleft');
      if (/\bAGPL-3\.0/.test(source.licence)) expect(source.licenceClass, id).toBe('strong-copyleft');
      if (source.repo === 'anthropics/skills') expect(source.licenceClass, id).toBe('per-skill');
    }
  });
});

describe('entries/: one file per domain', () => {
  it('names each file after its own domain and carries the entries schema id', () => {
    expect(entriesFiles.length, 'at least the twelve domain files of CAT-1').toBeGreaterThanOrEqual(12);
    for (const { file, parsed } of entriesFiles) {
      expect(file, `${file}: file name is the domain`).toMatch(/^[a-z0-9-]+\.json$/);
      expect(file).toBe(`${parsed.domain}.json`);
      expect(parsed.schema, `${file}: schema id`).toBe('external-skill-entries/1');
    }
    expect(allEntries.length, 'at least the twenty-nine entries of CAT-1').toBeGreaterThanOrEqual(29);
  });

  it('ids every entry once, ties each to a known source, and seats it in its own domain file', () => {
    const ids = allEntries.map(entry => entry.id);
    expect(new Set(ids).size, 'duplicate entry ids across the files').toBe(ids.length);
    for (const { file, parsed } of entriesFiles) {
      for (const entry of parsed.entries) {
        expect(sourcesFile.sources[entry.source], `${entry.id}: unknown source ${entry.source}`).toBeDefined();
        expect(entry.modality, `${entry.id}: modality matches its file ${file}`).toBe(parsed.domain);
      }
    }
  });

  it('keeps every source in use by at least one entry', () => {
    const inUse = new Set(allEntries.map(entry => entry.source));
    for (const id of Object.keys(sourcesFile.sources)) {
      expect(inUse.has(id), `${id} is a source no entry uses`).toBe(true);
    }
  });

  it('validates every entry’s required fields and optional text', () => {
    for (const entry of allEntries) {
      expect(typeof entry.visible, `${entry.id}: visible is a boolean`).toBe('boolean');
      for (const field of ['id', 'path', 'useWhen'] as const) {
        expect(isNonEmptyTrimmedString(entry[field]), `${entry.id}: ${field} is non-empty and trimmed`).toBe(true);
      }
      for (const field of ['bundles', 'fetch'] as const) {
        const values = entry[field];
        if (field === 'fetch' && entry.kind === 'asset-source') {
          expect(values, `${entry.id}: an asset source fetches no Skill files`).toEqual([]);
          expect(isNonEmptyTrimmedString(entry.helper), `${entry.id}: name the in-house helper`).toBe(true);
          continue;
        }
        expect(
          Array.isArray(values) && values.length > 0 && values.every(value => typeof value === 'string' && value.trim().length > 0),
          `${entry.id}: ${field} is a non-empty array of non-empty strings`,
        ).toBe(true);
      }
      for (const field of ['hiddenReason', 'licence', 'licenceFile', 'licenceNote'] as const) {
        if (entry[field] !== undefined) {
          expect(isNonEmptyTrimmedString(entry[field]), `${entry.id}: ${field} is non-empty and trimmed`).toBe(true);
        }
      }
    }
  });
});

describe('what an entry may fetch and read', () => {
  it('keeps branch refs out of every entry string', () => {
    for (const entry of allEntries) {
      for (const text of stringsDeep(entry)) {
        expect(namesABranchRef(text), `${entry.id}: names a branch ref: ${text}`).toBe(false);
      }
    }
  });

  it('keeps Blender out of every id and path', () => {
    for (const entry of allEntries) {
      expect(entry.id.toLowerCase(), entry.id).not.toContain('blender');
      expect((entry.path ?? '').toLowerCase(), entry.id).not.toContain('blender');
    }
  });

  it('fetches every readBeforeRun item without skipping it', () => {
    for (const entry of allEntries) {
      const fetch = entry.fetch ?? [];
      for (const item of entry.scripts?.readBeforeRun ?? []) {
        const covered = fetch.includes(item) || fetch.some(folder => folder.endsWith('/') && item.startsWith(folder));
        expect(covered, `${entry.id}: readBeforeRun item ${item} is outside fetch`).toBe(true);
        const skipped = (entry.skip ?? []).some(skippedPath => {
          const prefix = skippedPath.replace(/\/+$/, '');
          return item === prefix || item.startsWith(`${prefix}/`);
        });
        expect(skipped, `${entry.id}: readBeforeRun item ${item} is in skip`).toBe(false);
      }
    }
  });
});

describe('visibility, licences and the wiring around the entries', () => {
  it('gives every hidden (paid-service) entry a reason', () => {
    for (const entry of allEntries) {
      if (entry.visible === false) {
        expect(isNonEmptyTrimmedString(entry.hiddenReason), `${entry.id}: hidden without hiddenReason`).toBe(true);
      }
    }
  });

  it('carries the entry-level licence fields of every entry from a per-skill source', () => {
    for (const entry of allEntries) {
      if (sourcesFile.sources[entry.source]?.licenceClass === 'per-skill') {
        expect(isNonEmptyTrimmedString(entry.licence), `${entry.id}: per-skill entry needs licence`).toBe(true);
        expect(isNonEmptyTrimmedString(entry.licenceFile), `${entry.id}: per-skill entry needs licenceFile`).toBe(true);
        expect(['permissive', 'share-alike', 'file-level-copyleft'], `${entry.id}: per-skill entry needs licenceClass`).toContain(entry.licenceClass);
      }
    }
  });

  it('classes entry-level CC-BY-SA-4.0 as share-alike and MPL-2.0 as file-level-copyleft', () => {
    for (const { id, licence, licenceClass } of allEntries) {
      if (typeof licence !== 'string') continue;
      if (licence.includes('CC-BY-SA-4.0')) expect(licenceClass, id).toBe('share-alike');
      if (licence.includes('MPL-2.0')) expect(licenceClass, id).toBe('file-level-copyleft');
    }
  });

  it('ships the catalog in every Bundle an entry names, and in full', () => {
    const named = new Set(allEntries.flatMap(entry => entry.bundles ?? []));
    expect(named.size).toBeGreaterThan(0);
    for (const bundle of named) {
      const definition = bundlesManifest.bundles[bundle];
      expect(definition, `${bundle} is not a Bundle in registry/bundles.json`).toBeDefined();
      expect(definition?.skills, `${bundle} does not ship external-skill-catalog`).toContain('external-skill-catalog');
    }
    expect(bundlesManifest.bundles.full?.skills).toContain('external-skill-catalog');
  });

  it('names only in-house neighbours that exist as skills', () => {
    for (const entry of allEntries) {
      for (const neighbour of entry.neighbours ?? []) {
        const skillFile = path.join(ROOT, 'registry', 'skills', neighbour, 'SKILL.md');
        expect(fs.existsSync(skillFile), `${entry.id}: neighbour ${neighbour} has no SKILL.md`).toBe(true);
      }
    }
  });

  it('holds the four D16 picks of item 1, all visible', () => {
    const visible = new Set(allEntries.filter(entry => entry.visible === true).map(entry => entry.id));
    for (const id of ['trailofbits/fp-check', 'trailofbits/agentic-actions-auditor', 'stripe/stripe-best-practices', 'grafana/promql']) {
      expect(visible.has(id), `${id} is not a visible entry`).toBe(true);
    }
  });

  it('records every source id and its full commit in references/sources.md', () => {
    const text = fs.readFileSync(path.join(SKILL_DIR, 'references', 'sources.md'), 'utf8');
    for (const [id, source] of Object.entries(sourcesFile.sources)) {
      expect(text.includes(id), `references/sources.md does not name ${id}`).toBe(true);
      expect(text.includes(source.commit), `references/sources.md does not name the commit of ${id}`).toBe(true);
    }
  });
});

describe('the tested-pins rows of the sources', () => {
  const SOURCES_PATH = 'registry/skills/external-skill-catalog/sources.json';
  const SOURCES_TEXT = fs.readFileSync(path.join(ROOT, SOURCES_PATH), 'utf8');
  const testedPins = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'registry', 'tested-pins.json'), 'utf8'),
  ) as { entries: TestedPinEntry[] };

  it('gives every catalog source a matching git-commit row in registry/tested-pins.json', () => {
    for (const [id, source] of Object.entries(sourcesFile.sources)) {
      const matches = testedPins.entries.filter(entry => entry.id === id);
      expect(matches, `${id}: expected exactly one tested-pins entry`).toHaveLength(1);
      const [entry] = matches;
      expect(entry.kind, `${id}: kind`).toBe('git-commit');
      expect(entry.name, `${id}: name`).toBe(source.repo);
      expect(entry.source, `${id}: source URL`).toBe(`https://github.com/${source.repo}`);
      expect(entry.pin?.commit, `${id}: pin.commit`).toBe(source.commit);
      expect(['current', 'candidate'], `${id}: status`).toContain(entry.status);
      const hasSourcesUse = (entry.usedBy ?? []).some(
        use => use.path === SOURCES_PATH && use.match.includes(source.commit) && SOURCES_TEXT.includes(use.match),
      );
      expect(hasSourcesUse, `${id}: usedBy row for ${SOURCES_PATH} whose match contains ${source.commit} and is in the file`).toBe(true);
      expect(entry.policy?.cadence, `${id}: git-commit pins are reviewed monthly (ADR 0085)`).toBe('monthly');
      expect(entry.policy?.humanReview, `${id}: a Skill-repository bump waits for a person (ADR 0085)`).toBe(true);
    }
  });

  it('ties every tested-pins row referencing sources.json back to an active catalog source', () => {
    const sourcePins = testedPins.entries.filter(entry =>
      (entry.usedBy ?? []).some(use => use.path === SOURCES_PATH),
    );
    for (const entry of sourcePins) {
      expect(entry.kind, `${entry.id}: kind`).toBe('git-commit');
      const source = sourcesFile.sources[entry.id];
      expect(source, `${entry.id}: not found in ${SOURCES_PATH}`).toBeDefined();
      expect(entry.pin?.commit, `${entry.id}: pin.commit matches ${SOURCES_PATH}`).toBe(source.commit);
    }
    expect(sourcePins.length).toBe(Object.keys(sourcesFile.sources).length);
  });
});

describe('licence gate and asset sources (3D-1 cross-host review)', () => {
  const CLASSES = ['permissive', 'share-alike', 'file-level-copyleft', 'strong-copyleft'];
  const KINDS = ['asset-source'];

  it('asks the separate yes/no question for strong copyleft too, so a new class cannot fail open', () => {
    const runbook = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
    expect(runbook).toMatch(/yes\/no question only when the resolved class is `share-alike`, `file-level-copyleft` or `strong-copyleft`/);
  });

  it('validates every entry-level licenceClass and the resolved class of every Skill entry', () => {
    for (const entry of allEntries) {
      if (entry.licenceClass !== undefined) expect(CLASSES, `${entry.id}: licenceClass`).toContain(entry.licenceClass);
      const source = sourcesFile.sources[entry.source];
      if (entry.licence !== undefined && source.licenceClass === 'strong-copyleft') {
        expect(entry.licenceClass, `${entry.id}: overrides a strong-copyleft source's licence without its class`).toBeDefined();
      }
    }
  });

  it('allows only known kinds, and a helper only on an asset source, naming an in-house file', () => {
    for (const entry of allEntries) {
      if (entry.kind !== undefined) expect(KINDS, `${entry.id}: kind`).toContain(entry.kind);
      if (entry.helper === undefined) {
        expect(entry.kind, `${entry.id}: an asset source names its helper`).not.toBe('asset-source');
        continue;
      }
      expect(entry.kind, `${entry.id}: helper only on an asset source`).toBe('asset-source');
      expect(entry.helper, entry.id).toMatch(/^[a-z0-9-]+\/scripts\/[A-Za-z0-9._-]+$/);
      expect(fs.statSync(path.resolve('registry/skills', entry.helper)).isFile(), `${entry.id}: helper ${entry.helper} exists`).toBe(true);
    }
  });

  it('never lists the same path in both fetch and skip', () => {
    for (const entry of allEntries) {
      const skip = new Set(entry.skip ?? []);
      for (const item of entry.fetch ?? []) expect(skip.has(item), `${entry.id}: ${item} in fetch and skip`).toBe(false);
    }
  });
});
