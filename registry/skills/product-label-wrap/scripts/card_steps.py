"""The graphics-card steps of the label route, sent to the ComfyUI on this computer (standard library only).

  python card_steps.py depth  --picture P --out DIR                  Depth Anything 3, near = bright
  python card_steps.py words  --clip C --words "a red can" --out DIR SAM 3.1 finds it by words in every frame
  python card_steps.py clicks --clip C --points x,y x,y --out DIR    SAM 3.1 from clicks on frame 0, followed through the clip
  python card_steps.py guided --control V --ref P --words W --out DIR MiniMax H3 with its Fun ControlNet: a clip that follows
                                                                     the control video (the 3D can's depth) and looks like P

Each step asks the queue first and stops without starting when somebody else's job is running.
The still and the clip come from the workflow index (creative-tech-triage run-template.mjs), not from here.
Pictures come back one per frame as 0000.png, 0001.png, ... in DIR.
"""

import argparse
import json
import sys
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

SERVER = "http://127.0.0.1:8188"
SAM = "sam3.1_multiplex_fp16.safetensors"
DA3 = "depth_anything_3_mono_large.safetensors"
H3 = {"unet": "minimax_h3_ref2va_pruned_int8_convrot.safetensors", "patch": "minimax_h3_fun_controlnet_union_pruned_int8_convrot.safetensors",
      "clip": "qwen3vl_32b_minimax_h3_int8_convrot.safetensors", "vae": "minimax_h3_video_vae_fp16.safetensors"}


def call(route, body=None, kind="application/json"):
    req = urllib.request.Request(SERVER + route, body, {"Content-Type": kind} if body else {})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def send(path):
    """Upload into ComfyUI's temp folder, so nothing lands among the user's outputs."""
    mark = uuid.uuid4().hex
    fields = (("type", "temp"), ("subfolder", "product-label-wrap"), ("overwrite", "true"))
    body = b"".join(f'--{mark}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields)
    body += (f'--{mark}\r\nContent-Disposition: form-data; name="image"; filename="{path.name}"\r\n'
             "Content-Type: application/octet-stream\r\n\r\n").encode() + path.read_bytes() + f"\r\n--{mark}--\r\n".encode()
    back = json.loads(call("/upload/image", body, f"multipart/form-data; boundary={mark}"))
    return f"{back['subfolder']}/{back['name']} [temp]"


def node(kind, **inputs):
    return {"class_type": kind, "inputs": inputs}


def run(job, last, out):
    try:
        queue = json.loads(call("/queue"))
    except OSError:
        sys.exit(f"ComfyUI does not answer at {SERVER}: ask the user to start it")
    if queue["queue_running"] or queue["queue_pending"]:
        sys.exit("ComfyUI is busy with another job: not started; try again when its queue is empty")
    start = time.time()
    job_id = json.loads(call("/prompt", json.dumps({"prompt": job}).encode()))["prompt_id"]
    while True:
        seen = json.loads(call(f"/history/{job_id}")).get(job_id)
        if seen and seen["status"]["completed"]:
            break
        if seen and seen["status"]["status_str"] == "error":
            sys.exit("ComfyUI stopped the job: " + json.dumps(seen["status"])[:1500])
        time.sleep(0.5)
    out.mkdir(parents=True, exist_ok=True)
    files = seen["outputs"][last]["images"]
    for n, f in enumerate(files):
        (out / f"{n:04d}.png").write_bytes(call("/view?" + urllib.parse.urlencode(f)))
    print(f"{out}: {len(files)} pictures in {time.time() - start:.0f} s")


def depth(a):
    run({"1": node("LoadImage", image=send(Path(a.picture))),
         "2": node("LoadDA3Model", model_name=DA3, weight_dtype="default"),
         "3": node("DA3Inference", da3_model=["2", 0], image=["1", 0], resolution=1008, resize_method="upper_bound_resize", mode="mono"),
         "4": {"class_type": "DA3Render", "inputs": {"da3_geometry": ["3", 0], "output": "depth", "output.normalization": "min_max", "output.apply_sky_clip": False}},
         "5": node("PreviewImage", images=["4", 0])}, "5", Path(a.out))


def words(a):
    run({"1": node("LoadVideo", file=send(Path(a.clip))), "2": node("GetVideoComponents", video=["1", 0]),
         "3": node("CheckpointLoaderSimple", ckpt_name=SAM), "4": node("CLIPTextEncode", text=a.words, clip=["3", 1]),
         "5": node("SAM3_Detect", model=["3", 0], image=["2", 0], conditioning=["4", 0], threshold=0.5, refine_iterations=2, individual_masks=False),
         "8": node("MaskToImage", mask=["5", 0]), "9": node("PreviewImage", images=["8", 0])}, "9", Path(a.out))


def clicks(a):
    points = [dict(zip("xy", map(int, p.split(",")))) for p in a.points]
    run({"1": node("LoadVideo", file=send(Path(a.clip))), "2": node("GetVideoComponents", video=["1", 0]),
         "3": node("CheckpointLoaderSimple", ckpt_name=SAM), "4": node("ImageFromBatch", image=["2", 0], batch_index=0, length=1),
         "5": node("SAM3_Detect", model=["3", 0], image=["4", 0], threshold=0.5, refine_iterations=2, individual_masks=False, positive_coords=json.dumps(points)),
         "6": node("SAM3_VideoTrack", images=["2", 0], model=["3", 0], detection_threshold=0.5, max_objects=1, detect_interval=1, initial_mask=["5", 0]),
         "7": node("SAM3_TrackToMask", track_data=["6", 0], object_indices=""), "8": node("MaskToImage", mask=["7", 0]),
         "9": node("PreviewImage", images=["8", 0])}, "9", Path(a.out))


def guided(a):
    """Reference-to-video with a control video: the clip keeps the control's outline, the reference's look."""
    w, h = map(int, a.size.split("x"))
    words = Path(a.words).read_text(encoding="utf-8") if Path(a.words).is_file() else a.words
    run({"1": node("LoadVideo", file=send(Path(a.control))), "2": node("GetVideoComponents", video=["1", 0]),
         "3": node("LoadImage", image=send(Path(a.ref))),
         "4": node("UNETLoader", unet_name=H3["unet"], weight_dtype="default"),
         "5": node("ModelPatchLoader", name=H3["patch"]),
         "6": node("VAELoader", vae_name=H3["vae"]),
         "7": node("CLIPLoader", clip_name=H3["clip"], type="minimax", device="default"),
         "8": node("MiniMaxH3FunControlNetApply", model=["4", 0], model_patch=["5", 0], vae=["6", 0], strength=a.strength,
                   start_percent=0.0, end_percent=1.0, control_video=["2", 0]),
         "9": {"class_type": "MiniMaxH3ReferenceToVideo", "inputs": {"clip": ["7", 0], "vae": ["6", 0], "prompt": words, "width": w,
               "height": h, "length": a.length, "ref_image_size": "match", "ref_images.ref_image_0": ["3", 0]}},
         "10": node("KSamplerSelect", sampler_name="res_multistep"),
         "11": node("BasicScheduler", model=["8", 0], scheduler="simple", steps=a.steps, denoise=1.0),
         "12": node("BasicGuider", model=["8", 0], conditioning=["9", 0]),
         "13": node("RandomNoise", noise_seed=a.seed),
         "14": node("SamplerCustomAdvanced", noise=["13", 0], guider=["12", 0], sampler=["10", 0], sigmas=["11", 0], latent_image=["9", 1]),
         "15": node("VAEDecode", samples=["14", 0], vae=["6", 0]),
         "16": node("PreviewImage", images=["15", 0])}, "16", Path(a.out))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    d = sub.add_parser("depth")
    d.add_argument("--picture", required=True)
    d.add_argument("--out", required=True)
    w = sub.add_parser("words")
    w.add_argument("--clip", required=True)
    w.add_argument("--words", required=True)
    w.add_argument("--out", required=True)
    c = sub.add_parser("clicks")
    c.add_argument("--clip", required=True)
    c.add_argument("--points", nargs="+", required=True, help="x,y in the clip's own pixels, on frame 0")
    c.add_argument("--out", required=True)
    g = sub.add_parser("guided")
    g.add_argument("--control", required=True, help="the control video: the 3D can's depth (label_wrap.py model)")
    g.add_argument("--ref", required=True, help="the look: a still of the blank product")
    g.add_argument("--words", required=True, help="the prompt, or a text file holding it; it names the reference as <Picture 1>")
    g.add_argument("--out", required=True)
    g.add_argument("--seed", type=int, default=1)
    g.add_argument("--size", default="896x672", help="the same size as the model's")
    g.add_argument("--length", type=int, default=124)
    g.add_argument("--steps", type=int, default=20)
    g.add_argument("--strength", type=float, default=1.0)
    a = ap.parse_args()
    {"depth": depth, "words": words, "clicks": clicks, "guided": guided}[a.cmd](a)


if __name__ == "__main__":
    main()
