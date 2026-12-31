// Opens every route of the built scratch app in a real browser: errors, outside requests, axe, keyboard reach, motion under "reduce".
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { AxeBuilder } from '@axe-core/playwright';
import { CHECKS } from './keyboard-checks.mjs';

const [, , app, outFile, executablePath, ...only] = process.argv;
const port = 4173;
const origin = `http://127.0.0.1:${port}`;
const routes = fs.readdirSync(path.join(app, 'app'), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name)
  .filter(name => !only.length || only.includes(name)).sort();
const server = spawn(process.execPath, [path.join(app, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', String(port)],
  { cwd: app, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((resolve, reject) => {
  server.stdout.on('data', d => /Ready/i.test(String(d)) && resolve());
  server.on('exit', code => reject(new Error(`server exit ${code}`)));
});
const results = [];
let browser;
const recorder = () => {
  const seen = { animations: {}, scripted: {} };
  window.__motion = seen;
  const label = e => e instanceof Element ? e.tagName.toLowerCase() + (e.getAttribute('class') ? '.' + e.getAttribute('class').split(/\s+/)[0] : '') : '?';
  const roots = [document];
  const tick = () => {
    const shadow = [...document.querySelectorAll('*')].filter(e => e.shadowRoot).flatMap(e => e.shadowRoot.getAnimations());
    for (const a of new Set([...document.getAnimations(), ...shadow])) {
      const d = a.effect?.getComputedTiming().duration ?? 0;
      if (a.playState !== 'running' || !(d > 1)) continue;
      const keys = () => [...new Set(a.effect.getKeyframes().flatMap(k => Object.keys(k)))].filter(k => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)).join('/');
      const props = a.transitionProperty ?? (a.animationName ? a.animationName + ':' : '') + keys();
      const key = label(a.effect.target) + ' ' + props;
      seen.animations[key] = Math.max(seen.animations[key] ?? 0, d);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  new MutationObserver(list => {
    const now = new Set(list.filter(m => m.type === 'attributes').map(m => label(m.target) + ' ' + m.attributeName));
    for (const key of now) seen.scripted[key] = (seen.scripted[key] ?? 0) + 1;
  }).observe(roots[0], { subtree: true, attributes: true, attributeFilter: ['style', 'transform', 'd', 'points', 'width', 'height', 'x', 'y', 'stroke-dasharray'] });
};
// Watch for a fixed number of drawn frames, so the window follows the browser and not a timer.
const frames = (page, n) => page.evaluate(count => new Promise(done => { const step = left => (left ? requestAnimationFrame(() => step(left - 1)) : done()); step(count); }), n);
try {
  browser = await chromium.launch({ executablePath });
  const queue = [...routes];
  const work = async () => { while (queue.length) {
    const route = queue.shift();
    const result = { route };
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const context = await browser.newContext({ reducedMotion, viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      await page.addInitScript(recorder);
      const errors = [], outside = [];
      page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
      page.on('pageerror', e => errors.push(`pageerror ${String(e.message).slice(0, 300)}`));
      page.on('request', r => !r.url().startsWith(origin) && !/^(data|blob):/.test(r.url()) && outside.push(r.url()));
      await page.goto(`${origin}/${route}`, { waitUntil: 'networkidle' });
      if (reducedMotion === 'no-preference') {
        const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        result.axe = axe.violations.map(v => ({ id: v.id, impact: v.impact, count: v.nodes.length, first: v.nodes[0].html.slice(0, 160) }));
        result.keyboard = [];
        for (let i = 0; i < 12; i++) {
          await page.keyboard.press('Tab');
          const focused = await page.evaluate(() => {
            const e = document.activeElement;
            if (!e || e === document.body) return null;
            const s = getComputedStyle(e);
            return { tag: e.tagName.toLowerCase(), role: e.getAttribute('role'), name: (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40), ring: s.outlineStyle !== 'none' || s.boxShadow !== 'none' };
          });
          if (!focused) break;
          result.keyboard.push(focused);
        }
        Object.assign(result, { errors, outside: [...new Set(outside)] });
      }
      // Press up to four buttons and note what moves. Run in both modes: a probe that sees nothing in either mode proves nothing.
      await frames(page, 40);
      const count = Math.min(await page.locator('main button:visible').count(), 4);
      for (let i = 0; i < count; i++) {
        await page.locator('main button:visible').nth(i).click({ timeout: 2000 }).catch(() => undefined);
        await frames(page, 30);
        await page.keyboard.press('Escape');
        await frames(page, 10);
      }
      const motion = await page.evaluate(() => window.__motion);
      result[reducedMotion === 'reduce' ? 'motionReduced' : 'motionNormal'] = {
        animations: Object.entries(motion.animations).map(([k, d]) => `${k} ${Math.round(d)}ms`),
        scripted: Object.entries(motion.scripted).filter(([, n]) => n >= 4).map(([k, n]) => `${k} x${n}`),
      };
      if (reducedMotion === 'reduce') result.errorsReduced = errors;
      await context.close();
    }
    // Each keyboard check gets a fresh page, so one failure does not hide the next.
    result.keyboardChecks = {};
    for (const [name, check] of Object.entries(CHECKS[route] ?? {})) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      context.setDefaultTimeout(6000);
      const page = await context.newPage();
      await page.goto(`${origin}/${route}`, { waitUntil: 'networkidle' });
      result.keyboardChecks[name] = await check(page).then(() => 'ok', error => `failed: ${String(error.message).split('\n')[0].slice(0, 200)}`);
      if (result.keyboardChecks[name] !== 'ok') console.log(`   ${route} / ${name}: ${result.keyboardChecks[name]}`);
      await context.close();
    }
    results.push(result);
    console.log(`${route}: errors ${result.errors.length}, outside ${result.outside.length}, axe ${result.axe.map(v => `${v.id}x${v.count}`).join(' ') || 'clean'}, tab stops ${result.keyboard.length}, unnamed ${result.keyboard.filter(k => !k.name && !['input', 'textarea'].includes(k.tag)).length}, motion normal ${result.motionNormal.animations.length}+${result.motionNormal.scripted.length}, reduced ${result.motionReduced.animations.length}+${result.motionReduced.scripted.length}`);
    for (const e of [...new Set(result.errors)].slice(0, 3)) console.log(`   ${e.replace(/\s+/g, ' ')}`);
    fs.writeFileSync(outFile, JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2));
  } };
  await Promise.all([work(), work(), work(), work()]);
  results.sort((x, y) => x.route.localeCompare(y.route));
  fs.writeFileSync(outFile, JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2));
} finally {
  await browser?.close();
  server.kill();
}
