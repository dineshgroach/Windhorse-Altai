"""Bake the game loops using Python 3 and FFmpeg with libmp3lame."""
from array import array
from math import cos, sin, pi
from pathlib import Path
from subprocess import run
import os
import wave

here = Path(__file__).parent
for original, name, db in [('music-12s-86ad8b62cae0','brook',8), ('music-12s-90e8ae33ee29','rapids',10)]:
    with wave.open(str(here/'originals'/(original+'.wav'))) as source:
        params = source.getparams()
        data = array('h', source.readframes(params.nframes))
    # Crossfade 0.8 s with equal power. Keep contiguous samples across the loop point.
    fade = round(params.framerate * .8)
    offset = fade * params.nchannels
    gain = 10 ** (db / 20)
    out = array('h', (round(x * gain) for x in data[offset:]))
    for i in range(offset):
        phase = (i // params.nchannels) / (fade-1) * pi / 2
        out[i-offset] = round((cos(phase)*data[i-offset] + sin(phase)*data[i]) * gain)
    dest = here / (name+'.wav')
    with wave.open(str(dest),'wb') as track:
        track.setparams(params)
        track.writeframes(out.tobytes())
    run([os.environ.get('FFMPEG','ffmpeg'),'-v','error','-y','-i',str(dest),'-codec:a','libmp3lame','-q:a','2',str(here.parent/'assets'/(name+'.mp3'))],check=True)
