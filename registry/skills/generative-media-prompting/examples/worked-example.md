# Worked example

Two cases: one expansion, and one command line the checker blocks. No model was run; this shows the procedure, not an output.

## 1. Expanding a short prompt for Wan 2.2 (text-to-video)

The user asks: "a kite over a field, five seconds".

1. Card: `references/models/wan22-a14b.md`. Mode: `references/modes/t2v.md`.
2. Size and frames from the card's Numbers table: one of its sizes, a frame count that keeps the 4n+1 rule, and its fps.
3. Expansion with the Wan rules in `references/expand-prompt.md`: the style first, at most four keywords from the fixed lists, then plain prose about what moves and what the camera does. For example: "Documentary photography style. Daylight, soft light, wide shot, eye level. A red diamond kite climbs over a green field of tall grass; its long tail ripples in a steady wind. The camera remains static. Grass sways in waves toward the horizon."
4. Showing: this is a video run, so the expanded prompt is shown to the user before the run, with "use my prompt as written" offered.
5. The original and the expanded prompt go into the project record with the checked command line.

## 2. A command line the checker blocks

```bash
node scripts/check-params.mjs --model wan22-a14b --mode t2v -- -M vid_gen -p "<expanded prompt>" -W 832 -H 480 --video-frames 80 --fps 16 --diffusion-model wan2.2_t2v_high_noise_14B.gguf --high-noise-diffusion-model wan2.2_t2v_low_noise_14B.gguf
```

The checker prints one JSON object and exits 1, with two blocks:

- `frames-rule`: 80 frames does not keep the 4n+1 rule; the nearest counts are 77 and 81.
- `wan-files-swapped`: the high-noise file was given as `--diffusion-model`; the low-noise file goes there and the high-noise file goes in `--high-noise-diffusion-model`.

After both are fixed the checker exits 0 and the run can go ahead under the go-ahead of the Skill that owns it.
