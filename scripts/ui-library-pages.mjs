/**
 * Plan 055 - generate the readable pages of the Skill `ui-library-triage` from its data file.
 *
 *   node scripts/ui-library-pages.mjs [--check]
 *
 * Run it after every change of references/libraries.json, also after a bump by workflow-follow-pins. Contributor tooling: it is not
 * shipped with the Skill. `tests/ui-library-triage-skill.test.ts` fails when a page is stale.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REFERENCES = fileURLToPath(new URL('../registry/skills/ui-library-triage/references/', import.meta.url));
const PAGES = [
  ['fundamentals', 'Fundamentals', 'Base, colours, icons, toast, drawer, command menu'],
  ['input', 'Fundamentals: input', 'Forms and dates'],
  ['data', 'Features: data', 'Tables, charts, dashboards, long lists'],
  ['rich', 'Features: rich parts', 'AI chat, rich text, drag and drop, file upload, carousel'],
  ['flair', 'Flair', 'Animated numbers, component motion, landing page effects'],
];
const KINDS = { 'not offered': 'Not offered', held: 'Held until a date', 'named only': 'Named, never installed automatically' };
const nameOf = spec => spec.slice(0, spec.lastIndexOf('@'));
const cell = text => text.replace(/\|/g, '\\|');
const table = (head, rows) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map(row => `| ${row.map(cell).join(' | ')} |`), ''];
const header = (title, data) => [`# ${title}`, '', `<!-- Generated from libraries.json by scripts/ui-library-pages.mjs. Do not edit. -->`, '', `Checked on ${data.checkedOn} by ${data.checkedBy}.`, ''];

function builtLine(library, pins) {
  if (!library.builtAt) return 'Not built by us.';
  const main = library.packages[0];
  const pinned = library.copied ? null : pins.get(main)?.split('@').at(-1);
  const stale = pinned && pinned !== library.builtAt.version ? ' **The version below is newer than this build test: say so on the card.**' : '';
  return `Built and opened in a browser on ${library.builtAt.on} with ${library.builtAt.version}.${stale}`;
}

function libraryLines(library, pins, data) {
  const { needs } = library;
  const source = data.copied.find(item => item.id === library.copied);
  const lines = [
    `### ${library.name}`, '',
    `- **Use when:** ${library.useWhen}`, `- **Not when:** ${library.notWhen}`, `- **Nearest rival:** ${library.rival.name}. ${library.rival.decides}`,
    `- **Examples:** ${library.scenarios.join('; ')}.`,
    `- **Needs:** React ${needs.react ?? '(no range stated; tested with 19)'}. Tailwind: ${needs.tailwind}. Other: ${needs.other}. Server: ${needs.server}. Conflicts: ${needs.conflicts}.`,
    `- **Delivery:** ${library.delivery}${library.packages.length > 0 ? ` (${library.packages.map(name => `\`${name}\``).join(', ')}; versions at the end of this page)` : ''}${library.shadcnItems ? `. shadcn parts: ${library.shadcnItems.join(', ')}` : ''}.`,
    `- **Licence:** ${library.licence.spdx}. ${library.licence.clientWork}`, `- **Cost:** ${library.cost}.`, `- **Size added (gzip):** ${library.size}.`,
    `- **Accessibility:** ${library.accessibility}.`, `- **Reduced motion:** ${library.reducedMotion}.`,
    `- **Maintenance:** ${library.maintenance.state}; our version is from ${library.maintenance.released}. ${builtLine(library, pins)}`,
    `- **Not checked:** ${library.checked.not.join(', ')}.`, `- **Source:** ${library.source}`,
  ];
  if (source) {
    lines.push(`- **Copy from:** ${source.repository} at commit \`${source.commit}\`, licence file ${source.licenceFile}.`);
    if (source.items.length > 0) {
      const part = item => `${item.name}${item.needs.length > 0 ? ` (needs ${item.needs.join(', ')})` : ''}`;
      lines.push(`- **Parts we read:** ${source.items.map(part).join(', ')}. Read any other part before you offer it.`);
      lines.push(`- **Files:** ${source.items[0].files[0].path} and so on; every path and hash is in libraries.json.`);
    }
  }
  return [...lines, ''];
}

function jobLines(job, data) {
  const names = new Map(data.libraries.map(library => [library.id, library.name]));
  const option = item => names.get(item.library) ?? item.own;
  const lines = [
    `## ${job.name} (\`${job.id}\`)`, '', `People say: ${job.words.join(', ')}.`, '',
    ...table(['Order', 'Choice', 'When'], [
      ['1', `No new library. ${job.noLibraryDo}`, job.noLibraryWhen],
      ['2', 'Keep what the project has', Object.keys(job.installed).length > 0 ? `It already has one of: ${Object.keys(job.installed).join(', ')}` : 'It already has something for this job'],
      ['3, default', option(job.default), job.default.when],
      ...job.alternatives.map((item, index) => [String(index + 4), option(item), item.when]),
    ]),
  ];
  if (job.blocked) lines.push(`If no choice fits the project: ${job.blocked}`, '');
  return lines;
}

function layerPage([id, title], data, pins) {
  const jobs = data.jobs.filter(job => job.page === id);
  const lines = header(title, data);
  const packages = new Set();
  const shown = new Set();
  for (const job of jobs) {
    lines.push(...jobLines(job, data));
    for (const option of [job.default, ...job.alternatives]) {
      const library = data.libraries.find(item => item.id === option.library);
      if (!library || shown.has(library.id)) continue;
      shown.add(library.id);
      if (library.shadcnItems) packages.add('shadcn');
      for (const name of library.packages) packages.add(name);
      lines.push(...libraryLines(library, pins, data));
    }
  }
  const rows = data.packages.filter(item => packages.has(nameOf(item.spec)))
    .map(item => [`\`${item.spec}\``, item.released, item.licence, item.provenance ? 'Yes' : 'No', item.security]);
  lines.push('## Versions we inspected', '', 'Install these and no other version. If the project has a package already, its version stays.', '',
    ...table(['Package', 'Released', 'Licence', 'Signed build', 'Security check'], rows));
  return lines;
}

/** Every generated page: path below references/ to text. */
export function renderPages(data) {
  const pins = new Map(data.packages.map(item => [nameOf(item.spec), item.spec]));
  const pages = {};
  const index = header('Which page for which job', data);
  // The layout check reads every code span on an index page as a file name, so the job ids stand here without one.
  index.push(...table(['People say', 'Job', 'Page'], data.jobs.map(job => [job.words.join(', '), job.id, `[${PAGES.find(([id]) => id === job.page)[1]}](${job.page}.md)`])),
    'For a project in Vue, Svelte or plain HTML: [Other frameworks](other-frameworks.md).', '');
  pages['pages/index.md'] = index;
  for (const page of PAGES) pages[`pages/${page[0]}.md`] = layerPage(page, data, pins);
  pages['pages/other-frameworks.md'] = [
    ...header('Vue, Svelte and plain HTML', data),
    'Checked for licence, age and known vulnerabilities, but not built. So there is no tested version: find one at least 14 days old, show it, and wait for the yes. For a job that is not listed we checked nothing: say so.', '',
    ...table(['Job', 'Vue', 'Svelte', 'Plain HTML'], data.otherFrameworks.map(row => [row.job, row.vue, row.svelte, row.html])),
  ];
  const refused = header('Not offered', data);
  for (const [kind, title] of Object.entries(KINDS)) {
    const rows = data.refused.filter(item => item.kind === kind);
    if (rows.length > 0) refused.push(`## ${title}`, '', ...table(['Name', 'Why', 'Use instead'], rows.map(item => [item.name, item.reason, item.instead])));
  }
  refused.push('If the user still wants a name from the first table, say the reason once and let the lead ask. Never install it on your own.', '');
  pages['not-offered.md'] = refused;
  return Object.fromEntries(Object.entries(pages).map(([file, lines]) => [file, `${lines.join('\n').replace(/\n+$/, '')}\n`]));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = JSON.parse(fs.readFileSync(path.join(REFERENCES, 'libraries.json'), 'utf8'));
  const check = process.argv.includes('--check');
  for (const [file, text] of Object.entries(renderPages(data))) {
    const target = path.join(REFERENCES, file);
    const old = fs.existsSync(target) ? fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n') : '';
    if (old === text) continue;
    if (check) {
      process.stderr.write(`${file} is stale: run node scripts/ui-library-pages.mjs\n`);
      process.exitCode = 1;
    } else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, text);
      process.stdout.write(`wrote ${file}\n`);
    }
  }
}
