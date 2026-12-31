// How far each accent in finished music is from its cue point. Timing only: it cannot hear whether the music is good.
import { realpathSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const MARKS = ['hard', 'change', 'optional'];
const WINDOW = 1024, LEAD = 5, REACH = 0.2, MAX_BYTES = 256 * 1024 * 1024;
const LIST = 'Wrong cue list. Expected {"fps":30,"cues":[{"id":"door","frame":56,"mark":"hard"}]}: whole frames inside the music, ids used once, mark hard, change or optional.';
const SOUND = 'Expected a mono or stereo PCM WAV of 16 or 24 bit, at most 256 MiB.';
const USAGE = 'Usage: node measure-accents.mjs <music.wav> <cues.json>. Exit 0: every hard accent is within one frame. 2: one is not. 1: wrong call or file.';

function mono(buffer) {
  const fail = () => { throw new Error(SOUND); };
  if (!Buffer.isBuffer(buffer) || buffer.length < 44 || buffer.toString('latin1', 0, 4) !== 'RIFF' || buffer.toString('latin1', 8, 12) !== 'WAVE') fail();
  let format, data;
  for (let at = 12; at + 8 <= buffer.length && !data;) {
    const id = buffer.toString('latin1', at, at + 4), size = buffer.readUInt32LE(at + 4), body = buffer.subarray(at + 8, at + 8 + size);
    if (body.length < size) fail();
    if (id === 'fmt ' && size >= 16) format = body;
    if (id === 'data') data = body;
    at += 8 + size + size % 2;
  }
  if (!format || !data?.length) fail();
  const code = format.readUInt16LE(0) === 0xfffe && format.length >= 26 ? format.readUInt16LE(24) : format.readUInt16LE(0);
  const channels = format.readUInt16LE(2), rate = format.readUInt32LE(4), bytes = format.readUInt16LE(14) / 8;
  if (code !== 1 || ![1, 2].includes(channels) || ![2, 3].includes(bytes) || rate < 8000 || rate > 192000) fail();
  const sound = new Float64Array(Math.floor(data.length / (channels * bytes)));
  for (let i = 0; i < sound.length; i++) {
    for (let c = 0; c < channels; c++) sound[i] += data.readIntLE((i * channels + c) * bytes, bytes) / 2 ** (bytes * 8 - 1) / channels;
  }
  return { sound, rate };
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let size = 2; size <= n; size *= 2) for (let k = 0; k < size / 2; k++) {
    const angle = -2 * Math.PI * k / size, c = Math.cos(angle), s = Math.sin(angle);
    for (let a = k; a < n; a += size) {
      const b = a + size / 2, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}

// Sudden rises over all pitches, one value every 5 ms, and the moments where such a rise is at its height.
// LEAD adds silence in front, for a sound on the first frame. Below a tenth of the strongest rise it is ripple in a held sound.
function starts({ sound, rate }) {
  const step = Math.round(rate / 200), count = Math.floor(sound.length / step) + LEAD, rise = new Float64Array(count);
  let before;
  for (let i = 0; i < count; i++) {
    const re = new Float64Array(WINDOW), im = new Float64Array(WINDOW), first = (i - LEAD) * step - WINDOW / 2;
    for (let n = 0; n < WINDOW; n++) re[n] = (sound[first + n] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * n / (WINDOW - 1)));
    fft(re, im);
    const now = new Float64Array(WINDOW / 2 + 1);
    for (let k = 0; k < now.length; k++) {
      now[k] = Math.log1p(200 * Math.hypot(re[k], im[k]));
      if (before && now[k] > before[k]) rise[i] += now[k] - before[k];
    }
    before = now;
  }
  const smooth = rise.map((value, i) => (value + (rise[i - 1] ?? 0) + (rise[i + 1] ?? 0)) / 3);
  const floor = Math.max([...smooth].sort((a, b) => a - b)[Math.floor(count * 0.75)] ?? 0, smooth.reduce((a, b) => Math.max(a, b), 0) / 10);
  const found = [];
  for (let i = 2; i < count - 2; i++) {
    if (smooth[i] > floor && smooth[i] === Math.max(...smooth.subarray(i - 2, i + 3))) found.push({ at: (i - LEAD) * step / rate, strength: smooth[i] });
  }
  return found;
}

function checked(list, seconds) {
  const { fps, cues } = list ?? {};
  if (!(Number.isFinite(fps) && fps >= 1 && fps <= 240) || !Array.isArray(cues) || !cues.length) throw new Error(LIST);
  for (const cue of cues) {
    if (typeof cue?.id !== 'string' || !cue.id.trim() || !Number.isInteger(cue.frame) || cue.frame < 0 || cue.frame / fps >= seconds || !MARKS.includes(cue.mark)) throw new Error(LIST);
  }
  if (new Set(cues.map(cue => cue.id)).size !== cues.length) throw new Error(LIST);
  return { fps, cues };
}

export function measureAccents(buffer, list) {
  const wave = mono(buffer), { fps, cues } = checked(list, wave.sound.length / wave.rate), found = starts(wave);
  const ms = seconds => Math.round(seconds * 1000);
  const rows = cues.map(({ id, frame, mark }) => {
    const cue = frame / fps, gaps = cues.filter(other => other.frame !== frame).map(other => Math.abs(other.frame - frame) / fps / 2);
    const near = found.filter(({ at }) => Math.abs(at - cue) <= Math.min(REACH, ...gaps));
    const row = { id, frame, mark, cueSeconds: Number(cue.toFixed(3)), offsetMs: null, nearestMs: null, strongerThanPercent: null, withinOneFrame: mark === 'hard' ? false : null };
    if (!near.length) return row;
    const strongest = near.reduce((a, b) => (b.strength > a.strength ? b : a));
    const nearest = near.reduce((a, b) => (Math.abs(b.at - cue) < Math.abs(a.at - cue) ? b : a));
    row.offsetMs = ms(strongest.at - cue);
    row.nearestMs = ms(nearest.at - cue);
    row.strongerThanPercent = Math.round(100 * found.filter(({ strength }) => strength < strongest.strength).length / found.length);
    if (mark === 'hard') row.withinOneFrame = Math.abs(strongest.at - cue) <= 1 / fps;
    return row;
  });
  return { fps, hardWithinOneFrame: rows.every(row => row.withinOneFrame !== false), listening: 'unverified', cues: rows };
}

async function main([wav, cues, ...rest]) {
  if (!wav || !cues || rest.length) throw new Error(USAGE);
  const size = (await stat(wav)).size;
  if (size > MAX_BYTES) throw new Error(SOUND);
  let list;
  const text = await readFile(cues, 'utf8');
  try { list = JSON.parse(text); } catch { throw new Error(LIST); }
  const result = measureAccents(await readFile(wav), list);
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.hardWithinOneFrame ? 0 : 2;
}

let isEntry = false;
try { isEntry = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; } catch { /* imported */ }
if (isEntry) main(process.argv.slice(2)).catch(error => {
  console.error([LIST, SOUND, USAGE].includes(error.message) ? error.message : `Cannot read the files. ${USAGE}`);
  process.exitCode = 1;
});
