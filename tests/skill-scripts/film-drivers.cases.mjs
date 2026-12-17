import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../registry/skills/external-skill-catalog/assets/film-drivers.js', import.meta.url));
const SOURCE = readFileSync(FILE, 'utf8');

// A bare context: no window, no document, so the script may only define its one global.
function load() {
  const scope = vm.createContext({});
  vm.runInContext(SOURCE, scope);
  return scope.FilmDrivers;
}
const D = load();

// A fake Matter. Every update bumps a counter; a body at step n sits at x = path(n), y = 2n, angle = n / 10.
function fakeMatter({ path = n => n, log = [] } = {}) {
  const Matter = {
    Common: { _seed: 123, _nextId: 99 },
    Engine: {
      create() { return { world: { bodies: [] }, n: 0 }; },
      update(engine, dt) {
        log.push({ dt, seed: Matter.Common._seed, nextId: Matter.Common._nextId });
        engine.n += 1;
        engine.world.bodies.forEach((b, i) => {
          b.position = { x: path(engine.n) + i * 100, y: engine.n * 2 };
          b.angle = engine.n / 10;
        });
      },
    },
    seen: [],
    log,
  };
  return Matter;
}
const build = (M, engine) => {
  M.seen.push({ seed: M.Common._seed, nextId: M.Common._nextId });
  const a = { position: { x: 0, y: 0 }, angle: 0 };
  const b = { position: { x: 100, y: 0 }, angle: 0 };
  engine.world.bodies.push(a, b);
  return [a, b];
};

test('is one frozen global and nothing else', () => {
  assert.equal(typeof D, 'object');
  assert.ok(Object.isFrozen(D));
  assert.deepEqual(Object.keys(D).sort(), ['bakeBodies', 'seededRough', 'wobbleSeed']);
});

test('bakeBodies happy path: steps, step, and values in build order', () => {
  const M = fakeMatter();
  const baked = D.bakeBodies({ Matter: M, build, seconds: 1, stepMs: 10 });
  assert.equal(baked.steps, 100);
  assert.equal(baked.stepMs, 10);
  const start = baked.at(0);
  assert.deepEqual(JSON.parse(JSON.stringify(start)), [{ x: 0, y: 0, angle: 0 }, { x: 100, y: 0, angle: 0 }]);
  const mid = baked.at(0.035); // between step 3 (0.03 s) and step 4 (0.04 s)
  assert.ok(Math.abs(mid[0].x - 3.5) < 1e-9);
  assert.ok(Math.abs(mid[1].x - 103.5) < 1e-9);
  assert.ok(Math.abs(mid[0].angle - 0.35) < 1e-9);
  assert.equal(baked.at(1)[0].x, 100);
});

test('default step is 1000/60 and steps use ceil', () => {
  const baked = D.bakeBodies({ Matter: fakeMatter(), build, seconds: 1 });
  assert.equal(baked.stepMs, 1000 / 60);
  assert.equal(baked.steps, 60);
  const odd = D.bakeBodies({ Matter: fakeMatter(), build, seconds: 0.05, stepMs: 16 });
  assert.equal(odd.steps, Math.ceil(50 / 16));
});

test('same t twice and any order give the same values; results are fresh arrays', () => {
  const baked = D.bakeBodies({ Matter: fakeMatter(), build, seconds: 2, stepMs: 1000 / 60 });
  const times = [0, 0.5, 1.234, 1.9, 0.016, 2, 0.5];
  const inOrder = times.map(t => JSON.stringify(baked.at(t)));
  const shuffled = [...times].reverse().map(t => JSON.stringify(baked.at(t))).reverse();
  assert.deepEqual(shuffled, inOrder);
  assert.equal(JSON.stringify(baked.at(0.5)), JSON.stringify(baked.at(0.5)));
  const one = baked.at(0.5);
  one[0].x = 9999;
  one.length = 0;
  assert.notEqual(baked.at(0.5)[0].x, 9999);
  assert.equal(baked.at(0.5).length, 2);
});

test('the engine is stepped exactly `steps` times with one step size, and never again from at()', () => {
  const log = [];
  const M = fakeMatter({ log });
  const baked = D.bakeBodies({ Matter: M, build, seconds: 0.5, stepMs: 10 });
  assert.equal(log.length, baked.steps);
  assert.equal(log.length, 50);
  assert.ok(log.every(entry => entry.dt === 10));
  for (const t of [0, 0.1, 0.5, 0.25, 7, -3]) baked.at(t);
  assert.equal(log.length, 50);
});

test('seed and id counter reset for each bake and are restored on success', () => {
  const M = fakeMatter();
  const options = { Matter: M, build, seconds: 0.1, stepMs: 10 };
  const first = D.bakeBodies(options);
  assert.deepEqual(M.Common, { _seed: 123, _nextId: 99 });
  const second = D.bakeBodies(options);
  assert.deepEqual(M.Common, { _seed: 123, _nextId: 99 });
  assert.deepEqual(M.seen, [{ seed: 0, nextId: 0 }, { seed: 0, nextId: 0 }]);
  assert.equal(M.log[0].seed, 0);
  for (let n = 0; n <= first.steps; n += 1) {
    assert.deepEqual(first.at(n / 100), second.at(n / 100));
  }
});

for (const phase of ['create', 'build', 'update']) {
  test(`seed and id counter are restored when ${phase} throws`, () => {
    const M = fakeMatter();
    const error = new Error(`${phase} failed`);
    const fail = () => { throw error; };
    const options = { Matter: M, build, seconds: 0.1, stepMs: 10 };
    if (phase === 'build') options.build = fail;
    else M.Engine[phase] = fail;
    assert.throws(() => D.bakeBodies(options), error);
    assert.deepEqual(M.Common, { _seed: 123, _nextId: 99 });
  });
}

test('interpolation fills only between two neighbouring steps: a bounce at a step stays exact', () => {
  const k = 50;
  const M = fakeMatter({ path: n => k - Math.abs(n - k) }); // rises to k, then falls back
  const baked = D.bakeBodies({ Matter: M, build, seconds: 1, stepMs: 10 });
  assert.equal(baked.at(0.5)[0].x, 50); // exactly the baked turning point, not a smoothed value
  assert.ok(Math.abs(baked.at(0.455)[0].x - 45.5) < 1e-9);
  assert.ok(Math.abs(baked.at(0.545)[0].x - 45.5) < 1e-9);
});

test('at() clamps to 0..seconds and refuses non-finite t', () => {
  const baked = D.bakeBodies({ Matter: fakeMatter(), build, seconds: 1, stepMs: 10 });
  assert.equal(baked.at(-5)[0].x, 0);
  assert.equal(baked.at(99)[0].x, 100);
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, '1']) {
    assert.throws(() => baked.at(bad), /t must be a finite number/);
  }
});

test('bakeBodies refuses bad input and says why', () => {
  const M = () => fakeMatter();
  const ok = { Matter: M(), build, seconds: 1 };
  assert.throws(() => D.bakeBodies(), /Matter is missing/);
  assert.throws(() => D.bakeBodies({ ...ok, Matter: undefined }), /Matter is missing/);
  assert.throws(() => D.bakeBodies({ ...ok, Matter: {} }), /Matter is missing/);
  assert.throws(() => D.bakeBodies({ ...ok, build: 'x' }), /build must be a function/);
  for (const seconds of [0, -1, NaN, Infinity, '2', undefined]) {
    assert.throws(() => D.bakeBodies({ ...ok, seconds }), /seconds must be a finite number above zero/);
  }
  for (const stepMs of [0.5, 1000 / 60 + 0.01, NaN, Infinity, 'x']) {
    assert.throws(() => D.bakeBodies({ ...ok, stepMs }), /stepMs must be a finite number between 1 and 16\.6/);
  }
  assert.throws(() => D.bakeBodies({ ...ok, build: () => [] }), /build must return a non-empty array of bodies/);
  assert.throws(() => D.bakeBodies({ ...ok, build: () => undefined }), /build must return a non-empty array of bodies/);
  assert.throws(() => D.bakeBodies({ ...ok, build: () => Promise.resolve([{}]) }), /build must not return a promise/);
});

// Match roughjs 4.6.6's parameter positions so a misplaced seed is visible.
function fakeRough(defaults = { seed: 0, fillStyle: 'hachure' }) {
  const calls = [];
  const record = (name, args, options) => {
    calls.push({ name, args, options });
    return { drawn: name };
  };
  return {
    getDefaultOptions: () => defaults,
    calls,
    line(x1, y1, x2, y2, options) { return record('line', [x1, y1, x2, y2], options); },
    rectangle(x, y, w, h, options) { return record('rectangle', [x, y, w, h], options); },
    ellipse(x, y, w, h, options) { return record('ellipse', [x, y, w, h], options); },
    circle(x, y, diameter, options) { return record('circle', [x, y, diameter], options); },
    linearPath(points, options) { return record('linearPath', [points], options); },
    polygon(points, options) { return record('polygon', [points], options); },
    arc(x, y, w, h, start, stop, closed, options) { return record('arc', [x, y, w, h, start, stop, closed], options); },
    curve(points, options) { return record('curve', [points], options); },
    path(d, options) { return record('path', [d], options); },
  };
}

const points = [[0, 0], [1, 1]];
const roughCalls = [
  ['line', [1, 2, 3, 4], 'x1, y1, x2, y2'],
  ['rectangle', [1, 2, 3, 4], 'x, y, w, h'],
  ['ellipse', [1, 2, 3, 4], 'x, y, w, h'],
  ['circle', [1, 2, 3], 'x, y, diameter'],
  ['linearPath', [points], 'points'],
  ['polygon', [points], 'points'],
  ['arc', [1, 2, 3, 4, 0, 1, true], 'x, y, w, h, start, stop, closed'],
  ['curve', [points], 'points'],
  ['path', ['M0 0 L1 1'], 'd'],
];

for (const [name, args, parameters] of roughCalls) {
  test(`seededRough ${name} delivers the seed in options`, () => {
    const rc = fakeRough();
    const draw = D.seededRough(rc)[name];
    const options = { seed: 42, roughness: 2 };
    assert.deepEqual(draw(...args, options), { drawn: name });
    assert.deepEqual(rc.calls[0].args, args);
    assert.deepEqual({ ...rc.calls[0].options }, options);
  });

  test(`seededRough ${name} refuses too few or too many arguments`, () => {
    const rc = fakeRough();
    const draw = D.seededRough(rc)[name];
    const options = { seed: 42 };
    const form = { message: new RegExp(`${name}\\(${parameters}, options\\)`) };
    assert.throws(() => draw(...args.slice(0, -1), options), form);
    assert.throws(() => draw(...args, undefined, options), form);
    assert.throws(() => draw(...args, options, undefined), form);
    assert.equal(rc.calls.length, 0);
  });
}

test('seededRough arc requires a boolean closed argument', () => {
  const rc = fakeRough();
  const r = D.seededRough(rc);
  for (const closed of [undefined, null, 0, 'true', {}]) {
    assert.throws(() => r.arc(1, 2, 3, 4, 0, 1, closed, { seed: 42 }), {
      message: /arc\(x, y, w, h, start, stop, closed, options\).*closed must be a boolean/,
    });
  }
  assert.equal(rc.calls.length, 0);
  r.arc(1, 2, 3, 4, 0, 1, false, { seed: 42 });
  assert.equal(rc.calls[0].args[6], false);
  assert.equal(rc.calls[0].options.seed, 42);
});

test('seededRough hands rough.js a copy and leaves the caller options alone', () => {
  const rc = fakeRough();
  const r = D.seededRough(rc);
  const o = Object.freeze({ seed: 7, stroke: 'red' });
  r.line(0, 0, 1, 1, o);
  assert.notEqual(rc.calls[0].options, o);
  assert.deepEqual({ ...rc.calls[0].options }, { seed: 7, stroke: 'red' });
  const open = { seed: 7 };
  r.line(0, 0, 1, 1, open);
  assert.deepEqual(Object.keys(open), ['seed']);
});

test('seededRough refuses a missing, bad or out of range seed', () => {
  const r = D.seededRough(fakeRough());
  assert.throws(() => r.line(0, 0, 1, 1), /options object with a seed/);
  assert.throws(() => r.line(0, 0, 1, 1, {}), /seed is missing/);
  assert.throws(() => r.line(0, 0, 1, 1, { seed: 0 }), /seed 0 .*Math\.random/);
  for (const seed of [-1, 1.5, NaN, Infinity, 2147483647, '5', null]) {
    assert.throws(() => r.line(0, 0, 1, 1, { seed }), /seed must be a whole number from 1 to 2147483646/);
  }
  for (const last of [5, 'x', [1], null]) {
    assert.throws(() => r.line(0, 0, 1, 1, last), /options object with a seed/);
  }
  assert.doesNotThrow(() => r.line(0, 0, 1, 1, { seed: 1 }));
  assert.doesNotThrow(() => r.line(0, 0, 1, 1, { seed: 2147483646 }));
});

test('seededRough refuses fillStyle dots', () => {
  const r = D.seededRough(fakeRough());
  assert.throws(() => r.rectangle(0, 0, 1, 1, { seed: 3, fillStyle: 'dots' }), /dots.*Math\.random/);
  assert.doesNotThrow(() => r.rectangle(0, 0, 1, 1, { seed: 3, fillStyle: 'solid' }));
});

test('seededRough refuses an instance whose defaults would defeat the seed', () => {
  assert.throws(() => D.seededRough(fakeRough({ seed: 5 })), /default options set a seed/);
  assert.throws(() => D.seededRough(fakeRough({ seed: 0, randomizer: { next() { return 0.5; } } })), /default options already hold a randomizer/);
  assert.throws(() => D.seededRough(fakeRough({ seed: 0, fillStyle: 'dots' })), /default options set fillStyle dots/);
  assert.throws(() => D.seededRough(null), /rough instance is missing/);
  assert.throws(() => D.seededRough({}), /rough instance is missing/);
  // Also found the way rough.js itself keeps them.
  const viaGen = { gen: { defaultOptions: { seed: 9 } }, line() {} };
  assert.throws(() => D.seededRough(viaGen), /default options set a seed/);
});

test('seededRough checks the defaults again on every call', () => {
  const defaults = { seed: 0, fillStyle: 'hachure' };
  const r = D.seededRough(fakeRough(defaults));
  assert.doesNotThrow(() => r.line(0, 0, 1, 1, { seed: 4 }));
  defaults.randomizer = { next() { return 0.5; } }; // what rough.js does after a raw call without options
  assert.throws(() => r.line(0, 0, 1, 1, { seed: 4 }), /default options already hold a randomizer/);
  delete defaults.randomizer;
  defaults.seed = 3;
  assert.throws(() => r.line(0, 0, 1, 1, { seed: 4 }), /default options set a seed/);
  defaults.seed = 0;
  defaults.fillStyle = 'dots';
  assert.throws(() => r.line(0, 0, 1, 1, { seed: 4 }), /default options set fillStyle dots/);
});

test('seededRough refuses a randomizer inside the call options', () => {
  const r = D.seededRough(fakeRough());
  assert.throws(() => r.line(0, 0, 1, 1, { seed: 4, randomizer: { next() { return 0.5; } } }), /options hold a randomizer.*seed would have no effect/);
});

test('wobbleSeed: range, determinism, change rate and spread', () => {
  assert.equal(D.wobbleSeed(1.3), D.wobbleSeed(1.3));
  const seeds = new Set();
  for (let step = 0; step < 2000; step += 1) {
    const s = D.wobbleSeed(step / 8);
    assert.ok(Number.isInteger(s) && s >= 1 && s <= 2147483646, `seed ${s}`);
    seeds.add(s);
  }
  assert.equal(seeds.size, 2000);
  // Constant inside one step, new in the next.
  assert.equal(D.wobbleSeed(0.01), D.wobbleSeed(0.12));
  assert.notEqual(D.wobbleSeed(0.12), D.wobbleSeed(0.13));
  // Rate and base matter.
  assert.notEqual(D.wobbleSeed(1, { rate: 4 }), D.wobbleSeed(1, { rate: 8 }));
  assert.notEqual(D.wobbleSeed(1, { base: 1 }), D.wobbleSeed(1, { base: 2 }));
  assert.equal(D.wobbleSeed(0.5, { rate: 2 }), D.wobbleSeed(0.99, { rate: 2 }));
  // Neighbouring steps are far apart (rough.js seeds n and n+1 would start almost equal).
  let close = 0;
  for (let step = 0; step < 500; step += 1) {
    if (Math.abs(D.wobbleSeed(step / 8) - D.wobbleSeed((step + 1) / 8)) < 2147483646 / 100) close += 1;
  }
  assert.ok(close < 20, `${close} neighbouring pairs closer than 1%`);
});

test('wobbleSeed: step edges agree with integer arithmetic on frames', () => {
  const rate = 8;
  for (const fps of [24, 25, 30, 60]) {
    for (let frame = 0; frame < fps * 20; frame += 1) {
      const step = Math.floor(frame * rate / fps); // integer maths on frames
      const reference = D.wobbleSeed(step / rate + 0.5 / rate); // a time safely inside that step
      assert.equal(D.wobbleSeed(frame / fps), reference, `fps ${fps} frame ${frame}`);
    }
  }
});

test('the file holds none of the forbidden calls', () => {
  const code = SOURCE.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const forbidden = [/Math\.random\s*\(/, /\bDate\b/, /\bperformance\b/, /requestAnimationFrame/, /\bsetTimeout\b/, /\bsetInterval\b/,
    /\bfetch\s*\(/, /XMLHttpRequest/, /^\s*import\b/m, /^\s*export\b/m];
  for (const pattern of forbidden) assert.ok(!pattern.test(code), `found ${pattern}`);
  assert.ok(SOURCE.split('\n').length <= 130, 'driver is longer than expected');
});

test('the file runs in a bare vm context with no window', () => {
  const scope = vm.createContext({});
  assert.doesNotThrow(() => vm.runInContext(SOURCE, scope));
  assert.equal(typeof scope.FilmDrivers.bakeBodies, 'function');
  assert.equal(scope.window, undefined);
});
