import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Plan 053, SND-2: the sound entries of `external-skill-catalog` (`owoevan/music-production` and
 * `owoevan/sound-effects`). Offline: it reads only repository files. The upstream facts were read
 * by the team lead on 2026-11-29 and again for the 2026-12-18 update (music-skill v0.16.1, sfx-skill v0.5.1)
 * and are recorded in references/sources.md; nothing here fetches anything.
 */

const ROOT = process.cwd();
const SKILL_DIR = path.join(ROOT, 'registry', 'skills', 'external-skill-catalog');

interface SoundEntry {
  id: string;
  source: string;
  path: string;
  modality: string;
  option: string;
  visible: boolean;
  useWhen: string;
  notFor?: string;
  licence?: string;
  licenceFile?: string;
  licenceClass?: string;
  licenceNote?: string;
  bundles: string[];
  neighbours?: string[];
  fetch: string[];
  skip?: string[];
  needs?: string[];
  scripts?: { readBeforeRun?: string[] };
}

interface SourceRow {
  repo: string;
  commit: string;
  readOn: string;
  licence: string;
  licenceFile: string | null;
  licenceClass: string;
  cadence: string;
}

interface TestedPinRow {
  id: string;
  kind: string;
  name: string;
  source: string;
  status: string;
  pin: { commit?: string; publishedAt?: string };
  licence: { spdx: string; note?: string };
  policy: { cadence?: string; humanReview?: boolean };
  nextReview: string;
  usedBy: { path: string; match: string }[];
}

const SOUND_FILE = path.join(SKILL_DIR, 'entries', 'sound.json');
const soundFile = fs.existsSync(SOUND_FILE)
  ? (JSON.parse(fs.readFileSync(SOUND_FILE, 'utf8')) as { schema: string; domain: string; entries: SoundEntry[] })
  : undefined;
const entries = soundFile?.entries ?? [];
const byId = new Map(entries.map(entry => [entry.id, entry]));

const SOURCES_PATH = 'registry/skills/external-skill-catalog/sources.json';
const sourcesText = fs.readFileSync(path.join(ROOT, SOURCES_PATH), 'utf8');
const sources = JSON.parse(sourcesText) as { sources: Record<string, SourceRow> };

const testedPins = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'registry', 'tested-pins.json'), 'utf8'),
) as { entries: TestedPinRow[] };

const EXPECTED_SOURCES: Record<string, { repo: string; commit: string; tag: string; publishedAt: string; licence: string }> = {
  'music-skill': {
    repo: 'owoevan-dev/music-skill',
    commit: 'f0119d180b793308b0fe7889d11791c54cd4b243',
    tag: 'v0.16.1',
    publishedAt: '2026-12-16',
    licence: 'MIT AND GPL-3.0-or-later AND Apache-2.0',
  },
  'sfx-skill': {
    repo: 'owoevan-dev/sfx-skill',
    commit: 'a602f227119e70c8cd118ab727a9a0238b8547fe',
    tag: 'v0.5.1',
    publishedAt: '2026-12-18',
    licence: 'MIT AND Unicode-3.0',
  },
};

function resolveLicence(entry: SoundEntry): { licence: string; licenceFile: string | null; licenceClass: string } {
  const source = sources.sources[entry.source];
  return {
    licence: entry.licence ?? source.licence,
    licenceFile: entry.licenceFile ?? source.licenceFile,
    licenceClass: entry.licenceClass ?? source.licenceClass,
  };
}

describe('entries/sound.json', () => {
  it('exists, names domain sound, carries the entries schema id, and holds both option C entries', () => {
    expect(soundFile, 'entries/sound.json is missing').toBeDefined();
    expect(soundFile?.schema).toBe('external-skill-entries/1');
    expect(soundFile?.domain).toBe('sound');
    expect(entries.map(entry => entry.id)).toEqual(['owoevan/music-production', 'owoevan/sound-effects']);

    for (const entry of entries) {
      expect(entry.visible, entry.id).toBe(true);
      expect(entry.option, entry.id).toBe('C');
      expect(entry.modality, entry.id).toBe('sound');
      expect(entry.bundles, entry.id).toEqual(['digital-agency']);
      expect(entry.skip, `${entry.id}: skips agents/`).toContain('agents/');
    }
  });

  it('resolves music-production to file-level-copyleft naming the three GPL files, and sound-effects to permissive', () => {
    const music = byId.get('owoevan/music-production');
    expect(music, 'owoevan/music-production is missing').toBeDefined();
    if (music) {
      const resolved = resolveLicence(music);
      expect(resolved.licenceClass).toBe('file-level-copyleft');
      expect(resolved.licence).toBe('MIT AND GPL-3.0-or-later AND Apache-2.0');
      expect(resolved.licenceFile).toBe('LICENSE');
      expect(music.licenceNote).toContain('scripts/surge_host.py');
      expect(music.licenceNote).toContain('scripts/surgefx_host.py');
      expect(music.licenceNote).toContain('scripts/vst3_host.py');
      expect(music.licenceNote).toContain('GPL-3.0-or-later');
      expect(music.licenceNote).toContain('assets/sadie2-d1/');
    }

    const sfx = byId.get('owoevan/sound-effects');
    expect(sfx, 'owoevan/sound-effects is missing').toBeDefined();
    if (sfx) {
      const resolved = resolveLicence(sfx);
      expect(resolved.licenceClass).toBe('permissive');
      expect(resolved.licence).toBe('MIT AND Unicode-3.0');
      expect(resolved.licenceFile).toBe('LICENSE');
      expect(sfx.licenceNote).toContain('LICENSES/music-production-MIT.txt');
      expect(sfx.licenceNote).toContain('LICENSES/Unicode-3.0.txt');
    }
  });

  it('keeps every readBeforeRun path under scripts/ and inside a fetched folder, and checks neighbours', () => {
    for (const entry of entries) {
      const scripts = entry.scripts?.readBeforeRun ?? [];
      expect(scripts.length, `${entry.id}: readBeforeRun is non-empty`).toBeGreaterThan(0);
      for (const item of scripts) {
        expect(item.startsWith('scripts/'), `${entry.id}: ${item} starts with scripts/`).toBe(true);
        const covered = entry.fetch.includes(item) || entry.fetch.some(folder => folder.endsWith('/') && item.startsWith(folder));
        expect(covered, `${entry.id}: ${item} is outside fetch`).toBe(true);
        const skipped = (entry.skip ?? []).some(skippedPath => {
          const prefix = skippedPath.replace(/\/+$/, '');
          return item === prefix || item.startsWith(`${prefix}/`);
        });
        expect(skipped, `${entry.id}: ${item} is in skip`).toBe(false);
      }

      for (const neighbour of entry.neighbours ?? []) {
        expect(
          fs.existsSync(path.join(ROOT, 'registry', 'skills', neighbour, 'SKILL.md')),
          `${entry.id}: neighbour ${neighbour} has no SKILL.md`,
        ).toBe(true);
      }
    }
  });
});

describe('the two new sound sources and pins', () => {
  it('pins each source in sources.json and in registry/tested-pins.json with matching commits and usedBy', () => {
    for (const [id, expected] of Object.entries(EXPECTED_SOURCES)) {
      const source = sources.sources[id];
      expect(source, `${id}: not in sources.json`).toBeDefined();
      expect(source.repo, `${id}: repo`).toBe(expected.repo);
      expect(source.commit, `${id}: full 40-hex commit`).toBe(expected.commit);
      expect(source.commit).toMatch(/^[0-9a-f]{40}$/);
      expect(source.readOn).toBe('2026-12-18');
      expect(source.licence).toBe('MIT');
      expect(source.licenceFile).toBe('LICENSE');
      expect(source.licenceClass).toBe('permissive');
      expect(source.cadence).toBe('monthly');

      const pin = testedPins.entries.find(entry => entry.id === id);
      expect(pin, `${id}: no tested-pins row`).toBeDefined();
      expect(pin?.kind).toBe('git-commit');
      expect(pin?.name).toBe(expected.repo);
      expect(pin?.source).toBe(`https://github.com/${expected.repo}`);
      expect(pin?.status).toBe('current');
      expect(pin?.pin.commit).toBe(expected.commit);
      expect(pin?.pin.publishedAt).toBe(expected.publishedAt);
      expect(pin?.licence.spdx).toBe(expected.licence);
      expect(pin?.policy).toEqual({ cadence: 'monthly', humanReview: true });
      expect(pin?.nextReview).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const matchingUse = pin?.usedBy.find(use => use.path === SOURCES_PATH);
      expect(matchingUse, `${id}: usedBy row for ${SOURCES_PATH}`).toBeDefined();
      expect(matchingUse?.match).toBe(expected.commit);
      expect(sourcesText.includes(matchingUse?.match ?? ''), `${id}: usedBy match appears in ${SOURCES_PATH}`).toBe(true);
    }
  });

  it('records both commits and tags, the three GPL file names in references/sources.md, and both entry ids in references/picking.md', () => {
    const sourcesDoc = fs.readFileSync(path.join(SKILL_DIR, 'references', 'sources.md'), 'utf8');
    for (const [id, expected] of Object.entries(EXPECTED_SOURCES)) {
      expect(sourcesDoc.includes(`\`${id}\``), `${id} is missing from references/sources.md`).toBe(true);
      expect(sourcesDoc.includes(expected.commit), `${id} commit is missing from references/sources.md`).toBe(true);
      expect(sourcesDoc.includes(`Tag \`${expected.tag}\``), `${id} tag is missing from references/sources.md`).toBe(true);
    }
    expect(sourcesDoc).toContain('scripts/surge_host.py');
    expect(sourcesDoc).toContain('scripts/surgefx_host.py');
    expect(sourcesDoc).toContain('scripts/vst3_host.py');

    const pickingDoc = fs.readFileSync(path.join(SKILL_DIR, 'references', 'picking.md'), 'utf8');
    expect(pickingDoc).toContain('entries/sound.json');
    expect(pickingDoc).toContain('owoevan/music-production');
    expect(pickingDoc).toContain('owoevan/sound-effects');
  });
});

describe('research caution carried with the licence line', () => {
  it('says on both entries how young the repository is, and which release is pinned', () => {
    const file = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'registry/skills/external-skill-catalog/entries/sound.json'), 'utf8'));
    const byId = Object.fromEntries(file.entries.map((e: { id: string; licenceNote?: string }) => [e.id, e.licenceNote ?? '']));
    expect(byId['owoevan/music-production']).toMatch(/Caution: the repository is young \(first commit 2026-11-02\) and moves fast/);
    expect(byId['owoevan/music-production']).toContain('v0.16.1 release of 2026-12-16');
    expect(byId['owoevan/sound-effects']).toMatch(/Caution: the repository is young \(first commit 2026-11-22\) and moves fast/);
    expect(byId['owoevan/sound-effects']).toContain('v0.5.1 release of 2026-12-18');
    expect(byId['owoevan/sound-effects']).toMatch(/younger than the month/);
  });

  it('keeps plugins that run code, and installs from the trusted list, behind the user\'s yes', () => {
    const file = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'registry/skills/external-skill-catalog/entries/sound.json'), 'utf8'));
    const music = file.entries.find((e: { id: string }) => e.id === 'owoevan/music-production');
    expect(music.notFor).toMatch(/plugin enable --code/);
    expect(music.notFor).toMatch(/studio\.py install/);
    expect(music.notFor).toMatch(/only on the user's yes/);
  });
});

describe('review of SND-2 (Codex): exact folders, required files, notices and the full licence', () => {
  const read = (p: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), p), 'utf8'));
  const entries = read('registry/skills/external-skill-catalog/entries/sound.json').entries as Array<Record<string, any>>;
  const byId = Object.fromEntries(entries.map(e => [e.id, e]));
  const music = byId['owoevan/music-production'];
  const sfx = byId['owoevan/sound-effects'];

  it('points each entry at its source and Skill folder', () => {
    expect([music.source, music.path]).toEqual(['music-skill', 'skills/music-production']);
    expect([sfx.source, sfx.path]).toEqual(['sfx-skill', 'skills/sound-effects']);
  });

  it('fetches the files each Skill needs to run, with its licences', () => {
    for (const p of ['SKILL.md', 'LICENSE', 'LICENSES/', 'requirements.txt', 'references/', 'scripts/', 'assets/']) {
      expect(music.fetch, `music fetch ${p}`).toContain(p);
    }
    for (const p of ['SKILL.md', 'LICENSE', 'LICENSES/', 'requirements.txt', 'references/', 'scripts/', 'examples/', 'assets/']) {
      expect(sfx.fetch, `sfx fetch ${p}`).toContain(p);
    }
  });

  it('lists the GPL hosts, the setup scripts, the code runner and the network modules before running', () => {
    for (const p of [
      'scripts/surge_host.py', 'scripts/surgefx_host.py', 'scripts/vst3_host.py', 'scripts/bootstrap.py', 'scripts/fetch_soundbanks.py',
      'scripts/studio.py', 'scripts/musiclib/coderun.py', 'scripts/musiclib/pluginstall.py', 'scripts/musiclib/trusted.py',
    ]) {
      expect(music.scripts.readBeforeRun, p).toContain(p);
    }
    for (const p of ['scripts/sfx.py', 'scripts/sfxlib/fsd50k.py', 'scripts/sfxlib/mpbridge.py', 'scripts/sfxlib/surge.py', 'scripts/sfxlib/surgefx.py']) {
      expect(sfx.scripts.readBeforeRun, p).toContain(p);
    }
  });

  it('names the Apache-2.0 assets in the licence and keeps the root third-party notices', () => {
    expect(music.licence).toBe('MIT AND GPL-3.0-or-later AND Apache-2.0');
    expect(music.licenceNote).toMatch(/THIRD_PARTY\.md at the repository root/);
    expect(music.licenceNote).toMatch(/strong copyleft/);
    expect(sfx.licenceNote).toMatch(/THIRD_PARTY_NOTICES\.md at the repository root/);
    const pins = read('registry/tested-pins.json').entries as Array<Record<string, any>>;
    expect(pins.find(p => p.id === 'music-skill')!.licence.spdx).toBe('MIT AND GPL-3.0-or-later AND Apache-2.0');
    for (const id of ['music-skill', 'sfx-skill']) expect(pins.find(p => p.id === id)!.notes).not.toMatch(/repository was one day old/i);
  });
});
