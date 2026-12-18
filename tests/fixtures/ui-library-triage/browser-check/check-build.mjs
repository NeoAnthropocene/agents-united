// Builds the scratch app once per library route, alone, so no chunk is shared with another library.
// Records build result, server-rendered text and the JavaScript and CSS added on top of the empty page (gzip).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';

const [, , app, outFile, ...only] = process.argv;
const dir = path.join(app, 'app');
const store = path.join(app, '.routes');
const next = path.join(app, 'node_modules', 'next', 'dist', 'bin', 'next');
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };

// Move every route out of app/ once; later runs find them in .routes.
fs.mkdirSync(store, { recursive: true });
for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  if (fs.existsSync(path.join(store, entry.name))) fs.rmSync(path.join(dir, entry.name), { recursive: true, force: true });
  else fs.renameSync(path.join(dir, entry.name), path.join(store, entry.name));
}
const routes = fs.readdirSync(store).filter(name => !only.length || only.includes(name)).sort();

const gzip = file => zlib.gzipSync(fs.readFileSync(file), { level: 9 }).length;
function assets(html) {
  const js = [...html.matchAll(/<script\b[^>]*>/g)].map(m => m[0]).filter(tag => !/nomodule/i.test(tag))
    .map(tag => /\bsrc="([^"]+)"/.exec(tag)?.[1]).filter(Boolean);
  const css = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map(m => /href="([^"]+)"/.exec(m[0])?.[1]).filter(Boolean);
  const size = list => [...new Set(list)].reduce((sum, url) => sum + gzip(path.join(app, '.next', url.split('?')[0].replace(/^\/_next\//, ''))), 0);
  return { js: size(js), css: size(css), files: new Set(js).size };
}
const text = html => (/<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? '').replace(/<(script|style|template)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const results = [];
for (const route of routes) {
  const target = path.join(dir, route);
  fs.cpSync(path.join(store, route), target, { recursive: true });
  fs.rmSync(path.join(app, '.next'), { recursive: true, force: true });
  const run = spawnSync(process.execPath, [next, 'build'], { cwd: app, env, encoding: 'utf8', timeout: 300000 });
  const log = `${run.stdout}\n${run.stderr}`;
  const result = { route, build: run.status === 0 ? 'ok' : `exit ${run.status}`, warnings: log.split('\n').filter(l => /warn|⚠/i.test(l)).slice(0, 5) };
  if (run.status !== 0) result.error = log.split('\n').filter(l => /error|failed|cannot|not /i.test(l)).slice(0, 12);
  const htmlFile = path.join(app, '.next', 'server', 'app', `${route}.html`);
  if (run.status === 0 && fs.existsSync(htmlFile)) {
    const html = fs.readFileSync(htmlFile, 'utf8');
    const base = assets(fs.readFileSync(path.join(app, '.next', 'server', 'app', 'index.html'), 'utf8'));
    const own = assets(html);
    Object.assign(result, {
      addedJsGzip: own.js - base.js, addedCssGzip: own.css - base.css, baseJsGzip: base.js,
      serverText: text(html).slice(0, 200), serverTextLength: text(html).length, bailout: /BAILOUT_TO_CLIENT_SIDE_RENDERING/.test(html),
    });
  } else if (run.status === 0) result.note = 'no prerendered HTML';
  results.push(result);
  fs.rmSync(target, { recursive: true, force: true });
  console.log(`${route}: ${result.build}${result.addedJsGzip === undefined ? '' : ` +${(result.addedJsGzip / 1024).toFixed(1)} KB js, +${(result.addedCssGzip / 1024).toFixed(1)} KB css, server text ${result.serverTextLength}${result.bailout ? ' BAILOUT' : ''}`}${result.error ? `\n   ${result.error.join('\n   ')}` : ''}`);
  fs.writeFileSync(outFile, JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2));
}
// Put every route back for the browser check.
for (const route of fs.readdirSync(store)) fs.cpSync(path.join(store, route), path.join(dir, route), { recursive: true });
