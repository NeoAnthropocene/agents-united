# From pictures to the film

Start here only when the user has said yes to the pictures, or has waived that stop and the sheet says so.

## Licence first

**MiniMax H3 is not licensed in the EU, the UK, South Korea and the USA**, and its terms do not allow the results to be used there either. Before an H3 run, `run-template.mjs` asks one question, with the reason: will this film be made, used or shown in one of these places? On Yes, take **LTX 2.5**. It has a limit on yearly revenue for paid work. The cards `minimax-h3.md` and `ltx25.md` of `generative-media-prompting` hold the terms and the date they were read. If neither fits, draw the film in code. For H3, a user there can request a licence with the "MiniMax H3 License Request Form" (https://platform.minimax.io/h3-license); a request is not a granted licence, so the exclusion stands until MiniMax has said yes in writing, and the user fills the form in, never an agent.

LTX 2.5 is faster, about 40 seconds for a small clip against two minutes. With paper figures, one moth smeared and broke into pieces for a second where H3 kept it flat. How sure: one shot with each model, one seed.

## Two ways for a story with cuts

| | One clip for each shot | One clip with several pictures |
|---|---|---|
| How | The picture of the shot is the start. A second picture, or words, say where it ends | The sheets are references, and the pictures of the shots are set at their seconds in one run |
| Good | Each shot can be repaired alone. You keep the best part | One light and one movement over the cuts |
| Weak | More runs; small jumps in colour | One bad shot spoils the whole; a long run; needs much memory |
| Model | H3 or LTX 2.5 | H3 only |
| On the finder | video_h3_start_and_end, clip-to-a-place (LTX 2.5), clip-first-look | video_minimax_h3_multiframe_reference, an official template |

**Take the first way.** The second is not tested yet: its place in the table comes from the maker's template, not from a film.

## A held pair

Two shots of one held beat can be one take: the first picture at the start, the second at the end (video_h3_start_and_end). This works only when both pictures have the same camera, place and sizes. Where they differ, the take melts from one picture into the other in its middle: then make one clip for each shot and cut. How sure: one pair worked, one melted.

## One unbroken action

A pour, a dance, a hand that reaches and takes: one movement that the eye follows without a cut is a different case. Clips with a first and a last picture each, set one after another, stop and start at every join, and the movement looks stitched.

- Put one unbroken action into **one take**, as long as the model can hold it.
- Give the **first picture only**. A last picture pulls the movement toward a pose.
- Write what happens second by second, and let the action end by itself.
- A story that needs this action and also cuts: the action is one shot, the cuts stand around it.

This is the rule, not one way of several. Make the take small, show it, and enlarge it when the user likes it.

## Words for a clip

- Begin with what the start picture shows: "opens exactly on" it, or "use the provided start image as the first frame".
- Give every second something to do: "[0s-1s] Pip flutters in from the right. [1s-2s] Pip lands and shivers."
- Move the **whole body**, then the thing in focus. "The flame flickers" alone makes a still picture with a flame.
- Describe each figure with its marks, the same words in every clip.
- One camera move at most. Most shots hold still.
- Ask for silence when nobody speaks: "no speech, no music". Sounds of the place are useful as a draft.
- A clip changes only what the words ask to change. A last beat such as a breath or a blow happens only when it is written, with its second.
- Say the look again: "stays flat cut paper, no 3D". A clip model drifts toward what it knows.

A shot of one and a half seconds still gets a clip of four or five. Make a sheet of four frames a second for every clip, look for a stiff start, a wrong turn and drift, and write in the story sheet from which second the shot is taken.

## Small first

1. Make the hardest shot first, in a small size: 0.4 megapixels and 5 seconds, about two minutes on a card with 16 GB. That is the shot with the largest movement, or with two figures that touch. Call it as the finder shows, for example `run-template.mjs run video_minimax_h3_i2v --file <node>=<picture> --out <name>`.
2. Look at it as a film, then frame by frame.
3. If it fails twice, change the end picture or the story. Do not go on with more and more seeds.
4. Make the other shots small, and cut them together with the music.
5. Show this rough cut. Make the approved clips larger after that, with an enlarger for clips that the finder shows as ready (clip-twice-as-large).
6. Enlarge each kept piece on its own, cut to its seconds, with split_latent on: a whole film of 12 seconds is too much for a card with 16 GB. Join the large pieces and lay the finished mix of the rough cut under them. A faster enlarger may show on the finder: read the licence of its model first, since some enlarger models are for personal work only.

Run one job at a time, and look at the queue first. If ComfyUI does not answer, tell the user and wait; do not start or stop it yourself. Meanwhile do the work that needs no card: repairs, the words of the music, the cut sheet. Write down the model, the workflow, the seed, the size and the seconds that it took.

## The cut and the sound

- Cut on the movement, not after it has ended.
- Colours: put the last frame of a shot beside the first of the next one. Bring them together before you make them larger.
- Keep the same camera across a held beat, and do not fade between two pictures of it.
- Each clip of H3 comes with its own sound of the place, and its loudness differs from clip to clip. Measure each one and set it before the music goes on.
- **One** piece of music over the whole film, with its turn on the turn of the story. Make three takes of the music and keep the one whose quiet and loud parts fall on the beats; move its start to fit. Where nobody can listen, measure its loudness second by second, and say so. Sounds sit on the frame where the thing happens. The Sound role, or `audio-generation` and `audio-post-production`, make them.
- Titles, names and labels are laid over the finished film, large enough for a phone.

## The check

Take two frames of every second and put them beside the sheet:

- Who is there, who is not. Nobody twice.
- Marks, size and side of each figure.
- The state of each thing after the shot.
- Hands, feet, wings and eyes; things that melt or grow.
- Does it still have the look, or did it turn glossy?

Then watch it once at full speed without sound, and tell the story in one sentence. Clean frames do not prove that a film is good: the user judges that, and somebody has to listen to the sound.
