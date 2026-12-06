// The wheel store of the Python tier: listings of the package indexes, the choice of one wheel per locked row, and a download that
// stops only when no bytes arrive (or after one attempt's time), never on a total-time limit per file. Node built-ins only.
import crypto from 'node:crypto';

// ours: no bytes for 5 minutes means the connection is dead; a slow link that keeps sending is never stopped by this.
export const IDLE_MS = 5 * 60 * 1000;
// ours: the whole download step of one setup attempt; a stopped attempt keeps its verified files for a retry.
export const ATTEMPT_MS = 8 * 60 * 60 * 1000;
// ours: the per-file cap when the index lists no size (the largest locked wheel is well below it).
export const FALLBACK_MAX_BYTES = 4 * 1024 ** 3;
// ours: a listing of one package is far smaller than this; a bigger answer is not a listing.
export const LISTING_MAX_BYTES = 32 * 1024 * 1024;
// ours: one constant per host, so the maintainer can overrule a host in one place.
export const PYPI_LISTING = 'https://pypi.org/simple';
export const PYPI_FILES = 'https://files.pythonhosted.org';
export const PYTORCH_FILES = 'https://download-r2.pytorch.org';

const WHEEL = /^([A-Za-z0-9](?:[A-Za-z0-9._]*[A-Za-z0-9])?)-([A-Za-z0-9.!+_]+)(?:-(\d[A-Za-z0-9_.]*))?-([A-Za-z0-9_.]+)-([A-Za-z0-9_.]+)-([A-Za-z0-9_.]+)\.whl$/;
const DEVICE = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

/** The parts of a wheel file name, or null when the name is not a plain wheel name that is safe to write. */
export function parseWheelName(filename) {
  if (typeof filename !== 'string' || filename.length === 0 || filename.length > 255) return null;
  if (/[\\/:\x00-\x1f\x7f]/.test(filename) || filename.includes('..')) return null;
  const m = WHEEL.exec(filename);
  if (!m) return null;
  if (DEVICE.test(filename.split('.')[0]) || DEVICE.test(filename.split('-')[0])) return null;
  return { name: m[1], version: m[2], pythonTags: m[4].split('.'), abiTags: m[5].split('.'), platformTags: m[6].split('.') };
}

/** PEP 503 name: lower case, runs of dash, underscore and dot folded to one dash. */
export const normalizeName = n => String(n).toLowerCase().replace(/[-_.]+/g, '-');

const HEX = /^[0-9a-f]{64}$/i;
const entityDecode = s => s.replace(/&amp;/g, '&');

function fileEntry(filename, href, listingUrl, hash, size, yanked) {
  if (typeof filename !== 'string' || !filename || typeof href !== 'string' || !href) return null;
  let url;
  try { url = new URL(href, listingUrl); } catch { return null; }
  url.hash = '';
  const sha256 = typeof hash === 'string' && HEX.test(hash) ? hash.toLowerCase() : null;
  return { filename, url: url.href, sha256, size: Number.isInteger(size) && size >= 0 ? size : null, yanked: Boolean(yanked) };
}

/** The files of one listing, PEP 691 JSON or PEP 503 HTML. Anything malformed is skipped; this never throws. */
export function parseListing(bytes, listingUrl) {
  try {
    const text = Buffer.from(bytes).toString('utf8').trim();
    const out = [];
    if (text.startsWith('{')) {
      let doc;
      try { doc = JSON.parse(text); } catch { return []; }
      if (!Array.isArray(doc?.files)) return [];
      for (const f of doc.files) {
        if (!f || typeof f !== 'object') continue;
        const e = fileEntry(f.filename, f.url, listingUrl, f.hashes?.sha256, f.size, f.yanked !== undefined && f.yanked !== false && f.yanked !== null);
        if (e) out.push(e);
      }
      return out;
    }
    const anchor = /<a\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/a>/gi;
    for (let m; (m = anchor.exec(text));) {
      const href = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[1]);
      if (!href) continue;
      const raw = entityDecode(href[1] ?? href[2]);
      const hash = /#sha256=([0-9a-fA-F]{64})$/.exec(raw)?.[1] ?? null;
      const yanked = /\bdata-yanked\b/i.test(m[1]);
      const e = fileEntry(entityDecode(m[2].replace(/<[^>]*>/g, '').trim()), raw, listingUrl, hash, null, yanked);
      if (e) out.push(e);
    }
    return out;
  } catch { return []; }
}

/** An error string when a file URL is not a plain https URL on the allowed origin naming the file, else null. */
export function checkFileUrl(url, filename, allowedOrigin) {
  let u;
  try { u = new URL(url); } catch { return 'wheel URL is not a valid URL'; }
  if (u.protocol !== 'https:') return 'wheel URL is not https';
  if (u.origin !== allowedOrigin) return `wheel URL host ${u.host} is not allowed`;
  if (u.username || u.password) return 'wheel URL carries credentials';
  if (u.search !== '' || url.split('#')[0].includes('?')) return 'wheel URL carries a query';
  let last;
  try { last = decodeURIComponent(u.pathname.split('/').pop()); } catch { return 'wheel URL names no valid file'; }
  if (last !== filename) return 'wheel URL does not name the listed file';
  return null;
}

const platformFits = (tag, target, any) => {
  if (tag === 'any') return any ? { glibc: 0 } : null;
  if (target.arch !== 'x86_64') return null;
  if (target.os === 'windows') return tag === 'win_amd64' ? { glibc: 0 } : null;
  if (target.os !== 'linux') return null;
  const fixed = { manylinux1_x86_64: 2.05, manylinux2010_x86_64: 2.12, manylinux2014_x86_64: 2.17 };
  if (Object.hasOwn(fixed, tag)) return { glibc: fixed[tag] };
  const m = /^manylinux_(\d+)_(\d+)_x86_64$/.exec(tag);
  return m ? { glibc: Number(m[1]) + Number(m[2]) / 100 } : null;
};

function rankOf(parsed, target) {
  const minor = Number(String(target.python).split('.')[1]);
  const cp = 'cp3' + minor, py = 'py3' + minor;
  const { pythonTags, abiTags, platformTags } = parsed;
  // the lowest glibc among the file's platform tags that fit (0 for win_amd64 and any), or null when none fits
  const fit = any => {
    let glibc = null;
    for (const tag of platformTags) {
      const r = platformFits(tag, target, any);
      if (r && (glibc === null || r.glibc < glibc)) glibc = r.glibc;
    }
    return glibc;
  };
  if (pythonTags.includes(cp) && abiTags.includes(cp)) { const g = fit(false); if (g !== null) return { rank: 0, glibc: g }; }
  if (abiTags.includes('abi3')) {
    let n = -1;
    for (const t of pythonTags) { const m = /^cp3(\d+)$/.exec(t); if (m && Number(m[1]) <= minor) n = Math.max(n, Number(m[1])); }
    const g = n >= 0 ? fit(false) : null;
    if (g !== null) return { rank: 1 + (minor - n) / 100, glibc: g };
  }
  if (abiTags.includes('none')) {
    if (pythonTags.includes(cp) || pythonTags.includes(py) || pythonTags.includes('py3')) {
      const g = fit(false);
      if (g !== null) return { rank: 2, glibc: g };
      if (platformTags.includes('any')) return { rank: 3, glibc: 0 };
    }
  }
  return null;
}

/** The one wheel of a locked row to download: { file } or { error }. The lock's hash is the authority. */
export function selectWheel(files, row, target) {
  const want = normalizeName(row.name), version = String(row.version).toLowerCase();
  const hashes = new Set((row.sha256 ?? []).map(h => String(h).toLowerCase()));
  const found = [];
  for (const file of files ?? []) {
    const parsed = parseWheelName(file?.filename);
    if (!parsed || normalizeName(parsed.name) !== want || parsed.version.toLowerCase() !== version) continue;
    if (file.yanked || typeof file.sha256 !== 'string' || !hashes.has(file.sha256.toLowerCase())) continue;
    const rank = rankOf(parsed, target);
    if (rank) found.push({ file, rank });
  }
  if (!found.length) return { error: `no wheel of ${row.name} ${row.version} in the listing fits ${target.os}-${target.arch} Python ${target.python} with a hash from the lock` };
  found.sort((a, b) => a.rank.rank - b.rank.rank || a.rank.glibc - b.rank.glibc || (a.file.filename < b.file.filename ? -1 : a.file.filename > b.file.filename ? 1 : 0));
  return { file: found[0].file };
}

const failure = (message, exit) => Object.assign(new Error(message), { exit });

const TIMEOUT = Symbol('timeout');

/**
 * Stream one wheel to `part`, then rename it to `final`. The request and every read are raced against a timer of
 * min(the idle window, the time left to `deadlineAt`); the idle window starts at the request and restarts only with a chunk that
 * holds bytes. A timer win aborts (without waiting for the stream to cancel), deletes the part and throws
 * { stop: 'idle' | 'cap' }; a deadline already passed stops before any request. Too many bytes, a wrong size or a wrong hash is a
 * verification failure (exit 3); a bad status, a short write or any other error is a network failure (exit 4). `recheck` is
 * called right before the part is opened and right before the rename, and throws when the path is no longer safe.
 */
export async function downloadWheel({ url, part, final, sha256, size, maxBytes, deadlineAt, deps, recheck }) {
  const controller = new AbortController();
  const hash = crypto.createHash('sha256');
  const limit = Number.isInteger(size) ? size : maxBytes;
  let out = null, iterator = null, total = 0, lastData = deps.now();
  const dropPart = () => {
    if (out) { try { out.close(); } catch { /* already closed */ } out = null; }
    // a path that is no longer safe is not touched
    try { recheck?.(); } catch { return; }
    try { deps.unlink(part); } catch { /* not there */ }
  };
  const stop = () => Object.assign(new Error('download stopped'), { stop: deps.now() >= deadlineAt ? 'cap' : 'idle' });
  // One wait: the timer is set first, then `start()` is called and raced against it. Nothing is started once the time is up.
  const within = async start => {
    const ms = Math.min(lastData + IDLE_MS - deps.now(), deadlineAt - deps.now());
    if (ms <= 0) throw stop();
    let handle;
    const timeout = new Promise(resolve => { handle = deps.setTimer(() => resolve(TIMEOUT), ms); });
    const started = Promise.resolve().then(start);
    started.catch(() => {});
    try {
      const got = await Promise.race([started, timeout]);
      if (got === TIMEOUT) throw stop();
      return got;
    } finally { deps.clearTimer(handle); }
  };
  try {
    if (deps.now() >= deadlineAt) throw stop();
    const res = await within(() => deps.fetchStream(url, { signal: controller.signal }));
    if (res.status !== 200) throw failure(`download failed: status ${res.status}`, 4);
    recheck?.();
    out = deps.openNew(part);
    iterator = res.body[Symbol.asyncIterator]();
    for (;;) {
      const step = await within(() => iterator.next());
      if (step.done) break;
      const chunk = step.value;
      // an empty chunk is no progress: the idle window keeps running
      if (!chunk.length) continue;
      lastData = deps.now();
      total += chunk.length;
      if (total > limit) throw failure(Number.isInteger(size) ? 'larger than its listed size' : 'larger than the allowed size', 3);
      hash.update(chunk);
      const written = out.write(chunk);
      if (typeof written === 'number' && written < chunk.length) throw failure('short write to the part file', 4);
    }
    out.close(); out = null;
    if (Number.isInteger(size) && total !== size) throw failure(`size ${total} differs from its listed size ${size}`, 3);
    const digest = hash.digest('hex');
    if (digest !== String(sha256).toLowerCase()) throw failure('hash differs from the lock', 3);
    recheck?.();
    deps.rename(part, final);
    return { bytes: total, sha256: digest };
  } catch (err) {
    controller.abort();
    // not awaited: a stream that never cancels must not hold the stop back
    try { iterator?.return?.()?.catch?.(() => {}); } catch { /* ignored */ }
    dropPart();
    if (err?.stop || err?.exit) throw err;
    throw failure(`download failed: ${err?.message ?? 'error'}`, 4);
  }
}
