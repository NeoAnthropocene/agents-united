# Audio finishing QC template

For wordless audio, mark speech, script/transcript, captions, pronunciation and voice-consent fields not applicable with a reason; no invented narration or the copywriter approval. Included speech requires the copywriter-approved exact words and voice consent. Source rights and required applicable audio/provenance review remain mandatory.

- Project / approved sonic brief / exact script version / approval record:
- Timing owner: Motion for coordinated film or Sound for Lead-approved standalone audio; same canonical timeline path / revision / calculated fingerprint:
- Saved preference path and loudness target, tolerance and peak ceiling:
- New output revision / master, pre-master, manifest and cue-stem paths/hashes:
- Originals/edits inventory and before/after preservation hashes:
- Selected FFmpeg/ffprobe path, version/hash and capability logs:
- Exact commands / native exits / raw processing and measurement logs:

## Numerical review

Record actual master/stem decoded sample frames, duration, sample rate, channels, frame-zero alignment, cue silence boundaries and retained gains. State rounding where frame boundaries are noninteger sample positions. Record remeasured master LUFS/true peak and target/tolerance/ceiling acceptance; report failures without substituting desired values. Record the one even gain between pre-master and master (`stemPolicy` names it), how far over the peaks were if they were limited, or why the helper stopped.

## Listening and content review

Reviewer/date, comfortable playback conditions/devices, mono check, exact words/pronunciation, intelligibility, noise/clicks, music/effect balance, sync and tails. Include timecoded finding, severity, remedy, owner and re-review status. If unperformed, write **listening unverified**. Creative and rights approvals each have their own owner/status.

## Standalone delivery or film hand-off and mux review

Master/stems/manifest, cue sheet, applicable exact transcript/captions, source/process/permission evidence and editable automation policy. Standalone WAV/sting: required applicable audio/provenance review and direct delivery to the lead; no Motion, storyboard, renderer, video or mux prerequisite. Film: Motion confirms renderer and exact revision/fingerprint; record final mux path/hash, presentation start/duration, decoded sample count/padding, remeasured audio and named sync/listening findings. Required missing checks stay **unverified** and block acceptance; irrelevant checks need a not-applicable reason. Route copy/timing/preset changes through the lead and the applicable owner; reissue dependent handoffs and any renderer exports.
