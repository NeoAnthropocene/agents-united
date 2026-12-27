#!/usr/bin/env node
// Turns the JSON of the 3D Builds command's `--built FILE.json` into a self-contained GLB:
// the assembled pose, exact colours, metres, Y up. The input is data and is not trusted.
import { createHash } from 'node:crypto';
import { lstat, open, realpath, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { contained, parseFlags, projectRoot, resultReport, safeRelativePath } from '../../audiovisual-review/scripts/review.mjs';

export const LIMITS = { inputBytes: 256 * 1024 * 1024, bodies: 2000, shapes: 2000, triangles: 2_000_000, vertices: 6_000_000 };

const USAGE = `Usage: node built-to-glb.mjs convert --project <absolute dir> --input <relative .json> --out <new relative .glb>

Converts a 3D Builds "--built" export (format "built 1") into a GLB in metres, Y up.
Prints one JSON report. Exit code 0 when it wrote the file, 2 when it wrote nothing.`;

const GREY = '#808080';
const COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const LOSSES = [
  "The mesh is the build command's flat-sided approximation of curves; its --fine option gives a finer one.",
  'Only colours are carried over, so there is no material look such as gloss, wood grain or print layers.',
  'Joints, movement, print settings, weights and checks are left out.',
  'Parts stand as in the exported pose.',
];

class Refusal extends Error {
  constructor(code, message, at = '$') {
    super(message);
    this.code = code;
    this.path = at;
  }
}
const refuse = (code, message, at) => { throw new Refusal(code, message, at); };
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// ---- reading the input ----------------------------------------------------

/** Counts the build command's own problems. Their texts are never read. */
function countProblems(problems) {
  if (problems === undefined) return { errors: 0, warnings: 0 };
  if (!Array.isArray(problems)) refuse('problems.invalid', 'The list of build problems is malformed.', 'problems');
  const warnings = problems.filter(problem => problem?.warning === true).length;
  return { errors: problems.length - warnings, warnings };
}

/** Checks the top level and returns the build problem counts. */
function checkDocument(json) {
  if (!isObject(json)) refuse('input.object', 'The file must hold one JSON object.');
  if (json.format !== 'built 1') {
    refuse('format.unsupported', 'The build command\'s format has changed or this is not a "--built" export: this converter knows only "built 1", and nothing was written.', 'format');
  }
  if (json.up !== 'z') refuse('up.unsupported', 'Only Z up is known to this converter.', 'up');
  const problems = countProblems(json.problems);
  const { bodies, shapes } = json;
  if (!Array.isArray(bodies) || bodies.length === 0) {
    const because = problems.errors ? `: the build command reported ${plural(problems.errors, 'error')}, so fix the design and export again` : '';
    refuse('bodies.invalid', `The file has no bodies to convert${because}.`, 'bodies');
  }
  if (bodies.length > LIMITS.bodies) refuse('limit.bodies', `The file has more than ${LIMITS.bodies} bodies.`, 'bodies');
  if (!isObject(shapes)) refuse('shapes.invalid', 'The file has no table of shapes.', 'shapes');
  if (Object.keys(shapes).length > LIMITS.shapes) refuse('limit.shapes', `The file has more than ${LIMITS.shapes} shapes.`, 'shapes');
  return problems;
}

/** Byte length that a base64 string claims, known before anything is decoded. */
function encodedBytes(text, at) {
  if (typeof text !== 'string' || text.length % 4 !== 0) refuse('shape.encoding', 'A shape holds geometry that is not canonical base64.', at);
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  return (text.length / 4) * 3 - padding;
}

function countShape(shape, at) {
  if (!isObject(shape)) refuse('body.shape', 'A body names a shape that is not an object.', at);
  const positions = encodedBytes(shape.positions, at);
  const normals = encodedBytes(shape.normals, at);
  const indices = encodedBytes(shape.indices, at);
  if (positions % 12 || normals % 12 || indices % 12) refuse('shape.encoding', 'A shape holds geometry whose length does not fit whole vertices or triangles.', at);
  if (positions !== normals) refuse('shape.mismatch', 'A shape has a different number of positions and normals.', at);
  if (indices === 0) refuse('shape.empty', 'A shape has no triangles.', at);
  return { vertices: positions / 12, triangles: indices / 12 };
}

/** Holds the totals, counted per body, before any geometry is allocated. */
function checkTotals({ bodies, shapes }) {
  const counts = new Map();
  let vertices = 0;
  let triangles = 0;
  bodies.forEach((body, i) => {
    const at = `bodies[${i}]`;
    if (!isObject(body)) refuse('body.invalid', 'A body is not an object.', at);
    if (typeof body.shape !== 'string' || !Object.hasOwn(shapes, body.shape)) refuse('body.shape', 'A body names a shape that is not in the file.', at);
    if (!counts.has(body.shape)) counts.set(body.shape, countShape(shapes[body.shape], at));
    vertices += counts.get(body.shape).vertices;
    triangles += counts.get(body.shape).triangles;
    if (triangles > LIMITS.triangles) refuse('limit.triangles', `The bodies have more than ${LIMITS.triangles} triangles in total.`, at);
    if (vertices > LIMITS.vertices) refuse('limit.vertices', `The bodies have more than ${LIMITS.vertices} vertices in total.`, at);
  });
}

function decode(text, at) {
  const bytes = Buffer.from(text, 'base64');
  if (bytes.toString('base64') !== text) refuse('shape.encoding', 'A shape holds geometry that is not canonical base64.', at);
  return bytes;
}
const readFloats = bytes => Float64Array.from({ length: bytes.length / 4 }, (_, i) => bytes.readFloatLE(i * 4));
const readUints = bytes => Uint32Array.from({ length: bytes.length / 4 }, (_, i) => bytes.readUInt32LE(i * 4));

/** A colour as lower-case #rrggbb, or #rrggbbaa when it is not opaque. */
function colourOf(value, at) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !COLOUR.test(value)) refuse('color.invalid', 'A colour is not written as #rgb, #rrggbb or #rrggbbaa.', at);
  let hex = value.slice(1).toLowerCase();
  if (hex.length === 3) hex = [...hex].map(c => c + c).join('');
  return `#${hex.length === 8 && hex.endsWith('ff') ? hex.slice(0, 6) : hex}`;
}

/** The colour each triangle gets from the shape's faces; undefined means the body colour. */
function faceColours(faces, triangles, at) {
  const colours = new Array(triangles).fill(undefined);
  if (faces === undefined) return colours;
  const invalid = () => refuse('faces.invalid', 'A shape has face ranges that are not whole, overlap or leave its triangles.', at);
  const whole = value => Number.isSafeInteger(value) && value >= 0;
  if (!Array.isArray(faces) || !faces.every(face => isObject(face) && whole(face.first) && whole(face.count))) invalid();
  let end = 0;
  for (const face of faces.toSorted((a, b) => a.first - b.first || a.count - b.count)) {
    const colour = colourOf(face.color, at);
    if (face.count === 0) continue;
    if (face.first < end || face.first + face.count > triangles) invalid();
    end = face.first + face.count;
    colours.fill(colour, face.first, end);
  }
  return colours;
}

function decodeShape(shape, at) {
  const positions = readFloats(decode(shape.positions, at));
  const normals = readFloats(decode(shape.normals, at));
  const indices = readUints(decode(shape.indices, at));
  if (!positions.every(Number.isFinite)) refuse('shape.coordinates', 'A shape has coordinates that are not finite numbers.', at);
  if (indices.some(index => index >= positions.length / 3)) refuse('shape.index', 'A shape has a triangle that points past its vertices.', at);
  return { positions, normals, indices, faces: faceColours(shape.faces, indices.length / 3, at), tolerance: shape.tolerance };
}

// ---- geometry -------------------------------------------------------------

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vertex = (values, i) => [values[i * 3], values[i * 3 + 1], values[i * 3 + 2]];

/** Unit vector, or null when it has no direction. */
function unit(v) {
  const length = Math.hypot(...v);
  return length > 0 && Number.isFinite(length) ? v.map(x => x / length) : null;
}

/** The column-major body matrix, with what is needed to turn its normals. */
function readMatrix(m, at) {
  const bad = () => refuse('body.matrix', 'A body matrix is not 16 finite numbers forming an affine, invertible transform.', at);
  if (!Array.isArray(m) || m.length !== 16 || !m.every(Number.isFinite)) bad();
  if (m[3] !== 0 || m[7] !== 0 || m[11] !== 0 || m[15] !== 1) bad();
  const columns = [m.slice(0, 3), m.slice(4, 7), m.slice(8, 11)];
  // The cofactor columns are the inverse transpose times the determinant.
  const cofactors = [cross(columns[1], columns[2]), cross(columns[2], columns[0]), cross(columns[0], columns[1])];
  const determinant = dot(columns[0], cofactors[0]);
  if (!Number.isFinite(determinant) || determinant === 0) bad();
  return { m, cofactors, mirrored: determinant < 0 };
}

/** Source positions with the body matrix applied: millimetres, Z up. */
function placePositions(source, { m }) {
  const placed = new Float64Array(source.length);
  for (let i = 0; i < source.length; i += 3) {
    for (let row = 0; row < 3; row++) {
      placed[i + row] = m[row] * source[i] + m[4 + row] * source[i + 1] + m[8 + row] * source[i + 2] + m[12 + row];
    }
  }
  return placed;
}

/** Millimetres Z up to metres Y up: (x, y, z) -> (x, z, -y) / 1000. */
function toGltfPositions(placed, at) {
  const out = new Float32Array(placed.length);
  for (let i = 0; i < placed.length; i += 3) {
    out[i] = placed[i] / 1000;
    out[i + 1] = placed[i + 2] / 1000;
    out[i + 2] = -placed[i + 1] / 1000;
  }
  if (!out.every(Number.isFinite)) refuse('shape.coordinates', 'A placed body has coordinates that are not finite numbers.', at);
  return out;
}

/** For each vertex, the normal of the first triangle around it that has an area. */
function faceNormals(positions, indices) {
  const normals = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    const corners = [indices[i], indices[i + 1], indices[i + 2]];
    const [a, b, c] = corners.map(k => vertex(positions, k));
    const normal = unit(cross(b.map((x, j) => x - a[j]), c.map((x, j) => x - a[j])));
    if (normal) for (const corner of corners) if (!normals.has(corner)) normals.set(corner, normal);
  }
  return normals;
}

function toGltfNormals(source, { cofactors, mirrored }, positions, indices) {
  const out = new Float32Array(source.length);
  const sign = mirrored ? -1 : 1;
  let fallback;
  for (let i = 0; i < source.length / 3; i++) {
    const n = vertex(source, i);
    const [x, y, z] = [0, 1, 2].map(row => sign * (cofactors[0][row] * n[0] + cofactors[1][row] * n[1] + cofactors[2][row] * n[2]));
    let normal = unit([x, z, -y]);
    if (!normal) {
      fallback ??= faceNormals(positions, indices);
      normal = fallback.get(i) ?? [0, 1, 0];
    }
    out.set(normal, i * 3);
  }
  return out;
}

function windOutwards(indices, { mirrored }) {
  if (!mirrored) return indices;
  const flipped = indices.slice();
  for (let i = 0; i < flipped.length; i += 3) {
    flipped[i + 1] = indices[i + 2];
    flipped[i + 2] = indices[i + 1];
  }
  return flipped;
}

function newBounds() {
  return { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
}
function grow(bounds, point) {
  for (let i = 0; i < 3; i++) {
    bounds.min[i] = Math.min(bounds.min[i], point[i]);
    bounds.max[i] = Math.max(bounds.max[i], point[i]);
  }
}
/** Bounds of the listed vertices, or of all of them. */
function boundsOf(values, indices) {
  const bounds = newBounds();
  if (indices) for (const i of indices) grow(bounds, vertex(values, i));
  else for (let i = 0; i < values.length / 3; i++) grow(bounds, vertex(values, i));
  return bounds;
}

/** Triangle indices grouped by colour, in the order the colours first appear. */
function groupByColour(indices, faces, bodyColour) {
  const groups = new Map();
  faces.forEach((faceColour, t) => {
    const colour = faceColour ?? bodyColour ?? GREY;
    if (!groups.has(colour)) groups.set(colour, []);
    groups.get(colour).push(indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]);
  });
  return groups;
}

function nodeName(bodyPath, index) {
  const last = Array.isArray(bodyPath) ? bodyPath.at(-1) : undefined;
  const clean = typeof last === 'string' ? [...last.replace(/\p{Cc}/gu, '').trim()].slice(0, 100).join('').trim() : '';
  return clean || `part ${index + 1}`;
}

function convertBody(body, index, shape) {
  const at = `bodies[${index}]`;
  const transform = readMatrix(body.matrix, at);
  const bodyColour = colourOf(body.color, at);
  const placed = placePositions(shape.positions, transform);
  const positions = toGltfPositions(placed, at);
  const indices = windOutwards(shape.indices, transform);
  return {
    name: nodeName(body.path, index),
    positions,
    normals: toGltfNormals(shape.normals, transform, positions, indices),
    groups: groupByColour(indices, shape.faces, bodyColour),
    usesGrey: bodyColour === undefined && shape.faces.includes(undefined),
    triangles: indices.length / 3,
    // Sizes follow the vertices that triangles use.
    sourceBounds: boundsOf(placed, indices),
    bounds: boundsOf(positions, indices),
    tolerance: shape.tolerance,
  };
}

// ---- writing the GLB ------------------------------------------------------

const linear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function materialFor(hex) {
  const channel = at => parseInt(hex.slice(at, at + 2), 16) / 255;
  const alpha = hex.length === 9 ? channel(7) : 1;
  return {
    name: hex,
    ...(alpha < 1 ? { alphaMode: 'BLEND' } : {}),
    pbrMetallicRoughness: {
      baseColorFactor: [linear(channel(1)), linear(channel(3)), linear(channel(5)), alpha],
      metallicFactor: 0,
      roughnessFactor: 0.6,
    },
  };
}

function writeValues(values, method) {
  const bytes = Buffer.alloc(values.length * 4);
  for (let i = 0; i < values.length; i++) bytes[method](values[i], i * 4);
  return bytes;
}

function createDocument() {
  const gltf = {
    asset: { version: '2.0', generator: 'agents-universe built-to-glb' },
    scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [],
  };
  const chunks = [];
  const materials = new Map();
  let length = 0;

  // Every value is four bytes wide, so each view starts on a 4-byte boundary.
  function addAccessor(bytes, target, accessor) {
    const bufferView = gltf.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, target }) - 1;
    chunks.push(bytes);
    length += bytes.length;
    return gltf.accessors.push({ bufferView, ...accessor }) - 1;
  }

  function material(hex) {
    if (!materials.has(hex)) materials.set(hex, gltf.materials.push(materialFor(hex)) - 1);
    return materials.get(hex);
  }

  function addBody({ name, positions, normals, groups }) {
    const count = positions.length / 3;
    const addVectors = (values, extra) => addAccessor(writeValues(values, 'writeFloatLE'), 34962, { componentType: 5126, count, type: 'VEC3', ...extra });
    const attributes = { POSITION: addVectors(positions, boundsOf(positions)), NORMAL: addVectors(normals) };
    const primitives = [...groups].map(([hex, indices]) => ({
      attributes,
      indices: addAccessor(writeValues(indices, 'writeUInt32LE'), 34963, { componentType: 5125, count: indices.length, type: 'SCALAR' }),
      material: material(hex),
    }));
    const mesh = gltf.meshes.push({ primitives }) - 1;
    gltf.scenes[0].nodes.push(gltf.nodes.push({ name, mesh }) - 1);
  }

  function toGlb() {
    gltf.buffers = [{ byteLength: length }];
    const text = Buffer.from(JSON.stringify(gltf));
    const json = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
    const header = values => writeValues(values, 'writeUInt32LE');
    return Buffer.concat([
      header([0x46546c67, 2, 28 + json.length + length, json.length, 0x4e4f534a]), json,
      header([length, 0x004e4942]), ...chunks,
    ]);
  }

  return { addBody, toGlb, colours: () => [...materials.keys()] };
}

// ---- report ---------------------------------------------------------------

const round = (value, digits) => Number(value.toFixed(digits)) || 0;
const size = ({ min, max }, digits) => {
  const [x, y, z] = [0, 1, 2].map(i => round(max[i] - min[i], digits));
  return { x, y, z };
};
function union(all) {
  const total = newBounds();
  for (const { min, max } of all) { grow(total, min); grow(total, max); }
  return total;
}

function notesFor(partsWithoutColour, { errors, warnings }) {
  const notes = [...LOSSES];
  if (errors) {
    notes.unshift(`The build command reported ${plural(errors, 'error')} and left those lines out, so the object can be incomplete: fix the design and export again before you use this GLB.`);
  }
  if (partsWithoutColour) notes.push(`${partsWithoutColour} part(s) had no colour and are neutral grey.`);
  if (warnings) notes.push(`The build command reported ${plural(warnings, 'warning')}; check the design in the build.`);
  return notes;
}

function describeParts(parts, colours, problems) {
  const bounds = union(parts.map(part => part.bounds));
  const sourceBounds = union(parts.map(part => part.sourceBounds));
  const partsWithoutColour = parts.filter(part => part.usesGrey).length;
  const tolerances = parts.map(part => part.tolerance);
  return resultReport([], {
    buildErrors: problems.errors,
    buildWarnings: problems.warnings,
    parts: parts.length,
    triangles: parts.reduce((sum, part) => sum + part.triangles, 0),
    partsWithoutColour,
    sizeMm: size(sourceBounds, 3),
    sizeM: size(bounds, 6),
    bounds: { min: bounds.min.map(v => round(v, 6)), max: bounds.max.map(v => round(v, 6)) },
    colours,
    // No names here: they are text from the file.
    partList: parts.map((part, index) => ({ index, triangles: part.triangles, colours: [...part.groups.keys()], sizeMm: size(part.sourceBounds, 3) })),
    ...(tolerances.every(Number.isFinite) ? { curveToleranceMm: tolerances.reduce((a, b) => Math.max(a, b)) } : {}),
    notes: notesFor(partsWithoutColour, problems),
  });
}

/** Pure conversion of a parsed "built 1" object. Throws an error with `code` and `message`. */
export function convertBuilt(json) {
  const problems = checkDocument(json);
  checkTotals(json);
  const shapes = new Map();
  const document = createDocument();
  const parts = json.bodies.map((body, index) => {
    if (!shapes.has(body.shape)) shapes.set(body.shape, decodeShape(json.shapes[body.shape], `bodies[${index}]`));
    const part = convertBody(body, index, shapes.get(body.shape));
    document.addBody(part);
    return part;
  });
  return { glb: document.toGlb(), report: describeParts(parts, document.colours(), problems) };
}

// ---- files and command line -----------------------------------------------

const sha256 = bytes => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
const portable = file => file.replaceAll('\\', '/');
const hasExtension = (file, extension) => safeRelativePath(file) && file.toLowerCase().endsWith(extension);
const insideProject = (root, target) => contained(root, target) && safeRelativePath(path.relative(root, target));

async function readSource(root, input) {
  if (!hasExtension(input, '.json')) refuse('input.path', 'The input must be a relative .json file path inside the project.', 'input');
  const target = await realpath(path.resolve(root, portable(input))).catch(() => refuse('input.missing', 'The input file does not exist.', 'input'));
  if (!insideProject(root, target)) refuse('input.path', 'The input leads outside the project or to a private file.', 'input');
  const handle = await open(target, 'r');
  try {
    const info = await handle.stat();
    if (!info.isFile()) refuse('input.missing', 'The input is not a file.', 'input');
    if (info.size > LIMITS.inputBytes) refuse('input.size', 'The input is larger than the 256 MiB limit.', 'input');
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

const refuseExisting = () => refuse('output.exists', 'The output file already exists and was not changed.', 'out');

async function resolveOutput(root, out) {
  if (!hasExtension(out, '.glb')) refuse('output.path', 'The output must be a relative .glb file path inside the project.', 'out');
  const wanted = path.resolve(root, portable(out));
  const noParent = () => refuse('output.parent', 'The folder for the output does not exist.', 'out');
  const parent = await realpath(path.dirname(wanted)).catch(noParent);
  if (!(await stat(parent)).isDirectory()) noParent();
  if (parent !== root && !insideProject(root, parent)) refuse('output.path', 'The output folder leads outside the project or to a private folder.', 'out');
  const target = path.join(parent, path.basename(wanted));
  // 'wx' alone could follow a dangling link out of the project.
  if (await lstat(target).catch(() => null)) refuseExisting();
  return target;
}

async function writeNew(target, bytes) {
  const handle = await open(target, 'wx').catch(error => {
    if (error.code === 'EEXIST') refuseExisting();
    throw error;
  });
  try {
    await handle.writeFile(bytes);
    await handle.close();
  } catch (error) {
    await handle.close().catch(() => {});
    await rm(target, { force: true });
    throw error;
  }
}

function parseJson(bytes) {
  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch {
    return refuse('input.json', 'The input file is not valid JSON.', 'input');
  }
}

function readArguments(args) {
  const errors = [];
  const flags = ['--project', '--input', '--out'];
  const options = parseFlags(args.slice(1), flags, errors);
  if (args[0] !== 'convert' || errors.length || flags.some(flag => !options[flag])) {
    refuse('cli.arguments', 'Use "convert" with --project, --input and --out once each; see --help.', 'arguments');
  }
  return options;
}

async function convertFile(args) {
  const options = readArguments(args);
  const rootErrors = [];
  const root = await projectRoot(options['--project'], rootErrors);
  if (!root) refuse(rootErrors[0].code, rootErrors[0].message, rootErrors[0].path);
  const source = await readSource(root, options['--input']);
  const target = await resolveOutput(root, options['--out']);
  const { glb, report } = convertBuilt(parseJson(source));
  await writeNew(target, glb);
  return {
    ...report,
    source: { path: portable(options['--input']), sha256: sha256(source) },
    output: { path: portable(options['--out']), sha256: sha256(glb), bytes: glb.length },
  };
}

export async function runCli(args) {
  if (args.length === 1 && args[0] === '--help') return resultReport([], { usage: USAGE });
  try {
    return await convertFile(args);
  } catch (error) {
    const known = error instanceof Refusal;
    return resultReport([{
      code: known ? error.code : 'convert.internal',
      path: known ? error.path : '$',
      message: known ? error.message : 'The conversion could not finish; nothing from the file is repeated here.',
    }]);
  }
}

// The real path, because a symlink install starts the script through a link.
const invoked = process.argv[1] ? await realpath(path.resolve(process.argv[1])).catch(() => null) : null;
if (invoked && import.meta.url === pathToFileURL(invoked).href) {
  const report = await runCli(process.argv.slice(2));
  console.log(report.usage ?? JSON.stringify(report));
  process.exitCode = report.ok ? 0 : 2;
}
