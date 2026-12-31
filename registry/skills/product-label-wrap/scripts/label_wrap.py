"""Put a label on a product in a moving clip, with imprint-glsl's own code (scripts/imprint, MIT).

Their trackers carry pixel windows and priors for their five shots. This driver reads those values
from the user's clip and its SAM 3.1 mask instead, then calls their code unchanged in spirit.

  python label_wrap.py shot  --clip C --masks M --depth D --art A --dir S [--normal N] [--far-bright]
  python label_wrap.py can   --dir S [--wrap auto|front|full] [--gloss G] [--edge-soft E] [--register]
  python label_wrap.py flat  --dir S [--inset x0,y0,x1,y1] [--gloss G] [--edge-soft E]
  python label_wrap.py panel --clip C --masks M --dir S [--font F] [--rake DEG] [--focal auto|PX] [--lang en|tr]
  python label_wrap.py model --art A --dir S [--turn DEG] [--size WxH] [--tall T] [--fit height|pad]
  python label_wrap.py turn  --dir S [--clip FRAMES]
  python label_wrap.py check --dir S

A shot folder S holds plates/1.mp4 (960x720, 120 frames), maps/1-*.json and 1-*.png, art.png and
the film. Every step prints what it measured; `check` measures the result against the clip itself.
The panel route runs imprint-panels' code (scripts/panels, MIT) on a control panel behind flat glass:
its shot folder holds media/1.mp4 (1280x720), shot.json, panel.json, tr.json and assets/.
The turning-can route (`model`, `turn`) is ours: the can is built in 3D first and the clip made from its depth
(scripts/turn_3d.py); its shot folder holds model/ and clip/.
"""

import argparse
import json
import math
import os
import subprocess
import sys
from pathlib import Path

import cv2 as cv
import numpy as np

HERE = Path(__file__).resolve().parent
CODE = HERE / "imprint"
W, H, FRAMES = 960, 720, 120
SPIN_PERIOD = int(os.getenv("LABEL_WRAP_SPIN_PERIOD", "8"))  # frames; longer smears a turn that starts suddenly
FACE_PERIOD = int(os.getenv("LABEL_WRAP_FACE_PERIOD", "16"))  # frames, for a flat face's corners
TRACK_PERIOD = int(os.getenv("LABEL_WRAP_TRACK_PERIOD", "12"))  # frames, for the outline
SIZE_PERIOD = int(os.getenv("LABEL_WRAP_SIZE_PERIOD", "48"))  # frames, for a can's size and lean on screen


def their(shot):
    """Import their modules with the shot folder as their ROOT."""
    os.environ["IMPRINT_ROOT"] = str(Path(shot).resolve())
    if str(CODE) not in sys.path:
        sys.path.insert(0, str(CODE))


def say(*a):
    print(*a, flush=True)


# ---------------------------------------------------------------- shot folder


def read_video(path):
    v = cv.VideoCapture(str(path))
    out = []
    while True:
        ok, f = v.read()
        if not ok:
            break
        out.append(f)
    v.release()
    return out


def read_masks(path):
    p = Path(path)
    if p.is_dir():
        files = sorted(x for x in p.iterdir() if x.suffix.lower() in (".png", ".jpg", ".webp"))
        return [cv.imread(str(f), cv.IMREAD_GRAYSCALE) for f in files]
    return [cv.cvtColor(f, cv.COLOR_BGR2GRAY) for f in read_video(p)]


def to_plate(im, interp=cv.INTER_AREA):
    """Centre-crop to 4:3, then scale to their 960 x 720."""
    h, w = im.shape[:2]
    if w * 3 > h * 4:
        cw = h * 4 // 3
        im = im[:, (w - cw) // 2 : (w - cw) // 2 + cw]
    else:
        ch = w * 3 // 4
        im = im[(h - ch) // 2 : (h - ch) // 2 + ch]
    return cv.resize(im, (W, H), interpolation=interp)


def rle(mask):
    """Their run-length form: 'start length' pairs, 1-based, row-major."""
    flat = (mask.ravel() > 127).astype(np.int8)
    d = np.diff(np.r_[0, flat, 0])
    starts, ends = np.where(d == 1)[0], np.where(d == -1)[0]
    return " ".join(f"{s + 1} {e - s}" for s, e in zip(starts, ends))


def biggest_convex(mask):
    """The product's silhouette: its largest part, holes and notches (splash, fingers) closed by the hull."""
    m = (mask > 127).astype(np.uint8) * 255
    cs = cv.findContours(m, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE)[0]
    out = np.zeros_like(m)
    if cs:
        c = max(cs, key=cv.contourArea)
        cv.fillPoly(out, [cv.convexHull(c)], 255)
    return out


def normals_from_depth(depth, near_bright, focal=1100.0):
    """Their map rule, read off the author's own normal picture and the shader:
    red = (1 - right)/2, green = (1 + up)/2, blue = (1 + to camera)/2; depth picture far = white."""
    d = depth.astype(np.float64)
    d = d[..., :3].mean(2) if d.ndim == 3 else d
    d /= 65535 if d.max() > 255 else 255
    far = 1 - d if near_bright else d
    z = 1 + 0.6 * cv.GaussianBlur(far, (0, 0), 3)  # relative depth has no unit: the tilt is a guess
    h, w = far.shape
    x, y = np.meshgrid(np.arange(w) - w / 2, np.arange(h) - h / 2)
    p = np.dstack([x * z / focal, y * z / focal, z])
    gx = cv.Sobel(p, cv.CV_64F, 1, 0, ksize=3).reshape(-1, 3)
    gy = cv.Sobel(p, cv.CV_64F, 0, 1, ksize=3).reshape(-1, 3)
    n = np.cross(gx, gy).reshape(h, w, 3)
    n[0], n[-1], n[:, 0], n[:, -1] = n[1], n[-2], n[:, 1], n[:, -2]
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-12)
    n *= -np.sign(n[..., 2:])
    right, up, near = n[..., 0], -n[..., 1], -n[..., 2]
    rgb = np.dstack([(1 - right) / 2, (1 + up) / 2, (1 + near) / 2])
    return np.round(far * 255).astype(np.uint8), np.round(rgb[..., ::-1] * 255).astype(np.uint8)


def cmd_shot(a):
    S = Path(a.dir)
    (S / "plates").mkdir(parents=True, exist_ok=True)
    (S / "maps").mkdir(exist_ok=True)
    clip = read_video(a.clip)
    masks = read_masks(a.masks)
    if len(clip) < FRAMES:
        sys.exit(f"the clip has {len(clip)} frames; this route needs {FRAMES} (5 s at 24 fps)")
    if len(masks) < FRAMES:
        sys.exit(f"the masks have {len(masks)} frames; one per clip frame is needed")
    clip, masks = clip[:FRAMES], masks[:FRAMES]
    ff = subprocess.Popen(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24",
         "-s", f"{W}x{H}", "-r", "24", "-i", "pipe:0", "-c:v", "libx264", "-crf", "8", "-pix_fmt", "yuv420p",
         str(S / "plates" / "1.mp4")], stdin=subprocess.PIPE)
    for f in clip:
        ff.stdin.write(to_plate(f).tobytes())
    ff.stdin.close()
    if ff.wait():
        sys.exit("ffmpeg failed to write the plate")
    plate_masks = [to_plate(m, cv.INTER_LINEAR) for m in masks]
    (S / "maps" / "1-sam.json").write_text(json.dumps({"rle": [rle(m) for m in plate_masks]}))
    empty = [n for n, m in enumerate(plate_masks) if (m > 127).sum() < 500]
    depth = cv.imread(str(a.depth), cv.IMREAD_UNCHANGED)
    if depth is None:
        sys.exit(f"cannot read the depth picture {a.depth}")
    far, normal = normals_from_depth(to_plate(depth), not a.far_bright)
    if a.normal:
        normal = to_plate(cv.imread(str(a.normal), cv.IMREAD_COLOR))
    cv.imwrite(str(S / "maps" / "1-depth.png"), cv.merge([far, far, far]))
    cv.imwrite(str(S / "maps" / "1-normal.png"), normal)
    art = cv.imread(str(a.art), cv.IMREAD_UNCHANGED)
    if art is None or art.ndim != 3 or art.shape[2] != 4:
        sys.exit("the artwork must be an 8-bit RGBA PNG with an alpha channel")
    cv.imwrite(str(S / "art-input.png"), art)
    say(f"shot folder {S}: {FRAMES} frames at {W}x{H}; masks empty in frames {empty or 'none'}")


# ---------------------------------------------------------------- can route


def smooth_kept(values, keep, period):
    """Their smooth_motion with a weight per frame: frames not kept (covered, splashed) get none and
    follow the path of least change in acceleration through the frames around them."""
    v = np.asarray(values, float)
    n = len(v)
    d3 = np.diff(np.eye(n), n=3, axis=0)
    penalty = (2 * np.sin(np.pi / period)) ** -6
    w = np.diag(np.asarray(keep, float))
    return np.linalg.solve(w + penalty * (d3.T @ d3) + 1e-9 * np.eye(n), (w @ v.reshape(n, -1))).reshape(v.shape)


def steady_path(qs, period):
    """Smooth the corners, leaving out frames whose corners jump (a splash, a petal, a hand): start from the
    jumps against a running median, then drop, three times over, frames far from the smoothed path.
    Returns the path and the frames left out."""
    qa = np.array(qs, float)
    _, bad = fill_jumps(qa)
    keep = ~np.isin(np.arange(len(qa)), bad)
    for _ in range(3):
        path = smooth_kept(qa, keep, period)
        dev = np.linalg.norm(qa - path, axis=2).max(1)
        keep = dev <= max(1.5, 5 * np.median(dev[keep]))
        if keep.sum() < 8:
            sys.exit("the outline jumps in almost every frame: check the masks")
    return smooth_kept(qa, keep, period), np.where(~keep)[0].tolist()


def fill_jumps(qs):
    """Frames whose corners jump from a running median (a splash, a petal, a hand) are filled from their
    neighbours. The bar is the clip's own: five times its typical deviation, at least 1.5 px."""
    from scipy.ndimage import median_filter

    qa = np.array(qs, float)
    dev = np.linalg.norm(qa - median_filter(qa, size=(9, 1, 1), mode="nearest"), axis=2).max(1)
    bad = dev > max(1.5, 5 * np.median(dev))
    if bad.all():
        sys.exit("no frame gives a steady outline: check the masks")
    for k in np.ndindex(4, 2):
        qa[(slice(None), *k)] = np.interp(np.arange(len(qa)), np.where(~bad)[0], qa[~bad][(slice(None), *k)])
    return qa, np.where(bad)[0].tolist()


def rigid_outline(qa, keep):
    """A can is rigid: its outline keeps one shape. A video model's can breathes at the edges (wider and
    shorter, then back) while the droplets on it move steadily, and a label hung on that outline breathes
    with it. Keep the outline's path (where the camera takes it), but give it one width-to-height ratio and
    one taper for the clip, and a size and lean that change only slowly."""
    top, bot = (qa[:, 0] + qa[:, 1]) / 2, (qa[:, 3] + qa[:, 2]) / 2
    axis = bot - top
    h = np.linalg.norm(axis, axis=1)
    lean = np.arctan2(axis[:, 0], axis[:, 1])
    wt, wb = np.linalg.norm(qa[:, 1] - qa[:, 0], axis=1), np.linalg.norm(qa[:, 2] - qa[:, 3], axis=1)
    w = (wt + wb) / 2
    aspect = np.median((h / w)[keep])
    taper = np.median(((wt - wb) / w)[keep])
    size = smooth_kept((w + h / aspect) / 2, keep, SIZE_PERIOD)
    lean = smooth_kept(lean, keep, SIZE_PERIOD)
    centre = smooth_kept((top + bot) / 2, keep, TRACK_PERIOD)
    d = np.c_[np.sin(lean), np.cos(lean)]
    e = np.c_[np.cos(lean), -np.sin(lean)]
    half = (aspect * size / 2)[:, None]
    t, b = centre - d * half, centre + d * half
    ht, hb = (size * (1 + taper / 2) / 2)[:, None], (size * (1 - taper / 2) / 2)[:, None]
    return np.stack([t - e * ht, t + e * ht, b + e * hb, b - e * hb], 1), aspect


def can_track(S):
    """Their rail fit on the mask's hull; returns the smoothed outline and the frames filled from neighbours."""
    their(S)
    from media import frames, masks
    from motion import smooth_motion
    from track import body

    qs = [body(1, im, biggest_convex(m)) for (n, im), m in zip(frames(1), masks(1))]
    qa = np.array(qs, float)
    _, filled = steady_path(qa, TRACK_PERIOD)
    keep = ~np.isin(np.arange(len(qa)), filled)
    smooth, aspect = rigid_outline(qa, keep)
    err = np.linalg.norm(smooth - qa, axis=2)[keep]
    say(f"track: frames filled from neighbours {filled or 'none'}; one shape for the clip (height {aspect:.3f} x width); "
        f"outline residual middle {np.median(err):.2f} px, worst {err.max():.2f} px")
    return smooth, filled


def rim_edges(im, q):
    """Front rims of the label wall, found as the change from the can's own body colour (any colour of can)."""
    from media import matrix, unit
    from scipy.ndimage import gaussian_filter1d

    ww, hh, mx, my = 218, 552, 32, 24
    crop = cv.warpPerspective(im, matrix(q, np.array(unit) * [ww, hh] + [mx, my]), (ww + 2 * mx, hh + 2 * my), flags=cv.INTER_CUBIC)
    lab = cv.cvtColor(crop, cv.COLOR_BGR2LAB).astype(float)
    ref = np.median(lab[my + int(0.35 * hh) : my + int(0.65 * hh)], axis=0)
    dist = gaussian_filter1d(np.linalg.norm(lab - ref[None], axis=2), 1.0, axis=1)
    dist = gaussian_filter1d(dist, 1.0, axis=0)
    mid = mx + ww // 2
    x = np.arange(-84, 85)
    # Scan outward from the body and take the FIRST clear change: below the bottom rim a bevel and
    # the floor give stronger edges than the rim itself.
    top, ft = rim_fit(x, first_crossing(dist, mid + x, my + int(0.22 * hh), 4) - my)
    bottom, fb = rim_fit(x, first_crossing(dist, mid + x, my + int(0.78 * hh), hh + 2 * my - 4) - my)
    return [*top, *bottom], min(ft, fb)


def rim_fit(x, y, rad=109, tol=1.5, tries=300):
    """Their rim model y = centre + slope*x + arc*sag(x), fitted by consensus: a highlight, a droplet
    or the lid's own band pull single columns off the edge. The slope stays 0: the outline already follows
    the can's axis and a rigid can's rims do not tilt against it (their own fit held it with a strong prior).
    Returns [centre, 0, arc] and the share of columns that agree."""
    ok = np.isfinite(y)
    if ok.sum() < 12:
        return [np.nan] * 3, 0.0
    sag = 1 - np.sqrt(np.maximum(0.0001, 1 - (x / rad) ** 2))
    X = np.stack([np.ones(len(x)), sag], 1)[ok]
    yy = y[ok]
    rng = np.random.default_rng(0)
    best = None
    for _ in range(tries):
        pick = rng.choice(len(yy), 2, replace=False)
        try:
            prm = np.linalg.solve(X[pick], yy[pick])
        except np.linalg.LinAlgError:
            continue
        inl = np.abs(X @ prm - yy) < tol
        if best is None or inl.sum() > best.sum():
            best = inl
    prm = np.linalg.lstsq(X[best], yy[best], rcond=None)[0]
    return [prm[0], 0.0, prm[1]], float(best.sum() / len(x))


def first_crossing(dist, cols, start, end):
    """Per column, the first row from `start` toward `end` where the colour distance reaches half of its
    largest value in that stretch, with sub-pixel interpolation; NaN where there is no clear change."""
    step = 1 if end > start else -1
    f = dist[start:end:step][:, cols]
    lo, hi = np.median(f[:5], axis=0), f.max(axis=0)
    level = (lo + hi) / 2
    over = f >= level[None]
    idx = over.argmax(axis=0)
    ok = over.any(axis=0) & (idx > 0) & (hi - lo > 12)
    z = np.arange(len(cols))
    i1 = np.maximum(idx, 1)
    f0, f1 = f[i1 - 1, z], f[i1, z]
    t = i1 - 1 + (level - f0) / np.maximum(f1 - f0, 1e-6)
    y = start + step * t
    y[~ok] = np.nan
    return y


def can_profile(S, track, distrust=()):
    their(S)
    from media import frames, save_map
    from motion import smooth_motion

    fits = [rim_edges(im, track[n]) for n, im in frames(1)]
    raw = np.array([f[0] for f in fits], float)
    share = np.array([f[1] for f in fits])
    bad = (share < 0.2) | ~np.isfinite(raw).all(1) | np.isin(np.arange(FRAMES), list(distrust))
    if bad.all():
        sys.exit("the can's rims are not found in any frame: is the whole can, top and bottom, in the frame?")
    good = np.where(~bad)[0]
    for k in range(raw.shape[1]):
        raw[bad, k] = np.interp(np.where(bad)[0], good, raw[good, k])
    # A rim's shape follows the camera's height, which changes slowly: smooth over about 2.5 seconds.
    sm = smooth_motion(raw, period=60)
    ww, hh = 218, 552
    # The label is printed on the straight wall only. A can narrows at the shoulder under its lid and at
    # the bevel above its base; the first colour change from the middle is the lid or the base, so a label
    # taken rim to rim runs over the shoulder and the bevel and bends wrongly there.
    top, bot = wall_rows(S, track, distrust)
    arc_at = lambda rows: sm[:, 2] + (rows - sm[:, 0]) / (sm[:, 3] - sm[:, 0]) * (sm[:, 5] - sm[:, 2])
    y0 = np.maximum(sm[:, 0], top)
    y1 = np.minimum(sm[:, 3], bot)
    prof = np.c_[sm[:, [1, 4]] * ww / hh, arc_at(y0) / hh, arc_at(y1) / hh, y0 / hh, y1 / hh]
    save_map(1, "profile", prof.round(7).tolist())
    view = "above the can's middle (bottom rim curves down)" if prof[len(prof) // 2, 3] < 0 else "below the can's middle (bottom rim curves up)"
    say(f"rims at {sm[:, 0].mean() / hh:.3f} and {sm[:, 3].mean() / hh:.3f} of the outline height, straight wall from {top / hh:.3f} "
        f"to {bot / hh:.3f}: label from {prof[:, 4].mean():.3f} to {prof[:, 5].mean():.3f}; camera {view}; "
        f"rims taken from neighbours in frames {np.where(bad)[0].tolist() or 'none'}")
    return prof


def wall_rows(S, track, distrust=()):
    """Where the can's wall is straight, in rows of the outline (552 high), one value for the clip: the rows
    where the mask is within 2.5 % of the wall's full width, read outward from the middle in every frame."""
    from media import masks, matrix, unit

    ww, hh, mx, my = 218, 552, 32, 24
    tops, bots = [], []
    for n, m in enumerate(masks(1)):
        if n in distrust:
            continue
        r = cv.warpPerspective(m, matrix(track[n], np.array(unit) * [ww, hh] + [mx, my]), (ww + 2 * mx, hh + 2 * my), flags=cv.INTER_LINEAR)
        w = (r > 127).sum(1).astype(float)
        full = np.median(w[my + int(0.35 * hh) : my + int(0.65 * hh)])
        ok = w >= 0.975 * full
        mid = my + hh // 2
        t = mid
        while t > 0 and ok[t - 1]:
            t -= 1
        b = mid
        while b < len(ok) - 1 and ok[b + 1]:
            b += 1
        tops.append(t - my)
        bots.append(b + 1 - my)
    top, bot = float(np.median(tops)), float(np.median(bots))
    if bot - top < 0.5 * hh:
        sys.exit(f"the can's straight wall is only {bot - top:.0f} of {hh} rows high in the masks: check the masks")
    return top, bot


def surface_motion(G, q, n):
    """Features on the visible can wall in frame n and where they are in frame n+1 (forward-backward checked)."""
    c = q[n].mean(0)
    m = np.zeros_like(G[n])
    cv.fillConvexPoly(m, (c + 0.85 * (q[n] - c)).astype(np.int32), 255)
    p = cv.goodFeaturesToTrack(G[n], 1500, 0.003, 4, mask=m)
    if p is None:
        return np.zeros((0, 2)), np.zeros((0, 2))
    r, st, _ = cv.calcOpticalFlowPyrLK(G[n], G[n + 1], p, None, winSize=(13, 13), maxLevel=3)
    b, st2, _ = cv.calcOpticalFlowPyrLK(G[n + 1], G[n], r, None, winSize=(13, 13), maxLevel=3)
    ok = (st[:, 0] == 1) & (st2[:, 0] == 1) & (np.linalg.norm(b - p, axis=2)[:, 0] < 0.3)
    return p[ok, 0], r[ok, 0]


def can_spin(S, track, distrust=()):
    """Spin, frame by frame, as the value that makes the whole visible wall move with the droplets
    in their own projection. Fitting only under the label failed when the label sat at the can's edge."""
    their(S)
    from media import frames, save_map
    from motion import smooth_motion
    from projection import positions, values

    values.cache_clear()
    save_map(1, "spin", [0.0] * FRAMES)
    save_map(1, "shear", [0.0] * FRAMES)  # a can is rigid: their fitted shear twisted top against bottom
    save_map(1, "registration", np.zeros((FRAMES, 6, 2)).tolist())
    values.cache_clear()
    G = [cv.cvtColor(im, cv.COLOR_BGR2GRAY) for n, im in frames(1)]
    Y = np.linspace(0.08, 0.92, 43)
    spin, used, agree = [0.0], [], []  # agree: the fit's middle error per frame, plate px
    for n in range(FRAMES - 1):
        p, r = surface_motion(G, track, n)
        # the visible half of the wall in label units: target = 2X - 1 + spin within +-(pi/2 - margin)
        X = (np.linspace(-1.35, 1.35, 109) + 1 - spin[n]) / 2
        XX, YY = (g.ravel() for g in np.meshgrid(X, Y))
        P0 = positions(1, track[n], spin[n], XX, YY, n, registered=False) / 2
        if len(p) < 10:
            spin.append(spin[n] + (spin[n] - spin[n - 1] if n else 0.0))
            used.append(0)
            agree.append(np.inf)
            continue
        d = np.linalg.norm(P0[None] - p[:, None], axis=2)
        k, near = d.argmin(1), d.min(1) < 3
        k, p, r = k[near], p[near], r[near]
        step0 = spin[n] - spin[n - 1] if n else 0.0
        best = None
        for step in step0 + np.linspace(-0.04, 0.04, 81):
            P1 = positions(1, track[n + 1], spin[n] + step, XX, YY, n + 1, registered=False) / 2
            res = np.linalg.norm((r - p) - (P1[k] - P0[k]), axis=1)
            e = np.median(res)
            if best is None or e < best[0]:
                best = (e, step)
        spin.append(spin[n] + best[1])
        used.append(len(k))
        agree.append(best[0])
    # A splash, a hand or liquid running over the can moves its own way: where few droplets move with
    # the fitted turn, or the outline itself had to be filled in, take the turn from the steady frames around.
    steps = np.diff(spin)
    err = np.array(agree)
    if os.getenv("LABEL_WRAP_DEBUG"):
        say("fit error per frame", np.round(err, 2).tolist())
    bad = (err > 3 * np.median(err[np.isfinite(err)])) | np.isin(np.arange(FRAMES - 1), list(distrust)) | np.isin(np.arange(FRAMES - 1) + 1, list(distrust))
    if bad.all():
        sys.exit("no frame shows the can's surface moving steadily: the spin cannot be read from this clip")
    good = np.where(~bad)[0]
    steps[bad] = np.interp(np.where(bad)[0], good, steps[good])
    raw = np.r_[0.0, np.cumsum(steps)]
    sm = smooth_motion(raw[:, None], period=SPIN_PERIOD)[:, 0]
    sm -= sm[0]
    save_map(1, "spin", sm.round(7).tolist())
    still = int(np.argmax(np.abs(sm) > 0.005)) if (np.abs(sm) > 0.005).any() else FRAMES
    say(f"spin: {np.degrees(sm[-1]):+.0f} degrees over the clip, starts at frame {still}; droplets per frame middle {int(np.median(used))}, least {min(used)}; "
        f"turn taken from neighbours in frames {np.where(bad)[0].tolist() or 'none'}")
    return sm


def can_register(S):
    """Their per-frame surface correction, offsets only (a rigid can does not twist), kept only if it helps."""
    their(S)
    from media import save_map
    from motion import smooth_motion
    from projection import values
    from register import matches, rectify, solve

    values.cache_clear()
    images = rectify(1)
    pairs = matches(images)
    raw = solve(pairs, 218, len(images))
    res = smooth_motion(raw, period=18)
    res[:, 1:] = res[:, 1:].mean(0)
    save_map(1, "registration", res.round(9).tolist())
    say(f"registration: {sum(len(p[2]) for p in pairs)} surface matches")


def art_for(S, aspect, shape, fill=False, band=None):
    """Fit the user's art to the label's shape without stretching it. pad: the whole art shows, with empty
    margins where its shape differs. fill: the art covers the label's full height; art wider than the label
    loses equal parts at its two ends (for a full wrap: at the back of the can). band (y0, y1): their shader
    lays the art over the whole outline, lid to base, so the art goes on a clear sheet that tall, in the
    rows of the straight wall. Returns the share cut."""
    art = cv.imread(str(S / "art-input.png"), cv.IMREAD_UNCHANGED)
    h, w = art.shape[:2]
    cut = 0.0
    if fill and w / h > aspect:
        nw = int(round(h * aspect))
        cut = 1 - nw / w
        art = art[:, (w - nw) // 2 : (w - nw) // 2 + nw]
    elif w / h > aspect:
        nh = int(round(w / aspect))
        art = cv.copyMakeBorder(art, (nh - h) // 2, nh - h - (nh - h) // 2, 0, 0, cv.BORDER_CONSTANT, value=(0, 0, 0, 0))
    else:
        nw = int(round(h * aspect))
        art = cv.copyMakeBorder(art, 0, 0, (nw - w) // 2, nw - w - (nw - w) // 2, cv.BORDER_CONSTANT, value=(0, 0, 0, 0))
    if band is not None:
        y0, y1 = band
        full_h = int(round(art.shape[0] / (y1 - y0)))
        top = int(round(y0 * full_h))
        art = cv.copyMakeBorder(art, top, full_h - art.shape[0] - top, 0, 0, cv.BORDER_CONSTANT, value=(0, 0, 0, 0))
    cv.imwrite(str(S / "art.png"), art)
    say(f"art: label shape width:height = {aspect:.3f} ({shape}); art {w}x{h} made {art.shape[1]}x{art.shape[0]}"
        + (f", {100 * cut:.0f}% of its width cut, half at each end" if cut else "")
        + f". Art made at {aspect:.3f}:1 fits exactly.")
    return cut


def render(S, args, film, u0=None):
    env = dict(os.environ, IMPRINT_ROOT=str(Path(S).resolve()))
    cmd = [sys.executable, str(CODE / "render.py"), "--shots", "1", "--art", str(S / "art.png"),
           "--gloss", str(args.gloss), "--edge-soft", str(args.edge_soft), "--out", str(film)]
    if u0 is not None:
        cmd += ["--wrap-u0", f"{u0:.6f}"]
    subprocess.run(cmd, env=env, cwd=str(S), check=True)
    say(f"film: {film}")


def cmd_can(a):
    S = Path(a.dir)
    track, filled = can_track(S)
    their(S)
    from media import save_map

    save_map(1, "track", track.round(5).tolist())
    prof = can_profile(S, track, filled)
    can_spin(S, track, filled)
    if a.register:
        can_register(S)
    q = track[FRAMES // 2]
    width = np.linalg.norm(q[1] - q[0])
    height = np.linalg.norm(q[3] - q[0]) * (prof[FRAMES // 2, 5] - prof[FRAMES // 2, 4])
    front = width / height  # an arc of 2 radians spans one diameter
    art = cv.imread(str(S / "art-input.png"), cv.IMREAD_UNCHANGED)
    full = a.wrap == "full" or (a.wrap == "auto" and art.shape[1] / art.shape[0] > 1.25 * front)
    u0 = None
    if full:
        # The straight wall is pi diameters around; the art's middle column faces the camera mid-turn.
        band = (float(prof[:, 4].mean()), float(prof[:, 5].mean()))
        cut = art_for(S, front * math.pi, "once around the straight wall", fill=a.fit == "height", band=band)
        spin = json.loads((S / "maps" / "1-spin.json").read_text())
        u0 = 0.5 + spin[FRAMES // 2] / math.tau
        seen = 90 + np.degrees(np.max(np.abs(np.array(spin) - spin[FRAMES // 2])))
        say(f"wrap: full, the art's middle faces the camera at frame {FRAMES // 2}; the clip shows up to {seen:.0f} degrees "
            f"either side of it" + (f"; the art's cut ends meet at the back, 180 degrees away: "
            + ("in view, so make the art at the shape above or use --fit pad" if seen >= 175 else "never in view") if cut else ""))
    else:
        art_for(S, front, "2 radians of the straight wall", band=(float(prof[:, 4].mean()), float(prof[:, 5].mean())))
        say("wrap: front, the art spans 2 radians of the wall")
    (S / "route").write_text("can")
    (S / "film.mp4").unlink(missing_ok=True)
    render(S, a, S / "film.mp4", u0)


# ---------------------------------------------------------------- flat route


def face_corners(mask):
    """Four corners of a flat face from its mask: polygon guess, then one line fitted along each side."""
    m = biggest_convex(mask)
    c = max(cv.findContours(m, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE)[0], key=cv.contourArea)
    peri = cv.arcLength(c, True)
    approx = None
    for eps in np.linspace(0.01, 0.08, 15):
        ap = cv.approxPolyDP(c, eps * peri, True)
        if len(ap) == 4:
            approx = ap[:, 0].astype(float)
            break
    if approx is None:
        x, y, w, h = cv.boundingRect(c)
        approx = np.array([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], float)
    s = approx.sum(1)
    d = approx[:, 0] - approx[:, 1]
    guess = np.array([approx[s.argmin()], approx[d.argmax()], approx[s.argmax()], approx[d.argmin()]])
    pts = c[:, 0].astype(float)
    lines = []
    for k in range(4):
        a, b = guess[k], guess[(k + 1) % 4]
        t = b - a
        L = np.linalg.norm(t)
        t /= L
        nrm = np.array([-t[1], t[0]])
        rel = pts - a
        along, off = rel @ t, rel @ nrm
        sel = (along > 0.15 * L) & (along < 0.85 * L) & (np.abs(off) < 6)
        if sel.sum() < 10:
            lines.append((a, t))
            continue
        P = pts[sel]
        ctr = P.mean(0)
        v = np.linalg.eigh(np.cov((P - ctr).T))[1][:, -1]
        lines.append((ctr, v))
    corners = []
    for k in range(4):
        (p1, v1), (p2, v2) = lines[k - 1], lines[k]
        A = np.array([v1, -v2]).T
        try:
            s1, _ = np.linalg.solve(A, p2 - p1)
            corners.append(p1 + s1 * v1)
        except np.linalg.LinAlgError:
            corners.append(guess[k])
    return np.array(corners)


def snap_to_edges(im, quad, reach=6.0, count=48):
    """Move each side of the quad onto the sharpest step in the picture across it (to a fraction of a pixel):
    a face's printed or folded edge is far sharper than a mask's edge. Points a petal or a hand covers
    disagree with the rest and are dropped; a side with too few points keeps the mask's line."""
    from scipy.ndimage import map_coordinates

    g = cv.GaussianBlur(cv.cvtColor(im, cv.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 1.0)
    lines = []
    for k in range(4):
        a, b = quad[k], quad[(k + 1) % 4]
        L = np.linalg.norm(b - a)
        t = (b - a) / L
        o = np.array([-t[1], t[0]])
        s = np.linspace(0.1, 0.9, count)
        base = a + s[:, None] * (b - a)
        off = np.arange(-reach, reach + 0.01, 0.25)
        xy = base[:, None] + off[None, :, None] * o
        val = map_coordinates(g, [xy[..., 1], xy[..., 0]], order=1, mode="nearest")
        st = np.abs(np.gradient(val, axis=1))
        j = st.argmax(1)
        z = np.arange(count)
        m = np.clip(j, 1, len(off) - 2)
        l, c, r = st[z, m - 1], st[z, m], st[z, m + 1]
        den = l - 2 * c + r
        fine = np.where(np.abs(den) > 1e-6, 0.5 * (l - r) / np.where(np.abs(den) > 1e-6, den, 1), 0)
        pts = base + (off[m] + 0.25 * np.clip(fine, -1, 1))[:, None] * o
        ok = (st[z, j] > 0.5 * np.median(st.max(1))) & (j > 0) & (j < len(off) - 1)
        line = (a, t)
        for _ in range(3):
            if ok.sum() < count // 3:
                break
            ctr = pts[ok].mean(0)
            v = np.linalg.eigh(np.cov((pts[ok] - ctr).T))[1][:, -1]
            line = (ctr, v)
            d = np.abs((pts - ctr) @ np.array([-v[1], v[0]]))
            ok &= d < max(0.75, 2.5 * np.median(d[ok]))
        lines.append(line)
    out = []
    for k in range(4):
        (p1, v1), (p2, v2) = lines[k - 1], lines[k]
        try:
            s1, _ = np.linalg.solve(np.array([v1, -v2]).T, p2 - p1)
            c = p1 + s1 * v1
            out.append(c if np.linalg.norm(c - quad[k]) < 2 * reach else quad[k])
        except np.linalg.LinAlgError:
            out.append(quad[k])
    return np.array(out)


def cmd_flat(a):
    S = Path(a.dir)
    their(S)
    from media import frames, masks
    from motion import smooth_motion

    ms = list(masks(1))
    ims = [im for n, im in frames(1)]
    qs = [face_corners(m) for m in ms]
    # A label sits on one face. A mask of a box turned to the camera shows two or three faces, and four
    # corners fitted to it would carry the label over the box's edge: refuse it.
    miss = []
    for q, m in zip(qs, ms):
        hull = biggest_convex(m) > 127
        quad = np.zeros_like(m)
        cv.fillConvexPoly(quad, np.round(q).astype(np.int32), 255)
        miss.append((hull ^ (quad > 127)).sum() / max(hull.sum(), 1))
    if np.median(miss) > 0.04:
        sys.exit(f"the mask is not one four-sided face ({np.median(miss):.0%} of it lies outside four corners): "
                 "mask only the face that carries the label (SAM 3.1 with clicks on that face), then run `shot` again")
    qs = [snap_to_edges(im, q) for im, q in zip(ims, qs)]
    qa = np.array(qs, float)
    smooth, filled = steady_path(qa, FACE_PERIOD)
    lag = np.linalg.norm(smooth - qa, axis=2)[~np.isin(np.arange(len(qa)), filled)]
    x0, y0, x1, y1 = (float(v) for v in a.inset.split(","))
    U = np.float32([[0, 0], [1, 0], [1, 1], [0, 1]])
    L = np.float32([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
    label = [cv.perspectiveTransform(L[None], cv.getPerspectiveTransform(U, np.float32(q)))[0].tolist() for q in smooth]
    (S / "maps" / "1-track.json").write_text(json.dumps(smooth.round(5).tolist()))
    (S / "label-track.json").write_text(json.dumps(label))
    j = np.abs(np.diff(smooth, 2, axis=0)).max(2).max(1)
    say(f"face: frames filled from neighbours {filled or 'none'}; corner jitter 95% {np.percentile(j, 95):.3f} px; "
        f"smoothed corners off the found corners (steady frames) middle {np.median(lag):.2f} px, worst {lag.max():.2f} px")
    q = smooth[FRAMES // 2]
    aspect = (np.linalg.norm(q[1] - q[0]) * (x1 - x0)) / (np.linalg.norm(q[3] - q[0]) * (y1 - y0))
    art_for(S, aspect, "the label's part of the face")
    (S / "route").write_text("flat")
    (S / "film.mp4").unlink(missing_ok=True)
    hole_mask = S / "mask.mkv"
    their(S)
    from media import masks as masks2

    ff = subprocess.Popen(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "gray",
                           "-s", f"{W}x{H}", "-r", "24", "-i", "pipe:0", "-c:v", "ffv1", str(hole_mask)], stdin=subprocess.PIPE)
    for m in masks2(1):
        ff.stdin.write(cv.GaussianBlur(m, (0, 0), 0.6).tobytes())  # holes stay: things in front are not printed over
    ff.stdin.close()
    ff.wait()
    cmd = [sys.executable, str(CODE / "pin.py"), "--video", str(S / "plates" / "1.mp4"), "--track", str(S / "label-track.json"),
           "--art", str(S / "art.png"), "--mask", str(hole_mask), "--normals", str(S / "maps" / "1-normal.png"),
           "--depth", str(S / "maps" / "1-depth.png"), "--scale", "2", "--gloss", str(a.gloss), "--edge-soft", str(a.edge_soft),
           "--out", str(S / "film.mp4")]
    subprocess.run(cmd, cwd=str(S), check=True)
    say(f"film: {S / 'film.mp4'}")


# ---------------------------------------------------------------- check


def cmd_check(a):
    """Measure the film against the clip: label slip against the droplets, jitter, and a sheet of frames."""
    S = Path(a.dir)
    route = (S / "route").read_text().strip() if (S / "route").exists() else ""
    if route == "turn":
        from turn_3d import check

        return check(S)
    if route == "panel":
        return check_panel(S)
    their(S)
    from media import frames, read_map, tracks
    from projection import positions

    q = tracks(1)
    if route not in ("can", "flat"):
        sys.exit("no film made by `can` or `flat` in this shot folder")
    curved = route == "can"
    G = [cv.cvtColor(im, cv.COLOR_BGR2GRAY) for n, im in frames(1)]
    if curved:
        spin = read_map(1, "spin")
        res = []
        for n in range(FRAMES - 1):
            # only the visible half of the wall: points on the back would fold onto the front, mirrored
            X = (np.linspace(-1.35, 1.35, 109) + 1 - spin[n]) / 2
            XX, YY = (g.ravel() for g in np.meshgrid(X, np.linspace(0.05, 0.95, 61)))
            P0 = positions(1, q[n], spin[n], XX, YY, n) / 2
            P1 = positions(1, q[n + 1], spin[n + 1], XX, YY, n + 1) / 2
            p, r = surface_motion(G, q, n)
            if len(p) == 0:
                res.append([np.nan, np.nan, np.nan])
                continue
            d = np.linalg.norm(P0[None] - p[:, None], axis=2)
            k, near = d.argmin(1), d.min(1) < 4
            s = ((r - p) - (P1[k] - P0[k]))[near]
            res.append([*np.median(s, 0), np.median(np.linalg.norm(s, axis=1))] if len(s) >= 10 else [np.nan] * 3)
        R = np.array(res, float)
        # Frames where the surface does not move as one (a splash, a hand, liquid running) are left out
        # of the sum and listed: judge them by eye.
        loose = np.isnan(R[:, 2]) | (R[:, 2] > 3 * np.nanmedian(R[:, 2]))
        acc = np.cumsum(np.where(loose[:, None], 0, np.nan_to_num(R[:, :2])), 0)
        say(f"slip of the label against the droplets (plate px): per frame middle {np.nanmedian(np.abs(R[~loose, 0])):.2f}, "
            f"over the clip worst {np.abs(acc[:, 0]).max():.1f} across and {np.abs(acc[:, 1]).max():.1f} along")
        say(f"  frames where the surface does not move as one, left out of the sum, to judge by eye: {np.where(loose)[0].tolist() or 'none'}")
        from motion import smooth_motion

        sp = np.array(spin)
        shake = np.abs(sp - smooth_motion(sp[:, None], period=30)[:, 0]) * np.linalg.norm(q[:, 1] - q[:, 0], axis=1).mean()
        say(f"spin shake at the can's middle: 95% {np.percentile(shake, 95):.2f} film px")
    j = np.abs(np.diff(q, 2, axis=0)).max(2).max(1) * 2
    say(f"outline jitter: 95% {np.percentile(j, 95):.2f} film px per frame")
    film = read_video(S / "film.mp4")
    picks = sorted(set(list(range(0, FRAMES, 15)) + [3, 6, 9, 12, FRAMES - 1]))
    tiles = []
    for n in picks:
        t = cv.resize(film[n], (480, 360))
        cv.putText(t, str(n), (8, 28), cv.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 255), 2)
        tiles.append(t)
    while len(tiles) % 5:
        tiles.append(np.zeros_like(tiles[0]))
    sheet = np.vstack([np.hstack(tiles[i : i + 5]) for i in range(0, len(tiles), 5)])
    cv.imwrite(str(S / "film-frames.png"), sheet)
    say(f"frames to look at, the first second included: {S / 'film-frames.png'}; then watch the film at full speed")


# ---------------------------------------------------------------- panel route (imprint-panels)

PANELS = HERE / "panels"
PW, PH = 1280, 720


def to_wide(im, interp=cv.INTER_AREA):
    """Centre-crop to 16:9, then scale to imprint-panels' 1280 x 720."""
    h, w = im.shape[:2]
    if w * 9 > h * 16:
        cw = h * 16 // 9
        im = im[:, (w - cw) // 2 : (w - cw) // 2 + cw]
    else:
        ch = w * 9 // 16
        im = im[(h - ch) // 2 : (h - ch) // 2 + ch]
    return cv.resize(im, (PW, PH), interpolation=interp)


def panels_env(S):
    # PYTHONUTF8: their scripts read panel.json without an encoding; on Windows that garbles the dashes and degrees
    env = dict(os.environ, PANELS_ROOT=str(Path(S).resolve()), PWORK=str((Path(S) / "work").resolve()), PYTHONUTF8="1")
    return env


def panels_run(S, script, *args):
    r = subprocess.run([sys.executable, str(PANELS / script), *map(str, args)], env=panels_env(S),
                       capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"{script} failed:\n{r.stdout}{r.stderr}")
    return r.stdout


def solve_panel(S, a):
    """Their camera solve on the glass corners alone. The focal length is the seed whose fit lands
    closest to the corners it did not see (every fifth frame); --focal PX fixes the seed."""
    shot = json.loads((S / "shot.json").read_text())
    seeds = [float(a.focal)] if a.focal != "auto" else [1100.0, 1500.0, 2000.0, 2600.0, 3400.0]
    rake = ["--rake", a.rake]
    best = None
    for f in seeds:
        shot["seedFocal"] = {"1": f}
        (S / "shot.json").write_text(json.dumps(shot))
        panels_run(S, "inclination.py", *rake)
        pose = json.loads((S / "media" / "pose.json").read_text())
        c = pose["shots"]["1"]["checks"]
        say(f"  seed focal {f:.0f}: solved {pose['shots']['1']['focalPx']:.0f} px, held-out corner error "
            f"median {c['medianCornerErrorPx']:.2f} px, p95 {c['p95CornerErrorPx']:.2f} px")
        if best is None or c["medianCornerErrorPx"] < best[0] - 0.02:
            best = (c["medianCornerErrorPx"], f, (S / "media" / "pose.json").read_text())
    shot["seedFocal"] = {"1": best[1]}
    (S / "shot.json").write_text(json.dumps(shot))
    (S / "media" / "pose.json").write_text(best[2])
    pose = json.loads(best[2])
    say(f"camera: focal {pose['shots']['1']['focalPx']:.0f} px (seed {best[1]:.0f}), face tilt {pose['rakeDegrees']:.1f} deg "
        f"(given), held-out corner error median {best[0]:.2f} px")


def cmd_panel(a):
    S = Path(a.dir)
    (S / "media").mkdir(parents=True, exist_ok=True)
    (S / "assets").mkdir(exist_ok=True)
    clip, masks = read_video(a.clip), read_masks(a.masks)
    n = min(len(clip), len(masks), FRAMES)
    if n < FRAMES:
        sys.exit(f"the clip and masks give {n} frames; this route needs {FRAMES} (5 s at 24 fps)")
    clip = [to_wide(f) for f in clip[:FRAMES]]
    ff = subprocess.Popen(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24",
         "-s", f"{PW}x{PH}", "-r", "24", "-i", "pipe:0", "-c:v", "libx264", "-crf", "8", "-pix_fmt", "yuv420p",
         str(S / "media" / "1.mp4")], stdin=subprocess.PIPE)
    for f in clip:
        ff.stdin.write(f.tobytes())
    ff.stdin.close()
    if ff.wait():
        sys.exit("ffmpeg failed to write the clip")
    mask0 = to_wide(masks[0], cv.INTER_LINEAR)
    quad = snap_to_edges(clip[0], face_corners(mask0))
    say("glass corners on the first frame (clockwise from upper left):", quad.round(1).tolist())
    shot = {"guess": {"1": quad.round(2).tolist()}, "sourcePixels": [PW, PH], "seedFocal": {"1": 2000.0}, "lines": False}
    (S / "shot.json").write_text(json.dumps(shot))
    for name in ("panel.json", "tr.json"):
        src = Path(getattr(a, name.split(".")[0])) if getattr(a, name.split(".")[0]) else PANELS / name
        if not (S / name).exists() or getattr(a, name.split(".")[0]):
            (S / name).write_bytes(src.read_bytes())
    if not (S / "assets" / "print.png").exists() or a.font:
        if not a.font:
            sys.exit("no baked print in the shot folder: give --font, a .ttf or .otf that covers every label")
        env = panels_env(S)
        env["PANEL_FONT"] = a.font
        r = subprocess.run([sys.executable, str(PANELS / "art.py")], env=env, capture_output=True, text=True)
        if r.returncode:
            sys.exit(f"art.py failed:\n{r.stdout}{r.stderr}")
        say("print baked from panel.json and tr.json with", Path(a.font).name)
    panels_run(S, "lock.py")
    say(panels_run(S, "track.py", 1).splitlines()[0])
    solve_panel(S, a)
    (S / "route").write_text("panel")
    env = panels_env(S)
    os.environ.update(PANELS_ROOT=env["PANELS_ROOT"], PWORK=env["PWORK"])
    sys.path.insert(0, str(PANELS))
    from render import Renderer, decode

    r = Renderer()
    out = S / "film.mp4"
    ff = subprocess.Popen(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24",
         "-s", f"{PW}x{PH}", "-r", "24", "-i", "pipe:0", "-c:v", "libx264", "-crf", "12", "-pix_fmt", "yuv420p",
         str(out)], stdin=subprocess.PIPE)
    for i, im, q, eye, glass in decode(1):
        big = r.frame(im, q, eye, (PW * 2, PH * 2), lang=a.lang, glass=glass)
        ff.stdin.write(cv.resize(big, (PW, PH), interpolation=cv.INTER_AREA).tobytes())
    ff.stdin.close()
    if ff.wait():
        sys.exit("ffmpeg failed to write the film")
    (S / "lang").write_text(a.lang)
    say(f"film: {out}; now run `check`")


def check_panel(S):
    """Their registration check on our film: each printed or raised area, rectified at its own height where
    the camera solve puts it, against a front view; no search for a better match."""
    env = panels_env(S)
    os.environ.update(PANELS_ROOT=env["PANELS_ROOT"], PWORK=env["PWORK"])
    sys.path.insert(0, str(PANELS))
    from check import areas, rectified
    from render import PLANE, H, W, Renderer, camera

    lang = (S / "lang").read_text().strip() if (S / "lang").exists() else "en"
    engine = Renderer()
    plate = np.full((H * 4, W * 4, 3), [54, 56, 57], np.uint8)
    ref = engine.frame(plate, PLANE * 4 - 0.5, np.array([W * 0.5, H * 0.5, 1e6]), (W * 4, H * 4), lang)
    ref = cv.cvtColor(cv.resize(ref, (2 * W, 2 * H), interpolation=cv.INTER_AREA), cv.COLOR_BGR2GRAY)
    refs = {k: cv.GaussianBlur(ref[y * 2 : v * 2, x * 2 : u * 2], (5, 5), 0.74) for k, (x, y, u, v), z in areas()}
    q, eyes = camera(1)
    film = read_video(S / "film.mp4")
    scores = {k: [] for k in refs}
    tiles = []
    for i, (im, points, eye) in enumerate(zip(film, q, eyes)):
        gray = cv.cvtColor(cv.resize(im, (PW * 2, PH * 2), interpolation=cv.INTER_CUBIC), cv.COLOR_BGR2GRAY)
        t = cv.getPerspectiveTransform(PLANE, ((points + 0.5) * 2 - 0.5).astype("f"))
        for k, bounds, z in areas():
            patch = rectified(gray, t, eye, bounds, z)
            scores[k].append(float(cv.matchTemplate(patch, refs[k], cv.TM_CCOEFF_NORMED)[0, 0]))
        if i in (0, 6, 12, 18, 24) or i % 24 == 0 or i == len(film) - 1:
            lo = np.maximum(points.min(0) - 40, 0).astype(int)
            hi = np.minimum(points.max(0) + 40, [PW, PH]).astype(int)
            tile = cv.resize(im[lo[1] : hi[1], lo[0] : hi[0]], (640, 200), interpolation=cv.INTER_AREA)
            cv.putText(tile, str(i), (8, 24), cv.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2)
            tiles.append(tile)
    worst = sorted(((min(v), k, int(np.argmin(v)), float(np.median(v))) for k, v in scores.items()))[:4]
    say("printed and raised areas against the front view (normalised correlation; theirs pass above 0.65):")
    for m, k, f, med in worst:
        say(f"  {k}: lowest {m:.3f} at frame {f}, median {med:.3f}")
    say(f"  all {len(scores)} areas: lowest {worst[0][0]:.3f}")
    while len(tiles) % 2:
        tiles.append(np.zeros_like(tiles[0]))
    cv.imwrite(str(S / "film-frames.png"), np.vstack([np.hstack(tiles[i : i + 2]) for i in range(0, len(tiles), 2)]))
    say(f"frames to look at, the first second included: {S / 'film-frames.png'}; then watch the film at full speed")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("shot", help="build a shot folder from a clip, its masks, a depth picture and the art")
    s.add_argument("--clip", required=True)
    s.add_argument("--masks", required=True, help="folder of mask pictures, one per frame, or a mask video")
    s.add_argument("--depth", required=True, help="depth picture of the first frame (Depth Anything 3)")
    s.add_argument("--far-bright", action="store_true", help="the depth picture shows far as bright (Depth Anything 3 shows near as bright)")
    s.add_argument("--normal", help="a normal picture in their form, instead of one worked out from depth")
    s.add_argument("--art", required=True, help="8-bit RGBA PNG")
    s.add_argument("--dir", required=True)
    for name in ("can", "flat"):
        c = sub.add_parser(name)
        c.add_argument("--dir", required=True)
        c.add_argument("--gloss", type=float, default=1.0, help="flash over the art; 0.25 for matte paper")
        c.add_argument("--edge-soft", type=float, default=1.0)
        if name == "can":
            c.add_argument("--register", action="store_true", help="add their per-frame surface correction")
            c.add_argument("--fit", choices=["height", "pad"], default="height",
                           help="a full wrap: height fills the label rim to rim (a wider art loses its two ends at the back); pad shows the whole art smaller")
            c.add_argument("--wrap", choices=["auto", "front", "full"], default="auto",
                           help="front: the art spans 2 radians; full: once around the can; auto: full for art wider than the front label")
        else:
            c.add_argument("--inset", default="0.08,0.08,0.92,0.92", help="label within the face, as fractions x0,y0,x1,y1")
    c = sub.add_parser("panel", help="print a control panel's controls and lettering on flat glass (imprint-panels)")
    c.add_argument("--clip", required=True)
    c.add_argument("--masks", required=True, help="the glass panel's masks (SAM 3.1), one per frame, or a mask video")
    c.add_argument("--dir", required=True)
    c.add_argument("--panel", help="the panel layout, in imprint-panels' panel.json form (default: their example washer)")
    c.add_argument("--tr", help="label overrides for the second language, in their tr.json form")
    c.add_argument("--font", help="a .ttf or .otf that covers every label; needed to bake the print")
    c.add_argument("--rake", default="0", help="tilt of the glass from vertical in degrees, positive leaning back")
    c.add_argument("--focal", default="auto", help="seed focal length in pixels of 1280; auto tries several")
    c.add_argument("--lang", choices=["en", "tr"], default="en")
    from turn_3d import add_parsers

    turning = add_parsers(sub)
    c = sub.add_parser("check")
    c.add_argument("--dir", required=True)
    a = ap.parse_args()
    a.dir = str(Path(a.dir).resolve())  # their programs start inside the shot folder, where a relative path would point elsewhere
    cv.setNumThreads(2)
    {"shot": cmd_shot, "can": cmd_can, "flat": cmd_flat, "panel": cmd_panel, "check": cmd_check, **turning}[a.cmd](a)


if __name__ == "__main__":
    main()
