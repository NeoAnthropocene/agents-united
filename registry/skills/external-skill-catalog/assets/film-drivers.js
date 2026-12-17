// Helpers so a film page gives the same picture for the same time, in any order and in any browser process.
// Plain browser script: load it with <script src>, it defines one global, FilmDrivers. No dependency, no network.
//
//   const baked = FilmDrivers.bakeBodies({ Matter, build, seconds: 6 });   // matter-js 0.20.0
//   const bodies = baked.at(t);                                           // [{ x, y, angle }, ...]
//   const rc = FilmDrivers.seededRough(rough.svg(svg));                    // roughjs 4.6.6
//   rc.rectangle(10, 10, 80, 40, { seed: FilmDrivers.wobbleSeed(t) });
(function (root) {
  const MAX_STEP_MS = 1000 / 60; // Matter warns above this step.
  const MAX_SEED = 2147483646;
  const isNumber = v => typeof v === 'number' && Number.isFinite(v);
  const isPlain = v => Object.prototype.toString.call(v) === '[object Object]';

  /** Run the physics once, from zero, and keep every step. A later look-up never touches the engine. */
  function bakeBodies(options) {
    const { Matter, build, seconds, stepMs = MAX_STEP_MS } = options || {};
    if (!Matter || !Matter.Engine || !Matter.Common) throw new Error('Matter is missing: pass the matter-js library.');
    if (typeof build !== 'function') throw new Error('build must be a function that adds bodies to engine.world and returns them.');
    if (!isNumber(seconds) || seconds <= 0) throw new Error('seconds must be a finite number above zero.');
    if (!isNumber(stepMs) || stepMs < 1 || stepMs > MAX_STEP_MS) {
      throw new Error(`stepMs must be a finite number between 1 and ${MAX_STEP_MS}: the engine warns above that.`);
    }
    const steps = Math.ceil(seconds * 1000 / stepMs);
    let columns;
    // Reset Matter's shared counters for a repeatable bake, then restore them for the rest of the page.
    const { Common } = Matter;
    const { _seed, _nextId } = Common;
    try {
      Common._seed = 0;
      Common._nextId = 0;
      const engine = Matter.Engine.create();
      const bodies = build(Matter, engine);
      if (bodies && typeof bodies.then === 'function') throw new Error('build must not return a promise: bodies must be made in one fixed order.');
      if (!Array.isArray(bodies) || bodies.length === 0) throw new Error('build must return a non-empty array of bodies to film.');

      columns = bodies.map(() => ({ x: new Float64Array(steps + 1), y: new Float64Array(steps + 1), angle: new Float64Array(steps + 1) }));
      const keep = n => bodies.forEach((b, i) => {
        columns[i].x[n] = b.position.x;
        columns[i].y[n] = b.position.y;
        columns[i].angle[n] = b.angle;
      });
      keep(0);
      for (let n = 1; n <= steps; n += 1) {
        Matter.Engine.update(engine, stepMs); // the same step every time, or the result drifts
        keep(n);
      }
    } finally {
      Common._seed = _seed;
      Common._nextId = _nextId;
    }

    /** Pure look-up. Interpolation only fills between two baked steps, so a bounce on a baked step stays exact. */
    function at(t) {
      if (!isNumber(t)) throw new Error('t must be a finite number of seconds.');
      const position = Math.min(Math.max(t, 0), seconds) * 1000 / stepMs;
      const low = Math.min(Math.floor(position), steps);
      const high = Math.min(low + 1, steps);
      const f = position - low;
      const mix = (a, b) => a + (b - a) * f;
      return columns.map(c => ({ x: mix(c.x[low], c.x[high]), y: mix(c.y[low], c.y[high]), angle: mix(c.angle[low], c.angle[high]) }));
    }
    return { steps, stepMs, at };
  }

  const ROUGH_PARAMETERS = {
    line: 'x1, y1, x2, y2, options',
    rectangle: 'x, y, w, h, options',
    ellipse: 'x, y, w, h, options',
    circle: 'x, y, diameter, options',
    linearPath: 'points, options',
    polygon: 'points, options',
    arc: 'x, y, w, h, start, stop, closed, options',
    curve: 'points, options',
    path: 'd, options',
  };

  /** A rough.js instance whose every call must carry a fixed seed, so the same call draws the same lines. */
  function seededRough(rc) {
    const readDefaults = () => rc && (typeof rc.getDefaultOptions === 'function' ? rc.getDefaultOptions() : rc.gen && rc.gen.defaultOptions);
    if (!readDefaults()) throw new Error('rough instance is missing: pass the result of rough.svg(el) or rough.canvas(el).');
    // rough.js copies these defaults into every call, so any of them would undo the seed. A raw call without options
    // stores a randomizer on them later, so they are read again on every call.
    const checkDefaults = () => {
      const defaults = readDefaults();
      if (defaults.seed) throw new Error('The default options set a seed: create the instance without one and seed each call.');
      if (defaults.randomizer) throw new Error('The default options already hold a randomizer, so a seed would have no effect: use a fresh instance and call only the wrapper.');
      if (defaults.fillStyle === 'dots') throw new Error('The default options set fillStyle dots, which uses Math.random.');
    };
    checkDefaults();

    const checked = (name, parameters, count, args) => {
      checkDefaults();
      const last = args[args.length - 1];
      const form = 'Use ' + name + '(' + parameters + ').';
      if (!isPlain(last)) throw new Error('The last argument must be an options object with a seed. ' + form);
      if (args.length !== count) throw new Error(form);
      if (name === 'arc' && typeof args[6] !== 'boolean') throw new Error(form + ' closed must be a boolean.');
      if (last.seed === undefined) throw new Error('The options seed is missing: without it rough.js uses Math.random and frames differ.');
      if (last.seed === 0) throw new Error('The options seed 0 means rough.js uses Math.random, so frames differ: use 1 to ' + MAX_SEED + '.');
      if (!Number.isInteger(last.seed) || last.seed < 1 || last.seed > MAX_SEED) throw new Error('The options seed must be a whole number from 1 to ' + MAX_SEED + '.');
      if (last.randomizer) throw new Error('The options hold a randomizer, so the seed would have no effect: remove it.');
      if (last.fillStyle === 'dots') throw new Error('fillStyle dots places its dots with Math.random even with a seed (rough.js issue 211): use another fill.');
      return [...args.slice(0, -1), Object.assign({}, last)]; // a copy: rough.js may add fields to what it gets
    };
    const wrapped = {};
    for (const [name, parameters] of Object.entries(ROUGH_PARAMETERS)) {
      const count = parameters.split(', ').length;
      if (typeof rc[name] === 'function') wrapped[name] = (...args) => rc[name](...checked(name, parameters, count, args));
    }
    return Object.freeze(wrapped);
  }

  /** A seed that changes `rate` times a second and depends only on t, rate and base. */
  function wobbleSeed(t, { rate = 8, base = 1 } = {}) {
    if (!isNumber(t) || !isNumber(rate) || rate <= 0 || !isNumber(base)) throw new Error('t and base must be finite numbers and rate above zero.');
    const step = Math.floor(t * rate + 1e-9); // the small add keeps a step edge from falling back a step
    // rough.js seeds n and n+1 start almost alike, so mix the step bits well.
    let h = Math.imul(step | 0, 0x9e3779b1) ^ Math.imul(Math.floor(base) | 0, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) % MAX_SEED + 1;
  }

  root.FilmDrivers = Object.freeze({ bakeBodies, seededRough, wobbleSeed });
})(globalThis);
