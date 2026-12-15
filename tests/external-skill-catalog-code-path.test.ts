import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Plan 053, code path: pictures made with code. Two outside libraries (shader-skills, glsl-studies), the
 * hold on the img2threejs pin and its exporter companion. Offline: it reads only repository files.
 */

const ROOT = process.cwd();
const catalog = path.join(ROOT, 'registry/skills/external-skill-catalog');
const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const json = <T>(file: string): T => JSON.parse(read(file)) as T;

interface Entry {
  id: string;
  source: string;
  path: string;
  modality: string;
  option: string;
  visible: boolean;
  useWhen: string;
  notFor: string;
  licenceNote?: string;
  bundles: string[];
  fetch: string[];
  skip: string[];
  needs: string[];
  scripts: { readBeforeRun: string[] };
  neighbours: string[];
}
interface SourceRow { repo: string; commit: string; readOn: string; licence: string; licenceFile: string; licenceClass: string; cadence: string }
interface PinRow {
  id: string; kind: string; name: string; source: string; status: string; notes?: string;
  pin: { commit: string }; licence: { spdx: string }; policy: { cadence: string; humanReview: boolean };
  usedBy: { path: string; match: string }[];
}

const sources = json<{ sources: Record<string, SourceRow> }>(path.join(catalog, 'sources.json')).sources;
const pins = json<{ entries: PinRow[] }>(path.join(ROOT, 'registry/tested-pins.json')).entries;
const domain = (name: string): Entry[] => json<{ entries: Entry[] }>(path.join(catalog, `entries/${name}.json`)).entries;
const find = (name: string, id: string): Entry => {
  const entry = domain(name).find(item => item.id === id);
  expect(entry, `${id} is missing from entries/${name}.json`).toBeDefined();
  return entry as Entry;
};

const SHADER_COMMIT = '6b5b79a60355a65126fede68501b22306bfc43be';
const STUDIES_COMMIT = 'fbd8580b87b6b29578f3a4a0f9249128a7de64c9';
const EXPORTER_COMMIT = 'abff7fda3fc6bfcf51a3195d917932521b8cd099';
const IMG2_PIN = '0c0c49bc168e648dbaf9c8c080474de0b3a941b6';
const IMG2_LAST_CODE_FIRST = '66ef4af02f9648f4a6f05b03da769e571ce36857';

const SHADER_FETCH = [
  'SKILL.md', 'glsl/', 'references/', 'templates/', 'viewer/viewer.html', 'viewer/viewer.js',
  'scripts/glsl_tools.py', 'scripts/build_viewer.py', 'scripts/build_alpine_cache.py', 'scripts/build_sparse_volume.py',
];
const SHADER_SKIP = [
  'agents/', 'multipass/', 'showcases/', 'viewer/showcases.html', 'viewer/showcase-buffer.js', 'viewer/terrain-lod.js',
  'scripts/bake_curled_leaf.py', 'scripts/bake_mesh_sdf.py', 'scripts/build_showcases.py',
  'scripts/salt_marsh_solver.js', 'scripts/salt_marsh_solver.py',
];
const SHADER_READ = ['scripts/glsl_tools.py', 'scripts/build_viewer.py', 'scripts/build_alpine_cache.py', 'scripts/build_sparse_volume.py', 'viewer/viewer.html', 'viewer/viewer.js'];
const SHADER_IDS: [string, string, string][] = [
  ['image', 'shader-skills/shader-art-coding', 'digital-agency'],
  ['video', 'shader-skills/shader-art-coding-video', 'digital-agency'],
  ['3d', 'shader-skills/shader-art-coding-3d', 'agency-3d-production'],
];
const STUDY_IDS: [string, string][] = [['image', 'glsl-studies/study'], ['video', 'glsl-studies/study-video']];

describe('the three new sources', () => {
  it.each([
    ['shader-skills', 'gokayfem/shader-skills', SHADER_COMMIT, 'MIT'],
    ['glsl-studies', 'gokayfem/glsl-studies', STUDIES_COMMIT, 'MIT'],
    ['img2threejs-exporter', 'img2threejs/img2threejs', EXPORTER_COMMIT, 'Apache-2.0'],
  ])('pins %s at its full commit with a candidate row in tested-pins', (id, repo, commit, spdx) => {
    expect(sources[id]).toMatchObject({
      repo, commit, licence: spdx, licenceFile: 'LICENSE', licenceClass: 'permissive', cadence: 'monthly', readOn: '2026-12-15',
    });
    const row = pins.find(item => item.id === id);
    expect(row).toMatchObject({
      kind: 'git-commit', name: repo, source: `https://github.com/${repo}`, status: 'candidate', pin: { commit },
      licence: { spdx }, policy: { cadence: 'monthly', humanReview: true },
      usedBy: [{ path: 'registry/skills/external-skill-catalog/sources.json', match: commit }],
    });
    expect(read(path.join(catalog, 'references/sources.md'))).toContain(commit);
  });

  it('keeps the img2threejs pin and records why a routine bump must not move it', () => {
    expect(sources.img2threejs.commit).toBe(IMG2_PIN);
    const entry = find('3d', 'img2threejs/img2threejs');
    const sourcesPage = read(path.join(catalog, 'references/sources.md'));
    const row = pins.find(item => item.id === 'img2threejs');
    for (const text of [entry.notFor, sourcesPage, row?.notes ?? '']) {
      expect(text).toContain(IMG2_LAST_CODE_FIRST);
      expect(text).toMatch(/Tripo/);
      expect(text).toMatch(/procedural/i);
    }
    expect(entry.notFor).toMatch(/not (?:be )?mov(?:e|ed)[^.]*pin|pin[^.]*not (?:be )?mov/i);
  });
});

describe('shader-art-coding, offered for images, video and 3D', () => {
  it.each(SHADER_IDS)('holds the %s entry with the fetch, skip and read lists a job needs', (file, id, bundle) => {
    const entry = find(file, id);
    expect(entry).toMatchObject({
      source: 'shader-skills', path: 'skills/shader-art-coding', modality: file, option: 'C', visible: true, bundles: [bundle],
      scripts: { readBeforeRun: SHADER_READ },
    });
    expect([...entry.fetch].sort()).toEqual([...SHADER_FETCH].sort());
    expect([...entry.skip].sort()).toEqual([...SHADER_SKIP].sort());
    expect(entry.neighbours.length).toBeGreaterThan(0);
    // The 3D Bundle does not ship the renderer, so its entry names its own neighbours.
    expect(entry.neighbours.includes('coded-art-production')).toBe(file !== '3d');
  });

  it.each(SHADER_IDS)('says what it is not for and where its examples come from (%s)', (file, id) => {
    const entry = find(file, id);
    expect(entry.notFor).toMatch(/photograph/i);
    expect(entry.notFor).toMatch(/logo/i);
    expect(entry.notFor).toMatch(/text/i);
    expect(entry.notFor).toMatch(/WebGL2/);
    expect(entry.notFor + entry.useWhen).toContain('glsl-studies/study');
    expect(entry.notFor).toMatch(/pinned glsl-studies entry/);
    expect(entry.notFor).toMatch(/not (?:the )?upstream[^.]*link|never follow[^.]*link/i);
    expect(entry.needs.join(' ')).toMatch(/uv run --no-project python/);
    expect(entry.needs.join(' ')).toMatch(/glslangValidator/);
    expect(entry.licenceNote).toMatch(/CREDITS\.md/);
  });
});

describe('glsl-studies, one study file at a time', () => {
  it.each(STUDY_IDS)('models %s as a library that fetches one file, its notices and the collection page', (file, id) => {
    const entry = find(file, id);
    expect(entry).toMatchObject({ source: 'glsl-studies', path: '.', modality: file, option: 'C', visible: true });
    expect(entry.fetch).toEqual([
      'THIRD_PARTY_NOTICES.md', '<collection>/README.md', '<collection>/lib/<study>.glsl', '<collection>/animated/<study>.glsl',
    ]);
    expect(entry.scripts.readBeforeRun).toEqual([]);
    for (const item of ['showcases/', 'tools/', 'credit.md', 'README.md', 'AGENTS.md']) expect(entry.skip, item).toContain(item);
  });

  it('never fetches the whole repository, a directory or a wildcard', () => {
    for (const [file, id] of STUDY_IDS) {
      const entry = find(file, id);
      for (const item of entry.fetch) {
        expect(['.', '/', '', 'lib/', 'animated/'], item).not.toContain(item);
        expect(item.endsWith('/'), `${id}: ${item} is a directory`).toBe(false);
        expect(item.includes('*'), `${id}: ${item} is a wildcard`).toBe(false);
        expect(item === 'THIRD_PARTY_NOTICES.md' || item.startsWith('<collection>/'), `${id}: ${item}`).toBe(true);
      }
      expect(entry.useWhen + entry.notFor).toMatch(/one study/i);
      expect(entry.notFor).toMatch(/whole repository[^.]*380 MB|380 MB[^.]*whole repository/i);
    }
  });

  it('keeps the notices with the files and says which folder holds the complete file', () => {
    for (const [file, id] of STUDY_IDS) {
      const entry = find(file, id);
      expect(entry.licenceNote).toMatch(/THIRD_PARTY_NOTICES\.md/);
      expect(entry.licenceNote).toMatch(/MIT/);
      expect(entry.licenceNote).toMatch(/CC0/);
      expect(entry.licenceNote).toMatch(/public domain/i);
      expect(entry.needs.join(' ')).toMatch(/sculpt, materials, volumes and interfaces[^.]*animated/);
      expect(entry.needs.join(' ')).toMatch(/every other collection[^.]*lib/);
      expect(entry.notFor).toMatch(/WebGL2/);
      expect(entry.notFor).toMatch(/photograph/i);
    }
  });
});

describe('the img2threejs exporter companion', () => {
  const entry = (): Entry => find('3d', 'img2threejs/mesh-exporter');

  it('fetches two files of a later commit, reads both first and skips the buffer exporter', () => {
    expect(entry()).toMatchObject({
      source: 'img2threejs-exporter', path: '.', modality: '3d', option: 'C', visible: true, bundles: ['agency-3d-production'],
      fetch: ['runtime/scripts/export_mesh_geometry.mjs', 'runtime/scripts/mesh_export.mjs'],
      skip: ['runtime/scripts/export_mesh_buffers.mjs'],
      scripts: { readBeforeRun: ['runtime/scripts/export_mesh_geometry.mjs', 'runtime/scripts/mesh_export.mjs'] },
    });
    expect(entry().useWhen).toMatch(/companion of img2threejs\/img2threejs/i);
    expect(entry().notFor).toMatch(/export_mesh_buffers\.mjs/);
    expect(entry().needs.join(' ')).toMatch(/Playwright[^.]*already/i);
    expect(entry().needs.join(' ')).toMatch(/__IMG2THREEJS_READY__/);
  });

  it('is what the img2threejs entry points at, instead of saying the script is absent', () => {
    const parent = find('3d', 'img2threejs/img2threejs');
    expect(parent.notFor).toMatch(/export_mesh_geometry\.mjs is absent at this pin/);
    expect(parent.notFor).toContain('img2threejs/mesh-exporter');
    expect(parent.notFor).not.toMatch(/project-supplied exporter/);
    expect(parent.fetch.some(item => item.startsWith('runtime/'))).toBe(false);
  });
});

describe('the runbook and the picking hints', () => {
  const picking = read(path.join(catalog, 'references/picking.md'));
  const section = (name: string): string => picking.split(/^## /m).find(part => part.startsWith(`\`${name}\``)) ?? '';

  it('lists the shaders, the studies and the exporter under the right Bundles', () => {
    expect(section('digital-agency')).toContain('shader-skills/shader-art-coding');
    expect(section('digital-agency')).toContain('glsl-studies/study');
    expect(section('agency-3d-production')).toContain('shader-skills/shader-art-coding-3d');
    expect(section('agency-3d-production')).toContain('img2threejs/mesh-exporter');
  });

  it('tells the fetcher how to fill a <placeholder> and that a companion rides with its parent', () => {
    // SKILL.md is at its size cap, so the two rules sit at the top of the picking page that SKILL.md already links.
    expect(read(path.join(catalog, 'SKILL.md'))).toContain('references/picking.md');
    expect(picking).toMatch(/`<collection>`[^.]*template|template[^.]*`<collection>`/);
    expect(picking).toMatch(/never the parent directory/i);
    expect(picking).toMatch(/companion[^.]*does not count/i);
  });
});
