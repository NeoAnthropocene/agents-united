#!/usr/bin/env node
// Writes the gallery page of the Skill creative-direction from its index, so that the two never differ (ADR 0095).
//   node scripts/build-direction-gallery.mjs           writes the page
//   node scripts/build-direction-gallery.mjs --check   exits 1 when the page is out of date
// The pictures are drawn by hand: docs/assets/creative-direction/<id>.svg, shipped as references/gallery/<id>.webp with the
// name of the style under the picture. The overview is a run of linked pictures and not a table: GitHub shrinks a table on a
// phone until its pictures are 75 pixels wide, while a run of pictures breaks into two per row there.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REFERENCES = path.join(ROOT, 'registry/skills/creative-direction/references');
const FAMILIES = {
  scale: 'Big and small', repetition: 'Many of it', type: 'Words as the picture', print: 'Printed and handmade',
  information: 'Explained', narrative: 'A story', order: 'Order and tension', light: 'Light and surface',
};

// The address that GitHub gives a heading; its own cleaning would change an id that we set.
const slug = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s/g, '-');

export function buildGallery({ needs, cards }) {
  const byId = (id) => {
    const card = cards.find((c) => c.id === id);
    if (!card) throw new Error(`No style has the id ${id}.`);
    return card;
  };
  const families = Object.keys(FAMILIES);
  const sorted = families.flatMap((family) => cards.filter((card) => card.family === family));
  if (sorted.length !== cards.length) throw new Error('A card has a family without a heading.');
  const link = (card) => `[${card.name}](#${slug(card.name)})`;
  const picture = (card, width) => `<img src="gallery/${card.id}.webp" width="${width}" alt="${card.name}: ${card.shows}">`;
  const entry = (card) => [
    `### ${card.name}`, picture(card, 300), card.idea,
    `- **Good for:** ${card.suits}.\n- **Not for:** ${card.not}.\n- **In a film:** ${card.film}`,
    `<details>\n<summary>For the designer</summary>\n\n- **Built like this:** ${card.compose}\n- **It goes wrong as:** ${card.trap}\n- **Name for the script:** \`${card.id}\`\n\n</details>`,
  ].join('\n\n');
  return `<!-- Written by scripts/build-direction-gallery.mjs. Change directions.json and run it again. -->
# Style gallery: ${cards.length} ways to build a picture or a film

Choose how your picture is built. Your own subject, words and colours stay.

Every example shows the same watering can, the same two words and nearly the same colours. Only the style changes.

**What people see comes first.** Decide that before you choose a style: the style only says how the picture is built.

To browse for a material or a movement: [looks](looks.md), such as watercolour, clay or neon, [3D looks](spaces.md), such as glass or metal, and [movements](movements.md) for films. You never need one of them. When you want one, say so in your own words.

**How to choose on this page**

1. Were three styles suggested to you? Look at those first.
2. Or start from [what you want to say](#what-do-you-want-to-say), or from [the pictures](#all-styles).
3. Read "Not for" before you decide.
4. Answer with the name of one style. "No style" is also a good answer.

## What do you want to say?

${needs.map((need) => `- **${need.say}:** ${need.cards.map((id) => link(byId(id))).join(' · ')}`).join('\n')}

## All styles

Tap a picture to read about it.

<p>
${sorted.map((card) => `<a href="#${slug(card.name)}">${picture(card, 150)}</a>`).join('\n')}
</p>

${families.map((family) => `## ${FAMILIES[family]}\n\n${sorted.filter((card) => card.family === family).map(entry).join('\n\n')}\n\n[Back to all styles](#all-styles)`).join('\n\n')}

---

All pictures were drawn for this gallery in code. No stock, no image model, no outside work.
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const page = buildGallery(JSON.parse(fs.readFileSync(path.join(REFERENCES, 'directions.json'), 'utf8')));
  const file = path.join(REFERENCES, 'gallery.md');
  if (!process.argv.includes('--check')) fs.writeFileSync(file, page);
  else if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== page) {
    console.error('gallery.md is out of date. Run: node scripts/build-direction-gallery.mjs');
    process.exitCode = 1;
  }
}
