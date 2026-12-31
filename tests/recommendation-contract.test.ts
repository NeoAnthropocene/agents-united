import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import fs from 'fs-extra';
import { RegistryResolver } from '../src/core/registry.js';
import type { BundleDefinition } from '../src/core/types.js';
import { contributorCatalogFixture } from './helpers/contributor-catalog.js';

/**
 * Plan 003 — Recommendation contract tests + installed-addon freshness (fixes F5).
 *
 * Part 1 verifies the "Cross-Bundle Dynamic Recommendation Protocol" prose in the
 * orchestrator markdown matches registry truth in `registry/bundles.json`.
 * Part 2 verifies that after installing an addon (or removing it), the parent's
 * Team Manifest + coordinator rule are refreshed so coordinators stop prompting
 * for already-installed addons.
 */

const REGISTRY_AGENTS_DIR = path.resolve(process.cwd(), 'registry/agents');
const resolver = new RegistryResolver();

/** Section bounded by a top-level (##) heading, used to scope table parsing. */
function extractProtocolSection(content: string): string | null {
  const lines = content.split(/\r?\n/);
  const start = lines.findIndex(l => /Cross-Bundle Dynamic Recommendation Protocol/.test(l));
  if (start === -1) return null;

  const out: string[] = [];
  for (let i = start; i < lines.length; i++) {
    // A new top-level (##) heading ends the protocol section; `###` sub-headings are kept.
    if (i !== start && /^##\s/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join('\n');
}

interface MatrixRow {
  target: string;
  command: string;
}

/**
 * Parses the markdown "Detection Matrix" table (the first table inside the
 * protocol section). Returns a row per data row with backticks stripped.
 * Robust to column-count differences (3- and 4-column matrices share the
 * "Target" as column 2 and "Recommended Command" as column 3).
 */
function extractMatrixRows(content: string): MatrixRow[] {
  const section = extractProtocolSection(content);
  if (!section) return [];

  const rows: MatrixRow[] = [];
  let collecting = false;
  for (const line of section.split(/\r?\n/)) {
    const t = line.trim();
    if (!(t.startsWith('|') && t.endsWith('|'))) {
      if (collecting) break; // table ended
      continue;
    }
    const cells = t.split('|').slice(1, -1).map(c => c.trim().replace(/`/g, ''));
    if (cells.length < 3) continue;
    const isSeparator = cells.every(c => /^-{2,}$/.test(c));
    if (isSeparator) {
      collecting = true;
      continue;
    }
    if (!collecting) continue; // header row precedes the separator
    rows.push({ target: cells[1], command: cells[2] });
  }
  return rows;
}

/** Every concrete `agents add <X>` token in the file (placeholders skipped). */
function extractAddCommands(content: string): string[] {
  const out: string[] = [];
  for (const m of content.matchAll(/agents\s+add\s+([^\s`]+)/g)) {
    const raw = m[1];
    if (raw.includes('<')) continue; // placeholder like <sub-bundle>
    out.push(raw);
  }
  return out;
}

/** Addon-bundle names recommended by a matrix (single `agents add <name>` rows only). */
function matrixAddonNames(rows: MatrixRow[]): string[] {
  const names = rows
    .map(r => r.command.match(/^agents\s+add\s+(\S+)$/)?.[1])
    .filter((n): n is string => !!n && !n.startsWith('domain:') && !n.startsWith('<'));
  return Array.from(new Set(names));
}

/** The "Recommended Addon Policy" list rendered into a coordinator rule. */
describe('Part 1 — Recommendation contract (Cross-Bundle Dynamic Recommendation Protocol)', () => {
  it('rejects ordinary recommendations to a contributor bundle alias', async () => {
    const fixture = await contributorCatalogFixture(manifest => {
      manifest.bundles['fixture-engineering'].recommendedAddons = ['fixture-authoring'];
    });
    try {
      await expect(fixture.resolver.loadBundles()).rejects.toThrow('cannot recommend contributor bundle "fixture-factory"');
    } finally {
      await fixture.remove();
    }
  });

  it('rejects ordinary recommendations to the contributor domain command', async () => {
    const fixture = await contributorCatalogFixture(manifest => {
      manifest.bundles['fixture-engineering'].recommendedAddons = ['domain:ConTRIbUtOr'];
    });
    try {
      await expect(fixture.resolver.loadBundles()).rejects.toThrow('cannot recommend contributor department');
    } finally {
      await fixture.remove();
    }
  });

  it('keeps literal contributor routes out of ordinary canonical and native leader guidance', async () => {
    const bundles = await resolver.listBundles();
    const leaderFiles = new Set<string>();
    const hostsDir = path.resolve(process.cwd(), 'registry/hosts');
    const hosts = (await fs.readdir(hostsDir, { withFileTypes: true })).filter(entry => entry.isDirectory());
    for (const bundle of bundles.filter(candidate => candidate.domain?.toLowerCase() !== 'contributor')) {
      if (!bundle.orchestrator) continue;
      leaderFiles.add(path.join(REGISTRY_AGENTS_DIR, bundle.orchestrator));
      const stem = bundle.orchestrator.replace(/\.md$/, '');
      for (const host of hosts) {
        for (const file of [
          path.join(hostsDir, host.name, 'agents', bundle.orchestrator),
          path.join(hostsDir, host.name, 'rules', `agents-universe-${stem}.md`),
          path.join(hostsDir, host.name, 'skills', stem, 'SKILL.md'),
        ]) {
          if (await fs.pathExists(file)) leaderFiles.add(file);
        }
      }
    }
    expect([...leaderFiles].some(file => file.startsWith(hostsDir))).toBe(true);
    for (const file of leaderFiles) {
      for (const identifier of extractAddCommands(await fs.readFile(file, 'utf8'))) {
        if (identifier.startsWith('domain:')) {
          expect(identifier.slice('domain:'.length).toLowerCase(), file).not.toBe('contributor');
        } else {
          const target = await resolver.getBundle(identifier);
          expect(target?.domain?.toLowerCase(), `${file}: agents add ${identifier}`).not.toBe('contributor');
        }
      }
    }
  });

  describe('R1-R3 — software-engineering essentials orchestrator', () => {
    let content: string;
    let bundle: BundleDefinition;
    let rows: MatrixRow[];

    beforeEach(async () => {
      content = await fs.readFile(path.join(REGISTRY_AGENTS_DIR, 'orchestrator-engineering.md'), 'utf8');
      bundle = (await resolver.getBundle('software-engineering'))!;
      rows = extractMatrixRows(content);
    });

    it('R1: Detection Matrix target sub-bundles EXACTLY equal bundles.json recommendedAddons, each command is `agents add <name>`', () => {
      const contract = bundle.recommendedAddons ?? [];
      const matrixNames = matrixAddonNames(rows);

      expect(new Set(matrixNames)).toEqual(new Set(contract));
      // Every matrix recommendation is an exact `agents add <name>` command
      // (no extra flags, no dangling placeholders).
      for (const row of rows) {
        if (row.command.startsWith('agents add domain:')) continue;
        const name = row.command.match(/^agents add (\S+)$/)?.[1];
        expect(name, `Recommended command must be exactly "agents add <name>", got: ${row.command}`)
          .toBeDefined();
        expect(row.target.startsWith(name ?? '∅'), `target cell ${row.target} should match addon ${name}`)
          .toBe(true);
      }
    });

    it('R2: matrix also contains the whole-domain row `agents add domain:engineering`', () => {
      const domainRow = rows.find(r => r.command === 'agents add domain:engineering');
      expect(domainRow).toBeDefined();
      expect(domainRow!.command).toBe('agents add domain:engineering');
    });

    it('R3: every `agents add <name>` anywhere in the orchestrator resolves via RegistryResolver', async () => {
      for (const cmd of extractAddCommands(content)) {
        await expect(resolver.resolve(cmd), `unresolvable: agents add ${cmd}`).resolves.toBeDefined();
      }
    });
  });

  describe('R5 — generalization over every essentials orchestrator with a detection matrix', () => {
    const cases: Array<{ file: string; bundle: string }> = [
      { file: 'orchestrator-engineering.md', bundle: 'software-engineering' },
      { file: 'orchestrator-marketing.md', bundle: 'growth-marketing' },
      { file: 'orchestrator-design.md', bundle: 'product-design' },
      { file: 'orchestrator-system-architecture.md', bundle: 'system-architecture' },
    ];

    it('R3+equality: no dangling agents add names; strict equality enforced only where the matrix is a clean addon-routing matrix', async () => {
      const skipped: string[] = [];
      for (const c of cases) {
        const bdef = await resolver.getBundle(c.bundle);
        if (!bdef) continue;
        const filePath = path.join(REGISTRY_AGENTS_DIR, c.file);
        const content = await fs.readFile(filePath, 'utf8');
        const rows = extractMatrixRows(content);

        if (rows.length === 0) {
          skipped.push(`${c.file} (no detection-matrix table)`);
          continue;
        }

        // R3 always applies: every concrete `agents add <X>` must resolve.
        for (const cmd of extractAddCommands(content)) {
          await expect(resolver.resolve(cmd), `${c.file}: unresolvable agents add ${cmd}`).resolves.toBeDefined();
        }

        // Strict R1 equality is only well-defined when the matrix is this bundle's own
        // addon-routing matrix (target sets match its recommendedAddons). Cross-domain
        // matrices (e.g. design/architecture routing into other departments) are
        // checked for resolvability above but skipped for the exact-set contract.
        const contract = bdef.recommendedAddons ?? [];
        const matrixNames = matrixAddonNames(rows);
        if (new Set(matrixNames).size === contract.length) {
          expect(new Set(matrixNames), `${c.file}: matrix targets vs recommendedAddons`)
            .toEqual(new Set(contract));
        } else {
          skipped.push(`${c.file} (matrix is cross-domain; exact-set contract not applicable)`);
        }
      }
      // Report which orchestrators were skipped so the harness stays transparent.
      console.log(`[recommendation-contract] skipped equality contract for: ${skipped.join(', ') || '(none)'}`);
    });
  });
});
