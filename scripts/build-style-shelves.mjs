#!/usr/bin/env node
// Writes the pages looks.md and movements.md of the Skill creative-direction from shelves.json (ADR 0096).
//   node scripts/build-style-shelves.mjs           writes the pages
//   node scripts/build-style-shelves.mjs --check   exits 1 when a page is out of date
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REFERENCES = path.join(ROOT, 'registry/skills/creative-direction/references');
const LOOK_FAMILIES = {
  painted: 'Painted and drawn', printed: 'Printed', handmade: 'Made by hand', photo: 'Photographed', space: 'Light and space', machine: 'Drawn by a machine',
};
const MOVEMENT_FAMILIES = { thing: 'How a thing moves', change: 'How a thing appears or changes', cut: 'How one picture follows another', camera: 'How the camera moves' };
const ROUTES = {
  code: 'Code. Exact, repeatable, and it can move.',
  model: 'A picture model. Set the words separately.',
  '3d': 'A 3D scene for a film or for a real product, or a picture model for one still.',
  photo: 'A real photo. A picture model only when nothing real has to be shown.',
};
const NOTE = '<!-- Written by scripts/build-style-shelves.mjs. Change shelves.json and run it again. -->';
// These styles of the main gallery are looks as well; their pictures already stand there.
const PRINTED_IN_GALLERY = [['Two inks', 'two-inks'], ['Carved block', 'carved-block'], ['Paper layers', 'paper-layers'], ['Copier collage', 'copier-collage'], ['Stamped and filed', 'stamped-and-filed']];

const slug = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s/g, '-');
const link = (card) => `[${card.name}](#${slug(card.name)})`;

function sections(cards, families, entry, back) {
  if (cards.some((card) => !families[card.family])) throw new Error('A card has a family without a heading.');
  return Object.entries(families)
    .map(([family, title]) => `## ${title}\n\n${cards.filter((card) => card.family === family).map(entry).join('\n\n')}\n\n${back}`)
    .join('\n\n');
}
function needs(list, cards) {
  return list.map(([say, ids]) => `- **${say}:** ${ids.map((id) => {
    const card = cards.find((c) => c.id === id);
    if (!card) throw new Error(`Nothing has the id ${id}.`);
    return link(card);
  }).join(' · ')}`).join('\n');
}

export function buildLooks({ looks, lookNeeds }) {
  const picture = (card, width) => `<img src="gallery/looks/${card.id}.webp" width="${width}" alt="${card.name}: ${card.shows}">`;
  const ordered = Object.keys(LOOK_FAMILIES).flatMap((family) => looks.filter((card) => card.family === family));
  const entry = (card) => [
    `### ${card.name}`, picture(card, 300), card.idea,
    `- **Good for:** ${card.suits}.\n- **Not for:** ${card.not}.\n- **In a film:** ${card.film}\n- **Best made with:** ${ROUTES[card.route]}`,
    `<details>\n<summary>For the designer</summary>\n\n- **Made like this:** ${card.make}\n- **It goes wrong as:** ${card.trap}\n- **Name:** \`${card.id}\`\n\n</details>`,
  ].join('\n\n');
  return `${NOTE}
# Looks: ${looks.length} things a picture can be made of

A look is the material: paint, thread, glass, light, dots. It works for pictures and for films.

Choose how the picture is built first, in the [style gallery](gallery.md). Then add one look, or none.

## What should it feel like?

${needs(lookNeeds, looks)}

## All looks

Tap a picture to read about it.

<p>
${ordered.map((card) => `<a href="#${slug(card.name)}">${picture(card, 150)}</a>`).join('\n')}
</p>

Five more are in the style gallery: ${PRINTED_IN_GALLERY.map(([name, id]) => `[${name}](gallery.md#${id})`).join(' · ')}

${sections(looks, LOOK_FAMILIES, entry, '[Back to all looks](#all-looks)')}

---

How the examples were made: six in code (${looks.filter((c) => c.route === 'code').map((c) => c.name).join(', ')}). The others come from a picture model on our own computer (Z-Image Turbo), also the ones for which we advise a real photo or a 3D scene. They show the material, not a finished piece.
`;
}

export function buildMovements({ movements, movementNeeds }) {
  const loop = (card) => `<picture>\n<source media="(prefers-reduced-motion: reduce)" srcset="gallery/movements/${card.id}-still.webp">\n<img src="gallery/movements/${card.id}.webp" width="300" alt="${card.name}: ${card.shows}">\n</picture>`;
  const entry = (card) => [
    `### ${card.name}`, loop(card), card.idea,
    `- **Good for:** ${card.suits}.\n- **Not for:** ${card.not}.\n- **Sound:** ${card.sound}`,
    `<details>\n<summary>For the designer</summary>\n\n- **Made like this:** ${card.make}\n- **It goes wrong as:** ${card.trap}\n- **Name:** \`${card.id}\`\n\n</details>`,
  ].join('\n\n');
  return `${NOTE}
# Movements: ${movements.length} ways a film can move

Only for films and moving pictures. Choose how the picture is built first, in the [style gallery](gallery.md).

One movement leads the film. The others stay small, or the film has no character.

The examples move by themselves, about 2.4 seconds each.

## What should the movement do?

${needs(movementNeeds, movements)}

${sections(movements, MOVEMENT_FAMILIES, entry, '[Back to the list](#what-should-the-movement-do)')}

---

All loops were drawn for this page in code.
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = JSON.parse(fs.readFileSync(path.join(REFERENCES, 'shelves.json'), 'utf8'));
  let stale = false;
  for (const [name, page] of [['looks.md', buildLooks(data)], ['movements.md', buildMovements(data)]]) {
    const file = path.join(REFERENCES, name);
    if (!process.argv.includes('--check')) fs.writeFileSync(file, page);
    else if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== page) {
      console.error(`${name} is out of date. Run: node scripts/build-style-shelves.mjs`);
      stale = true;
    }
  }
  process.exitCode = stale ? 1 : 0;
}
