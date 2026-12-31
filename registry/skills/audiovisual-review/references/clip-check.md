# Clip check

A check of a generated video clip for three faults: a hard cut inside a shot that should be one take, a black bar at an edge, and a straight dark grid line. Run it on each new clip before anyone spends time on it.

## Command

`node "${CLAUDE_SKILL_DIR}/scripts/clip-check.mjs" <clip> [<clip> ...] [--cuts <seconds list>] [--ffmpeg <path>] [--json <file>]`

- Without `--cuts` a clip is one take, so any cut is a finding.
- `--cuts 2.5,6` names the planned cuts in seconds, within 0.3 s. An unplanned cut and a missing planned cut are both reported.
- The values are always seconds: `--cuts 2` is one planned cut at second 2.
- The same `--cuts` applies to every clip in the call.
- ffmpeg is found as in [FFmpeg provisioning](ffmpeg.md): `--ffmpeg`, `FFMPEG_PATH`, the current project's `ffmpeg-static`, then PATH. Nothing is installed.
- Nothing is written without `--json`, and an existing file is never overwritten.

Exit 0: no fault (there may be notes to look at). Exit 1: at least one fault. Exit 2: wrong call, no ffmpeg, or a clip that could not be read.

## What each finding means

| Finding | Meaning | What to do |
|---|---|---|
| `cut at 2.4 s` | One step from one picture to the next is a jump. | Fault. One new try with another seed, then show it to the user. |
| `dip to black and another picture` | The picture goes dark and comes back as another one. | Fault. As above. |
| `planned cut at 6 s is missing` | The clip does not follow the plan. | Fault. As above. A blended planned cut counts as found. |
| `black bar on the left, 4 % of the width` | A flat black band with a straight edge, 2 % or more. | Fault. As above. |
| `straight dark line at 33 % of the height, edge to edge, in 5 of 11 pictures` | A dark line from one edge to the other, in the same place in two or more pictures. | Fault. As above. A straight edge in the scene that runs the whole way (a horizon, a window frame) looks the same. |
| `look yourself: straight dark line ... over only part of the picture` | A line that stops: often a mast, a door frame or a post. | Open that clip and look. Not a fault. |
| `look yourself: straight dark line ... edge to edge, in 1 of 11 pictures` | Seen once. | Open that clip and look. Not a fault. |
| `look yourself: the picture changes a lot around 2.9 s without a one-frame jump` | A cut blended over a few frames, or a fast camera move, or a fade. | Watch that second. Not a fault. |

Try once. If the second clip has a fault too, do not keep trying: show both to the user.

## When a line is edge to edge

A dark line can only show where the picture around it is light enough (grey 40 of 255 or more). In one picture a line is edge to edge when all of these hold:

- it is at least 20 grey levels darker than both sides in 90 % or more of those light places,
- the light places are at least a quarter of the height or width,
- it is seen in the first and in the last tenth.

The reason: a line drawn over the whole picture darkens every place where that can be seen. A real object stops, and light picture goes on beyond its end. The plain share of the length does not separate the two, because a drawn line vanishes over dark parts. Measured in one picture of each (the last two columns) with light places at grey 40 or more:

| Line | Dark over the whole length | Dark over the light places | Light places |
|---|---|---|---|
| Boat mast (real) | 51 to 59 % (11 pictures) | 58 % | 95 % of the length |
| Planted lines, light scene (4) | 35 to 69 % | 100 % | 42 to 66 % |
| Planted lines, dark scene (4) | 18 to 51 % | 100 % | 15 to 39 % |

## What it cannot see

- Faces, words, hands, identity, sound, or whether the picture is good.
- **A second copy of the person, or a reference picture that shines through the first second.** Both passed as OK.
- **A cross-fade is missed.** A 1 s cross-fade between two different scenes passed as OK.
- A cut in the first or last part of a clip that is blended rather than a jump. A clip under 6 frames is not checked for cuts.
- A cut between two very similar pictures. A zoom-in cut in a moving shot scored 2.4 against a limit of 2, so a smaller zoom can pass.
- A grid line that is light, not at least 20 grey levels darker than both sides, or thicker than about 7 pixels.
- A line over a mostly dark picture. Where less than a quarter of its length is light, it cannot be called edge to edge. A single planted line on a dark scene passed as OK.
- A real object that runs from edge to edge is reported as a fault, and so is one whose visible part ends exactly where the picture turns dark.
- Lines and bars are read from 11 pictures spread over the clip. A bar or line that shows only between them is missed.
- A fade to black and back to the same picture is not a cut. It can still be listed as a place to look at.

The command decodes the whole clip into memory at a small size. It is made for short generated clips, not for a whole film.

## Measured

Measured on 2026-12-24 with ffmpeg 7.1 on 1344x768 clips at 24 fps. The thresholds were tuned on the same 20 real clips and the same planted faults that are counted here, so **these counts are no error rate**.

20 real single-take clips, no fault reported:

- 17 OK.
- 2 had notes to look at about the picture changing (continuous camera moves: 1.42 s in one, 2.92 s and 3.92 s in the other). There was no cut in the frames.
- 1 had a note to look at a line: a boat mast, over only part of the picture.

Planted faults:

| Clip | Result |
|---|---|
| Two clips joined | cut found |
| Black bar left, 4 % | found |
| Black bars top and bottom | found |
| Dark grid lines, light scene | found (four lines) |
| Dark grid lines, dark scene | two of four lines found |
| One dark line, light scene | found |
| One dark line, dark scene | OK. **Missed.** |
| Zoom-in cut, three scenes | all three found |
| Fade to black into another clip | found as a dip |
| Fade to black and back, same clip | no fault, look yourself |
| Fade out at the end | OK |
| Fast camera pan | no fault, look yourself |
| 1 s cross-fade between two scenes | OK. **Missed.** |

### On clips it had not seen

After the thresholds were fixed, the check ran on 24 new clips of one take each. It reported nothing on any of them, so there was no false alarm. A person who looked at twelve frames of each clip found three broken ones that it had passed: a reference picture shining through the first 20 frames, a second copy of the woman beside her, and thin light lines over her hair. An OK here means only that there is no jump, no bar and no dark line. **Look at every clip as well.**

## Source

The bar, line and cut rules are rebuilt from Mickmumpitz Studio (MIT). Source commit, changes and licence text: [NOTICE](../NOTICE.md).
