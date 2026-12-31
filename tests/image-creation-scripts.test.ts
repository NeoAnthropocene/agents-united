import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * Plan 036 S18, `image-creation`: the skill's one script is for the roles that hold a shell (the lead, the front-end architect), because the creative
 * designer cannot measure a file. It reads the header of each generated image (PNG, JPEG, WebP: dimensions only, never pixels), checks that the
 * provenance file she wrote beside it is complete and agrees with the file, that the ratio she asked for is the ratio she got, and that no asset took
 * more than three calls (one call and two regenerations). `--stamp` writes what it measured into the provenance files, which she cannot do.
 * The images here are header-only files built in a temporary folder: the script never decodes a pixel, so the dimensions are the known quantity.
 */

const SCRIPT = path.resolve('registry/skills/image-creation/scripts/image-check.mjs');
const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

const u32 = (n: number): Buffer => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};
const chunk = (type: string, data: Buffer): Buffer => Buffer.concat([u32(data.length), Buffer.from(type), data, u32(zlib.crc32(Buffer.concat([Buffer.from(type), data])))]);
/** A PNG that is only a signature, an IHDR and an IEND: a header reader reads it, a decoder does not. */
const png = (w: number, h: number): Buffer =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', Buffer.concat([u32(w), u32(h), Buffer.from([8, 2, 0, 0, 0])])), chunk('IEND', Buffer.alloc(0))]);
const u16 = (n: number): Buffer => {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n);
  return b;
};
/** SOI, one APP0 segment to step over, SOF0 with the size, EOI. */
const jpeg = (w: number, h: number): Buffer =>
  Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from([0xff, 0xe0]), u16(6), Buffer.from('JFIF'), Buffer.from([0xff, 0xc0]), u16(11), Buffer.from([8]), u16(h), u16(w), Buffer.from([1, 1, 0x11, 0]), Buffer.from([0xff, 0xd9])]);
const le24 = (n: number): Buffer => Buffer.from([n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff]);
const riff = (fourcc: string, payload: Buffer): Buffer => {
  const body = Buffer.concat([Buffer.from('WEBP'), Buffer.from(fourcc), Buffer.from([payload.length & 0xff, (payload.length >> 8) & 0xff, 0, 0]), payload]);
  return Buffer.concat([Buffer.from('RIFF'), Buffer.from([body.length & 0xff, (body.length >> 8) & 0xff, (body.length >> 16) & 0xff, 0]), body]);
};
const webpExtended = (w: number, h: number): Buffer => riff('VP8X', Buffer.concat([Buffer.from([0, 0, 0, 0]), le24(w - 1), le24(h - 1)]));
const webpLossless = (w: number, h: number): Buffer => {
  const bits = ((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14);
  const b = Buffer.alloc(4);
  b.writeUInt32LE(bits >>> 0);
  return riff('VP8L', Buffer.concat([Buffer.from([0x2f]), b]));
};
const webpLossy = (w: number, h: number): Buffer => {
  const wh = Buffer.alloc(4);
  wh.writeUInt16LE(w, 0);
  wh.writeUInt16LE(h, 2);
  return riff('VP8 ', Buffer.concat([Buffer.from([0x10, 0x02, 0x00]), Buffer.from([0x9d, 0x01, 0x2a]), wh]));
};

type Sidecar = Record<string, unknown>;
const sidecar = (file: string, asset: string, attempt: number, extra: Sidecar = {}, parameters: Sidecar = {}): Sidecar => ({
  file,
  asset,
  attempt,
  createdAt: '2026-10-09T09:12:00Z',
  server: 'image-gen (mcp-image 0.18.0)',
  model: 'gemini-nano-banana-2.1',
  prompt: 'A warm morning photograph of a sleepy dog on a cream sofa, soft window light, 50mm lens, shallow depth of field.',
  parameters: { aspectRatio: '4:5', imageSize: '2K', quality: 'fast', ...parameters },
  approvedBy: 'the user, in the brief: "go, two images, 2K"',
  estimatedCostUsd: 0.0504,
  disclosure: 'Generated with Gemini; carries an invisible SynthID mark; platform label: none required for this placement, checked 2026-10-09.',
  ...extra,
});

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'au-image-check-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const put = (name: string, bytes: Buffer, card?: Sidecar): void => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), bytes);
  if (card) fs.writeFileSync(path.join(dir, name.replace(/\.\w+$/, '.provenance.json')), `${JSON.stringify(card, null, 2)}\n`);
};

type Row = { file: string; format: string; width: number; height: number; nearestRatio: string; offPercent: number; bytes: number; sha256: string; sidecar: string };
type Finding = { file: string; type: string; detail: string };
type Report = { checked: number; images: Row[]; findings: Finding[]; calls: number; costUsd: number };
const json = (...args: string[]): { status: number | null; report: Report } => {
  const r = run(dir, ...args, '--json');
  return { status: r.status, report: JSON.parse(r.stdout) as Report };
};

describe('the header reader: PNG, JPEG and the three WebP encodings', () => {
  it('reads the dimensions, the format, the nearest ratio the server offers and how far off it is', () => {
    put('a.png', png(1856, 2304), sidecar('a.png', 'a', 1));
    put('b.jpg', jpeg(2752, 1536), sidecar('b.jpg', 'b', 1, {}, { aspectRatio: '16:9' }));
    put('c.webp', webpExtended(768, 1376), sidecar('c.webp', 'c', 1, {}, { aspectRatio: '9:16' }));
    put('d.webp', webpLossless(1024, 1024), sidecar('d.webp', 'd', 1, {}, { aspectRatio: '1:1' }));
    put('e.webp', webpLossy(1376, 768), sidecar('e.webp', 'e', 1, {}, { aspectRatio: '16:9' }));
    const { report } = json();
    expect(report.images.map(r => [r.file, r.format, r.width, r.height, r.nearestRatio])).toEqual([
      ['a.png', 'png', 1856, 2304, '4:5'],
      ['b.jpg', 'jpeg', 2752, 1536, '16:9'],
      ['c.webp', 'webp', 768, 1376, '9:16'],
      ['d.webp', 'webp', 1024, 1024, '1:1'],
      ['e.webp', 'webp', 1376, 768, '16:9'],
    ]);
    // the model's pixel grid is not the exact ratio: 1856 x 2304 is 0.69 percent off 4:5, 768 x 1376 is 0.78 percent off 9:16
    expect(report.images.map(r => r.offPercent)).toEqual([0.69, 0.78, 0.78, 0, 0.78]);
  });

  it('gives the byte count and the SHA-256 of the file', () => {
    const bytes = png(1024, 1024);
    put('a.png', bytes, sidecar('a.png', 'a', 1, {}, { aspectRatio: '1:1' }));
    const row = json().report.images[0]!;
    expect(row.bytes).toBe(bytes.length);
    expect(row.sha256).toBe(crypto.createHash('sha256').update(bytes).digest('hex'));
  });

  it('reports a file it cannot read as unreadable and carries on', () => {
    put('broken.png', Buffer.from('not an image at all'));
    put('ok.png', png(1024, 1024), sidecar('ok.png', 'ok', 1, {}, { aspectRatio: '1:1' }));
    const { status, report } = json();
    expect(status).toBe(1);
    expect(report.checked).toBe(2);
    expect(report.findings).toEqual([{ file: 'broken.png', type: 'unreadable', detail: expect.stringMatching(/header/i) }]);
  });
});

describe('the provenance file beside each image', () => {
  it('is clean and exits 0 when every image has a complete file that agrees with it', () => {
    put('hero-a1.png', png(1856, 2304), sidecar('hero-a1.png', 'hero', 1));
    put('banner-a1.png', png(2752, 1536), sidecar('banner-a1.png', 'banner', 1, {}, { aspectRatio: '16:9' }));
    const { status, report } = json();
    expect(status).toBe(0);
    expect(report.findings).toEqual([]);
    expect(report.calls).toBe(2);
    expect(report.costUsd).toBeCloseTo(0.1008, 5);
  });

  it('finds an image with no file, a file that names another image, and a file with missing fields', () => {
    put('bare.png', png(1024, 1024));
    put('moved.png', png(1024, 1024), sidecar('other.png', 'moved', 1, {}, { aspectRatio: '1:1' }));
    const thin = sidecar('thin.png', 'thin', 1, {}, { aspectRatio: '1:1' });
    delete thin.prompt;
    delete thin.approvedBy;
    delete thin.disclosure;
    put('thin.png', png(1024, 1024), thin);
    const { status, report } = json();
    expect(status).toBe(1);
    expect(report.findings.map(f => `${f.file} ${f.type}`)).toEqual(['bare.png no-sidecar', 'moved.png file-mismatch', 'thin.png incomplete']);
    expect(report.findings[2]!.detail).toMatch(/prompt/);
    expect(report.findings[2]!.detail).toMatch(/approvedBy/);
    expect(report.findings[2]!.detail).toMatch(/disclosure/);
  });

  it('rejects a file that is not JSON, an attempt that is not a positive whole number and a cost that is not a number', () => {
    put('junk.png', png(1024, 1024));
    fs.writeFileSync(path.join(dir, 'junk.provenance.json'), '{ not json');
    put('zero.png', png(1024, 1024), sidecar('zero.png', 'zero', 0, {}, { aspectRatio: '1:1' }));
    put('free.png', png(1024, 1024), sidecar('free.png', 'free', 1, { estimatedCostUsd: 'cheap' }, { aspectRatio: '1:1' }));
    const { report } = json();
    expect(report.findings.map(f => `${f.file} ${f.type}`)).toEqual(['free.png incomplete', 'junk.png incomplete', 'zero.png incomplete']);
    expect(report.findings[1]!.detail).toMatch(/not JSON/);
    expect(report.findings[2]!.detail).toMatch(/attempt/);
  });

  it('finds a provenance file with no image beside it', () => {
    fs.writeFileSync(path.join(dir, 'ghost.provenance.json'), `${JSON.stringify(sidecar('ghost.png', 'ghost', 1))}\n`);
    expect(json().report.findings).toEqual([{ file: 'ghost.provenance.json', type: 'orphan-sidecar', detail: expect.stringContaining('ghost.png') }]);
  });
});

describe('the ratio she asked for is the ratio she got', () => {
  it('flags a square delivered for a 16:9 request and accepts the server\'s own rounding (928 x 1152 for 4:5)', () => {
    put('ok-a1.png', png(928, 1152), sidecar('ok-a1.png', 'ok', 1));
    put('wide-a1.png', png(2048, 2048), sidecar('wide-a1.png', 'wide', 1, {}, { aspectRatio: '16:9' }));
    const { report } = json();
    expect(report.findings.map(f => `${f.file} ${f.type}`)).toEqual(['wide-a1.png ratio']);
    expect(report.findings[0]!.detail).toMatch(/asked 16:9.*got 2048 x 2048.*1:1/);
  });

  it('calls a ratio the server does not offer an incomplete file: 1.91:1 is asked as 16:9 and cropped in the design', () => {
    put('feed-a1.png', png(1376, 768), sidecar('feed-a1.png', 'feed', 1, {}, { aspectRatio: '1.91:1' }));
    const { report } = json();
    expect(report.findings.map(f => f.type)).toEqual(['incomplete']);
    expect(report.findings[0]!.detail).toMatch(/1\.91:1 is not one the server offers/);
  });
});

describe('the cap of three calls per asset', () => {
  it('finds an asset with a fourth image and names the asset', () => {
    for (const n of [1, 2, 3, 4]) put(`hero-a${n}.png`, png(1856, 2304), sidecar(`hero-a${n}.png`, 'hero', Math.min(n, 3)));
    const { report } = json();
    expect(report.findings).toEqual([{ file: 'hero', type: 'attempts', detail: expect.stringMatching(/4 images.*cap is 3/) }]);
    expect(report.calls).toBe(4);
  });

  it('takes another cap from --max-attempts', () => {
    for (const n of [1, 2]) put(`hero-a${n}.png`, png(1856, 2304), sidecar(`hero-a${n}.png`, 'hero', n));
    expect(json('--max-attempts', '1').report.findings.map(f => f.type)).toEqual(['attempts']);
    expect(json('--max-attempts', '2').report.findings).toEqual([]);
  });
});

describe('--stamp writes what was measured into the provenance file, and nothing else', () => {
  it('adds measured size and hash once, leaves the other fields alone, and later runs compare against it', () => {
    const bytes = png(1856, 2304);
    put('hero-a1.png', bytes, sidecar('hero-a1.png', 'hero', 1));
    const before = JSON.parse(fs.readFileSync(path.join(dir, 'hero-a1.provenance.json'), 'utf8')) as Sidecar;
    expect(run(dir, '--stamp').status).toBe(0);
    const after = JSON.parse(fs.readFileSync(path.join(dir, 'hero-a1.provenance.json'), 'utf8')) as Sidecar;
    expect(after.measured).toEqual({ width: 1856, height: 2304, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
    const { measured: _measured, ...rest } = after;
    expect(rest).toEqual(before);
    expect(json().report.findings).toEqual([]);
    // the file changes after it was recorded: the next run says so, and stamping again does not rewrite the record to hide it
    fs.writeFileSync(path.join(dir, 'hero-a1.png'), png(1856, 2305));
    expect(json().report.findings.map(f => f.type)).toEqual(['measured-mismatch']);
    run(dir, '--stamp');
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'hero-a1.provenance.json'), 'utf8'))).toEqual(after);
    expect(json().report.findings.map(f => f.type)).toEqual(['measured-mismatch']);
  });

  it('does not stamp without the flag, and does not touch an image that has no file or an unreadable one', () => {
    put('hero-a1.png', png(1856, 2304), sidecar('hero-a1.png', 'hero', 1));
    json();
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'hero-a1.provenance.json'), 'utf8'))).not.toHaveProperty('measured');
    put('bare.png', png(1024, 1024));
    run(dir, '--stamp');
    expect(fs.existsSync(path.join(dir, 'bare.provenance.json'))).toBe(false);
  });
});

describe('the command line', () => {
  it('prints one line per image, the findings, and a summary with the recorded cost', () => {
    put('hero-a1.png', png(1856, 2304), sidecar('hero-a1.png', 'hero', 1));
    put('wide-a1.png', png(2048, 2048), sidecar('wide-a1.png', 'wide', 1, {}, { aspectRatio: '16:9' }));
    const r = run(dir);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^hero-a1\.png +png +1856 x 2304 +4:5 +\d+ B +sha256:[0-9a-f]{12} +provenance ok$/m);
    expect(r.stdout).toMatch(/^wide-a1\.png +png +2048 x 2048 +1:1 +\d+ B +sha256:[0-9a-f]{12} +provenance ok$/m);
    expect(r.stdout).toMatch(/^wide-a1\.png +ratio +asked 16:9, got 2048 x 2048 \(1:1\)/m);
    expect(r.stdout).toMatch(/checked 2 images; 1 finding \(ratio 1\); 2 calls recorded, estimated cost 0\.10 USD/);
  });

  it('walks sub-folders and lists files in name order', () => {
    put('b/two.png', png(1024, 1024), sidecar('two.png', 'two', 1, {}, { aspectRatio: '1:1' }));
    put('a/one.png', png(1024, 1024), sidecar('one.png', 'one', 1, {}, { aspectRatio: '1:1' }));
    expect(json().report.images.map(r => r.file)).toEqual(['a/one.png', 'b/two.png']);
  });

  it('says so, and exits 0, for a folder with no images', () => {
    const r = run(dir);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/checked 0 images; no findings/);
  });

  it('exits 2 with a usage line for no folder, a folder that is not there, an unknown option and a bad cap', () => {
    for (const args of [[], [path.join(dir, 'nope')], [dir, '--frobnicate'], [dir, '--max-attempts', 'x']]) {
      const r = run(...args);
      expect(r.status, JSON.stringify(args)).toBe(2);
      expect(r.stderr, JSON.stringify(args)).toMatch(/usage: node image-check\.mjs|cannot read/);
    }
  });
});

describe('local provenance records and privacy/secret guards', () => {
  const localSidecar = (file: string, asset: string, attempt: number, extra: Sidecar = {}, parameters: Sidecar = {}): Sidecar => ({
    file,
    asset,
    attempt,
    createdAt: '2026-11-30T09:12:00Z',
    route: 'local',
    server: 'local (stable-diffusion.cpp master-1117-0d71f96)',
    model: 'Z-Image Turbo (text to image)',
    modelRevision: 'c61c0e422dc8b541b7548cf33a4ef8302b0f8085',
    runtime: 'master-1117-0d71f96',
    prompt: 'A warm morning photograph of a sleepy dog on a cream sofa, soft window light, 50mm lens, shallow depth of field.',
    seed: 42,
    parameters: { aspectRatio: '4:5', imageSize: '1K', width: 816, height: 1024, steps: 8, ...parameters },
    approvedBy: 'the user: go, one image, local, 4:5',
    estimatedCostUsd: 0,
    disclosure: 'Generated locally with Z-Image Turbo (text to image); no provider mark. Platform label: label rule not checked.',
    inputImages: [],
    usedIn: ['feed-4x5.svg'],
    notes: 'Opened with Read.',
    ...extra,
  });

  it('accepts a valid local provenance record alongside a hosted record, stamps cleanly, and enforces the 3-attempt cap', () => {
    put('local-a1.png', png(816, 1024), localSidecar('local-a1.png', 'local-hero', 1));
    put('hosted-a1.png', png(1856, 2304), sidecar('hosted-a1.png', 'hosted-hero', 1));
    const { status, report } = json();
    expect(status).toBe(0);
    expect(report.findings).toEqual([]);
    expect(report.calls).toBe(2);
    expect(report.costUsd).toBeCloseTo(0.0504, 5);
    expect(run(dir, '--stamp').status).toBe(0);

    for (const n of [2, 3, 4]) put(`local-a${n}.png`, png(816, 1024), localSidecar(`local-a${n}.png`, 'local-hero', Math.min(n, 3)));
    expect(json().report.findings).toEqual([{ file: 'local-hero', type: 'attempts', detail: expect.stringMatching(/4 images.*cap is 3/) }]);
  });

  it('rejects a local record lacking 40-hex modelRevision, runtime, integer seed or prompt', () => {
    const noRev = localSidecar('norev.png', 'norev', 1);
    delete noRev.modelRevision;
    put('norev.png', png(816, 1024), noRev);
    put('shortrev.png', png(816, 1024), localSidecar('shortrev.png', 'shortrev', 1, { modelRevision: 'c61c0e422dc8' }));
    put('badhex.png', png(816, 1024), localSidecar('badhex.png', 'badhex', 1, { modelRevision: 'g'.repeat(40) }));

    const noRuntime = localSidecar('noruntime.png', 'noruntime', 1);
    delete noRuntime.runtime;
    put('noruntime.png', png(816, 1024), noRuntime);

    const noSeed = localSidecar('noseed.png', 'noseed', 1);
    delete noSeed.seed;
    put('noseed.png', png(816, 1024), noSeed);
    put('floatseed.png', png(816, 1024), localSidecar('floatseed.png', 'floatseed', 1, { seed: 42.5 }));

    const noPrompt = localSidecar('noprompt.png', 'noprompt', 1);
    delete noPrompt.prompt;
    put('noprompt.png', png(816, 1024), noPrompt);

    const { status, report } = json();
    expect(status).toBe(1);
    expect(report.findings.map(f => `${f.file} ${f.type}`)).toEqual([
      'badhex.png incomplete',
      'floatseed.png incomplete',
      'noprompt.png incomplete',
      'norev.png incomplete',
      'noruntime.png incomplete',
      'noseed.png incomplete',
      'shortrev.png incomplete',
    ]);
    expect(report.findings[0]!.detail).toMatch(/modelRevision/);
    expect(report.findings[1]!.detail).toMatch(/seed/);
    expect(report.findings[2]!.detail).toMatch(/prompt/);
    expect(report.findings[3]!.detail).toMatch(/modelRevision/);
    expect(report.findings[4]!.detail).toMatch(/runtime/);
    expect(report.findings[5]!.detail).toMatch(/seed/);
    expect(report.findings[6]!.detail).toMatch(/modelRevision/);
  });

  it('rejects any record holding an absolute path, a user name field, or a token-like string, while keeping https URLs allowed', () => {
    put('winpath.png', png(816, 1024), localSidecar('winpath.png', 'winpath', 1, { notes: 'Saved from C:\\Users\\sam\\hero.png' }));
    put('homepath.png', png(816, 1024), localSidecar('homepath.png', 'homepath', 1, { usedIn: ['/home/sam/site/hero.svg'] }));
    put('macpath.png', png(1856, 2304), sidecar('macpath.png', 'macpath', 1, { inputImages: [{ path: '/Users/sam/photo.png' }] }));
    put('uname.png', png(816, 1024), localSidecar('uname.png', 'uname', 1, { userName: 'sam' }));
    put('nesteduser.png', png(1856, 2304), sidecar('nesteduser.png', 'nesteduser', 1, { meta: { user_name: 'sam' } }));
    put('hftoken.png', png(816, 1024), localSidecar('hftoken.png', 'hftoken', 1, { notes: `token hf_${'A'.repeat(24)} leaked` }));
    put('hostedurl.png', png(1856, 2304), sidecar('hostedurl.png', 'hostedurl', 1, { notes: 'Policy https://example.com/policy checked.' }));

    const { status, report } = json();
    expect(status).toBe(1);
    expect(report.findings.map(f => `${f.file} ${f.type}`)).toEqual([
      'hftoken.png incomplete',
      'homepath.png incomplete',
      'macpath.png incomplete',
      'nesteduser.png incomplete',
      'uname.png incomplete',
      'winpath.png incomplete',
    ]);
    expect(report.findings[0]!.detail).toMatch(/token/i);
    expect(report.findings[1]!.detail).toMatch(/absolute path/i);
    expect(report.findings[2]!.detail).toMatch(/absolute path/i);
    expect(report.findings[3]!.detail).toMatch(/user-name/i);
    expect(report.findings[4]!.detail).toMatch(/user-name/i);
    expect(report.findings[5]!.detail).toMatch(/absolute path/i);
  });

  it('rejects a record whose server starts with local when route is missing or not local', () => {
    const noRoute = localSidecar('noroute.png', 'noroute', 1);
    delete noRoute.route;
    put('noroute.png', png(816, 1024), noRoute);
    put('wrongroute.png', png(816, 1024), localSidecar('wrongroute.png', 'wrongroute', 1, { route: 'hosted' }));
    const { status, report } = json();
    expect(status).toBe(1);
    expect(report.findings.map(f => `${f.file} ${f.type}`)).toEqual(['noroute.png incomplete', 'wrongroute.png incomplete']);
    expect(report.findings[0]!.detail).toMatch(/local server needs route: local/);
    expect(report.findings[1]!.detail).toMatch(/local server needs route: local/);
  });

  it('requires a local record disclosure to contain locally (case-insensitive)', () => {
    put('nodisc.png', png(816, 1024), localSidecar('nodisc.png', 'nodisc', 1, {
      disclosure: 'Generated with Z-Image Turbo (text to image); no provider mark. Platform label: label rule not checked.',
    }));
    put('upperdisc.png', png(816, 1024), localSidecar('upperdisc.png', 'upperdisc', 1, {
      disclosure: 'Generated LOCALLY with Z-Image Turbo (text to image); no provider mark. Platform label: label rule not checked.',
    }));
    const { status, report } = json();
    expect(status).toBe(1);
    expect(report.findings.map(f => `${f.file} ${f.type}`)).toEqual(['nodisc.png incomplete']);
    expect(report.findings[0]!.detail).toMatch(/locally/i);
  });

  it('requires a local record estimatedCostUsd to be exactly 0 while hosted records keep non-zero costs', () => {
    put('paidlocal.png', png(816, 1024), localSidecar('paidlocal.png', 'paidlocal', 1, { estimatedCostUsd: 0.0504 }));
    put('hostedok.png', png(1856, 2304), sidecar('hostedok.png', 'hostedok', 1, { estimatedCostUsd: 0.0504 }));
    const { status, report } = json();
    expect(status).toBe(1);
    expect(report.findings.map(f => `${f.file} ${f.type}`)).toEqual(['paidlocal.png incomplete']);
    expect(report.findings[0]!.detail).toMatch(/estimatedCostUsd.*0/i);
  });

  it('rejects /root/, /mnt/, ~/ and UNC paths while keeping https URLs allowed', () => {
    put('rootpath.png', png(816, 1024), localSidecar('rootpath.png', 'rootpath', 1, { notes: 'Saved at /root/work/hero.png' }));
    put('mntpath.png', png(816, 1024), localSidecar('mntpath.png', 'mntpath', 1, { usedIn: ['/mnt/d/site/hero.svg'] }));
    put('tildepath.png', png(816, 1024), localSidecar('tildepath.png', 'tildepath', 1, { inputImages: [{ path: '~/Pictures/ref.png' }] }));
    put('uncpath.png', png(816, 1024), localSidecar('uncpath.png', 'uncpath', 1, { notes: 'Copied from \\\\fileserver\\share\\hero.png' }));
    put('httpsok.png', png(1856, 2304), sidecar('httpsok.png', 'httpsok', 1, { notes: 'Policy https://example.com/root/policy checked.' }));
    const { status, report } = json();
    expect(status).toBe(1);
    expect(report.findings.map(f => `${f.file} ${f.type}`)).toEqual([
      'mntpath.png incomplete',
      'rootpath.png incomplete',
      'tildepath.png incomplete',
      'uncpath.png incomplete',
    ]);
    for (const f of report.findings) expect(f.detail).toMatch(/absolute path/i);
  });
});

describe('a picture from another connected service (route: service)', () => {
  const other = (extra: Sidecar = {}, parameters: Sidecar = {}): Sidecar => sidecar('a.png', 'hero', 1,
    { route: 'service', server: 'Example Pictures', tool: 'make_picture', model: 'not stated', ...extra }, { aspectRatio: '2:1', imageSize: 'not offered', ...parameters });

  it('takes a ratio the image server does not offer, and no dollar price when a note says why', () => {
    put('a.png', png(2000, 1000), other({ estimatedCostUsd: null, costNote: 'billed in credits; no dollar price published' }));
    const out = run(dir);
    expect(out.status, out.stdout).toBe(0);
  });

  it('still wants the tool, and a cost as a number or a note', () => {
    put('a.png', png(2000, 1000), other({ tool: undefined, estimatedCostUsd: null }));
    const out = run(dir);
    expect(out.status).toBe(1);
    expect(out.stdout).toContain('missing tool');
    expect(out.stdout).toContain('estimatedCostUsd must be a number');
  });

  it('gives no such room to a record of the image server', () => {
    put('a.png', png(2000, 1000), sidecar('a.png', 'hero', 1, { estimatedCostUsd: null, costNote: 'x' }, { aspectRatio: '2:1' }));
    const out = run(dir);
    expect(out.stdout).toContain('is not one the server offers');
    expect(out.stdout).toContain('estimatedCostUsd must be a number');
  });
});
