"""80s game music: 28 seconds, 108 BPM, C major, 11 bars. Built-in synths and the built-in drum machine only.

A worked score for owoevan/music-production, made with v0.16.1. Copy it into the project, then change tune, chords and tempo:
    python eighties-game-music.py <music-production folder> <config.json> <song.json to write>
Then: studio.py review, round, render (the library's SKILL.md). The maintainer heard this piece on 2026-12-19: good quality, and
the sound of an 80s home computer or games console. The same sounds in a hip hop beat gave the same impression.
"""
import sys
from pathlib import Path
if len(sys.argv) < 4:
    sys.exit('usage: python eighties-game-music.py <music-production folder> <config.json> <song.json to write>')
LIBRARY, CONFIG, OUT = (Path(a).resolve() for a in sys.argv[1:4])
sys.path.insert(0, str(LIBRARY / 'scripts'))
from musiclib import expression  # noqa: E402
from musiclib.builder import Song  # noqa: E402

song = Song('Window Seat', bars=11, tempo=108.0, meter=(4, 4), tail_seconds=3.4, performance={'version': 2},
            config=CONFIG)
song.section('verse', 4, intent='keys, soft bass, sparse drums, small tune')
song.section('pre', 2, intent='pads and plucks climb, snare roll, the last beat stops')
song.section('chorus', 4, intent='full: hummable tune doubled wide, pads, plucks, four-on-the-floor; peak A5 bar 9')
song.section('end', 1, intent='all stop on C, bell answers')

CH = {1: ('C', ['E3', 'G3', 'C4', 'E4'], 'C2'), 2: ('G', ['D3', 'G3', 'B3', 'D4'], 'G1'),
      3: ('Am', ['E3', 'A3', 'C4', 'E4'], 'A1'), 4: ('F', ['F3', 'A3', 'C4', 'F4'], 'F1'),
      5: ('Dm7', ['D3', 'F3', 'A3', 'C4'], 'D2'), 6: ('G', ['D3', 'G3', 'B3', 'D4'], 'G1'),
      7: ('C', ['E3', 'G3', 'C4', 'E4'], 'C2'), 8: ('G', ['D3', 'G3', 'B3', 'D4'], 'G1'),
      9: ('Am', ['E3', 'A3', 'C4', 'E4'], 'A1'), 10: ('F', ['F3', 'A3', 'C4', 'F4'], 'F1'), 11: ('C', ['E3', 'G3', 'C4', 'E4'], 'C2')}
for bar in range(1, 12):
    song.harmony(bar, 1, CH[bar][0])

def keys_mix(pan): return {'automation': [[0, -4], [16, -2], [23.9, 0], [24, 2.5]], 'level_dbfs': -25, 'pan': pan, 'highpass': 140, 'reverb_db': -9, 'space': 'room', 'width': 1.0,
    'effects': [{'type': 'chorus', 'depth': 0.3}],
    'delay': {'beats': 0.75, 'feedback': 0.2, 'send_db': -14, 'ping_pong': True, 'highpass': 300}}
kl = song.part('keys_left', 'harmony', engine='synth', synth={'preset': 'fm_epiano'}, mix=keys_mix(-0.8))
kr = song.part('keys_right', 'harmony', engine='synth', synth={'preset': 'fm_epiano'}, mix=keys_mix(0.8))
class Keys:
    def chord(self, bar, beat, notes, dur, velocity):
        kl.chord(bar, beat, [notes[0], notes[2]] if len(notes) >= 4 else notes[::2], dur, velocity=velocity)
        kr.chord(bar, beat + 0.04, [notes[1], notes[3]] if len(notes) >= 4 else notes[1::2], dur, velocity=velocity)
ep = Keys()
bass = song.part('bass', 'bass', engine='synth', synth={
    'oscillators': [{'wave': 'sine', 'level': 1.0}, {'wave': 'saw', 'level': 0.3}],
    'filter': {'type': 'lowpass', 'slope': 24, 'cutoff_hz': 500, 'resonance': 0.2, 'env_amount': 1.4, 'key_track': 0.4, 'velocity': 0.6},
    'filter_env': {'attack': 0.002, 'decay': 0.2, 'sustain': 0.2, 'release': 0.1},
    'amp': {'attack': 0.004, 'decay': 0.3, 'sustain': 0.75, 'release': 0.09}, 'mono': True, 'glide_ms': 40, 'drive': 0.2},
    mix={'level_dbfs': -26, 'automation': [[0, -3], [16, -1], [23.9, 0], [24, 2]], 'highpass': 38, 'reverb_db': None, 'saturate': 0.2,
         'duck': {'by': 'drums', 'keys': [36], 'depth_db': 4, 'release_ms': 150}})
LEAD = {'oscillators': [{'wave': 'triangle', 'level': 1.0}, {'wave': 'pulse', 'width': 0.32, 'level': 0.3}],
        'filter': {'type': 'lowpass', 'slope': 12, 'cutoff_hz': 2400, 'resonance': 0.12, 'env_amount': 0.7, 'key_track': 0.5, 'velocity': 0.8},
        'filter_env': {'attack': 0.01, 'decay': 0.3, 'sustain': 0.4, 'release': 0.2},
        'amp': {'attack': 0.012, 'decay': 0.25, 'sustain': 0.8, 'release': 0.15},
        'lfo': {'rate_hz': 5.2, 'shape': 'sine', 'to_pitch_cents': 15, 'delay': 0.25, 'fade': 0.3}, 'mono': True, 'glide_ms': 45}
lead = song.part('lead', 'melody', engine='synth', synth=LEAD, mix={
    'level_dbfs': -21, 'pan': 0.0, 'highpass': 220, 'reverb_db': -10, 'space': 'plate',
    'delay': {'beats': 0.75, 'feedback': 0.28, 'send_db': -13, 'ping_pong': True, 'highpass': 450},
    'automation': [[0, -5], [16, -4], [24, -1], [32, 1.5], [44, 1.5]]})
dbl_l = song.part('double_left', 'countermelody', engine='synth', synth={'preset': 'pluck'}, mix={
    'level_dbfs': -26, 'pan': -0.8, 'highpass': 350, 'reverb_db': -11, 'space': 'plate'})
dbl_r = song.part('double_right', 'countermelody', engine='synth', synth=dict(LEAD, glide_ms=80), mix={
    'level_dbfs': -27, 'pan': 0.8, 'highpass': 350, 'reverb_db': -11, 'space': 'plate'})
def pad_mix(pan): return {'pan': pan, 'level_dbfs': -23, 'highpass': 170, 'reverb_db': -9, 'space': 'hall', 'width': 1.0,
    'effects': [{'type': 'chorus', 'depth': 0.6}],
    'filter_sweep': {'type': 'lowpass', 'points': [[16, 700], [24, 3500], [32, 7000], [44, 3000]], 'resonance': 0.15},
    'duck': {'by': 'drums', 'keys': [36], 'depth_db': 4, 'release_ms': 280},
    'automation': [[16, -9], [24, 0], [32, 2], [44, -6]]}
pad_l = song.part('pad_left', 'texture', engine='synth', synth={'preset': 'pwm_strings'}, mix=pad_mix(-1.0))
pad_r = song.part('pad_right', 'texture', engine='synth', synth={'preset': 'trance_pad'}, mix=pad_mix(1.0))
def pluck_mix(pan): return {'level_dbfs': -23, 'pan': pan, 'highpass': 400, 'reverb_db': -15, 'space': 'room',
    'delay': {'beats': 0.75, 'feedback': 0.35, 'send_db': -9, 'ping_pong': True, 'highpass': 500}}
plucks = [song.part('plucks_left', 'rhythm', engine='synth', synth={'preset': 'pluck'}, mix=pluck_mix(-0.9)),
          song.part('plucks_right', 'rhythm', engine='synth', synth={'preset': 'pluck'}, mix=pluck_mix(0.9))]
bell = song.part('bell', 'accent', engine='synth', synth={'preset': 'fm_bell'}, mix={
    'level_dbfs': -20, 'pan': 0.35, 'highpass': 500, 'reverb_db': -8, 'space': 'hall',
    'delay': {'beats': 0.5, 'feedback': 0.35, 'send_db': -10, 'ping_pong': True}})
drums = song.part('drums', 'drums', engine='drum_synth', drums=True, kit={'style': '909', 'tune': 1.0, 'decay': 0.8}, mix={
    'level_dbfs': -22, 'automation': [[0, -4], [16, -2], [23.9, 0], [24, 2]], 'level_mode': 'active_rms', 'highpass': 45, 'reverb_db': -24, 'space': 'room'})
hats = song.part('hats', 'drums', engine='drum_synth', drums=True, kit={'style': '909', 'tune': 1, 'decay': 0.8}, mix={
    'level_dbfs': -23, 'automation': [[0, -3], [24, 1]], 'level_mode': 'active_rms', 'pan': 0.4, 'highpass': 450, 'reverb_db': -18, 'space': 'room'})
rise = song.part('rise', 'effect', engine='noise', mix={'level_dbfs': -34, 'highpass': 600, 'reverb_db': -14})

for bar in range(1, 12):
    v = CH[bar][1]
    if bar <= 4:
        ep.chord(bar, 1, v, 1.8, 60); ep.chord(bar, 2.5, v, 0.45, 50); ep.chord(bar, 3, v, 0.9, 56)
    elif bar <= 6:
        ep.chord(bar, 1, v, 0.9, 66); ep.chord(bar, 2, v, 0.45, 56); ep.chord(bar, 2.5, v, 0.45, 62)
        if bar == 5: ep.chord(bar, 3.5, v, 0.45, 60)
    elif bar <= 10:
        for k, b in enumerate((1, 1.5, 2.5, 3, 3.5, 4.5)):
            ep.chord(bar, b, v, 0.4, 72 + (6 if k == 0 else 0))
    else:
        ep.chord(11, 1, v, 3.8, 62)

VERSE = {1: [(1, 'E4', 1, 66), (2, 'G4', .5, 62), (2.5, 'A4', .5, 66), (3, 'G4', 1.5, 70)],
         2: [(1, 'D4', 1, 66), (2, 'G4', .5, 62), (2.5, 'A4', .5, 68), (3, 'B4', 1.5, 72)],
         3: [(1, 'C5', 1, 72), (2, 'A4', .5, 64), (2.5, 'E4', .5, 62), (3, 'A4', 1.5, 70)],
         4: [(1, 'A4', 1, 68), (2, 'F4', .5, 62), (2.5, 'G4', .5, 66), (3, 'A4', 1.5, 74)],
         5: [(1, 'F4', .5, 68), (1.5, 'A4', .5, 70), (2, 'C5', .5, 74), (2.5, 'D5', .5, 78), (3, 'F5', 1, 86), (4, 'E5', 1, 82)],
         6: [(1, 'D5', 1, 84), (2, 'B4', 1, 80), (3, 'G4', .5, 76)]}
CHOR = [(7, 1, 'E5', .5, 92), (7, 1.5, 'E5', .5, 88), (7, 2, 'G5', 1, 100), (7, 3, 'E5', .5, 86), (7, 3.5, 'D5', .5, 84), (7, 4, 'C5', 1, 90),
        (8, 1, 'D5', 1.5, 92), (8, 2.5, 'B4', .5, 84), (8, 3, 'D5', 1, 90), (8, 4, 'G4', 1, 86),
        (9, 1, 'E5', .5, 94), (9, 1.5, 'E5', .5, 90), (9, 2, 'A5', 1.5, 112), (9, 3.5, 'G5', .5, 94), (9, 4, 'E5', 1, 92),
        (10, 1, 'F5', 1.5, 98), (10, 2.5, 'E5', .5, 88), (10, 3, 'D5', .5, 86), (10, 3.5, 'C5', 1.5, 94),
        (11, 1, 'C5', 3, 80)]
for bar, ns in VERSE.items():
    for b, p, d, v in ns:
        lead.note(bar, b, p, d, velocity=v)
for bar, b, p, d, v in CHOR:
    lead.note(bar, b, p, d, velocity=v)
    if bar <= 10 and not (bar == 10 and b == 2.5):
        dbl_l.note(bar, b, p, d, velocity=v - 14)
        dbl_r.note(bar, b + 0.04, p[0] + str(int(p[1]) - 1), d, velocity=v - 20)
for bar, b, p, v in ((4, 4.5, 'E6', 52), (6, 3.5, 'G6', 50), (11, 1.5, 'G6', 60), (11, 2, 'C7', 58), (11, 3, 'E6', 50), (11, 3.5, 'C6', 44)):
    bell.note(bar, b, p, 0.5, velocity=v)

APP = {7: 'A1', 8: 'G1', 9: 'G1', 10: 'B1'}
APV = {1: 'A1', 2: 'G1', 3: 'G1', 4: 'C2'}
for bar in range(1, 12):
    r = CH[bar][2]
    up = r[0] + str(int(r[1]) + 1)
    if bar <= 4:
        for b, p, d, v in ((1, r, 1.4, 96), (2.75, r, .4, 74), (3.5, up, .3, 70), (4.25, APV[bar], .5, 80)):
            bass.note(bar, b, p, d, velocity=v)
    elif bar <= 6:
        for b in (1, 1.5, 2.5, 3, 3.5):
            bass.note(bar, b, r, .4, velocity=88 if b == 1 else 76)
    elif bar <= 10:
        for k, b in enumerate((1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5)):
            bass.note(bar, b + (0.03 if k % 2 else 0), APP[bar] if k == 7 else (up if k % 4 == 3 else r), 0.42, velocity=(106 if k == 0 else 84 if k % 2 == 0 else 72))
    else:
        bass.note(11, 1, r, 2.5, velocity=90)

for bar in range(5, 11):
    v = CH[bar][1]
    ln = 3.4 if bar == 6 else 4
    pad_l.chord(bar, 1, [v[0], v[2]], ln, velocity=66)
    pad_r.chord(bar, 1.06, [v[1], v[3]], ln - .06, velocity=66)
for bar in range(6, 11):
    v = CH[bar][1]
    order = [v[0], v[2], v[3], v[1], v[2], v[3], v[1], v[2]]
    for k in range(8):
        if bar == 6 and k >= 6: continue
        if (k + bar) % 5 != 4:
            p = order[k]
            plucks[(k // 2) % 2].note(bar, 1 + k * 0.5 + (0.05 if k % 2 else 0), p[:-1] + str(int(p[-1]) + 1), 0.25, velocity=54 + (16 if k % 3 == 0 else 0))

SW = 0.04
for bar in range(1, 12):
    if bar == 11:
        drums.note(11, 1, 36, .4, velocity=100); drums.note(11, 1, 49, 2, velocity=70); continue
    if bar <= 4:
        for b in ((1, 3.5) if bar % 2 else (1, 2.75, 3.25)):
            drums.note(bar, b, 36, .3, velocity=100 if b == 1 else 78)
        drums.note(bar, 2, 37, .2, velocity=64); drums.note(bar, 4, 37, .2, velocity=70)
        if bar == 4: drums.note(4, 4.5, 37, .15, velocity=72); drums.note(4, 4.75, 37, .15, velocity=82)
    elif bar <= 6:
        for b in (1, 2, 3, 4):
            if bar == 6 and b >= 3.5: continue
            drums.note(bar, b, 36, .3, velocity=100 if b == 1 else 86)
        drums.note(bar, 2.035, 38, .2, velocity=84)
        if bar == 5: drums.note(5, 4.035, 38, .2, velocity=90)
        if bar == 6:
            for k, b in enumerate((3, 3.25, 3.5, 3.75, 4, 4.25)):
                drums.note(6, b, 38, .12, velocity=60 + k * 10)
    else:
        for b in (1, 2, 3, 4):
            drums.note(bar, b, 36, .3, velocity=112 if b == 1 else 92)
        if bar % 2 == 0: drums.note(bar, 4.5, 36, .2, velocity=74)
        for b in (2, 4):
            drums.note(bar, b + 0.03, 38, .2, velocity=96); drums.note(bar, b + 0.03, 39, .2, velocity=100)
        drums.note(bar, 3.75, 38, .1, velocity=30)
        if bar == 10:
            drums.note(10, 4.5, 38, .12, velocity=74); drums.note(10, 4.75, 38, .12, velocity=90)
drums.note(7, 1, 49, 2, velocity=80)
for b, k, v in ((4, 45, 84), (4.25, 45, 90), (4.5, 43, 96), (4.75, 41, 104)):
    drums.note(6, b, k, .25, velocity=v)
for bar in (7, 8, 9, 10):
    for b in (1.5, 2.5, 3.5, 4.5):
        hats.note(bar, b, 51, .2, velocity=58)
    for k in range(0, 16, 2):
        hats.note(bar, 1 + k * .25 + .02, 70, .08, velocity=34)
for bar in range(1, 11):
    for k in range(16 if bar >= 5 else 8):
        step = 0.25 if bar >= 5 else 0.5
        b = 1 + k * step + (SW if k % 2 else 0)
        if bar == 6 and b >= 3: continue
        hats.note(bar, b, 46 if (bar >= 7 and k % 8 == 2) else 42, .1, velocity=([60, 30, 46, 32][k % 4] if bar >= 5 else [58, 40][k % 2]) + (8 if bar >= 7 else 0))
rise.note(5, 1, 60, 8, velocity=60, articulation='rise')

song.project['mix'].update({'target_lufs': -16, 'mono_below_hz': 120, 'dynamics': 'glue', 'loudness': 'loud'})
expression.apply(song.project, seed=5)
song.save(OUT)
