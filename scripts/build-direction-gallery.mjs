#!/usr/bin/env node
// Writes the gallery page of the Skill creative-direction from its index, so that the two never differ (ADR 0095).
//   node scripts/build-direction-gallery.mjs           writes the page
//   node scripts/build-direction-gallery.mjs --check   exits 1 when the page is out of date
// The pictures are drawn by hand: docs/assets/creative-direction/<id>.svg, shipped as references/gallery/<id>.webp.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REFERENCES = path.join(ROOT, 'registry/skills/creative-direction/references');
const COLUMNS = 3;
const FAMILIES = {
  scale: 'Scale', repetition: 'Repetition', type: 'Type', print: 'Print and paper', information: 'Information',
  narrative: 'Story', order: 'Order', light: 'Light',
};

export function buildGallery(cards) {
  const picture = (card, width) => `<img src="gallery/${card.id}.webp" width="${width}" alt="Watering can poster in the style ${card.name}">`;
  // The address that GitHub gives a heading; its own cleaning would change an id that we set.
  const slug = (card) => card.name.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s/g, '-');
  const cell = (card) => `<a href="#${slug(card)}">${picture(card, 240)}</a><br>**${card.name}**`;
  const row = (cells) => `| ${[...cells, ...Array(COLUMNS - cells.length).fill('')].join(' | ')} |`;
  const families = Object.keys(FAMILIES);
  const sorted = families.flatMap((family) => cards.filter((card) => card.family === family));
  if (sorted.length !== cards.length) throw new Error('A card has a family without a heading.');
  const rows = [];
  for (let i = 0; i < sorted.length; i += COLUMNS) rows.push(row(sorted.slice(i, i + COLUMNS).map(cell)));
  const entry = (card) => `### ${card.name}\n\n${picture(card, 320)}\n\n${card.idea}\n\n- **Suits:** ${card.suits}.\n- **Less fit for:** ${card.not}.\n- **Built like this:** ${card.compose}\n- **It goes wrong as:** ${card.trap}\n- **Name for the script:** \`${card.id}\``;
  return `<!-- Written by scripts/build-direction-gallery.mjs. Change directions.json and run it again. -->
# Style gallery: ${cards.length} directions for pictures and films

Every picture shows the same watering can, the same two words and the same colours, so that you compare only the style. Choose a style for how the picture is built. Your piece keeps its own subject, words and colours.

| | | |
| :---: | :---: | :---: |
${rows.join('\n')}

Not sure? Ask for three styles that suit your piece. You can also take no style at all.

${families.map((family) => `## ${FAMILIES[family]}\n\n${sorted.filter((card) => card.family === family).map(entry).join('\n\n')}`).join('\n\n')}

All pictures were drawn for this gallery in code. No stock, no image model, no outside work.
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const page = buildGallery(JSON.parse(fs.readFileSync(path.join(REFERENCES, 'directions.json'), 'utf8')).cards);
  const file = path.join(REFERENCES, 'gallery.md');
  if (!process.argv.includes('--check')) fs.writeFileSync(file, page);
  else if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== page) {
    console.error('gallery.md is out of date. Run: node scripts/build-direction-gallery.mjs');
    process.exitCode = 1;
  }
}
