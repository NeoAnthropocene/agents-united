import { createHash } from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const POLYHAVEN_API_BASE = 'https://api.polyhaven.com';
export const POLYHAVEN_LABEL = 'from Poly Haven';
export const ASSET_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
export const LARGE_DOWNLOAD_BYTES = 50 * 1024 * 1024;

const ALLOWED_TYPES = new Set(['hdris', 'textures', 'models']);
const ALLOWED_RESOLUTIONS = new Set(['1k', '2k', '4k', '8k']);
const DEFAULT_RESOLUTIONS = ['1k', '2k'];
const HIGH_RESOLUTIONS = new Set(['4k', '8k']);
const ALLOWED_HOSTS = new Set(['api.polyhaven.com', 'dl.polyhaven.org', 'cdn.polyhaven.org']);
const TEXTURE_MAPS = ['Diffuse', 'arm', 'nor_gl', 'Rough', 'Metal', 'Displacement'];

function readSkillRelease() {
  const defaultRelease = '1.0.0';
  try {
    const skillPath = fileURLToPath(new URL('../SKILL.md', import.meta.url));
    const raw = fsSync.readFileSync(skillPath, 'utf8').replace(/\r\n/g, '\n');
    const fm = raw.match(/^---\n([\s\S]*?)\n---/);
    if (!fm) return defaultRelease;
    const match = fm[1].match(/^\s*version:\s*["']?(\d+\.\d+\.\d+)["']?\s*$/m);
    return match ? match[1] : defaultRelease;
  } catch {
    return defaultRelease;
  }
}

export const USER_AGENT = `agents-universe-3d/${readSkillRelease()}`;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

async function removeEmptyDirs(dir) {
  // Removes the directories this run created, deepest first, only while they are empty.
  try {
    const entries = await fs.readdir(dir);
    for (const entry of entries) {
      const child = path.join(dir, entry);
      if ((await fs.lstat(child)).isDirectory()) await removeEmptyDirs(child);
    }
    if ((await fs.readdir(dir)).length === 0) await fs.rmdir(dir);
  } catch {
    // Already gone or not empty: leave it.
  }
}

export function validateAssetId(id) {
  return typeof id === 'string' && ASSET_ID_RE.test(id);
}

export function validateRelativePath(relPath) {
  if (typeof relPath !== 'string' || relPath.length === 0) return false;
  if (relPath.startsWith('/') || relPath.startsWith('\\')) return false;
  if (/^[A-Za-z]:/.test(relPath) || relPath.includes('\\') || /[\x00-\x1f]/.test(relPath)) return false;
  if (relPath.includes(':')) return false;
  const parts = relPath.split('/');
  return parts.every(part => part.length > 0 && part !== '.' && part !== '..'
    && !/[. ]$/.test(part) && !WINDOWS_RESERVED.test(part));
}

const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\..*)?$/i;

function validatePolyhavenUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0) return false;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  return parsed.protocol === 'https:' && ALLOWED_HOSTS.has(parsed.hostname);
}

function fileBasenameFromUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  return path.posix.basename(parsed.pathname);
}

function safeTargetFile(baseDir, relPath) {
  if (!validateRelativePath(relPath)) {
    throw new Error(`Unsafe asset path refused: ${relPath}`);
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...relPath.split('/'));
  const rel = path.relative(resolvedBase, resolvedTarget);
  if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    throw new Error(`Asset path escapes target directory: ${relPath}`);
  }
  return resolvedTarget;
}

function extractAuthors(authorsValue) {
  if (Array.isArray(authorsValue)) {
    return authorsValue.filter(a => typeof a === 'string' && a.trim().length > 0).map(a => a.trim());
  }
  if (isPlainObject(authorsValue)) {
    return Object.keys(authorsValue).filter(k => k.trim().length > 0).map(k => k.trim());
  }
  return [];
}

function validateFileEntry(relPath, entry, mapName) {
  if (!validateRelativePath(relPath)) {
    throw new Error(`Refused unsafe include path: ${relPath}`);
  }
  if (!isPlainObject(entry)) {
    throw new Error(`Invalid file listing entry for ${relPath}`);
  }
  if (!validatePolyhavenUrl(entry.url)) {
    throw new Error(`Refused non-Poly Haven download URL for ${relPath}`);
  }
  if (!Number.isSafeInteger(entry.size) || entry.size < 0) {
    throw new Error(`Invalid size for ${relPath}`);
  }
  if (typeof entry.md5 !== 'string' || !/^[0-9a-f]{32}$/i.test(entry.md5)) {
    throw new Error(`Invalid MD5 digest for ${relPath}`);
  }
  return {
    relPath,
    url: entry.url,
    size: entry.size,
    md5: entry.md5.toLowerCase(),
    ...(mapName ? { map: mapName } : {}),
  };
}

function detectListingKind(listing) {
  if (!isPlainObject(listing)) throw new Error('Invalid /files response: expected JSON object');
  if (isPlainObject(listing.hdri)) return 'hdri';
  if (TEXTURE_MAPS.some(mapName => isPlainObject(listing[mapName]))) return 'texture';
  if (isPlainObject(listing.gltf)) return 'model';
  throw new Error('No Three.js-compatible HDRI, texture, or glTF model files found in listing');
}

function availableResolutionsForKind(listing, kind) {
  const resSet = new Set();
  if (kind === 'hdri') {
    for (const [res, entry] of Object.entries(listing.hdri)) {
      if (ALLOWED_RESOLUTIONS.has(res) && isPlainObject(entry) && isPlainObject(entry.hdr)) resSet.add(res);
    }
  } else if (kind === 'texture') {
    for (const mapName of TEXTURE_MAPS) {
      if (!isPlainObject(listing[mapName])) continue;
      for (const [res, entry] of Object.entries(listing[mapName])) {
        if (ALLOWED_RESOLUTIONS.has(res) && isPlainObject(entry) && isPlainObject(entry.jpg)) resSet.add(res);
      }
    }
  } else if (kind === 'model') {
    for (const [res, entry] of Object.entries(listing.gltf)) {
      if (ALLOWED_RESOLUTIONS.has(res) && isPlainObject(entry) && isPlainObject(entry.gltf)) resSet.add(res);
    }
  }
  return ['1k', '2k', '4k', '8k'].filter(r => resSet.has(r));
}

function extractFilesForResolution(listing, kind, resolution) {
  const files = [];
  const seenPaths = new Set();
  const pushUnique = item => {
    const key = item.relPath.toLowerCase();
    if (seenPaths.has(key)) {
      throw new Error(`Duplicate asset file path (case-insensitive): ${item.relPath}`);
    }
    seenPaths.add(key);
    files.push(item);
  };

  if (kind === 'hdri') {
    const entry = listing.hdri?.[resolution]?.hdr;
    if (!isPlainObject(entry)) {
      throw new Error(`No ${resolution} .hdr file available for this HDRI`);
    }
    const relPath = fileBasenameFromUrl(entry.url);
    pushUnique(validateFileEntry(relPath, entry, 'hdri'));
    if (isPlainObject(entry.include)) {
      for (const [incPath, incEntry] of Object.entries(entry.include)) {
        pushUnique(validateFileEntry(incPath, incEntry, 'include'));
      }
    }
  } else if (kind === 'texture') {
    for (const mapName of TEXTURE_MAPS) {
      const entry = listing[mapName]?.[resolution]?.jpg;
      if (!isPlainObject(entry)) continue;
      const relPath = fileBasenameFromUrl(entry.url);
      pushUnique(validateFileEntry(relPath, entry, mapName));
    }
    if (files.length === 0) {
      throw new Error(`No ${resolution} JPG texture maps available for this texture`);
    }
  } else if (kind === 'model') {
    const entry = listing.gltf?.[resolution]?.gltf;
    if (!isPlainObject(entry)) {
      throw new Error(`No ${resolution} glTF package available for this model`);
    }
    const relPath = fileBasenameFromUrl(entry.url);
    pushUnique(validateFileEntry(relPath, entry, 'gltf'));
    if (isPlainObject(entry.include)) {
      for (const [incPath, incEntry] of Object.entries(entry.include)) {
        pushUnique(validateFileEntry(incPath, incEntry, 'include'));
      }
    }
  }

  return files;
}

export function selectFiles(listing, options = {}) {
  const { resolution, explicitResolution = false } = options;
  const kind = detectListingKind(listing);
  const available = availableResolutionsForKind(listing, kind);

  let chosenResolution = resolution;
  if (chosenResolution !== undefined) {
    if (!ALLOWED_RESOLUTIONS.has(chosenResolution)) {
      throw new Error(`Unsupported resolution "${chosenResolution}". Use 1k, 2k, 4k, or 8k.`);
    }
    if (HIGH_RESOLUTIONS.has(chosenResolution) && !explicitResolution) {
      throw new Error(`Resolution ${chosenResolution} is refused unless explicitly requested with --resolution ${chosenResolution}.`);
    }
    if (!available.includes(chosenResolution)) {
      throw new Error(`Requested resolution ${chosenResolution} is not available (available: ${available.join(', ') || 'none'}).`);
    }
  } else {
    chosenResolution = DEFAULT_RESOLUTIONS.find(r => available.includes(r));
    if (!chosenResolution) {
      if (available.some(r => HIGH_RESOLUTIONS.has(r))) {
        throw new Error(`Only ${available.join('/')} available; 4k/8k requires explicit --resolution <res>.`);
      }
      throw new Error('No 1k or 2k Three.js files found in listing.');
    }
  }

  const files = extractFilesForResolution(listing, kind, chosenResolution);
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  return { kind, resolution: chosenResolution, files, totalBytes };
}

export function createFixtureFetch(fixtureDir) {
  const resolvedDir = path.resolve(fixtureDir);
  const routesPath = path.join(resolvedDir, 'routes.json');
  const routes = JSON.parse(fsSync.readFileSync(routesPath, 'utf8'));
  return async input => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const entry = Object.hasOwn(routes, url) ? routes[url] : null;
    if (!entry) {
      return new Response(JSON.stringify({ error: `Fixture route not found: ${url}` }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const filePath = safeTargetFile(resolvedDir, entry.file);
    const bytes = await fs.readFile(filePath);
    return new Response(bytes, {
      status: entry.status ?? 200,
      headers: { 'Content-Type': entry.contentType ?? 'application/octet-stream' },
    });
  };
}

function resolveFetch(fetchImpl, env = process.env) {
  if (typeof fetchImpl === 'function') return fetchImpl;
  if (typeof globalThis.fetch === 'function') return globalThis.fetch;
  throw new Error('No fetch implementation available.');
}

async function fetchWithUserAgent(fetchImpl, url) {
  if (!validatePolyhavenUrl(url)) {
    throw new Error(`Refused URL outside allowed Poly Haven hosts: ${url}`);
  }
  const response = await fetchImpl(url, {
    method: 'GET',
    redirect: 'manual',
    headers: { 'User-Agent': USER_AGENT },
  });
  if (response.url && response.url !== url && !validatePolyhavenUrl(response.url)) {
    throw new Error(`Refused a redirect outside the allowed Poly Haven hosts: ${response.url}`);
  }
  return response;
}

async function fetchJson(fetchImpl, url) {
  const response = await fetchWithUserAgent(fetchImpl, url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${url}`);
  }
  return response.json();
}

export async function searchAssets({ type, category, fetchImpl, env } = {}) {
  if (!ALLOWED_TYPES.has(type)) {
    throw new Error(`Invalid asset type "${type}". Expected hdris, textures, or models.`);
  }
  const activeFetch = resolveFetch(fetchImpl, env);
  const params = new URLSearchParams({ t: type });
  if (typeof category === 'string' && category.length > 0) params.set('c', category);
  const url = `${POLYHAVEN_API_BASE}/assets?${params.toString()}`;
  const data = await fetchJson(activeFetch, url);
  if (!isPlainObject(data)) {
    return { ok: false, error: 'Invalid /assets response from Poly Haven' };
  }

  const assets = Object.entries(data).map(([id, item]) => {
    const record = isPlainObject(item) ? item : {};
    return {
      id,
      name: typeof record.name === 'string' ? record.name : id,
      label: POLYHAVEN_LABEL,
      pageUrl: `https://polyhaven.com/a/${id}`,
      categories: Array.isArray(record.categories) ? record.categories : [],
      tags: Array.isArray(record.tags) ? record.tags : [],
      authors: extractAuthors(record.authors),
    };
  });

  return {
    ok: true,
    label: POLYHAVEN_LABEL,
    type,
    category: category ?? null,
    assets,
  };
}

export async function listAssetFiles({ id, fetchImpl, env } = {}) {
  if (!validateAssetId(id)) {
    return { ok: false, error: `Invalid Poly Haven asset id "${id}". Must match ${ASSET_ID_RE.source}` };
  }
  const activeFetch = resolveFetch(fetchImpl, env);
  const listing = await fetchJson(activeFetch, `${POLYHAVEN_API_BASE}/files/${id}`);
  const kind = detectListingKind(listing);
  const resolutions = availableResolutionsForKind(listing, kind);
  const files = {};
  for (const res of resolutions) {
    files[res] = extractFilesForResolution(listing, kind, res);
  }
  return {
    ok: true,
    id,
    label: POLYHAVEN_LABEL,
    pageUrl: `https://polyhaven.com/a/${id}`,
    kind,
    resolutions,
    files,
  };
}

function formatMegabytes(bytes) {
  return (bytes / (1024 * 1024)).toFixed(2);
}

async function readOrInitManifest(manifestPath) {
  let raw;
  try {
    raw = await fs.readFile(manifestPath, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { schemaVersion: 1, source: POLYHAVEN_LABEL, assets: [] };
    }
    throw err;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Existing manifest is not valid JSON: ${manifestPath}`);
  }
  if (!isPlainObject(parsed) || !Array.isArray(parsed.assets)) {
    throw new Error(`Existing manifest has invalid shape: ${manifestPath}`);
  }
  return {
    schemaVersion: typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1,
    source: POLYHAVEN_LABEL,
    assets: [...parsed.assets],
  };
}

export async function fetchAsset({
  id,
  project,
  resolution,
  explicitResolution = false,
  yes = false,
  fetchImpl,
  env,
} = {}) {
  if (!validateAssetId(id)) {
    return { ok: false, error: `Invalid Poly Haven asset id "${id}". Must match ${ASSET_ID_RE.source}` };
  }
  if (typeof project !== 'string' || !path.isAbsolute(project)) {
    return { ok: false, error: 'An absolute --project directory path is required.' };
  }

  const activeFetch = resolveFetch(fetchImpl, env);
  const listing = await fetchJson(activeFetch, `${POLYHAVEN_API_BASE}/files/${id}`);
  let selection;
  try {
    selection = selectFiles(listing, { resolution, explicitResolution });
  } catch (error) {
    return { ok: false, error: error.message };
  }
  const totalMB = formatMegabytes(selection.totalBytes);

  if (selection.totalBytes > LARGE_DOWNLOAD_BYTES && !yes) {
    return {
      ok: false,
      totalBytes: selection.totalBytes,
      totalMB,
      error: `Total download size is ${totalMB} MB (${selection.totalBytes} bytes), which exceeds 50 MB. Re-run with --yes to confirm.`,
    };
  }

  const basePolyhavenDir = path.join(path.resolve(project), 'media', 'assets', 'polyhaven');
  const assetDir = path.join(basePolyhavenDir, id, selection.resolution);
  const relDir = `media/assets/polyhaven/${id}/${selection.resolution}`;
  const manifestPath = path.join(basePolyhavenDir, 'manifest.json');

  // Verify no target file already exists before downloading any bytes.
  const plannedWrites = [];
  for (const file of selection.files) {
    const dest = safeTargetFile(assetDir, file.relPath);
    try {
      await fs.lstat(dest);
      return {
        ok: false,
        error: `Refused to overwrite existing file: ${relDir}/${file.relPath}`,
      };
    } catch (err) {
      if (!err || err.code !== 'ENOENT') throw err;
    }
    plannedWrites.push({ file, dest });
  }

  // Validate existing manifest before downloading/writing.
  const manifest = await readOrInitManifest(manifestPath);

  // Fetch optional /info/<id> metadata for authors (non-fatal if 404).
  let authors = [];
  const infoRes = await fetchWithUserAgent(activeFetch, `${POLYHAVEN_API_BASE}/info/${id}`);
  if (infoRes.ok) {
    const infoJson = await infoRes.json();
    if (isPlainObject(infoJson)) {
      authors = extractAuthors(infoJson.authors);
    }
  }

  // Download all files into memory and verify MD5 before writing anything to disk.
  const verifiedPayloads = [];
  for (const { file, dest } of plannedWrites) {
    const fileRes = await fetchWithUserAgent(activeFetch, file.url);
    if (!fileRes.ok) {
      return { ok: false, error: `Download failed (${fileRes.status}) for ${file.relPath}` };
    }
    const buf = Buffer.from(await fileRes.arrayBuffer());
    if (Number.isFinite(file.size) && buf.length !== file.size) {
      return { ok: false, error: `Size mismatch for ${file.relPath}: listed ${file.size} bytes, received ${buf.length}` };
    }
    const actualMd5 = createHash('md5').update(buf).digest('hex');
    if (actualMd5 !== file.md5) {
      return {
        ok: false,
        error: `MD5 mismatch for ${file.relPath}: expected ${file.md5}, got ${actualMd5}`,
      };
    }
    const sha256 = createHash('sha256').update(buf).digest('hex');
    verifiedPayloads.push({ file, dest, buf, sha256 });
  }

  const written = [];
  const createdDirs = [];
  const makeDir = async dir => {
    const first = await fs.mkdir(dir, { recursive: true });
    if (first) createdDirs.push(first);
  };
  const manifestFiles = [];
  try {
    await makeDir(assetDir);
    for (const { file, dest, buf } of verifiedPayloads) {
      await makeDir(path.dirname(dest));
      await fs.writeFile(dest, buf, { flag: 'wx' });
      written.push(dest);
    }
  } catch (error) {
    for (const dest of written) await fs.rm(dest, { force: true });
    // Each created entry is the first directory this run made, so its subtree is this run's (a racing user file keeps it).
    for (const dir of createdDirs) await removeEmptyDirs(dir);
    return { ok: false, error: `Write failed, removed the files of this run: ${error.message}` };
  }
  for (const { file, buf, sha256 } of verifiedPayloads) {
    manifestFiles.push({
      name: file.relPath,
      path: `${relDir}/${file.relPath}`,
      bytes: buf.length,
      md5: file.md5,
      sha256,
    });
  }

  const assetRecord = {
    id,
    pageUrl: `https://polyhaven.com/a/${id}`,
    authors,
    kind: selection.kind,
    resolution: selection.resolution,
    licence: 'CC0',
    directory: relDir,
    files: manifestFiles,
  };

  const nextAssets = manifest.assets.filter(a => !(a.id === id && a.resolution === selection.resolution));
  nextAssets.push(assetRecord);
  manifest.assets = nextAssets;
  const manifestTemp = `${manifestPath}.${process.pid}.tmp`;
  await fs.writeFile(manifestTemp, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  await fs.rename(manifestTemp, manifestPath);

  return {
    ok: true,
    id,
    label: POLYHAVEN_LABEL,
    pageUrl: assetRecord.pageUrl,
    kind: selection.kind,
    resolution: selection.resolution,
    totalBytes: selection.totalBytes,
    totalMB,
    authors,
    directory: relDir,
    manifestPath: 'media/assets/polyhaven/manifest.json',
    files: manifestFiles,
  };
}

export const USAGE_TEXT = [
  'Usage:',
  '  node fetch-polyhaven.mjs search --type hdris|textures|models [--category <category>]',
  '  node fetch-polyhaven.mjs files <id>',
  '  node fetch-polyhaven.mjs fetch <id> --project <abs-dir> [--resolution 1k|2k|4k|8k] [--yes]',
  '  node fetch-polyhaven.mjs --help',
].join('\n');

class UsageError extends Error {}

function parseFlags(args, valueFlags, booleanFlags) {
  const opts = {};
  const positional = [];
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (token.startsWith('--')) {
      if (booleanFlags.has(token)) {
        opts[token] = true;
      } else if (valueFlags.has(token)) {
        if (i + 1 >= args.length) throw new UsageError(`Missing value for ${token}`);
        opts[token] = args[i + 1];
        i += 1;
      } else {
        throw new UsageError(`Unknown option: ${token}`);
      }
    } else {
      positional.push(token);
    }
  }
  return { opts, positional };
}

export async function runCli(argv, options = {}) {
  let stdout = '';
  let stderr = '';
  const writeOut = text => {
    stdout += text;
    if (options.stdout) options.stdout(text);
  };
  const writeErr = text => {
    stderr += text;
    if (options.stderr) options.stderr(text);
  };

  if (argv.includes('--help') || argv.includes('-h')) {
    writeOut(`${USAGE_TEXT}\n`);
    return { exitCode: 0, stdout, stderr };
  }

  if (argv.length === 0) {
    writeErr(`${USAGE_TEXT}\n`);
    return { exitCode: 2, stdout, stderr };
  }

  const [command, ...rest] = argv;
  try {
    if (command === 'search') {
      const { opts, positional } = parseFlags(rest, new Set(['--type', '--category']), new Set());
      if (positional.length > 0 || !opts['--type'] || !ALLOWED_TYPES.has(opts['--type'])) {
        writeErr(`${USAGE_TEXT}\n`);
        return { exitCode: 2, stdout, stderr };
      }
      const res = await searchAssets({
        type: opts['--type'],
        category: opts['--category'],
        fetchImpl: options.fetchImpl,
        env: options.env,
      });
      if (!res.ok) {
        writeErr(`${res.error}\n`);
        return { exitCode: 1, stdout, stderr };
      }
      writeOut(`${JSON.stringify(res, null, 2)}\n`);
      return { exitCode: 0, stdout, stderr };
    }

    if (command === 'files') {
      const { positional } = parseFlags(rest, new Set(), new Set());
      if (positional.length !== 1) {
        writeErr(`${USAGE_TEXT}\n`);
        return { exitCode: 2, stdout, stderr };
      }
      const res = await listAssetFiles({
        id: positional[0],
        fetchImpl: options.fetchImpl,
        env: options.env,
      });
      if (!res.ok) {
        writeErr(`${res.error}\n`);
        return { exitCode: 1, stdout, stderr };
      }
      writeOut(`${JSON.stringify(res, null, 2)}\n`);
      return { exitCode: 0, stdout, stderr };
    }

    if (command === 'fetch') {
      const { opts, positional } = parseFlags(
        rest,
        new Set(['--project', '--resolution']),
        new Set(['--yes']),
      );
      if (
        positional.length !== 1
        || !opts['--project']
        || !path.isAbsolute(opts['--project'])
        || (opts['--resolution'] !== undefined && !ALLOWED_RESOLUTIONS.has(opts['--resolution']))
      ) {
        writeErr(`${USAGE_TEXT}\n`);
        return { exitCode: 2, stdout, stderr };
      }
      const hasResolution = opts['--resolution'] !== undefined;
      const res = await fetchAsset({
        id: positional[0],
        project: opts['--project'],
        resolution: opts['--resolution'],
        explicitResolution: hasResolution,
        yes: Boolean(opts['--yes']),
        fetchImpl: options.fetchImpl,
        env: options.env,
      });
      if (!res.ok) {
        writeErr(`${res.error}\n`);
        return { exitCode: 1, stdout, stderr };
      }
      writeOut(`${JSON.stringify(res, null, 2)}\n`);
      return { exitCode: 0, stdout, stderr };
    }

    writeErr(`${USAGE_TEXT}\n`);
    return { exitCode: 2, stdout, stderr };
  } catch (err) {
    if (err instanceof UsageError) {
      writeErr(`${err.message}\n${USAGE_TEXT}\n`);
      return { exitCode: 2, stdout, stderr };
    }
    writeErr(`${err instanceof Error ? err.message : String(err)}\n`);
    return { exitCode: 1, stdout, stderr };
  }
}

function isCli() {
  if (!process.argv[1]) return false;
  try {
    const invoked = fsSync.realpathSync(path.resolve(process.argv[1]));
    const self = fsSync.realpathSync(fileURLToPath(import.meta.url));
    return process.platform === 'win32'
      ? invoked.toLowerCase() === self.toLowerCase()
      : invoked === self;
  } catch {
    return false;
  }
}

if (isCli()) {
  const result = await runCli(process.argv.slice(2), {
    stdout: text => process.stdout.write(text),
    stderr: text => process.stderr.write(text),
  });
  process.exitCode = result.exitCode;
}
