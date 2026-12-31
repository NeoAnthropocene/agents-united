# Rakkase runtime card

Rakkase is a separate PyTorch runtime for Windows with an NVIDIA card of 4 GB
or more. It runs the same ACE-Step 1.5 Turbo model used by the sound stack,
in DiT-only mode without the 1.7B planner.

## Pins

- Code repository `alexturkey/rakkase`, commit
  `97c3a9ca3e7e61aa574049b7fb047b2c0174b86a`, dated 2026-11-27, MIT.
- Model repository `ACE-Step/Ace-Step1.5`, revision
  `19671f406d603126926c1b7e2adc169acbcade22`. The pinned manifest lists
  22 files totalling 6,381,794,138 bytes with a SHA-256 per file.
- On 2026-11-30 the Hugging Face API redirected `ACE-Step/Ace-Step1.5` to
  `ACE-Music/Ace-Step1.5` (the `ACE-Step` organisation page no longer
  exists). The pinned revision is the head of `ACE-Music/Ace-Step1.5` and
  its card licence is MIT. The text encoder inside the set,
  Qwen3-Embedding-0.6B, is Apache-2.0 per the manifest's own note.
- Both licences allow company use; Rakkase's own code is MIT.

## Setup evidence

Rakkase's author reports a measurement on one GTX 1050 Ti (claimed, not run by
us), as recorded in this project's research. Setup took
about 32 minutes with local model copies and used about 23 GB of disk,
including 6.4 GB for models and the rest for PyTorch. The setup requires Git,
uv and Python first. The research names `kur.cmd -Kuru` as the dry run and
`python rakkase.py test` as the smoke test.

- unverified on cpu-only
- unverified on nvidia-4gb
- unverified on nvidia-8gb
- unverified on nvidia-24gb
- unverified on apple-silicon
- unverified on amd
- unverified on intel-gpu

## Availability

Rakkase is **not offered by the triage**. Its model set includes the PyTorch
pickle file `acestep-v15-turbo/silence_latent.pt` (3,841,215 bytes, SHA-256
`a778e9dd942f5e8b2c09c55370782d318834432b03dabbcdf70e6ed49ad6358b`). The
stack never downloads pickle files, and the one allowed exception is
TripoSR's checkpoint for 3D. The maintainer confirmed on 2026-11-30 that this
rule stays as it is, with no exception for Rakkase.

It could be offered only if that file were published in a safe format such as
safetensors at a new pinned revision, or if Rakkase stopped needing it.

A 4 to 7.9 GB NVIDIA machine gets the audio.cpp entries of the sound stack
instead; the music-with-vocals model may run on the processor there.

Sources [pinned Rakkase model manifest](https://github.com/alexturkey/rakkase/blob/97c3a9ca3e7e61aa574049b7fb047b2c0174b86a/scripts/modeller.json), and the repository's triage research (`docs/research/2026-11-skill-gap/tech-triage-report-v2.md`, section "Low-VRAM GPU machines"), which is not shipped with this Skill.
