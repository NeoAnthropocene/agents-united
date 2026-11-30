import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error -- plain ESM helper script without type declarations.
import { ASSET_ID_RE, LARGE_DOWNLOAD_BYTES, POLYHAVEN_LABEL, USER_AGENT, createFixtureFetch, fetchAsset, listAssetFiles, runCli, searchAssets, selectFiles, validateAssetId, validateRelativePath } from '../registry/skills/threejs-scene-production/scripts/fetch-polyhaven.mjs';

const FIXTURE_DIR = path.resolve('tests/fixtures/polyhaven');
const HELPER_PATH = path.resolve('registry/skills/threejs-scene-production/scripts/fetch-polyhaven.mjs');

interface RecordedCall {
  url: string;
  userAgent: string | null;
}

interface SearchAssetItem {
  id: string;
  name: string;
  label: string;
  pageUrl: string;
  categories: string[];
  tags: string[];
  authors: string[];
}

interface ManifestFileEntry {
  name: string;
  path: string;
  bytes: number;
  md5: string;
  sha256: string;
}

interface ManifestAssetEntry {
  id: string;
  pageUrl: string;
  authors: string[];
  kind: string;
  resolution: string;
  licence: string;
  directory: string;
  files: ManifestFileEntry[];
}

interface PolyhavenManifest {
  schemaVersion: number;
  source: string;
  assets: ManifestAssetEntry[];
}

const tempDirs: string[] = [];
let originalFetch: typeof globalThis.fetch;

function makeTempProject(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polyhaven-helper-'));
  tempDirs.push(dir);
  return dir;
}

function makeRecordingFixtureFetch() {
  const baseFetch = createFixtureFetch(FIXTURE_DIR) as typeof fetch;
  const calls: RecordedCall[] = [];
  const recordedFetch: typeof fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    calls.push({ url, userAgent: headers.get('user-agent') });
    return baseFetch(input, init);
  };
  return { recordedFetch, calls };
}

beforeEach(() => {
  originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('Live network access is forbidden in tests');
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('Poly Haven fixture integrity', () => {
  it('stores tiny synthetic blobs whose real MD5s match the recorded fixture JSON', () => {
    const readme = fs.readFileSync(path.join(FIXTURE_DIR, 'README.md'), 'utf8');
    expect(readme).toMatch(/recorded-shape fixtures/i);
    expect(readme).toMatch(/not live captures/i);

    const studioFiles = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'files-studio_small.json'), 'utf8')) as {
      hdri: { '1k': { hdr: { md5: string; size: number } } };
    };
    const hdrBuf = fs.readFileSync(path.join(FIXTURE_DIR, 'blobs/studio_small_1k.hdr'));
    expect(hdrBuf.length).toBe(studioFiles.hdri['1k'].hdr.size);
    expect(createHash('md5').update(hdrBuf).digest('hex')).toBe(studioFiles.hdri['1k'].hdr.md5);

    const brickFiles = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'files-brick_wall.json'), 'utf8')) as {
      Diffuse: { '1k': { jpg: { md5: string; size: number } } };
      arm: { '1k': { jpg: { md5: string; size: number } } };
      nor_gl: { '1k': { jpg: { md5: string; size: number } } };
    };
    const diffBuf = fs.readFileSync(path.join(FIXTURE_DIR, 'blobs/brick_wall_diff_1k.jpg'));
    const armBuf = fs.readFileSync(path.join(FIXTURE_DIR, 'blobs/brick_wall_arm_1k.jpg'));
    const norBuf = fs.readFileSync(path.join(FIXTURE_DIR, 'blobs/brick_wall_nor_gl_1k.jpg'));
    expect(diffBuf.length).toBe(brickFiles.Diffuse['1k'].jpg.size);
    expect(createHash('md5').update(diffBuf).digest('hex')).toBe(brickFiles.Diffuse['1k'].jpg.md5);
    expect(armBuf.length).toBe(brickFiles.arm['1k'].jpg.size);
    expect(createHash('md5').update(armBuf).digest('hex')).toBe(brickFiles.arm['1k'].jpg.md5);
    expect(norBuf.length).toBe(brickFiles.nor_gl['1k'].jpg.size);
    expect(createHash('md5').update(norBuf).digest('hex')).toBe(brickFiles.nor_gl['1k'].jpg.md5);

    const vaseFiles = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'files-ceramic_vase.json'), 'utf8')) as {
      gltf: {
        '1k': {
          gltf: {
            md5: string;
            size: number;
            include: Record<string, { md5: string; size: number }>;
          };
        };
      };
    };
    const gltfBuf = fs.readFileSync(path.join(FIXTURE_DIR, 'blobs/ceramic_vase_1k.gltf'));
    const binBuf = fs.readFileSync(path.join(FIXTURE_DIR, 'blobs/ceramic_vase.bin'));
    const texBuf = fs.readFileSync(path.join(FIXTURE_DIR, 'blobs/ceramic_vase_diff_1k.jpg'));
    expect(gltfBuf.length).toBe(vaseFiles.gltf['1k'].gltf.size);
    expect(createHash('md5').update(gltfBuf).digest('hex')).toBe(vaseFiles.gltf['1k'].gltf.md5);
    expect(binBuf.length).toBe(vaseFiles.gltf['1k'].gltf.include['ceramic_vase.bin']!.size);
    expect(createHash('md5').update(binBuf).digest('hex')).toBe(vaseFiles.gltf['1k'].gltf.include['ceramic_vase.bin']!.md5);
    expect(texBuf.length).toBe(vaseFiles.gltf['1k'].gltf.include['textures/ceramic_vase_diff_1k.jpg']!.size);
    expect(createHash('md5').update(texBuf).digest('hex')).toBe(vaseFiles.gltf['1k'].gltf.include['textures/ceramic_vase_diff_1k.jpg']!.md5);
  });
});

describe('fetch-polyhaven.mjs', () => {
  it('sends the exact privacy-safe User-Agent on every request without PII, emails, paths or hostnames', async () => {
    expect(USER_AGENT).toMatch(/^agents-united-3d\/\d+\.\d+\.\d+$/);
    expect(USER_AGENT).toBe('agents-united-3d/1.0.0');
    expect(USER_AGENT).not.toContain('@');
    expect(USER_AGENT.split('/').length).toBe(2);
    expect(USER_AGENT).not.toContain(os.hostname());
    expect(USER_AGENT).not.toContain(os.userInfo().username);
    expect(USER_AGENT).not.toContain(process.cwd());

    const { recordedFetch, calls } = makeRecordingFixtureFetch();
    const project = makeTempProject();
    await runCli(['search', '--type', 'hdris'], { fetchImpl: recordedFetch });
    await runCli(['files', 'studio_small'], { fetchImpl: recordedFetch });
    await runCli(['fetch', 'studio_small', '--project', project], { fetchImpl: recordedFetch });

    expect(calls.length).toBeGreaterThanOrEqual(5);
    for (const call of calls) {
      expect(call.userAgent, call.url).toBe(USER_AGENT);
      expect(call.url).toMatch(/^https:\/\/(?:api\.polyhaven\.com|dl\.polyhaven\.org)\//);
    }
  });

  it('labels every printed asset with "from Poly Haven" in search and files output', async () => {
    expect(POLYHAVEN_LABEL).toBe('from Poly Haven');
    const { recordedFetch } = makeRecordingFixtureFetch();

    const searchRun = await runCli(['search', '--type', 'hdris'], { fetchImpl: recordedFetch });
    expect(searchRun.exitCode).toBe(0);
    const searchJson = JSON.parse(searchRun.stdout) as { ok: boolean; assets: SearchAssetItem[] };
    expect(searchJson.ok).toBe(true);
    expect(searchJson.assets.length).toBe(2);
    for (const asset of searchJson.assets) {
      expect(asset.label).toBe('from Poly Haven');
    }

    const catRun = await runCli(['search', '--type', 'hdris', '--category', 'studio'], { fetchImpl: recordedFetch });
    expect(catRun.exitCode).toBe(0);
    const catJson = JSON.parse(catRun.stdout) as { ok: boolean; assets: SearchAssetItem[] };
    expect(catJson.assets.map((a: SearchAssetItem) => a.id)).toEqual(['studio_small']);
    expect(catJson.assets[0]!.label).toBe('from Poly Haven');

    const filesRun = await runCli(['files', 'studio_small'], { fetchImpl: recordedFetch });
    expect(filesRun.exitCode).toBe(0);
    const filesJson = JSON.parse(filesRun.stdout) as { ok: boolean; id: string; label: string };
    expect(filesJson.id).toBe('studio_small');
    expect(filesJson.label).toBe('from Poly Haven');
  });

  it('enforces the asset id regex ^[A-Za-z0-9_-]{1,80}$ and makes zero HTTP calls on invalid ids', async () => {
    expect(ASSET_ID_RE.source).toBe('^[A-Za-z0-9_-]{1,80}$');
    expect(validateAssetId('studio_small-01')).toBe(true);

    const invalidIds = ['', '../etc', 'a/b', 'bad id', 'id?x=1', 'a'.repeat(81)];
    const { recordedFetch, calls } = makeRecordingFixtureFetch();
    const project = makeTempProject();

    for (const badId of invalidIds) {
      expect(validateAssetId(badId), badId).toBe(false);
      const filesRes = await runCli(['files', badId], { fetchImpl: recordedFetch });
      expect(filesRes.exitCode, `files ${badId}`).toBe(1);
      const fetchRes = await runCli(['fetch', badId, '--project', project], { fetchImpl: recordedFetch });
      expect(fetchRes.exitCode, `fetch ${badId}`).toBe(1);
    }
    expect(calls).toEqual([]);
  });

  it('refuses include paths that contain .. or are absolute, writing nothing', async () => {
    expect(validateRelativePath('textures/diffuse.jpg')).toBe(true);
    for (const badPath of ['../escape.bin', 'a/../b.bin', '/etc/passwd', 'C:\\windows\\system.ini', 'sub\\file.bin', '']) {
      expect(validateRelativePath(badPath), badPath).toBe(false);
    }

    for (const badId of ['bad_include_model', 'abs_include_model', 'winabs_include_model']) {
      const { recordedFetch, calls } = makeRecordingFixtureFetch();
      const project = makeTempProject();
      const res = await runCli(['fetch', badId, '--project', project], { fetchImpl: recordedFetch });
      expect(res.exitCode, badId).toBe(1);
      expect(res.stderr).toMatch(/unsafe|path|include/i);
      expect(fs.existsSync(path.join(project, 'media'))).toBe(false);
      expect(calls.some((c: RecordedCall) => c.url.startsWith('https://dl.polyhaven.org/'))).toBe(false);
    }
  });

  it('refuses an MD5 mismatch before writing any asset file or manifest', async () => {
    const { recordedFetch } = makeRecordingFixtureFetch();
    const project = makeTempProject();
    const res = await runCli(['fetch', 'bad_md5_hdri', '--project', project], { fetchImpl: recordedFetch });
    expect(res.exitCode).toBe(1);
    expect(res.stderr).toMatch(/md5/i);
    expect(fs.existsSync(path.join(project, 'media/assets/polyhaven/bad_md5_hdri'))).toBe(false);
    expect(fs.existsSync(path.join(project, 'media/assets/polyhaven/manifest.json'))).toBe(false);
  });

  it('downloads only Three.js-ready files for HDRIs, textures and models under media/assets/polyhaven/<id>/<res>/', async () => {
    const { recordedFetch } = makeRecordingFixtureFetch();
    const project = makeTempProject();

    // 1. HDRI: .hdr only (no .exr)
    const hdriRes = await runCli(['fetch', 'studio_small', '--project', project], { fetchImpl: recordedFetch });
    expect(hdriRes.exitCode).toBe(0);
    const hdriDir = path.join(project, 'media/assets/polyhaven/studio_small/1k');
    expect(fs.readdirSync(hdriDir)).toEqual(['studio_small_1k.hdr']);
    expect(fs.readFileSync(path.join(hdriDir, 'studio_small_1k.hdr'), 'utf8')).toBe('abc');

    // 2. Texture: JPG maps Diffuse, arm, nor_gl (skips nor_dx and .exr)
    const texRes = await runCli(['fetch', 'brick_wall', '--project', project], { fetchImpl: recordedFetch });
    expect(texRes.exitCode).toBe(0);
    const texDir = path.join(project, 'media/assets/polyhaven/brick_wall/1k');
    expect(fs.readdirSync(texDir).sort()).toEqual([
      'brick_wall_arm_1k.jpg',
      'brick_wall_diff_1k.jpg',
      'brick_wall_nor_gl_1k.jpg',
    ]);

    // 3. Model: .gltf plus include files (.bin and texture under textures/)
    const modelRes = await runCli(['fetch', 'ceramic_vase', '--project', project], { fetchImpl: recordedFetch });
    expect(modelRes.exitCode).toBe(0);
    const modelDir = path.join(project, 'media/assets/polyhaven/ceramic_vase/1k');
    expect(fs.existsSync(path.join(modelDir, 'ceramic_vase_1k.gltf'))).toBe(true);
    expect(fs.existsSync(path.join(modelDir, 'ceramic_vase.bin'))).toBe(true);
    expect(fs.existsSync(path.join(modelDir, 'textures/ceramic_vase_diff_1k.jpg'))).toBe(true);
  });

  it('never overwrites an existing file on disk', async () => {
    const { recordedFetch } = makeRecordingFixtureFetch();
    const project = makeTempProject();
    const targetFile = path.join(project, 'media/assets/polyhaven/studio_small/1k/studio_small_1k.hdr');
    fs.mkdirSync(path.dirname(targetFile), { recursive: true });
    fs.writeFileSync(targetFile, 'USER_EDITED_CONTENT');

    const res = await runCli(['fetch', 'studio_small', '--project', project], { fetchImpl: recordedFetch });
    expect(res.exitCode).toBe(1);
    expect(res.stderr).toMatch(/exists|overwrite/i);
    expect(fs.readFileSync(targetFile, 'utf8')).toBe('USER_EDITED_CONTENT');
  });

  it('refuses 4k and 8k unless --resolution explicitly requests them', async () => {
    const { recordedFetch, calls } = makeRecordingFixtureFetch();
    const project = makeTempProject();

    // Default (no --resolution) on an asset with only 4k/8k must refuse without downloading blobs
    const noFlagRes = await runCli(['fetch', 'hdri_4k_only', '--project', project], { fetchImpl: recordedFetch });
    expect(noFlagRes.exitCode).toBe(1);
    expect(noFlagRes.stderr).toMatch(/4k|8k|resolution/i);
    expect(calls.some((c: RecordedCall) => c.url.startsWith('https://dl.polyhaven.org/'))).toBe(false);

    // Programmatic call with resolution '4k' but without explicitResolution: true must also refuse
    const listing = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'files-hdri_4k_only.json'), 'utf8')) as Record<string, unknown>;
    expect(() => selectFiles(listing, { resolution: '4k', explicitResolution: false })).toThrow(/explicit/i);

    const progRefused = await fetchAsset({
      id: 'hdri_4k_only',
      project,
      resolution: '4k',
      explicitResolution: false,
      fetchImpl: recordedFetch,
    });
    expect(progRefused.ok).toBe(false);

    // Explicit --resolution 4k and --resolution 8k succeed
    const res4k = await runCli(['fetch', 'hdri_4k_only', '--project', project, '--resolution', '4k'], { fetchImpl: recordedFetch });
    expect(res4k.exitCode).toBe(0);
    expect(fs.existsSync(path.join(project, 'media/assets/polyhaven/hdri_4k_only/4k/hdri_4k_only_4k.hdr'))).toBe(true);

    const res8k = await runCli(['fetch', 'hdri_4k_only', '--project', project, '--resolution', '8k'], { fetchImpl: recordedFetch });
    expect(res8k.exitCode).toBe(0);
    expect(fs.existsSync(path.join(project, 'media/assets/polyhaven/hdri_4k_only/8k/hdri_4k_only_8k.hdr'))).toBe(true);
  });

  it('prints total size and requires --yes when total download exceeds 50 MB', async () => {
    expect(LARGE_DOWNLOAD_BYTES).toBe(50 * 1024 * 1024);
    const { recordedFetch, calls } = makeRecordingFixtureFetch();
    const project = makeTempProject();

    const blocked = await runCli(['fetch', 'huge_hdri', '--project', project], { fetchImpl: recordedFetch });
    expect(blocked.exitCode).toBe(1);
    expect(blocked.stderr).toMatch(/60\.00 MB|62914560/);
    expect(blocked.stderr).toMatch(/--yes/);
    expect(calls.some((c: RecordedCall) => c.url.startsWith('https://dl.polyhaven.org/'))).toBe(false);
    expect(fs.existsSync(path.join(project, 'media/assets/polyhaven/huge_hdri'))).toBe(false);

    const allowed = await runCli(['fetch', 'huge_hdri', '--project', project, '--yes'], { fetchImpl: recordedFetch });
    expect(allowed.exitCode).toBe(0);
    expect(fs.existsSync(path.join(project, 'media/assets/polyhaven/huge_hdri/1k/huge_hdri_1k.hdr'))).toBe(true);
  });

  it('writes and updates manifest.json with id, pageUrl, authors, resolution, licence CC0, file names and hashes', async () => {
    const { recordedFetch } = makeRecordingFixtureFetch();
    const project = makeTempProject();

    const first = await runCli(['fetch', 'studio_small', '--project', project], { fetchImpl: recordedFetch });
    expect(first.exitCode).toBe(0);

    const second = await runCli(['fetch', 'brick_wall', '--project', project], { fetchImpl: recordedFetch });
    expect(second.exitCode).toBe(0);

    const manifestPath = path.join(project, 'media/assets/polyhaven/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as PolyhavenManifest;
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.source).toBe('from Poly Haven');
    expect(manifest.assets).toHaveLength(2);

    const studio = manifest.assets.find((a: ManifestAssetEntry) => a.id === 'studio_small')!;
    expect(studio).toMatchObject({
      id: 'studio_small',
      pageUrl: 'https://polyhaven.com/a/studio_small',
      authors: ['Fixture Artist'],
      kind: 'hdri',
      resolution: '1k',
      licence: 'CC0',
      directory: 'media/assets/polyhaven/studio_small/1k',
    });
    expect(studio.files).toEqual([
      {
        name: 'studio_small_1k.hdr',
        path: 'media/assets/polyhaven/studio_small/1k/studio_small_1k.hdr',
        bytes: 3,
        md5: '900150983cd24fb0d6963f7d28e17f72',
        sha256: createHash('sha256').update('abc').digest('hex'),
      },
    ]);

    const brick = manifest.assets.find((a: ManifestAssetEntry) => a.id === 'brick_wall')!;
    expect(brick.pageUrl).toBe('https://polyhaven.com/a/brick_wall');
    expect(brick.authors).toEqual(['Fixture Artist', 'Second Artist']);
    expect(brick.licence).toBe('CC0');
    expect(brick.files.map((f: ManifestFileEntry) => f.name).sort()).toEqual([
      'brick_wall_arm_1k.jpg',
      'brick_wall_diff_1k.jpg',
      'brick_wall_nor_gl_1k.jpg',
    ]);
    for (const fileEntry of brick.files) {
      expect(fileEntry.md5).toMatch(/^[0-9a-f]{32}$/);
      expect(fileEntry.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('prints usage for --help (exit 0) and exits 2 on invalid CLI arguments', async () => {
    const help = await runCli(['--help']);
    expect(help.exitCode).toBe(0);
    expect(help.stdout).toContain('search --type hdris|textures|models');
    expect(help.stdout).toContain('files <id>');
    expect(help.stdout).toContain('fetch <id> --project <abs-dir>');

    const badArgs: string[][] = [
      [],
      ['unknown'],
      ['search'],
      ['search', '--type', 'shaders'],
      ['search', '--type'],
      ['files'],
      ['fetch', 'studio_small'],
      ['fetch', 'studio_small', '--project', 'relative/dir'],
      ['fetch', 'studio_small', '--project', makeTempProject(), '--resolution', '16k'],
      ['fetch', 'studio_small', '--project', makeTempProject(), '--bogus'],
    ];
    for (const argv of badArgs) {
      const res = await runCli(argv);
      expect(res.exitCode, JSON.stringify(argv)).toBe(2);
    }
  });

  it('uses POLYHAVEN_FIXTURE_DIR when no fetchImpl is passed and never invokes live global fetch', async () => {
    const project = makeTempProject();
    const res = await runCli(
      ['fetch', 'ceramic_vase', '--project', project],
      { env: { POLYHAVEN_FIXTURE_DIR: FIXTURE_DIR } },
    );
    expect(res.exitCode).toBe(0);
    expect(fs.existsSync(path.join(project, 'media/assets/polyhaven/ceramic_vase/1k/ceramic_vase_1k.gltf'))).toBe(true);

    const searchDirect = await searchAssets({ type: 'hdris', fetchImpl: createFixtureFetch(FIXTURE_DIR) as typeof fetch });
    expect(searchDirect.ok).toBe(true);
    const listDirect = await listAssetFiles({ id: 'brick_wall', fetchImpl: createFixtureFetch(FIXTURE_DIR) as typeof fetch });
    expect(listDirect.ok).toBe(true);

    // Ensure helper source code does not hardcode any live-network bypass or non-stdlib import
    const helperSource = fs.readFileSync(HELPER_PATH, 'utf8');
    expect(helperSource).not.toMatch(/require\s*\(/);
    expect(helperSource).toContain('POLYHAVEN_FIXTURE_DIR');
  });
});
