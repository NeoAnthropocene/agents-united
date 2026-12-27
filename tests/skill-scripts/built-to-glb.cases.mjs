import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { convertBuilt, LIMITS, runCli } from '../../registry/skills/threejs-scene-production/scripts/built-to-glb.mjs';

const SCRIPT = fileURLToPath(new URL('../../registry/skills/threejs-scene-production/scripts/built-to-glb.mjs', import.meta.url));
const run = promisify(execFile);

// ---- synthetic input ----------------------------------------------------

const floats = values => Buffer.from(new Float32Array(values).buffer).toString('base64');
const uints = values => Buffer.from(new Uint32Array(values).buffer).toString('base64');

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => v.map(x => x / Math.hypot(...v));

/** A flat-shaded solid from outward-wound triangles: three vertices and one normal per triangle. */
function solid(triangles, extra = {}) {
  const normals = triangles.flatMap(([a, b, c]) => { const n = unit(cross(sub(b, a), sub(c, a))); return [...n, ...n, ...n]; });
  return {
    positions: floats(triangles.flat(2)),
    normals: floats(normals),
    indices: uints(triangles.flatMap((_, i) => [i * 3, i * 3 + 1, i * 3 + 2])),
    ...extra,
  };
}

function boxTriangles(x, y, z) {
  const p = [[0, 0, 0], [x, 0, 0], [x, y, 0], [0, y, 0], [0, 0, z], [x, 0, z], [x, y, z], [0, y, z]];
  const quads = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]];
  return quads.flatMap(([a, b, c, d]) => [[p[a], p[b], p[c]], [p[a], p[c], p[d]]]);
}

const TETRA = (() => {
  const [o, a, b, c] = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]];
  return [[o, b, a], [o, a, c], [o, c, b], [a, b, c]];
})();

const matrix = ({ scale = [1, 1, 1], move = [0, 0, 0] } = {}) =>
  [scale[0], 0, 0, 0, 0, scale[1], 0, 0, 0, 0, scale[2], 0, ...move, 1];

const body = (extra = {}) => ({ path: ['main', 'Box'], shape: 'box', matrix: matrix(), color: '#2f6f6a', ...extra });

const built = ({ bodies = [body()], shapes = { box: solid(boxTriangles(10, 20, 30)) }, ...rest } = {}) =>
  ({ format: 'built 1', up: 'z', bodies, shapes, joints: [], problems: [], ...rest });

// ---- reading a GLB back -------------------------------------------------

function readGlb(glb) {
  assert.equal(glb.readUInt32LE(0), 0x46546c67);
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length);
  const length = glb.readUInt32LE(12);
  assert.equal(length % 4, 0);
  const json = JSON.parse(glb.subarray(20, 20 + length).toString('utf8'));
  const bin = glb.subarray(20 + length + 8);
  assert.equal(json.buffers[0].byteLength, bin.length);
  return { json, bin };
}

function values({ json, bin }, index) {
  const accessor = json.accessors[index];
  const view = json.bufferViews[accessor.bufferView];
  assert.equal(view.byteOffset % 4, 0);
  const width = accessor.type === 'VEC3' ? 3 : 1;
  const read = accessor.componentType === 5126 ? 'readFloatLE' : 'readUInt32LE';
  const flat = Array.from({ length: accessor.count * width }, (_, i) => bin[read](view.byteOffset + i * 4));
  return width === 1 ? flat : Array.from({ length: accessor.count }, (_, i) => flat.slice(i * 3, i * 3 + 3));
}

/** Every triangle must wind outwards and agree with its vertex normals (convex solids only). */
function assertOutward(glb, meshIndex = 0) {
  const primitives = glb.json.meshes[meshIndex].primitives;
  const points = values(glb, primitives[0].attributes.POSITION);
  const normals = values(glb, primitives[0].attributes.NORMAL);
  const centre = [0, 1, 2].map(i => points.reduce((sum, p) => sum + p[i], 0) / points.length);
  for (const primitive of primitives) {
    const indices = values(glb, primitive.indices);
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = indices.slice(i, i + 3).map(k => points[k]);
      const face = unit(cross(sub(b, a), sub(c, a)));
      const middle = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3);
      assert.ok(dot(face, sub(middle, centre)) > 0, 'triangle winds inwards');
      for (const k of indices.slice(i, i + 3)) assert.ok(dot(face, normals[k]) > 0.999, 'normal does not match its face');
    }
  }
}

const srgb = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const hexOf = factor => '#' + factor.slice(0, 3).map(v => Math.round(srgb(v) * 255).toString(16).padStart(2, '0')).join('');
const close = (actual, expected, tolerance = 1e-7) =>
  actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < tolerance, `${actual} != ${expected}`));
const code = expected => error => error.code === expected;

// ---- files --------------------------------------------------------------

let top;
let project;
let outside;
let counter = 0;

before(async () => {
  top = await mkdtemp(path.join(os.tmpdir(), 'built-to-glb-'));
  project = path.join(top, 'project');
  outside = path.join(top, 'outside');
  await mkdir(path.join(project, 'out'), { recursive: true });
  await mkdir(outside);
});
after(() => rm(top, { recursive: true, force: true }));

async function input(content) {
  const name = `in-${++counter}.json`;
  await writeFile(path.join(project, name), typeof content === 'string' ? content : JSON.stringify(content));
  return name;
}
const convert = (name, out = `out/model-${++counter}.glb`) =>
  runCli(['convert', '--project', project, '--input', name, '--out', out]);
const missing = file => assert.rejects(stat(path.join(project, file)), { code: 'ENOENT' });

async function refused(content, expected) {
  const out = `out/refused-${++counter}.glb`;
  const report = await convert(await input(content), out);
  assert.equal(report.ok, false);
  assert.equal(report.errors[0].code, expected, JSON.stringify(report.errors));
  assert.ok(report.errors[0].message.length > 10);
  await missing(out);
  return report.errors[0].message;
}

// ---- conversion ---------------------------------------------------------

describe('conversion', () => {
  it('bakes the matrix, turns millimetres Z up into metres Y up and reports the sizes', () => {
    const { glb, report } = convertBuilt(built({ bodies: [body({ matrix: matrix({ move: [5, 7, 11] }) })] }));
    const out = readGlb(glb);
    const position = out.json.accessors[out.json.meshes[0].primitives[0].attributes.POSITION];
    close(position.min, [0.005, 0.011, -0.027]);
    close(position.max, [0.015, 0.041, -0.007]);
    const points = values(out, out.json.meshes[0].primitives[0].attributes.POSITION);
    for (let i = 0; i < 3; i++) {
      assert.equal(position.min[i], Math.min(...points.map(p => p[i])));
      assert.equal(position.max[i], Math.max(...points.map(p => p[i])));
    }
    assertOutward(out);
    assert.equal(report.ok, true);
    assert.equal(report.parts, 1);
    assert.equal(report.triangles, 12);
    assert.deepEqual(report.sizeMm, { x: 10, y: 20, z: 30 });
    assert.deepEqual(report.sizeM, { x: 0.01, y: 0.03, z: 0.02 });
    assert.deepEqual(report.bounds, { min: [0.005, 0.011, -0.027], max: [0.015, 0.041, -0.007] });
    assert.deepEqual(report.partList, [{ index: 0, triangles: 12, colours: ['#2f6f6a'], sizeMm: { x: 10, y: 20, z: 30 } }]);
    assert.equal(report.partsWithoutColour, 0);
    assert.equal(report.notes.length, 4);
    assert.match(report.notes.join(' '), /--fine/);
  });

  it('writes one plain glTF scene with a named node', () => {
    const { json } = readGlb(convertBuilt(built()).glb);
    assert.deepEqual(json.asset, { version: '2.0', generator: 'agents-universe built-to-glb' });
    assert.equal(json.scene, 0);
    assert.deepEqual(json.scenes, [{ nodes: [0] }]);
    assert.deepEqual(json.nodes, [{ name: 'Box', mesh: 0 }]);
    assert.equal(json.extensionsUsed, undefined);
    assert.equal(json.buffers[0].uri, undefined);
    assert.deepEqual(json.bufferViews.map(v => v.target), [34962, 34962, 34963]);
  });

  it('stores linear colour that converts back to the same hex, with alpha as BLEND', () => {
    const bodies = [body({ color: '#2F6F6A' }), body({ color: '#e0a33a80' }), body({ color: '#fa0' })];
    const { glb, report } = convertBuilt(built({ bodies }));
    const { json } = readGlb(glb);
    assert.deepEqual(report.colours, ['#2f6f6a', '#e0a33a80', '#ffaa00']);
    assert.deepEqual(json.materials.map(m => hexOf(m.pbrMetallicRoughness.baseColorFactor)), ['#2f6f6a', '#e0a33a', '#ffaa00']);
    assert.ok(json.materials[0].pbrMetallicRoughness.baseColorFactor[0] < 0x2f / 255, 'colour is not linear');
    assert.equal(json.materials[0].pbrMetallicRoughness.metallicFactor, 0);
    assert.equal(json.materials[0].pbrMetallicRoughness.roughnessFactor, 0.6);
    assert.equal(json.materials[0].alphaMode, undefined);
    assert.equal(json.materials[1].alphaMode, 'BLEND');
    close([json.materials[1].pbrMetallicRoughness.baseColorFactor[3]], [128 / 255]);
  });

  it('splits one body into one primitive per colour and fills face gaps with the body colour', () => {
    const faces = [{ first: 2, count: 2, color: '#ff0000' }, { first: 6, count: 2 }, { first: 10, count: 2, color: '#FF0000' }];
    const { glb, report } = convertBuilt(built({ shapes: { box: solid(boxTriangles(10, 20, 30), { faces }) } }));
    const out = readGlb(glb);
    const [first, second, ...more] = out.json.meshes[0].primitives;
    assert.equal(more.length, 0);
    assert.deepEqual(first.attributes, second.attributes);
    assert.notEqual(first.indices, second.indices);
    assert.equal(values(out, first.indices).length, 8 * 3);
    assert.deepEqual(values(out, second.indices), [6, 7, 8, 9, 10, 11, 30, 31, 32, 33, 34, 35]);
    assert.deepEqual(report.colours, ['#2f6f6a', '#ff0000']);
    assertOutward(out);
  });

  it('gives every body of a shared shape its own node, mesh and place', () => {
    const bodies = [body(), body({ path: ['Other'], matrix: matrix({ move: [100, 0, 0] }), color: '#e0a33a' })];
    const { glb, report } = convertBuilt(built({ bodies }));
    const out = readGlb(glb);
    assert.deepEqual(out.json.nodes.map(n => [n.name, n.mesh]), [['Box', 0], ['Other', 1]]);
    close(out.json.accessors[out.json.meshes[1].primitives[0].attributes.POSITION].min, [0.1, 0, -0.02]);
    assert.equal(out.json.materials.length, 2);
    assert.equal(report.triangles, 24);
    assert.deepEqual(report.sizeMm, { x: 110, y: 20, z: 30 });
    assertOutward(out, 1);
  });

  it('keeps a mirrored body winding outwards', () => {
    const { glb } = convertBuilt(built({ bodies: [body({ shape: 't', matrix: matrix({ scale: [-1, 1, 1] }) })], shapes: { t: solid(TETRA) } }));
    assertOutward(readGlb(glb));
  });

  it('turns normals with the inverse transpose under uneven scaling', () => {
    const { glb } = convertBuilt(built({ bodies: [body({ shape: 't', matrix: matrix({ scale: [3, 1, 0.5] }) })], shapes: { t: solid(TETRA) } }));
    assertOutward(readGlb(glb));
  });

  it('replaces zero and non-finite normals', () => {
    const shape = solid(TETRA);
    shape.normals = floats(Array.from({ length: 36 }, (_, i) => (i % 2 ? 0 : NaN)));
    const { glb } = convertBuilt(built({ bodies: [body({ shape: 't' })], shapes: { t: shape } }));
    assertOutward(readGlb(glb));
    const flat = { positions: floats(Array(9).fill(0)), normals: floats(Array(9).fill(0)), indices: uints([0, 1, 2]) };
    const out = readGlb(convertBuilt(built({ bodies: [body({ shape: 'f' })], shapes: { f: flat } })).glb);
    assert.deepEqual(values(out, out.json.meshes[0].primitives[0].attributes.NORMAL), Array(3).fill([0, 1, 0]));
  });

  it('paints a body without colour grey and counts it', () => {
    const { glb, report } = convertBuilt(built({ bodies: [body({ color: undefined })], }));
    assert.equal(hexOf(readGlb(glb).json.materials[0].pbrMetallicRoughness.baseColorFactor), '#808080');
    assert.equal(report.partsWithoutColour, 1);
    assert.equal(report.notes.length, 5);
    assert.match(report.notes.join(' '), /grey/);
  });

  it('puts build errors first and counts warnings, never their texts', () => {
    const problem = extra => ({ code: 'SECRET', message: 'SECRET', file: 'SECRET.part', line: 3, ...extra });
    const problems = [problem({ warning: true }), problem(), problem({ warning: 'true' }), 'SECRET'];
    const { report } = convertBuilt(built({ problems }));
    assert.equal(report.ok, true);
    assert.equal(report.buildErrors, 3);
    assert.equal(report.buildWarnings, 1);
    assert.equal(report.notes[0], 'The build command reported 3 errors and left those lines out, so the object can be incomplete: fix the design and export again before you use this GLB.');
    assert.match(report.notes.at(-1), /1 warning\b/);
    assert.ok(!JSON.stringify(report).includes('SECRET'));
    assert.match(convertBuilt(built({ problems: [problem()] })).report.notes[0], /reported 1 error and/);
    const warned = convertBuilt(built({ problems: [problem({ warning: true })] })).report;
    assert.equal(warned.buildErrors, 0);
    assert.doesNotMatch(warned.notes[0], /reported/);
    const clean = convertBuilt(built({ problems: undefined })).report;
    assert.deepEqual([clean.buildErrors, clean.buildWarnings, clean.notes.length], [0, 0, 4]);
  });

  it('cleans node names and keeps them out of the report', () => {
    const paths = [['a', '  Leg\u0000\n\u007f '], ['x'.repeat(300)], ['\u0001'], []];
    const { glb, report } = convertBuilt(built({ bodies: paths.map(p => body({ path: p })) }));
    assert.deepEqual(readGlb(glb).json.nodes.map(n => n.name), ['Leg', 'x'.repeat(100), 'part 3', 'part 4']);
    assert.ok(!JSON.stringify(report).includes('Leg'));
  });

  it('reports the coarsest curve tolerance only when every used shape has one', () => {
    const shapes = { a: solid(TETRA, { tolerance: 0.04 }), b: solid(TETRA, { tolerance: 0.09 }), c: solid(TETRA) };
    const bodies = [body({ shape: 'a' }), body({ shape: 'b' })];
    assert.equal(convertBuilt(built({ bodies, shapes })).report.curveToleranceMm, 0.09);
    assert.equal(convertBuilt(built({ bodies: [...bodies, body({ shape: 'c' })], shapes })).report.curveToleranceMm, undefined);
  });

  it('gives the same bytes for the same input', () => {
    assert.ok(convertBuilt(built()).glb.equals(convertBuilt(built()).glb));
  });
});

// ---- command line -------------------------------------------------------

describe('command line', () => {
  it('writes the GLB and prints one JSON report', async () => {
    const name = await input(built());
    const { stdout } = await run(process.execPath, [SCRIPT, 'convert', '--project', project, '--input', name, '--out', 'out/cli.glb']);
    assert.equal(stdout.trim().split('\n').length, 1);
    const report = JSON.parse(stdout);
    const hash = async file => `sha256:${createHash('sha256').update(await readFile(path.join(project, file))).digest('hex')}`;
    assert.equal(report.ok, true);
    assert.equal(report.schemaVersion, 1);
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.source, { path: name, sha256: await hash(name) });
    assert.deepEqual(report.output, { path: 'out/cli.glb', sha256: await hash('out/cli.glb'), bytes: (await stat(path.join(project, 'out/cli.glb'))).size });
  });

  it('exits 2 with a report and no stack trace', async () => {
    await assert.rejects(run(process.execPath, [SCRIPT, 'convert', '--project', project]), error => {
      assert.equal(error.code, 2);
      assert.equal(error.stderr, '');
      assert.equal(JSON.parse(error.stdout).errors[0].code, 'cli.arguments');
      return true;
    });
  });

  it('runs when the Skill folder is a link, as in a symlink install', async t => {
    const skills = path.resolve(path.dirname(SCRIPT), '../..');
    const link = path.join(await mkdtemp(path.join(os.tmpdir(), 'built-link-')), 'skills');
    try {
      await symlink(skills, link, 'junction');
    } catch {
      t.skip('this platform refuses to create the link');
      return;
    }
    const { stdout } = await run(process.execPath, [path.join(link, 'threejs-scene-production/scripts/built-to-glb.mjs'), '--help']);
    assert.match(stdout, /^Usage: node built-to-glb\.mjs/);
    await rm(path.dirname(link), { recursive: true, force: true });
  });

  it('prints usage for --help', async () => {
    const { stdout } = await run(process.execPath, [SCRIPT, '--help']);
    assert.match(stdout, /convert --project .*--input .*--out /);
  });

  it('keeps an existing output', async () => {
    await writeFile(path.join(project, 'out/kept.glb'), 'mine');
    const report = await convert(await input(built()), 'out/kept.glb');
    assert.equal(report.errors[0].code, 'output.exists');
    assert.equal(await readFile(path.join(project, 'out/kept.glb'), 'utf8'), 'mine');
  });

  it('refuses unsafe paths and wrong extensions', async () => {
    const name = await input(built());
    await writeFile(path.join(outside, 'in.json'), JSON.stringify(built()));
    for (const bad of ['../outside/in.json', path.join(outside, 'in.json'), 'in.txt', '.env.json']) {
      assert.equal((await convert(bad)).errors[0].code, 'input.path', bad);
    }
    for (const bad of ['../outside/a.glb', path.join(outside, 'a.glb'), 'out/a.gltf']) {
      assert.equal((await convert(name, bad)).errors[0].code, 'output.path', bad);
    }
    assert.equal((await convert(name, 'nowhere/a.glb')).errors[0].code, 'output.parent');
    assert.equal((await convert('absent.json')).errors[0].code, 'input.missing');
    assert.equal((await runCli(['convert', '--project', 'relative', '--input', name, '--out', 'a.glb'])).errors[0].code, 'project.root');
    await assert.rejects(stat(path.join(outside, 'a.glb')), { code: 'ENOENT' });
  });

  it('refuses a directory link that leads out of the project', async t => {
    await writeFile(path.join(outside, 'linked.json'), JSON.stringify(built()));
    try {
      await symlink(outside, path.join(project, 'link'), process.platform === 'win32' ? 'junction' : 'dir');
    } catch {
      return t.skip('this platform refuses to create the link');
    }
    assert.equal((await convert('link/linked.json')).errors[0].code, 'input.path');
    assert.equal((await convert(await input(built()), 'link/a.glb')).errors[0].code, 'output.path');
    await assert.rejects(stat(path.join(outside, 'a.glb')), { code: 'ENOENT' });
  });
});

// ---- refusals -----------------------------------------------------------

describe('refusals', () => {
  const box = () => solid(boxTriangles(10, 20, 30));
  const withShape = change => built({ shapes: { box: { ...box(), ...change } } });
  const withBody = change => built({ bodies: [body(change)] });

  it('refuses what is not a built 1 object, without echoing it', async () => {
    assert.ok(!(await refused('SECRET{', 'input.json')).includes('SECRET'));
    await refused('[1]', 'input.object');
    await refused('null', 'input.object');
    const message = await refused(built({ format: 'built 2 SECRET' }), 'format.unsupported');
    assert.match(message, /"built 1"/);
    assert.match(message, /nothing was written/);
    assert.match(message, /--built/);
    assert.ok(!message.includes('SECRET'));
    assert.match(await refused(built({ up: 'y' }), 'up.unsupported'), /Z up/);
  });

  it('refuses broken bodies', async () => {
    await refused(built({ bodies: [] }), 'bodies.invalid');
    await refused(built({ bodies: {} }), 'bodies.invalid');
    await refused(built({ shapes: [] }), 'shapes.invalid');
    await refused(built({ bodies: [null] }), 'body.invalid');
    for (const shape of ['nope', '__proto__', 'constructor', 5]) await refused(withBody({ shape }), 'body.shape');
    for (const bad of [null, [1, 2], matrix().map(String), matrix().with(3, 1), matrix().with(15, 2), matrix({ scale: [1, 0, 1] }), matrix().with(12, null)]) {
      await refused(withBody({ matrix: bad }), 'body.matrix');
    }
  });

  it('refuses a malformed problems value, and no bodies with the build errors named', async () => {
    for (const problems of [{}, 'none', 0, null]) await refused(built({ problems }), 'problems.invalid');
    const message = await refused(built({ bodies: [], shapes: {}, problems: [{ message: 'SECRET' }, { warning: true }] }), 'bodies.invalid');
    assert.match(message, /reported 1 error\b/);
    assert.ok(!message.includes('SECRET'));
    assert.doesNotMatch(await refused(built({ bodies: [] }), 'bodies.invalid'), /reported/);
  });

  it('refuses broken geometry', async () => {
    const good = box();
    for (const positions of [12, 'abc', '!!!!', good.positions + '\n', floats([1, 2])]) await refused(withShape({ positions }), 'shape.encoding');
    await refused(withShape({ indices: 'AAA=' }), 'shape.encoding');
    await refused(withShape({ indices: 'AB==' }), 'shape.encoding');
    await refused(withShape({ normals: floats([0, 0, 1]) }), 'shape.mismatch');
    await refused(withShape({ indices: uints([0, 1, 36]) }), 'shape.index');
    await refused(withShape({ positions: floats(Array(108).fill(Infinity)) }), 'shape.coordinates');
    await refused(withBody({ matrix: matrix({ scale: [1e300, 1, 1] }) }), 'shape.coordinates');
    await refused(withShape({ indices: '' }), 'shape.empty');
  });

  it('refuses face ranges and colours it does not understand', async () => {
    for (const faces of [{}, [null], [{ first: 0.5, count: 1 }], [{ first: -1, count: 1 }], [{ first: 0, count: 13 }], [{ first: 0, count: 3 }, { first: 2, count: 1 }]]) {
      await refused(withShape({ faces }), 'faces.invalid');
    }
    for (const color of ['red', '#12345', '#ggg', 7, null, '#abcd']) await refused(withBody({ color }), 'color.invalid');
    await refused(withShape({ faces: [{ first: 0, count: 1, color: 'blue' }] }), 'color.invalid');
  });

  it('holds the counting limits', async () => {
    await refused(built({ bodies: Array(2001).fill(body()) }), 'limit.bodies');
    await refused(built({ shapes: Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`s${i}`, {}])) }), 'limit.shapes');
    const many = count => ({ positions: floats(Array(9).fill(0)), normals: floats(Array(9).fill(0)), indices: uints(Array(count * 3).fill(0)) });
    await refused(built({ bodies: Array(2000).fill(body()), shapes: { box: many(1001) } }), 'limit.triangles');
    const wide = { positions: floats(Array(3001 * 3).fill(0)), normals: floats(Array(3001 * 3).fill(0)), indices: uints([0, 1, 2]) };
    await refused(built({ bodies: Array(2000).fill(body()), shapes: { box: wide } }), 'limit.vertices');
    assert.equal(LIMITS.inputBytes, 256 * 1024 * 1024);
    LIMITS.inputBytes = 100;
    try { await refused(built(), 'input.size'); } finally { LIMITS.inputBytes = 256 * 1024 * 1024; }
  });

  it('throws from convertBuilt with a code and a message', () => {
    assert.throws(() => convertBuilt({}), code('format.unsupported'));
    assert.throws(() => convertBuilt(null), code('input.object'));
  });
});
