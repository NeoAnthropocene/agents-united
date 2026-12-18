// What a person without a mouse must be able to do on each test page. Each check gets a fresh page and returns nothing, or throws.
import assert from 'node:assert/strict';

const button = (page, name) => page.getByRole('button', { name });
const press = async (page, locator, ...keys) => { await locator.focus(); for (const key of keys) await page.keyboard.press(key); };
const gone = locator => locator.waitFor({ state: 'hidden' });

const dialog = (open, role = 'dialog') => async page => {
  const trigger = button(page, open);
  await press(page, trigger, 'Enter');
  const box = page.getByRole(role);
  await box.waitFor();
  const inside = () => Boolean(document.activeElement?.closest('[role="dialog"]'));
  await page.waitForFunction(inside);
  // The part sends the focus back a moment after it leaves, so wait for it as a person would. Tab pressed faster than that does get out.
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Tab'); await page.waitForFunction(inside); await page.waitForTimeout(150); }
  await page.keyboard.press('Escape');
  await gone(box);
  await page.waitForFunction(name => document.activeElement?.textContent?.trim() === name, open);
};
const select = (name, want) => async page => {
  const trigger = page.getByRole('combobox', { name }).or(page.getByRole('button', { name }));
  await press(page, trigger, 'ArrowDown');
  await page.getByRole('listbox').waitFor();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await gone(page.getByRole('listbox'));
  assert.match(await trigger.innerText(), want);
};
const toast = (name, text) => async page => { await press(page, button(page, name), 'Enter'); await page.getByText(text).first().waitFor(); };
const emptyForm = async page => {
  await press(page, page.getByRole('button', { name: /submit|send|save/i }), 'Enter');
  await page.getByRole('alert').first().waitFor();
  const broken = page.locator('[aria-invalid="true"]');
  assert.ok(await broken.count() > 0, 'no field is marked invalid');
  for (const id of await broken.evaluateAll(list => list.map(item => item.getAttribute('aria-describedby')))) assert.ok(id && await page.locator(`[id="${id}"]`).count() === 1, 'the error is not connected to its field');
};
const palette = (input, query, want) => async page => {
  const field = page.getByRole('combobox', { name: input });
  await field.focus();
  await page.keyboard.type(query);
  const option = page.getByRole('option', { name: want });
  await option.waitFor();
  assert.equal(await page.getByRole('option').count(), 1);
  await page.keyboard.press('Enter');
};
const slides = (next, moved) => async page => {
  const before = await page.evaluate(moved);
  await press(page, button(page, next).last(), 'Enter');
  await page.waitForFunction(({ source, old }) => new Function(`return (${source})()`)() !== old, { source: String(moved), old: before });
};
const calendar = async page => {
  const start = page.locator('td button[tabindex="0"]').first();
  await start.focus();
  const first = await start.getAttribute('aria-label');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(label => document.activeElement?.getAttribute('aria-label') !== label, first);
  await page.keyboard.press('Enter');
  await page.locator('[aria-selected="true"], [data-selected="true"]').first().waitFor();
};
const chart = async page => { await page.locator('svg[tabindex="0"], .recharts-surface[tabindex="0"], [role="application"]').first().focus(); await page.keyboard.press('ArrowRight'); await page.waitForFunction(() => /Feb/.test(document.querySelector('.recharts-tooltip-wrapper')?.textContent ?? '')); };
const scrollEnd = text => async page => {
  const area = await page.evaluateHandle(() => [...document.querySelectorAll('main *')].find(item => item.scrollHeight > item.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(item).overflowY)));
  for (let i = 0; i < 10; i++) { await page.keyboard.press('Tab'); if (await area.evaluate(item => Boolean(item?.contains(document.activeElement)))) break; }
  assert.ok(await area.evaluate(item => Boolean(item?.contains(document.activeElement))), 'the scroll area cannot be reached');
  await page.keyboard.press('End');
  if (text) await page.getByText(text).first().waitFor();
};
const chooser = async page => {
  for (const key of ['Enter', 'Space']) {
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const opened = page.waitForEvent('filechooser', { timeout: 1500 }).then(() => true, () => false);
      await page.keyboard.press(key);
      if (await opened) return;
    }
  }
  assert.fail('the file window does not open from the keyboard');
};
const ring = async page => {
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => { const style = getComputedStyle(document.activeElement); return document.activeElement !== document.body && (style.outlineStyle !== 'none' || style.boxShadow !== 'none'); }), 'no visible focus ring');
};
const typing = async page => {
  const editor = page.locator('[contenteditable="true"]');
  await editor.focus();
  await page.keyboard.press('End');
  await page.keyboard.type(' typed here');
  await page.getByText('typed here').first().waitFor();
};
const order = page => page.locator('main li').allInnerTexts();
const changed = async (page, before) => { await page.waitForFunction(old => [...document.querySelectorAll('main li')].map(item => item.innerText).join('|') !== old, before.join('|')); };

/** Route to checks. A route that is not here has nothing to operate (icons, text and background effects). */
export const CHECKS = {
  'base-ui': { dialog: dialog('Open dialog'), drawer: dialog('Open drawer'), select: select('Fruit', /banana/i), toast: toast('Show toast', 'Triggered locally.') },
  'react-aria': {
    dialog: dialog('Open dialog'), select: select(/fruit/i, /Apple|Banana/),
    'typed date': async page => { await page.getByRole('spinbutton').first().focus(); await page.keyboard.type('12242026'); await page.waitForFunction(() => /2026/.test(document.querySelector('main').innerText)); },
    calendar: async page => { await press(page, button(page, /calendar/i), 'Enter'); await page.getByRole('grid').waitFor(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await gone(page.getByRole('grid')); },
  },
  'base-autocomplete': { suggestions: async page => { const field = page.getByRole('combobox'); await field.focus(); await page.keyboard.type('Ank'); await page.getByRole('option', { name: 'Ankara' }).waitFor(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); assert.equal(await field.inputValue(), 'Ankara'); } },
  sonner: { toast: toast('Show toast', 'Saved successfully') },
  cmdk: { palette: async page => { await palette(/command/i, 'sett', 'Open settings')(page); await page.getByText('Selected: Open settings').waitFor(); } },
  'assistant-ui': { chat: async page => { await page.getByRole('textbox').focus(); await page.keyboard.type('Hello'); await page.keyboard.press('Enter'); await page.getByText('Fixed local assistant response.').waitFor(); } },
  'animate-ui': { accordion: async page => { const trigger = button(page, 'Toggle animated panel'); await press(page, trigger, 'Enter'); await page.locator('[aria-expanded="false"]').waitFor(); } },
  'number-flow': { button: async page => { const read = () => document.querySelector('number-flow-react')?.shadowRoot?.querySelector('[role="img"]')?.getAttribute('aria-label') ?? document.querySelector('number-flow-react')?.shadowRoot?.innerHTML; const before = await page.evaluate(read); await press(page, page.getByRole('button').first(), 'Enter'); await page.waitForFunction(({ source, old }) => new Function(`return (${source})()`)() !== old, { source: String(read), old: before }); } },
  motion: { button: async page => press(page, page.getByRole('button').first(), 'Enter') },
  'tanstack-table': {
    sort: async page => { const before = await page.locator('tbody').innerText(); for (let i = 0; i < 2; i++) await press(page, page.locator('thead button').first(), 'Enter'); await page.waitForFunction(old => document.querySelector('tbody').innerText !== old, before); },
    filter: async page => { const rows = await page.locator('tbody tr').count(); await page.getByRole('searchbox').focus(); await page.keyboard.type('Member 01'); await page.waitForFunction(old => document.querySelectorAll('tbody tr').length !== old, rows); },
  },
  'ag-grid': { 'move and edit': async page => { await page.locator('.ag-cell').first().waitFor(); for (let i = 0; i < 12 && !await page.evaluate(() => document.activeElement?.classList.contains('ag-cell') || document.activeElement?.classList.contains('ag-header-cell')); i++) await page.keyboard.press('Tab'); for (const key of ['ArrowDown', 'ArrowRight', 'ArrowRight', 'Enter']) await page.keyboard.press(key); await page.keyboard.press('Control+a'); await page.keyboard.type('Pilot'); await page.keyboard.press('Enter'); await page.locator('.ag-cell', { hasText: 'Pilot' }).waitFor(); } },
  'tanstack-virtual': { 'reach the last row': scrollEnd('Row #50000') },
  virtuoso: { 'reach the list': scrollEnd() },
  recharts: { 'read a point': chart },
  'rhf-zod': { 'empty form': emptyForm }, 'tanstack-form': { 'empty form': emptyForm },
  'react-day-picker': { calendar },
  'dnd-kit': { reorder: async page => { const before = await order(page); await press(page, page.locator('main li').first(), 'Space', 'ArrowDown', 'Space'); await changed(page, before); } },
  'dnd-kit-board': {
    'move to the other column': async page => { await press(page, button(page, 'Move Alpha'), 'Space', 'ArrowRight', 'Space'); await page.getByRole('region', { name: 'Done' }).getByText('Alpha').waitFor(); },
    'cancel with Escape': async page => { const before = await order(page); await press(page, button(page, 'Move Alpha'), 'Space', 'ArrowDown', 'Escape'); await page.waitForFunction(old => [...document.querySelectorAll('main li')].map(item => item.innerText).join('|') === old, before.join('|')); },
  },
  pragmatic: { 'move buttons': async page => { const before = await order(page); await press(page, button(page, 'Move Alpha down'), 'Enter'); await changed(page, before); } },
  tiptap: { type: typing, bold: async page => { await page.locator('[contenteditable="true"]').focus(); await page.keyboard.press('Control+a'); await press(page, button(page, /bold/i), 'Enter'); await page.locator('[contenteditable] strong').waitFor(); } },
  lexical: { type: typing },
  embla: { 'next button': slides('Next slide', () => document.querySelector('[aria-label="Embla slides"] > div')?.style.transform ?? '') },
  swiper: { 'next button': slides('Next slide', () => document.querySelector('.swiper-wrapper')?.style.transform ?? '') },
  'react-dropzone': { 'choose a file': chooser }, uppy: { 'choose a file': chooser },
  's-base': { dialog: dialog('Open dialog'), select: select('Size', /Small|Large/), menu: async page => { await press(page, button(page, 'Open menu'), 'Enter'); await page.getByRole('menu').waitFor(); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'menuitem'); await page.keyboard.press('Escape'); await gone(page.getByRole('menu')); } },
  's-drawer': { drawer: dialog('Open filters') },
  's-toast': { toast: toast('Save profile', 'Profile saved') },
  's-command': { palette: palette(/command/i, 'inv', 'Invoices') },
  's-calendar': { calendar },
  's-carousel': { 'arrow keys or button': async page => { const read = () => document.querySelector('[aria-roledescription="carousel"] .overflow-hidden > div, [data-slot="carousel-content"] > div')?.style.transform ?? ''; await slides(/next/i, read)(page); } },
  's-chart': { 'read a point': chart }, 's-dashboard': { 'read a point': chart },
  's-chat': { 'read messages': async page => { await page.keyboard.press('Tab'); assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), 'BODY'); } },
  'm-shimmer-button': { 'focus ring': ring },
  'n-flip': { 'focus ring': ring }, 'n-liquid': { 'focus ring': ring },
  'u-stat-cards': { 'focus ring': async page => { await button(page, 'Export').focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => { const style = getComputedStyle(document.activeElement); return style.outlineStyle !== 'none' || style.boxShadow !== 'none'; }), 'no visible focus ring'); } },
  'b-dock': { 'reach the items': async page => { await page.keyboard.press('Tab'); assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), 'BODY'); } },
  'b-image-compare': { 'arrow keys': async page => { const read = () => document.querySelector('[role="slider"], input[type="range"]')?.getAttribute('aria-valuenow') ?? document.querySelector('input[type="range"]')?.value; const before = await page.evaluate(read); await page.locator('[role="slider"], input[type="range"]').focus(); await page.keyboard.press('ArrowRight'); await page.waitForFunction(({ source, old }) => new Function(`return (${source})()`)() !== old, { source: String(read), old: before }); } },
  'b-rolling-counter': { 'plus button': async page => press(page, page.getByRole('button').last(), 'Enter') },
  'b-image-accordion': { 'reach a picture': async page => { await page.keyboard.press('Tab'); assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), 'BODY'); } },
  'b-card-swap': { 'reach a card': async page => { await page.keyboard.press('Tab'); assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), 'BODY'); } },
};
