"""The turning-can route: the can is built in 3D first, the label is mapped on its straight wall, the clip is
made from the model's depth, and the label is printed from the same 3D camera. Ours, not imprint-glsl's.

Called through label_wrap.py:
  python label_wrap.py model --art A --dir S [--turn 136] [--size 896x672] [--tall 2.28] [--fit height|pad]
  (card)  python card_steps.py guided --control S/model/depth.mp4 --ref STILL --words "..." --out S/clip
  python label_wrap.py turn  --dir S [--clip S/clip]
  python label_wrap.py check --dir S

A video model follows a depth picture's outline closely, but a round can's depth is the same at every angle,
so nothing in the clip may show the turn by itself: droplets and other marks the model paints stand still
while the label turns. Make the can dry and plain; its highlights stay put on a real turning can too.
"""

import json
import math
import subprocess
import sys
from pathlib import Path

import cv2 as cv
import numpy as np

FRAMES = 124  # the video model's 17n + 5 grid: 5 s at 24 fps
R = 1.0  # the can's radius; every length below is in radii
BEVEL, SHOULDER = 0.29, 0.55  # base to the straight wall's foot, and the wall's top to the lid's rim
DIST = 15.0  # camera to the can's axis
NEAR, FAR = DIST - 2.7, DIST + 1.8  # depth range shown, from the turntable's front edge to just behind the can


def say(*a):
    print(*a, flush=True)


def wall(ht):
    """The straight wall's foot and top, as heights from the base."""
    return BEVEL, ht - SHOULDER


def profile(ht):
    """(radius, height) from the base up: base lip, bevel, straight wall, shoulder, lid rim."""
    y0, y1 = wall(ht)
    pts = [(0.0, 0.02), (0.70, 0.02), (0.80, 0.0), (0.88, 0.07)]
    for t in np.linspace(0, 1, 8)[1:]:
        pts.append((0.88 + 0.12 * math.sin(t * math.pi / 2), 0.07 + t * (y0 - 0.07)))
    pts.append((R, y1))
    top = ht - 0.07
    for t in np.linspace(0, 1, 12)[1:]:
        pts.append((R - 0.19 * (1 - math.cos(t * math.pi / 2)), y1 + t * (top - y1)))
    pts += [(0.83, ht - 0.02), (0.83, ht), (0.79, ht), (0.79, top), (0.0, top)]
    return np.array(pts, float)


def lathe(prof, ht, n=256):
    a = np.linspace(0, 2 * np.pi, n + 1)
    verts = []
    for i in range(len(prof) - 1):
        (r0, y0), (r1, y1) = prof[i], prof[i + 1]
        ln = math.hypot(r1 - r0, y1 - y0) or 1
        nr, ny = (y1 - y0) / ln, -(r1 - r0) / ln
        for j in range(n):
            quad = [[r * math.sin(t), y, r * math.cos(t), nr * math.sin(t), ny, nr * math.cos(t), t / (2 * np.pi), y / ht]
                    for (r, y), t in [((r0, y0), a[j]), ((r1, y1), a[j]), ((r1, y1), a[j + 1]), ((r0, y0), a[j + 1])]]
            verts += [quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]]
    return np.array(verts, "f4")


VS = """#version 330
uniform mat4 vp; uniform mat4 model;
in vec3 pos; in vec3 nrm; in vec2 uv;
out vec3 n; out vec2 t; out float z;
void main(){ vec4 w = model*vec4(pos,1.); n = mat3(model)*nrm; t = uv; gl_Position = vp*w; z = gl_Position.w; }"""

FS_SHAPE = """#version 330
in vec3 n; in vec2 t; in float z; out vec4 o;
void main(){ o = vec4(normalize(n)*0.5+0.5, z); }"""

FS_LABEL = """#version 330
uniform sampler2D art; uniform vec2 band; uniform float u0;
in vec3 n; in vec2 t; in float z; out vec4 o;
void main(){
  float v = (t.y - band.x)/(band.y - band.x);
  if (v < 0. || v > 1. || n.y > 0.5) { o = vec4(0.); return; }
  vec4 c = texture(art, vec2(fract(t.x - u0 + 0.5), v));
  o = vec4(c.rgb*c.a, c.a);
}"""


def look_at(eye, target):
    f = np.subtract(target, eye)
    f = f / np.linalg.norm(f)
    s = np.cross(f, (0, 1, 0))
    s /= np.linalg.norm(s)
    u = np.cross(s, f)
    m = np.eye(4)
    m[0, :3], m[1, :3], m[2, :3] = s, u, -f
    m[:3, 3] = -m[:3, :3] @ eye
    return m


def perspective(f_px, w, h, cx, cy, near=1, far=100):
    p = np.zeros((4, 4))
    p[0, 0], p[1, 1] = 2 * f_px / w, 2 * f_px / h
    p[0, 2], p[1, 2] = 1 - 2 * cx / w, 2 * cy / h - 1
    p[2, 2], p[2, 3], p[3, 2] = -(far + near) / (far - near), -2 * far * near / (far - near), -1
    return p


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    m = np.eye(4)
    m[0, 0], m[0, 2], m[2, 0], m[2, 2] = c, s, -s, c
    return m


def fit_art(art, aspect, fill):
    """Fit the art to the label's width:height without stretching it (the same rule as the `can` route)."""
    if art.shape[2] == 3:
        art = np.dstack([art, np.full(art.shape[:2], 255, np.uint8)])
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
    return art, cut


def ffmpeg_gray(path, w, h):
    return subprocess.Popen(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "gray",
                             "-s", f"{w}x{h}", "-r", "24", "-i", "pipe:0", "-c:v", "libx264", "-crf", "10", "-pix_fmt", "yuv420p",
                             str(path)], stdin=subprocess.PIPE)


def cmd_model(a):
    """Build the can, turn it, and write the depth (for the video model), the outline and the label layer."""
    import moderngl as gl

    S = Path(a.dir)
    M = S / "model"
    (M / "label").mkdir(parents=True, exist_ok=True)
    W, H = map(int, a.size.split("x"))
    if W % 32 or H % 32:
        sys.exit("--size: both sides must be multiples of 32 for the video model")
    ht = 2 * R * a.tall
    y0, y1 = wall(ht)
    band = (y0 / ht, y1 / ht)
    aspect = 2 * math.pi * R / (y1 - y0)
    art = cv.imread(str(a.art), cv.IMREAD_UNCHANGED)
    if art is None:
        sys.exit(f"cannot read the art {a.art}")
    cv.imwrite(str(S / "art-input.png"), art)
    art, cut = fit_art(art, aspect, a.fit == "height")
    cv.imwrite(str(S / "art.png"), art)
    seen = 90 + a.turn / 2
    say(f"label: the straight wall, {band[0]:.3f} to {band[1]:.3f} of the can's height; once around it is {aspect:.3f} wide to 1 tall. "
        f"Art made at {aspect:.3f}:1 fits exactly.")
    if cut:
        say(f"art: {100 * cut:.0f}% of its width cut, half at each end; the ends meet at the back, 180 degrees from the art's middle, "
            + ("IN VIEW in this turn: make the art at the shape above or use --fit pad" if seen >= 180 else f"never in view (the turn shows {seen:.0f} degrees either side)"))

    ctx = gl.create_standalone_context(require=330)
    ss = 2
    prog = {k: ctx.program(vertex_shader=VS, fragment_shader=fs) for k, fs in (("shape", FS_SHAPE), ("label", FS_LABEL))}
    disc = np.array([(0.0, -0.002), (2.6, -0.002), (2.6, -0.12), (2.4, -0.3)])  # the turntable under the can
    vbo = ctx.buffer(np.concatenate([lathe(profile(ht), ht), lathe(disc, ht, 128)]).tobytes())
    can_verts = len(lathe(profile(ht), ht))

    def vao(p):
        names = ["pos", "nrm", "uv"]
        fmt = " ".join(f if n in p else x for n, f, x in zip(names, ("3f", "3f", "2f"), ("12x", "12x", "8x")))
        return ctx.vertex_array(p, [(vbo, fmt, *[n for n in names if n in p])])

    vaos = {k: vao(p) for k, p in prog.items()}
    tex = ctx.texture((art.shape[1], art.shape[0]), 4, cv.cvtColor(art, cv.COLOR_BGRA2RGBA)[::-1].copy().tobytes())
    tex.repeat_x = True
    tex.build_mipmaps()
    tex.filter = (gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR)
    tex.anisotropy = 16
    color = ctx.texture((W * ss, H * ss), 4, dtype="f4")
    fbo = ctx.framebuffer([color], ctx.depth_renderbuffer((W * ss, H * ss)))

    eye = np.array([0.0, a.eye * ht, DIST])
    view = look_at(eye, (0.0, a.eye * ht, 0.0))
    width_px = a.width * W
    f_px = width_px / 2 * (DIST - R) / R
    mid = view @ np.array([0, ht / 2, 0, 1])
    cy = a.middle * H + f_px * mid[1] / -mid[2]
    vp = perspective(f_px * ss, W * ss, H * ss, W / 2 * ss, cy * ss) @ view
    turn = math.radians(a.turn)
    spin = [-turn * (3 * s * s - 2 * s ** 3) for s in np.linspace(0, 1, FRAMES)]  # starts and ends gently
    u0 = (-spin[FRAMES // 2] / (2 * math.pi)) % 1.0  # the art's middle faces the camera mid-turn
    for p in prog.values():
        p["vp"].write(vp.T.astype("f4").tobytes())
    prog["label"]["band"].value = band
    prog["label"]["u0"].value = u0
    (M / "camera.json").write_text(json.dumps({"size": [W, H], "focal_px": f_px, "eye": eye.tolist(), "principal": [W / 2, cy],
                                               "spin": spin, "band": band, "height": ht, "u0": u0, "turn_degrees": a.turn}))
    depth, outline = ffmpeg_gray(M / "depth.mp4", W, H), ffmpeg_gray(M / "outline.mp4", W, H)
    for n, s in enumerate(spin):
        model = rot_y(s)
        for p in prog.values():
            p["model"].write(model.T.astype("f4").tobytes())
        fbo.use()
        ctx.enable(gl.DEPTH_TEST)
        fbo.clear(0, 0, 0, 0)
        vaos["shape"].render()
        px = np.frombuffer(color.read(), "f4").reshape(H * ss, W * ss, 4)[::-1]
        zz = px[..., 3]
        d = np.where(zz > 0, 1 - (zz - NEAR) / (FAR - NEAR), 0)
        depth.stdin.write((np.clip(cv.resize(d, (W, H), interpolation=cv.INTER_AREA), 0, 1) * 255).astype("u1").tobytes())
        fbo.clear(0, 0, 0, 0)
        vaos["shape"].render(vertices=can_verts)  # the can alone, for its outline
        can = (np.frombuffer(color.read(), "f4").reshape(H * ss, W * ss, 4)[::-1][..., 3] > 0).astype("f4")
        outline.stdin.write((cv.resize(can, (W, H), interpolation=cv.INTER_AREA) * 255).astype("u1").tobytes())
        fbo.clear(0, 0, 0, 0)
        tex.use(0)
        prog["label"]["art"].value = 0
        vaos["label"].render(vertices=can_verts)
        lab = cv.resize(np.frombuffer(color.read(), "f4").reshape(H * ss, W * ss, 4)[::-1], (W, H), interpolation=cv.INTER_AREA)
        cv.imwrite(str(M / "label" / f"{n:04d}.png"), (np.clip(lab[..., [2, 1, 0, 3]], 0, 1) * 255 + 0.5).astype("u1"))
    for p in (depth, outline):
        p.stdin.close()
        p.wait()
    (S / "route").write_text("turn")
    say(f"model: {M / 'depth.mp4'} for the video model ({W}x{H}, {FRAMES} frames, a {a.turn:g}-degree turn), the label layer in {M / 'label'}")


def read_frames(path):
    p = Path(path)
    if p.is_dir():
        return [cv.imread(str(f)) for f in sorted(p.glob("*.png"))]
    v = cv.VideoCapture(str(p))
    out = []
    while True:
        ok, f = v.read()
        if not ok:
            break
        out.append(f)
    return out


def cmd_turn(a):
    """Print the label layer onto the clip: the clip's own broad light shades the ink, its fine detail stays on top."""
    S = Path(a.dir)
    clip = read_frames(a.clip or S / "clip")
    cam = json.loads((S / "model" / "camera.json").read_text())
    W, H = cam["size"]
    if len(clip) < FRAMES:
        sys.exit(f"the clip has {len(clip)} frames; the model has {FRAMES}")
    clip = [cv.resize(f, (W, H), interpolation=cv.INTER_AREA) if f.shape[:2] != (H, W) else f for f in clip[:FRAMES]]
    labels = sorted((S / "model" / "label").glob("*.png"))
    film = subprocess.Popen(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}",
                             "-r", "24", "-i", "pipe:0", "-c:v", "libx264", "-crf", "14", "-pix_fmt", "yuv420p", str(S / "film.mp4")],
                            stdin=subprocess.PIPE)
    for n, f in enumerate(clip):
        lab = cv.imread(str(labels[n]), cv.IMREAD_UNCHANGED).astype(np.float32) / 255
        al = lab[..., 3:]
        ink = lab[..., :3] / np.maximum(al, 1e-4)
        img = f.astype(np.float32) / 255
        broad = cv.GaussianBlur(cv.cvtColor(img, cv.COLOR_BGR2GRAY), (0, 0), 6)
        on = al[..., 0] > 0.5
        shade = np.clip(broad / max(float(np.median(broad[on])) if on.any() else 0.5, 1e-3), 0.25, 1.8)[..., None]
        detail = (img - cv.GaussianBlur(img, (0, 0), 3)) * a.detail
        out = img * (1 - al) + np.clip(ink * shade + detail, 0, 1) * al
        film.stdin.write((out * 255 + 0.5).astype(np.uint8).tobytes())
    film.stdin.close()
    film.wait()
    say(f"film: {S / 'film.mp4'}")
    check(S, clip)


def check(S, clip=None):
    """How well the clip's can sits on the model's outline, whether it shows marks that stand still while the
    label turns, and a sheet of frames."""
    S = Path(S)
    cam = json.loads((S / "model" / "camera.json").read_text())
    clip = clip or read_frames(S / "clip")
    outline = read_frames(S / "model" / "outline.mp4")
    W, H = cam["size"]
    off, marks, moving = [], [], []
    spin = np.array(cam["spin"])
    for n in range(0, FRAMES, 4):
        g = cv.cvtColor(cv.resize(clip[n], (W, H)), cv.COLOR_BGR2GRAY).astype(np.float32)
        gx = np.abs(cv.Sobel(cv.GaussianBlur(g, (0, 0), 1.5), cv.CV_32F, 1, 0))
        m = outline[n][..., 0] > 127
        rows = np.nonzero(m.any(1))[0]
        rows = rows[int(len(rows) * 0.2) : int(len(rows) * 0.8)]
        for y in rows[::6]:
            xs = np.nonzero(m[y])[0]
            for x in (xs.min(), xs.max()):
                lo, hi = max(x - 25, 0), min(x + 26, W)
                off.append(lo + int(np.argmax(gx[y, lo:hi])) - x)
        # small round marks on the wall (droplets): they should travel with the turn
        x0, x1 = int(np.nonzero(m[rows[len(rows) // 2]])[0].min()), int(np.nonzero(m[rows[len(rows) // 2]])[0].max())
        cx, half = (x0 + x1) // 2, (x1 - x0) // 4
        box = (slice(rows[0], rows[-1]), slice(cx - half, cx + half))
        if n + 1 < FRAMES:
            a0, a1 = (cv.cvtColor(cv.resize(clip[k], (W, H)), cv.COLOR_BGR2GRAY)[box] for k in (n, n + 1))
            top = cv.morphologyEx(a0, cv.MORPH_TOPHAT, np.ones((9, 9), np.uint8))
            top = cv.subtract(top, cv.morphologyEx(top, cv.MORPH_OPEN, np.ones((15, 1), np.uint8)))  # drop vertical streaks
            spots = top > 25
            marks.append(int(spots.sum()))
            if spots.sum() > 30 and abs(spin[n + 1] - spin[n]) * (x1 - x0) / 2 > 1:
                flow = cv.calcOpticalFlowFarneback(a0, a1, None, 0.5, 3, 9, 3, 5, 1.1, 0)
                moving.append(abs(float(np.median(flow[..., 0][spots]))) / (abs(spin[n + 1] - spin[n]) * (x1 - x0) / 2))
    off = np.abs(np.array(off))
    say(f"the clip's can against the model's outline: middle {np.median(off):.1f} px, 95% {np.percentile(off, 95):.1f} px (of {W})")
    if np.percentile(off, 95) > 0.035 * W:  # film F, which the maintainer passed: middle 11, 95% 19 of 896
        say("  the clip's can strays from the model: the label will overhang or fall short; make the clip again with another seed")
    if moving:
        share = float(np.median(moving))
        say(f"marks on the wall travel at {100 * share:.0f}% of the model's turn")
        if share < 0.5:
            say("  they stand still while the label turns: make the clip again with a dry, plain can")
    else:
        say("no small marks on the wall: nothing in the clip contradicts the turn")
    film = read_frames(S / "film.mp4")
    picks = sorted(set(list(range(0, FRAMES, 15)) + [6, 12, FRAMES - 1]))
    tiles = []
    for n in picks:
        t = cv.resize(film[n], (448, 336))
        cv.putText(t, str(n), (8, 28), cv.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 255), 2)
        tiles.append(t)
    while len(tiles) % 4:
        tiles.append(np.zeros_like(tiles[0]))
    cv.imwrite(str(S / "film-frames.png"), np.vstack([np.hstack(tiles[i : i + 4]) for i in range(0, len(tiles), 4)]))
    say(f"frames to look at: {S / 'film-frames.png'}; then watch the film at full speed")


def add_parsers(sub):
    m = sub.add_parser("model", help="the turning-can route: build the can in 3D and map the label on its straight wall")
    m.add_argument("--art", required=True, help="8-bit RGBA PNG")
    m.add_argument("--dir", required=True)
    m.add_argument("--turn", type=float, default=136.0, help="degrees the can turns in the 5 seconds")
    m.add_argument("--size", default="896x672", help="the video model's size, multiples of 32")
    m.add_argument("--tall", type=float, default=2.28, help="the can's height over its width (a slim 330 ml can is about 2.3, a standard one 1.85)")
    m.add_argument("--fit", choices=["height", "pad"], default="height", help="height fills the label rim to rim; pad shows the whole art smaller")
    m.add_argument("--eye", type=float, default=0.70, help="camera height as a share of the can's height")
    m.add_argument("--width", type=float, default=0.24, help="the can's width as a share of the picture's width")
    m.add_argument("--middle", type=float, default=0.515, help="height of the can's middle as a share of the picture's height")
    t = sub.add_parser("turn", help="the turning-can route: print the model's label layer onto the clip made from its depth")
    t.add_argument("--dir", required=True)
    t.add_argument("--clip", help="the clip's frames folder or video (default: S/clip)")
    t.add_argument("--detail", type=float, default=0.9, help="share of the clip's fine detail (glints) laid over the ink")
    return {"model": cmd_model, "turn": cmd_turn}
