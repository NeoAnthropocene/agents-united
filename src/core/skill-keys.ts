const NATIVE_CONFLICTS = [
  ['activation', 'paths'],
  ['tools', 'allowed-tools'],
  ['argumentHint', 'argument-hint'],
  ['run', 'context'],
  ['invocation', 'disable-model-invocation'],
  ['invocation', 'user-invocable'],
] as const;

const ARGUMENT_NAME = /^[a-z][a-z0-9_]*$/;
const SCRIPT_PATH = /^scripts\/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

function singleLine(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !/[\r\n\u0085\u2028\u2029]/.test(value);
}

function onlyField(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === key ? (value as Record<string, unknown>)[key] : undefined;
}

function validateList(
  value: unknown,
  key: string,
  readEntry: (entry: unknown, label: string) => string | undefined,
  errors: string[],
): void {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push(`${key} must be a non-empty list`);
    return;
  }

  const seen = new Set<string>();
  for (const [index, entry] of value.entries()) {
    const label = `${key}[${index}]`;
    const item = readEntry(entry, label);
    if (item === undefined) continue;
    if (seen.has(item)) errors.push(`${label} duplicates another entry`);
    seen.add(item);
  }
}

/** Validate portable Skill keys. The layout gate also supplies a lookup for bundled script files. */
export function validateSkillKeys(meta: Record<string, unknown>, scriptExists?: (script: string) => boolean): string[] {
  const errors: string[] = [];

  for (const [neutral, native] of NATIVE_CONFLICTS) {
    if (Object.hasOwn(meta, neutral) && Object.hasOwn(meta, native)) {
      errors.push(`${neutral} cannot be used with native Claude key ${native}`);
    }
  }

  for (const [flat, nested] of [
    ['activation.paths', 'activation: { paths: ... }'],
    ['tools.allow', 'tools: { allow: ... }'],
  ] as const) {
    if (Object.hasOwn(meta, flat)) errors.push(`${flat} must be written as ${nested}`);
  }

  for (const key of ['disable-slash-command', 'disableSlashCommand']) {
    if (Object.hasOwn(meta, key) && typeof meta[key] !== 'boolean') errors.push(`${key} must be a boolean`);
  }

  if (Object.hasOwn(meta, 'invocation')) {
    if (meta.invocation !== 'user-only' && meta.invocation !== 'model-only') {
      errors.push('invocation must be user-only or model-only');
    }
    if (meta.invocation === 'user-only' && (meta['disable-slash-command'] === true || meta.disableSlashCommand === true)) {
      errors.push('invocation: user-only cannot be used with disable-slash-command: true');
    }
  }

  if (Object.hasOwn(meta, 'activation')) {
    validateList(onlyField(meta.activation, 'paths'), 'activation.paths', (entry, label) => {
      if (singleLine(entry)) {
        // Antigravity writes the globs as one comma-separated string, and neither Host documents negation; backticks would break the Host note's code spans.
        if (entry === entry.trim() && !/^(?:\/|[a-z]:)/i.test(entry) && !/[\\,`]/.test(entry) && !entry.startsWith('!') && !entry.split('/').includes('..')) {
          return entry;
        }
      }
      errors.push(`${label} must be a non-empty, single-line relative glob with forward slashes, no surrounding whitespace, no .. segment, no comma or backtick, and no leading !`);
      return undefined;
    }, errors);
  }

  if (Object.hasOwn(meta, 'tools')) {
    validateList(onlyField(meta.tools, 'allow'), 'tools.allow', (entry, label) => {
      const script = onlyField(entry, 'script');
      if (!singleLine(script) || !SCRIPT_PATH.test(script) || !script.endsWith('.mjs')) {
        errors.push(`${label} must contain exactly one script field with a valid .mjs path under scripts/`);
        return undefined;
      }
      if (scriptExists && !scriptExists(script)) errors.push(`${label}: ${script} does not exist as a file`);
      return script;
    }, errors);
  }

  const argumentNames = new Set<string>();
  if (Object.hasOwn(meta, 'arguments')) {
    validateList(meta.arguments, 'arguments', (entry, label) => {
      if (!singleLine(entry) || !ARGUMENT_NAME.test(entry)) {
        errors.push(`${label} must match ${ARGUMENT_NAME.source}`);
        return undefined;
      }
      argumentNames.add(entry);
      return entry;
    }, errors);
  }

  if (Object.hasOwn(meta, 'argumentHint')) {
    if (!singleLine(meta.argumentHint) || meta.argumentHint.includes('`')) errors.push('argumentHint must be a non-empty, single-line string without backticks');
    if (!Object.hasOwn(meta, 'arguments')) errors.push('argumentHint requires arguments');
  }

  if (Object.hasOwn(meta, 'run') && meta.run !== 'isolated') errors.push('run must be isolated');

  if (Object.hasOwn(meta, 'liveContext')) {
    validateList(meta.liveContext, 'liveContext', (entry, label) => {
      if (!singleLine(entry) || /[`\p{Cc}]/u.test(entry)) {
        errors.push(`${label} must be a non-empty, single-line command without backticks or control characters`);
        return undefined;
      }
      const substitutesArguments = [...entry.matchAll(/\$(?:\{(\d+|[A-Za-z_]\w*)\}|(\d|[A-Za-z_]\w*))/g)].some(([, braced, plain]) => {
        const name = braced ?? plain;
        return name !== undefined && (name === 'ARGUMENTS' || /^\d+$/.test(name) || argumentNames.has(name));
      });
      if (substitutesArguments) errors.push(`${label} cannot contain argument substitutions`);
      return entry;
    }, errors);
  }

  return errors;
}
