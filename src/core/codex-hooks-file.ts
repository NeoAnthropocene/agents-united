import { isDeepStrictEqual } from 'node:util';
import type { CodexHooksRecord } from './types.js';

/**
 * Our one hook group in the text of a user's `.codex/hooks.json`. Text in, result out.
 * The file is changed by inserting and cutting text, never by writing it anew.
 */

export interface OurCodexHook {
  group: Record<string, unknown>;
  /** A handler command that contains this text makes a group ours. */
  marker: string;
  /** Which command makes a group ours, where containing `marker` would say too much. */
  owns?: (command: string) => boolean;
}

export type { CodexHooksRecord };

export type CodexHooksState = 'absent' | 'exact' | 'edited' | 'moved' | 'doubled';

export interface CodexHooksInspection {
  state: CodexHooksState;
  /** Groups equal to ours, in all events. */
  exact: number;
  /** Groups that are ours by the marker only, in all events. */
  edited: number;
}

export interface CodexHooksAddition {
  text: string;
  /** `null`: a group of ours is there already and nothing changed. */
  record: CodexHooksRecord | null;
}

export interface CodexHooksRemoval {
  text: string;
  /** Exact copies taken out. */
  removed: number;
  /** The file holds `{}` or nothing. Delete it only when `made` has `file`. */
  nothingLeft: boolean;
  /** A group of the user's stood after ours in `PreToolUse`: its number moves. */
  userGroupsAfter: boolean;
}

/** The file cannot be changed safely. The caller names the file. */
export class CodexHooksError extends Error {
  public override readonly name = 'CodexHooksError';
}

const BOM = '\uFEFF';
const EVENT = 'PreToolUse';

interface Node {
  start: number;
  end: number;
  kind: '{' | '[' | 'value';
  items: Item[];
}

/** A member of an object (with its key) or an element of an array. */
interface Item {
  start: number;
  key?: string;
  value: Node;
}

interface Doc {
  bom: string;
  body: string;
  /** Absent in a blank file. */
  root?: Node;
  data: Record<string, unknown>;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Positions only: `JSON.parse` has accepted the text before this runs. */
function scan(body: string): Node {
  let at = 0;
  const space = (): void => {
    while (' \t\r\n'.includes(body[at] ?? 'x')) at++;
  };
  const string = (): string => {
    const start = at++;
    while (body[at] !== '"') at += body[at] === '\\' ? 2 : 1;
    return JSON.parse(body.slice(start, ++at)) as string;
  };
  const value = (): Node => {
    space();
    const node: Node = { start: at, end: at, kind: 'value', items: [] };
    const open = body[at];
    if (open === '{' || open === '[') {
      node.kind = open;
      const close = open === '{' ? '}' : ']';
      at++;
      for (space(); body[at] !== close; space()) {
        const start = at;
        let key: string | undefined;
        if (open === '{') {
          key = string();
          space();
          at++;
        }
        node.items.push({ start, key, value: value() });
        space();
        if (body[at] === ',') at++;
      }
      at++;
    } else if (open === '"') string();
    else while (at < body.length && !',]} \t\r\n'.includes(body[at]!)) at++;
    node.end = at;
    return node;
  };
  return value();
}

/** The last one counts, as in `JSON.parse`. */
const member = (node: Node, key: string): Node | undefined => node.items.filter((item) => item.key === key).at(-1)?.value;

const isExact = (group: unknown, ours: OurCodexHook): boolean => isDeepStrictEqual(group, ours.group);

const isOurs = (group: unknown, ours: OurCodexHook): boolean =>
  isExact(group, ours) ||
  (isObject(group) &&
    Array.isArray(group['hooks']) &&
    group['hooks'].some((hook) => isObject(hook) && typeof hook['command'] === 'string' &&
      (ours.owns ? ours.owns(hook['command']) : hook['command'].includes(ours.marker))));

interface Found {
  event: string;
  group: unknown;
  node: Node;
  parent: Node;
  index: number;
}

/** Every group of every event. Within one event, in the order of the file. */
function groupsOf(doc: Doc): Found[] {
  const hooks = doc.root && member(doc.root, 'hooks');
  if (!hooks) return [];
  return Object.entries(doc.data['hooks'] as Record<string, unknown>).flatMap(([event, list]) => {
    const parent = member(hooks, event)!;
    return Array.isArray(list) ? list.map((group, index) => ({ event, group, node: parent.items[index]!.value, parent, index })) : [];
  });
}

function noDoubledKey(node: Node): void {
  const keys = node.items.flatMap((item) => item.key ?? []);
  const doubled = keys.find((key, index) => keys.indexOf(key) !== index);
  if (doubled !== undefined) throw new CodexHooksError(`The key "${doubled}" is there twice in our hook entry.`);
  for (const item of node.items) noDoubledKey(item.value);
}

function only(node: Node, key: string): Node | undefined {
  if (node.items.filter((item) => item.key === key).length > 1) throw new CodexHooksError(`The key "${key}" is there twice.`);
  return member(node, key);
}

function read(text: string, ours: OurCodexHook): Doc {
  const bom = text.startsWith(BOM) ? BOM : '';
  const body = text.slice(bom.length);
  if (!body.trim()) return { bom, body, data: {} };
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    throw new CodexHooksError('It is not valid JSON. Comments and trailing commas are not allowed.');
  }
  const root = scan(body);
  if (!isObject(data)) throw new CodexHooksError('It does not hold a JSON object.');
  const hooks = only(root, 'hooks');
  if (hooks) {
    if (hooks.kind !== '{') throw new CodexHooksError('"hooks" is not an object.');
    const list = only(hooks, EVENT);
    if (list && list.kind !== '[') throw new CodexHooksError(`"hooks.${EVENT}" is not an array.`);
  }
  const doc: Doc = { bom, body, root, data };
  for (const found of groupsOf(doc)) if (isOurs(found.group, ours)) noDoubledKey(found.node);
  return doc;
}

interface Style {
  nl: string;
  unit: string;
  /** The whole file is on one line. */
  inline: boolean;
  spaced: boolean;
}

function styleOf(body: string): Style {
  const trimmed = body.trim();
  return {
    nl: body.includes('\r\n') ? '\r\n' : '\n',
    unit: /\n([ \t]+)\S/.exec(body)?.[1] ?? '  ',
    inline: trimmed !== '' && trimmed !== '{}' && !trimmed.includes('\n'),
    spaced: body.includes('": ')
  };
}

/** `indent` is `undefined` for a value on one line. */
function render(value: unknown, style: Style, indent: string | undefined): string {
  if (indent !== undefined) return JSON.stringify(value, null, style.unit).split('\n').join(style.nl + indent);
  return style.spaced ? JSON.stringify(value, null, 1).replace(/\n\s*/g, ' ') : JSON.stringify(value);
}

const indentAt = (body: string, at: number): string => /^[ \t]*/.exec(body.slice(body.lastIndexOf('\n', at - 1) + 1, at))![0];

/** Where to insert a new last item into an object or array, and the text for it. */
function insertion(body: string, style: Style, into: Node, key: string | undefined, value: unknown): { at: number; piece: string } {
  const item = (indent: string | undefined): string =>
    (key === undefined ? '' : `${JSON.stringify(key)}${indent !== undefined || style.spaced ? ': ' : ':'}`) + render(value, style, indent);
  const first = into.items[0];
  const last = into.items.at(-1);
  if (!last) {
    const at = into.start + 1;
    if (style.inline) return { at, piece: item(undefined) };
    const base = indentAt(body, into.start);
    const closes = body.slice(at, into.end - 1).includes('\n');
    return { at, piece: style.nl + base + style.unit + item(base + style.unit) + (closes ? '' : style.nl + base) };
  }
  const at = last.value.end;
  if (!style.inline && body.slice(into.start, first!.start).includes('\n')) {
    const indent = indentAt(body, last.start);
    return { at, piece: `,${style.nl}${indent}${item(indent)}` };
  }
  const previous = into.items.at(-2);
  const gap = previous ? body.slice(body.indexOf(',', previous.value.end) + 1, last.start) : style.spaced ? ' ' : '';
  return { at, piece: `,${gap}${item(undefined)}` };
}

export function addCodexHook(text: string | undefined, ours: OurCodexHook): CodexHooksAddition {
  if (text === undefined) {
    const whole = `${JSON.stringify({ hooks: { [EVENT]: [ours.group] } }, null, 2)}\n`;
    return { text: whole, record: { piece: whole, made: ['file', 'hooks', EVENT] } };
  }
  const doc = read(text, ours);
  if (groupsOf(doc).some((found) => isOurs(found.group, ours))) return { text, record: null };
  const style = styleOf(doc.body);
  if (!doc.root) {
    const piece = render({ hooks: { [EVENT]: [ours.group] } }, style, '');
    return { text: text + piece, record: { piece, made: ['hooks', EVENT] } };
  }
  const hooks = member(doc.root, 'hooks');
  const list = hooks && member(hooks, EVENT);
  const made: CodexHooksRecord['made'] = list ? [] : hooks ? [EVENT] : ['hooks', EVENT];
  const { at, piece } = list
    ? insertion(doc.body, style, list, undefined, ours.group)
    : hooks
      ? insertion(doc.body, style, hooks, EVENT, [ours.group])
      : insertion(doc.body, style, doc.root, 'hooks', { [EVENT]: [ours.group] });
  return { text: doc.bom + doc.body.slice(0, at) + piece + doc.body.slice(at), record: { piece, made } };
}

/** The document without our exact copies and without the containers we made, once empty. */
function without(data: Record<string, unknown>, made: CodexHooksRecord['made'], ours: OurCodexHook): unknown {
  const copy = structuredClone(data);
  const hooks = copy['hooks'];
  if (!isObject(hooks)) return copy;
  for (const [event, list] of Object.entries(hooks)) {
    if (Array.isArray(list)) hooks[event] = list.filter((group) => !isExact(group, ours));
  }
  if (made.includes(EVENT) && isDeepStrictEqual(hooks[EVENT], [])) delete hooks[EVENT];
  if (made.includes('hooks') && Object.keys(hooks).length === 0) delete copy['hooks'];
  return copy;
}

/** Cuts one item with the comma and space that belong to it. */
function cutItem(body: string, parent: Node, index: number): string {
  const item = parent.items[index]!;
  const previous = parent.items[index - 1];
  const next = parent.items[index + 1];
  const from = previous ? previous.value.end : next ? item.start : parent.start + 1;
  const to = previous ? item.value.end : next ? next.start : parent.end - 1;
  return body.slice(0, from) + body.slice(to);
}

/** The next cut: an exact copy first, then a container we made that is empty. */
function nextCut(doc: Doc, record: CodexHooksRecord, ours: OurCodexHook): { node: Node; parent: Node; index: number } | undefined {
  const copy = groupsOf(doc).find((found) => isExact(found.group, ours));
  if (copy) return copy;
  const hooks = doc.root && member(doc.root, 'hooks');
  if (!hooks) return undefined;
  const list = member(hooks, EVENT);
  const empty = (key: 'hooks' | 'PreToolUse', parent: Node, node: Node) =>
    record.made.includes(key) && node.items.length === 0
      ? { node, parent, index: parent.items.findIndex((item) => item.value === node) }
      : undefined;
  return (list && empty(EVENT, hooks, list)) ?? empty('hooks', doc.root!, hooks);
}

export function removeCodexHook(text: string, record: CodexHooksRecord, ours: OurCodexHook): CodexHooksRemoval {
  let doc = read(text, ours);
  const pre = groupsOf(doc).filter((found) => found.event === EVENT);
  const first = pre.findIndex((found) => isExact(found.group, ours));
  const userGroupsAfter = first >= 0 && pre.slice(first + 1).some((found) => !isOurs(found.group, ours));
  const target = without(doc.data, record.made, ours);
  let removed = 0;
  let result = text;
  for (let cut = nextCut(doc, record, ours); cut; cut = nextCut(doc, record, ours)) {
    if ('group' in cut) removed++;
    const { body, bom } = doc;
    // The recorded text, where it covers what has to go and takes nothing else.
    let next: string | undefined;
    for (let i = record.piece ? body.indexOf(record.piece) : -1; i >= 0 && next === undefined; i = body.indexOf(record.piece, i + 1)) {
      if (i > cut.node.start || i + record.piece.length < cut.node.end) continue;
      const rest = body.slice(0, i) + body.slice(i + record.piece.length);
      try {
        if (!rest.trim() ? isDeepStrictEqual(target, {}) : isDeepStrictEqual(without(JSON.parse(rest), record.made, ours), target)) next = rest;
      } catch {
        // Not the place where it was inserted.
      }
    }
    result = bom + (next ?? cutItem(body, cut.parent, cut.index));
    doc = read(result, ours);
  }
  return { text: result, removed, nothingLeft: Object.keys(doc.data).length === 0, userGroupsAfter };
}

export function inspectCodexHooks(text: string | undefined, ours: OurCodexHook): CodexHooksInspection {
  const all = text === undefined ? [] : groupsOf(read(text, ours));
  const mine = all.filter((found) => isOurs(found.group, ours));
  const exact = mine.filter((found) => isExact(found.group, ours)).length;
  const edited = mine.length - exact;
  const last = all.filter((found) => found.event === EVENT).at(-1);
  const state = !mine.length ? 'absent' : mine.length > 1 ? 'doubled' : edited ? 'edited' : mine[0] === last ? 'exact' : 'moved';
  return { state, exact, edited };
}

/** Every edited group of ours becomes the exact group, where it stands. */
export function replaceCodexHook(text: string, ours: OurCodexHook): string {
  const doc = read(text, ours);
  const style = styleOf(doc.body);
  let body = doc.body;
  // From the end, so that the positions before stay true. Object keys do not come in the order of the file.
  for (const { group, node } of groupsOf(doc).sort((a, b) => b.node.start - a.node.start)) {
    if (!isOurs(group, ours) || isExact(group, ours)) continue;
    const multiline = body.slice(node.start, node.end).includes('\n');
    body = body.slice(0, node.start) + render(ours.group, style, multiline ? indentAt(body, node.start) : undefined) + body.slice(node.end);
  }
  return doc.bom + body;
}
