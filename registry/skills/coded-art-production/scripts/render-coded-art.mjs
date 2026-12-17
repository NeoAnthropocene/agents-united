// Coded art to PNG: renders one SVG, HTML or fragment-shader source at exact sizes and times, in a local headless browser, and writes a receipt.
// It installs nothing, reaches no network address and never overwrites a file.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HELP = `Usage:
  node render-coded-art.mjs setup --project <absolute folder>
  node render-coded-art.mjs render --project <absolute folder> --source <relative .svg|.html|.glsl|.frag> --sizes <WxH[,WxH...]> --out-dir <relative folder>
       [--times <seconds[,seconds...]>] [--set <uniform=number[:number...]>]... [--transparent] [--graphics auto|opengl|default] [--browser <absolute executable>]

setup writes media/coded-art/package.json (the pinned Playwright) and installs nothing.
render needs Node 24 or newer and that Playwright (or the one in media/native), with a browser. It writes one PNG for each size and time, and <name>.receipt.json.
Exit code: 0 rendered, 1 refused or failed, 2 usage error, 3 rendered, but a check found a likely defect (read "warnings").`;

export const PLAYWRIGHT_VERSION = '1.62.1';
const SHADER = new Set(['.glsl', '.frag']);
const MIME = { '.html': 'text/html', '.svg': 'image/svg+xml', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const ORIGIN = 'http://coded-art.invalid'; // Never resolved: every request is answered from the project folder or refused.
const MAX_SIDE = 8192;
const MAX_PIXELS = 40_000_000;
const TILE = 256;
const WAIT_MS = 30_000;
const PREPARE_MS = 60_000;
const PAGE_MS = 60_000;
const FRAME_MS = 180_000;
const GRAPHICS = ['auto', 'opengl', 'default'];
const scriptDir = path.dirname(fileURLToPath(import.meta.url));

export class UsageError extends Error {}
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
const posix = p => p.split(path.sep).join('/');

/** A project-relative path with forward slashes and no hidden or parent part. */
function relativePath(value, what) {
  if (typeof value !== 'string' || !value || path.isAbsolute(value) || /[\\:\u0000-\u001f]/.test(value) || value.split('/').some(p => !p || p.startsWith('.'))) {
    throw new UsageError(`${what} must be a project-relative path with forward slashes and no hidden or ".." part.`);
  }
  return value;
}

const contains = (root, file) => {
  const rel = path.relative(root, file);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

/** The media type of a path a page may read: the source's own folder and media/assets, known types, nothing hidden. */
export function readableType(relative, base) {
  const type = MIME[path.posix.extname(relative).toLowerCase()];
  const folder = base === '.' || relative.startsWith(`${base}/`) || relative.startsWith('media/assets/');
  return folder && !relative.includes('\\') && !relative.split('/').some(part => !part || part.startsWith('.')) ? type : undefined;
}

/** The real file behind a readable path. A link is judged by where it ends, so it cannot reach a hidden file or another folder. */
export async function readableFile(root, relative, base) {
  if (!readableType(relative, base)) throw new Error(`${relative} is not readable from ${base}.`);
  const file = await fs.realpath(path.join(root, relative));
  if (!contains(root, file) || !readableType(posix(path.relative(root, file)), base)) throw new Error(`${relative} is a link to a place that is not allowed.`);
  return file;
}

/** Make a folder inside the project, one part at a time, so that nothing is ever created behind a link that leaves it. */
export async function ensureFolder(root, relative) {
  let folder = root;
  for (const part of relative.split('/')) {
    const next = path.join(folder, part);
    await fs.mkdir(next).catch(error => { if (error.code !== 'EEXIST') throw error; });
    folder = await fs.realpath(next);
    if (!contains(root, folder)) throw new Error(`${relative} leaves the project folder.`);
  }
  return folder;
}

export function parseSizes(text) {
  const sizes = String(text).split(',').map(part => {
    const match = /^(\d{1,5})x(\d{1,5})$/.exec(part.trim());
    const [width, height] = match ? [Number(match[1]), Number(match[2])] : [0, 0];
    if (width < 16 || height < 16 || width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) {
      throw new UsageError(`Size "${part}" is not WxH between 16 and ${MAX_SIDE} pixels a side and ${MAX_PIXELS / 1e6} megapixels.`);
    }
    return { width, height };
  });
  if (new Set(sizes.map(s => `${s.width}x${s.height}`)).size !== sizes.length) throw new UsageError('A size is given twice.');
  return sizes;
}

export function parseTimes(text) {
  const times = String(text).split(',').map(part => {
    const value = Number(part);
    if (!part.trim() || !Number.isFinite(value) || value < 0 || value > 3600) throw new UsageError(`Time "${part}" is not a number of seconds from 0 to 3600.`);
    return value;
  });
  if (new Set(times).size !== times.length) throw new UsageError('A time is given twice.');
  return times;
}

export function parseUniforms(list) {
  const uniforms = {};
  for (const item of list) {
    const match = /^([A-Za-z_]\w*)=(-?[\d.]+(?:e-?\d+)?(?::-?[\d.]+(?:e-?\d+)?){0,3})$/i.exec(item);
    const values = match ? match[2].split(':').map(Number) : [];
    if (!match || values.some(v => !Number.isFinite(v))) throw new UsageError(`--set "${item}" is not uniform=number or uniform=number:number.`);
    if (match[1] in uniforms) throw new UsageError(`--set ${match[1]} is given twice.`);
    uniforms[match[1]] = values.length === 1 ? values[0] : values;
  }
  return uniforms;
}

/** What an SVG asks for from outside itself. As a picture file it cannot load any of it, so each is a missing part. */
export function outsideReferences(svg) {
  const found = new Set();
  for (const [, , value] of svg.matchAll(/\b(?:xlink:)?href\s*=\s*(["'])(.*?)\1/gi)) if (!/^\s*(#|data:)/i.test(value)) found.add(value.trim());
  for (const [, , value] of svg.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) if (!/^\s*(#|data:|&quot;#)/i.test(value)) found.add(value.trim());
  for (const [, value] of svg.matchAll(/@import\s+(?:url\()?\s*["']?([^"');]+)/gi)) found.add(value.trim());
  return [...found];
}

export function svgRatio(svg) {
  const tag = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? '';
  const box = /\bviewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(tag);
  if (box) return Number(box[1]) / Number(box[2]);
  const side = name => Number(new RegExp(`\\b${name}\\s*=\\s*["']\\s*([\\d.]+)(?:px)?\\s*["']`, 'i').exec(tag)?.[1]);
  return side('width') / side('height') || undefined;
}

/** A picture that is one flat colour, or almost only black or white, is usually a failed render. */
export function pictureWarnings({ distinct, black, white, transparent }) {
  if (transparent >= 0.999) return ['the picture is fully transparent'];
  if (distinct + (transparent > 0 ? 1 : 0) <= 1) return ['the picture is one flat colour'];
  const out = [];
  if (black > 0.98) out.push(`${Math.round(black * 100)}% of the picture is black`);
  if (white > 0.98) out.push(`${Math.round(white * 100)}% of the picture is white`);
  return out;
}

/** Estimate the ground from pixels between and around the letters. A minority of ink or stray marks should not move it. */
function contrast(colour, samples) {
  if (!colour || samples.length < 8) return;
  const ground = [0, 1, 2].map(i => samples.map(rgb => rgb[i]).sort((a, b) => a - b)[Math.floor(samples.length / 2)]);
  const close = samples.filter(rgb => ground.every((value, i) => Math.abs(value - rgb[i]) <= 20));
  if (close.length < samples.length * 0.65) return;

  const luminance = rgb => {
    const [r, g, b] = rgb.map(value => value / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ink = ground.map((value, i) => value + (colour[i] - value) * colour[3]);
  const a = luminance(ink);
  const b = luminance(ground);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function wordWarnings(file, short, lines) {
  const warnings = [];
  const count = { size: 0, contrast: 0, edge: 0 };
  const px = value => `${Number(value.toFixed(2))} px`;
  for (const runs of lines) {
    const text = runs.map(run => run.text).join('').trim().replace(/\s+/g, ' ');
    const size = Math.min(...runs.map(run => run.size));
    const edge = Math.min(...runs.map(run => run.edge));
    const cut = runs.some(run => run.cut);
    const warn = (kind, message) => {
      if (count[kind]++ < 5) warnings.push(`${file}: the text "${Array.from(text).slice(0, 60).join('')}" ${message}.`);
    };
    if (size < short / 24) warn('size', `has a font size of ${px(size)}, below the minimum of ${px(short / 24)}`);
    for (const run of runs) {
      const limit = run.size >= short / 12 ? 3 : 4.5;
      const ratio = contrast(run.colour, run.samples);
      if (ratio < limit) {
        warn('contrast', `has a contrast of ${ratio.toFixed(2)}:1, below the minimum of ${limit}:1`);
        break;
      }
    }
    if (edge < short / 27) {
      const distance = edge < 0 ? `${px(-edge)} beyond the edge` : `${px(edge)} from the edge`;
      warn('edge', `is ${cut ? 'partly or fully outside the picture, ' : ''}${distance}, and needs ${px(short / 27)} of clearance`);
    }
  }
  return warnings;
}

async function loadPlaywright(project) {
  for (const folder of ['media/coded-art', 'media/native']) {
    try {
      const require = createRequire(path.join(project, folder, 'package.json'));
      return { chromium: require('playwright').chromium, version: require('playwright/package.json').version, folder };
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error;
    }
  }
  throw new Error(`Playwright is not installed in media/coded-art or media/native. After the user agrees: run "setup", then "npm install" in media/coded-art, and either "npx playwright install chromium" there or pass --browser.`);
}

export async function setup(project) {
  const folder = await ensureFolder(await fs.realpath(project), 'media/coded-art');
  const file = path.join(folder, 'package.json');
  await fs.writeFile(file, `${JSON.stringify({ name: 'agency-coded-art', private: true, type: 'module', devDependencies: { playwright: PLAYWRIGHT_VERSION } }, null, 2)}\n`, { flag: 'wx' });
  return { ok: true, wrote: 'media/coded-art/package.json', next: 'npm install in media/coded-art, after the user agrees' };
}

/** A browser that can always be ended: a page or a graphics driver that hangs cannot answer a polite close. */
async function openBrowser({ chromium, executablePath, opengl }) {
  const server = await chromium.launchServer({
    headless: true, ...(executablePath ? { executablePath } : {}),
    args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--host-resolver-rules=MAP * ~NOTFOUND', '--dns-prefetch-disable',
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp', // Page compositing on OpenGL crashed the graphics process of headless Chrome after one picture; a shader does not need it.
      ...(opengl ? ['--use-angle=gl', '--disable-gpu-compositing'] : [])],
  });
  try {
    const browser = await chromium.connect(server.wsEndpoint());
    return {
      browser, end: () => server.kill(),
      async within(promise, ms, what) {
        let timer;
        const late = new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(Object.assign(new Error(`${what} took longer than ${ms / 1000} seconds and was stopped.`), { late: true }));
            server.kill().catch(() => {});
          }, ms);
        });
        promise.catch(() => {}); // It fails when the browser ends; the deadline is the error that counts.
        return Promise.race([promise, late]).finally(() => clearTimeout(timer));
      },
    };
  } catch (error) {
    await server.kill();
    throw error;
  }
}

/** A context whose pages can read the source's folder and media/assets, and nothing else on this computer or any network. */
async function closedContext({ browser, root, base, size, refused }) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: 'light', reducedMotion: 'no-preference' });
  context.setDefaultTimeout(WAIT_MS);
  await context.addInitScript(() => {
    for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport']) delete globalThis[name];
  });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    let relative = '';
    try { relative = decodeURIComponent(url.pathname).slice(1); } catch { /* refused below */ }
    if (url.origin === ORIGIN && relative === '__blank') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body style="margin:0"></body></html>' });
    if (url.origin !== ORIGIN || !readableType(relative, base)) {
      refused.add(url.origin === ORIGIN ? relative : url.origin + url.pathname);
      return route.abort();
    }
    try {
      const body = await fs.readFile(await readableFile(root, relative, base));
      return await route.fulfill({ contentType: readableType(relative, base), headers: { 'content-security-policy': "worker-src 'none'" }, body });
    } catch {
      refused.add(`${relative} (not found or not allowed)`);
      return route.abort();
    }
  });
  await context.routeWebSocket(/.*/, socket => { refused.add(socket.url()); socket.close(); });
  return context;
}

/** Compile the shader on the first graphics path that works, and leave its page open. */
async function openShader({ text, uniforms, graphics, launch, context }) {
  const host = await fs.readFile(path.join(scriptDir, 'shader-host.js'), 'utf8');
  // On Windows the browser's default sends a shader through the Direct3D compiler, which took minutes for studies that OpenGL compiled in two seconds.
  const order = graphics === 'auto' ? (process.platform === 'win32' ? ['opengl', 'default'] : ['default']) : [graphics];
  for (const [index, name] of order.entries()) {
    const session = await openBrowser({ ...launch, opengl: name === 'opengl' });
    try {
      const started = performance.now();
      const { page, shader } = await session.within((async () => {
        const page = await (await context(session.browser)).newPage();
        await page.goto(`${ORIGIN}/__blank`);
        await page.addScriptTag({ content: host });
        const shader = await page.evaluate(({ text, uniforms }) => {
          const canvas = document.createElement('canvas');
          window.codedArt = { ...createShaderHost(canvas, text, { uniforms }), canvas };
          return { form: window.codedArt.form, renderer: window.codedArt.renderer, unsetUniforms: window.codedArt.unsetUniforms };
        }, { text, uniforms });
        return { page, shader };
      })(), PREPARE_MS, 'Compiling the shader');
      return { session, page, shader: { ...shader, graphics: name, compileMs: Math.round(performance.now() - started) } };
    } catch (error) {
      await session.end();
      // Only a graphics path that gave no answer is worth a second try: a message about the source is the same everywhere.
      const noAnswer = error.late || /no compiler message|no linker message|no WebGL2 context|has been closed|Browser closed/.test(error.message);
      if (!noAnswer || index === order.length - 1) throw error;
    }
  }
  throw new Error('No graphics path was tried.');
}

async function settlePage(page, seconds) {
  await page.evaluate(async time => {
    await document.fonts.ready;
    for (const image of document.images) await image.decode().catch(() => {});
    if (window.motion?.ready) {
      await window.motion.ready;
      await window.motion.seek(time);
    }
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = time * 1000;
    }
  }, seconds);
}

/** Measure a standalone SVG as a document only after the image is saved. No source script or outside resource may run here. */
async function measureSvg(browser, text, output, png) {
  const { width, height } = output;
  const context = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: false, offline: true, serviceWorkers: 'block' });
  try {
    const url = `${ORIGIN}/measure.svg`;
    await context.route('**/*', route => route.request().url() === url ? route.fulfill({
      contentType: 'image/svg+xml', body: text,
      headers: { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline' data:; font-src data:; img-src data:" },
    }) : route.abort());
    const page = await context.newPage();
    await page.goto(url, { timeout: WAIT_MS });
    return await page.evaluate(measureWords, png.toString('base64'));
  } finally {
    await context.close();
  }
}

/** Runs in Chromium. Use ranges for line boxes and the saved pixels for the ground, including artwork behind the words. */
async function measureWords(base64) {
  const root = document.documentElement;
  const standalone = root instanceof SVGSVGElement;
  let dx = 0;
  let dy = 0;
  if (standalone) {
    // Match object-fit:contain, including the empty strip on each side of a different-shaped picture.
    const box = root.viewBox.baseVal;
    const fixed = root.width.baseVal.unitType !== 2 && root.height.baseVal.unitType !== 2;
    const width = fixed ? root.width.baseVal.value : box.width;
    const height = fixed ? root.height.baseVal.value : box.height;
    if (width && height) {
      const scale = Math.min(innerWidth / width, innerHeight / height);
      dx = (innerWidth - width * scale) / 2;
      dy = (innerHeight - height * scale) / 2;
      if (!box.width) root.setAttribute('viewBox', `0 0 ${width} ${height}`);
      root.style.setProperty('width', `${width * scale}px`, 'important');
      root.style.setProperty('height', `${height * scale}px`, 'important');
    }
    root.getBoundingClientRect();
    await document.fonts.ready;
  }
  const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type: 'image/png' }));
  const brush = new OffscreenCanvas(25, 13).getContext('2d', { willReadFrequently: true });
  brush.imageSmoothingEnabled = false;
  function ground(x, y, width, height) {
    const pad = height * 0.1;
    brush.clearRect(0, 0, 25, 13);
    brush.drawImage(bitmap, x - pad, y - pad, width + 2 * pad, height + 2 * pad, 0, 0, 25, 13);
    const { data } = brush.getImageData(0, 0, 25, 13);
    const samples = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 255) samples.push([data[i], data[i + 1], data[i + 2]]);
    }
    return samples.length > 25 * 13 / 2 ? samples : [];
  }

  /** The empty part of the line box above and below the letters, in picture pixels: a box can reach the edge while its letters do not. */
  function air(text, { font, upright, scale }) {
    if (!upright) return { top: 0, bottom: 0 };
    brush.font = font;
    const m = brush.measureText(text);
    return {
      top: Math.max(0, m.fontBoundingBoxAscent - m.actualBoundingBoxAscent) * scale,
      bottom: Math.max(0, m.fontBoundingBoxDescent - m.actualBoundingBoxDescent) * scale,
    };
  }

  function lettering(element) {
    const found = colouring(element);
    if (!found) return;
    const style = getComputedStyle(element);
    const { matrix, scale, ...ink } = found;
    const upright = Math.abs(matrix.b) < 1e-3 && Math.abs(matrix.c) < 1e-3 && matrix.a > 0 && matrix.d > 0;
    return { ...ink, face: { font: `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`, upright, scale } };
  }

  function colouring(element) {
    const style = getComputedStyle(element);
    if (style.visibility !== 'visible') return;
    const svg = element instanceof SVGElement && element.closest('text');
    let opacity = 1;
    let matrix = new DOMMatrix();
    for (let parent = element; parent; parent = parent.parentElement) {
      const css = getComputedStyle(parent);
      if (css.display === 'none' || css.contentVisibility === 'hidden') return;
      opacity *= Number(css.opacity);
      if (svg) continue;
      if (css.transform !== 'none') matrix.preMultiplySelf(new DOMMatrix(css.transform));
      if (css.scale !== 'none') {
        const [x, y = x] = css.scale.split(' ').map(Number);
        matrix.preMultiplySelf(new DOMMatrix().scale(x, y));
      }
    }
    if (!opacity) return;
    // The length of the transformed font's vertical axis survives rotations, unlike the height of a bounding rectangle.
    if (svg) matrix = svg.getScreenCTM();
    const scale = Math.hypot(matrix.c, matrix.d) * (svg ? 1 : element.currentCSSZoom || 1);
    const size = parseFloat(style.fontSize) * scale;
    if (!size) return;
    const paint = svg ? style.fill : style.webkitTextFillColor || style.color;
    const stroke = svg && style.stroke !== 'none' && parseFloat(style.strokeWidth) && Number(style.strokeOpacity);
    if (paint === 'none' || (svg && !Number(style.fillOpacity))) return stroke ? { size, matrix, scale } : undefined;
    if (paint.startsWith('url(')) return { size, matrix, scale };
    brush.clearRect(0, 0, 1, 1);
    brush.fillStyle = paint;
    brush.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = brush.getImageData(0, 0, 1, 1).data;
    const alpha = opacity * (svg ? Number(style.fillOpacity) : 1) * a / 255;
    if (!alpha) return stroke ? { size, matrix, scale } : undefined;
    return { size, matrix, scale, colour: [r, g, b, alpha] };
  }

  const lines = [];
  let previous;
  let space = false;
  const walker = document.createTreeWalker(document.body || root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const element = node.parentElement;
    if (element.closest('defs,script,style,title,desc,[aria-hidden="true"]')) continue;
    if (!node.data.trim()) {
      space = true;
      continue;
    }
    if (element instanceof SVGElement && !element.closest('text')) continue;
    const found = lettering(element);
    if (!found) continue;
    let block = element.closest('text') || element;
    while (block.parentElement && !(block instanceof SVGElement) && getComputedStyle(block).display === 'inline') block = block.parentElement;
    const range = document.createRange();
    range.selectNodeContents(node);
    // Find the last character on each wrapped line without measuring every character of a long paragraph.
    for (let start = 0; start < node.length;) {
      range.setStart(node, start);
      range.setEnd(node, node.length);
      let end = node.length;
      if (range.getClientRects().length > 1) {
        let low = start + 1;
        while (low < end) {
          const mid = Math.ceil((low + end) / 2);
          range.setEnd(node, mid);
          if (range.getClientRects().length > 1) end = mid - 1;
          else low = mid;
        }
        range.setEnd(node, end);
      }
      const text = node.data.slice(start, end);
      start = end;
      // Chromium's range ignores the squeeze of textLength; the box of the element has it.
      const rect = (element.closest('[textLength]') || range).getBoundingClientRect();
      if (!text.trim() || !rect.width || !rect.height) continue;
      const x = rect.left + dx;
      const y = rect.top + dy;
      const { face, ...ink } = found;
      const gap = air(text, face);
      const edge = Math.min(x, y + gap.top, innerWidth - x - rect.width, innerHeight - y - rect.height + gap.bottom);
      // Adjacent spans can change the font or colour halfway through one line.
      const last = previous?.rect;
      const sameLine = previous?.block === block &&
        Math.min(last.bottom, rect.bottom) - Math.max(last.top, rect.top) > Math.min(last.height, rect.height) / 2;
      if (!sameLine) lines.push([]);
      const samples = ink.colour ? ground(x, y, rect.width, rect.height) : [];
      lines.at(-1).push({ text: space ? ' ' + text : text, ...ink, edge, cut: !standalone && edge < -1, samples });
      previous = { block, rect };
      space = false;
    }
  }
  bitmap.close();
  return lines;
}

async function checkWords(page, output, png, svg) {
  try {
    const lines = svg === undefined
      ? await page.evaluate(measureWords, png.toString('base64'))
      : await measureSvg(page.context().browser(), svg, output, png);
    return wordWarnings(output.file, Math.min(output.width, output.height), lines);
  } catch {
    return [`${output.file}: the words were not checked.`];
  }
}

async function pictureStats(page, png) {
  return page.evaluate(async base64 => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type: 'image/png' }));
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const colours = new Set();
    let black = 0; let white = 0; let clear = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) { clear += 1; continue; }
      if (colours.size < 1024) colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      if (Math.max(data[i], data[i + 1], data[i + 2]) < 5) black += 1;
      else if (Math.min(data[i], data[i + 1], data[i + 2]) > 250) white += 1;
    }
    const total = data.length / 4;
    return { width: bitmap.width, height: bitmap.height, distinct: colours.size, black: black / total, white: white / total, transparent: clear / total };
  }, png.toString('base64'));
}

const drawers = {
  async shader({ page, output }) {
    const data = await page.evaluate(({ time, width, height, tile }) => {
      window.codedArt.draw(time, width, height, tile);
      return window.codedArt.canvas.toDataURL('image/png');
    }, { ...output, tile: TILE });
    return { png: Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'), warnings: [] };
  },
  async svg({ page, output, text, transparent }) {
    const { width, height } = output;
    await page.evaluate(async svg => {
      const image = new Image();
      image.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      image.style.cssText = 'display:block;width:100vw;height:100vh;object-fit:contain';
      await image.decode().catch(() => { throw new Error('The browser cannot read this SVG: it is not well-formed.'); });
      document.body.replaceChildren(image);
    }, text);
    const ratio = svgRatio(text);
    const other = ratio && Math.abs(ratio / (width / height) - 1) > 0.01;
    const png = await page.screenshot({ omitBackground: transparent, timeout: WAIT_MS });
    const warnings = other ? [`${width}x${height} is not the shape of the SVG (its viewBox is ${ratio.toFixed(3)}:1): the rest of the canvas is empty`] : [];
    warnings.push(...await checkWords(page, output, png, text));
    return { png, warnings };
  },
  async html({ page, output, transparent }) {
    await settlePage(page, output.time);
    const { x, y } = await page.evaluate(() => ({
      x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight,
    }));
    const png = await page.screenshot({ omitBackground: transparent, timeout: WAIT_MS });
    const warnings = x > 1 || y > 1 ? [`${output.file}: the page is ${Math.max(0, x)} px wider and ${Math.max(0, y)} px taller than the picture, and that part is cut`] : [];
    warnings.push(...await checkWords(page, output, png));
    return { png, warnings };
  },
};

export async function render({ project, source, sizes, times = [0], uniforms = {}, outDir, transparent = false, graphics = 'auto', browser: executablePath }) {
  relativePath(source, '--source');
  relativePath(outDir, '--out-dir');
  const extension = path.posix.extname(source).toLowerCase();
  const kind = SHADER.has(extension) ? 'shader' : extension === '.svg' ? 'svg' : extension === '.html' ? 'html' : undefined;
  if (!kind) throw new UsageError('--source must be a .svg, .html, .glsl or .frag file.');
  if (kind !== 'shader' && (Object.keys(uniforms).length || graphics !== 'auto')) throw new UsageError('--set and --graphics are only for a shader.');
  if (kind === 'shader' && transparent) throw new UsageError('--transparent is not for a shader: its picture is opaque.');
  if (kind === 'svg' && times.some(t => t !== 0)) throw new UsageError('An SVG is drawn as a still picture: --times is for HTML and shaders.');

  const root = await fs.realpath(project);
  const base = path.posix.dirname(source);
  const sourceFile = await fs.realpath(path.join(root, source));
  const sourceRelative = posix(path.relative(root, sourceFile));
  if (!contains(root, sourceFile) || sourceRelative.split('/').some(part => part.startsWith('.')) || path.extname(sourceFile).toLowerCase() !== extension) throw new Error(`${source} is a link to a place that is not allowed.`);
  const text = await fs.readFile(sourceFile, 'utf8');
  const warnings = [];
  if (kind === 'svg') for (const reference of outsideReferences(text)) warnings.push(`the SVG points outside itself and that part is missing: ${reference.slice(0, 120)}`);

  const stem = path.posix.basename(source, path.posix.extname(source));
  const outputs = sizes.flatMap(size => times.map(time => ({ ...size, time, file: `${stem}-${size.width}x${size.height}${times.length > 1 || time ? `-t${String(time).replace('.', '_')}` : ''}.png` })));
  const receiptName = `${stem}.receipt.json`;
  const target = await ensureFolder(root, outDir);
  for (const name of [...outputs.map(o => o.file), receiptName]) {
    if (await fs.lstat(path.join(target, name)).then(() => true, () => false)) throw new Error(`${posix(path.join(outDir, name))} exists. Nothing is overwritten: use a new --out-dir.`);
  }
  // The folder is checked again before each write, because a render can take minutes.
  const write = async (name, data) => fs.writeFile(path.join(await ensureFolder(root, outDir), name), data, { flag: 'wx' });

  const { chromium, version, folder } = await loadPlaywright(root);
  const refused = new Set();
  const context = (browser, size = sizes[0]) => closedContext({ browser, root, base, size, refused });
  const launch = { chromium, executablePath };
  const opened = kind === 'shader' ? await openShader({ text, uniforms, graphics, launch, context }) : { session: await openBrowser(launch) };
  const { session, shader } = opened;
  const results = [];
  const pageErrors = [];
  const openPage = async ({ width, height }) => {
    const page = await (await context(session.browser, { width, height })).newPage();
    page.on('pageerror', error => pageErrors.push(String(error)));
    await page.goto(kind === 'html' ? `${ORIGIN}/${source.split('/').map(encodeURIComponent).join('/')}` : `${ORIGIN}/__blank`, { waitUntil: 'load' });
    return page;
  };
  try {
    for (const output of outputs) {
      const { width, height, time, file } = output;
      const started = performance.now();
      const { png, stats, found } = await session.within((async () => {
        // A page is opened for each picture, so that a page drawn once on load is drawn for this size.
        const page = opened.page ?? await openPage(output);
        const drawn = await drawers[kind]({ page, output, text, transparent });
        const stats = await pictureStats(page, drawn.png);
        if (!opened.page) await page.context().close();
        return { png: drawn.png, stats, found: drawn.warnings };
      })(), kind === 'shader' ? FRAME_MS : PAGE_MS, file);
      if (pageErrors.length) throw new Error(`The page failed: ${pageErrors.join('; ')}`);
      if (stats.width !== width || stats.height !== height) throw new Error(`${file} came out ${stats.width}x${stats.height}.`);
      warnings.push(...found, ...pictureWarnings(stats).map(warning => `${file}: ${warning}`));
      await write(file, png);
      results.push({ file: posix(path.join(outDir, file)), width, height, timeSeconds: time, bytes: png.length, sha256: sha256(png), renderMs: Math.round(performance.now() - started) });
    }
    for (const request of refused) warnings.push(`the source asked for something that is not in its folder or media/assets, and it was refused: ${request.slice(0, 160)}`);
    const left = shader?.unsetUniforms ?? [];
    await write(receiptName, `${JSON.stringify({
      schema: 'coded-art-receipt/1', kind, source, sourceSha256: sha256(text), outputs: results,
      ...(shader ? { shader: { form: shader.form, uniforms, uniformsLeftAtZero: left, graphics: shader.graphics, renderer: shader.renderer, compileMs: shader.compileMs } } : {}),
      runtime: { playwright: version, from: folder, browser: session.browser.version() },
      warnings, visualReview: 'unverified',
    }, null, 2)}\n`);
    return { ok: true, receipt: posix(path.join(outDir, receiptName)), outputs: results, ...(left.length ? { uniformsLeftAtZero: left } : {}), warnings };
  } finally {
    await session.end();
  }
}

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command !== 'setup' && command !== 'render') throw new UsageError(`Unknown command "${command}".`);
  const options = { set: [] };
  const allowed = new Set(command === 'setup' ? ['project'] : ['project', 'source', 'sizes', 'times', 'set', 'out-dir', 'graphics', 'browser']);
  for (let i = 0; i < rest.length; i += 1) {
    const name = rest[i].replace(/^--/, '');
    if (rest[i] === '--transparent' && command === 'render' && !options.transparent) {
      options.transparent = true;
      continue;
    }
    const value = rest[i + 1];
    if (rest[i] !== `--${name}` || !allowed.has(name) || value === undefined || value.startsWith('--')) throw new UsageError(`Option "${rest[i]}" is unknown or has no value.`);
    if (name === 'set') options.set.push(value);
    else if (name in options) throw new UsageError(`--${name} is given twice.`);
    else options[name] = value;
    i += 1;
  }
  if (!options.project || !path.isAbsolute(options.project)) throw new UsageError('--project must be an absolute folder.');
  if (command === 'setup') return { command, project: options.project };
  for (const name of ['source', 'sizes', 'out-dir']) if (!options[name]) throw new UsageError(`--${name} is missing.`);
  if (options.browser && !path.isAbsolute(options.browser)) throw new UsageError('--browser must be an absolute path.');
  if (options.graphics && !GRAPHICS.includes(options.graphics)) throw new UsageError(`--graphics is one of ${GRAPHICS.join(', ')}.`);
  return {
    command, project: options.project, source: options.source, sizes: parseSizes(options.sizes), times: parseTimes(options.times ?? '0'),
    uniforms: parseUniforms(options.set), outDir: options['out-dir'], transparent: options.transparent === true, graphics: options.graphics ?? 'auto', browser: options.browser,
  };
}

async function main(argv) {
  if (!argv.length || argv.includes('--help')) {
    console.log(HELP);
    return 0;
  }
  try {
    const { command, ...options } = parseArgs(argv);
    const result = command === 'setup' ? await setup(options.project) : await render(options);
    console.log(JSON.stringify(result, null, 2));
    return result.warnings?.length ? 3 : 0;
  } catch (error) {
    // A failure inside the page arrives with Playwright's prefix and the page's own stack: only the message helps the reader.
    const message = error.message.replace(/^page\.\w+: (?:Error: )?/, '').replace(/\n(?:\s+at |Call log:)[\s\S]*$/, '');
    console.error(error.code === 'EEXIST' ? `${path.basename(error.path ?? 'The file')} exists and is kept.` : message);
    return error instanceof UsageError ? 2 : 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(await fs.realpath(process.argv[1]).catch(() => process.argv[1])).href) process.exitCode = await main(process.argv.slice(2));
