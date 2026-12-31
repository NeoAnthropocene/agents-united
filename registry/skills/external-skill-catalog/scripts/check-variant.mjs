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
const VALUE_FLAGS = new Set(['--prefix', '--palette', '--size']);
const USAGE = 'usage: node check-variant.mjs variant.svg --prefix xx- [--palette style.json] [--size WxH]\n'
  + `  allowed sizes: ${ALLOWED.join(', ')}`;

function parseArgs(argv) {
  const opts = { '--prefix': null, '--palette': null, '--size': null };
  let file = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('-')) {
      if (arg.includes('=')) {
        return { error: `option "${arg}" must pass its value as a separate argument (no "=" form)` };
      }
      if (!VALUE_FLAGS.has(arg)) {
        return { error: `unknown option: ${arg}` };
      }
      if (opts[arg] !== null) {
        return { error: `duplicate option: ${arg}` };
      }
      const value = argv[i + 1];
      if (value === undefined || value === '' || value.startsWith('-')) {
        return { error: `option ${arg} requires a value` };
      }
      opts[arg] = value;
      i++;
    } else {
      if (file !== null) {
        return { error: `unexpected argument: ${arg}` };
      }
      file = arg;
    }
  }
  return { file, prefix: opts['--prefix'], paletteFile: opts['--palette'], size: opts['--size'] };
}

function usage(message) {
  console.error(message ? `${message}\n${USAGE}` : USAGE);
  process.exitCode = 1;
}

function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.error) return usage(parsed.error);
  const { file, prefix, paletteFile, size } = parsed;
  if (!file) return usage('missing the SVG file');
  if (!prefix) return usage('missing --prefix: every id in a variant starts with its prefix');
  if (size !== null && !ALLOWED.includes(size)) return usage(`--size ${size} is not an allowed size`);

  let svg;
  try {
    svg = fs.readFileSync(file, 'utf8');
  } catch (error) {
    return usage(`cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }

  const stripped = svg.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/gi, ' ');
  const errors = [];
  const warn = [];

  const root = stripped.match(/<svg(?=[\s/>])[^>]*>/i)?.[0] ?? '';
  const viewBoxMatch = root.match(/\sviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const viewBox = viewBoxMatch ? (viewBoxMatch[1] ?? viewBoxMatch[2]) : undefined;
  const parts = viewBox?.trim().split(/[\s,]+/).map(Number) ?? [];
  const found = parts.length === 4 && parts[0] === 0 && parts[1] === 0 ? `${parts[2]}x${parts[3]}` : null;
  if (found === null) errors.push(`root <svg> must have viewBox="0 0 W H" (found ${viewBox === undefined ? 'none' : `"${viewBox}"`})`);
  else if (!ALLOWED.includes(found)) errors.push(`viewBox ${found} is not an allowed size (${ALLOWED.join(', ')})`);
  else if (size !== null && found !== size) errors.push(`viewBox is ${found}, expected ${size}`);
  const xmlnsMatch = root.match(/\sxmlns\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const xmlns = xmlnsMatch ? (xmlnsMatch[1] ?? xmlnsMatch[2]) : undefined;
  if (xmlns !== 'http://www.w3.org/2000/svg') errors.push('root <svg> needs xmlns');

  for (const [re, message] of [
    [/<style(?=[\s/>])/i, '<style> element'],
    [/\sclass\s*=/i, 'class attribute'],
    [/<script(?=[\s/>])/i, '<script>'],
    [/<image(?=[\s/>])/i, '<image>'],
    [/<foreignobject(?=[\s/>])/i, '<foreignObject>'],
  ]) {
    if (re.test(stripped)) errors.push(`not allowed: ${message}`);
  }

  const ids = [...stripped.matchAll(/\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map(match => match[1] ?? match[2] ?? '');
  const idSet = new Set(ids);
  for (const id of ids) if (!id.startsWith(prefix)) errors.push(`id "${id}" does not start with "${prefix}"`);
  const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (duplicates.length) errors.push(`duplicate ids: ${[...new Set(duplicates)].join(', ')}`);

  let hasExternalHref = false;
  const missingRefs = [];
  for (const match of stripped.matchAll(/\s(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const value = (match[1] ?? match[2] ?? '').trim();
    if (value.startsWith('#')) {
      const ref = value.slice(1);
      if (!idSet.has(ref)) missingRefs.push(ref);
    } else {
      hasExternalHref = true;
    }
  }

  let hasExternalUrl = false;
  for (const match of stripped.matchAll(/\burl\(([^)]*)\)/gi)) {
    const inner = match[1].trim();
    const localMatch = inner.match(/^#([^\s"'()]+)$|^'#([^\s"'()]+)'$|^"#([^\s"'()]+)"$/);
    if (localMatch) {
      const ref = localMatch[1] ?? localMatch[2] ?? localMatch[3];
      if (!idSet.has(ref)) missingRefs.push(ref);
    } else {
      hasExternalUrl = true;
    }
  }
  if (hasExternalHref) errors.push('not allowed: external href');
  if (hasExternalUrl) errors.push('not allowed: external url()');
  for (const ref of missingRefs) errors.push(`reference to missing id "#${ref}"`);

  if (paletteFile) {
    try {
      const style = JSON.parse(fs.readFileSync(paletteFile, 'utf8'));
      if (!style || typeof style !== 'object' || Array.isArray(style) || !Array.isArray(style.palette)) {
        throw new Error('palette file must contain a JSON object with a palette array');
      }
      for (const entry of style.palette) {
        if (!entry || typeof entry !== 'object' || typeof entry.hex !== 'string') {
          throw new Error('each palette entry must be an object with a string hex');
        }
      }
      const norm = hex => {
        const lower = hex.toLowerCase();
        return lower.length === 4 ? `#${[...lower.slice(1)].map(c => c + c).join('')}` : lower;
      };
      const allowed = new Set(style.palette.map(entry => norm(entry.hex)).concat(['#ffffff', '#000000']));
      const used = {};
      for (const match of stripped.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)) {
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
