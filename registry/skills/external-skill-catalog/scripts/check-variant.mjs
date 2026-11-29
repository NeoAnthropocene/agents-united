// Checks one responsive variant of an illustration card against the file contract.
//
//   node check-variant.mjs variant.svg --prefix xx-
//   node check-variant.mjs variant.svg --prefix xx- --size 1440x480 --palette style.json
//
// The master card is checked by the style Skill's own lint.mjs, unchanged. A variant keeps the same rules but may use any
// of the five sizes of references/svg-illustration-variants.md, so the viewBox is checked against that list instead.
//
// Fails (exit 1) on: a viewBox that is not "0 0 W H" for an allowed size (or not the --size given), a missing xmlns,
// <style>, a class attribute, <script>, <image>, <foreignObject>, an external href or url(), an id without the prefix,
// a duplicate id, or a url(#id) / href="#id" that points at nothing. Colours that are not in the style's palette are a
// warning only: a deliberate tint is fine, an accidental #333 is not.
// Plain Node, built-ins only. It reads the files named on the command line and nothing else.
import fs from 'node:fs';

const ALLOWED = ['1440x480', '960x540', '480x360', '480x480', '480x600'];
const USAGE = 'usage: node check-variant.mjs variant.svg --prefix xx- [--palette style.json] [--size WxH]\n'
  + `  allowed sizes: ${ALLOWED.join(', ')}`;

const args = process.argv.slice(2);
const opt = name => {
  const i = args.indexOf(name);
  return i < 0 ? null : args.splice(i, 2)[1] ?? null;
};
const prefix = opt('--prefix');
const paletteFile = opt('--palette');
const size = opt('--size');
const file = args.find(arg => !arg.startsWith('--'));

function usage(message) {
  console.error(message ? `${message}\n${USAGE}` : USAGE);
  process.exitCode = 1;
}

function main() {
  if (!file) return usage('missing the SVG file');
  if (!prefix) return usage('missing --prefix: every id in a variant starts with its prefix');
  if (size !== null && !ALLOWED.includes(size)) return usage(`--size ${size} is not an allowed size`);

  let svg;
  try {
    svg = fs.readFileSync(file, 'utf8');
  } catch (error) {
    return usage(`cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }

  const errors = [];
  const warn = [];

  const root = svg.match(/<svg\b[^>]*>/)?.[0] ?? '';
  const viewBox = root.match(/\sviewBox="([^"]*)"/)?.[1];
  const parts = viewBox?.trim().split(/[\s,]+/).map(Number) ?? [];
  const found = parts.length === 4 && parts[0] === 0 && parts[1] === 0 ? `${parts[2]}x${parts[3]}` : null;
  if (found === null) errors.push(`root <svg> must have viewBox="0 0 W H" (found ${viewBox === undefined ? 'none' : `"${viewBox}"`})`);
  else if (!ALLOWED.includes(found)) errors.push(`viewBox ${found} is not an allowed size (${ALLOWED.join(', ')})`);
  else if (size !== null && found !== size) errors.push(`viewBox is ${found}, expected ${size}`);
  if (!/\sxmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(root)) errors.push('root <svg> needs xmlns');

  for (const [re, message] of [
    [/<style[\s>]/, '<style> element'],
    [/\sclass=/, 'class attribute'],
    [/<script[\s>]/, '<script>'],
    [/<image[\s>]/, '<image>'],
    [/<foreignObject/, '<foreignObject>'],
    [/(?:xlink:)?href="(?!#)[^"]+"/, 'external href'],
    [/url\((?!#)[^)]*\)/, 'external url()'],
  ]) {
    if (re.test(svg)) errors.push(`not allowed: ${message}`);
  }

  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  const idSet = new Set(ids);
  for (const id of ids) if (!id.startsWith(prefix)) errors.push(`id "${id}" does not start with "${prefix}"`);
  const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (duplicates.length) errors.push(`duplicate ids: ${[...new Set(duplicates)].join(', ')}`);
  for (const match of svg.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)) {
    const ref = match[1] || match[2];
    if (!idSet.has(ref)) errors.push(`reference to missing id "#${ref}"`);
  }

  if (paletteFile) {
    try {
      const style = JSON.parse(fs.readFileSync(paletteFile, 'utf8'));
      const norm = hex => {
        const lower = hex.toLowerCase();
        return lower.length === 4 ? `#${[...lower.slice(1)].map(c => c + c).join('')}` : lower;
      };
      const allowed = new Set((style.palette || []).map(entry => norm(entry.hex)).concat(['#ffffff', '#000000']));
      const used = {};
      for (const match of svg.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)) {
        const hex = norm(match[0]);
        used[hex] = (used[hex] || 0) + 1;
      }
      const off = Object.entries(used).filter(([hex]) => !allowed.has(hex)).sort((a, b) => b[1] - a[1]);
      if (off.length) warn.push(`off-palette colours (hex x uses): ${off.map(([hex, n]) => `${hex} x${n}`).join(', ')}`);
    } catch (error) {
      return usage(`cannot read the palette ${paletteFile}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const kb = (Buffer.byteLength(svg) / 1024).toFixed(1);
  for (const message of errors) console.log('ERROR', message);
  for (const message of warn) console.log('WARN ', message);
  console.log(errors.length ? `FAIL ${file} (${kb} KB)` : `PASS ${file} (${kb} KB, ${found}, ${ids.length} ids)`);
  process.exitCode = errors.length ? 1 : 0;
}

main();
